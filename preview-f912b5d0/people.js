/* MC² by B34N5 — multi-person tracking and best-effort profile match. © B34N5 2026 */

import { POSE, visibility, mean } from "./gestures.js";
import { visPoint, vlen, vsub, buildTorsoFrame, signaturePointsFrom } from "./body3d.js";

export const MAX_POSES = 3;
export const MAX_HANDS = 4;

export const RECOGNITION = {
  minScore: 0.72,
  ambiguityGap: 0.08,
  note: "Best-effort body-proportion match, not a security check.",
};

export function imageCentroid(imageLm) {
  const lS = visPoint(imageLm, imageLm, POSE.leftShoulder, 0.2);
  const rS = visPoint(imageLm, imageLm, POSE.rightShoulder, 0.2);
  const lH = visPoint(imageLm, imageLm, POSE.leftHip, 0.2);
  const rH = visPoint(imageLm, imageLm, POSE.rightHip, 0.2);
  const mid = mean([lS, rS, lH, rH].filter(Boolean)) || mean([lS, rS].filter(Boolean));
  if (!mid) {
    const nose = visPoint(imageLm, imageLm, POSE.nose, 0.2);
    return nose ? { x: nose.x, y: nose.y } : { x: 0.5, y: 0.5 };
  }
  return { x: mid.x, y: mid.y };
}

/**
 * Body proportions in metres from pose world landmarks, plus values
 * normalised by shoulder width (used for recognition).
 */
export function captureProportions(worldLm, imageLm, frame = null) {
  const f = frame || buildTorsoFrame(worldLm, imageLm);
  const lS = visPoint(worldLm, imageLm, POSE.leftShoulder, 0.2);
  const rS = visPoint(worldLm, imageLm, POSE.rightShoulder, 0.2);
  const lE = visPoint(worldLm, imageLm, POSE.leftElbow, 0.2);
  const rE = visPoint(worldLm, imageLm, POSE.rightElbow, 0.2);
  const lW = visPoint(worldLm, imageLm, POSE.leftWrist, 0.2);
  const rW = visPoint(worldLm, imageLm, POSE.rightWrist, 0.2);
  const nose = visPoint(worldLm, imageLm, POSE.nose, 0.15);
  const lA = visPoint(worldLm, imageLm, POSE.leftAnkle, 0.2);
  const rA = visPoint(worldLm, imageLm, POSE.rightAnkle, 0.2);

  const segs = (a, b) => (a && b ? vlen(vsub(a, b)) : null);
  const avg = (xs) => {
    const v = xs.filter((n) => n && n > 0);
    return v.length ? v.reduce((s, n) => s + n, 0) / v.length : null;
  };

  const shoulderWidth = (lS && rS ? vlen(vsub(lS, rS)) : null) || f?.shoulderWidth || null;
  const upperArm = avg([segs(lS, lE), segs(rS, rE)]);
  const forearm = avg([segs(lE, lW), segs(rE, rW)]);
  const midShoulder = mean([lS, rS].filter(Boolean));
  const midHip = mean([visPoint(worldLm, imageLm, POSE.leftHip, 0.2), visPoint(worldLm, imageLm, POSE.rightHip, 0.2)].filter(Boolean));
  const torso = segs(midShoulder, midHip) || (f?.midShoulder && f?.midHip ? vlen(vsub(f.midShoulder, f.midHip)) : null);
  const midAnkle = mean([lA, rA].filter(Boolean));
  const height = segs(nose || midShoulder, midAnkle) || (torso && shoulderWidth ? torso + shoulderWidth * 1.8 : null);
  const sw = shoulderWidth || 0.36;
  const norm = {
    upperArm: upperArm ? upperArm / sw : null,
    forearm: forearm ? forearm / sw : null,
    torso: torso ? torso / sw : null,
    height: height ? height / sw : null,
  };
  return {
    shoulderWidth,
    upperArm,
    forearm,
    torso,
    height,
    heightRatio: norm.height,
    norm,
    capturedAt: new Date().toISOString(),
  };
}

export function proportionScore(a, b) {
  if (!a?.norm || !b?.norm) return 0;
  const keys = ["upperArm", "forearm", "torso", "height"];
  let sum = 0;
  let n = 0;
  for (const k of keys) {
    const va = a.norm[k];
    const vb = b.norm[k];
    if (!(va > 0) || !(vb > 0)) continue;
    const rel = Math.abs(va - vb) / Math.max(va, vb, 1e-6);
    sum += rel;
    n += 1;
  }
  if (!n) return 0;
  return Math.max(0, 1 - (sum / n) / 0.35);
}

/**
 * Best-effort match of a live skeleton to a list of profiles.
 * Ambiguous or low-confidence results are "unknown". Not a security check.
 */
export function matchProfile(proportions, profiles, cfg = RECOGNITION) {
  const minScore = cfg.minScore ?? RECOGNITION.minScore;
  const gap = cfg.ambiguityGap ?? RECOGNITION.ambiguityGap;
  const scored = (profiles || [])
    .filter((p) => p?.proportions?.norm)
    .map((p) => ({ profile: p, score: proportionScore(proportions, p.proportions) }))
    .sort((a, b) => b.score - a.score);
  if (!scored.length) {
    return { status: "unknown", profile: null, confidence: 0, reason: "no calibrated proportions" };
  }
  const best = scored[0];
  const second = scored[1];
  if (best.score < minScore) {
    return { status: "unknown", profile: null, confidence: best.score, reason: "below threshold" };
  }
  if (second && best.score - second.score < gap) {
    return { status: "unknown", profile: null, confidence: best.score, reason: "ambiguous", rivals: [best.profile.id, second.profile.id] };
  }
  return { status: "matched", profile: best.profile, confidence: best.score, reason: "proportion match" };
}

/** Assign each classified hand to the nearest pose wrist (image space). */
export function assignHandsToPoses(hands, poses) {
  const buckets = poses.map(() => ({ left: null, right: null, list: [], poseFilled: 0 }));
  if (!hands?.length || !poses?.length) return buckets;
  const used = new Set();
  const cands = [];
  for (let hi = 0; hi < hands.length; hi++) {
    const h = hands[hi];
    const tip = h?.wrist || h?.indexTip;
    if (!tip) continue;
    for (let pi = 0; pi < poses.length; pi++) {
      const p = poses[pi];
      const l = p.leftWrist, r = p.rightWrist;
      const dL = l ? Math.hypot(tip.x - l.x, tip.y - l.y) : 99;
      const dR = r ? Math.hypot(tip.x - r.x, tip.y - r.y) : 99;
      const side = dL <= dR ? "left" : "right";
      const dist = Math.min(dL, dR);
      cands.push({ hi, pi, side, dist, handed: h.handedness });
    }
  }
  cands.sort((a, b) => a.dist - b.dist);
  for (const c of cands) {
    if (used.has(c.hi)) continue;
    const b = buckets[c.pi];
    let side = c.side;
    if (c.handed === "left" || c.handed === "right") {
      const prefer = c.handed;
      const prefWrist = prefer === "left" ? poses[c.pi].leftWrist : poses[c.pi].rightWrist;
      const h = hands[c.hi];
      const tip = h.wrist || h.indexTip;
      if (prefWrist && tip && Math.hypot(tip.x - prefWrist.x, tip.y - prefWrist.y) < 0.25) side = prefer;
    }
    if (b[side]) {
      if (!b[side === "left" ? "right" : "left"]) side = side === "left" ? "right" : "left";
      else continue;
    }
    if (b[side]) continue;
    used.add(c.hi);
    const h = { ...hands[c.hi], assignedPose: c.pi };
    b[side] = h;
    b.list.push(h);
  }
  return buckets;
}

export function wristPoints(imageLm) {
  return {
    leftWrist: visPoint(imageLm, imageLm, POSE.leftWrist, 0.15),
    rightWrist: visPoint(imageLm, imageLm, POSE.rightWrist, 0.15),
  };
}

/**
 * Stable per-person track IDs across frames using image centroid + proportion continuity.
 */
export class PersonTracker {
  constructor({ maxPeople = MAX_POSES, maxMissMs = 700 } = {}) {
    this.maxPeople = maxPeople;
    this.maxMissMs = maxMissMs;
    this.nextId = 1;
    this.tracks = [];
  }

  update(t, detections = []) {
    const det = detections.slice(0, this.maxPeople).map((d, i) => ({
      ...d,
      index: d.index ?? i,
      centroid: d.centroid || imageCentroid(d.imageLm),
      proportions: d.proportions || null,
    }));
    const usedDet = new Set();
    const usedTr = new Set();
    const pairs = [];
    for (const tr of this.tracks) {
      for (const d of det) {
        const dc = Math.hypot((tr.centroid?.x || 0) - d.centroid.x, (tr.centroid?.y || 0) - d.centroid.y);
        const ps = tr.proportions && d.proportions ? proportionScore(tr.proportions, d.proportions) : 0.5;
        const cost = dc + (1 - ps) * 0.35;
        pairs.push({ tr, d, cost, dc, ps });
      }
    }
    pairs.sort((a, b) => a.cost - b.cost);
    const assigns = [];
    for (const p of pairs) {
      if (usedTr.has(p.tr.id) || usedDet.has(p.d.index)) continue;
      if (p.dc > 0.45 && p.ps < 0.55) continue;
      usedTr.add(p.tr.id);
      usedDet.add(p.d.index);
      assigns.push(p);
    }
    const next = [];
    for (const p of assigns) {
      next.push({
        ...p.tr,
        ...p.d,
        id: p.tr.id,
        lastSeen: t,
        missed: 0,
        centroid: p.d.centroid,
        proportions: p.d.proportions || p.tr.proportions,
      });
    }
    for (const d of det) {
      if (usedDet.has(d.index)) continue;
      next.push({
        ...d,
        id: `t${this.nextId++}`,
        lastSeen: t,
        missed: 0,
      });
    }
    for (const tr of this.tracks) {
      if (usedTr.has(tr.id)) continue;
      if (t - tr.lastSeen <= this.maxMissMs) {
        next.push({ ...tr, missed: (tr.missed || 0) + 1 });
      }
    }
    this.tracks = next;
    // Keep briefly-missed tracks so IDs stay stable across a dropped frame.
    return this.tracks;
  }
}

/** May this person emit MC² actions? Unknown and unchecked profiles never route. */
export function personMayRoute({ match, profile, enabled, testMode, pointerSuppressed } = {}) {
  if (pointerSuppressed) return false;
  if (!match || match.status !== "matched" || !profile) return false;
  if (profile.hasControl === false) return false;
  if (!(enabled || testMode)) return false;
  return true;
}

export { signaturePointsFrom, visibility };


export const DRIVER = { idleMs: 1000, takeoverMs: 250 };

/**
 * One shared cursor / function set. Eligible people (ticked, recognised, personally
 * activated) may drive it. The current driver keeps it until idle ~1s or dropout;
 * the next claimant waits takeoverMs (~250ms). Inputs are never blended.
 */
export class SharedDriver {
  constructor(cfg = DRIVER) {
    this.idleMs = cfg.idleMs ?? DRIVER.idleMs;
    this.takeoverMs = cfg.takeoverMs ?? DRIVER.takeoverMs;
    this.driverId = null;
    this.driverProfileId = null;
    this.lastActiveAt = 0;
    this.pending = null;
    this.releasedAt = null;
  }

  reset() {
    this.driverId = null;
    this.driverProfileId = null;
    this.lastActiveAt = 0;
    this.pending = null;
    this.releasedAt = null;
  }

  release(reason) {
    const prev = { trackId: this.driverId, profileId: this.driverProfileId };
    this.driverId = null;
    this.driverProfileId = null;
    this.pending = null;
    return prev.trackId ? { type: "released", ...prev, reason } : null;
  }

  update(t, candidates = []) {
    const events = [];
    const byId = new Map(candidates.map((c) => [c.trackId, c]));

    if (this.driverId && !byId.has(this.driverId)) {
      const ev = this.release("dropout");
      if (ev) events.push(ev);
      this.releasedAt = t;
    }

    const driver = this.driverId ? byId.get(this.driverId) : null;
    if (driver?.observed) this.lastActiveAt = t;
    const driverBusy = !!(driver && (driver.observed || t - this.lastActiveAt < this.idleMs));

    // Busy driver: no blending, ignore other claimants.
    if (driverBusy) {
      this.pending = null;
      return { driverId: this.driverId, driverProfileId: this.driverProfileId, events };
    }

    const claimants = candidates.filter((c) => c.observed);
    if (!claimants.length) {
      this.pending = null;
      if (this.driverId && t - this.lastActiveAt >= this.idleMs) {
        const ev = this.release("idle");
        if (ev) events.push(ev);
        this.releasedAt = t;
      }
      return { driverId: this.driverId, driverProfileId: this.driverProfileId, events };
    }

    const pick = (this.pending && claimants.find((c) => c.trackId === this.pending.trackId)) || claimants[0];
    if (!this.pending || this.pending.trackId !== pick.trackId) {
      this.pending = { trackId: pick.trackId, since: t };
    }
    // First grab of a session is immediate; any later takeover (after idle or dropout) waits.
    const delay = (this.driverId || this.releasedAt != null) ? this.takeoverMs : 0;
    if (t - this.pending.since >= delay) {
      const from = this.driverId;
      this.driverId = pick.trackId;
      this.driverProfileId = pick.profileId;
      this.lastActiveAt = t;
      this.pending = null;
      this.releasedAt = null;
      events.push({ type: "passed", trackId: pick.trackId, profileId: pick.profileId, name: pick.name, color: pick.color, from });
    }
    return { driverId: this.driverId, driverProfileId: this.driverProfileId, events };
  }
}

export function tickedProfileCount(profiles) {
  return (profiles || []).filter((p) => p.hasControl !== false).length;
}

export function clampedPoseCount(profiles, { min = 1, max = 4 } = {}) {
  const n = tickedProfileCount(profiles);
  return Math.max(min, Math.min(max, n || 1));
}

export const POWER = {
  idleFps: 10,
  activeFps: 30,
  saverFps: 6,
  drawFps: 15,
  inferBudgetMs: 40,
};

/** Inference interval in ms from power state. Steps down when last infer exceeded budget. */
export function inferenceIntervalMs({ anyOn, moving, saver, lastInferMs, hidden } = {}, cfg = POWER) {
  if (hidden) return 1000;
  if (saver) return Math.round(1000 / (cfg.saverFps || 6));
  let fps = anyOn && moving ? cfg.activeFps : cfg.idleFps;
  if (lastInferMs && lastInferMs > cfg.inferBudgetMs) {
    const over = lastInferMs / cfg.inferBudgetMs;
    fps = Math.max(cfg.idleFps / 2, fps / Math.min(over, 2.5));
  }
  return Math.round(1000 / fps);
}

export function wristsVisible(imageLm) {
  const l = visPoint(imageLm, imageLm, 15, 0.25);
  const r = visPoint(imageLm, imageLm, 16, 0.25);
  return !!(l || r);
}

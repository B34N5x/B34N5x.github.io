/* MC² by B34N5 — My Gestures recorder. © B34N5 2026 */

import { dist2, clamp } from "./gestures.js";
import { signaturePointsFrom } from "./body3d.js";

export const RECORDER = {
  takeMs: 1500,
  takesNeeded: 3,
  matchThreshold: 0.62,
};

export function skeletonFromFrame(body, hands) {
  const pts = {};
  if (body?.head) pts.head = { x: body.head.x, y: body.head.y };
  if (body?.midShoulder) pts.midShoulder = { x: body.midShoulder.x, y: body.midShoulder.y };
  if (body?.midHip) pts.midHip = { x: body.midHip.x, y: body.midHip.y };
  if (body?.leftHand) pts.leftHand = { x: body.leftHand.x, y: body.leftHand.y };
  if (body?.rightHand) pts.rightHand = { x: body.rightHand.x, y: body.rightHand.y };
  if (body?.leftFoot) pts.leftFoot = { x: body.leftFoot.x, y: body.leftFoot.y };
  if (body?.rightFoot) pts.rightFoot = { x: body.rightFoot.x, y: body.rightFoot.y };
  if (hands?.left?.indexTip) pts.leftIndex = { x: hands.left.indexTip.x, y: hands.left.indexTip.y };
  if (hands?.right?.indexTip) pts.rightIndex = { x: hands.right.indexTip.x, y: hands.right.indexTip.y };
  if (hands?.left?.pose) pts.leftPose = hands.left.pose;
  if (hands?.right?.pose) pts.rightPose = hands.right.pose;
  return pts;
}

export function frameDistance(a, b) {
  const keys = ["head", "midShoulder", "midHip", "leftHand", "rightHand", "leftFoot", "rightFoot", "leftIndex", "rightIndex"];
  let sum = 0;
  let n = 0;
  for (const k of keys) {
    if (a?.[k] && b?.[k] && typeof a[k] === "object" && "x" in a[k]) {
      sum += dist2(a[k], b[k]);
      n += 1;
    }
  }
  if (!n) return 1;
  return sum / n;
}

export function sequenceScore(liveFrames, takes) {
  if (!liveFrames?.length || !takes?.length) return 0;
  const scores = takes.map((take) => compareSeq(liveFrames, take.frames || take));
  return Math.max(...scores);
}

function compareSeq(a, b) {
  if (!a.length || !b.length) return 0;
  const n = Math.min(a.length, b.length, 20);
  const sa = downsample(a, n);
  const sb = downsample(b, n);
  let err = 0;
  for (let i = 0; i < n; i++) err += frameDistance(sa[i], sb[i]);
  const mean = err / n;
  return clamp(1 - mean / 0.25, 0, 1);
}

function downsample(frames, n) {
  if (frames.length <= n) return frames;
  const out = [];
  for (let i = 0; i < n; i++) out.push(frames[Math.floor((i * (frames.length - 1)) / (n - 1))]);
  return out;
}

export class GestureRecorder {
  constructor(cfg = RECORDER) {
    this.cfg = cfg;
    this.name = "";
    this.action = "left-click";
    this.takes = [];
    this.current = null;
    this.phase = "idle"; // idle | recording | ready | trying
    this.tryFrames = [];
    this.lastScore = 0;
  }

  startTake(t) {
    if (this.takes.length >= this.cfg.takesNeeded) return false;
    this.phase = "recording";
    this.current = { startedAt: t, frames: [] };
    return true;
  }

  push(t, skeleton) {
    if (this.phase === "recording" && this.current) {
      this.current.frames.push({ t, ...skeleton });
      if (t - this.current.startedAt >= this.cfg.takeMs) return this.finishTake(t);
    } else if (this.phase === "trying") {
      this.tryFrames.push({ t, ...skeleton });
      if (this.tryFrames.length > 45) this.tryFrames.shift();
      this.lastScore = sequenceScore(this.tryFrames, this.takes);
    }
    return null;
  }

  finishTake() {
    if (!this.current) return null;
    this.takes.push({ frames: this.current.frames, duration: this.current.frames.at(-1)?.t - this.current.startedAt });
    this.current = null;
    this.phase = this.takes.length >= this.cfg.takesNeeded ? "ready" : "idle";
    return this.takes.length;
  }

  startTry() {
    if (this.takes.length < 1) return false;
    this.phase = "trying";
    this.tryFrames = [];
    this.lastScore = 0;
    return true;
  }

  resetTakes() {
    this.takes = [];
    this.current = null;
    this.phase = "idle";
    this.tryFrames = [];
    this.lastScore = 0;
  }

  toGesture() {
    return {
      id: `g-${Date.now().toString(36)}`,
      name: this.name || "Untitled gesture",
      action: this.action,
      takes: this.takes.map((t) => ({ duration: t.duration, frames: t.frames })),
      createdAt: new Date().toISOString(),
    };
  }
}

export function replayFrame(takes, t, loopMs) {
  if (!takes?.length) return null;
  const take = takes[0];
  const frames = take.frames || take;
  if (!frames.length) return null;
  const start = frames[0].t || 0;
  const dur = (frames.at(-1).t || start) - start || 1;
  const u = ((t % (loopMs || dur)) / (loopMs || dur)) * dur;
  let best = frames[0];
  for (const f of frames) {
    if ((f.t || 0) - start <= u) best = f;
  }
  return best;
}


/** Compact body-relative signature of a held pose / body position. */
export function poseSignatureFrom(analysis3d, hands, body) {
  const frame = analysis3d?.frame;
  const points = {};
  const take = (name, p) => {
    if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
      points[name] = { x: p.x, y: p.y, z: p.z || 0 };
    }
  };
  const from3d = analysis3d?.signaturePoints || (frame?.ok ? signaturePointsFrom(analysis3d.worldLm, analysis3d.imageLm, frame) : {});
  for (const [k, v] of Object.entries(from3d || {})) take(k, v);
  if (body) {
    if (!points.head && body.head) take("head", body.head);
    if (!points.midShoulder && body.midShoulder) take("midShoulder", body.midShoulder);
    if (!points.midHip && body.midHip) take("midHip", body.midHip);
    if (!points.leftHand && body.leftHand) take("leftHand", body.leftHand);
    if (!points.rightHand && body.rightHand) take("rightHand", body.rightHand);
  }
  return {
    posture: analysis3d?.posture?.posture || "unknown",
    hands: { left: hands?.left?.pose || null, right: hands?.right?.pose || null },
    points,
  };
}

export function signatureScore(a, b) {
  if (!a || !b) return 0;
  const keys = new Set([...Object.keys(a.points || {}), ...Object.keys(b.points || {})]);
  let sum = 0;
  let n = 0;
  for (const k of keys) {
    const pa = a.points?.[k];
    const pb = b.points?.[k];
    if (!pa || !pb) continue;
    const d = Math.hypot(pa.x - pb.x, pa.y - pb.y, (pa.z || 0) - (pb.z || 0));
    sum += d;
    n += 1;
  }
  if (!n) return 0;
  const geom = clamp(1 - (sum / n) / 0.45, 0, 1);
  const hands = (a.hands?.left === b.hands?.left ? 0.5 : 0) + (a.hands?.right === b.hands?.right ? 0.5 : 0);
  return clamp(geom * 0.75 + hands * 0.25, 0, 1);
}

export function bestCustomMatch(liveSig, gestures, posture, threshold = 0.82) {
  let best = null;
  let score = 0;
  for (const g of gestures || []) {
    if (g.kind && g.kind !== "held-pose") continue;
    if (!g.signature) continue;
    if ((g.posture || "standing") !== (posture || "standing")) continue;
    const s = signatureScore(liveSig, g.signature);
    if (s > score) {
      score = s;
      best = g;
    }
  }
  if (!best || score < threshold) return null;
  return { ...best, matchScore: score };
}

/**
 * Hold-this-pose capture for self-mapping (one stable hold, then Got it).
 * phase: idle | hold | gotit
 */
export class HeldPoseCapture {
  constructor({ holdMs = 1500, maxMs = 3000, decay = 1.6 } = {}) {
    this.holdMs = holdMs;
    this.maxMs = maxMs;
    this.decay = decay;
    this.phase = "idle";
    this.stableMs = 0;
    this.startedAt = 0;
    this.frames = [];
    this.signature = null;
    this.progress = 0;
  }

  start(t) {
    this.phase = "hold";
    this.stableMs = 0;
    this.startedAt = t;
    this.frames = [];
    this.signature = null;
    this.progress = 0;
    return this.snapshot(t);
  }

  reset() {
    this.phase = "idle";
    this.stableMs = 0;
    this.frames = [];
    this.signature = null;
    this.progress = 0;
  }

  update(t, { visible, still, signature }, dt) {
    if (this.phase !== "hold") return this.snapshot(t);
    const ok = !!visible && still !== false && !!signature;
    if (ok) {
      this.stableMs += dt;
      this.frames.push({ t, signature });
    } else {
      this.stableMs = Math.max(0, this.stableMs - dt * this.decay);
    }
    this.progress = Math.min(1, this.stableMs / this.holdMs);
    if (this.stableMs >= this.holdMs) {
      this.phase = "gotit";
      this.signature = averageSignatures(this.frames.map((f) => f.signature));
      this.progress = 1;
    } else if (t - this.startedAt >= this.maxMs && this.stableMs < this.holdMs) {
      // stay in hold; caller may show a hint. Do not force-fail.
    }
    return this.snapshot(t);
  }

  snapshot(t) {
    return {
      phase: this.phase,
      progress: this.progress,
      stableMs: this.stableMs,
      signature: this.signature,
      t,
    };
  }
}

function averageSignatures(list) {
  const pts = {};
  const counts = {};
  const hands = { left: {}, right: {} };
  let posture = "unknown";
  for (const s of list || []) {
    if (!s) continue;
    if (s.posture && s.posture !== "unknown") posture = s.posture;
    for (const [k, p] of Object.entries(s.points || {})) {
      if (!pts[k]) pts[k] = { x: 0, y: 0, z: 0 };
      pts[k].x += p.x; pts[k].y += p.y; pts[k].z += p.z || 0;
      counts[k] = (counts[k] || 0) + 1;
    }
    if (s.hands?.left) hands.left[s.hands.left] = (hands.left[s.hands.left] || 0) + 1;
    if (s.hands?.right) hands.right[s.hands.right] = (hands.right[s.hands.right] || 0) + 1;
  }
  const points = {};
  for (const [k, p] of Object.entries(pts)) {
    const n = counts[k] || 1;
    points[k] = { x: p.x / n, y: p.y / n, z: p.z / n };
  }
  const mode = (obj) => Object.entries(obj).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  return { posture, hands: { left: mode(hands.left), right: mode(hands.right) }, points };
}

export function heldPoseToGesture({ name, action, keys, posture, signature }) {
  return {
    id: `h-${Date.now().toString(36)}`,
    kind: "held-pose",
    name: name || "Untitled pose",
    action,
    keys: keys || null,
    posture: posture || signature?.posture || "standing",
    signature,
    createdAt: new Date().toISOString(),
  };
}

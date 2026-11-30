/* MC² by B34N5 — gesture logic for the DUM-E=MC² device (no I/O). © B34N5 2026 */

export const CONFIG = {
  calibSteadyMs: 2000,
  trackingLostMs: 3000,
  pointHoldMs: 600,
  fistHoldMs: 400,
  bothHandsSyncMs: 300,
  doubleOpenWindowMs: 1500,
  cooldownMs: 1000,
  beatIgnoreMs: 150,
  multiOpenWindowMs: 4000,
  multiOpenLimit: 3,
  stillnessAfterToggleMs: 1000,
  lockLiftAfterPauseMs: 1000,
  lockLiftAfterEndMs: 2000,
  bodyStillPx: 0.018,
  exerciseMotionPx: 0.045,
  fistOpennessMax: 1.35,
  openOpennessMin: 1.85,
  fistCurlMax: 0.55,
  openCurlMin: 0.78,
  pointIndexMin: 0.75,
  pointOtherMax: 0.55,
  punchMsMin: 80,
  punchMsMax: 280,
  punchZSpeed: 0.55,
  punchScaleSpeed: 0.9,
  zoomHorizRatio: 1.6,
  scrollVertRatio: 1.15,
  levelSlop: 0.22,
  smootherAlpha: 0.35,
  visMin: 0.35,
  visMinTip: 0.18,
  poseFistSpreadMax: 0.42,
  poseOpenSpreadMin: 0.55,
  posePointRatio: 1.25,
};

export function dist(a, b) {
  if (!a || !b) return Infinity;
  const dx = (a.x ?? 0) - (b.x ?? 0);
  const dy = (a.y ?? 0) - (b.y ?? 0);
  const dz = (a.z ?? 0) - (b.z ?? 0);
  return Math.hypot(dx, dy, dz);
}

export function dist2(a, b) {
  if (!a || !b) return Infinity;
  const dx = (a.x ?? 0) - (b.x ?? 0);
  const dy = (a.y ?? 0) - (b.y ?? 0);
  return Math.hypot(dx, dy);
}

export function mean(points) {
  const pts = points.filter(Boolean);
  if (!pts.length) return null;
  const acc = { x: 0, y: 0, z: 0 };
  for (const p of pts) {
    acc.x += p.x ?? 0;
    acc.y += p.y ?? 0;
    acc.z += p.z ?? 0;
  }
  const n = pts.length;
  return { x: acc.x / n, y: acc.y / n, z: acc.z / n };
}

export function palmCentroid(lm) {
  if (!lm) return null;
  const pts = [0, 5, 9, 13, 17].map((i) => lm[i]).filter(Boolean);
  if (pts.length >= 3) return mean(pts);
  return lm[0] || null;
}

export function visibility(p) {
  if (!p) return 0;
  return p.visibility ?? p.presence ?? 1;
}

/** Finger curl 0 = fully curled, 1 = fully extended, using tip vs MCP vs wrist. */
export function fingerCurl(lm, tip, pip, mcp) {
  if (!lm?.[tip] || !lm?.[mcp] || !lm?.[0]) return 0;
  const palm = dist2(lm[0], lm[9] || lm[mcp]) || 0.001;
  const ext = dist2(lm[tip], lm[mcp]) / palm;
  // Extended index is typically ~1.1–1.5 palm lengths; curled ~0.3–0.6
  return clamp((ext - 0.35) / 1.0, 0, 1);
}

export function handOpenness(lm) {
  if (!lm?.[0] || !lm?.[9]) return 0;
  const palm = dist2(lm[0], lm[9]) || 0.001;
  const tips = [4, 8, 12, 16, 20].reduce((s, i) => s + dist2(lm[i], lm[0]), 0) / 5;
  return tips / palm;
}

export function palmFacingCamera(lm) {
  if (!lm?.[0] || !lm?.[5] || !lm?.[17]) return 0.5;
  // Approximate palm normal z from two palm vectors. In image space, a face-on
  // palm has a large 2d area relative to bone lengths.
  const a = { x: (lm[5].x ?? 0) - (lm[0].x ?? 0), y: (lm[5].y ?? 0) - (lm[0].y ?? 0) };
  const b = { x: (lm[17].x ?? 0) - (lm[0].x ?? 0), y: (lm[17].y ?? 0) - (lm[0].y ?? 0) };
  const cross = a.x * b.y - a.y * b.x;
  const area = Math.abs(cross);
  const palm = dist2(lm[0], lm[9]) || 0.001;
  return clamp(area / (palm * palm * 0.9), 0, 1);
}

export function classifyHand(landmarks, score = 1) {
  const empty = {
    pose: "unknown",
    openness: 0,
    confidence: 0,
    indexTip: null,
    wrist: null,
    curl: { thumb: 0, index: 0, middle: 0, ring: 0, pinky: 0 },
    facing: 0,
    palmSize: 0,
    score: score || 0,
  };
  if (!landmarks || landmarks.length < 21) return empty;
  const curl = {
    thumb: fingerCurl(landmarks, 4, 3, 2),
    index: fingerCurl(landmarks, 8, 6, 5),
    middle: fingerCurl(landmarks, 12, 10, 9),
    ring: fingerCurl(landmarks, 16, 14, 13),
    pinky: fingerCurl(landmarks, 20, 18, 17),
  };
  const openness = handOpenness(landmarks);
  const facing = palmFacingCamera(landmarks);
  const others = (curl.middle + curl.ring + curl.pinky) / 3;
  const palmSize = dist2(landmarks[0], landmarks[9]) || 0;
  let pose = "other";
  let confidence = 0.4 * (score || 0);

  const isFist = openness <= CONFIG.fistOpennessMax && others <= CONFIG.fistCurlMax && curl.index <= 0.6;
  const isOpen = openness >= CONFIG.openOpennessMin && others >= CONFIG.openCurlMin && curl.index >= 0.7;
  const isPoint = curl.index >= CONFIG.pointIndexMin && others <= CONFIG.pointOtherMax;

  if (isFist && !isOpen && !isPoint) {
    pose = "fist";
    confidence = clamp(0.45 + (CONFIG.fistOpennessMax - openness) * 0.4 + (0.55 - others) * 0.4, 0, 1) * (score || 1);
  } else if (isPoint && !isOpen) {
    pose = "point";
    confidence = clamp(0.4 + (curl.index - others) * 0.7, 0, 1) * (score || 1);
  } else if (isOpen && !isFist) {
    pose = "open";
    confidence = clamp(0.4 + (openness - CONFIG.openOpennessMin) * 0.3 + others * 0.3 + facing * 0.2, 0, 1) * (score || 1);
  } else {
    confidence = 0.25 * (score || 0);
  }

  return {
    pose,
    openness,
    confidence: clamp(confidence, 0, 1),
    indexTip: landmarks[8] || null,
    wrist: landmarks[0] || null,
    centroid: palmCentroid(landmarks),
    landmarks,
    tipVisibility: landmarks[8]?.visibility ?? 1,
    curl,
    facing,
    palmSize,
    score: score || 0,
    source: "hand",
  };
}

export const POSE = {
  nose: 0,
  leftShoulder: 11,
  rightShoulder: 12,
  leftElbow: 13,
  rightElbow: 14,
  leftWrist: 15,
  rightWrist: 16,
  leftPinky: 17,
  rightPinky: 18,
  leftIndex: 19,
  rightIndex: 20,
  leftThumb: 21,
  rightThumb: 22,
  leftHip: 23,
  rightHip: 24,
  leftAnkle: 27,
  rightAnkle: 28,
  leftFoot: 31,
  rightFoot: 32,
};

export function posePoint(lm, i) {
  const p = lm?.[i];
  if (!p || visibility(p) < CONFIG.visMin) return null;
  return p;
}

export function assessBody(poseLandmarks, prevBody = null, dtMs = 33) {
  const lm = poseLandmarks || [];
  const nose = posePoint(lm, POSE.nose);
  const lShoulder = posePoint(lm, POSE.leftShoulder);
  const rShoulder = posePoint(lm, POSE.rightShoulder);
  const lWrist = posePoint(lm, POSE.leftWrist);
  const rWrist = posePoint(lm, POSE.rightWrist);
  const lHip = posePoint(lm, POSE.leftHip);
  const rHip = posePoint(lm, POSE.rightHip);
  const lAnkle = posePoint(lm, POSE.leftAnkle);
  const rAnkle = posePoint(lm, POSE.rightAnkle);
  const lFoot = posePoint(lm, POSE.leftFoot) || lAnkle;
  const rFoot = posePoint(lm, POSE.rightFoot) || rAnkle;
  const midHip = mean([lHip, rHip]);
  const midShoulder = mean([lShoulder, rShoulder]);
  const head = nose || midShoulder;
  const inFrame = {
    head: !!head,
    leftHand: !!lWrist,
    rightHand: !!rWrist,
    leftFoot: !!(lFoot || lAnkle),
    rightFoot: !!(rFoot || rAnkle),
  };
  const allInFrame = inFrame.head && inFrame.leftHand && inFrame.rightHand && inFrame.leftFoot && inFrame.rightFoot;

  const shoulderY = midShoulder ? midShoulder.y : 0.35;
  const hipY = midHip ? midHip.y : 0.65;
  const bandTop = Math.min(shoulderY, hipY) - 0.04;
  const bandBot = Math.max(shoulderY, hipY) + 0.08;
  const wristInBand = (w) => w && w.y >= bandTop && w.y <= bandBot;
  const handsInBand = wristInBand(lWrist) && wristInBand(rWrist);

  const shoulderWidth = lShoulder && rShoulder ? dist2(lShoulder, rShoulder) : 0;
  const wristSpanH = lWrist && rWrist ? Math.abs(lWrist.x - rWrist.x) : 0;
  const wristSpanV = lWrist && rWrist ? Math.abs(lWrist.y - rWrist.y) : 0;
  const wristsLevel = lWrist && rWrist ? Math.abs(lWrist.y - rWrist.y) / Math.max(shoulderWidth, 0.05) : 99;
  const wristsStacked = lWrist && rWrist ? Math.abs(lWrist.x - rWrist.x) / Math.max(shoulderWidth, 0.05) : 99;

  let travel = 0;
  if (prevBody?.midHip && midHip) travel = dist2(midHip, prevBody.midHip);
  if (prevBody?.midShoulder && midShoulder) travel = Math.max(travel, dist2(midShoulder, prevBody.midShoulder));
  const speed = dtMs > 0 ? travel / (dtMs / 1000) : 0;
  // Normalise roughly to "body-heights per second" using shoulder width as scale
  const scale = Math.max(shoulderWidth, 0.12);
  const normSpeed = speed / scale;
  const bodyStill = travel < CONFIG.bodyStillPx;
  const exerciseMotion = travel > CONFIG.exerciseMotionPx || normSpeed > 1.8;

  return {
    head, leftHand: lWrist, rightHand: rWrist, leftFoot: lFoot, rightFoot: rFoot,
    midHip, midShoulder, inFrame, allInFrame, handsInBand,
    shoulderWidth, wristSpanH, wristSpanV, wristsLevel, wristsStacked,
    bodyStill, exerciseMotion, travel, normSpeed, shoulderY, hipY,
  };
}

export function detectArmSpread(body) {
  if (!body?.leftHand || !body?.rightHand || !body.shoulderWidth) {
    return { mode: null, zoomDelta: 0, scrollDelta: 0, span: 0, confidence: 0 };
  }
  const sw = body.shoulderWidth;
  const hRatio = body.wristSpanH / sw;
  const vRatio = body.wristSpanV / sw;
  if (hRatio >= CONFIG.zoomHorizRatio && body.wristsLevel <= CONFIG.levelSlop * 2) {
    // Mid span ~ 2.2 shoulder widths; wider = zoom in, narrower (but still wide) = zoom out
    const mid = 2.2;
    const zoomDelta = clamp((hRatio - mid) * 0.6, -1.5, 1.5);
    return { mode: "zoom", zoomDelta, scrollDelta: 0, span: hRatio, confidence: clamp((hRatio - 1.4) / 1.2, 0, 1) };
  }
  if (vRatio >= CONFIG.scrollVertRatio && body.wristsStacked <= 1.1) {
    // Sign: if left wrist is higher (smaller y) than right, scroll up when the pair leans, else use midpoint travel later.
    // Default: higher hand side doesn't matter; scroll direction from which wrist is lower (positive y = scroll down).
    const midY = (body.leftHand.y + body.rightHand.y) / 2;
    const scrollDelta = (midY - 0.5) * 2; // -1 up, +1 down around mid-frame
    return { mode: "scroll", zoomDelta: 0, scrollDelta, span: vRatio, confidence: clamp((vRatio - 1.0) / 1.2, 0, 1) };
  }
  return { mode: null, zoomDelta: 0, scrollDelta: 0, span: Math.max(hRatio, vRatio), confidence: 0 };
}

export function detectPunch(history, now) {
  // history: [{t, fist, wrist, palmSize}] most recent last
  if (!history || history.length < 3) return { punch: false, confidence: 0 };
  const cur = history[history.length - 1];
  if (!cur?.fist || !cur.wrist) return { punch: false, confidence: 0 };
  let start = null;
  for (let i = history.length - 2; i >= 0; i--) {
    const h = history[i];
    if (!h.fist || !h.wrist) break;
    if (now - h.t > CONFIG.punchMsMax) break;
    start = h;
    if (now - h.t >= CONFIG.punchMsMin) {
      // keep earliest within window
    }
  }
  if (!start) return { punch: false, confidence: 0 };
  const dt = (cur.t - start.t) / 1000;
  if (dt <= 0 || (cur.t - start.t) < CONFIG.punchMsMin || (cur.t - start.t) > CONFIG.punchMsMax) {
    return { punch: false, confidence: 0 };
  }
  // MediaPipe z: smaller (more negative) is closer to the camera
  const zSpeed = (start.wrist.z - cur.wrist.z) / dt;
  const scaleSpeed = start.palmSize > 0 ? ((cur.palmSize - start.palmSize) / start.palmSize) / dt : 0;
  const toward = zSpeed >= CONFIG.punchZSpeed || scaleSpeed >= CONFIG.punchScaleSpeed;
  if (!toward) return { punch: false, confidence: 0 };
  const confidence = clamp(Math.max(zSpeed / 1.5, scaleSpeed / 2), 0, 1);
  return { punch: true, confidence, zSpeed, scaleSpeed };
}

export class Smoother {
  constructor(alpha = CONFIG.smootherAlpha) {
    this.alpha = alpha;
    this.x = null;
    this.y = null;
  }
  reset() {
    this.x = this.y = null;
  }
  push(pt) {
    if (!pt) return this.x == null ? null : { x: this.x, y: this.y };
    if (this.x == null) {
      this.x = pt.x;
      this.y = pt.y;
      return { x: this.x, y: this.y };
    }
    this.x = this.alpha * pt.x + (1 - this.alpha) * this.x;
    this.y = this.alpha * pt.y + (1 - this.alpha) * this.y;
    return { x: this.x, y: this.y };
  }
}

export class Calibration {
  constructor(cfg = CONFIG) {
    this.cfg = cfg;
    this.visible = true;
    this.steadySince = null;
    this.lostSince = null;
    this.ready = false;
    this.manualShow = false;
  }
  requestShow() {
    this.manualShow = true;
    this.visible = true;
  }
  update(t, body) {
    const ok = !!body?.allInFrame;
    if (ok) {
      this.lostSince = null;
      const still = body.bodyStill !== false;
      if (still) {
        if (this.steadySince == null) this.steadySince = t;
        if (t - this.steadySince >= this.cfg.calibSteadyMs) {
          this.ready = true;
          if (!this.manualShow) this.visible = false;
        }
      } else {
        this.steadySince = null;
      }
    } else {
      this.steadySince = null;
      if (this.lostSince == null) this.lostSince = t;
      if (this.ready && t - this.lostSince >= this.cfg.trackingLostMs) {
        this.visible = true;
        this.manualShow = false;
      } else if (!this.ready) {
        this.visible = true;
      }
    }
    if (this.manualShow) this.visible = true;
    const parts = body?.inFrame || {};
    const green = ok && this.steadySince != null && t - this.steadySince >= this.cfg.calibSteadyMs;
    return {
      visible: this.visible,
      ready: this.ready,
      green,
      progress: ok && this.steadySince != null ? clamp((t - this.steadySince) / this.cfg.calibSteadyMs, 0, 1) : 0,
      parts,
      lostMs: this.lostSince != null ? t - this.lostSince : 0,
    };
  }
  hideManual() {
    this.manualShow = false;
    if (this.ready) this.visible = false;
  }
}

export class VideoLock {
  constructor(cfg = CONFIG) {
    this.cfg = cfg;
    this.pausedAt = null;
    this.endedAt = null;
    this.wasPlaying = false;
  }
  update(t, video = {}) {
    const playing = !!video.playing && !video.paused && !video.ended;
    const interactive = video.interactive !== false; // default on for unknown
    if (playing) {
      this.pausedAt = null;
      this.endedAt = null;
      this.wasPlaying = true;
    } else if (video.paused && this.wasPlaying && this.pausedAt == null && !video.ended) {
      this.pausedAt = t;
    } else if (video.ended && this.wasPlaying && this.endedAt == null) {
      this.endedAt = t;
      this.pausedAt = null;
    }
    if (!playing && !video.paused && !video.ended) {
      // closed / idle
      if (this.wasPlaying && this.endedAt == null && this.pausedAt == null) this.endedAt = t;
    }

    let locked = false;
    let reason = null;
    let liftsInMs = 0;
    if (playing && interactive) {
      locked = true;
      reason = "interactive-video";
    } else if (this.pausedAt != null) {
      const remain = this.cfg.lockLiftAfterPauseMs - (t - this.pausedAt);
      if (remain > 0) {
        locked = true;
        reason = "pause-grace";
        liftsInMs = remain;
      } else {
        this.pausedAt = null;
        this.wasPlaying = false;
      }
    } else if (this.endedAt != null) {
      const remain = this.cfg.lockLiftAfterEndMs - (t - this.endedAt);
      if (remain > 0) {
        locked = true;
        reason = "end-grace";
        liftsInMs = remain;
      } else {
        this.endedAt = null;
        this.wasPlaying = false;
      }
    }
    return { locked, reason, liftsInMs, playing, interactive: !!interactive };
  }
  reset() {
    this.pausedAt = this.endedAt = null;
    this.wasPlaying = false;
  }
}

/**
 * Fist-open toggle machine.
 * ON: both fists held ~0.4s, then both open together, TWICE within 1.5s.
 * OFF / panic: the same cycle once (while already on).
 * Video lock + backup filters apply to both.
 */
export class ToggleMachine {
  constructor(cfg = CONFIG) {
    this.cfg = cfg;
    this.enabled = false;
    this.cooldownUntil = 0;
    this.fistHoldStart = null;
    this.fistReady = false;
    this.openStartedAt = null;
    this.dualOpens = []; // timestamps of accepted dual-open events (pre-filter)
    this.openHistory = []; // all dual-open attempts, for the 3-in-4s filter
    this.pending = null; // { dir: 'on'|'off', at, kind }
    this.lastEvent = null;
  }

  resetSession() {
    this.enabled = false;
    this.cooldownUntil = 0;
    this.fistHoldStart = null;
    this.fistReady = false;
    this.openStartedAt = null;
    this.dualOpens = [];
    this.openHistory = [];
    this.pending = null;
  }

  update(t, sample) {
    const cfg = this.cfg;
    const events = [];
    const lock = sample.lock || { locked: false };
    const bothFists = !!sample.bothFists;
    const bothOpen = !!sample.bothOpen;
    const synced = sample.handsSynced !== false;
    const inBand = sample.handsInBand !== false;
    const still = sample.bodyStill !== false;
    const exercise = !!sample.exerciseMotion;
    const nearBeat = !!sample.nearBeat;

    // Track fist hold
    if (bothFists && synced && inBand) {
      if (this.fistHoldStart == null) this.fistHoldStart = t;
      if (t - this.fistHoldStart >= cfg.fistHoldMs) this.fistReady = true;
      this.openStartedAt = null;
    } else if (bothOpen && synced && inBand && this.fistReady) {
      if (this.openStartedAt == null) this.openStartedAt = t;
      // Dual open is instant once both are open after a ready fist
      const dualOpen = true;
      this.fistReady = false;
      this.fistHoldStart = null;
      this.openStartedAt = null;
      if (dualOpen) {
        this.openHistory.push(t);
        const filtered = this._filterOpen(t, { lock, exercise, nearBeat, still });
        if (filtered) {
          events.push({ type: "dual-open-ignored", reason: filtered, t });
        } else {
          this.dualOpens.push(t);
          events.push({ type: "dual-open", t });
          this._considerToggle(t, still, events);
        }
      }
    } else {
      if (!bothFists) {
        // lost fists before open — cancel hold if they left the pose without opening together
        if (!bothOpen) {
          this.fistHoldStart = null;
          if (!this.fistReady) this.fistReady = false;
        }
      }
      // If fists drop without a clean open, clear ready after a beat
      if (!bothFists && !bothOpen) {
        this.fistReady = false;
        this.fistHoldStart = null;
      }
    }

    // Pending stillness gate
    if (this.pending) {
      if (exercise || !still) {
        events.push({ type: "toggle-cancelled", dir: this.pending.dir, reason: "moved", t });
        this.pending = null;
      } else if (t - this.pending.at >= cfg.stillnessAfterToggleMs) {
        this._commit(t, this.pending.dir, events);
        this.pending = null;
      }
    }

    // Expire old dual opens
    this.dualOpens = this.dualOpens.filter((ts) => t - ts <= cfg.doubleOpenWindowMs + 50);

    return {
      enabled: this.enabled,
      pending: this.pending,
      fistReady: this.fistReady,
      fistHoldMs: this.fistHoldStart != null ? t - this.fistHoldStart : 0,
      cooldownMs: Math.max(0, this.cooldownUntil - t),
      lock,
      events,
      lastEvent: this.lastEvent,
    };
  }

  _filterOpen(t, { lock, exercise, nearBeat, still }) {
    const cfg = this.cfg;
    if (lock?.locked) return lock.reason || "video-lock";
    if (t < this.cooldownUntil) return "cooldown";
    if (exercise) return "exercise-motion";
    if (nearBeat) return "beat-timing";
    // 3+ opens in 4s: only used while off, so a workout flurry cannot turn the system on.
    // When already on, a single clean open must still be able to turn everything off.
    if (!this.enabled) {
      const recent = this.openHistory.filter((ts) => t - ts <= cfg.multiOpenWindowMs);
      // current open is already in openHistory
      if (recent.length >= cfg.multiOpenLimit) return "multi-open";
    }
    return null;
  }

  _considerToggle(t, still, events) {
    const cfg = this.cfg;
    if (t < this.cooldownUntil) return;
    if (this.enabled) {
      // One accepted dual-open turns the system off (panic / normal off)
      this.pending = { dir: "off", at: t, kind: "single-open" };
      events.push({ type: "toggle-pending", dir: "off", t });
      this.dualOpens = [];
      return;
    }
    // Need two dual-opens within the window to turn on
    const recent = this.dualOpens.filter((ts) => t - ts <= cfg.doubleOpenWindowMs);
    if (recent.length >= 2) {
      this.pending = { dir: "on", at: t, kind: "double-open" };
      events.push({ type: "toggle-pending", dir: "on", t });
      this.dualOpens = [];
    }
  }

  _commit(t, dir, events) {
    this.dualOpens = [];
    this.openHistory = [];
    if (dir === "on") {
      this.enabled = true;
      this.cooldownUntil = t + this.cfg.cooldownMs;
      this.lastEvent = { type: "gestures-on", t };
      events.push(this.lastEvent);
    } else if (dir === "off") {
      this.enabled = false;
      this.cooldownUntil = t + this.cfg.cooldownMs;
      this.lastEvent = { type: "gestures-off", t, panic: true };
      events.push(this.lastEvent);
    }
  }

  /** Immediate panic: all routing off, no stillness wait. */
  panic(t) {
    this.enabled = false;
    this.pending = null;
    this.fistReady = false;
    this.fistHoldStart = null;
    this.dualOpens = [];
    this.openHistory = [];
    this.cooldownUntil = t + this.cfg.cooldownMs;
    this.lastEvent = { type: "gestures-off", t, panic: true, source: "panic" };
    return this.lastEvent;
  }
}

export function handsSynced(leftClass, rightClass, windowMs = CONFIG.bothHandsSyncMs, now, leftChangedAt, rightChangedAt) {
  if (!leftClass || !rightClass) return false;
  if (leftClass.pose !== rightClass.pose) return false;
  if (leftChangedAt == null || rightChangedAt == null) return true;
  return Math.abs(leftChangedAt - rightChangedAt) <= windowMs;
}

export function nearBeat(t, beatTimes, windowMs = CONFIG.beatIgnoreMs) {
  if (!beatTimes || !beatTimes.length) return false;
  return beatTimes.some((b) => Math.abs(t - b) <= windowMs);
}

export function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

export const ACTIONS = [
  "cursor-move",
  "hover",
  "drag-start",
  "drag-move",
  "drag-end",
  "left-click",
  "right-click",
  "scroll",
  "zoom",
  "system-on",
  "system-off",
  "panic-off",
  "key-combo",
];


export function posePointLoose(lm, i, minVis = CONFIG.visMinTip) {
  const p = lm?.[i];
  if (!p || visibility(p) < minVis) return null;
  return p;
}

export function poseHandParts(lm, side) {
  const L = side === "left";
  return {
    wrist: posePoint(lm, L ? POSE.leftWrist : POSE.rightWrist),
    elbow: posePoint(lm, L ? POSE.leftElbow : POSE.rightElbow),
    index: posePointLoose(lm, L ? POSE.leftIndex : POSE.rightIndex),
    pinky: posePointLoose(lm, L ? POSE.leftPinky : POSE.rightPinky),
    thumb: posePointLoose(lm, L ? POSE.leftThumb : POSE.rightThumb),
    shoulder: posePoint(lm, L ? POSE.leftShoulder : POSE.rightShoulder),
  };
}

/**
 * Coarse fist/open/point from BlazePose hand keypoints (17–22).
 * Used when the full Hand Landmarker cannot see fingers at 2–3 m.
 */
export function classifyHandFromPose(parts, shoulderWidth = 0.2) {
  const empty = {
    pose: "unknown",
    openness: 0,
    confidence: 0,
    indexTip: null,
    wrist: parts?.wrist || null,
    curl: { thumb: 0, index: 0, middle: 0, ring: 0, pinky: 0 },
    facing: 0.5,
    palmSize: 0,
    score: 0,
    source: "pose",
    handedness: parts?.handedness || "unknown",
  };
  if (!parts?.wrist) return empty;
  const scale = dist2(parts.wrist, parts.elbow) || shoulderWidth || 0.15;
  const tips = [parts.index, parts.pinky, parts.thumb].filter(Boolean);
  const spread = tips.length
    ? tips.reduce((s, p) => s + dist2(p, parts.wrist), 0) / tips.length / scale
    : 0;
  const indexLen = parts.index ? dist2(parts.index, parts.wrist) / scale : 0;
  const pinkyLen = parts.pinky ? dist2(parts.pinky, parts.wrist) / scale : 0;
  const thumbLen = parts.thumb ? dist2(parts.thumb, parts.wrist) / scale : 0;
  let pose = "other";
  let confidence = 0.2;
  const isFist = tips.length >= 2 && spread > 0 && spread <= CONFIG.poseFistSpreadMax && indexLen <= 0.5;
  const isOpen = tips.length >= 2 && spread >= CONFIG.poseOpenSpreadMin;
  const isPoint = parts.index && indexLen >= CONFIG.posePointRatio * Math.max(pinkyLen, 0.15) && indexLen >= 0.45 && !isOpen;
  if (isFist && !isOpen && !isPoint) {
    pose = "fist";
    confidence = clamp(0.35 + (CONFIG.poseFistSpreadMax - spread) * 0.8, 0.35, 0.85);
  } else if (isPoint) {
    pose = "point";
    confidence = clamp(0.35 + (indexLen - pinkyLen), 0.35, 0.8);
  } else if (isOpen) {
    pose = "open";
    confidence = clamp(0.35 + (spread - CONFIG.poseOpenSpreadMin) * 0.8, 0.35, 0.85);
  }
  return {
    ...empty,
    pose,
    openness: spread,
    confidence,
    indexTip: parts.index || parts.wrist,
    wrist: parts.wrist,
    centroid: mean([parts.wrist, parts.index, parts.pinky, parts.thumb].filter(Boolean)),
    tipVisibility: parts.index?.visibility ?? 0.3,
    palmSize: scale * 0.25,
    score: confidence,
    source: "pose",
    curl: {
      thumb: clamp(thumbLen, 0, 1),
      index: clamp(indexLen, 0, 1),
      middle: 0,
      ring: 0,
      pinky: clamp(pinkyLen, 0, 1),
    },
  };
}

/** Prefer full hand-landmarker results; fill missing sides from pose keypoints. */
export function mergeHandSources(mpHands, poseLandmarks, shoulderWidth) {
  const out = { left: null, right: null, list: [], mpCount: 0, poseFilled: 0 };
  for (const h of mpHands?.list || []) {
    out.mpCount += 1;
    const copy = { ...h, source: h.source || "hand" };
    out.list.push(copy);
    if (copy.handedness === "left" && !out.left) out.left = copy;
    else if (copy.handedness === "right" && !out.right) out.right = copy;
    else if (!out.left) out.left = copy;
    else if (!out.right) out.right = copy;
  }
  for (const side of ["left", "right"]) {
    if (out[side] && out[side].pose !== "unknown" && (out[side].confidence || 0) >= 0.35) continue;
    const parts = poseHandParts(poseLandmarks, side);
    parts.handedness = side;
    if (!parts.wrist) continue;
    const cls = classifyHandFromPose(parts, shoulderWidth);
    cls.handedness = side;
    if (!out[side] || (out[side].confidence || 0) < cls.confidence) {
      if (!out[side]) out.poseFilled += 1;
      out[side] = cls;
      out.list = out.list.filter((h) => h.handedness !== side);
      out.list.push(cls);
    }
  }
  return out;
}

/** Map a normalised video landmark into a displayed element that uses object-fit: cover. */
export function coverMap(p, video, el, mirrorX = false) {
  if (!p || !video || !el) return { x: 0.5, y: 0.5 };
  const vw = video.videoWidth || 1;
  const vh = video.videoHeight || 1;
  const ew = el.clientWidth || 1;
  const eh = el.clientHeight || 1;
  const scale = Math.max(ew / vw, eh / vh);
  const dw = vw * scale;
  const dh = vh * scale;
  const ox = (ew - dw) / 2;
  const oy = (eh - dh) / 2;
  let x = p.x * dw + ox;
  const y = p.y * dh + oy;
  if (mirrorX) x = ew - x;
  return { x: clamp(x / ew, 0, 1), y: clamp(y / eh, 0, 1) };
}

/** Scale + jitter a landmark list (for tests of distant, noisy hands). */
export function scaleLandmarks(landmarks, { scale = 0.25, origin = { x: 0.5, y: 0.45, z: 0 }, jitter = 0, rng = Math.random } = {}) {
  const o = origin;
  return (landmarks || []).map((p) => {
    if (!p) return p;
    const jx = jitter ? (rng() - 0.5) * 2 * jitter : 0;
    const jy = jitter ? (rng() - 0.5) * 2 * jitter : 0;
    const jz = jitter ? (rng() - 0.5) * 2 * jitter : 0;
    return {
      x: o.x + (p.x - o.x) * scale + jx,
      y: o.y + (p.y - o.y) * scale + jy,
      z: (p.z || 0) * scale + jz,
      visibility: p.visibility ?? 1,
    };
  });
}

export function cursorSource(hands, body) {
  const pointing = [hands?.left, hands?.right].filter((h) => h && h.pose === "point");
  if (pointing.length === 1 && pointing[0].indexTip) {
    return { tip: pointing[0].indexTip, mode: "point", confidence: pointing[0].confidence, source: pointing[0].source };
  }
  // Fallback: the higher (smaller y) visible index/wrist, so a distant arm still moves the cursor
  const cands = [hands?.left, hands?.right].filter((h) => h && (h.indexTip || h.wrist));
  if (cands.length) {
    cands.sort((a, b) => (a.indexTip || a.wrist).y - (b.indexTip || b.wrist).y);
    const h = cands[0];
    return { tip: h.indexTip || h.wrist, mode: "wrist", confidence: h.confidence || 0.3, source: h.source || "pose" };
  }
  if (body?.rightHand) return { tip: body.rightHand, mode: "pose-wrist", confidence: 0.25, source: "pose" };
  if (body?.leftHand) return { tip: body.leftHand, mode: "pose-wrist", confidence: 0.25, source: "pose" };
  return null;
}

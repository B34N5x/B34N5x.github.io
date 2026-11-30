/* MC² by B34N5 — body-relative 3D pose, posture, arm-spread. © B34N5 2026 */

import { POSE, visibility, clamp, mean } from "./gestures.js";

export const POSTURE = {
  standing: "standing",
  sitting: "sitting",
  reclined: "reclined",
  unknown: "unknown",
};

export const SPREAD_THRESH = {
  standing: { zoomDot: 0.62, zoomSpan: 1.5, scrollDot: 0.55, scrollSpan: 1.05 },
  sitting: { zoomDot: 0.50, zoomSpan: 0.85, scrollDot: 0.45, scrollSpan: 0.7 },
  reclined: { zoomDot: 0.50, zoomSpan: 0.85, scrollDot: 0.45, scrollSpan: 0.7 },
  unknown: { zoomDot: 0.58, zoomSpan: 1.2, scrollDot: 0.5, scrollSpan: 0.9 },
};

export function vadd(a, b) { return { x: a.x + b.x, y: a.y + b.y, z: (a.z || 0) + (b.z || 0) }; }
export function vsub(a, b) { return { x: a.x - b.x, y: a.y - b.y, z: (a.z || 0) - (b.z || 0) }; }
export function vscale(a, s) { return { x: a.x * s, y: a.y * s, z: (a.z || 0) * s }; }
export function vdot(a, b) { return a.x * b.x + a.y * b.y + (a.z || 0) * (b.z || 0); }
export function vlen(a) { return Math.hypot(a.x, a.y, a.z || 0); }
export function vcross(a, b) {
  return {
    x: a.y * (b.z || 0) - (a.z || 0) * b.y,
    y: (a.z || 0) * b.x - a.x * (b.z || 0),
    z: a.x * b.y - a.y * b.x,
  };
}
export function vnorm(a) {
  const n = vlen(a) || 1e-9;
  return vscale(a, 1 / n);
}

/** World (or image) point if visibility from the image landmark is good enough. */
export function visPoint(worldLm, imageLm, i, minVis = 0.35) {
  const img = imageLm?.[i];
  const vis = img ? visibility(img) : (worldLm?.[i]?.visibility ?? 1);
  if (vis < minVis) return null;
  const p = worldLm?.[i];
  if (!p) return null;
  return { x: p.x, y: p.y, z: p.z || 0, visibility: vis };
}

/**
 * Torso frame from pose world landmarks (metres, hip-centred, y-up).
 * X = person's left-to-right (shoulder line), Y = up (hip→shoulder or shoulder→nose),
 * Z = forward (Y × X, right-handed after orthonormalisation).
 * If hips/legs are hidden, origin falls back to mid-shoulder (partial mode).
 */
export function buildTorsoFrame(worldLm, imageLm = worldLm) {
  const lS = visPoint(worldLm, imageLm, POSE.leftShoulder);
  const rS = visPoint(worldLm, imageLm, POSE.rightShoulder);
  const lH = visPoint(worldLm, imageLm, POSE.leftHip);
  const rH = visPoint(worldLm, imageLm, POSE.rightHip);
  const nose = visPoint(worldLm, imageLm, POSE.nose, 0.2);
  const lK = visPoint(worldLm, imageLm, 25);
  const rK = visPoint(worldLm, imageLm, 26);
  const lA = visPoint(worldLm, imageLm, POSE.leftAnkle);
  const rA = visPoint(worldLm, imageLm, POSE.rightAnkle);

  const midShoulder = mean([lS, rS].filter(Boolean));
  const midHip = mean([lH, rH].filter(Boolean));
  const lowerBodyVisible = !!(lH || rH) && !!(lK || rK || lA || rA || midHip);
  const hipsVisible = !!(lH && rH);
  const partial = !hipsVisible;

  if (!midShoulder && !midHip) {
    return { ok: false, partial: true, lowerBodyVisible: false, origin: null, axes: null, shoulderWidth: 0 };
  }

  const origin = midHip || midShoulder;
  let y;
  if (midHip && midShoulder) y = vnorm(vsub(midShoulder, midHip));
  else if (midShoulder && nose) y = vnorm(vsub(nose, midShoulder));
  else y = { x: 0, y: 1, z: 0 };

  let xRaw;
  if (lS && rS) xRaw = vsub(rS, lS);
  else if (lH && rH) xRaw = vsub(rH, lH);
  else xRaw = { x: 1, y: 0, z: 0 };
  // Orthonormalise: x perpendicular to y
  xRaw = vsub(xRaw, vscale(y, vdot(xRaw, y)));
  let x = vlen(xRaw) > 1e-6 ? vnorm(xRaw) : vnorm({ x: 1, y: 0, z: 0 });
  let z = vnorm(vcross(x, y));
  // Recompute x so the basis stays orthogonal
  x = vnorm(vcross(y, z));

  const shoulderWidth = lS && rS ? vlen(vsub(rS, lS)) : 0.36;

  return {
    ok: true,
    partial,
    lowerBodyVisible,
    hipsVisible,
    origin,
    axes: { x, y, z },
    midShoulder,
    midHip,
    nose,
    shoulderWidth,
    points: { lS, rS, lH, rH, lK, rK, lA, rA, nose },
  };
}

export function toBodyFrame(p, frame) {
  if (!p || !frame?.ok) return null;
  const d = vsub(p, frame.origin);
  return { x: vdot(d, frame.axes.x), y: vdot(d, frame.axes.y), z: vdot(d, frame.axes.z) };
}

export function pitchFromUpDeg(torsoDir) {
  const up = { x: 0, y: 1, z: 0 };
  const d = vnorm(torsoDir);
  const c = clamp(vdot(d, up), -1, 1);
  return (Math.acos(c) * 180) / Math.PI;
}

/**
 * Standing / sitting / reclined from world landmarks.
 * Partial visibility (no hips/legs): reclined if the upper torso is pitched back,
 * otherwise standing (upright) with lower confidence; arm-spread then uses lenient thresholds.
 */
export function detectPosture(worldLm, imageLm = worldLm, frame = null) {
  const f = frame || buildTorsoFrame(worldLm, imageLm);
  if (!f?.ok) {
    return { posture: POSTURE.unknown, confidence: 0, pitchDeg: 0, partial: true, lowerBodyVisible: false, mode: "partial" };
  }
  const torsoDir = f.midHip && f.midShoulder
    ? vsub(f.midShoulder, f.midHip)
    : f.midShoulder && f.nose
      ? vsub(f.nose, f.midShoulder)
      : f.axes.y;
  const pitchDeg = pitchFromUpDeg(torsoDir);
  const partial = f.partial;
  const mode = partial ? "partial" : "full-3d";

  if (pitchDeg >= 40) {
    return { posture: POSTURE.reclined, confidence: clamp((pitchDeg - 25) / 40, 0.4, 1), pitchDeg, partial, lowerBodyVisible: f.lowerBodyVisible, mode };
  }

  if (!partial && (f.points.lH || f.points.rH) && (f.points.lK || f.points.rK)) {
    const thighs = [];
    if (f.points.lH && f.points.lK) thighs.push(vnorm(vsub(f.points.lK, f.points.lH)));
    if (f.points.rH && f.points.rK) thighs.push(vnorm(vsub(f.points.rK, f.points.rH)));
    const upAlign = thighs.reduce((s, t) => s + Math.abs(vdot(t, { x: 0, y: 1, z: 0 })), 0) / thighs.length;
    // Vertical thighs (standing) have |dot up| ~ 1; sitting thighs are horizontal ~ 0
    if (upAlign < 0.45) {
      return { posture: POSTURE.sitting, confidence: clamp(1 - upAlign, 0.45, 1), pitchDeg, partial, lowerBodyVisible: true, mode };
    }
    if (upAlign > 0.7) {
      return { posture: POSTURE.standing, confidence: clamp(upAlign, 0.5, 1), pitchDeg, partial, lowerBodyVisible: true, mode };
    }
  }

  // Partial or ambiguous legs: upright
  return {
    posture: POSTURE.standing,
    confidence: partial ? 0.4 : 0.5,
    pitchDeg,
    partial,
    lowerBodyVisible: f.lowerBodyVisible,
    mode,
  };
}

export function forearmInBody(worldLm, imageLm, frame, side) {
  const elbowI = side === "left" ? POSE.leftElbow : POSE.rightElbow;
  const wristI = side === "left" ? POSE.leftWrist : POSE.rightWrist;
  const elbow = visPoint(worldLm, imageLm, elbowI, 0.2);
  const wrist = visPoint(worldLm, imageLm, wristI, 0.2);
  if (!elbow || !wrist || !frame?.ok) return null;
  const e = toBodyFrame(elbow, frame);
  const w = toBodyFrame(wrist, frame);
  const dir = vnorm(vsub(w, e));
  const len = vlen(vsub(w, e));
  return { elbow: e, wrist: w, dir, len };
}

export function thresholdsFor(posture, partial, calib) {
  const key = posture === POSTURE.sitting || posture === POSTURE.reclined || (partial && posture !== POSTURE.reclined)
    ? (posture === POSTURE.reclined ? "reclined" : posture === POSTURE.sitting ? "sitting" : partial ? "sitting" : "standing")
    : (SPREAD_THRESH[posture] ? posture : "standing");
  const base = { ...SPREAD_THRESH[key] || SPREAD_THRESH.standing };
  const sample = calib && (calib[posture] || (partial ? calib.sitting : null));
  if (sample?.zoomSpan) {
    base.zoomSpan = Math.min(base.zoomSpan, sample.zoomSpan * 0.85);
  }
  if (sample?.scrollSpan) {
    base.scrollSpan = Math.min(base.scrollSpan, sample.scrollSpan * 0.85);
  }
  return base;
}

/**
 * Zoom / scroll in the torso frame. Elbows may stay at rest: forearm direction
 * along torso X (zoom) or Y (scroll) is enough, which is how a seated T-pose works.
 */
export function detectArmSpread3D(worldLm, imageLm, frame, postureInfo, calib) {
  const empty = { mode: null, zoomDelta: 0, scrollDelta: 0, span: 0, confidence: 0, method: "3d" };
  if (!frame?.ok) return empty;
  const left = forearmInBody(worldLm, imageLm, frame, "left");
  const right = forearmInBody(worldLm, imageLm, frame, "right");
  if (!left || !right) return empty;
  const sw = frame.shoulderWidth || 0.36;
  const wristSpanX = Math.abs(right.wrist.x - left.wrist.x) / sw;
  const wristSpanY = Math.abs(right.wrist.y - left.wrist.y) / sw;
  // Forearms pointing outward along +X / -X (person's right / left)
  const zoomDot = (vdot(right.dir, { x: 1, y: 0, z: 0 }) + vdot(left.dir, { x: -1, y: 0, z: 0 })) / 2;
  // One forearm up, one down
  const scrollDot = Math.abs(vdot(left.dir, { x: 0, y: 1, z: 0 })) * 0.5 + Math.abs(vdot(right.dir, { x: 0, y: 1, z: 0 })) * 0.5;
  const opposedY = vdot(left.dir, { x: 0, y: 1, z: 0 }) * vdot(right.dir, { x: 0, y: 1, z: 0 }) < 0;

  const posture = postureInfo?.posture || POSTURE.unknown;
  const th = thresholdsFor(posture, !!postureInfo?.partial, calib);

  const zoomLike = zoomDot >= th.zoomDot || wristSpanX >= th.zoomSpan;
  const scrollLike = (opposedY && scrollDot >= th.scrollDot) || wristSpanY >= th.scrollSpan;

  if (zoomLike && zoomDot >= scrollDot - 0.05 && wristSpanX >= wristSpanY * 0.8) {
    const mid = Math.max(th.zoomSpan, 1.6);
    const zoomDelta = clamp((wristSpanX - mid) * 0.6, -1.5, 1.5);
    return {
      mode: "zoom",
      zoomDelta,
      scrollDelta: 0,
      span: wristSpanX,
      confidence: clamp(Math.max(zoomDot, (wristSpanX - th.zoomSpan * 0.6) / 1.2), 0, 1),
      method: "3d-forearm",
    };
  }
  if (scrollLike) {
    const midY = (left.wrist.y + right.wrist.y) / 2;
    const scrollDelta = clamp(-midY * 2, -1.5, 1.5); // body-frame y up
    return {
      mode: "scroll",
      zoomDelta: 0,
      scrollDelta,
      span: wristSpanY,
      confidence: clamp(Math.max(scrollDot, (wristSpanY - th.scrollSpan * 0.5) / 1.2), 0, 1),
      method: "3d-forearm",
    };
  }
  return { ...empty, span: Math.max(wristSpanX, wristSpanY), zoomDot, scrollDot };
}

/** Wrists in a toggle-friendly zone in body space (works sitting, wrists on a lap or rail). */
export function handsInToggleBand3D(worldLm, imageLm, frame) {
  if (!frame?.ok) return false;
  const l = visPoint(worldLm, imageLm, POSE.leftWrist, 0.2);
  const r = visPoint(worldLm, imageLm, POSE.rightWrist, 0.2);
  if (!l || !r) return false;
  const lb = toBodyFrame(l, frame);
  const rb = toBodyFrame(r, frame);
  const inY = (p) => p.y > -0.25 && p.y < 0.55;
  const notBehind = (p) => p.z > -0.25;
  return inY(lb) && inY(rb) && notBehind(lb) && notBehind(rb);
}

/** Finger curl / openness from hand world landmarks (hand-centred metres). */
export function handOpenness3D(worldLm) {
  if (!worldLm?.[0] || !worldLm?.[9]) return null;
  const palm = vlen(vsub(worldLm[9], worldLm[0])) || 0.001;
  const tips = [4, 8, 12, 16, 20].reduce((s, i) => s + (worldLm[i] ? vlen(vsub(worldLm[i], worldLm[0])) : 0), 0) / 5;
  return tips / palm;
}

export function capturePostureCalibration(worldLm, imageLm, frame, postureInfo, spread) {
  const left = frame?.ok ? forearmInBody(worldLm, imageLm, frame, "left") : null;
  const right = frame?.ok ? forearmInBody(worldLm, imageLm, frame, "right") : null;
  const sw = frame?.shoulderWidth || 0;
  return {
    posture: postureInfo?.posture || POSTURE.unknown,
    capturedAt: new Date().toISOString(),
    pitchDeg: postureInfo?.pitchDeg ?? 0,
    partial: !!postureInfo?.partial,
    shoulderWidth: sw,
    zoomSpan: spread?.mode === "zoom" ? spread.span : null,
    scrollSpan: spread?.mode === "scroll" ? spread.span : null,
    restWristSpanX: left && right && sw ? Math.abs(right.wrist.x - left.wrist.x) / sw : null,
    restWristSpanY: left && right && sw ? Math.abs(right.wrist.y - left.wrist.y) / sw : null,
  };
}

/** Merge 2D fallback with 3D forearm spread. Prefer 3D when it has a mode. */
export function detectArmSpreadSmart(body2d, analysis3d) {
  if (analysis3d?.spread?.mode) return analysis3d.spread;
  return analysis3d?.spread2d || null;
}

export function analysePose3D(worldLm, imageLm, calib = null) {
  const frame = buildTorsoFrame(worldLm, imageLm);
  const posture = detectPosture(worldLm, imageLm, frame);
  const spread = frame.ok ? detectArmSpread3D(worldLm, imageLm, frame, posture, calib) : { mode: null, zoomDelta: 0, scrollDelta: 0, span: 0, confidence: 0, method: "none" };
  const toggleBand = handsInToggleBand3D(worldLm, imageLm, frame);
  const signaturePoints = frame.ok ? signaturePointsFrom(worldLm, imageLm, frame) : {};
  return { frame, posture, spread, toggleBand, worldAvailable: !!(worldLm && worldLm.length), worldLm, imageLm, signaturePoints };
}

/** Bones for a 33-point BlazePose stick figure. */
export const POSE_BONES = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28],
  [15, 19], [15, 17], [16, 20], [16, 18],
  [0, 11], [0, 12],
];

/**
 * Orthographic projection of world (or body-frame) points for the live 3D view.
 * yaw/pitch in radians; y-up.
 */
export function projectStick(points, { yaw = 0.55, pitch = 0.25, scale = 80, cx = 90, cy = 90 } = {}) {
  const cyA = Math.cos(yaw), syA = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const out = [];
  for (const p of points || []) {
    if (!p) { out.push(null); continue; }
    const x1 = p.x * cyA + (p.z || 0) * syA;
    const z1 = -p.x * syA + (p.z || 0) * cyA;
    const y1 = p.y * cp - z1 * sp;
    out.push({ x: cx + x1 * scale, y: cy - y1 * scale });
  }
  return out;
}

/** Rotate world landmarks about an axis through the origin (for tests). */
export function rotateWorld(worldLm, axis, deg) {
  const rad = (deg * Math.PI) / 180;
  const c = Math.cos(rad), s = Math.sin(rad);
  const a = vnorm(axis);
  return (worldLm || []).map((p) => {
    if (!p) return p;
    // Rodrigues
    const v = { x: p.x, y: p.y, z: p.z || 0 };
    const term1 = vscale(v, c);
    const term2 = vscale(vcross(a, v), s);
    const term3 = vscale(a, vdot(a, v) * (1 - c));
    const r = vadd(vadd(term1, term2), term3);
    return { ...p, ...r };
  });
}

/** A compact standing skeleton in MediaPipe world space (metres, hip origin, y-up). */
export function makeStandingWorld({ arms = "rest" } = {}) {
  const lm = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 0 }));
  const set = (i, x, y, z, v = 0.99) => { lm[i] = { x, y, z, visibility: v }; };
  set(0, 0, 0.68, 0.06);
  set(11, -0.18, 0.50, 0);
  set(12, 0.18, 0.50, 0);
  set(23, -0.10, 0, 0);
  set(24, 0.10, 0, 0);
  set(25, -0.11, -0.45, 0.02);
  set(26, 0.11, -0.45, 0.02);
  set(27, -0.11, -0.90, 0);
  set(28, 0.11, -0.90, 0);
  set(31, -0.11, -0.95, 0.04);
  set(32, 0.11, -0.95, 0.04);
  if (arms === "tpose") {
    set(13, -0.38, 0.50, 0);
    set(14, 0.38, 0.50, 0);
    set(15, -0.58, 0.50, 0);
    set(16, 0.58, 0.50, 0);
  } else if (arms === "scroll") {
    set(13, -0.20, 0.55, 0);
    set(14, 0.20, 0.35, 0);
    set(15, -0.20, 0.85, 0);
    set(16, 0.20, 0.05, 0);
  } else {
    set(13, -0.22, 0.28, 0);
    set(14, 0.22, 0.28, 0);
    set(15, -0.24, 0.05, 0);
    set(16, 0.24, 0.05, 0);
  }
  return lm;
}

/** Upright sitting skeleton: thighs along +Z (forward), knees ~hip height. */
export function makeSittingWorld({ arms = "rest" } = {}) {
  const lm = makeStandingWorld({ arms: "rest" });
  const set = (i, x, y, z, v = 0.99) => { lm[i] = { x, y, z, visibility: v }; };
  set(25, -0.11, 0.02, 0.42);
  set(26, 0.11, 0.02, 0.42);
  set(27, -0.11, -0.40, 0.48);
  set(28, 0.11, -0.40, 0.48);
  set(31, -0.11, -0.45, 0.55);
  set(32, 0.11, -0.45, 0.55);
  if (arms === "tpose-resting") {
    // Elbows stay near the torso; forearms point out (seated zoom)
    set(13, -0.20, 0.28, 0.08);
    set(14, 0.20, 0.28, 0.08);
    set(15, -0.48, 0.28, 0.08);
    set(16, 0.48, 0.28, 0.08);
  } else if (arms === "scroll") {
    set(13, -0.18, 0.40, 0.05);
    set(14, 0.18, 0.22, 0.05);
    set(15, -0.18, 0.62, 0.05);
    set(16, 0.18, 0.02, 0.08);
  } else {
    set(13, -0.20, 0.25, 0.10);
    set(14, 0.20, 0.25, 0.10);
    set(15, -0.22, 0.12, 0.16);
    set(16, 0.22, 0.12, 0.16);
  }
  return lm;
}

export function makeReclinedWorld() {
  const stand = makeStandingWorld();
  // Pitch back ~50° about X (torso leans toward -Z)
  const upper = [0, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];
  const rad = (50 * Math.PI) / 180;
  const c = Math.cos(rad), s = Math.sin(rad);
  for (const i of upper) {
    const p = stand[i];
    const y = p.y * c - (p.z || 0) * s;
    const z = p.y * s + (p.z || 0) * c;
    stand[i] = { ...p, y, z };
  }
  return stand;
}

/** Copy world as image landmarks; optionally hide the lower body (partial visibility). */
export function asImageLandmarks(worldLm, { hideLower = false } = {}) {
  const lower = new Set([23, 24, 25, 26, 27, 28, 29, 30, 31, 32]);
  return (worldLm || []).map((p, i) => {
    const hide = hideLower && lower.has(i);
    return { x: p.x, y: -p.y, z: p.z || 0, visibility: hide ? 0.05 : (p.visibility ?? 0.99) };
  });
}


export function mergePostureCalib(store, sample) {
  const out = { standing: null, sitting: null, reclined: null, ...(store || {}) };
  const key = sample?.posture;
  if (!key) return out;
  const prev = out[key] || {};
  out[key] = {
    ...prev,
    ...sample,
    zoomSpan: sample.zoomSpan ?? prev.zoomSpan ?? null,
    scrollSpan: sample.scrollSpan ?? prev.scrollSpan ?? null,
  };
  return out;
}

/** Index-finger axis in the torso frame, from pose world wrist → index. */
export function indexAxis(worldLm, imageLm, frame, side) {
  const wristI = side === "left" ? 15 : 16;
  const indexI = side === "left" ? 19 : 20;
  const w = visPoint(worldLm, imageLm, wristI, 0.2);
  const t = visPoint(worldLm, imageLm, indexI, 0.15);
  if (!w || !t || !frame?.ok) return null;
  const wrist = toBodyFrame(w, frame);
  const tip = toBodyFrame(t, frame);
  const dir = vnorm(vsub(tip, wrist));
  return { side, wrist, tip, dir, length: vlen(vsub(tip, wrist)) };
}

export function bothIndexAxes(worldLm, imageLm, frame) {
  return {
    left: indexAxis(worldLm, imageLm, frame, "left"),
    right: indexAxis(worldLm, imageLm, frame, "right"),
  };
}

/** Short label for the live 3D view. Always annotates inactivity. */
export function describeLiveGesture({ observed, spread, custom, binding, enabled } = {}) {
  let text = "none";
  if (custom?.name) {
    text = custom.name;
  } else if (observed === "zoom" || spread?.mode === "zoom") {
    text = (spread?.zoomDelta || 0) >= 0 ? "zoom in" : "zoom out";
  } else if (observed === "scroll" || spread?.mode === "scroll") {
    text = (spread?.scrollDelta || 0) >= 0 ? "scroll up" : "scroll down";
  } else if (observed === "point") text = "point";
  else if (observed === "palm") text = "left-click";
  else if (observed === "punch") text = "right-click";
  else if (observed === "hover") text = "hover";
  else if (observed === "drag") text = "drag";
  if (binding?.action === "key-combo" && (binding.keys || []).length) {
    text = `${text} → ${(binding.keys || []).join("+")}`;
  } else if (binding?.action && binding.action !== "cursor-move" && observed && !custom) {
    if (binding.action !== observed && binding.action !== text) {
      text = `${text} → ${binding.action}`;
    }
  }
  if (!enabled) text = text === "none" ? "none (inactive)" : `${text} (inactive)`;
  return text;
}

export function signaturePointsFrom(worldLm, imageLm, frame) {
  if (!frame?.ok) return {};
  const out = {};
  const add = (name, idx, minVis = 0.2) => {
    const p = visPoint(worldLm, imageLm, idx, minVis);
    if (p) out[name] = toBodyFrame(p, frame);
  };
  add("head", 0);
  add("lShoulder", 11);
  add("rShoulder", 12);
  add("lElbow", 13);
  add("rElbow", 14);
  add("lWrist", 15);
  add("rWrist", 16);
  add("lIndex", 19);
  add("rIndex", 20);
  add("lHip", 23);
  add("rHip", 24);
  if (frame.midShoulder) out.midShoulder = toBodyFrame(frame.midShoulder, frame);
  if (frame.midHip) out.midHip = toBodyFrame(frame.midHip, frame);
  return out;
}

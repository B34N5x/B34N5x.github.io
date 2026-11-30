/* MC² by B34N5 — My Gestures recorder. © B34N5 2026 */

import { dist2, clamp } from "./gestures.js";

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

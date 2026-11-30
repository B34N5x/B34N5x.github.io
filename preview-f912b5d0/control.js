/* MC² by B34N5 — cursor feel + gesture arbitration. © B34N5 2026 */

import { clamp, mean, dist2 } from "./gestures.js";

export const FEEL = {
  confirmMs: 250,
  reacquireMs: 2000,
  tipMinConfidence: 0.45,
  tipMinPalmSize: 0.035,
  tipMinVisibility: 0.4,
  refPalmSize: 0.08,
  minGain: 1,
  maxGain: 4.5,
  // One Euro (Casiez et al.): low lag at slow speeds, stronger smoothing when fast
  minCutoff: 1.2,
  beta: 0.03,
  dCutoff: 1.0,
  hoverMovePx: 0.02,
};

export const CONTINUOUS = new Set(["point", "scroll", "zoom"]);
export const IMPULSE = new Set(["palm", "punch"]);

/** Palm / hand centroid from 21 hand landmarks, else wrist. */
export function handCentroid(hand) {
  if (hand?.centroid) return hand.centroid;
  const lm = hand?.landmarks;
  if (lm) {
    const pts = [0, 5, 9, 13, 17].map((i) => lm[i]).filter(Boolean);
    if (pts.length >= 3) return mean(pts);
  }
  if (hand?.wrist && hand?.indexTip) {
    return mean([hand.wrist, hand.indexTip, hand.mcp].filter(Boolean));
  }
  return hand?.wrist || null;
}

/**
 * Pick a cursor tracking point: index fingertip if confident and large enough,
 * else hand centroid (wrist/palm), else pose wrist.
 */
export function pickCursorPoint(hand, body, cfg = FEEL) {
  const palm = hand?.palmSize || 0;
  const tip = hand?.indexTip;
  const tipVis = tip?.visibility ?? hand?.tipVisibility ?? (tip ? 1 : 0);
  const tipOk =
    tip &&
    (hand?.confidence || 0) >= cfg.tipMinConfidence &&
    palm >= cfg.tipMinPalmSize &&
    tipVis >= cfg.tipMinVisibility &&
    (hand?.source === "hand" || palm >= cfg.tipMinPalmSize * 1.4);

  if (tipOk) {
    return { tip, source: "fingertip", confidence: hand.confidence, palmSize: palm, hand };
  }
  const centro = handCentroid(hand);
  if (centro) {
    return {
      tip: centro,
      source: "centroid",
      confidence: Math.min(hand?.confidence || 0.4, 0.7),
      palmSize: palm,
      hand,
    };
  }
  const poseWrist = body?.rightHand || body?.leftHand || hand?.wrist;
  if (poseWrist) {
    return { tip: poseWrist, source: "pose-wrist", confidence: 0.25, palmSize: palm, hand };
  }
  return null;
}

/** Smaller on-screen hand (further away) → higher gain so small moves still cover the screen. */
export function distanceGain(palmSize, cfg = FEEL) {
  const p = palmSize > 0 ? palmSize : cfg.refPalmSize / 3;
  const g = cfg.refPalmSize / p;
  return clamp(g, cfg.minGain, cfg.maxGain);
}

export class OneEuroFilter {
  constructor({ minCutoff = FEEL.minCutoff, beta = FEEL.beta, dCutoff = FEEL.dCutoff } = {}) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.x = null;
    this.dx = 0;
    this.t = null;
  }
  reset() {
    this.x = null;
    this.dx = 0;
    this.t = null;
  }
  filter(value, t) {
    if (value == null || Number.isNaN(value)) return this.x;
    if (this.t == null || this.x == null) {
      this.t = t;
      this.x = value;
      this.dx = 0;
      return value;
    }
    const te = Math.max((t - this.t) / 1000, 1e-4);
    this.t = t;
    const dx = (value - this.x) / te;
    this.dx = lowpass(this.dx, dx, alpha(te, this.dCutoff));
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    this.x = lowpass(this.x, value, alpha(te, cutoff));
    return this.x;
  }
}

function alpha(te, cutoff) {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / te);
}

function lowpass(prev, value, a) {
  return a * value + (1 - a) * prev;
}

export class OneEuro2D {
  constructor(opts) {
    this.x = new OneEuroFilter(opts);
    this.y = new OneEuroFilter(opts);
  }
  reset() {
    this.x.reset();
    this.y.reset();
  }
  filter(pt, t) {
    if (!pt) return null;
    return { x: this.x.filter(pt.x, t), y: this.y.filter(pt.y, t) };
  }
}

/**
 * Relative / gain cursor. Screen position only changes by gained deltas of the
 * source, so re-anchoring never jumps, and distant (small) hands cover more.
 */
export class RelativeCursor {
  constructor(cfg = FEEL) {
    this.cfg = cfg;
    this.filter = new OneEuro2D(cfg);
    this.screen = { x: 0.5, y: 0.5 };
    this.lastSrc = null;
    this.anchored = false;
  }

  /** Keep the current screen position; next source sample becomes the new origin. */
  reanchor() {
    this.lastSrc = null;
    this.filter.reset();
    this.anchored = false;
  }

  resetScreen(x = 0.5, y = 0.5) {
    this.screen = { x, y };
    this.reanchor();
  }

  update(src, t, gain = 1) {
    if (!src) return { ...this.screen };
    const sm = this.filter.filter(src, t);
    if (!this.lastSrc) {
      this.lastSrc = sm;
      this.anchored = true;
      return { ...this.screen };
    }
    const g = gain;
    this.screen = {
      x: clamp(this.screen.x + (sm.x - this.lastSrc.x) * g, 0, 1),
      y: clamp(this.screen.y + (sm.y - this.lastSrc.y) * g, 0, 1),
    };
    this.lastSrc = sm;
    return { ...this.screen };
  }
}

/**
 * One active gesture at a time.
 * New gestures must be held stably `confirmMs` before takeover.
 * If tracking drops and the SAME gesture resumes within `reacquireMs`, it
 * continues immediately (no re-confirm). A different stable gesture ends the
 * previous action first, then starts.
 * Impulses (palm, punch) fire once and do not stay active.
 *
 * This machine never turns the system on. Callers must not route while OFF.
 */
export class GestureArbiter {
  constructor({ confirmMs = FEEL.confirmMs, reacquireMs = FEEL.reacquireMs } = {}) {
    this.confirmMs = confirmMs;
    this.reacquireMs = reacquireMs;
    this.active = null;
    this.activeSince = 0;
    this.lastSeen = 0;
    this.lostAt = null;
    this.memory = null; // { id, lostAt, cursor }
    this.pending = null; // { id, since }
  }

  reset() {
    const ended = this.active;
    this.active = null;
    this.activeSince = 0;
    this.lastSeen = 0;
    this.lostAt = null;
    this.memory = null;
    this.pending = null;
    return ended;
  }

  update(t, observed) {
    const events = []; // start, continue, end, reacquire, switch, fire, ignored

    // Same gesture still seen (including a resume after a brief drop)
    if (this.active && observed === this.active) {
      const wasLost = this.lostAt != null || (this.memory && this.memory.id === this.active);
      this.lastSeen = t;
      this.lostAt = null;
      this.pending = null;
      this.memory = null;
      if (wasLost) events.push({ type: "reacquire", id: this.active });
      events.push({ type: "continue", id: this.active });
      return this._out(events);
    }

    // Active, but this frame is empty or a different pose
    if (this.active && observed !== this.active) {
      if (!observed) {
        if (this.lostAt == null) this.lostAt = t;
        this.memory = { id: this.active, lostAt: this.lostAt };
        if (t - this.lostAt > this.reacquireMs) {
          events.push({ type: "end", id: this.active, reason: "lost" });
          this.active = null;
          this.memory = null;
          this.pending = null;
        } else {
          events.push({ type: "suspended", id: this.active });
        }
        return this._out(events);
      }

      // Different gesture while one is active (or suspended-but-not-yet): lock out
      // until it is held stably. Transitional frames are ignored.
      if (!this.pending || this.pending.id !== observed) {
        this.pending = { id: observed, since: t };
        events.push({ type: "ignored", id: observed, reason: "transition" });
        if (this.lostAt == null && CONTINUOUS.has(this.active)) {
          // still mid-action; do not start the lost clock unless tracking itself dropped.
          // A different pose is a switch candidate, not a drop.
        }
        return this._out(events);
      }
      if (t - this.pending.since >= this.confirmMs) {
        const prev = this.active;
        events.push({ type: "end", id: prev, reason: "switch" });
        if (IMPULSE.has(observed)) {
          this.active = null;
          this.memory = null;
          this.pending = null;
          this.lostAt = null;
          events.push({ type: "fire", id: observed });
        } else {
          this.active = observed;
          this.activeSince = t;
          this.lastSeen = t;
          this.lostAt = null;
          this.memory = null;
          this.pending = null;
          events.push({ type: "switch", from: prev, id: observed });
          events.push({ type: "start", id: observed });
        }
        return this._out(events);
      }
      events.push({ type: "ignored", id: observed, reason: "confirming-switch" });
      return this._out(events);
    }

    // No active gesture
    if (!this.active) {
      // Re-acquire memory
      if (
        observed &&
        this.memory &&
        this.memory.id === observed &&
        t - this.memory.lostAt <= this.reacquireMs
      ) {
        this.active = observed;
        this.activeSince = t;
        this.lastSeen = t;
        this.lostAt = null;
        this.pending = null;
        const mem = this.memory;
        this.memory = null;
        events.push({ type: "reacquire", id: observed, memory: mem });
        events.push({ type: "continue", id: observed });
        return this._out(events);
      }

      if (!observed) {
        if (this.memory && t - this.memory.lostAt > this.reacquireMs) this.memory = null;
        this.pending = null;
        return this._out(events);
      }

      if (IMPULSE.has(observed) && observed === "punch") {
        // Punch is already a completed motion; do not require an extra 250 ms hold.
        this.pending = null;
        events.push({ type: "fire", id: "punch" });
        return this._out(events);
      }

      if (!this.pending || this.pending.id !== observed) {
        this.pending = { id: observed, since: t };
        events.push({ type: "pending", id: observed });
        return this._out(events);
      }
      if (t - this.pending.since >= this.confirmMs) {
        const id = observed;
        this.pending = null;
        if (IMPULSE.has(id)) {
          events.push({ type: "fire", id });
        } else {
          this.active = id;
          this.activeSince = t;
          this.lastSeen = t;
          this.lostAt = null;
          this.memory = null;
          events.push({ type: "start", id });
        }
        return this._out(events);
      }
      events.push({ type: "pending", id: observed });
      return this._out(events);
    }

    return this._out(events);
  }

  _out(events) {
    return {
      active: this.active,
      pending: this.pending,
      memory: this.memory,
      events,
    };
  }
}

/** Which control channel is visible this frame, preferring the current active one. */
export function pickObserved(detected, active) {
  const set = detected instanceof Set ? detected : new Set(detected || []);
  if (active && set.has(active)) return active;
  for (const id of ["point", "scroll", "zoom", "palm", "punch"]) {
    if (set.has(id)) return id;
  }
  return null;
}

/**
 * Build the detected set from classifier outputs.
 * Toggle poses (both fists / both open) are not control channels.
 */
export function detectChannels({ pointing, onePalm, punch, spread }) {
  const set = new Set();
  if (pointing) set.add("point");
  if (onePalm) set.add("palm");
  if (punch) set.add("punch");
  if (spread?.mode === "scroll") set.add("scroll");
  if (spread?.mode === "zoom") set.add("zoom");
  return set;
}

/**
 * A control session that refuses to emit any routed actions while the system is OFF.
 * Tracking samples may still be passed in; they stay passive.
 * `testMode` is a manual override only — never set automatically by posture or re-acquire.
 */
export class ControlSession {
  constructor(opts = {}) {
    this.arbiter = new GestureArbiter(opts);
    this.cursor = new RelativeCursor(opts);
    this.systemOn = false;
    this.testMode = false;
    this.cursorPick = null;
  }

  get enabled() {
    return !!(this.systemOn || this.testMode);
  }

  setEnabled({ systemOn, testMode }) {
    const was = this.enabled;
    if (systemOn != null) this.systemOn = !!systemOn;
    if (testMode != null) this.testMode = !!testMode;
    if (was && !this.enabled) this.shutdown();
  }

  shutdown() {
    const ended = this.arbiter.reset();
    this.cursor.reanchor();
    return ended;
  }

  /**
   * @returns {{ enabled, actions: Array, arbiter, cursor, pick }}
   * actions is always [] when disabled, even if the body is sitting, leaning, zoom-posed, etc.
   */
  step(t, { observed, pick, gain, hoverHeld, hoverMoved } = {}) {
    if (!this.enabled) {
      return { enabled: false, actions: [], arbiter: this.arbiter.update(t, null), cursor: { ...this.cursor.screen }, pick: null };
    }
    const arb = this.arbiter.update(t, observed || null);
    const actions = [];
    for (const ev of arb.events) {
      if (ev.type === "end" || ev.type === "switch") {
        if (ev.id === "point" || ev.from === "point") {
          actions.push({ type: "drag-end" });
          actions.push({ type: "hover", active: false });
        }
        if (ev.type === "end") actions.push({ type: "end", id: ev.id, reason: ev.reason });
      }
      if (ev.type === "fire") actions.push({ type: ev.id === "palm" ? "left-click" : ev.id === "punch" ? "right-click" : ev.id });
      if (ev.type === "start" || ev.type === "switch" || ev.type === "reacquire") {
        if (ev.id === "point") {
          this.cursor.reanchor();
          actions.push({ type: ev.type === "reacquire" ? "cursor-reacquire" : "cursor-engage" });
        }
        if (ev.type === "start" || ev.type === "switch") actions.push({ type: "start", id: ev.id });
        if (ev.type === "reacquire") actions.push({ type: "reacquire", id: ev.id });
      }
    }
    if (arb.active === "point" && pick?.tip) {
      this.cursorPick = pick;
      const g = gain != null ? gain : distanceGain(pick.palmSize);
      const screen = this.cursor.update(pick.tip, t, g);
      if (hoverHeld && hoverMoved) actions.push({ type: "drag-move", x: screen.x, y: screen.y, source: pick.source });
      else if (hoverHeld) actions.push({ type: "hover", active: true, x: screen.x, y: screen.y, source: pick.source });
      else actions.push({ type: "cursor-move", x: screen.x, y: screen.y, source: pick.source, gain: g });
    }
    if (arb.active === "scroll") actions.push({ type: "scroll" });
    if (arb.active === "zoom") actions.push({ type: "zoom" });
    return { enabled: true, actions, arbiter: arb, cursor: { ...this.cursor.screen }, pick: this.cursorPick };
  }
}

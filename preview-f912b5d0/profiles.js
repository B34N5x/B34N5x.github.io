/* MC² by B34N5 — Beans profile and guided mapping. © B34N5 2026 */

import { CONFIG, detectArmSpread, detectPunch } from "./gestures.js";

export const DEFAULT_BINDINGS = [
  { id: "point", action: "cursor-move", label: "Index-finger point drives the cursor" },
  { id: "hover", action: "hover", label: "Point held ~0.6s = hover; hold + move = drag" },
  { id: "punch", action: "right-click", label: "Quick punch toward the camera = right-click" },
  { id: "palm", action: "left-click", label: "One-hand open palm = left-click / select" },
  { id: "scroll", action: "scroll", label: "Arms spread vertically = scroll" },
  { id: "zoom", action: "zoom", label: "Arms spread horizontally = zoom" },
  { id: "on", action: "system-on", label: "Open both fists twice (after a held fist) = ON" },
  { id: "off", action: "system-off", label: "Open both fists once = OFF (all targets off)" },
  { id: "pause", action: "pause", label: "Point + palm on Pause" },
];

export function createBeansProfile() {
  return {
    id: "beans",
    name: "Beans",
    role: "owner",
    mappings: Object.fromEntries(DEFAULT_BINDINGS.map((b) => [b.id, { ...b }])),
    customGestures: [],
    thresholds: { ...CONFIG },
    targetSelection: ["dummy", "smarthome-sim", "dume-log"],
    calibrated: false,
    calibration: null,
  };
}

/** Steps for the guided “hold this pose” mapping flow. */
export const GUIDE_STEPS = [
  { id: "palm", title: "Hold this pose: open palm", hint: "One hand open, facing the camera.", detect: "open-one", holdMs: 1500, maxMs: 3000, icon: "palm" },
  { id: "point", title: "Hold this pose: index finger point", hint: "Point one index finger at the screen.", detect: "point-one", holdMs: 1500, maxMs: 3000, icon: "point" },
  { id: "fist", title: "Hold this pose: a fist", hint: "Close one hand into a fist.", detect: "fist-one", holdMs: 1500, maxMs: 3000, icon: "fist" },
  { id: "both-fists", title: "Hold this pose: both fists", hint: "Both hands closed, in front of your body.", detect: "fist-both", holdMs: 1500, maxMs: 3000, icon: "both-fists" },
  { id: "both-open", title: "Hold this pose: both hands open", hint: "Open both hands together.", detect: "open-both", holdMs: 1500, maxMs: 3000, icon: "both-open" },
  { id: "zoom", title: "Hold this pose: arms spread wide", hint: "Arms out to the sides, like a T.", detect: "zoom", holdMs: 1500, maxMs: 3000, icon: "zoom" },
  { id: "scroll", title: "Hold this pose: one arm up, one down", hint: "Stretch one arm up and one down.", detect: "scroll", holdMs: 1500, maxMs: 3000, icon: "scroll" },
  { id: "punch", title: "Do this move: a quick punch toward the camera", hint: "From a fist, punch once toward the phone.", detect: "punch", holdMs: 400, maxMs: 3000, icon: "punch", motion: true },
];

export const GUIDE = {
  restMs: 2000,
  hintAfterMs: 2000,
  progressDecay: 1.6, // progress units/ms lost when pose drops, relative to fill
};

export function poseMatches(step, sample) {
  const left = sample?.hands?.left;
  const right = sample?.hands?.right;
  const one = (pose) => {
    const hits = [left, right].filter((h) => h && h.pose === pose);
    return hits.length === 1 ? hits[0] : null;
  };
  const both = (pose) => left?.pose === pose && right?.pose === pose;
  switch (step.detect) {
    case "open-one": return !!one("open");
    case "point-one": return !!one("point");
    case "fist-one": return !!one("fist");
    case "fist-both": return !!both("fist");
    case "open-both": return !!both("open");
    case "zoom": return sample?.spread?.mode === "zoom";
    case "scroll": return sample?.spread?.mode === "scroll";
    case "punch": return !!sample?.punch;
    default: return false;
  }
}

/**
 * Pure guided-mapping machine.
 * phase: idle | hold | gotit | relax | hint | complete
 */
export class GuidedMapper {
  constructor(steps = GUIDE_STEPS, cfg = GUIDE) {
    this.steps = steps;
    this.cfg = cfg;
    this.index = 0;
    this.phase = "idle";
    this.stableMs = 0;
    this.stepStartedAt = 0;
    this.phaseAt = 0;
    this.seenPose = false;
    this.results = [];
  }

  get step() {
    return this.steps[this.index] || null;
  }

  start(t) {
    this.index = 0;
    this.results = [];
    this._enterHold(t);
    return this.snapshot(t);
  }

  _enterHold(t) {
    this.phase = "hold";
    this.stableMs = 0;
    this.stepStartedAt = t;
    this.phaseAt = t;
    this.seenPose = false;
  }

  update(t, sample, dt) {
    if (this.phase === "idle" || this.phase === "complete") return this.snapshot(t);
    const step = this.step;
    if (!step) {
      this.phase = "complete";
      this.phaseAt = t;
      return this.snapshot(t);
    }

    if (this.phase === "gotit") {
      // brief celebration, then Relax
      if (t - this.phaseAt >= 700) {
        this.phase = "relax";
        this.phaseAt = t;
      }
      return this.snapshot(t);
    }

    if (this.phase === "relax") {
      if (t - this.phaseAt >= this.cfg.restMs) this._next(t);
      return this.snapshot(t);
    }

    if (this.phase === "hint") {
      // Keep watching — if the pose appears, resume filling without adding extra required time
      const match = poseMatches(step, sample);
      if (match) {
        this.phase = "hold";
        this.phaseAt = t;
        this.seenPose = true;
      }
      // If they later accumulate enough while we slipped back to hold, the hold branch handles it.
      return this.snapshot(t);
    }

    // hold
    const match = poseMatches(step, sample);
    const elapsed = t - this.stepStartedAt;
    if (match) {
      this.seenPose = true;
      this.stableMs += dt || 33;
      if (this.stableMs >= step.holdMs) {
        this.results.push({ id: step.id, title: step.title, ok: true, stableMs: this.stableMs, elapsed });
        this.phase = "gotit";
        this.phaseAt = t;
        return this.snapshot(t, { justGotIt: true });
      }
    } else {
      // Progress only fills while stable; decay a little when the pose drops
      this.stableMs = Math.max(0, this.stableMs - (dt || 33) * this.cfg.progressDecay);
    }

    if (!this.seenPose && elapsed >= this.cfg.hintAfterMs) {
      this.phase = "hint";
      this.phaseAt = t;
      return this.snapshot(t);
    }
    if (elapsed >= step.maxMs && this.stableMs < step.holdMs) {
      this.phase = "hint";
      this.phaseAt = t;
      return this.snapshot(t);
    }
    return this.snapshot(t);
  }

  skip(t) {
    if (!this.step || this.phase === "complete" || this.phase === "idle") return this.snapshot(t);
    this.results.push({ id: this.step.id, title: this.step.title, ok: false, skipped: true, stableMs: this.stableMs });
    this.phase = "relax";
    this.phaseAt = t;
    return this.snapshot(t);
  }

  _next(t) {
    this.index += 1;
    if (this.index >= this.steps.length) {
      this.phase = "complete";
      this.phaseAt = t;
    } else {
      this._enterHold(t);
    }
  }

  snapshot(t, extra = {}) {
    const step = this.step;
    const progress = step ? Math.min(1, this.stableMs / step.holdMs) : 1;
    return {
      phase: this.phase,
      index: this.index,
      total: this.steps.length,
      step,
      progress,
      stableMs: this.stableMs,
      results: [...this.results],
      justGotIt: !!extra.justGotIt,
      t,
    };
  }
}

export function summariseGuide(results, steps = GUIDE_STEPS) {
  const ok = results.filter((r) => r.ok).length;
  return {
    ok,
    total: steps.length,
    missed: steps.filter((s) => !results.some((r) => r.id === s.id && r.ok)).map((s) => s.id),
    results,
  };
}

/** Convenience: classify a live frame for the guide (spread + punch flags). */
export function guideSample(hands, body, punchHist, t) {
  const spread = detectArmSpread(body);
  const punch = detectPunch(punchHist, t);
  return { hands, body, spread, punch: punch.punch };
}

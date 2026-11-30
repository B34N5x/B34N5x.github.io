/* MC² by B34N5 — profiles and guided mapping. © B34N5 2026 */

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

export const PROFILE_VERSION = 3;

export function defaultStandingMap() {
  return Object.fromEntries(DEFAULT_BINDINGS.map((b) => [b.id, { ...b }]));
}

export const PROFILE_COLORS = ["#3df58f", "#5b8cff", "#f3c56b", "#ff7a7a", "#c77dff", "#2ee6d0"];

export function nextProfileColor(existing = []) {
  const used = new Set((existing || []).map((p) => p.color));
  return PROFILE_COLORS.find((c) => !used.has(c)) || PROFILE_COLORS[(existing.length) % PROFILE_COLORS.length];
}

export function createBeansProfile() {
  return {
    id: "beans",
    name: "B34N5",
    role: "owner",
    version: PROFILE_VERSION,
    color: PROFILE_COLORS[0],
    hasControl: true,
    mappings: {
      standing: defaultStandingMap(),
      sitting: {},
    },
    customGestures: [],
    thresholds: { ...CONFIG },
    targetSelection: ["dummy", "smarthome-sim", "dume-log"],
    calibrated: false,
    calibration: null,
    postureCalib: { standing: null, sitting: null, reclined: null },
    proportions: null,
  };
}

/** @deprecated alias — owner display name is B34N5; id stays beans. */
export const createOwnerProfile = createBeansProfile;

export function createNamedProfile(name, { color, existing = [] } = {}) {
  const base = createBeansProfile();
  base.id = `p-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e4).toString(36)}`;
  base.name = String(name || "").trim() || "Untitled";
  base.role = "member";
  base.color = color || nextProfileColor(existing);
  base.hasControl = true;
  return base;
}

export function ensureOwnerDisplayName(profile) {
  if (profile && profile.id === "beans" && (!profile.name || profile.name === "Beans")) {
    profile.name = "B34N5";
  }
  return profile;
}

/** Sitting uses standing bindings until a sitting override is set. Reclined falls back to sitting, then standing. */
export function bindingsFor(profile, posture) {
  const standing = { ...(profile?.mappings?.standing || defaultStandingMap()) };
  if (posture === "sitting") return { ...standing, ...(profile?.mappings?.sitting || {}) };
  if (posture === "reclined") return { ...standing, ...(profile?.mappings?.sitting || {}), ...(profile?.mappings?.reclined || {}) };
  return standing;
}

export function resolveBinding(profile, posture, gestureId) {
  if (!gestureId) return null;
  const maps = bindingsFor(profile, posture);
  return maps[gestureId] ? { ...maps[gestureId] } : null;
}

export function setBinding(profile, posture, gestureId, patch) {
  const slot = posture === "sitting" || posture === "reclined" ? posture : "standing";
  if (!profile.mappings) profile.mappings = { standing: defaultStandingMap(), sitting: {} };
  if (!profile.mappings[slot]) profile.mappings[slot] = {};
  const prev = profile.mappings[slot][gestureId] || profile.mappings.standing?.[gestureId] || { id: gestureId };
  profile.mappings[slot][gestureId] = { ...prev, ...patch, id: gestureId };
  return profile.mappings[slot][gestureId];
}

export function clearSittingOverride(profile, gestureId) {
  if (profile?.mappings?.sitting) delete profile.mappings.sitting[gestureId];
}

export const KEY_COMBO_PRESETS = [
  { id: "ctrl-alt-delete", keys: ["Ctrl", "Alt", "Delete"], note: "Windows blocks software from sending Ctrl+Alt+Delete." },
  { id: "alt-tab", keys: ["Alt", "Tab"] },
  { id: "win-d", keys: ["Win", "D"] },
  { id: "win-l", keys: ["Win", "L"] },
  { id: "ctrl-c", keys: ["Ctrl", "C"] },
  { id: "ctrl-v", keys: ["Ctrl", "V"] },
  { id: "ctrl-z", keys: ["Ctrl", "Z"] },
];

export const KEY_COMBO_LIMITS = {
  delivered: false,
  reason: "A browser cannot press OS keys. This pass only logs a command event. A future PC/Pi receiver is deferred.",
  cadBlocked: "Windows blocks software from sending Ctrl+Alt+Delete.",
};

export function parseKeyCombo(str) {
  if (Array.isArray(str)) return str.map((k) => String(k).trim()).filter(Boolean);
  return String(str || "")
    .split("+")
    .map((k) => k.trim())
    .filter(Boolean);
}

export function formatKeyCombo(keys) {
  return parseKeyCombo(keys).join("+");
}

export function isCtrlAltDelete(keys) {
  const k = parseKeyCombo(keys).map((x) => x.toLowerCase());
  return k.includes("ctrl") && k.includes("alt") && (k.includes("delete") || k.includes("del"));
}

export function keyComboEvent(keys, extra = {}) {
  const list = parseKeyCombo(keys);
  const ev = {
    action: "key-combo",
    type: "command",
    keys: list,
    label: formatKeyCombo(list),
    delivered: false,
    reason: KEY_COMBO_LIMITS.reason,
    blocked: isCtrlAltDelete(list) ? KEY_COMBO_LIMITS.cadBlocked : null,
    ...extra,
  };
  return ev;
}

export const BINDABLE_ACTIONS = [
  "left-click", "right-click", "hover", "scroll", "zoom",
  "cursor-move", "system-on", "system-off", "key-combo",
];

/** Upgrade a v1 (flat mappings) profile, or fill missing v2 fields. */
export function normalizeProfile(raw) {
  const base = createBeansProfile();
  if (!raw) return base;
  if (raw.mappings?.palm && !raw.mappings?.standing) {
    const flat = { ...raw.mappings };
    delete flat.standing;
    delete flat.sitting;
    base.mappings.standing = { ...base.mappings.standing, ...flat };
  } else {
    if (raw.mappings?.standing) base.mappings.standing = { ...base.mappings.standing, ...raw.mappings.standing };
    if (raw.mappings?.sitting) base.mappings.sitting = { ...raw.mappings.sitting };
    if (raw.mappings?.reclined) base.mappings.reclined = { ...raw.mappings.reclined };
  }
  if (Array.isArray(raw.customGestures)) base.customGestures = raw.customGestures;
  if (raw.postureCalib) base.postureCalib = { ...base.postureCalib, ...raw.postureCalib };
  if (raw.calibrated) base.calibrated = true;
  if (raw.calibration) base.calibration = raw.calibration;
  if (Array.isArray(raw.targetSelection)) base.targetSelection = raw.targetSelection;
  if (raw.thresholds) base.thresholds = { ...base.thresholds, ...raw.thresholds };
  if (raw.color) base.color = raw.color;
  if (typeof raw.hasControl === "boolean") base.hasControl = raw.hasControl;
  if (raw.proportions) base.proportions = raw.proportions;
  if (raw.id && raw.id !== "beans") base.id = raw.id;
  if (raw.name) base.name = raw.name;
  if (raw.role) base.role = raw.role;
  ensureOwnerDisplayName(base);
  return base;
}

export const PROFILE_STORE_VERSION = 3;

export function createProfileStore() {
  const owner = createBeansProfile();
  return { version: PROFILE_STORE_VERSION, profiles: [owner], selectedId: owner.id };
}

/** Migrate v1/v2 single-profile localStorage or a v3 store into a profile list. */
export function normalizeProfileStore(raw, fallbackV2, fallbackV1) {
  const store = createProfileStore();
  const src = raw || (fallbackV2 ? { profiles: [fallbackV2], selectedId: fallbackV2.id || "beans" } : null)
    || (fallbackV1 ? { profiles: [fallbackV1], selectedId: "beans" } : null);
  if (!src) return store;
  if (Array.isArray(src.profiles) && src.profiles.length) {
    store.profiles = src.profiles.map((p) => normalizeProfile(p));
  } else if (src.mappings || src.name || src.id) {
    store.profiles = [normalizeProfile(src)];
  }
  if (!store.profiles.some((p) => p.id === "beans")) {
    store.profiles.unshift(createBeansProfile());
  } else {
    const owner = store.profiles.find((p) => p.id === "beans");
    ensureOwnerDisplayName(owner);
  }
  store.selectedId = src.selectedId && store.profiles.some((p) => p.id === src.selectedId)
    ? src.selectedId
    : "beans";
  return store;
}

export function profileById(store, id) {
  return (store?.profiles || []).find((p) => p.id === id) || null;
}

export function bindingToRoute(binding, extra = {}) {
  if (!binding) return null;
  if (binding.action === "key-combo") return { ...keyComboEvent(binding.keys || []), gesture: binding.id, ...extra };
  return { action: binding.action, gesture: binding.id, keys: binding.keys, ...extra };
}

/**
 * Intended routes for a recognised gesture. Returns [] while the system is OFF.
 * Activation (fist-toggle) is never produced here.
 */
export function planRoutes({ enabled, profile, posture, observed, customMatch } = {}) {
  if (!enabled) return [];
  if (customMatch) return [bindingToRoute(customMatch, { source: "custom", posture })].filter(Boolean);
  if (!observed) return [];
  const binding = resolveBinding(profile, posture, observed) || { id: observed, action: observed === "palm" ? "left-click" : observed === "punch" ? "right-click" : observed === "point" ? "cursor-move" : observed };
  return [bindingToRoute(binding, { source: "binding", posture })].filter(Boolean);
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
  { id: "punch", title: "Do this move: a quick punch toward the camera", hint: "From a fist, punch once toward the camera.", detect: "punch", holdMs: 400, maxMs: 3000, icon: "punch", motion: true },
];

/** Live guided run prepends sitting + standing calibration. Tests that pass GUIDE_STEPS stay on the original 8 poses. */
export const LIVE_GUIDE_STEPS = [
  { id: "stand-calib", title: "Hold this pose: stand still", hint: "Stand upright, feet on the floor, arms relaxed. We’ll save a standing calibration for Beans.", detect: "stand-still", holdMs: 1500, maxMs: 3000, icon: "stand", calib: "standing" },
  { id: "sit-calib", title: "Hold this pose: sit still", hint: "Sit down with your torso upright. We’ll save a sitting calibration so arm-spread still works with elbows at rest.", detect: "sit-still", holdMs: 1500, maxMs: 3000, icon: "sit", calib: "sitting" },
  ...GUIDE_STEPS,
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
    case "stand-still": return sample?.posture?.posture === "standing" && (sample?.posture?.confidence ?? 0) >= 0.4;
    case "sit-still": return sample?.posture?.posture === "sitting" && (sample?.posture?.confidence ?? 0) >= 0.4;
    default: return false;
  }
}

/**
 * Pure guided-mapping machine.
 * phase: idle | hold | gotit | relax | hint | paused | complete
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
    this._pausedPhase = null;
    this._pausedAt = 0;
  }

  get step() {
    return this.steps[this.index] || null;
  }

  start(t) {
    this.index = 0;
    this.results = [];
    this._pausedPhase = null;
    this._pausedAt = 0;
    this._enterHold(t);
    return this.snapshot(t);
  }

  _enterHold(t) {
    this.phase = "hold";
    this.stableMs = 0;
    this.stepStartedAt = t;
    this.phaseAt = t;
    this.seenPose = false;
    this._pausedPhase = null;
    this._pausedAt = 0;
  }

  pause(t) {
    if (this.phase === "idle" || this.phase === "complete" || this.phase === "paused") {
      return this.snapshot(t);
    }
    this._pausedPhase = this.phase;
    this._pausedAt = t;
    this.phase = "paused";
    return this.snapshot(t);
  }

  resume(t) {
    if (this.phase !== "paused") return this.snapshot(t);
    const dt = t - (this._pausedAt || t);
    this.stepStartedAt += dt;
    this.phaseAt += dt;
    this.phase = this._pausedPhase || "hold";
    this._pausedPhase = null;
    this._pausedAt = 0;
    return this.snapshot(t);
  }

  redo(t) {
    if (this.phase === "idle" || this.phase === "complete") return this.snapshot(t);
    const last = this.results[this.results.length - 1];
    if ((this.phase === "gotit" || this.phase === "relax" || this.phase === "paused") && last && last.id === this.step?.id) {
      this.results.pop();
    }
    this._enterHold(t);
    return this.snapshot(t);
  }

  update(t, sample, dt) {
    if (this.phase === "idle" || this.phase === "complete" || this.phase === "paused") return this.snapshot(t);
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
      nextStep: this.index + 1 < this.steps.length ? this.steps[this.index + 1] : null,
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
export function guideSample(hands, body, punchHist, t, analysis3d) {
  const spread2 = detectArmSpread(body);
  const spread = analysis3d?.spread?.mode ? analysis3d.spread : spread2;
  const punch = detectPunch(punchHist, t);
  return { hands, body, spread, punch: punch.punch, posture: analysis3d?.posture || null, analysis3d: analysis3d || null };
}

export const ACTIVATION_COLLISION = "collides with the activation gesture (both fists, then open twice)";

export function looksLikeActivationPose(signature) {
  const l = signature?.hands?.left;
  const r = signature?.hands?.right;
  return (l === "fist" && r === "fist") || (l === "open" && r === "open");
}

/**
 * Reject a self-mapped held pose that would steal the fist-toggle or an existing binding.
 * Pure; does not write the profile.
 */
export function collisionCheck({ signature, action, posture, profile, name, scoreFn } = {}) {
  if (looksLikeActivationPose(signature)) {
    return { ok: false, reason: ACTIVATION_COLLISION };
  }
  if (action === "system-on" || action === "system-off") {
    return { ok: false, reason: ACTIVATION_COLLISION };
  }
  const list = profile?.customGestures || [];
  const scorer = scoreFn;
  for (const g of list) {
    if ((g.posture || "standing") !== (posture || "standing")) continue;
    if (name && g.name && g.name.trim().toLowerCase() === String(name).trim().toLowerCase()) {
      return { ok: false, reason: `collides with existing binding “${g.name}”` };
    }
    if (signature && g.signature && scorer) {
      const s = scorer(signature, g.signature);
      if (s >= 0.85) return { ok: false, reason: `collides with existing binding “${g.name || g.id}”` };
    }
  }
  return { ok: true };
}


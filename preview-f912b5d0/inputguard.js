/* MC² by B34N5 — physical input coexistence with gesture control. © B34N5 2026 */

export const POINTER_SUPPRESS_MS = 300;

export const INPUT_POLICY = {
  webHid: false,
  webUsb: false,
  synthesiseDomClicks: false,
  keyComboFromKeyboard: false,
  gestureCursorPointerEvents: "none",
  suppressMs: POINTER_SUPPRESS_MS,
  designedUiHits: ["stage-pause", "btn-video-pause", "dummy-hit"],
};

/**
 * Keeps the real pointer / touch / pen / keyboard independent of the gesture cursor.
 * Gesture actions are suppressed for suppressMs after real pointer activity on UI
 * controls, and real clicks are never promoted into gesture routes.
 */
export class InputGuard {
  constructor({ suppressMs = POINTER_SUPPRESS_MS } = {}) {
    this.suppressMs = suppressMs;
    this.lastUiPointerAt = -Infinity;
    this.lastGestureActionAt = -Infinity;
    this.lastUiType = null;
  }

  noteUiPointer(t, info = {}) {
    this.lastUiPointerAt = t;
    this.lastUiType = info.type || info.pointerType || "pointer";
  }

  noteGestureAction(t) {
    this.lastGestureActionAt = t;
  }

  shouldSuppressGesture(t) {
    return t - this.lastUiPointerAt < this.suppressMs;
  }

  /** Real UI clicks never become gesture routes. */
  clickIsGestureRoute() {
    return false;
  }

  /** Keydown / shortcuts never fire log-only key-combo bindings. */
  keyboardFiresKeyCombo() {
    return INPUT_POLICY.keyComboFromKeyboard;
  }
}

export function isUiControl(el) {
  if (!el || el === document.body || el === document.documentElement) return false;
  return !!el.closest?.("button, a, input, select, textarea, label, .btn, .hit, .switch, .pills, [role='button']");
}

export function isStageBackground(el) {
  if (!el) return false;
  if (isUiControl(el)) return false;
  return !!el.closest?.("#stage, #cam, #overlay, #live-3d-wrap");
}

export function designedHitAllowed(id) {
  return INPUT_POLICY.designedUiHits.includes(id);
}

/** Attach passive UI listeners. Never requests WebHID/WebUSB. */
export function attachInputGuard(guard, root = document, now = () => performance.now()) {
  const note = (ev) => {
    const t = ev.timeStamp || now();
    if (isUiControl(ev.target)) guard.noteUiPointer(t, { type: ev.pointerType || ev.type });
  };
  const opts = { capture: true, passive: true };
  root.addEventListener("pointerdown", note, opts);
  root.addEventListener("touchstart", note, opts);
  // Keyboard is not used to fire gesture key-combos; do not preventDefault.
  const onKey = () => {};
  root.addEventListener("keydown", onKey, { capture: true, passive: true });
  const onPad = () => {};
  window.addEventListener("gamepadconnected", onPad);
  window.addEventListener("gamepaddisconnected", onPad);
  return () => {
    root.removeEventListener("pointerdown", note, opts);
    root.removeEventListener("touchstart", note, opts);
    root.removeEventListener("keydown", onKey, { capture: true, passive: true });
    window.removeEventListener("gamepadconnected", onPad);
    window.removeEventListener("gamepaddisconnected", onPad);
  };
}

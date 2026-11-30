/* MC² by B34N5 — camera health, alert, and fixed capture constraints. © B34N5 2026 */

export const CAMERA_ALERT_TEXT = "Camera off — motion and gesture controls are OFF. No camera connected.";

/** Lowest workable capture. Never changed after getUserMedia. No zoom, no applyConstraints. */
export const CAMERA_BASE = { width: 640, height: 360 };
export const CAMERA_BASE_ALT = { width: 640, height: 480 };

export const CAMERA_LADDER = [
  { id: "640x360", width: 640, height: 360, label: "640×360 (lowest)" },
  { id: "640x480", width: 640, height: 480, label: "640×480" },
  { id: "960x540", width: 960, height: 540, label: "960×540" },
];
export const CAMERA_RES_DEFAULT = "640x360";
export const CAMERA_RES_KEY = "b34n5.gestureTest.cameraRes.v1";

export function cameraLadderEntry(id) {
  return CAMERA_LADDER.find((r) => r.id === id) || CAMERA_LADDER[0];
}

export function cameraConstraintSets(preferredId = CAMERA_RES_DEFAULT) {
  const pref = cameraLadderEntry(preferredId);
  const rest = CAMERA_LADDER.filter((r) => r.id !== pref.id);
  const ordered = [pref, ...rest];
  return ordered.map((r) => ({
    id: r.id,
    audio: false,
    video: { facingMode: { ideal: "user" }, width: { ideal: r.width }, height: { ideal: r.height } },
  }));
}

export function withFacing(constraints, facing) {
  return {
    audio: false,
    video: { ...constraints.video, facingMode: { ideal: facing || "user" } },
  };
}

/**
 * Pure state machine for the camera-off alert.
 * Hidden-tab mute is not shown until the tab is visible again without a live track.
 * Nothing may route while alert is shown or the stream is not live.
 */
export function evaluateCameraHealth({
  denied = false,
  stream = null,
  visible = true,
  videoWidth = 0,
  endedEvent = false,
  unplugged = false,
  mutedEvent = false,
} = {}) {
  const tracks = typeof stream?.getVideoTracks === "function"
    ? stream.getVideoTracks()
    : (stream?.tracks || []);
  const hasTrack = tracks.length > 0;
  const anyLive = tracks.some((t) => (t.readyState || "live") === "live" && !t.ended);
  const anyEnded = endedEvent || tracks.some((t) => t.readyState === "ended" || t.ended);
  const anyMuted = mutedEvent || tracks.some((t) => t.muted && (t.readyState || "live") === "live");

  let reason = null;
  if (denied) reason = "denied";
  else if (unplugged) reason = "unplugged";
  else if (anyEnded || endedEvent) reason = "ended";
  else if (!stream || !hasTrack) reason = "no-stream";
  else if (visible && !anyLive) reason = "resume-without-stream";
  else if (visible && anyMuted && !videoWidth) reason = "muted";

  if (!visible && (reason === "muted" || reason === "resume-without-stream" || reason === "no-stream") && !denied && !unplugged && !endedEvent && !anyEnded) {
    return { alert: false, reason: "hidden", live: false, routesAllowed: false };
  }

  const alert = !!reason;
  return {
    alert,
    reason: reason || (anyLive ? "live" : "unknown"),
    live: !!anyLive && !denied,
    routesAllowed: !!anyLive && !alert && !denied,
    message: alert ? CAMERA_ALERT_TEXT : "",
  };
}

/** Capture settings are immutable for the session after getUserMedia. */
export function sessionConstraintsLocked(openedWith) {
  return { ...openedWith, locked: true };
}

export function loadCameraRes(storage) {
  try {
    const store = storage || (typeof localStorage !== "undefined" ? localStorage : null);
    const raw = store?.getItem?.(CAMERA_RES_KEY);
    if (CAMERA_LADDER.some((r) => r.id === raw)) return raw;
  } catch {}
  return CAMERA_RES_DEFAULT;
}

export function saveCameraRes(id, storage) {
  const entry = cameraLadderEntry(id);
  try {
    const store = storage || (typeof localStorage !== "undefined" ? localStorage : null);
    store?.setItem?.(CAMERA_RES_KEY, entry.id);
  } catch {}
  return entry.id;
}

/** Constraints used at getUserMedia time; never applyConstraints after this. */
export function initialGetUserMediaConstraints(preferredId, facing = "user") {
  return cameraConstraintSets(preferredId).map((c) => withFacing(c, facing));
}

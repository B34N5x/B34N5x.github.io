/* MC² by B34N5 gesture control test page, for the DUM-E=MC² device. Preview only. © B34N5 2026 */

import {
  FilesetResolver,
  PoseLandmarker,
  HandLandmarker,
} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/vision_bundle.mjs";

import {
  CONFIG,
  classifyHand,
  assessBody,
  detectArmSpread,
  detectPunch,
  Smoother,
  Calibration,
  VideoLock,
  ToggleMachine,
  nearBeat,
  clamp,
  mergeHandSources,
  coverMap,
  cursorSource,
} from "./gestures.js";

import {
  createBeansProfile,
  GuidedMapper,
  GUIDE_STEPS,
  LIVE_GUIDE_STEPS,
  summariseGuide,
  guideSample,
  bindingsFor,
  resolveBinding,
  setBinding,
  clearSittingOverride,
  planRoutes,
  keyComboEvent,
  formatKeyCombo,
  parseKeyCombo,
  collisionCheck,
  normalizeProfile,
  normalizeProfileStore,
  createNamedProfile,
  createProfileStore,
  ensureOwnerDisplayName,
  BINDABLE_ACTIONS,
  KEY_COMBO_PRESETS,
} from "./profiles.js";

import {
  GestureRecorder,
  skeletonFromFrame,
  replayFrame,
  sequenceScore,
  HeldPoseCapture,
  poseSignatureFrom,
  signatureScore,
  bestCustomMatch,
  heldPoseToGesture,
} from "./recorder.js";

import {
  ControlSession,
  pickCursorPoint,
  distanceGain,
  detectChannels,
  pickObserved,
  FEEL,
  relativeFingertip,
} from "./control.js";

import {
  analysePose3D,
  capturePostureCalibration,
  mergePostureCalib,
  projectStick,
  POSE_BONES,
  toBodyFrame,
  bothIndexAxes,
  describeLiveGesture,
  vadd,
  vscale,
} from "./body3d.js";

import {
  PersonTracker,
  SharedDriver,
  captureProportions,
  matchProfile,
  assignHandsToPoses,
  imageCentroid,
  wristPoints,
  wristsVisible,
  personMayRoute,
  clampedPoseCount,
  tickedProfileCount,
  inferenceIntervalMs,
  POWER,
  RECOGNITION,
} from "./people.js";

import {
  InputGuard,
  attachInputGuard,
  designedHitAllowed,
  POINTER_SUPPRESS_MS,
  INPUT_POLICY,
} from "./inputguard.js";

import {
  CAMERA_ALERT_TEXT,
  CAMERA_LADDER,
  CAMERA_RES_DEFAULT,
  cameraConstraintSets,
  cameraLadderEntry,
  withFacing,
  evaluateCameraHealth,
  sessionConstraintsLocked,
  loadCameraRes,
  saveCameraRes,
} from "./camera.js";

import {
  handRoiFromPose,
  unionRois,
  remapHandLandmarks,
  drawVideoRoi,
} from "./handroi.js";

import {
  defaultTargetCatalog,
  ActionRouter,
  STORAGE_KEYS,
  loadJson,
  saveJson,
  createMappingSet,
  listMappingSets,
  saveMappingSet,
  deleteMappingSet,
} from "./router.js";

const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm";
const POSE_MODEL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";
const HAND_MODEL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

const CHECKS = [
  { id: "calib", name: "Calibration (head, hands, feet steady ~2s, then hide)" },
  { id: "point", name: "Index-finger point drives cursor (smoothed)" },
  { id: "hover", name: "Point held ~0.6s = hover" },
  { id: "drag", name: "Held point + move = drag" },
  { id: "punch", name: "Quick punch toward camera = right-click" },
  { id: "palm", name: "One-hand open palm = left-click / select" },
  { id: "scroll", name: "Arms spread vertically = scroll" },
  { id: "zoom", name: "Arms spread horizontally = zoom" },
  { id: "on", name: "Open both fists twice (after a held fist) = ON" },
  { id: "off", name: "Open both fists once = OFF (all targets off)" },
  { id: "lock", name: "Video lock suppresses fist toggles while Pulse Drill plays" },
  { id: "beat", name: "Beat-timing filter ignores fist-opens within ~150ms of a beat" },
  { id: "pause", name: "Point + palm on Pause lifts the lock after 1s" },
  { id: "fist-dist", name: "Fist vs open hand recorded at a measured distance" },
];

const $ = (id) => document.getElementById(id);

const state = {
  facing: "user",
  stream: null,
  pose: null,
  hands: null,
  running: false,
  lastTs: 0,
  body: null,
  punchHist: [],
  left: null,
  right: null,
  leftPoseAt: 0,
  rightPoseAt: 0,
  pointSince: null,
  lastPoint: null,
  dragging: false,
  hoverOn: false,
  lastClickAt: 0,
  lastPunchAt: 0,
  lastScrollAt: 0,
  lastZoomAt: 0,
  lastZoomSpan: null,
  smoother: new Smoother(),
  calib: new Calibration(),
  lock: new VideoLock(),
  toggle: new ToggleMachine(),
  cursor: { x: 0.5, y: 0.5 },
  checks: Object.fromEntries(CHECKS.map((c) => [c.id, { status: "untested", confidence: 0, notes: "" }])),
  distanceM: 2,
  distSample: null,
  distResults: [],
  testMode: false,
  lastRouted: {},
  lastRoutedSummary: "none yet",
  poseLm: null,
  profile: createBeansProfile(),
  guide: new GuidedMapper(LIVE_GUIDE_STEPS),
  guideSnap: null,
  recorder: new GestureRecorder(),
  held: new HeldPoseCapture(),
  mineMode: "motion",
  bindPosture: "standing",
  analysis3d: null,
  poseWorld: null,
  fingerTrail: [],
  lastKeyComboAt: 0,
  lastCustomFireAt: 0,
  lastLiveLabel: "none (inactive)",
  profiles: [/* filled after create */],
  selectedProfileId: "beans",
  tracker: new PersonTracker(),
  driver: new SharedDriver(),
  sessions: new Map(),
  inputGuard: new InputGuard(),
  batterySaver: false,
  wakeLockWanted: true,
  wakeLock: null,
  show3dOff: false,
  hide3dOverlay: false,
  cameraDenied: false,
  cameraEnded: false,
  cameraUnplugged: false,
  cameraMuted: false,
  cameraResId: CAMERA_RES_DEFAULT,
  sessionConstraints: null,
  actualRes: null,
  cursorMode: "relative",
  lastSessionSavedAt: 0,
  mappingDownloadDone: false,
  poseCount: 1,
  vision: null,
  lastInferMs: 0,
  lastInferAt: 0,
  lastDrawAt: 0,
  fps: 0,
  fpsCount: 0,
  fpsAt: 0,
  tracks: [],
  replayRaf: 0,
  deviceOnline: false,
  control: new ControlSession(),
  cursorSource: null,
  cursorGain: 1,
  video: {
    playing: false,
    paused: false,
    ended: false,
    interactive: true,
    startedAt: 0,
    pausedAt: 0,
    endedAt: 0,
    beats: [],
    bpm: 100,
    durationMs: 24000,
    raf: 0,
    audio: null,
  },
  logLines: [],
};

const dummyHooks = { onAction: () => renderDummy(), onStatus: () => renderTargets() };
const homeHooks = { onAction: () => renderHome(), onStatus: () => renderTargets() };
const dumeHooks = { onAction: () => {}, onStatus: () => renderTargets() };

const router = new ActionRouter(defaultTargetCatalog({
  dummy: dummyHooks,
  smarthome: homeHooks,
  dume: dumeHooks,
}), { activeIds: ["dummy"] });

router.onLog = (entry) => { appendLog(entry); rememberRouted(entry); };

function restoreTargets() {
  const saved = loadJson(STORAGE_KEYS.targets, null);
  if (saved?.activeIds) router.applySelection(saved.activeIds);
}

function persistTargets() {
  saveJson(STORAGE_KEYS.targets, { activeIds: router.selectedIds() });
}

function mark(id, status, confidence, notes) {
  const cur = state.checks[id];
  if (!cur) return;
  if (cur.status === "pass" && status !== "fail") {
    cur.confidence = Math.max(cur.confidence, confidence || 0);
    if (notes) cur.notes = notes;
    renderChecks();
    return;
  }
  cur.status = status;
  if (confidence != null) cur.confidence = confidence;
  if (notes) cur.notes = notes;
  renderChecks();
}

function renderChecks() {
  const ul = $("checks");
  ul.innerHTML = "";
  for (const c of CHECKS) {
    const rec = state.checks[c.id];
    const li = document.createElement("li");
    const markEl = document.createElement("span");
    markEl.className = "mark " + (rec.status === "pass" ? "pass" : rec.status === "fail" ? "fail" : "");
    markEl.textContent = rec.status === "untested" ? "—" : rec.status.toUpperCase();
    const body = document.createElement("div");
    body.innerHTML = `<div>${esc(c.name)}</div><div class="tiny mono">${(rec.confidence * 100).toFixed(0)}% ${esc(rec.notes || "")}</div>`;
    const btns = document.createElement("div");
    const pass = document.createElement("button");
    pass.type = "button";
    pass.className = "tinybtn";
    pass.textContent = "Pass";
    pass.addEventListener("click", () => mark(c.id, "pass", Math.max(rec.confidence, 1), "marked by tester"));
    const fail = document.createElement("button");
    fail.type = "button";
    fail.className = "tinybtn";
    fail.textContent = "Fail";
    fail.addEventListener("click", () => mark(c.id, "fail", rec.confidence, "marked by tester"));
    btns.append(pass, fail);
    li.append(markEl, body, btns);
    ul.append(li);
  }
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
}

function renderTargets() {
  const list = $("target-list");
  const select = $("target-select");
  const items = router.list();
  select.innerHTML = "";
  for (const t of items) {
    const opt = document.createElement("option");
    opt.value = t.id;
    opt.textContent = t.kind === "needs-approval" ? `${t.name} — needs approval` : t.name;
    opt.disabled = t.kind === "needs-approval";
    select.append(opt);
  }
  list.innerHTML = "";
  for (const t of items) {
    const li = document.createElement("li");
    if (t.kind === "needs-approval") li.className = "stub";
    const lab = document.createElement("label");
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = t.active;
    cb.disabled = !t.selectable;
    cb.addEventListener("change", async () => {
      router.setActive(t.id, cb.checked);
      if (cb.checked) await tConnect(t.id);
      else {
        const ad = router.targets.find((x) => x.id === t.id);
        await ad?.disconnect?.();
      }
      persistTargets();
      renderTargets();
    });
    const text = document.createElement("div");
    const stub = t.kind === "needs-approval" ? ' <span class="need">needs approval</span>' : "";
    text.innerHTML = `<div class="name">${esc(t.name)}${stub}</div><div class="meta">${esc(t.status)} · ${t.supportedActions.length ? t.supportedActions.join(", ") : "no actions in this preview"}</div>`;
    lab.append(cb, text);
    li.append(lab);
    list.append(li);
  }
}

async function tConnect(id) {
  const t = router.targets.find((x) => x.id === id);
  if (t) await t.connect();
}

function renderHome() {
  const wrap = $("home-tiles");
  const t = router.targets.find((x) => x.id === "smarthome-sim");
  if (!t) return;
  const { devices, selectedId } = t.state;
  wrap.innerHTML = "";
  for (const d of devices) {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "tile" + (d.on ? " on" : "") + (d.id === selectedId ? " selected" : "");
    el.innerHTML = `<div class="tname">${esc(d.name)}</div><div class="tstate">${d.on ? "ON" : "OFF"} · ${Math.round(d.level)}%</div>`;
    el.addEventListener("click", () => {
      t.state.selectedId = d.id;
      renderHome();
    });
    wrap.append(el);
  }
}

function renderDummy() {
  const t = router.targets.find((x) => x.id === "dummy");
  if (!t) return;
  const s = t.state;
  const world = $("dummy-world");
  const cur = $("dummy-cursor");
  const screen = $("dummy-screen");
  world.style.transform = `translateY(${-s.scroll}px) scale(${s.zoom})`;
  const r = screen.getBoundingClientRect();
  cur.style.left = s.cursor.x * r.width + "px";
  cur.style.top = s.cursor.y * r.height + "px";
  cur.classList.toggle("hover", s.hovering);
  cur.classList.toggle("drag", s.dragging);
  $("dummy-readout").textContent = `zoom ${s.zoom.toFixed(2)} × · scroll ${Math.round(s.scroll)}`;
  if (s.lastClick && performance.now() - (s.lastClick._shown || s.lastClick.t) < 10) {
    /* flash via class below */
  }
  const now = performance.now();
  const flash = (s.flashes || []).find((f) => now - (f._p || (f._p = now)) < 280);
  cur.classList.toggle("flash-left", !!(flash && flash.kind === "left"));
  cur.classList.toggle("flash-right", !!(flash && flash.kind === "right"));
  const tile = $("drag-tile");
  if (s.dragging) {
    tile.style.left = s.cursor.x * 100 + "%";
    tile.style.top = s.cursor.y * 100 + "%";
  }
}

function appendLog(entry) {
  const line = formatLog(entry);
  state.logLines.unshift(line);
  if (state.logLines.length > 80) state.logLines.length = 80;
  const box = $("action-log");
  box.innerHTML = state.logLines
    .slice(0, 24)
    .map((l) => `<div class="${l.bad ? "bad" : ""}">${esc(l.text)}</div>`)
    .join("");
}

function formatLog(entry) {
  if (entry.skipped) return { text: `${entry.action} skipped (${entry.reason})`, bad: true };
  const bits = (entry.targets || []).map((t) => {
    if (t.reason === "not-supported") return `${t.name}: not supported`;
    if (!t.ok) return `${t.name}: ${t.reason || "failed"}`;
    return `${t.name}: ok`;
  });
  const bad = (entry.targets || []).some((t) => !t.ok);
  const who = entry.profile || entry.params?.profile || "";
  return { text: `${who ? who + ": " : ""}${entry.action} → ${bits.join(" · ") || "no targets"}`, bad };
}

function setSysBadge() {
  const anyone = anyActivated();
  const on = anyone || state.testMode;
  $("sys-badge").dataset.on = on ? "1" : "0";
  $("sys-badge").textContent = state.testMode ? "TEST MODE" : (anyone ? "GESTURES ON" : "GESTURES OFF");
  $("lock-dot").hidden = !currentLock().locked;
  $("lock-banner").hidden = !currentLock().locked;
  renderControlChrome();
}

function anyActivated() {
  for (const sess of state.sessions.values()) {
    if (sess.toggle?.enabled) return true;
  }
  return !!state.toggle?.enabled && state.sessions.size === 0;
}

function selectedProfile() {
  return (state.profiles || []).find((p) => p.id === state.selectedProfileId) || state.profile;
}

function sessionFor(trackId) {
  if (!state.sessions.has(trackId)) {
    const s = {
      toggle: new ToggleMachine(),
      control: new ControlSession(),
      punchHist: [],
      left: null,
      right: null,
      leftPoseAt: 0,
      rightPoseAt: 0,
      pointSince: null,
      lastPoint: null,
      dragging: false,
      hoverOn: false,
      lastClickAt: 0,
      lastPunchAt: 0,
      lastScrollAt: 0,
      lastZoomAt: 0,
      lastZoomSpan: null,
      lastKeyComboAt: 0,
      lastCustomFireAt: 0,
    };
    s.control.setCursorMode(state.cursorMode || "relative");
    state.sessions.set(trackId, s);
  }
  return state.sessions.get(trackId);
}

function pruneSessions(liveIds) {
  for (const id of [...state.sessions.keys()]) {
    if (!liveIds.has(id)) state.sessions.delete(id);
  }
}

function renderControlChrome() {
  const badge = $("control-badge");
  const line = $("shared-line");
  const ticked = tickedProfileCount(state.profiles);
  const drv = currentDriverProfile();
  if (badge) {
    if (drv) {
      badge.hidden = false;
      badge.textContent = "Controlling: " + drv.name;
      badge.style.color = drv.color || "";
      badge.style.borderColor = (drv.color || "#3df58f") + "99";
    } else {
      badge.hidden = true;
    }
  }
  if (line) {
    line.hidden = ticked <= 1;
    if (ticked > 1) line.textContent = "Shared control: " + ticked + " people";
  }
}

function currentDriverProfile() {
  const id = state.driver?.driverProfileId;
  return (state.profiles || []).find((p) => p.id === id) || null;
}

let toastTimer = 0;
function showControlToast(name, color) {
  const el = $("control-toast");
  if (!el) return;
  el.hidden = false;
  el.textContent = "Control passed to " + name;
  el.style.color = color || "";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 1600);
}

function currentLock() {
  return state.lock.update(performance.now(), videoSnapshot());
}

function videoSnapshot(t = performance.now()) {
  const v = state.video;
  return {
    playing: v.playing && !v.paused && !v.ended,
    paused: v.paused,
    ended: v.ended,
    interactive: v.interactive,
    beatTimes: v.beats,
    nearBeat: nearBeat(t, v.beats),
  };
}

/* ---------- camera + models ---------- */

function landmarkerOpts(model, extra, delegate = "GPU") {
  return {
    baseOptions: { modelAssetPath: model, delegate },
    runningMode: "VIDEO",
    ...extra,
  };
}

async function loadModels() {
  $("cam-status").textContent = "Loading MC² tracker (MediaPipe, Apache-2.0)…";
  const vision = await FilesetResolver.forVisionTasks(WASM);
  state.vision = vision;
  const n = clampedPoseCount(state.profiles);
  try {
    await createLandmarkers(n, "GPU");
  } catch (err) {
    console.warn("GPU delegate failed, trying CPU", err);
    await createLandmarkers(n, "CPU");
  }
  $("cam-status").textContent = "Tracker ready. Start the camera when you are in frame.";
}

async function createLandmarkers(numPoses, delegate = "GPU") {
  const n = Math.max(1, Math.min(4, numPoses || 1));
  const vision = state.vision;
  if (!vision) return;
  const handOpts = { numHands: Math.min(4, n * 2), minHandDetectionConfidence: 0.25, minHandPresenceConfidence: 0.25, minTrackingConfidence: 0.25 };
  const pose = await PoseLandmarker.createFromOptions(vision, landmarkerOpts(POSE_MODEL, { numPoses: n }, delegate));
  const hands = await HandLandmarker.createFromOptions(vision, landmarkerOpts(HAND_MODEL, handOpts, delegate));
  try { state.pose?.close?.(); } catch {}
  try { state.hands?.close?.(); } catch {}
  state.pose = pose;
  state.hands = hands;
  state.poseCount = n;
  state.poseDelegate = delegate;
}

async function syncPoseCount() {
  const n = clampedPoseCount(state.profiles);
  if (!state.vision || n === state.poseCount) return;
  const del = state.poseDelegate || "GPU";
  try {
    await createLandmarkers(n, del);
  } catch (err) {
    if (del !== "CPU") {
      try { await createLandmarkers(n, "CPU"); } catch (e) { console.warn("pose recount failed", e); }
    } else console.warn("pose recount failed", err);
  }
}

async function startCamera() {
  if (state.stream) {
    for (const tr of state.stream.getTracks()) tr.stop();
    state.stream = null;
  }
  state.cameraDenied = false;
  state.cameraEnded = false;
  state.cameraUnplugged = false;
  state.cameraMuted = false;
  const preferred = state.cameraResId || loadCameraRes() || CAMERA_RES_DEFAULT;
  const ladder = cameraConstraintSets(preferred);
  let lastErr = null;
  let used = null;
  for (const set of ladder) {
    const constraints = withFacing(set, state.facing);
    try {
      state.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: constraints.video });
      used = { ...set, video: constraints.video };
      break;
    } catch (err) {
      lastErr = err;
    }
  }
  if (!state.stream) {
    state.cameraDenied = true;
    $("cam-status").textContent = "Camera permission was denied or failed: " + (lastErr?.message || lastErr || "unknown");
    renderCameraAlert(currentCameraHealth());
    return;
  }
  // Locked for this session. Never applyConstraints / zoom / resolution changes after this.
  state.sessionConstraints = sessionConstraintsLocked(used);
  watchStream(state.stream);
  const video = $("cam");
  video.srcObject = state.stream;
  video.setAttribute("playsinline", "true");
  await video.play().catch(() => {});
  const track = state.stream.getVideoTracks?.()[0];
  const settings = track?.getSettings?.() || {};
  state.actualRes = {
    width: video.videoWidth || settings.width || 0,
    height: video.videoHeight || settings.height || 0,
    requested: preferred,
    used: used?.id || preferred,
  };
  $("btn-camera").textContent = "Restart camera";
  $("cam-status").textContent = `Camera on (${state.facing === "user" ? "front" : "rear"}). Requested ${preferred}, actual ${state.actualRes.width}×${state.actualRes.height}. Prop this device up, 2–3 m away, portrait or landscape. Stop and Start to change resolution.`;
  renderCameraAlert(currentCameraHealth());
  await requestWakeLock();
  if (!state.running) {
    state.running = true;
    requestAnimationFrame(loop);
  }
}

function currentCameraHealth() {
  const video = $("cam");
  return evaluateCameraHealth({
    denied: !!state.cameraDenied,
    stream: state.stream,
    visible: typeof document === "undefined" ? true : document.visibilityState !== "hidden",
    videoWidth: video?.videoWidth || 0,
    endedEvent: !!state.cameraEnded,
    unplugged: !!state.cameraUnplugged,
    mutedEvent: !!state.cameraMuted,
  });
}

function renderCameraAlert(health) {
  const el = $("camera-alert");
  if (!el) return;
  const show = !!health?.alert;
  el.hidden = !show;
  const text = $("camera-alert-text");
  if (text) text.textContent = health?.message || CAMERA_ALERT_TEXT;
  if (show) {
    if ($("cursor")) $("cursor").hidden = true;
    state.driver?.reset?.();
    for (const sess of state.sessions.values()) sess.control?.setEnabled?.({ systemOn: false });
  }
}

function onCameraLost(kind) {
  if (kind === "ended") state.cameraEnded = true;
  if (kind === "muted") state.cameraMuted = true;
  if (kind === "unplugged") state.cameraUnplugged = true;
  renderCameraAlert(currentCameraHealth());
  setSysBadge();
}

function watchStream(stream) {
  if (!stream?.getVideoTracks) return;
  for (const tr of stream.getVideoTracks()) {
    tr.addEventListener("ended", () => onCameraLost("ended"));
    tr.addEventListener("mute", () => onCameraLost("muted"));
    tr.addEventListener("unmute", () => {
      state.cameraMuted = false;
      renderCameraAlert(currentCameraHealth());
    });
  }
}

async function requestWakeLock() {
  try {
    if (!state.wakeLockWanted) return;
    if (!navigator.wakeLock?.request) return;
    state.wakeLock = await navigator.wakeLock.request("screen");
    state.wakeLock.addEventListener?.("release", () => { state.wakeLock = null; });
  } catch {
    state.wakeLock = null;
  }
}

async function releaseWakeLock() {
  try { await state.wakeLock?.release?.(); } catch {}
  state.wakeLock = null;
}

/**
 * HandLandmarker on an OFFSCREEN crop only. The displayed <video> is never
 * cropped, zoomed, or rewritten. Pose always uses the full wide video element.
 */
function detectHandsOffscreen(video, ts, imageLms) {
  if (!state.hands || !video) return null;
  const list = Array.isArray(imageLms) ? imageLms : (imageLms ? [imageLms] : []);
  if (!state.handRoiCanvas) state.handRoiCanvas = document.createElement("canvas");
  const w = video.videoWidth, h = video.videoHeight;
  const rois = [];
  for (const lm of list) {
    for (const side of ["left", "right"]) {
      const r = handRoiFromPose(lm, side, w, h);
      if (r) rois.push(r);
    }
  }
  const roi = unionRois(rois, w, h);
  if (!roi) return null;
  drawVideoRoi(video, roi, state.handRoiCanvas);
  const raw = state.hands.detectForVideo(state.handRoiCanvas, ts);
  if (!raw) return null;
  if (raw.landmarks) raw.landmarks = raw.landmarks.map((lm) => remapHandLandmarks(lm, roi, w, h));
  return raw;
}

function tickFps(ts) {
  state.fpsCount = (state.fpsCount || 0) + 1;
  if (!state.fpsAt) state.fpsAt = ts;
  if (ts - state.fpsAt >= 1000) {
    state.fps = state.fpsCount / ((ts - state.fpsAt) / 1000);
    state.fpsCount = 0;
    state.fpsAt = ts;
  }
}

function hideLive3d() {
  const wrap = $("live-3d-wrap");
  if (wrap) wrap.hidden = true;
}

function showLive3d() {
  const wrap = $("live-3d-wrap");
  if (wrap) wrap.hidden = !!state.hide3dOverlay;
}

function collectSnapTargets() {
  const stage = $("stage");
  if (!stage) return [];
  const sr = stage.getBoundingClientRect();
  const ids = ["dummy-hit", "drag-tile", "stage-pause", "btn-video-pause"];
  const out = [];
  for (const id of ids) {
    const el = $(id);
    if (!el || el.hidden) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    out.push({
      id,
      x: (r.left + r.width / 2 - sr.left) / (sr.width || 1),
      y: (r.top + r.height / 2 - sr.top) / (sr.height || 1),
    });
  }
  for (const el of document.querySelectorAll("#home-tiles .tile, #dummy-screen .hit")) {
    if (!el || el.hidden) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 0) continue;
    if (out.some((t) => t.id === el.id)) continue;
    out.push({
      id: el.id || el.textContent || "tile",
      x: (r.left + r.width / 2 - sr.left) / (sr.width || 1),
      y: (r.top + r.height / 2 - sr.top) / (sr.height || 1),
    });
  }
  return out;
}

function maybeAutosaveSession(ts) {
  if (!ts || ts - (state.lastSessionSavedAt || 0) < 5000) return;
  state.lastSessionSavedAt = ts;
  try { saveJson(STORAGE_KEYS.results, collectResults()); } catch {}
}

function downloadLastSession() {
  const last = loadJson(STORAGE_KEYS.results, null) || collectResults();
  const blob = new Blob([JSON.stringify(last, null, 2)], { type: "application/json" });
  downloadBlob(blob, "mc2-last-session.json");
}

function autoDownloadMappingResults() {
  if (state.mappingDownloadDone) return;
  state.mappingDownloadDone = true;
  const json = collectResults();
  const blob = new Blob([JSON.stringify(json, null, 2)], { type: "application/json" });
  downloadBlob(blob, "mc2-mapping-results.json");
  try { saveJson(STORAGE_KEYS.results, json); } catch {}
}

function resizeOverlay() {
  const video = $("cam");
  const canvas = $("overlay");
  const w = video.clientWidth || 360;
  const h = video.clientHeight || 480;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

async function loop(ts) {
  if (!state.running) return;
  requestAnimationFrame(loop);

  const visible = typeof document === "undefined" ? true : document.visibilityState !== "hidden";
  const health = currentCameraHealth();
  renderCameraAlert(health);
  if (health.alert || !health.routesAllowed) {
    $("cursor").hidden = true;
    setSysBadge();
    if (!visible) return;
    if (!health.live) return;
  }

  if (!visible) return;

  const video = $("cam");
  if (!video?.videoWidth) return;
  resizeOverlay();

  const anyOn = anyActivated();
  const moving = !!state.driver?.driverId && (ts - (state.driver.lastActiveAt || 0) < 1000);
  const interval = inferenceIntervalMs({
    anyOn,
    moving,
    saver: state.batterySaver,
    lastInferMs: state.lastInferMs,
    hidden: !visible,
  });
  if (ts - (state.lastInferAt || 0) < interval) return;
  const dt = state.lastInferAt ? ts - state.lastInferAt : interval;
  state.lastInferAt = ts;
  state.lastTs = ts;

  const t0 = performance.now();
  // Pose ALWAYS runs on the displayed full-frame <video>, never on a crop.
  let poseRes = null;
  try {
    poseRes = state.pose?.detectForVideo(video, ts);
  } catch (err) {
    $("cam-status").textContent = "Tracker hitch: " + (err.message || err);
    return;
  }

  const poseN = poseRes?.landmarks?.length || 0;
  const detections = [];
  let anyWrists = false;
  for (let i = 0; i < poseN; i++) {
    const imageLm = poseRes.landmarks[i];
    const worldLm = poseRes.worldLandmarks?.[i] || null;
    if (wristsVisible(imageLm)) anyWrists = true;
    const body = assessBody(imageLm, null, dt);
    const analysis3d = analysePose3D(worldLm, imageLm, null);
    detections.push({
      index: i,
      imageLm,
      worldLm,
      body,
      analysis3d,
      proportions: captureProportions(worldLm, imageLm, analysis3d.frame),
      centroid: imageCentroid(imageLm),
      ...wristPoints(imageLm),
    });
  }

  // Hands: offscreen ROI only, and only when controls are ON and a wrist is visible.
  let handRes = null;
  const wantHands = (anyOn || state.testMode) && anyWrists && !state.batterySaver && health.routesAllowed;
  if (wantHands) {
    try {
      handRes = detectHandsOffscreen(video, ts, detections.map((d) => d.imageLm).filter(Boolean));
    } catch {
      handRes = null;
    }
  }
  state.lastInferMs = performance.now() - t0;
  tickFps(ts);

  const allMp = classifyFrameHands(handRes);
  const buckets = assignHandsToPoses(allMp.list || [], detections);
  for (let i = 0; i < detections.length; i++) {
    detections[i].hands = mergeHandSources(buckets[i] || { left: null, right: null, list: [] }, detections[i].imageLm, detections[i].body?.shoulderWidth);
  }

  const tracks = state.tracker.update(ts, detections);
  state.tracks = tracks;
  pruneSessions(new Set(tracks.map((tr) => tr.id)));

  const lock = state.lock.update(ts, videoSnapshot(ts));
  const near = nearBeat(ts, state.video.beats);
  const pointerSuppressed = state.inputGuard.shouldSuppressGesture(ts);
  const candidates = [];

  for (const tr of tracks) {
    const match = matchProfile(tr.proportions, state.profiles);
    tr.match = match;
    tr.profile = match.status === "matched" ? match.profile : null;
    if (tr.profile?.postureCalib) {
      tr.analysis3d = analysePose3D(tr.worldLm, tr.imageLm, tr.profile.postureCalib);
    }
    const sess = sessionFor(tr.id);
    const hands = tr.hands || { left: null, right: null, list: [] };
    sess.left = hands.left;
    sess.right = hands.right;
    if (hands.left && hands.left.pose !== (sess._lastLeft || null)) sess.leftPoseAt = ts;
    if (hands.right && hands.right.pose !== (sess._lastRight || null)) sess.rightPoseAt = ts;
    sess._lastLeft = hands.left?.pose || null;
    sess._lastRight = hands.right?.pose || null;

    const recognised = match.status === "matched" && tr.profile;
    if (recognised && health.routesAllowed) {
      const bothFists = hands.left?.pose === "fist" && hands.right?.pose === "fist";
      const bothOpen = hands.left?.pose === "open" && hands.right?.pose === "open";
      const synced = bothFists || bothOpen
        ? Math.abs((sess.leftPoseAt || ts) - (sess.rightPoseAt || ts)) <= CONFIG.bothHandsSyncMs
        : false;
      const before = sess.toggle.enabled;
      sess.toggle.update(ts, {
        bothFists,
        bothOpen,
        handsSynced: synced,
        handsInBand: tr.analysis3d?.toggleBand || tr.body?.handsInBand,
        bodyStill: tr.body?.bodyStill,
        exerciseMotion: tr.body?.exerciseMotion,
        nearBeat: near,
        lock,
      });
      if (!before && sess.toggle.enabled) {
        mark("on", "pass", 0.9, "double fist-open");
        handleToggleEvents([{ type: "gestures-on", profile: tr.profile.name }], ts, lock, near);
      }
      if (before && !sess.toggle.enabled) {
        mark("off", "pass", 0.9, "single fist-open");
        sess.control.setEnabled({ systemOn: false });
        if (state.driver.driverId === tr.id) state.driver.release("off");
      }
    }

    const may = health.routesAllowed && !pointerSuppressed && personMayRoute({
      match,
      profile: tr.profile,
      enabled: sess.toggle.enabled,
      testMode: state.testMode && tr.profile?.hasControl !== false,
      pointerSuppressed,
    });
    tr.eligible = may;
    let observed = null;
    if (may) {
      const spread = tr.analysis3d?.spread?.mode ? tr.analysis3d.spread : detectArmSpread(tr.body);
      const detected = detectChannels({
        pointing: onePointing(hands),
        onePalm: oneOpenPalm(hands),
        punch: false,
        spread,
      });
      observed = pickObserved(detected, sess.control.arbiter.active);
    }
    if (may) {
      candidates.push({
        trackId: tr.id,
        profileId: tr.profile.id,
        name: tr.profile.name,
        color: tr.profile.color,
        observed,
      });
    }
  }

  const drv = state.driver.update(ts, candidates);
  for (const ev of drv.events || []) {
    if (ev.type === "passed") showControlToast(ev.name, ev.color);
  }

  const focus = tracks.find((tr) => tr.profile?.id === state.selectedProfileId) || tracks[0] || null;
  if (focus) {
    state.body = focus.body;
    state.poseLm = focus.imageLm;
    state.poseWorld = focus.worldLm;
    state.analysis3d = focus.analysis3d;
    state.left = focus.hands?.left || null;
    state.right = focus.hands?.right || null;
    const calib = state.calib.update(ts, focus.body);
    drawOverlay(focus.body, focus.hands || {}, calib);
    renderCalib(calib);
    if (calib.green && calib.ready) mark("calib", "pass", 1, "overlay hid after a steady pose");
    if (state.distSample) tickDistance(ts, focus.hands || {});
    tickGuide(ts, dt, focus.hands, focus.body, focus.analysis3d);
    tickRecorder(ts, focus.hands, focus.body);
    tickHeldPose(ts, dt, focus.hands, focus.body, focus.analysis3d);
    if (focus.profile && focus.proportions && state.guide?.phase && state.guide.phase !== "idle") {
      // proportions saved on calib Got it via captureGuideCalib
    }
  } else {
    drawOverlay(null, { left: null, right: null, list: [] }, null);
  }

  const driverTrack = tracks.find((tr) => tr.id === drv.driverId);
  const driverMay = !!(driverTrack && candidates.some((c) => c.trackId === drv.driverId) && health.routesAllowed && !pointerSuppressed);

  if (driverMay) {
    const sess = sessionFor(driverTrack.id);
    const prevControl = state.control;
    const prevPunch = state.punchHist;
    const prevToggle = state.toggle;
    state.control = sess.control;
    state.punchHist = sess.punchHist;
    state.toggle = sess.toggle;
    state.pointSince = sess.pointSince;
    state.lastPoint = sess.lastPoint;
    state.dragging = sess.dragging;
    state.hoverOn = sess.hoverOn;
    state.lastClickAt = sess.lastClickAt;
    state.lastPunchAt = sess.lastPunchAt;
    state.lastScrollAt = sess.lastScrollAt;
    state.lastZoomAt = sess.lastZoomAt;
    state.lastZoomSpan = sess.lastZoomSpan;
    state.lastKeyComboAt = sess.lastKeyComboAt;
    state.lastCustomFireAt = sess.lastCustomFireAt;
    router.systemOn = true;
    sess.control.setEnabled({ systemOn: true, testMode: state.testMode });
    try {
      await runMappings(ts, driverTrack.hands, driverTrack.body, {
        profile: driverTrack.profile,
        analysis3d: driverTrack.analysis3d,
        sess,
      });
    } finally {
      sess.punchHist = state.punchHist;
      sess.pointSince = state.pointSince;
      sess.lastPoint = state.lastPoint;
      sess.dragging = state.dragging;
      sess.hoverOn = state.hoverOn;
      sess.lastClickAt = state.lastClickAt;
      sess.lastPunchAt = state.lastPunchAt;
      sess.lastScrollAt = state.lastScrollAt;
      sess.lastZoomAt = state.lastZoomAt;
      sess.lastZoomSpan = state.lastZoomSpan;
      sess.lastKeyComboAt = state.lastKeyComboAt;
      sess.lastCustomFireAt = state.lastCustomFireAt;
      state.control = prevControl;
      state.punchHist = prevPunch;
      state.toggle = prevToggle;
    }
  } else {
    if (!drv.driverId) $("cursor").hidden = true;
  }

  const show3d = !state.batterySaver && (anyOn || state.show3dOff);
  if (show3d && ts - (state.lastDrawAt || 0) >= 1000 / (POWER.drawFps || 15)) {
    state.lastDrawAt = ts;
    showLive3d();
    updateFingerTrail(focus?.analysis3d, ts);
    drawLivePeople(tracks);
  } else if (!show3d) {
    hideLive3d();
  }

  updateLiveTags(focus?.hands || { left: state.left, right: state.right }, focus?.body || state.body, lock);
  updateDebug(focus?.hands || { left: state.left, right: state.right }, focus?.body || state.body, lock);
  setSysBadge();
  maybeAutosaveSession(ts);
  refreshResultsQuiet();
}


function classifyFrameHands(handRes) {
  const out = { left: null, right: null, list: [] };
  const lms = handRes?.landmarks || [];
  const handed = handRes?.handednesses || handRes?.handedness || [];
  for (let i = 0; i < lms.length; i++) {
    const h = handed[i];
    const cat = Array.isArray(h) ? h[0] : h;
    const label = (cat?.categoryName || cat?.displayName || "").toLowerCase();
    const score = cat?.score ?? 1;
    const cls = classifyHand(lms[i], score);
    cls.handedness = label.includes("left") ? "left" : label.includes("right") ? "right" : "unknown";
    const world = handRes?.worldLandmarks?.[i] || null;
    if (world) cls.worldLandmarks = world;
    out.list.push(cls);
    if (cls.handedness === "left" && !out.left) out.left = cls;
    else if (cls.handedness === "right" && !out.right) out.right = cls;
    else if (!out.left) out.left = cls;
    else if (!out.right) out.right = cls;
  }
  const t = performance.now();
  if (out.left && out.left.pose !== (state.left?.pose || null)) state.leftPoseAt = t;
  if (out.right && out.right.pose !== (state.right?.pose || null)) state.rightPoseAt = t;
  return out;
}

function bothPoseSynced(hands, t) {
  if (!hands.left || !hands.right) return false;
  if (hands.left.pose !== hands.right.pose) return false;
  return Math.abs((state.leftPoseAt || t) - (state.rightPoseAt || t)) <= CONFIG.bothHandsSyncMs;
}

function handleToggleEvents(events, t, lock, near) {
  for (const ev of events) {
    const reason = ev.reason || "";
    if (ev.type === "dual-open-ignored" && (reason === "video-lock" || reason === "interactive-video" || reason === "pause-grace" || reason === "end-grace" || String(reason).includes("video"))) {
      mark("lock", "pass", 1, "fist-open ignored while video lock was on");
    }
    if (ev.type === "dual-open-ignored" && ev.reason === "beat-timing") {
      mark("beat", "pass", 1, "fist-open ignored near a beat");
    }
    appendLog({
      action: ev.type,
      skipped: ev.type === "dual-open-ignored",
      reason: ev.reason || ev.dir || "",
      targets: [],
    });
  }
}

async function runMappings(t, hands, body, opts = {}) {
  // Belt and suspenders: never route while the system is OFF.
  // Test mode is a manual checkbox only — posture / re-acquire cannot enable this.
  const health = currentCameraHealth();
  if (!health.routesAllowed) return;
  if (state.inputGuard.shouldSuppressGesture(t)) return;
  if (!state.control.enabled) return;
  const profile = opts.profile || state.profile;
  if (opts.analysis3d) state.analysis3d = opts.analysis3d;

  const pointing = onePointing(hands);
  const onePalm = oneOpenPalm(hands);
  const punchHand = fistsForPunch(hands);
  const fist = punchHand;
  if (fist?.wrist) {
    state.punchHist.push({ t, fist: true, wrist: fist.wrist, palmSize: fist.palmSize || 0 });
    if (state.punchHist.length > 20) state.punchHist.shift();
  } else if (state.punchHist.length) {
    state.punchHist = [];
  }
  const punch = detectPunch(state.punchHist, t);
  const spread2 = detectArmSpread(body);
  const spread = state.analysis3d?.spread?.mode ? state.analysis3d.spread : spread2;
  const posture = state.analysis3d?.posture?.posture || "standing";
  const liveSig = poseSignatureFrom(state.analysis3d, hands, body);
  const custom = bestCustomMatch(liveSig, profile.customGestures, posture);
  if (custom && t - state.lastCustomFireAt > 600) {
    const planned = planRoutes({ enabled: true, profile, posture, customMatch: custom });
    const route = planned[0];
    if (route) {
      state.lastCustomFireAt = t;
      if (route.action === "key-combo") {
        const ev = keyComboEvent(route.keys, { t, gesture: custom.id, posture, name: custom.name });
        await router.route("key-combo", ev);
      } else {
        await router.route(route.action, { t, source: "custom", name: custom.name, posture, confidence: custom.matchScore });
      }
      return;
    }
  }
  const detected = detectChannels({ pointing, onePalm, punch: punch.punch, spread });
  const observed = pickObserved(detected, state.control.arbiter.active);
  const cursorHand = pointing || (observed === "point" || state.control.arbiter.active === "point" ? (hands.left || hands.right) : null);
  const pick = observed === "point" || state.control.arbiter.active === "point" ? pickCursorPoint(cursorHand, body) : null;
  if (pick) {
    const rel = relativeFingertip(pick, state.analysis3d, state.poseLm || opts.imageLm);
    if (rel) pick.relativeTip = rel;
  }
  const gain = pick ? distanceGain(pick.palmSize) : 1;
  const hoverHeld = state.pointSince != null && t - state.pointSince >= CONFIG.pointHoldMs;
  const last = state.lastPoint;
  // Movement is decided after the cursor updates; first pass hoverHeld only.

  const stage = $("stage");
  if (state.control.cursorMode !== (state.cursorMode || "relative")) {
    state.control.setCursorMode(state.cursorMode || "relative");
  }
  const result = state.control.step(t, {
    observed, pick, gain, hoverHeld: false, hoverMoved: false,
    snapTargets: collectSnapTargets(),
    stageW: stage?.clientWidth || 360,
    stageH: stage?.clientHeight || 480,
  });
  state.cursorSource = pick?.source || result.pick?.source || null;
  state.cursorGain = gain;

  for (const ev of result.arbiter.events) {
    if ((ev.type === "start" || ev.type === "switch") && ev.id === "point") {
      state.pointSince = t;
      state.dragging = false;
      state.hoverOn = false;
    }
    if (ev.type === "reacquire" && ev.id === "point") {
      // Keep hover/drag and the last screen position; no jump, no re-confirm.
    }
    if (ev.type === "end" && ev.id === "point") {
      if (state.dragging) await router.route("drag-end", { t, x: state.cursor.x, y: state.cursor.y });
      if (state.hoverOn) await router.route("hover", { t, active: false });
      state.pointSince = null;
      state.dragging = false;
      state.hoverOn = false;
    }
  }

  for (const act of result.actions) {
    if (act.type === "left-click") {
      if (t - state.lastClickAt > 450) {
        state.lastClickAt = t;
        await routeBound(t, "left-click", { t, x: state.cursor.x, y: state.cursor.y, ...localParams(state.cursor) }, "palm");
        mark("palm", "pass", onePalm?.confidence || 0.6, "open palm");
        maybeHit("left");
      }
    } else if (act.type === "right-click") {
      if (t - state.lastPunchAt > 500) {
        state.lastPunchAt = t;
        await routeBound(t, "right-click", { t, confidence: punch.confidence }, "punch");
        mark("punch", "pass", punch.confidence, "punch detected");
        maybeHit("right");
      }
    } else if (act.type === "scroll") {
      if (t - state.lastScrollAt > 80) {
        state.lastScrollAt = t;
        await routeBound(t, "scroll", { t, delta: spread.scrollDelta, confidence: spread.confidence }, "scroll");
        mark("scroll", "pass", spread.confidence, "vertical arm spread");
      }
    } else if (act.type === "zoom") {
      if (t - state.lastZoomAt > 80) {
        state.lastZoomAt = t;
        const prev = state.lastZoomSpan ?? spread.span;
        const delta = spread.span - prev;
        state.lastZoomSpan = spread.span;
        await routeBound(t, "zoom", { t, delta, factor: 1 + delta * 0.15, span: spread.span, confidence: spread.confidence }, "zoom");
        mark("zoom", "pass", spread.confidence, "horizontal arm spread");
      }
    } else if (act.type === "cursor-move" || act.type === "cursor-engage" || act.type === "cursor-reacquire") {
      if (act.x != null) {
        state.cursor = { x: act.x, y: act.y };
        placeCursor(state.cursor);
        $("cursor").hidden = false;
        const moved = last ? Math.hypot(act.x - last.x, act.y - last.y) > FEEL.hoverMovePx : false;
        const held = state.pointSince != null && t - state.pointSince >= CONFIG.pointHoldMs;
        if (held && !state.hoverOn) {
          state.hoverOn = true;
          await router.route("hover", { t, active: true, x: act.x, y: act.y, source: act.source });
          mark("hover", "pass", pick?.confidence || 0.6, "point held");
        }
        if (held && moved && !state.dragging) {
          state.dragging = true;
          await router.route("drag-start", { t, x: act.x, y: act.y, source: act.source });
          mark("drag", "pass", pick?.confidence || 0.6, "held point moved");
        }
        if (state.dragging) {
          await router.route("drag-move", { t, x: act.x, y: act.y, source: act.source, ...localParams(state.cursor) });
        } else if (act.type === "cursor-move") {
          await router.route("cursor-move", { t, x: act.x, y: act.y, source: act.source, gain, ...localParams(state.cursor) });
        }
        if (pick?.source === "fingertip" || pointing) mark("point", "pass", pick?.confidence || 0.6, "cursor " + (act.source || pick?.source || ""));
        state.lastPoint = { x: act.x, y: act.y };
      }
    }
  }
  if (spread.mode !== "zoom") state.lastZoomSpan = null;
  if (!result.arbiter.active || result.arbiter.active !== "point") {
    if (!$("cursor").hidden && result.arbiter.memory?.id !== "point") {
      // keep the last on-screen position visible during the 2s re-acquire window
    }
  }
  if (result.arbiter.active === "point") $("cursor").hidden = false;
}


function onePointing(hands) {
  const pts = [hands.left, hands.right].filter((h) => h && h.pose === "point");
  if (pts.length !== 1) return null;
  // Don't treat as point if the other hand is also doing a two-hand toggle pose
  const other = pts[0] === hands.left ? hands.right : hands.left;
  if (other && (other.pose === "point" || (other.pose === "open" && hands.left?.pose === "open"))) return pts[0];
  return pts[0];
}

function oneOpenPalm(hands) {
  const opens = [hands.left, hands.right].filter((h) => h && h.pose === "open");
  if (opens.length !== 1) return null;
  const other = opens[0] === hands.left ? hands.right : hands.left;
  if (other && (other.pose === "open" || other.pose === "fist")) return null;
  return opens[0];
}

function fistsForPunch(hands) {
  const fists = [hands.left, hands.right].filter((h) => h && h.pose === "fist");
  if (fists.length === 1) return fists[0];
  // If both are fists that may be the start of a toggle — don't count as punch
  return null;
}

function mapPoint(tip) {
  if (!tip) return { x: 0.5, y: 0.5 };
  const video = $("cam");
  const stage = $("stage");
  return coverMap(tip, video, stage, state.facing === "user");
}

function placeCursor(pt) {
  const cur = $("cursor");
  const stage = $("stage");
  const r = stage.getBoundingClientRect();
  cur.style.left = pt.x * r.width + "px";
  cur.style.top = pt.y * r.height + "px";
  cur.classList.toggle("hover", state.hoverOn && !state.dragging);
  cur.classList.toggle("drag", state.dragging);
  // Also a viewport projection so pause / tiles can be aimed at from the same normalised frame
  cur.dataset.vx = String(r.left + pt.x * r.width);
  cur.dataset.vy = String(r.top + pt.y * r.height);
}

function localParams(pt) {
  const out = {};
  const dummy = $("dummy-screen").getBoundingClientRect();
  const home = $("home-tiles").getBoundingClientRect();
  const stage = $("stage").getBoundingClientRect();
  const vx = stage.left + pt.x * stage.width;
  const vy = stage.top + pt.y * stage.height;
  // When the on-stage cursor is used, also provide panel-normalised coords if the
  // tester later enables a "page cursor" mapping; Dummy always uses 0–1 of its screen
  // from the same pointing coordinates (full-frame), which is enough for the test.
  out.dummyX = pt.x;
  out.dummyY = pt.y;
  out.pageX = vx;
  out.pageY = vy;
  if (vx >= dummy.left && vx <= dummy.right && vy >= dummy.top && vy <= dummy.bottom) {
    out.x = (vx - dummy.left) / dummy.width;
    out.y = (vy - dummy.top) / dummy.height;
  }
  if (vx >= home.left && vx <= home.right && vy >= home.top && vy <= home.bottom) {
    out.homeX = (vx - home.left) / home.width;
    out.homeY = (vy - home.top) / home.height;
  }
  return out;
}

function maybeHit(kind) {
  // Designed hits only (stage Pause, dummy-hit). Never synthesise generic DOM clicks.
  const t = performance.now();
  if (state.inputGuard.shouldSuppressGesture(t)) return;
  if (!designedHitAllowed("stage-pause") && !designedHitAllowed("dummy-hit") && !designedHitAllowed("btn-video-pause")) return;
  const health = currentCameraHealth();
  if (!health.routesAllowed) return;
  const stage = $("stage").getBoundingClientRect();
  const x = stage.left + state.cursor.x * stage.width;
  const y = stage.top + state.cursor.y * stage.height;
  const pause = $("btn-video-pause").getBoundingClientRect();
  const hit = $("dummy-hit").getBoundingClientRect();
  if (kind === "left" && inside(x, y, pause) && !$("btn-video-pause").hidden) {
    pauseVideo();
    mark("pause", "pass", 1, "point + palm on Pause");
  }
  if (kind === "left" && inside(x, y, hit)) {
    $("dummy-hit").classList.add("hit-on");
    $("dummy-hit").textContent = "Clicked";
  }
  // Also allow direct hit-testing of page-space if the dummy screen is on screen
  // and cursor coords were mapped there (same normalised point).
  const dummy = $("dummy-screen").getBoundingClientRect();
  const dx = dummy.left + state.cursor.x * dummy.width;
  const dy = dummy.top + state.cursor.y * dummy.height;
  if (kind === "left" && inside(dx, dy, hit)) {
    $("dummy-hit").classList.add("hit-on");
    $("dummy-hit").textContent = "Clicked";
  }
}

function inside(x, y, r) {
  return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
}

/* The camera stage cursor can't physically reach a button lower on the page at the
   same time. For the pause test we also treat a point aimed at the lower-right of
   the camera frame (a mapped hot corner) AND we put a second pause affordance:
   when Pulse Drill is playing, a large Pause control is mirrored onto the stage. */
function ensureStagePause() {
  let el = document.getElementById("stage-pause");
  if (!el) {
    el = document.createElement("button");
    el.type = "button";
    el.id = "stage-pause";
    el.className = "hit pause-hit";
    el.textContent = "Pause";
    el.hidden = true;
    $("stage").appendChild(el);
    el.addEventListener("click", () => pauseVideo());
  }
  return el;
}

function renderCalib(calib) {
  const box = $("calib");
  if (!box) return;
  if (!calib) { box.hidden = true; return; }
  box.hidden = !calib.visible;
  box.classList.toggle("green", !!calib.green);
  $("calib-bar").style.width = Math.round((calib.progress || 0) * 100) + "%";
  $("calib-msg").textContent = calib.green
    ? "Got it — hold still. Overlay will hide."
    : "Stand so your head, both hands and both feet are in frame, then hold still.";
  const parts = calib.parts || {};
  for (const el of document.querySelectorAll("#silhouette span")) {
    el.classList.toggle("on", !!parts[el.dataset.part]);
  }
}

function drawOverlay(body, hands, calib) {
  const canvas = $("overlay");
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const flip = state.facing === "user";
  const video = $("cam");
  const stage = $("stage");
  const px = (p) => {
    const n = coverMap(p, video, stage, flip);
    return { x: n.x * canvas.width, y: n.y * canvas.height };
  };
  ctx.lineWidth = 2;
  const drawPt = (p, color) => {
    if (!p) return;
    const q = px(p);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(q.x, q.y, 5, 0, Math.PI * 2);
    ctx.fill();
  };
  if (calib?.visible && body) {
    drawPt(body.head, "#3df58f");
    drawPt(body.leftHand, body.inFrame.leftHand ? "#3df58f" : "#f3c56b");
    drawPt(body.rightHand, body.inFrame.rightHand ? "#3df58f" : "#f3c56b");
    drawPt(body.leftFoot, body.inFrame.leftFoot ? "#3df58f" : "#f3c56b");
    drawPt(body.rightFoot, body.inFrame.rightFoot ? "#3df58f" : "#f3c56b");
  }
  for (const h of hands.list || []) {
    if (h.indexTip && h.pose === "point") drawPt(h.indexTip, "#5ff0c8");
    if (h.wrist) drawPt(h.wrist, h.pose === "fist" ? "#f3c56b" : h.pose === "open" ? "#3df58f" : "#9fb3ad");
  }
}

function updateLiveTags(hands, body, lock) {
  const tags = [];
  const fmt = (side, h) => {
    if (!h) return `${side}: —`;
    return `${side}: ${h.pose} ${(h.confidence * 100).toFixed(0)}%`;
  };
  tags.push(fmt("L", hands.left));
  tags.push(fmt("R", hands.right));
  if (lock?.locked) tags.push("LOCK " + (lock.reason || ""));
  if (state.toggle.fistReady) tags.push("fist ready");
  if (body?.exerciseMotion) tags.push("motion");
  $("live-tags").innerHTML = tags.map((t) => `<span>${esc(t)}</span>`).join("");
}

/* ---------- distance test ---------- */

function tickDistance(t, hands) {
  const s = state.distSample;
  if (!s) return;
  const elapsed = t - s.startedAt;
  const window = 10000;
  if (elapsed >= window) {
    finishDistance();
    return;
  }
  const phase = Math.floor(elapsed / 2000) % 2 === 0 ? "fist" : "open";
  $("dist-prompt").hidden = false;
  $("dist-prompt").textContent = phase === "fist" ? "FIST" : "OPEN";
  s.frames += 1;
  s.prompt = phase;
  const both = [hands.left, hands.right].filter(Boolean);
  const confs = both.map((h) => h.score || h.confidence || 0);
  if (confs.length) {
    s.confSum += confs.reduce((a, b) => a + b, 0) / confs.length;
    s.confN += 1;
  }
  const poses = both.map((h) => h.pose);
  if (poses.includes("fist")) s.fistFrames += 1;
  if (poses.includes("open")) s.openFrames += 1;
  if (phase === "fist" && poses.includes("fist")) s.fistHits += 1;
  if (phase === "open" && poses.includes("open")) s.openHits += 1;
  const fistRate = s.frames ? s.fistHits / Math.max(1, Math.ceil(s.frames / 2)) : 0;
  $("dist-live").textContent = `${s.metres} m · ${phase} · frames ${s.frames} · fist hits ${s.fistHits} · open hits ${s.openHits} · conf ${s.confN ? (s.confSum / s.confN).toFixed(2) : "—"}`;
}

function finishDistance() {
  const s = state.distSample;
  state.distSample = null;
  $("dist-prompt").hidden = true;
  $("btn-dist-start").disabled = false;
  if (!s) return;
  const fistPct = s.frames ? (s.fistHits / s.frames) * 100 : 0;
  const openPct = s.frames ? (s.openHits / s.frames) * 100 : 0;
  const rec = {
    metres: s.metres,
    frames: s.frames,
    fistDetectedPct: Number(fistPct.toFixed(1)),
    openDetectedPct: Number(openPct.toFixed(1)),
    fistHits: s.fistHits,
    openHits: s.openHits,
    avgHandConfidence: s.confN ? Number((s.confSum / s.confN).toFixed(3)) : 0,
    at: new Date().toISOString(),
  };
  state.distResults = state.distResults.filter((r) => r.metres !== rec.metres);
  state.distResults.push(rec);
  state.distResults.sort((a, b) => a.metres - b.metres);
  renderDistTable();
  mark("fist-dist", rec.avgHandConfidence > 0.2 ? "pass" : "fail", rec.avgHandConfidence, `${rec.metres} m fist ${rec.fistDetectedPct}% open ${rec.openDetectedPct}%`);
  $("dist-live").textContent = `Done at ${rec.metres} m. Fist ${rec.fistDetectedPct}% · open ${rec.openDetectedPct}% · conf ${rec.avgHandConfidence}.`;
  refreshResults(true);
}

function renderDistTable() {
  const tb = $("dist-table").querySelector("tbody");
  tb.innerHTML = state.distResults
    .map((r) => `<tr><td>${r.metres}</td><td>${r.frames}</td><td>${r.fistDetectedPct}</td><td>${r.openDetectedPct}</td><td>${r.avgHandConfidence}</td></tr>`)
    .join("");
}

/* ---------- Pulse Drill (original canvas + beep track) ---------- */

function playVideo() {
  const v = state.video;
  stopAudio();
  v.playing = true;
  v.paused = false;
  v.ended = false;
  v.startedAt = performance.now();
  v.beats = buildBeats(v.startedAt, v.durationMs, v.bpm);
  v.audio = startBeeps(v.bpm, v.durationMs);
  $("btn-video-pause").hidden = false;
  const stagePause = ensureStagePause();
  stagePause.hidden = false;
  $("video-status").textContent = "Pulse Drill playing — tagged interactive. Fist toggles locked.";
  tickVideo();
}

function pauseVideo() {
  const v = state.video;
  if (!v.playing || v.paused || v.ended) return;
  v.paused = true;
  v.pausedAt = performance.now();
  stopAudio();
  $("video-status").textContent = "Paused. Video lock lifts after 1 second.";
  $("btn-video-pause").hidden = true;
  const sp = document.getElementById("stage-pause");
  if (sp) sp.hidden = true;
}

function stopVideo() {
  const v = state.video;
  const was = v.playing && !v.ended;
  v.playing = false;
  v.paused = false;
  v.ended = was;
  v.endedAt = performance.now();
  v.beats = [];
  stopAudio();
  cancelAnimationFrame(v.raf);
  $("btn-video-pause").hidden = true;
  const sp = document.getElementById("stage-pause");
  if (sp) sp.hidden = true;
  $("video-status").textContent = was ? "Ended. Video lock lifts after 2 seconds." : "Video idle.";
  drawVideoFrame(performance.now(), true);
}

function buildBeats(start, durationMs, bpm) {
  const interval = 60000 / bpm;
  const out = [];
  for (let t = start; t <= start + durationMs; t += interval) out.push(t);
  return out;
}

function startBeeps(bpm, durationMs) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const interval = 60 / bpm;
    const now = ctx.currentTime;
    const n = Math.floor((durationMs / 1000) / interval);
    for (let i = 0; i < n; i++) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.frequency.value = i % 4 === 0 ? 880 : 660;
      osc.type = "sine";
      g.gain.setValueAtTime(0.0001, now + i * interval);
      g.gain.exponentialRampToValueAtTime(0.08, now + i * interval + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * interval + 0.08);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + i * interval);
      osc.stop(now + i * interval + 0.1);
    }
    return ctx;
  } catch {
    return null;
  }
}

function stopAudio() {
  const ctx = state.video.audio;
  state.video.audio = null;
  if (ctx && ctx.state !== "closed") ctx.close().catch(() => {});
}

function tickVideo() {
  const v = state.video;
  const t = performance.now();
  if (!v.playing) return;
  if (!v.paused && t - v.startedAt >= v.durationMs) {
    stopVideo();
    return;
  }
  drawVideoFrame(t, false);
  v.raf = requestAnimationFrame(tickVideo);
}

function drawVideoFrame(t, idle) {
  const canvas = $("demo-video");
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = "#06110e";
  ctx.fillRect(0, 0, w, h);
  const v = state.video;
  const elapsed = v.playing && !v.paused ? t - v.startedAt : 0;
  const interval = 60000 / v.bpm;
  const phase = v.playing && !v.paused ? (elapsed % interval) / interval : 0;
  const pulse = idle ? 0.15 : 0.35 + 0.65 * Math.exp(-phase * 6);
  // Coach: two "hands" that open on the beat (original, not a copyrighted character)
  ctx.save();
  ctx.translate(w / 2, h * 0.55);
  ctx.fillStyle = "#1a3a32";
  ctx.beginPath();
  ctx.ellipse(0, 20, 40, 70, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#3df58f";
  ctx.beginPath();
  ctx.arc(0, -60, 28, 0, Math.PI * 2);
  ctx.fill();
  const open = 40 + pulse * 70;
  for (const side of [-1, 1]) {
    ctx.fillStyle = "#5ff0c8";
    ctx.beginPath();
    ctx.arc(side * open, -10, 18, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = "#d7e4df";
  ctx.font = "700 28px ui-monospace, monospace";
  ctx.textAlign = "center";
  ctx.fillText("PULSE DRILL", w / 2, 42);
  ctx.font = "16px ui-monospace, monospace";
  ctx.fillStyle = "#9fb3ad";
  ctx.fillText(idle ? "Original B34N5 beat coach — not from a real workout video" : "On the beat the coach opens both hands  ·  fist toggles are locked", w / 2, 70);
  if (v.playing && !v.paused && phase < 0.2) {
    ctx.fillStyle = "#3df58f";
    ctx.font = "700 36px ui-monospace, monospace";
    ctx.fillText("OPEN", w / 2, h - 28);
  }
}

/* ---------- results ---------- */

function collectResults() {
  return {
    tool: "MC² by B34N5",
    device: "DUM-E=MC²",
    deviceOnline: false,
    preview: "preview-f912b5d0",
    version: "v4-preview",
    cursorSource: state.cursorSource,
    cursorGain: state.cursorGain,
    cursorMode: state.cursorMode || "relative",
    posture: state.analysis3d?.posture || null,
    postureCalib: state.profile.postureCalib || null,
    mappings: state.profile.mappings || null,
    at: new Date().toISOString(),
    userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "",
    camera: {
      facing: state.facing,
      running: !!state.stream,
      requested: state.actualRes?.requested || state.cameraResId || CAMERA_RES_DEFAULT,
      used: state.actualRes?.used || null,
      actualWidth: state.actualRes?.width || 0,
      actualHeight: state.actualRes?.height || 0,
      actual: state.actualRes,
      constraintsLocked: !!state.sessionConstraints?.locked,
    },
    fps: state.fps || 0,
    lastInferMs: state.lastInferMs || 0,
    batterySaver: !!state.batterySaver,
    gesturesEnabled: anyActivated() || state.testMode,
    testMode: state.testMode,
    profile: { id: state.profile.id, name: state.profile.name, role: state.profile.role, version: state.profile.version || 2, calibrated: state.profile.calibrated, customGestures: (state.profile.customGestures || []).map((g) => ({ id: g.id, name: g.name, action: g.action, posture: g.posture || null, kind: g.kind || "motion", keys: g.keys || null })) },
    videoLock: currentLock(),
    checks: CHECKS.map((c) => ({ id: c.id, name: c.name, ...state.checks[c.id] })),
    distance: state.distResults,
    targets: router.exportSelection(),
    mappingSets: listMappingSets(),
    actionLog: router.log.slice(-200),
    dumeEvents: router.targets.find((t) => t.id === "dume-log")?.state?.events?.slice(-200) || [],
    notes: "Preview only. DUM-E=MC² was offline; actions stayed on this page. No video or pose data is included. Nothing was installed on the device.",
  };
}

let resultsTimer = 0;
function refreshResultsQuiet() {
  if (resultsTimer) return;
  resultsTimer = setTimeout(() => {
    resultsTimer = 0;
    refreshResults(false);
  }, 800);
}

function refreshResults(force) {
  const json = JSON.stringify(collectResults(), null, 2);
  if (force || $("results-view").dataset.live !== "0") $("results-view").textContent = json;
}

function renderSets() {
  const ul = $("set-list");
  const sets = listMappingSets();
  ul.innerHTML = "";
  if (!sets.length) {
    ul.innerHTML = "<li class='tiny'>No sets saved on this device yet.</li>";
    return;
  }
  for (const s of sets) {
    const li = document.createElement("li");
    li.innerHTML = `<div><div class="name">${esc(s.name)}</div><div class="meta">${esc((s.activeIds || []).join(", "))} · ${esc(s.createdAt || "")}</div></div>`;
    const load = document.createElement("button");
    load.type = "button";
    load.className = "tinybtn";
    load.textContent = "Load";
    load.addEventListener("click", async () => {
      router.applySelection(s.activeIds || []);
      await router.connectActive();
      persistTargets();
      renderTargets();
      $("export-status").textContent = `Loaded mapping set “${s.name}”.`;
    });
    const del = document.createElement("button");
    del.type = "button";
    del.className = "tinybtn";
    del.textContent = "Delete";
    del.addEventListener("click", () => {
      deleteMappingSet(s.id);
      renderSets();
    });
    li.append(load, del);
    ul.append(li);
  }
}

/* ---------- wire UI ---------- */



function mappingsEnabled() {
  return anyActivated() || state.testMode;
}

async function routeBound(t, defaultAction, params, gestureId) {
  const health = currentCameraHealth();
  if (!health.routesAllowed) return;
  if (state.inputGuard.shouldSuppressGesture(t)) return;
  const profile = params?.profileObj || state.profile;
  const posture = state.analysis3d?.posture?.posture || "standing";
  const planned = planRoutes({
    enabled: mappingsEnabled() && state.control.enabled,
    profile,
    posture,
    observed: gestureId,
  });
  const route = planned[0];
  if (!route) return;
  if (route.action === "key-combo") {
    if (t - (state.lastKeyComboAt || 0) < 600) return;
    state.lastKeyComboAt = t;
    const ev = keyComboEvent(route.keys, { t, gesture: gestureId, posture });
    await router.route("key-combo", ev);
    return;
  }
  await router.route(route.action || defaultAction, params);
}

function currentLiveLabel() {
  const a = state.analysis3d;
  const posture = a?.posture?.posture || "standing";
  const observed = state.control?.arbiter?.active || a?.spread?.mode || null;
  const binding = observed ? resolveBinding(state.profile, posture, observed === "left-click" ? "palm" : observed) : null;
  const liveSig = a ? poseSignatureFrom(a, { left: state.left, right: state.right }, state.body) : null;
  const custom = liveSig ? bestCustomMatch(liveSig, state.profile.customGestures, posture) : null;
  const label = describeLiveGesture({
    observed,
    spread: a?.spread,
    custom,
    binding,
    enabled: mappingsEnabled(),
  });
  state.lastLiveLabel = label;
  return label;
}

function updateFingerTrail(analysis, t) {
  if (!analysis?.frame?.ok) return;
  const axes = bothIndexAxes(state.poseWorld, state.poseLm, analysis.frame);
  const tip = axes.right?.tip || axes.left?.tip;
  if (!tip) return;
  const last = state.fingerTrail[state.fingerTrail.length - 1];
  state.fingerTrail.push({ t, ...tip, side: axes.right?.tip ? "right" : "left" });
  if (state.fingerTrail.length > 16) state.fingerTrail.shift();
}

function drawLiveStick(analysis, hands) {
  const canvas = $("live-3d");
  const labelEl = $("live-3d-label");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const w = canvas.width, h = canvas.height;
  ctx.fillStyle = "#050a09";
  ctx.fillRect(0, 0, w, h);
  const label = currentLiveLabel();
  if (labelEl) labelEl.textContent = label;
  const frame = analysis?.frame;
  const world = state.poseWorld;
  if (!world || !frame?.ok) {
    ctx.fillStyle = "#6a8a80";
    ctx.font = "11px ui-monospace, monospace";
    ctx.fillText("no 3D pose yet", 18, h / 2);
    return;
  }
  const pts = world.map((p, i) => {
    const img = state.poseLm?.[i];
    const vis = img ? (img.visibility ?? 1) : (p?.visibility ?? 0);
    if (!p || vis < 0.35) return null;
    return toBodyFrame(p, frame);
  });
  const projOpts = { yaw: 0.4, pitch: 0.2, scale: 72, cx: w / 2, cy: h * 0.5 };
  const proj = projectStick(pts, projOpts);
  ctx.strokeStyle = "#3df58f";
  ctx.fillStyle = "#5ff0c8";
  ctx.lineWidth = 2;
  for (const [a, b] of POSE_BONES) {
    const pa = proj[a], pb = proj[b];
    if (!pa || !pb) continue;
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
  }
  for (const p of proj) {
    if (!p) continue;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // Index-finger direction + motion trail (view only; does not route while OFF).
  const axes = bothIndexAxes(world, state.poseLm, frame);
  const drawAxis = (ax) => {
    if (!ax) return;
    const ext = vadd(ax.tip, vscale(ax.dir, 0.22));
    const [pw, pt, pe] = projectStick([ax.wrist, ax.tip, ext], projOpts);
    if (!pw || !pt) return;
    ctx.strokeStyle = "#f3c56b";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pw.x, pw.y);
    ctx.lineTo((pe || pt).x, (pe || pt).y);
    ctx.stroke();
    ctx.fillStyle = "#f3c56b";
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 3, 0, Math.PI * 2);
    ctx.fill();
    // Cursor-delta / tip-motion arrow
    const trail = state.fingerTrail.filter((q) => q.side === ax.side);
    if (trail.length >= 2) {
      const a = trail[0], b = trail[trail.length - 1];
      const dx = b.x - a.x, dy = b.y - a.y, dz = (b.z || 0) - (a.z || 0);
      const end = { x: ax.tip.x + dx, y: ax.tip.y + dy, z: (ax.tip.z || 0) + dz };
      const [pa, pb] = projectStick([ax.tip, end], projOpts);
      if (pa && pb) {
        ctx.strokeStyle = "#5ff0c8";
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
      }
    }
  };
  drawAxis(axes.left);
  drawAxis(axes.right);
  const trailProj = projectStick(state.fingerTrail, projOpts);
  ctx.strokeStyle = "#5ff0c888";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  let started = false;
  for (const q of trailProj) {
    if (!q) continue;
    if (!started) { ctx.moveTo(q.x, q.y); started = true; }
    else ctx.lineTo(q.x, q.y);
  }
  if (started) ctx.stroke();
}

function drawLivePeople(tracks) {
  const canvas = $("live-3d");
  const labelEl = $("live-3d-label");
  if (!canvas) return;
  if (!tracks?.length) {
    drawLiveStick(state.analysis3d, { left: state.left, right: state.right });
    return;
  }
  const ctx = canvas.getContext("2d");
  const w = canvas.width, h = canvas.height;
  ctx.fillStyle = "#050a09";
  ctx.fillRect(0, 0, w, h);
  if (labelEl) labelEl.textContent = currentLiveLabel();
  const n = tracks.length;
  tracks.forEach((tr, i) => {
    const frame = tr.analysis3d?.frame;
    const world = tr.worldLm;
    if (!world || !frame?.ok) return;
    const pts = world.map((p, k) => {
      const img = tr.imageLm?.[k];
      const vis = img ? (img.visibility ?? 1) : (p?.visibility ?? 0);
      if (!p || vis < 0.35) return null;
      return toBodyFrame(p, frame);
    });
    const cx = (w / (n + 1)) * (i + 1);
    const projOpts = { yaw: 0.4, pitch: 0.2, scale: n > 1 ? 56 : 72, cx, cy: h * 0.5 };
    const proj = projectStick(pts, projOpts);
    const color = tr.profile?.color || "#6a8a80";
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2;
    for (const [a, b] of POSE_BONES) {
      const pa = proj[a], pb = proj[b];
      if (!pa || !pb) continue;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    }
    for (const p of proj) {
      if (!p) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    const tag = tr.profile?.name || (tr.match?.status === "unknown" ? "unknown" : "…");
    ctx.font = "11px ui-sans-serif, sans-serif";
    ctx.fillText(tag, cx - 24, 16);
  });
}

function tickHeldPose(t, dt, hands, body, analysis3d) {
  const cap = state.held;
  if (state.mineMode !== "held" || cap.phase !== "hold") return;
  const visible = !!(body?.head || analysis3d?.frame?.ok);
  const still = body?.bodyStill !== false;
  const signature = poseSignatureFrom(analysis3d, hands, body);
  const snap = cap.update(t, { visible, still, signature }, dt);
  const ring = $("mine-hold-ring");
  const lab = $("mine-hold-label");
  const got = $("mine-got");
  const pct = Math.round((snap.progress || 0) * 100);
  if (ring) ring.style.strokeDashoffset = String(100 - pct);
  if (lab) lab.textContent = pct + "%";
  if (got) got.hidden = snap.phase !== "gotit";
  if (snap.phase === "gotit") {
    celebrateGotIt();
    $("btn-mine-save").disabled = false;
    $("mine-status").textContent = "Got it ✓ — name it and save to Beans.";
  }
}

function renderBindings() {
  const ul = $("bind-list");
  if (!ul) return;
  const posture = state.bindPosture || "standing";
  const standing = bindingsFor(state.profile, "standing");
  const resolved = bindingsFor(state.profile, posture);
  const ids = Object.keys(standing);
  ul.innerHTML = "";
  for (const id of ids) {
    const b = resolved[id] || standing[id];
    const inherited = posture === "sitting" && !state.profile.mappings?.sitting?.[id];
    const li = document.createElement("li");
    const action = b.action || "";
    const opts = BINDABLE_ACTIONS.map((a) => `<option value="${a}" ${a === action ? "selected" : ""}>${a === "key-combo" ? "key combo (log only)" : a}</option>`).join("");
    const keys = formatKeyCombo(b.keys || (action === "key-combo" ? "Alt+Tab" : ""));
    li.innerHTML = `<div class="name">${esc(b.label || id)}</div>
      <select data-id="${esc(id)}" data-field="action">${opts}</select>
      <input data-id="${esc(id)}" data-field="keys" value="${esc(keys)}" ${action === "key-combo" ? "" : "hidden"} placeholder="Ctrl+Alt+Delete">
      <div class="meta${inherited ? " inherited" : ""}">${inherited ? "Using standing default — change to override for sitting." : (posture === "sitting" ? "Sitting override" : "Standing")}${action === "key-combo" ? " · logged only, not sent to the OS" : ""}</div>`;
    ul.append(li);
  }
  ul.querySelectorAll("select, input").forEach((el) => {
    el.addEventListener("change", () => {
      const id = el.getAttribute("data-id");
      const field = el.getAttribute("data-field");
      const current = resolveBinding(state.profile, posture, id) || { id };
      if (field === "action") {
        const patch = { action: el.value };
        if (el.value === "key-combo" && !current.keys) patch.keys = parseKeyCombo("Alt+Tab");
        setBinding(state.profile, posture, id, patch);
      } else if (field === "keys") {
        setBinding(state.profile, posture, id, { action: "key-combo", keys: parseKeyCombo(el.value) });
      }
      persistProfile();
      renderBindings();
    });
  });
}

function selectedMineCombo() {
  const sel = $("mine-combo");
  if (!sel) return [];
  if (sel.value === "custom") return parseKeyCombo($("mine-combo-custom")?.value || "");
  return parseKeyCombo(sel.value);
}

function syncMineActionUi() {
  const isCombo = $("mine-action")?.value === "key-combo";
  if ($("mine-combo-wrap")) $("mine-combo-wrap").hidden = !isCombo;
  const custom = $("mine-combo")?.value === "custom";
  if ($("mine-combo-custom")) $("mine-combo-custom").hidden = !custom;
}

function setMineMode(mode) {
  state.mineMode = mode === "held" ? "held" : "motion";
  const held = state.mineMode === "held";
  if ($("btn-mine-rec")) $("btn-mine-rec").hidden = held;
  if ($("btn-mine-hold")) $("btn-mine-hold").hidden = !held;
  if ($("mine-hold-wrap")) $("mine-hold-wrap").hidden = !held;
  document.querySelectorAll("#mine-mode-pills button").forEach((b) => b.classList.toggle("on", b.dataset.mode === state.mineMode));
  if (held) $("mine-status").textContent = "Hold the pose in front of the camera, then tap Hold this pose.";
  else $("mine-status").textContent = "No takes yet — record 3.";
}

function rememberRouted(entry) {
  if (!entry || entry.skipped) {
    if (entry?.skipped) state.lastRoutedSummary = `${entry.action} skipped (${entry.reason})`;
    return;
  }
  const bits = [];
  for (const t of entry.targets || []) {
    const msg = t.reason === "not-supported" ? "not supported" : t.ok ? "ok" : (t.reason || "failed");
    state.lastRouted[t.id] = `${entry.action}: ${msg}`;
    bits.push(`${t.name}: ${msg}`);
  }
  if (bits.length) state.lastRoutedSummary = `${entry.action} → ${bits.join(" · ")}`;
  updateDebug(state.left && state.right ? { left: state.left, right: state.right, list: [] } : { left: state.left, right: state.right, mpCount: 0 }, state.body, currentLock());
}

function updateDebug(hands, body, lock) {
  const elH = $("dbg-hands");
  if (!elH) return;
  const nMp = hands?.mpCount ?? (hands?.list || []).filter((h) => h.source === "hand").length;
  const nPose = (hands?.poseFilled ?? 0) || [hands?.left, hands?.right].filter((h) => h && h.source === "pose").length;
  const n = [hands?.left, hands?.right].filter(Boolean).length;
  elH.textContent = `${n} (${nMp} fine, ${nPose} pose)`;
  const bits = [];
  for (const [side, h] of [["L", hands?.left], ["R", hands?.right]]) {
    if (h) bits.push(`${side} ${h.pose} ${(h.confidence * 100).toFixed(0)}% ${h.source || ""}`);
  }
  if (!bits.length) bits.push(body?.leftHand || body?.rightHand ? "body tracked, no hand pose yet" : "none");
  $("dbg-gesture").textContent = bits.join(" · ");
  const on = mappingsEnabled();
  $("dbg-toggle").textContent = state.testMode ? "TEST MODE (manual)" : (state.toggle.enabled ? "ON" : "OFF") + (lock?.locked ? " · LOCK" : "") + (state.toggle.fistReady ? " · fist ready" : "");
  const src = state.cursorSource;
  const g = state.cursorGain;
  if ($("dbg-cursor")) {
    $("dbg-cursor").textContent = src ? `${src}${g ? ` · gain ${g.toFixed(1)}×` : ""}` : (mappingsEnabled() ? "no track point" : "passive (OFF)");
  }
  if ($("dbg-active")) {
    const act = state.control?.arbiter?.active;
    const pend = state.control?.arbiter?.pending;
    const mem = state.control?.arbiter?.memory;
    if (!mappingsEnabled()) $("dbg-active").textContent = "none (passive while OFF)";
    else if (act) $("dbg-active").textContent = act + (mem ? " (re-acquire window)" : "");
    else if (pend) $("dbg-active").textContent = `pending ${pend.id} (${Math.max(0, FEEL.confirmMs - 0)}ms confirm)`;
    else $("dbg-active").textContent = "none";
  }
  $("dbg-routed").textContent = state.lastRoutedSummary || "none yet";
  const dummy = state.lastRouted.dummy ? `dummy ${state.lastRouted.dummy}` : "";
  const home = state.lastRouted["smarthome-sim"] ? ` · home ${state.lastRouted["smarthome-sim"]}` : "";
  const log = state.lastRouted["dume-log"] ? ` · log ${state.lastRouted["dume-log"]}` : "";
  if (dummy || home || log) $("dbg-routed").textContent = (dummy + home + log).replace(/^ · /, "");
  const a3 = state.analysis3d;
  if ($("dbg-posture")) {
    if (!a3?.posture || a3.posture.posture === "unknown") $("dbg-posture").textContent = "—";
    else {
      const p = a3.posture;
      $("dbg-posture").textContent = `${p.posture}${p.partial ? " (partial)" : ""} ${(p.confidence * 100).toFixed(0)}%`;
    }
  }
  if ($("dbg-3d")) {
    if (!a3?.frame?.ok) $("dbg-3d").textContent = a3?.worldAvailable ? "world (no torso)" : "no world landmarks";
    else $("dbg-3d").textContent = `${a3.posture?.mode || "full-3d"}${a3.spread?.mode ? " · " + a3.spread.mode : ""}`;
  }
  if ($("dbg-fps")) $("dbg-fps").textContent = (state.fps || 0).toFixed(1) + (state.lastInferMs ? ` · infer ${state.lastInferMs.toFixed(0)}ms` : "");
  if ($("dbg-saver")) $("dbg-saver").textContent = state.batterySaver ? "on" : "off";
  if ($("dbg-people")) {
    const n = (state.tracks || []).length;
    const named = (state.tracks || []).filter((tr) => tr.profile).map((tr) => tr.profile.name).join(", ");
    $("dbg-people").textContent = n ? `${n}${named ? " · " + named : ""}` : "none";
  }
  if ($("dbg-res")) {
    const a = state.actualRes;
    if (a) $("dbg-res").textContent = `${a.width}×${a.height} (requested ${a.requested})`;
    else $("dbg-res").textContent = (state.cameraResId || CAMERA_RES_DEFAULT) + " (not started)";
  }
  if ($("dbg-cursor") && state.cursorMode) {
    const base = $("dbg-cursor").textContent;
    if (base && !base.includes(state.cursorMode)) $("dbg-cursor").textContent = base + " · " + state.cursorMode;
  }
}

/* ---------- guided Beans mapping ---------- */

function tickGuide(t, dt, hands, body, analysis3d) {
  const g = state.guide;
  if (g.phase === "idle" || g.phase === "complete" || g.phase === "paused") return;
  if (hands?.left?.wrist || hands?.right?.wrist) {
    const fist = fistsForPunch(hands);
    if (fist?.wrist) {
      state.punchHist.push({ t, fist: true, wrist: fist.wrist, palmSize: fist.palmSize || 0 });
      if (state.punchHist.length > 20) state.punchHist.shift();
    }
  }
  const sample = guideSample(hands, body, state.punchHist, t, analysis3d || state.analysis3d);
  const snap = g.update(t, sample, dt);
  if (snap.justGotIt) {
    celebrateGotIt();
    const last = snap.results[snap.results.length - 1];
    const step = (g.steps || []).find((s) => s.id === last?.id);
    if (last?.ok && step) captureGuideCalib(step);
  }
  state.guideSnap = snap;
  renderGuide(snap);
}

function captureGuideCalib(step) {
  const a = state.analysis3d;
  if (!a) return;
  const postureName = step.calib || a.posture?.posture;
  if (!postureName || postureName === "unknown") return;
  const sample = capturePostureCalibration(state.poseWorld, state.poseLm, a.frame, { ...a.posture, posture: postureName }, a.spread);
  state.profile.postureCalib = mergePostureCalib(state.profile.postureCalib, sample);
  const props = captureProportions(state.poseWorld, state.poseLm, state.analysis3d?.frame);
  if (props) state.profile.proportions = props;
  persistProfile();
  renderProfileCalib();
}

function renderProfileCalib() {
  const el = $("profile-calib");
  if (!el) return;
  const c = state.profile.postureCalib || {};
  const bits = [];
  if (c.standing) bits.push("standing");
  if (c.sitting) bits.push("sitting");
  if (c.reclined) bits.push("reclined");
  el.textContent = bits.length
    ? `This device: ${bits.join(" + ")} calibrated (saved only on this device).`
    : "This device: not yet calibrated (calibrations stay on this device).";
  const pill = $("device-pill");
  if (pill) pill.textContent = "This device";
}

function celebrateGotIt() {
  try { navigator.vibrate?.(200); } catch {}
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    osc.type = "sine";
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.1, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.2);
    osc.onended = () => ctx.close().catch(() => {});
  } catch {}
}

function shortGuideTitle(step) {
  const t = step?.title || "";
  return t.replace(/^Hold this pose:\s*/i, "").replace(/^Do this move:\s*/i, "") || t;
}

function setMoreOpen(open) {
  const drawer = $("more-drawer");
  const btn = $("btn-more");
  if (!drawer) return;
  drawer.hidden = !open;
  document.body.classList.toggle("more-open", !!open);
  if (btn) {
    btn.setAttribute("aria-expanded", open ? "true" : "false");
    btn.textContent = open ? "Close" : "More";
  }
}

function renderGuide(snap) {
  if (!snap) return;
  const ring = $("guide-ring");
  const label = $("guide-ring-label");
  const title = $("guide-title");
  const got = $("guide-got");
  const hint = $("guide-hint");
  const next = $("guide-next");
  const meta = $("guide-step-meta");
  const stage = $("guide-stage");
  const skip = $("btn-guide-skip");
  const start = $("btn-guide-start");
  const pause = $("btn-guide-pause");
  const redo = $("btn-guide-redo");
  const pct = Math.round((snap.progress || 0) * 100);
  if (ring) ring.style.strokeDashoffset = String(100 - pct);
  if (label) label.textContent = pct + "%";
  if (stage) stage.classList.toggle("gotit", snap.phase === "gotit");
  if (got) got.hidden = snap.phase !== "gotit";
  const idleOrDone = snap.phase === "idle" || snap.phase === "complete";
  if (skip) skip.disabled = idleOrDone;
  if (redo) redo.disabled = idleOrDone;
  if (pause) {
    pause.disabled = idleOrDone;
    pause.textContent = snap.phase === "paused" ? "Resume" : "Pause";
  }
  const total = snap.total || (state.guide.steps || LIVE_GUIDE_STEPS).length;
  if (hint) hint.classList.toggle("is-warn", snap.phase === "hint");

  if (snap.phase === "idle") {
    if (meta) meta.textContent = `${total} poses`;
    if (title) title.textContent = "Ready when you are";
    if (hint) hint.textContent = "Hold each pose until the ring fills. The next pose starts on its own.";
    if (next) next.textContent = "First: " + shortGuideTitle(LIVE_GUIDE_STEPS[0]);
    if (start) start.textContent = "Start mapping";
    const sum = $("guide-summary");
    if (sum) sum.hidden = true;
    drawGuideArt(LIVE_GUIDE_STEPS[0]?.icon || null);
    return;
  }
  if (snap.phase === "complete") {
    if (meta) meta.textContent = `${snap.results.filter((r) => r.ok).length} of ${total} mapped`;
    if (title) title.textContent = "Mapping complete";
    if (hint) hint.textContent = "Default poses are saved on this device.";
    if (next) next.textContent = "";
    if (start) start.textContent = "Map again";
    $("guide-summary").hidden = false;
    const sum = summariseGuide(snap.results, state.guide.steps || LIVE_GUIDE_STEPS);
    state.profile.calibrated = sum.ok > 0;
    state.profile.calibration = sum;
    persistProfile();
    renderProfileCalib();
    $("guide-summary").innerHTML = snap.results.map((r) => `<li class="${r.ok ? "ok" : ""}">${esc(r.title)} — ${r.ok ? "Got it" : (r.skipped ? "Skipped" : "Not captured")}</li>`).join("");
    drawGuideArt(null);
    autoDownloadMappingResults();
    return;
  }
  const step = snap.step;
  const stepNo = (snap.index || 0) + 1;
  if (meta) meta.textContent = `Step ${stepNo} of ${total}`;
  if (start) start.textContent = "Restart";
  $("guide-summary").hidden = true;
  if (next) {
    next.textContent = snap.nextStep ? `Next: ${shortGuideTitle(snap.nextStep)}` : "Last pose";
  }
  if (snap.phase === "relax") {
    if (title) title.textContent = "Relax";
    if (hint) hint.textContent = snap.nextStep ? `Next: ${shortGuideTitle(snap.nextStep)} starts in a moment.` : "Wrapping up…";
  } else if (snap.phase === "gotit") {
    if (title) title.textContent = shortGuideTitle(step) || "Got it";
    if (hint) hint.textContent = "";
  } else if (snap.phase === "paused") {
    if (title) title.textContent = shortGuideTitle(step) || "Paused";
    if (hint) hint.textContent = "Paused — press Resume to keep holding this pose.";
  } else if (snap.phase === "hint") {
    if (title) title.textContent = shortGuideTitle(step) || "";
    if (hint) hint.textContent = "Can’t see that pose yet — move a little closer, or find better light. You don’t need to hold longer.";
  } else {
    if (title) title.textContent = shortGuideTitle(step) || "";
    if (hint) hint.textContent = step?.hint || "";
  }
  drawGuideArt(step?.icon);
}

function drawGuideArt(icon) {
  const el = $("guide-art");
  if (!el) return;
  const figures = {
    palm: '<svg viewBox="0 0 100 90" fill="none" stroke="#3df58f" stroke-width="3"><circle cx="50" cy="18" r="8"/><path d="M50 26v28"/><path d="M50 36l-16 10"/><path d="M50 36l22 4"/><path d="M72 40v22M64 38v24M80 42v18M56 38v24"/><path d="M34 54v16"/></svg>',
    point: '<svg viewBox="0 0 100 90" fill="none" stroke="#3df58f" stroke-width="3"><circle cx="50" cy="18" r="8"/><path d="M50 26v28"/><path d="M50 36l-16 12"/><path d="M50 36l18 8"/><path d="M68 44l8-22"/><path d="M34 54v16"/></svg>',
    fist: '<svg viewBox="0 0 100 90" fill="none" stroke="#3df58f" stroke-width="3"><circle cx="50" cy="18" r="8"/><path d="M50 26v28"/><path d="M50 36l-16 12"/><path d="M50 36l20 8"/><circle cx="74" cy="50" r="9" fill="#0d3a30"/></svg>',
    "both-fists": '<svg viewBox="0 0 100 90" fill="none" stroke="#3df58f" stroke-width="3"><circle cx="50" cy="16" r="8"/><path d="M50 24v26"/><path d="M50 34l-18 8"/><path d="M50 34l18 8"/><circle cx="26" cy="50" r="8"/><circle cx="74" cy="50" r="8"/></svg>',
    "both-open": '<svg viewBox="0 0 100 90" fill="none" stroke="#3df58f" stroke-width="3"><circle cx="50" cy="16" r="8"/><path d="M50 24v26"/><path d="M50 34l-16 6"/><path d="M50 34l16 6"/><path d="M28 42v18M20 44v14M36 42v16M12 46v10"/><path d="M72 42v18M80 44v14M64 42v16M88 46v10"/></svg>',
    zoom: '<svg viewBox="0 0 100 90" fill="none" stroke="#3df58f" stroke-width="3"><circle cx="50" cy="16" r="8"/><path d="M50 24v22"/><path d="M16 40h68"/><path d="M16 40l-6 8M16 40l-6-8"/><path d="M84 40l6 8M84 40l6-8"/><path d="M44 46v22M56 46v22"/></svg>',
    scroll: '<svg viewBox="0 0 100 90" fill="none" stroke="#3df58f" stroke-width="3"><circle cx="50" cy="22" r="8"/><path d="M50 30v18"/><path d="M50 34l-4-18H36"/><path d="M50 36l6 28 10 2"/><path d="M44 46v24M56 46l6 24"/></svg>',
    punch: '<svg viewBox="0 0 100 90" fill="none" stroke="#3df58f" stroke-width="3"><circle cx="40" cy="18" r="8"/><path d="M40 26v24"/><path d="M40 36l22-2"/><circle cx="72" cy="34" r="8"/><path stroke="#5ff0c8" d="M82 34h12M88 28l8 6-8 6"/></svg>',
    stand: '<svg viewBox="0 0 100 90" fill="none" stroke="#3df58f" stroke-width="3"><circle cx="50" cy="14" r="8"/><path d="M50 22v28"/><path d="M34 36l16-2 16 2"/><path d="M40 50v28M60 50v28"/></svg>',
    sit: '<svg viewBox="0 0 100 90" fill="none" stroke="#3df58f" stroke-width="3"><circle cx="38" cy="16" r="8"/><path d="M38 24v22"/><path d="M24 36l14-2 18 8"/><path d="M38 46h28"/><path d="M66 46v20"/><path d="M38 46l-8 22"/></svg>',
  };
  el.innerHTML = figures[icon] || '<svg viewBox="0 0 100 90" fill="none" stroke="#2ee6d0" stroke-width="3"><circle cx="50" cy="18" r="8"/><path d="M50 26v28M34 38l16-2 16 8M40 54v20M60 54v20"/></svg>';
}

function tickRecorder(t, hands, body) {
  const rec = state.recorder;
  if (rec.phase === "idle" && !rec.takes.length) return;
  rec.push(t, skeletonFromFrame(body, hands));
  if (rec.phase === "recording") {
    $("mine-status").textContent = `Recording take ${rec.takes.length + 1} of 3…`;
  } else if (rec.phase === "ready") {
    $("mine-status").textContent = "3 takes recorded. Save, or try it.";
    $("btn-mine-save").disabled = false;
    $("btn-mine-try").disabled = false;
  } else if (rec.phase === "trying") {
    const pct = Math.round((rec.lastScore || 0) * 100);
    $("mine-score-wrap").hidden = false;
    $("mine-score").textContent = pct + "%";
    $("mine-score-bar").style.setProperty("--w", pct + "%");
    if (rec.lastScore >= 0.62) $("mine-status").textContent = `Matched at ${pct}%.`;
  }
  if (rec.takes.length && rec.phase !== "recording") drawReplay(t);
}

function drawReplay(t) {
  const canvas = $("mine-replay");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const w = canvas.width, h = canvas.height;
  ctx.fillStyle = "#050a09";
  ctx.fillRect(0, 0, w, h);
  const frame = replayFrame(state.recorder.takes, t, 1800);
  if (!frame) return;
  const xy = (p) => p ? [p.x * w, p.y * h] : null;
  const line = (a, b) => {
    const pa = xy(a), pb = xy(b);
    if (!pa || !pb) return;
    ctx.beginPath();
    ctx.moveTo(pa[0], pa[1]);
    ctx.lineTo(pb[0], pb[1]);
    ctx.stroke();
  };
  const dot = (p) => {
    const q = xy(p);
    if (!q) return;
    ctx.beginPath();
    ctx.arc(q[0], q[1], 4, 0, Math.PI * 2);
    ctx.fill();
  };
  ctx.strokeStyle = "#3df58f";
  ctx.fillStyle = "#5ff0c8";
  ctx.lineWidth = 3;
  line(frame.head, frame.midShoulder);
  line(frame.midShoulder, frame.midHip);
  line(frame.midShoulder, frame.leftHand);
  line(frame.midShoulder, frame.rightHand);
  line(frame.midHip, frame.leftFoot);
  line(frame.midHip, frame.rightFoot);
  dot(frame.head);
  dot(frame.leftHand);
  dot(frame.rightHand);
}

function renderMineList() {
  const ul = $("mine-list");
  if (!ul) return;
  const list = state.profile.customGestures || [];
  ul.innerHTML = list.length ? "" : "<li class='tiny'>No custom gestures saved in the Beans profile yet.</li>";
  for (const g of list) {
    const li = document.createElement("li");
    const combo = g.action === "key-combo" ? ` · ${esc(formatKeyCombo(g.keys || []))}` : "";
    li.innerHTML = `<div><div class="name">${esc(g.name)}</div><div class="meta">${esc(g.action)}${combo} · ${esc(g.posture || "standing")} · ${g.kind === "held-pose" ? "held pose" : `${(g.takes || []).length} takes`}</div></div>`;
    const del = document.createElement("button");
    del.type = "button";
    del.className = "tinybtn";
    del.textContent = "Delete";
    del.addEventListener("click", () => {
      state.profile.customGestures = state.profile.customGestures.filter((x) => x.id !== g.id);
      persistProfile();
      renderMineList();
    });
    ul.append(li);
    li.append(del);
  }
}

const PROFILE_KEY = "b34n5.gestureTest.profileStore.v3";
const PROFILE_KEY_V2 = "b34n5.gestureTest.beansProfile.v2";
const PROFILE_KEY_V1 = "b34n5.gestureTest.beansProfile.v1";
const CURSOR_MODE_KEY = "b34n5.gestureTest.cursorMode.v1";
function persistProfile() {
  const selected = selectedProfile() || state.profile;
  if (selected && state.profiles) {
    const i = state.profiles.findIndex((p) => p.id === selected.id);
    if (i >= 0) state.profiles[i] = selected;
  }
  state.profile = selected || state.profile;
  saveJson(PROFILE_KEY, {
    version: 3,
    profiles: state.profiles,
    selectedId: state.selectedProfileId,
    targetSelection: router.selectedIds(),
  });
}
function restoreProfile() {
  const raw = loadJson(PROFILE_KEY, null);
  const v2 = loadJson(PROFILE_KEY_V2, null);
  const v1 = loadJson(PROFILE_KEY_V1, null);
  const store = normalizeProfileStore(raw, v2, v1);
  state.profiles = store.profiles;
  state.selectedProfileId = store.selectedId || "beans";
  state.profile = state.profiles.find((p) => p.id === state.selectedProfileId) || state.profiles[0] || createBeansProfile();
  if (Array.isArray(store.targetSelection) && store.targetSelection.length) router.applySelection(store.targetSelection);
  else if (Array.isArray(state.profile.targetSelection)) router.applySelection(state.profile.targetSelection);
}
function renderProfileList() {
  const ul = $("profile-list");
  if (!ul) return;
  ul.innerHTML = "";
  for (const p of state.profiles || []) {
    const li = document.createElement("li");
    li.className = "profile-row" + (p.id === state.selectedProfileId ? " on" : "");
    const name = document.createElement("button");
    name.type = "button";
    name.className = "tinybtn";
    name.textContent = p.name + (p.role === "owner" ? " (owner)" : "");
    name.style.borderColor = p.color || "";
    name.addEventListener("click", () => {
      state.selectedProfileId = p.id;
      state.profile = p;
      renderProfileList();
      renderBindings();
      renderProfileCalib();
      renderMineList();
      persistProfile();
    });
    const chk = document.createElement("label");
    chk.className = "switch tight";
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = p.hasControl !== false;
    box.addEventListener("change", async () => {
      p.hasControl = box.checked;
      persistProfile();
      await syncPoseCount();
      renderProfileList();
      renderControlChrome();
    });
    chk.append(box, document.createTextNode(" Has control"));
    li.append(name, chk);
    ul.append(li);
  }
}

function wire() {
  restoreTargets();
  restoreProfile();
  state.cameraResId = loadCameraRes();
  try { state.cursorMode = localStorage.getItem(CURSOR_MODE_KEY) === "absolute" ? "absolute" : "relative"; } catch { state.cursorMode = "relative"; }
  state.control.setCursorMode(state.cursorMode);
  if ($("camera-res")) $("camera-res").value = state.cameraResId;
  if ($("cursor-mode")) $("cursor-mode").value = state.cursorMode;
  renderProfileList();
  renderTargets();
  renderGuide(state.guide.snapshot(0));
  renderMineList();
  renderBindings();
  renderProfileCalib();
  setMineMode("motion");
  syncMineActionUi();
  drawGuideArt(null);
  if ($("live-3d-label")) $("live-3d-label").textContent = "none (inactive)";

  renderHome();
  renderDummy();
  renderChecks();
  renderSets();
  renderDistTable();
  drawVideoFrame(performance.now(), true);
  $("results-view").textContent = "Results will appear here once the camera is running. You can copy or download them at any time.";

  $("btn-camera").addEventListener("click", () => startCamera());
  $("btn-flip").addEventListener("click", async () => {
    state.facing = state.facing === "user" ? "environment" : "user";
    if (state.stream) await startCamera();
    else $("cam-status").textContent = `Next start will use the ${state.facing === "user" ? "front" : "rear"} camera.`;
  });
  $("btn-calib").addEventListener("click", () => {
    state.calib.requestShow();
  });
  $("btn-panic").addEventListener("click", async () => {
    const t = performance.now();
    state.toggle.panic(t);
    state.control.setEnabled({ systemOn: false });
    for (const sess of state.sessions.values()) {
      sess.toggle?.panic?.(t);
      sess.control?.setEnabled?.({ systemOn: false });
    }
    state.driver?.reset?.();
    await router.panic(t);
    setSysBadge();
    mark("off", "pass", 1, "All targets off (panic)");
    $("export-status").textContent = "All targets off. Routing stopped.";
  });
  $("btn-add-target").addEventListener("click", async () => {
    const id = $("target-select").value;
    const item = router.list().find((t) => t.id === id);
    if (!item || !item.selectable) {
      $("export-status").textContent = "That target needs approval and cannot be added in this preview.";
      return;
    }
    router.setActive(id, true);
    await tConnect(id);
    persistTargets();
    renderTargets();
  });
  $("btn-video-play").addEventListener("click", () => playVideo());
  $("btn-video-pause").addEventListener("click", () => pauseVideo());
  $("btn-video-stop").addEventListener("click", () => stopVideo());
  $("dummy-hit").addEventListener("click", () => {
    $("dummy-hit").classList.add("hit-on");
    $("dummy-hit").textContent = "Clicked";
  });

  for (const b of document.querySelectorAll("#dist-pills button")) {
    b.addEventListener("click", () => {
      for (const x of document.querySelectorAll("#dist-pills button")) x.classList.remove("on");
      b.classList.add("on");
      state.distanceM = Number(b.dataset.m);
      $("dist-custom").value = "";
    });
  }
  $("btn-dist-start").addEventListener("click", () => {
    const typed = Number($("dist-custom").value);
    const metres = Number.isFinite(typed) && typed > 0 ? typed : state.distanceM;
    state.distanceM = metres;
    state.distSample = {
      metres,
      startedAt: performance.now(),
      frames: 0,
      fistHits: 0,
      openHits: 0,
      fistFrames: 0,
      openFrames: 0,
      confSum: 0,
      confN: 0,
    };
    $("btn-dist-start").disabled = true;
    $("dist-prompt").hidden = false;
    $("dist-prompt").textContent = "FIST";
    $("dist-live").textContent = `Sampling at ${metres} m…`;
  });

  $("btn-set-save").addEventListener("click", () => {
    const name = $("set-name").value.trim() || "Untitled set";
    saveMappingSet(createMappingSet(name, router));
    renderSets();
    $("export-status").textContent = `Saved mapping set “${name}” on this device.`;
  });
  $("btn-set-export").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify({ tool: "MC² by B34N5", device: "DUM-E=MC²", sets: listMappingSets(), current: router.exportSelection() }, null, 2)], { type: "application/json" });
    downloadBlob(blob, "mc2-mapping-sets.json");
  });

  $("btn-copy").addEventListener("click", async () => {
    const text = JSON.stringify(collectResults(), null, 2);
    try {
      await navigator.clipboard.writeText(text);
      $("export-status").textContent = "Results copied to the clipboard.";
    } catch {
      $("export-status").textContent = "Clipboard was blocked. Use Download JSON instead.";
    }
  });
  $("btn-download").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(collectResults(), null, 2)], { type: "application/json" });
    downloadBlob(blob, "mc2-gesture-results.json");
    $("export-status").textContent = "Downloaded results JSON.";
  });
  $("btn-save-local").addEventListener("click", () => {
    saveJson(STORAGE_KEYS.results, collectResults());
    $("export-status").textContent = "Saved on this device (localStorage only).";
  });
  $("btn-post").addEventListener("click", async () => {
    const url = $("report-url").value.trim();
    if (!url) {
      $("export-status").textContent = "No report URL entered. Use Copy or Download instead — results are not sent to the Pi automatically.";
      return;
    }
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(collectResults()),
      });
      $("export-status").textContent = `POST finished with status ${res.status}. If this was not a URL you control, treat it as a failed report and use Download JSON.`;
    } catch (err) {
      $("export-status").textContent = "POST failed (often a CORS block). Use Copy or Download JSON instead. Nothing was changed on the Pi. " + (err.message || "");
    }
  });


  $("chk-test-mode").addEventListener("change", () => {
    state.testMode = $("chk-test-mode").checked;
    state.control.setEnabled({ testMode: state.testMode, systemOn: anyActivated() });
    for (const sess of state.sessions.values()) {
      sess.control.setEnabled({ testMode: state.testMode, systemOn: sess.toggle?.enabled });
    }
    if (state.testMode) {
      router.systemOn = true;
      $("cam-status").textContent = "Manual test mode on — mappings run without the fist toggle. This is an override, not automatic. Watch the DUM-E=MC² test screen.";
    } else if (!state.toggle.enabled) {
      router.systemOn = false;
      $("cursor").hidden = true;
      $("cam-status").textContent = "Test mode off. Controls stay passive until the both-fists, then open, twice gesture.";
    }
    setSysBadge();
    updateDebug({ left: state.left, right: state.right, list: [] }, state.body, currentLock());
  });
  $("bind-posture-pills")?.addEventListener("click", (ev) => {
    const btn = ev.target.closest("button[data-posture]");
    if (!btn) return;
    state.bindPosture = btn.dataset.posture;
    $("bind-posture-pills").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b === btn));
    renderBindings();
  });
  $("mine-mode-pills")?.addEventListener("click", (ev) => {
    const btn = ev.target.closest("button[data-mode]");
    if (!btn) return;
    setMineMode(btn.dataset.mode);
  });
  $("mine-action")?.addEventListener("change", syncMineActionUi);
  $("mine-combo")?.addEventListener("change", syncMineActionUi);
  $("btn-mine-hold")?.addEventListener("click", () => {
    state.held.start(performance.now());
    $("btn-mine-save").disabled = true;
    if ($("mine-got")) $("mine-got").hidden = true;
    $("mine-status").textContent = "Hold this pose… the ring fills only while it is steady.";
  });
  $("btn-guide-start").addEventListener("click", () => {
    const snap = state.guide.start(performance.now());
    state.guideSnap = snap;
    renderGuide(snap);
  });
  $("btn-guide-skip").addEventListener("click", () => {
    const snap = state.guide.skip(performance.now());
    state.guideSnap = snap;
    renderGuide(snap);
  });
  $("btn-guide-pause")?.addEventListener("click", () => {
    const t = performance.now();
    const snap = state.guide.phase === "paused" ? state.guide.resume(t) : state.guide.pause(t);
    state.guideSnap = snap;
    renderGuide(snap);
  });
  $("btn-guide-redo")?.addEventListener("click", () => {
    const snap = state.guide.redo(performance.now());
    state.guideSnap = snap;
    renderGuide(snap);
  });
  const toggleMore = () => setMoreOpen($("more-drawer")?.hidden);
  $("btn-more")?.addEventListener("click", toggleMore);
  $("btn-more-close")?.addEventListener("click", () => setMoreOpen(false));
  $("more-drawer")?.addEventListener("click", (e) => {
    if (e.target === $("more-drawer")) setMoreOpen(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && document.body.classList.contains("more-open")) setMoreOpen(false);
  });
  $("btn-toggle-3d")?.addEventListener("click", () => {
    state.hide3dOverlay = !state.hide3dOverlay;
    const btn = $("btn-toggle-3d");
    if (!state.hide3dOverlay) {
      state.show3dOff = true;
      if ($("chk-show-3d")) $("chk-show-3d").checked = true;
      showLive3d();
    } else {
      hideLive3d();
    }
    if (btn) btn.setAttribute("aria-pressed", state.hide3dOverlay ? "false" : "true");
  });
  $("btn-mine-rec").addEventListener("click", () => {
    const rec = state.recorder;
    rec.name = $("mine-name").value.trim();
    rec.action = $("mine-action").value;
    if (rec.startTake(performance.now())) {
      $("mine-status").textContent = `Recording take ${rec.takes.length + 1} of 3…`;
      $("btn-mine-save").disabled = true;
    }
  });
  $("btn-mine-try").addEventListener("click", () => {
    state.recorder.name = $("mine-name").value.trim();
    state.recorder.startTry();
    $("mine-score-wrap").hidden = false;
    $("mine-status").textContent = "Trying… do the move in front of the camera.";
  });
  $("btn-mine-save").addEventListener("click", () => {
    const name = $("mine-name").value.trim();
    const action = $("mine-action").value;
    const posture = $("mine-posture")?.value || "standing";
    const keys = action === "key-combo" ? selectedMineCombo() : null;
    let g;
    if (state.mineMode === "held") {
      if (state.held.phase !== "gotit" || !state.held.signature) {
        $("mine-status").textContent = "Hold the pose until you get Got it, then save.";
        return;
      }
      const hit = collisionCheck({
        signature: state.held.signature,
        action,
        posture,
        profile: state.profile,
        name: name || "Untitled pose",
        scoreFn: signatureScore,
      });
      if (!hit.ok) {
        $("mine-status").textContent = "Not saved — " + hit.reason + ".";
        return;
      }
      g = heldPoseToGesture({ name: name || "Untitled pose", action, keys, posture, signature: state.held.signature });
    } else {
      const rec = state.recorder;
      rec.name = name || rec.name;
      rec.action = action;
      g = rec.toGesture();
      g.posture = posture;
      g.kind = "motion";
      if (keys) g.keys = keys;
      const hit = collisionCheck({
        signature: { hands: {}, points: {} },
        action,
        posture,
        profile: state.profile,
        name: g.name,
        scoreFn: signatureScore,
      });
      if (!hit.ok) {
        $("mine-status").textContent = "Not saved — " + hit.reason + ".";
        return;
      }
    }
    state.profile.customGestures.unshift(g);
    persistProfile();
    renderMineList();
    $("mine-status").textContent = `Saved “${g.name}” to the Beans profile (${g.posture || "standing"}).`;
  });
  $("btn-mine-reset").addEventListener("click", () => {
    state.recorder.resetTakes();
    state.held.reset();
    $("btn-mine-save").disabled = true;
    $("btn-mine-try").disabled = true;
    $("mine-score-wrap").hidden = true;
    if ($("mine-got")) $("mine-got").hidden = true;
    $("mine-status").textContent = state.mineMode === "held" ? "Hold the pose in front of the camera, then tap Hold this pose." : "No takes yet — record 3.";
  });
  $("btn-mine-export").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify({ tool: "MC² by B34N5", profile: "Beans", version: 2, mappings: state.profile.mappings, postureCalib: state.profile.postureCalib, gestures: state.profile.customGestures }, null, 2)], { type: "application/json" });
    downloadBlob(blob, "mc2-beans-gestures.json");
  });
  $("mine-import").addEventListener("change", async (ev) => {
    const file = ev.target.files && ev.target.files[0];
    ev.target.value = "";
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const list = data.gestures || data.customGestures || [];
      if (data.mappings || data.postureCalib) {
        state.profile = normalizeProfile({ ...state.profile, mappings: data.mappings || state.profile.mappings, postureCalib: data.postureCalib || state.profile.postureCalib, customGestures: state.profile.customGestures });
        renderBindings();
        renderProfileCalib();
      }
      for (const g of list) {
        if (g && g.name && (g.takes || g.signature)) state.profile.customGestures.unshift(g);
      }
      persistProfile();
      renderMineList();
      $("mine-status").textContent = `Imported ${list.length} gesture(s).`;
    } catch (err) {
      $("mine-status").textContent = "Import failed: " + (err.message || err);
    }
  });
  window.addEventListener("resize", () => {
    resizeOverlay();
    if (state.analysis3d) drawLiveStick(state.analysis3d, { left: state.left, right: state.right });
  });
  window.addEventListener("orientationchange", () => {
    setTimeout(() => {
      resizeOverlay();
      if (state.analysis3d) drawLiveStick(state.analysis3d, { left: state.left, right: state.right });
    }, 200);
  });
  if ($("chk-saver")) {
    $("chk-saver").addEventListener("change", () => {
      state.batterySaver = $("chk-saver").checked;
      if (state.batterySaver) hideLive3d();
      updateDebug({ left: state.left, right: state.right }, state.body, currentLock());
    });
  }
  if ($("chk-wakelock")) {
    state.wakeLockWanted = $("chk-wakelock").checked;
    $("chk-wakelock").addEventListener("change", async () => {
      state.wakeLockWanted = $("chk-wakelock").checked;
      if (state.wakeLockWanted) await requestWakeLock();
      else await releaseWakeLock();
    });
  }
  if ($("chk-show-3d")) {
    $("chk-show-3d").addEventListener("change", () => {
      state.show3dOff = $("chk-show-3d").checked;
    });
  }
  if ($("cursor-mode")) {
    $("cursor-mode").addEventListener("change", () => {
      state.cursorMode = $("cursor-mode").value === "absolute" ? "absolute" : "relative";
      state.control.setCursorMode(state.cursorMode);
      for (const sess of state.sessions.values()) sess.control.setCursorMode(state.cursorMode);
      try { localStorage.setItem(CURSOR_MODE_KEY, state.cursorMode); } catch {}
    });
  }
  if ($("camera-res")) {
    $("camera-res").addEventListener("change", () => {
      const id = saveCameraRes($("camera-res").value);
      state.cameraResId = id;
      $("cam-status").textContent = state.stream
        ? `Resolution saved (${id}). Stop and Start the camera to apply. It is never switched mid-session.`
        : `Resolution saved (${id}). It will be requested the next time you Start the camera.`;
    });
  }
  if ($("btn-camera-retry")) $("btn-camera-retry").addEventListener("click", () => startCamera());
  if ($("btn-download-last")) $("btn-download-last").addEventListener("click", () => downloadLastSession());
  if ($("btn-profile-create")) {
    $("btn-profile-create").addEventListener("click", async () => {
      const name = ($("profile-new-name")?.value || "").trim();
      if (!name) return;
      const p = createNamedProfile(name, { existing: state.profiles });
      state.profiles.push(p);
      state.selectedProfileId = p.id;
      state.profile = p;
      persistProfile();
      renderProfileList();
      renderBindings();
      await syncPoseCount();
      state.guide = new GuidedMapper(LIVE_GUIDE_STEPS);
      state.mappingDownloadDone = false;
      const snap = state.guide.start(performance.now());
      state.guideSnap = snap;
      renderGuide(snap);
      setMoreOpen(false);
      $("profile-new-name").value = "";
    });
  }
  attachInputGuard(state.inputGuard, document, () => performance.now());
  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState === "hidden") {
      // Pause inference (loop short-circuits). Camera may also stop; the alert shows on resume if so.
    } else {
      renderCameraAlert(currentCameraHealth());
      if (state.wakeLockWanted) await requestWakeLock();
    }
  });
  if (navigator.mediaDevices?.addEventListener) {
    navigator.mediaDevices.addEventListener("devicechange", () => {
      const live = state.stream?.getVideoTracks?.().some((tr) => tr.readyState === "live");
      if (state.stream && !live) onCameraLost("unplugged");
    });
  }
  router.connectActive().then(() => renderTargets());
}


function downloadBlob(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

wire();
loadModels().catch((err) => {
  $("cam-status").textContent = "Could not load the tracker. Check the network and reload. " + (err.message || err);
  console.error(err);
});

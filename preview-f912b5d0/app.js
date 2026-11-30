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
  summariseGuide,
  guideSample,
} from "./profiles.js";

import {
  GestureRecorder,
  skeletonFromFrame,
  replayFrame,
  sequenceScore,
} from "./recorder.js";

import {
  ControlSession,
  pickCursorPoint,
  distanceGain,
  detectChannels,
  pickObserved,
  FEEL,
} from "./control.js";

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
  guide: new GuidedMapper(),
  guideSnap: null,
  recorder: new GestureRecorder(),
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
  return { text: `${entry.action} → ${bits.join(" · ") || "no targets"}`, bad };
}

function setSysBadge() {
  const on = mappingsEnabled();
  $("sys-badge").dataset.on = on ? "1" : "0";
  $("sys-badge").textContent = state.testMode ? "TEST MODE" : (state.toggle.enabled ? "GESTURES ON" : "GESTURES OFF");
  $("lock-dot").hidden = !currentLock().locked;
  $("lock-banner").hidden = !currentLock().locked;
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

async function loadModels() {
  $("cam-status").textContent = "Loading MC² tracker (MediaPipe, Apache-2.0)…";
  const vision = await FilesetResolver.forVisionTasks(WASM);
  const handOpts = { numHands: 2, minHandDetectionConfidence: 0.25, minHandPresenceConfidence: 0.25, minTrackingConfidence: 0.25 };
  const opts = (model, extra, delegate = "GPU") => ({
    baseOptions: { modelAssetPath: model, delegate },
    runningMode: "VIDEO",
    ...extra,
  });
  try {
    state.pose = await PoseLandmarker.createFromOptions(vision, opts(POSE_MODEL, { numPoses: 1 }));
    state.hands = await HandLandmarker.createFromOptions(vision, opts(HAND_MODEL, handOpts));
  } catch (err) {
    console.warn("GPU delegate failed, trying CPU", err);
    state.pose = await PoseLandmarker.createFromOptions(vision, opts(POSE_MODEL, { numPoses: 1 }, "CPU"));
    state.hands = await HandLandmarker.createFromOptions(vision, opts(HAND_MODEL, handOpts, "CPU"));
  }
  $("cam-status").textContent = "Tracker ready. Start the camera when you are in frame.";
}

async function startCamera() {
  if (state.stream) {
    for (const tr of state.stream.getTracks()) tr.stop();
    state.stream = null;
  }
  const constraints = {
    audio: false,
    video: {
      facingMode: { ideal: state.facing },
      width: { ideal: 1280 },
      height: { ideal: 720 },
    },
  };
  try {
    state.stream = await navigator.mediaDevices.getUserMedia(constraints);
  } catch (err) {
    $("cam-status").textContent = "Camera permission was denied or failed: " + (err.message || err);
    return;
  }
  const video = $("cam");
  video.srcObject = state.stream;
  video.setAttribute("playsinline", "true");
  await video.play().catch(() => {});
  $("btn-camera").textContent = "Restart camera";
  $("cam-status").textContent = `Camera on (${state.facing === "user" ? "front" : "rear"}). Prop the phone in portrait, 2–3 m away.`;
  if (!state.running) {
    state.running = true;
    requestAnimationFrame(loop);
  }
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
  const video = $("cam");
  if (!video.videoWidth) return;
  resizeOverlay();
  if (ts - state.lastTs < 16) return;
  const dt = state.lastTs ? ts - state.lastTs : 33;
  state.lastTs = ts;

  let poseRes = null;
  let handRes = null;
  try {
    poseRes = state.pose?.detectForVideo(video, ts);
    handRes = state.hands?.detectForVideo(video, ts);
  } catch (err) {
    $("cam-status").textContent = "Tracker hitch: " + (err.message || err);
    return;
  }

  const poseLm = poseRes?.landmarks?.[0] || null;
  state.poseLm = poseLm;
  const body = assessBody(poseLm, state.body, dt);
  state.body = body;

  const mpHands = classifyFrameHands(handRes);
  const hands = mergeHandSources(mpHands, poseLm, body.shoulderWidth);
  state.left = hands.left;
  state.right = hands.right;

  const calib = state.calib.update(ts, body);
  drawOverlay(body, hands, calib);
  renderCalib(calib);
  if (calib.green && calib.ready) mark("calib", "pass", 1, "overlay hid after a steady pose");

  const vs = videoSnapshot(ts);
  const lock = state.lock.update(ts, vs);
  const bothFists = hands.left?.pose === "fist" && hands.right?.pose === "fist";
  const bothOpen = hands.left?.pose === "open" && hands.right?.pose === "open";
  const synced = bothPoseSynced(hands, ts);
  const near = nearBeat(ts, state.video.beats);

  const beforeEnabled = state.toggle.enabled;
  const tog = state.toggle.update(ts, {
    bothFists,
    bothOpen,
    handsSynced: synced,
    handsInBand: body.handsInBand,
    bodyStill: body.bodyStill,
    exerciseMotion: body.exerciseMotion,
    nearBeat: near,
    lock,
  });
  handleToggleEvents(tog.events, ts, lock, near);
  if (!beforeEnabled && state.toggle.enabled) {
    mark("on", "pass", 0.9, "double fist-open");
    router.systemOn = true;
    state.control.setEnabled({ systemOn: true });
    await router.route("system-on", { t: ts });
  }
  if (beforeEnabled && !state.toggle.enabled) {
    mark("off", "pass", 0.9, "single fist-open / panic");
    state.control.setEnabled({ systemOn: false });
    await router.panic(ts);
  }
  setSysBadge();

  updateLiveTags(hands, body, lock);
  if (state.distSample) tickDistance(ts, hands);
  tickGuide(ts, dt, hands, body);
  tickRecorder(ts, hands, body);

  const mappingOn = state.toggle.enabled || state.testMode;
  if (mappingOn) {
    if (state.testMode && !router.systemOn) router.systemOn = true;
    await runMappings(ts, hands, body);
  } else {
    $("cursor").hidden = true;
    state.pointSince = null;
    state.dragging = false;
    state.hoverOn = false;
    state.smoother.reset();
  }
  updateDebug(hands, body, lock);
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

async function runMappings(t, hands, body) {
  // Belt and suspenders: never route while the system is OFF.
  // Test mode is a manual checkbox only — posture / re-acquire cannot enable this.
  if (!state.control.enabled) return;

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
  const spread = detectArmSpread(body);
  const detected = detectChannels({ pointing, onePalm, punch: punch.punch, spread });
  const observed = pickObserved(detected, state.control.arbiter.active);
  const cursorHand = pointing || (observed === "point" || state.control.arbiter.active === "point" ? (hands.left || hands.right) : null);
  const pick = observed === "point" || state.control.arbiter.active === "point" ? pickCursorPoint(cursorHand, body) : null;
  const gain = pick ? distanceGain(pick.palmSize) : 1;
  const hoverHeld = state.pointSince != null && t - state.pointSince >= CONFIG.pointHoldMs;
  const last = state.lastPoint;
  // Movement is decided after the cursor updates; first pass hoverHeld only.

  const result = state.control.step(t, { observed, pick, gain, hoverHeld: false, hoverMoved: false });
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
        await router.route("left-click", { t, x: state.cursor.x, y: state.cursor.y, ...localParams(state.cursor) });
        mark("palm", "pass", onePalm?.confidence || 0.6, "open palm");
        maybeHit("left");
      }
    } else if (act.type === "right-click") {
      if (t - state.lastPunchAt > 500) {
        state.lastPunchAt = t;
        await router.route("right-click", { t, confidence: punch.confidence });
        mark("punch", "pass", punch.confidence, "punch detected");
        maybeHit("right");
      }
    } else if (act.type === "scroll") {
      if (t - state.lastScrollAt > 80) {
        state.lastScrollAt = t;
        await router.route("scroll", { t, delta: spread.scrollDelta, confidence: spread.confidence });
        mark("scroll", "pass", spread.confidence, "vertical arm spread");
      }
    } else if (act.type === "zoom") {
      if (t - state.lastZoomAt > 80) {
        state.lastZoomAt = t;
        const prev = state.lastZoomSpan ?? spread.span;
        const delta = spread.span - prev;
        state.lastZoomSpan = spread.span;
        await router.route("zoom", { t, delta, factor: 1 + delta * 0.15, span: spread.span, confidence: spread.confidence });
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
  // Point + palm on the Pause button (or Click target) using the last cursor.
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
  if (calib.visible) {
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
  control: new ControlSession(),
  cursorSource: null,
  cursorGain: 1,
    preview: "preview-f912b5d0",
    version: "v2-preview",
    at: new Date().toISOString(),
    userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "",
    camera: { facing: state.facing, running: !!state.stream },
    gesturesEnabled: state.toggle.enabled || state.testMode,
    testMode: state.testMode,
    profile: { id: state.profile.id, name: state.profile.name, role: state.profile.role, calibrated: state.profile.calibrated, customGestures: (state.profile.customGestures || []).map((g) => ({ id: g.id, name: g.name, action: g.action })) },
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
    ul.innerHTML = "<li class='tiny'>No sets saved on this phone yet.</li>";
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
  return state.toggle.enabled || state.testMode;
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
}

/* ---------- guided Beans mapping ---------- */

function tickGuide(t, dt, hands, body) {
  const g = state.guide;
  if (g.phase === "idle" || g.phase === "complete") return;
  if (hands?.left?.wrist || hands?.right?.wrist) {
    const fist = fistsForPunch(hands);
    if (fist?.wrist) {
      state.punchHist.push({ t, fist: true, wrist: fist.wrist, palmSize: fist.palmSize || 0 });
      if (state.punchHist.length > 20) state.punchHist.shift();
    }
  }
  const sample = guideSample(hands, body, state.punchHist, t);
  const snap = g.update(t, sample, dt);
  if (snap.justGotIt) celebrateGotIt();
  state.guideSnap = snap;
  renderGuide(snap);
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

function renderGuide(snap) {
  if (!snap) return;
  const ring = $("guide-ring");
  const label = $("guide-ring-label");
  const title = $("guide-title");
  const got = $("guide-got");
  const hint = $("guide-hint");
  const stage = $("guide-stage");
  const skip = $("btn-guide-skip");
  const start = $("btn-guide-start");
  const pct = Math.round((snap.progress || 0) * 100);
  if (ring) ring.style.strokeDashoffset = String(100 - pct);
  if (label) label.textContent = pct + "%";
  stage.classList.toggle("gotit", snap.phase === "gotit");
  got.hidden = snap.phase !== "gotit";
  skip.disabled = snap.phase === "idle" || snap.phase === "complete";
  if (snap.phase === "idle") {
    title.textContent = "Ready when you are";
    hint.textContent = "";
    start.textContent = "Start mapping";
    drawGuideArt(null);
    return;
  }
  if (snap.phase === "complete") {
    title.textContent = "Mapping complete";
    hint.textContent = "Beans’ default poses are saved on this phone.";
    start.textContent = "Map again";
    $("guide-summary").hidden = false;
    const sum = summariseGuide(snap.results);
    state.profile.calibrated = sum.ok > 0;
    state.profile.calibration = sum;
    $("guide-summary").innerHTML = snap.results.map((r) => `<li class="${r.ok ? "ok" : ""}">${esc(r.title)} — ${r.ok ? "Got it" : (r.skipped ? "Skipped" : "Not captured")}</li>`).join("");
    drawGuideArt(null);
    return;
  }
  const step = snap.step;
  start.textContent = "Restart";
  $("guide-summary").hidden = true;
  if (snap.phase === "relax") {
    title.textContent = "Relax";
    hint.textContent = "Next pose starts in a moment.";
  } else if (snap.phase === "gotit") {
    title.textContent = step?.title || "Got it";
    hint.textContent = "";
  } else if (snap.phase === "hint") {
    title.textContent = step?.title || "";
    hint.textContent = "Can’t see that pose yet — move a little closer, or find better light. You don’t need to hold longer.";
  } else {
    title.textContent = step?.title || "";
    hint.textContent = step?.hint || "";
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
    li.innerHTML = `<div><div class="name">${esc(g.name)}</div><div class="meta">${esc(g.action)} · ${(g.takes || []).length} takes</div></div>`;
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

const PROFILE_KEY = "b34n5.gestureTest.beansProfile.v1";
function persistProfile() {
  saveJson(PROFILE_KEY, {
    customGestures: state.profile.customGestures,
    calibrated: state.profile.calibrated,
    calibration: state.profile.calibration,
    targetSelection: router.selectedIds(),
  });
}
function restoreProfile() {
  const saved = loadJson(PROFILE_KEY, null);
  if (!saved) return;
  if (Array.isArray(saved.customGestures)) state.profile.customGestures = saved.customGestures;
  if (saved.calibrated) state.profile.calibrated = true;
  if (saved.calibration) state.profile.calibration = saved.calibration;
  if (Array.isArray(saved.targetSelection)) router.applySelection(saved.targetSelection);
}

function wire() {
  restoreTargets();
  restoreProfile();
  renderTargets();
  renderGuide(state.guide.snapshot(0));
  renderMineList();
  drawGuideArt(null);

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
    $("export-status").textContent = `Saved mapping set “${name}” on this phone.`;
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
    $("export-status").textContent = "Saved on this phone (localStorage only).";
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
    state.control.setEnabled({ testMode: state.testMode, systemOn: state.toggle.enabled });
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
    const rec = state.recorder;
    rec.name = $("mine-name").value.trim() || rec.name;
    rec.action = $("mine-action").value;
    const g = rec.toGesture();
    state.profile.customGestures.unshift(g);
    persistProfile();
    renderMineList();
    $("mine-status").textContent = `Saved “${g.name}” to the Beans profile.`;
  });
  $("btn-mine-reset").addEventListener("click", () => {
    state.recorder.resetTakes();
    $("btn-mine-save").disabled = true;
    $("btn-mine-try").disabled = true;
    $("mine-score-wrap").hidden = true;
    $("mine-status").textContent = "No takes yet — record 3.";
  });
  $("btn-mine-export").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify({ tool: "MC² by B34N5", profile: "Beans", gestures: state.profile.customGestures }, null, 2)], { type: "application/json" });
    downloadBlob(blob, "mc2-beans-gestures.json");
  });
  $("mine-import").addEventListener("change", async (ev) => {
    const file = ev.target.files && ev.target.files[0];
    ev.target.value = "";
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const list = data.gestures || data.customGestures || [];
      for (const g of list) {
        if (g && g.name && g.takes) state.profile.customGestures.unshift(g);
      }
      persistProfile();
      renderMineList();
      $("mine-status").textContent = `Imported ${list.length} gesture(s).`;
    } catch (err) {
      $("mine-status").textContent = "Import failed: " + (err.message || err);
    }
  });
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

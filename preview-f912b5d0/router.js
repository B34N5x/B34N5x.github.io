/* MC² by B34N5 — target adapters + action router for the DUM-E=MC² device. © B34N5 2026 */

import { ACTIONS } from "./gestures.js";

export const STORAGE_KEYS = {
  targets: "b34n5.gestureTest.targets.v1",
  mappingSets: "b34n5.gestureTest.mappingSets.v1",
  results: "b34n5.gestureTest.results.v1",
};

/**
 * Target adapter interface:
 *   { id, name, kind, supportedActions[], connect(), disconnect(), send(action, params), status() }
 * kind: 'builtin' | 'needs-approval'
 * status(): 'disconnected' | 'connected' | 'needs-approval' | 'error'
 */

export function createAdapterScaffold(partial) {
  const a = {
    id: partial.id,
    name: partial.name,
    kind: partial.kind || "builtin",
    supportedActions: [...(partial.supportedActions || [])],
    actionMap: { ...(partial.actionMap || {}) },
    _status: partial.kind === "needs-approval" ? "needs-approval" : "disconnected",
    _error: null,
    connect: partial.connect,
    disconnect: partial.disconnect,
    send: partial.send,
    status() {
      return this._status;
    },
    ...partial.extra,
  };
  if (!a.connect) {
    a.connect = async function connect() {
      if (this.kind === "needs-approval") {
        this._status = "needs-approval";
        return { ok: false, reason: "needs-approval" };
      }
      this._status = "connected";
      return { ok: true };
    };
  }
  if (!a.disconnect) {
    a.disconnect = async function disconnect() {
      if (this.kind === "needs-approval") {
        this._status = "needs-approval";
        return;
      }
      this._status = "disconnected";
    };
  }
  return a;
}

export function createDummyTarget(hooks = {}) {
  const state = {
    cursor: { x: 0.5, y: 0.5 },
    hovering: false,
    dragging: false,
    zoom: 1,
    scroll: 0,
    lastClick: null,
    lastRightClick: null,
    flashes: [],
  };
  return createAdapterScaffold({
    id: "dummy",
    name: "DUM-E=MC² (on-page test screen)",
    kind: "builtin",
    supportedActions: [
      "cursor-move", "hover", "drag-start", "drag-move", "drag-end",
      "left-click", "right-click", "scroll", "zoom",
      "system-on", "system-off", "panic-off", "key-combo",
    ],
    extra: { state, hooks },
    async connect() {
      this._status = "connected";
      hooks.onStatus?.(this);
      return { ok: true };
    },
    async disconnect() {
      this._status = "disconnected";
      hooks.onStatus?.(this);
    },
    async send(action, params = {}) {
      if (this._status !== "connected") return { ok: false, reason: "disconnected" };
      const s = state;
      switch (action) {
        case "cursor-move":
          if (typeof params.x === "number") s.cursor.x = clamp01(params.x);
          if (typeof params.y === "number") s.cursor.y = clamp01(params.y);
          break;
        case "hover":
          s.hovering = params.active !== false;
          break;
        case "drag-start":
          s.dragging = true;
          break;
        case "drag-move":
          s.dragging = true;
          if (typeof params.x === "number") s.cursor.x = clamp01(params.x);
          if (typeof params.y === "number") s.cursor.y = clamp01(params.y);
          break;
        case "drag-end":
          s.dragging = false;
          break;
        case "left-click":
          s.lastClick = { t: params.t || Date.now(), x: s.cursor.x, y: s.cursor.y };
          s.flashes.push({ kind: "left", t: s.lastClick.t, x: s.cursor.x, y: s.cursor.y });
          break;
        case "right-click":
          s.lastRightClick = { t: params.t || Date.now(), x: s.cursor.x, y: s.cursor.y };
          s.flashes.push({ kind: "right", t: s.lastRightClick.t, x: s.cursor.x, y: s.cursor.y });
          break;
        case "scroll":
          s.scroll = clamp(s.scroll + (params.delta || 0), -2000, 2000);
          break;
        case "zoom":
          s.zoom = clamp(s.zoom * (typeof params.factor === "number" ? params.factor : 1 + (params.delta || 0) * 0.08), 0.5, 3);
          break;
        case "system-on":
        case "system-off":
        case "panic-off":
          if (action !== "system-on") {
            s.hovering = false;
            s.dragging = false;
          }
          break;
        case "key-combo": {
          const keys = Array.isArray(params.keys) ? params.keys : [];
          const label = keys.join("+") || "key-combo";
          s.lastCommand = {
            t: params.t || Date.now(),
            action: "key-combo",
            type: "command",
            keys,
            label,
            delivered: false,
            reason: params.reason || "A browser cannot press OS keys. This pass only logs a command event. A future PC/Pi receiver is deferred.",
            blocked: params.blocked || null,
          };
          s.flashes.push({ kind: "command", t: s.lastCommand.t, label });
          break;
        }
        default:
          return { ok: false, reason: "not-supported", action };
      }
      hooks.onAction?.(action, params, s);
      return { ok: true, state: s };
    },
  });
}

export function createSmartHomeTarget(hooks = {}) {
  const devices = [
    { id: "light-1", name: "Hall light", kind: "light", on: false, level: 80 },
    { id: "light-2", name: "Desk lamp", kind: "light", on: true, level: 60 },
    { id: "light-3", name: "Shelf glow", kind: "light", on: false, level: 40 },
    { id: "fan-1", name: "Ceiling fan", kind: "fan", on: false, level: 30 },
  ];
  const state = { devices, selectedId: "light-1" };
  const actionMap = {
    "left-click": "toggle-selected",
    "right-click": "select-next",
    scroll: "adjust-level",
    zoom: "not-supported",
    "cursor-move": "select-by-point",
    hover: "highlight",
  };
  return createAdapterScaffold({
    id: "smarthome-sim",
    name: "Smart Home (simulated)",
    kind: "builtin",
    supportedActions: [
      "left-click", "right-click", "scroll", "cursor-move", "hover",
      "system-on", "system-off", "panic-off",
    ],
    actionMap,
    extra: { state, hooks, actionMap },
    async connect() {
      this._status = "connected";
      hooks.onStatus?.(this);
      return { ok: true };
    },
    async disconnect() {
      this._status = "disconnected";
      hooks.onStatus?.(this);
    },
    async send(action, params = {}) {
      if (this._status !== "connected") return { ok: false, reason: "disconnected" };
      const mapped = actionMap[action] || action;
      if (mapped === "not-supported" || !this.supportedActions.includes(action)) {
        hooks.onAction?.(action, params, state, "not-supported");
        return { ok: false, reason: "not-supported", action, mapped };
      }
      const selected = () => state.devices.find((d) => d.id === state.selectedId) || state.devices[0];
      switch (action) {
        case "cursor-move":
          if (typeof params.x === "number" && typeof params.y === "number") {
            const hit = hitDeviceTile(params.x, params.y, state.devices.length);
            if (hit) state.selectedId = state.devices[hit.index].id;
          }
          break;
        case "hover":
          break;
        case "left-click": {
          const d = selected();
          d.on = !d.on;
          break;
        }
        case "right-click": {
          const i = state.devices.findIndex((d) => d.id === state.selectedId);
          state.selectedId = state.devices[(i + 1) % state.devices.length].id;
          break;
        }
        case "scroll": {
          const d = selected();
          d.level = clamp(d.level - (params.delta || 0) * 8, 0, 100);
          if (d.level === 0) d.on = false;
          break;
        }
        case "system-on":
          break;
        case "system-off":
        case "panic-off":
          for (const d of state.devices) d.on = false;
          break;
        default:
          hooks.onAction?.(action, params, state, "not-supported");
          return { ok: false, reason: "not-supported", action };
      }
      hooks.onAction?.(action, params, state, "ok");
      return { ok: true, state, mapped };
    },
  });
}

/** Four tiles in a 2x2 grid over the smart-home panel (normalised 0–1 in that panel). */
export function hitDeviceTile(x, y, count = 4) {
  const cols = 2;
  const rows = Math.ceil(count / cols);
  const c = Math.min(cols - 1, Math.max(0, Math.floor(x * cols)));
  const r = Math.min(rows - 1, Math.max(0, Math.floor(y * rows)));
  const index = r * cols + c;
  if (index < 0 || index >= count) return null;
  return { index, col: c, row: r };
}

export function createDumeLogTarget(hooks = {}) {
  const state = { events: [] };
  return createAdapterScaffold({
    id: "dume-log",
    name: "DUM-E=MC² (log / export only)",
    kind: "builtin",
    supportedActions: [...ACTIONS],
    extra: { state, hooks },
    async connect() {
      this._status = "connected";
      hooks.onStatus?.(this);
      return { ok: true };
    },
    async disconnect() {
      this._status = "disconnected";
      hooks.onStatus?.(this);
    },
    async send(action, params = {}) {
      if (this._status !== "connected") return { ok: false, reason: "disconnected" };
      const ev = { t: params.t || Date.now(), action, params: sanitizeParams(params) };
      if (action === "key-combo") {
        ev.type = "command";
        ev.delivered = false;
        ev.keys = ev.params.keys || params.keys || [];
        ev.label = ev.params.label || ev.keys.join("+");
        ev.reason = ev.params.reason || "A browser cannot press OS keys. This pass only logs a command event. A future PC/Pi receiver is deferred.";
        ev.blocked = ev.params.blocked || null;
      }
      state.events.push(ev);
      if (state.events.length > 400) state.events.splice(0, state.events.length - 400);
      hooks.onAction?.(action, params, state);
      return { ok: true, logged: true };
    },
  });
}

export function createNeedsApprovalTarget(id, name) {
  return createAdapterScaffold({
    id,
    name,
    kind: "needs-approval",
    supportedActions: [],
    async connect() {
      this._status = "needs-approval";
      return { ok: false, reason: "needs-approval" };
    },
    async disconnect() {
      this._status = "needs-approval";
    },
    async send() {
      return { ok: false, reason: "needs-approval" };
    },
  });
}

function sanitizeParams(params) {
  const out = {};
  for (const [k, v] of Object.entries(params || {})) {
    if (v == null || typeof v === "number" || typeof v === "string" || typeof v === "boolean") out[k] = v;
    else if (Array.isArray(v) && v.every((x) => typeof x === "string" || typeof x === "number")) out[k] = v.slice(0, 8);
  }
  return out;
}

function clamp01(n) {
  return Math.max(0, Math.min(1, n));
}
function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

export const STUB_TARGETS = [
  { id: "dume-device", name: "DUM-E=MC² device control" },
  { id: "tuya-live", name: "Tuya / live smart home" },
  { id: "samsung-tv", name: "Samsung TV" },
];

export function defaultTargetCatalog(hooks = {}) {
  return [
    createDummyTarget(hooks.dummy),
    createSmartHomeTarget(hooks.smarthome),
    createDumeLogTarget(hooks.dume),
    ...STUB_TARGETS.map((s) => createNeedsApprovalTarget(s.id, s.name)),
  ];
}

/**
 * Router fans each action out to every checked + connected target that supports it.
 * Unsupported actions are skipped and recorded as 'not-supported'.
 * When the gesture system is off, only system-on is forwarded (to flip local UI).
 * panic-off / system-off always fan out and then stop further routing until on again.
 */
export class ActionRouter {
  constructor(targets = [], options = {}) {
    this.targets = targets;
    this.activeIds = new Set(options.activeIds || ["dummy"]);
    this.systemOn = false;
    this.log = [];
    this.onLog = options.onLog || null;
  }

  list() {
    return this.targets.map((t) => ({
      id: t.id,
      name: t.name,
      kind: t.kind,
      status: t.status(),
      supportedActions: [...t.supportedActions],
      actionMap: t.actionMap ? { ...t.actionMap } : {},
      active: this.activeIds.has(t.id),
      selectable: t.kind !== "needs-approval",
    }));
  }

  isActive(id) {
    return this.activeIds.has(id);
  }

  setActive(id, on) {
    const t = this.targets.find((x) => x.id === id);
    if (!t || t.kind === "needs-approval") return false;
    if (on) this.activeIds.add(id);
    else this.activeIds.delete(id);
    return true;
  }

  selectedIds() {
    return [...this.activeIds];
  }

  applySelection(ids) {
    this.activeIds = new Set();
    for (const id of ids || []) this.setActive(id, true);
  }

  async connectActive() {
    const results = [];
    for (const t of this.targets) {
      if (!this.activeIds.has(t.id)) continue;
      const r = await t.connect();
      results.push({ id: t.id, ...r });
    }
    return results;
  }

  recipients() {
    return this.targets.filter((t) => this.activeIds.has(t.id) && t.status() === "connected");
  }

  async route(action, params = {}) {
    const tStamp = params.t || Date.now();
    const entries = [];

    if (action === "panic-off" || action === "system-off") {
      this.systemOn = false;
    } else if (action === "system-on") {
      this.systemOn = true;
    } else if (!this.systemOn) {
      const skipped = { t: tStamp, action, skipped: true, reason: "system-off", targets: [] };
      this._push(skipped);
      return skipped;
    }

    const recips = this.recipients();
    if (!recips.length) {
      const empty = { t: tStamp, action, skipped: true, reason: "no-active-targets", targets: [] };
      this._push(empty);
      return empty;
    }

    for (const t of recips) {
      if (!t.supportedActions.includes(action)) {
        const e = { id: t.id, name: t.name, ok: false, reason: "not-supported", action };
        entries.push(e);
        continue;
      }
      try {
        const r = await t.send(action, params);
        entries.push({ id: t.id, name: t.name, ok: r?.ok !== false, reason: r?.reason || null, mapped: r?.mapped || null, action });
      } catch (err) {
        entries.push({ id: t.id, name: t.name, ok: false, reason: String(err?.message || err), action });
      }
    }

    const result = { t: tStamp, action, skipped: false, targets: entries };
    this._push(result);
    return result;
  }

  async panic(t = Date.now()) {
    const r = await this.route("panic-off", { t });
    this.systemOn = false;
    return r;
  }

  _push(entry) {
    this.log.push(entry);
    if (this.log.length > 500) this.log.splice(0, this.log.length - 500);
    this.onLog?.(entry);
  }

  exportSelection() {
    return {
      activeIds: this.selectedIds(),
      systemOn: this.systemOn,
      targets: this.list(),
    };
  }
}

export function loadJson(key, fallback) {
  try {
    if (typeof localStorage === "undefined") return fallback;
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function saveJson(key, value) {
  try {
    if (typeof localStorage === "undefined") return false;
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function createMappingSet(name, router, extra = {}) {
  return {
    id: extra.id || `map-${Date.now().toString(36)}`,
    name: name || "Untitled set",
    createdAt: extra.createdAt || new Date().toISOString(),
    activeIds: router.selectedIds(),
    actionMaps: Object.fromEntries(
      router.targets
        .filter((t) => t.kind === "builtin")
        .map((t) => [t.id, t.actionMap ? { ...t.actionMap } : {}])
    ),
    notes: extra.notes || "",
  };
}

export function listMappingSets() {
  const data = loadJson(STORAGE_KEYS.mappingSets, { sets: [] });
  return Array.isArray(data.sets) ? data.sets : [];
}

export function saveMappingSet(set) {
  const sets = listMappingSets().filter((s) => s.id !== set.id);
  sets.unshift(set);
  saveJson(STORAGE_KEYS.mappingSets, { sets: sets.slice(0, 20) });
  return set;
}

export function deleteMappingSet(id) {
  const sets = listMappingSets().filter((s) => s.id !== id);
  saveJson(STORAGE_KEYS.mappingSets, { sets });
}

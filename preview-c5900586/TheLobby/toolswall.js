// © B34N5 2026. All rights reserved.
// Glowing tools wall on the south exterior of Petal & Pixel.
// Read-only tools. No keys, no signing.

const TOOLS = [
  { id: 'batch', title: 'BatchChecker', sub: 'Dest tags · tes/tec', col: '#22f0ff', url: '/checker/batch/', frame: true, hint: 'E: open BatchChecker' },
  { id: 'balance', title: 'Balance Checker', sub: 'Public address', col: '#7affb0', url: '/checker/', frame: true, hint: 'E: open Balance Checker' },
  { id: 'tracer', title: 'Tracer', sub: 'Live payments', col: '#ff3df0', url: '/tracer/', frame: false, hint: 'E: open Tracer (new tab)' }
];

// South exterior of Petal & Pixel (LOTS.florist z0 = -5.5, x0 = 22). Panels face -Z.
const WALL_Z = -5.58;
const XS = [26.65, 24.9, 23.15];
const STAND = { x: 24.9, z: -11.6, yaw: Math.PI };

function ctex(THREE, w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

function screenTex(THREE, title, sub, col) {
  return ctex(THREE, 512, 384, (q, w, h) => {
    q.fillStyle = '#05030f'; q.fillRect(0, 0, w, h);
    q.strokeStyle = col; q.lineWidth = 8; q.shadowColor = col; q.shadowBlur = 22; q.strokeRect(16, 16, w - 32, h - 32); q.shadowBlur = 0;
    q.fillStyle = col; q.font = '700 48px system-ui,sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle';
    q.fillText(title, w / 2, 130);
    q.fillStyle = '#fff'; q.font = '600 28px system-ui,sans-serif'; q.fillText(sub, w / 2, 190);
    q.fillStyle = col; q.font = '700 32px monospace'; q.fillText('PRESS E', w / 2, 260);
    q.fillStyle = 'rgba(255,255,255,0.07)'; for (let y = 0; y < h; y += 4) q.fillRect(0, y, w, 2);
  });
}

function headerTex(THREE) {
  return ctex(THREE, 1024, 160, (q, w, h) => {
    q.fillStyle = 'rgba(8,4,16,0.92)'; q.beginPath(); q.roundRect(8, 8, w - 16, h - 16, 18); q.fill();
    q.strokeStyle = '#22f0ff'; q.lineWidth = 6; q.shadowColor = '#22f0ff'; q.shadowBlur = 24; q.stroke(); q.shadowBlur = 0;
    q.textAlign = 'center'; q.textBaseline = 'middle';
    q.fillStyle = '#fff'; q.font = '800 72px system-ui,sans-serif'; q.fillText('TOOLS', w / 2, 62);
    q.fillStyle = '#7ff8ff'; q.font = '600 28px system-ui,sans-serif'; q.fillText('READ-ONLY  ·  Built for the community  ·  © B34N5 2026', w / 2, 118);
  });
}

function buildWall(scene, THREE, FLOOR) {
  const group = new THREE.Group(); group.name = 'toolswall';
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 0.85),
    new THREE.MeshBasicMaterial({ map: headerTex(THREE), transparent: true, toneMapped: false })
  );
  sign.position.set(24.9, FLOOR + 3.15, WALL_Z);
  sign.rotation.y = Math.PI;
  group.add(sign);

  const spots = [];
  TOOLS.forEach((tool, i) => {
    const x = XS[i];
    const g = new THREE.Group(); g.position.set(x, FLOOR, WALL_Z); g.rotation.y = Math.PI;
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(1.72, 1.28, 0.1),
      new THREE.MeshStandardMaterial({ color: 0x141022, metalness: 0.45, roughness: 0.35 })
    );
    frame.position.y = 1.7; g.add(frame);
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(1.78, 1.34, 0.04),
      new THREE.MeshBasicMaterial({ color: tool.col, toneMapped: false })
    );
    trim.position.set(0, 1.7, -0.04); g.add(trim);
    const scr = new THREE.Mesh(
      new THREE.PlaneGeometry(1.58, 1.12),
      new THREE.MeshBasicMaterial({ map: screenTex(THREE, tool.title, tool.sub, tool.col), toneMapped: false })
    );
    scr.position.set(0, 1.7, 0.06); scr.userData.tool = tool; g.add(scr);
    const light = new THREE.PointLight(new THREE.Color(tool.col), 3.2, 6, 2);
    light.position.set(0, 1.8, 0.8); g.add(light);
    group.add(g);
    spots.push({ tool, x, z: WALL_Z, mesh: scr });
  });

  scene.add(group);
  return { group, spots };
}

function ensureOverlay() {
  let ov = document.getElementById('toolov');
  if (ov) return ov;
  ov = document.createElement('div');
  ov.id = 'toolov';
  ov.innerHTML = '<div class="toolov-bar"><button type="button" class="toolov-x" aria-label="Back to The Lobby">← Lobby</button><h2 id="toolov-title"></h2><p class="toolov-note">Read-only. No keys, no signing.</p><a class="toolov-tab" id="toolov-tab" target="_blank" rel="noopener noreferrer">Open in new tab</a></div><iframe id="toolov-frame" title="B34N5 tool"></iframe><div class="toolov-alt" hidden><p id="toolov-alt-msg"></p><a class="toolov-tab" id="toolov-alt-tab" target="_blank" rel="noopener noreferrer">Open in a new tab</a></div><p class="toolov-foot">© B34N5 2026. All rights reserved. Built for the community.</p>';
  document.body.append(ov);
  ov.querySelector('.toolov-x').addEventListener('click', e => { e.preventDefault(); closeTool(); });
  return ov;
}

let current = null;

function closeTool() {
  const ov = document.getElementById('toolov');
  if (!ov) return;
  ov.classList.remove('on');
  document.body.classList.remove('toolov-on');
  const fr = ov.querySelector('#toolov-frame');
  if (fr) fr.src = 'about:blank';
  current = null;
}

function openTool(tool) {
  if (!tool) return;
  current = tool;
  if (document.pointerLockElement) document.exitPointerLock();
  const ov = ensureOverlay();
  ov.querySelector('#toolov-title').textContent = tool.title;
  const tab = ov.querySelector('#toolov-tab');
  const alt = ov.querySelector('.toolov-alt');
  const frame = ov.querySelector('#toolov-frame');
  const altTab = ov.querySelector('#toolov-alt-tab');
  tab.href = tool.url; altTab.href = tool.url;
  if (tool.frame) {
    alt.hidden = true; frame.hidden = false; tab.hidden = false;
    frame.src = 'about:blank';
  } else {
    frame.hidden = true; frame.src = 'about:blank'; alt.hidden = false; tab.hidden = true;
    ov.querySelector('#toolov-alt-msg').textContent = 'Tracer cannot be shown inside The Lobby because that page blocks framing. It opens in a new tab instead.';
    try { window.open(tool.url, '_blank', 'noopener,noreferrer'); } catch (_) { /* popup blocked — use the button */ }
  }
  ov.classList.add('on');
  document.body.classList.add('toolov-on');
  // Load the framed tool after the overlay is visible so its enter animation is not left at opacity 0.
  if (tool.frame) requestAnimationFrame(() => requestAnimationFrame(() => { frame.src = tool.url; }));
}

function nearest(pos) {
  if (!pos || (pos.y || 0) >= 2.4) return null;
  let best = null, bestD = 1.7;
  for (const s of nearest.spots || []) {
    const d = Math.hypot(pos.x - s.x, pos.z - s.z);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best;
}

function setChip(text) {
  const chip = document.getElementById('pchip');
  if (!chip) return;
  if (!text) return;
  const m = /^([A-Z]):\s*(\S+)/.exec(text);
  const key = m ? m[1] : '';
  const word = m ? m[2] : text.split(/[:·]/)[0].trim();
  const sp = document.createElement('span');
  sp.textContent = word.charAt(0).toUpperCase() + word.slice(1);
  const kb = key ? Object.assign(document.createElement('kbd'), { textContent: key }) : null;
  chip.replaceChildren(...(kb ? [kb, sp] : [sp]));
  chip.title = text;
  chip.classList.add('on');
}

function start() {
  const L = window.__lobby;
  if (!L || !L.scene || !L.THREE || !L.pos) return false;
  if (start.done) return true;
  start.done = true;
  const FLOOR = L.FLOOR != null ? L.FLOOR : 0.35;
  const built = buildWall(L.scene, L.THREE, FLOOR);
  nearest.spots = built.spots;

  addEventListener('keydown', e => {
    if (e.code === 'Escape' && current) {
      closeTool(); e.preventDefault(); e.stopImmediatePropagation(); return;
    }
    if (e.code === 'KeyE' && !current) {
      const hit = nearest(L.pos);
      if (hit) { e.preventDefault(); e.stopImmediatePropagation(); openTool(hit.tool); }
    }
  }, true);

  (function tick() {
    requestAnimationFrame(tick);
    if (current) return;
    const hit = nearest(L.pos);
    if (hit) setChip(hit.tool.hint);
  })();

  const qs = new URLSearchParams(location.search);
  if (qs.get('goto') === 'toolswall') L.pos.set(STAND.x, FLOOR, STAND.z);
  if (qs.get('opentool')) {
    const t = TOOLS.find(x => x.id === qs.get('opentool'));
    if (t) setTimeout(() => openTool(t), 400);
  }

  window.__toolswall = {
    tools: TOOLS, stand: STAND, open: openTool, close: closeTool,
    go() { L.pos.set(STAND.x, FLOOR, STAND.z); }
  };
  return true;
}

(function boot() { if (!start()) requestAnimationFrame(boot); })();

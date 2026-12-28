// © B34N5 2026. All rights reserved.
// The Portal: west outbound directory for XRPL wallets and DEXs, plus the Lobby 2.0 Coming Soon gate.
// No wallet connect, no signing, no keys, no iframes, no third-party logos.

const NOTICE = 'General information only — not financial advice or an endorsement. All names are trademarks of their respective owners. Independent directory — not affiliated with or endorsed by any listed project. Always verify URLs and never share your seed phrase.';

const SECTIONS = [
  {
    id: 'wallets',
    title: 'XRPL Wallets',
    col: '#22f0ff',
    items: [
      { id: 'bifrost', title: 'Bifrost Wallet', url: 'https://bifrostwallet.com' },
      { id: 'crossmark', title: 'Crossmark', url: 'https://crossmark.io' },
      { id: 'gemwallet', title: 'GemWallet', url: 'https://gemwallet.app' },
      { id: 'joey', title: 'Joey Wallet', url: 'https://joeywallet.xyz' },
      { id: 'xaman', title: 'Xaman', url: 'https://xaman.app' }
    ]
  },
  {
    id: 'dexs',
    title: 'XRPL DEXs',
    col: '#ff3df0',
    items: [
      { id: 'firstledger', title: 'First Ledger', url: 'https://firstledger.net' },
      { id: 'magnetic', title: 'Magnetic X', url: 'https://xmagnetic.org' },
      { id: 'sologenic', title: 'Sologenic DEX', url: 'https://sologenic.org' },
      { id: 'xpmarket', title: 'XPMarket', url: 'https://xpmarket.com' },
      { id: 'xrplto', title: 'XRPL.to', url: 'https://xrpl.to' }
    ]
  }
];

const ZONE = { x: -25.6, z: -12.2 };
const GATE = { x: -29.4, z: -12.2 };
const STAND = { x: -17.6, z: -12.2, yaw: Math.PI / 2 };

function reduce() {
  return typeof window.__reduceMotion === 'function' ? window.__reduceMotion() : matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function domainOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; }
}

function ctex(THREE, w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

function boardTex(THREE, title, sub, col) {
  return ctex(THREE, 640, 360, (q, w, h) => {
    q.fillStyle = '#070414'; q.fillRect(0, 0, w, h);
    q.strokeStyle = col; q.lineWidth = 10; q.shadowColor = col; q.shadowBlur = 18; q.strokeRect(16, 16, w - 32, h - 32); q.shadowBlur = 0;
    q.fillStyle = col; q.font = '800 42px system-ui,sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle';
    q.fillText(title, w / 2, 130);
    q.fillStyle = '#fff'; q.font = '600 26px system-ui,sans-serif'; q.fillText(sub, w / 2, 190);
    q.fillStyle = col; q.font = '700 24px monospace'; q.fillText('PRESS E', w / 2, 250);
  });
}

function gateTex(THREE) {
  return ctex(THREE, 1024, 256, (q, w, h) => {
    q.fillStyle = 'rgba(8,4,16,0.94)'; q.beginPath(); q.roundRect(10, 10, w - 20, h - 20, 22); q.fill();
    q.strokeStyle = '#ff3df0'; q.lineWidth = 8; q.shadowColor = '#ff3df0'; q.shadowBlur = 22; q.stroke(); q.shadowBlur = 0;
    q.textAlign = 'center'; q.textBaseline = 'middle';
    q.fillStyle = '#fff'; q.font = '800 64px system-ui,sans-serif'; q.fillText('THE LOBBY', w / 2, 96);
    q.fillStyle = '#ff9af7'; q.font = '700 40px system-ui,sans-serif'; q.fillText('2.0 DRAFT', w / 2, 168);
  });
}

function headerTex(THREE) {
  return ctex(THREE, 1024, 180, (q, w, h) => {
    q.fillStyle = 'rgba(8,4,16,0.92)'; q.beginPath(); q.roundRect(8, 8, w - 16, h - 16, 18); q.fill();
    q.strokeStyle = '#22f0ff'; q.lineWidth = 6; q.shadowColor = '#22f0ff'; q.shadowBlur = 20; q.stroke(); q.shadowBlur = 0;
    q.textAlign = 'center'; q.textBaseline = 'middle';
    q.fillStyle = '#fff'; q.font = '800 70px system-ui,sans-serif'; q.fillText('THE PORTAL', w / 2, 70);
    q.fillStyle = '#7ff8ff'; q.font = '600 28px system-ui,sans-serif'; q.fillText('Outbound directory  ·  © B34N5 2026', w / 2, 126);
  });
}

function swirlMat(THREE, col) {
  return new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uCol: { value: new THREE.Color(col) }, uStill: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform float uTime; uniform vec3 uCol; uniform float uStill; varying vec2 vUv;
      void main(){ vec2 p = vUv*2.0-1.0; float r = length(p); if(r>1.0) discard;
        float t = uTime * (1.0 - uStill);
        float a = atan(p.y,p.x); float s = sin(a*5.0 + r*12.0 - t*3.2)*0.5+0.5;
        vec3 c = uCol*(0.55+s*0.8) + vec3(1.0)*pow(s,4.0)*0.55;
        gl_FragColor = vec4(c, 0.82*smoothstep(1.0,0.82,r)); }`
  });
}

function ensureUi() {
  if (document.getElementById('portalov')) return;
  const ov = document.createElement('div'); ov.id = 'portalov';
  ov.innerHTML = '<div class="b portal-dir" role="dialog" aria-modal="true" aria-labelledby="portalov-title"><button class="x" type="button" aria-label="Close">✕</button><h2 id="portalov-title">The Portal</h2><p id="portalov-notice" class="portal-notice"></p><div id="portalov-sections"></div></div>';
  document.body.append(ov);
  const conf = document.createElement('div'); conf.id = 'portalconfirm';
  conf.innerHTML = '<div class="b" role="dialog" aria-modal="true" aria-labelledby="portalconfirm-title"><button class="x" type="button" aria-label="Close">✕</button><h2 id="portalconfirm-title">Leaving The Lobby</h2><p id="portalconfirm-body"></p><p class="portal-domain" id="portalconfirm-domain"></p><div class="acts"><a id="portalconfirm-go" href="#" target="_blank" rel="noopener noreferrer">Continue</a><button type="button" id="portalconfirm-stay">Stay in The Lobby</button></div></div>';
  document.body.append(conf);
  const gate = document.createElement('div'); gate.id = 'lobby2ov';
  gate.innerHTML = '<div class="b" role="dialog" aria-modal="true" aria-labelledby="lobby2-title"><button class="x" type="button" aria-label="Close">✕</button><h2 id="lobby2-title">The Lobby 2.0</h2><p>You are inside the Lobby 2.0 realistic visual draft. Avatar movement, Trait Builder, The Portal, and B34N5 tools stay available in this lounge.</p><div class="acts"><button type="button" id="lobby2-ok">Back to The Portal</button></div></div>';
  document.body.append(gate);
  const closeAll = () => {
    ov.classList.remove('on'); conf.classList.remove('on'); gate.classList.remove('on');
    document.body.classList.remove('portalov-on');
  };
  ov.querySelector('.x').onclick = closeAll;
  ov.addEventListener('click', e => { if (e.target === ov) closeAll(); });
  conf.querySelector('.x').onclick = () => { conf.classList.remove('on'); ov.classList.add('on'); };
  conf.querySelector('#portalconfirm-stay').onclick = () => { conf.classList.remove('on'); ov.classList.add('on'); };
  conf.addEventListener('click', e => { if (e.target === conf) { conf.classList.remove('on'); ov.classList.add('on'); } });
  conf.querySelector('#portalconfirm-go').addEventListener('click', () => {
    conf.classList.remove('on');
    ov.classList.remove('on');
    document.body.classList.remove('portalov-on');
  });
  gate.querySelector('.x').onclick = closeAll;
  gate.querySelector('#lobby2-ok').onclick = closeAll;
  gate.addEventListener('click', e => { if (e.target === gate) closeAll(); });
  addEventListener('keydown', e => {
    if (e.code !== 'Escape') return;
    if (conf.classList.contains('on') || ov.classList.contains('on') || gate.classList.contains('on')) { e.preventDefault(); closeAll(); }
  });
}

function renderDirectory(focusId) {
  const host = document.getElementById('portalov-sections');
  host.replaceChildren();
  document.getElementById('portalov-notice').textContent = NOTICE;
  SECTIONS.forEach(sec => {
    const block = document.createElement('section');
    block.className = 'portal-sec';
    block.id = 'portal-sec-' + sec.id;
    const h = document.createElement('h3');
    h.textContent = sec.title;
    const grid = document.createElement('div');
    grid.className = 'portal-grid';
    sec.items.slice().sort((a, b) => a.title.localeCompare(b.title)).forEach(item => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'portal-tile';
      b.dataset.id = item.id;
      const mark = document.createElement('span');
      mark.className = 'portal-mark';
      mark.setAttribute('aria-hidden', 'true');
      mark.textContent = item.title.slice(0, 1);
      const name = document.createElement('span');
      name.className = 'portal-name';
      name.textContent = item.title;
      const dom = document.createElement('span');
      dom.className = 'portal-host';
      dom.textContent = domainOf(item.url);
      b.append(mark, name, dom);
      b.addEventListener('click', () => openConfirm(item));
      grid.append(b);
    });
    block.append(h, grid);
    host.append(block);
  });
  if (focusId) document.getElementById('portal-sec-' + focusId)?.scrollIntoView({ block: 'start' });
}

function openDirectory(focusId) {
  ensureUi();
  if (document.pointerLockElement) document.exitPointerLock();
  document.getElementById('overlay')?.classList.add('hidden');
  renderDirectory(focusId);
  document.getElementById('portalconfirm')?.classList.remove('on');
  const box = document.querySelector('#portalov .b');
  if (box) box.scrollTop = 0;
  document.getElementById('portalov').classList.add('on');
  document.body.classList.add('portalov-on');
}

function openConfirm(item) {
  ensureUi();
  const domain = domainOf(item.url);
  const conf = document.getElementById('portalconfirm');
  conf.querySelector('#portalconfirm-title').textContent = item.title;
  conf.querySelector('#portalconfirm-body').textContent = NOTICE;
  conf.querySelector('#portalconfirm-domain').textContent = domain;
  const go = conf.querySelector('#portalconfirm-go');
  go.href = item.url;
  go.target = '_blank';
  go.rel = 'noopener noreferrer';
  go.textContent = 'Continue to ' + domain;
  document.getElementById('portalov').classList.remove('on');
  conf.classList.add('on');
  document.body.classList.add('portalov-on');
}

function openGate() {
  ensureUi();
  if (document.pointerLockElement) document.exitPointerLock();
  document.getElementById('overlay')?.classList.add('hidden');
  document.getElementById('lobby2ov').classList.add('on');
  document.body.classList.add('portalov-on');
}

function build(scene, THREE, FLOOR, colliders) {
  const group = new THREE.Group(); group.name = 'theportal'; group.userData.lobby2keep = true;
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(5.4, 40),
    new THREE.MeshStandardMaterial({ color: 0x10182c, roughness: 0.42, metalness: 0.28, envMapIntensity: 0.55 })
  );
  floor.rotation.x = -Math.PI / 2; floor.position.set(ZONE.x, FLOOR + 0.02, ZONE.z); floor.receiveShadow = true; group.add(floor);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.07, 8, 64), new THREE.MeshBasicMaterial({ color: 0x22f0ff, toneMapped: false }));
  rim.rotation.x = Math.PI / 2; rim.position.set(ZONE.x, FLOOR + 0.05, ZONE.z); group.add(rim);

  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.82), new THREE.MeshBasicMaterial({ map: headerTex(THREE), transparent: true, toneMapped: false }));
  sign.position.set(ZONE.x + 3.15, FLOOR + 2.92, ZONE.z); sign.rotation.y = Math.PI / 2; group.add(sign);

  const tileGeo = new THREE.PlaneGeometry(2.15, 1.22);
  const frameGeo = new THREE.BoxGeometry(2.28, 1.34, 0.08);
  const spots = [];
  SECTIONS.forEach((sec, i) => {
    const x = ZONE.x + 2.55;
    const z = ZONE.z - 1.7 + i * 3.4;
    const g = new THREE.Group(); g.position.set(x, FLOOR, z); g.rotation.y = Math.PI / 2;
    const frame = new THREE.Mesh(frameGeo, new THREE.MeshStandardMaterial({ color: 0x141022, metalness: 0.5, roughness: 0.32 }));
    frame.position.y = 1.78; g.add(frame);
    const scr = new THREE.Mesh(tileGeo, new THREE.MeshBasicMaterial({ map: boardTex(THREE, sec.title.toUpperCase(), sec.items.length + ' outbound links', sec.col), toneMapped: false }));
    scr.position.set(0, 1.78, 0.05); g.add(scr);
    group.add(g);
    spots.push({ sec, x, z, mesh: g, baseY: FLOOR, ph: i * 0.7 });
  });

  const gate = new THREE.Group(); gate.position.set(GATE.x, FLOOR, GATE.z); gate.rotation.y = Math.PI / 2;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.12, 10, 48), new THREE.MeshBasicMaterial({ color: 0xff3df0, toneMapped: false }));
  ring.position.y = 2.15; gate.add(ring);
  const swirl = swirlMat(THREE, 0xff3df0);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.72, 40), swirl);
  disc.position.y = 2.15; gate.add(disc);
  const gateSign = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.1), new THREE.MeshBasicMaterial({ map: gateTex(THREE), transparent: true, toneMapped: false, side: THREE.DoubleSide }));
  gateSign.position.set(0, 4.55, 0); gate.add(gateSign);
  const glow = new THREE.PointLight(0xff3df0, 4.5, 10, 2); glow.position.set(0.4, 2.2, 0); gate.add(glow);
  group.add(gate);
  colliders.push({ x: GATE.x, z: GATE.z, r: 0.55 });

  const fill = new THREE.PointLight(0x66f0ff, 3.2, 14, 1.8); fill.position.set(ZONE.x, FLOOR + 3.2, ZONE.z); group.add(fill);
  scene.add(group);
  return { group, spots, swirl, gate };
}

function nearest(pos, spots) {
  if (!pos || (pos.y || 0) >= 2.6) return null;
  const gd = Math.hypot(pos.x - GATE.x, pos.z - GATE.z);
  if (gd < 2.3) return { kind: 'gate' };
  let best = null, bestD = 2.15;
  for (const s of spots) {
    const d = Math.hypot(pos.x - s.x, pos.z - s.z);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best ? { kind: 'board', spot: best } : null;
}

function setChip(text) {
  const chip = document.getElementById('pchip');
  if (!chip || !text) return;
  const m = /^([A-Z]):\s*(\S+)/.exec(text);
  const key = m ? m[1] : '';
  const word = m ? m[2] : text.split(/[:·]/)[0].trim();
  const sp = document.createElement('span');
  sp.textContent = word.charAt(0).toUpperCase() + word.slice(1);
  const kb = key ? Object.assign(document.createElement('kbd'), { textContent: key }) : null;
  chip.replaceChildren(...(kb ? [kb, sp] : [sp]));
  chip.title = text; chip.classList.add('on');
}

function start() {
  const L = window.__lobby;
  if (!L || !L.scene || !L.THREE || !L.pos) return false;
  if (start.done) return true;
  start.done = true;
  const FLOOR = L.FLOOR != null ? L.FLOOR : 0.35;
  const colliders = L.colliders || [];
  const built = build(L.scene, L.THREE, FLOOR, colliders);
  ensureUi();

  addEventListener('keydown', e => {
    if (e.code !== 'KeyE') return;
    if (document.getElementById('portalov')?.classList.contains('on') || document.getElementById('lobby2ov')?.classList.contains('on') || document.getElementById('portalconfirm')?.classList.contains('on')) return;
    const hit = nearest(L.pos, built.spots);
    if (!hit) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (hit.kind === 'gate') openGate();
    else openDirectory(hit.spot.sec.id);
  }, true);

  let t0 = performance.now();
  (function tick(now) {
    requestAnimationFrame(tick);
    const t = (now - t0) / 1000;
    const still = reduce() ? 1 : 0;
    built.swirl.uniforms.uTime.value = t;
    built.swirl.uniforms.uStill.value = still;
    if (!still) {
      built.spots.forEach(s => { s.mesh.position.y = s.baseY + Math.sin(t * 1.4 + s.ph) * 0.08; });
    } else {
      built.spots.forEach(s => { s.mesh.position.y = s.baseY; });
    }
    if (document.body.classList.contains('portalov-on') || document.body.classList.contains('toolov-on')) return;
    const hit = nearest(L.pos, built.spots);
    if (hit) setChip(hit.kind === 'gate' ? 'E: Lobby 2.0 — Coming Soon' : 'E: open ' + hit.spot.sec.title);
  })(t0);

  const qs = new URLSearchParams(location.search);
  if (qs.get('goto') === 'portal') L.pos.set(STAND.x, FLOOR, STAND.z);
  if (qs.get('goto') === 'lobby2' || qs.has('lobby2')) {
    L.pos.set(GATE.x + 2.4, FLOOR, GATE.z);
    setTimeout(openGate, 350);
  }
  if (qs.get('opentile') || qs.get('portaldir')) {
    setTimeout(() => openDirectory(qs.get('opentile') === 'dexs' ? 'dexs' : 'wallets'), 400);
  }

  window.__portal = {
    sections: SECTIONS, stand: STAND, gate: GATE, zone: ZONE, notice: NOTICE,
    open: openDirectory, openDirectory, openConfirm, openGate,
    go() { L.pos.set(STAND.x, FLOOR, STAND.z); }
  };
  return true;
}

(function boot() { if (!start()) requestAnimationFrame(boot); })();

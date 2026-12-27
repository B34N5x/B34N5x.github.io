// © B34N5 2026. All rights reserved.
// The Portal: west DeFi zone with floating read-only dapp tiles and a Lobby 2.0 Coming Soon gate.
// No wallet connect, no signing, no keys. Tiles open official on-site education pages only.

const TILES = [
  { id: 'escrow', title: 'ESCROW', sub: 'Hold until conditions', col: '#22f0ff', url: '/qu1pu/escrow/', hint: 'E: open Escrow guide' },
  { id: 'lending', title: 'LENDING', sub: 'Education only', col: '#7affb0', url: '/qu1pu/', hint: 'E: open Lending notes' },
  { id: 'vault', title: 'VAULT', sub: 'Family Vault tools', col: '#ffb35c', url: '/family-vault/', hint: 'E: open Family Vault' },
  { id: 'dex', title: 'DEX', sub: 'How the ledger trades', col: '#ff3df0', url: '/explainer/', hint: 'E: open XRPL Explainer' },
  { id: 'amm', title: 'AMM', sub: 'Pools, explained', col: '#7ff8ff', url: '/explainer/', hint: 'E: open AMM notes' },
  { id: 'pay', title: 'PAYMENTS', sub: 'Read-only checker', col: '#ffd23d', url: '/checker/', hint: 'E: open Balance Checker' }
];

const ZONE = { x: -25.6, z: -12.2 };
const GATE = { x: -29.4, z: -12.2 };
const STAND = { x: -17.6, z: -12.2, yaw: Math.PI / 2 };

function reduce() {
  return typeof window.__reduceMotion === 'function' ? window.__reduceMotion() : matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function ctex(THREE, w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

function tileTex(THREE, title, sub, col) {
  return ctex(THREE, 512, 320, (q, w, h) => {
    q.fillStyle = '#070414'; q.fillRect(0, 0, w, h);
    q.strokeStyle = col; q.lineWidth = 10; q.shadowColor = col; q.shadowBlur = 18; q.strokeRect(16, 16, w - 32, h - 32); q.shadowBlur = 0;
    q.fillStyle = col; q.font = '800 52px system-ui,sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle';
    q.fillText(title, w / 2, 118);
    q.fillStyle = '#fff'; q.font = '600 28px system-ui,sans-serif'; q.fillText(sub, w / 2, 178);
    q.fillStyle = col; q.font = '700 26px monospace'; q.fillText('PRESS E', w / 2, 236);
  });
}

function gateTex(THREE) {
  return ctex(THREE, 1024, 256, (q, w, h) => {
    q.fillStyle = 'rgba(8,4,16,0.94)'; q.beginPath(); q.roundRect(10, 10, w - 20, h - 20, 22); q.fill();
    q.strokeStyle = '#ff3df0'; q.lineWidth = 8; q.shadowColor = '#ff3df0'; q.shadowBlur = 22; q.stroke(); q.shadowBlur = 0;
    q.textAlign = 'center'; q.textBaseline = 'middle';
    q.fillStyle = '#fff'; q.font = '800 64px system-ui,sans-serif'; q.fillText('LOBBY 2.0', w / 2, 96);
    q.fillStyle = '#ff9af7'; q.font = '700 40px system-ui,sans-serif'; q.fillText('COMING SOON', w / 2, 168);
  });
}

function headerTex(THREE) {
  return ctex(THREE, 1024, 180, (q, w, h) => {
    q.fillStyle = 'rgba(8,4,16,0.92)'; q.beginPath(); q.roundRect(8, 8, w - 16, h - 16, 18); q.fill();
    q.strokeStyle = '#22f0ff'; q.lineWidth = 6; q.shadowColor = '#22f0ff'; q.shadowBlur = 20; q.stroke(); q.shadowBlur = 0;
    q.textAlign = 'center'; q.textBaseline = 'middle';
    q.fillStyle = '#fff'; q.font = '800 70px system-ui,sans-serif'; q.fillText('THE PORTAL', w / 2, 70);
    q.fillStyle = '#7ff8ff'; q.font = '600 28px system-ui,sans-serif'; q.fillText('DeFi zone  ·  read-only  ·  © B34N5 2026', w / 2, 126);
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
  ov.innerHTML = '<div class="b" role="dialog" aria-modal="true" aria-labelledby="portalov-title"><button class="x" type="button" aria-label="Close">✕</button><h2 id="portalov-title"></h2><p id="portalov-body"></p><div class="acts"><a id="portalov-go" href="#" >Open page</a><button type="button" id="portalov-stay">Stay in The Lobby</button></div></div>';
  document.body.append(ov);
  const gate = document.createElement('div'); gate.id = 'lobby2ov';
  gate.innerHTML = '<div class="b" role="dialog" aria-modal="true" aria-labelledby="lobby2-title"><button class="x" type="button" aria-label="Close">✕</button><h2 id="lobby2-title">Lobby 2.0 — Coming Soon</h2><p>The Lobby 2.0 gate is closed for now. This preview keeps Lobby 1.0 geometry and interactions in place. A later pass can add a Standard vs Realistic look without moving rooms or tools.</p><div class="acts"><button type="button" id="lobby2-ok">Back to The Portal</button></div></div>';
  document.body.append(gate);
  const fr = document.createElement('div'); fr.id = 'portalframe';
  fr.innerHTML = '<div class="bar"><button type="button" id="portalframe-x">← The Portal</button><h2 id="portalframe-title"></h2><a id="portalframe-tab" target="_blank" rel="noopener noreferrer">Open in new tab</a></div><iframe id="portalframe-if" title="DeFi guide"></iframe>';
  document.body.append(fr);
  const closeAll = () => {
    ov.classList.remove('on'); gate.classList.remove('on');
    document.body.classList.remove('portalov-on');
  };
  ov.querySelector('.x').onclick = closeAll;
  ov.querySelector('#portalov-stay').onclick = closeAll;
  ov.addEventListener('click', e => { if (e.target === ov) closeAll(); });
  gate.querySelector('.x').onclick = closeAll;
  gate.querySelector('#lobby2-ok').onclick = closeAll;
  gate.addEventListener('click', e => { if (e.target === gate) closeAll(); });
  fr.querySelector('#portalframe-x').onclick = () => {
    fr.classList.remove('on');
    document.body.classList.remove('portalov-on');
    const iframe = fr.querySelector('iframe'); if (iframe) iframe.src = 'about:blank';
  };
  addEventListener('keydown', e => {
    if (e.code !== 'Escape') return;
    if (fr.classList.contains('on')) { e.preventDefault(); fr.querySelector('#portalframe-x').click(); }
    else if (ov.classList.contains('on') || gate.classList.contains('on')) { e.preventDefault(); closeAll(); }
  });
}

function openTile(tile) {
  ensureUi();
  if (document.pointerLockElement) document.exitPointerLock();
  document.getElementById('overlay')?.classList.add('hidden');
  const ov = document.getElementById('portalov');
  ov.querySelector('#portalov-title').textContent = tile.title;
  ov.querySelector('#portalov-body').textContent = tile.sub + '. Read-only education. No wallet connect, no keys, no signing.';
  const go = ov.querySelector('#portalov-go');
  go.href = tile.url;
  go.onclick = e => {
    e.preventDefault();
    ov.classList.remove('on');
    const fr = document.getElementById('portalframe');
    fr.querySelector('#portalframe-title').textContent = tile.title;
    fr.querySelector('#portalframe-tab').href = tile.url;
    fr.querySelector('iframe').src = tile.url;
    fr.classList.add('on');
    document.body.classList.add('portalov-on');
  };
  ov.classList.add('on');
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
  const group = new THREE.Group(); group.name = 'theportal';
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(5.4, 40),
    new THREE.MeshStandardMaterial({ color: 0x10182c, roughness: 0.42, metalness: 0.28, envMapIntensity: 0.55 })
  );
  floor.rotation.x = -Math.PI / 2; floor.position.set(ZONE.x, FLOOR + 0.02, ZONE.z); floor.receiveShadow = true; group.add(floor);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.07, 8, 64), new THREE.MeshBasicMaterial({ color: 0x22f0ff, toneMapped: false }));
  rim.rotation.x = Math.PI / 2; rim.position.set(ZONE.x, FLOOR + 0.05, ZONE.z); group.add(rim);

  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.82), new THREE.MeshBasicMaterial({ map: headerTex(THREE), transparent: true, toneMapped: false }));
  sign.position.set(ZONE.x + 3.15, FLOOR + 2.92, ZONE.z); sign.rotation.y = Math.PI / 2; group.add(sign);

  const tileGeo = new THREE.PlaneGeometry(1.55, 0.98);
  const frameGeo = new THREE.BoxGeometry(1.68, 1.1, 0.08);
  const spots = [];
  TILES.forEach((tile, i) => {
    const x = ZONE.x + 2.55;
    const z = ZONE.z - 4.75 + i * 1.9;
    const g = new THREE.Group(); g.position.set(x, FLOOR, z); g.rotation.y = Math.PI / 2;
    const frame = new THREE.Mesh(frameGeo, new THREE.MeshStandardMaterial({ color: 0x141022, metalness: 0.5, roughness: 0.32 }));
    frame.position.y = 1.72; g.add(frame);
    const scr = new THREE.Mesh(tileGeo, new THREE.MeshBasicMaterial({ map: tileTex(THREE, tile.title, tile.sub, tile.col), toneMapped: false }));
    scr.position.set(0, 1.72, 0.05); g.add(scr);
    group.add(g);
    spots.push({ tile, x, z, mesh: g, baseY: FLOOR, ph: i * 0.7 });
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
  let best = null, bestD = 1.85;
  for (const s of spots) {
    const d = Math.hypot(pos.x - s.x, pos.z - s.z);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best ? { kind: 'tile', spot: best } : null;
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
    if (document.getElementById('portalov')?.classList.contains('on') || document.getElementById('lobby2ov')?.classList.contains('on') || document.getElementById('portalframe')?.classList.contains('on')) return;
    const hit = nearest(L.pos, built.spots);
    if (!hit) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (hit.kind === 'gate') openGate();
    else openTile(hit.spot.tile);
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
    if (hit) setChip(hit.kind === 'gate' ? 'E: Lobby 2.0 — Coming Soon' : hit.spot.tile.hint);
  })(t0);

  const qs = new URLSearchParams(location.search);
  if (qs.get('goto') === 'portal') L.pos.set(STAND.x, FLOOR, STAND.z);
  if (qs.get('goto') === 'lobby2' || qs.has('lobby2')) {
    L.pos.set(GATE.x + 2.4, FLOOR, GATE.z);
    setTimeout(openGate, 350);
  }
  if (qs.get('opentile')) {
    const tile = TILES.find(x => x.id === qs.get('opentile'));
    if (tile) setTimeout(() => openTile(tile), 400);
  }

  window.__portal = {
    tiles: TILES, stand: STAND, gate: GATE, zone: ZONE,
    open: openTile, openGate,
    go() { L.pos.set(STAND.x, FLOOR, STAND.z); }
  };
  return true;
}

(function boot() { if (!start()) requestAnimationFrame(boot); })();

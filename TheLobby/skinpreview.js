// © B34N5 2026. All rights reserved.
// Skin-picker turntable for Trait Builder v4.0. Original procedural preview only.
import * as THREE from './lib/three.module.js';
import { buildAvatar } from './avatar3d.js?v=65';
import { traitChips } from './avatar_species.js?v=17';
import { buildReliefAvatar } from './reliefavatar.js?v=3';

let renderer = null, scene = null, camera = null, root = null, raf = 0;
let yaw = 0.18, dragging = false, lastX = 0;
let holdUntil = 0;

function frontYaw() {
  return avatarRenderMode() === 'relief' ? 0.12 : 0.18;
}
let canvas = null;
const clock = { t: 0, last: 0 };

function reduceMotion() {
  return typeof window.__reduceMotion === 'function' && window.__reduceMotion();
}

export function avatarRenderMode() {
  return window.__avatarRenderMode === 'relief' ? 'relief' : 'sculpt';
}

export function buildWornAvatar(spec) {
  return avatarRenderMode() === 'relief' ? buildReliefAvatar(spec) : buildAvatar(spec);
}

function disposeRoot() {
  if (!root || !scene) return;
  scene.remove(root);
  root.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach(m => {
        if (m.map) m.map.dispose();
        if (m.bumpMap) m.bumpMap.dispose();
        m.dispose();
      });
    }
  });
  root = null;
}

function ensureScene() {
  if (scene) return;
  scene = new THREE.Scene();
  scene.background = new THREE.Color('#100a22');
  camera = new THREE.PerspectiveCamera(32, 1.35, 0.1, 20);
  camera.position.set(0.06, 1.16, 3.2);
  camera.lookAt(0, 1.02, 0);
  const key = new THREE.DirectionalLight('#fff4e4', 1.7);
  key.position.set(0.8, 2.0, 2.4);
  const fill = new THREE.DirectionalLight('#d7ecff', 1.05);
  fill.position.set(-1.2, 1.2, 2.2);
  const face = new THREE.PointLight('#fff6ea', 1.4, 4, 1.4);
  face.position.set(0.15, 1.15, 1.85);
  const rim = new THREE.DirectionalLight('#7dffd8', 0.55);
  rim.position.set(-0.4, 1.6, -2.0);
  scene.add(key, fill, face, rim, new THREE.AmbientLight('#8a82a8', 0.7));
  const ped = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.62, 0.08, 32),
    new THREE.MeshStandardMaterial({ color: '#1c1633', roughness: 0.45, metalness: 0.2 })
  );
  ped.position.y = 0.04;
  scene.add(ped);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.5, 0.012, 8, 40),
    new THREE.MeshBasicMaterial({ color: '#7fe6ff', toneMapped: false })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.085;
  scene.add(ring);
}

function ensureCanvas() {
  if (canvas) return canvas;
  canvas = document.createElement('canvas');
  canvas.className = 'skinpreview-canvas';
  canvas.setAttribute('aria-label', '3D avatar turntable. Drag to spin.');
  canvas.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; canvas.setPointerCapture?.(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (!dragging) return; yaw += (e.clientX - lastX) * 0.012; lastX = e.clientX; });
  canvas.addEventListener('pointerup', () => { dragging = false; });
  canvas.addEventListener('pointercancel', () => { dragging = false; });
  return canvas;
}

function resize() {
  if (!renderer || !canvas) return;
  const w = Math.max(160, canvas.clientWidth || 280);
  const h = Math.max(140, canvas.clientHeight || 180);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

function frame(now) {
  raf = requestAnimationFrame(frame);
  if (!renderer || !canvas || !canvas.isConnected) return;
  const dt = Math.min(0.05, (now - (clock.last || now)) / 1000);
  clock.last = now;
  clock.t += dt;
  if (root) {
    if (!dragging && !reduceMotion() && performance.now() > holdUntil) yaw += dt * 0.28;
    root.rotation.y = yaw;
    if (root.userData.animate) root.userData.animate(clock.t, dt, null, clock.t);
  }
  renderer.render(scene, camera);
}

function syncModeButtons() {
  const mode = avatarRenderMode();
  document.querySelectorAll('[data-avatar-mode]').forEach(btn => {
    const on = btn.getAttribute('data-avatar-mode') === mode;
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.classList.toggle('on', on);
  });
  const label = document.querySelector('.skinpreview-label');
  if (label) label.textContent = mode === 'relief' ? 'Art-Match Relief · drag to spin' : 'Sculpted 3D · drag to spin';
}

export function setAvatarRenderMode(mode) {
  window.__avatarRenderMode = mode === 'relief' ? 'relief' : 'sculpt';
  syncModeButtons();
  if (typeof window.__rebuildWornAvatar === 'function') window.__rebuildWornAvatar();
  else showSkinPreview(window.__lastSpec || null);
}

function mountModeToggle(host) {
  if (host.querySelector('.avatar-mode')) return;
  const row = document.createElement('div');
  row.className = 'avatar-mode';
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', 'Avatar render mode');
  [['sculpt', 'Sculpted 3D'], ['relief', 'Art-Match Relief']].forEach(([id, text]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.avatarMode = id;
    b.textContent = text;
    b.addEventListener('click', () => setAvatarRenderMode(id));
    row.append(b);
  });
  host.prepend(row);
  syncModeButtons();
}

export function mountSkinPreview(panel) {
  ensureScene();
  let host = panel.querySelector('.skinpreview');
  if (!host) {
    host = document.createElement('div');
    host.className = 'skinpreview';
    const label = document.createElement('p');
    label.className = 'skinpreview-label';
    label.textContent = 'Sculpted 3D · drag to spin';
    const view = ensureCanvas();
    const chips = document.createElement('div');
    chips.className = 'trait-chips';
    chips.id = 'traitchips';
    const credit = document.createElement('p');
    credit.className = 'trait-credit';
    credit.textContent = '3D procedural architecture inspired by img2threejs by @NickDevFE (Apache-2.0)';
    host.append(label, view, chips, credit);
    panel.append(host);
  }
  mountModeToggle(host);
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ canvas: ensureCanvas(), antialias: true, alpha: false, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
  }
  resize();
  requestAnimationFrame(resize);
  if (!raf) raf = requestAnimationFrame(frame);
  showSkinPreview(window.__lastSpec || null);
  return host;
}

export function showSkinPreview(spec) {
  ensureScene();
  disposeRoot();
  syncModeButtons();
  const chips = document.getElementById('traitchips');
  if (chips) {
    chips.replaceChildren();
    const list = traitChips(spec);
    if (!list.length) {
      const empty = document.createElement('span');
      empty.className = 'trait-chip';
      empty.textContent = 'Drop · default wisp';
      chips.append(empty);
    } else {
      list.forEach(c => {
        const el = document.createElement('span');
        el.className = 'trait-chip';
        el.textContent = c.label;
        chips.append(el);
      });
    }
    const pal = spec && spec.artPalette;
    if (pal) {
      [['head', pal.head], ['torso', pal.torso], ['accent', pal.accent], ['bg', pal.bg]].forEach(([k, col]) => {
        if (!col) return;
        const el = document.createElement('span');
        el.className = 'trait-chip palette-chip';
        el.textContent = k + ' ' + col;
        el.style.borderColor = col;
        chips.append(el);
      });
    }
  }
  if (!spec) return;
  try {
    root = buildWornAvatar(spec);
    root.position.y = 0.08;
    scene.add(root);
    yaw = frontYaw();
    holdUntil = performance.now() + 2400;
  } catch (e) {
    console.warn('[skinpreview]', e);
  }
  resize();
}

window.__setAvatarRenderMode = setAvatarRenderMode;
window.__avatarRenderMode = window.__avatarRenderMode || 'sculpt';
window.__holdSkinPreview = (angle) => { yaw = angle == null ? frontYaw() : angle; holdUntil = performance.now() + 8000; if (root) root.rotation.y = yaw; };
window.__skinPreviewRoot = () => root;
window.__skinPreviewState = () => {
  const head = root && (root.getObjectByName('headPivot') || root.getObjectByName('reliefPlaque'));
  let face = null;
  if (head) {
    const q = new THREE.Quaternion();
    head.getWorldQuaternion(q);
    const f = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    face = { x: +f.x.toFixed(3), y: +f.y.toFixed(3), z: +f.z.toFixed(3) };
  }
  return { yaw, rot: root ? root.rotation.y : null, mode: avatarRenderMode(), face, cam: camera ? camera.position.toArray() : null };
};

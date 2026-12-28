// © B34N5 2026. All rights reserved.
// Skin-picker turntable for Trait Builder v3.0. Original procedural preview only.
import * as THREE from './lib/three.module.js';
import { buildAvatar } from './avatar3d.js?v=61';
import { traitChips } from './avatar_species.js?v=11';

let renderer = null, scene = null, camera = null, root = null, raf = 0;
let yaw = 0.55, dragging = false, lastX = 0;
let canvas = null;
const clock = { t: 0, last: 0 };

function reduceMotion() {
  return typeof window.__reduceMotion === 'function' && window.__reduceMotion();
}

function disposeRoot() {
  if (!root || !scene) return;
  scene.remove(root);
  root.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach(m => m.dispose());
    }
  });
  root = null;
}

function ensureScene() {
  if (scene) return;
  scene = new THREE.Scene();
  scene.background = new THREE.Color('#100a22');
  camera = new THREE.PerspectiveCamera(32, 1.35, 0.1, 20);
  camera.position.set(0, 0.95, 2.35);
  camera.lookAt(0, 0.68, 0);
  const key = new THREE.DirectionalLight('#fff4e4', 1.35);
  key.position.set(1.4, 2.2, 1.8);
  const fill = new THREE.DirectionalLight('#9ec8ff', 0.55);
  fill.position.set(-1.6, 1.1, 1.2);
  const rim = new THREE.DirectionalLight('#7dffd8', 0.7);
  rim.position.set(-0.4, 1.6, -2.0);
  scene.add(key, fill, rim, new THREE.AmbientLight('#6a6288', 0.45));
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
    if (!dragging && !reduceMotion()) yaw += dt * 0.45;
    root.rotation.y = yaw;
    if (root.userData.animate) root.userData.animate(clock.t, dt, null, clock.t);
  }
  renderer.render(scene, camera);
}

export function mountSkinPreview(panel) {
  ensureScene();
  const host = document.createElement('div');
  host.className = 'skinpreview';
  const label = document.createElement('p');
  label.className = 'skinpreview-label';
  label.textContent = 'Turntable preview · drag to spin';
  const view = ensureCanvas();
  const chips = document.createElement('div');
  chips.className = 'trait-chips';
  chips.id = 'traitchips';
  host.append(label, view, chips);
  panel.append(host);
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ canvas: view, antialias: true, alpha: false, powerPreference: 'low-power' });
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
  }
  if (!spec) return;
  try {
    root = buildAvatar(spec);
    root.position.y = 0.08;
    scene.add(root);
    yaw = 0.55;
  } catch (e) {
    console.warn('[skinpreview]', e);
  }
  resize();
}

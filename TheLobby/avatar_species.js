// © B34N5 2026. All rights reserved.
// Trait Builder v4.0 modular species silhouettes for The Lobby.
// 3D procedural architecture inspired by img2threejs by @NickDevFE (Apache-2.0).
// Every mesh is original procedural geometry. No collection artwork or logos.
import * as THREE from './lib/three.module.js';

export const AVATAR_PIPELINE_VERSION = 'v4.0';

const mesh = (g, m, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  return o;
};
const mat = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.62, metalness: 0.04 }, o));
const shadeHex = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();

function canvasTex(draw, size = 128) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2.4, 2.4);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 2;
  return t;
}

const TEX = {};
function microTex(kind) {
  if (TEX[kind]) return TEX[kind];
  const makers = {
    fur: (g, n) => {
      g.fillStyle = '#8a8a8a'; g.fillRect(0, 0, n, n);
      let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 1800; i++) {
        const v = 90 + r() * 80 | 0;
        g.strokeStyle = `rgba(${v},${v},${v},0.28)`;
        g.lineWidth = 0.6 + r();
        const x = r() * n, y = r() * n, a = r() * 6.28, l = 2 + r() * 6;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
      }
    },
    felt: (g, n) => {
      g.fillStyle = '#909090'; g.fillRect(0, 0, n, n);
      let s = 19; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 2400; i++) {
        const v = 110 + r() * 50 | 0;
        g.fillStyle = `rgba(${v},${v},${v},0.22)`;
        g.fillRect(r() * n, r() * n, 1.2, 1.2);
      }
    },
    metal: (g, n) => {
      g.fillStyle = '#9aa0a6'; g.fillRect(0, 0, n, n);
      for (let y = 0; y < n; y++) {
        const v = 140 + ((y * 13) % 40);
        g.fillStyle = `rgba(${v},${v + 4},${v + 8},0.35)`;
        g.fillRect(0, y, n, 1);
      }
    },
    gloss: (g, n) => {
      const grd = g.createLinearGradient(0, 0, n, n);
      grd.addColorStop(0, '#b8c8b0'); grd.addColorStop(0.5, '#8aa888'); grd.addColorStop(1, '#c8d8c0');
      g.fillStyle = grd; g.fillRect(0, 0, n, n);
      g.fillStyle = 'rgba(255,255,255,0.12)';
      for (let i = 0; i < 40; i++) g.beginPath(), g.arc((i * 37) % n, (i * 53) % n, 3 + (i % 4), 0, 7), g.fill();
    },
    fabric: (g, n) => {
      g.fillStyle = '#7a8494'; g.fillRect(0, 0, n, n);
      g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 1;
      for (let i = 0; i < n; i += 4) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, n); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(n, i); g.stroke(); }
    }
  };
  TEX[kind] = canvasTex(makers[kind] || makers.fur);
  return TEX[kind];
}

export function sculptHeadGeometry(hr) {
  const pts = [
    [0.012, -hr * 0.96],
    [hr * 0.42, -hr * 0.86],
    [hr * 0.78, -hr * 0.52],
    [hr * 0.98, -hr * 0.08],
    [hr * 1.0, hr * 0.22],
    [hr * 0.82, hr * 0.58],
    [hr * 0.38, hr * 0.86],
    [0.012, hr * 0.98]
  ].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(pts, 36);
}

export function coatMaterial(spec, colour) {
  const type = spec && spec.type;
  const kind = (spec && spec.material) || (type === 'robot' || type === 'armour' ? 'metal' : type === 'frog' || type === 'dragon' ? 'gloss' : type === 'capsule' || type === 'bean' ? 'felt' : 'fur');
  const col = colour || '#c4a07a';
  if (kind === 'gold') return mat(col, { metalness: 0.88, roughness: 0.24, map: microTex('metal') });
  if (kind === 'metal') return mat(col, { metalness: 0.78, roughness: 0.28, map: microTex('metal') });
  if (kind === 'neon') return mat(col, { emissive: col, emissiveIntensity: 0.22, roughness: 0.42, metalness: 0.12, map: microTex('fur') });
  if (kind === 'gloss') return mat(col, { roughness: 0.28, metalness: 0.08, map: microTex('gloss') });
  if (kind === 'felt') return mat(col, { roughness: 0.94, metalness: 0, map: microTex('felt'), bumpMap: microTex('felt'), bumpScale: 0.35 });
  return mat(col, { roughness: 0.9, metalness: 0, map: microTex('fur'), bumpMap: microTex('fur'), bumpScale: 0.28 });
}

export function materialFor(kind, colour) {
  if (!kind) return null;
  return coatMaterial({ material: kind }, colour);
}

// Proportions consumed by the shared upright rig. Species dressers add the unmistakable parts.
export const SPECIES_PROFILES = {
  bear:     { head: 0.33, body: [0.36, 0.36], ears: 'bear', snout: 0.15, tail: 0.09, eye: 'dot' },
  tiger:    { head: 0.29, body: [0.27, 0.36], ears: 'point', snout: 0.12, tail: 'long', eye: 'dot', stripes: 1 },
  cat:      { head: 0.28, body: [0.22, 0.32], ears: 'cat', snout: 0.08, tail: 'long', eye: 'big', whisk: 1 },
  dog:      { head: 0.28, body: [0.26, 0.34], ears: 'dog', snout: 0.14, tail: 0.1, eye: 'dot' },
  ape:      { head: 0.30, body: [0.34, 0.38], ears: 'side', snout: 0.16, tail: 0, eye: 'dot', longArms: 1, brow: 1, muzzle: 1 },
  bird:     { head: 0.26, body: [0.28, 0.32], ears: null, snout: 'beak', tail: 'fan', eye: 'big', smallWings: 1 },
  frog:     { head: 0.36, body: [0.34, 0.26], ears: null, snout: 0, tail: 0, eye: 'frog' },
  hare:     { head: 0.27, body: [0.24, 0.34], ears: 'hare', snout: 0.11, tail: 'puff', eye: 'big', whisk: 1 },
  dragon:   { head: 0.29, body: [0.29, 0.36], ears: null, snout: 0.17, tail: 'dragon', eye: 'slit', smallWings: 1 },
  skeleton: { head: 0.28, body: [0.2, 0.38], ears: null, snout: 0, tail: 0, eye: 'socket', bones: 1 },
  robot:    { head: 0.27, body: [0.28, 0.36], ears: 'bolt', snout: 0, tail: 0, eye: 'visor', metal: 1 },
  human:    { head: 0.27, body: [0.25, 0.38], ears: 'side', snout: 0, tail: 0, eye: 'dot', hair: 1 },
  armour:   { head: 0.28, body: [0.26, 0.42], ears: null, snout: 0, tail: 0, eye: 'visor', metal: 1, armour: 1 },
  alien:    { head: 0.34, body: [0.2, 0.34], ears: null, snout: 0, tail: 0, eye: 'alien' },
  snail:    { head: 0.2, body: [0.26, 0.24], ears: null, snout: 0.05, tail: 0, eye: 'stalk' }
};

export const SPECIES_GAIT = {
  cat:  { amp: 0.42, bob: 0.035, arm: 0.55, stride: 1.15, hop: 0, style: 'prowl' },
  bear: { amp: 0.55, bob: 0.07,  arm: 0.9,  stride: 0.75, hop: 0, style: 'lumber' },
  dog:  { amp: 0.62, bob: 0.055, arm: 0.85, stride: 1.05, hop: 0, style: 'bounce' },
  tiger:{ amp: 0.5,  bob: 0.045, arm: 0.7,  stride: 1.0,  hop: 0, style: 'prowl' },
  bird: { amp: 0.35, bob: 0.09,  arm: 0.25, stride: 1.35, hop: 1, style: 'hop' },
  hare: { amp: 0.48, bob: 0.08,  arm: 0.45, stride: 1.25, hop: 1, style: 'hop' },
  dragon:{ amp: 0.46, bob: 0.05, arm: 0.4, stride: 1.05, hop: 0, style: 'prowl' },
  frog: { amp: 0.4, bob: 0.1, arm: 0.35, stride: 0.9, hop: 1, style: 'hop' },
  ape:  { amp: 0.55, bob: 0.05,  arm: 1.1,  stride: 0.9,  hop: 0, style: 'lumber' },
  default:{ amp: 0.5, bob: 0.05, arm: 0.8, stride: 1, hop: 0, style: 'default' }
};

function tag(o, species) { o.userData.species = species; return o; }

function moodOf(spec) {
  const m = spec && spec.features && spec.features.mouth && spec.features.mouth.kind;
  if (m === 'frown') return 'cross';
  if (m === 'smile' || m === 'fangs') return 'happy';
  if (spec && spec.features && spec.features.eyes && spec.features.eyes.kind === 'laser') return 'laser';
  return 'calm';
}

function eyeKindOf(spec, fallback) {
  const e = spec && spec.features && spec.features.eyes;
  if (e && e.kind === 'laser') return 'laser';
  if (e && /x|cross/.test(String(e.kind || e.from || ''))) return 'x';
  const raw = String((e && e.from) || '').toLowerCase();
  if (/visor/.test(raw)) return 'visor';
  if (/\bx\b|dead|ko/.test(raw)) return 'x';
  return fallback || 'round';
}

/** Layered collectible eyes: sclera, iris, pupil, catchlight, plus mood brows. */
export function addFaceEyes(head, opts) {
  const { x = 0.1, y = 0.05, z = 0.22, iris = '#3d2a18', scale = 1, mood = 'calm', kind = 'round' } = opts || {};
  const eyes = [];
  [-1, 1].forEach(s => {
    const g = new THREE.Group();
    g.position.set(s * x, y, z);
    g.userData.eye = 1;
    if (kind === 'x') {
      [0.7, -0.7].forEach(r => {
        const bar = mesh(new THREE.CapsuleGeometry(0.008 * scale, 0.05 * scale, 3, 6), mat('#1a1410'));
        bar.rotation.z = r; g.add(bar);
      });
    } else if (kind === 'laser') {
      const glow = mesh(new THREE.SphereGeometry(0.028 * scale, 12, 10), mat('#ff3a4a', { emissive: '#ff2040', emissiveIntensity: 1.4, roughness: 0.2 }));
      glow.scale.set(1.1, 0.7, 0.6); g.add(glow);
    } else if (kind === 'visor') {
      const v = mesh(new THREE.BoxGeometry(0.07 * scale, 0.028 * scale, 0.02), mat('#5ff8ff', { emissive: '#3ad0e0', emissiveIntensity: 0.9, metalness: 0.4, roughness: 0.18 }));
      g.add(v);
    } else if (kind === 'slit') {
      const scl = mesh(new THREE.SphereGeometry(0.038 * scale, 14, 10), mat('#f4efe4', { roughness: 0.35 }));
      scl.scale.set(1.15, 0.85, 0.45); g.add(scl);
      const ir = mesh(new THREE.SphereGeometry(0.022 * scale, 12, 8), mat(iris, { roughness: 0.25 }));
      ir.scale.set(0.45, 1.15, 0.4); ir.position.z = 0.014; g.add(ir);
      g.add(mesh(new THREE.SphereGeometry(0.007 * scale, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 0.01, 0.012, 0.022));
    } else {
      const scl = mesh(new THREE.SphereGeometry(0.04 * scale, 16, 12), mat('#fbfaf6', { roughness: 0.32 }));
      scl.scale.set(1, mood === 'happy' ? 1.08 : 1, 0.42); g.add(scl);
      const ir = mesh(new THREE.SphereGeometry(0.024 * scale, 14, 10), mat(iris, { roughness: 0.22 }));
      ir.scale.set(1, 1.05, 0.38); ir.position.z = 0.012; g.add(ir);
      const pu = mesh(new THREE.SphereGeometry(0.012 * scale, 10, 8), mat('#0a0a0c'));
      pu.scale.z = 0.35; pu.position.z = 0.018; g.add(pu);
      g.add(mesh(new THREE.SphereGeometry(0.007 * scale, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 0.01 * scale, 0.012 * scale, 0.024));
    }
    head.add(g);
    eyes.push(g);
  });
  const browY = y + 0.055 * scale + (mood === 'cross' ? -0.012 : mood === 'happy' ? 0.008 : 0);
  [-1, 1].forEach(s => {
    const b = mesh(new THREE.CapsuleGeometry(0.008, 0.05 * scale, 3, 6), mat('#2a2118', { roughness: 0.8 }), s * x, browY, z - 0.01);
    b.rotation.z = s * (mood === 'cross' ? 0.45 : mood === 'happy' ? -0.12 : 0.08);
    b.userData.brow = 1;
    head.add(b);
  });
  return eyes;
}

function blush(head, hr, fz, colour = '#e7a0b0') {
  [-1, 1].forEach(s => {
    const c = mesh(new THREE.SphereGeometry(0.035, 10, 8), mat(colour, { roughness: 0.7, transparent: true, opacity: 0.85 }), s * hr * 0.52, -0.05, fz * 0.72);
    c.scale.set(1.1, 0.7, 0.35);
    head.add(c);
  });
}

function mouthArc(head, fz, ink, kind) {
  if (kind === 'frown') {
    const m = mesh(new THREE.TorusGeometry(0.045, 0.008, 6, 14, Math.PI), ink, 0, -0.1, fz + 0.04);
    head.add(m);
  } else if (kind === 'open' || kind === 'fangs') {
    head.add(mesh(new THREE.SphereGeometry(0.028, 10, 8), ink, 0, -0.1, fz + 0.05));
    if (kind === 'fangs') [-1, 1].forEach(s => head.add(mesh(new THREE.ConeGeometry(0.01, 0.03, 5), mat('#f4f0e6'), s * 0.018, -0.09, fz + 0.07)));
  } else {
    const m = mesh(new THREE.TorusGeometry(0.05, 0.008, 6, 16, Math.PI), ink, 0, -0.09, fz + 0.04);
    m.rotation.x = Math.PI; head.add(m);
  }
}

/** Tall hare ears with inner-ear colour, angled slightly outward. */
export function buildHareEars(head, { hr, fur, inner }) {
  const ears = [];
  [-1, 1].forEach(s => {
    const ear = new THREE.Group();
    ear.name = 'earPivot';
    ear.userData.ear = 1;
    ear.userData.species = 'hare';
    ear.position.set(s * hr * 0.42, hr * 0.82, -0.02);
    ear.rotation.z = -s * 0.22;
    ear.rotation.x = -0.12;
    const outer = mesh(new THREE.CapsuleGeometry(0.05, 0.4, 8, 14), fur, 0, 0.22, 0);
    outer.scale.set(0.78, 1, 0.48);
    const inn = mesh(new THREE.CapsuleGeometry(0.03, 0.32, 6, 12), inner, 0, 0.21, 0.018);
    inn.scale.set(0.62, 1, 0.28);
    const tip = mesh(new THREE.SphereGeometry(0.038, 10, 8), fur, 0, 0.44, 0);
    tip.scale.set(0.85, 0.7, 0.5);
    ear.add(outer, inn, tip);
    head.add(ear);
    ears.push(ear);
  });
  return ears;
}

export function buildHareFace(head, { hr, fz, light, ink, spec }) {
  const snout = tag(mesh(new THREE.SphereGeometry(0.095, 22, 16), light, 0, -0.05, fz + 0.03), 'hare');
  snout.scale.set(1.08, 0.76, 1.38);
  head.add(snout);
  const nose = mesh(new THREE.SphereGeometry(0.03, 12, 10), ink, 0, -0.028, fz + 0.13);
  nose.scale.set(1.2, 0.78, 0.85);
  head.add(nose);
  [-1, 1].forEach(s => {
    const cheek = mesh(new THREE.SphereGeometry(0.072, 16, 12), light, s * hr * 0.56, -0.055, fz * 0.52);
    cheek.scale.set(0.95, 0.78, 0.68);
    head.add(cheek);
  });
  blush(head, hr, fz);
  addFaceEyes(head, { x: 0.095, y: 0.045, z: fz - 0.01, iris: '#4a3020', scale: 1.15, mood: moodOf(spec), kind: eyeKindOf(spec, 'round') });
  mouthArc(head, fz + 0.06, ink, (spec && spec.features && spec.features.mouth && spec.features.mouth.kind) || 'smile');
}

export function buildHarePaws(arms, legs, fur, pad) {
  const dress = (limb, front) => {
    const paw = new THREE.Group();
    paw.position.set(0, front ? -0.28 : -0.34, 0.03);
    paw.userData.species = 'hare';
    const body = mesh(new THREE.SphereGeometry(front ? 0.055 : 0.072, 14, 10), fur);
    body.scale.set(1.15, 0.7, front ? 1.05 : 1.45);
    paw.add(body);
    paw.add(mesh(new THREE.SphereGeometry(front ? 0.028 : 0.034, 10, 8), pad, 0, -0.01, front ? 0.03 : 0.05));
    limb.add(paw);
  };
  arms.forEach(a => dress(a, true));
  legs.forEach(l => dress(l, false));
}

export function buildHareTail(body, { hipY, br, fur, light }) {
  const tail = new THREE.Group();
  tail.name = 'tailPivot';
  tail.position.set(0, hipY + 0.08, -br * 0.95);
  tail.userData.species = 'hare';
  tail.add(mesh(new THREE.SphereGeometry(0.095, 16, 12), light, 0, 0.02, -0.02));
  tail.add(mesh(new THREE.SphereGeometry(0.062, 12, 10), fur, 0.042, 0.05, -0.04));
  tail.add(mesh(new THREE.SphereGeometry(0.058, 12, 10), light, -0.038, 0.0, -0.05));
  body.add(tail);
  return tail;
}

export function placeHareHat(hat, hr) {
  if (!hat) return;
  hat.position.y = hr * 0.94;
  hat.position.z = 0.01;
  hat.scale.setScalar(0.58);
  hat.userData.hareSeat = 1;
}

function roundEars(head, hr, fur, inner, scale = 1) {
  [-1, 1].forEach(s => {
    const ear = new THREE.Group();
    ear.userData.ear = 1;
    ear.position.set(s * hr * 0.74, hr * 0.64, -0.02);
    const outer = mesh(new THREE.SphereGeometry(0.095 * scale, 16, 12), fur);
    outer.scale.set(1, 1.08, 0.52);
    const inn = mesh(new THREE.SphereGeometry(0.052 * scale, 12, 10), inner, 0, 0, 0.028);
    inn.scale.set(1, 1, 0.38);
    ear.add(outer, inn);
    head.add(ear);
  });
}

function pointEars(head, hr, fur, inner, tall = 0.2, spread = 0.55) {
  [-1, 1].forEach(s => {
    const ear = new THREE.Group();
    ear.userData.ear = 1;
    ear.position.set(s * hr * spread, hr * 0.78, -0.01);
    ear.rotation.z = -s * 0.32;
    const outer = mesh(new THREE.ConeGeometry(0.078, tall, 12), fur, 0, tall * 0.38, 0);
    const inn = mesh(new THREE.ConeGeometry(0.042, tall * 0.68, 10), inner, 0, tall * 0.34, 0.018);
    ear.add(outer, inn);
    head.add(ear);
  });
}

function muzzle(head, fz, light, ink, len = 0.12, wide = 1) {
  const sn = mesh(new THREE.SphereGeometry(len, 18, 14), light, 0, -0.05, fz + len * 0.38);
  sn.scale.set(wide, 0.74, 1.28);
  head.add(sn);
  const nose = mesh(new THREE.SphereGeometry(len * 0.3, 12, 8), ink, 0, -0.018, fz + len * 1.18);
  nose.scale.set(1.15, 0.75, 0.8);
  head.add(nose);
}

function dressBear(ctx) {
  const { head, body, hr, fz, hipY, br, fur, light, ink, spec, torsoY } = ctx;
  roundEars(head, hr, fur, light, 1.42);
  muzzle(head, fz, light, ink, 0.14, 1.18);
  [-1, 1].forEach(s => head.add(mesh(new THREE.SphereGeometry(0.065, 12, 10), light, s * hr * 0.52, -0.08, fz * 0.42)));
  blush(head, hr, fz, '#d9a090');
  addFaceEyes(head, { x: 0.1, y: 0.05, z: fz - 0.005, iris: '#2a1c12', scale: 1.05, mood: moodOf(spec), kind: eyeKindOf(spec) });
  mouthArc(head, fz + 0.05, ink, (spec.features.mouth && spec.features.mouth.kind) || 'smile');
  const belly = mesh(new THREE.SphereGeometry(br * 0.72, 16, 12), light, 0, (torsoY || hipY + 0.28) - 0.02, br * 0.42);
  belly.scale.set(0.85, 1.05, 0.42);
  body.add(belly);
}

function dressCat(ctx) {
  const { head, body, hr, fz, hipY, br, fur, light, ink, spec } = ctx;
  const tiger = spec.type === 'tiger';
  pointEars(head, hr, fur, mat('#e7a0b0'), tiger ? 0.2 : 0.24, 0.52);
  muzzle(head, fz, light, ink, tiger ? 0.11 : 0.085, tiger ? 1.05 : 0.88);
  blush(head, hr, fz);
  addFaceEyes(head, { x: 0.095, y: 0.05, z: fz - 0.005, iris: tiger ? '#c9a227' : '#3d8a4a', scale: 1.2, mood: moodOf(spec), kind: eyeKindOf(spec) });
  mouthArc(head, fz + 0.03, ink, (spec.features.mouth && spec.features.mouth.kind) || 'smile');
  const tail = new THREE.Group();
  tail.position.set(0, hipY + 0.04, -br * 0.85);
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.02, 0.1, -0.16), new THREE.Vector3(-0.02, 0.28, -0.22), new THREE.Vector3(0.04, 0.4, -0.12)
  ]);
  tail.add(mesh(new THREE.TubeGeometry(curve, 22, 0.032, 10), fur));
  body.add(tail);
  ctx.tail = tail;
}

function dressDog(ctx) {
  const { head, body, hr, fz, hipY, br, fur, light, dark, ink, spec } = ctx;
  const fox = spec.variant === 'fox';
  const wolf = spec.variant === 'wolf';
  if (fox || wolf) {
    pointEars(head, hr, fur, fox ? mat('#f4efe6') : light, fox ? 0.36 : 0.28, fox ? 0.82 : 0.7);
    head.children.filter(ch => ch.userData && ch.userData.ear).forEach((ear, i) => {
      ear.position.x = (i ? 1 : -1) * hr * (fox ? 0.86 : 0.74);
      ear.position.y = hr * (fox ? 0.62 : 0.58);
    });
  } else {
    [-1, 1].forEach(s => {
      const ear = new THREE.Group();
      ear.userData.ear = 1;
      ear.position.set(s * hr * 0.88, hr * 0.18, 0);
      const flap = mesh(new THREE.SphereGeometry(0.085, 14, 10), dark);
      flap.scale.set(0.42, 1.4, 0.68);
      ear.add(flap);
      head.add(ear);
    });
  }
  muzzle(head, fz, light, ink, fox ? 0.16 : 0.145, fox ? 0.72 : 1);
  if (fox) {
    [-1, 1].forEach(s => {
      const ruff = mesh(new THREE.SphereGeometry(0.07, 12, 10), mat('#f4f0e6'), s * hr * 0.48, -0.1, fz * 0.55);
      ruff.scale.set(0.9, 0.7, 0.55);
      head.add(ruff);
    });
  }
  addFaceEyes(head, { x: 0.095, y: 0.05, z: fz - 0.01, iris: fox ? '#c47a22' : '#3a2a18', scale: 1.08, mood: moodOf(spec), kind: eyeKindOf(spec) });
  mouthArc(head, fz + (fox ? 0.08 : 0.05), ink, (spec.features.mouth && spec.features.mouth.kind) || 'smile');
  if (fox || wolf) {
    const tail = new THREE.Group();
    tail.position.set(0, hipY + 0.06, -br * 0.9);
    const brush = mesh(new THREE.SphereGeometry(fox ? 0.12 : 0.085, 16, 12), fox ? fur : fur, 0, 0.03, -0.13);
    brush.scale.set(0.72, 0.72, 1.7);
    tail.add(brush);
    if (fox) {
      tail.add(mesh(new THREE.SphereGeometry(0.07, 12, 10), mat('#f4f0e6'), 0, 0.03, -0.26));
      tail.add(mesh(new THREE.SphereGeometry(0.045, 10, 8), mat('#f7f4ec'), 0, 0.03, -0.33));
    }
    body.add(tail);
    ctx.tail = tail;
  }
}

function dressFrog(ctx) {
  const { head, hr, fz, ink, spec, light } = ctx;
  head.scale.set(1.28, 0.78, 1.05);
  [-1, 1].forEach(s => {
    const mound = mesh(new THREE.SphereGeometry(0.09, 14, 10), light, s * 0.16, hr * 0.42, 0.08);
    mound.scale.set(1, 0.7, 0.8);
    head.add(mound);
    const eye = mesh(new THREE.SphereGeometry(0.125, 18, 14), mat('#f7fff4', { roughness: 0.18 }), s * 0.17, hr * 0.7, 0.12);
    eye.add(mesh(new THREE.SphereGeometry(0.062, 12, 10), mat('#d4a017', { roughness: 0.25 }), 0, 0.01, 0.08));
    eye.add(mesh(new THREE.SphereGeometry(0.032, 10, 8), ink, 0, 0.012, 0.12));
    eye.add(mesh(new THREE.SphereGeometry(0.012, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 0.02, 0.03, 0.14));
    eye.scale.set(1, 1.08, 0.88);
    head.add(eye);
  });
  const mouth = mesh(new THREE.TorusGeometry(0.1, 0.014, 8, 18, Math.PI), ink, 0, -0.07, hr * 0.72);
  mouth.rotation.x = Math.PI;
  head.add(mouth);
  blush(head, hr * 0.9, fz, '#7dce6a');
  void spec;
}

function dressApe(ctx) {
  const { head, hr, fz, fur, light, dark, ink, spec } = ctx;
  const brow = mesh(new THREE.BoxGeometry(hr * 1.45, 0.055, 0.09), dark, 0, hr * 0.22, fz);
  head.add(brow);
  muzzle(head, fz, light, ink, 0.15, 1.28);
  [-1, 1].forEach(s => head.add(mesh(new THREE.SphereGeometry(0.058, 12, 8), fur, s * hr * 0.98, 0, 0)));
  addFaceEyes(head, { x: 0.09, y: 0.04, z: fz + 0.02, iris: '#2a1c12', scale: 0.95, mood: moodOf(spec), kind: eyeKindOf(spec) });
}

function dressBird(ctx) {
  const { head, body, hr, fz, hipY, br, fur, spec, ink } = ctx;
  const beakCol = spec.variant === 'duck' ? '#f0b429' : '#e09a2b';
  const beak = mesh(new THREE.ConeGeometry(spec.variant === 'duck' ? 0.075 : 0.052, spec.variant === 'duck' ? 0.15 : 0.17, 12), mat(beakCol, { roughness: 0.4 }), 0, -0.03, fz + 0.08);
  beak.rotation.x = Math.PI / 2;
  head.add(beak);
  if (spec.variant === 'owl') {
    [-1, 1].forEach(s => {
      const disc = mesh(new THREE.SphereGeometry(0.095, 14, 10), mat('#f3efe4'), s * 0.1, 0.04, fz * 0.7);
      disc.scale.set(1, 1.05, 0.35);
      head.add(disc);
    });
    [-1, 1].forEach(s => {
      const tuft = mesh(new THREE.ConeGeometry(0.038, 0.11, 6), fur, s * hr * 0.45, hr * 0.88, -0.02);
      tuft.rotation.z = -s * 0.3;
      head.add(tuft);
    });
  }
  addFaceEyes(head, { x: spec.variant === 'owl' ? 0.1 : 0.085, y: 0.045, z: fz - 0.01, iris: '#1a1410', scale: spec.variant === 'owl' ? 1.25 : 1, mood: moodOf(spec), kind: eyeKindOf(spec) });
  const tail = new THREE.Group();
  tail.position.set(0, hipY + 0.02, -br * 0.85);
  for (let i = -2; i <= 2; i++) {
    const f = mesh(new THREE.SphereGeometry(0.052, 10, 8), fur, i * 0.036, 0.02, -0.08);
    f.scale.set(0.42, 0.22, 1.35);
    tail.add(f);
  }
  body.add(tail);
  ctx.tail = tail;
  void ink;
}

function ribbedWing(side, col, big) {
  const g = new THREE.Group();
  g.name = 'ability-wings';
  g.userData.abilityPart = 'wings';
  const membrane = mat(col, { roughness: 0.48, metalness: 0.04, side: THREE.DoubleSide });
  const bone = mat(shadeHex(col, 0.55), { roughness: 0.55 });
  const span = big ? 0.42 : 0.22;
  const sail = mesh(new THREE.SphereGeometry(span, 16, 12), membrane, side * span * 0.55, big ? 0.08 : -0.02, 0);
  sail.scale.set(1.15, big ? 0.72 : 1.05, 0.08);
  sail.rotation.z = side * 0.35;
  g.add(sail);
  for (let i = 0; i < 4; i++) {
    const rib = mesh(new THREE.CylinderGeometry(0.008, 0.012, span * 0.95, 6), bone, side * (0.08 + i * 0.07), 0.02 - i * 0.01, 0.01);
    rib.rotation.z = side * (0.9 - i * 0.12);
    g.add(rib);
  }
  const claw = mesh(new THREE.ConeGeometry(0.018, 0.05, 5), bone, side * span * 0.95, big ? 0.16 : 0.06, 0);
  claw.rotation.z = side * 0.8;
  g.add(claw);
  return g;
}

function dressDragon(ctx) {
  const { head, body, hr, fz, hipY, br, fur, light, ink, spec, torsoY } = ctx;
  muzzle(head, fz, light, ink, 0.13, 0.72);
  for (let i = 0; i < 3; i++) {
    const ridge = mesh(new THREE.SphereGeometry(0.028, 8, 6), light, 0, 0.02 - i * 0.01, fz + 0.08 + i * 0.04);
    ridge.scale.set(0.7, 0.45, 1.1);
    head.add(ridge);
  }
  [-1, 1].forEach(s => {
    const horn = mesh(new THREE.ConeGeometry(0.042, 0.28, 8), mat('#e8d7b0', { roughness: 0.45 }), s * hr * 0.4, hr * 0.98, -0.02);
    horn.rotation.z = -s * 0.32;
    horn.rotation.x = -0.5;
    head.add(horn);
    const cheekHorn = mesh(new THREE.ConeGeometry(0.02, 0.08, 6), mat('#e8d7b0'), s * hr * 0.7, -0.02, fz * 0.4);
    cheekHorn.rotation.z = s * 1.1;
    head.add(cheekHorn);
  });
  addFaceEyes(head, { x: 0.11, y: 0.07, z: fz + 0.02, iris: '#d4a017', scale: 1.15, mood: moodOf(spec), kind: eyeKindOf(spec, 'slit') });
  mouthArc(head, fz + 0.1, ink, (spec.features.mouth && spec.features.mouth.kind) || 'smile');
  const tail = new THREE.Group();
  tail.position.set(0, hipY, -br * 0.7);
  for (let i = 0; i < 5; i++) {
    const seg = mesh(new THREE.SphereGeometry(0.072 - i * 0.01, 10, 8), i % 2 ? light : fur, 0, -0.018 * i, -0.1 - i * 0.085);
    tail.add(seg);
    if (i < 4) {
      const spike = mesh(new THREE.ConeGeometry(0.018, 0.05, 5), mat('#e8d7b0'), 0, 0.05 - i * 0.015, -0.1 - i * 0.085);
      tail.add(spike);
    }
  }
  const tip = mesh(new THREE.ConeGeometry(0.042, 0.12, 6), mat('#e8d7b0'), 0, -0.08, -0.54);
  tip.rotation.x = Math.PI / 2;
  tail.add(tip);
  body.add(tail);
  ctx.tail = tail;
  for (let i = 0; i < 4; i++) body.add(mesh(new THREE.SphereGeometry(0.055, 10, 8), light, 0, (torsoY || hipY + 0.3) - 0.08 + i * 0.09, br * 0.72));
  const wingCol = (spec.features.wings && spec.features.wings.colour) || spec.colours.body || '#3f8f62';
  [-1, 1].forEach(s => {
    const w = ribbedWing(s, wingCol, true);
    w.position.set(s * br * 0.55, (torsoY || 0.7) + 0.08, -br * 0.72);
    body.add(w);
  });
  ctx.customWings = true;
}

function dressRobot(ctx) {
  const { head, body, hr, fz, fur, torsoY, br, spec } = ctx;
  const plate = mesh(new THREE.SphereGeometry(hr * 1.02, 32, 22), fur);
  plate.scale.set(1.08, 0.92, 1.02);
  head.add(plate);
  head.add(mesh(new THREE.CylinderGeometry(hr * 0.92, hr * 0.92, 0.03, 28), mat('#d8dee6', { metalness: 0.7, roughness: 0.25 }), 0, hr * 0.72, 0));
  const visorCol = (spec.colours && (spec.colours.visor || spec.colours.accent)) || '#5ff8ff';
  const visor = mesh(new THREE.CapsuleGeometry(0.04, hr * 1.05, 6, 12), mat(visorCol, { emissive: visorCol, emissiveIntensity: 0.85, metalness: 0.45, roughness: 0.16 }), 0, 0.03, fz + 0.02);
  visor.rotation.z = Math.PI / 2;
  head.add(visor);
  [-1, 1].forEach(s => {
    head.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 8), mat('#8a9098', { metalness: 0.75, roughness: 0.28 }), s * hr * 0.42, hr + 0.1, 0));
    head.add(mesh(new THREE.SphereGeometry(0.028, 10, 8), mat(s < 0 ? '#ff5470' : '#5ff8ff', { emissive: s < 0 ? '#ff5470' : '#5ff8ff', emissiveIntensity: 0.9 }), s * hr * 0.42, hr + 0.2, 0));
  });
  const core = mesh(new THREE.SphereGeometry(0.07, 16, 12), mat('#5ff8ff', { emissive: '#3ad0e0', emissiveIntensity: 1.1, roughness: 0.2, metalness: 0.3 }), 0, (torsoY || 0.7), br * 0.78);
  core.name = 'robot-core';
  body.add(core);
  for (let i = 0; i < 3; i++) body.add(mesh(new THREE.BoxGeometry(br * 1.5, 0.012, 0.02), mat('#2a3038', { metalness: 0.6, roughness: 0.35 }), 0, (torsoY || 0.7) + 0.12 - i * 0.1, br * 0.7));
}

function dressAlien(ctx) {
  const { head, hr, fz, ink } = ctx;
  head.scale.set(1.05, 1.18, 0.95);
  [-1, 1].forEach(s => {
    const eye = mesh(new THREE.SphereGeometry(0.085, 14, 10), ink, s * 0.11, 0.04, fz * 0.75);
    eye.scale.set(0.7, 1.28, 0.45);
    eye.rotation.z = s * 0.4;
    eye.add(mesh(new THREE.SphereGeometry(0.018, 8, 6), new THREE.MeshBasicMaterial({ color: '#9dffd0' }), 0.01, 0.02, 0.04));
    head.add(eye);
  });
}

function dressSkeleton(ctx) {
  const { head, hr, fz, ink } = ctx;
  [-1, 1].forEach(s => {
    head.add(mesh(new THREE.SphereGeometry(0.058, 10, 8), ink, s * 0.09, 0.04, fz * 0.85));
    head.add(mesh(new THREE.SphereGeometry(0.016, 8, 6), mat('#7dffd8', { emissive: '#3dffb0', emissiveIntensity: 0.6 }), s * 0.09, 0.045, fz * 0.95));
  });
  head.add(mesh(new THREE.ConeGeometry(0.03, 0.05, 4), ink, 0, -0.05, fz));
  const jaw = mesh(new THREE.SphereGeometry(hr * 0.62, 12, 8), mat('#ecebe4'), 0, -hr * 0.48, 0.04);
  jaw.scale.set(1, 0.45, 0.9);
  head.add(jaw);
}

function dressHuman(ctx) {
  const { head, hr, fz, fur, spec, ink } = ctx;
  [-1, 1].forEach(s => head.add(mesh(new THREE.SphereGeometry(0.048, 10, 8), fur, s * hr * 0.95, 0, 0)));
  addFaceEyes(head, { x: 0.09, y: 0.04, z: fz - 0.01, iris: '#3a5a8a', scale: 1, mood: moodOf(spec), kind: eyeKindOf(spec) });
  mouthArc(head, fz, ink, (spec.features.mouth && spec.features.mouth.kind) || 'smile');
}

function dressSnail(ctx) {
  const { head, body, hr, fz, fur, light, ink } = ctx;
  [-1, 1].forEach(s => {
    const stalk = mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.16, 6), fur, s * 0.06, hr * 0.7, 0.04);
    stalk.add(mesh(new THREE.SphereGeometry(0.035, 10, 8), ink, 0, 0.1, 0));
    head.add(stalk);
  });
  const shell = mesh(new THREE.SphereGeometry(0.22, 16, 12), light, 0, 0.55, -0.16);
  shell.scale.set(1, 0.9, 0.8);
  body.add(shell);
  body.add(mesh(new THREE.TorusGeometry(0.1, 0.025, 8, 18), fur, 0.02, 0.55, -0.02));
  void fz;
}

function dressHare(ctx) {
  buildHareEars(ctx.head, { hr: ctx.hr, fur: ctx.fur, inner: mat('#e7a0b0', { roughness: 0.55 }) });
  buildHareFace(ctx.head, { hr: ctx.hr, fz: ctx.fz, fur: ctx.fur, light: ctx.light, ink: ctx.ink, spec: ctx.spec });
  buildHarePaws(ctx.arms, ctx.legs, ctx.fur, ctx.light);
  ctx.tail = buildHareTail(ctx.body, { hipY: ctx.hipY, br: ctx.br, fur: ctx.fur, light: ctx.light });
}

const DRESSERS = {
  hare: dressHare,
  bear: dressBear,
  cat: dressCat,
  tiger: dressCat,
  dog: dressDog,
  frog: dressFrog,
  ape: dressApe,
  bird: dressBird,
  dragon: dressDragon,
  robot: dressRobot,
  alien: dressAlien,
  skeleton: dressSkeleton,
  human: dressHuman,
  snail: dressSnail
};

export function dressSpecies(type, ctx) {
  const fn = DRESSERS[type];
  if (fn) fn(ctx);
  return ctx.tail || null;
}

export function speciesOwnsFace(type) {
  return !!DRESSERS[type];
}

export function speciesOwnsWings(type) {
  return type === 'dragon';
}

/** Named attachment points so hats, shades, wings, and held items sit on every species. */
export function mountAnchors(root, { head, body, arms, hr, br, fz, type }) {
  const hat = new THREE.Group(); hat.name = 'hatAnchor';
  const eye = new THREE.Group(); eye.name = 'eyeAnchor';
  const back = new THREE.Group(); back.name = 'backAnchor';
  const tailA = new THREE.Group(); tailA.name = 'tailAnchor';
  const hand = new THREE.Group(); hand.name = 'handAnchor';
  const hatY = {
    hare: hr * 1.02, bear: hr * 0.92, frog: hr * 0.78, bird: hr * 0.88, dragon: hr * 0.78,
    alien: hr * 0.98, robot: hr * 0.92, cat: hr * 0.86, dog: hr * 0.9, tiger: hr * 0.86
  }[type] ?? hr * 0.9;
  hat.position.set(0, hatY, type === 'frog' ? 0.06 : type === 'dog' ? -0.02 : 0);
  eye.position.set(0, type === 'frog' ? hr * 0.42 : 0.045, fz + 0.03);
  back.position.set(0, 0.16, -br * 0.88);
  tailA.position.set(0, 0.05, -br * 0.92);
  head.add(hat, eye);
  body.add(back, tailA);
  if (arms && arms[1]) arms[1].add(hand);
  root.userData.hatAnchor = hat;
  root.userData.eyeAnchor = eye;
  root.userData.backAnchor = back;
  root.userData.handAnchor = hand;
  root.userData.tailAnchor = tailA;
  return root.userData;
}

const HAT_SCALE = {
  hare: 0.56, bear: 0.78, frog: 0.62, dragon: 0.7, cat: 0.68, tiger: 0.68,
  dog: 0.58, bird: 0.7, robot: 0.82, alien: 0.8
};

export function seatOnAnchors(root) {
  const spec = root.userData.spec || {};
  const type = spec.type;
  const variant = spec.variant;
  const hat = root.getObjectByName('headwear');
  if (hat && root.userData.hatAnchor && hat.parent !== root.userData.hatAnchor) {
    root.userData.hatAnchor.add(hat);
    hat.position.set(0, 0, type === 'frog' ? 0.08 : 0.01);
    let sc = HAT_SCALE[type] ?? 0.86;
    if (variant === 'fox') sc = hat.userData.kind === 'helmet' ? 0.5 : 0.62;
    if (hat.userData.kind === 'crown') sc = type === 'frog' ? 1.12 : Math.min(sc, 0.78);
    if (hat.userData.kind === 'wizard') sc = type === 'dog' ? 0.78 : Math.min(Math.max(sc, 0.62), 0.74);
    if (type === 'frog') hat.position.y = 0.24;
    if (hat.userData.kind === 'halo') sc = Math.max(sc, 0.9);
    if (hat.userData.kind === 'wizard' || hat.userData.kind === 'cowboy') sc *= 0.95;
    hat.scale.setScalar(sc);
  }
  const eyes = root.getObjectByName('eyewear');
  if (eyes && root.userData.eyeAnchor && eyes.parent !== root.userData.eyeAnchor) {
    root.userData.eyeAnchor.add(eyes);
    eyes.position.set(0, type === 'frog' ? 0.02 : 0, 0.01);
    if (type === 'frog') eyes.scale.setScalar(1.15);
    if (type === 'hare' || variant === 'fox') eyes.scale.setScalar(0.9);
  }
  const wings = [];
  root.traverse(o => { if (o.name === 'ability-wings') wings.push(o); });
  wings.forEach(o => {
    if (root.userData.backAnchor && o.parent !== root.userData.backAnchor && type !== 'dragon') {
      const x = o.position.x;
      root.userData.backAnchor.add(o);
      o.position.set(x, 0.05, 0);
    }
  });
}

export function applyPattern(body, spec, br, torsoY) {
  const p = spec && spec.features && spec.features.pattern;
  const stripes = (spec && (spec.type === 'tiger' || (p && p.kind === 'stripes')));
  const spots = p && (p.kind === 'spots' || p.kind === 'polka');
  if (stripes) {
    const ink = mat((p && p.colour) || '#2a2118', { roughness: 0.8 });
    for (let i = 0; i < 4; i++) {
      const s = mesh(new THREE.TorusGeometry(br * 0.95, 0.015, 6, 20), ink, 0, torsoY + 0.12 - i * 0.09, 0);
      s.rotation.x = Math.PI / 2;
      body.add(s);
    }
  }
  if (spots) {
    const dot = mat((p && p.colour) || '#3a6fd8', { roughness: 0.7 });
    [[-0.08, 0.06], [0.1, -0.02], [-0.02, -0.1], [0.06, 0.12], [-0.1, -0.08]].forEach(([x, y]) => {
      const d = mesh(new THREE.SphereGeometry(0.032, 8, 6), dot, x, torsoY + y, br * 0.85);
      d.scale.z = 0.4;
      body.add(d);
    });
  }
}

export function applyAura(root, spec) {
  const aura = spec && spec.features && spec.features.aura;
  if (!aura) return null;
  const col = aura.colour || '#7dffd8';
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.38, 0.48, 32),
    new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.45, toneMapped: false, side: THREE.DoubleSide, depthWrite: false })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  ring.name = 'trait-aura';
  root.add(ring);
  const sparks = new THREE.Group();
  sparks.name = 'trait-aura-sparks';
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), new THREE.MeshBasicMaterial({ color: col, toneMapped: false }));
    p.userData.a = i / 8 * Math.PI * 2;
    sparks.add(p);
  }
  root.add(sparks);
  root.userData.traitAura = ring;
  root.userData.traitSparks = sparks;
  return ring;
}

export function tickAura(root, t) {
  const ring = root && root.userData && root.userData.traitAura;
  if (!ring) return;
  const reduce = typeof window !== 'undefined' && typeof window.__reduceMotion === 'function' && window.__reduceMotion();
  ring.material.opacity = reduce ? 0.35 : 0.32 + 0.16 * Math.sin(t * 2.2);
  if (!reduce) ring.rotation.z = t * 0.4;
  const sparks = root.userData.traitSparks;
  if (sparks && !reduce) {
    sparks.children.forEach((p, i) => {
      const a = p.userData.a + t * 0.8;
      p.position.set(Math.cos(a) * 0.42, 0.2 + 0.15 * Math.sin(t * 2 + i), Math.sin(a) * 0.42);
    });
  } else if (sparks) sparks.visible = false;
}

export function tickCollectibleIdle(root, t) {
  const reduce = typeof window !== 'undefined' && typeof window.__reduceMotion === 'function' && window.__reduceMotion();
  if (reduce || !root) return;
  const body = root.userData.body || root.children[0];
  if (body) {
    const breath = 1 + Math.sin(t * 1.7) * 0.012;
    body.scale.y = breath;
  }
  const core = root.getObjectByName('robot-core');
  if (core && core.material) core.material.emissiveIntensity = 0.85 + 0.35 * Math.sin(t * 3);
}

export const SPECIES_BUILDERS = {
  hare: { ears: buildHareEars, face: buildHareFace, paws: buildHarePaws, tail: buildHareTail, hat: placeHareHat }
};

export function speciesBuilder(type) {
  return SPECIES_BUILDERS[type] || null;
}

export function registeredSpecies() {
  return Object.keys(SPECIES_PROFILES);
}

export function traitChips(spec) {
  if (!spec) return [];
  const chips = [];
  const type = spec.type === 'capsule' ? 'B34N5 bean' : (spec.variant ? `${spec.variant}` : spec.type);
  if (type) chips.push({ slot: 'species', label: `Species → ${type}` });
  const F = spec.features || {};
  const order = ['headwear', 'eyewear', 'eyes', 'mouth', 'clothes', 'neckwear', 'wings', 'aura', 'pattern', 'horns', 'held', 'weapon'];
  order.forEach(slot => {
    const f = F[slot];
    if (f && f.kind) chips.push({ slot, label: `${slot} → ${f.kind}` });
  });
  if (spec.material) chips.push({ slot: 'material', label: `material → ${spec.material}` });
  if (spec.colours && spec.colours.body) chips.push({ slot: 'colour', label: `coat → ${spec.colours.body}` });
  (spec.matched || []).forEach(m => {
    if (!chips.some(c => c.label.includes(String(m).split(':')[1] || m))) {
      chips.push({ slot: 'match', label: String(m).replace(':', ' → ') });
    }
  });
  return chips.slice(0, 12);
}

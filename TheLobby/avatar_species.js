// © B34N5 2026. All rights reserved.
// Trait Builder v2.0 modular species silhouettes for The Lobby.
// Every mesh is original procedural geometry. No collection artwork or logos.
import * as THREE from './lib/three.module.js';

export const AVATAR_PIPELINE_VERSION = 'v2.0';

const mesh = (g, m, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  return o;
};
const mat = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.62, metalness: 0.04 }, o));

// Proportions consumed by the shared upright rig. Species dressers add the unmistakable parts.
export const SPECIES_PROFILES = {
  bear:     { head: 0.32, body: [0.34, 0.36], ears: 'bear', snout: 0.14, tail: 0.09, eye: 'dot' },
  tiger:    { head: 0.29, body: [0.27, 0.36], ears: 'point', snout: 0.12, tail: 'long', eye: 'dot', stripes: 1 },
  cat:      { head: 0.28, body: [0.22, 0.32], ears: 'cat', snout: 0.08, tail: 'long', eye: 'big', whisk: 1 },
  dog:      { head: 0.28, body: [0.26, 0.34], ears: 'dog', snout: 0.14, tail: 0.1, eye: 'dot' },
  ape:      { head: 0.30, body: [0.34, 0.38], ears: 'side', snout: 0.16, tail: 0, eye: 'dot', longArms: 1, brow: 1, muzzle: 1 },
  bird:     { head: 0.26, body: [0.28, 0.32], ears: null, snout: 'beak', tail: 'fan', eye: 'big', smallWings: 1 },
  frog:     { head: 0.34, body: [0.32, 0.26], ears: null, snout: 0, tail: 0, eye: 'frog' },
  hare:     { head: 0.27, body: [0.24, 0.34], ears: 'hare', snout: 0.11, tail: 'puff', eye: 'big', whisk: 1 },
  dragon:   { head: 0.28, body: [0.28, 0.36], ears: null, snout: 0.16, tail: 'dragon', eye: 'slit', smallWings: 1 },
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

/** Tall hare ears with inner-ear colour, angled slightly outward. */
export function buildHareEars(head, { hr, fur, inner }) {
  const ears = [];
  [-1, 1].forEach(s => {
    const ear = new THREE.Group();
    ear.userData.ear = 1;
    ear.userData.species = 'hare';
    ear.position.set(s * hr * 0.46, hr * 0.78, -0.03);
    ear.rotation.z = -s * 0.28;
    ear.rotation.x = -0.16;
    const outer = mesh(new THREE.CapsuleGeometry(0.048, 0.36, 6, 12), fur, 0, 0.2, 0);
    outer.scale.set(0.82, 1, 0.52);
    const inn = mesh(new THREE.CapsuleGeometry(0.028, 0.28, 5, 10), inner, 0, 0.19, 0.02);
    inn.scale.set(0.68, 1, 0.32);
    ear.add(outer, inn);
    head.add(ear);
    ears.push(ear);
  });
  return ears;
}

export function buildHareFace(head, { hr, fz, fur, light, ink }) {
  const snout = tag(mesh(new THREE.SphereGeometry(0.09, 20, 14), light, 0, -0.05, fz + 0.02), 'hare');
  snout.scale.set(1.05, 0.78, 1.35);
  head.add(snout);
  const nose = mesh(new THREE.SphereGeometry(0.028, 12, 10), ink, 0, -0.03, fz + 0.12);
  nose.scale.set(1.15, 0.8, 0.9);
  head.add(nose);
  [-1, 1].forEach(s => {
    const cheek = mesh(new THREE.SphereGeometry(0.07, 16, 12), light, s * hr * 0.55, -0.06, fz * 0.55);
    cheek.scale.set(0.9, 0.75, 0.7);
    head.add(cheek);
  });
  head.add(mesh(new THREE.BoxGeometry(0.012, 0.03, 0.01), ink, 0, -0.07, fz + 0.11));
}

export function buildHarePaws(arms, legs, fur, pad) {
  const dress = (limb, front) => {
    const paw = new THREE.Group();
    paw.position.set(0, front ? -0.28 : -0.34, 0.03);
    paw.userData.species = 'hare';
    const body = mesh(new THREE.SphereGeometry(front ? 0.055 : 0.07, 14, 10), fur);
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
  tail.position.set(0, hipY + 0.08, -br * 0.95);
  tail.userData.species = 'hare';
  tail.add(mesh(new THREE.SphereGeometry(0.09, 16, 12), light, 0, 0.02, -0.02));
  tail.add(mesh(new THREE.SphereGeometry(0.06, 12, 10), fur, 0.04, 0.05, -0.04));
  tail.add(mesh(new THREE.SphereGeometry(0.055, 12, 10), light, -0.035, 0.0, -0.05));
  body.add(tail);
  return tail;
}

export function placeHareHat(hat, hr) {
  if (!hat) return;
  hat.position.y = hr * 0.94;
  hat.position.z = 0.01;
  hat.scale.setScalar(0.62);
  hat.userData.hareSeat = 1;
}

function roundEars(head, hr, fur, inner, scale = 1) {
  [-1, 1].forEach(s => {
    const ear = new THREE.Group();
    ear.userData.ear = 1;
    ear.position.set(s * hr * 0.72, hr * 0.62, -0.02);
    const outer = mesh(new THREE.SphereGeometry(0.09 * scale, 16, 12), fur);
    outer.scale.set(1, 1.05, 0.55);
    const inn = mesh(new THREE.SphereGeometry(0.05 * scale, 12, 10), inner, 0, 0, 0.03);
    inn.scale.set(1, 1, 0.4);
    ear.add(outer, inn);
    head.add(ear);
  });
}

function pointEars(head, hr, fur, inner, tall = 0.2) {
  [-1, 1].forEach(s => {
    const ear = new THREE.Group();
    ear.userData.ear = 1;
    ear.position.set(s * hr * 0.55, hr * 0.78, -0.01);
    ear.rotation.z = -s * 0.28;
    const outer = mesh(new THREE.ConeGeometry(0.075, tall, 10), fur, 0, tall * 0.35, 0);
    const inn = mesh(new THREE.ConeGeometry(0.04, tall * 0.7, 8), inner, 0, tall * 0.32, 0.02);
    ear.add(outer, inn);
    head.add(ear);
  });
}

function muzzle(head, fz, light, ink, len = 0.12, wide = 1) {
  const sn = mesh(new THREE.SphereGeometry(len, 16, 12), light, 0, -0.05, fz + len * 0.35);
  sn.scale.set(wide, 0.75, 1.25);
  head.add(sn);
  head.add(mesh(new THREE.SphereGeometry(len * 0.28, 10, 8), ink, 0, -0.02, fz + len * 1.15));
}

function dressBear(ctx) {
  const { head, hr, fz, fur, light, ink } = ctx;
  roundEars(head, hr, fur, light, 1.35);
  muzzle(head, fz, light, ink, 0.13, 1.15);
  [-1, 1].forEach(s => head.add(mesh(new THREE.SphereGeometry(0.06, 12, 10), light, s * hr * 0.5, -0.08, fz * 0.4)));
}

function dressCat(ctx) {
  const { head, hr, fz, fur, light, ink, spec } = ctx;
  pointEars(head, hr, fur, mat('#e7a0b0'), 0.22);
  muzzle(head, fz, light, ink, 0.08, 0.9);
}

function dressDog(ctx) {
  const { head, body, hr, fz, hipY, br, fur, light, dark, ink, spec } = ctx;
  const fox = spec.variant === 'fox';
  const wolf = spec.variant === 'wolf';
  if (fox || wolf) {
    pointEars(head, hr, fur, light, fox ? 0.34 : 0.26);
    head.children.filter(ch => ch.userData && ch.userData.ear).forEach((ear, i) => {
      ear.position.x = (i ? 1 : -1) * hr * 0.78;
      ear.position.y = hr * 0.55;
    });
  }
  else {
    [-1, 1].forEach(s => {
      const ear = new THREE.Group();
      ear.userData.ear = 1;
      ear.position.set(s * hr * 0.85, hr * 0.15, 0);
      const flap = mesh(new THREE.SphereGeometry(0.08, 14, 10), dark);
      flap.scale.set(0.45, 1.35, 0.7);
      ear.add(flap);
      head.add(ear);
    });
  }
  muzzle(head, fz, light, ink, fox ? 0.15 : 0.14, fox ? 0.75 : 1);
  if (fox || wolf) {
    const tail = new THREE.Group();
    tail.position.set(0, hipY + 0.06, -br * 0.9);
    const brush = mesh(new THREE.SphereGeometry(fox ? 0.11 : 0.08, 14, 10), fox ? light : fur, 0, 0.02, -0.12);
    brush.scale.set(0.7, 0.7, 1.6);
    tail.add(brush);
    if (fox) tail.add(mesh(new THREE.SphereGeometry(0.05, 10, 8), mat('#f4f0e6'), 0, 0.02, -0.24));
    body.add(tail);
    ctx.tail = tail;
  }
}

function dressFrog(ctx) {
  const { head, hr, fur, light, ink } = ctx;
  head.scale.set(1.22, 0.82, 1.02);
  [-1, 1].forEach(s => {
    const eye = mesh(new THREE.SphereGeometry(0.13, 16, 12), mat('#f7fff4'), s * 0.17, hr * 0.62, 0.1);
    eye.add(mesh(new THREE.SphereGeometry(0.055, 12, 10), ink, 0, 0.01, 0.09));
    eye.scale.set(1, 1.05, 0.85);
    head.add(eye);
  });
  const mouth = mesh(new THREE.TorusGeometry(0.08, 0.012, 6, 16, Math.PI), ink, 0, -0.08, hr * 0.7);
  mouth.rotation.x = Math.PI;
  head.add(mouth);
  void light;
}

function dressApe(ctx) {
  const { head, hr, fz, fur, light, dark, ink } = ctx;
  const brow = mesh(new THREE.BoxGeometry(hr * 1.4, 0.05, 0.08), dark, 0, hr * 0.22, fz);
  head.add(brow);
  muzzle(head, fz, light, ink, 0.15, 1.25);
  [-1, 1].forEach(s => head.add(mesh(new THREE.SphereGeometry(0.055, 12, 8), fur, s * hr * 0.95, 0, 0)));
}

function dressBird(ctx) {
  const { head, body, hr, fz, hipY, br, fur, spec } = ctx;
  const beakCol = spec.variant === 'duck' ? '#f0b429' : '#e09a2b';
  const beak = mesh(new THREE.ConeGeometry(spec.variant === 'duck' ? 0.07 : 0.05, spec.variant === 'duck' ? 0.14 : 0.16, 12), mat(beakCol), 0, -0.03, fz + 0.08);
  beak.rotation.x = Math.PI / 2;
  head.add(beak);
  if (spec.variant === 'owl') {
    [-1, 1].forEach(s => {
      const disc = mesh(new THREE.SphereGeometry(0.09, 14, 10), mat('#f3efe4'), s * 0.1, 0.04, fz * 0.7);
      disc.scale.set(1, 1.05, 0.35);
      head.add(disc);
    });
    [-1, 1].forEach(s => {
      const tuft = mesh(new THREE.ConeGeometry(0.035, 0.1, 6), fur, s * hr * 0.45, hr * 0.85, -0.02);
      tuft.rotation.z = -s * 0.3;
      head.add(tuft);
    });
  }
  const tail = new THREE.Group();
  tail.position.set(0, hipY + 0.02, -br * 0.85);
  for (let i = -2; i <= 2; i++) {
    const f = mesh(new THREE.SphereGeometry(0.05, 10, 8), fur, i * 0.035, 0.02, -0.08);
    f.scale.set(0.45, 0.25, 1.3);
    tail.add(f);
  }
  body.add(tail);
  ctx.tail = tail;
}

function dressDragon(ctx) {
  const { head, body, hr, fz, hipY, br, fur, light, ink } = ctx;
  muzzle(head, fz, light, ink, 0.18, 0.8);
  [-1, 1].forEach(s => {
    const horn = mesh(new THREE.ConeGeometry(0.04, 0.24, 7), mat('#e8d7b0'), s * hr * 0.38, hr * 0.95, -0.02);
    horn.rotation.z = -s * 0.28;
    horn.rotation.x = -0.55;
    head.add(horn);
  });
  const tail = new THREE.Group();
  tail.position.set(0, hipY, -br * 0.7);
  for (let i = 0; i < 4; i++) {
    const seg = mesh(new THREE.SphereGeometry(0.07 - i * 0.01, 10, 8), i % 2 ? light : fur, 0, -0.02 * i, -0.1 - i * 0.09);
    tail.add(seg);
  }
  const tip = mesh(new THREE.ConeGeometry(0.04, 0.1, 6), mat('#e8d7b0'), 0, -0.08, -0.48);
  tip.rotation.x = Math.PI / 2;
  tail.add(tip);
  body.add(tail);
  ctx.tail = tail;
  // belly plates
  for (let i = 0; i < 3; i++) body.add(mesh(new THREE.SphereGeometry(0.06, 10, 8), light, 0, hipY + 0.16 + i * 0.1, br * 0.7));
}

function dressRobot(ctx) {
  const { head, hr, fz, fur } = ctx;
  const plate = mesh(new THREE.BoxGeometry(hr * 1.7, hr * 1.45, hr * 1.5), fur);
  head.add(plate);
  const visor = mesh(new THREE.BoxGeometry(hr * 1.15, 0.07, 0.04), mat('#5ff8ff', { emissive: '#3ad0e0', emissiveIntensity: 0.7, metalness: 0.4, roughness: 0.2 }), 0, 0.02, fz);
  head.add(visor);
  head.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 6), mat('#8a9098', { metalness: 0.7 }), 0, hr + 0.08, 0));
  head.add(mesh(new THREE.SphereGeometry(0.03, 10, 8), mat('#ff5470', { emissive: '#ff5470', emissiveIntensity: 0.8 }), 0, hr + 0.16, 0));
}

function dressAlien(ctx) {
  const { head, hr, fz, ink } = ctx;
  head.scale.set(1.05, 1.15, 0.95);
  [-1, 1].forEach(s => {
    const eye = mesh(new THREE.SphereGeometry(0.08, 14, 10), ink, s * 0.11, 0.04, fz * 0.75);
    eye.scale.set(0.7, 1.25, 0.45);
    eye.rotation.z = s * 0.4;
    head.add(eye);
  });
}

function dressSkeleton(ctx) {
  const { head, hr, fz, ink } = ctx;
  [-1, 1].forEach(s => head.add(mesh(new THREE.SphereGeometry(0.055, 10, 8), ink, s * 0.09, 0.04, fz * 0.85)));
  head.add(mesh(new THREE.ConeGeometry(0.03, 0.05, 4), ink, 0, -0.05, fz));
  const jaw = mesh(new THREE.SphereGeometry(hr * 0.62, 12, 8), mat('#ecebe4'), 0, -hr * 0.48, 0.04);
  jaw.scale.set(1, 0.45, 0.9);
  head.add(jaw);
}

function dressHuman(ctx) {
  const { head, hr, fur } = ctx;
  [-1, 1].forEach(s => head.add(mesh(new THREE.SphereGeometry(0.045, 10, 8), fur, s * hr * 0.95, 0, 0)));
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
  const spiral = mesh(new THREE.TorusGeometry(0.1, 0.025, 8, 18), fur, 0.02, 0.55, -0.02);
  body.add(spiral);
  void fz;
}

function dressHare(ctx) {
  buildHareEars(ctx.head, { hr: ctx.hr, fur: ctx.fur, inner: mat('#e7a0b0', { roughness: 0.7 }) });
  buildHareFace(ctx.head, { hr: ctx.hr, fz: ctx.fz, fur: ctx.fur, light: ctx.light, ink: ctx.ink });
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

/** Named attachment points so hats, shades, wings, and held items sit on every species. */
export function mountAnchors(root, { head, body, arms, hr, br, fz, type }) {
  const hat = new THREE.Group(); hat.name = 'hatAnchor';
  const eye = new THREE.Group(); eye.name = 'eyeAnchor';
  const back = new THREE.Group(); back.name = 'backAnchor';
  const tailA = new THREE.Group(); tailA.name = 'tailAnchor';
  const hand = new THREE.Group(); hand.name = 'handAnchor';
  const hatY = { hare: hr * 0.62, bear: hr * 0.78, frog: hr * 0.72, bird: hr * 0.78, dragon: hr * 0.7, alien: hr * 0.9, robot: hr * 0.82, cat: hr * 0.7, dog: hr * 0.98 }[type] ?? hr * 0.8;
  hat.position.set(0, hatY, type === 'frog' ? 0.02 : 0);
  eye.position.set(0, type === 'frog' ? hr * 0.35 : 0.04, fz + 0.02);
  back.position.set(0, 0.15, -br * 0.85);
  tailA.position.set(0, 0.05, -br * 0.9);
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

export function seatOnAnchors(root) {
  const hat = root.getObjectByName('headwear');
  if (hat && root.userData.hatAnchor && hat.parent !== root.userData.hatAnchor) {
    root.userData.hatAnchor.add(hat);
    hat.position.set(0, 0, 0.01);
    if (root.userData.spec && root.userData.spec.type === 'hare') hat.scale.setScalar(0.62);
    else if (root.userData.spec && (root.userData.spec.type === 'dog' || root.userData.spec.variant === 'fox')) hat.scale.setScalar(0.46);
    else hat.scale.setScalar(Math.min(hat.scale.x || 1, 0.9));
  }
  const eyes = root.getObjectByName('eyewear');
  if (eyes && root.userData.eyeAnchor && eyes.parent !== root.userData.eyeAnchor) {
    root.userData.eyeAnchor.add(eyes);
    eyes.position.set(0, 0, 0);
  }
  const wings = [];
  root.traverse(o => { if (o.name === 'ability-wings') wings.push(o); });
  wings.forEach(o => {
    if (root.userData.backAnchor && o.parent !== root.userData.backAnchor) {
      const x = o.position.x;
      root.userData.backAnchor.add(o);
      o.position.set(x, 0.05, 0);
    }
  });
}

export function materialFor(kind, colour) {
  if (kind === 'gold') return mat(colour || '#e0b040', { metalness: 0.85, roughness: 0.28 });
  if (kind === 'metal') return mat(colour || '#b7c0c8', { metalness: 0.75, roughness: 0.3 });
  if (kind === 'neon') return mat(colour || '#9aa0a8', { emissive: colour || '#7dffd8', emissiveIntensity: 0.35, roughness: 0.45 });
  if (kind === 'fur') return mat(colour || '#c4a07a', { roughness: 0.92, metalness: 0 });
  return null;
}

export function applyPattern(body, spec, br, torsoY) {
  const p = spec && spec.features && spec.features.pattern;
  const stripes = (spec && (spec.type === 'tiger' || (p && p.kind === 'stripes')));
  const spots = p && (p.kind === 'spots' || p.kind === 'polka');
  if (stripes) {
    const ink = mat((p && p.colour) || '#2a2118', { roughness: 0.8 });
    for (let i = 0; i < 3; i++) {
      const s = mesh(new THREE.TorusGeometry(br * 0.95, 0.016, 6, 20), ink, 0, torsoY + 0.1 - i * 0.1, 0);
      s.rotation.x = Math.PI / 2;
      body.add(s);
    }
  }
  if (spots) {
    const dot = mat((p && p.colour) || '#3a6fd8', { roughness: 0.7 });
    [[-0.08, 0.06], [0.1, -0.02], [-0.02, -0.1], [0.06, 0.12]].forEach(([x, y]) => {
      const d = mesh(new THREE.SphereGeometry(0.035, 8, 6), dot, x, torsoY + y, br * 0.85);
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
    new THREE.RingGeometry(0.38, 0.46, 28),
    new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.45, toneMapped: false, side: THREE.DoubleSide, depthWrite: false })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  ring.name = 'trait-aura';
  root.add(ring);
  root.userData.traitAura = ring;
  return ring;
}

export function tickAura(root, t) {
  const ring = root && root.userData && root.userData.traitAura;
  if (!ring) return;
  const reduce = typeof window !== 'undefined' && typeof window.__reduceMotion === 'function' && window.__reduceMotion();
  ring.material.opacity = reduce ? 0.35 : 0.32 + 0.16 * Math.sin(t * 2.2);
  if (!reduce) ring.rotation.z = t * 0.4;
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

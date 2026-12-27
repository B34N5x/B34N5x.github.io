// © B34N5 2026. All rights reserved.
// Modular procedural species builders for The Lobby avatar pipeline.
// Each species is original geometry only — no collection artwork.
import * as THREE from './lib/three.module.js';

export const AVATAR_PIPELINE_VERSION = 'v1.1';

const mesh = (g, m, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  return o;
};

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

/** Sculpted hare snout, nose, and cheek puffs. */
export function buildHareFace(head, { hr, fz, fur, light, ink }) {
  const snout = mesh(new THREE.SphereGeometry(0.09, 20, 14), light, 0, -0.05, fz + 0.02);
  snout.scale.set(1.05, 0.78, 1.35);
  snout.userData.species = 'hare';
  head.add(snout);
  const nose = mesh(new THREE.SphereGeometry(0.028, 12, 10), ink, 0, -0.03, fz + 0.12);
  nose.scale.set(1.15, 0.8, 0.9);
  head.add(nose);
  [-1, 1].forEach(s => {
    const cheek = mesh(new THREE.SphereGeometry(0.07, 16, 12), light, s * hr * 0.55, -0.06, fz * 0.55);
    cheek.scale.set(0.9, 0.75, 0.7);
    head.add(cheek);
  });
  // split lip hint under the nose
  head.add(mesh(new THREE.BoxGeometry(0.012, 0.03, 0.01), ink, 0, -0.07, fz + 0.11));
}

/** Wider hare paws on the existing limb pivots. */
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

/** Fluffy cottontail made of overlapping fur puffs. */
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

/**
 * Seat a hat on the crown, between the tall hare ears.
 * The shared hat builder places headwear near the head centre; hares need the
 * brim on top of the skull so the ears stay visible on both sides.
 */
export function placeHareHat(hat, hr) {
  if (!hat) return;
  hat.position.y = hr * 0.94;
  hat.position.z = 0.01;
  hat.scale.setScalar(0.62);
  hat.userData.hareSeat = 1;
}

// Per-species builders. A later pipeline version can replace one entry, or point
// it at a .glb loader, without changing trait reads or hat/accessory slots.
export const SPECIES_BUILDERS = {
  hare: {
    ears: buildHareEars,
    face: buildHareFace,
    paws: buildHarePaws,
    tail: buildHareTail,
    hat: placeHareHat
  }
};

export function speciesBuilder(type) {
  return SPECIES_BUILDERS[type] || null;
}

export function registeredSpecies() {
  return Object.keys(SPECIES_BUILDERS);
}

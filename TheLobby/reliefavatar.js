// © B34N5 2026. All rights reserved.
// Trait Builder v4.0 Art-Match Relief figurine. Uses the wearer's own runtime art only.
import * as THREE from './lib/three.module.js';
import { RoundedBoxGeometry } from './lib/addons/geometries/RoundedBoxGeometry.js';
import { luminanceMaps, proceduralSampleArt } from './nftpalette.js?v=3';
import { sculptHeadGeometry } from './avatar_species.js?v=17';

function mat(color, extra = {}) {
  return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.42, metalness: 0.12 }, extra));
}

function artSource(spec) {
  if (spec && spec.artCanvas) return spec.artCanvas;
  if (spec && spec.paletteBlocked) {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const g = c.getContext('2d');
    const pal = (spec && spec.artPalette) || {};
    g.fillStyle = pal.bg || '#1a1430'; g.fillRect(0, 0, 128, 128);
    g.fillStyle = pal.torso || '#4a5568'; g.fillRect(28, 62, 72, 48);
    g.fillStyle = pal.head || '#c4a07a'; g.beginPath(); g.arc(64, 48, 26, 0, Math.PI * 2); g.fill();
    return c;
  }
  if (spec && spec.artImage && (spec.artImage.width || spec.artImage.naturalWidth)) return spec.artImage;
  return proceduralSampleArt((spec && spec.seed) || 'B34N5', spec);
}

export function buildReliefAvatar(spec = {}) {
  const pal = spec.artPalette || {};
  const head = pal.head || (spec.colours && spec.colours.body) || '#c4a07a';
  const torso = pal.torso || (spec.colours && spec.colours.clothes) || head;
  const accent = pal.accent || (spec.colours && spec.colours.accent) || '#7fe6ff';
  const bg = pal.bg || '#1a1430';
  const root = new THREE.Group();
  root.userData.spec = spec;
  root.userData.pipelineVersion = 'v4.0';
  root.userData.renderMode = 'relief';

  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.1, 36), mat('#161226', { roughness: 0.38, metalness: 0.28 }));
  ped.position.y = 0.05;
  root.add(ped);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.016, 10, 40), new THREE.MeshStandardMaterial({ color: bg, emissive: bg, emissiveIntensity: 0.55, roughness: 0.3, metalness: 0.2 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.11;
  root.add(rim);

  const body = new THREE.Group();
  body.name = 'torsoPivot';
  root.add(body);
  const torsoMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.28, 8, 20), mat(torso, { roughness: 0.55 }));
  torsoMesh.position.y = 0.42;
  body.add(torsoMesh);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.1, 18), mat(head, { roughness: 0.5 }));
  neck.position.y = 0.66;
  body.add(neck);
  const headPivot = new THREE.Group();
  headPivot.name = 'headPivot';
  headPivot.position.y = 0.82;
  body.add(headPivot);
  const skull = new THREE.Mesh(sculptHeadGeometry(0.16), mat(head, { roughness: 0.48 }));
  skull.scale.set(1.05, 0.95, 0.95);
  headPivot.add(skull);
  [-1, 1].forEach(s => {
    const legPivot = new THREE.Group();
    legPivot.name = s < 0 ? 'legPivotL' : 'legPivotR';
    legPivot.position.set(s * 0.09, 0.28, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.16, 6, 12), mat(torso, { roughness: 0.6 }));
    leg.position.y = -0.08;
    legPivot.add(leg);
    body.add(legPivot);
    const armPivot = new THREE.Group();
    armPivot.name = s < 0 ? 'armPivotL' : 'armPivotR';
    armPivot.position.set(s * 0.26, 0.5, 0);
    armPivot.rotation.z = s * 0.35;
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.16, 6, 12), mat(head, { roughness: 0.55 }));
    arm.position.y = -0.08;
    armPivot.add(arm);
    body.add(armPivot);
  });

  const plaque = new THREE.Group();
  plaque.name = 'reliefPlaque';
  plaque.position.set(0, 0.86, 0.22);
  body.add(plaque);
  const frame = new THREE.Mesh(new RoundedBoxGeometry(0.78, 0.9, 0.08, 4, 0.045), mat(accent, { metalness: 0.55, roughness: 0.22, emissive: accent, emissiveIntensity: 0.16 }));
  plaque.add(frame);

  const source = artSource(spec);
  const maps = luminanceMaps(source, 128);
  const artTex = new THREE.CanvasTexture(maps ? maps.art : source);
  artTex.colorSpace = THREE.SRGBColorSpace;
  artTex.anisotropy = 4;
  const bumpTex = maps ? new THREE.CanvasTexture(maps.bump) : null;
  if (bumpTex) bumpTex.colorSpace = THREE.NoColorSpace;

  const geo = new THREE.PlaneGeometry(0.66, 0.78, 56, 64);
  if (maps) {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = (pos.getX(i) / 0.66) + 0.5;
      const v = (pos.getY(i) / 0.78) + 0.5;
      const x = Math.max(0, Math.min(maps.size - 1, Math.round(u * (maps.size - 1))));
      const y = Math.max(0, Math.min(maps.size - 1, Math.round((1 - v) * (maps.size - 1))));
      pos.setZ(i, maps.height[y * maps.size + x] * 0.09);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }
  const face = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    map: artTex,
    bumpMap: bumpTex,
    bumpScale: 0.45,
    roughness: 0.28,
    metalness: 0.18,
    emissive: '#101018',
    emissiveIntensity: 0.08
  }));
  face.position.z = 0.05;
  plaque.add(face);

  const glow = new THREE.PointLight(accent, 0.7, 1.6, 2);
  glow.position.set(0, 0.9, 0.45);
  root.add(glow);

  root.userData.animate = (t) => {
    body.position.y = Math.sin(t * 2) * 0.012;
    plaque.rotation.y = Math.sin(t * 0.7) * 0.04;
  };
  return root;
}

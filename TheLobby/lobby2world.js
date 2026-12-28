// © B34N5 2026. All rights reserved.
// The Lobby 2.0 visual draft: smooth architectural lounge replacing the outdoor plaza look.
import * as THREE from './lib/three.module.js';
import { RoundedBoxGeometry } from './lib/addons/geometries/RoundedBoxGeometry.js';
import { Reflector } from './lib/addons/objects/Reflector.js';
import { LOTS, inApt, inLot } from './world3.js?v=12';

const HALL = { x0: -31.2, x1: 35.2, z0: -35.2, z1: 43.2, y0: 0.35, ceil: 11.4 };
const KEEP_NAMES = new Set(['theportal', 'toolswall', 'lobby2', 'aiNote', 'wayfind']);

function tex(url, { srgb = false, rep = 1, aniso = 8 } = {}) {
  const t = new THREE.TextureLoader().load(url);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rep, rep);
  t.anisotropy = aniso;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function pbrSet(id, res, rep, extra = {}) {
  const base = `assets/polyhaven/textures/${id}/${id}`;
  const map = tex(`${base}_diff_${res}.jpg`, { srgb: true, rep });
  const normalMap = tex(`${base}_nor_gl_${res}.jpg`, { rep });
  const roughnessMap = tex(`${base}_rough_${res}.jpg`, { rep });
  const aoMap = tex(`${base}_ao_${res}.jpg`, { rep });
  return new THREE.MeshPhysicalMaterial({
    map, normalMap, roughnessMap, aoMap,
    roughness: 1, metalness: 0, envMapIntensity: 1.05,
    aoMapIntensity: 0.85, ...extra
  });
}

function mark(o) {
  o.userData.lobby2 = true;
  o.traverse?.(c => { c.userData.lobby2 = true; });
  return o;
}

function addMesh(group, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  group.add(m);
  return m;
}

function arch(group, mat, x, z, ry, width, height, thick = 0.28) {
  const g = new THREE.Group();
  g.position.set(x, HALL.y0, z);
  g.rotation.y = ry;
  const r = width / 2;
  const colH = height - r;
  const colGeo = new THREE.CylinderGeometry(thick, thick * 1.08, colH, 28);
  addMesh(g, colGeo, mat, -r, colH / 2, 0);
  addMesh(g, colGeo, mat, r, colH / 2, 0);
  const torus = new THREE.Mesh(new THREE.TorusGeometry(r, thick, 16, 48, Math.PI), mat);
  torus.position.set(0, colH, 0);
  torus.castShadow = torus.receiveShadow = true;
  g.add(torus);
  group.add(g);
  return g;
}

function column(group, mat, x, z, h = 10.4) {
  const shaft = addMesh(group, new THREE.CylinderGeometry(0.34, 0.4, h, 32), mat, x, HALL.y0 + h / 2, z);
  addMesh(group, new THREE.CylinderGeometry(0.52, 0.52, 0.18, 32), mat, x, HALL.y0 + 0.09, z);
  addMesh(group, new THREE.CylinderGeometry(0.5, 0.46, 0.22, 32), mat, x, HALL.y0 + h - 0.05, z);
  return shaft;
}

function sofa(group, fabric, metal, x, z, ry) {
  const g = new THREE.Group();
  g.position.set(x, HALL.y0, z);
  g.rotation.y = ry;
  addMesh(g, new RoundedBoxGeometry(2.4, 0.38, 0.92, 4, 0.12), fabric, 0, 0.34, 0);
  addMesh(g, new RoundedBoxGeometry(2.4, 0.62, 0.22, 4, 0.1), fabric, 0, 0.72, -0.36);
  addMesh(g, new RoundedBoxGeometry(0.22, 0.5, 0.92, 3, 0.08), fabric, -1.12, 0.58, 0);
  addMesh(g, new RoundedBoxGeometry(0.22, 0.5, 0.92, 3, 0.08), fabric, 1.12, 0.58, 0);
  [[-0.95, 0.32], [0.95, 0.32], [-0.95, -0.32], [0.95, -0.32]].forEach(([lx, lz]) => {
    addMesh(g, new THREE.CylinderGeometry(0.035, 0.04, 0.22, 12), metal, lx, 0.11, lz);
  });
  group.add(g);
}

function pedestal(group, metal, glass, x, z, labelTex) {
  const g = new THREE.Group();
  g.position.set(x, HALL.y0, z);
  addMesh(g, new THREE.CylinderGeometry(0.42, 0.5, 0.12, 32), metal, 0, 0.06, 0);
  addMesh(g, new THREE.CylinderGeometry(0.28, 0.34, 0.92, 32), metal, 0, 0.58, 0);
  addMesh(g, new THREE.CylinderGeometry(0.46, 0.46, 0.06, 32), metal, 0, 1.07, 0);
  const vitrine = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.38, 0.72, 32, 1, true),
    glass
  );
  vitrine.position.y = 1.46;
  g.add(vitrine);
  addMesh(g, new THREE.CylinderGeometry(0.4, 0.4, 0.04, 32), glass, 0, 1.84, 0);
  if (labelTex) {
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.16), new THREE.MeshBasicMaterial({ map: labelTex, transparent: true, toneMapped: false }));
    plate.position.set(0, 0.72, 0.35);
    g.add(plate);
  }
  group.add(g);
}

function canvasLabel(text, sub) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const q = c.getContext('2d');
  q.fillStyle = 'rgba(18,16,14,0.0)'; q.fillRect(0, 0, 512, 128);
  q.fillStyle = '#e8dcc8'; q.font = '700 42px system-ui,sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle';
  q.fillText(text, 256, 52);
  q.fillStyle = '#b9a890'; q.font = '500 22px system-ui,sans-serif'; q.fillText(sub, 256, 92);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function inKeepRegion(x, z) {
  if (inLot(x, z, 0.8) || inApt(x, z)) return true;
  if (x > LOTS.portal.x0 - 0.4 && x < LOTS.portal.x1 + 0.4 && z > LOTS.portal.z0 - 0.4 && z < LOTS.portal.z1 + 0.4) return true;
  if (x > 22 && x < 28 && z > -13 && z < -5) return true; // tools wall stand
  if (Math.hypot(x - 5, z - 5) < 1.4) return true; // kiosk
  return false;
}

function keepNode(o) {
  let p = o;
  while (p) {
    if (p.userData && (p.userData.lobby2 || p.userData.lobby2keep || p.userData.animate)) return true;
    if (p.name && KEEP_NAMES.has(p.name)) return true;
    p = p.parent;
  }
  if (o.isLight || o.isCamera) return true;
  const wp = new THREE.Vector3();
  o.getWorldPosition(wp);
  if (inKeepRegion(wp.x, wp.z) && wp.y < 9.5) return true;
  return false;
}

export function hideLegacyWorld(scene) {
  scene.traverse(o => {
    if (o === scene) return;
    if (keepNode(o)) { o.visible = true; return; }
    if (o.isMesh || o.isPoints || o.isLine || o.isSprite) o.visible = false;
  });
}

function restyleKeptRooms(scene, plaster, walnut) {
  scene.traverse(o => {
    if (!o.isMesh || o.userData.lobby2) return;
    const wp = new THREE.Vector3();
    o.getWorldPosition(wp);
    if (!inKeepRegion(wp.x, wp.z)) return;
    if (!o.material || Array.isArray(o.material)) return;
    const m = o.material;
    if (m.isMeshBasicMaterial && m.toneMapped === false) {
      // Keep Portal / Tools Wall readable; mute leftover arcade neon in the vista.
      if (!(wp.x < -18 || (wp.x > 22 && wp.z < -5))) o.visible = false;
      return;
    }
    if (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) {
      if (wp.y > 3.6) o.material = plaster;
      else if (m.metalness > 0.45) return;
      else o.material = walnut;
      o.receiveShadow = true;
    }
  });
}

export function buildLobby2World(scene, { FLOOR, colliders, quality = true }) {
  const group = new THREE.Group();
  group.name = 'lobby2';
  group.userData.lobby2 = true;

  const marbleRes = quality ? '2k' : '1k';
  const marble = pbrSet('marble_01', marbleRes, 10, {
    color: 0x2a2826, roughness: 0.46, metalness: 0.05, clearcoat: 0.28, clearcoatRoughness: 0.36, envMapIntensity: 0.72
  });
  const terrazzo = pbrSet('terrazzo_tiles', '1k', 14, {
    color: 0x5c5852, roughness: 0.5, metalness: 0.03, clearcoat: 0.18, clearcoatRoughness: 0.4
  });
  const plaster = pbrSet('plastered_wall_04', '1k', 4, { color: 0xc4b8a8, roughness: 0.9, metalness: 0.02, envMapIntensity: 0.42 });
  const walnut = pbrSet('walnut_veneer', '1k', 3, { color: 0x8a6244, roughness: 0.48, metalness: 0.06, clearcoat: 0.25, clearcoatRoughness: 0.4 });
  const metal = pbrSet('metal_plate_02', '1k', 2, {
    color: 0xb7b3aa, roughness: 0.32, metalness: 0.86, envMapIntensity: 1.35
  });
  const fabric = new THREE.MeshPhysicalMaterial({ color: 0x3d4a46, roughness: 0.78, metalness: 0.02, sheen: 0.6, sheenColor: new THREE.Color(0x8aa090), envMapIntensity: 0.4 });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xdde7ea, roughness: 0.06, metalness: 0.04,
    transparent: true, opacity: 0.28, envMapIntensity: 1.4, clearcoat: 1, clearcoatRoughness: 0.04, depthWrite: false
  });
  const cove = new THREE.MeshStandardMaterial({ color: 0xffe2b8, emissive: 0xffc98a, emissiveIntensity: 0.72, roughness: 0.4 });
  const ceilMat = plaster.clone(); ceilMat.color = new THREE.Color(0xcfc6ba);

  const w = HALL.x1 - HALL.x0, d = HALL.z1 - HALL.z0;
  const cx = (HALL.x0 + HALL.x1) / 2, cz = (HALL.z0 + HALL.z1) / 2;

  const floor = addMesh(group, new THREE.PlaneGeometry(w, d, 1, 1), marble, cx, FLOOR, cz, -Math.PI / 2);
  floor.castShadow = false;
  floor.userData.lobby2Floor = true;
  const aisle = addMesh(group, new THREE.PlaneGeometry(8.4, d - 4), terrazzo, 0, FLOOR + 0.008, cz, -Math.PI / 2);
  aisle.castShadow = false;

  let reflector = null;
  if (quality) {
    reflector = new Reflector(new THREE.PlaneGeometry(w - 1.2, d - 1.2), {
      clipBias: 0.003, textureWidth: 512, textureHeight: 512, color: 0x8a8680, multisample: 0
    });
    reflector.rotation.x = -Math.PI / 2;
    reflector.position.set(cx, FLOOR + 0.012, cz);
    reflector.material.transparent = true;
    reflector.material.depthWrite = false;
    reflector.material.fragmentShader = reflector.material.fragmentShader.replace(
      'gl_FragColor = vec4( blendOverlay( base.rgb, color ), 1.0 );',
      'gl_FragColor = vec4( blendOverlay( base.rgb, color ), 0.28 );'
    );
    reflector.material.needsUpdate = true;
    reflector.userData.lobby2 = true;
    group.add(reflector);
  }

  const wallH = HALL.ceil - FLOOR;
  const wallY = FLOOR + wallH / 2;
  addMesh(group, new THREE.BoxGeometry(w, wallH, 0.42), plaster, cx, wallY, HALL.z0);
  addMesh(group, new THREE.BoxGeometry(w, wallH, 0.42), plaster, cx, wallY, HALL.z1);
  addMesh(group, new THREE.BoxGeometry(0.42, wallH, d), plaster, HALL.x0, wallY, cz);
  addMesh(group, new THREE.BoxGeometry(0.42, wallH, d), plaster, HALL.x1, wallY, cz);
  addMesh(group, new THREE.BoxGeometry(w, 1.15, 0.08), walnut, cx, FLOOR + 0.58, HALL.z0 + 0.24);
  addMesh(group, new THREE.BoxGeometry(w, 1.15, 0.08), walnut, cx, FLOOR + 0.58, HALL.z1 - 0.24);
  addMesh(group, new THREE.BoxGeometry(0.08, 1.15, d), walnut, HALL.x0 + 0.24, FLOOR + 0.58, cz);
  addMesh(group, new THREE.BoxGeometry(0.08, 1.15, d), walnut, HALL.x1 - 0.24, FLOOR + 0.58, cz);

  const ceil = addMesh(group, new THREE.PlaneGeometry(w, d), ceilMat, cx, HALL.ceil, cz, Math.PI / 2);
  ceil.castShadow = false;
  for (let z = HALL.z0 + 6; z < HALL.z1 - 4; z += 8) {
    addMesh(group, new RoundedBoxGeometry(w - 1.2, 0.22, 0.38, 2, 0.06), walnut, cx, HALL.ceil - 0.18, z);
  }
  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(6.4, d - 10),
    new THREE.MeshPhysicalMaterial({ color: 0xf2efe6, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.42, emissive: 0xfff1d6, emissiveIntensity: 0.35 })
  );
  sky.rotation.x = Math.PI / 2;
  sky.position.set(0, HALL.ceil - 0.04, cz);
  group.add(sky);

  const coveN = addMesh(group, new THREE.BoxGeometry(w - 1.4, 0.06, 0.12), cove, cx, HALL.ceil - 0.42, HALL.z0 + 0.38);
  const coveS = addMesh(group, new THREE.BoxGeometry(w - 1.4, 0.06, 0.12), cove, cx, HALL.ceil - 0.42, HALL.z1 - 0.38);
  const coveW = addMesh(group, new THREE.BoxGeometry(0.12, 0.06, d - 1.4), cove, HALL.x0 + 0.38, HALL.ceil - 0.42, cz);
  const coveE = addMesh(group, new THREE.BoxGeometry(0.12, 0.06, d - 1.4), cove, HALL.x1 - 0.38, HALL.ceil - 0.42, cz);
  [coveN, coveS, coveW, coveE].forEach(m => { m.castShadow = false; });

  for (let z = -24; z <= 32; z += 8) {
    column(group, marble, -10.5, z);
    column(group, marble, 10.5, z);
  }
  arch(group, marble, 0, -18.4, 0, 8.6, 6.4, 0.26);
  arch(group, marble, 0, 18.6, 0, 8.6, 6.4, 0.26);
  arch(group, marble, -18.8, -12.2, Math.PI / 2, 7.4, 5.8, 0.24);
  arch(group, marble, 18.8, 0, Math.PI / 2, 7.4, 5.8, 0.24);

  sofa(group, fabric, metal, -6.4, 8.5, 0.2);
  sofa(group, fabric, metal, 6.4, 8.5, -0.2);
  sofa(group, fabric, metal, -6.2, -6.8, Math.PI + 0.15);
  sofa(group, fabric, metal, 6.2, -6.8, Math.PI - 0.15);

  const labels = [
    canvasLabel('XRPL', 'Showcase'),
    canvasLabel('THE LOBBY', 'B34N5'),
    canvasLabel('PORTAL', 'Directory')
  ];
  pedestal(group, metal, glass, -2.4, 1.2, labels[0]);
  pedestal(group, metal, glass, 0, 0.2, labels[1]);
  pedestal(group, metal, glass, 2.4, 1.2, labels[2]);

  const plaqueTex = canvasLabel('THE LOBBY', '© B34N5 2026');
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.9), new THREE.MeshBasicMaterial({ map: plaqueTex, transparent: true, toneMapped: false }));
  plaque.position.set(0, FLOOR + 3.4, HALL.z1 - 0.28);
  plaque.rotation.y = Math.PI;
  group.add(plaque);

  // Warm practicals + skylight key
  const skyLight = new THREE.SpotLight(0xfff1dc, quality ? 4.2 : 3.4, 42, 0.78, 0.62, 1.3);
  skyLight.position.set(0, HALL.ceil - 0.2, 2);
  skyLight.target.position.set(0, FLOOR, 2);
  skyLight.castShadow = quality;
  if (quality) { skyLight.shadow.mapSize.set(1024, 1024); skyLight.shadow.bias = -0.0004; }
  group.add(skyLight, skyLight.target);
  [[-8, 10], [8, 10], [-8, -8], [8, -8], [0, 16], [-16, -12], [16, -4]].forEach(([x, z], i) => {
    const L = new THREE.PointLight(i % 2 ? 0xffd7b0 : 0xffe8cc, quality ? 1.7 : 1.4, 12, 2);
    L.position.set(x, FLOOR + 3.4, z);
    group.add(L);
  });

  // Volumetric shafts from the skylight
  const shaftMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(0xffe6c4) }, uOpacity: { value: quality ? 0.055 : 0.03 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv; void main(){ float v = smoothstep(0.0,0.18,vUv.y) * smoothstep(1.0,0.55,vUv.y); float e = smoothstep(0.0,0.22,vUv.x) * smoothstep(1.0,0.78,vUv.x); gl_FragColor = vec4(uColor, uOpacity * v * e); }'
  });
  for (let i = -2; i <= 2; i++) {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.7, 9.6, 20, 1, true), shaftMat);
    shaft.position.set(i * 1.35, FLOOR + 5.1, 1.5 + (i % 2) * 0.4);
    shaft.userData.lobby2Shaft = true;
    group.add(shaft);
  }

  scene.add(group);
  mark(group);

  // Hall bounds as circle colliders so the player stays inside the architecture.
  const pushWall = (x, z, r = 0.7) => colliders.push({ x, z, r, lobby2: true });
  for (let x = HALL.x0; x <= HALL.x1; x += 1.6) { pushWall(x, HALL.z0 + 0.4); pushWall(x, HALL.z1 - 0.4); }
  for (let z = HALL.z0; z <= HALL.z1; z += 1.6) { pushWall(HALL.x0 + 0.4, z); pushWall(HALL.x1 - 0.4, z); }
  [[-10.5, -24], [10.5, -24], [-10.5, 32], [10.5, 32], [-2.4, 1.2], [0, 0.2], [2.4, 1.2]].forEach(([x, z]) => colliders.push({ x, z, r: 0.55, lobby2: true }));

  restyleKeptRooms(scene, plaster, walnut);
  hideLegacyWorld(scene);
  let ticks = 0;
  const iv = setInterval(() => { hideLegacyWorld(scene); if (++ticks > 20) clearInterval(iv); }, 400);

  return { group, reflector, marble, plaster, walnut, metal, hall: HALL, hideLegacyWorld: () => hideLegacyWorld(scene) };
}

export function stripOutdoorColliders(colliders) {
  for (let i = colliders.length - 1; i >= 0; i--) {
    const c = colliders[i];
    if (c.lobby2) continue;
    if (inKeepRegion(c.x, c.z)) continue;
    if (Math.hypot(c.x, c.z) < 16.5) continue; // plaza furniture / kiosk neighbourhood
    colliders.splice(i, 1);
  }
}

export { HALL };

// © B34N5 2026. All rights reserved.
// Plaza wayfinding posts: readable signs toward each zone. Original canvas art.
import * as THREE from './lib/three.module.js';

const SIGNS = [
  { x: 0, z: -12.4, ry: 0, title: 'LEDGER ARCADE', sub: 'NORTH  ·  games', col: '#ff3df0' },
  { x: 12.4, z: 0, ry: -Math.PI / 2, title: 'PETAL & PIXEL', sub: 'EAST  ·  gallery', col: '#7affb0' },
  { x: 0, z: 12.4, ry: Math.PI, title: 'ESCROW PALACE', sub: 'SOUTH  ·  home', col: '#ffb35c' },
  { x: -11.6, z: -8.4, ry: 2.35, title: 'THE PORTAL', sub: 'SW  ·  DeFi zone', col: '#22f0ff' },
  { x: 11.2, z: -8.6, ry: -0.7, title: 'TOOLS WALL', sub: 'read-only tools', col: '#7ff8ff' }
];

function tex(title, sub, col) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 192;
  const q = c.getContext('2d');
  q.fillStyle = 'rgba(8,4,16,0.92)'; q.beginPath(); q.roundRect(8, 8, 496, 176, 18); q.fill();
  q.strokeStyle = col; q.lineWidth = 8; q.stroke();
  q.fillStyle = '#fff'; q.font = '800 42px system-ui,sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle';
  q.fillText(title, 256, 78);
  q.fillStyle = col; q.font = '600 26px system-ui,sans-serif'; q.fillText(sub, 256, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function buildWayfind(scene, { FLOOR, colliders }) {
  const group = new THREE.Group(); group.name = 'wayfind';
  const postM = new THREE.MeshStandardMaterial({ color: 0x1a1628, metalness: 0.55, roughness: 0.4 });
  const postG = new THREE.CylinderGeometry(0.06, 0.08, 2.1, 8);
  const boardG = new THREE.PlaneGeometry(2.3, 0.86);
  for (const s of SIGNS) {
    const g = new THREE.Group(); g.position.set(s.x, FLOOR, s.z); g.rotation.y = s.ry;
    const post = new THREE.Mesh(postG, postM); post.position.y = 1.05; g.add(post);
    const board = new THREE.Mesh(boardG, new THREE.MeshBasicMaterial({ map: tex(s.title, s.sub, s.col), transparent: true, toneMapped: false, side: THREE.DoubleSide }));
    board.position.set(0, 2.05, 0.04); g.add(board);
    group.add(g);
    colliders.push({ x: s.x, z: s.z, r: 0.22 });
  }
  scene.add(group);
  return group;
}

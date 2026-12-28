// © B34N5 2026. All rights reserved.
// Lobby 1.0 look pipeline with Lobby 2.0 hooks.
// Default mode is Standard and matches the current Lobby 1.0 renderer, lights, and bloom.
// Realistic is reserved for a later pass (PBR maps, HDRI, ACES, bloom, soft shadows)
// and is not switched on unless a future toggle asks for it.
import * as THREE from './lib/three.module.js';

export const LOOK_STANDARD = 'standard';
export const LOOK_REALISTIC = 'realistic';

export function createLook({ renderer, scene, composer, bloom, sun }) {
  const state = {
    mode: LOOK_STANDARD,
    hdri: null,
    envStandard: scene.environment || null,
    envIntensity: scene.environmentIntensity ?? 0.5
  };

  function tagMaterials() {
    scene.traverse(o => {
      if (!o.isMesh || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach(m => {
        if (!m || m.userData.lookTagged) return;
        m.userData.lookTagged = true;
        m.userData.lookEnv = m.envMapIntensity;
        m.userData.lookRough = m.roughness;
        m.userData.lookMetal = m.metalness;
      });
    });
  }

  function applyMaterials(realistic) {
    scene.traverse(o => {
      if (!o.isMesh || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach(m => {
        if (!m || !m.isMeshStandardMaterial) return;
        if (realistic) {
          if (m.userData.lookEnv != null) m.envMapIntensity = Math.max(m.userData.lookEnv, 1.15);
          if (m.normalMap || m.roughnessMap || m.aoMap) {
            m.roughness = m.userData.lookRough ?? m.roughness;
            m.metalness = m.userData.lookMetal ?? m.metalness;
          }
        } else if (m.userData.lookEnv != null) {
          m.envMapIntensity = m.userData.lookEnv;
        }
      });
    });
  }

  function apply(mode) {
    const next = mode === LOOK_REALISTIC ? LOOK_REALISTIC : LOOK_STANDARD;
    state.mode = next;
    const realistic = next === LOOK_REALISTIC;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = realistic ? 1.05 : (renderer.toneMappingExposure || 1.2);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if (sun) {
      sun.castShadow = true;
      if (realistic && sun.shadow.mapSize.x < 2048 && !(window.__perf && window.__perf.low)) {
        sun.shadow.mapSize.set(2048, 2048);
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
      }
    }
    if (state.hdri && realistic) {
      scene.environment = state.hdri;
      scene.environmentIntensity = 1;
    } else if (state.envStandard) {
      scene.environment = state.envStandard;
      scene.environmentIntensity = state.envIntensity;
    }
    if (bloom && realistic && !(window.__perf && window.__perf.low)) bloom.enabled = true;
    tagMaterials();
    applyMaterials(realistic);
    document.body.dataset.look = next;
    window.dispatchEvent(new CustomEvent('lobbylook', { detail: { mode: next } }));
    return next;
  }

  function setHdri(tex) {
    state.hdri = tex || null;
    if (state.mode === LOOK_REALISTIC) apply(LOOK_REALISTIC);
  }

  tagMaterials();
  apply(LOOK_STANDARD);
  const api = {
    state,
    apply,
    setHdri,
    get mode() { return state.mode; },
    modes: [LOOK_STANDARD, LOOK_REALISTIC]
  };
  window.__lobbyLook = api;
  return api;
}

/** Shared Standard material used by Lobby 1.0 props. Realistic pass can swap maps later. */
export function lobbyMaterial(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.3, ...extra });
}

// © B34N5 2026. All rights reserved.
// The Lobby 2.0 realism stack: HDRI PMREM, ACES, bloom, DOF, fog, quality tiers.
import * as THREE from './lib/three.module.js';
import { RGBELoader } from './lib/addons/loaders/RGBELoader.js';
import { BokehPass } from './lib/addons/postprocessing/BokehPass.js';

const isCoarse = () => matchMedia('(pointer: coarse)').matches || innerWidth < 820;

export function detectQuality() {
  const q = new URLSearchParams(location.search).get('quality');
  if (q === '0' || q === 'low' || q === 'performance') return false;
  if (q === '1' || q === 'high') return true;
  return !isCoarse();
}

export async function loadLobbyHdri(renderer, scene, quality) {
  const url = 'assets/polyhaven/hdri/lythwood_lounge_1k.hdr';
  // 1K HDRI keeps first paint fast; 2K is swapped in after the lounge is visible on Quality.
  const upgrade = quality ? 'assets/polyhaven/hdri/lythwood_lounge_2k.hdr' : null;
  const hdr = await new RGBELoader().loadAsync(url);
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const env = pmrem.fromEquirectangular(hdr).texture;
  scene.environment = env;
  scene.environmentIntensity = quality ? 0.92 : 0.78;
  hdr.dispose();
  pmrem.dispose();
  if (upgrade) {
    setTimeout(async () => {
      try {
        const hdr2 = await new RGBELoader().loadAsync(upgrade);
        hdr2.mapping = THREE.EquirectangularReflectionMapping;
        const pm2 = new THREE.PMREMGenerator(renderer);
        const env2 = pm2.fromEquirectangular(hdr2).texture;
        scene.environment = env2;
        hdr2.dispose();
        pm2.dispose();
      } catch (err) { console.warn('Lobby 2.0 HDRI 2K', err); }
    }, 1200);
  }
  return env;
}

export function applyIndoorAtmosphere({ scene, renderer, hemi, sun, quality }) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = quality ? 0.66 : 0.74;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = quality ? THREE.PCFSoftShadowMap : THREE.BasicShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  scene.fog = new THREE.FogExp2(0xb7aa9a, quality ? 0.011 : 0.014);
  scene.background = new THREE.Color(0x1c1916);
  if (hemi) { hemi.color.set(0xfff4e6); hemi.groundColor.set(0x4a4038); hemi.intensity = quality ? 0.48 : 0.62; }
  if (sun) {
    sun.color.set(0xffe2c0); sun.intensity = quality ? 0.72 : 0.64;
    sun.position.set(-8, 18, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(quality ? 2048 : 1024, quality ? 2048 : 1024);
    sun.shadow.bias = -0.00035;
    sun.shadow.camera.left = -28; sun.shadow.camera.right = 28;
    sun.shadow.camera.top = 28; sun.shadow.camera.bottom = -28;
  }
}

export function installLobby2Composer({ composer, scene, camera, bloom, quality }) {
  bloom.strength = quality ? 0.09 : 0.04;
  bloom.radius = 0.22;
  bloom.threshold = 0.92;
  bloom.enabled = true;
  let bokeh = null;
  if (quality) {
    bokeh = new BokehPass(scene, camera, { focus: 9.5, aperture: 0.00018, maxblur: 0.006 });
    const out = composer.passes[composer.passes.length - 1];
    composer.passes.pop();
    composer.addPass(bokeh);
    composer.addPass(out);
  }
  return bokeh;
}

export function bindQualityToggle({ startQuality, onChange }) {
  const state = { quality: startQuality };
  const apply = (quality) => {
    state.quality = !!quality;
    document.body.dataset.lobbyQuality = state.quality ? 'quality' : 'performance';
    onChange && onChange(state.quality);
  };
  window.__lobbyQuality = {
    get quality() { return state.quality; },
    setQuality: apply,
    toggle: () => apply(!state.quality)
  };
  return window.__lobbyQuality;
}

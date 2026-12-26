import * as THREE from 'three';

/**
 * One DPR cap per renderer. Low-end / mobile presets cap at 1.5; desktop uses 2.
 * A 3x retina display would otherwise cost 9x the fragments for no visible gain.
 */
const ratioCaps = new WeakMap();
const MAX_DPR_CAP = 2;
const DEFAULT_CAP = 2;
export const LOW_END_DPR_CAP = 1.5;

function effectiveCap(renderer) {
  return ratioCaps.get(renderer) ?? DEFAULT_CAP;
}

function pixelRatio(renderer) {
  return Math.min(window.devicePixelRatio || 1, effectiveCap(renderer));
}

/**
 * The scene leans hard on emissive lamps and spotlights. Without tone mapping those
 * clip to flat white; ACES filmic keeps the highlights readable and the night mood
 * intact. `powerPreference` asks for the discrete GPU on dual-GPU laptops.
 */
export function createRenderer(canvas, options = {}) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: window.devicePixelRatio < 1.5,
    powerPreference: 'high-performance',
    stencil: false,
  });

  setPixelRatioCap(renderer, options.dprCap ?? DEFAULT_CAP);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.info.autoReset = false;
  return renderer;
}

/** Changes the DPR cap (clamped to 0.5 .. 2) and applies it immediately. */
export function setPixelRatioCap(renderer, cap) {
  const value = Math.min(MAX_DPR_CAP, Math.max(0.5, Number(cap) || DEFAULT_CAP));
  ratioCaps.set(renderer, value);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, value));
  return value;
}

export function getPixelRatioCap(renderer) {
  return effectiveCap(renderer);
}

export function resizeRenderer(renderer, camera) {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(pixelRatio(renderer));
  renderer.setSize(width, height, false);
}

/** Debounced resize wiring; returns a disposer. */
export function attachResizeHandler(renderer, getCamera) {
  let frame = 0;
  const onResize = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const camera = getCamera();
      if (camera) resizeRenderer(renderer, camera);
    });
  };
  window.addEventListener('resize', onResize);
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('resize', onResize);
  };
}

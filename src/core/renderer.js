import * as THREE from 'three';

/**
 * One DPR cap per renderer. Low-end / mobile presets cap at 1.5; desktop uses 2.
 * A 3x retina display would otherwise cost 9x the fragments for no visible gain.
 */
const ratioCaps = new WeakMap();
const MAX_DPR_CAP = 2;
const DEFAULT_CAP = 2;
export const LOW_END_DPR_CAP = 1.25;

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
  const lowEnd = !!options.lowEnd;
  const antialias = !lowEnd && window.devicePixelRatio < 1.5;
  let renderer = null;
  let lastError = null;

  // Some mobile browsers fail the first high-performance WebGL request (or run out
  // of GPU memory while trying). Retry with lighter options on a fresh canvas before
  // giving up, so a weak phone gets a slower game instead of a blank / crashed tab.
  const attempts = [
    { antialias, powerPreference: 'high-performance', stencil: false },
    { antialias: false, powerPreference: 'default', stencil: false },
    { antialias: false, powerPreference: 'low-power', stencil: false },
  ];
  for (const attempt of attempts) {
    try {
      renderer = new THREE.WebGLRenderer({ canvas, ...attempt, failIfMajorPerformanceCaveat: false });
      break;
    } catch (err) {
      lastError = err;
      // A failed attempt can leave a dead context on the canvas; use a clean one.
      try {
        const fresh = canvas.cloneNode(false);
        canvas.replaceWith(fresh);
        canvas = fresh;
      } catch { /* keep the old canvas */ }
    }
  }

  if (!renderer) {
    // Last resort: hand Three an existing WebGL1 context (older Android WebViews).
    try {
      const attrs = { antialias: false, alpha: false, depth: true, stencil: false };
      const context = canvas.getContext('webgl2', attrs) || canvas.getContext('webgl', attrs) || canvas.getContext('experimental-webgl', attrs);
      if (context) renderer = new THREE.WebGLRenderer({ canvas, context, antialias: false, stencil: false });
    } catch (err) {
      lastError = err;
    }
  }

  if (!renderer) {
    throw new Error(`WebGL is not available on this device (${lastError?.message || 'context creation failed'}).`);
  }

  // A lost context should not freeze the page: prevent the default and let Three
  // rebuild its resources when the browser restores the context.
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    loopGuard.contextLost = true;
  }, false);
  canvas.addEventListener('webglcontextrestored', () => {
    loopGuard.contextLost = false;
  }, false);

  setPixelRatioCap(renderer, options.dprCap ?? DEFAULT_CAP);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = lowEnd ? 1.0 : 1.12;
  renderer.shadowMap.enabled = !lowEnd;
  renderer.shadowMap.type = lowEnd ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap;
  renderer.info.autoReset = false;
  // Shader error checking is handy on desktop and noisy/slow on weak GPUs.
  if (renderer.debug) renderer.debug.checkShaderErrors = !lowEnd;
  // Low-end: disable unnecessary WebGL features
  if (lowEnd) {
    renderer.physicallyCorrectLights = false;
    renderer.useLegacyLights = true;
  }
  return renderer;
}

/** Shared flag other modules can read to skip drawing while the GPU context is lost. */
export const loopGuard = { contextLost: false };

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

import * as THREE from 'three';

/**
 * One DPR cap per renderer. Low-end / mobile presets cap at 1.5; desktop uses 2.
 * A 3x retina display would otherwise cost 9x the fragments for no visible gain.
 */
const ratioCaps = new WeakMap();
const MAX_DPR_CAP = 2;
const DEFAULT_CAP = 2;
export const LOW_END_DPR_CAP = 1.25;
/** Very weak phones (2 GB RAM / 2 cores): keep the frame budget, not the pixels. */
export const WEAK_DPR_CAP = 1.0;

/** Chooses the DPR ceiling for the current quality tier and device class. */
export function dprCapFor({ lowEnd = false, veryWeak = false } = {}) {
  if (lowEnd) return veryWeak ? WEAK_DPR_CAP : LOW_END_DPR_CAP;
  return DEFAULT_CAP;
}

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
    // Three rebuilds its GL objects; ask the app to re-sync size / camera / shadows.
    try { window.dispatchEvent(new Event('mogdo:contextrestored')); } catch { /* ignore */ }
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

/** Live viewport size: visualViewport reflects orientation changes first on mobile. */
function viewportSize() {
  const vv = window.visualViewport;
  const width = Math.max(1, Math.round(vv?.width || window.innerWidth || document.documentElement.clientWidth || 1));
  const height = Math.max(1, Math.round(vv?.height || window.innerHeight || document.documentElement.clientHeight || 1));
  return { width, height };
}

/**
 * Fits the canvas and camera to the current viewport. There is NO fixed aspect or
 * portrait lock: every aspect ratio (9:16, 16:9, tablets, ultrawide desktop) gets a
 * matching perspective aspect, so the scene never stretches, squashes or flattens.
 */
export function resizeRenderer(renderer, camera, width, height) {
  const w = width || viewportSize().width;
  const h = height || viewportSize().height;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(pixelRatio(renderer));
  renderer.setSize(w, h, false);
  return { width: w, height: h };
}

/**
 * Resize / orientation wiring; returns a disposer.
 *
 * `resize`, `orientationchange` and `visualViewport` all call `sync()` immediately
 * (no waiting for a frame) and again on the next frame plus two short settle timers,
 * because mobile browsers report stale innerWidth/Height right after a rotation.
 */
export function attachResizeHandler(renderer, getCamera) {
  let frame = 0;
  let settleA = 0;
  let settleB = 0;
  let lastKey = '';

  const sync = (force = false) => {
    const camera = getCamera();
    if (!camera) return;
    const { width, height } = viewportSize();
    const key = `${width}x${height}`;
    if (!force && key === lastKey && Math.abs(camera.aspect - width / height) < 1e-6) return;
    lastKey = key;
    resizeRenderer(renderer, camera, width, height);
  };

  const onResize = () => {
    sync();
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => sync(true));
    clearTimeout(settleA);
    clearTimeout(settleB);
    settleA = setTimeout(() => sync(true), 120);
    settleB = setTimeout(() => sync(true), 420);
  };

  const onRestored = () => {
    lastKey = '';
    sync(true);
  };

  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  window.addEventListener('pageshow', onResize);
  window.addEventListener('mogdo:contextrestored', onRestored);
  document.addEventListener('visibilitychange', onResize);
  window.visualViewport?.addEventListener('resize', onResize);
  window.visualViewport?.addEventListener('scroll', onResize);
  window.addEventListener('fullscreenchange', onResize);
  sync(true);

  return () => {
    cancelAnimationFrame(frame);
    clearTimeout(settleA);
    clearTimeout(settleB);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('orientationchange', onResize);
    window.removeEventListener('pageshow', onResize);
    window.removeEventListener('mogdo:contextrestored', onRestored);
    document.removeEventListener('visibilitychange', onResize);
    window.visualViewport?.removeEventListener('resize', onResize);
    window.visualViewport?.removeEventListener('scroll', onResize);
    window.removeEventListener('fullscreenchange', onResize);
  };
}

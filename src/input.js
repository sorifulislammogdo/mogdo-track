/**
 * Keyboard + virtual (touch) input state with edge detection.
 *
 * `pressedKeys` keeps the live set (what the vehicle reads every physics step).
 * Touch buttons push the same key codes through `setVirtualKey`, so the vehicle never
 * needs to know whether a key came from a keyboard or a screen.
 *
 * `wasPressed(code)` reports a key that went down since the last `endFrame()`.
 */
export const pressedKeys = new Set();

const justPressed = new Set();
const virtualCounts = new Map();
const virtualAxes = new Map();

/** Keys we own: stops the page from scrolling / activating browser shortcuts. */
const OWNED = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'Backspace',
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'KeyC', 'KeyE', 'KeyF', 'KeyG', 'KeyH', 'KeyL', 'KeyM', 'KeyN', 'KeyO', 'KeyP', 'KeyQ', 'KeyR', 'KeyT', 'KeyU', 'KeyV', 'KeyX', 'KeyY',
]);

let enabled = true;

function isTypingTarget(target) {
  if (!target) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function onKeyDown(event) {
  if (!enabled || isTypingTarget(event.target)) return;
  if (OWNED.has(event.code)) event.preventDefault();
  if (event.repeat) return;
  pressedKeys.add(event.code);
  justPressed.add(event.code);
}

function onKeyUp(event) {
  if (OWNED.has(event.code)) event.preventDefault();
  pressedKeys.delete(event.code);
}

/** Without this, Cmd+Tab / alt-tab leaves keys stuck down and the car drives off alone. */
function releaseAll() {
  pressedKeys.clear();
  justPressed.clear();
  virtualCounts.clear();
  virtualAxes.clear();
}

window.addEventListener('keydown', onKeyDown);
window.addEventListener('keyup', onKeyUp);
window.addEventListener('blur', releaseAll);
window.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });

/** True on the frame a key went down. Non-consuming: several systems may ask. */
export function wasPressed(code) {
  return justPressed.has(code);
}

/** Call once per frame, after all `wasPressed` checks. */
export function endFrame() {
  justPressed.clear();
}

export function setInputEnabled(next) {
  enabled = !!next;
  if (!enabled) releaseAll();
}

/**
 * Presses / releases a key from a touch button or joystick. Several virtual sources can
 * hold the same code; the key stays down until all of them release it.
 */
export function setVirtualKey(code, down) {
  const count = virtualCounts.get(code) || 0;
  if (down) {
    virtualCounts.set(code, count + 1);
    if (count === 0) {
      if (!pressedKeys.has(code)) justPressed.add(code);
      pressedKeys.add(code);
    }
  } else if (count > 0) {
    if (count === 1) {
      virtualCounts.delete(code);
      pressedKeys.delete(code);
    } else {
      virtualCounts.set(code, count - 1);
    }
  }
}

/** Releases a specific virtual key completely (joystick returning to centre). */
export function clearVirtualKey(code) {
  if (virtualCounts.has(code)) {
    virtualCounts.delete(code);
    pressedKeys.delete(code);
  }
}

/**
 * Analog virtual axis (for example the touch steering pad). Value is -1..1; the
 * vehicle reads it in place of the on/off keyboard steering while it is non-zero.
 */
export function setVirtualAxis(axis, value) {
  if (Math.abs(value) < 0.001) virtualAxes.delete(axis);
  else virtualAxes.set(axis, Math.max(-1, Math.min(1, value)));
}

export function clearVirtualAxis(axis) {
  virtualAxes.delete(axis);
}

export function getVirtualAxis(axis) {
  return virtualAxes.get(axis) ?? 0;
}

export { releaseAll };

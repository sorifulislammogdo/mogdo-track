import { setVirtualKey, clearVirtualKey } from '../input.js';

/**
 * On-screen touch controls: an analog steering pad on the left, and hold-to-drive
 * pedals plus horn / camera buttons on the right.
 *
 * Everything goes through Pointer Events with per-pointer capture, so steering and
 * throttle can be held at the same time (multi-touch) on iOS Safari and Android
 * Chrome. Touch buttons push the same key codes the keyboard uses, so the vehicle
 * physics needs no special case.
 */
export function createTouchControls(root, options = {}) {
  const steer = root.querySelector('#touch-steer');
  const stick = root.querySelector('#touch-stick');
  const holdButtons = [...root.querySelectorAll('[data-virtual]')];
  const actionButtons = [...root.querySelectorAll('[data-action]')];

  let enabled = false;
  let playing = false;
  let steerPointer = null;
  let steerKey = null;
  const held = new Map();

  /** Synthetic / already-released pointers can make setPointerCapture throw. */
  function capture(target, pointerId) {
    try { target.setPointerCapture?.(pointerId); } catch { /* not an active pointer */ }
  }

  function syncVisibility() {
    root.hidden = !(enabled && playing);
  }

  function updateSteerKey(value) {
    const next = value < -0.18 ? 'ArrowLeft' : value > 0.18 ? 'ArrowRight' : null;
    if (next === steerKey) return;
    if (steerKey) clearVirtualKey(steerKey);
    steerKey = next;
    if (steerKey) setVirtualKey(steerKey, true);
  }

  function steerFromPointer(event) {
    const rect = steer.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const radius = rect.width * 0.34;
    let dx = event.clientX - cx;
    let dy = event.clientY - cy;
    const len = Math.hypot(dx, dy);
    if (len > radius) {
      dx = (dx / len) * radius;
      dy = (dy / len) * radius;
    }
    if (stick) stick.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    updateSteerKey(dx / radius);
  }

  function releaseSteer() {
    steerPointer = null;
    if (steerKey) {
      clearVirtualKey(steerKey);
      steerKey = null;
    }
    if (stick) stick.style.transform = 'translate(0px, 0px)';
  }

  if (steer) {
    steer.addEventListener('pointerdown', (event) => {
      if (steerPointer !== null) return;
      steerPointer = event.pointerId;
      capture(steer, event.pointerId);
      event.preventDefault();
      steerFromPointer(event);
    });
    steer.addEventListener('pointermove', (event) => {
      if (event.pointerId !== steerPointer) return;
      event.preventDefault();
      steerFromPointer(event);
    });
    const end = (event) => {
      if (event.pointerId !== steerPointer) return;
      releaseSteer();
    };
    steer.addEventListener('pointerup', end);
    steer.addEventListener('pointercancel', end);
    steer.addEventListener('lostpointercapture', end);
  }

  for (const button of holdButtons) {
    const code = button.dataset.virtual;
    const press = (event) => {
      if (held.get(button)) return;
      held.set(button, event.pointerId);
      capture(button, event.pointerId);
      button.classList.add('is-down');
      setVirtualKey(code, true);
      event.preventDefault();
    };
    const release = (event) => {
      if (!held.has(button)) return;
      if (event && event.pointerId !== undefined && held.get(button) !== event.pointerId) return;
      held.delete(button);
      button.classList.remove('is-down');
      clearVirtualKey(code);
    };
    button.addEventListener('pointerdown', press);
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
    button.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  for (const button of actionButtons) {
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      button.classList.add('is-down');
      const action = button.dataset.action;
      if (action === 'horn') options.onHorn?.();
      else if (action === 'camera') options.onCamera?.();
    });
    const clear = () => button.classList.remove('is-down');
    button.addEventListener('pointerup', clear);
    button.addEventListener('pointercancel', clear);
    button.addEventListener('pointerleave', clear);
  }

  function setEnabled(next) {
    enabled = !!next;
    if (!enabled) {
      releaseSteer();
      for (const button of holdButtons) {
        if (held.has(button)) {
          held.delete(button);
          button.classList.remove('is-down');
          clearVirtualKey(button.dataset.virtual);
        }
      }
    }
    syncVisibility();
  }

  return {
    setEnabled,
    isEnabled: () => enabled,
    show() { playing = true; syncVisibility(); },
    hide() {
      playing = false;
      releaseSteer();
      syncVisibility();
    },
    isVisible: () => enabled && playing,
  };
}

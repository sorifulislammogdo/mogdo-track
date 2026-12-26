import { setVirtualKey, clearVirtualKey, setVirtualAxis, clearVirtualAxis } from '../input.js';

/**
 * On-screen touch controls: an analog steering pad on the left, and hold-to-drive
 * pedals plus horn / camera / unstuck buttons on the right.
 *
 * Steering is relative to where the thumb first lands, so the finger can drift
 * outside the pad without losing control (pointer capture keeps the events, and the
 * origin stays fixed). The pad has a dead zone, clamps at full lock, applies a
 * progressive curve so small movements are gentle, and eases back to centre on
 * release. It drives a real analog axis instead of on/off arrow keys.
 */
export function createTouchControls(root, options = {}) {
  const steer = root.querySelector('#touch-steer');
  const stick = root.querySelector('#touch-stick');
  const holdButtons = [...root.querySelectorAll('[data-virtual]')];
  const actionButtons = [...root.querySelectorAll('[data-action]')];

  let enabled = false;
  let playing = false;
  let steerPointer = null;
  let steerOriginX = 0;
  let steerOriginY = 0;
  let steerRadius = 48;
  let stickX = 0;
  let stickY = 0;
  let steerAnalog = 0;
  let returnRaf = 0;
  const held = new Map();

  /** Synthetic / already-released pointers can make setPointerCapture throw. */
  function capture(target, pointerId) {
    try { target.setPointerCapture?.(pointerId); } catch { /* not an active pointer */ }
  }

  function syncVisibility() {
    root.hidden = !(enabled && playing);
  }

  function renderStick() {
    if (stick) stick.style.transform = `translate3d(${stickX.toFixed(1)}px, ${stickY.toFixed(1)}px, 0)`;
  }

  function applySteer(value) {
    steerAnalog = Math.max(-1, Math.min(1, value));
    setVirtualAxis('steer', steerAnalog);
  }

  function stopReturn() {
    if (returnRaf) {
      cancelAnimationFrame(returnRaf);
      returnRaf = 0;
    }
  }

  /** Smooth ease back to centre after the thumb lifts. */
  function easeBackToCentre() {
    stopReturn();
    const start = performance.now();
    const x0 = stickX;
    const y0 = stickY;
    const a0 = steerAnalog;
    const duration = 150;
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const left = 1 - eased;
      stickX = x0 * left;
      stickY = y0 * left;
      applySteer(a0 * left);
      renderStick();
      if (t < 1) returnRaf = requestAnimationFrame(step);
      else {
        returnRaf = 0;
        stickX = 0;
        stickY = 0;
        applySteer(0);
        renderStick();
      }
    };
    returnRaf = requestAnimationFrame(step);
  }

  function steerFromPointer(event) {
    const dx = event.clientX - steerOriginX;
    const dy = event.clientY - steerOriginY;
    const radius = steerRadius;
    const len = Math.hypot(dx, dy);
    // Clamp the visual knob (and the steering travel) to the pad radius.
    const scale = len > radius ? radius / len : 1;
    stickX = dx * scale;
    stickY = dy * scale;

    const deadZone = Math.max(5, radius * 0.12);
    const absX = Math.abs(stickX);
    let analog = 0;
    if (absX > deadZone) {
      const mag = Math.min(1, (absX - deadZone) / (radius - deadZone));
      // Drag left = steer left. Positive steering means left in Vehicle.js.
      analog = -Math.sign(stickX) * mag;
    }
    applySteer(analog);
    renderStick();
  }

  function releaseSteer() {
    const wasSteering = steerPointer !== null;
    steerPointer = null;
    if (!wasSteering) {
      stopReturn();
      stickX = 0;
      stickY = 0;
      applySteer(0);
      renderStick();
      return;
    }
    easeBackToCentre();
  }

  if (steer) {
    steer.addEventListener('pointerdown', (event) => {
      if (steerPointer !== null) return;
      stopReturn();
      const rect = steer.getBoundingClientRect();
      steerPointer = event.pointerId;
      steerOriginX = event.clientX;
      steerOriginY = event.clientY;
      steerRadius = Math.max(28, rect.width * 0.36);
      stickX = 0;
      stickY = 0;
      applySteer(0);
      renderStick();
      capture(steer, event.pointerId);
      event.preventDefault();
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
    steer.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  for (const button of holdButtons) {
    const code = button.dataset.virtual;
    const press = (event) => {
      if (held.get(button) === event.pointerId) return;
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
      else if (action === 'unstuck') options.onUnstuck?.();
    });
    const clear = () => button.classList.remove('is-down');
    button.addEventListener('pointerup', clear);
    button.addEventListener('pointercancel', clear);
    button.addEventListener('pointerleave', clear);
  }

  function resetState() {
    stopReturn();
    steerPointer = null;
    stickX = 0;
    stickY = 0;
    applySteer(0);
    renderStick();
    for (const button of holdButtons) {
      if (held.has(button)) {
        held.delete(button);
        button.classList.remove('is-down');
        clearVirtualKey(button.dataset.virtual);
      }
    }
  }

  function setEnabled(next) {
    enabled = !!next;
    if (!enabled) {
      resetState();
      clearVirtualAxis('steer');
    }
    syncVisibility();
  }

  return {
    setEnabled,
    isEnabled: () => enabled,
    show() { playing = true; syncVisibility(); },
    hide() {
      playing = false;
      resetState();
      clearVirtualAxis('steer');
      syncVisibility();
    },
    isVisible: () => enabled && playing,
    steerValue: () => steerAnalog,
  };
}

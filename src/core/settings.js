/**
 * Mogdo Track settings, stored under `mogdotrack.settings.v1`.
 *
 * Old `racetrack.*` keys belong to the upstream game (car, scenario, tuning preset,
 * lap times, ghost). They are never read or removed here, except that the safe reset
 * only clears keys that start with `mogdotrack.`.
 */
const STORAGE_KEY = 'mogdotrack.settings.v1';
export const MOGDO_PREFIX = 'mogdotrack.';

export const SETTING_DEFAULTS = {
  language: 'bn',
  muted: false,
  volume: 0.7,
  vibration: true,
  quality: 'auto',        // auto | low | high
  traffic: 'auto',        // auto | low | medium | high
  lighting: 'auto',       // auto | day | evening | night | loadshedding
  weather: 'auto',        // auto (random showers) | clear | rain
  touchControls: 'auto',  // auto | on | off
  playMode: 'free',       // free | route | weave
};

const ALLOWED = {
  language: ['bn', 'en'],
  quality: ['auto', 'low', 'high'],
  traffic: ['auto', 'low', 'medium', 'high'],
  lighting: ['auto', 'day', 'evening', 'night', 'loadshedding'],
  weather: ['auto', 'clear', 'rain'],
  touchControls: ['auto', 'on', 'off'],
  playMode: ['free', 'route', 'weave'],
};

function sanitise(raw) {
  const out = { ...SETTING_DEFAULTS };
  if (!raw || typeof raw !== 'object') return out;
  for (const key of Object.keys(SETTING_DEFAULTS)) {
    const value = raw[key];
    if (ALLOWED[key]) {
      if (ALLOWED[key].includes(value)) out[key] = value;
    } else if (key === 'volume') {
      if (Number.isFinite(value)) out.volume = Math.min(1, Math.max(0, value));
    } else if (typeof value === 'boolean') {
      out[key] = value;
    }
  }
  return out;
}

function read() {
  try {
    return sanitise(JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'));
  } catch {
    return { ...SETTING_DEFAULTS };
  }
}

export function createSettings() {
  let values = read();
  const listeners = new Set();

  function persist() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(values)); } catch { /* quota / private mode */ }
  }

  return {
    get: (key) => values[key],
    all: () => ({ ...values }),
    set(key, value) {
      if (!(key in SETTING_DEFAULTS)) return;
      const next = sanitise({ ...values, [key]: value });
      const changed = next[key] !== values[key];
      values = next;
      if (!changed) return;
      persist();
      for (const fn of listeners) fn(key, values[key], values);
    },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    /** Resets only `mogdotrack.settings.v1`. Records and racetrack.* keys stay. */
    resetSettings() {
      values = { ...SETTING_DEFAULTS };
      try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
      for (const fn of listeners) fn('*', null, values);
    },
  };
}

/** Removes every localStorage key that starts with `mogdotrack.` (safe reset). */
export function clearMogdoTrackStorage() {
  const removed = [];
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key && key.startsWith(MOGDO_PREFIX)) {
        localStorage.removeItem(key);
        removed.push(key);
      }
    }
  } catch { /* private mode */ }
  return removed;
}

/** True on phones / low-memory devices. Used for auto DPR, traffic and quality. */
export function isLowEndDevice() {
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const touch = coarse || (navigator.maxTouchPoints || 0) > 0;
  const memory = navigator.deviceMemory;
  const cores = navigator.hardwareConcurrency || 8;
  // 4 GB (or less) RAM is the low-memory / crash-prone class: always low-end.
  if (memory !== undefined && memory <= 4) return true;
  if (cores <= 2) return true;
  return touch && cores <= 4;
}

/** Very weak phones (2 GB RAM, 2 cores): lower DPR ceiling and lighter effects. */
export function isVeryWeakDevice() {
  const memory = navigator.deviceMemory;
  const cores = navigator.hardwareConcurrency || 8;
  if (memory !== undefined && memory <= 2) return true;
  return cores <= 2;
}

export function isTouchDevice() {
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  return coarse || (navigator.maxTouchPoints || 0) > 0;
}

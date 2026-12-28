import { PLAYABLE_CARS, RIVAL_CARS, DEFAULT_CAR_ID, modelPath, previewPath } from '../config/carCatalog.js';
import { CITY_MODEL_IDS, cityModelPath } from '../config/cityCatalog.js';
import { preloadModels } from '../core/assetLoader.js';
import { t, applyI18n } from '../config/i18n.js';

const CAR_KEY = 'racetrack.car.v1';
const SCENARIO_KEY = 'racetrack.scenario.v1';
const SCENARIOS = ['city', 'country', 'freeroam'];
const PLAY_MODES = ['free', 'route', 'weave'];

/** Upper bounds used to normalise the stat bars; a little above the fastest car. */
const STAT_RANGE = {
  maxSpeed: 42,
  accelRate: 26,
  gripLimit: 26,
};

/**
 * Start screen: mode picker, play style, vehicle picker and a showcase of the current
 * selection, built from the kit's own `Previews/*.png`.
 *
 * It doubles as the loading screen and as the audio gesture — browsers refuse to start
 * an AudioContext without a user interaction, so "Start" is the natural unlock point.
 * Failed model loads are shown by name and the Start button becomes usable again so
 * the player can retry.
 */
export function createStartOverlay(root, { settings, records } = {}) {
  const grid = root.querySelector('#car-grid');
  const status = root.querySelector('#start-status');
  const button = root.querySelector('#start-button');
  const buttonLabel = root.querySelector('#start-button-label');
  const countLabel = root.querySelector('#car-count');
  const errorBox = root.querySelector('#start-error');
  const recordsLine = root.querySelector('#start-records');
  const langToggle = root.querySelector('#start-lang-toggle');
  const showcase = {
    image: root.querySelector('#showcase-image'),
    name: root.querySelector('#showcase-name'),
    klass: root.querySelector('#showcase-class'),
    stats: root.querySelector('#showcase-stats'),
  };
  const modeButtons = [...root.querySelectorAll('.mode')];
  const playButtons = [...root.querySelectorAll('[data-playmode]')];

  const cards = new Map();
  let selectedId = readStored(CAR_KEY, (v) => PLAYABLE_CARS.some((c) => c.id === v), DEFAULT_CAR_ID);
  let scenario = readStored(SCENARIO_KEY, (v) => SCENARIOS.includes(v), 'city');
  let playMode = PLAY_MODES.includes(settings?.get('playMode')) ? settings.get('playMode') : 'free';

  function readStored(key, isValid, fallback) {
    try {
      const value = localStorage.getItem(key);
      if (value && isValid(value)) return value;
    } catch { /* private mode */ }
    return fallback;
  }

  function store(key, value) {
    try { localStorage.setItem(key, value); } catch { /* quota */ }
  }

  // ── Stat bars, rebuilt once and then only updated
  const bars = new Map();
  for (const [key, label] of [['maxSpeed', 'Speed'], ['accelRate', 'Accel'], ['gripLimit', 'Grip']]) {
    const row = document.createElement('div');
    const dt = document.createElement('dt');
    dt.textContent = label;
    const track = document.createElement('div');
    track.className = 'bar';
    const fill = document.createElement('i');
    track.appendChild(fill);
    const dd = document.createElement('dd');
    row.append(dt, track, dd);
    showcase.stats.appendChild(row);
    bars.set(key, { fill, value: dd });
  }

  // ── Vehicle cards
  for (const entry of PLAYABLE_CARS) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'car-card';
    card.setAttribute('role', 'radio');
    card.setAttribute('aria-checked', String(entry.id === selectedId));
    card.title = `${entry.name} — ${t(`klass.${entry.klass}`)}`;

    const img = document.createElement('img');
    img.src = previewPath(entry.previewId ?? entry.modelId ?? entry.id);
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.width = 96;
    img.height = 96;

    const name = document.createElement('span');
    name.textContent = entry.name;

    card.append(img, name);
    card.addEventListener('click', () => selectCar(entry.id));
    grid.appendChild(card);
    cards.set(entry.id, card);
  }
  if (countLabel) countLabel.textContent = `(${PLAYABLE_CARS.length})`;

  function selectCar(id) {
    selectedId = id;
    for (const [carId, card] of cards) card.setAttribute('aria-checked', String(carId === id));

    const entry = PLAYABLE_CARS.find((c) => c.id === id);
    showcase.image.src = previewPath(entry?.previewId ?? entry?.modelId ?? id);
    showcase.image.alt = entry.name;
    showcase.name.textContent = entry.name;
    showcase.klass.textContent = entry.seats
      ? `${t(`klass.${entry.klass}`)} · ${t('start.seats')} ${entry.seats}`
      : t(`klass.${entry.klass}`);

    const dynamics = entry.dynamics ?? {};
    const shown = {
      maxSpeed: `${Math.round((dynamics.maxSpeed ?? 25) * 3.6)} km/h`,
      accelRate: `${(dynamics.accelRate ?? 13.5).toFixed(1)} m/s²`,
      gripLimit: (dynamics.gripLimit ?? 14).toFixed(1),
    };
    for (const [key, bar] of bars) {
      const raw = dynamics[key] ?? 0;
      bar.fill.style.width = `${Math.min(100, (raw / STAT_RANGE[key]) * 100).toFixed(0)}%`;
      bar.value.textContent = shown[key];
    }
    store(CAR_KEY, id);
  }

  function selectScenario(next) {
    scenario = next;
    for (const mode of modeButtons) {
      mode.setAttribute('aria-checked', String(mode.dataset.scenario === next));
    }
    store(SCENARIO_KEY, next);
  }

  function selectPlayMode(next) {
    playMode = PLAY_MODES.includes(next) ? next : 'free';
    for (const btn of playButtons) btn.setAttribute('aria-checked', String(btn.dataset.playmode === playMode));
    settings?.set('playMode', playMode);
  }

  for (const mode of modeButtons) {
    mode.addEventListener('click', () => selectScenario(mode.dataset.scenario));
  }
  for (const btn of playButtons) {
    btn.addEventListener('click', () => selectPlayMode(btn.dataset.playmode));
  }

  langToggle?.addEventListener('click', () => {
    const next = settings?.get('language') === 'bn' ? 'en' : 'bn';
    settings?.set('language', next);
  });

  function refreshLanguage() {
    applyI18n(root);
    if (langToggle) langToggle.textContent = settings?.get('language') === 'bn' ? 'English' : 'বাংলা';
    if (countLabel) countLabel.textContent = `(${PLAYABLE_CARS.length})`;
    for (const [id, card] of cards) {
      const entry = PLAYABLE_CARS.find((c) => c.id === id);
      if (entry) card.title = `${entry.name} — ${t(`klass.${entry.klass}`)}`;
    }
    selectCar(selectedId);
    selectPlayMode(playMode);
    refreshRecords();
    if (button.disabled) return;
    if (buttonLabel) buttonLabel.textContent = t('start.start');
    status.textContent = t('start.ready');
  }

  function refreshRecords() {
    if (!recordsLine || !records) return;
    const data = records.all();
    const parts = [];
    if (data.bestFare > 0) parts.push(t('start.bestFare', { fare: data.bestFare }));
    if (data.bestDistance > 0) parts.push(t('start.bestDistance', { km: (data.bestDistance / 1000).toFixed(2) }));
    recordsLine.textContent = parts.join('  ·  ');
    recordsLine.hidden = parts.length === 0;
  }

  function showError(message) {
    if (!errorBox) return;
    errorBox.textContent = message;
    errorBox.hidden = false;
  }

  function hideError() {
    if (!errorBox) return;
    errorBox.hidden = true;
    errorBox.textContent = '';
  }

  selectCar(selectedId);
  selectScenario(scenario);
  selectPlayMode(playMode);
  refreshLanguage();

  /** Resolves with { carId, scenario, playMode } once the player presses start. */
  function waitForStart(extraModelIds = []) {
    window.__diag = window.__diag || {};
    window.__diag.waitForStartCalled = true;
    return new Promise((resolve) => {
      let busy = false;
      const begin = async () => {
        window.__diag.beginCalled = true;
        if (busy) return;
        busy = true;
        button.disabled = true;
        hideError();

        // Procedural vehicles (the motorcycle) have no GLB to preload.
        const modelIds = [selectedId, ...extraModelIds].map((id) => {
          const entry = PLAYABLE_CARS.find((c) => c.id === id);
          if (entry) return entry.procedural ? null : (entry.modelId ?? entry.id);
          return id;
        }).filter(Boolean);
        const paths = modelIds.map(modelPath);
        if (scenario !== 'country') paths.push(...CITY_MODEL_IDS.map(cityModelPath));

        status.textContent = t('start.loading');
        if (buttonLabel) buttonLabel.textContent = '0%';
        const result = await preloadModels(paths, (progress, done, total) => {
          status.textContent = t('start.loadingCount', { done, total });
          if (buttonLabel) buttonLabel.textContent = `${Math.round(progress * 100)}%`;
        });

        if (!result.ok) {
          const names = result.failed.map((p) => p.split('/').pop());
          showError(t('start.loadError', { files: names.join(', ') }));
          status.textContent = t('start.ready');
          if (buttonLabel) buttonLabel.textContent = t('start.start');
          button.disabled = false;
          busy = false;
          return;
        }

        status.textContent = t(scenario === 'country' ? 'start.buildingTrack' : 'start.buildingCity');
        if (buttonLabel) buttonLabel.textContent = t('start.starting');
        resolve({ carId: selectedId, scenario, playMode });
      };

      button.addEventListener('click', begin);
      window.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' || root.hidden) return;
        const tag = event.target?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return;
        begin();
      });
    });
  }

  return {
    waitForStart,
    refreshLanguage,
    refreshRecords,
    setStatus: (text) => { status.textContent = text; },
    close() {
      root.classList.add('is-closing');
      setTimeout(() => { root.hidden = true; }, 340);
    },
    selected: () => selectedId,
    scenario: () => scenario,
    playMode: () => playMode,
  };
}

export const RIVAL_MODEL_IDS = RIVAL_CARS.map((r) => r.id);

import { t } from '../config/i18n.js';

/**
 * Telemetry panel.
 *
 * Values are written into prepared nodes, only when something actually changed, and
 * at 12 Hz. All labels come from `i18n.js`, so switching language updates the HUD,
 * the chips and the route block without rebuilding the DOM.
 */
const UPDATE_HZ = 12;

const PRESET_CHIP_KEY = {
  day: 'chip.presetDay',
  evening: 'chip.presetEvening',
  night: 'chip.presetNight',
  loadshedding: 'chip.presetLoad',
};

export function createHud(root) {
  const el = {
    speed: root.querySelector('#hud-speed'),
    gauge: root.querySelector('#hud-gauge-fill'),
    lap: root.querySelector('#hud-lap'),
    time: root.querySelector('#hud-time'),
    best: root.querySelector('#hud-best'),
    valid: root.querySelector('#hud-valid'),
    chips: root.querySelector('#hud-chips'),
    labels: {
      lap: root.querySelector('#hud-lap-label'),
      time: root.querySelector('#hud-time-label'),
      best: root.querySelector('#hud-best-label'),
      valid: root.querySelector('#hud-valid-label'),
    },
    route: root.querySelector('#hud-route'),
    routeLabels: {
      next: root.querySelector('#hud-nextstop-label'),
      passengers: root.querySelector('#hud-passengers-label'),
      fare: root.querySelector('#hud-fare-label'),
      damage: root.querySelector('#hud-damage-label'),
      stops: root.querySelector('#hud-stops-label'),
    },
    stopName: root.querySelector('#hud-stop-name'),
    stopDist: root.querySelector('#hud-stop-dist'),
    arrow: root.querySelector('#hud-arrow'),
    passengers: root.querySelector('#hud-passengers'),
    fare: root.querySelector('#hud-fare'),
    damage: root.querySelector('#hud-damage'),
    stops: root.querySelector('#hud-stops'),
    score: root.querySelector('#hud-score'),
    coins: root.querySelector('#hud-coins'),
    points: root.querySelector('#hud-points'),
    combo: root.querySelector('#hud-combo'),
    wanted: root.querySelector('#hud-wanted'),
    buff: root.querySelector('#hud-buff'),
  };

  const chipDefs = [
    ['cam', 'chip.cam'],
    ['auto', 'chip.auto'],
    ['rivals', 'chip.rivals'],
    ['ghost', 'chip.ghost'],
    ['map', 'chip.map'],
    ['line', 'chip.line'],
    ['lights', 'chip.lightsOn'],
    ['weather', 'chip.presetNight'],
    ['sound', 'chip.soundOn'],
    ['rain', 'chip.rainOn'],
    ['tune', 'chip.tune'],
    ['lowEnd', 'chip.lowEnd'],
  ];

  const chips = new Map();
  for (const [key, labelKey] of chipDefs) {
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.textContent = t(labelKey);
    el.chips.appendChild(chip);
    chips.set(key, { node: chip, labelKey, on: null, text: t(labelKey), removed: false });
  }

  let mode = 'lap';
  const last = {};
  let timer = 0;

  function writeText(node, key, value) {
    if (!node || last[key] === value) return;
    last[key] = value;
    node.textContent = value;
  }

  function setChip(key, on, text) {
    const chip = chips.get(key);
    if (!chip || chip.removed) return;
    const label = text ?? t(chip.labelKey);
    if (chip.text !== label) {
      chip.text = label;
      chip.node.textContent = label;
    }
    if (chip.on === on) return;
    chip.on = on;
    chip.node.classList.toggle('is-on', !!on);
  }

  function applyModeLabels() {
    if (mode === 'free') {
      writeText(el.labels.lap, 'lbl-lap', t('hud.distance'));
      writeText(el.labels.time, 'lbl-time', t('hud.elapsed'));
      writeText(el.labels.best, 'lbl-best', t('hud.top'));
      writeText(el.labels.valid, 'lbl-valid', t('hud.mode'));
    } else if (mode === 'route') {
      writeText(el.labels.lap, 'lbl-lap', t('hud.stops'));
      writeText(el.labels.time, 'lbl-time', t('hud.time'));
      writeText(el.labels.best, 'lbl-best', t('hud.best'));
      writeText(el.labels.valid, 'lbl-valid', t('hud.status'));
    } else {
      writeText(el.labels.lap, 'lbl-lap', t('hud.lap'));
      writeText(el.labels.time, 'lbl-time', t('hud.time'));
      writeText(el.labels.best, 'lbl-best', t('hud.best'));
      writeText(el.labels.valid, 'lbl-valid', t('hud.status'));
    }
    if (el.route) el.route.hidden = mode !== 'route';
    if (mode === 'route') {
      writeText(el.routeLabels.next, 'rl-next', t('hud.nextStop'));
      writeText(el.routeLabels.passengers, 'rl-pass', t('hud.passengers'));
      writeText(el.routeLabels.fare, 'rl-fare', t('hud.fare'));
      writeText(el.routeLabels.damage, 'rl-damage', t('hud.damage'));
      writeText(el.routeLabels.stops, 'rl-stops', t('hud.stops'));
    }
    // Chip labels are re-evaluated on the next update tick (chip.text differs).
  }

  function refreshLanguage() {
    for (const chip of chips.values()) chip.text = '';
    applyModeLabels();
  }

  function update(frameDt, state) {
    timer += frameDt;
    if (timer < 1 / UPDATE_HZ) return;
    timer = 0;

    const kmh = Math.max(0, Math.round(Math.abs(state.speedKmh)));
    writeText(el.speed, 'speed', String(kmh));

    const ratio = Math.min(1, Math.abs(state.speedKmh) / Math.max(state.maxKmh, 1));
    const pct = `${(ratio * 100).toFixed(0)}%`;
    if (last.gauge !== pct) {
      last.gauge = pct;
      el.gauge.style.width = pct;
    }

    if (state.score) {
      writeText(el.coins, 'coins', String(state.score.coins ?? 0));
      writeText(el.points, 'points', String(state.score.points ?? 0));
    }

    // Compact chase / combo / pickup status, inside the score row.
    const combo = state.combo ?? 0;
    if (el.combo) {
      writeText(el.combo, 'combo', combo > 1 ? `×${combo}` : '');
      if (last.comboHidden !== (combo <= 1)) {
        last.comboHidden = combo <= 1;
        el.combo.hidden = combo <= 1;
      }
    }
    const stars = state.wanted ?? 0;
    if (el.wanted) {
      const escaping = stars > 0 && state.wantedCooldown > 0 && state.wantedCooldown < (state.wantedEscape ?? 14);
      const label = stars > 0 ? `🚨${'★'.repeat(stars)}${escaping ? ` ${Math.ceil(state.wantedCooldown)}s` : ''}` : '';
      writeText(el.wanted, 'wanted', label);
      if (last.wantedHidden !== (stars <= 0)) {
        last.wantedHidden = stars <= 0;
        el.wanted.hidden = stars <= 0;
      }
    }
    if (el.buff) {
      const buff = state.boost ? '⚡' : (state.shield ? '🛡' : '');
      writeText(el.buff, 'buff', buff);
      if (last.buffHidden !== (buff === '')) {
        last.buffHidden = buff === '';
        el.buff.hidden = buff === '';
        el.buff.title = state.boost ? t('hud.boost') : (state.shield ? t('hud.shield') : '');
      }
    }

    writeText(el.lap, 'lap', String(state.lap));
    writeText(el.time, 'time', state.time);
    writeText(el.best, 'best', state.best);
    const validText = state.validText ?? (state.valid ? t('hud.ok') : t('hud.cut'));
    writeText(el.valid, 'valid', validText);
    if (last.validClass !== state.valid) {
      last.validClass = state.valid;
      el.valid.classList.toggle('is-bad', !state.valid);
      el.valid.classList.toggle('is-good', !!state.valid);
    }

    setChip('cam', true, t(`cam.${state.cameraMode ?? 'chase'}`));
    setChip('auto', state.autopilot);
    setChip('rivals', state.rivals);
    setChip('ghost', state.ghost, t(state.ghostReady ? 'chip.ghost' : 'chip.ghostOff'));
    setChip('map', state.minimap);
    setChip('line', state.racingLine);
    setChip('lights', state.lights, t(state.lights ? 'chip.lightsOn' : 'chip.lightsOff'));
    setChip('weather', state.preset !== 'day', t(PRESET_CHIP_KEY[state.preset] ?? 'chip.presetNight'));
    setChip('sound', state.sound, t(state.sound ? 'chip.soundOn' : 'chip.soundOff'));
    setChip('rain', state.rain, t(state.rain ? 'chip.rainOn' : 'chip.rainOff'));
    setChip('tune', state.tuning);
    setChip('lowEnd', !!state.lowEnd);

    if (mode === 'route' && state.route) {
      const r = state.route;
      writeText(el.stopName, 'r-stop', r.stopName ?? '—');
      writeText(el.stopDist, 'r-dist', Number.isFinite(r.distance) ? `${Math.max(0, Math.round(r.distance))} m` : '');
      writeText(el.passengers, 'r-pass', `${r.passengers}/${r.capacity}`);
      writeText(el.fare, 'r-fare', `৳${r.fare}`);
      writeText(el.damage, 'r-damage', `${r.damage}%`);
      if (last.rDamage !== r.damage) {
        last.rDamage = r.damage;
        el.damage.classList.toggle('is-bad', r.damage >= 50);
      }
      writeText(el.stops, 'r-stops', `${r.served}/${r.total}`);
      if (el.arrow && Number.isFinite(r.arrowRad)) {
        const deg = (r.arrowRad * 180) / Math.PI;
        const value = `rotate(${deg.toFixed(1)}deg)`;
        if (last.arrow !== value) {
          last.arrow = value;
          el.arrow.style.transform = value;
        }
      }
    }
  }

  return {
    update,
    refreshLanguage,
    /** 'lap' | 'free' | 'route' */
    setMode(next) {
      mode = next;
      applyModeLabels();
    },
    /** Free roam shows distance and top speed where the lap stats would be. */
    setLabels(labels) {
      for (const [slot, text] of Object.entries(labels)) {
        if (el.labels[slot]) el.labels[slot].textContent = text;
      }
    },
    /** Hides chips that make no sense in the current mode. */
    hideChips(keys) {
      for (const key of keys) {
        const chip = chips.get(key);
        if (!chip) continue;
        chip.removed = true;
        chip.node.remove();
      }
    },
    /** Small pop animation on the compact coin / points counter. */
    popScore() {
      if (!el.score) return;
      el.score.classList.remove('is-pop');
      // Force a reflow so the animation restarts on rapid pickups.
      void el.score.offsetWidth;
      el.score.classList.add('is-pop');
    },
    show() { root.hidden = false; },
    hide() { root.hidden = true; },
  };
}

/**
 * Live standings board: one row per active vehicle, ordered by race distance.
 * Rows are created once and only their text changes, so the 4 Hz update is cheap.
 */
export function createStandingsHud(root) {
  const list = root.querySelector('#standings-list');
  const rows = [];
  for (let i = 0; i < 9; i++) {
    const li = document.createElement('li');
    li.className = 'standings__row';
    li.hidden = true;
    const pos = document.createElement('span');
    pos.className = 'standings__pos';
    const name = document.createElement('span');
    name.className = 'standings__name';
    li.append(pos, name);
    list.appendChild(li);
    rows.push({ li, pos, name });
  }

  function update(entries) {
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const entry = entries[i];
      if (!entry) {
        row.li.hidden = true;
        continue;
      }
      row.li.hidden = false;
      row.pos.textContent = String(entry.position);
      row.name.textContent = entry.isPlayer ? t('standings.you') : entry.name;
      row.li.classList.toggle('is-player', !!entry.isPlayer);
    }
  }

  return {
    update,
    setVisible(next) { root.hidden = !next; },
  };
}

/** Transient messages (lap results, route hints, records). */
export function createToast(node) {
  let hideTimer = 0;
  let afterTimer = 0;

  function show(message, variant = '', duration = 2600) {
    clearTimeout(hideTimer);
    clearTimeout(afterTimer);
    node.textContent = message;
    node.className = `toast is-visible${variant ? ` is-${variant}` : ''}`;
    node.hidden = false;
    hideTimer = setTimeout(() => {
      node.classList.remove('is-visible');
      afterTimer = setTimeout(() => { node.hidden = true; }, 240);
    }, duration);
  }

  return { show };
}

/**
 * Lightweight FPS + runtime console error overlay (key `F` or the HUD `FPS` button).
 *
 * It shows FPS, frame time, draw calls, triangles, geometries/textures and the last
 * console errors / uncaught exceptions, so a problem on a phone can be read on screen.
 */
export function createPerfOverlay(renderer, loopStats) {
  const node = document.createElement('div');
  node.className = 'panel perf';
  node.hidden = true;
  document.body.appendChild(node);

  const errors = [];
  let visible = false;
  let timer = 0;

  function logError(text) {
    const stamp = new Date().toLocaleTimeString();
    errors.push(`[${stamp}] ${String(text).slice(0, 180)}`);
    while (errors.length > 8) errors.shift();
  }

  const originalError = console.error.bind(console);
  console.error = (...args) => {
    logError(args.map((a) => (a && a.message ? a.message : String(a))).join(' '));
    originalError(...args);
  };
  window.addEventListener('error', (event) => {
    logError(event.message || `${event.filename}:${event.lineno}`);
  });
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    logError(reason && reason.message ? reason.message : String(reason));
  });

  function render() {
    const info = renderer.info;
    const lines = [
      `${loopStats.fps.toFixed(0)} fps   ${loopStats.frameMs.toFixed(1)} ms`,
      `draws  ${info.render.calls}`,
      `tris   ${(info.render.triangles / 1000).toFixed(1)}k`,
      `geom   ${info.memory.geometries}   tex ${info.memory.textures}`,
      `steps  ${loopStats.steps}   progs ${info.programs?.length ?? 0}`,
      `dpr    ${renderer.getPixelRatio().toFixed(2)}   errors ${errors.length}`,
    ];
    if (errors.length) {
      lines.push('— errors —');
      for (const line of errors.slice(-4)) lines.push(line);
    }
    node.textContent = lines.join('\n');
  }

  function update(frameDt) {
    if (!visible) return;
    timer += frameDt;
    if (timer < 0.25) return;
    timer = 0;
    render();
  }

  return {
    update,
    logError,
    toggle() {
      visible = !visible;
      node.hidden = !visible;
      if (visible) render();
      return visible;
    },
    setVisible(next) {
      visible = !!next;
      node.hidden = !visible;
      if (visible) render();
    },
    isVisible: () => visible,
    errorCount: () => errors.length,
  };
}

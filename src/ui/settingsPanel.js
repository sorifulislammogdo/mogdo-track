import { t, applyI18n, getLanguage } from '../config/i18n.js';

/**
 * Settings panel (key `Q`, or the gear button in the HUD).
 *
 * Language, sound, vibration, lighting, AI traffic, graphics quality, touch controls,
 * records and safe resets. Every setting lives in `mogdotrack.settings.v1`; resets
 * only touch `mogdotrack.*` keys and never delete the old `racetrack.*` saves.
 */
export function createSettingsPanel({ settings, records, score, onAction = () => {} } = {}) {
  const root = document.createElement('section');
  root.className = 'panel settings';
  root.id = 'settings-panel';
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', 'settings-title');
  root.innerHTML = `
    <header class="settings__head">
      <h2 id="settings-title" data-i18n="set.title"></h2>
      <button type="button" class="btn btn--icon" id="settings-close" data-i18n-aria="set.close" aria-label="Close">×</button>
    </header>

    <div class="settings__group">
      <label class="settings__row" for="set-language">
        <span data-i18n="set.language"></span>
        <select id="set-language" class="settings__select">
          <option value="bn" data-i18n="set.bangla"></option>
          <option value="en" data-i18n="set.english"></option>
        </select>
      </label>
    </div>

    <h3 class="settings__section" data-i18n="set.sound"></h3>
    <div class="settings__group">
      <label class="settings__row settings__row--check" for="set-muted">
        <span data-i18n="set.mute"></span>
        <input id="set-muted" type="checkbox" />
      </label>
      <label class="settings__row settings__row--stack" for="set-volume">
        <span><span data-i18n="set.volume"></span> <b id="set-volume-out">70%</b></span>
        <input id="set-volume" type="range" min="0" max="100" step="5" />
      </label>
      <label class="settings__row settings__row--check" for="set-vibration">
        <span data-i18n="set.vibration"></span>
        <input id="set-vibration" type="checkbox" />
      </label>
    </div>

    <h3 class="settings__section" data-i18n="set.lighting"></h3>
    <div class="settings__group">
      <label class="settings__row" for="set-lighting">
        <span data-i18n="set.lighting"></span>
        <select id="set-lighting" class="settings__select">
          <option value="auto" data-i18n="lighting.auto"></option>
          <option value="day" data-i18n="lighting.day"></option>
          <option value="evening" data-i18n="lighting.evening"></option>
          <option value="night" data-i18n="lighting.night"></option>
          <option value="loadshedding" data-i18n="lighting.loadshedding"></option>
        </select>
      </label>
      <label class="settings__row" for="set-weather">
        <span data-i18n="set.weather"></span>
        <select id="set-weather" class="settings__select">
          <option value="auto" data-i18n="set.weatherAuto"></option>
          <option value="clear" data-i18n="set.clear"></option>
          <option value="rain" data-i18n="set.rain"></option>
        </select>
      </label>
      <label class="settings__row" for="set-traffic">
        <span data-i18n="set.traffic"></span>
        <select id="set-traffic" class="settings__select">
          <option value="auto" data-i18n="set.auto"></option>
          <option value="low" data-i18n="set.low"></option>
          <option value="medium" data-i18n="set.medium"></option>
          <option value="high" data-i18n="set.high"></option>
        </select>
      </label>
    </div>

    <h3 class="settings__section" data-i18n="set.quality"></h3>
    <div class="settings__group">
      <label class="settings__row" for="set-quality">
        <span data-i18n="set.quality"></span>
        <select id="set-quality" class="settings__select">
          <option value="auto" data-i18n="set.auto"></option>
          <option value="low" data-i18n="set.qualityLow"></option>
          <option value="high" data-i18n="set.qualityHigh"></option>
        </select>
      </label>
      <label class="settings__row" for="set-touch">
        <span data-i18n="set.touch"></span>
        <select id="set-touch" class="settings__select">
          <option value="auto" data-i18n="set.auto"></option>
          <option value="on" data-i18n="set.on"></option>
          <option value="off" data-i18n="set.off"></option>
        </select>
      </label>
    </div>

    <h3 class="settings__section" data-i18n="set.records"></h3>
    <dl class="settings__records">
      <div><dt data-i18n="set.bestFare"></dt><dd id="set-rec-fare">৳0</dd></div>
      <div><dt data-i18n="set.bestDistance"></dt><dd id="set-rec-distance">0.00 km</dd></div>
      <div><dt data-i18n="set.bestTime"></dt><dd id="set-rec-time">--:--</dd></div>
      <div><dt data-i18n="set.topSpeed"></dt><dd id="set-rec-speed">0 km/h</dd></div>
      <div><dt data-i18n="set.points"></dt><dd id="set-rec-points">0</dd></div>
      <div><dt data-i18n="set.coins"></dt><dd id="set-rec-coins">0</dd></div>
      <div><dt data-i18n="set.laps"></dt><dd id="set-rec-laps">0</dd></div>
      <div><dt data-i18n="set.wins"></dt><dd id="set-rec-wins">0</dd></div>
    </dl>

    <h3 class="settings__section" data-i18n="set.actions"></h3>
    <div class="settings__actions">
      <button type="button" class="btn" id="set-end-trip" data-i18n="set.endTrip"></button>
      <button type="button" class="btn" id="set-reset-records" data-i18n="set.resetRecords"></button>
      <button type="button" class="btn btn--danger" id="set-reset-settings" data-i18n="set.resetSettings"></button>
      <button type="button" class="btn" id="set-menu" data-i18n="set.menu"></button>
    </div>
    <p class="settings__note" data-i18n="set.note"></p>
  `;
  document.getElementById('ui').appendChild(root);

  const $ = (sel) => root.querySelector(sel);
  const el = {
    close: $('#settings-close'),
    language: $('#set-language'),
    muted: $('#set-muted'),
    volume: $('#set-volume'),
    volumeOut: $('#set-volume-out'),
    vibration: $('#set-vibration'),
    lighting: $('#set-lighting'),
    weather: $('#set-weather'),
    traffic: $('#set-traffic'),
    quality: $('#set-quality'),
    touch: $('#set-touch'),
    recFare: $('#set-rec-fare'),
    recDistance: $('#set-rec-distance'),
    recTime: $('#set-rec-time'),
    recSpeed: $('#set-rec-speed'),
    recPoints: $('#set-rec-points'),
    recCoins: $('#set-rec-coins'),
    recLaps: $('#set-rec-laps'),
    recWins: $('#set-rec-wins'),
    endTrip: $('#set-end-trip'),
    resetRecords: $('#set-reset-records'),
    resetSettings: $('#set-reset-settings'),
    menu: $('#set-menu'),
  };

  let visible = false;
  let lastFocus = null;
  let confirm = null; // { button, originalKey, timer }

  function formatClock(seconds) {
    const total = Math.max(0, Math.floor(seconds || 0));
    const mins = Math.floor(total / 60);
    const secs = total - mins * 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function refreshRecords() {
    const data = records.all();
    el.recFare.textContent = `৳${data.bestFare}`;
    el.recDistance.textContent = `${(data.bestDistance / 1000).toFixed(2)} km`;
    el.recTime.textContent = data.bestRouteTime > 0 ? formatClock(data.bestRouteTime) : '--:--';
    el.recSpeed.textContent = `${Math.round(data.topSpeed)} km/h`;
    const s = score?.all?.() ?? { points: 0, coins: 0, laps: 0, wins: 0 };
    el.recPoints.textContent = String(s.points);
    el.recCoins.textContent = String(s.coins);
    el.recLaps.textContent = String(s.laps);
    el.recWins.textContent = String(s.wins);
  }

  function refresh() {
    const s = settings.all();
    el.language.value = s.language;
    el.muted.checked = s.muted;
    el.volume.value = String(Math.round(s.volume * 100));
    el.volumeOut.textContent = `${Math.round(s.volume * 100)}%`;
    el.vibration.checked = s.vibration;
    el.lighting.value = s.lighting;
    el.weather.value = s.weather;
    el.traffic.value = s.traffic;
    el.quality.value = s.quality;
    el.touch.value = s.touchControls;
    refreshRecords();
    applyI18n(root);
    if (confirm) cancelConfirm();
  }

  // ── Field wiring
  el.language.addEventListener('change', () => settings.set('language', el.language.value));
  el.muted.addEventListener('change', () => settings.set('muted', el.muted.checked));
  el.volume.addEventListener('input', () => {
    const v = Math.max(0, Math.min(100, Number(el.volume.value) || 0)) / 100;
    el.volumeOut.textContent = `${Math.round(v * 100)}%`;
    settings.set('volume', v);
  });
  el.vibration.addEventListener('change', () => settings.set('vibration', el.vibration.checked));
  el.lighting.addEventListener('change', () => settings.set('lighting', el.lighting.value));
  el.weather.addEventListener('change', () => settings.set('weather', el.weather.value));
  el.traffic.addEventListener('change', () => settings.set('traffic', el.traffic.value));
  el.quality.addEventListener('change', () => settings.set('quality', el.quality.value));
  el.touch.addEventListener('change', () => settings.set('touchControls', el.touch.value));

  function cancelConfirm() {
    if (!confirm) return;
    clearTimeout(confirm.timer);
    confirm.button.textContent = t(confirm.originalKey);
    confirm = null;
  }

  function twoStep(button, originalKey, run) {
    if (confirm && confirm.button === button) {
      clearTimeout(confirm.timer);
      confirm = null;
      button.textContent = t(originalKey);
      run();
      return;
    }
    cancelConfirm();
    button.textContent = t('set.confirm');
    const timer = setTimeout(() => { cancelConfirm(); }, 3200);
    confirm = { button, originalKey, timer };
  }

  el.endTrip.addEventListener('click', () => { close(); onAction('endTrip'); });
  el.resetRecords.addEventListener('click', () => {
    twoStep(el.resetRecords, 'set.resetRecords', () => {
      records.reset();
      score?.reset?.();
      refreshRecords();
      onAction('recordsCleared');
    });
  });
  el.resetSettings.addEventListener('click', () => {
    twoStep(el.resetSettings, 'set.resetSettings', () => {
      settings.resetSettings();
      refresh();
      onAction('settingsReset');
    });
  });
  el.menu.addEventListener('click', () => { close(); onAction('menu'); });
  el.close.addEventListener('click', close);

  function onKeyDown(event) {
    if (!visible) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== 'Tab') return;
    // Simple focus trap.
    const focusable = [...root.querySelectorAll('button, select, input')].filter((node) => !node.disabled && node.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
  window.addEventListener('keydown', onKeyDown);

  function open() {
    if (visible) return;
    visible = true;
    lastFocus = document.activeElement;
    refresh();
    root.hidden = false;
    requestAnimationFrame(() => root.classList.add('is-visible'));
    el.close.focus();
  }

  function close() {
    if (!visible) return;
    visible = false;
    cancelConfirm();
    root.classList.remove('is-visible');
    setTimeout(() => { if (!visible) root.hidden = true; }, 180);
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
    lastFocus = null;
  }

  refresh();

  return {
    open,
    close,
    toggle() { if (visible) close(); else open(); },
    refresh,
    refreshLanguage() { if (visible) refresh(); else applyI18n(root); },
    isOpen: () => visible,
    language: () => getLanguage(),
  };
}

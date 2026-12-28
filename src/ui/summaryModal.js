import { t, applyI18n } from '../config/i18n.js';

/**
 * End-of-trip summary modal: fare, time, distance, passengers, damage and records.
 * Fits a 360 px phone and scrolls on short landscape screens. Replay resets the trip
 * without reloading the page; Main menu reloads to the start screen.
 */
export function createSummaryModal({ onReplay, onMenu } = {}) {
  const root = document.createElement('section');
  root.className = 'summary-modal';
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.innerHTML = `
    <div class="summary-card panel">
      <button type="button" class="summary-card__close" id="summary-close" data-i18n-aria="summary.close" aria-label="Close">×</button>
      <h2 id="summary-title" data-i18n="summary.title"></h2>
      <p id="summary-record" class="summary-card__record" hidden data-i18n="summary.record"></p>
      <dl class="summary-card__stats">
        <div id="summary-row-fare"><dt data-i18n="summary.fare"></dt><dd id="summary-fare"></dd></div>
        <div id="summary-row-time"><dt data-i18n="summary.time"></dt><dd id="summary-time"></dd></div>
        <div id="summary-row-distance"><dt data-i18n="summary.distance"></dt><dd id="summary-distance"></dd></div>
        <div id="summary-row-passengers"><dt data-i18n="summary.passengers"></dt><dd id="summary-passengers"></dd></div>
        <div id="summary-row-stops"><dt data-i18n="summary.stops"></dt><dd id="summary-stops"></dd></div>
        <div id="summary-row-damage"><dt data-i18n="summary.damage"></dt><dd id="summary-damage"></dd></div>
        <div id="summary-row-best"><dt data-i18n="summary.bestFare"></dt><dd id="summary-best"></dd></div>
        <div id="summary-row-rank" hidden><dt data-i18n="summary.rank">Rank</dt><dd id="summary-rank"></dd></div>
        <div id="summary-row-stars" hidden><dt data-i18n="summary.stars">Stars</dt><dd id="summary-stars"></dd></div>
        <div id="summary-row-trophies" hidden><dt data-i18n="summary.trophies">Trophies</dt><dd id="summary-trophies"></dd></div>
      </dl>
      <div class="summary-card__actions">
        <button type="button" class="btn btn--primary" id="summary-replay" data-i18n="summary.replay"></button>
        <button type="button" class="btn" id="summary-menu" data-i18n="summary.menu"></button>
      </div>
    </div>
  `;
  document.getElementById('ui').appendChild(root);

  const el = {
    title: root.querySelector('#summary-title'),
    record: root.querySelector('#summary-record'),
    fare: root.querySelector('#summary-fare'),
    time: root.querySelector('#summary-time'),
    distance: root.querySelector('#summary-distance'),
    passengers: root.querySelector('#summary-passengers'),
    stops: root.querySelector('#summary-stops'),
    damage: root.querySelector('#summary-damage'),
    best: root.querySelector('#summary-best'),
    rank: root.querySelector('#summary-rank'),
    stars: root.querySelector('#summary-stars'),
    trophies: root.querySelector('#summary-trophies'),
    rows: {
      fare: root.querySelector('#summary-row-fare'),
      passengers: root.querySelector('#summary-row-passengers'),
      stops: root.querySelector('#summary-row-stops'),
      damage: root.querySelector('#summary-row-damage'),
      best: root.querySelector('#summary-row-best'),
      rank: root.querySelector('#summary-row-rank'),
      stars: root.querySelector('#summary-row-stars'),
      trophies: root.querySelector('#summary-row-trophies'),
    },
    replay: root.querySelector('#summary-replay'),
    menu: root.querySelector('#summary-menu'),
  };

  let isOpen = false;
  let onClose = null;

  function formatClock(seconds) {
    const total = Math.max(0, Math.floor(seconds || 0));
    const mins = Math.floor(total / 60);
    const secs = total - mins * 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function show(summary = {}, options = {}) {
    const isMarathon = summary.isMarathon === true;
    const isRoute = summary.isRoute !== false && !isMarathon;
    const record = summary.record === true;

    el.fare.textContent = `৳${Math.round(summary.fare || 0)}`;
    el.time.textContent = formatClock(summary.time);
    el.distance.textContent = `${((summary.distance || 0) / 1000).toFixed(2)} km`;
    el.passengers.textContent = String(summary.passengers ?? 0);
    el.stops.textContent = `${summary.stopsServed ?? 0}/${summary.stopCount ?? 0}`;
    el.damage.textContent = `${Math.round(summary.damage || 0)}%`;
    el.best.textContent = `৳${Math.round(summary.bestFare || 0)}`;

    el.rows.fare.hidden = !isRoute;
    el.rows.passengers.hidden = !isRoute;
    el.rows.stops.hidden = !isRoute;
    el.rows.damage.hidden = !isRoute;
    el.rows.best.hidden = !(isRoute && (summary.bestFare || 0) > 0);
    el.rows.rank.hidden = !isMarathon;
    el.rows.stars.hidden = !isMarathon;
    el.rows.trophies.hidden = !isMarathon;
    if (isMarathon) {
      el.time.textContent = formatClock(summary.time);
      el.rank.textContent = `#${summary.rank ?? 1}`;
      el.stars.textContent = '⭐'.repeat(Math.max(0, summary.stars ?? 0)) || '—';
      el.trophies.textContent = Array.isArray(summary.trophies) && summary.trophies.length
        ? summary.trophies.map((t) => t.icon || t.name).join(' ')
        : '—';
    }
    el.record.hidden = !record;

    applyI18n(root);
    if (isMarathon) {
      if (el.title) el.title.textContent = t('summary.finishTitle');
      el.replay.textContent = 'Restart';
      el.menu.textContent = 'Next Challenge';
    }
    onClose = options.onClose ?? null;
    root.hidden = false;
    isOpen = true;
    requestAnimationFrame(() => root.classList.add('is-visible'));
  }

  function hide() {
    if (!isOpen) return;
    isOpen = false;
    root.classList.remove('is-visible');
    setTimeout(() => { if (!isOpen) root.hidden = true; }, 200);
    onClose?.();
    onClose = null;
  }

  root.querySelector('#summary-close')?.addEventListener('click', hide);
  el.replay.addEventListener('click', () => {
    hideSilently();
    onReplay?.();
  });
  el.menu.addEventListener('click', () => {
    hideSilently();
    onMenu?.();
  });
  root.addEventListener('pointerdown', (event) => {
    if (event.target === root) hide();
  });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOpen) hide();
  });

  function hideSilently() {
    isOpen = false;
    onClose = null;
    root.classList.remove('is-visible');
    root.hidden = true;
  }

  return {
    show,
    hide,
    refreshLanguage() { if (isOpen) applyI18n(root); },
    isOpen: () => isOpen,
  };
}

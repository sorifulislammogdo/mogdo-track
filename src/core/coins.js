/**
 * Score, coins and pickups, stored under `mogdotrack.score.v1`.
 *
 * Old `racetrack.*` keys stay untouched. The score is a running total across
 * sessions: coins collected, points earned, valid laps and race wins.
 */
const STORAGE_KEY = 'mogdotrack.score.v1';

export const SCORE_DEFAULTS = {
  points: 0,
  coins: 0,
  laps: 0,
  wins: 0,
};

export const COIN_POINTS = 5;
export const LAP_POINTS = 100;
export const WIN_POINTS = 200;
export const CHECKPOINT_POINTS = 25;
export const NEAR_MISS_POINTS = 15;
export const EVADE_POINTS = 150;
export const MAX_COIN_COMBO = 5;

function read() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    const out = { ...SCORE_DEFAULTS };
    if (!raw || typeof raw !== 'object') return out;
    for (const key of Object.keys(SCORE_DEFAULTS)) {
      if (Number.isFinite(raw[key]) && raw[key] > 0) out[key] = Math.floor(raw[key]);
    }
    return out;
  } catch {
    return { ...SCORE_DEFAULTS };
  }
}

export function createScoreboard() {
  let values = read();
  const listeners = new Set();

  function persist() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(values)); } catch { /* quota / private mode */ }
  }

  /**
   * Adds points and counters. Returns the new totals and the delta.
   * @param {{points?:number, coins?:number, laps?:number, wins?:number}} delta
   */
  function add(delta = {}) {
    const points = Math.max(0, Math.round(Number(delta.points) || 0));
    const coins = Math.max(0, Math.round(Number(delta.coins) || 0));
    const laps = Math.max(0, Math.round(Number(delta.laps) || 0));
    const wins = Math.max(0, Math.round(Number(delta.wins) || 0));
    if (!points && !coins && !laps && !wins) return { ...values, gained: 0 };
    values.points += points;
    values.coins += coins;
    values.laps += laps;
    values.wins += wins;
    persist();
    for (const fn of listeners) fn({ ...values }, { points, coins, laps, wins });
    return { ...values, gained: points };
  }

  function reset() {
    values = { ...SCORE_DEFAULTS };
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    for (const fn of listeners) fn({ ...values }, null);
    return { ...values };
  }

  return {
    all: () => ({ ...values }),
    add,
    reset,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}

/** Places one item on a route at arc length `s` and lateral lane offset. */
function placeOnPath(path, item, s, lane, lift) {
  const probe = { x: 0, y: 0, z: 0, s: 0, segment: 0 };
  path.sample(s, probe);
  // `sample` has no tangent; a nearest lookup also fills the tangent and height.
  path.nearest(probe.x, probe.z, -1, probe);
  item.x = probe.x + -probe.tangentZ * lane;
  item.z = probe.z + probe.tangentX * lane;
  item.y = (probe.y || 0) + lift;
}

/**
 * Collectibles along one or more routes.
 *
 * Each route entry is `{ path, arcs, perArc, spacing, lane }`: `arcs` coin clusters
 * spread evenly along the path, each `perArc` coins long, one every `spacing` metres,
 * set in the lane at `lane` metres from the centre (alternating sides per arc).
 * Arc 0 starts at the first coin so the start straight always has a line of coins.
 */
export function createCoinField({
  path = null,
  routes = null,
  count = null,
  laneAlternate = 1.25,
  pickupRadius = 2.9,
  respawnSeconds = 24,
} = {}) {
  const list = routes ?? (path ? [{ path, count, perArc: 1, spacing: 0, lane: laneAlternate }] : []);
  const coins = [];
  const collected = { count: 0 };

  for (const route of list) {
    if (!route?.path) continue;
    const total = route.path.totalLength;
    let arcCount = route.arcs;
    let perArc = route.perArc ?? 1;
    let spacing = route.spacing ?? 0;
    if (arcCount === undefined) {
      arcCount = Math.max(1, Math.ceil((route.count ?? 12) / Math.max(1, perArc)));
    }
    const lane = Math.abs(route.lane ?? laneAlternate);
    for (let a = 0; a < arcCount; a++) {
      const side = a % 2 === 0 ? 1 : -1;
      const centre = ((a + 0.5) / arcCount) * total;
      for (let k = 0; k < perArc; k++) {
        const coin = { x: 0, y: 0, z: 0, active: true, respawn: 0, phase: 0 };
        const s = ((centre + (k - (perArc - 1) * 0.5) * spacing) % total + total) % total;
        placeOnPath(route.path, coin, s, side * lane, 1.0);
        coin.phase = (a * 3 + k) * 0.7;
        coins.push(coin);
      }
    }
  }

  /**
   * Checks the player against active coins. Returns an array of picked coins (may be
   * empty).
   */
  function update(dt, carPos) {
    const picked = [];
    const py = carPos.y || 0;
    for (const coin of coins) {
      if (!coin.active) {
        coin.respawn -= dt;
        if (coin.respawn <= 0) coin.active = true;
        continue;
      }
      const dx = carPos.x - coin.x;
      const dz = carPos.z - coin.z;
      if (dx * dx + dz * dz > pickupRadius * pickupRadius) continue;
      if (Math.abs(py + 0.9 - coin.y) > 3.2) continue;
      coin.active = false;
      coin.respawn = respawnSeconds;
      collected.count += 1;
      picked.push(coin);
    }
    return picked;
  }

  return {
    coins,
    update,
    collected: () => collected.count,
    activeCount: () => coins.reduce((n, c) => n + (c.active ? 1 : 0), 0),
  };
}

/**
 * Weaving Rush pickups: boost (cyan) and shield (green), alternating along the route.
 * Same update contract as the coin field; each item carries `type`.
 */
export function createPickupField({
  routes = [],
  pickupRadius = 3.2,
  respawnSeconds = 34,
} = {}) {
  const pickups = [];
  let index = 0;
  for (const route of routes) {
    if (!route?.path) continue;
    const total = route.path.totalLength;
    const n = Math.max(1, route.count ?? 2);
    for (let k = 0; k < n; k++) {
      const item = {
        type: index % 2 === 0 ? 'boost' : 'shield',
        x: 0, y: 0, z: 0,
        active: true,
        respawn: 0,
        phase: index * 1.1,
      };
      const s = ((k + 0.62) / n) * total;
      placeOnPath(route.path, item, s, (index % 2 === 0 ? 1 : -1) * 1.4, 1.3);
      pickups.push(item);
      index += 1;
    }
  }

  function update(dt, carPos) {
    const picked = [];
    const py = carPos.y || 0;
    for (const item of pickups) {
      if (!item.active) {
        item.respawn -= dt;
        if (item.respawn <= 0) item.active = true;
        continue;
      }
      const dx = carPos.x - item.x;
      const dz = carPos.z - item.z;
      if (dx * dx + dz * dz > pickupRadius * pickupRadius) continue;
      if (Math.abs(py + 0.9 - item.y) > 3.6) continue;
      item.active = false;
      item.respawn = respawnSeconds;
      picked.push(item);
    }
    return picked;
  }

  return {
    pickups,
    update,
    activeCount: () => pickups.reduce((n, c) => n + (c.active ? 1 : 0), 0),
  };
}

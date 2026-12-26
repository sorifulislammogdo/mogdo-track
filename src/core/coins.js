/**
 * Score and coins, stored under `mogdotrack.score.v1`.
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

/**
 * Collectible coins along a path. Coins are pure data here; the visual layer reads
 * `coins` and the HUD reads the counters.
 */
export function createCoinField({ path, count = 40, laneAlternate = 1.25, pickupRadius = 2.8, respawnSeconds = 22 } = {}) {
  const total = path.totalLength;
  const coins = [];
  const probe = { x: 0, y: 0, z: 0, s: 0 };

  function place(coin, index) {
    const s = ((index + 0.5) / count) * total;
    path.sample(s, probe);
    // `sample` has no tangent; a nearest lookup also fills the tangent and height.
    path.nearest(probe.x, probe.z, -1, probe);
    // Perpendicular to the path tangent, alternating sides so both lanes get coins.
    const side = index % 2 === 0 ? 1 : -1;
    coin.x = probe.x + -probe.tangentZ * side * laneAlternate;
    coin.z = probe.z + probe.tangentX * side * laneAlternate;
    coin.y = (probe.y || 0) + 1.0;
    coin.active = true;
    coin.respawn = 0;
    coin.phase = index * 0.7;
  }

  for (let i = 0; i < count; i++) {
    const coin = { x: 0, y: 0, z: 0, active: true, respawn: 0, phase: 0 };
    place(coin, i);
    coins.push(coin);
  }

  const collected = { count: 0 };

  /**
   * Checks the player against active coins. Returns an array of picked coins (may be
   * empty), plus the new total count.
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

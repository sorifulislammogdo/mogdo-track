import { createResult } from './trackPath.js';

/**
 * Live standings: the player and every active AI rival ranked by distance covered
 * along the shared loop. Every vehicle's distance is accumulated from its nearest
 * point on the path, relative to the player's start point, so a car that starts
 * across the finish line or wraps past it keeps counting forward instead of jumping.
 *
 * Allocation-free refresh: entry objects are created once and their distance /
 * position fields are updated in place (20 rivals at 4 Hz).
 */
export function createStandings({ path, aiRivals, car, updateHz = 4 }) {
  const playerResult = createResult();
  const half = path.totalLength * 0.5;
  let playerHint = -1;
  let playerStartS = null;
  let playerLastS = null;
  let playerDistance = 0;
  let timer = 0;
  let order = [];

  const rivals = aiRivals.rivals.map((rival) => ({
    rival,
    hint: -1,
    lastS: null,
    distance: 0,
    result: createResult(),
    entry: { name: rival.displayName ?? 'AI', isPlayer: false, distance: 0, position: 0 },
  }));
  const playerEntry = { name: null, isPlayer: true, distance: 0, position: 0 };
  const pool = rivals.map((state) => state.entry);
  pool.push(playerEntry);

  function gapAhead(from, to) {
    let delta = to - from;
    if (delta > half) delta -= path.totalLength;
    if (delta < -half) delta += path.totalLength;
    return delta;
  }

  function refresh() {
    const pos = car.group.position;
    const near = path.nearest(pos.x, pos.z, playerHint, playerResult);
    playerHint = near.segment;
    if (playerStartS === null) {
      playerStartS = near.s;
      playerLastS = near.s;
      playerDistance = 0;
    } else {
      playerDistance += gapAhead(playerLastS, near.s);
      playerLastS = near.s;
    }

    // Compact live entries in place, then sort the pool (entries has the active set).
    let count = 0;
    for (const state of rivals) {
      if (!state.rival.group.visible) continue;
      const rp = state.rival.group.position;
      const rn = path.nearest(rp.x, rp.z, state.hint, state.result);
      state.hint = rn.segment;
      if (state.lastS === null) state.distance = gapAhead(playerStartS, rn.s);
      else state.distance += gapAhead(state.lastS, rn.s);
      state.lastS = rn.s;
      state.entry.distance = state.distance;
      pool[count++] = state.entry;
    }
    playerEntry.distance = playerDistance;
    pool[count++] = playerEntry;
    pool.length = count;
    pool.sort((a, b) => b.distance - a.distance);
    for (let i = 0; i < count; i++) pool[i].position = i + 1;
    order = pool;
    return order;
  }

  function update(frameDt) {
    timer += frameDt;
    if (timer < 1 / updateHz) return false;
    timer = 0;
    refresh();
    return true;
  }

  /** Clears accumulated race distance (used when the player restarts the race). */
  function reset() {
    playerHint = -1;
    playerStartS = null;
    playerLastS = null;
    playerDistance = 0;
    timer = 0;
    for (const state of rivals) {
      state.hint = -1;
      state.lastS = null;
      state.distance = 0;
      state.entry.distance = 0;
      state.entry.position = 0;
    }
    playerEntry.distance = 0;
    playerEntry.position = 0;
    order = [];
  }

  return {
    update,
    reset,
    list: () => order,
    playerPosition: () => {
      for (let i = 0; i < order.length; i++) if (order[i].isPlayer) return order[i].position;
      return 0;
    },
  };
}

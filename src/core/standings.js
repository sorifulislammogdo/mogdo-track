import { createResult } from './trackPath.js';

/**
 * Live standings: the player and every active AI rival ranked by distance covered
 * along the shared loop. Every vehicle's distance is accumulated from its nearest
 * point on the path, relative to the player's start point, so a car that starts
 * across the finish line or wraps past it keeps counting forward instead of jumping.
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
  }));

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

    const entries = [];
    for (const state of rivals) {
      if (!state.rival.group.visible) continue;
      const rp = state.rival.group.position;
      const rn = path.nearest(rp.x, rp.z, state.hint, state.result);
      state.hint = rn.segment;
      if (state.lastS === null) state.distance = gapAhead(playerStartS, rn.s);
      else state.distance += gapAhead(state.lastS, rn.s);
      state.lastS = rn.s;
      entries.push({ name: state.rival.displayName ?? 'AI', isPlayer: false, distance: state.distance });
    }
    entries.push({ name: null, isPlayer: true, distance: playerDistance });
    entries.sort((a, b) => b.distance - a.distance);
    order = entries.map((entry, index) => ({ ...entry, position: index + 1 }));
    return order;
  }

  function update(frameDt) {
    timer += frameDt;
    if (timer < 1 / updateHz) return false;
    timer = 0;
    refresh();
    return true;
  }

  return {
    update,
    list: () => order,
    playerPosition: () => order.find((entry) => entry.isPlayer)?.position ?? 0,
  };
}

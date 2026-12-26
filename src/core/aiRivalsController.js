import { createPathDriver } from './pathDriver.js';
import { createResult } from './trackPath.js';

/** Distinct lanes so the field does not drive in single file. */
const LANES = [5.4, 2.7, -2.7, -5.4, 5.4, 2.7, -2.7, -5.4];

/** Traffic density -> number of active rivals (7-8 AI vehicles on the circuit). */
export const TRAFFIC_COUNTS = { low: 7, medium: 7, high: 8 };

/**
 * Drives every rival with the shared pure-pursuit driver, plus a one-dimensional
 * "car ahead" check: rivals have no mutual collision, so without it they converge on
 * the same racing line and stack into one another at the first corner.
 *
 * Traffic density is an active count on top of the spawned rivals: low = 1,
 * medium = 2, high = all four. Inactive rivals are hidden, parked and skipped.
 */
export function createAIRivalsController(rivals, path, playerCar = null) {
  let enabled = true;
  let activeCount = rivals.length;

  const states = rivals.map((rival, i) => ({
    rival,
    lane: rival.laneOffset ?? LANES[i % LANES.length],
    active: true,
    driver: createPathDriver(rival, path, {
      pace: rival.pace ?? 0.68 + i * 0.03,
      laneOffset: rival.laneOffset ?? LANES[i % LANES.length],
      steerDeadbandDeg: 1.1,
      lookAheadBase: 3.6,
      lookAheadPerSpeed: 0.38,
      lookAheadMax: 10.8,
    }),
    s: 0,
  }));

  const playerResult = createResult();
  let playerHint = -1;
  const half = path.totalLength * 0.5;

  /** Signed gap from a to b along the lap, in [-half, +half]. */
  function gapAhead(from, to) {
    let delta = to - from;
    if (delta > half) delta -= path.totalLength;
    if (delta < -half) delta += path.totalLength;
    return delta;
  }

  function syncVisibility() {
    for (let i = 0; i < states.length; i++) {
      const state = states[i];
      state.active = i < activeCount;
      const show = enabled && state.active;
      state.rival.group.visible = show;
      if (show) state.driver.resetHint();
      else state.rival.speed = 0;
    }
  }

  function update(dt) {
    if (!enabled) return;

    let playerS = null;
    if (playerCar) {
      const pos = playerCar.group.position;
      const nearest = path.nearest(pos.x, pos.z, playerHint, playerResult);
      playerHint = nearest.segment;
      playerS = nearest.s;
    }

    for (const state of states) {
      if (!state.active) continue;
      const keys = state.driver.update();
      state.s = state.driver.arcLength();

      // Lift off / brake when something sits just ahead in the same lane.
      let blocked = false;
      for (const other of states) {
        if (other === state || !other.active) continue;
        const gap = gapAhead(state.s, other.s);
        if (gap > 0 && gap < 5 && Math.abs(other.lane - state.lane) < 1.1) { blocked = true; break; }
      }
      if (!blocked && playerS !== null) {
        const gap = gapAhead(state.s, playerS);
        if (gap > 0 && gap < 4.5) blocked = true;
      }
      if (blocked) {
        keys.delete('ArrowUp');
        if (Math.abs(state.rival.speed) > 3) keys.add('ArrowDown');
      }

      state.rival.update(dt, keys);
    }
  }

  function updateVisuals(frameDt) {
    if (!enabled) return;
    for (const state of states) {
      if (state.active) state.rival.updateVisuals(frameDt);
    }
  }

  return {
    update,
    updateVisuals,
    isEnabled: () => enabled,
    setEnabled(next) {
      enabled = !!next;
      syncVisibility();
    },
    /** Number of on-road rivals; clamped to the spawned count. */
    setActiveCount(next) {
      activeCount = Math.max(0, Math.min(rivals.length, Math.round(Number(next) || 0)));
      syncVisibility();
      return activeCount;
    },
    setDensity(level) {
      return this.setActiveCount(TRAFFIC_COUNTS[level] ?? TRAFFIC_COUNTS.medium);
    },
    activeCount: () => activeCount,
    rivals: states.map((s) => s.rival),
    trackErrors: () => states.filter((s) => s.active).map((s) => s.driver.trackError()),
  };
}

import { createPathDriver } from './pathDriver.js';
import { createResult } from './trackPath.js';
import { createPathContainment, bodyHalfWidth } from './collisionSystem.v2.js';
import { TRACK } from '../scene/track.js';
import { ACTIVE_VEHICLE_TARGET } from '../config/carCatalog.js';

/** Racing lanes: two rows of four, 2.7 m apart and clear of lane 0. */
const LANES_RACE = [5.4, 2.7, -2.7, -5.4, 5.4, 2.7, -2.7, -5.4];
/** Cruise lanes: just two lanes, an easy flow of city traffic. */
const LANES_CRUISE = [3.4, -3.4, 3.4, -3.4, 3.4, -3.4, 3.4, -3.4];
/** Weave lanes: all four lanes filled, so the stream is dense across the road. */
const LANES_WEAVE = [5.4, 2.7, -2.7, -5.4, 5.4, 2.7, -2.7, -5.4];

/**
 * Active on-track vehicles (AI racers + traffic): 12 / 16 / 20 so the circuit
 * always feels alive (15–20 target on mid/high devices, trimmed for weak phones).
 */
export const TRAFFIC_COUNTS = { ...ACTIVE_VEHICLE_TARGET };

/** Rivals further than this from the player (beyond the fog) update at 20 Hz. */
const LOD_DISTANCE = 240;
const LOD_EVERY = 3;

/**
 * Speed tiers.
 *  - `race`: competitive rivals during circuit races. Faster than before, but below
 *    the player's cars, so full throttle still has clear overtake headroom.
 *  - `cruise`: medium city traffic for free roam and the bus route. Calm and slow.
 */
export const SPEED_TIERS = {
  race: { speedScale: 1.18, accelScale: 1.15, paceScale: 1.0, paceMin: 0.8, lanes: LANES_RACE },
  cruise: { speedScale: 0.72, accelScale: 0.85, paceScale: 0.84, paceMin: 0.6, lanes: LANES_CRUISE },
  // Chase / Weaving Rush: mid-speed four-lane streams, varied enough to weave through.
  weave: { speedScale: 0.92, accelScale: 1.05, paceScale: 0.9, paceMin: 0.68, lanes: LANES_WEAVE },
};

/**
 * Drives every rival with the shared pure-pursuit driver, plus:
 *  - rail containment, so rivals cannot clip through the guardrails;
 *  - a one-dimensional "car ahead" check with lane changes, so they do not stack;
 *  - a forward-only lap counter for each rival;
 *  - switchable speed tier (race / cruise).
 */
export function createAIRivalsController(rivals, path, playerCar = null, options = {}) {
  let enabled = true;
  let activeCount = rivals.length;
  let tier = options.tier ?? 'cruise';

  const usesRails = !!options.rails && !!path;
  const corridor = TRACK.railOffset - TRACK.railThickness * 0.5 - 0.04;
  const total = path?.totalLength ?? 1;
  const half = total * 0.5;

  const states = rivals.map((rival, i) => {
    const baseRival = rival.laneOffset ?? LANES_RACE[i % LANES_RACE.length];
    const containment = usesRails ? createPathContainment(path, corridor) : null;
    return {
      index: i,
      rival,
      baseLane: baseRival,
      lane: baseRival,
      active: true,
      driver: createPathDriver(rival, path, {
        pace: rival.pace ?? 0.68 + i * 0.03,
        laneOffset: baseRival,
        steerDeadbandDeg: 1.1,
        lookAheadBase: 3.6,
        lookAheadPerSpeed: 0.38,
        lookAheadMax: 10.8,
      }),
      containment,
      s: 0,
      lastS: null,
      distance: 0,
      laps: 0,
      laneThink: i * 0.07,
      stuck: 0,
      lodTick: i % LOD_EVERY,
    };
  });

  const playerResult = createResult();
  let playerHint = -1;

  /** Signed gap from a to b along the lap, in [-half, +half]. */
  function gapAhead(from, to) {
    let delta = to - from;
    if (delta > half) delta -= total;
    if (delta < -half) delta += total;
    return delta;
  }

  function laneFree(state, lane, statesList) {
    for (const other of statesList) {
      if (other === state || !other.active) continue;
      if (Math.abs(other.lane - lane) > 1.4) continue;
      const gap = gapAhead(state.s, other.s);
      if (gap > -5.5 && gap < 12) return false;
    }
    return true;
  }

  function applyTier() {
    const spec = SPEED_TIERS[tier] ?? SPEED_TIERS.cruise;
    for (const state of states) {
      const rival = state.rival;
      const baseMax = rival.baseMaxSpeed ?? rival.maxSpeed;
      const baseAccel = rival.baseAccel ?? rival.accelRate;
      rival.maxSpeed = baseMax * spec.speedScale;
      rival.accelRate = baseAccel * spec.accelScale;
      const basePace = rival.basePace ?? rival.pace ?? 0.78;
      const pace = Math.min(0.95, Math.max(spec.paceMin, basePace * spec.paceScale));
      state.driver.setPace(pace);
      const lane = spec.lanes[state.index % spec.lanes.length];
      state.lane = lane;
      state.driver.setLane(lane);
    }
  }

  function syncVisibility() {
    for (let i = 0; i < states.length; i++) {
      const state = states[i];
      state.active = i < activeCount;
      const show = enabled && state.active;
      state.rival.group.visible = show;
      if (show) {
        state.driver.resetHint();
        if (state.containment && state.rival.group.position) {
          // Drop any stale hint after the rival was hidden and skipped.
          state.containment.measure(state.rival.group.position, 1);
        }
      } else {
        state.rival.speed = 0;
      }
    }
  }

  function update(dt) {
    if (!enabled) return;

    let playerS = null;
    let playerSide = 0;
    if (playerCar) {
      const pos = playerCar.group.position;
      const nearest = path.nearest(pos.x, pos.z, playerHint, playerResult);
      playerHint = nearest.segment;
      playerS = nearest.s;
      playerSide = nearest.side;
    }

    for (const state of states) {
      if (!state.active) continue;

      // Off-screen / far-away throttle: rivals behind the fog skip two of every
      // three physics steps, which keeps 20 cars cheap on weak phones. They are
      // updated again as soon as they come within LOD_DISTANCE of the player.
      if (playerS !== null) {
        const far = Math.abs(gapAhead(playerS, state.s)) > LOD_DISTANCE;
        if (far) {
          state.lodTick = (state.lodTick + 1) % LOD_EVERY;
          if (state.lodTick !== 0) continue;
        }
      }

      const keys = state.driver.update();
      const s = state.driver.arcLength();

      // Lap counting: accumulate forward distance around the loop and only count a
      // lap after a full loop's worth of travel. A rival that starts just behind the
      // start line (row 2 of the grid) must not get a free lap on its first metre.
      if (state.lastS !== null) {
        let delta = s - state.lastS;
        if (delta > half) delta -= total;
        else if (delta < -half) delta += total;
        if (delta > 0) {
          state.distance += delta;
          if (state.distance >= total) {
            state.laps += 1;
            state.distance -= total;
          }
        }
      }
      state.lastS = s;
      state.s = s;

      // Lane choice: find a blocker ahead in this lane, then look for a free lane.
      state.laneThink -= dt;
      let blockedBy = null;
      for (const other of states) {
        if (other === state || !other.active) continue;
        const gap = gapAhead(s, other.s);
        if (gap > 0 && gap < 9 && Math.abs(other.lane - state.lane) < 1.5) { blockedBy = other; break; }
      }
      let playerBlocked = false;
      if (playerS !== null) {
        const gap = gapAhead(s, playerS);
        if (gap > 0 && gap < 6.5 && Math.abs(playerSide - state.lane) < 2.6) playerBlocked = true;
      }

      if ((blockedBy || playerBlocked) && state.laneThink <= 0) {
        state.laneThink = 0.7;
        const spec = SPEED_TIERS[tier] ?? SPEED_TIERS.cruise;
        const lanes = spec.lanes;
        const ownIndex = lanes.indexOf(state.lane);
        const candidates = [];
        for (const lane of lanes) {
          if (lane === state.lane) continue;
          if (Math.abs(lane - state.lane) < 1.5) continue;
          if (laneFree(state, lane, states)) candidates.push(lane);
        }
        if (playerS !== null) {
          // Do not merge straight into the player's lane.
          for (let i = candidates.length - 1; i >= 0; i--) {
            const gap = gapAhead(s, playerS);
            if (gap > -5 && gap < 10 && Math.abs(playerSide - candidates[i]) < 2.4) candidates.splice(i, 1);
          }
        }
        if (candidates.length) {
          // Prefer the lane closest to the current one, and stay off the rail side.
          candidates.sort((a, b) => Math.abs(a - state.lane) - Math.abs(b - state.lane));
          state.lane = candidates[0];
          state.driver.setLane(state.lane);
          blockedBy = null;
          playerBlocked = false;
        } else if (ownIndex < 0) {
          state.lane = lanes[state.index % lanes.length];
          state.driver.setLane(state.lane);
        }
      }

      if (blockedBy || playerBlocked) {
        keys.delete('ArrowUp');
        if (Math.abs(state.rival.speed) > 3) keys.add('ArrowDown');
      }

      state.rival.update(dt, keys);

      // Guardrail containment, same rule as the player: slide along, never clip out.
      if (state.containment) {
        state.containment.resolve(state.rival, bodyHalfWidth(state.rival));
      }

      // Recovery: a car wedged in a collision or stuck behind a pile-up gets a
      // gentle lane pick and rolling start instead of freezing mid-road forever.
      if (Math.abs(state.rival.speed) < 1.2) state.stuck += dt;
      else state.stuck = 0;
      if (state.stuck > 3.2) {
        state.stuck = 0;
        const spec = SPEED_TIERS[tier] ?? SPEED_TIERS.cruise;
        const lanes = spec.lanes;
        state.lane = lanes[state.index % lanes.length];
        state.driver.setLane(state.lane);
        state.driver.resetHint();
        state.rival.speed = 4;
        state.rival.steerInput = 0;
      }
    }
  }

  function updateVisuals(frameDt) {
    if (!enabled) return;
    for (const state of states) {
      if (state.active) state.rival.updateVisuals(frameDt);
    }
  }

  // Apply the starting tier now, so race rivals are competitive from the first frame.
  applyTier();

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
    setTier(next) {
      tier = next === 'race' ? 'race' : (next === 'weave' ? 'weave' : 'cruise');
      applyTier();
      return tier;
    },
    tier: () => tier,
    activeCount: () => activeCount,
    rivals: states.map((s) => s.rival),
    rivalLaps: () => states.filter((s) => s.active).map((s) => s.laps),
    leaderLaps: () => states.reduce((max, s) => (s.active ? Math.max(max, s.laps) : max), 0),
    leaderLane: () => states,
    trackErrors: () => states.filter((s) => s.active).map((s) => s.driver.trackError()),
  };
}

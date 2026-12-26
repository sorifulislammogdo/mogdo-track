import { createResult } from './trackPath.js';

/**
 * Stop-to-stop bus route.
 *
 * Stops are placed along the active loop path. The vehicle serves them in order:
 *   - stop inside the zone at walking pace for a moment,
 *   - passengers whose destination is this stop get off,
 *   - waiting passengers board (up to the seat capacity) and pay the fare in ৳,
 *   - the next stop becomes the target; after the last one the trip ends.
 *
 * Collisions raise the damage level and cut a small fare penalty (throttled).
 * No input key is needed to board: stopping the vehicle is enough, so touch and
 * keyboard players play the same way.
 */
export const STOP_KEYS = ['stop.shahbag', 'stop.motijheel', 'stop.farmgate', 'stop.sayedabad', 'stop.gulistan', 'stop.dhanmondi'];
export const STOP_FRACTIONS = [0.10, 0.26, 0.42, 0.58, 0.74, 0.90];

const STOP_RADIUS = 7.5;
const STOP_SPEED = 0.9;        // m/s — slow enough to count as stopped
const DWELL_TIME = 0.9;        // seconds held inside the zone
const MAX_DAMAGE = 100;
const PENALTY_AMOUNT = 20;
const PENALTY_COOLDOWN = 1.3;

export function createRouteController({
  path,
  roadWidth = 7,
  car,
  capacity = 30,
  farePerPassenger = 25,
  stopKeys = STOP_KEYS,
  markerOffset = roadWidth * 0.5 + 1.6,
  onEvent = () => {},
} = {}) {
  const sampleA = createResult();
  const sampleB = createResult();
  const nearest = createResult();
  let hint = -1;

  function tangentAt(s) {
    path.sample(s - 1.5, sampleA);
    path.sample(s + 1.5, sampleB);
    const tx = sampleB.x - sampleA.x;
    const tz = sampleB.z - sampleA.z;
    const len = Math.hypot(tx, tz) || 1;
    return { x: tx / len, z: tz / len };
  }

  const stops = stopKeys.map((nameKey, i) => {
    const u = STOP_FRACTIONS[Math.min(i, STOP_FRACTIONS.length - 1)];
    const s = u * path.totalLength;
    const point = path.sample(s, sampleA);
    const x = point.x;
    const z = point.z;
    const tangent = tangentAt(s);
    // Right-hand side of travel: (tz, -tx). Marker pole + sign sit just off the road
    // (or just inside the kerb of a narrow street in free roam).
    const side = markerOffset;
    return {
      index: i,
      nameKey,
      u,
      s,
      x,
      z,
      markerX: x + tangent.z * side,
      markerZ: z - tangent.x * side,
      served: false,
    };
  });

  const state = {
    started: false,
    ended: false,
    nextStopIndex: 0,
    dwell: 0,
    tripTime: 0,
    odometer: 0,
    fare: 0,
    passengersCarried: 0,
    damage: 0,
    penaltyCooldown: 0,
    onboard: [],          // destination stop index per passenger
    waiting: [],
    summary: null,
    lastAnnouncedStop: -1,
  };

  function seedWaiting() {
    state.waiting = stops.map((stop, i) => (i === 0 ? 4 + Math.floor(Math.random() * 4) : 3 + Math.floor(Math.random() * 6)));
  }
  seedWaiting();

  function reset() {
    state.started = false;
    state.ended = false;
    state.nextStopIndex = 0;
    state.dwell = 0;
    state.tripTime = 0;
    state.odometer = 0;
    state.fare = 0;
    state.passengersCarried = 0;
    state.damage = 0;
    state.penaltyCooldown = 0;
    state.onboard = [];
    state.summary = null;
    state.lastAnnouncedStop = -1;
    hint = -1;
    for (const stop of stops) stop.served = false;
    seedWaiting();
  }

  function nextStop() {
    return state.ended ? null : stops[state.nextStopIndex] ?? null;
  }

  function distanceToNext() {
    const stop = nextStop();
    if (!stop) return Infinity;
    const pos = car.group.position;
    return Math.hypot(stop.x - pos.x, stop.z - pos.z);
  }

  function finishTrip() {
    state.ended = true;
    state.summary = {
      fare: Math.round(state.fare),
      time: state.tripTime,
      distance: state.odometer,
      passengers: state.passengersCarried,
      damage: Math.round(state.damage),
      stopsServed: stops.filter((s) => s.served).length,
      stopCount: stops.length,
      capacity,
    };
    onEvent({ type: 'trip-end', summary: state.summary });
  }

  function serveStop(stop) {
    const capacityLeft = Math.max(0, capacity - state.onboard.length);

    // Alight first, so alighting passengers free seats for the waiting ones.
    const staying = [];
    let alighted = 0;
    for (const dest of state.onboard) {
      if (dest === stop.index) alighted += 1;
      else staying.push(dest);
    }
    state.onboard = staying;
    if (alighted > 0) onEvent({ type: 'alight', count: alighted, stop });

    const waiting = state.waiting[stop.index] || 0;
    const boarding = Math.min(waiting, capacityLeft);
    if (waiting > 0 && boarding === 0) {
      onEvent({ type: 'full', stop });
    } else if (boarding > 0) {
      state.waiting[stop.index] = waiting - boarding;
      let gained = 0;
      for (let i = 0; i < boarding; i++) {
        // 1-2 stops ahead; on the last stop loop round to the next stops.
        const hops = 1 + Math.floor(Math.random() * 2);
        const dest = (stop.index + hops) % stops.length;
        state.onboard.push(dest);
        const fare = farePerPassenger + (hops - 1) * 10;
        state.fare += fare;
        gained += fare;
      }
      state.passengersCarried += boarding;
      onEvent({ type: 'board', count: boarding, fare: gained, stop });
    } else if (alighted === 0) {
      onEvent({ type: 'empty', stop });
    }

    stop.served = true;
    state.nextStopIndex += 1;
    if (state.nextStopIndex >= stops.length) {
      finishTrip();
    } else {
      onEvent({ type: 'next-stop', stop: stops[state.nextStopIndex], distance: distanceToNext() });
    }
  }

  function update(dt) {
    if (state.ended) return;

    const speed = Math.abs(car.speed);
    if (!state.started && speed > 0.6) state.started = true;
    if (state.started) state.tripTime += dt;
    state.odometer += speed * dt;
    state.penaltyCooldown = Math.max(0, state.penaltyCooldown - dt);

    const stop = nextStop();
    if (!stop) return;

    const pos = car.group.position;
    const near = path.nearest(pos.x, pos.z, hint, nearest);
    hint = near.segment;

    const dist = Math.hypot(stop.x - pos.x, stop.z - pos.z);

    // Announce the next stop once when it comes close.
    if (state.lastAnnouncedStop !== stop.index && dist < 45) {
      state.lastAnnouncedStop = stop.index;
      onEvent({ type: 'approach', stop, distance: dist });
    }

    if (dist <= STOP_RADIUS && speed <= STOP_SPEED) {
      state.dwell += dt;
      if (state.dwell >= DWELL_TIME) {
        state.dwell = 0;
        serveStop(stop);
      }
    } else {
      state.dwell = Math.max(0, state.dwell - dt * 2);
    }
  }

  /** Called by the collision listeners. Returns the penalty applied (৳). */
  function applyCollision(strength = 1) {
    if (state.ended) return 0;
    const damageGain = Math.min(18, 6 + strength * 4);
    state.damage = Math.min(MAX_DAMAGE, state.damage + damageGain);
    if (state.penaltyCooldown > 0) return 0;
    state.penaltyCooldown = PENALTY_COOLDOWN;
    const penalty = Math.min(Math.round(state.fare), PENALTY_AMOUNT);
    state.fare -= penalty;
    onEvent({ type: 'penalty', amount: penalty, damage: Math.round(state.damage) });
    return penalty;
  }

  return {
    stops,
    update,
    reset,
    applyCollision,
    nextStop,
    distanceToNext,
    activeStopIndex: () => (state.ended ? -1 : state.nextStopIndex),
    passengers: () => state.onboard.length,
    capacity: () => capacity,
    fare: () => Math.round(state.fare),
    damage: () => Math.round(state.damage),
    servedCount: () => stops.filter((s) => s.served).length,
    stopCount: () => stops.length,
    tripTime: () => state.tripTime,
    odometer: () => state.odometer,
    passengersCarried: () => state.passengersCarried,
    summary: () => state.summary,
    isStarted: () => state.started,
    isEnded: () => state.ended,
    waitingAt: (index) => state.waiting[index] ?? 0,
  };
}

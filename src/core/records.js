/**
 * Mogdo Track records, stored under `mogdotrack.records.v1`.
 *
 * Kept separate from the upstream `racetrack.lap-times.v2` / `racetrack.ghost.v2`
 * records so a reset here never erases the old saves.
 */
const STORAGE_KEY = 'mogdotrack.records.v1';

export const RECORD_DEFAULTS = {
  bestFare: 0,          // ৳ earned in one trip
  bestDistance: 0,      // metres driven in one trip
  bestRouteTime: 0,     // seconds for a completed bus route
  topSpeed: 0,          // km/h
  trips: 0,
};

function read() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    const out = { ...RECORD_DEFAULTS };
    if (!raw || typeof raw !== 'object') return out;
    for (const key of Object.keys(RECORD_DEFAULTS)) {
      if (Number.isFinite(raw[key]) && raw[key] > 0) out[key] = raw[key];
    }
    return out;
  } catch {
    return { ...RECORD_DEFAULTS };
  }
}

export function createRecords() {
  let values = read();

  function persist() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(values)); } catch { /* quota / private mode */ }
  }

  return {
    all: () => ({ ...values }),
    get: (key) => values[key],
    /**
     * Submits a finished trip. Returns which records improved, so the UI can toast them.
     * @param {{fare?:number, distance?:number, routeTime?:number, topSpeed?:number}} trip
     */
    submit(trip = {}) {
      const improved = {};
      const fare = Math.max(0, Number(trip.fare) || 0);
      const distance = Math.max(0, Number(trip.distance) || 0);
      const routeTime = Math.max(0, Number(trip.routeTime) || 0);
      const topSpeed = Math.max(0, Number(trip.topSpeed) || 0);

      if (fare > values.bestFare) { values.bestFare = fare; improved.bestFare = fare; }
      if (distance > values.bestDistance) { values.bestDistance = distance; improved.bestDistance = distance; }
      if (routeTime > 0 && (values.bestRouteTime === 0 || routeTime < values.bestRouteTime)) {
        values.bestRouteTime = routeTime;
        improved.bestRouteTime = routeTime;
      }
      if (topSpeed > values.topSpeed) { values.topSpeed = topSpeed; improved.topSpeed = topSpeed; }
      values.trips += 1;
      persist();
      return improved;
    },
    reset() {
      values = { ...RECORD_DEFAULTS };
      try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
      return { ...values };
    },
  };
}

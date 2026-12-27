/** Lightweight wanted / rule system — vehicle collisions and severe speeding only.
 *
 * Rules that raise heat:
 *  - hitting/ramming other vehicles (closing speed above the tap threshold),
 *    with repeated hard hits adding extra heat within a short window;
 *  - severe speeding zones (active only when the car is realistically over the limit,
 *    e.g. a boost that lifts a top-speed car over 110 km/h), with a grace window;
 *  - explicit chase / evasion triggers (used to start the Chase / Weaving Rush mode).
 *
 * Guards (no false cases):
 *  - guardrail / wall scrapes and minor roadside bumps never feed heat;
 *  - light vehicle taps (closing speed at or below `tapSpeed` m/s) do not count;
 *  - a short bust grace keeps a freshly raised star from being busted instantly.
 */

export const WANTED_MAX_STARS = 3;
export const EVADE_POINTS = 150;

export const WANTED_RULES = {
  /** Severe-speeding limit (km/h) — above the top speed of the racers, so normal play
   *  never triggers it; only a real over-limit move (e.g. a boost past 110 km/h). */
  speedKmh: 110,
  speedHeatPerSecond: 0.9,
  speedGraceSeconds: 1.5,
  /** Vehicle contact is ignored below this closing speed (m/s). */
  tapSpeed: 3.2,
  /** Gentle ram heat. */
  vehicleHeat: 0.55,
  /** Hard hit speed above which a hit counts as a strong one. */
  hardHitSpeed: 9.0,
  /** Hard-ram heat before repeat markup. */
  hardVehicleHeat: 1.25,
  /** Extra heat for each repeated hard ram within the window. */
  ramRepeatHeat: 0.45,
  /** Window (s) over which repeated hard collisions stack. */
  ramWindow: 8,
  hitCooldown: 1.1,
  escapeSeconds: 14,
  escapeDistance: 55,
  bustDistance: 5.8,
  bustSpeedKmh: 5,
  bustSeconds: 2.4,
  /** Seconds of grace after a new star before a bust can even start. */
  bustGrace: 1.8,
  coolRate: 0.3,
};

export function createWantedSystem(options = {}) {
  const rules = { ...WANTED_RULES, ...(options.rules || {}) };
  let enabled = options.enabled !== false;
  let heat = 0;
  let stars = 0;
  let calm = 0;
  let cooldown = rules.escapeSeconds;
  let speedingTime = 0;
  let speedingGrace = 0;
  let bustTimer = 0;
  let bustGrace = 0;
  let ramTimestamps = [];
  let lastHeatAt = 0;
  const events = [];

  function emit(type, payload = {}) {
    events.push({ type, ...payload });
    while (events.length > 8) events.shift();
  }

  function raise(amount) {
    if (!enabled) return;
    const now = performance.now() / 1000;
    if (now - lastHeatAt < rules.hitCooldown) return;
    lastHeatAt = now;
    heat = Math.min(WANTED_MAX_STARS + 0.99, Math.max(0, heat + amount));
    calm = 0;
    cooldown = rules.escapeSeconds;
    const next = heat >= 3 ? 3 : heat >= 2 ? 2 : heat >= 1 ? 1 : 0;
    // Bust grace: don't start busting until this many seconds after a new star.
    if (next > stars) bustGrace = rules.bustGrace;
    if (next > stars) { stars = next; emit('star', { stars }); }
  }

  function update(dt, info = {}) {
    if (!enabled) return;
    const kmh = Number(info.kmh) || 0;
    const nearestPolice = Number.isFinite(info.nearestPolice) ? info.nearestPolice : Infinity;
    const speedZone = !!info.speedZone;

    // ── Rule: severe speeding (only active in a speed zone, e.g. a boost move)
    if (speedZone && kmh > rules.speedKmh) {
      speedingGrace = Math.max(0, speedingGrace - dt * (rules.speedGraceSeconds - 0.5));
      if (speedingGrace <= 0) {
        if (speedingTime > 0.6) raise(rules.speedHeatPerSecond * dt);
        speedingTime += dt;
      }
    } else {
      if (!speedZone) speedingTime = 0;
      speedingGrace = Math.max(rules.speedGraceSeconds, speedingGrace + dt * 1.5);
    }

    if (stars > 0) {
      const far = nearestPolice > rules.escapeDistance;
      const calmNow = kmh < rules.speedKmh * 0.92;
      if (far && calmNow && bustGrace <= 0) {
        calm += dt;
        cooldown = Math.max(0, rules.escapeSeconds - calm);
        heat = Math.max(stars - 0.5, heat - rules.coolRate * dt);
      } else {
        calm = Math.max(0, calm - dt * 0.6);
        cooldown = rules.escapeSeconds;
      }

      if (calm >= rules.escapeSeconds) {
        const cleared = stars;
        stars = 0; heat = 0; calm = 0; cooldown = 0;
        speedingTime = 0; bustTimer = 0; bustGrace = 0;
        ramTimestamps = [];
        emit('evaded', { stars: cleared, points: EVADE_POINTS });
      }

      // ── Bust: a cruiser holds a stopped player (only after bust grace)
      if (bustGrace > 0) bustGrace = Math.max(0, bustGrace - dt);
      if (bustGrace <= 0 && nearestPolice < rules.bustDistance && kmh < rules.bustSpeedKmh) {
        bustTimer += dt;
      } else {
        bustTimer = Math.max(0, bustTimer - dt * 2);
      }
      if (bustTimer >= rules.bustSeconds) {
        const cleared = stars;
        stars = 0; heat = 0; calm = 0; cooldown = 0;
        speedingTime = 0; bustTimer = 0; bustGrace = 0;
        ramTimestamps = [];
        emit('busted', { stars: cleared });
      }
    } else {
      calm = 0; cooldown = 0; bustTimer = 0; bustGrace = 0;
      heat = Math.max(0, heat - rules.coolRate * 0.6 * dt);
    }
  }

  /** Report a vehicle-to-vehicle hit. `closingSpeed` is m/s along the line of centres.
   *  Returns true when heat was actually raised. */
  function reportVehicleHit({ closingSpeed = 0, playerSpeed = 0 } = {}) {
    const cs = Math.abs(Number(closingSpeed) || 0);
    if (cs <= rules.tapSpeed) return false;
    const ps = Math.abs(Number(playerSpeed) || 0);
    // A stationary or nearly stationary player never raises heat from being run into
    // by another vehicle; only the player actually striking others counts as a rule break.
    if (ps < 1.0) return false;
    const isHard = cs >= rules.hardHitSpeed;

    // Clear ram timestamps older than the window so only recent repeats count.
    nowList();
    const baseHeat = isHard ? rules.hardVehicleHeat : rules.vehicleHeat;
    const playerFactor = ps > 9 ? Math.min(1.6, 1 + (ps - 9) * 0.04) : Math.max(0.4, 1 - (9 - ps) * 0.06);
    let heat = baseHeat * playerFactor;

    if (isHard) {
      heat += rules.ramRepeatHeat * Math.max(0, ramTimestamps.length - 1);
      ramTimestamps.push(performance.now() / 1000);
    }
    raise(heat);
    return true;
  }

  function nowList() {
    if (ramTimestamps.length === 0) return;
    const now = performance.now() / 1000;
    ramTimestamps = ramTimestamps.filter((t) => now - t < rules.ramWindow);
  }

  /** Legacy stubs kept for compatibility; they no longer feed wanted heat. */
  function reportCollision() {}
  function reportHit() {}

  function trigger(minStars = 1) {
    if (!enabled) return;
    const wanted = Math.max(1, Math.min(WANTED_MAX_STARS, Math.round(minStars)));
    if (heat < wanted) raise(wanted - heat);
  }

  function clear() {
    heat = 0; stars = 0; calm = 0; cooldown = 0;
    speedingTime = 0; speedingGrace = 0; bustTimer = 0; bustGrace = 0;
    ramTimestamps = [];
    lastHeatAt = 0;
  }

  return {
    setEnabled(next) { enabled = !!next; if (!enabled) clear(); },
    isEnabled: () => enabled,
    update,
    reportCollision,
    reportHit,
    reportVehicleHit,
    trigger,
    clear,
    consumeEvents() { const out = events.slice(); events.length = 0; return out; },
    stars: () => stars,
    heat: () => heat,
    /** Remaining seconds of calm needed to lose the alert (or 0 when not wanted). */
    cooldown: () => (stars > 0 ? cooldown : 0),
    escapeSeconds: rules.escapeSeconds,
    bustProgress: () => Math.min(1, bustTimer / rules.bustSeconds),
    rules,
  };
}

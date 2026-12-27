/**
 * Lightweight wanted / rule system.
 *
 * Rules that raise heat:
 *   - speeding (sustained speed above the limit),
 *   - collisions (walls, props),
 *   - hit-and-run (touching a traffic car at speed).
 *
 * Heat fills a 1..3 star alert. Once wanted, the alert only clears when the player
 * is calm (below the speed limit) and far from every police cruiser for `escapeSeconds`
 * — that is the escape / cooldown timer shown in the HUD. If a cruiser sits close to a
 * stopped car for `bustSeconds`, the player is busted and reset to the road.
 *
 * Pure state: `update()` returns nothing and pushes events that `consumeEvents()` drains.
 */
export const WANTED_MAX_STARS = 3;
export const EVADE_POINTS = 150;

export const WANTED_RULES = {
  speedKmh: 85,
  speedHeatPerSecond: 0.85,
  overSpeedMemory: 1.2,
  collisionHeat: 0.45,
  hardCollisionHeat: 1.0,
  hitHeat: 0.65,
  hitCooldown: 0.9,
  escapeSeconds: 14,
  escapeDistance: 55,
  bustDistance: 5.8,
  bustSpeedKmh: 5,
  bustSeconds: 2.4,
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
  let bustTimer = 0;
  let hitCooldown = 0;
  const events = [];

  function emit(type, payload = {}) {
    events.push({ type, ...payload });
    while (events.length > 8) events.shift();
  }

  function raise(amount) {
    if (!enabled) return;
    heat = Math.min(WANTED_MAX_STARS + 0.99, Math.max(0, heat + amount));
    calm = 0;
    cooldown = rules.escapeSeconds;
    const next = heat >= 3 ? 3 : heat >= 2 ? 2 : heat >= 1 ? 1 : 0;
    if (next > stars) {
      stars = next;
      emit('star', { stars });
    }
  }

  /** Call every physics step. */
  function update(dt, info = {}) {
    if (!enabled) return;
    const kmh = Number(info.kmh) || 0;
    const nearestPolice = Number.isFinite(info.nearestPolice) ? info.nearestPolice : Infinity;
    hitCooldown = Math.max(0, hitCooldown - dt);

    // ── Rule: speeding
    if (kmh > rules.speedKmh) {
      speedingTime += dt;
      if (speedingTime > 0.6) raise(rules.speedHeatPerSecond * dt);
    } else {
      speedingTime = Math.max(0, speedingTime - dt * 2);
    }

    if (stars > 0) {
      const far = nearestPolice > rules.escapeDistance;
      const calmNow = kmh < rules.speedKmh * 0.92;
      if (far && calmNow) {
        calm += dt;
        cooldown = Math.max(0, rules.escapeSeconds - calm);
        heat = Math.max(stars - 0.5, heat - rules.coolRate * dt);
      } else {
        calm = Math.max(0, calm - dt * 0.6);
        cooldown = rules.escapeSeconds;
      }

      if (calm >= rules.escapeSeconds) {
        const cleared = stars;
        stars = 0;
        heat = 0;
        calm = 0;
        cooldown = 0;
        speedingTime = 0;
        bustTimer = 0;
        emit('evaded', { stars: cleared, points: EVADE_POINTS });
      }

      // ── Bust: a cruiser holds a stopped player
      if (nearestPolice < rules.bustDistance && kmh < rules.bustSpeedKmh) bustTimer += dt;
      else bustTimer = Math.max(0, bustTimer - dt * 2);
      if (bustTimer >= rules.bustSeconds) {
        const cleared = stars;
        stars = 0;
        heat = 0;
        calm = 0;
        cooldown = 0;
        speedingTime = 0;
        bustTimer = 0;
        emit('busted', { stars: cleared });
      }
    } else {
      calm = 0;
      cooldown = 0;
      bustTimer = 0;
      heat = Math.max(0, heat - rules.coolRate * 0.6 * dt);
    }
  }

  /** Wall / prop collision feedback. `strength` is roughly 0.2..1.6. */
  function reportCollision(strength = 1) {
    const s = Math.max(0, Number(strength) || 0);
    raise(s >= 1.1 ? rules.hardCollisionHeat : rules.collisionHeat * Math.max(0.4, s));
  }

  /** Hit-and-run: the player touched a traffic car at speed. */
  function reportHit() {
    if (hitCooldown > 0) return false;
    hitCooldown = rules.hitCooldown;
    raise(rules.hitHeat);
    return true;
  }

  /** Force a minimum alert level (used to open the Chase / Weaving Rush mode). */
  function trigger(minStars = 1) {
    if (!enabled) return;
    const wanted = Math.max(1, Math.min(WANTED_MAX_STARS, Math.round(minStars)));
    if (heat < wanted) raise(wanted - heat);
  }

  function clear() {
    heat = 0;
    stars = 0;
    calm = 0;
    cooldown = 0;
    speedingTime = 0;
    bustTimer = 0;
  }

  return {
    setEnabled(next) {
      enabled = !!next;
      if (!enabled) clear();
    },
    isEnabled: () => enabled,
    update,
    reportCollision,
    reportHit,
    trigger,
    clear,
    consumeEvents() {
      const out = events.slice();
      events.length = 0;
      return out;
    },
    stars: () => stars,
    heat: () => heat,
    /** Remaining seconds of calm needed to lose the alert (rules.escapeSeconds when hot). */
    cooldown: () => (stars > 0 ? cooldown : 0),
    escapeSeconds: rules.escapeSeconds,
    bustProgress: () => Math.min(1, bustTimer / rules.bustSeconds),
    rules,
  };
}

import { createResult } from './trackPath.js';
import { TRACK } from '../scene/track.js';
import { STOP_FRACTIONS } from './routeController.js';

/**
 * Two kinds of contact, both allocation-free:
 *
 *  1. Trackside props (cones, boxes, debris) — a squared-distance test against the
 *     instanced prop list, with a knock-away impulse on hit.
 *  2. The guardrails — the car is kept inside a corridor around the centre line.
 *
 * Wall contact is resolved by projecting the car's velocity onto the rail tangent:
 * the inward (normal) part is removed, and only the along-rail part survives. That
 * gives a smooth slide and, because the velocity is never reflected, no pinball
 * bounce between the left and right rails. A small tangential scrub removes speed
 * slowly while scraping. The right-hand rail has a tapered lay-by pocket at each
 * bus stop, matching the openings in the rail mesh.
 */
export function createCollisionSystem(car, {
  propGroups = [],
  path = null,
  roadWidth = 7,
  cityCollider = null,
} = {}) {
  // The circuit walls sit at TRACK.railOffset; free roam keeps its old soft corridor.
  const usesRails = !!path && roadWidth >= 10;
  const corridor = usesRails
    ? TRACK.railOffset - TRACK.railThickness * 0.5 - 0.04
    : roadWidth * 0.5 + 1.1;
  const nearestResult = createResult();
  let hint = -1;
  let wallCooldown = 0;

  const listeners = { prop: [], wall: [] };
  const emit = (type, payload) => { for (const fn of listeners[type]) fn(payload); };

  const carRadius = () => car.collisionRadius * 0.62;

  function bayExtra(nearest) {
    if (!usesRails || !path) return 0;
    const pos = car.group.position;
    // Right-hand normal of the path is (-tz, tx).
    const rightness = (pos.x - nearest.x) * -nearest.tangentZ + (pos.z - nearest.z) * nearest.tangentX;
    if (rightness <= 0) return 0;

    const total = path.totalLength;
    const s = nearest.s;
    let extra = 0;
    for (const u of STOP_FRACTIONS) {
      const stopS = u * total;
      let ds = Math.abs(s - stopS);
      if (ds > total * 0.5) ds = total - ds;
      const halfWindow = TRACK.stopOpeningHalf;
      if (ds >= halfWindow) continue;
      // Smooth taper over 2 m at the opening edges: no snag on the rail end cap.
      const t = Math.min(1, Math.max(0, (halfWindow - ds) / 2));
      const smooth = t * t * (3 - 2 * t);
      extra = Math.max(extra, TRACK.stopBayDepth * smooth);
    }
    return extra;
  }

  function hitProps() {
    const pos = car.group.position;
    const px = pos.x;
    const pz = pos.z;
    const reach = carRadius();

    for (const group of propGroups) {
      for (const item of group.items) {
        // `active` props are mid-flight and `resting` ones are already knocked over.
        // Without this guard the same cone is re-hit on every physics step while the
        // car overlaps it, scrubbing ~10% of the speed 60 times a second.
        if (item.resting || item.active) continue;

        const dx = px - item.x;
        const dz = pz - item.z;
        const limit = reach + item.radius;
        if (dx * dx + dz * dz > limit * limit) continue;

        // Push it *away* from the car, along the contact normal.
        const dist = Math.max(Math.hypot(dx, dz), 1e-4);
        const impact = Math.max(Math.abs(car.speed), 1.5);
        const push = Math.min((impact * 1.2) / (0.4 + item.mass), 16);
        item.vx = (-dx / dist) * push;
        item.vz = (-dz / dist) * push;
        item.vy = 1.2 + Math.min(impact * 0.1, 2.6);
        item.spinX = (Math.random() - 0.5) * 10;
        item.spinZ = (Math.random() - 0.5) * 10;
        item.active = true;
        group.dirty = true;

        // Hitting a cone should cost momentum, not end the run.
        car.speed *= 1 - Math.min(0.42, item.mass * 0.5);
        emit('prop', { kind: group.kind, item, impact });
      }
    }
  }

  function containInCorridor() {
    if (!path) return;
    const pos = car.group.position;
    const nearest = path.nearest(pos.x, pos.z, hint, nearestResult);
    hint = nearest.segment;

    const limit = corridor - carRadius() * 0.5 + bayExtra(nearest);
    const over = nearest.distance - limit;
    if (over <= 0) return;

    const inv = 1 / Math.max(nearest.distance, 1e-6);
    const nx = (pos.x - nearest.x) * inv;
    const nz = (pos.z - nearest.z) * inv;

    // Push the car out to the rail surface. This is a position correction only:
    // the velocity below is never reflected, so the car cannot bounce wall to wall.
    pos.x -= nx * over;
    pos.z -= nz * over;

    const sinH = Math.sin(car.heading);
    const cosH = Math.cos(car.heading);
    const normalDot = Math.abs(sinH * nx + cosH * nz);
    const absSpeed = Math.abs(car.speed);

    // Keep the along-rail part of the velocity and scrub the inward part.
    // Glancing contact loses almost nothing; a square-on hit loses most speed.
    const keep = Math.max(0, 1 - normalDot * normalDot);
    const scrub = 0.985;
    car.speed *= keep * scrub;

    // Ease the nose along the rail (aligned with the current direction of travel).
    const along = sinH * nearest.tangentX + cosH * nearest.tangentZ;
    const dir = along >= 0 ? 1 : -1;
    const tangentHeading = Math.atan2(nearest.tangentX * dir, nearest.tangentZ * dir);
    const blend = Math.min(0.22, normalDot * 0.32);
    car.heading += shortestAngle(car.heading, tangentHeading) * blend;

    // One impact report per ~0.3 s, so scraping does not spam sound and penalty.
    if (wallCooldown <= 0 && absSpeed > 3 && normalDot > 0.15) {
      wallCooldown = 0.3;
      emit('wall', { speed: absSpeed * normalDot, normalDot });
    }
  }

  /** Advances knocked props. Visual only, so it runs per rendered frame. */
  function updateProps(frameDt) {
    const dt = Math.min(frameDt, 0.05);
    for (const group of propGroups) {
      if (!group.dirty) continue;
      let anyActive = false;
      for (let i = 0; i < group.items.length; i++) {
        const item = group.items[i];
        if (!item.active) continue;

        item.vy -= 14 * dt;
        item.x += item.vx * dt;
        item.y += item.vy * dt;
        item.z += item.vz * dt;
        item.rotX += item.spinX * dt;
        item.rotZ += item.spinZ * dt;

        if (item.y <= 0) {
          item.y = 0;
          item.vy *= -0.28;
          item.vx *= 0.6;
          item.vz *= 0.6;
          item.spinX *= 0.5;
          item.spinZ *= 0.5;
          if (Math.hypot(item.vx, item.vz) < 0.25 && Math.abs(item.vy) < 0.6) {
            item.active = false;
            item.resting = true;       // knocked over: no longer collidable
            item.rotX = Math.PI * 0.5; // lying on its side
          }
        }
        if (item.active) anyActive = true;
        group.write(i, item);
      }
      group.flush();
      group.dirty = anyActive;
    }
  }

  /**
   * Free roam has no corridor, so the buildings are what stop the car. The collider
   * pushes it back out of any footprint it has entered and reports how deep the
   * contact was, which scales the speed penalty.
   */
  function hitBuildings() {
    const depth = cityCollider.resolve(car.group.position, carRadius());
    if (depth <= 0) return;
    const absSpeed = Math.abs(car.speed);
    car.speed *= 1 - Math.min(0.7, 0.25 + depth);
    if (absSpeed > 3 && wallCooldown <= 0) {
      wallCooldown = 0.3;
      emit('wall', { speed: absSpeed, normalDot: Math.min(1, depth * 2) });
    }
  }

  function update(dt = 1 / 60) {
    wallCooldown = Math.max(0, wallCooldown - dt);
    if (propGroups.length) hitProps();
    if (cityCollider) hitBuildings();
    if (path) containInCorridor();
  }

  return {
    update,
    updateProps,
    on(type, fn) { listeners[type]?.push(fn); return () => {
      const list = listeners[type];
      const i = list.indexOf(fn);
      if (i >= 0) list.splice(i, 1);
    }; },
    trackDistance: () => nearestResult.distance,
    corridorLimit: () => corridor - carRadius() * 0.5,
  };
}

function shortestAngle(from, to) {
  let delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

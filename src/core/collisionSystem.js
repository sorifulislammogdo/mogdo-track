import { createResult } from './trackPath.js';
import { TRACK, AVENUE_GATES } from '../scene/track.js';
import { STOP_FRACTIONS } from './routeController.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function shortestAngle(from, to) {
  let delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

/** Half the car's body width, used to keep the shell (not only the centre) inside the rail. */
export function bodyHalfWidth(car) {
  return clamp((car.collisionRadius || 1.6) * 0.55, 0.75, 1.45);
}

/**
 * Corridor containment against one path. Used for the main loop, the hill branch
 * and every AI rival, so player and AI follow the same guardrail rules.
 *
 * The car is pushed back to the rail surface and its heading is eased along the rail
 * tangent. Speed is never reflected, so a glancing hit slides instead of bouncing,
 * and a square-on hit loses most of its speed without being thrown out of the map.
 */
/**
 * Opening allowance for guardrail gates (avenue gates): inside a gate window the
 * corridor limit grows by `gate.depth`, so the car can drive out into the city and
 * the rail never pushes it back. Shared by the player, AI and police containment.
 */
export function createGateExtra(gates, path) {
  return function gateExtra(nearest) {
    if (!path || !gates?.length) return 0;
    const total = path.totalLength;
    const s = nearest.s;
    let extra = 0;
    for (const gate of gates) {
      const gateS = gate.u * total;
      let ds = Math.abs(s - gateS);
      if (ds > total * 0.5) ds = total - ds;
      if (ds >= gate.half) continue;
      const t = Math.min(1, Math.max(0, (gate.half - ds) / 2));
      const smooth = t * t * (3 - 2 * t);
      extra = Math.max(extra, gate.depth * smooth);
    }
    return extra;
  };
}

export function createPathContainment(path, corridor, options = {}) {
  const result = createResult();
  let hint = -1;

  function measure(pos, radiusHalf) {
    const near = path.nearest(pos.x, pos.z, hint, result);
    hint = near.segment;
    const gate = options.gateExtra ? options.gateExtra(near, pos) : 0;
    // A car that drove out through an open gate and is roaming the city is no longer
    // inside the rail corridor: skip containment instead of teleporting it back.
    if (options.ignoreBeyond && gate <= 0 && near.distance > (corridor - radiusHalf) + options.ignoreBeyond) {
      return { near, limit: corridor - radiusHalf, score: -Infinity, skipped: true, gate };
    }
    // Elevated branches only contain a car that is actually at that height (a city
    // car passing under the hill road must not be pushed onto it).
    if (options.maxHeightDelta && Math.abs((pos.y || 0) - near.y) > options.maxHeightDelta) {
      return { near, limit: corridor - radiusHalf, score: -Infinity, skipped: true, gate };
    }
    let limit = corridor - radiusHalf;
    if (options.bayExtra) limit += options.bayExtra(near, pos);
    limit += gate;
    return { near, limit, score: near.distance - limit, skipped: false, gate };
  }

  /** @returns {null | {normalDot:number, absSpeed:number, y:number}} contact, or null if inside. */
  function resolve(car, radiusHalf) {
    const pos = car.group.position;
    const hit = measure(pos, radiusHalf);
    if (hit.skipped) return null;
    pos.y = hit.near.y;
    if (hit.score <= 0) return null;

    const near = hit.near;
    const inv = 1 / Math.max(near.distance, 1e-6);
    const nx = (pos.x - near.x) * inv;
    const nz = (pos.z - near.z) * inv;

    // Position correction: put the car exactly on the rail surface. A tiny extra
    // margin keeps numerical drift from leaving it a hair outside on the next step.
    const push = hit.score + 0.002;
    pos.x -= nx * push;
    pos.z -= nz * push;

    const sinH = Math.sin(car.heading);
    const cosH = Math.cos(car.heading);
    const normalDot = Math.abs(sinH * nx + cosH * nz);
    const absSpeed = Math.abs(car.speed);

    // Keep the along-rail velocity; scrub only the into-rail part. A square hit
    // (normalDot ≈ 1) stops the car, a shallow scrape keeps almost all speed.
    const keep = Math.max(0, 1 - normalDot * normalDot);
    const scrub = 0.985;
    const loss = normalDot * normalDot * 0.35;
    car.speed *= keep * scrub * (1 - loss);

    // Slide the nose along the rail (in the direction the car is already travelling).
    const along = sinH * near.tangentX + cosH * near.tangentZ;
    const dir = along >= 0 ? 1 : -1;
    const tangentHeading = Math.atan2(near.tangentX * dir, near.tangentZ * dir);
    const blend = Math.min(0.35, 0.12 + normalDot * 0.3);
    car.heading += shortestAngle(car.heading, tangentHeading) * blend;

    return { normalDot, absSpeed, y: near.y };
  }

  return { path, corridor, measure, resolve, limit: (radiusHalf) => corridor - radiusHalf };
}

/**
 * Two kinds of contact, both allocation-free:
 *
 *  1. Trackside props (cones, boxes, debris) — a squared-distance test against the
 *     instanced prop list, with a knock-away impulse on hit.
 *  2. Guardrails — the car is kept inside a corridor around the nearest drive path
 *     (main loop or the hill branch), with continuous containment.
 *
 * `extraPaths` lets the player take a branching road (the hill section). The path
 * that the car is most inside wins, so switching at a junction is seamless.
 */
export function createCollisionSystem(car, {
  propGroups = [],
  path = null,
  roadWidth = 7,
  cityCollider = null,
  extraPaths = [],
} = {}) {
  // The circuit walls sit at TRACK.railOffset; free roam keeps its old soft corridor.
  const usesRails = !!path && roadWidth >= 10;
  const corridor = usesRails
    ? TRACK.railOffset - TRACK.railThickness * 0.5 - 0.04
    : roadWidth * 0.5 + 1.1;
  let wallCooldown = 0;

  const listeners = { prop: [], wall: [] };
  const emit = (type, payload) => { for (const fn of listeners[type]) fn(payload); };

  const carRadius = () => car.collisionRadius * 0.62;
  const radiusHalf = () => bodyHalfWidth(car);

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

  const gateExtra = usesRails && path ? createGateExtra(AVENUE_GATES, path) : null;
  const mainContainment = path
    ? createPathContainment(path, corridor, {
      bayExtra: usesRails ? bayExtra : null,
      gateExtra,
      ignoreBeyond: 3,
    })
    : null;
  const containments = mainContainment ? [mainContainment] : [];
  for (const extra of extraPaths) {
    if (!extra || !extra.path) continue;
    containments.push(createPathContainment(extra.path, extra.corridor ?? corridor, {
      ignoreBeyond: 3,
      maxHeightDelta: 2.6,
    }));
  }

  function hitProps() {
    const pos = car.group.position;
    const px = pos.x;
    const pz = pos.z;
    const reach = carRadius();

    for (const group of propGroups) {
      for (const item of group.items) {
        // `active` props are mid-flight and `resting` ones are already knocked over.
        if (item.resting || item.active) continue;
        if (Math.abs(item.y - pos.y) > 2.2) continue;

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
    if (!containments.length) return;
    const pos = car.group.position;
    const half = radiusHalf();

    // Pick the path the car is most inside of (smallest distance - limit). Skipped
    // paths (the car is roaming outside the rails) never win.
    let chosen = null;
    let best = Infinity;
    for (const candidate of containments) {
      const m = candidate.measure(pos, half);
      if (m.skipped) continue;
      if (m.score < best) {
        best = m.score;
        chosen = candidate;
      }
    }
    if (!chosen) return;

    const contact = chosen.resolve(car, half);
    if (!contact) return;

    // One impact report per ~0.3 s, so scraping does not spam sound and penalty.
    if (wallCooldown <= 0 && contact.absSpeed > 3 && contact.normalDot > 0.15) {
      wallCooldown = 0.3;
      emit('wall', { speed: contact.absSpeed * contact.normalDot, normalDot: contact.normalDot });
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
    if (mainContainment) containInCorridor();
  }

  return {
    update,
    updateProps,
    on(type, fn) { listeners[type]?.push(fn); return () => {
      const list = listeners[type];
      const i = list.indexOf(fn);
      if (i >= 0) list.splice(i, 1);
    }; },
    trackDistance: () => mainContainment?.measure(car.group.position, radiusHalf()).near.distance ?? 0,
    corridorLimit: () => corridor - radiusHalf(),
  };
}

/**
 * Solid vehicle-to-vehicle collisions (player ↔ AI, AI ↔ AI).
 *
 * No ghosting: every active vehicle is a circle in the ground plane. When two
 * circles overlap they are pushed apart along the contact normal and an impulse
 * is applied to their velocity vectors (restitution 0.25). Speeds are then written
 * back along each vehicle's heading, and a small lateral part turns the heading,
 * so a side-swipe deflects a car and a rear-end hit slows the car in front and
 * pushes the one behind. The guardrail containment runs afterwards and keeps
 * everyone inside the sealed corridor.
 *
 * Allocation-free per step: all vectors are plain numbers and the pair loop is a
 * cheap squared-distance broadphase (20 vehicles ⇒ ~190 pairs, most rejected).
 */
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function bodyWidth(vehicle) {
  const base = vehicle.collisionRadius || 1.6;
  const moto = vehicle.corridorHalfMin && vehicle.corridorHalfMin < 0.6;
  return clamp(base * 0.55, moto ? 0.4 : 0.8, 1.3);
}

export function createVehicleCollisions({ car, rivals = [], isRivalActive = null, onHit = null } = {}) {
  // Pair scratch (numbers only).
  let cooldown = 0;
  let lastImpact = 0;
  const stats = { hits: 0 };

  function collidePair(a, b, weightA = 0.5, weightB = 0.5, playerPair = false) {
    const pa = a.group.position;
    const pb = b.group.position;
    // Vertical separation: a car on the mountain ridge never hits one in the city.
    if (Math.abs((pa.y || 0) - (pb.y || 0)) > 2.6) return 0;

    const dx = pb.x - pa.x;
    const dz = pb.z - pa.z;
    const minDist = bodyWidth(a) + bodyWidth(b) + 0.22;
    const d2 = dx * dx + dz * dz;
    if (d2 >= minDist * minDist) return 0;

    let dist = Math.sqrt(d2);
    let nx;
    let nz;
    if (dist < 1e-4) {
      // Exactly overlapping (rare): separate along the first car's side axis.
      nx = Math.cos(a.heading);
      nz = -Math.sin(a.heading);
      dist = 0.001;
    } else {
      nx = dx / dist;
      nz = dz / dist;
    }

    // Positional correction: push both halves out of overlap.
    const overlap = minDist - dist;
    const corr = overlap * 0.5 + 0.005;
    pa.x -= nx * corr * weightA * 2;
    pa.z -= nz * corr * weightA * 2;
    pb.x += nx * corr * weightB * 2;
    pb.z += nz * corr * weightB * 2;

    // Velocity vectors from heading + scalar speed.
    const sa = Math.sin(a.heading), ca = Math.cos(a.heading);
    const sb = Math.sin(b.heading), cb = Math.cos(b.heading);
    let vax = sa * a.speed, vaz = ca * a.speed;
    let vbx = sb * b.speed, vbz = cb * b.speed;

    const rel = (vax - vbx) * nx + (vaz - vbz) * nz;
    let impact = 0;
    if (rel > 0) {
      // Closing along the normal (a is moving toward b).
      const restitution = 0.25;
      const invA = playerPair ? 0.85 : 1;
      const invB = 1;
      const j = ((1 + restitution) * rel) / (invA + invB);
      vax -= nx * j * invA; vaz -= nz * j * invA;
      vbx += nx * j * invB; vbz += nz * j * invB;
      impact = rel;

      // Write back: forward speed + a small deflection from the lateral part.
      const newA = vax * sa + vaz * ca;
      const latA = vax * ca - vaz * sa;
      const newB = vbx * sb + vbz * cb;
      const latB = vbx * cb - vbz * sb;

      a.speed = clamp(newA, -Math.max(a.reverseSpeed || 5, 1), Math.max(a.maxSpeed, 1) * 1.08);
      b.speed = clamp(newB, -Math.max(b.reverseSpeed || 5, 1), Math.max(b.maxSpeed, 1) * 1.08);

      const turnA = clamp(Math.atan2(latA, Math.max(Math.abs(newA), 2.5)), -0.3, 0.3) * 0.65;
      const turnB = clamp(Math.atan2(latB, Math.max(Math.abs(newB), 2.5)), -0.3, 0.3) * 0.65;
      a.heading += turnA;
      b.heading += turnB;

      // Keep slip/lateral state from snapping the body sideways through the other car.
      a.slipAngle = (a.slipAngle || 0) * 0.5;
      b.slipAngle = (b.slipAngle || 0) * 0.5;
    }

    return impact;
  }

  function update(dt) {
    cooldown = Math.max(0, cooldown - dt);
    if (!car || !rivals.length) return;

    let maxImpact = 0;

    // Player vs active rivals.
    for (let i = 0; i < rivals.length; i++) {
      const rival = rivals[i];
      if (!rival.group.visible) continue;
      if (isRivalActive && !isRivalActive(i)) continue;
      const impact = collidePair(car, rival, 0.4, 0.6, true);
      if (impact > maxImpact) maxImpact = impact;
    }

    // Rival vs rival (solid traffic: cars bump, brake and deflect each other).
    for (let i = 0; i < rivals.length; i++) {
      const a = rivals[i];
      if (!a.group.visible) continue;
      if (isRivalActive && !isRivalActive(i)) continue;
      const pa = a.group.position;
      for (let j = i + 1; j < rivals.length; j++) {
        const b = rivals[j];
        if (!b.group.visible) continue;
        if (isRivalActive && !isRivalActive(j)) continue;
        const pb = b.group.position;
        const dx = pb.x - pa.x;
        const dz = pb.z - pa.z;
        if (dx * dx + dz * dz > 9.5) continue; // broadphase: > ~3.1 m apart
        const impact = collidePair(a, b, 0.5, 0.5, false);
        if (impact > maxImpact) maxImpact = impact;
      }
    }

    if (maxImpact > 0.6) {
      stats.hits += 1;
      lastImpact = maxImpact;
      if (cooldown <= 0) {
        cooldown = 0.18;
        onHit?.({ impact: maxImpact });
      }
    }
  }

  return {
    update,
    stats: () => ({ ...stats, lastImpact }),
    /** Exposed for the verification script. */
    bodyWidth,
  };
}

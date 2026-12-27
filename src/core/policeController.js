import * as THREE from 'three';
import { createResult } from './trackPath.js';
import { createPathContainment, createGateExtra } from './collisionSystem.js';
import { TRACK, AVENUE_GATES } from '../scene/track.js';

/**
 * Police cruisers for the wanted / chase system.
 *
 * Up to two cruisers are created with the world (police model from the Kenney kit)
 * and stay hidden until the wanted level reaches 1 star (first cruiser) and 2 stars
 * (second cruiser). A cruiser steers straight for the player with the same virtual
 * keys the rivals use, stays inside the road corridor when the circuit has rails and
 * is pushed out of buildings when the player leads it into the city. Red / blue roof
 * beacons flash while it is active.
 */
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function shortestAngle(from, to) {
  let delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

export function createPoliceController({
  scene,
  cars = [],
  playerCar,
  path = null,
  extraPaths = [],
  usesRails = false,
  cityCollider = null,
  onEvent = () => {},
} = {}) {
  const corridor = TRACK.railOffset - TRACK.railThickness * 0.5 - 0.04;
  const beaconGeom = new THREE.BoxGeometry(0.5, 0.16, 0.26);
  const redMat = new THREE.MeshBasicMaterial({ color: 0xff2b2b });
  const blueMat = new THREE.MeshBasicMaterial({ color: 0x2b6bff });
  const result = createResult();
  const probe = createResult();
  const sample = createResult();
  const ahead = createResult();
  const keys = new Set();

  const mainContainment = usesRails && path
    ? createPathContainment(path, corridor, {
      gateExtra: createGateExtra(AVENUE_GATES, path),
      ignoreBeyond: 4,
    })
    : null;

  const states = cars.map((car, index) => {
    const beacons = new THREE.Group();
    beacons.name = 'police-beacons';
    const red = new THREE.Mesh(beaconGeom, redMat);
    red.position.x = -0.27;
    const blue = new THREE.Mesh(beaconGeom, blueMat);
    blue.position.x = 0.27;
    beacons.add(red, blue);
    beacons.position.set(0, (car.bodyTop || 1.2) + 0.22, -0.1);
    beacons.visible = false;
    car.group.add(beacons);

    const containments = [];
    if (mainContainment) containments.push(mainContainment);
    for (const extra of extraPaths) {
      if (!extra || !extra.path) continue;
      containments.push(createPathContainment(extra.path, extra.corridor ?? corridor, {
        ignoreBeyond: 4,
        maxHeightDelta: 2.6,
      }));
    }

    return {
      index,
      car,
      beacons,
      red,
      blue,
      containments,
      active: false,
      flash: 0,
    };
  });

  function spawn(state) {
    if (!path || !playerCar) return;
    const target = playerCar.group.position;
    const nearest = path.nearest(target.x, target.z, -1, result);
    const total = path.totalLength;
    // First cruiser appears behind the player, the second one ahead — a box-in.
    const offset = state.index === 0 ? -46 : 34;
    let s = nearest.s + offset;
    s = ((s % total) + total) % total;
    path.sample(s, sample);
    path.sample((s + 2.5) % total, ahead);
    const heading = Math.atan2(ahead.x - sample.x, ahead.z - sample.z);
    state.car.resetTo(sample.x, sample.z, heading);
    state.car.group.position.y = sample.y || 0;
    state.car.group.visible = true;
    state.car.speed = 0;
    state.flash = 0;
    state.active = true;
    onEvent({ type: 'spawn', index: state.index });
  }

  function deactivate(state) {
    state.active = false;
    state.car.speed = 0;
    state.car.group.visible = false;
    state.beacons.visible = false;
  }

  function update(dt, stars = 0) {
    for (let i = 0; i < states.length; i++) {
      const state = states[i];
      const needed = i === 0 ? 1 : 2;
      if (stars >= needed && !state.active) spawn(state);
      else if (stars < needed && state.active) deactivate(state);
    }

    for (const state of states) {
      if (!state.active) continue;
      const car = state.car;
      const pos = car.group.position;
      const target = playerCar.group.position;

      // Aim a little ahead of the player, scaled by the player's speed.
      const lead = Math.min(7, Math.abs(playerCar.speed) * 0.26);
      const tx = target.x + Math.sin(playerCar.heading) * lead;
      const tz = target.z + Math.cos(playerCar.heading) * lead;
      const dx = tx - pos.x;
      const dz = tz - pos.z;
      const dist = Math.hypot(dx, dz) || 1;
      const desired = Math.atan2(dx, dz);
      const diff = shortestAngle(car.heading, desired);

      keys.clear();
      if (diff > 0.05) keys.add('ArrowLeft');
      else if (diff < -0.05) keys.add('ArrowRight');

      const speed = Math.abs(car.speed);
      const targetSpeed = dist > 10 ? car.maxSpeed : Math.max(5, dist * 1.3);
      if (speed < targetSpeed - 0.5) keys.add('ArrowUp');
      else if (speed > targetSpeed + 2.5) keys.add('ArrowDown');
      if (Math.abs(diff) > 1.15 && speed > 8) keys.add('ArrowDown');
      if (speed < 1 && Math.abs(diff) < 1) keys.add('ArrowUp');

      car.update(dt, keys);

      // Keep the cruiser on the road corridor (picking the path it is most inside of).
      let chosen = null;
      let best = Infinity;
      const half = clamp(car.collisionRadius * 0.55, 0.75, 1.45);
      for (const containment of state.containments) {
        const m = containment.measure(pos, half);
        if (m.skipped) continue;
        if (m.score < best) {
          best = m.score;
          chosen = containment;
        }
      }
      if (chosen) chosen.resolve(car, half);
      if (cityCollider) cityCollider.resolve(pos, car.collisionRadius * 0.55);
      // Never fall through the ground while the branch-height logic is idle.
      if (pos.y < 0) pos.y = 0;

      // Flashing roof beacons: alternate red / blue every 0.12 s.
      state.flash += dt;
      const redOn = Math.floor(state.flash / 0.12) % 2 === 0;
      state.beacons.visible = true;
      state.red.visible = redOn;
      state.blue.visible = !redOn;
    }
  }

  function updateVisuals(frameDt) {
    for (const state of states) {
      if (state.active) state.car.updateVisuals(frameDt);
    }
  }

  /** Distance from the player to the nearest active cruiser (Infinity when none). */
  function nearestDistance() {
    if (!playerCar) return Infinity;
    const pos = playerCar.group.position;
    let best = Infinity;
    for (const state of states) {
      if (!state.active) continue;
      const p = state.car.group.position;
      const d = Math.hypot(p.x - pos.x, p.z - pos.z);
      if (d < best) best = d;
    }
    return best;
  }

  function reset() {
    for (const state of states) deactivate(state);
  }

  function dispose() {
    reset();
    for (const state of states) {
      state.beacons.removeFromParent();
    }
    beaconGeom.dispose();
    redMat.dispose();
    blueMat.dispose();
  }

  return {
    update,
    updateVisuals,
    nearestDistance,
    reset,
    dispose,
    activeCount: () => states.filter((s) => s.active).length,
    cars: states.map((s) => s.car),
  };
}

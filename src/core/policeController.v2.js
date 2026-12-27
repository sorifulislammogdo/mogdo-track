import * as THREE from 'three';
import { createPathContainment } from './collisionSystem.v2.js';
import { createResult } from './trackPath.js';
import { TRACK } from '../scene/track.js';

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
  usesRails = false,
  cityCollider = null,
  onEvent = () => {},
} = {}) {
  const corridor = TRACK.railOffset - TRACK.railThickness * 0.5 - 0.04;
  const beaconGeom = new THREE.BoxGeometry(0.5, 0.16, 0.26);
  const redMat = new THREE.MeshBasicMaterial({ color: 0xff2b2b });
  const blueMat = new THREE.MeshBasicMaterial({ color: 0x2b6bff });
  const result = createResult();
  const sample = createResult();
  const ahead = createResult();

  const mainContainment = usesRails && path
    ? createPathContainment(path, corridor)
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
    return {
      index,
      car,
      beacons,
      red,
      blue,
      active: false,
      flash: 0,
    };
  });

  function spawn(state) {
    if (!path || !playerCar) return;
    const target = playerCar.group.position;
    const nearest = path.nearest(target.x, target.z, -1, result);
    const total = path.totalLength;
    const offset = state.index === 0 ? -46 : 34;
    let s = nearest.s + offset;
    s = ((s % total) + total) % total;
    path.sample(s, sample);
    path.sample((s + 2.5) % total, ahead);
    const heading = Math.atan2(ahead.x - sample.x, ahead.z - sample.z);
    state.car.resetTo(sample.x, sample.y || 0, sample.z, heading);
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

      const lead = Math.min(7, Math.abs(playerCar.speed) * 0.26);
      const tx = target.x + Math.sin(playerCar.heading) * lead;
      const tz = target.z + Math.cos(playerCar.heading) * lead;
      const dx = tx - pos.x;
      const dz = tz - pos.z;
      const dist = Math.hypot(dx, dz) || 1;
      const desired = Math.atan2(dx, dz);
      const diff = shortestAngle(car.heading, desired);

      const keys = new Set();
      if (diff > 0.05) keys.add('ArrowLeft');
      else if (diff < -0.05) keys.add('ArrowRight');

      const speed = Math.abs(car.speed);
      const targetSpeed = dist > 10 ? car.maxSpeed : Math.max(5, dist * 1.3);
      if (speed < targetSpeed - 0.5) keys.add('ArrowUp');
      else if (speed > targetSpeed + 2.5) keys.add('ArrowDown');
      if (Math.abs(diff) > 1.15 && speed > 8) keys.add('ArrowDown');
      if (speed < 1 && Math.abs(diff) < 1) keys.add('ArrowUp');

      car.update(dt, keys);

      if (mainContainment) {
        mainContainment.resolve(car, clamp(car.collisionRadius * 0.55, 0.75, 1.45));
      }
      if (cityCollider) {
        cityCollider.resolve(pos, car.collisionRadius * 0.55);
      }
      if (pos.y < 0) pos.y = 0;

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

import { createResult } from './trackPath.js';

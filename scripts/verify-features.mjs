/**
 * Feature verification: vehicle lineup, active vehicle counts, solid vehicle
 * collisions, dynamic random rain and the responsive-resize contract.
 *
 * Run: node scripts/verify-features.mjs
 */
import { PLAYABLE_CARS, RIVAL_CARS, ACTIVE_VEHICLE_TARGET, carConfigOverride, findPlayableCar } from '../src/config/carCatalog.js';
import { createVehicleCollisions } from '../src/core/vehicleCollisions.js';
import { createRainScheduler } from '../src/core/rainScheduler.js';
import { mergeVehicleConfig, vehicleConfig } from '../src/config/vehicleConfig.js';

let failures = 0;
const check = (ok, label) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  if (!ok) failures++;
};

// ── Vehicle lineup
console.log('--- Vehicle lineup ---');
console.log(`playable vehicles: ${PLAYABLE_CARS.length}, rival entries: ${RIVAL_CARS.length}`);
check(PLAYABLE_CARS.length >= 20, 'garage lineup has 20+ selectable vehicles');
const moto = findPlayableCar('motorcycle');
check(moto.procedural === 'motorcycle', 'motorcycle uses the procedural bike model');
check(!!moto.motorcycle && moto.motorcycle.maxLeanAngle > 0.3, 'motorcycle has lean tuning');
const motoConfig = mergeVehicleConfig(vehicleConfig, carConfigOverride(moto));
check(motoConfig.model.procedural === 'motorcycle' && !!motoConfig.motorcycle, 'motorcycle config survives merge (procedural + lean/camera tuning)');
const ids = new Set(PLAYABLE_CARS.map((c) => c.id));
check(ids.size === PLAYABLE_CARS.length, 'no duplicate playable ids');
for (const car of PLAYABLE_CARS) {
  if (car.procedural) continue;
  if (!Number.isFinite(car.dynamics.maxSpeed) || !Number.isFinite(car.dynamics.gripLimit)) {
    check(false, `${car.id} has valid dynamics`);
  }
}

// ── Active vehicle counts
console.log('--- Active vehicles ---');
console.log('traffic counts:', JSON.stringify(ACTIVE_VEHICLE_TARGET));
check(ACTIVE_VEHICLE_TARGET.medium >= 15 && ACTIVE_VEHICLE_TARGET.medium <= 20, 'medium density has 15–20 active vehicles');
check(ACTIVE_VEHICLE_TARGET.high >= 15 && ACTIVE_VEHICLE_TARGET.high <= 20, 'high density has 15–20 active vehicles');
check(RIVAL_CARS.length >= 20, '20 rival entries are available to spawn');
check(RIVAL_CARS.every((r) => r.name && Number.isFinite(r.pace) && Number.isFinite(r.dynamics.maxSpeed)), 'rival grid entries are complete');

// ── Solid vehicle collisions
console.log('--- Solid collisions ---');
function mockVehicle(x, z, heading, speed, halfWidth = 0.95) {
  return {
    group: { position: { x, y: 0, z }, visible: true },
    heading, speed, maxSpeed: 30, reverseSpeed: 6, collisionRadius: halfWidth / 0.55, slipAngle: 0, corridorHalfMin: 0.75,
  };
}
// Rear-end: player at 25 m/s catches a rival at 18 m/s in the same lane 1.4 m ahead.
{
  const player = mockVehicle(0, 0, 0, 25);
  const rival = mockVehicle(0, 1.4, 0, 18);
  let hits = 0;
  const vc = createVehicleCollisions({ car: player, rivals: [rival], isRivalActive: () => true, onHit: () => { hits++; } });
  vc.update(1 / 60);
  const gap = rival.group.position.z - player.group.position.z;
  console.log(`rear-end: player ${player.speed.toFixed(1)} m/s (was 25), rival ${rival.speed.toFixed(1)} m/s (was 18), gap ${gap.toFixed(2)} m, hits ${hits}`);
  check(player.speed < 25 && rival.speed > 18, 'rear-end hit slows the car behind and pushes the car in front');
  check(gap >= 2.0, 'colliding cars are pushed apart (no overlap, no ghosting)');
  check(hits === 1, 'collision event fires once');
}
// Side-by-side in adjacent lanes (2.7 m apart) must NOT collide.
{
  const player = mockVehicle(0, 0, 0, 20);
  const rival = mockVehicle(2.7, 0, 0, 20);
  const vc = createVehicleCollisions({ car: player, rivals: [rival], isRivalActive: () => true });
  vc.update(1 / 60);
  check(player.speed === 20 && rival.speed === 20, 'clean overtaking in the next lane is unaffected');
}
// Head-on / crossing impact deflects both cars sideways.
{
  const a = mockVehicle(0, 0, 0, 20);
  const b = mockVehicle(1.2, 0.4, Math.PI, 20);
  const vc = createVehicleCollisions({ car: a, rivals: [b], isRivalActive: () => true });
  vc.update(1 / 60);
  check(Math.abs(a.heading) > 0.005 || Math.abs(b.heading - Math.PI) > 0.005, 'crossing impact deflects the vehicles (solid, not pass-through)');
}
// Rival vs rival (not the player): two rivals 1.2 m apart bump.
{
  const player = mockVehicle(50, -50, 0, 10);
  const r1 = mockVehicle(0, 0, 0, 20);
  const r2 = mockVehicle(0, 1.3, 0, 16);
  const vc = createVehicleCollisions({ car: player, rivals: [r1, r2], isRivalActive: () => true });
  vc.update(1 / 60);
  check(r2.speed > 16 && r1.speed < 20, 'AI vehicles also collide with each other');
}

// ── Dynamic random rain
console.log('--- Dynamic rain scheduler ---');
{
  // Deterministic sequence: mid-range random values.
  let rngState = 7;
  const random = () => { rngState = (rngState * 1664525 + 1013904223) >>> 0; return rngState / 4294967296; };
  const events = [];
  const sched = createRainScheduler({ random });
  let t = 0;
  let maxRainRun = 0;
  let run = 0;
  let started = false;
  for (let i = 0; i < 60 * 600; i++) { // 10 minutes at 60 fps
    t += 1 / 60;
    sched.update(1 / 60, (active) => events.push({ t, active }));
    if (sched.isActive()) { started = true; run += 1 / 60; maxRainRun = Math.max(maxRainRun, run); }
    else run = 0;
  }
  console.log(`auto events in 10 min: ${events.length}, first rain at ${events[0]?.t.toFixed(1)} s, longest shower ${maxRainRun.toFixed(1)} s`);
  check(started, 'auto mode brings random rain during gameplay');
  check(events.length >= 12, 'auto rain repeats (random showers, not a one-off)');
  check(maxRainRun <= 32.2, 'auto rain is never permanent (each shower ends within 32 s)');
  check(events[0] && events[0].t > 5, 'auto mode does not start raining immediately');
  const on = createRainScheduler();
  on.configure('on');
  on.update(0.1, () => {});
  check(on.isActive(), 'manual Rain mode forces rain on');
  on.configure('off');
  on.update(0.1, () => {});
  check(!on.isActive(), 'manual Clear mode forces rain off');
  on.configure('auto');
  on.update(0.1, () => {});
  check(on.mode() === 'auto', 'Auto mode can be restored after manual override');
}

// ── Responsive resize contract (source-level, no DOM in Node)
import { readFileSync } from 'node:fs';
console.log('--- Responsive resize wiring ---');
{
  const src = readFileSync(new URL('../src/core/renderer.js', import.meta.url), 'utf8');
  check(/addEventListener\('resize'/.test(src) && /addEventListener\('orientationchange'/.test(src), 'resize and orientationchange listeners are wired');
  check(/visualViewport\?\.addEventListener\('resize'/.test(src), 'visualViewport resize listener is wired');
  check(/setSize\(w, h, false\)/.test(src) && /camera\.aspect = w \/ h/.test(src) && /camera\.updateProjectionMatrix\(\)/.test(src), 'canvas size, camera.aspect and projection update together with setSize(w,h,false)');
  check(/webglcontextlost/.test(src) && /webglcontextrestored/.test(src), 'WebGL context-loss recovery is preserved');
}

console.log(failures ? `\n${failures} check(s) FAILED` : '\nALL FEATURE CHECKS PASSED');
process.exit(failures ? 1 : 0);

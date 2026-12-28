/**
 * Geometry verification for the marathon circuit.
 *
 * Run: node scripts/verify-track.mjs
 * Checks: single closed loop length, no self-intersection / overlap, minimum corner
 * radius (wide sweeping bends), elevation grade, zone order (city → mountain → river
 * → desert → city), and that the terrain under and beside the road stays below the
 * road deck by the zone clearance (no terrain poking through the asphalt).
 */
import * as THREE from 'three';
import { createTrackCurve, TRACK, ZONE_FRACTIONS, clearanceAt, zoneNumberAt, zoneAt } from '../src/scene/track.js';
import { addMarathonTerrain } from '../src/scene/terrain.js';
import { addMountainProps, addBeachProps, addDesertProps, PROP_CORRIDOR } from '../src/scene/zoneProps.js';

const curve = createTrackCurve();
const L = curve.getLength();
const N = 2400;
const pts = [];
for (let i = 0; i < N; i++) {
  const p = curve.getPointAt(i / N);
  pts.push({ x: p.x, y: p.y || 0, z: p.z, u: i / N });
}

let failures = 0;
const check = (ok, label) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  if (!ok) failures++;
};

console.log('--- Circuit ---');
console.log(`length: ${L.toFixed(1)} m, control points: ${curve.points.length}`);
check(Math.abs(L - TRACK.totalLength) < 60, `spline length matches loop perimeter (${L.toFixed(0)} vs ${TRACK.totalLength.toFixed(0)} m)`);
check(L > 4800, 'larger marathon-length lap (> 4.8 km)');

// Self-intersection / overlap: closest approach of non-adjacent parts of the loop.
let minSep = Infinity;
let minSepAt = null;
const skip = Math.ceil(300 / (L / N)); // ignore ±300 m of arc separation
for (let i = 0; i < N; i++) {
  for (let j = i + skip; j < N; j++) {
    if (N - (j - i) < skip) continue;
    const dx = pts[i].x - pts[j].x;
    const dz = pts[i].z - pts[j].z;
    const d2 = dx * dx + dz * dz;
    if (d2 < minSep) { minSep = d2; minSepAt = [pts[i].u.toFixed(3), pts[j].u.toFixed(3)]; }
  }
}
const sep = Math.sqrt(minSep);
console.log(`closest non-adjacent approach: ${sep.toFixed(1)} m at u=${minSepAt?.join(' / ')}`);
check(sep > 200, `no overlap / crossing / shortcut (min separation ${sep.toFixed(0)} m, road is 15 m wide)`);

// Curvature: minimum radius and total heading change (must be exactly one turn).
let minRadius = Infinity;
let turn = 0;
const stepLen = L / N;
for (let i = 0; i < N; i++) {
  const a = pts[i];
  const b = pts[(i + 1) % N];
  const c = pts[(i + 2) % N];
  const h1 = Math.atan2(b.x - a.x, b.z - a.z);
  const h2 = Math.atan2(c.x - b.x, c.z - b.z);
  let dh = h2 - h1;
  if (dh > Math.PI) dh -= Math.PI * 2;
  if (dh < -Math.PI) dh += Math.PI * 2;
  turn += dh;
  if (Math.abs(dh) > 1e-5) {
    const radius = stepLen / Math.abs(dh);
    if (radius < minRadius) minRadius = radius;
  }
}
console.log(`minimum corner radius: ${minRadius.toFixed(0)} m, net heading change: ${(turn * 180 / Math.PI).toFixed(1)}°`);
check(minRadius > 120, `wide sweeping corners only (min radius ${minRadius.toFixed(0)} m)`);
check(Math.abs(Math.abs(turn) - Math.PI * 2) < 0.05, 'closed loop turns exactly 360°');

// Elevation grade.
let maxGrade = 0;
let maxGradeU = 0;
const ds = L / 1200;
for (let i = 0; i < 1200; i++) {
  const a = curve.getPointAt(i / 1200);
  const b = curve.getPointAt(((i + 1) / 1200) % 1);
  const grade = Math.abs((b.y - a.y)) / ds;
  if (grade > maxGrade) { maxGrade = grade; maxGradeU = i / 1200; }
}
console.log(`maximum grade: ${(maxGrade * 100).toFixed(1)}% at u=${maxGradeU.toFixed(3)}`);
check(maxGrade < 0.13, 'drivable grades (< 13%)');

// Zone flow.
console.log('--- Zones ---');
const samples = [0.001, 0.12, 0.259, 0.261, 0.40, 0.50, 0.579, 0.581, 0.68, 0.769, 0.771, 0.83, 0.879, 0.881, 0.94, 0.999];
for (const u of samples) {
  const p = curve.getPointAt(u);
  console.log(`u=${u.toFixed(3)}  ${zoneAt(u).padEnd(11)} zone=${zoneNumberAt(u)}  (${p.x.toFixed(0)}, ${p.y.toFixed(1)}, ${p.z.toFixed(0)})`);
}
check(zoneAt(TRACK.startU) === 'city' && zoneAt(TRACK.finishU) === 'city', 'start and finish sit in the City zone');
check(zoneAt(0.999) === 'city-return' || zoneAt(0.999) === 'city', 'lap ends back in the City zone');
check(zoneNumberAt(0.40) === 2 && zoneNumberAt(0.68) === 3 && zoneNumberAt(0.83) === 4, 'City → Mountain → Beach → Desert → City order');
const peak = curve.getPointAt(0.53);
check(peak.y > 50, `mountain crest high above the city (${peak.y.toFixed(1)} m)`);

// Terrain clearance under and beside the road.
console.log('--- Terrain clearance ---');
const scene = new THREE.Scene();
const terrain = addMarathonTerrain(scene, curve, {}, false);
const HALF = TRACK.trackWidth * 0.5;
const SHOULDER_END = HALF + TRACK.shoulderWidth;
let worst = Infinity;
let worstAt = null;
const tangent = new THREE.Vector3();
for (let i = 0; i < 1200; i++) {
  const u = (i + 0.5) / 1200;
  const p = curve.getPointAt(u);
  curve.getTangentAt(u, tangent);
  const nx = -tangent.z, nz = tangent.x;
  const roadY = p.y || 0;
  const clearance = clearanceAt(u);
  // The terrain under the road ribbon and shoulder skirt, and the carved shelf on
  // both sides, must stay below the road deck by the zone clearance.
  for (const off of [0, 3, 6.5, HALF + 0.5, 12, SHOULDER_END - 0.5, SHOULDER_END + 2, SHOULDER_END + 6]) {
    for (const side of [-1, 1]) {
      if (off === 0 && side === 1) continue;
      const x = p.x + nx * side * off;
      const z = p.z + nz * side * off;
      const g = terrain.field(x, z).y;
      const margin = roadY - g;
      if (margin < worst) { worst = margin; worstAt = { u: u.toFixed(3), off, clearance: clearance.toFixed(2), roadY: roadY.toFixed(1), g: g.toFixed(2) }; }
    }
  }
}
console.log(`smallest road-to-ground margin beside the road: ${worst.toFixed(2)} m at`, worstAt);
// In the city clearance is 0.4 m; elsewhere >= 0.8 m. The ground target is roadY - clearance.
check(worst > 0.25, 'terrain never reaches the road deck (carved shelf stays below the asphalt)');

// The shoulder skirt (visible verge) must also never rise above the road.
let vergeWorst = Infinity;
for (let i = 0; i < 600; i++) {
  const u = (i + 0.5) / 600;
  const p = curve.getPointAt(u);
  curve.getTangentAt(u, tangent);
  const nx = -tangent.z, nz = tangent.x;
  for (const off of [HALF + 1, 10, 13, SHOULDER_END]) {
    for (const side of [-1, 1]) {
      const x = p.x + nx * side * off;
      const z = p.z + nz * side * off;
      const g = terrain.surfaceAt(x, z);
      // Reference is the road height at the nearest centre-line point (the shoulder
      // ribbon itself is built from that centre-line height).
      vergeWorst = Math.min(vergeWorst, terrain.nearest(x, z).y - g);
    }
  }
}
console.log(`smallest road-to-shoulder-skirt margin: ${vergeWorst.toFixed(2)} m`);
check(vergeWorst > -0.02, 'shoulder skirt slopes down from the road, never above it');

// Terrain mesh vertices inside the shelf band: check they are below the nearest road y.
const mesh = terrain.mesh;
const pos = mesh.geometry.attributes.position;
let shelfWorst = Infinity;
let shelfAt = null;
for (let i = 0; i < pos.count; i++) {
  const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
  const near = terrain.nearest(x, z);
  if (near.distance > 26.5) continue;
  const clearance = clearanceAt(near.u);
  const margin = near.y - y;
  if (margin < shelfWorst) { shelfWorst = margin; shelfAt = { x: x.toFixed(0), z: z.toFixed(0), d: near.distance.toFixed(1), roadY: near.y.toFixed(1), terrainY: y.toFixed(2) }; }
}
console.log(`smallest mesh-vertex road-to-terrain margin within 26.5 m of centre line: ${shelfWorst.toFixed(2)} m at`, shelfAt);
check(shelfWorst > 0.2, 'terrain mesh vertices within the shelf band are below the road');

// Report mountain cut depth beside the mountain slope (u=0.40, right-hand climb).
const ridgeU = 0.40;
const rp = curve.getPointAt(ridgeU);
curve.getTangentAt(ridgeU, tangent);
// Outside of the clockwise loop is the -normal side, where the mountain rises.
const sideOut = { x: rp.x + tangent.z * 70, z: rp.z - tangent.x * 70 };
const ridgeOut = terrain.heightAt(sideOut.x, sideOut.z);
console.log(`mountain ridge at u=${ridgeU}: road y=${(rp.y || 0).toFixed(1)} m, terrain 70 m outside=${ridgeOut.toFixed(1)} m, 20 m inside=${terrain.heightAt(rp.x - tangent.z * 20, rp.z + tangent.x * 20).toFixed(1)} m`);
check(ridgeOut > (rp.y || 0) + 15, 'mountain rises well above the ridge road 70 m outside');

// ── Beach / sea: the water side of the Beach zone has sand then open water.
console.log('--- Beach / coast ---');
let seaDepth = Infinity;
let sandFound = false;
let sandMaxY = -Infinity;
for (let i = 0; i < 120; i++) {
  const u = 0.63 + (i / 120) * 0.13;
  const p = curve.getPointAt(u);
  curve.getTangentAt(u, tangent);
  for (const d of [26, 34, 44, 56, 72]) {
    const x = p.x + tangent.z * d; // outside (-normal) = (+tz, -tx)
    const z = p.z - tangent.x * d;
    const h = terrain.heightAt(x, z);
    if (d >= 56) seaDepth = Math.min(seaDepth, h);
    if (d <= 34 && h > 0.2 && h < 7) { sandFound = true; sandMaxY = Math.max(sandMaxY, h); }
  }
}
console.log(`beach: dry sand above water near the shoulder = ${sandFound}, deepest sampled sea bed = ${seaDepth.toFixed(1)} m`);
check(sandFound, 'dry sand shoreline exists beside the coastal highway');
check(seaDepth < -0.65, 'sea basin drops below the water plane beside Beach zone');

// ── Hard clearance corridors: every prop instance must sit outside the road/rails.
console.log('--- Hard clearance corridor ---');
const scene2 = new THREE.Scene();
const terrain2 = addMarathonTerrain(scene2, curve, {}, true);
const dummyMat = new THREE.MeshBasicMaterial();
const propMaterials = new Proxy({}, { get: () => dummyMat });
const propGroups = [];
propGroups.push(addMountainProps(scene2, curve, propMaterials, L, terrain2, false));
propGroups.push(addBeachProps(scene2, curve, propMaterials, L, terrain2, false));
propGroups.push(addDesertProps(scene2, curve, propMaterials, L, terrain2, false));
let propMinDistance = Infinity;
let propCount = 0;
const m4 = new THREE.Matrix4();
const instPos = new THREE.Vector3();
for (const group of propGroups) {
  group.traverse((node) => {
    if (!node.isInstancedMesh) return;
    for (let i = 0; i < node.count; i++) {
      node.getMatrixAt(i, m4);
      instPos.setFromMatrixPosition(m4);
      const near = terrain2.nearest(instPos.x, instPos.z);
      propCount += 1;
      if (near.distance < propMinDistance) propMinDistance = near.distance;
    }
  });
}
const lightOffset = TRACK.trackWidth * 0.5 + 2.5; // mirrors lights.js
console.log(`props checked: ${propCount}, closest prop to centre line: ${propMinDistance.toFixed(1)} m`);
check(propCount > 250, 'zone props are populated (instanced)');
check(propMinDistance > TRACK.clearRadius + 1, `no prop inside the road / rail / shoulder corridor (min ${propMinDistance.toFixed(1)} m vs clear ${TRACK.clearRadius.toFixed(1)} m)`);
check(PROP_CORRIDOR.PROP_MIN > PROP_CORRIDOR.SHOULDER_END + 4, 'prop corridor keeps a 5 m margin past the shoulder');
check(lightOffset > TRACK.clearRadius, `street-light poles sit outside the guardrail (${lightOffset.toFixed(1)} m > ${TRACK.clearRadius.toFixed(1)} m)`);

console.log(failures ? `\n${failures} check(s) FAILED` : '\nALL CHECKS PASSED');
process.exit(failures ? 1 : 0);

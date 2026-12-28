import * as THREE from 'three';
import { buildInstances } from '../core/instancing.js';
import { TRACK } from './track.js';

/**
 * Zone-specific props for the 4-zone marathon circuit.
 *
 * Every prop sits on the terrain height field (never floating, never on the road)
 * and uses the shared instancing helper, so the whole set costs a handful of draws.
 * All random placement uses fixed seeds: the scene looks the same on every reload.
 */

const ROAD_HALF = TRACK.trackWidth * 0.5;
const SHOULDER_END = ROAD_HALF + TRACK.shoulderWidth;
/** Props start just past the shoulder skirt, outside the guardrails. */
const PROP_MIN = SHOULDER_END + 7;

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function frameAt(curve, u, tangent) {
  const p = curve.getPointAt(u);
  curve.getTangentAt(u, tangent);
  return { x: p.x, y: p.y || 0, z: p.z, tx: tangent.x, tz: tangent.z, nx: -tangent.z, nz: tangent.x };
}

/** Offset point from the centre line and resolve its terrain height. */
function spot(curve, u, side, dist, tangent, terrain) {
  const f = frameAt(curve, u, tangent);
  const x = f.x + f.nx * side * dist;
  const z = f.z + f.nz * side * dist;
  return { x, y: terrain.heightAt(x, z), z, f };
}

/** Mountain: instanced trees, rocks and boulders on the carved mountain slopes. */
export function addMountainProps(scene, curve, materials, totalLength, terrain, lowEnd = false) {
  const group = new THREE.Group();
  group.name = 'mountain-props';
  const tangent = new THREE.Vector3();
  const rng = makeRng(0x51a7);
  const U0 = 0.252;
  const U1 = 0.572;

  const treeCount = lowEnd ? 45 : 110;
  const treeTrunks = [];
  const treeCrownsA = [];
  const treeCrownsB = [];
  for (let i = 0; i < treeCount; i++) {
    const u = U0 + rng() * (U1 - U0);
    // Outside of the clockwise loop is the -normal side; most trees grow there.
    const side = rng() < 0.68 ? -1 : 1;
    const dist = PROP_MIN + 2 + rng() * 36;
    const s = spot(curve, u, side, dist, tangent, terrain);
    const scale = 0.75 + rng() * 0.7;
    treeTrunks.push({ x: s.x, y: s.y + 0.9 * scale, z: s.z, scale: { x: scale, y: scale, z: scale }, rotationY: rng() * Math.PI * 2 });
    const crown = { x: s.x, y: s.y + (0.9 + 2.2) * scale, z: s.z, scale: scale * (0.9 + rng() * 0.2) };
    (i % 2 === 0 ? treeCrownsA : treeCrownsB).push(crown);
  }
  if (treeTrunks.length) {
    group.add(buildInstances(
      new THREE.CylinderGeometry(0.18, 0.24, 1.8, 6),
      materials.trunk,
      treeTrunks,
      { name: 'mountain-tree-trunks', castShadow: !lowEnd }
    ));
    const crownGeom = new THREE.IcosahedronGeometry(0.95, 0);
    group.add(buildInstances(crownGeom, materials.leaf, treeCrownsA, { name: 'mountain-tree-crowns-a', castShadow: !lowEnd }));
    group.add(buildInstances(crownGeom, materials.leafAlt, treeCrownsB, { name: 'mountain-tree-crowns-b', castShadow: !lowEnd }));
  }

  const rockCount = lowEnd ? 20 : 55;
  const rockPlacements = [];
  const rockGeom = new THREE.DodecahedronGeometry(0.6, 0);
  for (let i = 0; i < rockCount; i++) {
    const u = U0 + rng() * (U1 - U0);
    const side = rng() < 0.6 ? 1 : -1;
    const dist = PROP_MIN - 3 + rng() * 24;
    const s = spot(curve, u, side, dist, tangent, terrain);
    const scale = 0.45 + rng() * 0.9;
    rockPlacements.push({
      x: s.x, y: s.y + 0.22 * scale, z: s.z,
      scale: { x: scale, y: scale * 0.7, z: scale },
      rotationY: rng() * Math.PI * 2, rotationX: rng() * 0.5, rotationZ: rng() * 0.5,
    });
  }
  if (rockPlacements.length) {
    group.add(buildInstances(rockGeom, materials.rock, rockPlacements, { name: 'mountain-rocks', castShadow: !lowEnd, receiveShadow: !lowEnd }));
  }

  // Larger boulders / cliff chunks scattered on the outer mountain slopes.
  const boulderCount = lowEnd ? 8 : 26;
  const boulders = [];
  const boulderGeom = new THREE.DodecahedronGeometry(1, 0);
  for (let i = 0; i < boulderCount; i++) {
    const u = U0 + rng() * (U1 - U0);
    const dist = PROP_MIN + 10 + rng() * 28;
    const s = spot(curve, u, -1, dist, tangent, terrain);
    const scale = 1.6 + rng() * 2.6;
    boulders.push({
      x: s.x, y: s.y + scale * 0.35, z: s.z,
      scale: { x: scale, y: scale * 0.8, z: scale },
      rotationY: rng() * Math.PI * 2, rotationX: rng() * 0.3, rotationZ: rng() * 0.3,
    });
  }
  if (boulders.length) {
    group.add(buildInstances(boulderGeom, materials.rock, boulders, { name: 'mountain-boulders', castShadow: !lowEnd, receiveShadow: !lowEnd }));
  }

  scene.add(group);
  return group;
}

/** River / coast: shoreline barrier posts and an embankment strip on the water side. */
export function addRiverProps(scene, curve, materials, totalLength, terrain, lowEnd = false) {
  const group = new THREE.Group();
  group.name = 'river-props';
  const tangent = new THREE.Vector3();
  const U0 = 0.582;
  const U1 = 0.768;

  // Low stone barrier posts just outside the guardrail on the water side
  // (-normal = outside of the clockwise loop, where the river basin is).
  const barrierCount = Math.max(40, Math.round(totalLength * (U1 - U0) / 5.5));
  const barrierPlacements = [];
  const dist = SHOULDER_END + 2.0;
  for (let i = 0; i < barrierCount; i++) {
    const u = U0 + (i / barrierCount) * (U1 - U0);
    const s = spot(curve, u, -1, dist, tangent, terrain);
    barrierPlacements.push({
      x: s.x, y: s.y + 0.5, z: s.z,
      rotationY: Math.atan2(s.f.tx, s.f.tz),
      scale: { x: 1.2, y: 1, z: 1.2 },
    });
  }
  if (barrierPlacements.length) {
    const barrierGeom = new THREE.BoxGeometry(0.4, 1.0, 0.4);
    group.add(buildInstances(barrierGeom, materials.rock, barrierPlacements, { name: 'river-barriers', castShadow: !lowEnd, receiveShadow: !lowEnd }));
  }

  // Embankment strip from just outside the shoulder down the shore slope.
  const embankmentSamples = Math.max(30, Math.round(totalLength * (U1 - U0) / 4));
  const embankmentPositions = new Float32Array(embankmentSamples * 2 * 3);
  const embankmentIndices = [];
  const innerDist = SHOULDER_END + 1.0;
  const outerDist = SHOULDER_END + 22;
  for (let i = 0; i < embankmentSamples; i++) {
    const u = U0 + (i / embankmentSamples) * (U1 - U0);
    const f = frameAt(curve, u, tangent);
    const ax = f.x - f.nx * innerDist;
    const az = f.z - f.nz * innerDist;
    const bx = f.x - f.nx * outerDist;
    const bz = f.z - f.nz * outerDist;
    const a = i * 6;
    embankmentPositions[a] = ax; embankmentPositions[a + 1] = terrain.heightAt(ax, az) + 0.07; embankmentPositions[a + 2] = az;
    embankmentPositions[a + 3] = bx; embankmentPositions[a + 4] = terrain.heightAt(bx, bz) + 0.07; embankmentPositions[a + 5] = bz;
    const j = (i + 1) % embankmentSamples;
    const a0 = i * 2, b0 = i * 2 + 1, a1 = j * 2, b1 = j * 2 + 1;
    embankmentIndices.push(a0, b0, b1, a0, b1, a1);
  }
  const embankmentGeom = new THREE.BufferGeometry();
  embankmentGeom.setAttribute('position', new THREE.BufferAttribute(embankmentPositions, 3));
  embankmentGeom.setIndex(embankmentIndices);
  embankmentGeom.computeVertexNormals();
  const embankment = new THREE.Mesh(embankmentGeom, materials.grassOuter);
  embankment.receiveShadow = true;
  group.add(embankment);

  scene.add(group);
  return group;
}

/** Desert: rock formations, roadside markers and boulders on the dunes. */
export function addDesertProps(scene, curve, materials, totalLength, terrain, lowEnd = false) {
  const group = new THREE.Group();
  group.name = 'desert-props';
  const tangent = new THREE.Vector3();
  const rng = makeRng(0xde5e);
  const U0 = 0.775;
  const U1 = 0.877;

  const rockCount = lowEnd ? 16 : 40;
  const rockPlacements = [];
  const rockGeom = new THREE.DodecahedronGeometry(0.8, 0);
  for (let i = 0; i < rockCount; i++) {
    const u = U0 + rng() * (U1 - U0);
    const side = rng() < 0.6 ? 1 : -1;
    const dist = PROP_MIN - 2 + rng() * 30;
    const s = spot(curve, u, side, dist, tangent, terrain);
    const scale = 0.5 + rng() * 1.3;
    rockPlacements.push({
      x: s.x, y: s.y + 0.25 * scale, z: s.z,
      scale: { x: scale, y: scale * 0.7, z: scale },
      rotationY: rng() * Math.PI * 2, rotationX: rng() * 0.3, rotationZ: rng() * 0.3,
    });
  }
  if (rockPlacements.length) {
    group.add(buildInstances(rockGeom, materials.rock, rockPlacements, { name: 'desert-rocks', castShadow: !lowEnd, receiveShadow: !lowEnd }));
  }

  // Arid roadside markers both sides, just outside the shoulder.
  const markerCount = Math.max(30, Math.round(totalLength * (U1 - U0) / 8));
  const markerPlacements = [];
  for (let i = 0; i < markerCount; i++) {
    const u = U0 + (i / markerCount) * (U1 - U0);
    for (const side of [-1, 1]) {
      const s = spot(curve, u + (side > 0 ? 0.0007 : 0), side, SHOULDER_END + 2.2, tangent, terrain);
      const sc = 0.8 + rng() * 0.4;
      markerPlacements.push({
        x: s.x, y: s.y + 0.3 * sc, z: s.z,
        rotationY: Math.atan2(s.f.tx, s.f.tz),
        scale: { x: sc, y: sc, z: sc },
      });
    }
  }
  if (markerPlacements.length) {
    group.add(buildInstances(new THREE.BoxGeometry(0.2, 0.6, 0.2), materials.rock, markerPlacements, { name: 'desert-markers', castShadow: !lowEnd }));
  }

  scene.add(group);
  return group;
}

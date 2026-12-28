import * as THREE from 'three';
import { buildInstances } from '../core/instancing.js';
import { TRACK } from './track.js';

/**
 * Zone-specific props for the 4-zone marathon circuit.
 *
 * Every prop sits on the terrain height field (never floating, never on the road)
 * and uses the shared instancing helper, so the whole set costs a handful of draws.
 * All random placement uses fixed seeds: the scene looks the same on every reload.
 *
 * HARD CLEARANCE CORRIDOR: every placement is checked against the road centre line
 * (`terrain.nearest`) and must sit outside `PROP_MIN` (road + shoulder + 5 m). No
 * tree, rock, pole, marker, palm or beach prop can spawn inside the road ribbon,
 * the drivable lanes or the shoulders.
 */

const ROAD_HALF = TRACK.trackWidth * 0.5;
const SHOULDER_END = ROAD_HALF + TRACK.shoulderWidth;
/** Props start 5 m past the shoulder skirt — a hard, verified clearance corridor. */
const PROP_MIN = SHOULDER_END + 5;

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

/**
 * Offset point from the centre line, resolved onto the terrain, then checked
 * against the hard clearance corridor. Returns null when the spot is too close.
 */
function safeSpot(curve, u, side, dist, tangent, terrain, minDist = PROP_MIN) {
  const f = frameAt(curve, u, tangent);
  let d = Math.max(dist, minDist);
  for (let attempt = 0; attempt < 4; attempt++) {
    const x = f.x + f.nx * side * d;
    const z = f.z + f.nz * side * d;
    const near = terrain.nearest(x, z);
    if (near.distance >= minDist) {
      return { x, y: terrain.heightAt(x, z), z, f, distance: near.distance };
    }
    d += 2.5;
  }
  return null;
}

/** Mountain: instanced trees, rocks and boulders on the carved mountain slopes. */
export function addMountainProps(scene, curve, materials, totalLength, terrain, lowEnd = false) {
  const group = new THREE.Group();
  group.name = 'mountain-props';
  const tangent = new THREE.Vector3();
  const rng = makeRng(0x51a7);
  const U0 = 0.272;
  const U1 = 0.572;

  const treeCount = lowEnd ? 52 : 120;
  const treeTrunks = [];
  const treeCrownsA = [];
  const treeCrownsB = [];
  for (let i = 0; i < treeCount; i++) {
    const u = U0 + rng() * (U1 - U0);
    // Outside of the clockwise loop is the -normal side; most trees grow there.
    const side = rng() < 0.68 ? -1 : 1;
    const dist = PROP_MIN + 2 + rng() * 38;
    const s = safeSpot(curve, u, side, dist, tangent, terrain);
    if (!s) continue;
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

  const rockCount = lowEnd ? 22 : 60;
  const rockPlacements = [];
  const rockGeom = new THREE.DodecahedronGeometry(0.6, 0);
  for (let i = 0; i < rockCount; i++) {
    const u = U0 + rng() * (U1 - U0);
    const side = rng() < 0.6 ? 1 : -1;
    const dist = PROP_MIN + rng() * 26;
    const s = safeSpot(curve, u, side, dist, tangent, terrain);
    if (!s) continue;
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
  const boulderCount = lowEnd ? 9 : 28;
  const boulders = [];
  const boulderGeom = new THREE.DodecahedronGeometry(1, 0);
  for (let i = 0; i < boulderCount; i++) {
    const u = U0 + rng() * (U1 - U0);
    const dist = PROP_MIN + 12 + rng() * 30;
    const s = safeSpot(curve, u, -1, dist, tangent, terrain);
    if (!s) continue;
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

/**
 * Beach / coast: sand shoreline details on the water side (-normal = outside of the
 * clockwise loop), coastal barrier posts, embankment strip, palms, parasols, towels,
 * beach huts and shoreline rocks. Sea props must sit on dry sand above the water
 * plane (y > 0.25) and outside the hard road corridor.
 */
export function addBeachProps(scene, curve, materials, totalLength, terrain, lowEnd = false) {
  const group = new THREE.Group();
  group.name = 'beach-props';
  const tangent = new THREE.Vector3();
  const rng = makeRng(0xbeac4);
  const U0 = 0.582;
  const U1 = 0.7683;
  const SHORE0 = 0.612;
  const SHORE1 = 0.7683;

  // ── Coastal barrier posts just outside the shoulder on the water side.
  const barrierCount = Math.max(48, Math.round(totalLength * (U1 - U0) / 5.5));
  const barrierPlacements = [];
  const dist = SHOULDER_END + 2.0;
  for (let i = 0; i < barrierCount; i++) {
    const u = U0 + (i / barrierCount) * (U1 - U0);
    const s = safeSpot(curve, u, -1, dist, tangent, terrain);
    if (!s) continue;
    barrierPlacements.push({
      x: s.x, y: s.y + 0.5, z: s.z,
      rotationY: Math.atan2(s.f.tx, s.f.tz),
      scale: { x: 1.2, y: 1, z: 1.2 },
    });
  }
  if (barrierPlacements.length) {
    group.add(buildInstances(
      new THREE.BoxGeometry(0.4, 1.0, 0.4),
      materials.rock,
      barrierPlacements,
      { name: 'coast-barriers', castShadow: !lowEnd, receiveShadow: !lowEnd }
    ));
  }

  // ── Embankment strip from just outside the shoulder down the shore slope.
  const embankmentSamples = Math.max(36, Math.round(totalLength * (U1 - U0) / 4));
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
  embankment.name = 'coast-embankment';
  embankment.receiveShadow = true;
  group.add(embankment);

  /** Find a dry-sand spot on the shore between minY and maxY metres above sea level. */
  function shoreSpot(u, distMin, distMax, minY, maxY) {
    for (let attempt = 0; attempt < 6; attempt++) {
      const d = distMin + rng() * (distMax - distMin);
      const s = safeSpot(curve, u, -1, d, tangent, terrain);
      if (!s) continue;
      if (s.y < minY || s.y > maxY) continue;
      return s;
    }
    return null;
  }

  // ── Palm trees: slim trunk + two crossed leaf fans.
  const palmCount = lowEnd ? 14 : 34;
  const palmTrunks = [];
  const palmLeaves = [];
  for (let i = 0; i < palmCount; i++) {
    const u = SHORE0 + rng() * (SHORE1 - SHORE0);
    const s = shoreSpot(u, PROP_MIN + 2, PROP_MIN + 17, 0.35, 7.5);
    if (!s) continue;
    const scale = 0.85 + rng() * 0.45;
    const lean = (rng() - 0.5) * 0.28;
    palmTrunks.push({
      x: s.x, y: s.y + 2.1 * scale, z: s.z,
      scale: { x: scale, y: scale, z: scale },
      rotationY: rng() * Math.PI * 2, rotationZ: lean,
    });
    palmLeaves.push({
      x: s.x + Math.sin(lean) * 1.9 * scale,
      y: s.y + 4.2 * scale,
      z: s.z,
      scale: { x: scale * 1.25, y: scale * 0.42, z: scale * 1.25 },
      rotationY: rng() * Math.PI * 2,
    });
  }
  if (palmTrunks.length) {
    group.add(buildInstances(
      new THREE.CylinderGeometry(0.14, 0.22, 4.2, 6),
      materials.trunk,
      palmTrunks,
      { name: 'beach-palm-trunks', castShadow: !lowEnd }
    ));
    group.add(buildInstances(
      new THREE.IcosahedronGeometry(1.05, 0),
      materials.leaf,
      palmLeaves,
      { name: 'beach-palm-leaves', castShadow: !lowEnd }
    ));
  }

  // ── Parasols: pole + cone canopy, with a towel mat beside each one.
  const parasolCount = lowEnd ? 8 : 22;
  const parasolPoles = [];
  const parasolCanopies = [];
  const parasolColors = [];
  const towelMats = [];
  for (let i = 0; i < parasolCount; i++) {
    const u = SHORE0 + rng() * (SHORE1 - SHORE0);
    const s = shoreSpot(u, PROP_MIN + 2, PROP_MIN + 14, 0.35, 5.5);
    if (!s) continue;
    const scale = 0.9 + rng() * 0.3;
    parasolPoles.push({
      x: s.x, y: s.y + 1.05 * scale, z: s.z,
      scale: { x: scale, y: scale, z: scale },
    });
    const tilt = (rng() - 0.5) * 0.22;
    const canopy = {
      x: s.x, y: s.y + 2.15 * scale, z: s.z,
      scale: { x: scale, y: scale, z: scale },
      rotationZ: tilt,
    };
    if (i % 2 === 0) parasolCanopies.push(canopy);
    else parasolColors.push(canopy);
    // Towel mat: a flat rectangle 0.9 m beside the parasol, still on dry sand.
    const tx = s.x + s.f.nx * 1.4 + (rng() - 0.5) * 0.6;
    const tz = s.z + s.f.nz * 1.4 + (rng() - 0.5) * 0.6;
    const near = terrain.nearest(tx, tz);
    if (near.distance >= PROP_MIN && terrain.heightAt(tx, tz) > 0.25) {
      towelMats.push({
        x: tx, y: terrain.heightAt(tx, tz) + 0.04, z: tz,
        rotationY: Math.atan2(s.f.tx, s.f.tz) + (rng() - 0.5) * 0.8,
        scale: { x: 0.95, y: 1, z: 1.75 },
      });
    }
  }
  if (parasolPoles.length) {
    group.add(buildInstances(
      new THREE.CylinderGeometry(0.045, 0.055, 2.1, 6),
      materials.pole,
      parasolPoles,
      { name: 'beach-parasol-poles' }
    ));
    const canopyGeom = new THREE.ConeGeometry(1.35, 0.55, 8, 1, true);
    if (parasolCanopies.length) {
      group.add(buildInstances(canopyGeom, materials.kerbWhite, parasolCanopies, { name: 'beach-parasol-a', castShadow: !lowEnd }));
    }
    if (parasolColors.length) {
      group.add(buildInstances(canopyGeom, materials.kerbRed, parasolColors, { name: 'beach-parasol-b', castShadow: !lowEnd }));
    }
  }
  if (towelMats.length) {
    group.add(buildInstances(
      new THREE.BoxGeometry(1, 0.035, 1),
      materials.finishLight,
      towelMats,
      { name: 'beach-towels', receiveShadow: true }
    ));
  }

  // ── Beach huts: a small hut body with a pyramid roof, spaced along the shore.
  const hutCount = lowEnd ? 4 : 9;
  const hutBodies = [];
  const hutRoofs = [];
  for (let i = 0; i < hutCount; i++) {
    const u = SHORE0 + 0.015 + (i / hutCount) * (SHORE1 - SHORE0 - 0.03);
    const s = shoreSpot(u, PROP_MIN + 6, PROP_MIN + 18, 0.5, 7.0);
    if (!s) continue;
    const ry = Math.atan2(s.f.tx, s.f.tz);
    hutBodies.push({ x: s.x, y: s.y + 0.95, z: s.z, rotationY: ry });
    hutRoofs.push({ x: s.x, y: s.y + 2.35, z: s.z, rotationY: ry + Math.PI * 0.25 });
  }
  if (hutBodies.length) {
    group.add(buildInstances(
      new THREE.BoxGeometry(1.9, 1.9, 1.9),
      materials.marker,
      hutBodies,
      { name: 'beach-huts', castShadow: !lowEnd, receiveShadow: !lowEnd }
    ));
    group.add(buildInstances(
      new THREE.ConeGeometry(1.75, 1.1, 4),
      materials.kerbRed,
      hutRoofs,
      { name: 'beach-hut-roofs', castShadow: !lowEnd }
    ));
  }

  // ── Shoreline rocks in the shallows (water side, beyond the sand).
  const shoreRockCount = lowEnd ? 12 : 34;
  const shoreRocks = [];
  const shoreRockGeom = new THREE.DodecahedronGeometry(0.75, 0);
  for (let i = 0; i < shoreRockCount; i++) {
    const u = 0.6 + rng() * (SHORE1 - 0.6);
    const s = shoreSpot(u, PROP_MIN + 18, PROP_MIN + 38, -0.55, 0.9);
    if (!s) continue;
    const scale = 0.6 + rng() * 1.4;
    shoreRocks.push({
      x: s.x, y: s.y + 0.25 * scale, z: s.z,
      scale: { x: scale, y: scale * 0.7, z: scale },
      rotationY: rng() * Math.PI * 2, rotationX: rng() * 0.3, rotationZ: rng() * 0.3,
    });
  }
  if (shoreRocks.length) {
    group.add(buildInstances(shoreRockGeom, materials.rock, shoreRocks, { name: 'beach-shore-rocks', castShadow: !lowEnd }));
  }

  scene.add(group);
  return group;
}

/** Backwards-compatible alias used by older callers. */
export const addRiverProps = addBeachProps;

/** Desert: rock formations, roadside markers and boulders on the dunes. */
export function addDesertProps(scene, curve, materials, totalLength, terrain, lowEnd = false) {
  const group = new THREE.Group();
  group.name = 'desert-props';
  const tangent = new THREE.Vector3();
  const rng = makeRng(0xde5e);
  const U0 = 0.775;
  const U1 = 0.877;

  const rockCount = lowEnd ? 18 : 46;
  const rockPlacements = [];
  const rockGeom = new THREE.DodecahedronGeometry(0.8, 0);
  for (let i = 0; i < rockCount; i++) {
    const u = U0 + rng() * (U1 - U0);
    const side = rng() < 0.6 ? 1 : -1;
    const dist = PROP_MIN + rng() * 32;
    const s = safeSpot(curve, u, side, dist, tangent, terrain);
    if (!s) continue;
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
  const markerCount = Math.max(30, Math.round(totalLength * (U1 - U0) / 9));
  const markerPlacements = [];
  for (let i = 0; i < markerCount; i++) {
    const u = U0 + (i / markerCount) * (U1 - U0);
    for (const side of [-1, 1]) {
      const s = safeSpot(curve, u + (side > 0 ? 0.0007 : 0), side, SHOULDER_END + 2.2, tangent, terrain);
      if (!s) continue;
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

export const PROP_CORRIDOR = { PROP_MIN, SHOULDER_END, ROAD_HALF };

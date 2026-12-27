import * as THREE from 'three';
import { buildInstances } from '../core/instancing.js';

/** Track road width (matches TRACK.trackWidth in track.js). */
const TRACK_ROAD_WIDTH = 15;

/**
 * Zone-specific prop placement for the 4-zone marathon circuit.
 *
 * Places environment props (trees, rocks, shoreline barriers, dunes, etc.)
 * along the track sections corresponding to each zone, using the existing
 * instancing system and scene materials.
 */

/**
 * Place mountain props (trees, rocks, cliffs) along Zone 2 (Mountain/Hill).
 */
export function addMountainProps(scene, curve, materials, totalLength, lowEnd = false) {
  const group = new THREE.Group();
  group.name = 'mountain-props';
  const tangent = new THREE.Vector3();

  // Trees along the mountain section (Zone 2).
  const treeCount = lowEnd ? 40 : 90;
  const treeTrunks = [];
  const treeCrownsA = [];
  const treeCrownsB = [];
  for (let i = 0; i < treeCount; i++) {
    // Place trees at random positions along Zone 2.
    const u = 0.200 + Math.random() * (0.485 - 0.200);
    const f = frameAt(curve, u, tangent, totalLength);
    // Offset from the track edge (outside the lane).
    const side = Math.random() > 0.5 ? 1 : -1;
    const dist = 12 + Math.random() * 18;
    const x = f.x + f.nx * side * dist;
    const z = f.z + f.nz * side * dist;
    const y = (f.y || 0) + 0.9;
    const scale = 0.7 + Math.random() * 0.6;
    treeTrunks.push({ x, y, z, scale: { x: scale, y: scale, z: scale }, rotationY: Math.random() * Math.PI * 2 });
    const crown = { x, y: y + 2.2 * scale, z, scale: scale * (0.9 + Math.random() * 0.2) };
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

  // Rocks and cliff debris along the mountain section.
  const rockCount = lowEnd ? 20 : 45;
  const rockPlacements = [];
  const rockGeom = new THREE.DodecahedronGeometry(0.6, 0);
  for (let i = 0; i < rockCount; i++) {
    const u = 0.200 + Math.random() * (0.485 - 0.200);
    const f = frameAt(curve, u, tangent, totalLength);
    const side = Math.random() > 0.5 ? 1 : -1;
    const dist = 8 + Math.random() * 14;
    const x = f.x + f.nx * side * dist;
    const z = f.z + f.nz * side * dist;
    const y = (f.y || 0) + 0.3;
    const scale = 0.4 + Math.random() * 0.8;
    rockPlacements.push({ x, y, z, scale: { x: scale, y: scale * 0.6, z: scale }, rotationY: Math.random() * Math.PI * 2, rotationX: Math.random() * 0.5, rotationZ: Math.random() * 0.5 });
  }
  if (rockPlacements.length) {
    group.add(buildInstances(rockGeom, materials.rock, rockPlacements, { name: 'mountain-rocks', castShadow: !lowEnd, receiveShadow: !lowEnd }));
  }

  scene.add(group);
  return group;
}

/**
 * Place river/coastal props (shoreline barriers, embankments) along Zone 3.
 */
export function addRiverProps(scene, curve, materials, totalLength, lowEnd = false) {
  const group = new THREE.Group();
  group.name = 'river-props';
  const tangent = new THREE.Vector3();

  // Shoreline barriers — low walls on the water side of the road.
  // The river/coast runs roughly along the +Z (south) side of the track in Zone 3.
  const barrierCount = Math.max(40, Math.round(totalLength * (0.705 - 0.485) / 6));
  const barrierPlacements = [];
  for (let i = 0; i < barrierCount; i++) {
    const u = 0.485 + (i / barrierCount) * (0.705 - 0.485);
    const f = frameAt(curve, u, tangent, totalLength);
    // Place barriers on the +Z side (south / water side).
    const side = 1;
    const dist = TRACK_ROAD_WIDTH * 0.5 + 2.0;
    const x = f.x + f.nx * side * dist;
    const z = f.z + f.nz * side * dist;
    const y = (f.y || 0) + 0.5;
    barrierPlacements.push({ x, y, z, rotationY: Math.atan2(f.tx, f.tz), scale: { x: 1.2, y: 1, z: 1.2 } });
  }
  if (barrierPlacements.length) {
    const barrierGeom = new THREE.BoxGeometry(0.4, 1.0, 0.4);
    group.add(buildInstances(barrierGeom, materials.rock, barrierPlacements, { name: 'river-barriers', castShadow: !lowEnd, receiveShadow: !lowEnd }));
  }

  // Embankment — a low raised earth wall on the water side.
  const embankmentSamples = Math.max(30, Math.round(totalLength * (0.705 - 0.485) / 3));
  const embankmentPositions = new Float32Array(embankmentSamples * 2 * 3);
  const embankmentIndices = [];
  for (let i = 0; i < embankmentSamples; i++) {
    const u = 0.485 + (i / embankmentSamples) * (0.705 - 0.485);
    const f = frameAt(curve, u, tangent, totalLength);
    const side = 1; // water side
    const dist = TRACK_ROAD_WIDTH * 0.5 + 1.5;
    const ax = f.x + f.nx * side * dist;
    const az = f.z + f.nz * side * dist;
    const bx = f.x + f.nx * side * (dist + 2.0);
    const bz = f.z + f.nz * side * (dist + 2.0);
    const ey = (f.y || 0) + 0.3;
    const a = i * 6;
    embankmentPositions[a] = ax; embankmentPositions[a + 1] = ey; embankmentPositions[a + 2] = az;
    embankmentPositions[a + 3] = bx; embankmentPositions[a + 4] = ey; embankmentPositions[a + 5] = bz;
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

/**
 * Place desert props (dunes, rock formations, arid markers) along Zone 4.
 */
export function addDesertProps(scene, curve, materials, totalLength, lowEnd = false) {
  const group = new THREE.Group();
  group.name = 'desert-props';
  const tangent = new THREE.Vector3();

  // Rock formations / canyon walls along the desert section.
  const rockCount = lowEnd ? 15 : 35;
  const rockPlacements = [];
  const rockGeom = new THREE.DodecahedronGeometry(0.8, 0);
  for (let i = 0; i < rockCount; i++) {
    const u = 0.705 + Math.random() * (0.920 - 0.705);
    const f = frameAt(curve, u, tangent, totalLength);
    const side = Math.random() > 0.5 ? 1 : -1;
    const dist = 10 + Math.random() * 20;
    const x = f.x + f.nx * side * dist;
    const z = f.z + f.nz * side * dist;
    const y = (f.y || 0) + 0.4;
    const scale = 0.5 + Math.random() * 1.2;
    rockPlacements.push({ x, y, z, scale: { x: scale, y: scale * 0.7, z: scale }, rotationY: Math.random() * Math.PI * 2, rotationX: Math.random() * 0.3, rotationZ: Math.random() * 0.3 });
  }
  if (rockPlacements.length) {
    group.add(buildInstances(rockGeom, materials.rock, rockPlacements, { name: 'desert-rocks', castShadow: !lowEnd, receiveShadow: !lowEnd }));
  }

  // Arid roadside markers (small posts/rocks) along the desert highway.
  const markerCount = Math.max(30, Math.round(totalLength * (0.920 - 0.705) / 8));
  const markerPlacements = [];
  for (let i = 0; i < markerCount; i++) {
    const u = 0.705 + (i / markerCount) * (0.920 - 0.705);
    const f = frameAt(curve, u, tangent, totalLength);
    const side = Math.random() > 0.5 ? 1 : -1;
    const dist = TRACK_ROAD_WIDTH * 0.5 + 1.5 + Math.random() * 2;
    const x = f.x + f.nx * side * dist;
    const z = f.z + f.nz * side * dist;
    const y = (f.y || 0) + 0.3;
    markerPlacements.push({ x, y, z, rotationY: Math.atan2(f.tx, f.tz), scale: { x: 0.8 + Math.random() * 0.4, y: 0.8 + Math.random() * 0.4, z: 0.8 + Math.random() * 0.4 } });
  }
  if (markerPlacements.length) {
    group.add(buildInstances(new THREE.BoxGeometry(0.2, 0.6, 0.2), materials.rock, markerPlacements, { name: 'desert-markers', castShadow: !lowEnd }));
  }

  scene.add(group);
  return group;
}

function frameAt(curve, u, tangent, totalLength) {
  const p = curve.getPointAt(u);
  curve.getTangentAt(u, tangent);
  return { x: p.x, y: p.y || 0, z: p.z, tx: tangent.x, tz: tangent.z, nx: -tangent.z, nz: tangent.x };
}

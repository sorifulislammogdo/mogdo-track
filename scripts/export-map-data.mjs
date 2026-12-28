/**
 * Exports the live track geometry + terrain height field for the map preview
 * generator (scripts/generate-map-preview.py).
 *
 * Run: node scripts/export-map-data.mjs /tmp/mogdo-map-data.json
 */
import { writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { createTrackCurve, TRACK, ZONE_FRACTIONS } from '../src/scene/track.js';
import { addMarathonTerrain } from '../src/scene/terrain.js';

const out = process.argv[2] || '/tmp/mogdo-map-data.json';
const curve = createTrackCurve();
const scene = new THREE.Scene();
const terrain = addMarathonTerrain(scene, curve, {}, false);
const total = curve.getLength();

const N = 900;
const points = [];
const tangent = new THREE.Vector3();
for (let i = 0; i < N; i++) {
  const u = i / N;
  const p = curve.getPointAt(u);
  curve.getTangentAt(u, tangent);
  points.push({
    x: +p.x.toFixed(2),
    y: +(p.y || 0).toFixed(2),
    z: +p.z.toFixed(2),
    u: +u.toFixed(4),
    tx: +tangent.x.toFixed(4),
    tz: +tangent.z.toFixed(4),
  });
}

// Terrain grid for the map background: height + road zone at each cell.
const grid = { minX: -1120, maxX: 1120, minZ: -760, maxZ: 960, step: 20, cells: [] };
for (let z = grid.minZ; z <= grid.maxZ; z += grid.step) {
  const row = [];
  for (let x = grid.minX; x <= grid.maxX; x += grid.step) {
    const f = terrain.field(x, z);
    row.push([Math.round(f.y * 10) / 10, f.zone]);
  }
  grid.cells.push(row);
}

function anchorAt(u, outwardMetres) {
  const p = curve.getPointAt(u);
  curve.getTangentAt(u, tangent);
  // Outside of the clockwise loop is the -normal side = (+tz, -tx).
  return {
    x: +(p.x + tangent.z * outwardMetres).toFixed(1),
    z: +(p.z - tangent.x * outwardMetres).toFixed(1),
  };
}

const start = curve.getPointAt(TRACK.startU);
const finish = curve.getPointAt(TRACK.finishU);

const data = {
  totalLength: total,
  trackWidth: TRACK.trackWidth,
  start: { x: start.x, y: start.y || 0, z: start.z },
  finish: { x: finish.x, y: finish.y || 0, z: finish.z },
  points,
  zones: ZONE_FRACTIONS,
  labels: [
    { key: 'city', title: 'CITY · START / FINISH', u: 0.085, out: 95, color: '#6dd4ff' },
    { key: 'mountain', title: 'MOUNTAIN', u: 0.40, out: 120, color: '#8fd67a' },
    { key: 'beach', title: 'BEACH / COAST', u: 0.685, out: -118, color: '#ffd48a' },
    { key: 'desert', title: 'DESERT', u: 0.83, out: 105, color: '#f2b45f' },
    { key: 'city-return', title: 'CITY RETURN', u: 0.94, out: 110, color: '#6dd4ff' },
  ].map((l) => ({ ...l, ...anchorAt(l.u, l.out) })),
  grid,
};

writeFileSync(out, JSON.stringify(data));
console.log(`wrote ${out}: ${points.length} road points, ${grid.cells.length}x${grid.cells[0].length} terrain cells, length ${total.toFixed(1)} m`);

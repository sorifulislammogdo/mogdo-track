import * as THREE from 'three';
import { buildInstances } from '../core/instancing.js';
import { STOP_FRACTIONS } from '../core/routeController.js';

/** Unified grand circuit — one continuous road through the city, the outer highway,
 * far side loops, and elevated hill/mountain switchbacks. One main Catmull-Rom closed
 * curve with heights built into the control points, so the whole track is one spline.
 *
 * Length ≈ 4.9 km → a normal full lap is 5–6 min at typical driving speeds.
 */
const CONTROL_POINTS = [
  [-104,-50,0],[-60,-50,0],[4,-50,0],[68,-50,0],[124,-50,0],[170,-50,0],[196,-50,0],
  [232,-66,0],[266,-102,1],[292,-158,2],[306,-224,3],[314,-294,5],[326,-364,7],
  [310,-426,10],[262,-476,13],[190,-516,15],[106,-540,17],[16,-544,19],[-74,-532,21],[-160,-500,22],[-238,-454,23],[-305,-398,22],[-360,-340,18],[-400,-284,12],[-434,-236,7],[-466,-190,4],[-492,-136,3],[-502,-72,2],[-486,-14,1],[-448,16,1],[-410,14,1],
  [-384,44,2],[-410,86,3],[-462,112,4],[-502,150,4],[-512,180,4],[-508,120,3],[-498,60,2],[-480,-2,1],[-490,48,2],[-500,88,3],[-492,264,4],[-446,302,4],[-400,330,5],[-360,368,6],[-352,414,6],[-382,448,7],[-430,466,8],[-466,498,8],[-450,536,8],[-400,552,8],[-340,552,8],[-292,530,8],[-250,494,8],[-196,470,8],[-140,492,8],[-70,500,8],[10,500,8],[90,492,8],[165,480,8],[232,454,7],[272,420,6],[296,376,6],[296,334,5],[286,300,5],[310,272,6],[346,258,8],[374,242,10],[392,222,11],[384,176,13],[350,148,15],[310,156,16],[276,182,17],[244,166,18],[238,128,19],[262,100,20],[300,96,20],[338,108,19],[372,92,17],[396,56,14],[390,16,11],[356,-8,8],[316,-4,5],[282,22,3],[248,52,1],[212,78,0],
  [176,76,0],[142,70,0],[112,54,0],[94,32,0],[70,18,0],[40,14,0],[4,14,0],[-32,14,0],[-72,14,0],[-108,14,0],[-130,4,0],[-142,-22,0],[-140,-46,0],[-124,-56,0]
];

export const TRACK = {
  centerZ: 0,
  /** Single road width for the whole unified circuit. */
  trackWidth: 15,
  railGap: 0.7,
  railHeight: 1.0,
  railThickness: 0.16,
  shoulderWidth: 8.5,
  stopOpeningHalf: 7,
  stopBayDepth: 3.6,
  /** Arc fraction where the finish line sits (on the straight ahead of the start). */
  finishU: 0.012,
  /** Arc fraction where the player and grid start. */
  startU: 0.006,
};

TRACK.railOffset = TRACK.trackWidth * 0.5 + TRACK.railGap;

export function createTrackCurve() {
  const points = CONTROL_POINTS.map(([x, z, y]) => new THREE.Vector3(x, y, z));
  const curve = new THREE.CatmullRomCurve3(points, true, 'centripetal', 0.5);
  curve.arcLengthDivisions = 3000;
  curve.updateArcLengths();
  return curve;
}

export function sampleCenterline(curve, count = 256) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const p = curve.getPointAt(i / count);
    out.push(new THREE.Vector3(p.x, p.y || 0, p.z));
  }
  return out;
}

const KERB = {
  width: 0.6, height: 0.09,
  cornerThreshold: 0.008, pad: 6, stripe: 1.0,
};

function buildKerbPlacements(curve, roadWidth) {
  const totalLength = curve.getLength();
  const samples = Math.max(16, Math.round(totalLength / KERB.stripe));
  const step = totalLength / samples;
  const tangent = new THREE.Vector3();
  const headings = new Float64Array(samples);
  const nodes = new Array(samples);
  for (let i = 0; i < samples; i++) {
    const f = frameAt(curve, i / samples, tangent);
    headings[i] = Math.atan2(f.tx, f.tz);
    nodes[i] = { x: f.x, z: f.z, nx: f.nx, nz: f.nz, rotationY: headings[i], y: f.y };
  }
  const curvature = new Float64Array(samples);
  const inCorner = new Uint8Array(samples);
  for (let i = 0; i < samples; i++) {
    const next = (i + 1) % samples;
    let delta = headings[next] - headings[i];
    if (delta > Math.PI) delta -= Math.PI * 2;
    if (delta < -Math.PI) delta += Math.PI * 2;
    curvature[i] = delta / step;
    if (Math.abs(curvature[i]) > KERB.cornerThreshold) inCorner[i] = 1;
  }
  const mask = new Uint8Array(samples);
  for (let i = 0; i < samples; i++) {
    if (!inCorner[i]) continue;
    for (let k = -KERB.pad; k <= KERB.pad; k++) mask[(i + k + samples) % samples] = 1;
  }
  const offset = roadWidth * 0.5 + KERB.width * 0.5 - 0.07;
  const r = [], w = [];
  for (let i = 0; i < samples; i++) {
    if (!mask[i]) continue;
    const node = nodes[i];
    for (const side of [-1, 1]) {
      const lengthScale = Math.max(0.2, 1 + side * curvature[i] * offset);
      const front = side > 0 ? w : r;
      front.push({
        x: node.x + node.nx * side * offset,
        y: (node.y || 0) + KERB.height * 0.5,
        z: node.z + node.nz * side * offset,
        rotationY: node.rotationY + (side > 0 ? Math.PI : 0),
        scale: { x: 1, y: 1, z: lengthScale },
      });
    }
  }
  return { kerbRed: r, kerbWhite: w, kerbLength: step };
}

function bevelKerbGeometry(geometry) {
  const position = geometry.attributes.position;
  const halfWidth = KERB.width * 0.5;
  const halfHeight = KERB.height * 0.5;
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) > 0 && position.getX(i) > halfWidth - 1e-4) {
      position.setY(i, -halfHeight + KERB.height * 0.35);
    }
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
}

function buildRibbonGeometry(curve, offsetA, offsetB, y, samples) {
  const count = Math.max(32, samples);
  const positions = new Float32Array(count * 2 * 3);
  const normals = new Float32Array(count * 2 * 3);
  const indices = [];
  const tangent = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const f = frameAt(curve, i / count, tangent);
    const ax = f.x + f.nx * offsetA;
    const az = f.z + f.nz * offsetA;
    const bx = f.x + f.nx * offsetB;
    const bz = f.z + f.nz * offsetB;
    const ey = y + (f.y || 0);
    const a = i * 6;
    positions[a] = ax; positions[a + 1] = ey; positions[a + 2] = az;
    positions[a + 3] = bx; positions[a + 4] = ey; positions[a + 5] = bz;
    normals[a + 1] = 1; normals[a + 4] = 1;
    const j = (i + 1) % count;
    const a0 = i * 2, b0 = i * 2 + 1, a1 = j * 2, b1 = j * 2 + 1;
    indices.push(a0, b0, b1, a0, b1, a1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

function frameAt(curve, u, tangent) {
  const p = curve.getPointAt(u);
  curve.getTangentAt(u, tangent);
  return { x: p.x, y: p.y || 0, z: p.z, tx: tangent.x, tz: tangent.z, nx: -tangent.z, nz: tangent.x };
}

function railSpans(total, openings) {
  const gaps = [];
  for (const gap of openings) {
    let a = ((gap.start % total) + total) % total;
    let b = ((gap.end % total) + total) % total;
    if (a === b) continue;
    if (a < b) gaps.push([a, b]);
    else { gaps.push([a, total]); if (b > 0) gaps.push([0, b]); }
  }
  gaps.sort((x, y) => x[0] - y[0]);
  const merged = [];
  for (const gap of gaps) {
    const last = merged[merged.length - 1];
    if (last && gap[0] <= last[1] + 0.01) last[1] = Math.max(last[1], gap[1]);
    else merged.push([...gap]);
  }
  const spans = [];
  let cursor = 0;
  for (const [a, b] of merged) {
    if (a - cursor > 0.5) spans.push([cursor, a]);
    cursor = Math.max(cursor, b);
  }
  if (total - cursor > 0.5) spans.push([cursor, total]);
  return spans;
}

function buildRailGeometry(curve, total, offset, side, height, thickness, openings, step = 1.1) {
  const positions = [];
  const indices = [];
  const tangent = new THREE.Vector3();
  const y0 = 0.04;
  let vertexBase = 0;
  for (const [start, end] of railSpans(total, openings)) {
    const length = end - start;
    const segments = Math.max(1, Math.round(length / step));
    for (let k = 0; k <= segments; k++) {
      const s = start + (length * k) / segments;
      const u = Math.min(1, Math.max(0, s / total));
      const f = frameAt(curve, u, tangent);
      const nx = f.nx * side, nz = f.nz * side;
      const inner = offset - thickness * 0.5;
      const outer = offset + thickness * 0.5;
      const ix = f.x + nx * inner, iz = f.z + nz * inner;
      const ox = f.x + nx * outer, oz = f.z + nz * outer;
      const baseY = (f.y || 0) + y0;
      const topY = (f.y || 0) + height;
      positions.push(ix, baseY, iz, ix, topY, iz, ox, baseY, oz, ox, topY, oz);
      if (k > 0) {
        const a = vertexBase + (k - 1) * 4, b = vertexBase + k * 4;
        indices.push(a, a + 1, b + 1, a, b + 1, b);
        indices.push(a + 2, b + 2, b + 3, a + 2, b + 3, a + 3);
        indices.push(a + 1, a + 3, b + 3, a + 1, b + 3, b + 1);
      }
    }
    vertexBase += (segments + 1) * 4;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export function addGuardrails(scene, curve, roadWidth, materials) {
  const total = curve.getLength();
  const offset = roadWidth * 0.5 + TRACK.railGap;
  const rightOpenings = STOP_FRACTIONS.map((u) => {
    const centre = u * total;
    return { start: centre - TRACK.stopOpeningHalf, end: centre + TRACK.stopOpeningHalf };
  });
  const leftOpenings = [];
  const group = new THREE.Group();
  group.name = 'guardrails';
  group.add(new THREE.Mesh(buildRailGeometry(curve, total, offset, 1, TRACK.railHeight, TRACK.railThickness, rightOpenings), materials.rail));
  group.add(new THREE.Mesh(buildRailGeometry(curve, total, offset, -1, TRACK.railHeight, TRACK.railThickness, leftOpenings), materials.rail));
  const postPlacements = [];
  const tangent = new THREE.Vector3();
  const postSpacing = 3.2;
  const totalPosts = Math.round(total / postSpacing);
  const inOpening = (openings, s) => openings.some((gap) => {
    const a = ((gap.start % total) + total) % total;
    const b = ((gap.end % total) + total) % total;
    return a < b ? (s >= a && s <= b) : (s >= a || s <= b);
  });
  for (let i = 0; i < totalPosts; i++) {
    const s = (i / totalPosts) * total;
    const u = s / total;
    const f = frameAt(curve, u, tangent);
    for (const side of [-1, 1]) {
      const pointS = ((s % total) + total) % total;
      if (inOpening(side === 1 ? rightOpenings : leftOpenings, pointS)) continue;
      postPlacements.push({
        x: f.x + f.nx * side * offset,
        y: (f.y || 0) + 0.5,
        z: f.z + f.nz * side * offset,
        rotationY: Math.atan2(f.tx, f.tz),
      });
    }
  }
  group.add(buildInstances(new THREE.BoxGeometry(0.14, 1.0, 0.14), materials.post, postPlacements, { name: 'posts' }));
  scene.add(group);
  return group;
}

export function addTrackMesh(scene, curve, materials) {
  const roadWidth = TRACK.trackWidth;
  const half = roadWidth * 0.5;
  const totalLength = curve.getLength();
  const group = new THREE.Group();
  group.name = 'track';
  const samples = Math.max(160, Math.round(totalLength / 1.6));
  const roadGeom = buildRibbonGeometry(curve, -half, half, 0.02, samples);
  const road = new THREE.Mesh(roadGeom, materials.road);
  road.receiveShadow = true;
  group.add(road);
  const shoulder = TRACK.shoulderWidth;
  const shoulderMat = materials.cityGround;
  for (const [a, b] of [[-half - shoulder, -half], [half, half + shoulder]]) {
    const verge = new THREE.Mesh(buildRibbonGeometry(curve, a, b, 0.012, Math.max(120, Math.round(totalLength / 3))), shoulderMat);
    verge.receiveShadow = true;
    group.add(verge);
  }
  const tangent = new THREE.Vector3();
  const edgeCount = Math.max(80, Math.round(totalLength / 2.6));
  const edgeStep = totalLength / edgeCount;
  const edgeLeft = [], edgeRight = [];
  for (let i = 0; i < edgeCount; i++) {
    const f = frameAt(curve, i / edgeCount, tangent);
    const rotationY = Math.atan2(f.tx, f.tz);
    const inset = half - 0.45;
    edgeLeft.push({ x: f.x + f.nx * inset, y: (f.y || 0) + 0.045, z: f.z + f.nz * inset, rotationY, scale: { x: 1, y: 1, z: 1.02 } });
    edgeRight.push({ x: f.x - f.nx * inset, y: (f.y || 0) + 0.045, z: f.z - f.nz * inset, rotationY, scale: { x: 1, y: 1, z: 1.02 } });
  }
  const edgeGeom = new THREE.BoxGeometry(0.14, 0.02, edgeStep);
  group.add(buildInstances(edgeGeom, materials.dash, edgeLeft, { name: 'edge-left' }));
  group.add(buildInstances(edgeGeom, materials.dash, edgeRight, { name: 'edge-right' }));
  const dashCount = Math.max(48, Math.round(totalLength / 8));
  const dashPlacements = [];
  for (let i = 0; i < dashCount; i++) {
    const u = i / dashCount;
    const f = frameAt(curve, u, tangent);
    dashPlacements.push({ x: f.x, y: (f.y || 0) + 0.05, z: f.z, rotationY: Math.atan2(f.tx, f.tz) });
  }
  group.add(buildInstances(new THREE.BoxGeometry(0.2, 0.02, 3.0), materials.dash, dashPlacements, { name: 'dashes' }));
  const { kerbRed, kerbWhite, kerbLength } = buildKerbPlacements(curve, roadWidth);
  const kerbGeom = new THREE.BoxGeometry(KERB.width, KERB.height, kerbLength);
  bevelKerbGeometry(kerbGeom);
  group.add(buildInstances(kerbGeom, materials.kerbRed, kerbRed, { name: 'kerb-red' }));
  group.add(buildInstances(kerbGeom, materials.kerbWhite, kerbWhite, { name: 'kerb-white' }));

  const finishU = TRACK.finishU;
  const finishF = frameAt(curve, finishU, tangent);
  const finishT = new THREE.Vector3(finishF.tx, 0, finishF.tz).normalize();
  const finishN = new THREE.Vector3(finishF.nx, 0, finishF.nz).normalize();
  const finishP = new THREE.Vector3(finishF.x, (finishF.y || 0), finishF.z);
  const tiles = 12;
  const tileW = roadWidth / tiles;
  const rotationY = Math.atan2(finishT.x, finishT.z);
  const tilesA = [], tilesB = [];
  for (let i = 0; i < tiles; i++) {
    const d = -half + tileW * (i + 0.5);
    const placement = { x: finishP.x + finishN.x * d, y: (finishF.y || 0) + 0.055, z: finishP.z + finishN.z * d, rotationY };
    (i % 2 === 0 ? tilesA : tilesB).push(placement);
  }
  const tileGeom = new THREE.BoxGeometry(tileW, 0.03, 0.7);
  group.add(buildInstances(tileGeom, materials.finishLight, tilesA, { name: 'finish-light' }));
  group.add(buildInstances(tileGeom, materials.finishDark, tilesB, { name: 'finish-dark' }));
  scene.add(group);
  return {
    roadWidth,
    finishLine: {
      center: finishP.clone().setY(0),
      tangent: finishT.clone(),
      normal: finishN.clone(),
      halfWidth: half,
      y: finishF.y || 0,
    },
  };
}

/** Posts and beams for checkpoint gates along the unified circuit.
 * Posts sit outside the rail (half = roadHalf + railGap + 0.45), so no rail or horizontal
 * barrier crosses the road at a checkpoint. */
export function addCheckpointGates(scene, materials, spec) {
  const group = new THREE.Group();
  group.name = 'checkpoint-gates';
  const posts = [];
  const beams = [];
  const points = [];
  const tangent = new THREE.Vector3();
  const roadHalf = TRACK.trackWidth * 0.5;
  const railOffset = roadHalf + TRACK.railGap;
  for (const fraction of spec.fractions) {
    const f = frameAt(spec.curve, fraction, tangent);
    const half = roadHalf + TRACK.railGap + 0.45;
    const rotY = Math.atan2(f.tx, f.tz);
    for (const side of [-1, 1]) {
      posts.push({ x: f.x + f.nx * side * half, y: (f.y || 0) + 2.2, z: f.z + f.nz * side * half, rotationY: rotY });
    }
    beams.push({ x: f.x, y: (f.y || 0) + 4.4, z: f.z, rotationY: rotY, scale: { x: spec.width + 1.1, y: 1, z: 1 } });
    points.push({ x: f.x, y: f.y || 0, z: f.z, route: spec.name });
  }
  if (posts.length) {
    group.add(buildInstances(new THREE.BoxGeometry(0.34, 4.4, 0.34), materials.post, posts, { name: 'checkpoint-posts' }));
    group.add(buildInstances(new THREE.BoxGeometry(1, 0.36, 0.36), materials.marker, beams, { name: 'checkpoint-beams' }));
  }
  scene.add(group);
  return { group, points };
}

/** Hill mounds (terrain) under the elevated stretches of the circuit. */
export function addMounds(scene, materials, lowEnd = false) {
  const moundGeom = new THREE.SphereGeometry(1, 20, 12);
  groupFor(materials, scene, moundGeom, [
    { x: 20, y: -4, z: -470, sx: 180, sy: 26, sz: 90 },
    { x: -300, y: -6, z: -380, sx: 160, sy: 30, sz: 104 },
    { x: -482, y: -4, z: -152, sx: 150, sy: 22, sz: 160 },
    { x: -430, y: -8, z: 500, sx: 170, sy: 17, sz: 110 },
    { x: 100, y: -6, z: 520, sx: 200, sy: 14, sz: 90 },
    { x: 330, y: -6, z: 250, sx: 120, sy: 26, sz: 130 },
  ], lowEnd);
}

function groupFor(materials, scene, geom, list, dropLowEnd) {
  const group = new THREE.Group();
  group.name = 'mounds';
  const items = list.map((p) => ({
    x: p.x, y: p.y, z: p.z,
    rotX: 0, rotY: 0, rotZ: 0,
    scale: { x: p.sx, y: p.sy, z: p.sz },
  }));
  group.add(buildInstances(geom, materials.hill, items, { name: 'mound', castShadow: !dropLowEnd, receiveShadow: !dropLowEnd }));
  scene.add(group);
  return group;
}

export function createRacingLine(curve, count = 160, roadWidth = TRACK.trackWidth) {
  const out = [];
  const tangent = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const u = i / count;
    const p = curve.getPointAt(u);
    curve.getTangentAt(u, tangent);
    const nx = -tangent.z, nz = tangent.x;
    const offset = Math.sin(u * Math.PI * 4) * roadWidth * 0.06;
    out.push(new THREE.Vector3(p.x + nx * offset, p.y || 0, p.z + nz * offset));
  }
  return out;
}

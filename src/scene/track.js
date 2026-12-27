import * as THREE from 'three';
import { buildInstances } from '../core/instancing.js';
import { STOP_FRACTIONS } from '../core/routeController.js';

/**
 * Marathon grand circuit — one continuous closed road through four connected zones:
 *   Zone 1 — City:     urban avenues, start/finish gate, streetlights, buildings.
 *   Zone 2 — Mountain: switchbacks, ridges, instanced trees/pines/rocks/cliffs, guardrails.
 *   Zone 3 — River:    highway alongside water, shoreline barriers, embankments, bridge.
 *   Zone 4 — Desert:   open highway, dunes, canyon/rock formations, arid roadside markers.
 *
 * One Catmull-Rom closed curve with heights built into the control points, so the whole
 * track is a single spline. Length ≈ 5.2 km → a normal full lap is 5–6+ min at typical
 * driving speeds.
 *
 * Each control point is [x, z, y, zone] where zone is 1 (City), 2 (Mountain), 3 (River),
 * or 4 (Desert). The zone is used by createScene.js to place zone-appropriate props.
 */

const CONTROL_POINTS = [
  // ── Zone 1 — City (start/finish straight + urban avenues) ──────────────────────
  // Start/finish gate sits at u≈0.006; the straight ahead of it is the finish line.
  // City runs flat near y=0 with gentle avenue undulations.
  [-120, -40, 0, 1], [-80, -40, 0, 1], [-30, -40, 0.6, 1], [20, -40, 0.8, 1],
  [70, -40, 0.4, 1], [110, -40, 0, 1], [150, -40, 0.2, 1], [180, -40, 0, 1],
  [210, -30, 0.6, 1], [240, -10, 1.0, 1], [260, 10, 1.2, 1], [270, 30, 0.8, 1],
  [270, 60, 0.4, 1], [260, 90, 0.6, 1], [240, 120, 1.0, 1], [210, 145, 1.4, 1],
  [180, 165, 1.6, 1], [150, 180, 1.4, 1], [120, 195, 1.0, 1], [90, 210, 0.8, 1],
  [60, 225, 0.6, 1], [30, 240, 0.4, 1], [0, 255, 0.2, 1], [-30, 270, 0, 1],
  [-60, 285, 0.2, 1], [-90, 295, 0.4, 1], [-120, 300, 0.6, 1], [-150, 298, 0.8, 1],
  [-180, 290, 0.6, 1], [-200, 275, 0.4, 1], [-215, 255, 0.2, 1], [-220, 230, 0, 1],

  // ── Zone 2 — Mountain / Hill (climb out of city into switchbacks) ──────────────
  // Climb begins here; elevation rises from ~0 to ~120 m across the mountain zone.
  [-215, 200, 1.0, 2], [-200, 170, 2.4, 2], [-175, 140, 4.0, 2], [-145, 115, 6.0, 2],
  [-110, 95, 8.0, 2], [-75, 80, 9.6, 2], [-40, 70, 10.8, 2], [0, 65, 11.6, 2],
  [40, 62, 12.0, 2], [80, 60, 12.0, 2], [120, 60, 11.6, 2], [160, 62, 10.8, 2],
  [200, 66, 9.6, 2], [235, 72, 8.0, 2], [265, 80, 6.0, 2], [290, 92, 4.0, 2],
  [310, 108, 2.4, 2], [325, 128, 1.0, 2], [335, 150, 0.6, 2], [340, 175, 0.4, 2],
  [340, 200, 0.2, 2], [335, 225, 0, 2],

  // Ridge traverse — high elevation, winding along the ridge.
  [330, 250, 1.0, 2], [320, 275, 2.4, 2], [305, 300, 4.0, 2], [285, 322, 6.0, 2],
  [262, 340, 8.0, 2], [238, 355, 9.6, 2], [212, 368, 10.8, 2], [185, 378, 11.6, 2],
  [158, 385, 12.0, 2], [132, 390, 12.0, 2], [108, 392, 11.6, 2], [86, 390, 10.8, 2],
  [66, 385, 9.6, 2], [50, 376, 8.0, 2], [40, 362, 6.0, 2], [36, 345, 4.0, 2],
  [38, 325, 2.4, 2], [46, 305, 1.0, 2], [60, 285, 0.6, 2], [80, 268, 0.4, 2],
  [105, 252, 0.2, 2], [132, 240, 0, 2],

  // Switchbacks — tight turns on the descent toward the river zone.
  [160, 245, 1.0, 2], [185, 255, 2.4, 2], [205, 270, 4.0, 2], [218, 290, 6.0, 2],
  [225, 312, 8.0, 2], [228, 335, 9.6, 2], [226, 355, 10.8, 2], [218, 372, 11.6, 2],
  [205, 385, 12.0, 2], [188, 393, 11.6, 2], [170, 396, 10.8, 2], [152, 394, 9.6, 2],
  [136, 386, 8.0, 2], [124, 372, 6.0, 2], [118, 354, 4.0, 2], [118, 332, 2.4, 2],
  [124, 310, 1.0, 2], [136, 290, 0.6, 2], [154, 272, 0.4, 2], [176, 258, 0.2, 2],
  [200, 248, 0, 2],

  // ── Zone 3 — River / Coastal (highway alongside water) ─────────────────────────
  // The track descends to near y=0 and follows a river/coastline eastward.
  // Shoreline barriers and embankments run alongside the road.
  [230, 250, 0.4, 3], [260, 255, 0.6, 3], [295, 262, 0.8, 3], [330, 270, 1.0, 3],
  [365, 280, 1.2, 3], [400, 292, 1.0, 3], [432, 305, 0.8, 3], [460, 320, 0.6, 3],
  [485, 338, 0.4, 3], [505, 358, 0.2, 3], [520, 380, 0, 3], [530, 405, 0.2, 3],
  [535, 432, 0.4, 3], [534, 460, 0.6, 3], [528, 488, 0.8, 3], [518, 515, 1.0, 3],
  [502, 540, 1.2, 3], [482, 562, 1.0, 3], [460, 580, 0.8, 3], [438, 595, 0.6, 3],
  [416, 608, 0.4, 3], [395, 618, 0.2, 3], [376, 625, 0, 3],

  // River bridge — the track crosses over the river on a bridge.
  [360, 640, 1.0, 3], [348, 660, 2.4, 3], [340, 682, 4.0, 3], [336, 705, 5.6, 3],
  [336, 730, 5.6, 3], [340, 752, 4.0, 3], [348, 772, 2.4, 3], [360, 788, 1.0, 3],
  [376, 798, 0.2, 3], [395, 802, 0, 3],

  // Coastal highway continues — shoreline barriers on the water side.
  [420, 798, 0.2, 3], [448, 788, 0.4, 3], [472, 772, 0.6, 3], [492, 752, 0.8, 3],
  [506, 730, 1.0, 3], [514, 705, 1.2, 3], [516, 678, 1.0, 3], [512, 650, 0.8, 3],
  [504, 622, 0.6, 3], [492, 596, 0.4, 3], [476, 572, 0.2, 3], [458, 550, 0, 3],

  // ── Zone 4 — Desert (open highway, dunes, canyon/rock formations) ──────────────
  // The track leaves the coast and enters the desert, running through open terrain.
  [435, 520, 0.4, 4], [408, 485, 0.8, 4], [378, 448, 1.2, 4], [348, 412, 1.4, 4],
  [320, 378, 1.2, 4], [296, 348, 0.8, 4], [278, 322, 0.4, 4], [266, 298, 0.2, 4],
  [260, 275, 0, 4], [258, 252, 0.2, 4], [262, 230, 0.4, 4], [272, 210, 0.6, 4],
  [288, 192, 0.8, 4], [308, 178, 0.6, 4], [330, 168, 0.4, 4], [352, 162, 0.2, 4],
  [372, 160, 0, 4], [390, 162, 0.2, 4], [405, 168, 0.4, 4], [416, 178, 0.6, 4],
  [422, 192, 0.8, 4], [422, 210, 0.6, 4], [416, 230, 0.4, 4], [404, 252, 0.2, 4],
  [388, 275, 0, 4], [370, 298, 0.2, 4], [352, 322, 0.4, 4], [336, 348, 0.6, 4],
  [322, 378, 0.8, 4], [312, 412, 1.0, 4], [306, 448, 0.8, 4], [302, 485, 0.6, 4],
  [300, 520, 0.4, 4], [300, 555, 0.2, 4], [302, 590, 0, 4],

  // Desert canyon — winding through rock formations and dunes.
  [310, 625, 1.0, 4], [325, 655, 2.0, 4], [345, 680, 3.0, 4], [368, 700, 3.6, 4],
  [392, 715, 3.6, 4], [416, 725, 3.0, 4], [440, 730, 2.0, 4], [462, 730, 1.0, 4],
  [482, 725, 0.6, 4], [498, 715, 0.4, 4], [510, 700, 0.2, 4], [518, 682, 0, 4],
  [520, 660, 0.2, 4], [516, 638, 0.4, 4], [506, 618, 0.6, 4], [490, 600, 0.8, 4],
  [470, 585, 0.6, 4], [448, 572, 0.4, 4], [425, 562, 0.2, 4], [402, 555, 0, 4],

  // ── Return to Zone 1 — City (merge back into city start/finish straight) ───────
  // Clean merge back into the city, descending/flattening to y=0.
  [375, 540, 0.4, 1], [345, 518, 0.6, 1], [312, 492, 0.4, 1], [278, 462, 0.2, 1],
  [242, 428, 0, 1], [205, 392, 0.2, 1], [168, 355, 0.4, 1], [132, 318, 0.2, 1],
  [100, 282, 0, 1], [72, 250, 0.2, 1], [48, 222, 0.4, 1], [30, 198, 0.2, 1],
  [18, 178, 0, 1], [12, 158, 0.2, 1], [12, 138, 0.4, 1], [18, 120, 0.2, 1],
  [30, 105, 0, 1], [48, 92, 0.2, 1], [72, 82, 0.4, 1], [100, 76, 0.2, 1],
  [128, 72, 0, 1], [152, 70, 0.2, 1], [172, 68, 0.4, 1], [186, 62, 0.2, 1],
  [194, 50, 0, 1], [196, -50, 0, 1], [-120, -40, 0, 1]
];

/**
 * Zone boundaries (start arc fraction, end arc fraction) along the curve.
 * Used by createScene.js to place zone-appropriate props.
 */
export const ZONE_FRACTIONS = [
  { zone: 1, name: 'city',        start: 0.000, end: 0.200 },
  { zone: 2, name: 'mountain',   start: 0.200, end: 0.485 },
  { zone: 3, name: 'river',      start: 0.485, end: 0.705 },
  { zone: 4, name: 'desert',     start: 0.705, end: 0.920 },
  { zone: 1, name: 'city-return', start: 0.920, end: 1.000 },
];

/** Track geometry constants for the marathon circuit. */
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

/**
 * Returns the zone name for a given arc-length fraction along the curve.
 * Used by createScene.js to place zone-appropriate props.
 */
export function zoneAt(u, totalLength) {
  const f = Math.max(0, Math.min(1, u));
  const arc = f * totalLength;
  for (const z of ZONE_FRACTIONS) {
    const zs = z.start * totalLength;
    const ze = z.end * totalLength;
    if (arc >= zs && arc < ze) return z.name;
  }
  return 'city';
}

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

/** Posts and beams for checkpoint gates along the unified circuit. */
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

/** Terrain mounds under the elevated stretches of the circuit (mountains, dunes). */
export function addMounds(scene, materials, lowEnd = false) {
  const moundGeom = new THREE.SphereGeometry(1, 20, 12);
  groupFor(materials, scene, moundGeom, [
    // Mountain terrain mounds under the elevated ridges and switchbacks
    { x: 80, y: -10, z: 60, sx: 280, sy: 32, sz: 200 },
    { x: 180, y: -10, z: 360, sx: 260, sy: 34, sz: 180 },
    { x: 250, y: -8, z: 200, sx: 200, sy: 24, sz: 140 },
    // Desert canyon/rock mounds
    { x: 400, y: -6, z: 680, sx: 260, sy: 22, sz: 150 },
    { x: 460, y: -8, z: 720, sx: 200, sy: 18, sz: 120 },
    // Desert dune mounds
    { x: 340, y: -5, z: 350, sx: 180, sy: 14, sz: 120 },
    { x: 380, y: -5, z: 500, sx: 160, sy: 12, sz: 100 },
    { x: 300, y: -5, z: 450, sx: 140, sy: 10, sz: 90 },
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

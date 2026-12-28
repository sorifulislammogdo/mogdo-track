import * as THREE from 'three';
import { buildInstances } from '../core/instancing.js';

/**
 * Mogdo Track marathon circuit — ONE continuous closed road.
 *
 * The centre line is a single rounded-rectangle (stadium) loop with four wide
 * 190 m radius corners and four long straights. It is convex, so it can NEVER
 * cross itself, overlap or form a shortcut / tangled loop. Control points are
 * generated evenly along that loop (every ~26 m) and joined with one closed
 * Catmull-Rom spline.
 *
 * Zone flow (clockwise, start/finish on the bottom city straight):
 *   Zone 1 City     0.00 → 0.26   urban straight, start/finish gate, first corner
 *   Zone 2 Mountain 0.26 → 0.58   long climb, ridge road on top, descent
 *   Zone 3 Beach    0.58 → 0.77   coastal highway beside sand, sea and barriers
 *   Zone 4 Desert   0.77 → 0.88   open desert highway, dunes and rocks
 *   Zone 1 City     0.88 → 1.00   city return corner + finish straight
 */

const LOOP = {
  halfX: 820,
  halfZ: 560,
  centerZ: 30,
  radius: 260,
  /** Gentle S-bow on each straight (0 at the ends) so the straights flow, not boxy. */
  sweep: 20,
  /** Arc-length shift so that u = 0 sits on the city straight, not in a corner. */
  originShift: 200,
  spacing: 26,
};

/** Arc fraction zones: start/end are exact because control points are placed by arc length. */
export const ZONE_FRACTIONS = [
  { zone: 1, name: 'city',        start: 0.00, end: 0.26 },
  { zone: 2, name: 'mountain',    start: 0.26, end: 0.58 },
  { zone: 3, name: 'beach',       start: 0.58, end: 0.77 },
  { zone: 4, name: 'desert',      start: 0.77, end: 0.88 },
  { zone: 1, name: 'city-return', start: 0.88, end: 1.00 },
];

/** Per-zone ground clearance: the carved terrain shelf sits this far below the road. */
const ZONE_CLEARANCE = { 1: 0.4, 2: 1.8, 3: 1.2, 4: 0.8 };

/** Per-zone terrain / shoulder tint. */
export const ZONE_THEME = {
  1: { clearance: ZONE_CLEARANCE[1], color: 0x51565a },
  2: { clearance: ZONE_CLEARANCE[2], color: 0x4d6a3b },
  3: { clearance: ZONE_CLEARANCE[3], color: 0xdcc48f },
  4: { clearance: ZONE_CLEARANCE[4], color: 0xc2a163 },
};

/** Height profile keys along the lap (u, height in metres). Every key is a smooth crest/trough. */
const ELEVATION_KEYS = [
  [0.00, 0.0], [0.20, 0.12], [0.245, 0.25], [0.26, 1.2],
  [0.31, 6.5], [0.36, 15], [0.41, 28], [0.45, 40], [0.48, 50], [0.50, 55], [0.53, 58],
  [0.56, 46], [0.60, 32], [0.64, 18], [0.68, 9], [0.71, 6.0], [0.74, 5.2], [0.77, 4.6],
  [0.80, 3.4], [0.83, 5.6], [0.86, 3.6], [0.88, 2.0],
  [0.92, 0.8], [0.96, 0.15], [1.00, 0.0],
];

const smoothstep = (t) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

function elevationAt(u) {
  const f = Math.min(0.999999, Math.max(0, u));
  for (let i = 0; i < ELEVATION_KEYS.length - 1; i++) {
    const [u0, y0] = ELEVATION_KEYS[i];
    const [u1, y1] = ELEVATION_KEYS[i + 1];
    if (f >= u0 && f <= u1) {
      const t = u1 > u0 ? (f - u0) / (u1 - u0) : 0;
      return y0 + (y1 - y0) * smoothstep(t);
    }
  }
  return 0;
}

/** Loop arc stations for the rounded-rectangle centre line. */
const ST = (() => {
  const R = LOOP.radius;
  const sx = 2 * (LOOP.halfX - R); // 860 — bottom & top straights
  const sz = 2 * (LOOP.halfZ - R); // 480 — right & left straights
  const arc = Math.PI * 0.5 * R;   // ≈ 298.45 — one corner
  return {
    sx, sz, arc,
    s0: 0,
    s1: sx,
    s2: sx + arc,
    s3: sx + arc + sz,
    s4: 2 * sx + arc + sz,
    s5: 2 * sx + 2 * arc + sz,
    s6: 2 * sx + 3 * arc + sz,
    s7: 2 * sx + 3 * arc + 2 * sz,
    length: 2 * sx + 2 * sz + 4 * arc,
  };
})();

/** Smooth S-bow along a straight: 0 and flat at both ends (C¹ joins to the corners). */
function bow(t) {
  const s = Math.sin(Math.PI * t);
  return LOOP.sweep * s * s * Math.sin(2 * Math.PI * t);
}

/** Point on the base loop at arc length s (0 = start of the bottom straight, going +x). */
function loopPointAt(s) {
  const R = LOOP.radius;
  const cx = LOOP.halfX - R;             // 560
  const zBot = LOOP.centerZ - LOOP.halfZ; // -530
  const zTop = LOOP.centerZ + LOOP.halfZ; // 590
  const zLow = zBot + R;                  // -270
  const zHigh = zTop - R;                 // 330
  const { sx, sz, arc } = ST;
  let ss = s;
  if (ss < sx) return { x: -cx + ss, z: zBot + bow(ss / sx) };
  ss -= sx;
  if (ss < arc) { const a = -Math.PI / 2 + ss / R; return { x: cx + R * Math.cos(a), z: zLow + R * Math.sin(a) }; }
  ss -= arc;
  if (ss < sz) return { x: LOOP.halfX + bow(ss / sz), z: zLow + ss };
  ss -= sz;
  if (ss < arc) { const a = ss / R; return { x: cx + R * Math.cos(a), z: zHigh + R * Math.sin(a) }; }
  ss -= arc;
  if (ss < sx) return { x: cx - ss, z: zTop - bow(ss / sx) };
  ss -= sx;
  if (ss < arc) { const a = Math.PI / 2 + ss / R; return { x: -cx + R * Math.cos(a), z: zHigh + R * Math.sin(a) }; }
  ss -= arc;
  if (ss < sz) return { x: -LOOP.halfX - bow(ss / sz), z: zHigh - ss };
  ss -= sz;
  const a = Math.PI + Math.min(ss, arc) / R;
  return { x: -cx + R * Math.cos(a), z: zLow + R * Math.sin(a) };
}

/** Zone number (1 city, 2 mountain, 3 river, 4 desert) at arc fraction u. */
export function zoneNumberAt(u) {
  const f = ((u % 1) + 1) % 1;
  for (const z of ZONE_FRACTIONS) {
    if (f >= z.start && f < z.end) return z.zone;
  }
  return 1;
}

/** Ground clearance under the road at arc fraction u. */
export function clearanceAt(u) {
  return ZONE_CLEARANCE[zoneNumberAt(u)];
}

/**
 * 1 inside the City zone (and its return), fading to 0 across the 2 % of the lap
 * just outside it. Used to keep the land under the city grid flat.
 */
export function cityFactorAt(u) {
  const f = ((u % 1) + 1) % 1;
  const ramp = 0.02;
  let factor = 0;
  for (const z of ZONE_FRACTIONS) {
    if (z.zone !== 1) continue;
    if (f >= z.start && f <= z.end) { factor = 1; break; }
    if (f > z.end && f < z.end + ramp) factor = Math.max(factor, 1 - (f - z.end) / ramp);
    if (f < z.start && f > z.start - ramp) factor = Math.max(factor, 1 - (z.start - f) / ramp);
  }
  return factor;
}

/** Track geometry constants for the marathon circuit. */
export const TRACK = {
  centerZ: LOOP.centerZ,
  /** Single road width for the whole unified circuit. */
  trackWidth: 15,
  railGap: 0.7,
  railHeight: 1.0,
  railThickness: 0.16,
  shoulderWidth: 9.5,
  stopOpeningHalf: 7,
  stopBayDepth: 0,
  /** Arc fraction where the finish line sits (on the city straight). */
  finishU: 0.012,
  /** Arc fraction where the player and grid start. */
  startU: 0.006,
  /** Loop bounds (used by terrain / city placement). */
  halfX: LOOP.halfX,
  halfZ: LOOP.halfZ,
  cornerRadius: LOOP.radius,
  totalLength: ST.length,
};

TRACK.railOffset = TRACK.trackWidth * 0.5 + TRACK.railGap;
/** Hard clearance radius: no pole, tree, rock, marker or prop may sit inside this. */
TRACK.clearRadius = TRACK.railOffset + TRACK.railThickness * 0.5 + 1.0;

export function zoneAt(u, _totalLength) {
  const f = Math.max(0, Math.min(1, u));
  for (const z of ZONE_FRACTIONS) {
    if (f >= z.start && f < z.end) return z.name;
  }
  return 'city';
}

function buildControlPoints() {
  const L = ST.length;
  const count = Math.round(L / LOOP.spacing);
  const pts = [];
  for (let k = 0; k < count; k++) {
    const u = k / count;
    const s = (u * L + LOOP.originShift) % L;
    const p = loopPointAt(s);
    pts.push(new THREE.Vector3(p.x, elevationAt(u), p.z));
  }
  return pts;
}

export function createTrackCurve() {
  const curve = new THREE.CatmullRomCurve3(buildControlPoints(), true, 'centripetal', 0.5);
  curve.arcLengthDivisions = 4000;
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

function frameAt(curve, u, tangent) {
  const p = curve.getPointAt(u);
  curve.getTangentAt(u, tangent);
  return { x: p.x, y: p.y || 0, z: p.z, tx: tangent.x, tz: tangent.z, nx: -tangent.z, nz: tangent.x };
}

const KERB = {
  width: 0.6, height: 0.09,
  cornerThreshold: 0.003, pad: 6, stripe: 1.0,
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

/**
 * Sloped shoulder skirt: inner edge at road level, outer edge meets the carved
 * terrain shelf (roadY - zone clearance). This hides the shelf seam and gives
 * each zone its own verge colour. Uses the shared vertex-colour terrain material.
 */
function buildShoulderGeometry(curve, inner, outer, samples) {
  const count = Math.max(64, samples);
  const positions = new Float32Array(count * 2 * 3);
  const colors = new Float32Array(count * 2 * 3);
  const indices = [];
  const tangent = new THREE.Vector3();
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const u = i / count;
    const f = frameAt(curve, u, tangent);
    const clearance = clearanceAt(u);
    const ax = f.x + f.nx * inner;
    const az = f.z + f.nz * inner;
    const bx = f.x + f.nx * outer;
    const bz = f.z + f.nz * outer;
    const ay = (f.y || 0) + 0.012;
    const by = (f.y || 0) - clearance + 0.012;
    const a = i * 6;
    positions[a] = ax; positions[a + 1] = ay; positions[a + 2] = az;
    positions[a + 3] = bx; positions[a + 4] = by; positions[a + 5] = bz;
    color.setHex(ZONE_THEME[zoneNumberAt(u)].color);
    colors[a] = color.r; colors[a + 1] = color.g; colors[a + 2] = color.b;
    colors[a + 3] = color.r; colors[a + 4] = color.g; colors[a + 5] = color.b;
    const j = (i + 1) % count;
    const a0 = i * 2, b0 = i * 2 + 1, a1 = j * 2, b1 = j * 2 + 1;
    indices.push(a0, b0, b1, a0, b1, a1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/** Continuous guardrail wall around the whole lap — sealed, zero gaps. */
function buildRailGeometry(curve, total, offset, side, height, thickness, step = 1.1) {
  const segments = Math.max(8, Math.round(total / step));
  const positions = [];
  const indices = [];
  const tangent = new THREE.Vector3();
  const y0 = 0.04;
  for (let k = 0; k <= segments; k++) {
    const u = k / segments;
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
      const a = (k - 1) * 4, b = k * 4;
      indices.push(a, a + 1, b + 1, a, b + 1, b);
      indices.push(a + 2, b + 2, b + 3, a + 2, b + 3, a + 3);
      indices.push(a + 1, a + 3, b + 3, a + 1, b + 3, b + 1);
    }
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
  const group = new THREE.Group();
  group.name = 'guardrails';
  // Both sides sealed for the full lap: no openings, no cross-road pieces.
  group.add(new THREE.Mesh(buildRailGeometry(curve, total, offset, 1, TRACK.railHeight, TRACK.railThickness), materials.rail));
  group.add(new THREE.Mesh(buildRailGeometry(curve, total, offset, -1, TRACK.railHeight, TRACK.railThickness), materials.rail));
  const postPlacements = [];
  const tangent = new THREE.Vector3();
  const postSpacing = 3.2;
  const totalPosts = Math.round(total / postSpacing);
  for (let i = 0; i < totalPosts; i++) {
    const u = i / totalPosts;
    const f = frameAt(curve, u, tangent);
    for (const side of [-1, 1]) {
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
  const roadGeom = buildRibbonGeometry(curve, -half, half, 0.03, samples);
  const road = new THREE.Mesh(roadGeom, materials.road);
  road.receiveShadow = true;
  group.add(road);

  // Shoulder skirt both sides, sloped down to the carved terrain shelf.
  const outer = half + TRACK.shoulderWidth;
  const shoulderSamples = Math.max(120, Math.round(totalLength / 3));
  const shoulderMat = materials.terrain ?? materials.grassOuter;
  for (const [a, b] of [[-outer, -half], [half, outer]]) {
    const verge = new THREE.Mesh(buildShoulderGeometry(curve, a, b, shoulderSamples), shoulderMat);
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
    edgeLeft.push({ x: f.x + f.nx * inset, y: (f.y || 0) + 0.05, z: f.z + f.nz * inset, rotationY, scale: { x: 1, y: 1, z: 1.02 } });
    edgeRight.push({ x: f.x - f.nx * inset, y: (f.y || 0) + 0.05, z: f.z - f.nz * inset, rotationY, scale: { x: 1, y: 1, z: 1.02 } });
  }
  const edgeGeom = new THREE.BoxGeometry(0.14, 0.02, edgeStep);
  group.add(buildInstances(edgeGeom, materials.dash, edgeLeft, { name: 'edge-left' }));
  group.add(buildInstances(edgeGeom, materials.dash, edgeRight, { name: 'edge-right' }));
  const dashCount = Math.max(48, Math.round(totalLength / 8));
  const dashPlacements = [];
  for (let i = 0; i < dashCount; i++) {
    const u = i / dashCount;
    const f = frameAt(curve, u, tangent);
    dashPlacements.push({ x: f.x, y: (f.y || 0) + 0.055, z: f.z, rotationY: Math.atan2(f.tx, f.tz) });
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
    const placement = { x: finishP.x + finishN.x * d, y: (finishF.y || 0) + 0.065, z: finishP.z + finishN.z * d, rotationY };
    (i % 2 === 0 ? tilesA : tilesB).push(placement);
  }
  const tileGeom = new THREE.BoxGeometry(tileW, 0.03, 0.7);
  group.add(buildInstances(tileGeom, materials.finishLight, tilesA, { name: 'finish-light' }));
  group.add(buildInstances(tileGeom, materials.finishDark, tilesB, { name: 'finish-dark' }));

  // Start/finish gantry: two posts outside the rails plus an overhead beam.
  const postOffset = TRACK.railOffset + 1.3;
  const postH = 6.8;
  const postPositions = [];
  for (const side of [-1, 1]) {
    postPositions.push({
      x: finishP.x + finishN.x * side * postOffset,
      y: (finishF.y || 0) + postH * 0.5,
      z: finishP.z + finishN.z * side * postOffset,
      rotationY,
    });
  }
  group.add(buildInstances(new THREE.BoxGeometry(0.55, postH, 0.55), materials.finishLight, postPositions, { name: 'gate-posts', castShadow: true }));
  const beamPlacements = [];
  for (const side of [-1, 1]) {
    beamPlacements.push({
      x: finishP.x + finishN.x * side * (postOffset * 0.5),
      y: (finishF.y || 0) + postH + 0.25,
      z: finishP.z + finishN.z * side * (postOffset * 0.5),
      rotationY,
    });
  }
  const beamGeom = new THREE.BoxGeometry(postOffset + 0.6, 0.7, 0.75);
  group.add(buildInstances(beamGeom, materials.finishDark, beamPlacements, { name: 'gate-beam', castShadow: true }));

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

/** Invisible checkpoint points for timing/points along the single circuit. */
export function addCheckpointGates(scene, materials, spec) {
  const group = new THREE.Group();
  group.name = 'checkpoint-gates';
  const points = [];
  const tangent = new THREE.Vector3();
  for (const fraction of spec.fractions) {
    const f = frameAt(spec.curve, fraction, tangent);
    points.push({ x: f.x, y: f.y || 0, z: f.z, route: spec.name });
  }
  scene.add(group);
  return { group, points };
}

export function createRacingLine(curve, count = 160, roadWidth = TRACK.trackWidth) {
  const out = [];
  const tangent = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const u = i / count;
    const p = curve.getPointAt(u);
    curve.getTangentAt(u, tangent);
    const nx = -tangent.z, nz = tangent.x;
    const offset = Math.sin(u * Math.PI * 6) * roadWidth * 0.06;
    out.push(new THREE.Vector3(p.x + nx * offset, p.y || 0, p.z + nz * offset));
  }
  return out;
}

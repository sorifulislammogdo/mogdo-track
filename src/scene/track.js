import * as THREE from 'three';
import { buildInstances } from '../core/instancing.js';
import { STOP_FRACTIONS } from '../core/routeController.js';

/**
 * Large city-corridor circuit.
 *
 * The old track was a 46 x 32 m rounded rectangle with 9 m corner radii: a narrow
 * box with 90-degree-style corners that a bus could not take without scraping the
 * inner rail. The shape below is roughly 200 x 170 m with four long sweeping bends
 * (radii of ~25-35 m) and only two very shallow curves on the straights. The road
 * is 15 m wide so a bus can enter wide, hit the apex early and exit without clipping.
 */
export const TRACK = {
  centerZ: 10,
  trackWidth: 15,
  /** Gap from the tarmac edge to the centre of the guardrail. */
  railGap: 0.9,
  railHeight: 0.95,
  railThickness: 0.16,
  /** Verge between the tarmac edge and the city tiles. */
  shoulderWidth: 8.5,
  /** Half-width (metres along the track) of the opening at each bus stop. */
  stopOpeningHalf: 7,
  /** Extra corridor depth allowed inside a stop opening (the bus lay-by). */
  stopBayDepth: 3.6,
};

TRACK.railOffset = TRACK.trackWidth * 0.5 + TRACK.railGap;

/** Control points (x, z), counter-clockwise, straight-ish bottom first. */
const CONTROL_POINTS = [
  [-88, -58], [-70, -70], [-45, -76], [-15, -73], [15, -76], [45, -79], [72, -70],
  [92, -52], [102, -26], [103, 4], [99, 32], [88, 60], [68, 80], [40, 92],
  [8, 95], [-24, 92], [-54, 88], [-80, 78], [-98, 56], [-105, 28],
  [-104, -2], [-99, -30], [-94, -48],
];

export function createTrackCurve() {
  const points = CONTROL_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const curve = new THREE.CatmullRomCurve3(points, true, 'centripetal', 0.5);
  // Arc-length tables are used by every getPointAt() call below; build them once.
  curve.arcLengthDivisions = 600;
  curve.updateArcLengths();
  return curve;
}

/** True centre line — used for lap progress and the guardrail corridor. */
export function sampleCenterline(curve, count = 256) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const p = curve.getPointAt(i / count);
    out.push(new THREE.Vector3(p.x, p.y || 0, p.z));
  }
  return out;
}

/**
 * Elevated hill / mountain branch road.
 *
 * It leaves the main loop on the east side (junction A), climbs around the hill
 * east of the city, and rejoins the loop further north (junction B). Both ends sit
 * exactly on the main centre line at y = 0, so driving on or off the branch is
 * seamless. The main 639 m loop and its six bus stops stay intact.
 */
/**
 * Open avenue gates in the main loop guardrails.
 *
 * Each gate is an arc-length window (fraction u, half-width in metres) opened on BOTH
 * sides of the loop, so the player can leave the circuit and explore the city sectors
 * through the four-lane avenues. Inside the gate the corridor containment adds
 * `depth` metres, so the rail never pushes an exiting car back.
 */
export const AVENUE_GATES = [
  { u: 0.16, half: 12, depth: 600 },
  { u: 0.31, half: 12, depth: 600 },
  { u: 0.66, half: 12, depth: 600 },
  { u: 0.82, half: 12, depth: 600 },
];

export const HILL = {
  width: 9,
  railGap: 0.7,
  railHeight: 1.0,
  railThickness: 0.16,
  junctionA: 0.40,
  junctionB: 0.53,
  junctionHalf: 9,
  centerX: 166,
  centerZ: 42,
};

/**
 * Outward mountain loop on the south side of the city.
 *
 * It leaves the bottom straight (junction A), swings out past the city edge into the
 * open hills with a wide U-shaped climb (up to ~16 m) and a mountain pass, then rejoins
 * the bottom straight further east (junction B). Like the hill branch it is an open
 * path with its own guardrails, pillars and checkpoints.
 */
export const OUTER = {
  width: 10,
  railGap: 0.7,
  railHeight: 0.95,
  railThickness: 0.16,
  junctionA: 0.07,
  junctionB: 0.20,
  junctionHalf: 9,
};

export function createOuterRoadSpec(mainCurve) {
  const a = mainCurve.getPointAt(OUTER.junctionA);
  const b = mainCurve.getPointAt(OUTER.junctionB);
  const points = [
    new THREE.Vector3(a.x, 0, a.z),
    new THREE.Vector3(a.x - 12, 3, a.z - 34),
    new THREE.Vector3(-72, 8, -128),
    new THREE.Vector3(-70, 12, -176),
    new THREE.Vector3(-48, 15, -214),
    new THREE.Vector3(-8, 16, -234),
    new THREE.Vector3(38, 14, -228),
    new THREE.Vector3(68, 10, -200),
    new THREE.Vector3(80, 6, -158),
    new THREE.Vector3(76, 2.5, -112),
    new THREE.Vector3(b.x + 10, 1, b.z - 20),
    new THREE.Vector3(b.x, 0, b.z),
  ];
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.5);
  curve.arcLengthDivisions = 300;
  curve.updateArcLengths();
  return { curve, a, b };
}

export function sampleOpenCenterline(curve, count = 130) {
  const out = [];
  for (let i = 0; i <= count; i++) {
    const p = curve.getPointAt(i / count);
    out.push(new THREE.Vector3(p.x, p.y || 0, p.z));
  }
  return out;
}

export function createHillRoadSpec(mainCurve) {
  const pointAt = (u) => mainCurve.getPointAt(u);
  const a = pointAt(HILL.junctionA);
  const b = pointAt(HILL.junctionB);
  const points = [
    new THREE.Vector3(a.x, 0, a.z),
    new THREE.Vector3(a.x + 22, 3.5, a.z - 6),
    new THREE.Vector3(138, 9, 12),
    new THREE.Vector3(170, 14, 26),
    new THREE.Vector3(182, 15.5, 48),
    new THREE.Vector3(168, 13.5, 70),
    new THREE.Vector3(140, 9, 82),
    new THREE.Vector3(106, 4.5, 82),
    new THREE.Vector3(b.x, 0, b.z),
  ];
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.5);
  curve.arcLengthDivisions = 240;
  curve.updateArcLengths();
  return { curve, a, b };
}

export function sampleHillCenterline(curve, count = 120) {
  return sampleOpenCenterline(curve, count);
}

/** Gentle weaving racing line for AI and minimap, separate from the centre line. */
export function buildRacingLine(curve, count = 160, roadWidth = TRACK.trackWidth) {
  const out = [];
  const tangent = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const u = i / count;
    const p = curve.getPointAt(u);
    curve.getTangentAt(u, tangent);
    const nx = -tangent.z;
    const nz = tangent.x;
    const offset = Math.sin(u * Math.PI * 4) * roadWidth * 0.06;
    out.push(new THREE.Vector3(p.x + nx * offset, 0, p.z + nz * offset));
  }
  return out;
}

/** Right-hand normal (-tz, tx) and position at arc fraction u. */
function frameAt(curve, u, tangent) {
  const p = curve.getPointAt(u);
  curve.getTangentAt(u, tangent);
  return { x: p.x, y: p.y || 0, z: p.z, tx: tangent.x, tz: tangent.z, nx: -tangent.z, nz: tangent.x };
}

/**
 * A flat ribbon that follows the curve between two lateral offsets.
 * Two vertices per station, closed loop, upward normals. Used for the tarmac and
 * the verge, so the road can follow any smooth loop instead of a fixed box shape.
 */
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
    normals[a + 1] = 1;
    normals[a + 4] = 1;

    const j = (i + 1) % count;
    const a0 = i * 2;
    const b0 = i * 2 + 1;
    const a1 = j * 2;
    const b1 = j * 2 + 1;
    indices.push(a0, b0, b1, a0, b1, a1);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

const KERB = {
  width: 0.6,
  height: 0.09,
  /** Turn rate (rad per metre) above which a sample counts as "in a corner". */
  cornerThreshold: 0.012,
  /** Samples of lead-in / run-out added around each detected corner. */
  pad: 8,
  /** Target stripe length; the real length is rounded so the blocks tile exactly. */
  stripe: 1.0,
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
    nodes[i] = { x: f.x, z: f.z, nx: f.nx, nz: f.nz, rotationY: headings[i] };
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
  const kerbRed = [];
  const kerbWhite = [];

  for (let i = 0; i < samples; i++) {
    if (!mask[i]) continue;
    const node = nodes[i];
    for (const side of [-1, 1]) {
      const lengthScale = Math.max(0.2, 1 + side * curvature[i] * offset);
      const placement = {
        x: node.x + node.nx * side * offset,
        y: KERB.height * 0.5,
        z: node.z + node.nz * side * offset,
        rotationY: node.rotationY + (side > 0 ? Math.PI : 0),
        scale: { x: 1, y: 1, z: lengthScale },
      };
      (i % 2 === 0 ? kerbRed : kerbWhite).push(placement);
    }
  }

  return { kerbRed, kerbWhite, kerbLength: step };
}

/** Lowers the outer (+X) top edge of the kerb box so it ramps away from the track. */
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

export function addTrackMesh(scene, curve, materials, options = {}) {
  const { isCity = false } = options;
  const roadWidth = TRACK.trackWidth;
  const half = roadWidth * 0.5;
  const totalLength = curve.getLength();
  const group = new THREE.Group();
  group.name = 'track';

  // ── Tarmac ribbon
  const samples = Math.max(128, Math.round(totalLength / 1.6));
  const roadGeom = buildRibbonGeometry(curve, -half, half, 0.02, samples);
  const road = new THREE.Mesh(roadGeom, materials.road);
  road.receiveShadow = true;
  group.add(road);

  // ── Verge on both sides, filling the gap out to the city tiles
  const shoulder = TRACK.shoulderWidth;
  const shoulderMat = isCity ? materials.cityGround : materials.grassInfield;
  for (const [a, b] of [[-half - shoulder, -half], [half, half + shoulder]]) {
    const verge = new THREE.Mesh(
      buildRibbonGeometry(curve, a, b, 0.012, Math.max(96, Math.round(totalLength / 3))),
      shoulderMat
    );
    verge.receiveShadow = true;
    group.add(verge);
  }

  // ── Lane markings: solid edge lines, dashed centre line
  const tangent = new THREE.Vector3();
  const edgeCount = Math.max(64, Math.round(totalLength / 2.6));
  const edgeStep = totalLength / edgeCount;
  const edgeLeft = [];
  const edgeRight = [];
  for (let i = 0; i < edgeCount; i++) {
    const f = frameAt(curve, i / edgeCount, tangent);
    const rotationY = Math.atan2(f.tx, f.tz);
    const inset = half - 0.45;
    edgeLeft.push({
      x: f.x + f.nx * inset, y: 0.045, z: f.z + f.nz * inset,
      rotationY, scale: { x: 1, y: 1, z: 1.02 },
    });
    edgeRight.push({
      x: f.x - f.nx * inset, y: 0.045, z: f.z - f.nz * inset,
      rotationY, scale: { x: 1, y: 1, z: 1.02 },
    });
  }
  const edgeGeom = new THREE.BoxGeometry(0.14, 0.02, edgeStep);
  group.add(buildInstances(edgeGeom, materials.dash, edgeLeft, { name: 'edge-left' }));
  group.add(buildInstances(edgeGeom, materials.dash, edgeRight, { name: 'edge-right' }));

  const dashCount = Math.max(32, Math.round(totalLength / 8));
  const dashPlacements = [];
  for (let i = 0; i < dashCount; i++) {
    const u = i / dashCount;
    const f = frameAt(curve, u, tangent);
    dashPlacements.push({
      x: f.x, y: 0.05, z: f.z, rotationY: Math.atan2(f.tx, f.tz),
    });
  }
  group.add(buildInstances(
    new THREE.BoxGeometry(0.2, 0.02, 3.0),
    materials.dash,
    dashPlacements,
    { name: 'dashes' }
  ));

  // ── Kerbs: only in the bends, tiled edge-to-edge
  const { kerbRed, kerbWhite, kerbLength } = buildKerbPlacements(curve, roadWidth);
  const kerbGeom = new THREE.BoxGeometry(KERB.width, KERB.height, kerbLength);
  bevelKerbGeometry(kerbGeom);
  group.add(buildInstances(kerbGeom, materials.kerbRed, kerbRed, { name: 'kerb-red' }));
  group.add(buildInstances(kerbGeom, materials.kerbWhite, kerbWhite, { name: 'kerb-white' }));

  // ── Start / finish chequer
  const finishU = 0.02;
  const finishF = frameAt(curve, finishU, tangent);
  const finishT = new THREE.Vector3(finishF.tx, 0, finishF.tz).normalize();
  const finishN = new THREE.Vector3(finishF.nx, 0, finishF.nz).normalize();
  const finishP = new THREE.Vector3(finishF.x, 0, finishF.z);
  const tiles = 12;
  const tileW = roadWidth / tiles;
  const rotationY = Math.atan2(finishT.x, finishT.z);
  const tilesA = [];
  const tilesB = [];
  for (let i = 0; i < tiles; i++) {
    const d = -half + tileW * (i + 0.5);
    const placement = {
      x: finishP.x + finishN.x * d,
      y: 0.055,
      z: finishP.z + finishN.z * d,
      rotationY,
    };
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
    },
  };
}

/** Inverts a list of openings (in metres, may wrap) into drivable rail spans. */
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

/**
 * One continuous wall ribbon at a lateral offset. Unlike the old row of 1.4 m
 * boxes (spaced ~1.7 m apart, so every rail had holes), this extrudes a seamless
 * wall along the curve. `openings` are arc-length gaps where no wall is built.
 */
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
      const nx = f.nx * side;
      const nz = f.nz * side;
      const inner = offset - thickness * 0.5;
      const outer = offset + thickness * 0.5;
      const ix = f.x + nx * inner;
      const iz = f.z + nz * inner;
      const ox = f.x + nx * outer;
      const oz = f.z + nz * outer;
      const baseY = (f.y || 0) + y0;
      const topY = (f.y || 0) + height;
      // 0 inner-bottom, 1 inner-top, 2 outer-bottom, 3 outer-top
      positions.push(ix, baseY, iz, ix, topY, iz, ox, baseY, oz, ox, topY, oz);
      if (k > 0) {
        const a = vertexBase + (k - 1) * 4;
        const b = vertexBase + k * 4;
        // inner face
        indices.push(a, a + 1, b + 1, a, b + 1, b);
        // outer face
        indices.push(a + 2, b + 2, b + 3, a + 2, b + 3, a + 3);
        // top face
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

/**
 * Continuous guardrails on both sides of the circuit.
 *
 * The right-hand rail (the stop side) has a clean opening at every bus stop so the
 * bus can pull in; the left rail runs without a break. Posts are placed only along
 * spans that actually have rail.
 */
export function addGuardrails(scene, curve, roadWidth, materials, extraOpenings = []) {
  const total = curve.getLength();
  const offset = roadWidth * 0.5 + TRACK.railGap;
  const rightOpenings = STOP_FRACTIONS.map((u) => {
    const centre = u * total;
    return { start: centre - TRACK.stopOpeningHalf, end: centre + TRACK.stopOpeningHalf };
  });
  // Openings where the hill branch leaves and rejoins the loop.
  const openingFor = (side) => [
    ...(side === 1 ? rightOpenings : []),
    ...extraOpenings.filter((gap) => gap.side === side).map((gap) => ({ start: gap.start, end: gap.end })),
  ];
  const leftOpenings = openingFor(-1);
  const sideOpenings = { 1: openingFor(1), [-1]: leftOpenings };

  const group = new THREE.Group();
  group.name = 'guardrails';
  group.add(new THREE.Mesh(
    buildRailGeometry(curve, total, offset, 1, TRACK.railHeight, TRACK.railThickness, sideOpenings[1]),
    materials.rail
  ));
  group.add(new THREE.Mesh(
    buildRailGeometry(curve, total, offset, -1, TRACK.railHeight, TRACK.railThickness, leftOpenings),
    materials.rail
  ));

  // Posts: every ~3.2 m, skipped inside openings on that side.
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
      if (inOpening(sideOpenings[side], pointS)) continue;
      postPlacements.push({
        x: f.x + f.nx * side * offset,
        y: 0.5,
        z: f.z + f.nz * side * offset,
        rotationY: Math.atan2(f.tx, f.tz),
      });
    }
  }
  group.add(buildInstances(
    new THREE.BoxGeometry(0.14, 0.96, 0.14),
    materials.post,
    postPlacements,
    { name: 'posts' }
  ));

  scene.add(group);
  return group;
}

/**
 * Shared builder for the elevated branch roads (the hill branch and the outer
 * mountain loop): climbing road ribbon, edge lines, guardrails on both sides,
 * support pillars and hill mounds. Returns the drivable waypoints (with height) so
 * the collision, checkpoint, coin and lap code can treat each branch as a real path.
 */
function addElevatedRoad(scene, mainCurve, materials, lowEnd, specFn, config, opts) {
  const { curve, a, b } = specFn(mainCurve);
  const total = curve.getLength();
  const half = config.width * 0.5;
  const name = opts.name;
  const group = new THREE.Group();
  group.name = name;

  const samples = lowEnd ? 150 : 240;
  const road = new THREE.Mesh(buildRibbonGeometry(curve, -half, half, 0.02, samples), materials.road);
  road.receiveShadow = true;
  group.add(road);

  // Edge lines along the mountain road.
  const tangent = new THREE.Vector3();
  const edgeCount = Math.max(36, Math.round(total / 3.4));
  const edgeStep = total / edgeCount;
  const edgeLeft = [];
  const edgeRight = [];
  for (let i = 0; i < edgeCount; i++) {
    const u = i / edgeCount;
    const f = frameAt(curve, u, tangent);
    const rotationY = Math.atan2(f.tx, f.tz);
    const rotationX = -Math.atan2(curve.getTangentAt(u, tangent).y || 0, 1);
    const inset = half - 0.38;
    for (const [sign, list] of [[1, edgeLeft], [-1, edgeRight]]) {
      list.push({
        x: f.x + f.nx * sign * inset,
        y: f.y + 0.05,
        z: f.z + f.nz * sign * inset,
        rotationY,
        rotationX,
        scale: { x: 1, y: 1, z: 1.02 },
      });
    }
  }
  const edgeGeom = new THREE.BoxGeometry(0.13, 0.02, edgeStep);
  group.add(buildInstances(edgeGeom, materials.dash, edgeLeft, { name: `${name}-edge-left` }));
  group.add(buildInstances(edgeGeom, materials.dash, edgeRight, { name: `${name}-edge-right` }));

  // Continuous guardrails on both sides, following the climb.
  const railOffset = half + config.railGap;
  for (const side of [-1, 1]) {
    const geom = buildRailGeometry(curve, total, railOffset, side, config.railHeight, config.railThickness, [], 1.2);
    group.add(new THREE.Mesh(geom, materials.rail));
  }
  const postPlacements = [];
  const postSpacing = 4.2;
  const totalPosts = Math.max(2, Math.round(total / postSpacing));
  for (let i = 0; i < totalPosts; i++) {
    const f = frameAt(curve, i / totalPosts, tangent);
    for (const side of [-1, 1]) {
      postPlacements.push({
        x: f.x + f.nx * side * railOffset,
        y: f.y + 0.5,
        z: f.z + f.nz * side * railOffset,
        rotationY: Math.atan2(f.tx, f.tz),
      });
    }
  }
  group.add(buildInstances(
    new THREE.BoxGeometry(0.14, 1.0, 0.14),
    materials.post,
    postPlacements,
    { name: `${name}-posts` }
  ));

  // Support pillars wherever the road is more than 1 m above the ground.
  const pillarPlacements = [];
  const pillarCount = Math.max(6, Math.round(total / 13));
  for (let i = 0; i < pillarCount; i++) {
    const f = frameAt(curve, i / pillarCount, tangent);
    if (f.y < 1.2) continue;
    for (const side of [-1, 1]) {
      const h = f.y;
      pillarPlacements.push({
        x: f.x + f.nx * side * (railOffset - 0.3),
        y: h * 0.5,
        z: f.z + f.nz * side * (railOffset - 0.3),
        scale: { x: 0.5, y: h, z: 0.5 },
      });
    }
  }
  if (pillarPlacements.length) {
    group.add(buildInstances(
      new THREE.BoxGeometry(1, 1, 1),
      materials.post,
      pillarPlacements,
      { name: `${name}-pillars`, castShadow: false }
    ));
  }

  // Hill mounds under the climbing road.
  const moundGeom = new THREE.SphereGeometry(1, 20, 12);
  for (const mound of opts.mounds ?? []) {
    const hill = new THREE.Mesh(moundGeom, materials.hill);
    hill.position.set(mound.x, mound.y, mound.z);
    hill.scale.set(mound.sx, mound.sy, mound.sz);
    hill.receiveShadow = true;
    group.add(hill);
  }

  scene.add(group);

  const waypoints = sampleOpenCenterline(curve, lowEnd ? 90 : 130);
  const corridor = half + config.railGap - config.railThickness * 0.5 - 0.04;
  return {
    group,
    curve,
    waypoints,
    corridor,
    junctions: [a, b],
    totalLength: total,
    railOffset,
  };
}

export function addHillRoad(scene, mainCurve, materials, lowEnd = false) {
  return addElevatedRoad(scene, mainCurve, materials, lowEnd, createHillRoadSpec, HILL, {
    name: 'hill-road',
    mounds: [{ x: HILL.centerX, y: -1.5, z: HILL.centerZ, sx: 52, sy: 15, sz: 50 }],
  });
}

export function addOuterRoad(scene, mainCurve, materials, lowEnd = false) {
  return addElevatedRoad(scene, mainCurve, materials, lowEnd, createOuterRoadSpec, OUTER, {
    name: 'outer-road',
    mounds: [
      { x: -70, y: -2, z: -190, sx: 70, sy: 17, sz: 62 },
      { x: 30, y: -2.5, z: -232, sx: 78, sy: 18, sz: 52 },
      { x: 96, y: -1.5, z: -168, sx: 44, sy: 12, sz: 56 },
    ],
  });
}

/**
 * Checkpoint gates on the branch roads: two posts and an emissive cross-beam at each
 * fraction. Returns the gate positions for `createCheckpointTracker`.
 */
export function addCheckpointGates(scene, materials, specs) {
  const group = new THREE.Group();
  group.name = 'checkpoint-gates';
  const posts = [];
  const beams = [];
  const points = [];
  const tangent = new THREE.Vector3();

  for (const spec of specs) {
    const th = spec.width;
    for (const fraction of spec.fractions) {
      const frame = frameAt(spec.curve, fraction, tangent);
      const half = th * 0.5 + 0.55;
      const rotY = Math.atan2(frame.tx, frame.tz);
      for (const side of [-1, 1]) {
        posts.push({
          x: frame.x + frame.nx * side * half,
          y: frame.y + 2.2,
          z: frame.z + frame.nz * side * half,
          rotationY: rotY,
        });
      }
      beams.push({
        x: frame.x,
        y: frame.y + 4.4,
        z: frame.z,
        rotationY: rotY,
        scale: { x: th + 1.1, y: 1, z: 1 },
      });
      points.push({ x: frame.x, y: frame.y, z: frame.z, route: spec.name });
    }
  }

  if (posts.length) {
    group.add(buildInstances(
      new THREE.BoxGeometry(0.34, 4.4, 0.34),
      materials.post,
      posts,
      { name: 'checkpoint-posts' }
    ));
    group.add(buildInstances(
      new THREE.BoxGeometry(1, 0.36, 0.36),
      materials.marker,
      beams,
      { name: 'checkpoint-beams' }
    ));
  }
  scene.add(group);
  return { group, points };
}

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
    out.push(new THREE.Vector3(p.x, 0, p.z));
  }
  return out;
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
  return { x: p.x, z: p.z, tx: tangent.x, tz: tangent.z, nx: -tangent.z, nz: tangent.x };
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
    const a = i * 6;
    positions[a] = ax; positions[a + 1] = y; positions[a + 2] = az;
    positions[a + 3] = bx; positions[a + 4] = y; positions[a + 5] = bz;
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
      const cx = f.x + nx * offset;
      const cz = f.z + nz * offset;
      const inner = offset - thickness * 0.5;
      const outer = offset + thickness * 0.5;
      const ix = f.x + nx * inner;
      const iz = f.z + nz * inner;
      const ox = f.x + nx * outer;
      const oz = f.z + nz * outer;
      // 0 inner-bottom, 1 inner-top, 2 outer-bottom, 3 outer-top
      positions.push(ix, y0, iz, ix, height, iz, ox, y0, oz, ox, height, oz);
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
export function addGuardrails(scene, curve, roadWidth, materials) {
  const total = curve.getLength();
  const offset = roadWidth * 0.5 + TRACK.railGap;
  const rightOpenings = STOP_FRACTIONS.map((u) => {
    const centre = u * total;
    return { start: centre - TRACK.stopOpeningHalf, end: centre + TRACK.stopOpeningHalf };
  });

  const group = new THREE.Group();
  group.name = 'guardrails';
  group.add(new THREE.Mesh(
    buildRailGeometry(curve, total, offset, 1, TRACK.railHeight, TRACK.railThickness, rightOpenings),
    materials.rail
  ));
  group.add(new THREE.Mesh(
    buildRailGeometry(curve, total, offset, -1, TRACK.railHeight, TRACK.railThickness, []),
    materials.rail
  ));

  // Posts: every ~3.2 m, skipped inside stop openings.
  const postPlacements = [];
  const tangent = new THREE.Vector3();
  const postSpacing = 3.2;
  const totalPosts = Math.round(total / postSpacing);
  const inOpening = (s) => rightOpenings.some((gap) => {
    const a = ((gap.start % total) + total) % total;
    const b = ((gap.end % total) + total) % total;
    return a < b ? (s >= a && s <= b) : (s >= a || s <= b);
  });
  for (let i = 0; i < totalPosts; i++) {
    const s = (i / totalPosts) * total;
    const u = s / total;
    const f = frameAt(curve, u, tangent);
    for (const side of [-1, 1]) {
      const pointS = side === 1 ? ((s % total) + total) % total : s;
      if (side === 1 && inOpening(pointS)) continue;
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

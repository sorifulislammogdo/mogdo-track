import * as THREE from 'three';
import { TRACK, clearanceAt, zoneNumberAt, cityFactorAt } from './track.js';

/**
 * Terrain built FROM the road.
 *
 * Every terrain vertex asks the circuit for its nearest road point and uses one
 * shared height profile:
 *   - road corridor:        terrain is not drawn (the road ribbon covers it)
 *   - shoulder skirt:       terrain sits at roadY - zoneClearance (carved shelf)
 *   - shelf (to ~26 m):     flat shelf, clearly below the road deck
 *   - blend (26 → ~66 m):   smooth slope up/down to the natural landscape
 *   - outside:              natural mountain / dune / river-basin heights
 *
 * This guarantees the mountain road deck is always ABOVE the terrain under and
 * beside it (roadY >= terrainY + clearance), so nothing pokes through the asphalt
 * and cars never drop into a hill or teleport below.
 */

/** Flat terrain height under the city grid (just below the city tile base). */
const CITY_GROUND_Y = -0.05;

const smooth = (t) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};
const gauss = (x, z, cx, cz, sx, sz, h) => {
  const dx = (x - cx) / sx;
  const dz = (z - cz) / sz;
  return h * Math.exp(-0.5 * (dx * dx + dz * dz));
};

/** Signed distance to the rounded-rectangle loop (negative inside). */
function loopSignedDistance(x, z) {
  const R = TRACK.cornerRadius;
  const ax = Math.abs(x) - (TRACK.halfX - R);
  const az = Math.abs(z - TRACK.centerZ) - (TRACK.halfZ - R);
  const ox = Math.max(ax, 0);
  const oz = Math.max(az, 0);
  return Math.hypot(ox, oz) + Math.min(Math.max(ax, az), 0) - R;
}

/** Natural landscape height without the road cut. */
function naturalHeight(x, z) {
  // Mountain mass outside the north and east sides of the loop.
  const outside = smooth((loopSignedDistance(x, z) + 90) / 90);
  let h = 0;
  h += gauss(x, z, 380, 620, 280, 180, 105);
  h += gauss(x, z, 840, 40, 200, 280, 90);
  h += gauss(x, z, 780, 380, 240, 240, 70);
  h += gauss(x, z, 60, 700, 160, 160, 28);
  // A little ridge noise so the mountain silhouette is not perfectly smooth.
  h += outside * (3.2 * Math.sin(x * 0.011 + 1.3) * Math.sin(z * 0.013 - 0.4) + 2.0 * Math.sin(x * 0.027 - z * 0.019));
  h *= outside;

  // Desert dunes on the south-west side.
  const desertMask = smooth((-x - 330) / 160) * smooth((330 - z) / 160);
  const dunes = 3.5 + 2.0 * Math.sin(x * 0.021 + z * 0.013) + 1.3 * Math.sin(x * 0.043 - z * 0.031);
  h += desertMask * (0.3 + 0.7 * outside) * dunes;

  // River / sea basin outside the north-west stretch (below the water plane).
  const riverMask = smooth((z - 480) / 120) * smooth((120 - x) / 300);
  h -= riverMask * 9.5;
  return h;
}

/**
 * Builds the terrain field + meshes.
 * @returns {{heightAt:(x:number,z:number)=>number, nearest:(x:number,z:number)=>{distance:number,u:number,y:number}, mesh:THREE.Mesh, water:THREE.Mesh}}
 */
export function addMarathonTerrain(scene, curve, materials, lowEnd = false) {
  const total = curve.getLength();
  const sampleCount = 512;
  const sx = new Float64Array(sampleCount);
  const sy = new Float64Array(sampleCount);
  const sz = new Float64Array(sampleCount);
  const su = new Float64Array(sampleCount);
  const samplePoint = new THREE.Vector3();
  for (let i = 0; i < sampleCount; i++) {
    const u = i / sampleCount;
    curve.getPointAt(u, samplePoint);
    sx[i] = samplePoint.x;
    sy[i] = samplePoint.y || 0;
    sz[i] = samplePoint.z;
    su[i] = u;
  }

  const HALF = TRACK.trackWidth * 0.5;
  const SHOULDER_END = HALF + TRACK.shoulderWidth;
  const SHELF_END = SHOULDER_END + 9;
  const BLEND = lowEnd ? 52 : 40;

  function nearest(x, z) {
    let best = Infinity;
    let bestI = 0;
    for (let i = 0; i < sampleCount; i++) {
      const dx = x - sx[i];
      const dz = z - sz[i];
      const d2 = dx * dx + dz * dz;
      if (d2 < best) { best = d2; bestI = i; }
    }
    return { distance: Math.sqrt(best), u: su[bestI], y: sy[bestI] };
  }

  /**
   * Terrain height at (x,z). Under the road ribbon and the shoulder skirt the terrain
   * is the carved shelf (roadY - clearance), so it never touches or z-fights the road.
   */
  function field(x, z) {
    const near = nearest(x, z);
    const d = near.distance;
    const ry = near.y;
    const clearance = clearanceAt(near.u);
    const zone = zoneNumberAt(near.u);
    const shelf = ry - clearance + 0.004;
    if (d <= SHELF_END) return { y: shelf, zone, near };
    // The City side stays flat (city tiles sit at y≈0); other zones use the natural
    // landscape. The transition is blended so there is no seam at the zone border.
    const city = cityFactorAt(near.u);
    let nat = naturalHeight(x, z);
    if (city > 0) nat = nat + (CITY_GROUND_Y - nat) * city;
    if (d >= SHELF_END + BLEND) return { y: nat, zone, near };
    const t = smooth((d - SHELF_END) / BLEND);
    return { y: shelf + t * (nat - shelf), zone, near };
  }

  /** Terrain height (carved shelf / natural ground) at (x,z). */
  function heightAt(x, z) {
    return field(x, z).y;
  }

  /**
   * Visible surface height at (x,z): road deck, sloped shoulder skirt, or terrain.
   * Used to stand props (street lights, markers) on the real surface.
   */
  function surfaceAt(x, z) {
    const near = nearest(x, z);
    const d = near.distance;
    const ry = near.y;
    const clearance = clearanceAt(near.u);
    if (d <= HALF) return ry + 0.03;
    if (d <= SHOULDER_END) {
      const t = (d - HALF) / TRACK.shoulderWidth;
      return ry + 0.012 - t * clearance;
    }
    return field(x, z).y;
  }

  // ── Terrain mesh with vertex colours
  const step = lowEnd ? 26 : 12.5;
  const minX = -980, maxX = 980, minZ = -700, maxZ = 820;
  const cols = Math.round((maxX - minX) / step);
  const rows = Math.round((maxZ - minZ) / step);
  const vertCount = (cols + 1) * (rows + 1);
  const positions = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 3);
  const indices = new Uint32Array(cols * rows * 6);
  const color = new THREE.Color();
  const rock = new THREE.Color(0x7d7a72);
  const duneLight = new THREE.Color(0xdcbf85);

  function vertexColor(zone, h, x, z, out) {
    if (zone === 2) {
      const t = Math.min(1, Math.max(0, (h - 30) / 34));
      out.setHex(0x4f6d3a).lerp(rock, t);
    } else if (zone === 3) {
      if (h < 0.9) out.setHex(0xb7a87f);
      else out.setHex(0x4c6c3b);
    } else if (zone === 4) {
      const v = 0.5 + 0.5 * Math.sin(x * 0.11 + z * 0.07);
      out.setHex(0xc9a968).lerp(duneLight, v * 0.35);
    } else {
      out.setHex(0x4c544e);
    }
  }

  let p = 0;
  for (let r = 0; r <= rows; r++) {
    const z = minZ + (r / rows) * (maxZ - minZ);
    for (let c = 0; c <= cols; c++) {
      const x = minX + (c / cols) * (maxX - minX);
      const sample = field(x, z);
      positions[p] = x;
      positions[p + 1] = sample.y;
      positions[p + 2] = z;
      vertexColor(sample.zone, sample.y, x, z, color);
      colors[p] = color.r;
      colors[p + 1] = color.g;
      colors[p + 2] = color.b;
      p += 3;
    }
  }
  let ii = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      const b = a + 1;
      const d = a + (cols + 1);
      const e = d + 1;
      indices[ii++] = a; indices[ii++] = d; indices[ii++] = b;
      indices[ii++] = b; indices[ii++] = d; indices[ii++] = e;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  const mesh = new THREE.Mesh(geometry, materials.terrain ?? materials.grassOuter);
  mesh.name = 'terrain';
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  scene.add(mesh);

  // Water plane: only visible where the basin drops below it.
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(2600, 2400, 1, 1),
    materials.water ?? materials.grassOuter
  );
  water.name = 'water';
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -0.65, 50);
  water.receiveShadow = false;
  water.matrixAutoUpdate = false;
  water.updateMatrix();
  scene.add(water);

  return { heightAt, surfaceAt, nearest, field, mesh, water, total };
}

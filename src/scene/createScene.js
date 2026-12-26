import * as THREE from 'three';
import Vehicle from '../Vehicle.js';
import { createTrackPath } from '../core/trackPath.js';
import { buildInstances } from '../core/instancing.js';
import {
  carConfigOverride,
  findPlayableCar,
  RIVAL_CARS,
} from '../config/carCatalog.js';
import { addBackgroundTrees, addGroundAndTerrain } from './environment.js';
import { addCity } from './city.js';
import { FREEROAM_LAYOUT, TILE } from '../config/cityCatalog.js';
import { addStreetLights, createPointLightPool } from './lights.js';
import { addTrackObstacles } from './obstacles.js';
import { createSceneMaterials } from './materials.js';
import {
  addGuardrails,
  addTrackMesh,
  buildRacingLine,
  createTrackCurve,
  sampleCenterline,
} from './track.js';
import { addWeatherEffects } from './weather.js';
import { disposeObject3D } from '../core/disposal.js';

export const LIGHTING_PRESETS = ['day', 'evening', 'night', 'loadshedding'];

/**
 * Four lighting presets per scenario: day, evening, night and load-shedding.
 * Load-shedding is a night with no street lamps, so only the vehicle headlights cut
 * through the dark. Every preset is plain colour/intensity data — no new shaders.
 */
const CITY_PRESETS = {
  day: {
    background: 0xb8cfe6, fogColor: 0xc3d4e6, fogNear: 70, fogFar: 360,
    hemiSky: 0xd2e2f7, hemiGround: 0x7c7f74, hemiIntensity: 0.95,
    sunColor: 0xfff2d4, sunIntensity: 1.45, sunPos: [22, 30, 16],
    ambientColor: 0xbac9da, ambientIntensity: 0.6, exposure: 0.95,
    streetLights: false, materialMode: 'day', weatherDark: false,
  },
  evening: {
    background: 0xe39a63, fogColor: 0xd98f6b, fogNear: 55, fogFar: 280,
    hemiSky: 0xffc79a, hemiGround: 0x4a3d3a, hemiIntensity: 0.62,
    sunColor: 0xff9b52, sunIntensity: 1.05, sunPos: [40, 13, 26],
    ambientColor: 0x6a5560, ambientIntensity: 0.45, exposure: 1.02,
    streetLights: true, materialMode: 'evening', weatherDark: true,
  },
  // A city at night is never as dark as open country: windows, shop fronts and sky
  // glow lift the ambient floor, and without that the buildings read as black cutouts.
  night: {
    background: 0x1b2238, fogColor: 0x222c48, fogNear: 36, fogFar: 200,
    hemiSky: 0x6d82ab, hemiGround: 0x2a2620, hemiIntensity: 0.72,
    sunColor: 0xa8bcf5, sunIntensity: 0.5, sunPos: [22, 30, 16],
    ambientColor: 0x33405e, ambientIntensity: 0.9, exposure: 1.18,
    streetLights: true, materialMode: 'night', weatherDark: true,
  },
  loadshedding: {
    background: 0x0e1322, fogColor: 0x121a2e, fogNear: 28, fogFar: 165,
    hemiSky: 0x3a4e70, hemiGround: 0x1e1a16, hemiIntensity: 0.55,
    sunColor: 0x8aa0e0, sunIntensity: 0.35, sunPos: [22, 34, 16],
    ambientColor: 0x28324a, ambientIntensity: 0.7, exposure: 1.12,
    streetLights: false, materialMode: 'night', weatherDark: true,
  },
};

const COUNTRY_PRESETS = {
  day: {
    background: 0xa9c8e8, fogColor: 0xc0d6ec, fogNear: 70, fogFar: 380,
    hemiSky: 0xc8dbf5, hemiGround: 0x71865c, hemiIntensity: 0.9,
    sunColor: 0xfff3d6, sunIntensity: 1.5, sunPos: [22, 30, 16],
    ambientColor: 0xb8c8dc, ambientIntensity: 0.55, exposure: 0.95,
    streetLights: false, materialMode: 'day', weatherDark: false,
  },
  evening: {
    background: 0xe0925e, fogColor: 0xd08a62, fogNear: 58, fogFar: 300,
    hemiSky: 0xffc28f, hemiGround: 0x4a3a2c, hemiIntensity: 0.55,
    sunColor: 0xff9446, sunIntensity: 1.05, sunPos: [46, 12, 22],
    ambientColor: 0x5c4a48, ambientIntensity: 0.4, exposure: 1.02,
    streetLights: true, materialMode: 'evening', weatherDark: true,
  },
  night: {
    background: 0x0d1322, fogColor: 0x101829, fogNear: 36, fogFar: 205,
    hemiSky: 0x4f678a, hemiGround: 0x12160f, hemiIntensity: 0.34,
    sunColor: 0xaec3ff, sunIntensity: 0.6, sunPos: [22, 30, 16],
    ambientColor: 0x1a2234, ambientIntensity: 0.4, exposure: 1.15,
    streetLights: true, materialMode: 'night', weatherDark: true,
  },
  loadshedding: {
    background: 0x070b16, fogColor: 0x0b1120, fogNear: 28, fogFar: 160,
    hemiSky: 0x33445f, hemiGround: 0x0c0f0a, hemiIntensity: 0.24,
    sunColor: 0x8fa6e6, sunIntensity: 0.38, sunPos: [22, 34, 16],
    ambientColor: 0x161d2e, ambientIntensity: 0.32, exposure: 1.1,
    streetLights: false, materialMode: 'night', weatherDark: true,
  },
};

function createBaseScene(profiles) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(profiles.night.background);
  scene.fog = new THREE.Fog(profiles.night.fogColor, profiles.night.fogNear, profiles.night.fogFar);

  // Near plane raised from 0.1 to 0.25: close vehicles no longer clip through the
  // hood camera, and depth precision is better over the larger 700 m far plane.
  const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.25, 700);
  camera.position.set(-18, 11, -26);

  const hemi = new THREE.HemisphereLight(profiles.night.hemiSky, profiles.night.hemiGround, profiles.night.hemiIntensity);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(profiles.night.sunColor, profiles.night.sunIntensity);
  sun.position.set(22, 30, 16);
  sun.castShadow = true;
  // Tight frustum + 1024 map: the 2048 map covered 110x110 units at ~19 texels/unit,
  // which is far more shadow detail than this scene can show.
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 130;
  sun.shadow.camera.left = -46;
  sun.shadow.camera.right = 46;
  sun.shadow.camera.top = 46;
  sun.shadow.camera.bottom = -46;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);
  scene.add(sun.target);

  const ambient = new THREE.AmbientLight(profiles.night.ambientColor, profiles.night.ambientIntensity);
  scene.add(ambient);

  let preset = 'night';
  let exposure = profiles.night.exposure;

  function setPreset(name) {
    const key = profiles[name] ? name : 'night';
    preset = key;
    const p = profiles[key];
    scene.background.setHex(p.background);
    scene.fog.color.setHex(p.fogColor);
    scene.fog.near = p.fogNear;
    scene.fog.far = p.fogFar;
    hemi.color.setHex(p.hemiSky);
    hemi.groundColor.setHex(p.hemiGround);
    hemi.intensity = p.hemiIntensity;
    sun.color.setHex(p.sunColor);
    sun.intensity = p.sunIntensity;
    if (p.sunPos) sun.position.set(p.sunPos[0], p.sunPos[1], p.sunPos[2]);
    ambient.color.setHex(p.ambientColor);
    ambient.intensity = p.ambientIntensity;
    exposure = p.exposure;
    return p;
  }

  return {
    scene,
    camera,
    sun,
    hemi,
    ambient,
    setPreset,
    preset: () => preset,
    exposure: () => exposure,
  };
}

function spawnPose(curve, u, laneOffset = 0) {
  const point = curve.getPointAt(u);
  const tangent = curve.getTangentAt(u);
  const nx = -tangent.z;
  const nz = tangent.x;
  return {
    x: point.x + nx * laneOffset,
    z: point.z + nz * laneOffset,
    heading: Math.atan2(tangent.x, tangent.z),
  };
}

function addRacingLineDebug(scene, waypoints, materials) {
  const markers = waypoints
    .filter((_, i) => i % 2 === 0)
    .map((wp) => ({ x: wp.x, y: 0.12, z: wp.z }));

  const group = new THREE.Group();
  group.name = 'waypoint-debug';
  group.visible = false;

  group.add(buildInstances(
    new THREE.SphereGeometry(0.09, 6, 5),
    materials.marker,
    markers,
    { name: 'waypoint-markers' }
  ));

  const line = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(waypoints.map((wp) => new THREE.Vector3(wp.x, 0.07, wp.z))),
    new THREE.LineBasicMaterial({ color: 0x6dd4ff, transparent: true, opacity: 0.8 })
  );
  group.add(line);
  scene.add(group);
  return group;
}

/**
 * A closed rectangular route along four of the city's streets.
 *
 * Free roam has no circuit, but the AI rivals, the minimap and the ghost all speak
 * `trackPath`. Handing them a loop that runs down real streets turns the rivals into
 * city traffic for free, instead of writing a second navigation system.
 */
function buildTrafficLoop(streetEvery, ringCells) {
  const span = ringCells * streetEvery * TILE;
  const corners = [
    { x: -span, z: -span },
    { x: span, z: -span },
    { x: span, z: span },
    { x: -span, z: span },
  ];

  const waypoints = [];
  const perEdge = 14;
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % corners.length];
    for (let step = 0; step < perEdge; step++) {
      const t = step / perEdge;
      waypoints.push(new THREE.Vector3(
        a.x + (b.x - a.x) * t,
        0,
        a.z + (b.z - a.z) * t
      ));
    }
  }
  return waypoints;
}

/** City free roam: the whole grid, no circuit, no lap timing. */
async function createFreeRoamWorld(base, materials, { carId, rivalCount }) {
  const { scene, camera } = base;

  addGroundAndTerrain(scene, materials, { city: true });
  const city = await addCity(scene, null, FREEROAM_LAYOUT);

  // Spawn on a street running north-south, a little out from the centre.
  const spawnCell = city.streetCells
    .filter((cell) => cell.gx % FREEROAM_LAYOUT.streetEvery === 0)
    .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0]
    ?? { x: 0, z: 0 };

  const playerEntry = findPlayableCar(carId);
  const car = await Vehicle.create(
    new THREE.Vector3(spawnCell.x, 0, spawnCell.z),
    carConfigOverride(playerEntry)
  );
  car.resetTo(spawnCell.x, spawnCell.z, 0);
  scene.add(car.group);
  camera.position.set(spawnCell.x, 5, spawnCell.z - 10);

  // Traffic drives a loop through the street grid.
  const loopWaypoints = buildTrafficLoop(FREEROAM_LAYOUT.streetEvery, 3);
  const racingPath = createTrackPath(loopWaypoints);

  const rivals = await Promise.all(
    RIVAL_CARS.slice(0, rivalCount).map(async (entry, i) => {
      const u = (i + 0.5) / rivalCount;
      const sample = racingPath.sample(u * racingPath.totalLength);
      const rival = await Vehicle.create(
        new THREE.Vector3(sample.x, 0, sample.z),
        carConfigOverride(entry, {
          lights: { realtime: false },
          // No exhaust particles on AI traffic: the old translucent trail made
          // rivals read as smoky or ghostly when the player drove close.
          effects: { exhaustParticles: 0 },
          // City traffic pootles along; nobody is racing.
          dynamics: { maxSpeed: 11 + i },
        })
      );
      rival.resetTo(sample.x, sample.z, 0);
      rival.pace = 0.55;
      rival.laneOffset = 0;
      rival.displayName = entry.name;
      scene.add(rival.group);
      return rival;
    })
  );

  const weather = addWeatherEffects(scene, { baseZ: 0, area: 220, particleCount: 180, maxHeight: 9 });

  // The lamp posts are modelled into the road tiles but carry no light of their own.
  const streetLights = createPointLightPool(scene, city.lampPosts, {
    size: 6,
    intensity: 2.4,
    distance: 28,
    range: 60,
  });

  /**
   * The shadow camera covers ~90 m, the city ~220 m. Rather than blow the shadow map
   * up to cover everything (and lose all its resolution), the box travels with the car.
   */
  function updateShadowFocus(focus) {
    base.sun.position.set(focus.x + 26, 44, focus.z + 18);
    base.sun.target.position.set(focus.x, 0, focus.z);
    base.sun.target.updateMatrixWorld();
  }
  updateShadowFocus(car.group.position);

  return { city, car, rivals, racingPath, loopWaypoints, weather, streetLights, updateShadowFocus };
}

/**
 * Builds the whole world. `carId` picks the player's model; rivals come from the
 * catalog and are deliberately *different* models so you can tell them apart.
 */
export async function createScene({ carId = 'sedan', rivalCount = 4, scenario = 'city' } = {}) {
  const freeRoam = scenario === 'freeroam';
  const isCity = scenario === 'city' || freeRoam;
  const profiles = isCity ? CITY_PRESETS : COUNTRY_PRESETS;
  const base = createBaseScene(profiles);
  const { scene, camera } = base;
  const { materials, setMode: setMaterialMode, dispose: disposeMaterials } = createSceneMaterials();

  if (freeRoam) {
    const world = await createFreeRoamWorld(base, materials, { carId, rivalCount });
    // Free roam opens in daylight: there is no floodlit circuit to drive by, and
    // sightseeing a city at night with a handful of lamp posts is no fun. `N` still
    // cycles day -> evening -> night -> load-shedding.
    let freePreset = 'day';
    const setLightingPreset = (next) => {
      const key = profiles[next] ? next : 'day';
      freePreset = key;
      const p = profiles[key];
      base.setPreset(key);
      setMaterialMode(p.materialMode);
      world.weather.setDarkMode(p.weatherDark);
      world.streetLights.setEnabled(p.streetLights);
      return key;
    };
    setLightingPreset('day');

    // One controller object so main.js does not need to know which scenario it is in.
    const freeRoamLights = {
      setEnabled: (next) => world.streetLights.setEnabled(next),
      isEnabled: () => world.streetLights.isEnabled(),
      update(frameDt, focus) {
        world.streetLights.update(frameDt, focus);
        world.updateShadowFocus(focus);
      },
    };

    return {
      scene,
      camera,
      scenario,
      freeRoam: true,
      car: world.car,
      rivals: world.rivals,
      cityStats: world.city.stats,
      cityCollider: world.city.collider,
      cityCells: world.city.cells,
      racingPath: world.racingPath,
      racingWaypoints: world.loopWaypoints,
      centerPath: null,
      finishLine: null,
      roadWidth: 7,
      obstacles: { propGroups: [] },
      waypointDebugGroup: null,
      streetLightsController: freeRoamLights,
      defaultLightingPreset: 'day',
      setLightingPreset,
      lightingPreset: () => freePreset,
      setShadowsEnabled(enabled) { base.sun.castShadow = !!enabled; },
      exposure: base.exposure,
      updateWeather: world.weather.update,
      dispose() {
        world.weather.dispose();
        disposeObject3D(scene);
        disposeMaterials();
        scene.clear();
      },
    };
  }

  // ── Static world
  addGroundAndTerrain(scene, materials, { city: isCity });
  const curve = createTrackCurve();
  const { roadWidth, finishLine } = addTrackMesh(scene, curve, materials, { isCity });
  addGuardrails(scene, curve, roadWidth, materials);
  // 40 poles cover the larger loop (instanced; the real-light pool stays at 4).
  const streetLights = addStreetLights(scene, curve, roadWidth, materials, 40);

  // Two separate paths: the true centre line (lap timing, guardrail corridor) and the
  // weaving racing line (AI + minimap).
  const centerPath = createTrackPath(sampleCenterline(curve, 256));

  // The surroundings are the scenario: a Kenney city grid, or the original tree ring.
  let cityStats = null;
  if (isCity) {
    const city = await addCity(scene, centerPath);
    cityStats = city.stats;
  } else {
    addBackgroundTrees(scene, materials);
  }
  const racingWaypoints = buildRacingLine(curve, 160, roadWidth);
  const racingPath = createTrackPath(racingWaypoints);
  const waypointDebugGroup = addRacingLineDebug(scene, racingWaypoints, materials);

  // ── Player
  const playerEntry = findPlayableCar(carId);
  const start = spawnPose(curve, 0.04);
  const car = await Vehicle.create(
    new THREE.Vector3(start.x, 0, start.z),
    carConfigOverride(playerEntry)
  );
  car.resetTo(start.x, start.z, start.heading);
  scene.add(car.group);
  camera.position.set(start.x - Math.sin(start.heading) * 9, 4, start.z - Math.cos(start.heading) * 9);

  // The shadow camera covers ~90 m while the circuit spans ~200 m, so the shadow
  // box follows the player just like it does in free roam.
  function updateShadowFocus(focus) {
    base.sun.position.set(focus.x + 24, 42, focus.z + 18);
    base.sun.target.position.set(focus.x, 0, focus.z);
    base.sun.target.updateMatrixWorld();
  }
  updateShadowFocus(car.group.position);

  // ── Rivals: staggered grid slots behind the player, alternating lanes
  const laneOffsets = [4.2, -4.2, 1.8, -1.8];
  const rivals = await Promise.all(
    RIVAL_CARS.slice(0, rivalCount).map(async (entry, i) => {
      // ~7 m between grid slots: at 0.028 the 4-metre cars overlapped each other.
      const pose = spawnPose(curve, (0.04 - 0.058 * (i + 1) + 1) % 1, laneOffsets[i % laneOffsets.length]);
      const rival = await Vehicle.create(
        new THREE.Vector3(pose.x, 0, pose.z),
        carConfigOverride(entry, {
          // Rivals get lamps but no real-time lights — see Vehicle._buildRealtimeLights.
          lights: { realtime: false },
          // No exhaust particles on AI cars, so they stay crisp and opaque.
          effects: { exhaustParticles: 0 },
        })
      );
      rival.resetTo(pose.x, pose.z, pose.heading);
      rival.pace = entry.pace;
      rival.laneOffset = laneOffsets[i % laneOffsets.length];
      rival.displayName = entry.name;
      scene.add(rival.group);
      return rival;
    })
  );

  // ── Props & weather
  const obstacles = await addTrackObstacles(scene, curve, roadWidth);
  const weather = addWeatherEffects(scene, {
    baseZ: 10, area: 230, particleCount: 200, maxHeight: 9,
  });

  // Street-light pool plus the travelling shadow focus, in one controller.
  const circuitLights = {
    setEnabled: (next) => streetLights.setEnabled(next),
    isEnabled: () => streetLights.isEnabled(),
    update(frameDt, focus) {
      streetLights.update(frameDt, focus);
      if (focus) updateShadowFocus(focus);
    },
    group: streetLights.group,
  };

  let lighting = 'night';
  function setLightingPreset(next) {
    const key = profiles[next] ? next : 'night';
    lighting = key;
    const p = profiles[key];
    base.setPreset(key);
    setMaterialMode(p.materialMode);
    weather.setDarkMode(p.weatherDark);
    streetLights.setEnabled(p.streetLights);
    return key;
  }
  setLightingPreset('night');

  return {
    scene,
    camera,
    car,
    rivals,
    scenario,
    freeRoam: false,
    cityStats,
    cityCollider: null,
    curve,
    centerPath,
    racingPath,
    racingWaypoints,
    roadWidth,
    finishLine,
    startPose: start,
    obstacles,
    waypointDebugGroup,
    streetLightsController: circuitLights,
    defaultLightingPreset: 'night',
    setLightingPreset,
    lightingPreset: () => lighting,
    setShadowsEnabled(enabled) { base.sun.castShadow = !!enabled; },
    exposure: base.exposure,
    updateWeather: weather.update,
    dispose() {
      weather.dispose();
      disposeObject3D(scene);
      disposeMaterials();
      scene.clear();
    },
  };
}

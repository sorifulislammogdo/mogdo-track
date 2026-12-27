import * as THREE from 'three';
import Vehicle from '../Vehicle.js';
import { createTrackPath } from '../core/trackPath.js';
import { buildInstances } from '../core/instancing.js';
import { carConfigOverride, findPlayableCar, RIVAL_CARS } from '../config/carCatalog.js';
import { addBackgroundTrees, addGroundAndTerrain } from './environment.js';
import { addCity } from './city.js';
import { FREEROAM_LAYOUT, TILE } from '../config/cityCatalog.js';
import { addStreetLights, createPointLightPool } from './lights.js';
import { createSceneMaterials } from './materials.js';
import { TRACK, addCheckpointGates, addGuardrails, addMounds, addTrackMesh, createTrackCurve, sampleCenterline, createRacingLine } from './track.js';
import { STOP_FRACTIONS } from '../core/routeController.js';
import { addWeatherEffects } from './weather.js';
import { disposeObject3D } from '../core/disposal.js';

export const LIGHTING_PRESETS = ['day', 'evening', 'night', 'loadshedding'];

const CITY_PRESETS = {
  day: { background: 0xb8cfe6, fogColor: 0xc3d4e6, fogNear: 70, fogFar: 360,
    hemiSky: 0xd2e2f7, hemiGround: 0x7c7f74, hemiIntensity: 0.95,
    sunColor: 0xfff2d4, sunIntensity: 1.45, sunPos: [22, 30, 16],
    ambientColor: 0xbac9da, ambientIntensity: 0.6, exposure: 0.95,
    streetLights: false, materialMode: 'day', weatherDark: false },
  evening: { background: 0xe39a63, fogColor: 0xd98f6b, fogNear: 55, fogFar: 280,
    hemiSky: 0xffc79a, hemiGround: 0x4a3d3a, hemiIntensity: 0.62,
    sunColor: 0xff9b52, sunIntensity: 1.05, sunPos: [40, 13, 26],
    ambientColor: 0x6a5560, ambientIntensity: 0.45, exposure: 1.02,
    streetLights: true, materialMode: 'evening', weatherDark: true },
  night: { background: 0x1b2238, fogColor: 0x222c48, fogNear: 36, fogFar: 200,
    hemiSky: 0x6d82ab, hemiGround: 0x2a2620, hemiIntensity: 0.72,
    sunColor: 0xa8bcf5, sunIntensity: 0.5, sunPos: [22, 30, 16],
    ambientColor: 0x33405e, ambientIntensity: 0.9, exposure: 1.18,
    streetLights: true, materialMode: 'night', weatherDark: true },
  loadshedding: { background: 0x0e1322, fogColor: 0x121a2e, fogNear: 28, fogFar: 165,
    hemiSky: 0x3a4e70, hemiGround: 0x1e1a16, hemiIntensity: 0.55,
    sunColor: 0x8aa0e0, sunIntensity: 0.35, sunPos: [22, 34, 16],
    ambientColor: 0x28324a, ambientIntensity: 0.7, exposure: 1.12,
    streetLights: false, materialMode: 'night', weatherDark: true },
};

const COUNTRY_PRESETS = {
  day: { background: 0xa9c8e8, fogColor: 0xc0d6ec, fogNear: 70, fogFar: 380,
    hemiSky: 0xc8dbf5, hemiGround: 0x71865c, hemiIntensity: 0.9,
    sunColor: 0xfff3d6, sunIntensity: 1.5, sunPos: [22, 30, 16],
    ambientColor: 0xb8c8dc, ambientIntensity: 0.55, exposure: 0.95,
    streetLights: false, materialMode: 'day', weatherDark: false },
  evening: { background: 0xe0925e, fogColor: 0xd08a62, fogNear: 58, fogFar: 300,
    hemiSky: 0xffc28f, hemiGround: 0x4a3a2c, hemiIntensity: 0.55,
    sunColor: 0xff9446, sunIntensity: 1.05, sunPos: [46, 12, 22],
    ambientColor: 0x5c4a48, ambientIntensity: 0.4, exposure: 1.02,
    streetLights: true, materialMode: 'evening', weatherDark: true },
  night: { background: 0x0d1322, fogColor: 0x101829, fogNear: 36, fogFar: 205,
    hemiSky: 0x4f678a, hemiGround: 0x12160f, hemiIntensity: 0.34,
    sunColor: 0xaec3ff, sunIntensity: 0.6, sunPos: [22, 30, 16],
    ambientColor: 0x1a2234, ambientIntensity: 0.4, exposure: 1.15,
    streetLights: true, materialMode: 'night', weatherDark: true },
  loadshedding: { background: 0x070b16, fogColor: 0x0b1120, fogNear: 28, fogFar: 160,
    hemiSky: 0x33445f, hemiGround: 0x0c0f0a, hemiIntensity: 0.24,
    sunColor: 0x8fa6e6, sunIntensity: 0.38, sunPos: [22, 34, 16],
    ambientColor: 0x161d2e, ambientIntensity: 0.32, exposure: 1.1,
    streetLights: false, materialMode: 'night', weatherDark: true },
};

const DAY_CYCLE_SECONDS = 150;
const CYCLE_STOPS = [
  [0.00, 'day'], [0.22, 'day'], [0.34, 'evening'], [0.42, 'evening'],
  [0.50, 'night'], [0.68, 'night'], [0.76, 'evening'], [0.84, 'evening'], [1.00, 'day'],
];

function mixHex(a, b, t) {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | bl;
}
const mixNum = (a, b, t) => a + (b - a) * t;
function mixProfiles(a, b, t) {
  return {
    background: mixHex(a.background, b.background, t),
    fogColor: mixHex(a.fogColor, b.fogColor, t),
    fogNear: mixNum(a.fogNear, b.fogNear, t),
    fogFar: mixNum(a.fogFar, b.fogFar, t),
    hemiSky: mixHex(a.hemiSky, b.hemiSky, t),
    hemiGround: mixHex(a.hemiGround, b.hemiGround, t),
    hemiIntensity: mixNum(a.hemiIntensity, b.hemiIntensity, t),
    sunColor: mixHex(a.sunColor, b.sunColor, t),
    sunIntensity: mixNum(a.sunIntensity, b.sunIntensity, t),
    sunPos: a.sunPos.map((value, index) => mixNum(value, b.sunPos[index], t)),
    ambientColor: mixHex(a.ambientColor, b.ambientColor, t),
    ambientIntensity: mixNum(a.ambientIntensity, b.ambientIntensity, t),
    exposure: mixNum(a.exposure, b.exposure, t),
    streetLights: t < 0.5 ? a.streetLights : b.streetLights,
    materialMode: t < 0.5 ? a.materialMode : b.materialMode,
    weatherDark: t < 0.5 ? a.weatherDark : b.weatherDark,
  };
}
function cycleKeyAt(phase) {
  if (phase < 0.28) return 'day';
  if (phase < 0.46) return 'evening';
  if (phase < 0.72) return 'night';
  if (phase < 0.80) return 'evening';
  return 'day';
}
function cycleProfileAt(profiles, phase) {
  for (let i = 0; i < CYCLE_STOPS.length - 1; i++) {
    const [t0, k0] = CYCLE_STOPS[i];
    const [t1, k1] = CYCLE_STOPS[i + 1];
    if (phase >= t0 && phase <= t1) {
      const t = t1 > t0 ? (phase - t0) / (t1 - t0) : 0;
      if (t <= 0 || k0 === k1) return { ...profiles[k0] };
      return mixProfiles(profiles[k0], profiles[k1], t);
    }
  }
  return { ...profiles.day };
}

function createLightingController({ profiles, base, setMaterialMode, weather, streetLights, fixedFallback }) {
  let lighting = fixedFallback;
  let auto = false;
  let phase = 0;
  function applyFixed(key) {
    const safe = profiles[key] ? key : fixedFallback;
    const p = profiles[safe];
    base.setPreset(safe);
    setMaterialMode(p.materialMode);
    weather.setDarkMode(p.weatherDark);
    streetLights.setEnabled(p.streetLights);
    lighting = safe;
    return safe;
  }
  function applyPhase() {
    const key = cycleKeyAt(phase);
    base.applyProfile(cycleProfileAt(profiles, phase));
    setMaterialMode(key === 'day' ? 'day' : (key === 'night' ? 'night' : 'evening'));
    weather.setDarkMode(key !== 'day');
    streetLights.setEnabled(key !== 'day');
    lighting = key;
    return key;
  }
  function setPreset(next) {
    if (next === 'auto') { auto = true; phase = 0; return applyPhase(); }
    auto = false;
    return applyFixed(next);
  }
  function update(frameDt) {
    if (!auto) return null;
    phase = (phase + frameDt / DAY_CYCLE_SECONDS) % 1;
    return applyPhase();
  }
  return { setPreset, update, preset: () => lighting, isAuto: () => auto, phase: () => phase };
}

function createBaseScene(profiles) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(profiles.night.background);
  scene.fog = new THREE.Fog(profiles.night.fogColor, profiles.night.fogNear, profiles.night.fogFar);
  const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.25, 1100);
  camera.position.set(-18, 11, -26);
  const hemi = new THREE.HemisphereLight(profiles.night.hemiSky, profiles.night.hemiGround, profiles.night.hemiIntensity);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(profiles.night.sunColor, profiles.night.sunIntensity);
  sun.position.set(22, 30, 16);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 130;
  sun.shadow.camera.left = -46; sun.shadow.camera.right = 46;
  sun.shadow.camera.top = 46; sun.shadow.camera.bottom = -46;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
  scene.add(sun); scene.add(sun.target);
  const ambient = new THREE.AmbientLight(profiles.night.ambientColor, profiles.night.ambientIntensity);
  scene.add(ambient);
  let preset = 'night';
  let exposure = profiles.night.exposure;
  function applyProfile(p) {
    scene.background.setHex(p.background);
    scene.fog.color.setHex(p.fogColor);
    scene.fog.near = p.fogNear; scene.fog.far = p.fogFar;
    hemi.color.setHex(p.hemiSky); hemi.groundColor.setHex(p.hemiGround);
    hemi.intensity = p.hemiIntensity;
    sun.color.setHex(p.sunColor); sun.intensity = p.sunIntensity;
    if (p.sunPos) sun.position.set(p.sunPos[0], p.sunPos[1], p.sunPos[2]);
    ambient.color.setHex(p.ambientColor); ambient.intensity = p.ambientIntensity;
    exposure = p.exposure;
    return p;
  }
  function setPreset(name) {
    const key = profiles[name] ? name : 'night';
    preset = key;
    return applyProfile(profiles[key]);
  }
  return { scene, camera, sun, hemi, ambient, setPreset, applyProfile, preset: () => preset, exposure: () => exposure };
}

function spawnPose(curve, u, laneOffset = 0) {
  const point = curve.getPointAt(u);
  const tangent = curve.getTangentAt(u);
  const nx = -tangent.z, nz = tangent.x;
  return {
    x: point.x + nx * laneOffset,
    z: point.z + nz * laneOffset,
    y: point.y || 0,
    heading: Math.atan2(tangent.x, tangent.z),
  };
}

function buildTrafficLoop(streetEvery, ringCells) {
  const span = ringCells * streetEvery * TILE;
  const corners = [
    { x: -span, z: -span }, { x: span, z: -span }, { x: span, z: span }, { x: -span, z: span },
  ];
  const waypoints = [];
  const perEdge = 14;
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i], b = corners[(i + 1) % corners.length];
    for (let step = 0; step < perEdge; step++) {
      const t = step / perEdge;
      waypoints.push(new THREE.Vector3(a.x + (b.x - a.x) * t, 0, a.z + (b.z - a.z) * t));
    }
  }
  return waypoints;
}

  async function createPoliceCars(scene, lowEnd) {
  const count = lowEnd ? 1 : 2;
  const cars = await Promise.all(Array.from({ length: count }, async () => {
    const car = await Vehicle.create(
      new THREE.Vector3(0, -40, 0),
      carConfigOverride(findPlayableCar('police') ?? findPlayableCar('sedan'), {
        lights: { realtime: false },
        effects: { exhaustParticles: 0 },
        dynamics: { maxSpeed: 27, accelRate: 16.5, gripLimit: 19, brakeRate: 21 },
      })
    );
    car.group.visible = false;
    car.group.name = 'police-cruiser';
    car.displayName = 'Police';
    scene.add(car.group);
    return car;
  }));
  return cars;
}

async function createFreeRoamWorld(base, materials, { carId, rivalCount, lowEnd = false }) {
  const { scene, camera } = base;
  addGroundAndTerrain(scene, materials, { city: true });
  const freeroamLayout = lowEnd
    ? { ...FREEROAM_LAYOUT, radiusX: Math.round(FREEROAM_LAYOUT.radiusX * 0.72), radiusZ: Math.round(FREEROAM_LAYOUT.radiusZ * 0.72) }
    : FREEROAM_LAYOUT;
  const city = await addCity(scene, null, freeroamLayout);
  const spawnCell = city.streetCells
    .filter((cell) => cell.gx % FREEROAM_LAYOUT.streetEvery === 0)
    .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0]
    ?? { x: 0, z: 0 };
  const car = await Vehicle.create(new THREE.Vector3(spawnCell.x, 0, spawnCell.z), carConfigOverride(findPlayableCar(carId)));
  car.resetTo(spawnCell.x, spawnCell.z, 0);
  scene.add(car.group);
  camera.position.set(spawnCell.x, 5, spawnCell.z - 10);
  const loopWaypoints = buildTrafficLoop(FREEROAM_LAYOUT.streetEvery, 3);
  const racingPath = createTrackPath(loopWaypoints);
  const rivals = await Promise.all(
    RIVAL_CARS.slice(0, rivalCount).map(async (entry, i) => {
      const u = (i + 0.5) / rivalCount;
      const sample = racingPath.sample(u * racingPath.totalLength);
      const rival = await Vehicle.create(
        new THREE.Vector3(sample.x, 0, sample.z),
        carConfigOverride(findPlayableCar(entry.id), { lights: { realtime: false }, effects: { exhaustParticles: 0 } })
      );
      rival.resetTo(sample.x, sample.z, 0);
      rival.baseMaxSpeed = rival.maxSpeed;
      rival.baseAccel = rival.accelRate;
      rival.pace = 0.62;
      rival.basePace = 0.62;
      rival.laneOffset = 0;
      rival.displayName = entry.name;
      scene.add(rival.group);
      return rival;
    })
  );
  const weather = addWeatherEffects(scene, {
    baseZ: 0, area: 220,
    particleCount: lowEnd ? 90 : 180,
    rainCount: lowEnd ? 240 : 650,
    rainArea: lowEnd ? 46 : 64,
    maxHeight: 9,
  });
  const policeCars = await createPoliceCars(scene, lowEnd);
  const streetLights = createPointLightPool(scene, city.lampPosts, {
    size: 6, intensity: 2.4, distance: 28, range: 60,
  });
  function updateShadowFocus(focus) {
    base.sun.position.set(focus.x + 26, 44, focus.z + 18);
    base.sun.target.position.set(focus.x, 0, focus.z);
    base.sun.target.updateMatrixWorld();
  }
  updateShadowFocus(car.group.position);
  return { city, car, rivals, policeCars, racingPath, loopWaypoints, weather, streetLights, updateShadowFocus };
}

export async function createScene({ carId = 'sedan', rivalCount = 8, scenario = 'city', lowEnd = false } = {}) {
  const freeRoam = scenario === 'freeroam';
  const isCity = scenario === 'city' || freeRoam;
  const profiles = isCity ? CITY_PRESETS : COUNTRY_PRESETS;
  const base = createBaseScene(profiles);
  if (lowEnd) { base.sun.shadow.mapSize.set(512, 512); base.sun.castShadow = false; }
  const { scene, camera } = base;
  const { materials, setMode: setMaterialMode, setWetness, dispose: disposeMaterials } = createSceneMaterials();

  if (freeRoam) {
    const world = await createFreeRoamWorld(base, materials, { carId, rivalCount, lowEnd });
    const lightingCtl = createLightingController({
      profiles, base, setMaterialMode,
      weather: world.weather, streetLights: world.streetLights, fixedFallback: 'day',
    });
    lightingCtl.setPreset('day');
    const freeRoamLights = {
      setEnabled: (next) => world.streetLights.setEnabled(next),
      isEnabled: () => world.streetLights.isEnabled(),
      update(frameDt, focus) {
        world.streetLights.update(frameDt, focus);
        world.updateShadowFocus(focus);
      },
    };
    return {
      scene, camera, scenario, freeRoam: true,
      car: world.car, rivals: world.rivals, policeCars: world.policeCars,
      cityStats: world.city.stats, cityCollider: world.city.collider,
      cityCells: world.city.cells,
      racingPath: world.racingPath, racingWaypoints: world.loopWaypoints,
      hillWaypoints: null, outerWaypoints: null, checkpointPoints: [],
      avenueGates: [], extraPaths: [], centerPath: null, finishLine: null,
      roadWidth: 7,
      obstacles: { propGroups: [] },
      waypointDebugGroup: null,
      streetLightsController: freeRoamLights,
      defaultLightingPreset: 'day', setLightingPreset: lightingCtl.setPreset,
      lightingPreset: lightingCtl.preset, updateDayCycle: lightingCtl.update,
      isAutoLighting: lightingCtl.isAuto, dayCyclePhase: lightingCtl.phase,
      setShadowsEnabled(enabled) { base.sun.castShadow = !!enabled; },
      exposure: base.exposure,
      updateWeather: (dt, focus) => world.weather.update(dt, focus),
      setRain(on) { world.weather.setRain(on); setWetness(on); },
      isRaining: world.weather.isRaining,
      dispose() {
        world.weather.dispose();
        for (const rival of world.rivals) rival.dispose();
        for (const cruiser of world.policeCars) cruiser.dispose();
        disposeObject3D(scene);
        disposeMaterials();
        scene.clear();
      },
    };
  }

  addGroundAndTerrain(scene, materials, { city: true });
  const curve = createTrackCurve();
  const mainRoad = addTrackMesh(scene, curve, materials);
  addGuardrails(scene, curve, mainRoad.roadWidth, materials);
  addMounds(scene, materials, lowEnd);

  // Checkpoint gates evenly along the unified circuit (10 gates, every ~245 m).
  const CHECKPOINT_FRACTIONS = [
    0.05, 0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 0.95,
  ];
  const checkpointGates = addCheckpointGates(scene, materials, {
    curve,
    width: mainRoad.roadWidth,
    fractions: CHECKPOINT_FRACTIONS,
    name: 'circuit',
  });

  // Street lights along the circuit (scales with length).
  const streetLightCount = lowEnd ? 70 : 140;
  const streetLights = addStreetLights(scene, curve, mainRoad.roadWidth, materials, streetLightCount);

  const centerPath = createTrackPath(sampleCenterline(curve, 256));
  const racingWaypoints = createRacingLine(curve, 160, mainRoad.roadWidth);
  const racingPath = createTrackPath(racingWaypoints);

  let cityStats = null;
  let cityCollider = null;
  let cityCells = null;
  if (isCity) {
    const city = await addCity(scene, centerPath, {
      ...(lowEnd ? { lowEnd: true } : {}),
      clearPaths: [{ path: centerPath, clear: 22 }],
    });
    cityStats = city.stats;
    cityCollider = city.collider;
    cityCells = city.cells;
  }

  // Player on the start line, just behind the finish.
  const startPose = spawnPose(curve, TRACK.startU, 0);
  const playerEntry = findPlayableCar(carId);
  const car = await Vehicle.create(new THREE.Vector3(startPose.x, startPose.y, startPose.z), carConfigOverride(findPlayableCar(carId)));
  car.resetTo(startPose.x, startPose.y, startPose.heading);
  scene.add(car.group);
  camera.position.set(
    startPose.x - Math.sin(startPose.heading) * 9,
    4,
    startPose.z - Math.cos(startPose.heading) * 9,
  );
  function updateShadowFocus(focus) {
    const pos = focus.clone();
    base.sun.position.set(pos.x + 24, 42, pos.z + 18);
    base.sun.target.position.set(pos.x, 0, pos.z);
    base.sun.target.updateMatrixWorld();
  }
  updateShadowFocus(car.group.position);

  // Rivals: two rows of four behind the player, 16 m apart, clear of lane 0.
  const laneOffsets = [5.4, 2.7, -2.7, -5.4, 5.4, 2.7, -2.7, -5.4];
  const gridRow = 15; // metres between rows
  const totalLength = centerPath.totalLength;
  const rivals = await Promise.all(
    RIVAL_CARS.slice(0, rivalCount).map(async (entry, i) => {
      const rowOffset = Math.floor(i / 4) * gridRow;
      const u = (TRACK.startU * totalLength - rowOffset) / totalLength;
      const pose = spawnPose(curve, ((u % 1) + 1) % 1, laneOffsets[i % laneOffsets.length]);
      const rival = await Vehicle.create(new THREE.Vector3(pose.x, pose.y, pose.z), carConfigOverride(findPlayableCar(entry.id), { lights: { realtime: false }, effects: { exhaustParticles: 0 } }));
      rival.resetTo(pose.x, pose.y, pose.heading);
      rival.pace = entry.pace;
      rival.basePace = entry.pace;
      rival.baseMaxSpeed = rival.maxSpeed;
      rival.baseAccel = rival.accelRate;
      rival.laneOffset = laneOffsets[i % laneOffsets.length];
      rival.displayName = entry.name;
      scene.add(rival.group);
      return rival;
    })
  );

  const policeCars = await createPoliceCars(scene, lowEnd);

  const obstacles = { propGroups: [] };
  const weather = addWeatherEffects(scene, {
    baseZ: 0, area: 230,
    particleCount: lowEnd ? 90 : 200,
    rainCount: lowEnd ? 240 : 650,
    rainArea: lowEnd ? 46 : 64,
    maxHeight: 9,
  });

  const circuitLights = {
    setEnabled: (next) => streetLights.setEnabled(next),
    isEnabled: () => streetLights.isEnabled(),
    update(frameDt, focus) {
      streetLights.update(frameDt, focus);
      if (focus) updateShadowFocus(focus);
    },
    group: streetLights.group,
  };

  const lightingCtl = createLightingController({
    profiles, base, setMaterialMode,
    weather, streetLights, fixedFallback: 'night',
  });
  lightingCtl.setPreset('night');

  return {
    scene, camera, car, rivals, policeCars, scenario, freeRoam: false,
    cityStats, cityCollider, cityCells,
    curve, centerPath, racingPath, racingWaypoints,
    hillWaypoints: null, outerWaypoints: null,
    checkpointPoints: checkpointGates.points,
    avenueGates: [], extraPaths: [],
    roadWidth: mainRoad.roadWidth,
    finishLine: mainRoad.finishLine,
    startPose,
    obstacles,
    waypointDebugGroup: null,
    streetLightsController: circuitLights,
    defaultLightingPreset: 'night',
    setLightingPreset: lightingCtl.setPreset,
    lightingPreset: lightingCtl.preset,
    updateDayCycle: lightingCtl.update,
    isAutoLighting: lightingCtl.isAuto,
    dayCyclePhase: lightingCtl.phase,
    setShadowsEnabled(enabled) { base.sun.castShadow = !!enabled; },
    exposure: base.exposure,
    updateWeather: (dt, focus) => weather.update(dt, focus),
    setRain(on) { weather.setRain(on); setWetness(on); },
    isRaining: weather.isRaining,
    dispose() {
      car.dispose();
      for (const rival of rivals) rival.dispose();
      for (const cruiser of policeCars) cruiser.dispose();
      disposeObject3D(scene);
      disposeMaterials();
      scene.clear();
    },
  };
}

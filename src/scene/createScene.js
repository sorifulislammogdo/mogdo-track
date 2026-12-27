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
  addCheckpointGates,
  addGuardrails,
  addHillRoad,
  addOuterRoad,
  addTrackMesh,
  buildRacingLine,
  createHillRoadSpec,
  createOuterRoadSpec,
  createTrackCurve,
  sampleCenterline,
  AVENUE_GATES,
  HILL,
  OUTER,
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

/**
 * Automatic day <-> night cycle (used when the lighting setting is "auto").
 *
 * `CYCLE_STOPS` holds [phase, preset] pairs between phase 0 and 1. Phase 0 starts in
 * daylight; the cycle moves through evening to night, then back through dawn to day.
 * Colours and light intensities are blended between the neighbouring presets, so the
 * change is smooth instead of a hard cut.
 */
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

/**
 * Shared lighting controller for both worlds: fixed presets, or the automatic cycle
 * when the setting is "auto". Returns the visible key ('day' | 'evening' | 'night')
 * so the HUD and the headlights can follow the time of day.
 */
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
    if (next === 'auto') {
      auto = true;
      phase = 0;
      return applyPhase();
    }
    auto = false;
    return applyFixed(next);
  }

  /** Advances the cycle by `frameDt`; returns the current key in auto mode, else null. */
  function update(frameDt) {
    if (!auto) return null;
    phase = (phase + frameDt / DAY_CYCLE_SECONDS) % 1;
    return applyPhase();
  }

  return {
    setPreset,
    update,
    preset: () => lighting,
    isAuto: () => auto,
    phase: () => phase,
  };
}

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

  function applyProfile(p) {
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

  function setPreset(name) {
    const key = profiles[name] ? name : 'night';
    preset = key;
    return applyProfile(profiles[key]);
  }

  return {
    scene,
    camera,
    sun,
    hemi,
    ambient,
    setPreset,
    applyProfile,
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

/**
 * Police cruisers for the wanted system. They are created hidden with the world and
 * only shown when a chase starts. Low-end devices get one cruiser, others two.
 */
async function createPoliceCars(scene, lowEnd) {
  const count = lowEnd ? 1 : 2;
  const entry = RIVAL_CARS.find((r) => r.id === 'police') ?? RIVAL_CARS[0];
  const cars = await Promise.all(Array.from({ length: count }, async () => {
    const car = await Vehicle.create(
      new THREE.Vector3(0, -40, 0),
      carConfigOverride(entry, {
        model: { id: 'police', bodyLength: entry.bodyLength ?? 4.2 },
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

/** City free roam: the whole grid, no circuit, no lap timing. */
async function createFreeRoamWorld(base, materials, { carId, rivalCount, lowEnd = false }) {
  const { scene, camera } = base;

  addGroundAndTerrain(scene, materials, { city: true });
  const freeroamLayout = lowEnd
    ? { ...FREEROAM_LAYOUT, radiusX: Math.round(FREEROAM_LAYOUT.radiusX * 0.72), radiusZ: Math.round(FREEROAM_LAYOUT.radiusZ * 0.72) }
    : FREEROAM_LAYOUT;
  const city = await addCity(scene, null, freeroamLayout);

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

  // Low-end: fewer dust / rain particles so the particle fill never stalls a phone.
  const weather = addWeatherEffects(scene, {
    baseZ: 0, area: 220,
    particleCount: lowEnd ? 90 : 180,
    rainCount: lowEnd ? 240 : 650,
    rainArea: lowEnd ? 46 : 64,
    maxHeight: 9,
  });

  const policeCars = await createPoliceCars(scene, lowEnd);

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

  return { city, car, rivals, policeCars, racingPath, loopWaypoints, weather, streetLights, updateShadowFocus };
}

/**
 * Builds the whole world. `carId` picks the player's model; rivals come from the
 * catalog and are deliberately *different* models so you can tell them apart.
 */
export async function createScene({ carId = 'sedan', rivalCount = 4, scenario = 'city', lowEnd = false } = {}) {
  const freeRoam = scenario === 'freeroam';
  const isCity = scenario === 'city' || freeRoam;
  const profiles = isCity ? CITY_PRESETS : COUNTRY_PRESETS;
  const base = createBaseScene(profiles);
  if (lowEnd) {
    base.sun.shadow.mapSize.set(512, 512);
    base.sun.castShadow = false;
  }
  const { scene, camera } = base;
  const { materials, setMode: setMaterialMode, setWetness, dispose: disposeMaterials } = createSceneMaterials();

  if (freeRoam) {
    const world = await createFreeRoamWorld(base, materials, { carId, rivalCount, lowEnd });
    // Auto lighting runs the day <-> night cycle; fixed presets stay as chosen with N.
    const lightingCtl = createLightingController({
      profiles,
      base,
      setMaterialMode,
      weather: world.weather,
      streetLights: world.streetLights,
      fixedFallback: 'day',
    });
    lightingCtl.setPreset('day');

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
      policeCars: world.policeCars,
      cityStats: world.city.stats,
      cityCollider: world.city.collider,
      cityCells: world.city.cells,
      racingPath: world.racingPath,
      racingWaypoints: world.loopWaypoints,
      hillWaypoints: null,
      outerWaypoints: null,
      checkpointPoints: [],
      avenueGates: AVENUE_GATES,
      extraPaths: [],
      centerPath: null,
      finishLine: null,
      roadWidth: 7,
      obstacles: { propGroups: [] },
      waypointDebugGroup: null,
      streetLightsController: freeRoamLights,
      defaultLightingPreset: 'day',
      setLightingPreset: lightingCtl.setPreset,
      lightingPreset: lightingCtl.preset,
      updateDayCycle: lightingCtl.update,
      isAutoLighting: lightingCtl.isAuto,
      dayCyclePhase: lightingCtl.phase,
      setShadowsEnabled(enabled) { base.sun.castShadow = !!enabled; },
      exposure: base.exposure,
      updateWeather: (dt, focus) => world.weather.update(dt, focus),
      setRain(on) { world.weather.setRain(on); setWetness(on); },
      isRaining: world.weather.isRaining,
      dispose() {
        world.weather.dispose();
        world.car.dispose();
        for (const rival of world.rivals) rival.dispose();
        for (const cruiser of world.policeCars) cruiser.dispose();
        disposeObject3D(scene);
        disposeMaterials();
        scene.clear();
      },
    };
  }

  // ── Static world
  addGroundAndTerrain(scene, materials, { city: isCity });
  const curve = createTrackCurve();
  const mainTotal = curve.getLength();

  // The hill branch and the outer mountain loop leave and rejoin the main loop, and
  // four avenue gates open both sides of the loop so the city can be explored. Every
  // junction needs a gap in the main guardrail.
  const hillSpec = createHillRoadSpec(curve);
  const outerSpec = createOuterRoadSpec(curve);
  const up = new THREE.Vector3();
  const junctionOpening = (u, other, half) => {
    const p = curve.getPointAt(u);
    curve.getTangentAt(u, up);
    const dx = other.x - p.x;
    const dz = other.z - p.z;
    const side = (dx * -up.z + dz * up.x) >= 0 ? 1 : -1;
    const s = u * mainTotal;
    return { side, start: s - half, end: s + half };
  };
  const branchOpenings = [
    junctionOpening(HILL.junctionA, hillSpec.curve.getPointAt(0.04), HILL.junctionHalf),
    junctionOpening(HILL.junctionB, hillSpec.curve.getPointAt(0.96), HILL.junctionHalf),
    junctionOpening(OUTER.junctionA, outerSpec.curve.getPointAt(0.03), OUTER.junctionHalf),
    junctionOpening(OUTER.junctionB, outerSpec.curve.getPointAt(0.97), OUTER.junctionHalf),
  ];
  // Avenue gates open BOTH sides of the loop into the city avenues.
  const avenueOpenings = AVENUE_GATES.flatMap((gate) => [1, -1].map((side) => {
    const s = gate.u * mainTotal;
    return { side, start: s - gate.half, end: s + gate.half };
  }));

  const { roadWidth, finishLine } = addTrackMesh(scene, curve, materials, { isCity });
  addGuardrails(scene, curve, roadWidth, materials, [...branchOpenings, ...avenueOpenings]);
  const hillRoad = addHillRoad(scene, curve, materials, lowEnd);
  const hillPath = createTrackPath(hillRoad.waypoints, { closed: false });
  const outerRoad = addOuterRoad(scene, curve, materials, lowEnd);
  const outerPath = createTrackPath(outerRoad.waypoints, { closed: false });
  const extraPaths = [
    { path: hillPath, corridor: hillRoad.corridor },
    { path: outerPath, corridor: outerRoad.corridor },
  ];
  // Checkpoint gates on the hill branch and the outer mountain loop.
  const checkpointGates = addCheckpointGates(scene, materials, [
    { curve: hillRoad.curve, width: HILL.width, fractions: [0.3, 0.62], name: 'hill' },
    { curve: outerRoad.curve, width: OUTER.width, fractions: [0.16, 0.36, 0.56, 0.78], name: 'mountain' },
  ]);
  // 40 poles cover the larger loop (instanced; the real-light pool stays at 4).
  const streetLights = addStreetLights(scene, curve, roadWidth, materials, 40);

  // Two separate paths: the true centre line (lap timing, guardrail corridor) and the
  // weaving racing line (AI + minimap).
  const centerPath = createTrackPath(sampleCenterline(curve, 256));

  // The surroundings are the scenario: a Kenney city grid, or the original tree ring.
  // Branch roads are cleared from the city grid so no building sits on the mountain road.
  let cityStats = null;
  let cityCollider = null;
  if (isCity) {
    const city = await addCity(scene, centerPath, {
      ...(lowEnd ? { lowEnd: true } : {}),
      clearPaths: [
        { path: hillPath, clear: 13 },
        { path: outerPath, clear: 13 },
      ],
    });
    cityStats = city.stats;
    cityCollider = city.collider;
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

  // ── Rivals: two rows of four behind the player, 2.7 m apart and clear of lane 0
  const laneOffsets = [5.4, 2.7, -2.7, -5.4, 5.4, 2.7, -2.7, -5.4];
  const rivals = await Promise.all(
    RIVAL_CARS.slice(0, rivalCount).map(async (entry, i) => {
      // ~15 m between rows (0.023 of the 639 m loop) keeps the 7-8 car grid clear.
      const gridRow = Math.floor(i / 4) + 1;
      const pose = spawnPose(curve, (0.04 - 0.023 * gridRow + 1) % 1, laneOffsets[i % laneOffsets.length]);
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
      rival.basePace = entry.pace;
      rival.baseMaxSpeed = rival.maxSpeed;
      rival.baseAccel = rival.accelRate;
      rival.laneOffset = laneOffsets[i % laneOffsets.length];
      rival.displayName = entry.name;
      scene.add(rival.group);
      return rival;
    })
  );

  // ── Police cruisers (hidden until the wanted level rises)
  const policeCars = await createPoliceCars(scene, lowEnd);

  // ── Props & weather
  const obstacles = await addTrackObstacles(scene, curve, roadWidth);
  const weather = addWeatherEffects(scene, {
    baseZ: 10, area: 230,
    particleCount: lowEnd ? 90 : 200,
    rainCount: lowEnd ? 240 : 650,
    rainArea: lowEnd ? 46 : 64,
    maxHeight: 9,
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

  const lightingCtl = createLightingController({
    profiles,
    base,
    setMaterialMode,
    weather,
    streetLights,
    fixedFallback: 'night',
  });
  lightingCtl.setPreset('night');

  return {
    scene,
    camera,
    car,
    rivals,
    policeCars,
    scenario,
    freeRoam: false,
    cityStats,
    cityCollider,
    curve,
    centerPath,
    racingPath,
    racingWaypoints,
    hillRoad,
    outerRoad,
    hillWaypoints: hillRoad.waypoints,
    outerWaypoints: outerRoad.waypoints,
    checkpointPoints: checkpointGates.points,
    avenueGates: AVENUE_GATES,
    extraPaths,
    roadWidth,
    finishLine,
    startPose: start,
    obstacles,
    waypointDebugGroup,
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
      weather.dispose();
      car.dispose();
      for (const rival of rivals) rival.dispose();
      for (const cruiser of policeCars) cruiser.dispose();
      disposeObject3D(scene);
      disposeMaterials();
      scene.clear();
    },
  };
}

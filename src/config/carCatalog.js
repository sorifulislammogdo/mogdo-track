/**
 * Single source of truth for which Kenney car-kit assets the game uses.
 *
 * The kit ships three model formats; only `GLB format` is loaded at runtime
 * (FBX/OBJ are kept in the repo as source material but never fetched).
 * `Previews/<id>.png` are the thumbnails rendered on the start screen.
 */
const GLB_DIR = 'assets/kenney_car-kit/Models/GLB format';
const PREVIEW_DIR = 'assets/kenney_car-kit/Previews';

export const modelPath = (id) => `${GLB_DIR}/${id}.glb`;
export const previewPath = (id) => `${PREVIEW_DIR}/${id}.png`;

/** Cars the player can pick on the start screen. */
export const PLAYABLE_CARS = [
  {
    id: 'sedan',
    name: 'Sedan',
    klass: 'Street',
    bodyLength: 4.0,
    dynamics: { maxSpeed: 25, accelRate: 13.5, gripLimit: 18, maxSteerDeg: 32 },
  },
  {
    id: 'sedan-sports',
    name: 'Sedan Sport',
    klass: 'Sport',
    bodyLength: 4.1,
    dynamics: { maxSpeed: 29.5, accelRate: 16, gripLimit: 20, maxSteerDeg: 31 },
  },
  {
    id: 'hatchback-sports',
    name: 'Hot Hatch',
    klass: 'Sport',
    bodyLength: 3.7,
    dynamics: { maxSpeed: 28, accelRate: 16.5, gripLimit: 19, maxSteerDeg: 34 },
  },
  {
    id: 'race',
    name: 'GT Racer',
    klass: 'Racing',
    bodyLength: 4.3,
    dynamics: { maxSpeed: 36, accelRate: 20, gripLimit: 23, maxSteerDeg: 30, slipFactor: 0.22 },
    suspension: { spring: 36, travel: 0.05 },
  },
  {
    id: 'race-future',
    name: 'Concept X',
    klass: 'Racing',
    bodyLength: 4.4,
    dynamics: { maxSpeed: 39, accelRate: 22, gripLimit: 24, maxSteerDeg: 28, slipFactor: 0.14 },
    suspension: { spring: 40, travel: 0.04 },
  },
  {
    id: 'kart-oozi',
    name: 'Kart',
    klass: 'Kart',
    bodyLength: 2.3,
    dynamics: { maxSpeed: 21, accelRate: 17.5, gripLimit: 20, maxSteerDeg: 40, slipFactor: 0.26 },
    suspension: { spring: 44, travel: 0.03 },
  },
  {
    id: 'taxi',
    name: 'Taxi',
    klass: 'Street',
    bodyLength: 4.1,
    dynamics: { maxSpeed: 24, accelRate: 12.5, gripLimit: 17, maxSteerDeg: 32 },
  },
  {
    id: 'suv',
    name: 'SUV',
    klass: 'Off-road',
    bodyLength: 4.4,
    dynamics: { maxSpeed: 24, accelRate: 12.5, gripLimit: 15, maxSteerDeg: 33 },
    suspension: { spring: 22, travel: 0.12 },
  },
  {
    id: 'suv-luxury',
    name: 'SUV Luxury',
    klass: 'Off-road',
    bodyLength: 4.6,
    dynamics: { maxSpeed: 26, accelRate: 13.5, gripLimit: 16, maxSteerDeg: 32 },
    suspension: { spring: 24, travel: 0.11 },
  },
  {
    id: 'van',
    name: 'Van',
    klass: 'Utility',
    bodyLength: 4.5,
    dynamics: { maxSpeed: 22, accelRate: 10.5, gripLimit: 14, maxSteerDeg: 30 },
    suspension: { spring: 20, travel: 0.13 },
  },
  {
    id: 'truck',
    name: 'Truck',
    klass: 'Utility',
    bodyLength: 5.2,
    dynamics: { maxSpeed: 19.5, accelRate: 9.5, gripLimit: 12.5, maxSteerDeg: 28 },
    suspension: { spring: 18, travel: 0.14 },
  },
  {
    id: 'firetruck',
    name: 'Firetruck',
    klass: 'Emergency',
    bodyLength: 5.6,
    dynamics: { maxSpeed: 19, accelRate: 8.5, gripLimit: 12, maxSteerDeg: 27 },
    suspension: { spring: 18, travel: 0.14 },
  },
  {
    id: 'tractor',
    name: 'Tractor',
    klass: 'Novelty',
    bodyLength: 3.6,
    dynamics: { maxSpeed: 12.5, accelRate: 7.5, gripLimit: 12, maxSteerDeg: 38 },
    suspension: { spring: 16, travel: 0.16 },
  },
  {
    id: 'motorcycle',
    name: 'Motorcycle',
    klass: 'Sport',
    // Procedural bike model built in Vehicle.js (the Kenney car kit has no bike).
    procedural: 'motorcycle',
    previewId: 'kart-oozi',
    bodyLength: 2.0,
    geometry: { wheelBase: 1.36, trackWidth: 0.22, cgHeight: 0.52 },
    seats: 1,
    dynamics: {
      maxSpeed: 36, reverseSpeed: 4, accelRate: 26, brakeRate: 30, engineBrake: 5.4,
      handbrakeRate: 38, maxSteerDeg: 44, steerSpeed: 4.4, gripLimit: 23, slipFactor: 0.16,
    },
    suspension: { spring: 50, travel: 0.04 },
    // Motorcycle-specific: lean angle limits and chase-camera framing.
    motorcycle: {
      maxLeanAngle: 0.55, // radians (~31 degrees into a corner)
      leanSpeedFactor: 0.7,
      cameraHeight: 2.35,
      cameraDistance: 5.4,
      lookHeight: 1.05,
    },
  },
  {
    id: 'ambulance',
    name: 'Ambulance',
    klass: 'Emergency',
    bodyLength: 5.2,
    seats: 6,
    dynamics: { maxSpeed: 24, accelRate: 11.5, gripLimit: 14, maxSteerDeg: 30 },
    suspension: { spring: 20, travel: 0.13 },
  },
  {
    id: 'truck-flat',
    name: 'Flatbed Truck',
    klass: 'Utility',
    bodyLength: 5.4,
    dynamics: { maxSpeed: 20, accelRate: 9.5, gripLimit: 12.5, maxSteerDeg: 28 },
    suspension: { spring: 18, travel: 0.14 },
  },
  {
    id: 'delivery-flat',
    name: 'Courier Van',
    klass: 'Utility',
    bodyLength: 4.8,
    dynamics: { maxSpeed: 23, accelRate: 11.8, gripLimit: 15, maxSteerDeg: 31 },
    suspension: { spring: 22, travel: 0.12 },
  },
  {
    id: 'kart-oobi',
    name: 'Kart Turbo',
    klass: 'Kart',
    bodyLength: 2.3,
    dynamics: { maxSpeed: 22.5, accelRate: 18, gripLimit: 20, maxSteerDeg: 40, slipFactor: 0.24 },
    suspension: { spring: 44, travel: 0.03 },
  },
  // Bus / coach presets for the stop-to-stop route: long wheelbase, heavy body,
  // slow steering, soft braking. They reuse existing Kenney kit models.
  {
    id: 'garbage-truck',
    name: 'City Bus',
    klass: 'Bus',
    bodyLength: 7.4,
    geometry: { wheelBase: 4.2, trackWidth: 2.1, cgHeight: 1.05 },
    seats: 36,
    dynamics: {
      maxSpeed: 18, reverseSpeed: 5, accelRate: 6.5, brakeRate: 15, engineBrake: 3.2,
      handbrakeRate: 21, maxSteerDeg: 30, steerSpeed: 2.3, gripLimit: 11, slipFactor: 0.09,
    },
    suspension: { spring: 18, travel: 0.14 },
  },
  {
    id: 'delivery',
    name: 'Mini Bus',
    klass: 'Bus',
    bodyLength: 5.3,
    geometry: { wheelBase: 3.2, trackWidth: 1.85, cgHeight: 0.85 },
    seats: 22,
    dynamics: {
      maxSpeed: 21.5, reverseSpeed: 6, accelRate: 8.5, brakeRate: 17, engineBrake: 3.4,
      handbrakeRate: 23, maxSteerDeg: 32, steerSpeed: 2.8, gripLimit: 12.5, slipFactor: 0.12,
    },
    suspension: { spring: 22, travel: 0.12 },
  },
];

/**
 * AI opponents. `pace` is the fraction of their own top speed they aim for.
 *
 * Rival top speeds sit around the old 65 km/h player ceiling (16-20 m/s), so they
 * lead at part throttle while the faster player cars can pass them at full throttle.
 */
export const RIVAL_CARS = [
  { id: 'race', name: 'GT Racer', pace: 0.9, dynamics: { maxSpeed: 20, accelRate: 15 } },
  { id: 'race-future', name: 'Concept X', pace: 0.92, dynamics: { maxSpeed: 20.5, accelRate: 15.5 } },
  { id: 'hatchback-sports', name: 'Hot Hatch', pace: 0.86, dynamics: { maxSpeed: 19, accelRate: 14 } },
  { id: 'sedan-sports', name: 'Sport Sedan', pace: 0.85, dynamics: { maxSpeed: 19, accelRate: 13.5 } },
  { id: 'kart-oozi', name: 'Kart Racer', pace: 0.88, dynamics: { maxSpeed: 18.5, accelRate: 15 } },
  { id: 'taxi', name: 'City Taxi', pace: 0.79, dynamics: { maxSpeed: 17.5, accelRate: 11.5 } },
  { id: 'suv', name: 'SUV', pace: 0.78, dynamics: { maxSpeed: 17, accelRate: 10.5 } },
  { id: 'delivery', name: 'Mini Bus', pace: 0.77, dynamics: { maxSpeed: 17, accelRate: 10 } },
  { id: 'van', name: 'Cargo Van', pace: 0.75, dynamics: { maxSpeed: 16.5, accelRate: 9.5 } },
  { id: 'truck', name: 'Box Truck', pace: 0.72, dynamics: { maxSpeed: 16, accelRate: 9 } },
  { id: 'truck-flat', name: 'Flatbed', pace: 0.74, dynamics: { maxSpeed: 16.2, accelRate: 9.2 } },
  { id: 'firetruck', name: 'Fire Engine', pace: 0.7, dynamics: { maxSpeed: 15.8, accelRate: 8.6 } },
  { id: 'ambulance', name: 'Ambulance', pace: 0.8, dynamics: { maxSpeed: 17.2, accelRate: 11 } },
  { id: 'garbage-truck', name: 'City Bus', pace: 0.7, dynamics: { maxSpeed: 15.5, accelRate: 8.4 } },
  { id: 'sedan', name: 'Sedan', pace: 0.82, dynamics: { maxSpeed: 17.8, accelRate: 12 } },
  { id: 'suv-luxury', name: 'Lux SUV', pace: 0.81, dynamics: { maxSpeed: 17.6, accelRate: 11.5 } },
  { id: 'race', name: 'GT Racer II', pace: 0.89, dynamics: { maxSpeed: 19.6, accelRate: 14.5 } },
  { id: 'race-future', name: 'Concept X II', pace: 0.91, dynamics: { maxSpeed: 20, accelRate: 15 } },
  { id: 'hatchback-sports', name: 'Hot Hatch II', pace: 0.84, dynamics: { maxSpeed: 18.4, accelRate: 13.5 } },
  { id: 'taxi', name: 'Taxi II', pace: 0.77, dynamics: { maxSpeed: 17, accelRate: 11 } },
];

/** Default active rivals on the circuit: 16 medium, 20 high, 12 on weak devices. */
export const ACTIVE_VEHICLE_TARGET = { low: 12, medium: 16, high: 20 };

/** Trackside props, also from the kit. `radius` drives collision. */
export const PROP_KINDS = {
  cone: { id: 'cone', scale: 1.0, radius: 0.34, knockable: true, mass: 0.2 },
  coneFlat: { id: 'cone-flat', scale: 1.0, radius: 0.3, knockable: true, mass: 0.15 },
  box: { id: 'box', scale: 1.0, radius: 0.46, knockable: true, mass: 0.6 },
  tire: { id: 'debris-tire', scale: 1.0, radius: 0.36, knockable: true, mass: 0.4 },
  bumper: { id: 'debris-bumper', scale: 1.0, radius: 0.4, knockable: true, mass: 0.3 },
  spoiler: { id: 'debris-spoiler-a', scale: 1.0, radius: 0.34, knockable: true, mass: 0.25 },
};

export const DEFAULT_CAR_ID = 'sedan';

export function findPlayableCar(id) {
  return PLAYABLE_CARS.find((c) => c.id === id) ?? PLAYABLE_CARS[0];
}

/** Turns a catalog entry into a `mergeVehicleConfig` override object. */
export function carConfigOverride(entry, extra = {}) {
  return {
    model: {
      id: entry.modelId ?? entry.id,
      bodyLength: entry.bodyLength ?? 4.0,
      procedural: entry.procedural ?? null,
    },
    geometry: { ...(entry.geometry || {}), ...(extra.geometry || {}) },
    dynamics: { ...(entry.dynamics || {}), ...(extra.dynamics || {}) },
    suspension: { ...(entry.suspension || {}), ...(extra.suspension || {}) },
    lights: { ...(entry.lights || {}), ...(extra.lights || {}) },
    effects: { ...(entry.effects || {}), ...(extra.effects || {}) },
    motorcycle: entry.motorcycle ?? extra.motorcycle ?? null,
  };
}

/** Seat count used by the stop-to-stop route (cars carry a few, buses many). */
export function seatCountFor(id) {
  return findPlayableCar(id).seats ?? 4;
}

import * as THREE from 'three';

/**
 * One shared material per surface type.
 *
 * Previously every loop body did `new THREE.MeshStandardMaterial(...)` or at least a
 * fresh geometry, so the renderer saw hundreds of unique material/geometry pairs and
 * could not batch anything. Creating them once here also gives the day/night switch a
 * single place to retune surface response.
 */
export function createSceneMaterials() {
  const materials = {
    road: new THREE.MeshStandardMaterial({ color: 0x252528, roughness: 0.62, metalness: 0.04 }),
    dash: new THREE.MeshStandardMaterial({ color: 0xe0b01c, roughness: 0.4 }),
    kerbRed: new THREE.MeshStandardMaterial({ color: 0xc8392f, roughness: 0.55 }),
    kerbWhite: new THREE.MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.55 }),
    finishLight: new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.4 }),
    finishDark: new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.4 }),
    grassInfield: new THREE.MeshStandardMaterial({ color: 0x45663a, roughness: 0.95 }),
    grassOuter: new THREE.MeshStandardMaterial({ color: 0x3f5a35, roughness: 0.95 }),
    cityGround: new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.9 }),
    hill: new THREE.MeshStandardMaterial({ color: 0x47633c, roughness: 0.92 }),
    rail: new THREE.MeshStandardMaterial({ color: 0x79808a, roughness: 0.5, metalness: 0.45, side: THREE.DoubleSide }),
    post: new THREE.MeshStandardMaterial({ color: 0x565b62, roughness: 0.65, metalness: 0.2 }),
    pole: new THREE.MeshStandardMaterial({ color: 0x5b6068, roughness: 0.55, metalness: 0.35 }),
    bulb: new THREE.MeshStandardMaterial({
      color: 0xf6eed8, emissive: 0xf6eed8, emissiveIntensity: 2.6, roughness: 0.15,
    }),
    trunk: new THREE.MeshStandardMaterial({ color: 0x4e3524, roughness: 0.9 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x33602f, roughness: 0.9 }),
    leafAlt: new THREE.MeshStandardMaterial({ color: 0x3d6b33, roughness: 0.9 }),
    marker: new THREE.MeshStandardMaterial({
      color: 0x6dd4ff, emissive: 0x2a7ab0, emissiveIntensity: 2, roughness: 0.3,
    }),
  };

  /**
   * Surface tweaks per lighting preset ('day' | 'evening' | 'night'). Evening gets a
   * warm road/grass tint; night keeps the cool dark values.
   */
  function setMode(mode) {
    const id = mode === 'day' ? 'day' : (mode === 'evening' ? 'evening' : 'night');
    const palette = {
      day: { road: 0x3a3a3f, grassIn: 0x5d8a4c, grassOut: 0x587f46, hill: 0x628a50, ground: 0x4e525a, bulb: 0.3 },
      evening: { road: 0x35313a, grassIn: 0x5a7447, grassOut: 0x536b41, hill: 0x5e7448, ground: 0x4a4648, bulb: 2.1 },
      night: { road: 0x202024, grassIn: 0x45663a, grassOut: 0x3f5a35, hill: 0x47633c, ground: 0x2b2e34, bulb: 2.6 },
    }[id];
    materials.road.color.setHex(palette.road);
    materials.grassInfield.color.setHex(palette.grassIn);
    materials.grassOuter.color.setHex(palette.grassOut);
    materials.hill.color.setHex(palette.hill);
    materials.cityGround.color.setHex(palette.ground);
    materials.bulb.emissiveIntensity = palette.bulb;
  }

  /** Backwards-compatible boolean wrapper. */
  function setDarkMode(dark) {
    setMode(dark ? 'night' : 'day');
  }

  function dispose() {
    for (const material of Object.values(materials)) material.dispose();
  }

  return { materials, setMode, setDarkMode, dispose };
}

import * as THREE from 'three';
import { hideInstance, setInstance } from '../core/instancing.js';

/**
 * Visual layer for the Weaving Rush pickups: cyan octahedrons for boost and green
 * torus rings for shield. Two InstancedMeshes, two shared materials; consumed pickups
 * are scaled to zero and come back when the core field respawns them.
 */
export function createPickupFieldVisual(scene, core) {
  const boostGeom = new THREE.OctahedronGeometry(0.75, 0);
  const shieldGeom = new THREE.TorusGeometry(0.62, 0.18, 8, 18);
  const boostMat = new THREE.MeshStandardMaterial({
    color: 0x5fe3ff,
    emissive: 0x1d8fc4,
    emissiveIntensity: 1.5,
    roughness: 0.3,
    metalness: 0.3,
  });
  const shieldMat = new THREE.MeshStandardMaterial({
    color: 0x7dffa8,
    emissive: 0x1f9a55,
    emissiveIntensity: 1.4,
    roughness: 0.35,
    metalness: 0.2,
  });

  const items = core.pickups;
  const byType = { boost: [], shield: [] };
  items.forEach((item, index) => {
    (byType[item.type] ?? byType.boost).push(index);
  });

  function makeMesh(type, geometry, material) {
    const list = byType[type];
    if (!list.length) return null;
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    mesh.name = `pickups-${type}`;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);
    return mesh;
  }

  const meshes = {
    boost: makeMesh('boost', boostGeom, boostMat),
    shield: makeMesh('shield', shieldGeom, shieldMat),
  };
  const slotOf = new Map();
  for (const type of Object.keys(byType)) {
    byType[type].forEach((itemIndex, slot) => slotOf.set(itemIndex, { type, slot }));
  }

  let spin = 0;

  function update(frameDt) {
    spin += Math.min(frameDt, 0.1) * 1.8;
    for (const [itemIndex, item] of items.entries()) {
      const where = slotOf.get(itemIndex);
      const mesh = where ? meshes[where.type] : null;
      if (!mesh) continue;
      if (item.active) {
        const bob = Math.sin(spin * 1.4 + item.phase) * 0.18;
        setInstance(mesh, where.slot, {
          x: item.x,
          y: item.y + bob,
          z: item.z,
          rotationY: spin + item.phase,
          rotationX: where.type === 'shield' ? Math.PI * 0.5 : 0.35,
          scale: { x: 1, y: 1, z: 1 },
        });
      } else {
        hideInstance(mesh, where.slot);
      }
    }
    for (const mesh of Object.values(meshes)) {
      if (mesh) mesh.instanceMatrix.needsUpdate = true;
    }
  }

  return {
    meshes,
    update,
    dispose() {
      for (const mesh of Object.values(meshes)) mesh?.removeFromParent();
      boostGeom.dispose();
      shieldGeom.dispose();
      boostMat.dispose();
      shieldMat.dispose();
    },
  };
}

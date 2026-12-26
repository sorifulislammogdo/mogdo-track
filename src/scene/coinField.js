import * as THREE from 'three';
import { hideInstance, setInstance } from '../core/instancing.js';

/**
 * Visual layer for collectible coins: one InstancedMesh, one shared gold material.
 * Hidden coins are scaled to zero, so a pickup costs one matrix write. Coins respawn
 * in place after the core coin field reactivates them.
 */
export function createCoinFieldVisual(scene, core) {
  const geometry = new THREE.CylinderGeometry(0.55, 0.55, 0.1, 16);
  geometry.rotateX(Math.PI / 2); // stand the coin up, face along Z
  const material = new THREE.MeshStandardMaterial({
    color: 0xffcf3f,
    emissive: 0xb8790a,
    emissiveIntensity: 1.2,
    metalness: 0.6,
    roughness: 0.28,
  });

  const mesh = new THREE.InstancedMesh(geometry, material, core.coins.length);
  mesh.name = 'coins';
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(mesh);

  let spin = 0;
  const visible = new Uint8Array(core.coins.length).fill(1);

  function update(frameDt) {
    spin += Math.min(frameDt, 0.1) * 2.2;
    let dirty = false;
    for (let i = 0; i < core.coins.length; i++) {
      const coin = core.coins[i];
      if (coin.active) {
        const bob = Math.sin(spin * 1.6 + coin.phase) * 0.12;
        setInstance(mesh, i, {
          x: coin.x,
          y: coin.y + bob,
          z: coin.z,
          rotationY: spin + coin.phase,
          scale: { x: 1, y: 1, z: 1 },
        });
        if (!visible[i]) { visible[i] = 1; dirty = true; }
      } else if (visible[i]) {
        hideInstance(mesh, i);
        visible[i] = 0;
        dirty = true;
      }
    }
    // Rotation changes every frame while any coin is up; the flag is cheap to set.
    mesh.instanceMatrix.needsUpdate = true;
    if (dirty) mesh.computeBoundingSphere();
  }

  return {
    mesh,
    update,
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}

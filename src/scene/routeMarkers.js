import * as THREE from 'three';

/**
 * 3D bus-stop markers for the stop-to-stop route.
 *
 * One shared geometry set, one small material per stop (so the next stop can glow
 * amber while served stops dim to green), and a light pillar that makes the pickup
 * point readable from far away at night.
 */
const COLORS = {
  pending: 0x6dd4ff,
  active: 0xffb449,
  served: 0x7ee787,
};

export function addRouteMarkers(scene, stops) {
  const group = new THREE.Group();
  group.name = 'route-markers';

  const poleGeom = new THREE.CylinderGeometry(0.07, 0.09, 3.4, 8);
  const signGeom = new THREE.BoxGeometry(1.25, 0.7, 0.12);
  const padGeom = new THREE.RingGeometry(3.2, 3.7, 36);
  padGeom.rotateX(-Math.PI / 2);
  const beamGeom = new THREE.CylinderGeometry(0.35, 1.0, 7, 12, 1, true);

  const entries = stops.map((stop) => {
    const material = new THREE.MeshStandardMaterial({
      color: COLORS.pending,
      emissive: COLORS.pending,
      emissiveIntensity: 1.6,
      roughness: 0.35,
    });
    const padMaterial = new THREE.MeshBasicMaterial({
      color: COLORS.pending,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beamMaterial = new THREE.MeshBasicMaterial({
      color: COLORS.pending,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const root = new THREE.Group();
    root.position.set(stop.x, 0, stop.z);

    const pole = new THREE.Mesh(poleGeom, material);
    pole.position.set(stop.markerX - stop.x, 1.7, stop.markerZ - stop.z);
    pole.castShadow = true;
    root.add(pole);

    const sign = new THREE.Mesh(signGeom, material);
    sign.position.set(stop.markerX - stop.x, 3.4, stop.markerZ - stop.z);
    sign.castShadow = false;
    root.add(sign);

    const pad = new THREE.Mesh(padGeom, padMaterial);
    pad.position.y = 0.09;
    pad.renderOrder = 1;
    root.add(pad);

    const beam = new THREE.Mesh(beamGeom, beamMaterial);
    beam.position.y = 3.5;
    beam.renderOrder = 1;
    root.add(beam);

    group.add(root);
    return { root, material, padMaterial, beamMaterial, pad, beam, state: 'pending' };
  });

  scene.add(group);

  function setActive(index) {
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const stop = stops[i];
      const next = i === index ? 'active' : (stop.served ? 'served' : 'pending');
      if (entry.state === next) continue;
      entry.state = next;
      const color = COLORS[next];
      entry.material.color.setHex(color);
      entry.material.emissive.setHex(color);
      entry.material.emissiveIntensity = next === 'active' ? 2.6 : (next === 'served' ? 0.4 : 1.4);
      entry.padMaterial.color.setHex(color);
      entry.padMaterial.opacity = next === 'active' ? 0.85 : (next === 'served' ? 0.2 : 0.5);
      entry.beamMaterial.color.setHex(color);
      entry.beamMaterial.opacity = next === 'active' ? 0.2 : 0.08;
    }
  }

  let pulse = 0;
  function update(frameDt, activeIndex = -1) {
    pulse += frameDt;
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (i === activeIndex) {
        const scale = 1 + Math.sin(pulse * 4) * 0.06;
        entry.pad.scale.set(scale, 1, scale);
        entry.pad.rotation.y = pulse * 0.3;
      } else {
        entry.pad.scale.set(1, 1, 1);
      }
    }
  }

  function dispose() {
    for (const geom of [poleGeom, signGeom, padGeom, beamGeom]) geom.dispose();
    for (const entry of entries) {
      entry.material.dispose();
      entry.padMaterial.dispose();
      entry.beamMaterial.dispose();
    }
    group.removeFromParent();
  }

  return { group, setActive, update, dispose };
}

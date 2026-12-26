/**
 * Geometry / material / texture disposal.
 *
 * Walks an Object3D subtree once, collects every unique resource, and disposes each
 * one exactly once. Used on unload / full cleanup so WebGL memory returns to baseline.
 */
export function disposeObject3D(root) {
  if (!root) return { geometries: 0, materials: 0, textures: 0 };
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();

  const collectMaterial = (material) => {
    if (!material || materials.has(material)) return;
    materials.add(material);
    for (const value of Object.values(material)) {
      if (value && value.isTexture) textures.add(value);
    }
  };

  root.traverse((node) => {
    if (node.geometry) geometries.add(node.geometry);
    if (Array.isArray(node.material)) node.material.forEach(collectMaterial);
    else collectMaterial(node.material);
  });

  for (const geometry of geometries) geometry.dispose();
  for (const texture of textures) texture.dispose();
  for (const material of materials) material.dispose();
  return { geometries: geometries.size, materials: materials.size, textures: textures.size };
}

import * as THREE from 'three';

/**
 * Compute an accurate world-space bounding box for both static meshes and quantized SkinnedMeshes.
 * Plain THREE.Box3.setFromObject() reads unskinned vertex attributes, which are shifted when a GLB
 * uses KHR_mesh_quantization (offset baked into inverseBindMatrices), causing characters to sink!
 */
export function computeSkinnedBox3(root: THREE.Object3D): THREE.Box3 {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const meshBox = new THREE.Box3();
  root.traverse((obj) => {
    const sm = obj as THREE.SkinnedMesh;
    if (sm.isSkinnedMesh && sm.skeleton) {
      sm.skeleton.update();
      sm.computeBoundingBox();
      if (sm.boundingBox && !sm.boundingBox.isEmpty()) {
        meshBox.copy(sm.boundingBox).applyMatrix4(sm.matrixWorld);
        box.union(meshBox);
      }
      return;
    }
    const m = obj as THREE.Mesh;
    if (m.isMesh && m.geometry) {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      if (m.geometry.boundingBox && !m.geometry.boundingBox.isEmpty()) {
        meshBox.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld);
        box.union(meshBox);
      }
    }
  });
  return box.isEmpty() ? new THREE.Box3().setFromObject(root) : box;
}

/**
 * Normalize the Blender "PaletteMaterial" exports used by every character GLB in this
 * project (Ibu Kos, Pak Budi, mahasiswa, ojol, ...). Those materials ship without
 * metallic/roughness factors, so glTF defaults (metallic 1) fall through to the
 * metallic-roughness texture and skin/cloth can render like polished metal.
 * Clamp palette materials to a soft cloth/skin range; authored materials (Daster
 * rough 0.8, Sarong 0.85, glossy eyes, metal cookware) keep their values.
 * Materials are shared with the cached template, so this is idempotent.
 */
export function normalizeCharacterPaletteMaterials(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (mat instanceof THREE.MeshStandardMaterial && /palette/i.test(mat.name)) {
        mat.metalness = 0;
        mat.roughness = Math.max(mat.roughness, 0.55);
      }
    }
  });
}

/**
 * If a GLB texture fails to load (CSP, 404, decode error) the material stays plain white.
 * Give such materials a sensible fallback color based on what they represent.
 */
export function applyTextureFallbacks(root: THREE.Object3D) {
  const rules: [RegExp, number][] = [
    [/hair|beard|brow|mustache/, 0x2a1d17],
    [/eye|pupil|iris/, 0x181412],
    [/skin|face|head|hand|ear|neck/, 0xd9a066],
    [/shirt|top|torso|jacket|dress|batik/, 0x4f7cac],
    [/pant|short|leg|jean|skirt/, 0x2f3b4a],
    [/shoe|sneaker|sandal|foot|boot/, 0x1f2937],
    [/hat|cap|peci|helmet/, 0x334155],
  ];
  let texturedMaterials = 0;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (mat instanceof THREE.MeshStandardMaterial && mat.map) texturedMaterials++;
    }
  });
  // If at least one texture loaded, plain white materials are intentional: leave them alone.
  if (texturedMaterials > 0) return;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
      if (mat.map || mat.vertexColors || mat.color.getHex() !== 0xffffff) continue;
      const key = `${mesh.name} ${mat.name}`.toLowerCase();
      const hit = rules.find(([re]) => re.test(key));
      mat.color.setHex(hit ? hit[1] : 0xb08968);
    }
  });
}

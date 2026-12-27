import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Hanya perabot baru yang statis & bukan interactable. Material, UV dan flag
// shadow dipertahankan; panggil sekali saat renovasi, bukan di render loop.
export function batchOwnerHouseAnnex(root: THREE.Group): void {
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert();
  const transform = new THREE.Matrix4();
  const batches = new Map<string, THREE.Mesh[]>();
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || Array.isArray(obj.material) || obj.material.transparent) return;
    if (obj.geometry.morphAttributes.position?.length || obj.geometry.morphAttributes.normal?.length) return;
    const key = [
      obj.material.uuid, obj.castShadow, obj.receiveShadow, Boolean(obj.geometry.index),
      Object.keys(obj.geometry.attributes).sort().join('/'),
    ].join('|');
    const list = batches.get(key);
    if (list) list.push(obj);
    else batches.set(key, [obj]);
  });
  for (const meshes of batches.values()) {
    if (meshes.length < 2) continue;
    const first = meshes[0];
    const pieces = meshes.map((mesh) => {
      transform.multiplyMatrices(inverse, mesh.matrixWorld);
      return mesh.geometry.clone().applyMatrix4(transform);
    });
    const merged = mergeGeometries(pieces);
    for (const piece of pieces) piece.dispose();
    if (!merged) continue;
    const batch = new THREE.Mesh(merged, first.material);
    batch.castShadow = first.castShadow;
    batch.receiveShadow = first.receiveShadow;
    for (const mesh of meshes) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
    root.add(batch);
  }
}

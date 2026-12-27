import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Gabung bagian statis di dalam satu grup sebelum tag interaksi. Material, UV dan flag
// shadow dipertahankan; panggil sekali saat renovasi, bukan di render loop.
export function batchOwnerHouseParts(root: THREE.Group): void {
  batchStaticParts(root, 'annex');
}

// Template kamar masih dimiliki loader dan belum diklon. Hanya gabungkan
// bagian datar tanpa transform agar atribut vertex tetap persis seperti GLB.
export function batchRoomFurniture(root: THREE.Group): void {
  batchStaticParts(root, 'room');
}

const identity = new THREE.Matrix4();

function isStaticRoomPart(mesh: THREE.Mesh, root: THREE.Group): boolean {
  return (
    mesh.parent === root && mesh.children.length === 0 && mesh.visible &&
    mesh.name !== 'Plane001' && mesh.matrix.equals(identity) &&
    !(mesh instanceof THREE.SkinnedMesh) && !(mesh instanceof THREE.InstancedMesh) &&
    !mesh.morphTargetInfluences && mesh.renderOrder === 0
  );
}

// Static, non-interactive children only. Source boxes may be shared with other rooms.
export function batchStaticFurniture(root: THREE.Group): void {
  root.traverse(obj => { if (obj instanceof THREE.Mesh) obj.castShadow = false; });
  batchStaticParts(root, 'annex', false);
}

// Simpan geometri lokal untuk penyuntingan. Saat bermain hanya batch yang terlihat.
export function batchDecor(root: THREE.Group): () => void {
  const sources: THREE.Mesh[] = [];
  const merged: THREE.Mesh[] = [];
  batchStaticParts(root, 'annex', true, { sources, merged });
  return () => {
    for (const mesh of sources) mesh.visible = true;
    for (const mesh of merged) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
  };
}

function batchStaticParts(root: THREE.Group, mode: 'room' | 'annex', disposeSources = true,
  editable?: { sources: THREE.Mesh[]; merged: THREE.Mesh[] }): void {
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert();
  const transform = new THREE.Matrix4();
  const batches = new Map<string, THREE.Mesh[]>();
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || obj instanceof THREE.InstancedMesh || Array.isArray(obj.material) || obj.material.transparent) return;
    if (mode === 'room' && !isStaticRoomPart(obj, root)) return;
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
    const pieces = mode === 'room' ? meshes.map(mesh => mesh.geometry) : meshes.map((mesh) => {
      transform.multiplyMatrices(inverse, mesh.matrixWorld);
      return mesh.geometry.clone().applyMatrix4(transform);
    });
    const merged = mergeGeometries(pieces);
    if (mode === 'annex') {
      for (const piece of pieces) piece.dispose();
    }
    if (!merged) continue;
    const batch = new THREE.Mesh(merged, first.material);
    batch.castShadow = first.castShadow;
    batch.receiveShadow = first.receiveShadow;
    for (const mesh of meshes) {
      if (editable) {
        mesh.visible = false;
        editable.sources.push(mesh);
      } else mesh.removeFromParent();
      if (disposeSources) mesh.geometry.dispose();
    }
    editable?.merged.push(batch);
    root.add(batch);
  }
}

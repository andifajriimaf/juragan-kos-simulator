import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Only the small, static, gate-owned instance sets. Keep each portal separate
 * and leave regular meshes available for individual camera occlusion fades. */
export function batchLakeGate(gate: THREE.Group): void {
  const groups = new Map<string, THREE.InstancedMesh[]>();
  for (const mesh of gate.children) {
    if (!(mesh instanceof THREE.InstancedMesh) || !mesh.userData.noOcclusion ||
        mesh.instanceColor || Array.isArray(mesh.material) || mesh.material.transparent) continue;
    const key = [mesh.material.id, mesh.castShadow, mesh.receiveShadow].join('/');
    const group = groups.get(key) ?? [];
    group.push(mesh);
    groups.set(key, group);
  }

  const matrix = new THREE.Matrix4();
  for (const meshes of groups.values()) {
    if (meshes.length < 2) continue;
    const parts: THREE.BufferGeometry[] = [];
    for (const mesh of meshes) {
      mesh.updateMatrix();
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        parts.push(mesh.geometry.clone().applyMatrix4(matrix.premultiply(mesh.matrix)));
      }
    }
    const geometry = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    if (!geometry) continue;

    const first = meshes[0];
    const batch = new THREE.Mesh(geometry, first.material);
    batch.castShadow = first.castShadow;
    batch.receiveShadow = first.receiveShadow;
    batch.userData.noOcclusion = true;
    gate.add(batch);
    for (const mesh of meshes) {
      gate.remove(mesh);
      mesh.dispose();
      mesh.geometry.dispose();
    }
  }
}

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Only for dedicated, non-interactive assemblies. Never cross a moving joint
// (e.g. the umbrella crown must still scale independently of the handle).
export function batchRigidChildren(parent: THREE.Group): void {
  const buckets = new Map<string, THREE.Mesh[]>();
  for (const part of parent.children) {
    if (!(part instanceof THREE.Mesh) || part instanceof THREE.SkinnedMesh ||
        part.children.length || !part.visible || Array.isArray(part.material) ||
        part.material.transparent || part.morphTargetInfluences ||
        (part instanceof THREE.InstancedMesh && part.instanceColor)) continue;
    const key = [part.material.uuid, part.castShadow, part.receiveShadow, part.renderOrder,
      !!part.userData.noOcclusion, !!part.geometry.index,
      Object.keys(part.geometry.attributes).sort().join('/')].join('|');
    const bucket = buckets.get(key);
    if (bucket) bucket.push(part);
    else buckets.set(key, [part]);
  }
  const transform = new THREE.Matrix4();
  const retired = new Set<THREE.BufferGeometry>();
  for (const parts of buckets.values()) {
    if (parts.length < 2) continue;
    const pieces: THREE.BufferGeometry[] = [];
    for (const part of parts) {
      if (part.matrixAutoUpdate) part.updateMatrix();
      if (part instanceof THREE.InstancedMesh) {
        for (let i = 0; i < part.count; i++) {
          part.getMatrixAt(i, transform);
          pieces.push(part.geometry.clone().applyMatrix4(transform.premultiply(part.matrix)));
        }
      } else {
        pieces.push(part.geometry.clone().applyMatrix4(part.matrix));
      }
    }
    const geometry = mergeGeometries(pieces);
    for (const piece of pieces) piece.dispose();
    if (!geometry) continue;
    const first = parts[0];
    const batch = new THREE.Mesh(geometry, first.material);
    batch.castShadow = first.castShadow;
    batch.receiveShadow = first.receiveShadow;
    batch.renderOrder = first.renderOrder;
    if (first.userData.noOcclusion) batch.userData.noOcclusion = true;
    for (const part of parts) {
      parent.remove(part);
      if (part instanceof THREE.InstancedMesh) part.dispose();
      if (!part.geometry.userData.shared) retired.add(part.geometry);
    }
    parent.add(batch);
  }
  parent.traverse(part => {
    if (part instanceof THREE.Mesh) retired.delete(part.geometry);
  });
  for (const geometry of retired) geometry.dispose();
}

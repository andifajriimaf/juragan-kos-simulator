import * as THREE from 'three';
import type { KosShadowVolume } from './kosShadowVolume.ts';

// The fixed stall was exported as skinned primitives. Require identity at
// every vertex in the actual pose, including any GLB quantization offsets.
function rigid(mesh: THREE.SkinnedMesh, transform: THREE.Matrix4): boolean {
  const rig = mesh.skeleton;
  const { skinIndex, skinWeight, position } = mesh.geometry.attributes;
  if (mesh.children.length || mesh.bindMode !== THREE.AttachedBindMode ||
      mesh.morphTargetInfluences?.length || rig?.bones.length !== 1 || !rig.bones[0] ||
      !skinIndex || !skinWeight || skinIndex.count !== position.count || skinWeight.count !== position.count ||
      rig.boneTexture || !(mesh.matrixWorld.determinant() > 0)) return false;
  transform.copy(mesh.bindMatrixInverse).multiply(rig.bones[0].matrixWorld)
    .multiply(rig.boneInverses[0]).multiply(mesh.bindMatrix);
  for (let i = 0; i < 16; i++) {
    if (!(Math.abs(transform.elements[i] - (i % 5 ? 0 : 1)) < 1e-9)) return false;
  }
  for (let i = 0; i < position.count; i++) {
    if (skinIndex.getX(i) !== 0 || skinWeight.getX(i) !== 1 || skinWeight.getY(i) !== 0 ||
        skinWeight.getZ(i) !== 0 || skinWeight.getW(i) !== 0) return false;
  }
  return true;
}

export function prepareStall(model: THREE.Group, volume?: KosShadowVolume): void {
  model.updateMatrixWorld(true);
  const transform = new THREE.Matrix4();
  const pieces: THREE.SkinnedMesh[] = [];
  model.traverse(node => {
    if (node instanceof THREE.SkinnedMesh && rigid(node, transform)) pieces.push(node);
  });
  for (const part of pieces) {
    const parent = part.parent!;
    const mesh = new THREE.Mesh(part.geometry, part.material).copy(part, false);
    // Keep original geometry, material, maps and sibling order.
    const index = parent.children.indexOf(part);
    parent.remove(part);
    parent.add(mesh);
    parent.children.splice(index, 0, parent.children.pop()!);
    if (!volume) continue;
    const geometry = mesh.geometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const box = new THREE.Box3();
    const original = mesh.intersectsFrustum;
    mesh.intersectsFrustum = view => {
      if (!original.call(mesh, view)) return false;
      if (mesh.geometry !== geometry || !geometry.boundingBox || !(view instanceof THREE.Frustum)) return true;
      box.copy(geometry.boundingBox).applyMatrix4(mesh.matrixWorld).expandByScalar(0.04);
      return view.intersectsBox(box) &&
        (view !== volume.sun.shadow.getFrustum() || volume.keepExteriorPose(box));
    };
  }
}

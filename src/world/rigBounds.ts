import * as THREE from 'three';

// Three tests a SkinnedMesh's own local sphere against each render camera.
// A moving character can extend a full arm or stride beyond idle bounds.
// Convert once, never skin vertices each frame or hide the interaction root.
export function setRigBounds(root: THREE.Group, height: number): void {
  root.updateWorldMatrix(true, true);
  const center = new THREE.Vector3(0, height * 0.5, 0).applyMatrix4(root.matrixWorld);
  const inverse = new THREE.Matrix4();
  root.traverse(part => {
    if (!(part instanceof THREE.SkinnedMesh)) return;
    inverse.copy(part.matrixWorld).invert();
    part.boundingSphere = new THREE.Sphere(center.clone(), height * 0.95).applyMatrix4(inverse);
    part.frustumCulled = true;
  });
}

// Bound the current pose using the vertices influenced by each bone. Skinning
// blends those transformed points, so their union's AABB encloses the result.
export function poseBounds(mesh: THREE.SkinnedMesh) {
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  const { bones, boneInverses } = mesh.skeleton;
  const boxes = bones.map(() => new THREE.Box3());
  const point = new THREE.Vector3();
  const vertex = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    vertex.fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix);
    for (let j = 0; j < 4; j++) {
      if (skinWeight.getComponent(i, j) === 0) continue;
      const bone = skinIndex.getComponent(i, j);
      boxes[bone].expandByPoint(point.copy(vertex).applyMatrix4(boneInverses[bone]));
    }
  }
  // Bone transforms are affine. Transform a box using its center and
  // absolute linear matrix times half-extents, instead of eight corners.
  const parts = boxes.flatMap((box, i) => box.isEmpty() ? [] : [{
    bone: bones[i],
    center: box.getCenter(new THREE.Vector3()),
    half: box.getSize(new THREE.Vector3()).multiplyScalar(0.5),
  }]);
  const center = new THREE.Vector3(), radius = new THREE.Vector3();
  const body = new THREE.Box3();
  return () => {
    body.makeEmpty();
    for (const part of parts) {
      const matrix = part.bone.matrixWorld;
      const e = matrix.elements, h = part.half;
      center.copy(part.center).applyMatrix4(matrix);
      radius.set(
        Math.abs(e[0])*h.x + Math.abs(e[4])*h.y + Math.abs(e[8])*h.z,
        Math.abs(e[1])*h.x + Math.abs(e[5])*h.y + Math.abs(e[9])*h.z,
        Math.abs(e[2])*h.x + Math.abs(e[6])*h.y + Math.abs(e[10])*h.z,
      );
      body.min.min(point.subVectors(center, radius));
      body.max.max(point.addVectors(center, radius));
    }
    return body.expandByScalar(0.025);
  };
}

import * as THREE from 'three';

type Part = { index: number; center: THREE.Vector3; half: THREE.Vector3 };
type Template = { bind: THREE.Matrix4; inverses: THREE.Matrix4[]; parts: Part[] };

// SkeletonUtils clones and near/far detail levels use the same vertex weights.
// Keep only bind-space data here. The animated bones belong to each clone.
const templates = new WeakMap<THREE.BufferGeometry, Template>();

function influenceBoxes(mesh: THREE.SkinnedMesh): Part[] {
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  const { bones, boneInverses } = mesh.skeleton;
  const cached = templates.get(mesh.geometry);
  if (cached?.inverses === boneInverses && cached.bind.equals(mesh.bindMatrix)) return cached.parts;
  const boxes = bones.map(() => new THREE.Box3());
  const point = new THREE.Vector3(), vertex = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    vertex.fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix);
    for (let j = 0; j < 4; j++) {
      if (skinWeight.getComponent(i, j) === 0) continue;
      const bone = skinIndex.getComponent(i, j);
      boxes[bone].expandByPoint(point.copy(vertex).applyMatrix4(boneInverses[bone]));
    }
  }
  const parts = boxes.flatMap((box, index) => box.isEmpty() ? [] : [{
    index,
    center: box.getCenter(new THREE.Vector3()),
    half: box.getSize(new THREE.Vector3()).multiplyScalar(0.5),
  }]);
  templates.set(mesh.geometry, { bind: mesh.bindMatrix.clone(), inverses: boneInverses, parts });
  return parts;
}

// For an affine transform the AABB half-extents are |linear matrix| * half.
export function transformHalf(out: THREE.Vector3, matrix: THREE.Matrix4, h: THREE.Vector3) {
  const e = matrix.elements;
  return out.set(
    Math.abs(e[0])*h.x + Math.abs(e[4])*h.y + Math.abs(e[8])*h.z,
    Math.abs(e[1])*h.x + Math.abs(e[5])*h.y + Math.abs(e[9])*h.z,
    Math.abs(e[2])*h.x + Math.abs(e[6])*h.y + Math.abs(e[10])*h.z,
  );
}

// The weighted skin position lies inside the union's AABB, even at full stride.
export function poseBounds(mesh: THREE.SkinnedMesh) {
  const parts = influenceBoxes(mesh);
  const { bones } = mesh.skeleton;
  const radius = new THREE.Vector3();
  const body = new THREE.Box3();
  return () => {
    body.makeEmpty();
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const matrix = bones[part.index].matrixWorld;
      // Bone transforms are affine. Accumulate extrema without projecting
      // through homogeneous coordinates or writing intermediate points.
      const e = matrix.elements, c = part.center;
      const x = e[0]*c.x + e[4]*c.y + e[8]*c.z + e[12];
      const y = e[1]*c.x + e[5]*c.y + e[9]*c.z + e[13];
      const z = e[2]*c.x + e[6]*c.y + e[10]*c.z + e[14];
      transformHalf(radius, matrix, part.half);
      body.min.x = Math.min(body.min.x, x - radius.x);
      body.min.y = Math.min(body.min.y, y - radius.y);
      body.min.z = Math.min(body.min.z, z - radius.z);
      body.max.x = Math.max(body.max.x, x + radius.x);
      body.max.y = Math.max(body.max.y, y + radius.y);
      body.max.z = Math.max(body.max.z, z + radius.z);
    }
    return body.expandByScalar(0.025);
  };
}

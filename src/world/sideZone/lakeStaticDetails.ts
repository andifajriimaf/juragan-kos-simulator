import * as THREE from 'three';

export type Placement = [x: number, y: number, z: number, width?: number, height?: number, depth?: number, yaw?: number];

/** One static batch per shape/material. Built only when the zone opens. */
export function addLakeBatch(
  parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material,
  placements: readonly Placement[], castShadow = true,
): THREE.InstancedMesh {
  const batch = new THREE.InstancedMesh(geometry, material, placements.length);
  const matrix = new THREE.Matrix4();
  const scale = new THREE.Vector3();
  placements.forEach(([x, y, z, w = 1, h = 1, d = 1, yaw = 0], i) => {
    matrix.makeRotationY(yaw).scale(scale.set(w, h, d)).setPosition(x, y, z);
    batch.setMatrixAt(i, matrix);
  });
  batch.castShadow = castShadow;
  batch.receiveShadow = true;
  // All placement transforms are baked into instance matrices. The parent
  // may still move; only this batch's constant LOCAL matrix is frozen.
  batch.updateMatrix();
  batch.matrixAutoUpdate = false;
  parent.add(batch);
  return batch;
}

export function lakeStone(): THREE.BufferGeometry {
  const stone = new THREE.CylinderGeometry(0.42, 0.5, 1, 9);
  const positions = stone.getAttribute('position');
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    const factor = 1 + 0.09 * Math.sin(8 * x + 6 * z);
    positions.setX(i, x * factor);
    positions.setZ(i, z * factor);
  }
  stone.computeVertexNormals();
  return stone;
}

/** Smooth, irregular river stones; identical topology and shared across instances. */
export function riverStone(radius: number, detail = 1): THREE.BufferGeometry {
  const geometry = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / radius, y = pos.getY(i) / radius, z = pos.getZ(i) / radius;
    const shape = 1 + 0.09 * Math.sin(3.2 * x + 2.4 * z) * Math.cos(3.7 * y);
    pos.setXYZ(i, radius * (x * shape + 0.06 * y), radius * y * shape, radius * z * shape);
    normal.setXYZ(i, x, y, z);
  }
  return geometry;
}

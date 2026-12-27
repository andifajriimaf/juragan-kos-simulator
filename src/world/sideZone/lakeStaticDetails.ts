import * as THREE from 'three';

export type Placement = [x: number, y: number, z: number, width?: number, height?: number, depth?: number, yaw?: number];

/** One static batch per shape/material. Built only when the zone opens. */
export function addLakeBatch(
  parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material,
  placements: readonly Placement[], castShadow = true,
): void {
  const batch = new THREE.InstancedMesh(geometry, material, placements.length);
  const matrix = new THREE.Matrix4();
  const scale = new THREE.Vector3();
  placements.forEach(([x, y, z, w = 1, h = 1, d = 1, yaw = 0], i) => {
    matrix.makeRotationY(yaw).scale(scale.set(w, h, d)).setPosition(x, y, z);
    batch.setMatrixAt(i, matrix);
  });
  batch.castShadow = castShadow;
  batch.receiveShadow = true;
  parent.add(batch);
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

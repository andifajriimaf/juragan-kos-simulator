import * as THREE from 'three';

interface Row {
  fronts: THREE.Group[];
  batches: THREE.InstancedMesh[];
  transforms: THREE.Matrix4[][];
  mask: number;
}

// Each floor has its own visibility parent. Only fixed parts repeat; room
// numbers and interactive door pivots stay independent of the instances.
export class RoomFrontRows {
  private readonly rows = new Map<THREE.Object3D, Row>();

  mount(parent: THREE.Object3D, front: THREE.Group, parts: THREE.Mesh[]) {
    let row = this.rows.get(parent);
    if (!row) {
      const batches = parts.map(part => {
        const batch = new THREE.InstancedMesh(part.geometry, part.material, 3);
        batch.castShadow = part.castShadow;
        batch.receiveShadow = part.receiveShadow;
        batch.count = 0;
        parent.add(batch);
        return batch;
      });
      row = { fronts: [], batches, transforms: [], mask: 0 };
      this.rows.set(parent, row);
    }
    // Nonstandard layouts/materials can still render as individual meshes.
    if (row.fronts.length >= 3 || parts.length !== row.batches.length || parts.some((p, i) =>
      p.geometry !== row.batches[i].geometry || p.material !== row.batches[i].material)) return;

    front.updateMatrix();
    row.transforms.push(parts.map(part => {
      part.updateMatrix();
      part.removeFromParent();
      return new THREE.Matrix4().multiplyMatrices(front.matrix, part.matrix);
    }));
    row.fronts.push(front);
    this.refresh(row);
    return row.batches;
  }

  sync() {
    this.rows.forEach(refreshVisible);
  }

  private refresh(row: Row) {
    // Bounds are computed once for the complete row and remain conservative
    // when the camera hides individual fronts.
    refreshVisible(row);
    for (const batch of row.batches) batch.computeBoundingSphere();
  }

  // disposeObject3D owns the instance buffers along with the rest of the scene.
  clear() {
    this.rows.clear();
  }
}

function refreshVisible(row: Row) {
  let mask = 0;
  for (let i = 0; i < row.fronts.length; i++) {
    if (row.fronts[i].visible) mask |= 1 << i;
  }
  if (mask === row.mask) return;
  row.mask = mask;
  for (let part = 0; part < row.batches.length; part++) {
    const batch = row.batches[part];
    let count = 0;
    for (let i = 0; i < row.fronts.length; i++) {
      if (mask & (1 << i)) batch.setMatrixAt(count++, row.transforms[i][part]);
    }
    batch.count = count;
    batch.instanceMatrix.needsUpdate = true;
  }
}

import * as THREE from 'three';

// Keep each pick target in the original hierarchy. Only the batch draws.
// All resources belong to the same parent and are released by disposeObject3D.
export class StarterWeeds {
  private readonly batch: THREE.InstancedMesh;
  private readonly pickMaterial = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, visible: false });
  private readonly spots: { id: string; group: THREE.Group }[] = [];

  constructor(parent: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material, capacity: number) {
    this.batch = new THREE.InstancedMesh(geometry, material, capacity);
    this.batch.name = 'kos-starter-weeds';
    this.batch.count = 0;
    this.batch.userData.noOcclusion = true;
    parent.add(this.batch);
  }

  add(id: string, group: THREE.Group): void {
    group.add(new THREE.Mesh(this.batch.geometry, this.pickMaterial));
    group.updateMatrix();
    this.batch.setMatrixAt(this.batch.count++, group.matrix);
    this.batch.parent?.add(group);
    this.spots.push({ id, group });
  }

  sync(active: boolean, pulled?: readonly string[]): void {
    let changed = false;
    for (const { id, group } of this.spots) {
      const visible = active && !pulled?.includes(id);
      if (visible !== group.visible) {
        group.visible = visible;
        changed = true;
      }
    }
    if (!changed) return;
    let count = 0;
    for (const { group } of this.spots) {
      if (group.visible) this.batch.setMatrixAt(count++, group.matrix);
    }
    this.batch.count = count;
    this.batch.visible = count > 0;
    this.batch.instanceMatrix.needsUpdate = true;
    this.batch.boundingSphere = null;
  }
}

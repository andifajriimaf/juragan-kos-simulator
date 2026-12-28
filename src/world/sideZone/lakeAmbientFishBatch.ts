import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

interface SilhouetteTemplate {
  group: THREE.Group;
  tailPivot: THREE.Group;
}

/** Three existing underwater silhouettes: rigid body/fins and moving tail
 * each have one instanced batch. All transforms reuse preallocated scratch. */
export class LakeAmbientFishBatch {
  readonly group = new THREE.Group();
  private readonly body: THREE.InstancedMesh;
  private readonly tail: THREE.InstancedMesh;
  private readonly tailPivot: THREE.Vector3;
  private readonly bodyMatrix = new THREE.Matrix4();
  private readonly tailMatrix = new THREE.Matrix4();
  private readonly scale = new THREE.Vector3();

  constructor(template: SilhouetteTemplate, material: THREE.Material, count: number) {
    this.group.name = 'lake_ambient_fish';
    this.group.visible = false;
    this.tailPivot = template.tailPivot.position.clone();
    template.group.updateMatrixWorld(true);
    const bodyParts: THREE.BufferGeometry[] = [];
    const tailParts: THREE.BufferGeometry[] = [];
    const sourceGeometries = new Set<THREE.BufferGeometry>();
    template.group.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const source = object.geometry;
      sourceGeometries.add(source);
      const geometry = source.index ? source.toNonIndexed() : source.clone();
      // Basic silhouette has no texture or vertex color.
      geometry.deleteAttribute('uv');
      const isTail = object.parent === template.tailPivot;
      geometry.applyMatrix4(isTail ? object.matrix : object.matrixWorld);
      (isTail ? tailParts : bodyParts).push(geometry);
    });
    const bodyGeometry = mergeGeometries(bodyParts);
    const tailGeometry = mergeGeometries(tailParts);
    for (const part of [...bodyParts, ...tailParts, ...sourceGeometries]) part.dispose();
    if (!bodyGeometry || !tailGeometry) throw new Error('Invalid lake fish silhouette template');
    this.body = new THREE.InstancedMesh(bodyGeometry, material, count);
    this.tail = new THREE.InstancedMesh(tailGeometry, material, count);
    this.body.name = 'lake_fish_bodies';
    this.tail.name = 'lake_fish_tails';
    for (const batch of [this.body, this.tail]) {
      batch.renderOrder = -1;
      batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      // Entire swimming routes plus fish extents, no per-frame bounds rebuild.
      batch.boundingSphere = new THREE.Sphere(new THREE.Vector3(8.8, 0.045, -2.5), 6);
      this.group.add(batch);
    }
  }

  setPose(index: number, x: number, y: number, z: number, yaw: number, tailYaw: number): void {
    this.bodyMatrix.makeRotationY(yaw).scale(this.scale.setScalar(0.72 + index * 0.12)).setPosition(x, y, z);
    this.body.setMatrixAt(index, this.bodyMatrix);
    this.tailMatrix.makeRotationY(tailYaw).setPosition(this.tailPivot).premultiply(this.bodyMatrix);
    this.tail.setMatrixAt(index, this.tailMatrix);
  }

  finishUpdate(): void {
    this.body.instanceMatrix.needsUpdate = true;
    this.tail.instanceMatrix.needsUpdate = true;
  }
}

import * as THREE from 'three';
import { ColoredParts } from './coloredParts.ts';

function doorGeometry(vip: boolean) {
  const parts = new ColoredParts();
  parts.box(vip ? 0x49786e : 0x81a68b, 1, 2.12, 0.08, 0.5, 1.06, 0);
  for (const side of [-1, 1]) {
    const facing = side < 0 ? Math.PI : 0;
    parts.add(new THREE.PlaneGeometry(0.78, 1.86).rotateY(facing),
      vip ? 0x659482 : 0x99b799, 0.5, 1.06, side * 0.041);
    for (let i = 0; i < 4; i++) {
      parts.add(new THREE.PlaneGeometry(0.54, 0.031).rotateY(facing),
        0x365d54, 0.5, 1.59 + i * 0.075, side * 0.044);
    }
    parts.add(new THREE.SphereGeometry(0.052, 6, 3), 0xf4bc63, 0.86, 1, side * 0.072);
  }
  return parts.finish();
}

const hidden = new THREE.Matrix4().makeScale(0, 0, 0);

/** Keep a normal box for interaction and camera rays. During an occlusion
 * fade only that door switches back to its individual translucent panel. */
class DoorPivot extends THREE.Group {
  private readonly row: THREE.InstancedMesh;
  private readonly slot: number;
  private readonly hit: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>;
  private angle = NaN;
  private fading = false;

  constructor(row: THREE.InstancedMesh, vip: boolean) {
    super();
    this.row = row;
    this.slot = row.count++;
    const mat = new THREE.MeshStandardMaterial({ color: vip ? 0x49786e : 0x81a68b, visible: false });
    this.hit = new THREE.Mesh(new THREE.BoxGeometry(1, 2.12, 0.08), mat);
    this.hit.position.set(0.5, 1.06, 0);
    this.add(this.hit);
  }

  override updateMatrixWorld(force?: boolean) {
    super.updateMatrixWorld(force);
    const fading = this.hit.material.transparent;
    if (this.angle === this.rotation.y && this.fading === fading) return;
    this.angle = this.rotation.y;
    this.fading = fading;
    this.hit.material.visible = fading;
    this.row.setMatrixAt(this.slot, fading ? hidden : this.matrix);
    this.row.instanceMatrix.needsUpdate = true;
  }
}

export function createBathDoor(parent: THREE.Object3D, vip: boolean, x: number, y: number, z: number) {
  let row = parent.children.find((child): child is THREE.InstancedMesh =>
    child instanceof THREE.InstancedMesh && child.name === 'bath-door-row' && child.count < 3);
  if (!row) {
    row = new THREE.InstancedMesh(doorGeometry(vip),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65 }), 3);
    row.name = 'bath-door-row';
    row.count = 0;
    row.castShadow = row.receiveShadow = true;
    row.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // Bound the complete swing, independent of the initial angle.
    row.boundingSphere = new THREE.Sphere();
    parent.add(row);
  }
  const pivot = new DoorPivot(row, vip);
  pivot.position.set(x, y, z);
  row.boundingSphere!.union(new THREE.Sphere(new THREE.Vector3(x, y + 1.06, z), 1.5));
  pivot.updateMatrixWorld();
  return pivot;
}

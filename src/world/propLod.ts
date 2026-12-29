import * as THREE from 'three';
import { batchRigidChildren } from './rigidBatches.ts';

// The normal third-person camera sits about 3.3 m behind the player. Start on
// the compact level until the first camera pass, with 12% hysteresis on return.
export function addPropLod(parent: THREE.Group, near: THREE.Group, far: THREE.Group, distance: number) {
  const lod = new THREE.LOD();
  near.visible = false;
  lod.addLevel(near, 0);
  lod.addLevel(far, distance, 0.12);
  parent.add(lod);
}

// Build both geometries once. Only rigid meshes that share a batch with a
// changing part need a second transform. Materials and textures stay shared.
export class PropLod {
  private readonly compact = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();

  private readonly distance: number;

  constructor(distance: number) { this.distance = distance; }

  geometry(build: (compact: boolean) => THREE.BufferGeometry) {
    const near = build(false);
    this.compact.set(near, build(true));
    return near;
  }

  // Call separately for each pivot after placing its parts, before animation.
  batch(parent: THREE.Group) {
    const materials = new Set<THREE.Material>();
    for (const part of parent.children) {
      if (part instanceof THREE.Mesh && this.compact.has(part.geometry)) materials.add(part.material);
    }
    const near = new THREE.Group();
    const far = new THREE.Group();
    for (const part of [...parent.children]) {
      if (!(part instanceof THREE.Mesh) || !materials.has(part.material)) continue;
      const reduced = part.clone(false);
      reduced.geometry = this.compact.get(part.geometry) ?? part.geometry;
      near.add(part);
      far.add(reduced);
    }
    batchRigidChildren(parent);
    if (!near.children.length) return;
    batchRigidChildren(near);
    batchRigidChildren(far);
    addPropLod(parent, near, far, this.distance);
  }
}

import * as THREE from 'three';
import { ColoredParts, cushion } from './coloredParts.ts';
import type { WalkableRigRef } from './sideBusinessAnimSystem.ts';

// A washable cloth tote with stitched handles, folded clothes and a paper tag.
export function deliveryBag(slot: number) {
  const bag = new THREE.Group();
  const p = new ColoredParts();
  const color = [0x368c85, 0xb55c46, 0x6578a6][slot % 3];
  p.add(cushion(0.39, 0.25, 0.25), color, 0, -0.028, 0);
  p.add(cushion(0.35, 0.045, 0.21), 0xffdec0, 0, 0.108, 0);
  p.add(cushion(0.31, 0.045, 0.19), 0xf8f0df, -0.01, 0.141, 0);
  for (const z of [-0.128, 0.128]) {
    p.add(new THREE.TorusGeometry(0.089, 0.014, 4, 10, Math.PI), 0xf7ce91, 0, 0.106, z);
    for (const x of [-0.089, 0.089]) p.box(0xf7ce91, 0.026, 0.24, 0.012, x, -0.01, z);
  }
  p.box(0xfff6d7, 0.112, 0.078, 0.014, 0, 0, 0.128);
  bag.add(new THREE.Mesh(p.finish(), new THREE.MeshStandardMaterial({vertexColors: true})));
  return bag;
}

export interface Exchange {
  bag: THREE.Group;
  phase: number;
  giving: number;
  phone: boolean;
  waiting: boolean;
}

export function stepCustomer(e: Exchange, rig: WalkableRigRef | null | undefined, moving: boolean,
  nearby: boolean, dt: number, elapsed: number) {
  const phone = nearby && e.waiting && !moving && e.giving <= 0 && (elapsed + e.phase) % 10 < 3.8;
  if (rig && phone !== e.phone) {
    e.phone = phone;
    rig.setHoldingPhone?.(phone);
  }
  if (e.giving > 0) {
    e.giving = Math.max(0, e.giving - dt);
    const t = 1 - e.giving / 0.38;
    e.bag.position.set(0, 0.86 + t * 0.22, 0.34 + t * 0.36);
    e.bag.scale.setScalar(Math.min(1, (1 - t) * 3));
    if (!e.giving) e.bag.visible = false;
  } else if (e.bag.visible) {
    carryMotion(e.bag, moving && nearby, elapsed, 0.86, 0.34);
  }
}

export function carryMotion(prop: THREE.Object3D, moving: boolean, elapsed: number, y: number, z: number) {
  const sway = moving ? Math.sin(elapsed * 6.4) : 0;
  prop.position.set(0.014 * sway, y + 0.022 * sway * sway, z);
  prop.rotation.z = sway * 0.038;
}

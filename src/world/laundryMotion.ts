import * as THREE from 'three';
import type { LaundryMachineState, LaundryState } from '../types.ts';
import { laundryTarget } from '../game/core/laundryGuide.ts';
import { makeCanvasTexture } from './kosUtils.ts';

interface Doors {
  body: THREE.Mesh;
  open: THREE.Mesh;
  lower: THREE.Mesh;
  upper: THREE.Mesh;
  last?: LaundryMachineState['status'];
  time: number;
  mode: 'load' | 'transfer' | 'unload';
}
const doors = new WeakMap<THREE.Object3D, Doors>();
const hints = new WeakMap<THREE.Object3D, THREE.Sprite>();

// The closed cabinet stays a single draw. Swap in the hinged parts only during a transfer.
export function bindDoors(group: THREE.Group, body: THREE.Mesh, shell: THREE.BufferGeometry,
  hatch: THREE.BufferGeometry, radius: number) {
  const open = new THREE.Mesh(shell, body.material);
  const lower = new THREE.Mesh(hatch, body.material);
  const upper = new THREE.Mesh(hatch, body.material);
  lower.position.set(-radius, 0.45, 0.354);
  upper.position.set(-radius, 1.38, 0.354);
  open.visible = lower.visible = upper.visible = false;
  group.add(open, lower, upper);
  doors.set(group, { body, open, lower, upper, time: 0, mode: 'load' });
}

function swing(t: number) {
  return t <= 0 || t >= 1 ? 0 : -1.28 * Math.sin(Math.PI * t) ** 2;
}

export function stepDoors(group: THREE.Object3D, status: LaundryMachineState['status'], dt: number, nearby: boolean) {
  const d = doors.get(group);
  if (!d) return;
  if (d.last !== status) {
    if (nearby && d.last && (status === 'prep_wash' || (status === 'washing' && d.last === 'idle') || status === 'drying' || (d.last === 'done' && status === 'idle'))) {
      d.mode = status === 'prep_wash' || status === 'washing' ? 'load' : status === 'drying' ? 'transfer' : 'unload';
      d.time = 1.12;
    }
    if (status === 'washing' && d.last === 'prep_wash' && d.time > 0) d.time = Math.min(0.44, d.time);
    d.last = status;
  }
  if (d.time <= 0) return;
  d.time = nearby ? Math.max(0, d.time - dt) : 0;
  const t = 1 - d.time / 1.12;
  d.body.visible = d.time === 0;
  d.open.visible = d.lower.visible = d.upper.visible = !d.body.visible;
  d.lower.rotation.y = d.mode === 'unload' ? 0 : swing(d.mode === 'transfer' ? t / 0.7 : t);
  d.upper.rotation.y = d.mode === 'load' ? 0 : swing(d.mode === 'transfer' ? (t - 0.3) / 0.7 : t);
}

export function bindLaundryHint(first: THREE.Group) {
  const map = makeCanvasTexture(96, 96, ctx => {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(19, 34);
    ctx.lineTo(48, 61);
    ctx.lineTo(77, 34);
    ctx.strokeStyle = '#123d38';
    ctx.lineWidth = 23;
    ctx.stroke();
    ctx.strokeStyle = '#95ffdb';
    ctx.lineWidth = 13;
    ctx.stroke();
  });
  const marker = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false }));
  marker.visible = false;
  marker.scale.setScalar(0.55);
  first.add(marker);
  hints.set(first, marker);
}

export function stepHint(towers: readonly {group: THREE.Object3D}[], l: LaundryState, lux: boolean,
  inside: boolean, elapsed: number) {
  const first = towers[0]?.group;
  if (!first) return;
  const marker = hints.get(first);
  if (!marker) return;
  marker.visible = false;
  if (!inside) return;
  const target = laundryTarget(l);
  let x: number, z: number, y = 1.5;
  if (typeof target === 'number' && towers[target]) {
    const tower = towers[target].group;
    x = tower.position.x;
    z = tower.position.z + 0.64;
    y = 2.61;
  } else if (target === 'iron') {
    x = lux ? 4.24 : 1.78;
    z = lux ? -0.9 : 0.42;
  } else if (target === 'stain') {
    x = lux ? -0.45 : 0.48;
    z = lux ? -1.24 : 1.85;
  } else return; // The customer badge marks pickup and payment.
  marker.visible = true;
  marker.position.set(x - first.position.x, y + 0.055 * Math.sin(elapsed * 3.6), z - first.position.z);
}

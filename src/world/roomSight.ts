import * as THREE from 'three';
import { shown } from './kosSunBatch.ts';

// Match the opaque pieces in cozyRoomFront. Never treat the glass or the
// entire doorway as opaque. Even a closed door has a 2.5 mm reveal on
// either side of the panel, between its edge and the wooden jamb.
export function behindFront(body: THREE.Box3, eye: THREE.Vector3, x: number, y: number, z: number): boolean {
  if (eye.z <= z + 0.2 || body.max.z >= z - 0.2) return false;
  let left = Infinity, right = -Infinity;
  for (let i = 0; i < 2; i++) {
    const t = (eye.z - z) / (eye.z - (i ? body.max.z : body.min.z));
    const bottom = eye.y + (body.min.y - eye.y) * t - y;
    const top = eye.y + (body.max.y - eye.y) * t - y;
    if (bottom < 0.19 || top > 2.25) return false;
    left = Math.min(left, eye.x + (body.min.x - eye.x) * t - x);
    right = Math.max(right, eye.x + (body.max.x - eye.x) * t - x);
  }
  // The window starts at +0.83. Leave room for floating point error.
  if (left < -1.99 || right > 0.82) return false;
  for (let side = -1; side <= 1; side += 2) {
    const seam = 0.52125 * side;
    if (right < seam - 0.003 || left > seam + 0.003) continue;
    // At an oblique angle the ray must hit the 90 mm thick door or
    // the deeper jamb. For a nearly head-on view keep the original draw.
    if (Math.abs(eye.x - x - seam) < 0.08 * (eye.z - z) + 0.003) return false;
  }
  return true;
}

function opaque(mesh: THREE.Mesh, scene: THREE.Scene, batched = false) {
  const m = mesh.material;
  return !Array.isArray(m) && m.visible && !m.transparent && m.opacity === 1 && !m.alphaTest &&
    m.depthWrite && m.colorWrite && !m.clippingPlanes?.length && mesh.layers.mask === 1 &&
    (batched || shown(mesh, scene));
}

export class RoomSight {
  hidden = false;
  phone?: THREE.Object3D;
  private readonly origin = new THREE.Vector3();
  private readonly expected = new THREE.Matrix4();
  private readonly pivot: THREE.Object3D;
  private readonly front: THREE.Group;
  private readonly wall: THREE.InstancedMesh;
  private readonly frame: THREE.InstancedMesh;
  private readonly door: THREE.Mesh;

  constructor(front: THREE.Group, wall: THREE.InstancedMesh, frame: THREE.InstancedMesh,
              pivot: THREE.Object3D, door: THREE.Mesh) {
    this.front = front;
    this.wall = wall;
    this.frame = frame;
    this.pivot = pivot;
    this.door = door;
    this.origin.copy(front.position);
    this.expected.makeTranslation(this.origin.x, this.origin.y + 1.22, this.origin.z);
  }

  covers(scene: THREE.Scene, eye: THREE.Vector3, near: THREE.Plane, body: THREE.Box3, packed?: readonly THREE.Mesh[]): boolean {
    const { front, wall, frame, door, pivot, origin } = this;
    if (!front.visible || !pivot.visible || Math.abs(pivot.rotation.y) > 1e-6 ||
        !behindFront(body, eye, origin.x, origin.y, origin.z)) return false;
    const e = this.expected.elements, d = door.matrixWorld.elements;
    for (let i = 0; i < 16; i++) if (Math.abs(e[i] - d[i]) > 1e-5) return false;
    const n = near.normal;
    if (near.distanceToPoint(origin) < 2 * Math.abs(n.x) + 3.3 * Math.abs(n.y) + 0.2) return false;
    // The camera pass temporarily hides a source when its instance is drawn.
    // A packed frame still blocks the view. An actual cutaway never does.
    return wall.count > 0 && frame.count > 0 && opaque(wall, scene) &&
      opaque(frame, scene, !frame.visible && packed?.includes(frame)) &&
      opaque(door, scene, !door.visible && packed?.includes(door));
  }
}

export const roomFronts = new WeakMap<THREE.Group, RoomSight>();
export const seatedViews = new WeakMap<THREE.Object3D, RoomSight>();

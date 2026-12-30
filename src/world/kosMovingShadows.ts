import * as THREE from 'three';

const LIMIT = 32;
const PAD = 1.5;
// Exterior kos receivers (including both blocks and laundry) start near
// -0.2 m. Do not use this envelope for interiors or other maps.
const FLOOR = -5;

function sameAxes(a: THREE.Matrix4, b: THREE.Matrix4): boolean {
  for (let i = 0; i < 12; i++) {
    if (!(Math.abs(a.elements[i] - b.elements[i]) < 1e-6)) return false;
  }
  return true;
}

// All omitted poses share one padded camera volume. Track that validity
// region instead of walking a list of animated poses on every cached frame.
export class KosMovingShadows {
  private readonly previous = new THREE.Matrix4();
  private readonly projection = new THREE.Matrix4();
  private readonly cached = new THREE.Matrix4();
  private readonly lastPlayer = new THREE.Vector3();
  private readonly eye = new THREE.Vector3();
  private readonly offset = new THREE.Vector3();
  private camera?: THREE.Camera;
  private moving = false;
  private omitted = false;
  private remaining = 0;

  prepare(map: THREE.WebGLShadowMap, camera: THREE.Camera, player?: THREE.Vector3): void {
    this.remaining = 0;
    const world = camera.matrixWorld;
    const eye = this.eye.setFromMatrixPosition(world);
    const step = player?.distanceToSquared(this.lastPlayer) ?? 0;
    const travel = this.offset.setFromMatrixPosition(this.previous).sub(eye);
    const walking = player && this.camera === camera && step > 0.002 ** 2 && step < 1 &&
      player.y >= -0.5 && Math.abs(player.y - this.lastPlayer.y) < 1e-5 &&
      travel.add(player).sub(this.lastPlayer).lengthSq() < 0.0001 &&
      sameAxes(world, this.previous) && this.projection.equals(camera.projectionMatrix);
    // Restore once before a turn, zoom, floor change or stop. Reserve 5 cm
    // for floating point drift when translating without rotating.
    if (this.omitted && (!walking || !sameAxes(world, this.cached) ||
        eye.distanceToSquared(this.offset.setFromMatrixPosition(this.cached)) > (PAD - 0.05) ** 2)) {
      map.needsUpdate = true;
    }
    if (map.autoUpdate || map.needsUpdate) {
      this.omitted = false;
      if (walking && this.moving) {
        this.remaining = LIMIT;
        this.cached.copy(world);
      }
    }
    this.moving = !!walking;
    this.camera = player ? camera : undefined;
    if (player) this.lastPlayer.copy(player);
    this.previous.copy(world);
    this.projection.copy(camera.projectionMatrix);
  }

  // Clip the swept pose box against all six planes using the furthest
  // corner on each axis. Touching the padded boundary counts as visible.
  keep(box: THREE.Box3, view: THREE.Frustum, ray: THREE.Vector3, margin: number): boolean {
    if (!this.remaining || !(box.min.y >= FLOOR)) return true;
    this.remaining--;
    const pad = margin + PAD;
    if (poseReachesView(box, view, ray, pad)) return true;
    this.omitted = true;
    return false;
  }
}

// Only valid in the kos exterior, with a downward sun and every possible
// receiver above FLOOR. Extend all six planes by the full filter radius.
export function poseReachesView(box: THREE.Box3, view: THREE.Frustum, ray: THREE.Vector3, pad: number): boolean {
  if (!(ray.y <= -0.8) || !(box.min.y >= FLOOR)) return true;
  let enter = 0;
  let leave = (box.max.y + pad - FLOOR) / -ray.y;
  for (let i = 0; i < 6; i++) {
    const plane = view.planes[i], n = plane.normal;
    const distance = plane.constant + pad +
      n.x * (n.x > 0 ? box.max.x : box.min.x) +
      n.y * (n.y > 0 ? box.max.y : box.min.y) +
      n.z * (n.z > 0 ? box.max.z : box.min.z);
    const speed = n.dot(ray);
    if (speed > 0) enter = Math.max(enter, -distance / speed);
    else if (speed < 0) leave = Math.min(leave, -distance / speed);
    else if (distance < 0) leave = -1;
    if (leave < enter) return false;
  }
  return true;
}

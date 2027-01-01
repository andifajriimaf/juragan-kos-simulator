import * as THREE from 'three';

export function easeShot(x: number) {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

// Orbit around the counter instead of cutting through the canopy from a reverse angle.
export class WarungCamera {
  private readonly origin = new THREE.Vector3();
  private readonly orientation = new THREE.Quaternion();
  private readonly pivot = new THREE.Vector3(4.75, 1.02, 20.46);
  private readonly target = new THREE.Vector3();
  private readonly start = new THREE.Spherical();
  private readonly end = new THREE.Spherical();
  private readonly pos = new THREE.Vector3();
  private readonly startLook = new THREE.Vector3();
  private fov = 35;
  private cam!: THREE.PerspectiveCamera;
  private offset = 1;
  private dining = 0;
  private progress = 0;
  private steady = false;
  begin(cam: THREE.PerspectiveCamera, steady: boolean) {
    this.cam = cam;
    this.steady = steady;
    this.origin.copy(cam.position);
    this.orientation.copy(cam.quaternion);
    this.fov = cam.fov;
    this.start.setFromVector3(this.pos.subVectors(cam.position, this.pivot));
    this.startLook.set(0, 0, -this.start.radius).applyQuaternion(this.orientation).add(cam.position);
    this.offset = 1;
    this.dining = this.progress = 0;
  }
  update(dt: number, menu: boolean, dining: boolean, seat: number, leave: boolean) {
    const cam = this.cam;
    this.progress = THREE.MathUtils.clamp(
      this.progress + ((leave ? -1 : 1) * dt) / (this.steady ? 0.38 : 1.08),
      0,
      1,
    );
    const w = easeShot(this.progress);
    const blend = 1 - Math.exp(-dt * (this.steady ? 18 : 5.8));
    this.offset += ((menu ? 1 : 0) - this.offset) * blend;
    this.dining += ((dining ? 1 : 0) - this.dining) * blend;
    const d = this.dining;
    const a = 0.61 + (seat < 21.4 ? -0.15 : 0.37) * d;
    const radius = (5.05 - 1.02 * d) * Math.max(1, 1.56 / cam.aspect);
    const pan =
      cam.aspect < 1
        ? 0
        : this.offset * radius * Math.tan(THREE.MathUtils.degToRad(16)) * Math.min(0.43 * cam.aspect, 0.97);
    this.target.set(
      4.75 + 0.76 * d - pan * Math.cos(a),
      1.02 - 0.055 * d - (cam.aspect < 1 ? 0.72 * this.offset : 0),
      20.46 + (seat - 20.46) * d - pan * Math.sin(a),
    );
    this.pos.set(Math.sin(a) * radius, 0.82 + 0.02 * d, -Math.cos(a) * radius).add(this.target);
    this.end.setFromVector3(this.pos.subVectors(this.pos, this.pivot));
    const delta = this.end.theta - this.start.theta;
    const arc = Math.atan2(Math.sin(delta), Math.cos(delta));
    const pitch =
      THREE.MathUtils.lerp(this.start.phi, this.end.phi, w) - Math.abs(arc) * 0.12 * Math.sin(Math.PI * w);
    cam.position
      .setFromSphericalCoords(
        THREE.MathUtils.lerp(this.start.radius, this.end.radius, w),
        Math.max(0.03, pitch),
        this.start.theta + arc * w,
      )
      .add(this.pivot);
    cam.lookAt(this.pos.lerpVectors(this.startLook, this.target, w));
    const fov = THREE.MathUtils.lerp(this.fov, 32, w);
    if (cam.fov !== fov) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    return this.progress;
  }
  restore() {
    this.cam.position.copy(this.origin);
    this.cam.quaternion.copy(this.orientation);
    this.cam.fov = this.fov;
    this.cam.updateProjectionMatrix();
  }
}

import { KosMovingShadows, poseReachesView } from './kosMovingShadows.ts';
import { KosScene } from './kosScene.ts';
import * as THREE from 'three';

// A directional shadow can reach the screen even when the caster is behind
// the camera. Clip the entire swept sphere, without assuming a ground height.
export function reachesView(view: THREE.Frustum, sphere: THREE.Sphere, ray: THREE.Vector3, margin: number): boolean {
  let enter = 0, leave = Infinity;
  for (let i = 0; i < 6; ++i) {
    const plane = view.planes[i];
    const distance = plane.distanceToPoint(sphere.center) + sphere.radius + margin;
    const speed = plane.normal.dot(ray);
    if (speed === 0) {
      if (distance < 0) return false;
    } else if (speed > 0) enter = Math.max(enter, -distance / speed);
    else leave = Math.min(leave, -distance / speed);
    if (leave < enter) return false;
  }
  return true;
}

// Only the Kos sun owns this frustum. The normal Three light-volume test
// still runs first. Retain the omitted volumes at the pose of the cached
// shadow map so turning or zooming can invalidate it before exposing a gap.
export class KosShadowVolume {
  private readonly motion = new KosMovingShadows();
  private readonly skipped = Array.from({ length: 384 }, () => new THREE.Sphere());
  private count = 0;
  private readonly poses = Array.from({ length: 32 }, () => new THREE.Box3());
  private poseCount = 0;
  private exterior = false;
  private readonly ray = new THREE.Vector3();
  private readonly view = new THREE.Frustum();
  private readonly capture = new THREE.Frustum();
  private readonly lastAxis = new THREE.Vector3();
  private previousCamera?: THREE.Camera;
  private readonly matrix = new THREE.Matrix4();
  private active = false;
  private margin = 0;
  readonly sun: THREE.DirectionalLight;
  readonly dispose: () => void;

  constructor(sun: THREE.DirectionalLight, scene: THREE.Scene, player?: THREE.Object3D) {
    this.sun = sun;
    const lightView = sun.shadow.getFrustum();
    const original = lightView.intersectsSphere;
    const previous = scene.onBeforeRender;
    const volume = this;
    scene.onBeforeRender = function (renderer, world, camera, geometry, material, group) {
      const exterior = scene instanceof KosScene && !scene.inOwnerRoom && !scene.overrideMaterial &&
        !renderer.clippingPlanes?.length && player?.parent === scene && sun.parent === scene;
      volume.prepare(sun, renderer.shadowMap, camera, exterior ? player?.position : undefined);
      previous.call(this, renderer, world, camera, geometry, material, group);
    };
    lightView.intersectsSphere = sphere => original.call(lightView, sphere) && this.keepCaster(sphere);
    this.dispose = () => {
      lightView.intersectsSphere = original;
      scene.onBeforeRender = previous;
    };
  }

  // A tighter animated pose must participate in the same cache invalidation
  // as static meshes, even when the rig disables Three's sphere culling.
  keepCaster(sphere: THREE.Sphere): boolean {
    if (!this.active || this.count === this.skipped.length ||
        reachesView(this.capture, sphere, this.ray, this.margin + 1.5)) return true;
    this.skipped[this.count++].copy(sphere);
    return false;
  }

  get highSun(): boolean { return this.active && this.ray.y <= -0.8; }

  keepPose(box: THREE.Box3): boolean {
    return !this.highSun || this.motion.keep(box, this.view, this.ray, this.margin);
  }

  // A stationary camera, orbit or sprint zoom may not qualify for the
  // translation-only cache. Store a bounded snapshot of omitted casters
  // and revalidate their swept shadows before reusing the map.
  keepExteriorPose(box: THREE.Box3): boolean {
    if (!this.highSun || !this.exterior || this.poseCount >= this.poses.length ||
        poseReachesView(box, this.capture, this.ray, this.margin + 1.5)) return true;
    this.poses[this.poseCount++].copy(box);
    return false;
  }

  private prepare(sun: THREE.DirectionalLight, map: THREE.WebGLShadowMap, camera: THREE.Camera,
                  player?: THREE.Vector3): void {
    const shadow = sun.shadow;
    const supported = sun.castShadow && map.enabled && map.type === THREE.PCFShadowMap &&
      camera instanceof THREE.PerspectiveCamera && !('isArrayCamera' in camera);
    this.active = false;
    this.exterior = !!player && camera.layers.mask === 1;
    if (this.poseCount && (!supported || !this.exterior)) {
      map.needsUpdate = true;
      this.poseCount = 0;
    }
    if (this.count && !supported) {
      map.needsUpdate = true;
      this.count = 0;
    }
    this.motion.prepare(map, camera, supported && camera.layers.mask === 1 ? player : undefined);
    if (!supported || !this.exterior) this.previousCamera = undefined;
    if (!supported) return;
    this.view.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    // During an orbit, include extra casters on the leading side only.
    // Keep the actual view unchanged for revalidation, including a reversal
    // or a camera cut. Prediction can only add shadows, never hide one.
    const e = camera.matrixWorld.elements;
    const turn = this.previousCamera === camera ? this.lastAxis.x * e[8] +
      this.lastAxis.y * e[9] + this.lastAxis.z * e[10] : 0;
    this.lastAxis.setFromMatrixColumn(camera.matrixWorld, 0);
    this.previousCamera = this.exterior ? camera : undefined;
    if (!map.autoUpdate && !map.needsUpdate) {
      for (let i = 0; i < this.poseCount; i++) {
        if (poseReachesView(this.poses[i], this.view, this.ray, this.margin)) {
          map.needsUpdate = true;
          break;
        }
      }
      for (let i = 0; !map.needsUpdate && i < this.count; i++) {
        if (reachesView(this.view, this.skipped[i], this.ray, this.margin)) {
          map.needsUpdate = true;
          break;
        }
      }
    }
    if (!map.autoUpdate && !map.needsUpdate) return;
    this.capture.copy(this.view);
    const speed = Math.abs(turn);
    if (speed > 0.003 && speed < 0.25) {
      // Project roughly four frames of angular travel at a 20 m radius.
      this.capture.planes[turn < 0 ? 0 : 1].constant += Math.min(5, speed * 80);
    }
    this.poseCount = this.count = 0;
    this.ray.subVectors(sun.target.position, sun.position).normalize();
    const c = shadow.camera;
    const texel = Math.max((c.right - c.left) / shadow.mapSize.x, (c.top - c.bottom) / shadow.mapSize.y) / c.zoom;
    // Pad for the full PCF kernel, depth offset and normal bias.
    this.margin = 2 * (shadow.radius + 2) * texel + Math.abs(shadow.normalBias) + Math.abs(shadow.bias) * (c.far - c.near);
    this.active = this.ray.lengthSq() > 0;
  }
}

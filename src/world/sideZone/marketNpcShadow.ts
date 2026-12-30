import { hiddenByShop, marketPoseBoxes } from './marketVisibility.ts';
import { shadowInView } from './marketCaster.ts';
import { SkinnedMesh, Box3, PerspectiveCamera, Scene, Frustum, Matrix4, Vector3, type Camera, type Object3D } from 'three';

// Walkers cross the sidewalk and sellers turn into their shops. Allow about three
// updates per second at 1.1–1.3 m/s. Camera passes reset the distance.
const WALKER_SHADOW_STEP = 0.4;

// The market sun is fixed at (16,28,18). Allow 4 m of vertical travel
// from the top of the rig to below street level, plus room for PCF taps,
// animation and camera motion between shadow updates.
export class MarketNpcShadow {
  private camera?: PerspectiveCamera;
  private readonly eye = new Vector3();
  private readonly swept = new Box3();
  private readonly corner = new Vector3();
  private readonly measures = new WeakMap<Object3D, () => Box3>();
  private readonly fallback = new WeakSet<Object3D>();

  private reachesView(group: Object3D): boolean {
    if (!this.intersects(group.position)) return false;
    let measure = this.measures.get(group);
    if (!measure && !this.fallback.has(group)) {
      let skins = 0;
      group.traverse(part => {
        if (part instanceof SkinnedMesh) {
          skins++;
          measure = marketPoseBoxes.get(part);
        }
      });
      if (measure && skins === 1) this.measures.set(group, measure);
      else { this.fallback.add(group); return true; }
    }
    if (!measure) return true;
    const box = measure();
    if (!shadowInView(this.view, box, this.corner)) return false;
    // Outside the street, reject only a fully hidden body AND its entire shadow.
    if (!this.camera || !(group.parent instanceof Scene) || group.parent.overrideMaterial ||
        (this.eye.z >= 3 && this.eye.z <= 18)) return true;
    const drop = Math.max(0, box.max.y + 0.15);
    this.swept.copy(box).expandByScalar(0.35);
    this.swept.min.x -= drop * 16 / 28;
    this.swept.min.y -= drop;
    this.swept.min.z -= drop * 18 / 28;
    return !hiddenByShop(group.parent, this.camera, this.eye, this.swept);
  }
  private readonly view = new Frustum();
  private readonly projection = new Matrix4();
  private readonly end = new Vector3();
  private readonly hidden: Object3D[] = [];

  begin(camera: Camera): void {
    this.camera = camera instanceof PerspectiveCamera && !('isArrayCamera' in camera) ? camera : undefined;
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.view.setFromProjectionMatrix(this.projection);
  }

  intersects(feet: Vector3): boolean {
    this.end.set(feet.x - 4 * 16 / 28, feet.y, feet.z - 4 * 18 / 28);
    for (const plane of this.view.planes) {
      if (plane.distanceToPoint(feet) < -3 && plane.distanceToPoint(this.end) < -3) return false;
    }
    return true;
  }

  private readonly suppress = (object: Object3D): void => {
    if ('isSkinnedMesh' in object && object.isSkinnedMesh && object.castShadow) {
      object.castShadow = false;
      this.hidden.push(object);
    }
  };

  private readonly lastFeet = new Vector3();
  private readonly renderedX = new Map<Object3D, number>();
  private readonly renderedZ = new Map<Object3D, number>();
  private rainChanged = false;

  invalidateRain(): void {
    this.rainChanged = true;
  }

  prepare(group: Object3D, refresh: boolean): boolean {
    if (!refresh) {
      const x = this.renderedX.get(group);
      // A late-loaded rig, returning seller or previously omitted caster.
      if (x === undefined) return group.visible && this.reachesView(group);
      if (this.rainChanged) return true;
      const z = this.renderedZ.get(group) ?? group.position.z;
      const dx = group.position.x - x;
      const dz = group.position.z - z;
      if (group.visible && dx * dx + dz * dz < WALKER_SHADOW_STEP * WALKER_SHADOW_STEP) return false;
      // Keep the last footprint until a camera turn clears a deferred shadow.
      this.lastFeet.set(x, group.position.y, z);
      return this.intersects(this.lastFeet) || (group.visible && this.intersects(group.position));
    }
    if (!group.visible) return false;
    if (this.reachesView(group)) {
      this.renderedX.set(group, group.position.x);
      this.renderedZ.set(group, group.position.z);
    } else {
      group.traverse(this.suppress);
    }
    return false;
  }

  reset(): void {
    this.renderedX.clear();
    this.renderedZ.clear();
    this.rainChanged = false;
  }

  restore(): void {
    for (const mesh of this.hidden) mesh.castShadow = true;
    this.hidden.length = 0;
  }
}

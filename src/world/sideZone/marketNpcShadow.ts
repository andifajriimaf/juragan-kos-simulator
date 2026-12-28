import { marketPoseBoxes } from './marketVisibility.ts';
import { shadowInView } from './marketCaster.ts';
import { SkinnedMesh, type Box3, Frustum, Matrix4, Vector3, type Camera, type Object3D } from 'three';

// The market sun is fixed at (16,28,18). Allow 4 m of vertical travel
// from the top of the rig to below street level, plus room for PCF taps,
// animation and camera motion between shadow updates.
export class MarketNpcShadow {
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
    return !measure || shadowInView(this.view, measure(), this.corner);
  }
  private readonly view = new Frustum();
  private readonly projection = new Matrix4();
  private readonly end = new Vector3();
  private readonly hidden: Object3D[] = [];

  begin(camera: Camera): void {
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

  prepare(group: Object3D, refresh: boolean): boolean {
    if (!group.visible) return false;
    if (!refresh && !this.omitted.has(group)) return false;
    if (this.reachesView(group)) return !refresh;
    if (refresh) {
      group.traverse(this.suppress);
      this.omitted.add(group);
    }
    return false;
  }

  private readonly omitted = new Set<Object3D>();

  reset(): void {
    this.omitted.clear();
  }

  restore(): void {
    for (const mesh of this.hidden) mesh.castShadow = true;
    this.hidden.length = 0;
  }
}

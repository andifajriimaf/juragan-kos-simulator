import { Box3, Frustum, Matrix4, Mesh, Object3D, Vector3, type Camera } from 'three';

// Market sun points from (16,28,18) to the origin. A visible receiver
// must intersect the sweep from the caster to the ground. Include a skirt
// below the grass and extra room for PCF taps, bias and sub-frame motion.
export function shadowInView(view: Frustum, box: Box3, corner: Vector3): boolean {
  if (box.isEmpty()) return true;
  const drop = Math.max(0, box.max.y + 0.15);
  for (let i = 0; i < 6; i++) {
    const plane = view.planes[i], n = plane.normal;
    corner.set(n.x > 0 ? box.max.x : box.min.x,
      n.y > 0 ? box.max.y : box.min.y, n.z > 0 ? box.max.z : box.min.z);
    const sweep = -drop * (n.x * 16 / 28 + n.y + n.z * 18 / 28);
    if (plane.distanceToPoint(corner) + Math.max(0, sweep) < -0.35) return false;
  }
  return true;
}

// Static market vegetation only. Keep original materials and shadow flags
// outside the depth pass. Rebuild when async models arrive or seasons change.
export class MarketPlantShadows {
  private readonly view = new Frustum();
  private readonly projection = new Matrix4();
  private readonly previous = new Matrix4();
  private readonly corner = new Vector3();
  private readonly members: { mesh: Mesh; box: Box3; omitted: boolean }[] = [];
  private readonly hidden: Mesh[] = [];
  private dirty = true;
  private count = -1;
  private last: Object3D | undefined;

  invalidate(): void { this.dirty = true; }

  prepare(camera: Camera, trees: readonly Object3D[], plants: Object3D, refresh: boolean): boolean {
    const scheduled = refresh || this.dirty;
    const last = plants.children[plants.children.length - 1];
    if (this.dirty || plants.children.length !== this.count || last !== this.last) {
      this.members.length = 0;
      const collect = (mesh: Object3D) => {
        if (!(mesh instanceof Mesh) || !mesh.castShadow) return;
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
        const box = mesh.geometry.boundingBox;
        if (box) this.members.push({mesh, box: box.clone().applyMatrix4(mesh.matrixWorld), omitted: false});
      };
      for (const tree of trees) tree.traverseVisible(collect);
      plants.traverseVisible(collect);
      this.count = plants.children.length;
      this.last = last;
      this.dirty = false;
      refresh = true;
    }
    this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (!refresh && this.previous.equals(this.projection)) return false;
    this.previous.copy(this.projection);
    this.view.setFromProjectionMatrix(this.projection);
    if (!refresh) {
      for (let i = 0; i < this.members.length; i++) {
        const m = this.members[i];
        if (m.omitted && shadowInView(this.view, m.box, this.corner)) { refresh = true; break; }
      }
    }
    if (refresh) {
      // On a cache miss include a fringe of nearby casters in the same pass.
      // Test the original view on subsequent frames, so entry is never deferred.
      if (!scheduled) {
        for (const plane of this.view.planes) plane.constant += 3;
      }
      for (let i = 0; i < this.members.length; i++) {
        const m = this.members[i];
        m.omitted = !shadowInView(this.view, m.box, this.corner);
        if (m.omitted && m.mesh.castShadow) {
          m.mesh.castShadow = false;
          this.hidden.push(m.mesh);
        }
      }
    }
    return refresh;
  }

  restore(): void {
    for (let i = 0; i < this.hidden.length; i++) this.hidden[i].castShadow = true;
    this.hidden.length = 0;
  }
}

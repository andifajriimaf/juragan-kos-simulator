import * as THREE from 'three';
import { renderedBox } from './buildingBoxBatch.ts';
import { shown } from './kosSunBatch.ts';
import type { TenantView } from './tenantVisibility.ts';

const EDGE = 0.05;
const PAD = 0.015;
const intersects = THREE.Mesh.prototype.intersectsFrustum;

// Slopes from the eye through the four edges of the camera-facing surface.
// Each inequality is linear, so it suffices to check its worst box corner.
class Panel {
  readonly wall: THREE.Mesh;
  sign = 1;
  far = 0;
  bottom = 0;
  top = 0;
  left = 0;
  right = 0;

  constructor(wall: THREE.Mesh) {
    this.wall = wall;
  }

  project(scene: THREE.Scene, camera: THREE.PerspectiveCamera): boolean {
    const wall = this.wall, drawn = renderedBox(wall);
    if (!drawn || !(wall.geometry instanceof THREE.BoxGeometry) || !drawn.layers.test(camera.layers) ||
        !shown(drawn, scene) || drawn.geometry.drawRange.start || drawn.geometry.drawRange.count !== Infinity ||
        (drawn instanceof THREE.InstancedMesh && drawn.count !== drawn.instanceMatrix.count)) return false;
    const m = drawn.material;
    if (!(m instanceof THREE.MeshLambertMaterial || m instanceof THREE.MeshStandardMaterial) ||
        !m.visible || m.transparent || m.opacity !== 1 || !m.depthTest || !m.depthWrite || !m.colorWrite ||
        m.depthFunc !== THREE.LessEqualDepth || m.side === THREE.BackSide || m.wireframe || m.alphaMap ||
        m.alphaTest || m.alphaHash || m.clippingPlanes?.length || m.displacementMap || m.polygonOffset ||
        m.stencilWrite || m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return false;
    const a = wall.matrixWorld.elements;
    if (a[0] <= 0 || a[5] <= 0 || a[10] <= 0 || a[1] || a[2] || a[4] || a[6] || a[8] || a[9]) return false;
    const eye = camera.matrixWorld.elements, inv = camera.matrixWorldInverse.elements;
    const d = wall.geometry.parameters;
    const hw = a[0] * d.width * .5, hy = a[5] * d.height * .5 - EDGE, hz = a[10] * d.depth * .5 - EDGE;
    const dx = a[12] - eye[12], dy = a[13] - eye[13], dz = a[14] - eye[14];
    const near = Math.abs(dx) - hw;
    this.sign = dx < 0 ? -1 : 1;
    // Do not use a face sliced by the near plane or viewed edge-on.
    if (near <= EDGE || hy <= 0 || hz <= 0 ||
        -(inv[2] * near * this.sign + inv[6] * dy + inv[10] * dz) -
          Math.abs(inv[6]) * hy - Math.abs(inv[10]) * hz <= camera.near + EDGE) return false;
    this.far = near + 2 * hw;
    this.bottom = (dy - hy) / near;
    this.top = (dy + hy) / near;
    this.left = (dz - hz) / near;
    this.right = (dz + hz) / near;
    return true;
  }
}

function supported(m: THREE.Material | THREE.Material[]): boolean {
  return (m instanceof THREE.MeshBasicMaterial || m instanceof THREE.MeshLambertMaterial ||
    m instanceof THREE.MeshStandardMaterial) && m.depthTest && m.depthFunc === THREE.LessEqualDepth &&
    !m.polygonOffset && !m.wireframe && !m.stencilWrite && !('displacementMap' in m && m.displacementMap) &&
    m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile;
}

export class KosPanels {
  private readonly view: TenantView;
  private readonly walls: Panel[] = [];
  private readonly props: THREE.Mesh[] = [];
  private readonly active: Panel[] = [];
  private color?: THREE.Frustum;
  private fixedWalls = 0;
  private fixedProps = 0;
  private x = 0;
  private y = 0;
  private z = 0;

  constructor(view: TenantView) {
    this.view = view;
  }

  resetShop(): void {
    this.release(this.fixedWalls, this.fixedProps);
  }

  dispose(): void {
    this.release(0, 0);
  }

  private release(walls: number, props: number): void {
    for (let i = props; i < this.props.length; ++i) this.props[i].intersectsFrustum = intersects;
    this.props.length = props;
    this.walls.length = walls;
    this.active.length = 0;
  }

  collect(mesh: THREE.Mesh, shop: boolean): void {
    if (mesh.userData.kosSidePanel) {
      this.walls.push(new Panel(mesh));
      if (!shop) this.fixedWalls++;
    }
    if (this.install(mesh)) {
      this.props.push(mesh);
      if (!shop) this.fixedProps++;
    }
  }

  // A phone belongs to its tenant, not the lifetime of the entire map.
  // Its hook follows the mesh without retaining departed tenants here.
  install(mesh: THREE.Mesh): boolean {
    const geometry = mesh.geometry, position = geometry.attributes.position;
    if (mesh.intersectsFrustum !== intersects || mesh instanceof THREE.BatchedMesh ||
        !(position instanceof THREE.BufferAttribute) || !supported(mesh.material)) return false;
    const inst = mesh instanceof THREE.InstancedMesh ? mesh : undefined;
    if (inst && !inst.boundingBox) inst.computeBoundingBox();
    const bounds = inst ? inst.boundingBox : geometry.boundingBox ?? new THREE.Box3().setFromBufferAttribute(position);
    if (!bounds || bounds.isEmpty()) return false;
    const version = position.version, matrixVersion = inst?.instanceMatrix.version, count = inst?.count;
    const body = new THREE.Box3(), last = new THREE.Matrix4().makeScale(0, 0, 0);
    mesh.intersectsFrustum = f => {
      if (!intersects.call(mesh, f)) return false;
      if (!this.view.camera || !(f instanceof THREE.Frustum) || !this.isColor(f)) return true;
      if (!last.equals(mesh.matrixWorld)) body.copy(bounds).applyMatrix4(last.copy(mesh.matrixWorld)).expandByScalar(PAD);
      if (f.intersectsBox(body) && !this.covered(body)) return true;
      // Validate cached geometry and live render state only on a rejection.
      return mesh.geometry !== geometry || geometry.attributes.position !== position || position.version !== version ||
        !supported(mesh.material) || !!inst && (inst.instanceMatrix.version !== matrixVersion || inst.count !== count);
    };
    return true;
  }

  prepare(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    this.color = undefined;
    const eye = camera.matrixWorld.elements;
    this.x = eye[12]; this.y = eye[13]; this.z = eye[14];
    this.active.length = 0;
    for (let i = 0; i < this.walls.length; ++i) {
      const wall = this.walls[i];
      if (wall.project(scene, camera)) this.active.push(wall);
    }
  }

  // Batch selection and WebGLRenderer have separate color frusta. Never
  // apply the eye test to the directional light or another camera.
  private isColor(f: THREE.Frustum): boolean {
    if (f === this.view.frustum || f === this.color) return true;
    for (let i = 0; i < 6; ++i) if (!f.planes[i].equals(this.view.frustum.planes[i])) return false;
    this.color = f;
    return true;
  }

  private covered(body: THREE.Box3): boolean {
    const a = body.min, b = body.max;
    // Broad phase only. Skip props outside the two floors and laundry.
    if (b.z >= 3.55 || a.y <= -.1 || b.y >= 6.65) return false;
    const ymin = a.y - this.y, ymax = b.y - this.y, zmin = a.z - this.z, zmax = b.z - this.z;
    for (let i = 0; i < this.active.length; ++i) {
      const p = this.active[i];
      const near = p.sign > 0 ? a.x - this.x : this.x - b.x;
      if (near <= p.far) continue;
      const far = p.sign > 0 ? b.x - this.x : this.x - a.x;
      if (ymin >= p.bottom * (p.bottom > 0 ? far : near) && ymax <= p.top * (p.top > 0 ? near : far) &&
          zmin >= p.left * (p.left > 0 ? far : near) && zmax <= p.right * (p.right > 0 ? near : far)) return true;
    }
    return false;
  }
}

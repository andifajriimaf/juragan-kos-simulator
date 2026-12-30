import * as THREE from 'three';
import { transformHalf } from './characters/poseBounds.ts';

type Axis = 'x' | 'y' | 'z';

// A full box spans [-.5, .5] in panel coordinates. Inset its silhouette
// and leave clearance on both sides for depth and rasterization precision.
const EDGE = 0.48;
const CLEARANCE = 0.51;
const MIN_SPAN = 2.35;

function solid(mesh: THREE.Mesh, scene: THREE.Scene) {
  const mat = mesh.material;
  if (!(mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshLambertMaterial ||
        mat instanceof THREE.MeshBasicMaterial) || !mat.visible || mat.transparent || mat.opacity !== 1 ||
      !mat.depthWrite || !mat.depthTest || !mat.colorWrite || mat.alphaTest || mat.alphaMap || mat.alphaHash ||
      mat.wireframe || mat.clippingPlanes?.length || mat.polygonOffset || mat.side === THREE.BackSide ||
      mat.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile ||
      mesh.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender ||
      mesh.onBeforeShadow !== THREE.Object3D.prototype.onBeforeShadow ||
      ('displacementMap' in mat && mat.displacementMap) || mesh.customDepthMaterial || mesh.layers.mask !== 1) return false;
  for (let node: THREE.Object3D | null = mesh; node; node = node.parent) {
    if (!node.visible) return false;
    if (node === scene) return true;
  }
  return false;
}

// Only individual solid pieces qualify. A whole room, glass frontage or a
// group's combined bounds would incorrectly close its doors and windows.
export class KosPanel {
  private readonly mesh: THREE.Mesh;
  private readonly geometry: THREE.BufferGeometry;
  private readonly instances?: THREE.InstancedBufferAttribute;
  private readonly revision?: number;
  private readonly count?: number;
  private readonly bounds = new THREE.Box3();
  private readonly local: THREE.Matrix4;
  private readonly normal: Axis;
  private readonly u: Axis;
  private readonly v: Axis;
  private readonly inverse = new THREE.Matrix4();
  private readonly center = new THREE.Vector3();
  private readonly radius = new THREE.Vector3();
  private readonly eye = new THREE.Vector3();
  private readonly light = new THREE.Vector3();
  private readonly point = new THREE.Vector3();
  private readonly half = new THREE.Vector3();
  private readonly previous = new THREE.Matrix4().makeScale(0, 0, 0);
  private readonly world = new THREE.Matrix4();
  color = false;
  shadow = false;

  private constructor(mesh: THREE.Mesh, local: THREE.Matrix4, normal: Axis) {
    this.mesh = mesh;
    this.geometry = mesh.geometry;
    if (mesh instanceof THREE.InstancedMesh) {
      this.instances = mesh.instanceMatrix;
      this.revision = this.instances.version;
      this.count = mesh.count;
    }
    this.local = local;
    this.normal = normal;
    this.u = normal === 'x' ? 'y' : 'x';
    this.v = normal === 'z' ? 'y' : 'z';
  }

  static collect(mesh: THREE.Mesh, panels: KosPanel[]) {
    const geo = mesh.geometry;
    if (!(geo instanceof THREE.BoxGeometry) || mesh.children.length || mesh.morphTargetInfluences ||
        geo.drawRange.start || geo.drawRange.count !== Infinity || mesh.renderOrder) return;
    // Only buildingBoxBatch guarantees immutable instance transforms and count.
    const fixed = mesh instanceof THREE.InstancedMesh;
    if (fixed && !mesh.userData.fixedBoxes) return;
    if (!fixed && !geo.userData.canonicalBox && !mesh.userData.solidRoof) return;
    const { width, height, depth } = geo.parameters;
    if (!fixed && Math.max(width, height, depth) < MIN_SPAN) return;
    const local = new THREE.Matrix4();
    const size = new THREE.Vector3(width, height, depth);
    for (let i = 0; i < (fixed ? mesh.count : 1); i++) {
      if (fixed) {
        mesh.getMatrixAt(i, local);
        size.setFromMatrixScale(local);
      } else local.makeScale(width, height, depth);
      const axis = size.x < size.y && size.x < size.z ? 'x' : size.y < size.z ? 'y' : 'z';
      if (size[axis] > 0.5 || size[axis] <= 0 || (axis !== 'x' && size.x < MIN_SPAN) ||
          (axis !== 'y' && size.y < MIN_SPAN) || (axis !== 'z' && size.z < MIN_SPAN)) continue;
      panels.push(new KosPanel(mesh, local.clone(), axis));
    }
  }

  // Require the complete panel to clear the near plane, including tilted roofs.
  private clears(normal: THREE.Vector3, distance: number) {
    const r = this.radius;
    return distance > Math.abs(normal.x)*r.x + Math.abs(normal.y)*r.y + Math.abs(normal.z)*r.z + 0.02;
  }

  prepare(scene: THREE.Scene, eye: THREE.Vector3, view: THREE.Frustum, sun: THREE.DirectionalLight, ray: THREE.Vector3, refresh: boolean) {
    this.color = this.shadow = false;
    // A changed instance buffer invalidates the individual solid boxes.
    if (this.mesh instanceof THREE.InstancedMesh &&
        (this.mesh.instanceMatrix !== this.instances || this.mesh.count !== this.count ||
         this.mesh.instanceMatrix.version !== this.revision)) return false;
    if (this.mesh.geometry !== this.geometry || this.geometry.drawRange.start ||
        this.geometry.drawRange.count !== Infinity || !solid(this.mesh, scene)) return false;
    if (!this.previous.equals(this.mesh.matrixWorld)) {
      const world = this.world.multiplyMatrices(this.mesh.matrixWorld, this.local);
      if (world.determinant() <= 0) return false;
      this.previous.copy(this.mesh.matrixWorld);
      this.inverse.copy(world).invert();
      this.center.setFromMatrixPosition(world);
      transformHalf(this.radius, world, this.half.setScalar(0.5));
      this.bounds.min.subVectors(this.center, this.radius);
      this.bounds.max.addVectors(this.center, this.radius);
    }
    const near = view.planes[5];
    if (view.intersectsBox(this.bounds) && this.clears(near.normal, near.distanceToPoint(this.center))) {
      this.eye.copy(eye).applyMatrix4(this.inverse);
      this.color = Math.abs(this.eye[this.normal]) > CLEARANCE;
    }
    if (refresh && this.mesh.castShadow) {
      const depth = this.point.subVectors(sun.position, this.center).dot(ray);
      this.light.copy(ray).transformDirection(this.inverse);
      this.shadow = this.clears(ray, depth - sun.shadow.camera.near) &&
        this.clears(ray, sun.shadow.camera.far - depth) && Math.abs(this.light[this.normal]) > 1e-6;
    }
    return this.color || this.shadow;
  }

  covers(center: THREE.Vector3, radius: THREE.Vector3, shadow: boolean): boolean {
    const { normal: n, u, v, point: p, half: h } = this;
    const origin = shadow ? this.light : this.eye;
    p.copy(center).applyMatrix4(this.inverse);
    if (origin[n] * p[n] >= 0) return false;
    transformHalf(h, this.inverse, radius);
    if (Math.abs(p[n]) <= h[n] + CLEARANCE) return false;

    // Perspective rays converge on the eye. Sun rays are parallel. A convex
    // box is covered only when all eight projected corners fit the same face.
    for (let i = -1; i <= 1; i += 2) {
      const depth = p[n] + i*h[n];
      const t = depth / (shadow ? origin[n] : origin[n] - depth);
      const scale = shadow ? 1 : 1 + t;
      if (Math.abs(scale*p[u] - t*origin[u]) + scale*h[u] >= EDGE ||
          Math.abs(scale*p[v] - t*origin[v]) + scale*h[v] >= EDGE) return false;
    }
    return true;
  }
}

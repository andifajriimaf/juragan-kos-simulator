import * as THREE from 'three';
import { ActiveBuffer } from './activeBuffer.ts';
import { seatedViews } from './roomSight.ts';
import { shown, writeMatrix } from './kosSunBatch.ts';
import type { KosActorVisibility } from './kosActorVisibility.ts';

function sameMaterial(a: THREE.Material | THREE.Material[], b: THREE.Material): boolean {
  if (a === b) return true;
  return a instanceof THREE.MeshStandardMaterial && b instanceof THREE.MeshStandardMaterial &&
    a.userData.tenantScreen && b.userData.tenantScreen && a.color.equals(b.color) &&
    a.emissive.equals(b.emissive) && a.emissiveIntensity === b.emissiveIntensity &&
    a.roughness === b.roughness && a.metalness === b.metalness && a.opacity === b.opacity &&
    a.map === b.map && a.emissiveMap === b.emissiveMap && a.side === b.side;
}

export type ResidentRoom = { tenantRig: { group: THREE.Group } | null };

// Borrow the live geometry and material only during this render. No registry
// of departed residents, no changes to the interaction or animation roots.
class Layer {
  private readonly draw: THREE.InstancedMesh;
  private readonly stream = new ActiveBuffer();
  private readonly sources: THREE.Mesh[] = [];
  private readonly depths: Float64Array;
  private readonly empty = new THREE.BufferGeometry();
  private readonly fallback = new THREE.MeshBasicMaterial();
  private count = 0;

  constructor(scene: THREE.Scene, capacity: number, name: string) {
    const draw = this.draw = new THREE.InstancedMesh(this.empty, this.fallback, capacity);
    draw.name = name;
    draw.frustumCulled = draw.visible = draw.matrixAutoUpdate = false;
    draw.userData.noOcclusion = true;
    draw.raycast = () => {};
    draw.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.depths = new Float64Array(capacity);
    scene.add(draw);
  }

  collect(mesh: THREE.Object3D, view: THREE.Frustum, projection?: THREE.Matrix4): void {
    if (!(mesh instanceof THREE.Mesh) || mesh instanceof THREE.InstancedMesh || mesh.children.length ||
        mesh.castShadow || mesh.layers.mask !== 1 || !mesh.visible || !mesh.frustumCulled ||
        mesh.renderOrder !== (projection ? 1 : 0) || mesh.matrixWorld.determinant() <= 0 ||
        mesh.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender ||
        mesh.onAfterRender !== THREE.Object3D.prototype.onAfterRender ||
        this.count >= this.depths.length || !mesh.intersectsFrustum(view)) return;
    const m = mesh.material;
    if (Array.isArray(m) || !m.visible || m.transparent !== !!projection || m.depthWrite === !!projection) return;
    const first = this.sources[0];
    if (first && (first.geometry !== mesh.geometry || !sameMaterial(first.material, m) ||
        first.receiveShadow !== mesh.receiveShadow)) return;
    let i = this.count++;
    if (projection) {
      // Three sorts transparent planes back to front using projected depth.
      const e = projection.elements, a = mesh.matrixWorld.elements;
      const x = a[12], y = a[13], z = a[14];
      const depth = (e[2]*x + e[6]*y + e[10]*z + e[14]) / (e[3]*x + e[7]*y + e[11]*z + e[15]);
      while (i && this.depths[i-1] < depth) {
        this.depths[i] = this.depths[i-1];
        this.sources[i] = this.sources[i-1];
        i--;
      }
      this.depths[i] = depth;
    }
    this.sources[i] = mesh;
  }

  sync(): void {
    if (this.count < 2) return;
    const draw = this.draw, first = this.sources[0];
    draw.geometry = first.geometry;
    draw.material = first.material;
    draw.receiveShadow = first.receiveShadow;
    draw.renderOrder = first.renderOrder;
    let changed = this.count !== draw.count;
    for (let i = 0; i < this.count; i++) {
      const mesh = this.sources[i];
      if (writeMatrix(draw, i, mesh.matrixWorld)) changed = true;
      mesh.visible = false;
    }
    if (changed) this.stream.upload(draw.instanceMatrix, this.count);
    draw.count = this.count;
    if (changed || !draw.boundingSphere) draw.computeBoundingSphere();
    draw.visible = true;
  }

  restore(): void {
    if (this.count >= 2) {
      for (let i = 0; i < this.count; i++) this.sources[i].visible = true;
    }
    this.sources.length = this.count = 0;
    this.draw.visible = false;
    this.draw.geometry = this.empty;
    this.draw.material = this.fallback;
  }

  dispose(): void {
    this.restore();
    this.draw.removeFromParent();
    this.draw.dispose();
    this.empty.dispose();
    this.fallback.dispose();
  }
}

export class KosResidentDraws {
  private readonly rooms: readonly ResidentRoom[];
  private readonly shadows: Layer;
  private readonly cases: Layer;
  private readonly screens: Layer;

  constructor(scene: THREE.Scene, rooms: readonly ResidentRoom[]) {
    this.rooms = rooms;
    this.shadows = new Layer(scene, rooms.length, 'kos-resident-contacts');
    this.cases = new Layer(scene, rooms.length, 'kos-resident-phones');
    this.screens = new Layer(scene, rooms.length, 'kos-resident-screens');
  }

  sync(scene: THREE.Scene, view: THREE.Frustum, projection: THREE.Matrix4, actors: KosActorVisibility): void {
    for (let i = 0; i < this.rooms.length; i++) {
      const root = this.rooms[i].tenantRig?.group;
      if (!root || !shown(root, scene) || root.renderOrder) continue;
      for (let j = 0; j < root.children.length; j++) {
        const child = root.children[j];
        if (child.name === '__contactShadow') this.shadows.collect(child, view, projection);
      }
      const sight = seatedViews.get(root), phone = sight?.phone;
      if (!sight || !phone?.visible || phone.parent !== root || phone.children.length !== 2 ||
          phone.name !== 'tenant_phone_prop' || phone.renderOrder) continue;
      actors.checkPhone(sight, phone);
      if (!phone.visible) continue;
      this.cases.collect(phone.children[0], view);
      this.screens.collect(phone.children[1], view);
    }
    this.shadows.sync();
    this.cases.sync();
    this.screens.sync();
  }

  restore(): void {
    this.shadows.restore();
    this.cases.restore();
    this.screens.restore();
  }

  dispose(): void {
    this.shadows.dispose();
    this.cases.dispose();
    this.screens.dispose();
  }
}

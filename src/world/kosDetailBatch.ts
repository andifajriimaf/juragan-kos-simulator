import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ActiveBuffer } from './activeBuffer.ts';
import { shown } from './kosSunBatch.ts';

const identity = new THREE.Matrix4();
const MAX_INDICES = 3072;

// Room trim and railings are already baked in world space. Keep their
// original vertices and UVs, selecting only the ranges visible this frame.
function eligible(mesh: THREE.Mesh): boolean {
  const m = mesh.material;
  return m instanceof THREE.MeshStandardMaterial && m.visible && !m.transparent &&
    m.opacity === 1 && m.depthTest && m.depthWrite && m.colorWrite && !m.alphaTest &&
    !m.displacementMap && !m.polygonOffset && !m.wireframe && !m.clippingPlanes?.length &&
    m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile &&
    !mesh.castShadow && !mesh.userData.keepMaterialOrder && !mesh.renderOrder &&
    mesh.layers.mask === 1 && mesh.matrixWorld.equals(identity) && mesh.frustumCulled &&
    !mesh.children.length && mesh.geometry.drawRange.start === 0 &&
    mesh.geometry.drawRange.count === Infinity &&
    mesh.onBeforeRender === THREE.Object3D.prototype.onBeforeRender &&
    mesh.onAfterRender === THREE.Object3D.prototype.onAfterRender;
}

class Range {
  readonly mesh: THREE.Mesh;
  readonly geometry: THREE.BufferGeometry;
  readonly attributes: THREE.BufferAttribute[] = [];
  readonly versions: number[] = [];
  readonly names: string[];
  readonly start: number;
  readonly count: number;
  active = false;

  constructor(mesh: THREE.Mesh, start: number, index: THREE.BufferAttribute) {
    this.mesh = mesh;
    this.geometry = mesh.geometry;
    this.start = start;
    this.count = index.count;
    this.names = Object.keys(mesh.geometry.attributes);
    this.attributes.push(index);
    for (const key of this.names) {
      const attr = mesh.geometry.attributes[key];
      if (attr instanceof THREE.BufferAttribute) this.attributes.push(attr);
    }
    for (const attr of this.attributes) this.versions.push(attr.version);
  }

  current(): boolean {
    const g = this.geometry;
    if (this.mesh.geometry !== g || g.index !== this.attributes[0]) return false;
    for (let i = 0; i < this.attributes.length; i++) {
      const attr = this.attributes[i];
      if (attr.version !== this.versions[i] || (i && g.attributes[this.names[i - 1]] !== attr)) return false;
    }
    return true;
  }
}

export class KosDetailBatch {
  private readonly ranges: Range[] = [];
  private readonly draw: THREE.Mesh;
  private readonly index: THREE.BufferAttribute;
  private readonly original: THREE.TypedArray;
  private readonly stream = new ActiveBuffer();

  static collect(groups: Map<string, THREE.Mesh[]>, mesh: THREE.Mesh): void {
    const g = mesh.geometry;
    if (mesh instanceof THREE.InstancedMesh || mesh instanceof THREE.SkinnedMesh ||
        mesh.morphTargetInfluences || g.type !== 'BufferGeometry' || !eligible(mesh) ||
        !g.index || g.index.count > MAX_INDICES || g.index.usage !== THREE.StaticDrawUsage ||
        Object.keys(g.morphAttributes).length || Array.isArray(mesh.material)) return;
    let key = mesh.material.uuid + '/' + mesh.receiveShadow;
    for (const name of Object.keys(g.attributes)) {
      const attr = g.attributes[name];
      if (!(attr instanceof THREE.BufferAttribute) || attr.usage !== THREE.StaticDrawUsage ||
          !(attr.array instanceof Float32Array) || attr.normalized || 'isInstancedBufferAttribute' in attr) return;
      key += '/' + name + attr.itemSize;
    }
    const list = groups.get(key);
    if (list) list.push(mesh);
    else groups.set(key, [mesh]);
  }

  static create(scene: THREE.Scene, meshes: THREE.Mesh[]): KosDetailBatch | undefined {
    if (meshes.length < 3) return;
    const merged = mergeGeometries(meshes.map(mesh => mesh.geometry));
    if (!merged?.index) {
      merged?.dispose();
      return;
    }
    return new KosDetailBatch(scene, meshes, merged, merged.index);
  }

  private constructor(scene: THREE.Scene, meshes: THREE.Mesh[], geometry: THREE.BufferGeometry, index: THREE.BufferAttribute) {
    let start = 0;
    for (const mesh of meshes) {
      const source = mesh.geometry.index;
      if (source) {
        this.ranges.push(new Range(mesh, start, source));
        start += source.count;
      }
    }
    this.index = index.setUsage(THREE.DynamicDrawUsage);
    this.original = index.array.slice();
    const first = meshes[0];
    const draw = this.draw = new THREE.Mesh(geometry, first.material);
    draw.name = 'kos-visible-details';
    draw.visible = draw.frustumCulled = draw.matrixAutoUpdate = false;
    draw.receiveShadow = first.receiveShadow;
    draw.userData.noOcclusion = true;
    draw.raycast = () => {};
    scene.add(draw);
  }

  sync(scene: THREE.Scene, view: THREE.Frustum, hidden: THREE.Mesh[]): void {
    const draw = this.draw;
    let changed = false, count = 0;
    for (let i = 0; i < this.ranges.length; ++i) {
      const range = this.ranges[i], mesh = range.mesh;
      const included = mesh.material === draw.material && mesh.receiveShadow === draw.receiveShadow &&
        shown(mesh, scene) && eligible(mesh) && range.current();
      const active = included && mesh.intersectsFrustum(view);
      if (active !== range.active) changed = true;
      range.active = active;
      if (included) {
        hidden.push(mesh);
        mesh.visible = false;
      }
      if (!active) continue;
      if (changed) {
        for (let k = 0; k < range.count; k++) this.index.array[count + k] = this.original[range.start + k];
      }
      count += range.count;
    }
    if (changed && count) this.stream.upload(this.index, count);
    draw.geometry.setDrawRange(0, count);
    draw.visible = count > 0;
  }

  restore(): void { this.draw.visible = false; }

  dispose(): void {
    this.draw.removeFromParent();
    this.draw.geometry.dispose();
  }
}

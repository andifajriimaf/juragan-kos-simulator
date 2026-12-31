import * as THREE from 'three';
import type { KosPanel } from './kosOccluders.ts';

// Leave a margin for rounding at the screen edge. Large dynamic crowds and
// custom batches have their own visibility rules and aren't expanded here.
const MARGIN = 0.04;
const MAX_INSTANCES = 64;
const SEARCH_STEPS = 4;
export const KOS_COVER_LIMIT = 1024;
const SHADOW_RESERVE = 384;

class Search {
  last = -1;
  next = 0;
}

// One reusable list per pass. Indices are hints only: even the previous hit
// must cover the current bounds with a currently active, opaque panel.
class CoverList {
  readonly panels: KosPanel[] = [];
  remaining = 0;
  private readonly center = new THREE.Vector3();
  private readonly half = new THREE.Vector3();

  covered(box: THREE.Box3, search: Search, shadow: boolean): boolean {
    const n = this.panels.length;
    if (n === 0 || this.remaining === 0) return false;
    box.getCenter(this.center);
    box.getSize(this.half).multiplyScalar(0.5);
    const last = search.last;
    if (last >= 0 && last < n) {
      this.remaining--;
      if (this.panels[last].covers(this.center, this.half, shadow)) return true;
    }
    search.last = -1;
    const limit = Math.min(SEARCH_STEPS, n);
    for (let i = 0; i < limit && this.remaining > 0; i++) {
      if (search.next >= n) search.next = 0;
      const index = search.next++;
      if (index === last) continue;
      this.remaining--;
      if (this.panels[index].covers(this.center, this.half, shadow)) {
        search.last = index;
        return true;
      }
    }
    return false;
  }
}

function supported(mesh: THREE.Mesh): boolean {
  const m = mesh.material;
  return (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshLambertMaterial ||
    m instanceof THREE.MeshBasicMaterial) && m.visible && !m.transparent && m.opacity === 1 &&
    m.depthTest && m.depthWrite && !m.alphaTest && !m.alphaMap && !m.alphaHash && !m.wireframe &&
    !m.clippingPlanes?.length && !m.polygonOffset && !('displacementMap' in m && m.displacementMap) &&
    m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile &&
    mesh.layers.mask === 1 && !mesh.customDepthMaterial && !mesh.morphTargetInfluences &&
    mesh.onBeforeRender === THREE.Object3D.prototype.onBeforeRender &&
    mesh.onAfterRender === THREE.Object3D.prototype.onAfterRender &&
    mesh.onBeforeShadow === THREE.Object3D.prototype.onBeforeShadow &&
    mesh.onAfterShadow === THREE.Object3D.prototype.onAfterShadow;
}

// One record per eligible mesh, created while collecting the building or
// replacing the shop. No changes to visibility, picking or shadow flags.
class StaticPart {
  private readonly mesh: THREE.Mesh;
  private readonly owner: KosStaticVisibility;
  private readonly geometry: THREE.BufferGeometry;
  private readonly position: THREE.BufferAttribute;
  private readonly version: number;
  private readonly world = new THREE.Matrix4();
  private readonly box = new THREE.Box3();
  private readonly pieces: THREE.Box3[];
  private readonly color = new Search();
  private readonly shadow = new Search();
  private instances?: THREE.InstancedBufferAttribute;
  private revision = -1;
  private count = -1;

  constructor(mesh: THREE.Mesh, position: THREE.BufferAttribute, owner: KosStaticVisibility) {
    this.mesh = mesh;
    this.owner = owner;
    this.geometry = mesh.geometry;
    this.position = position;
    this.version = position.version;
    if (!this.geometry.boundingBox) this.geometry.computeBoundingBox();
    const capacity = mesh instanceof THREE.InstancedMesh ? mesh.instanceMatrix.count : 0;
    this.pieces = Array.from({ length: capacity }, () => new THREE.Box3());
    mesh.intersectsFrustum = this.test;
  }

  private readonly test: THREE.Mesh['intersectsFrustum'] = view => {
    const mesh = this.mesh;
    // Preserve Three's sphere test, including the sun's shadow-cache hook.
    if (!THREE.Mesh.prototype.intersectsFrustum.call(mesh, view)) return false;
    if (!this.owner.active || !(view instanceof THREE.Frustum)) return true;
    const list = this.owner.forView(view);
    if (!list || mesh.geometry !== this.geometry || this.position !== this.geometry.attributes.position ||
        this.position.version !== this.version || !supported(mesh)) return true;
    const local = this.geometry.boundingBox;
    if (!local || local.isEmpty()) return true;
    const inst = mesh instanceof THREE.InstancedMesh ? mesh : null;
    const count = inst ? inst.count : 0;
    if (inst && (inst.morphTexture || !count || count > this.pieces.length)) return true;
    if (this.count !== count || !this.world.equals(mesh.matrixWorld) ||
        (inst && (this.instances !== inst.instanceMatrix || this.revision !== inst.instanceMatrix.version))) {
      this.world.copy(mesh.matrixWorld);
      this.count = count;
      if (inst) {
        this.instances = inst.instanceMatrix;
        this.revision = inst.instanceMatrix.version;
        this.box.makeEmpty();
        for (let i = 0; i < count; i++) {
          const matrix = this.owner.matrix;
          inst.getMatrixAt(i, matrix);
          this.box.union(this.pieces[i].copy(local).applyMatrix4(matrix.premultiply(this.world)).expandByScalar(MARGIN));
        }
      } else this.box.copy(local).applyMatrix4(this.world).expandByScalar(MARGIN);
    }
    if (!view.intersectsBox(this.box)) return false;
    if (count > 1) {
      let i = 0;
      while (i < count && !view.intersectsBox(this.pieces[i])) i++;
      if (i === count) return false;
    }
    const shadow = list === this.owner.sun;
    return !list.covered(this.box, shadow ? this.shadow : this.color, shadow);
  };

  dispose(): void {
    if (this.mesh.intersectsFrustum === this.test) this.mesh.intersectsFrustum = THREE.Mesh.prototype.intersectsFrustum;
  }
}

export class KosStaticVisibility {
  readonly matrix = new THREE.Matrix4();
  readonly sun = new CoverList();
  private readonly color = new CoverList();
  private readonly building: StaticPart[] = [];
  private readonly shop: StaticPart[] = [];
  private camera?: THREE.Frustum;
  private projected?: THREE.Frustum;
  private light?: THREE.Frustum;

  get active(): boolean { return this.camera !== undefined; }

  collect(mesh: THREE.Mesh, shop: boolean): void {
    if (!mesh.frustumCulled || mesh instanceof THREE.SkinnedMesh || 'isBatchedMesh' in mesh ||
        mesh.intersectsFrustum !== THREE.Mesh.prototype.intersectsFrustum ||
        (mesh instanceof THREE.InstancedMesh && mesh.instanceMatrix.count > MAX_INSTANCES) ||
        !supported(mesh)) return;
    const position = mesh.geometry.attributes.position;
    if (!(position instanceof THREE.BufferAttribute) || position.usage !== THREE.StaticDrawUsage) return;
    (shop ? this.shop : this.building).push(new StaticPart(mesh, position, this));
  }

  begin(camera: THREE.Frustum, light: THREE.Frustum | undefined, panels: readonly KosPanel[]): void {
    this.camera = camera;
    this.light = light;
    for (let i = 0; i < panels.length; i++) {
      const panel = panels[i];
      if (panel.color) this.color.panels.push(panel);
      if (light && panel.shadow) this.sun.panels.push(panel);
    }
    this.sun.remaining = this.sun.panels.length ? SHADOW_RESERVE : 0;
    this.color.remaining = KOS_COVER_LIMIT - this.sun.remaining;
  }

  forView(view: THREE.Frustum): CoverList | undefined {
    if (view === this.light) return this.sun;
    // Detail ranges are tested before Three projects the remaining meshes.
    // Do not bind the renderer's frustum slot to our own prepass camera.
    if (view === this.camera) return this.color;
    // The renderer owns its frustum. Match all planes once per render and
    // leave unrelated lights, probes and other cameras on their normal path.
    if (!this.projected && this.camera) {
      for (let i = 0; i < 6; i++) {
        if (!view.planes[i].equals(this.camera.planes[i])) return;
      }
      this.projected = view;
    }
    return view === this.projected ? this.color : undefined;
  }

  end(): void {
    this.camera = this.projected = this.light = undefined;
    this.color.panels.length = this.sun.panels.length = 0;
  }

  clearShop(): void {
    for (const part of this.shop) part.dispose();
    this.shop.length = 0;
  }

  dispose(): void {
    this.end();
    this.clearShop();
    for (const part of this.building) part.dispose();
    this.building.length = 0;
  }
}

import { KosResidentDraws, type ResidentRoom } from './kosResidentDraws.ts';
import { KosDetailBatch } from './kosDetailBatch.ts';
import { KosShadowRows } from './kosShadowRows.ts';
import { KosTransforms } from './kosTransforms.ts';
import { KosSunBatch, shown, writeMatrix, type KosPart } from './kosSunBatch.ts';
import { matchesSurface, shopGeometryKey, surfaceKey } from './kosSurface.ts';
import { KosActorVisibility } from './kosActorVisibility.ts';
import { KosStaticVisibility } from './kosStaticVisibility.ts';
import { KosScene } from './kosScene.ts';
import type { KosShadowVolume } from './kosShadowVolume.ts';
import { KosPanel } from './kosOccluders.ts';
import { KosSceneryRow } from './kosSceneryRow.ts';
import { ActiveBuffer } from './activeBuffer.ts';
import * as THREE from 'three';

type Surface = THREE.MeshStandardMaterial | THREE.MeshLambertMaterial | THREE.MeshBasicMaterial;
type Source = KosPart & { material: Surface };
type Batch = {
  draw: THREE.InstancedMesh;
  sources: Source[];
  stream: ActiveBuffer;
  colors?: ActiveBuffer;
};
const identity = new THREE.Matrix4();

// The room builder creates a separate plaster material per room. Paint and
// lamp faults change its color. Keep mismatches and fade clones independent.
function sameSurface(mat: Surface, other: THREE.Material | THREE.Material[]): boolean {
  if (mat === other) return true;
  if (mat.userData.kosStatusLamp && mat instanceof THREE.MeshStandardMaterial &&
      other instanceof THREE.MeshStandardMaterial && other.userData.kosStatusLamp) {
    return mat.color.equals(other.color) && mat.emissive.equals(other.emissive) &&
      mat.emissiveIntensity === other.emissiveIntensity && mat.visible && !mat.transparent &&
      mat.opacity === 1 && mat.depthWrite && mat.map === other.map &&
      mat.roughness === other.roughness && mat.metalness === other.metalness;
  }
  if (!mat.userData.roomPlaster || !(other instanceof THREE.MeshLambertMaterial ||
      other instanceof THREE.MeshStandardMaterial) || !other.userData.roomPlaster) return false;
  return mat.type === other.type && mat.map === other.map && mat.color.equals(other.color) &&
    mat.visible && !mat.transparent && mat.opacity === 1 && mat.depthWrite && mat.side === other.side;
}

// KosSunBatch already checked the live material, winding, depth state
// and shader callbacks before capturing a caster. Preserve custom order,
// plaster and planes. Only combine factory props and repeated solid runs.
function packCaptured(mesh: THREE.Mesh, m: Surface, geometry: THREE.BufferGeometry, sources: number): boolean {
  if (mesh instanceof THREE.InstancedMesh) return mesh.userData.fixedBoxes && mesh.matrixWorld.equals(identity);
  if (mesh.userData.keepMaterialOrder || m.userData.roomPlaster || geometry instanceof THREE.PlaneGeometry) return false;
  if (geometry instanceof THREE.BoxGeometry) {
    const { width, height, depth } = geometry.parameters;
    // Keep broad floor and wall faces in their original camera order.
    if ((width > 2 && (height > 2 || depth > 2)) || (height > 2 && depth > 2)) return false;
  }
  return !!(m.userData.shared || geometry.userData.canonicalBox || sources >= 3);
}

// Shared cached boxes have canonical UVs and normals. Other shapes must
// share their actual geometry, including UVs.
export class KosInstancePass {
  private readonly transforms: KosTransforms;
  private readonly sun?: THREE.DirectionalLight;
  private readonly shadowRows = new KosShadowRows();
  private readonly extraDepth: KosSunBatch[] = [];
  private readonly shopDepth: KosSunBatch[] = [];
  private extraActive = false;
  private readonly depth: KosSunBatch[] = [];
  private readonly hidden: THREE.Mesh[] = [];
  private readonly actors = new KosActorVisibility(this.hidden);
  private readonly residents?: KosResidentDraws;
  private readonly details: KosDetailBatch[] = [];
  private readonly decorations: Batch[] = [];
  private readonly parts = new KosStaticVisibility();
  private readonly rows: KosSceneryRow[] = [];
  private readonly cube = new THREE.BoxGeometry();
  private readonly view = new THREE.Frustum();
  private readonly matrix = new THREE.Matrix4();
  private readonly building: Batch[] = [];
  private readonly shop: Batch[] = [];
  private readonly scene: THREE.Scene;
  readonly dispose: () => void;

  constructor(scene: THREE.Scene, skip: THREE.Object3D[], volume?: KosShadowVolume, rooms?: readonly ResidentRoom[]) {
    this.scene = scene;
    this.sun = volume?.sun;
    this.transforms = new KosTransforms(scene);
    this.collect(scene, this.building, skip, volume?.sun);
    for (const row of this.rows) row.mount(scene);
    this.shadowRows.mount();
    if (rooms?.length) this.residents = new KosResidentDraws(scene, rooms);
    const before = scene.onBeforeRender;
    const after = scene.onAfterRender;
    const pass = this;
    scene.onBeforeRender = function (renderer, world, camera, geometry, material, group) {
      pass.restore();
      before.call(this, renderer, world, camera, geometry, material, group);
      if (scene instanceof KosScene && scene.inOwnerRoom) return;
      if (!(camera instanceof THREE.PerspectiveCamera) || 'isArrayCamera' in camera ||
          scene.overrideMaterial || !scene.matrixWorld.equals(identity)) return;
      pass.view.setFromProjectionMatrix(pass.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const shadows = renderer.shadowMap;
      const refresh = shadows.enabled && (shadows.autoUpdate || shadows.needsUpdate);
      const panels = volume && !renderer.clippingPlanes?.length
        ? pass.actors.begin(scene, camera, pass.view, volume, refresh, shadows.type) : undefined;
      if (camera.layers.mask & 1) {
        for (let i = 0; i < pass.rows.length; i++) pass.rows[i].sync(pass.view, refresh);
      }
      // Capture all potential casters before any color batch hides its sources.
      if (refresh) {
        for (let i = 0; i < pass.depth.length; ++i) pass.depth[i].prepare(camera, shadows);
      }
      // Preserve the east-road path at low sun. Only the new groups use
      // the stricter daylight gate, including the separately rebuilt laundry.
      const light = pass.actors.shadowView;
      if (light && volume?.highSun && volume.sun.visible) {
        pass.extraActive = true;
        pass.shadowRows.prepare(light);
        for (let i = 0; i < pass.extraDepth.length; i++) pass.extraDepth[i].prepare(camera, shadows);
        for (let i = 0; i < pass.shopDepth.length; i++) pass.shopDepth[i].prepare(camera, shadows);
      }
      if (panels) pass.residents?.sync(scene, pass.view, pass.matrix, pass.actors);
      pass.sync(pass.building, camera, refresh);
      pass.sync(pass.shop, camera, refresh);
      // Test the final draws only, after the source meshes have been batched.
      if (panels) pass.parts.begin(pass.view, pass.actors.shadowView, panels);
      // Check the individual bounds before combining small exterior details.
      // Their shared bounding sphere can span both sides of the street.
      pass.sync(pass.decorations, camera, refresh);
      if (camera.layers.mask === 1 && !renderer.clippingPlanes?.length) {
        for (let i = 0; i < pass.details.length; i++) pass.details[i].sync(scene, pass.view, pass.hidden);
      }
    };
    scene.onAfterRender = function (renderer, world, camera, geometry, material, group) {
      pass.restore();
      after.call(this, renderer, world, camera, geometry, material, group);
    };
    this.dispose = () => {
      this.restore();
      this.residents?.dispose();
      this.shadowRows.dispose();
      for (const batch of this.extraDepth) batch.dispose();
      for (const batch of this.shopDepth) batch.dispose();
      this.extraDepth.length = this.shopDepth.length = 0;
      for (const batch of this.details) batch.dispose();
      this.details.length = 0;
      this.parts.dispose();
      this.transforms.dispose();
      for (const batch of this.depth) batch.dispose();
      this.depth.length = 0;
      this.clear(this.shop);
      this.clear(this.building);
      this.clear(this.decorations);
      for (const row of this.rows) row.dispose();
      this.actors.building.length = this.actors.shop.length = 0;
      this.rows.length = 0;
      this.cube.dispose();
      scene.onBeforeRender = before;
      scene.onAfterRender = after;
    };
  }

  replaceShop(root: THREE.Group): void {
    for (const batch of this.shopDepth) batch.dispose();
    this.shopDepth.length = 0;
    this.parts.clearShop();
    this.transforms.resetShop();
    this.clear(this.shop);
    this.actors.shop.length = 0;
    this.collect(root, this.shop, [], this.sun);
  }

  private clear(batches: Batch[]): void {
    for (const { draw, colors } of batches) {
      draw.removeFromParent();
      draw.dispose();
      if (colors && !Array.isArray(draw.material)) draw.material.dispose();
    }
    batches.length = 0;
  }

  private collect(root: THREE.Object3D, batches: Batch[], skip: THREE.Object3D[], sun?: THREE.DirectionalLight): void {
    const shop = batches === this.shop;
    const shadowGroups = new Map<THREE.BufferGeometry, KosPart[]>();
    const shapes = new Map<string, THREE.BufferGeometry>();
    const groups = new Map<string, Source[]>();
    const visit = (mesh: THREE.Object3D): void => {
      if (skip.includes(mesh) || mesh instanceof THREE.LOD || mesh instanceof THREE.Bone) return;
      this.transforms.watch(mesh, shop);
      for (const child of mesh.children) visit(child);
      if (mesh instanceof THREE.Mesh) {
        KosPanel.collect(mesh, root === this.scene ? this.actors.building : this.actors.shop);
        this.parts.collect(mesh, root !== this.scene);
      }
      if (sun && !shop && mesh instanceof THREE.InstancedMesh) this.shadowRows.collect(mesh, this.scene);
      if (root === this.scene && mesh instanceof THREE.InstancedMesh &&
          (mesh.name === 'kos-porch-trim' || mesh.name === 'kos-cloud-puffs' ||
           mesh.name === 'terrace-string-lights-bulbs' || mesh.name.startsWith('distant-tree-') || mesh.name.startsWith('road-curb-') ||
           mesh.name.startsWith('road-grate-') || mesh.name === 'road-markings' ||
           mesh.name === 'kos-roof-eave-cap-tiles' || mesh.name === 'kos-roof-ridge-cap-tiles' ||
           mesh.name === 'kos-roof-ribs-instanced' || mesh.name === 'blockb-lux-slats-instanced' ||
           mesh.name.startsWith('kos-garden-lamp-') || mesh.name === 'roadside-shrubs' ||
           mesh.parent?.name === 'kos-street-lamps' && mesh.material instanceof THREE.MeshStandardMaterial)) {
        this.rows.push(new KosSceneryRow(mesh));
        return;
      }
      if (!(mesh instanceof THREE.Mesh) || mesh.children.length ||
          (mesh instanceof THREE.InstancedMesh && !mesh.userData.fixedBoxes &&
            (shop || mesh.userData.keepMaterialOrder || mesh.castShadow || mesh.morphTexture ||
             mesh.geometry instanceof THREE.InstancedBufferGeometry ||
             mesh.instanceMatrix.count > 64)) ||
          mesh instanceof THREE.SkinnedMesh || mesh.morphTargetInfluences ||
          mesh.renderOrder || mesh.layers.mask !== 1 || !mesh.frustumCulled ||
          mesh.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender ||
          mesh.onAfterRender !== THREE.Object3D.prototype.onAfterRender) return;
      const mat = mesh.material;
      if (!(mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshLambertMaterial ||
          mat instanceof THREE.MeshBasicMaterial) || mat.transparent || mat.alphaTest || mat.depthWrite === false) return;
      const geometry = mesh.geometry;
      const box = geometry instanceof THREE.BoxGeometry && (geometry.userData.canonicalBox || mesh.userData.fixedBoxes);
      if (mesh instanceof THREE.InstancedMesh && mesh.instanceColor) return;
      // Keep already-instanced decorative rows separate from ordinary meshes.
      // Their instance matrices are relative to the source parent.
      const row = mesh instanceof THREE.InstancedMesh && !mesh.userData.fixedBoxes;
      const shape = row ? 'row-' + geometry.uuid : box ? 'cube' : shopGeometryKey(geometry, shapes);
      let surface = mat.uuid;
      if (!row) {
        if (mat.userData.kosStatusLamp) surface = 'room-status';
        else if (mat.userData.roomPlaster) surface = 'plaster';
        else if (!mesh.userData.keepMaterialOrder) surface = surfaceKey(mat);
      }
      const key = [shape, surface, mesh.receiveShadow].join('/');
      const size = !row && box ? new THREE.Vector3(geometry.parameters.width, geometry.parameters.height, geometry.parameters.depth) : undefined;
      const part = { mesh, material: mat, geometry, size };
      if (sun && mesh.castShadow) {
        const depthGeometry = box ? this.cube : (groups.get(key)?.[0].geometry ?? geometry);
        const casters = shadowGroups.get(depthGeometry);
        if (casters) casters.push(part);
        else shadowGroups.set(depthGeometry, [part]);
      }
      const list = groups.get(key);
      if (list) list.push(part);
      else groups.set(key, [part]);
    };
    visit(root);
    if (sun) {
      for (const [geometry, parts] of shadowGroups) {
        if (!shop && parts.length >= 3) {
          this.depth.push(new KosSunBatch(this.scene, sun, geometry, parts));
        } else if (parts.length >= 2) {
          const target = shop ? this.shopDepth : this.extraDepth;
          target.push(new KosSunBatch(this.scene, sun, geometry, parts));
        }
      }
    }
    const details = new Map<string, THREE.Mesh[]>();
    for (const sources of groups.values()) {
      if (sources.length < 2) {
        if (!shop) KosDetailBatch.collect(details, sources[0].mesh);
        continue;
      }
      const first = sources[0];
      let capacity = 0;
      for (const { mesh } of sources) capacity += mesh instanceof THREE.InstancedMesh ? mesh.instanceMatrix.count : 1;
      const tinted = !first.material.userData.roomPlaster && !first.material.userData.kosStatusLamp && sources.some(part => part.material !== first.material);
      const material = tinted ? first.material.clone() : first.material;
      const draw = new THREE.InstancedMesh(first.size ? this.cube : first.geometry, material, capacity);
      if (tinted && (material instanceof THREE.MeshStandardMaterial || material instanceof THREE.MeshLambertMaterial)) {
        material.userData.shared = false;
        material.color.set(0xffffff);
        draw.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
        draw.instanceColor.setUsage(THREE.DynamicDrawUsage);
      }
      draw.name = 'kos-repeated-parts';
      draw.visible = draw.frustumCulled = draw.matrixAutoUpdate = false;
      draw.raycast = () => {};
      draw.receiveShadow = first.mesh.receiveShadow;
      draw.userData.noOcclusion = true;
      draw.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.scene.add(draw);
      const detail = !shop && (first.material.userData.kosStatusLamp ||
        first.geometry.userData.koiTail || first.geometry.userData.koiBody ||
        (first.mesh instanceof THREE.InstancedMesh && !first.mesh.userData.fixedBoxes));
      const target = detail ? this.decorations : batches;
      target.push({ draw, sources, stream: new ActiveBuffer(), colors: tinted ? new ActiveBuffer() : undefined });
    }
    for (const meshes of details.values()) {
      const batch = KosDetailBatch.create(this.scene, meshes);
      if (batch) this.details.push(batch);
    }
  }

  private sync(batches: Batch[], camera: THREE.Camera, refresh: boolean): void {
    if (!(camera.layers.mask & 1)) return;
    for (let i = 0; i < batches.length; i++) {
      const { sources, draw, stream, colors } = batches[i];
      if (Array.isArray(draw.material) || draw.material.transparent || !draw.material.visible) continue;
      const start = this.hidden.length;
      let count = 0;
      let changed = false, recolored = false;
      for (let j = 0; j < sources.length; j++) {
        const { mesh, material, size, geometry, captured } = sources[j];
        if (refresh && (mesh.castShadow || (captured && !packCaptured(mesh, material, geometry, sources.length)))) continue;
        if (mesh.material !== material || (!colors && !sameSurface(material, draw.material)) ||
            (mesh instanceof THREE.InstancedMesh && (mesh.instanceColor || mesh.morphTexture || mesh.count > mesh.instanceMatrix.count)) ||
            mesh.geometry !== geometry || mesh.layers.mask !== 1 ||
            mesh.receiveShadow !== draw.receiveShadow || mesh.renderOrder ||
            !shown(mesh, this.scene) || !mesh.intersectsFrustum(this.view) || mesh.matrixWorld.determinant() <= 0) continue;
        if (colors && draw.instanceColor) {
          if (!(material instanceof THREE.MeshStandardMaterial || material instanceof THREE.MeshLambertMaterial) ||
              !(draw.material instanceof THREE.MeshStandardMaterial || draw.material instanceof THREE.MeshLambertMaterial) ||
              !matchesSurface(material, draw.material)) continue;
          const { r, g, b } = material.color;
          const buffer = draw.instanceColor.array;
          const end = count + (mesh instanceof THREE.InstancedMesh ? mesh.count : 1);
          for (let k = count; k < end; k++) {
            if (buffer[3 * k] !== Math.fround(r) || buffer[3 * k + 1] !== Math.fround(g) || buffer[3 * k + 2] !== Math.fround(b)) {
              draw.setColorAt(k, material.color);
              recolored = true;
            }
          }
        }
        this.hidden.push(mesh);
        if (mesh instanceof THREE.InstancedMesh) {
          for (let k = 0; k < mesh.count; k++) {
            mesh.getMatrixAt(k, this.matrix);
            if (writeMatrix(draw, count++, this.matrix.premultiply(mesh.matrixWorld))) changed = true;
          }
        } else {
          const transform = size ? this.matrix.copy(mesh.matrixWorld).scale(size) : mesh.matrixWorld;
          if (writeMatrix(draw, count++, transform)) changed = true;
        }
      }
      if (this.hidden.length - start < 2) {
        draw.count = 0;
        this.hidden.length = start;
        continue;
      }
      for (let j = start; j < this.hidden.length; j++) this.hidden[j].visible = false;
      if (changed || count > draw.count) stream.upload(draw.instanceMatrix, count);
      if (colors && draw.instanceColor && (recolored || count > draw.count)) colors.upload(draw.instanceColor, count);
      draw.count = count;
      draw.visible = true;
    }
  }

  private restore(): void {
    if (this.extraActive) {
      this.shadowRows.restore();
      for (let i = 0; i < this.extraDepth.length; i++) this.extraDepth[i].restore();
      for (let i = 0; i < this.shopDepth.length; i++) this.shopDepth[i].restore();
      this.extraActive = false;
    }
    for (let i = 0; i < this.details.length; i++) this.details[i].restore();
    this.parts.end();
    for (let i = 0; i < this.depth.length; ++i) this.depth[i].restore();
    this.residents?.restore();
    this.actors.restore();
    for (let i = 0; i < this.rows.length; i++) this.rows[i].restore();
    if (!this.hidden.length) return;
    for (let i = 0; i < this.hidden.length; i++) this.hidden[i].visible = true;
    this.hidden.length = 0;
    for (let i = 0; i < this.building.length; i++) this.building[i].draw.visible = false;
    for (let i = 0; i < this.decorations.length; i++) this.decorations[i].draw.visible = false;
    for (let i = 0; i < this.shop.length; i++) this.shop[i].draw.visible = false;
  }
}

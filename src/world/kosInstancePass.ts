import { KosPanels } from './kosPanels.ts';
import { KosTransforms } from './kosTransforms.ts';
import { KosSceneryRow } from './kosSceneryRow.ts';
import { ActiveBuffer } from './activeBuffer.ts';
import * as THREE from 'three';
import type { TenantView } from './tenantVisibility.ts';
import { KosSunBatch, shown, writeMatrix, type KosPart } from './kosSunBatch.ts';
import { matchesSurface, shopGeometryKey, surfaceKey } from './kosSurface.ts';

type Batch = {
  draw: THREE.InstancedMesh;
  sources: KosPart[];
  stream: ActiveBuffer;
  colors?: ActiveBuffer;
  caster: boolean;
};
const identity = new THREE.Matrix4();

export class KosInstancePass {
  private readonly rows: KosSceneryRow[] = [];
  private readonly cube = new THREE.BoxGeometry();
  private readonly view = new THREE.Frustum();
  private readonly matrix = new THREE.Matrix4();
  private readonly hidden: THREE.Mesh[] = [];
  private readonly building: Batch[] = [];
  private readonly shop: Batch[] = [];
  readonly tenantView: TenantView = { frustum: this.view };
  private readonly panels = new KosPanels(this.tenantView);
  private readonly transforms: KosTransforms;
  private readonly depth: KosSunBatch[] = [];
  private readonly scene: THREE.Scene;
  readonly dispose: () => void;

  constructor(scene: THREE.Scene, skip: THREE.Object3D[], sun?: THREE.DirectionalLight) {
    this.scene = scene;
    this.transforms = new KosTransforms(scene);
    this.tenantView.trackPhonePart = mesh => this.panels.install(mesh);
    this.collect(scene, this.building, skip, sun);
    for (const row of this.rows) row.mount(scene);
    const before = scene.onBeforeRender;
    const after = scene.onAfterRender;
    const pass = this;
    scene.onBeforeRender = function (renderer, world, camera, geometry, material, group) {
      pass.restore();
      before.call(this, renderer, world, camera, geometry, material, group);
      if (!(camera instanceof THREE.PerspectiveCamera) || 'isArrayCamera' in camera ||
          scene.overrideMaterial || !scene.matrixWorld.equals(identity)) return;
      pass.view.setFromProjectionMatrix(pass.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      pass.tenantView.camera = camera;
      pass.panels.prepare(scene, camera);
      const shadows = renderer.shadowMap;
      const refreshing = shadows.enabled && (shadows.autoUpdate || shadows.needsUpdate);
      if (camera.layers.mask & 1) {
        for (let i = 0; i < pass.rows.length; i++) pass.rows[i].sync(pass.view, refreshing);
      }
      if (refreshing) {
        for (let i = 0; i < pass.depth.length; i++) pass.depth[i].prepare(camera, shadows);
      }
      pass.sync(pass.building, camera, refreshing);
      pass.sync(pass.shop, camera, refreshing);
    };
    scene.onAfterRender = function (renderer, world, camera, geometry, material, group) {
      pass.restore();
      after.call(this, renderer, world, camera, geometry, material, group);
    };
    this.dispose = () => {
      this.restore();
      this.tenantView.trackPhonePart = undefined;
      this.panels.dispose();
      this.transforms.dispose();
      this.clear(this.shop);
      this.clear(this.building);
      for (const row of this.rows) row.dispose();
      this.rows.length = 0;
      for (const batch of this.depth) batch.dispose();
      this.depth.length = 0;
      this.cube.dispose();
      scene.onBeforeRender = before;
      scene.onAfterRender = after;
    };
  }

  replaceShop(root: THREE.Group): void {
    this.panels.resetShop();
    this.transforms.resetShop();
    this.clear(this.shop);
    this.collect(root, this.shop, []);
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
    const props = new Set<THREE.Mesh>();
    const shadowGroups = new Map<THREE.BufferGeometry, KosPart[]>();
    const shapes = new Map<string, THREE.BufferGeometry>();
    const groups = new Map<string, KosPart[]>();
    const visit = (mesh: THREE.Object3D): void => {
      if (skip.includes(mesh) || mesh instanceof THREE.LOD || mesh instanceof THREE.Bone) return;
      this.transforms.watch(mesh, shop);
      for (const child of mesh.children) visit(child);
      if (root === this.scene && mesh instanceof THREE.InstancedMesh &&
          (mesh.name.startsWith('distant-tree-') || mesh.name.startsWith('road-curb-') ||
           mesh.name.startsWith('kos-garden-lamp-') || mesh.name === 'roadside-shrubs' ||
           mesh.parent?.name === 'kos-street-lamps' && mesh.material instanceof THREE.MeshStandardMaterial)) {
        this.rows.push(new KosSceneryRow(mesh));
        return;
      }
      if (!(mesh instanceof THREE.Mesh) || mesh.children.length ||
          (mesh instanceof THREE.InstancedMesh && !mesh.userData.fixedBoxes) ||
          mesh instanceof THREE.SkinnedMesh || mesh.morphTargetInfluences ||
          mesh.renderOrder || mesh.layers.mask !== 1 || !mesh.frustumCulled ||
          mesh.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender ||
          mesh.onAfterRender !== THREE.Object3D.prototype.onAfterRender) return;
      props.add(mesh);
      const mat = mesh.material;
      if (!(mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshLambertMaterial ||
          mat instanceof THREE.MeshBasicMaterial) || mat.transparent || mat.alphaTest || mat.depthWrite === false) return;
      const geometry = mesh.geometry;
      if (mesh instanceof THREE.InstancedMesh && mesh.instanceColor) return;
      const box = geometry instanceof THREE.BoxGeometry && (geometry.userData.canonicalBox || mesh.userData.fixedBoxes);
      const size = box ? new THREE.Vector3(geometry.parameters.width, geometry.parameters.height, geometry.parameters.depth) : undefined;
      const part: KosPart = { mesh, geometry, size, material: mat };
      if (mesh.castShadow) {
        if (shop) return;
        const depthGeometry = box ? this.cube : geometry;
        const casters = shadowGroups.get(depthGeometry);
        if (casters) casters.push(part);
        else shadowGroups.set(depthGeometry, [part]);
        // Keep doors and unscaled boxes on their original color transform
        // at seams. Their depth draws can still share a batch.
        if (!(mesh instanceof THREE.InstancedMesh) || !box) return;
      }
      const shape = box ? 'cube' : shop ? shopGeometryKey(geometry, shapes) : geometry.uuid;
      // Adjacent building panels sometimes share a coplanar edge. Preserve
      // their original material order. Only shop props opt into mixed tints.
      const surface = shop && !mesh.userData.keepMaterialOrder ? surfaceKey(mat) : mat.uuid;
      const key = [shape, surface, mesh.receiveShadow, mesh.castShadow].join('/');
      const list = groups.get(key);
      if (list) list.push(part);
      else groups.set(key, [part]);
    };
    visit(root);
    if (sun) {
      for (const [geometry, parts] of shadowGroups) {
        if (parts.length >= 3) this.depth.push(new KosSunBatch(this.scene, sun, geometry, parts));
      }
    }
    for (const sources of groups.values()) {
      const first = sources[0];
      // Leave pairs of adjacent casters at the gate in their original order.
      if (sources.length < (first.mesh.castShadow ? 3 : 2)) continue;
      // A partially hidden batch still costs one draw. Spend the panel
      // checks on individual props and large fixed building sections.
      for (const { mesh } of sources) {
        if (!(mesh instanceof THREE.InstancedMesh) && !mesh.userData.kosSidePanel) props.delete(mesh);
      }
      let capacity = 0;
      for (const { mesh } of sources) capacity += mesh instanceof THREE.InstancedMesh ? mesh.instanceMatrix.count : 1;
      const tinted = sources.some(part => part.material !== first.material);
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
      batches.push({ draw, sources, stream: new ActiveBuffer(), colors: tinted ? new ActiveBuffer() : undefined,
        caster: first.mesh.castShadow });
    }
    for (const mesh of props) this.panels.collect(mesh, shop);
  }

  private sync(batches: Batch[], camera: THREE.Camera, refreshing: boolean): void {
    if (!(camera.layers.mask & 1)) return;
    for (let i = 0; i < batches.length; i++) {
      const { sources, draw, stream, colors, caster } = batches[i];
      if (Array.isArray(draw.material) || draw.material.transparent || !draw.material.visible) continue;
      const start = this.hidden.length;
      let count = 0;
      let changed = false, recolored = false;
      for (let j = 0; j < sources.length; j++) {
        const { mesh, size, geometry, material, captured } = sources[j];
        if (caster && ((refreshing && !captured) || !mesh.matrixWorld.equals(identity))) continue;
        if (mesh.material !== material || mesh.geometry !== geometry || mesh.layers.mask !== 1 ||
            (mesh instanceof THREE.InstancedMesh && (mesh.instanceColor || mesh.count > mesh.instanceMatrix.count)) ||
            mesh.receiveShadow !== draw.receiveShadow || (mesh.castShadow || !!captured) !== caster || mesh.renderOrder ||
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
    this.tenantView.camera = undefined;
    for (let i = 0; i < this.depth.length; i++) this.depth[i].restore();
    for (let i = 0; i < this.rows.length; i++) this.rows[i].restore();
    if (!this.hidden.length) return;
    for (let i = 0; i < this.hidden.length; i++) this.hidden[i].visible = true;
    this.hidden.length = 0;
    for (let i = 0; i < this.building.length; i++) this.building[i].draw.visible = false;
    for (let i = 0; i < this.shop.length; i++) this.shop[i].draw.visible = false;
  }
}

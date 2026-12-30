import { KosActorVisibility } from './kosActorVisibility.ts';
import { KosStaticVisibility } from './kosStaticVisibility.ts';
import { KosScene } from './kosScene.ts';
import type { KosShadowVolume } from './kosShadowVolume.ts';
import { KosPanel } from './kosOccluders.ts';
import { KosSceneryRow } from './kosSceneryRow.ts';
import { ActiveBuffer } from './activeBuffer.ts';
import * as THREE from 'three';

type Surface = THREE.MeshStandardMaterial | THREE.MeshLambertMaterial | THREE.MeshBasicMaterial;
type Source = { mesh: THREE.Mesh; material: Surface; geometry: THREE.BufferGeometry; size?: THREE.Vector3 };
type Batch = { draw: THREE.InstancedMesh; sources: Source[]; stream: ActiveBuffer };
const identity = new THREE.Matrix4();

function shown(mesh: THREE.Mesh, scene: THREE.Scene): boolean {
  for (let node: THREE.Object3D | null = mesh; node; node = node.parent) {
    if (!node.visible) return false;
    if (node === scene) return true;
  }
  return false;
}

// Most transforms stay fixed between frames. Compare at GPU precision.
function writeMatrix(draw: THREE.InstancedMesh, index: number, matrix: THREE.Matrix4): boolean {
  const values = draw.instanceMatrix.array;
  const offset = index * 16;
  for (let k = 0; k < 16; k++) {
    if (values[offset + k] !== Math.fround(matrix.elements[k])) {
      draw.setMatrixAt(index, matrix);
      return true;
    }
  }
  return false;
}

// The room builder creates a separate plaster material per room. Paint and
// lamp faults change its color. Keep mismatches and fade clones independent.
function sameSurface(mat: Surface, other: THREE.Material | THREE.Material[]): boolean {
  if (mat === other) return true;
  if (!mat.userData.roomPlaster || !(other instanceof THREE.MeshLambertMaterial ||
      other instanceof THREE.MeshStandardMaterial) || !other.userData.roomPlaster) return false;
  return mat.type === other.type && mat.map === other.map && mat.color.equals(other.color) &&
    mat.visible && !mat.transparent && mat.opacity === 1 && mat.depthWrite && mat.side === other.side;
}

// Shared cached boxes have canonical UVs and normals. Other shapes must
// share their actual geometry, including UVs.
export class KosInstancePass {
  private readonly actors = new KosActorVisibility();
  private readonly parts = new KosStaticVisibility();
  private readonly rows: KosSceneryRow[] = [];
  private readonly cube = new THREE.BoxGeometry();
  private readonly view = new THREE.Frustum();
  private readonly matrix = new THREE.Matrix4();
  private readonly hidden: THREE.Mesh[] = [];
  private readonly building: Batch[] = [];
  private readonly shop: Batch[] = [];
  private readonly scene: THREE.Scene;
  readonly dispose: () => void;

  constructor(scene: THREE.Scene, skip: THREE.Object3D[], volume?: KosShadowVolume) {
    this.scene = scene;
    this.collect(scene, this.building, skip);
    for (const row of this.rows) row.mount(scene);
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
      pass.sync(pass.building, camera, refresh);
      pass.sync(pass.shop, camera, refresh);
      // Test the final draws only, after the source meshes have been batched.
      if (panels) pass.parts.begin(pass.view, pass.actors.shadowView, panels);
    };
    scene.onAfterRender = function (renderer, world, camera, geometry, material, group) {
      pass.restore();
      after.call(this, renderer, world, camera, geometry, material, group);
    };
    this.dispose = () => {
      this.restore();
      this.parts.dispose();
      this.clear(this.shop);
      this.clear(this.building);
      for (const row of this.rows) row.dispose();
      this.actors.building.length = this.actors.shop.length = 0;
      this.rows.length = 0;
      this.cube.dispose();
      scene.onBeforeRender = before;
      scene.onAfterRender = after;
    };
  }

  replaceShop(root: THREE.Group): void {
    this.parts.clearShop();
    this.clear(this.shop);
    this.actors.shop.length = 0;
    this.collect(root, this.shop, []);
  }

  private clear(batches: Batch[]): void {
    for (const { draw } of batches) {
      draw.removeFromParent();
      draw.dispose();
    }
    batches.length = 0;
  }

  private collect(root: THREE.Object3D, batches: Batch[], skip: THREE.Object3D[]): void {
    const groups = new Map<string, Source[]>();
    const visit = (mesh: THREE.Object3D): void => {
      if (skip.includes(mesh) || mesh instanceof THREE.LOD || mesh instanceof THREE.Bone) return;
      for (const child of mesh.children) visit(child);
      if (mesh instanceof THREE.Mesh) {
        KosPanel.collect(mesh, root === this.scene ? this.actors.building : this.actors.shop);
        this.parts.collect(mesh, root !== this.scene);
      }
      if (root === this.scene && mesh instanceof THREE.InstancedMesh &&
          (mesh.name.startsWith('distant-tree-') || mesh.name.startsWith('road-curb-') ||
           mesh.name.startsWith('road-grate-') || mesh.name === 'road-markings' ||
           mesh.name === 'kos-roof-eave-cap-tiles' || mesh.name === 'kos-roof-ridge-cap-tiles' ||
           mesh.name === 'kos-roof-ribs-instanced' || mesh.name === 'blockb-lux-slats-instanced' ||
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
      const mat = mesh.material;
      if (!(mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshLambertMaterial ||
          mat instanceof THREE.MeshBasicMaterial) || mat.transparent || mat.alphaTest || mat.depthWrite === false) return;
      const geometry = mesh.geometry;
      const box = geometry instanceof THREE.BoxGeometry && (geometry.userData.canonicalBox || mesh.userData.fixedBoxes);
      const surface = mat.userData.roomPlaster ? 'plaster' : mat.uuid;
      const key = [box ? 'cube' : geometry.uuid, surface, mesh.receiveShadow].join('/');
      const size = box ? new THREE.Vector3(geometry.parameters.width, geometry.parameters.height, geometry.parameters.depth) : undefined;
      const part = { mesh, material: mat, geometry, size };
      const list = groups.get(key);
      if (list) list.push(part);
      else groups.set(key, [part]);
    };
    visit(root);
    for (const sources of groups.values()) {
      if (sources.length < 2) continue;
      const first = sources[0];
      let capacity = 0;
      for (const { mesh } of sources) capacity += mesh instanceof THREE.InstancedMesh ? mesh.count : 1;
      const draw = new THREE.InstancedMesh(first.size ? this.cube : first.geometry, first.material, capacity);
      draw.name = 'kos-repeated-parts';
      draw.visible = draw.frustumCulled = draw.matrixAutoUpdate = false;
      draw.raycast = () => {};
      draw.receiveShadow = first.mesh.receiveShadow;
      draw.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.scene.add(draw);
      batches.push({ draw, sources, stream: new ActiveBuffer() });
    }
  }

  private sync(batches: Batch[], camera: THREE.Camera, refresh: boolean): void {
    if (!(camera.layers.mask & 1)) return;
    for (let i = 0; i < batches.length; i++) {
      const { sources, draw, stream } = batches[i];
      if (Array.isArray(draw.material) || draw.material.transparent || !draw.material.visible) continue;
      const start = this.hidden.length;
      let count = 0;
      let changed = false;
      for (let j = 0; j < sources.length; j++) {
        const { mesh, material, size, geometry } = sources[j];
        // A color-only batch cannot replace an offscreen shadow caster on a refresh.
        if ((refresh && mesh.castShadow) || mesh.material !== material || !sameSurface(material, draw.material) ||
            mesh.geometry !== geometry || mesh.layers.mask !== 1 ||
            mesh.receiveShadow !== draw.receiveShadow || mesh.renderOrder ||
            !shown(mesh, this.scene) || !mesh.intersectsFrustum(this.view) || mesh.matrixWorld.determinant() <= 0) continue;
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
      draw.count = count;
      draw.visible = true;
    }
  }

  private restore(): void {
    this.parts.end();
    this.actors.restore();
    for (let i = 0; i < this.rows.length; i++) this.rows[i].restore();
    if (!this.hidden.length) return;
    for (let i = 0; i < this.hidden.length; i++) this.hidden[i].visible = true;
    this.hidden.length = 0;
    for (let i = 0; i < this.building.length; i++) this.building[i].draw.visible = false;
    for (let i = 0; i < this.shop.length; i++) this.shop[i].draw.visible = false;
  }
}

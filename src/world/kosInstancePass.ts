import { KosSceneryRow } from './kosSceneryRow.ts';
import { ActiveBuffer } from './activeBuffer.ts';
import * as THREE from 'three';

type Source = { mesh: THREE.Mesh; geometry: THREE.BufferGeometry; size?: THREE.Vector3 };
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

// Reuse only the exact same material. Shared cached boxes have canonical UVs
// and normals. Other shapes must share their actual geometry, including UVs.
export class KosInstancePass {
  private readonly rows: KosSceneryRow[] = [];
  private readonly cube = new THREE.BoxGeometry();
  private readonly view = new THREE.Frustum();
  private readonly matrix = new THREE.Matrix4();
  private readonly hidden: THREE.Mesh[] = [];
  private readonly building: Batch[] = [];
  private readonly shop: Batch[] = [];
  private readonly scene: THREE.Scene;
  readonly dispose: () => void;

  constructor(scene: THREE.Scene, skip: THREE.Object3D[]) {
    this.scene = scene;
    this.collect(scene, this.building, skip);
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
      const shadows = renderer.shadowMap;
      if (camera.layers.mask & 1) {
        for (let i = 0; i < pass.rows.length; i++) pass.rows[i].sync(pass.view, shadows.enabled && (shadows.autoUpdate || shadows.needsUpdate));
      }
      // During a depth pass keep each caster in the existing sun culler.
      const refreshing = shadows.enabled && (shadows.autoUpdate || shadows.needsUpdate);
      pass.sync(pass.building, camera, refreshing);
      pass.sync(pass.shop, camera, refreshing);
    };
    scene.onAfterRender = function (renderer, world, camera, geometry, material, group) {
      pass.restore();
      after.call(this, renderer, world, camera, geometry, material, group);
    };
    this.dispose = () => {
      this.restore();
      this.clear(this.shop);
      this.clear(this.building);
      for (const row of this.rows) row.dispose();
      this.rows.length = 0;
      this.cube.dispose();
      scene.onBeforeRender = before;
      scene.onAfterRender = after;
    };
  }

  replaceShop(root: THREE.Group): void {
    this.clear(this.shop);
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
      const mat = mesh.material;
      if (!(mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshLambertMaterial ||
          mat instanceof THREE.MeshBasicMaterial) || mat.transparent || mat.alphaTest || mat.depthWrite === false) return;
      const geometry = mesh.geometry;
      const box = geometry instanceof THREE.BoxGeometry && (geometry.userData.canonicalBox || mesh.userData.fixedBoxes);
      // Merge only existing unit-cube batches for shadow casters. Replacing
      // ordinary boxes with a scaled cube can move edges by a pixel when the
      // depth pass switches back to the originals.
      if (mesh.castShadow && (!(mesh instanceof THREE.InstancedMesh) || !box)) return;
      const key = [box ? 'cube' : geometry.uuid, mat.uuid, mesh.receiveShadow, mesh.castShadow].join('/');
      const size = box ? new THREE.Vector3(geometry.parameters.width, geometry.parameters.height, geometry.parameters.depth) : undefined;
      const part = { mesh, geometry, size };
      const list = groups.get(key);
      if (list) list.push(part);
      else groups.set(key, [part]);
    };
    visit(root);
    for (const sources of groups.values()) {
      const first = sources[0];
      // A pair saves only one call on cached frames and reorders adjacent
      // surfaces at the gate. Leave pairs in their original render order.
      if (sources.length < (first.mesh.castShadow ? 3 : 2)) continue;
      let capacity = 0;
      for (const { mesh } of sources) capacity += mesh instanceof THREE.InstancedMesh ? mesh.count : 1;
      const draw = new THREE.InstancedMesh(first.size ? this.cube : first.geometry, first.mesh.material, capacity);
      draw.name = 'kos-repeated-parts';
      draw.visible = draw.frustumCulled = draw.matrixAutoUpdate = false;
      draw.raycast = () => {};
      draw.receiveShadow = first.mesh.receiveShadow;
      draw.castShadow = first.mesh.castShadow;
      draw.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.scene.add(draw);
      batches.push({ draw, sources, stream: new ActiveBuffer() });
    }
  }

  private sync(batches: Batch[], camera: THREE.Camera, refreshing: boolean): void {
    if (!(camera.layers.mask & 1)) return;
    for (let i = 0; i < batches.length; i++) {
      const { sources, draw, stream } = batches[i];
      if (refreshing && draw.castShadow) continue;
      if (Array.isArray(draw.material) || draw.material.transparent || !draw.material.visible) continue;
      const start = this.hidden.length;
      let count = 0;
      let changed = false;
      for (let j = 0; j < sources.length; j++) {
        const { mesh, size, geometry } = sources[j];
        if (draw.castShadow && !mesh.matrixWorld.equals(identity)) continue;
        if (mesh.material !== draw.material || mesh.geometry !== geometry || mesh.layers.mask !== 1 ||
            mesh.receiveShadow !== draw.receiveShadow || mesh.castShadow !== draw.castShadow || mesh.renderOrder ||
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
    for (let i = 0; i < this.rows.length; i++) this.rows[i].restore();
    if (!this.hidden.length) return;
    for (let i = 0; i < this.hidden.length; i++) this.hidden[i].visible = true;
    this.hidden.length = 0;
    for (let i = 0; i < this.building.length; i++) this.building[i].draw.visible = false;
    for (let i = 0; i < this.shop.length; i++) this.shop[i].draw.visible = false;
  }
}

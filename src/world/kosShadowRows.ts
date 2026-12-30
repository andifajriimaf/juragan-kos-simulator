import * as THREE from 'three';
import { ActiveBuffer } from './activeBuffer.ts';
import { shown, writeMatrix } from './kosSunBatch.ts';

const LIMIT = 64;

// Keep the original camera buffer intact, including the wind transforms
// and the off-screen suffix appended by KosTreeBatches on a shadow refresh.
class ShadowRow {
  private readonly source: THREE.InstancedMesh;
  private readonly tree: boolean;
  private readonly draw: THREE.InstancedMesh;
  private readonly position: THREE.BufferAttribute;
  private readonly version: number;
  private readonly stream = new ActiveBuffer();
  private light?: THREE.Frustum;
  private readonly rows: KosShadowRows;
  private readonly scene: THREE.Scene;

  constructor(source: THREE.InstancedMesh, position: THREE.BufferAttribute, rows: KosShadowRows, scene: THREE.Scene) {
    this.source = source;
    this.position = position;
    this.version = position.version;
    this.tree = source.name.startsWith('kos-tree-');
    this.rows = rows;
    this.scene = scene;
    if (!source.geometry.boundingBox) source.geometry.computeBoundingBox();
    const draw = this.draw = new THREE.InstancedMesh(source.geometry, source.material, source.instanceMatrix.count);
    draw.name = 'kos-sun-row';
    draw.castShadow = true;
    draw.visible = draw.matrixAutoUpdate = false;
    draw.userData.shadowPruned = draw.userData.noOcclusion = true;
    draw.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    draw.raycast = () => {};
    draw.intersectsFrustum = view => view === this.light && this.pack(view);
  }

  mount(): void { this.scene.add(this.draw); }

  prepare(light: THREE.Frustum): void {
    const { source, draw, rows } = this;
    const local = source.geometry.boundingBox;
    const m = source.material;
    const n = this.tree ? source.userData.shadowCount : source.count;
    if (!source.castShadow || !draw.castShadow || draw.parent !== this.scene ||
        !Number.isInteger(n) || n <= 0 || n > rows.remaining || n > draw.instanceMatrix.count ||
        n > source.instanceMatrix.count || !local || local.isEmpty() || source.geometry !== draw.geometry ||
        this.position !== source.geometry.attributes.position || this.position.version !== this.version ||
        source.layers.mask !== 1 || source.morphTexture || source.customDepthMaterial ||
        m !== draw.material || !(m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshLambertMaterial) ||
        !m.visible || m.transparent || m.opacity !== 1 || m.alphaTest || m.alphaHash || m.alphaMap ||
        m.clippingPlanes?.length || m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile ||
        m.displacementMap || !shown(source, this.scene)) return;
    rows.remaining -= n;
    this.light = light;
    source.castShadow = false;
    draw.visible = true;
    draw.matrixWorld.copy(source.matrixWorld);
  }

  // The sun updates its planes after scene.onBeforeRender. Preserve the
  // source's original group test before filtering individual instances.
  private pack(view: THREE.Frustum): boolean {
    const { source, draw } = this;
    if (source.frustumCulled && !source.intersectsFrustum(view)) return false;
    const { box, matrix, world } = this.rows;
    const n = this.tree ? source.userData.shadowCount : source.count;
    let count = 0, changed = false;
    for (let i = 0; i < n; i++) {
      source.getMatrixAt(i, matrix);
      world.multiplyMatrices(source.matrixWorld, matrix);
      box.copy(source.geometry.boundingBox!).applyMatrix4(world).expandByScalar(0.04);
      if (!view.intersectsBox(box)) continue;
      if (writeMatrix(draw, count++, matrix)) changed = true;
    }
    if (count && (changed || count > draw.count)) this.stream.upload(draw.instanceMatrix, count);
    draw.count = count;
    return count > 0;
  }

  restore(): void {
    if (this.light) this.source.castShadow = true;
    this.light = undefined;
    this.draw.visible = false;
  }

  dispose(): void {
    this.restore();
    this.draw.removeFromParent();
    this.draw.dispose();
  }
}

export class KosShadowRows {
  private readonly rows: ShadowRow[] = [];
  readonly box = new THREE.Box3();
  readonly matrix = new THREE.Matrix4();
  readonly world = new THREE.Matrix4();
  remaining = 0;

  collect(mesh: THREE.InstancedMesh, scene: THREE.Scene): void {
    const position = mesh.geometry.attributes.position;
    if (mesh.castShadow && mesh.instanceMatrix.count <= LIMIT && position instanceof THREE.BufferAttribute &&
        (mesh.name.startsWith('kos-tree-') || mesh.parent?.name === 'kos-street-lamps')) {
      this.rows.push(new ShadowRow(mesh, position, this, scene));
    }
  }

  mount(): void {
    for (const row of this.rows) row.mount();
  }

  prepare(light: THREE.Frustum): void {
    this.remaining = LIMIT;
    for (let i = 0; i < this.rows.length; i++) this.rows[i].prepare(light);
  }

  restore(): void {
    for (let i = 0; i < this.rows.length; i++) this.rows[i].restore();
  }

  dispose(): void {
    for (const row of this.rows) row.dispose();
    this.rows.length = 0;
  }
}

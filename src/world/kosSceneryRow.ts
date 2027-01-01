import * as THREE from 'three';
import { ActiveBuffer } from './activeBuffer.ts';

// Rows span both ends of the map. Keep the authored order, UVs and seasonal
// colors, packing only visible members into a render-only copy when needed.
export class KosSceneryRow {
  private readonly source: THREE.InstancedMesh;
  private readonly draw: THREE.InstancedMesh;
  private readonly bounds: THREE.Sphere[] = [];
  private readonly indices: Int32Array;
  private readonly world = new THREE.Matrix4();
  private sourceCount = -1;
  private matricesRef?: THREE.InstancedBufferAttribute;
  private colorsRef?: THREE.InstancedBufferAttribute | null;
  private readonly matrices = new ActiveBuffer();
  private readonly colors = new ActiveBuffer();
  private matrixVersion = -1;
  private colorVersion = -1;
  private swapped = false;
  private readonly transform = new THREE.Matrix4();

  constructor(source: THREE.InstancedMesh) {
    this.source = source;
    // Garden rows grow after unlocking land. Allocate once for the backing
    // buffer capacity even if the batch starts with only ten members.
    const capacity = source.instanceMatrix.count;
    const draw = this.draw = new THREE.InstancedMesh(source.geometry, source.material, capacity);
    this.indices = new Int32Array(capacity).fill(-1);
    for (let i = 0; i < capacity; i++) this.bounds.push(new THREE.Sphere());
    draw.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (source.instanceColor) {
      draw.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
      draw.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    draw.name = 'visible-' + source.name;
    draw.visible = draw.matrixAutoUpdate = draw.frustumCulled = false;
    draw.raycast = () => {};
    draw.userData.noOcclusion = true;
  }

  mount(scene: THREE.Scene): void {
    scene.add(this.draw);
  }

  sync(view: THREE.Frustum, refresh: boolean): void {
    const { source, draw } = this;
    if (source.castShadow && refresh || !source.visible || source.count > this.bounds.length ||
        source.geometry !== draw.geometry || !!source.instanceColor !== !!draw.instanceColor ||
        source.material !== draw.material || source.layers.mask !== 1 || !source.intersectsFrustum(view)) return;
    for (let parent = source.parent; parent; parent = parent.parent) if (!parent.visible) return;
    if (!source.parent) return;
    // Reuse world-space bounds while only the camera moves. Dynamic rows
    // (clouds, seasonal colors) still follow the current source buffers.
    const dirty = this.matricesRef !== source.instanceMatrix || this.sourceCount !== source.count ||
      this.matrixVersion !== source.instanceMatrix.version || !this.world.equals(source.matrixWorld);
    const tinted = this.colorsRef !== source.instanceColor || this.colorVersion !== source.instanceColor?.version;
    if (dirty) {
      if (!source.geometry.boundingSphere) source.geometry.computeBoundingSphere();
      const sphere = source.geometry.boundingSphere;
      if (!sphere) return;
      this.world.copy(source.matrixWorld);
      this.matricesRef = source.instanceMatrix;
      this.sourceCount = source.count;
      for (let i = 0; i < source.count; i++) {
        source.getMatrixAt(i, this.transform);
        this.bounds[i].copy(sphere).applyMatrix4(this.transform).applyMatrix4(this.world);
      }
      this.matrixVersion = source.instanceMatrix.version;
    }
    let n = 0, changed = false;
    for (let i = 0; i < source.count; ++i) {
      if (!view.intersectsSphere(this.bounds[i])) continue;
      const moved = this.indices[n] !== i;
      if (dirty || moved) draw.instanceMatrix.copyAt(n, source.instanceMatrix, i);
      if ((tinted || moved) && draw.instanceColor && source.instanceColor) draw.instanceColor.copyAt(n, source.instanceColor, i);
      this.indices[n++] = i;
      changed ||= moved;
    }
    this.colorsRef = source.instanceColor;
    this.colorVersion = source.instanceColor?.version ?? -1;
    if (dirty || changed || n > draw.count) this.matrices.upload(draw.instanceMatrix, n);
    if (draw.instanceColor && (tinted || changed || n > draw.count)) this.colors.upload(draw.instanceColor, n);
    draw.count = n;
    draw.receiveShadow = source.receiveShadow;
    draw.matrixWorld.copy(source.matrixWorld);
    draw.visible = n !== 0;
    source.visible = false;
    this.swapped = true;
  }

  restore(): void {
    if (this.swapped) this.source.visible = true;
    this.swapped = this.draw.visible = false;
  }

  dispose(): void {
    this.restore();
    this.draw.removeFromParent();
    this.draw.dispose();
  }
}

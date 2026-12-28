import { Camera, Frustum, InstancedMesh, Matrix4, Mesh, Object3D, Scene } from 'three';

// All market umbrellas come from the same batched factory. Keep each
// articulated transform, canopy colour and shadow. Instance only the five
// identical non-casting hardware meshes across the eleven rigs.
export class MarketUmbrellas {
  // The batched market factory uses one fixed dome shape. Every rig is
  // released together when the market closes. Materials remain per NPC.
  private dome?: Mesh['geometry'];
  private readonly batches: InstancedMesh[] = [];
  private readonly sources: { root: Object3D; holder: Object3D; parts: Mesh[] }[] = [];
  private readonly frustum = new Frustum();
  private readonly projection = new Matrix4();
  private readonly hidden: Mesh[] = [];

  register(scene: Scene, root: Object3D, capacity: number): void {
    if (this.sources.some(s => s.root === root)) return;
    const holder = root.getObjectByName('marketUmbrella');
    if (!holder) return;
    const parts: Mesh[] = [];
    holder.traverse(part => {
      if (!(part instanceof Mesh)) return;
      if (!part.castShadow) parts.push(part);
      else if (part.name === 'marketUmbrellaDome') {
        if (!this.dome) this.dome = part.geometry;
        else if (this.dome !== part.geometry) {
          part.geometry.dispose();
          part.geometry = this.dome;
        }
      }
    });
    if (!parts.length || this.sources.length >= capacity) return;
    if (!this.batches.length) {
      for (const part of parts) {
        const batch = new InstancedMesh(part.geometry, part.material, capacity);
        batch.frustumCulled = false;
        batch.receiveShadow = part.receiveShadow;
        batch.visible = false;
        batch.name = 'marketUmbrellaHardware';
        scene.add(batch);
        this.batches.push(batch);
      }
    }
    if (parts.length === this.batches.length) this.sources.push({ root, holder, parts });
  }

  prepare(camera: Camera): void {
    if (!this.sources.length) return;
    this.frustum.setFromProjectionMatrix(this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (let i = 0; i < this.batches.length; i++) this.batches[i].count = 0;
    for (let i = 0; i < this.sources.length; i++) {
      const source = this.sources[i];
      if (!source.root.visible || !source.holder.visible) continue;
      for (let j = 0; j < source.parts.length; j++) {
        const part = source.parts[j];
        if (!part.visible) continue;
        part.visible = false;
        this.hidden.push(part);
        if (!this.frustum.intersectsObject(part)) continue;
        const batch = this.batches[j];
        batch.setMatrixAt(batch.count++, part.matrixWorld);
      }
    }
    for (let i = 0; i < this.batches.length; i++) {
      const batch = this.batches[i];
      batch.visible = batch.count > 0;
      if (batch.visible) batch.instanceMatrix.needsUpdate = true;
    }
  }

  restore(): void {
    for (let i = 0; i < this.hidden.length; i++) this.hidden[i].visible = true;
    this.hidden.length = 0;
    for (let i = 0; i < this.batches.length; i++) this.batches[i].visible = false;
  }

  dispose(): void {
    this.restore();
    for (const batch of this.batches) {
      batch.removeFromParent();
      batch.dispose();
    }
    this.dome = undefined;
    this.sources.length = this.batches.length = 0;
  }
}

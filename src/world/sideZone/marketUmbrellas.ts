import { deferAbsentVisual } from './marketTransforms.ts';
import { bindPalmUmbrella, createPalmUmbrellaMesh } from '../handPropMeshes.ts';
import { shadowInView } from './marketCaster.ts';
import { Box3, Vector3, Camera, Group, MeshStandardMaterial, Frustum, InstancedMesh, Matrix4, Mesh, Object3D, Scene } from 'three';

// All market umbrellas come from the same batched factory. Keep each
// articulated transform, canopy colour and shadow. Instance only the five
// identical non-casting hardware meshes across the eleven rigs.
export class MarketUmbrellas {
  // The batched market factory uses one fixed dome shape. Every rig is
  // released together when the market closes. Materials remain per NPC.
  private dome?: Mesh['geometry'];
  private template?: Group;
  private readonly owned = new Set<{ dispose(): void }>();

  // Build and merge the hardware once per market, before the first rain.
  // Each NPC keeps independent joints and fabric colour. The pool owns
  // geometry and rigid materials. The prop library owns the two textures.
  readonly create = (hex: number): ReturnType<typeof createPalmUmbrellaMesh> => {
    if (!this.template) {
      const { group } = createPalmUmbrellaMesh(hex, true);
      group.traverse(part => {
        // Object3D.clone serializes userData. Never serialize a canvas texture.
        delete part.userData.canopyMat;
        if (!(part instanceof Mesh)) return;
        part.geometry.userData.shared = true;
        this.owned.add(part.geometry);
        this.owned.add(part.material);
        if (part.name !== 'marketUmbrellaDome') part.material.userData.shared = true;
      });
      this.template = group;
    }
    const holder = this.template.clone();
    deferAbsentVisual(holder);
    const dome = holder.getObjectByName('marketUmbrellaDome');
    if (!(dome instanceof Mesh) || !(dome.parent instanceof Group) || !(dome.material instanceof MeshStandardMaterial)) {
      throw new Error('Invalid market umbrella template');
    }
    const fabric = dome.material.clone();
    fabric.color.setHex(hex);
    dome.material = fabric;
    return bindPalmUmbrella(holder, dome.parent, fabric);
  };
  private readonly ranges: { start: number; count: number }[] = [];
  private readonly batches: InstancedMesh[] = [];
  private readonly shadowBounds = new Box3();
  private readonly corner = new Vector3();
  private readonly domes: { mesh: Mesh; holder: Object3D; root: Object3D; omitted: boolean; suppressed: boolean }[] = [];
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
        if (!part.geometry.boundingBox) part.geometry.computeBoundingBox();
        this.domes.push({ mesh: part, holder, root, omitted: true, suppressed: false });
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
        this.ranges.push({ start: 0, count: 0 });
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
      if (batch.visible) {
        // Every live instance is rewritten above, even after a skipped draw.
        const range = this.ranges[i];
        range.count = batch.count * 16;
        batch.instanceMatrix.clearUpdateRanges();
        batch.instanceMatrix.updateRanges.push(range);
        batch.instanceMatrix.needsUpdate = true;
      }
    }
  }

  // prepare(camera) has already updated the frustum. The canopy can project
  // past a hidden actor, so test its own swept box and track re-entry.
  prepareShadows(refresh: boolean): boolean {
    for (const dome of this.domes) {
      const mesh = dome.mesh;
      if (!dome.root.visible || !dome.holder.visible || !mesh.visible || !mesh.castShadow) {
        if (refresh) dome.omitted = true;
        continue;
      }
      if (!refresh && !dome.omitted) continue;
      const box = mesh.geometry.boundingBox;
      const reaches = !box || shadowInView(this.frustum,
        this.shadowBounds.copy(box).applyMatrix4(mesh.matrixWorld), this.corner);
      if (!refresh) {
        if (reaches) return true;
        continue;
      }
      dome.omitted = !reaches;
      if (dome.omitted) {
        mesh.castShadow = false;
        dome.suppressed = true;
      }
    }
    return refresh;
  }

  restore(): void {
    for (const dome of this.domes) {
      if (dome.suppressed) dome.mesh.castShadow = true;
      dome.suppressed = false;
    }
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
    for (const resource of this.owned) resource.dispose();
    this.owned.clear();
    this.template = undefined;
    this.dome = undefined;
    this.ranges.length = this.domes.length = this.sources.length = this.batches.length = 0;
  }
}

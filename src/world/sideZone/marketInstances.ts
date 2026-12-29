import * as THREE from 'three';

type Part = { mesh: THREE.Mesh; original: THREE.Material };
type Batch = { draw: THREE.InstancedMesh; parts: Part[]; casts: boolean };

// Keep the original hierarchy available for camera fading and seasonal tints.
// Only substitute draws between the scene's before/after render hooks.
export class MarketInstances {
  private readonly layers = new Map<string, Batch>();
  private readonly view = new THREE.Frustum();
  private readonly projection = new THREE.Matrix4();
  private readonly hidden: THREE.Mesh[] = [];
  private readonly extra: THREE.Mesh[] = [];
  private tail?: THREE.Object3D;
  private trees = -1;
  private size = -1;
  private roots = -1;

  private readonly scene: THREE.Scene;

  constructor(scene: THREE.Scene) { this.scene = scene; }

  private rebuild(trees: THREE.Group[], plants: THREE.Object3D) {
    this.tail = plants.children.at(-1);
    this.size = plants.children.length;
    this.trees = trees.length;
    for (const batch of this.layers.values()) {
      batch.parts.length = 0;
    }
    const collect = (mesh: THREE.Object3D) => {
      if (!(mesh instanceof THREE.Mesh) || mesh instanceof THREE.InstancedMesh || Array.isArray(mesh.material)) return;
      const mat = mesh.userData.__sideOccOrigMat ?? mesh.material;
      const shared = mat.name.startsWith('cozy_') || mesh.name === '__propContactShadow';
      const key = [mesh.geometry.uuid, shared ? mat.name : mat.uuid, mesh.castShadow, mesh.receiveShadow, mesh.renderOrder].join('|');
      let batch = this.layers.get(key);
      if (!batch) {
        // One part per template per slot. Larger future sets fall back to individual draws.
        const draw = new THREE.InstancedMesh(mesh.geometry, mat, Math.max(12, this.size + trees.length));
        draw.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        draw.frustumCulled = false;
        draw.receiveShadow = mesh.receiveShadow;
        draw.renderOrder = mesh.renderOrder;
        draw.visible = false;
        draw.onBeforeShadow = () => { draw.count = draw.userData.depthCount; };
        draw.onAfterShadow = () => { draw.count = draw.userData.colorCount; };
        batch = { draw, parts: [], casts: mesh.castShadow };
        this.layers.set(key, batch);
      }
      if (!batch.parts.length) batch.draw.material = mat;
      batch.parts.push({ mesh, original: mat });
    };
    for (const tree of trees) tree.traverse(collect);
    plants.traverse(collect);
    // Contact decals retain their individual transforms and follow seller hours.
    this.scene.traverse(obj => {
      if (obj.name === '__contactShadow' || obj.name === '__buildingContactShadow') collect(obj);
    });
    for (const [key, batch] of this.layers) {
      if (batch.parts.length < 2) {
        batch.draw.removeFromParent();
        batch.draw.dispose();
        this.layers.delete(key);
      } else if (!batch.draw.parent) this.scene.add(batch.draw);
    }
  }

  prepare(trees: THREE.Group[], plants: THREE.Object3D) {
    if (this.scene.children.length !== this.roots || this.trees !== trees.length || this.size !== plants.children.length || this.tail !== plants.children.at(-1)) {
      this.rebuild(trees, plants);
      this.roots = this.scene.children.length;
    }
  }

  sync(camera: THREE.Camera, refresh: boolean) {
    this.view.setFromProjectionMatrix(this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const { draw, parts, casts } of this.layers.values()) {
      let count = 0;
      let changed = false;
      this.extra.length = 0;
      for (const { mesh, original } of parts) {
        if (!mesh.visible || !original.visible || mesh.material !== original || !mesh.layers.test(camera.layers)) continue;
        if (mesh.parent && !mesh.parent.visible) continue;
        const color = this.view.intersectsObject(mesh);
        const depth = refresh && mesh.castShadow;
        // Camera-only instances cannot occupy a slot in the shadow prefix.
        if (color && refresh && !depth && casts) continue;
        if (count + this.extra.length >= draw.instanceMatrix.count) continue;
        mesh.visible = false;
        this.hidden.push(mesh);
        if (color) changed = writeInstance(draw, count++, mesh.matrixWorld) || changed;
        else if (depth) this.extra.push(mesh);
      }
      draw.count = draw.userData.colorCount = count;
      for (const mesh of this.extra) changed = writeInstance(draw, count++, mesh.matrixWorld) || changed;
      draw.userData.depthCount = count;
      draw.visible = count > 0;
      draw.castShadow = refresh && casts;
      if (changed) draw.instanceMatrix.needsUpdate = true;
    }
  }

  restore() {
    for (const mesh of this.hidden) mesh.visible = true;
    this.hidden.length = 0;
  }

  dispose() {
    this.restore();
    for (const { draw } of this.layers.values()) {
      draw.removeFromParent();
      draw.dispose();
    }
    this.layers.clear();
  }
}

function writeInstance(draw: THREE.InstancedMesh, slot: number, world: THREE.Matrix4) {
  const array = draw.instanceMatrix.array;
  for (let i = 0; i < 16; i++) {
    if (array[slot * 16 + i] !== Math.fround(world.elements[i])) {
      draw.setMatrixAt(slot, world);
      return true;
    }
  }
  return false;
}

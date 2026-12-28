import * as THREE from 'three';

type Part = THREE.Mesh<THREE.BufferGeometry, THREE.Material>;

/** Only permanent Cozy trees. The original hierarchy drives wind, scale and
 * seasonal visibility. Each layer shares its tint within this map. */
export class KosTreeBatches {
  private readonly scene: THREE.Scene;
  private readonly batches: { mesh: THREE.InstancedMesh; parts: Part[] }[] = [];
  private readonly projection = new THREE.Matrix4();
  private readonly frustum = new THREE.Frustum();
  private disposed = false;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    // World matrices are current here, before Three uploads the instance buffers.
    const previous = scene.onBeforeRender;
    const trees = this;
    scene.onBeforeRender = function (renderer, world, camera, geometry, material, group) {
      previous.call(this, renderer, world, camera, geometry, material, group);
      const shadows = renderer.shadowMap;
      trees.sync(camera, shadows.enabled && (shadows.autoUpdate || shadows.needsUpdate));
    };
    this.dispose = () => {
      this.disposed = true;
      scene.onBeforeRender = previous;
      this.batches.length = 0;
    };
  }

  readonly dispose: () => void;

  add(mounts: THREE.Group[]): void {
    if (this.disposed || !mounts.length) return;
    const layers = new Map<string, Part[]>();
    let supported = true;
    for (const mount of mounts) {
      mount.traverse(part => {
        if (!(part instanceof THREE.Mesh)) return;
        const mat = part.material;
        if (!(mat instanceof THREE.Material) ||
            (!/^(cozy_|fir_)/.test(mat.name) && part.name !== '__propContactShadow')) {
          supported = false;
          return;
        }
        const key = [part.geometry.uuid, mat.name, part.castShadow, part.receiveShadow].join('|');
        const parts = layers.get(key);
        if (parts) parts.push(part);
        else layers.set(key, [part]);
      });
    }
    // Leave legacy GLB fallbacks completely untouched.
    if (!supported || !layers.size) return;
    for (const parts of layers.values()) {
      const first = parts[0];
      const mesh = new THREE.InstancedMesh(first.geometry, first.material, parts.length);
      mesh.name = 'kos-tree-' + (first.material.name || first.name);
      mesh.castShadow = first.castShadow;
      mesh.receiveShadow = first.receiveShadow;
      mesh.renderOrder = first.renderOrder;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      let cameraCount = 0;
      mesh.onBeforeShadow = () => {
        cameraCount = mesh.count;
        mesh.count = mesh.userData.shadowCount;
      };
      mesh.onAfterShadow = () => { mesh.count = cameraCount; };
      this.batches.push({ mesh, parts });
      this.scene.add(mesh);
    }
    for (const mount of mounts) mount.visible = false;
  }

  sync(camera: THREE.Camera, refreshShadows: boolean): void {
    this.frustum.setFromProjectionMatrix(this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (let i = 0; i < this.batches.length; i++) {
      const { mesh, parts } = this.batches[i];
      let count = 0;
      for (let j = 0; j < parts.length; j++) {
        const part = parts[j];
        if (!part.visible || !part.material.visible) continue;
        if (part.frustumCulled && !this.frustum.intersectsObject(part)) continue;
        mesh.setMatrixAt(count++, part.matrixWorld);
      }
      mesh.count = count;
      mesh.visible = count > 0;
      if (refreshShadows && mesh.castShadow && count < parts.length) {
        // The shadow pass runs first. Include off-camera casters there only.
        for (let j = 0; j < parts.length; j++) {
          const part = parts[j];
          if (part.visible && part.material.visible && part.frustumCulled && !this.frustum.intersectsObject(part)) {
            mesh.setMatrixAt(count++, part.matrixWorld);
          }
        }
        mesh.visible = count > 0;
      }
      mesh.userData.shadowCount = count;
      if (count > 0) mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

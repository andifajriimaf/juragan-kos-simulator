import * as THREE from 'three';
import type { GraphicsPresetId } from '../../game/core/graphicsPreset.ts';

/** Static instances keep the same matrices/colors; only their culling bounds change. */
export function splitLakeInstances(source: THREE.InstancedMesh, size = 16): THREE.InstancedMesh[] {
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  const sectors = new Map<string, number[]>();
  for (let i = 0; i < source.count; i++) {
    source.getMatrixAt(i, matrix);
    const key = `${Math.floor(matrix.elements[12] / size)}:${Math.floor(matrix.elements[14] / size)}`;
    const indices = sectors.get(key) ?? [];
    indices.push(i);
    sectors.set(key, indices);
  }
  if (sectors.size <= 1) {
    source.frustumCulled = true;
    source.computeBoundingSphere();
    return [source];
  }
  const batches: THREE.InstancedMesh[] = [];
  for (const indices of sectors.values()) {
    const batch = new THREE.InstancedMesh(source.geometry, source.material, indices.length);
    batch.name = batches.length ? `${source.name}_${batches.length}` : source.name;
    batch.castShadow = source.castShadow;
    batch.receiveShadow = source.receiveShadow;
    batch.renderOrder = source.renderOrder;
    for (let j = 0; j < indices.length; j++) {
      source.getMatrixAt(indices[j], matrix);
      batch.setMatrixAt(j, matrix);
      if (source.instanceColor) {
        source.getColorAt(indices[j], color);
        batch.setColorAt(j, color);
      }
    }
    batch.computeBoundingSphere();
    batches.push(batch);
  }
  source.dispose(); // Only the old instance buffers, not shared geometry/material.
  return batches;
}

/** Fixed pool size per preset; relocation doesn't alter shader light count every frame. */
export class LakeLightPool {
  private readonly anchors: readonly THREE.Vector4[];
  private readonly lights: THREE.PointLight[];
  private count: number;
  private intensity = 0;
  constructor(parent: THREE.Object3D, coords: readonly (readonly [number, number, number, number])[]) {
    this.anchors = coords.map(([x,y,z,d]) => new THREE.Vector4(x,y,z,d));
    this.lights = this.anchors.map(a => {
      const light = new THREE.PointLight(0xffe09e, 0, a.w, 1.15);
      light.position.set(a.x,a.y,a.z);
      light.visible = false;
      parent.add(light);
      return light;
    });
    this.count = this.lights.length;
  }
  setPreset(preset: GraphicsPresetId): void {
    this.count = preset === 'hemat' ? Math.min(2, this.lights.length) : this.lights.length;
    for (let i = 0; i < this.lights.length; i++) {
      const light = this.lights[i], a = this.anchors[i];
      light.visible = this.intensity > 0 && i < this.count;
      light.position.set(a.x,a.y,a.z);
      light.distance = a.w;
    }
  }
  setIntensity(value: number): void {
    this.intensity = value;
    for (let i = 0; i < this.lights.length; i++) {
      this.lights[i].intensity = value;
      this.lights[i].visible = value > 0 && i < this.count;
    }
  }

  // Three gathers visible lights synchronously. Warm both shader counts
  // without ever rendering the alternate state or changing any intensity.
  compileVariants(renderer: Pick<THREE.WebGLRenderer, 'compileAsync'>, scene: THREE.Scene, camera: THREE.Camera): Promise<unknown> {
    let alternate: Promise<unknown>;
    try {
      for (let i = 0; i < this.count; i++) this.lights[i].visible = this.intensity === 0;
      alternate = renderer.compileAsync(scene, camera);
    } finally {
      for (let i = 0; i < this.count; i++) this.lights[i].visible = this.intensity > 0;
    }
    return Promise.all([alternate, renderer.compileAsync(scene, camera)]);
  }
  update(x: number, z: number): void {
    if (this.count === this.lights.length || this.intensity <= 0) return;
    let first = -1, second = -1, d1 = Infinity, d2 = Infinity;
    for (let i = 0; i < this.anchors.length; i++) {
      const a = this.anchors[i];
      const d = (a.x-x)**2 + (a.z-z)**2;
      if (d < d1) { second = first; d2 = d1; first = i; d1 = d; }
      else if (d < d2) { second = i; d2 = d; }
    }
    for (let i = 0; i < this.count; i++) {
      const a = this.anchors[i === 0 ? first : second];
      const light = this.lights[i];
      light.position.set(a.x,a.y,a.z);
      light.distance = a.w;
    }
  }
}

/** Ambient-only animation can sleep away from the shoreline; fishing gameplay never sleeps. */
export function lakeAmbientNear(x: number, z: number): boolean {
  return x >= -4 && x <= 25 && z >= -30 && z <= 15;
}

export function activePointCount(points: THREE.Points): number {
  return Math.min(points.geometry.getAttribute('position').count, points.geometry.drawRange.count);
}

/** Keep high geometry intact; the optional Hemat variant shares material/transforms. */
export class LakeGeometryVariants {
  private readonly variants: {mesh: THREE.Mesh; full: THREE.BufferGeometry; low: THREE.BufferGeometry}[] = [];
  add(mesh: THREE.Mesh, low: THREE.BufferGeometry): void {
    this.variants.push({mesh, full: mesh.geometry, low});
  }
  setPreset(preset: GraphicsPresetId): void {
    for (const {mesh, full, low} of this.variants) {
      const geometry = preset === 'hemat' ? low : full;
      if (mesh.geometry === geometry) continue;
      mesh.geometry = geometry;
      if (mesh instanceof THREE.InstancedMesh) mesh.computeBoundingSphere();
    }
  }
  // The owning scene disposes the currently attached geometry.
  disposeInactive(): void {
    for (const {mesh, full, low} of this.variants) (mesh.geometry === full ? low : full).dispose();
    this.variants.length = 0;
  }
}

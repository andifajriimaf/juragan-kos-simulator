import * as THREE from 'three';
import { ActiveBuffer } from './activeBuffer.ts';

export type KosPart = {
  mesh: THREE.Mesh;
  material: THREE.Material;
  geometry: THREE.BufferGeometry;
  size?: THREE.Vector3;
  captured?: boolean;
};

export function shown(mesh: THREE.Object3D, scene: THREE.Scene): boolean {
  for (let node: THREE.Object3D | null = mesh; node; node = node.parent) {
    if (!node.visible) return false;
    if (node === scene) return true;
  }
  return false;
}

// Most transforms stay fixed between frames. Compare at GPU precision.
export function writeMatrix(draw: THREE.InstancedMesh, index: number, matrix: THREE.Matrix4): boolean {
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

function solid(part: KosPart): boolean {
  const { mesh, material: m } = part;
  return mesh.castShadow && mesh.geometry === part.geometry && mesh.material === m && mesh.frustumCulled &&
    mesh.layers.mask === 1 && !mesh.customDepthMaterial && !mesh.customDistanceMaterial &&
    mesh.onBeforeShadow === THREE.Object3D.prototype.onBeforeShadow &&
    mesh.onAfterShadow === THREE.Object3D.prototype.onAfterShadow &&
    (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshLambertMaterial) &&
    m.opacity === 1 && m.depthTest && m.depthWrite && m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile &&
    mesh.geometry.drawRange.start === 0 && mesh.geometry.drawRange.count === Infinity &&
    m.visible && !m.clipShadows && !m.polygonOffset && m.side === THREE.FrontSide && m.shadowSide === null && !m.transparent && !m.alphaTest &&
    !m.alphaHash && !m.alphaMap && !m.displacementMap && !m.wireframe && !m.clippingPlanes?.length &&
    !(mesh instanceof THREE.InstancedMesh && mesh.count > mesh.instanceMatrix.count);
}

// Kos has one shadow light. Opaque parts sharing geometry use the very same PCF
// depth shader regardless of their paint, texture or receiving material.
// Capture candidates BEFORE color culling: an off-screen roof can cast a
// visible shadow. WebGLShadowMap updates the light frustum later, so pack
// only at the sun's own intersection test, before Three uploads attributes.
export class KosSunBatch {
  private readonly scene: THREE.Scene;
  private readonly sun: THREE.DirectionalLight;
  private readonly sources: KosPart[];
  private readonly active: KosPart[] = [];
  private readonly draw: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly stream = new ActiveBuffer();
  private readonly matrix = new THREE.Matrix4();

  constructor(scene: THREE.Scene, sun: THREE.DirectionalLight, geometry: THREE.BufferGeometry, sources: KosPart[]) {
    this.scene = scene;
    this.sun = sun;
    this.sources = sources;
    let capacity = 0;
    for (const { mesh } of sources) capacity += mesh instanceof THREE.InstancedMesh ? mesh.instanceMatrix.count : 1;
    const draw = this.draw = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial(), capacity);
    draw.name = 'kos-sun-batch';
    draw.castShadow = true;
    draw.visible = draw.matrixAutoUpdate = false;
    draw.userData.noOcclusion = true;
    // Mobile size checks belong to the original world-space meshes.
    draw.userData.shadowPruned = true;
    draw.raycast = () => {};
    draw.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    draw.intersectsFrustum = view => view === sun.shadow.getFrustum() && this.pack(view);
    scene.add(draw);
  }

  prepare(camera: THREE.Camera, map: THREE.WebGLShadowMap): void {
    const sun = this.sun;
    if (!this.draw.castShadow || !sun.visible || !sun.castShadow || sun.parent !== this.scene ||
        !sun.layers.test(camera.layers) ||
        !(camera.layers.mask & 1) || map.type !== THREE.PCFShadowMap) return;
    for (let i = 0; i < this.sources.length; i++) {
      const part = this.sources[i];
      const mesh = part.mesh;
      if (!shown(mesh, this.scene) || !solid(part) || mesh.matrixWorld.determinant() <= 0) continue;
      part.captured = true;
      mesh.castShadow = false;
      this.active.push(part);
    }
    this.draw.visible = this.active.length > 0;
  }

  private pack(view: THREE.Frustum): boolean {
    const draw = this.draw;
    let count = 0, changed = false;
    for (let i = 0; i < this.active.length; i++) {
      const { mesh, size } = this.active[i];
      if (!mesh.intersectsFrustum(view)) continue;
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
    if (count && (changed || count > draw.count)) this.stream.upload(draw.instanceMatrix, count);
    draw.count = count;
    return count > 0;
  }

  restore(): void {
    for (let i = 0; i < this.active.length; i++) {
      const part = this.active[i];
      part.mesh.castShadow = true;
      part.captured = false;
    }
    this.active.length = 0;
    this.draw.visible = false;
  }

  dispose(): void {
    this.restore();
    this.draw.removeFromParent();
    this.draw.dispose();
    this.draw.material.dispose();
  }
}

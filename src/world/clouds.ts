import * as THREE from 'three';

interface CloudDatum {
  x: number;
  y: number;
  z: number;
  scale: number;
  puffs: [number, number, number, number][];
}

/** Background clouds drawn as one InstancedMesh (32 spheres -> 1 draw call). */
export class CloudSystem {
  private instanced: THREE.InstancedMesh | null = null;
  private data: CloudDatum[] = [];
  private readonly tmp = new THREE.Object3D();

  build(scene: THREE.Scene): void {
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xfffaf3,
      roughness: 1,
      metalness: 0,
      flatShading: false,
    });
    const puffs: [number, number, number, number][] = [
      [0, 0, 0, 1.25],
      [-1.0, -0.15, 0.1, 0.95],
      [1.05, -0.1, -0.1, 0.98],
      [0.35, 0.45, 0.15, 0.85],
    ];
    const cloudCount = 8;
    const totalInstances = cloudCount * puffs.length;
    const sphereGeo = new THREE.SphereGeometry(1, 12, 10);
    const inst = new THREE.InstancedMesh(sphereGeo, cloudMat, totalInstances);
    inst.frustumCulled = false;
    this.data = [];
    for (let i = 0; i < cloudCount; i++) {
      this.data.push({
        x: -48 + i * 15,
        y: 34 + (i % 3) * 3.8,
        z: -50 - (i % 3) * 14,
        scale: 2.15,
        puffs,
      });
    }
    this.instanced = inst;
    this.updateMatrices();
    scene.add(inst);
  }

  /** Slowly drift the clouds across the sky and wrap around. */
  drift(dt: number): void {
    for (const c of this.data) {
      c.x += dt * 0.4;
      if (c.x > 36) c.x = -36;
    }
  }

  updateMatrices(): void {
    if (!this.instanced) return;
    let idx = 0;
    for (const c of this.data) {
      for (const [px, py, pz, r] of c.puffs) {
        this.tmp.position.set(c.x + px * c.scale, c.y + py * c.scale, c.z + pz * c.scale);
        this.tmp.scale.setScalar(r * c.scale);
        this.tmp.updateMatrix();
        this.instanced.setMatrixAt(idx++, this.tmp.matrix);
      }
    }
    this.instanced.instanceMatrix.needsUpdate = true;
  }

  /** Removes the instanced cloud mesh from its parent and frees its GPU buffers. */
  dispose(): void {
    if (!this.instanced) return;
    const inst = this.instanced;
    this.instanced = null;
    inst.parent?.remove(inst);
    inst.dispose();
    inst.geometry.dispose();
    (inst.material as THREE.Material).dispose();
    this.data = [];
  }
}

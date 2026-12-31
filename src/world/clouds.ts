import * as THREE from 'three';
import type { SkyPhase } from './lighting.ts';

interface PuffDatum {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly radius: number;
  /** Skala pipih vertikal supaya puff awan terlihat menggumpal, bukan bola. */
  readonly flat: number;
}

interface CloudDatum {
  x: number;
  y: number;
  z: number;
  scale: number;
  puffs: readonly PuffDatum[];
  bounds: THREE.Sphere;
}

/** Tekstur awan lembut (dibuat sekali, dipakai bersama semua puff). */
function makeCloudTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(64, 52, 10, 64, 64, 64);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.6, '#f7f4ee');
  grad.addColorStop(1, '#dbe4ee');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  let seed = 7331;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 70; i++) {
    const x = rand() * 128;
    const y = rand() * 128;
    const r = 6 + rand() * 16;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.2)' : 'rgba(186, 199, 214, 0.12)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  return tex;
}

/** Background clouds drawn as one InstancedMesh (semua puff -> 1 draw call). */
export class CloudSystem {
  private instanced: THREE.InstancedMesh | null = null;
  private cloudMat: THREE.MeshStandardMaterial | null = null;
  private data: CloudDatum[] = [];
  private readonly tmp = new THREE.Object3D();
  private readonly tmpColor = new THREE.Color();
  private readonly tmpTarget = new THREE.Color();
  private readonly tmpEmissive = new THREE.Color();

  build(scene: THREE.Scene): void {
    const cloudMap = makeCloudTexture();
    const params: THREE.MeshStandardMaterialParameters = {
      color: 0xfffaf3,
      roughness: 1,
      metalness: 0,
      flatShading: false,
    };
    if (cloudMap) params.map = cloudMap;
    const cloudMat = new THREE.MeshStandardMaterial(params);
    cloudMat.userData.mutable = true;
    this.cloudMat = cloudMat;
    // Enam puff menggumpal: lebar di tengah, pipih di bawah supaya bentuknya awan, bukan bola.
    const puffs: readonly PuffDatum[] = [
      { x: 0, y: 0.12, z: 0, radius: 1.35, flat: 0.62 },
      { x: -1.16, y: -0.02, z: 0.12, radius: 1.02, flat: 0.55 },
      { x: 1.2, y: 0.0, z: -0.08, radius: 1.06, flat: 0.58 },
      { x: 0.52, y: 0.42, z: 0.1, radius: 0.92, flat: 0.64 },
      { x: -0.46, y: 0.36, z: -0.16, radius: 0.86, flat: 0.6 },
      { x: -0.02, y: -0.14, z: 0.6, radius: 0.96, flat: 0.46 },
    ];
    const cloudCount = 9;
    const totalInstances = cloudCount * puffs.length;
    // Smooth normals retain the soft profile of the 54 distant puffs.
    const sphereGeo = new THREE.SphereGeometry(1, 8, 6);
    const inst = new THREE.InstancedMesh(sphereGeo, cloudMat, totalInstances);
    inst.name = 'kos-cloud-puffs';
    // The usual single sphere spans the full row, including empty sky.
    // Keep the original draw intact if even one cluster may be in view.
    const world = new THREE.Sphere();
    inst.intersectsFrustum = view => {
      for (let i = 0; i < this.data.length; i++) {
        if (view.intersectsSphere(world.copy(this.data[i].bounds).applyMatrix4(inst.matrixWorld))) return true;
      }
      return false;
    };
    let extent = 0;
    for (const p of puffs) {
      extent = Math.max(extent, Math.hypot(p.x, p.y, p.z) + p.radius * Math.max(1, p.flat));
    }
    this.data = [];
    for (let i = 0; i < cloudCount; i++) {
      const slot = i % 3;
      const scale = 2.1 + slot * 0.36;
      this.data.push({
        x: -52 + i * 13.2,
        y: 33 + slot * 3.9 + (i % 2) * 1.2,
        z: -52 - slot * 15,
        scale,
        puffs,
        bounds: new THREE.Sphere(new THREE.Vector3(), extent * scale + 0.01),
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
      if (c.x > 42) c.x = -46;
    }
  }

  updateMatrices(): void {
    if (!this.instanced) return;
    let idx = 0;
    for (const c of this.data) {
      c.bounds.center.set(c.x, c.y, c.z);
      for (const p of c.puffs) {
        this.tmp.position.set(c.x + p.x * c.scale, c.y + p.y * c.scale, c.z + p.z * c.scale);
        this.tmp.scale.set(p.radius * c.scale, p.radius * c.scale * p.flat, p.radius * c.scale);
        this.tmp.updateMatrix();
        this.instanced.setMatrixAt(idx++, this.tmp.matrix);
      }
    }
    this.instanced.instanceMatrix.needsUpdate = true;
  }

  /** Selaraskan rona awan 3D dengan fase hari & cuaca (zero-alloc). */
  syncAtmosphere(phase: SkyPhase, t: number, isRaining: boolean, isSnow: boolean): void {
    const mat = this.cloudMat;
    if (!mat) return;
    const k = t < 0 ? 0 : t > 1 ? 1 : t;
    let emissiveIntensity = 0;
    this.tmpEmissive.setHex(0x000000);

    if (phase === 'morning') {
      this.tmpColor.setHex(0xffe5c8).lerp(this.tmpTarget.setHex(0xfffaf3), k);
      this.tmpEmissive.setHex(0xffd2a6);
      emissiveIntensity = (1 - k) * 0.14;
    } else if (phase === 'day') {
      this.tmpColor.setHex(0xfffaf3);
    } else if (phase === 'evening') {
      this.tmpColor.setHex(0xfffaf3).lerp(this.tmpTarget.setHex(0xffb47a), k);
      this.tmpEmissive.setHex(0xff9a52);
      emissiveIntensity = k * 0.24;
    } else if (phase === 'dusk') {
      this.tmpColor.setHex(0xffb47a).lerp(this.tmpTarget.setHex(0x4d5d84), k);
      this.tmpEmissive.setHex(0xd97757);
      emissiveIntensity = (1 - k) * 0.16;
    } else {
      this.tmpColor.setHex(0x2d3b5c);
      this.tmpEmissive.setHex(0x1e293b);
      emissiveIntensity = 0.08;
    }

    if (isRaining) {
      this.tmpColor.lerp(this.tmpTarget.setHex(0x7a8899), 0.65);
      emissiveIntensity = 0;
    } else if (isSnow) {
      this.tmpColor.lerp(this.tmpTarget.setHex(0xdce8f5), 0.45);
    }

    mat.color.copy(this.tmpColor);
    mat.emissive.copy(this.tmpEmissive);
    mat.emissiveIntensity = emissiveIntensity;
  }

  /** Removes the instanced cloud mesh from its parent and frees its GPU buffers. */
  dispose(): void {
    if (!this.instanced) return;
    const inst = this.instanced;
    this.instanced = null;
    this.cloudMat = null;
    inst.parent?.remove(inst);
    inst.dispose();
    inst.geometry.dispose();
    const mat = inst.material as THREE.MeshStandardMaterial;
    if (mat.map) mat.map.dispose();
    mat.dispose();
    this.data = [];
  }
}

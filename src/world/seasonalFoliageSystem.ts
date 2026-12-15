import * as THREE from 'three';
import { getSeasonForDay, getSeasonMeta, type SeasonId, type WeatherId } from '../game/core/seasons.ts';

export interface TreeMountRef {
  readonly group: THREE.Group;
  readonly scale: number;
}

const LEAF_COUNT = 24;

interface LeafParticle {
  x: number;
  y: number;
  z: number;
  vy: number;
  vx: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  phase: number;
}

interface CachedFoliageEntry {
  readonly mesh: THREE.Mesh;
  readonly baseX: number;
  readonly baseZ: number;
  readonly phase: number;
}

/**
 * Zero-allocation seasonal foliage-only wind rustle (trunk/roots stay 100% rooted),
 * seasonal foliage color tinting, and ultra-light floating petal/leaf instanced particles.
 */
export class SeasonalFoliageSystem {
  private instancedLeaves: THREE.InstancedMesh | null = null;
  private leafGeo: THREE.PlaneGeometry | null = null;
  private leafMat: THREE.MeshBasicMaterial | null = null;
  private readonly particles: LeafParticle[] = [];
  private readonly foliageEntries: CachedFoliageEntry[] = [];
  private readonly dummy = new THREE.Object3D();
  private lastTintKey = '';
  private lastTreeChildCount = -1;

  public init(scene: THREE.Scene): void {
    this.leafGeo = new THREE.PlaneGeometry(0.15, 0.09);
    this.leafMat = new THREE.MeshBasicMaterial({
      color: 0xf9a8d4,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.instancedLeaves = new THREE.InstancedMesh(this.leafGeo, this.leafMat, LEAF_COUNT);
    this.instancedLeaves.frustumCulled = false;
    this.instancedLeaves.visible = false;
    this.instancedLeaves.renderOrder = 2;

    this.particles.length = 0;
    for (let i = 0; i < LEAF_COUNT; i++) {
      this.particles.push({
        x: -11 + ((i * 7.3) % 30),
        y: 0.6 + ((i * 2.1) % 5.4),
        z: -5 + ((i * 5.7) % 20),
        vy: 0.35 + (i % 4) * 0.12,
        vx: 0.25 + (i % 3) * 0.14,
        vz: ((i % 5) - 2) * 0.08,
        rx: i * 0.7,
        ry: i * 1.1,
        rz: i * 0.5,
        phase: i * 0.91,
      });
    }
    scene.add(this.instancedLeaves);
  }

  private rebuildFoliageCache(treeMounts: readonly TreeMountRef[]): void {
    this.foliageEntries.length = 0;
    for (let i = 0; i < treeMounts.length; i++) {
      let meshIdx = 0;
      treeMounts[i].group.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const mat = obj.material;
        if (!(mat instanceof THREE.MeshStandardMaterial)) return;
        const name = (mat.name || '').toLowerCase();
        if (name.includes('bark') || name.includes('trunk') || name.includes('pot') || name.includes('soil')) return;
        this.foliageEntries.push({
          mesh: obj,
          baseX: obj.position.x,
          baseZ: obj.position.z,
          phase: i * 1.37 + meshIdx * 0.85,
        });
        meshIdx++;
      });
    }
  }

  public update(
    dt: number,
    elapsed: number,
    day: number,
    weather: WeatherId,
    treeMounts: readonly TreeMountRef[]
  ): void {
    const baseSeason = getSeasonForDay(day);
    const effectiveId: SeasonId = weather === 'snow' ? 'winter' : baseSeason.id;
    const meta = effectiveId === baseSeason.id ? baseSeason : getSeasonMeta(effectiveId, baseSeason.dayInSeason);
    const isRain = weather === 'rain';

    // 1. Rebuild foliage mesh cache & apply tint only when season/weather or loaded trees change
    let loadedChildren = 0;
    for (let i = 0; i < treeMounts.length; i++) {
      loadedChildren += treeMounts[i].group.children.length;
    }
    const tintKey = `${meta.id}:${isRain ? 'rain' : 'dry'}`;
    if (loadedChildren !== this.lastTreeChildCount) {
      this.rebuildFoliageCache(treeMounts);
    }
    if (tintKey !== this.lastTintKey || loadedChildren !== this.lastTreeChildCount) {
      this.lastTintKey = tintKey;
      this.lastTreeChildCount = loadedChildren;
      const targetHex = isRain ? meta.foliageRainTintHex : meta.foliageTintHex;
      for (let i = 0; i < this.foliageEntries.length; i++) {
        const mesh = this.foliageEntries[i].mesh;
        const mat = mesh.material;
        if (mat instanceof THREE.MeshStandardMaterial) {
          const matName = (mat.name || '').toLowerCase();
          if (matName.includes('snow_cap')) {
            // Year-round pine trees: show snow cap layer ONLY in winter/snow
            mesh.visible = meta.id === 'winter';
            continue;
          }
          if (matName.includes('pine_boughs')) {
            // Evergreen pine needles stay naturally green year-round (subtle rain/winter shift)
            mat.color.setHex(meta.id === 'winter' ? 0xb7d4cc : isRain ? 0xc2d8c2 : 0xffffff);
            mat.emissive.setHex(0x000000);
            mat.emissiveIntensity = 0;
            continue;
          }
          const isInnerDark = matName.includes('dark');
          if (meta.id === 'winter' && isInnerDark) {
            // Keep lower/inner canopy natural cool evergreen so winter trees aren't solid white
            mat.color.setHex(0xa8c6be);
            mat.emissive.setHex(0x1e3a3a);
            mat.emissiveIntensity = 0.08;
          } else {
            mat.color.setHex(targetHex);
            mat.emissive.setHex(meta.foliageEmissiveHex);
            mat.emissiveIntensity = isRain ? meta.foliageEmissiveIntensity * 0.72 : meta.foliageEmissiveIntensity;
          }
        }
      }
    }

    // 2. Gentle foliage-only breeze rustle (trunks & roots stay 100% still!)
    const freq = meta.windSpeed * (isRain ? 1.45 : 1.0);
    const amp = meta.windAmp * (isRain ? 1.9 : 1.0);
    const gustShift = isRain ? 0.025 : 0;
    for (let i = 0; i < this.foliageEntries.length; i++) {
      const entry = this.foliageEntries[i];
      const wave = Math.sin(elapsed * freq + entry.phase);
      const wave2 = Math.cos(elapsed * (freq * 0.77) + entry.phase * 0.8);
      entry.mesh.rotation.z = wave * amp;
      entry.mesh.rotation.x = wave2 * (amp * 0.55);
      entry.mesh.position.x = entry.baseX + gustShift + wave * (amp * 1.4);
      entry.mesh.position.z = entry.baseZ + wave2 * (amp * 0.9);
    }

    // 3. Ultra-light instanced petals (Spring) / falling leaves (Autumn)
    if (!this.instancedLeaves || !this.leafMat) return;
    if (meta.particleColorHex === null) {
      this.instancedLeaves.visible = false;
      return;
    }
    this.instancedLeaves.visible = true;
    this.leafMat.color.setHex(meta.particleColorHex);

    const windMult = isRain ? 2.1 : 1.0;
    const step = Math.min(dt, 0.05);
    for (let i = 0; i < LEAF_COUNT; i++) {
      const p = this.particles[i];
      p.y -= p.vy * step * (isRain ? 1.45 : 1.0);
      p.x += (p.vx * windMult + Math.sin(elapsed * 1.8 + p.phase) * 0.35) * step;
      p.z += (p.vz + Math.cos(elapsed * 1.4 + p.phase) * 0.25) * step;
      p.rx += 1.6 * step;
      p.ry += 2.1 * step;
      p.rz += 1.1 * step;
      if (p.y < 0.15) {
        p.y = 5.4 + (i % 3) * 0.65;
        p.x = -11 + ((i * 7.3 + elapsed * 1.7) % 30);
        p.z = -5 + ((i * 5.7) % 20);
      }
      if (p.x > 21) p.x = -12;
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(p.rx, p.ry, p.rz);
      this.dummy.updateMatrix();
      this.instancedLeaves.setMatrixAt(i, this.dummy.matrix);
    }
    this.instancedLeaves.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.leafGeo?.dispose();
    this.leafMat?.dispose();
    this.leafGeo = null;
    this.leafMat = null;
    this.instancedLeaves = null;
    this.foliageEntries.length = 0;
  }
}

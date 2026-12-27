import { DistantCrowns } from './distantCozyTrees.ts';
import { selectCozyLeaves } from './cozyTrees.ts';
import * as THREE from 'three';
import {
  getSeasonForDay,
  getSeasonMeta,
  resolvePineNeedleTintHex,
  type SeasonId,
  type WeatherId,
} from '../game/core/seasons.ts';

export interface TreeMountRef {
  readonly group: THREE.Group;
  readonly scale: number;
}

interface CachedFoliageEntry {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.MeshStandardMaterial;
  readonly baseX: number;
  readonly baseZ: number;
  readonly phase: number;
}

/**
 * Zero-allocation seasonal foliage-only wind rustle (trunk/roots stay 100% rooted)
 * and seasonal foliage color tinting (falling weather particles are handled exclusively by rain & snow).
 */
export class SeasonalFoliageSystem {
  private readonly foliageEntries: CachedFoliageEntry[] = [];
  private lastTintSeason: SeasonId | null = null;
  private lastTintRain = false;
  private lastTreeChildCount = -1;
  private treeCountCheckCooldown = 0;
  private cachedDay = -1;
  private cachedBaseSeason: ReturnType<typeof getSeasonForDay> | null = null;
  private cachedWinterSeason: ReturnType<typeof getSeasonMeta> | null = null;

  private readonly distant: DistantCrowns[] = [];

  public init(scene: THREE.Scene): void {
    this.distant.length = 0;
    for (const child of scene.children) {
      if (child instanceof DistantCrowns) this.distant.push(child);
    }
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
        if (name.includes('bark') || name.includes('trunk') || name.includes('pot') || name.includes('soil') || name.includes('rock') || name.includes('stone') || name.includes('path') || name.includes('mushroom') || name.includes('pebble')) return;
        this.foliageEntries.push({
          mesh: obj,
          material: mat,
          baseX: obj.position.x,
          baseZ: obj.position.z,
          phase: i * 1.37 + meshIdx * 0.85,
        });
        meshIdx++;
      });
    }
  }

  public update(
    _dt: number,
    elapsed: number,
    day: number,
    weather: WeatherId,
    treeMounts: readonly TreeMountRef[]
  ): void {
    if (day !== this.cachedDay || !this.cachedBaseSeason) {
      this.cachedDay = day;
      this.cachedBaseSeason = getSeasonForDay(day);
      this.cachedWinterSeason = null;
    }
    const baseSeason = this.cachedBaseSeason;
    if (!baseSeason) return;
    const effectiveId: SeasonId = weather === 'snow' ? 'winter' : baseSeason.id;
    let meta = baseSeason;
    if (effectiveId !== baseSeason.id) {
      if (!this.cachedWinterSeason) {
        this.cachedWinterSeason = getSeasonMeta(effectiveId, baseSeason.dayInSeason);
      }
      meta = this.cachedWinterSeason ?? baseSeason;
    }
    const isRain = weather === 'rain';

    // 1. Rebuild foliage mesh cache & apply tint only when season/weather or loaded trees change
    const tintChanged = meta.id !== this.lastTintSeason || isRain !== this.lastTintRain;
    if (tintChanged) {
      for (let i = 0; i < this.distant.length; i++) this.distant[i].setSeason(meta.id, isRain);
    }
    this.treeCountCheckCooldown -= _dt;
    let loadedChildren = this.lastTreeChildCount;
    if (tintChanged || this.treeCountCheckCooldown <= 0 || this.lastTreeChildCount < 0) {
      this.treeCountCheckCooldown = 1.0; // cek mount load selesai paling sering 1x/detik
      loadedChildren = 0;
      for (let i = 0; i < treeMounts.length; i++) {
        loadedChildren += treeMounts[i].group.children.length;
      }
    }
    if (loadedChildren !== this.lastTreeChildCount) {
      this.rebuildFoliageCache(treeMounts);
    }
    if (tintChanged || loadedChildren !== this.lastTreeChildCount) {
      this.lastTintSeason = meta.id;
      this.lastTintRain = isRain;
      this.lastTreeChildCount = loadedChildren;
      const targetHex = isRain ? meta.foliageRainTintHex : meta.foliageTintHex;
      for (let i = 0; i < this.foliageEntries.length; i++) {
        const mesh = this.foliageEntries[i].mesh;
        const mat = mesh.material;
        if (mat instanceof THREE.MeshStandardMaterial) {
          if (selectCozyLeaves(mat, meta.id, isRain)) continue;
          const matName = (mat.name || '').toLowerCase();
          if (matName.includes('snow_cap')) {
            // Year-round pine trees: show snow cap layer ONLY in winter/snow
            mesh.visible = meta.id === 'winter';
            continue;
          }
          if (matName.includes('pine_boughs') || matName.includes('leaves_pine') || matName.includes('leaf_pine')) {
            // Evergreen pine needles stay naturally green year-round (subtle rain/winter shift)
            mat.color.setHex(resolvePineNeedleTintHex(meta.id, isRain));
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
          } else if (meta.id === 'spring' && isInnerDark) {
            // Full-bloom sakura pink: inner/lower canopy uses a deeper warm rose-pink for natural canopy depth
            mat.color.setHex(isRain ? 0xd17da3 : 0xe88db4);
            mat.emissive.setHex(0xbe185d);
            mat.emissiveIntensity = isRain ? 0.22 : 0.30;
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
      if (!entry.mesh.visible || !entry.material.visible) continue;
      const wave = Math.sin(elapsed * freq + entry.phase);
      const wave2 = Math.cos(elapsed * (freq * 0.77) + entry.phase * 0.8);
      // Satu sinkronisasi quaternion untuk kedua sumbu angin.
      const rotation = entry.mesh.rotation;
      rotation.set(wave2 * (amp * 0.55), rotation.y, wave * amp, rotation.order);
      entry.mesh.position.x = entry.baseX + gustShift + wave * (amp * 1.4);
      entry.mesh.position.z = entry.baseZ + wave2 * (amp * 0.9);
    }
  }

  public dispose(): void {
    this.distant.length = 0;
    this.foliageEntries.length = 0;
  }
}

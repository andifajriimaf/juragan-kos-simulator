import type { KosTreeBatches } from './kosTreeBatches.ts';
﻿import * as THREE from 'three';
import { cacheVegetationTransforms } from './vegetationTransforms';
import { disposeObject3D } from './disposeObject';
import { createGltfLoader } from './gltfLoader';
import { preloadNaturePack, spawnNaturePlant, type NaturePlantMount } from './seasonalPlantLoader';
import type { PlantSeason } from './seasonalPlantManifest';

export type ScatterZoneId = 'kosan' | 'danau' | 'pasar';

interface ScatterSlot {
  readonly x: number;
  readonly z: number;
  readonly scale: number;
  readonly rot: number;
  /** Pilihan model per musim (id glTF). null/undefined = kosong di musim itu. */
  readonly picks: Partial<Record<PlantSeason, string>>;
}

interface ScatterZone {
  readonly id: ScatterZoneId;
  readonly slots: readonly ScatterSlot[];
}

function jitter(seed: number, amp: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return (s - Math.floor(s) - 0.5) * 2 * amp;
}

function rot(seed: number): number {
  const s = Math.sin(seed * 269.5 + 183.3) * 43758.5453;
  return (s - Math.floor(s)) * Math.PI * 2;
}

function S(x: number, z: number, scale: number, seed: number, picks: ScatterSlot['picks']): ScatterSlot {
  return {
    x: x + jitter(seed, 0.28),
    z: z + jitter(seed + 1, 0.28),
    scale: scale + jitter(seed + 2, scale * 0.12),
    rot: rot(seed + 3),
    picks,
  };
}

// Aset tropis yang sama dipakai lintas musim, tanpa pohon gundul atau batu salju.
const KOSAN_SLOTS: readonly ScatterSlot[] = [
  S(-6.2, 3.8, 0.85, 10, { spring: 'Bush_Common_Flowers', summer: 'Bush_Common', autumn: 'Mushroom_Common', winter: 'Bush_Common_Flowers' }),
  S(-5.2, 4.6, 0.55, 11, { spring: 'Grass_Common_Tall', summer: 'Grass_Common_Tall', autumn: 'Petal_2', winter: 'Fern_1' }),
  S(-4.1, 4.2, 0.45, 12, { spring: 'Flower_3_Single', summer: 'Plant_1', autumn: 'Petal_4', winter: 'Plant_1' }),
  S(-7.0, 2.2, 0.65, 13, { spring: 'Grass_Wispy_Short', summer: 'Grass_Wispy_Short', autumn: 'Mushroom_Laetiporus', winter: 'Fern_1' }),
  S(6.1, 3.9, 0.85, 20, { spring: 'Bush_Common_Flowers', summer: 'Bush_Common', autumn: 'Mushroom_Common', winter: 'Bush_Common_Flowers' }),
  S(5.1, 4.7, 0.55, 21, { spring: 'Grass_Common_Tall', summer: 'Grass_Common_Tall', autumn: 'Petal_1', winter: 'Fern_1' }),
  S(4.0, 4.1, 0.45, 22, { spring: 'Flower_3_Single', summer: 'Plant_7', autumn: 'Petal_5', winter: 'Plant_7' }),
  S(7.0, 2.3, 0.65, 23, { spring: 'Grass_Common_Short', summer: 'Grass_Common_Short', autumn: 'Mushroom_Common', winter: 'Fern_1' }),
  S(-2.6, 5.0, 0.50, 30, { spring: 'Flower_3_Single', summer: 'Plant_1_Big', autumn: 'Petal_3', winter: 'Plant_1_Big' }),
  S(2.6, 5.0, 0.50, 31, { spring: 'Flower_3_Single', summer: 'Plant_7_Big', autumn: 'Petal_2', winter: 'Plant_7_Big' }),
  S(-8.2, -1.5, 0.80, 40, { spring: 'Bush_Common_Flowers', summer: 'Bush_Common', autumn: 'Bush_Common', winter: 'Bush_Common_Flowers' }),
  S(-8.8, 1.0, 0.60, 41, { spring: 'Grass_Wispy_Tall', summer: 'Grass_Wispy_Tall', autumn: 'Mushroom_Laetiporus', winter: 'Fern_1' }),
  S(-8.5, -4.0, 0.55, 42, { spring: 'Flower_3_Single', summer: 'Plant_1_Big', autumn: 'Petal_1', winter: 'Plant_1_Big' }),
  S(8.2, -1.5, 0.80, 50, { spring: 'Bush_Common_Flowers', summer: 'Bush_Common', autumn: 'Bush_Common', winter: 'Bush_Common_Flowers' }),
  S(8.8, 1.0, 0.60, 51, { spring: 'Grass_Wispy_Tall', summer: 'Grass_Wispy_Tall', autumn: 'Mushroom_Common', winter: 'Fern_1' }),
  S(8.5, -4.2, 0.55, 52, { spring: 'Flower_3_Single', summer: 'Plant_7_Big', autumn: 'Petal_4', winter: 'Plant_7_Big' }),
  S(-7.0, -12.5, 0.70, 60, { spring: 'Bush_Common_Flowers', summer: 'Bush_Common', autumn: 'Rock_Medium_1', winter: 'Bush_Common_Flowers' }),
  S(7.2, -12.8, 0.70, 61, { spring: 'Bush_Common_Flowers', summer: 'Bush_Common', autumn: 'Rock_Medium_2', winter: 'Bush_Common_Flowers' }),
];

const DANAU_SLOTS: readonly ScatterSlot[] = [
  // Semua slot di rumput kebun halaman / tepi lahan ekspansi — bukan di jalan kerikil
  // (Z 5,0..10,6), petak lahan ekspansi (X ±11,2 · Z 11,3..18,7), maupun air danau.
  S(-9.9, 2.6, 0.75, 100, { spring: 'Bush_Common_Flowers', summer: 'Bush_Common', autumn: 'Mushroom_Common', winter: 'Bush_Common_Flowers' }),
  S(-9.8, -0.9, 0.55, 101, { spring: 'Flower_3_Group', summer: 'Grass_Common_Tall', autumn: 'Petal_1', winter: 'Fern_1' }),
  S(-5.4, -7.4, 0.65, 102, { spring: 'Fern_1', summer: 'Grass_Wispy_Tall', autumn: 'Petal_3', winter: 'Fern_1' }),
  S(-13.6, 13.0, 0.80, 103, { spring: 'Bush_Common', summer: 'Bush_Common', autumn: 'Bush_Common', winter: 'Bush_Common_Flowers' }),
  S(13.2, 13.0, 0.60, 104, { spring: 'Flower_4_Group', summer: 'Plant_1_Big', autumn: 'Mushroom_Laetiporus', winter: 'Plant_1_Big' }),
  S(4.6, 20.3, 0.75, 105, { spring: 'Bush_Common_Flowers', summer: 'Bush_Common', autumn: 'Petal_5', winter: 'Bush_Common_Flowers' }),
  S(8.2, 20.4, 0.55, 106, { spring: 'Clover_1', summer: 'Grass_Common_Short', autumn: 'Petal_2', winter: 'Fern_1' }),
  S(2.0, -7.4, 0.70, 107, { spring: 'Fern_1', summer: 'Grass_Wispy_Short', autumn: 'Mushroom_Common', winter: 'Fern_1' }),
  S(-11.2, -3.5, 0.60, 110, { spring: 'Grass_Common_Tall', summer: 'Grass_Wispy_Tall', autumn: 'Rock_Medium_2', winter: 'Fern_1' }),
  S(-10.5, -6.5, 0.50, 111, { spring: 'Flower_4_Single', summer: 'Plant_7', autumn: 'Petal_4', winter: 'Plant_7' }),
  S(-1.5, -7.5, 0.45, 120, { spring: 'Clover_2', summer: 'Plant_1', autumn: 'Petal_1', winter: 'Plant_1' }),
  S(0.8, 20.0, 0.45, 121, { spring: 'Flower_3_Single', summer: 'Clover_1', autumn: 'Petal_3', winter: 'Clover_1' }),
];

// Semua titik dipilih di luar trotoar pasar (trotoar utara z = 3,9..8,0 & selatan z = 14,5..18,1):
// di rumput belakang ruko utara, sela ruko seberang, & samping ruko seberang.
const PASAR_SLOTS: readonly ScatterSlot[] = [
  S(-21.4, 20.4, 0.75, 200, { spring: 'Bush_Common_Flowers', summer: 'Bush_Common', autumn: 'Rock_Medium_1', winter: 'Bush_Common_Flowers' }),
  S(-17.3, 21.6, 0.55, 201, { spring: 'Flower_3_Group', summer: 'Grass_Common_Tall', autumn: 'Petal_2', winter: 'Fern_1' }),
  S(-6.5, 19.1, 0.60, 202, { spring: 'Grass_Wispy_Tall', summer: 'Plant_1_Big', autumn: 'Mushroom_Common', winter: 'Plant_1_Big' }),
  S(6.5, 19.1, 0.60, 203, { spring: 'Grass_Wispy_Tall', summer: 'Plant_7_Big', autumn: 'Mushroom_Common', winter: 'Plant_7_Big' }),
  S(17.3, 21.6, 0.55, 204, { spring: 'Flower_4_Group', summer: 'Grass_Common_Tall', autumn: 'Petal_4', winter: 'Fern_1' }),
  S(21.4, 20.4, 0.75, 205, { spring: 'Bush_Common_Flowers', summer: 'Bush_Common', autumn: 'Rock_Medium_2', winter: 'Bush_Common_Flowers' }),
  S(-19.5, -2.5, 0.70, 210, { spring: 'Bush_Common', summer: 'Bush_Common', autumn: 'Bush_Common', winter: 'Bush_Common_Flowers' }),
  S(19.5, -2.5, 0.70, 211, { spring: 'Bush_Common', summer: 'Bush_Common', autumn: 'Bush_Common', winter: 'Bush_Common_Flowers' }),
  S(-15.8, -3.2, 0.50, 212, { spring: 'Clover_1', summer: 'Grass_Common_Short', autumn: 'Petal_1', winter: 'Fern_1' }),
  S(15.8, -3.2, 0.50, 213, { spring: 'Clover_2', summer: 'Grass_Common_Short', autumn: 'Petal_5', winter: 'Fern_1' }),
  S(-5.4, -3.0, 0.45, 214, { spring: 'Flower_3_Single', summer: 'Clover_2', autumn: 'Petal_3', winter: 'Clover_2' }),
  S(5.2, -3.0, 0.45, 215, { spring: 'Flower_4_Single', summer: 'Clover_1', autumn: 'Petal_2', winter: 'Clover_1' }),
];

export const SCATTER_ZONES: readonly ScatterZone[] = [
  { id: 'kosan', slots: KOSAN_SLOTS },
  { id: 'danau', slots: DANAU_SLOTS },
  { id: 'pasar', slots: PASAR_SLOTS },
];

export class SeasonalPlantScatter {
  private readonly group = new THREE.Group();
  get renderGroup(): THREE.Object3D { return this.group; }
  private readonly mounts: NaturePlantMount[] = [];
  private releaseBatches?: () => void;
  private currentSeason: PlantSeason | null = null;
  private loadToken = 0;
  private lowShadow = false;
  setLowShadow(low: boolean): void {
    this.lowShadow = low;
    for (const mount of this.mounts) {
      // Contact shadow mesh never casts a real shadow.
      mount.group.traverse(obj => {
        if (obj instanceof THREE.Mesh && obj.userData.__seasonalCastShadow !== undefined)
          obj.castShadow = !low && obj.userData.__seasonalCastShadow === true;
      });
    }
  }
  private visibleFilter: ((x: number, z: number) => boolean) | null = null;
  public setVisibleFilter(filter: (x: number, z: number) => boolean): void {
    this.releaseBatches?.();
    this.releaseBatches = undefined;
    this.visibleFilter = filter;
    for (const child of this.group.children) child.visible = filter(child.position.x, child.position.z);
  }

  constructor(
    private readonly parent: THREE.Object3D,
    private readonly zoneId: ScatterZoneId,
    private readonly batches?: KosTreeBatches
  ) {
    this.group.name = `seasonal-scatter-${zoneId}`;
    this.parent.add(this.group);
  }

  async setSeason(season: PlantSeason): Promise<void> {
    if (this.currentSeason === season) return;
    const token = ++this.loadToken;
    this.currentSeason = season;
    this.clear();

    const zone = SCATTER_ZONES.find((z) => z.id === this.zoneId);
    if (!zone) return;
    const loader = createGltfLoader();

    // Queue lake templates together so the asset barrier sees the entire season.
    // Keep the original mount order and per-slot fallback on failed downloads.
    if (this.zoneId === 'danau') {
      const ids = new Set<string>();
      for (const slot of zone.slots) {
        const id = slot.picks[season];
        if (id) ids.add(id);
      }
      void preloadNaturePack([...ids], loader).catch(() => {});
    }
    for (const slot of zone.slots) {
      const id = slot.picks[season];
      if (!id) continue;
      let mount: NaturePlantMount | null = null;
      try {
        mount = await spawnNaturePlant(id, loader, {
          scale: slot.scale,
          winter: false,
          position: { x: slot.x, y: 0, z: slot.z },
          rotationY: slot.rot,
          castShadow: true,
          receiveShadow: true,
          contactShadow: slot.scale > 0.7 ? slot.scale * 0.35 : false,
        });
      } catch {
        // Model opsional: aset yang gagal dimuat dilewati agar sisa musim tetap terpasang.
        mount = null;
      }
      if (token !== this.loadToken) {
        if (mount && this.zoneId === 'danau') disposeObject3D(mount.group);
        return;
      }
      if (!mount) continue;
      cacheVegetationTransforms(mount.group, this.zoneId === 'kosan');
      if (this.zoneId === 'danau') {
        mount.group.traverse(obj => {
          if (obj instanceof THREE.Mesh) {
            obj.userData.__seasonalCastShadow = obj.castShadow;
            if (this.lowShadow) obj.castShadow = false;
          }
        });
      }
      mount.group.visible = this.visibleFilter?.(slot.x, slot.z) ?? true;
      this.group.add(mount.group);
      this.mounts.push(mount);
    }
    if (this.zoneId === 'kosan' && !this.visibleFilter && token === this.loadToken) {
      this.releaseBatches = this.batches?.addSeasonal(this.mounts.map(m => m.group));
    }
  }

  /** Mount foliage (tree/bush/grass/flower/plant) untuk didaftarkan ke SeasonalFoliageSystem. */
  getFoliageMounts(): readonly NaturePlantMount[] {
    return this.mounts.filter((m) => {
      // heuristic: check child material names are not rock-only; we rely on id categories indirectly
      // safer to include all non-rock by looking up mesh materials
      let hasFoliage = false;
      m.group.traverse((obj) => {
        if (hasFoliage || !(obj instanceof THREE.Mesh)) return;
        const mat = obj.material;
        const names = Array.isArray(mat) ? mat : [mat];
        for (const mm of names) {
          const n = ((mm as THREE.Material | null)?.name || '').toLowerCase();
          if (n.includes('leaf') || n.includes('grass') || n.includes('flower') || n.includes('pine') || n.includes('bush')) {
            hasFoliage = true;
            return;
          }
        }
      });
      return hasFoliage;
    });
  }

  clear(): void {
    this.releaseBatches?.();
    this.releaseBatches = undefined;
    for (const m of this.mounts) {
      this.group.remove(m.group);
      if (this.zoneId === 'danau') disposeObject3D(m.group);
    }
    this.mounts.length = 0;
  }

  dispose(): void {
    this.loadToken++;
    this.clear();
    this.parent.remove(this.group);
  }
}

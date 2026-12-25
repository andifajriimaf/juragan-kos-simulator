// Pohon Lahan Kiri (Kebun & Danau): pohon biasa & cemara di tepi danau memakai model
// nature-pack yang sama persis dengan pohon kosan (CommonTree_1/2/3 & Pine_2) sehingga
// bentuk, warna musim, & teksturnya identik. Warna daun & cemara hijau abadi diterapkan
// lewat applySeason() tanpa alokasi saat hari, cuaca, atau opsi efek cuaca tidak berubah.

import * as THREE from 'three';
import type { AABB } from '../KosWorld';
import type { WeatherId } from '../../game/core/seasons';
import { resolveLeftLotTreeSeason, type LeftLotTreeSeasonLook } from '../../game/sideZone/leftLotTreeSeason';
import { createGltfLoader } from '../gltfLoader';
import {
  commonTreeScaleVariation,
  disposeKosTreeTemplates,
  loadKosTreeTemplates,
  placeKosTree,
  releaseKosTreeTemplateMaterials,
  type KosTreeTemplates,
  type PlacedKosTree,
} from '../naturePackTrees';

const TREE_COLLIDER_HALF = 0.3;

/** Pohon biasa di tepi lahan + tepi barat/selatan danau: [x, z, skala]. */
const REGULAR_TREE_SPOTS: readonly [number, number, number][] = [
  [-15.5, -6.5, 1.05],
  [-15.2, 1.2, 0.95],
  [-8.5, -12.2, 1.15],
  [0.5, -12.5, 1.0],
  [3.6, -11.8, 1.08],
  [-12.2, 19.4, 1.0],
  [-2.2, 19.6, 1.12],
  [10.2, 19.5, 0.96],
  // Tepi barat & selatan danau: rindang di sisi air, senada pohon kos.
  [4.35, -10.55, 0.95],
  [7.55, 4.32, 0.86],
];

/** Cemara hijau abadi di tepi danau belakang kebun & sisi jalan: model & skala sama seperti cemara kosan. */
const PINE_TREE_SPOTS: readonly [number, number, number][] = [
  [4.55, -13.6, 0.8],
  [3.0, -16.6, 0.76],
  [4.7, -19.6, 0.82],
  [-4.6, -12.5, 0.78],
  [4.5, -5.75, 0.74],
  [12.05, 4.3, 0.78],
];

/** Pohon yang berdiri di area jalan pemain & perlu collider batang. */
const COLLIDABLE_TREE_SPOTS: readonly (readonly [number, number, number])[] = [
  [7.55, 4.32, 0.86],
  [4.5, -5.75, 0.74],
  [12.05, 4.3, 0.78],
];

export class LeftLotTrees {
  public readonly group = new THREE.Group();
  public readonly colliders: AABB[] = [];
  private readonly leafMats: THREE.MeshStandardMaterial[] = [];
  private readonly pineNeedleMats: THREE.MeshStandardMaterial[] = [];
  private readonly snowCaps: THREE.Mesh[] = [];
  private readonly textures: THREE.Texture[] = [];
  private lastDay = -1;
  private lastWeather: WeatherId | null = null;
  private lastWeatherFx = true;
  private disposed = false;

  constructor() {
    this.group.name = 'left_lot_trees';
    for (const [tx, tz, scale] of COLLIDABLE_TREE_SPOTS) {
      const half = TREE_COLLIDER_HALF * scale;
      this.colliders.push({ minX: tx - half, maxX: tx + half, minZ: tz - half, maxZ: tz + half, floor: 1 });
    }
    this.loadTreeModels();
  }

  /** Zona dibuang: model yang selesai dimuat belakangan tidak lagi ditambahkan ke scene. */
  public dispose(): void {
    this.disposed = true;
    for (let i = 0; i < this.textures.length; i++) this.textures[i].dispose();
    this.textures.length = 0;
  }

  /** Terapkan warna daun musim, cemara hijau abadi, & tutup salju (nol alokasi saat tidak berubah). */
  public applySeason(day: number, weather: WeatherId, weatherFxEnabled: boolean): void {
    if (day === this.lastDay && weather === this.lastWeather && weatherFxEnabled === this.lastWeatherFx) return;
    this.lastDay = day;
    this.lastWeather = weather;
    this.lastWeatherFx = weatherFxEnabled;
    const look = resolveLeftLotTreeSeason(day, weather);
    this.applyLook(look, look.showSnowCaps && weatherFxEnabled);
  }

  private loadTreeModels(): void {
    const loader = createGltfLoader();
    void loadKosTreeTemplates(loader)
      .then((templates) => {
        if (this.disposed) {
          disposeKosTreeTemplates(templates);
          return;
        }
        this.plantTrees(templates);
      })
      .catch(() => {
        // GLB opsional: bila gagal dimuat, kebun & danau tetap rapi tanpa pohon.
      });
  }

  private plantTrees(templates: KosTreeTemplates): void {
    const commonCount = templates.common.length;
    for (let i = 0; i < REGULAR_TREE_SPOTS.length && commonCount > 0; i++) {
      const [tx, tz, scale] = REGULAR_TREE_SPOTS[i];
      const placed = placeKosTree(templates.common[i % commonCount], {
        x: tx,
        z: tz,
        scale: scale * commonTreeScaleVariation(i),
        rotationY: (tx * 3.1 + tz * 5.7) % 6.28,
        contactShadow: true,
      });
      this.group.add(placed.group);
      this.collectPlacedTree(placed, this.leafMats);
    }
    if (templates.pine) {
      for (let i = 0; i < PINE_TREE_SPOTS.length; i++) {
        const [tx, tz, scale] = PINE_TREE_SPOTS[i];
        const placed = placeKosTree(templates.pine, {
          x: tx,
          z: tz,
          scale,
          rotationY: (tx * 4.3 + tz * 2.9) % 6.28,
        });
        this.group.add(placed.group);
        this.collectPlacedTree(placed, this.pineNeedleMats);
      }
    }
    for (let i = 0; i < templates.textures.length; i++) this.textures.push(templates.textures[i]);
    releaseKosTreeTemplateMaterials(templates);
    this.refreshSeason();
  }

  private collectPlacedTree(placed: PlacedKosTree, targetLeafMats: THREE.MeshStandardMaterial[]): void {
    for (let i = 0; i < placed.leafMats.length; i++) targetLeafMats.push(placed.leafMats[i]);
    for (let i = 0; i < placed.snowCaps.length; i++) this.snowCaps.push(placed.snowCaps[i]);
  }

  private refreshSeason(): void {
    const weather = this.lastWeather ?? 'sunny';
    const look = resolveLeftLotTreeSeason(this.lastDay >= 0 ? this.lastDay : 1, weather);
    this.applyLook(look, look.showSnowCaps && this.lastWeatherFx);
  }

  /** Samakan warna daun, jarum cemara, & tutup salju danau dengan pohon kosan. */
  private applyLook(look: LeftLotTreeSeasonLook, showSnow: boolean): void {
    for (let i = 0; i < this.leafMats.length; i++) {
      const mat = this.leafMats[i];
      mat.color.setHex(look.leafColorHex);
      mat.emissive.setHex(look.leafEmissiveHex);
      mat.emissiveIntensity = look.leafEmissiveIntensity;
    }
    for (let i = 0; i < this.pineNeedleMats.length; i++) {
      const mat = this.pineNeedleMats[i];
      mat.color.setHex(look.pineColorHex);
      mat.emissive.setHex(0x000000);
      mat.emissiveIntensity = 0;
    }
    for (let i = 0; i < this.snowCaps.length; i++) {
      this.snowCaps[i].visible = showSnow;
    }
  }
}

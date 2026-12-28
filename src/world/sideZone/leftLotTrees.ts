// Satu kit Cozy V3 untuk lahan kiri dan kos. Tint mengikuti musim tanpa mengubah zona lain.
import { selectCozyLeaves } from '../cozyTrees';

import * as THREE from 'three';
import type { AABB } from '../KosWorld';
import type { WeatherId } from '../../game/core/seasons';
import { isGardenAreaCleared } from '../../game/sideZone/gardenField';
import { resolveLeftLotTreeSeason, type LeftLotTreeSeasonLook } from '../../game/sideZone/leftLotTreeSeason';
import { createGltfLoader } from '../gltfLoader';
import type { GraphicsPresetId } from '../../game/core/graphicsPreset';
import { LakeTreeBatches } from './lakeTreeBatches';
import {
  commonTreeScaleVariation,
  loadKosTreeTemplates,
  placeKosTree,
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
  private lastDay = -1;
  private lastWeather: WeatherId | null = null;
  private lastWeatherFx = true;
  private disposed = false;
  private gardenFieldLevel = 1;
  private readonly outer: LakeTreeBatches;
  private readonly nearShadowMeshes: {mesh: THREE.Mesh; x:number; z:number}[] = [];
  private preset: GraphicsPresetId = 'standar';

  public setGardenFieldLevel(level: number): void {
    this.gardenFieldLevel = level;
    for (const child of this.group.children) {
      if (child !== this.outer.group) child.visible = !isGardenAreaCleared(child.position.x, child.position.z, level);
    }
    this.outer.setFieldLevel(level);
  }

  constructor(private readonly onGeometryChanged: () => void = () => {}) {
    this.group.name = 'left_lot_trees';
    this.outer = new LakeTreeBatches(onGeometryChanged);
    this.group.add(this.outer.group);
    for (const [tx, tz, scale] of COLLIDABLE_TREE_SPOTS) {
      const half = TREE_COLLIDER_HALF * scale;
      this.colliders.push({ minX: tx - half, maxX: tx + half, minZ: tz - half, maxZ: tz + half, floor: 1 });
    }
    this.loadTreeModels();
  }

  /** Zona dibuang: model yang selesai dimuat belakangan tidak lagi ditambahkan ke scene. */
  public dispose(): void {
    this.disposed = true;
    this.outer.dispose();
  }

  public setGraphicsPreset(preset: GraphicsPresetId): void {
    this.preset = preset;
    this.outer.setPreset(preset);
    for (const {mesh} of this.nearShadowMeshes) mesh.castShadow = preset !== 'hemat';
  }

  public update(x: number, z: number): void {
    this.outer.update(x,z);
    if (this.preset !== 'standar') return;
    for (const entry of this.nearShadowMeshes) {
      const threshold=entry.mesh.castShadow ? 20 : 18;
      entry.mesh.castShadow=(entry.x-x)**2+(entry.z-z)**2 < threshold**2;
    }
  }

  /** Terapkan warna daun musim, cemara hijau abadi, & tutup salju (nol alokasi saat tidak berubah). */
  public applySeason(day: number, weather: WeatherId, weatherFxEnabled: boolean): void {
    if (day === this.lastDay && weather === this.lastWeather && weatherFxEnabled === this.lastWeatherFx) return;
    this.lastDay = day;
    this.lastWeather = weather;
    this.lastWeatherFx = weatherFxEnabled;
    const look = resolveLeftLotTreeSeason(day, weather);
    this.applyLook(look, look.showSnowCaps && weatherFxEnabled);
    this.onGeometryChanged();
  }

  private loadTreeModels(): void {
    const loader = createGltfLoader();
    void loadKosTreeTemplates(loader)
      .then((templates) => {
        if (this.disposed) return;
        this.plantTrees(templates);
      })
      .catch(() => {
        // GLB opsional: bila gagal dimuat, kebun & danau tetap rapi tanpa pohon.
      });
  }

  private plantTrees(templates: KosTreeTemplates): void {
    const commonCount = templates.common.length;
    const outerTrees: PlacedKosTree[] = [];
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
      const outer = tx < -12.8 || tz > 19.2;
      const cozy = placed.leafMats.some(m => m.name.startsWith('cozy_leaf_'));
      if (outer && cozy) outerTrees.push(placed);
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
    this.outer.addOuterTrees(outerTrees);
    this.leafMats.push(...this.outer.leafMats);
    this.snowCaps.push(...this.outer.snowCaps);
    this.setGraphicsPreset(this.preset);
    this.setGardenFieldLevel(this.gardenFieldLevel);
    this.refreshSeason();
    this.onGeometryChanged();
  }

  private collectPlacedTree(placed: PlacedKosTree, targetLeafMats: THREE.MeshStandardMaterial[]): void {
    placed.group.traverse(obj => { if (obj instanceof THREE.Mesh && obj.castShadow) this.nearShadowMeshes.push({mesh:obj,x:placed.group.position.x,z:placed.group.position.z}); });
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
      if (selectCozyLeaves(mat, look.seasonId, this.lastWeather === 'rain')) continue;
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

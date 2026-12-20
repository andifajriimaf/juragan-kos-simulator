// Visual 3D ringan untuk 4 bedeng Kebun KosKita di dalam Lahan Kiri.
// Semua geometry & material di-share di level class agar hemat draw/memori HP,
// `syncState()` nol alokasi, dan `dispose()` membersihkan resource GPU dengan rapi.

import * as THREE from 'three';
import type { AABB } from '../KosWorld';
import type { GardenCropId, LeftLotGardenState } from '../../types';
import {
  GARDEN_PLOT_COUNT,
  computeGoldHarvestChance,
  createInitialLeftLotGarden,
  getGardenPlotInteractLabel,
  getPlotVisualStage,
} from '../../game/sideZone/gardenRules.ts';
import { tagInteractable } from '../kosUtils.ts';
import { disposeObject3D } from '../disposeObject.ts';

interface PlotVisualRefs {
  readonly soilMesh: THREE.Mesh;
  readonly soilMat: THREE.MeshStandardMaterial;
  readonly lockOverlay: THREE.Group;
  readonly seedlingGroup: THREE.Group;
  readonly growingGroup: THREE.Group;
  readonly readyGroup: THREE.Group;
  readonly goldSparkleGroup: THREE.Group;
  readonly goldSparkles: readonly THREE.Mesh[];
  readonly fruitMeshes: readonly THREE.Mesh[];
  readonly trigger: THREE.Mesh;
}

const SOIL_DRY_COLOR = new THREE.Color(0x7c5334);
const SOIL_WET_COLOR = new THREE.Color(0x422a18);
const SOIL_LOCKED_COLOR = new THREE.Color(0x9ca3af);

const PLOT_COORDS: readonly [number, number][] = [
  [-5.2, -0.4],
  [1.6, -0.4],
  [-5.2, -4.8],
  [1.6, -4.8],
];

const BED_WIDTH = 3.4;
const BED_DEPTH = 2.1;

export class GardenPlotBuilder {
  public readonly group = new THREE.Group();
  public readonly colliders: AABB[] = [];
  public readonly interactables: THREE.Object3D[] = [];

  private readonly plotRefs: PlotVisualRefs[] = [];
  private readonly kangkungFruitMat: THREE.MeshStandardMaterial;
  private readonly cabaiFruitMat: THREE.MeshStandardMaterial;
  private readonly tomatFruitMat: THREE.MeshStandardMaterial;

  constructor() {
    this.group.name = 'left_lot_garden_plots';

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.88 });
    const lockWoodMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });
    const leafYoungMat = new THREE.MeshStandardMaterial({ color: 0x84cc16, roughness: 0.82 });
    const leafMidMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.82 });
    const leafLushMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.8 });
    const triggerMat = new THREE.MeshBasicMaterial({ visible: false });

    this.kangkungFruitMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.72 });
    this.cabaiFruitMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.55 });
    this.tomatFruitMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.52 });

    // Shared geometries across all 4 plots
    const borderLongGeo = new THREE.BoxGeometry(BED_WIDTH, 0.28, 0.14);
    const borderShortGeo = new THREE.BoxGeometry(0.14, 0.28, BED_DEPTH);
    const soilGeo = new THREE.BoxGeometry(BED_WIDTH - 0.24, 0.2, BED_DEPTH - 0.24);
    const lockPlankGeo = new THREE.BoxGeometry(BED_WIDTH - 0.35, 0.08, 0.22);
    const sproutGeo = new THREE.ConeGeometry(0.11, 0.24, 5);
    const midBushGeo = new THREE.DodecahedronGeometry(0.24, 0);
    const lushBushGeo = new THREE.DodecahedronGeometry(0.32, 0);
    const fruitGeo = new THREE.SphereGeometry(0.085, 6, 6);
    const triggerGeo = new THREE.BoxGeometry(BED_WIDTH + 0.8, 1.9, BED_DEPTH + 0.8);

    const plantOffsets: readonly [number, number][] = [
      [-1.0, -0.45],
      [0, -0.45],
      [1.0, -0.45],
      [-1.0, 0.45],
      [0, 0.45],
      [1.0, 0.45],
    ];

    for (let i = 0; i < GARDEN_PLOT_COUNT; i++) {
      const [px, pz] = PLOT_COORDS[i];
      const plotGroup = new THREE.Group();
      plotGroup.position.set(px, 0, pz);

      // Wooden raised bed frame
      const north = new THREE.Mesh(borderLongGeo, woodMat);
      north.position.set(0, 0.14, -BED_DEPTH / 2 + 0.07);
      north.castShadow = true;
      north.receiveShadow = true;
      plotGroup.add(north);

      const south = new THREE.Mesh(borderLongGeo, woodMat);
      south.position.set(0, 0.14, BED_DEPTH / 2 - 0.07);
      south.castShadow = true;
      south.receiveShadow = true;
      plotGroup.add(south);

      const west = new THREE.Mesh(borderShortGeo, woodMat);
      west.position.set(-BED_WIDTH / 2 + 0.07, 0.14, 0);
      west.castShadow = true;
      west.receiveShadow = true;
      plotGroup.add(west);

      const east = new THREE.Mesh(borderShortGeo, woodMat);
      east.position.set(BED_WIDTH / 2 - 0.07, 0.14, 0);
      east.castShadow = true;
      east.receiveShadow = true;
      plotGroup.add(east);

      // Soil slab (material dinamis per bedeng agar bisa membasah bertahap saat disiram)
      const soilMat = new THREE.MeshStandardMaterial({ color: 0x7c5334, roughness: 0.96 });
      const soilMesh = new THREE.Mesh(soilGeo, soilMat);
      soilMesh.position.set(0, 0.12, 0);
      soilMesh.receiveShadow = true;
      plotGroup.add(soilMesh);

      // Locked cross planks
      const lockOverlay = new THREE.Group();
      const plankA = new THREE.Mesh(lockPlankGeo, lockWoodMat);
      plankA.position.set(0, 0.28, 0);
      plankA.rotation.y = 0.38;
      lockOverlay.add(plankA);
      const plankB = new THREE.Mesh(lockPlankGeo, lockWoodMat);
      plankB.position.set(0, 0.288, 0);
      plankB.rotation.y = -0.38;
      lockOverlay.add(plankB);
      plotGroup.add(lockOverlay);

      // Stage groups (toggled via .visible)
      const seedlingGroup = new THREE.Group();
      const growingGroup = new THREE.Group();
      const readyGroup = new THREE.Group();
      const fruitMeshes: THREE.Mesh[] = [];

      for (const [ox, oz] of plantOffsets) {
        const sprout = new THREE.Mesh(sproutGeo, leafYoungMat);
        sprout.position.set(ox, 0.31, oz);
        seedlingGroup.add(sprout);

        const mid = new THREE.Mesh(midBushGeo, leafMidMat);
        mid.position.set(ox, 0.42, oz);
        mid.castShadow = true;
        growingGroup.add(mid);

        const lush = new THREE.Mesh(lushBushGeo, leafLushMat);
        lush.position.set(ox, 0.5, oz);
        lush.castShadow = true;
        readyGroup.add(lush);

        const fruit = new THREE.Mesh(fruitGeo, this.kangkungFruitMat);
        fruit.position.set(ox + 0.14, 0.66, oz + 0.08);
        readyGroup.add(fruit);
        fruitMeshes.push(fruit);
      }

      plotGroup.add(seedlingGroup);
      plotGroup.add(growingGroup);
      plotGroup.add(readyGroup);

      // Invisible interactable trigger box
      const trigger = new THREE.Mesh(triggerGeo, triggerMat);
      trigger.position.set(0, 0.95, 0);
      tagInteractable(trigger, {
        id: `left_lot_garden_plot_${i}`,
        kind: 'left_lot_garden_plot',
        label: `Bedeng #${i + 1}`,
        gardenPlotIndex: i,
      });
      plotGroup.add(trigger);
      this.interactables.push(trigger);

      // Collider around raised bed so player walks beside it cleanly
      this.colliders.push({
        minX: px - BED_WIDTH / 2 - 0.12,
        maxX: px + BED_WIDTH / 2 + 0.12,
        minZ: pz - BED_DEPTH / 2 - 0.12,
        maxZ: pz + BED_DEPTH / 2 + 0.12,
        floor: 1,
      });

      // Kilau emas ringan pre-allocated untuk bedeng siap panen Kualitas Emas ★ (nol alokasi di update)
      const goldSparkleGroup = new THREE.Group();
      goldSparkleGroup.visible = false;
      const goldSparkles: THREE.Mesh[] = [];
      const sparkleGeo = new THREE.OctahedronGeometry(0.065, 0);
      const sparkleMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
      const sparkleOffsets: readonly [number, number, number][] = [
        [-0.95, 0.72, -0.35],
        [0.05, 0.88, 0.15],
        [0.95, 0.76, -0.2],
      ];
      for (let s = 0; s < sparkleOffsets.length; s++) {
        const sp = new THREE.Mesh(sparkleGeo, sparkleMat);
        sp.position.set(sparkleOffsets[s][0], sparkleOffsets[s][1], sparkleOffsets[s][2]);
        goldSparkleGroup.add(sp);
        goldSparkles.push(sp);
      }
      plotGroup.add(goldSparkleGroup);

      this.group.add(plotGroup);
      this.plotRefs.push({
        soilMesh,
        soilMat,
        lockOverlay,
        seedlingGroup,
        growingGroup,
        readyGroup,
        goldSparkleGroup,
        goldSparkles,
        fruitMeshes,
        trigger,
      });
    }

    this.syncState(createInitialLeftLotGarden());
  }

  private fruitMaterialForCrop(crop: GardenCropId | null): THREE.MeshStandardMaterial {
    if (crop === 'cabai') return this.cabaiFruitMat;
    if (crop === 'tomat' || crop === 'wortel' || crop === 'jagung') return this.tomatFruitMat;
    return this.kangkungFruitMat;
  }

  /** Sinkronkan visual 4 bedeng dengan state kebun (nol alokasi). */
  public syncState(garden?: LeftLotGardenState): void {
    const plots = garden?.plots;
    for (let i = 0; i < this.plotRefs.length; i++) {
      const ref = this.plotRefs[i];
      const plot = plots?.[i];
      if (!plot) continue;

      const stage = getPlotVisualStage(plot);
      ref.lockOverlay.visible = stage === 'locked';
      ref.seedlingGroup.visible = stage === 'seedling';
      ref.growingGroup.visible = stage === 'growing';
      ref.readyGroup.visible = stage === 'ready';
      ref.goldSparkleGroup.visible = stage === 'ready' && computeGoldHarvestChance(plot) >= 0.3;

      if (stage === 'locked') {
        ref.soilMat.color.copy(SOIL_LOCKED_COLOR);
        ref.soilMat.roughness = 0.95;
      } else if (plot.wateredToday) {
        ref.soilMat.color.copy(SOIL_WET_COLOR);
        ref.soilMat.roughness = 0.8;
      } else {
        ref.soilMat.color.copy(SOIL_DRY_COLOR);
        ref.soilMat.roughness = 0.96;
      }

      if (stage === 'ready') {
        const fruitMat = this.fruitMaterialForCrop(plot.crop);
        for (let f = 0; f < ref.fruitMeshes.length; f++) {
          ref.fruitMeshes[f].material = fruitMat;
        }
      }

      const meta = ref.trigger.userData.interactable as { label?: string } | undefined;
      if (meta) {
        meta.label = getGardenPlotInteractLabel(plot, i);
      }
    }
  }

  /** Animasi kilau emas ringan pada bedeng siap panen Kualitas Emas ★ (zero allocation). */
  public updateSparkles(elapsedSec: number): void {
    for (let i = 0; i < this.plotRefs.length; i++) {
      const ref = this.plotRefs[i];
      if (!ref.goldSparkleGroup.visible) continue;
      for (let s = 0; s < ref.goldSparkles.length; s++) {
        const mesh = ref.goldSparkles[s];
        const phase = elapsedSec * 3.1 + i * 1.3 + s * 2.1;
        mesh.position.y = 0.76 + Math.sin(phase) * 0.14;
        mesh.rotation.y = phase;
        const sc = 0.8 + 0.35 * Math.sin(phase * 1.6);
        mesh.scale.set(sc, sc, sc);
      }
    }
  }

  public getPlotWorldCenter(plotIndex: number): readonly [number, number] | null {
    return PLOT_COORDS[plotIndex] ?? null;
  }

  /** Gelapkan tanah bedeng secara bertahap (0..1) saat animasi siram berlangsung (nol alokasi). */
  public setWateringWetness(plotIndex: number, wetness: number): void {
    const ref = this.plotRefs[plotIndex];
    if (!ref) return;
    const w = Math.max(0, Math.min(1, wetness));
    ref.soilMat.color.lerpColors(SOIL_DRY_COLOR, SOIL_WET_COLOR, w);
    ref.soilMat.roughness = 0.96 - w * 0.18;
  }

  /** Skala pop-in tunas bibit yang baru ditanam (nol alokasi). */
  public setSproutPopScale(plotIndex: number, scale: number): void {
    const ref = this.plotRefs[plotIndex];
    if (!ref) return;
    const s = Math.max(0.05, scale);
    ref.seedlingGroup.scale.set(s, s, s);
  }

  /** Kembalikan skala tunas normal saat animasi selesai. */
  public resetPlotAnimOverrides(plotIndex: number): void {
    const ref = this.plotRefs[plotIndex];
    if (!ref) return;
    ref.seedlingGroup.scale.set(1, 1, 1);
  }

  public dispose(): void {
    disposeObject3D(this.group);
    this.kangkungFruitMat.dispose();
    this.cabaiFruitMat.dispose();
    this.tomatFruitMat.dispose();
  }
}

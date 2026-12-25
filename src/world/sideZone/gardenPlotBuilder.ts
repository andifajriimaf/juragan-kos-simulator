// Visual 3D bedeng Kebun KosKita (Lahan Kiri) bergaya kebun realistis:
// rangka kayu bertingkat + tiang sudut, tanah bertekstur dengan guludan & gumpalan,
// tanaman per jenis sayur yang tumbuh bertahap (semai → tumbuh → siap panen),
// pupuk, serta kilau siap panen. Semua geometry/material di-share dan memakai
// InstancedMesh agar hemat draw call HP; syncState()/updateAmbient() nol alokasi,
// dan dispose() membersihkan seluruh resource GPU dengan rapi.

import * as THREE from 'three';
import type { AABB } from '../KosWorld';
import type { LeftLotGardenState } from '../../types';
import {
  GARDEN_PLOT_COUNT,
  computeGoldHarvestChance,
  createInitialLeftLotGarden,
  getGardenPlantVisualScale,
  getGardenPlotInteractLabel,
  getPlotVisualStage,
} from '../../game/sideZone/gardenRules.ts';
import { makeCanvasTexture, tagInteractable } from '../kosUtils.ts';
import { makeWoodTexture } from '../stylized.ts';
import { disposeObject3D } from '../disposeObject.ts';
import {
  GardenCropModelLibrary,
  type PlotCropModels,
} from './gardenCropModels.ts';
import {
  GARDEN_BED_DEPTH,
  GARDEN_BED_WIDTH,
  buildGardenClodParts,
  buildGardenFertilizerParts,
  buildGardenPebbleParts,
  buildGardenPlankParts,
  buildGardenPostParts,
  buildGardenRidgeParts,
  type BedBoxTransform,
} from './gardenBedParts.ts';

interface PlotVisualRefs {
  readonly soilMat: THREE.MeshStandardMaterial;
  readonly lockOverlay: THREE.Group;
  readonly cropModels: PlotCropModels;
  readonly fertilizerMesh: THREE.InstancedMesh;
  readonly sparkleGroup: THREE.Group;
  readonly sparkles: readonly THREE.Mesh[];
  readonly trigger: THREE.Mesh;
}

const SOIL_DRY_COLOR = new THREE.Color(0x8a5a38);
const SOIL_WET_COLOR = new THREE.Color(0x4e311d);
const SOIL_LOCKED_COLOR = new THREE.Color(0x9ca3af);

const PLOT_COORDS: readonly [number, number][] = [
  [-5.2, -0.4],
  [1.6, -0.4],
  [-5.2, -4.8],
  [1.6, -4.8],
];

const SPARKLE_POSITIONS: readonly (readonly [number, number, number])[] = [
  [-0.95, 0.72, -0.35],
  [0.05, 0.88, 0.15],
  [0.95, 0.76, -0.2],
];

/** Tekstur tanah netral (dekat putih) agar warna basah/kering tetap dikendalikan material. */
function createSoilDetailTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const tex = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#efe9df';
    ctx.fillRect(0, 0, w, h);
    let seed = 4242;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 420; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const rx = 1.5 + rand() * 3.4;
      const ry = 1 + rand() * 2.4;
      const shade = 190 + Math.floor(rand() * 48);
      ctx.fillStyle = `rgba(${shade}, ${shade - 10}, ${shade - 22}, 0.34)`;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 28; i++) {
      const x = rand() * w;
      const y = rand() * h;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(126, 114, 100, 0.26)' : 'rgba(255, 255, 255, 0.22)';
      ctx.beginPath();
      ctx.arc(x, y, 1.1 + rand() * 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

function makeStaticInstances(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  parts: readonly BedBoxTransform[],
  castShadow: boolean,
  receiveShadow: boolean
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, mat, parts.length);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.ry ?? 0, 0);
    dummy.scale.set(p.sx, p.sy, p.sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  mesh.frustumCulled = false;
  return mesh;
}

export class GardenPlotBuilder {
  public readonly group = new THREE.Group();
  public readonly colliders: AABB[] = [];
  public readonly interactables: THREE.Object3D[] = [];

  private readonly plotRefs: PlotVisualRefs[] = [];
  private readonly cropLibrary: GardenCropModelLibrary;
  private readonly sparkleNormalMat: THREE.MeshBasicMaterial;
  private readonly sparkleGoldMat: THREE.MeshBasicMaterial;

  constructor() {
    this.group.name = 'left_lot_garden_plots';
    this.cropLibrary = new GardenCropModelLibrary();

    const hasDocument = typeof document !== 'undefined';
    const woodMap = hasDocument ? makeWoodTexture('#9a6337', '#6f4723') : null;
    const darkWoodMap = hasDocument ? makeWoodTexture('#7a4a26', '#553018') : null;
    const soilTex = createSoilDetailTexture();

    const woodMat = new THREE.MeshStandardMaterial({
      color: woodMap ? 0xffffff : 0x9a6337,
      map: woodMap ?? undefined,
      roughness: 0.88,
    });
    const darkWoodMat = new THREE.MeshStandardMaterial({
      color: darkWoodMap ? 0xffffff : 0x7a4a26,
      map: darkWoodMap ?? undefined,
      roughness: 0.86,
    });
    const lockWoodMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });
    const pebbleMat = new THREE.MeshStandardMaterial({ color: 0x9c968e, roughness: 0.94 });
    const fertilizerMat = new THREE.MeshStandardMaterial({ color: 0xd9a514, roughness: 0.82 });
    const triggerMat = new THREE.MeshBasicMaterial({ visible: false });

    this.sparkleNormalMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    this.sparkleGoldMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    this.sparkleNormalMat.userData.shared = true;
    this.sparkleGoldMat.userData.shared = true;

    // Geometri bersama seluruh bedeng
    const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    const soilGeo = new THREE.BoxGeometry(
      GARDEN_BED_WIDTH - 0.26,
      0.22,
      GARDEN_BED_DEPTH - 0.26
    );
    const ridgeGeo = new THREE.CylinderGeometry(1, 1, 1, 8);
    ridgeGeo.rotateZ(Math.PI / 2);
    const clodGeo = new THREE.DodecahedronGeometry(1, 0);
    const lockPlankGeo = new THREE.BoxGeometry(GARDEN_BED_WIDTH - 0.35, 0.07, 0.22);
    const triggerGeo = new THREE.BoxGeometry(
      GARDEN_BED_WIDTH + 0.8,
      2.0,
      GARDEN_BED_DEPTH + 0.8
    );
    const sparkleGeo = new THREE.OctahedronGeometry(0.06, 0);

    const plankParts = buildGardenPlankParts();
    const postParts = buildGardenPostParts();
    const ridgeParts = buildGardenRidgeParts();
    const fertParts = buildGardenFertilizerParts();

    for (let i = 0; i < GARDEN_PLOT_COUNT; i++) {
      const [px, pz] = PLOT_COORDS[i];
      const plotGroup = new THREE.Group();
      plotGroup.position.set(px, 0, pz);

      // Rangka kayu: papan sisi bertingkat + tiang sudut & tutup tiang
      plotGroup.add(makeStaticInstances(unitBoxGeo, woodMat, plankParts, true, true));
      plotGroup.add(makeStaticInstances(unitBoxGeo, darkWoodMat, postParts, true, true));

      // Tanah gembur (material per bedeng agar bisa membasah bertahap saat disiram)
      const soilMat = new THREE.MeshStandardMaterial({
        color: SOIL_DRY_COLOR.getHex(),
        map: soilTex ?? undefined,
        roughness: 0.96,
      });
      const soilMesh = new THREE.Mesh(soilGeo, soilMat);
      soilMesh.position.set(0, 0.11, 0);
      soilMesh.receiveShadow = true;
      plotGroup.add(soilMesh);

      // Dua guludan tanah membulat tempat 6 lubang tanam berada
      plotGroup.add(makeStaticInstances(ridgeGeo, soilMat, ridgeParts, false, true));
      // Gumpalan tanah & kerikil kecil deterministik
      plotGroup.add(
        makeStaticInstances(clodGeo, soilMat, buildGardenClodParts(i), false, true)
      );
      plotGroup.add(
        makeStaticInstances(clodGeo, pebbleMat, buildGardenPebbleParts(i), false, true)
      );

      // Butiran Pupuk Subur yang terlihat saat bedeng dipupuk
      const fertilizerMesh = makeStaticInstances(
        clodGeo,
        fertilizerMat,
        fertParts,
        false,
        false
      );
      fertilizerMesh.visible = false;
      plotGroup.add(fertilizerMesh);

      // Papan palang arsir pada bedeng terkunci (jarak Y >= 0.005 agar nol z-fighting)
      const lockOverlay = new THREE.Group();
      const plankA = new THREE.Mesh(lockPlankGeo, lockWoodMat);
      plankA.position.set(0, 0.37, 0);
      plankA.rotation.y = 0.38;
      plankA.castShadow = true;
      lockOverlay.add(plankA);
      const plankB = new THREE.Mesh(lockPlankGeo, lockWoodMat);
      plankB.position.set(0, 0.378, 0);
      plankB.rotation.y = -0.38;
      plankB.castShadow = true;
      lockOverlay.add(plankB);
      plotGroup.add(lockOverlay);

      // Tanaman 3D per jenis sayur (semua tahap sudah di-preallocate di dalam library)
      const cropModels = this.cropLibrary.createPlotModels();
      plotGroup.add(cropModels.root);

      // Kilau lembut penanda siap panen (normal atau Kualitas Emas ★)
      const sparkleGroup = new THREE.Group();
      sparkleGroup.visible = false;
      const sparkles: THREE.Mesh[] = [];
      for (let s = 0; s < SPARKLE_POSITIONS.length; s++) {
        const sp = new THREE.Mesh(sparkleGeo, this.sparkleNormalMat);
        sp.position.set(
          SPARKLE_POSITIONS[s][0],
          SPARKLE_POSITIONS[s][1],
          SPARKLE_POSITIONS[s][2]
        );
        sparkleGroup.add(sp);
        sparkles.push(sp);
      }
      plotGroup.add(sparkleGroup);

      // Kotak pemicu interaksi tak terlihat
      const trigger = new THREE.Mesh(triggerGeo, triggerMat);
      trigger.position.set(0, 1.0, 0);
      tagInteractable(trigger, {
        id: `left_lot_garden_plot_${i}`,
        kind: 'left_lot_garden_plot',
        label: `Bedeng #${i + 1}`,
        gardenPlotIndex: i,
      });
      plotGroup.add(trigger);
      this.interactables.push(trigger);

      // Collider di sekeliling bedeng agar pemain berjalan rapi di sampingnya
      this.colliders.push({
        minX: px - GARDEN_BED_WIDTH / 2 - 0.12,
        maxX: px + GARDEN_BED_WIDTH / 2 + 0.12,
        minZ: pz - GARDEN_BED_DEPTH / 2 - 0.12,
        maxZ: pz + GARDEN_BED_DEPTH / 2 + 0.12,
        floor: 1,
      });

      this.group.add(plotGroup);
      this.plotRefs.push({
        soilMat,
        lockOverlay,
        cropModels,
        fertilizerMesh,
        sparkleGroup,
        sparkles,
        trigger,
      });
    }

    this.syncState(createInitialLeftLotGarden());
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
      ref.cropModels.syncVisual(stage, plot.crop, getGardenPlantVisualScale(plot));
      ref.fertilizerMesh.visible =
        stage !== 'locked' &&
        stage !== 'empty' &&
        stage !== 'ready' &&
        Boolean(plot.crop) &&
        (plot.fertilizedCount ?? 0) > 0;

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

      const ready = stage === 'ready';
      ref.sparkleGroup.visible = ready;
      if (ready) {
        const mat =
          computeGoldHarvestChance(plot) >= 0.3 ? this.sparkleGoldMat : this.sparkleNormalMat;
        for (let s = 0; s < ref.sparkles.length; s++) {
          if (ref.sparkles[s].material !== mat) {
            ref.sparkles[s].material = mat;
          }
        }
        ref.sparkleGroup.position.y =
          plot.crop === 'jagung' ? 0.46 : plot.crop === 'tomat' || plot.crop === 'cabai' ? 0.1 : 0.02;
      }

      const meta = ref.trigger.userData.interactable as { label?: string } | undefined;
      if (meta) {
        meta.label = getGardenPlotInteractLabel(plot, i);
      }
    }
  }

  /** Animasi angin lembut pada tanaman & kilau siap panen (zero allocation). */
  public updateAmbient(elapsedSec: number): void {
    for (let i = 0; i < this.plotRefs.length; i++) {
      const ref = this.plotRefs[i];
      if (ref.cropModels.root.visible) {
        const phase = i * 1.37;
        ref.cropModels.setSway(
          Math.sin(elapsedSec * 1.25 + phase) * 0.013,
          Math.sin(elapsedSec * 1.05 + phase * 1.7) * 0.01
        );
      }
      if (!ref.sparkleGroup.visible) continue;
      for (let s = 0; s < ref.sparkles.length; s++) {
        const mesh = ref.sparkles[s];
        const base = SPARKLE_POSITIONS[s];
        const phase = elapsedSec * 3.1 + i * 1.3 + s * 2.1;
        mesh.position.set(base[0], base[1] + Math.sin(phase) * 0.12, base[2]);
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
    ref.cropModels.setSeedlingScale(scale);
  }

  /** Kembalikan skala tunas normal saat animasi selesai. */
  public resetPlotAnimOverrides(plotIndex: number): void {
    const ref = this.plotRefs[plotIndex];
    if (!ref) return;
    ref.cropModels.setSeedlingScale(1);
  }

  public dispose(): void {
    disposeObject3D(this.group);
    this.cropLibrary.dispose();
    this.sparkleNormalMat.dispose();
    this.sparkleGoldMat.dispose();
  }
}

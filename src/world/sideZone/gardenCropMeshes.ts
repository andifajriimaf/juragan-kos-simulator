// Tabel geometri tanaman kebun prosedural per jenis bibit (GardenCropId) dan tahap
// tumbuh. Dibangun sekali, digabung menjadi 1 BufferGeometry per kombinasi
// bibit+tahap (berisi 6 rumpun tanaman dalam satu bedeng) sehingga:
// - 4 bedeng berbagi geometri yang sama (hemat memori GPU & tanpa alokasi saat sync)
// - hanya 1 mesh terlihat per bedeng (hemat draw call di HP)

import * as THREE from 'three';
import type { GardenCropId } from '../../types';
import { GARDEN_CROP_LIST } from '../../game/sideZone/gardenRules.ts';
import {
  CropPartMerger,
  createCropTemplates,
  disposeCropTemplates,
  type CropTemplates,
  type GardenCropGeometrySet,
  type GardenCropVisualStage,
} from './gardenCropGeometry.ts';
import {
  drawKangkung,
  drawSawi,
  drawWortel,
} from './gardenCropDrawersLeafy.ts';
import {
  drawCabai,
  drawJagung,
  drawTomat,
} from './gardenCropDrawersFruiting.ts';
import type { GardenCropPlantDrawer } from './gardenCropPalette.ts';

export type GardenCropGeometryTable = Readonly<Record<GardenCropId, GardenCropGeometrySet>>;
export type { GardenCropGeometrySet, GardenCropVisualStage };

export const GARDEN_PLANT_OFFSETS: readonly (readonly [number, number])[] = [
  [-1.0, -0.45],
  [0, -0.45],
  [1.0, -0.45],
  [-1.0, 0.45],
  [0, 0.45],
  [1.0, 0.45],
];

/** Permukaan atas tanah bedeng (sama dengan soilMesh di gardenPlotBuilder). */
export const GARDEN_SOIL_TOP_Y = 0.22;

function hash01(a: number, b: number): number {
  const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function buildStageGeometry(
  templates: CropTemplates,
  salt: number,
  stage: GardenCropVisualStage,
  draw: GardenCropPlantDrawer,
  offsets: readonly (readonly [number, number])[],
  soilY: number
): THREE.BufferGeometry {
  const merger = new CropPartMerger();
  for (let i = 0; i < offsets.length; i++) {
    const offset = offsets[i];
    draw(stage, merger, templates, offset[0], soilY, offset[1], i, hash01(i, salt));
  }
  return merger.build();
}

function buildCropGeometrySet(
  templates: CropTemplates,
  salt: number,
  draw: GardenCropPlantDrawer,
  offsets: readonly (readonly [number, number])[],
  soilY: number
): GardenCropGeometrySet {
  return {
    seedling: buildStageGeometry(templates, salt, 'seedling', draw, offsets, soilY),
    growing: buildStageGeometry(templates, salt, 'growing', draw, offsets, soilY),
    ready: buildStageGeometry(templates, salt, 'ready', draw, offsets, soilY),
  };
}

/** Build a single crop stage on demand; an empty farm doesn't allocate 18 geometries. */
export function buildGardenCropGeometry(
  id: GardenCropId, stage: GardenCropVisualStage,
  offsets = GARDEN_PLANT_OFFSETS, soilY = GARDEN_SOIL_TOP_Y
): THREE.BufferGeometry {
  const specs: Record<GardenCropId, [number, GardenCropPlantDrawer]> = {
    kangkung: [3, drawKangkung], cabai: [7, drawCabai], tomat: [13, drawTomat],
    jagung: [17, drawJagung], sawi: [23, drawSawi], wortel: [29, drawWortel],
  };
  const [salt, draw] = specs[id];
  const templates = createCropTemplates();
  try { return buildStageGeometry(templates, salt, stage, draw, offsets, soilY); }
  finally { disposeCropTemplates(templates); }
}

export function buildGardenCropGeometries(
  offsets = GARDEN_PLANT_OFFSETS,
  soilY = GARDEN_SOIL_TOP_Y
): GardenCropGeometryTable {
  const templates = createCropTemplates();
  try {
    return {
      kangkung: buildCropGeometrySet(templates, 3, drawKangkung, offsets, soilY),
      cabai: buildCropGeometrySet(templates, 7, drawCabai, offsets, soilY),
      tomat: buildCropGeometrySet(templates, 13, drawTomat, offsets, soilY),
      jagung: buildCropGeometrySet(templates, 17, drawJagung, offsets, soilY),
      sawi: buildCropGeometrySet(templates, 23, drawSawi, offsets, soilY),
      wortel: buildCropGeometrySet(templates, 29, drawWortel, offsets, soilY),
    };
  } finally {
    disposeCropTemplates(templates);
  }
}

export function disposeGardenCropGeometries(table: GardenCropGeometryTable): void {
  for (let i = 0; i < GARDEN_CROP_LIST.length; i++) {
    const set = table[GARDEN_CROP_LIST[i].id];
    set.seedling.dispose();
    set.growing.dispose();
    set.ready.dispose();
  }
}

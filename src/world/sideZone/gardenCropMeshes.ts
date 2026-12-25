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
  draw: GardenCropPlantDrawer
): THREE.BufferGeometry {
  const merger = new CropPartMerger();
  for (let i = 0; i < GARDEN_PLANT_OFFSETS.length; i++) {
    const offset = GARDEN_PLANT_OFFSETS[i];
    draw(stage, merger, templates, offset[0], GARDEN_SOIL_TOP_Y, offset[1], i, hash01(i, salt));
  }
  return merger.build();
}

function buildCropGeometrySet(
  templates: CropTemplates,
  salt: number,
  draw: GardenCropPlantDrawer
): GardenCropGeometrySet {
  return {
    seedling: buildStageGeometry(templates, salt, 'seedling', draw),
    growing: buildStageGeometry(templates, salt, 'growing', draw),
    ready: buildStageGeometry(templates, salt, 'ready', draw),
  };
}

export function buildGardenCropGeometries(): GardenCropGeometryTable {
  const templates = createCropTemplates();
  try {
    return {
      kangkung: buildCropGeometrySet(templates, 3, drawKangkung),
      cabai: buildCropGeometrySet(templates, 7, drawCabai),
      tomat: buildCropGeometrySet(templates, 13, drawTomat),
      jagung: buildCropGeometrySet(templates, 17, drawJagung),
      sawi: buildCropGeometrySet(templates, 23, drawSawi),
      wortel: buildCropGeometrySet(templates, 29, drawWortel),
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

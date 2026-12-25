// Palet warna & variasi deterministik untuk model tanaman kebun prosedural.

import type {
  CropPartMerger,
  CropTemplates,
  GardenCropVisualStage,
} from './gardenCropGeometry.ts';

export type GardenCropPlantDrawer = (
  stage: GardenCropVisualStage,
  merger: CropPartMerger,
  templates: CropTemplates,
  baseX: number,
  baseY: number,
  baseZ: number,
  plantIndex: number,
  variation: number
) => void;

export const STEM_PALE = 0x9fbf62;
export const STEM_GREEN = 0x568c3c;
export const STEM_DARK = 0x3f742f;
export const STEM_WOOD = 0x7a6547;
export const PALE_STEM = 0xcfe3a3;
export const LEAF_DARK = 0x2e6b35;
export const LEAF_MID = 0x3f8c3e;
export const LEAF_LIGHT = 0x5da64b;
export const LEAF_FRESH = 0x76b852;
export const FLOWER_CREAM = 0xf7f3c6;
export const FLOWER_YELLOW = 0xf4d35e;
export const CHILI_RED = 0xd62828;
export const CHILI_ORANGE = 0xeb6a2a;
export const TOMATO_RED = 0xe23b3b;
export const TOMATO_ORANGE = 0xf08a3c;
export const CORN_YELLOW = 0xf2c14e;
export const CORN_TASSEL = 0xd9b86a;
export const HUSK_GREEN = 0x9dbf63;
export const CARROT_ORANGE = 0xe8721f;
export const RADISH_WHITE = 0xeef2e2;
export const RADISH_PINK = 0xd98bb0;
export const STAKE_BAMBOO = 0xc7a56a;

export function hash01(a: number, b: number): number {
  const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function pickGreen(seed: number, light = LEAF_LIGHT, mid = LEAF_MID, dark = LEAF_DARK): number {
  const r = hash01(seed, 71);
  if (r < 0.28) return dark;
  if (r < 0.72) return mid;
  return light;
}

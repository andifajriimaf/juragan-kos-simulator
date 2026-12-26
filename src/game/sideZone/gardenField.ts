// Tahap lahan, posisi petak & migrasi data murni. Tidak bergantung DOM/Three.js.
import type { LeftLotGardenPlotState, LeftLotGardenState } from '../../types.ts';

export interface GardenFieldLevel {readonly level:number;readonly count:number;readonly minLevel:number;readonly harvests:number;readonly cost:number;readonly name:string}
export const GARDEN_FIELD_LEVELS: readonly GardenFieldLevel[] = [
  { level: 1, count: 6, minLevel: 1, harvests: 0, cost: 0, name: 'Kebun Rumahan' },
  { level: 2, count: 12, minLevel: 5, harvests: 8, cost: 120_000, name: 'Kebun Pemula' },
  { level: 3, count: 24, minLevel: 10, harvests: 30, cost: 350_000, name: 'Kebun Produktif' },
  { level: 4, count: 36, minLevel: 18, harvests: 80, cost: 750_000, name: 'Kebun Mandiri' },
  { level: 5, count: 48, minLevel: 30, harvests: 160, cost: 1_400_000, name: 'Perkebunan Danau' },
] as const;
export const GARDEN_FIELD_MAX = 48;
export const GARDEN_FIELD_MIN_Z = -19.9;
export const GARDEN_FIELD_TILE_WIDTH = 1.35;
export const GARDEN_FIELD_TILE_DEPTH = 1.52;

export interface GardenFieldCell { readonly x: number; readonly z: number; readonly tier: number }
const cells: GardenFieldCell[] = [];
// Urutan ID permanen: 6 petak utama, 6 di sisi kanan, lalu 12 per perluasan utara.
for (let tier = 1; tier <= 5; tier++) {
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 6; col++) {
      const cellTier = row < 2 ? col < 3 ? 1 : 2 : 2 + Math.floor(row / 2);
      if (cellTier !== tier) continue;
      cells.push({ x: -9.65 + col * 1.48 + (col >= 3 ? 0.88 : 0), z: -0.6 - row * 2.48, tier });
    }
  }
}
export const GARDEN_FIELD_CELLS: readonly GardenFieldCell[] = cells;
export function gardenFieldSpec(level: number | undefined): GardenFieldLevel {
  const safeLevel = typeof level === 'number' && Number.isFinite(level) ? Math.max(1, Math.min(5, Math.floor(level))) : 1;
  return GARDEN_FIELD_LEVELS[safeLevel - 1];
}
export function emptyFieldPlot(unlocked: boolean): LeftLotGardenPlotState {
  return { unlocked, crop: null, wateredToday: false, growthDays: 0, tilled: false };
}
/** Migrasi sekali; seluruh tanaman/stock lama tetap satu unit bernilai sama, tidak digandakan. */
export function normalizeGardenField(garden: LeftLotGardenState): LeftLotGardenState {
  const wasLegacy = garden.fieldLevel === undefined;
  const ownedLegacyExpansion = wasLegacy && garden.plots.slice(2, 4).some(p => p?.unlocked);
  const tier = gardenFieldSpec(wasLegacy && ownedLegacyExpansion ? 2 : garden.fieldLevel);
  garden.fieldLevel = tier.level;
  if (garden.plots.length > GARDEN_FIELD_MAX) garden.plots.length = GARDEN_FIELD_MAX;
  for (let i = 0; i < GARDEN_FIELD_MAX; i++) {
    let plot = garden.plots[i];
    if (!plot || typeof plot !== 'object') garden.plots[i] = plot = emptyFieldPlot(i < tier.count);
    plot.unlocked = i < tier.count;
    plot.tilled = plot.crop != null || Boolean(plot.tilled);
  }
  return garden;
}
export function isGardenAreaCleared(x: number, z: number, level: number): boolean {
  if (z > 4.55 || x < -12.15 || x > 0.45) return false;
  if (level === 1) return (x < -5.6 && z >= -4.45) || (z > 1 && x < -2.6);
  return z >= [-4.45, -4.45, -9.4, -14.4, -19.9][gardenFieldSpec(level).level - 1];
}

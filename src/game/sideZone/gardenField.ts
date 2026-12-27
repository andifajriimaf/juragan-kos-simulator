// Tahap lahan, posisi petak & migrasi data murni. Tidak bergantung DOM/Three.js.
import type { LeftLotGardenPlotState, LeftLotGardenState } from '../../types.ts';

export interface GardenFieldLevel {readonly level:number;readonly count:number;readonly minLevel:number;readonly harvests:number;readonly cost:number;readonly name:string}
export const GARDEN_FIELD_LEVELS: readonly GardenFieldLevel[] = [
  { level: 1, count: 6, minLevel: 1, harvests: 0, cost: 0, name: 'Kebun Rumahan' },
  { level: 2, count: 18, minLevel: 5, harvests: 8, cost: 120_000, name: 'Kebun Pemula' },
  { level: 3, count: 36, minLevel: 10, harvests: 30, cost: 350_000, name: 'Kebun Produktif' },
  { level: 4, count: 54, minLevel: 18, harvests: 80, cost: 750_000, name: 'Kebun Mandiri' },
  { level: 5, count: 72, minLevel: 30, harvests: 160, cost: 1_400_000, name: 'Perkebunan Danau' },
] as const;
export const GARDEN_FIELD_MAX = 72;
export const GARDEN_FIELD_MIN_Z = -19.9;
export const GARDEN_FIELD_TILE_WIDTH = 1.35;
export const GARDEN_FIELD_TILE_DEPTH = 1.52;

export interface GardenFieldCell { readonly x: number; readonly z: number; readonly tier: number }
const cells: GardenFieldCell[] = [];
// Two rows per extension. Append the lakeside columns after the original six.
for (let band = 0; band < 4; band++) {
  const sections = band === 0 ? [[0, 3], [3, 6], [6, 9]] : [[0, 6], [6, 9]];
  for (const [start, end] of sections) {
    for (let row = 2 * band; row < 2 * band + 2; row++) {
      for (let col = start; col < end; col++) {
        const tier = band ? band + 2 : col < 3 ? 1 : 2;
        cells.push({ x: -9.65 + col * 1.48 + (col >= 3 ? 0.88 : 0), z: -0.6 - row * 2.48, tier });
      }
    }
  }
}
export const FIELD_BACK_Z = [-4.4, -4.4, -9.4, -14.4, -19.9] as const;
export function gardenUpgradePosition(level: number) {
  return { x: -5.58, z: FIELD_BACK_Z[gardenFieldSpec(level).level - 1] + .32 };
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
  // Old six-column saves have 48 slots. Preserve the world position of each crop.
  if (!wasLegacy && garden.plots.length === 48) {
    const previous = garden.plots;
    garden.plots = [];
    previous.forEach((plot, index) => {
      const band = Math.floor(index / 12);
      garden.plots[index + band * 6] = plot;
    });
  }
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
  if (z > 4.55 || x < -12.15 || x > 3.91) return false;
  if (level === 1) return (x < -5.6 && z >= -4.45) || (z > 1 && x < -2.6);
  return z >= FIELD_BACK_Z[gardenFieldSpec(level).level - 1] - .05;
}

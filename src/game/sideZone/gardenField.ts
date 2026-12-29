// Tahap lahan, posisi petak & migrasi data murni. Tidak bergantung DOM/Three.js.
import type { LeftLotGardenPlotState, LeftLotGardenState } from '../../types.ts';
import { FIELD_CENTER_X, FIELD_FRONT_Z, FIELD_GATE_LEFT, FIELD_GATE_RIGHT, FIELD_WEST_X, FIELD_EAST_X, FIELD_REAR_Z } from './lakeMapLayout.ts';

export interface GardenFieldLevel {readonly level:number;readonly count:number;readonly minLevel:number;readonly harvests:number;readonly cost:number;readonly name:string}
export const GARDEN_FIELD_LEVELS: readonly GardenFieldLevel[] = [
  { level: 1, count: 10, minLevel: 1, harvests: 0, cost: 0, name: 'Kebun Rumahan' },
  { level: 2, count: 20, minLevel: 5, harvests: 8, cost: 120_000, name: 'Kebun Pemula' },
  { level: 3, count: 30, minLevel: 10, harvests: 30, cost: 350_000, name: 'Kebun Produktif' },
  { level: 4, count: 40, minLevel: 18, harvests: 80, cost: 750_000, name: 'Kebun Mandiri' },
  { level: 5, count: 50, minLevel: 30, harvests: 160, cost: 1_400_000, name: 'Perkebunan Danau' },
] as const;
export const GARDEN_FIELD_MAX = 50;
export const GARDEN_FIELD_MIN_Z = FIELD_REAR_Z;
export const GARDEN_FIELD_TILE_WIDTH = 1.35;
export const GARDEN_FIELD_TILE_DEPTH = 1.52;

export interface GardenFieldCell { readonly x: number; readonly z: number; readonly tier: number }
const cells: GardenFieldCell[] = [];
// One row per upgrade, five cells on each side of the central path.
for (let row = 0; row < 5; row++) {
  for (let col = 0; col < 10; col++) {
    cells.push({ x: col < 5 ? -11.5 + col * 1.48 : -1.77 + (col - 5) * 1.48,
      z: -.65 - row * 2.2, tier: row + 1 });
  }
}
export const FIELD_BACK_Z = [-1.74, -3.94, -6.14, -8.34, FIELD_REAR_Z] as const;
export function gardenUpgradePosition(level: number) {
  return { x: FIELD_CENTER_X, z: FIELD_BACK_Z[gardenFieldSpec(level).level - 1] + .32 };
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
  // Preserve old planted crops within the new open area; surplus that cannot
  // fit is returned as seed (one per crop) instead of being silently deleted.
  if (garden.plots.length !== GARDEN_FIELD_MAX) {
    const previous = garden.plots;
    const next = Array.from({length:GARDEN_FIELD_MAX}, (_,i) => previous[i] ?? emptyFieldPlot(i < tier.count));
    for (let i = tier.count; i < previous.length; i++) {
      const plot = previous[i];
      if (!plot?.crop || !['kangkung','cabai','tomat','jagung','sawi','wortel'].includes(plot.crop)) continue;
      const empty = next.findIndex((p,j) => j < tier.count && !p?.crop);
      if (empty >= 0) next[empty] = plot;
      else {
        garden.seedStock ??= {};
        const value = garden.seedStock[plot.crop];
        garden.seedStock[plot.crop] = (Number.isFinite(value) && typeof value === 'number' && value > 0 ? value : 0) + 1;
      }
      if (i < next.length) next[i] = emptyFieldPlot(false);
    }
    garden.plots = next;
  }
  garden.fieldLevel = tier.level;
  for (let i = 0; i < GARDEN_FIELD_MAX; i++) {
    let plot = garden.plots[i];
    if (!plot || typeof plot !== 'object') garden.plots[i] = plot = emptyFieldPlot(i < tier.count);
    plot.unlocked = i < tier.count;
    plot.tilled = plot.crop != null || Boolean(plot.tilled);
  }
  return garden;
}
export function isGardenAreaCleared(x: number, z: number, level: number): boolean {
  if (z > FIELD_FRONT_Z || z < FIELD_REAR_Z || x < FIELD_WEST_X || x > FIELD_EAST_X) return false;
  if (x >= FIELD_GATE_LEFT - .25 && x <= FIELD_GATE_RIGHT + .25) return true;
  return z >= FIELD_BACK_Z[gardenFieldSpec(level).level - 1] - .05;
}

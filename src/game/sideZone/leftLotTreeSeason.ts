// Aturan musim pohon & cemara Lahan Kiri (Kebun & Danau) — sama persis dengan pohon kos:
// pohon biasa memakai tint/emissive musim kosan, sedangkan cemara memakai tint jarum
// evergreen kosan (resolvePineNeedleTintHex) yang sama untuk kosan, pasar, & danau.
// Tanpa DOM / Three.js agar mudah dites.

import { resolvePineNeedleTintHex, type SeasonId, type WeatherId } from '../core/seasons.ts';
import { resolveMarketTreeSeason } from './marketTreeSeason.ts';

export interface LeftLotTreeSeasonLook {
  readonly seasonId: SeasonId;
  readonly leafColorHex: number;
  readonly leafEmissiveHex: number;
  readonly leafEmissiveIntensity: number;
  readonly pineColorHex: number;
  readonly showSnowCaps: boolean;
}

/**
 * Musim efektif pohon & cemara Kebun & Danau untuk hari & cuaca tertentu.
 * Cuaca salju memaksa musim salju, sama seperti pohon kos & pasar.
 */
export function resolveLeftLotTreeSeason(day: number, weather: WeatherId): LeftLotTreeSeasonLook {
  const leaf = resolveMarketTreeSeason(day, weather);
  return {
    seasonId: leaf.seasonId,
    leafColorHex: leaf.leafColorHex,
    leafEmissiveHex: leaf.leafEmissiveHex,
    leafEmissiveIntensity: leaf.leafEmissiveIntensity,
    pineColorHex: resolvePineNeedleTintHex(leaf.seasonId, weather === 'rain'),
    showSnowCaps: leaf.showSnowCaps,
  };
}

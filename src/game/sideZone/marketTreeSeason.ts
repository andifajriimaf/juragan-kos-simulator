// Aturan musim dedaunan pohon Pasar RT 04 — memakai resep yang sama persis dengan pohon kos
// (SeasonalFoliageSystem): tint daun & emissive mengikuti getSeasonForDay, cuaca salju
// memaksa musim salju, & hujan menggelapkan daun. Tanpa DOM / Three.js agar mudah dites.

import { getSeasonForDay, getSeasonMeta, type SeasonId, type WeatherId } from '../core/seasons.ts';

export interface MarketTreeSeasonLook {
  readonly seasonId: SeasonId;
  /** Tint warna daun (dikalikan ke tekstur daun nature-pack, sama seperti pohon kos). */
  readonly leafColorHex: number;
  readonly leafEmissiveHex: number;
  readonly leafEmissiveIntensity: number;
  readonly showSnowCaps: boolean;
}

/**
 * Musim efektif pohon pasar untuk hari & cuaca tertentu; hasilnya identik dengan
 * perhitungan SeasonalFoliageSystem untuk pohon kos.
 */
export function resolveMarketTreeSeason(day: number, weather: WeatherId): MarketTreeSeasonLook {
  const baseSeason = getSeasonForDay(day);
  const effectiveId: SeasonId = weather === 'snow' ? 'winter' : baseSeason.id;
  const meta = effectiveId === baseSeason.id ? baseSeason : getSeasonMeta(effectiveId, baseSeason.dayInSeason);
  const isRain = weather === 'rain';
  return {
    seasonId: meta.id,
    leafColorHex: isRain ? meta.foliageRainTintHex : meta.foliageTintHex,
    leafEmissiveHex: meta.foliageEmissiveHex,
    leafEmissiveIntensity: isRain ? meta.foliageEmissiveIntensity * 0.72 : meta.foliageEmissiveIntensity,
    showSnowCaps: meta.id === 'winter',
  };
}

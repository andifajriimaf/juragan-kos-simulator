// Aturan musim dedaunan pohon Pasar RT 04 — disamakan dengan pohon kos (SeasonalFoliageSystem):
// musim semi berbunga pink sakura, musim gugur jingga, & musim salju memakai lapisan salju.
// Tanpa DOM / Three.js agar mudah dites.

import { getSeasonForDay, getSeasonMeta, type SeasonId, type WeatherId } from '../core/seasons.ts';

export interface MarketTreeSeasonLook {
  readonly seasonId: SeasonId;
  /** Tiga shade warna daun: bawah gelap, tengah, & puncak kena matahari. */
  readonly colors: readonly [number, number, number];
  readonly emissiveHex: number;
  readonly emissiveIntensity: number;
  readonly showSnowCaps: boolean;
}

const LEAF_SEASON_COLORS: Readonly<
  Record<
    SeasonId,
    {
      readonly normal: readonly [number, number, number];
      readonly rain: readonly [number, number, number];
    }
  >
> = {
  // Semi: selaras pohon kos (inner gelap 0xe88db4, tint penuh 0xffc4de).
  spring: {
    normal: [0xe88db4, 0xf6a8ca, 0xffc4de],
    rain: [0xd17da3, 0xe093b5, 0xe6a1c0],
  },
  summer: {
    normal: [0x2e6f38, 0x418d40, 0x5ca647],
    rain: [0x276031, 0x377938, 0x4f9140],
  },
  autumn: {
    normal: [0xb45309, 0xd97706, 0xf59e0b],
    rain: [0x9c4708, 0xbb6505, 0xd7890a],
  },
  winter: {
    normal: [0x82a097, 0x9cb9b0, 0xb8d3ca],
    rain: [0x718c84, 0x8aa69d, 0xa4c0b7],
  },
};

/**
 * Musim efektif pohon pasar untuk hari & cuaca tertentu: cuaca salju memaksa
 * musim salju, sama seperti SeasonalFoliageSystem pohon kos.
 */
export function resolveMarketTreeSeason(day: number, weather: WeatherId): MarketTreeSeasonLook {
  const baseSeason = getSeasonForDay(day);
  const effectiveId: SeasonId = weather === 'snow' ? 'winter' : baseSeason.id;
  const meta = effectiveId === baseSeason.id ? baseSeason : getSeasonMeta(effectiveId, baseSeason.dayInSeason);
  const isRain = weather === 'rain';
  const palette = LEAF_SEASON_COLORS[meta.id];
  return {
    seasonId: meta.id,
    colors: isRain ? palette.rain : palette.normal,
    emissiveHex: meta.foliageEmissiveHex,
    emissiveIntensity: isRain ? meta.foliageEmissiveIntensity * 0.72 : meta.foliageEmissiveIntensity,
    showSnowCaps: meta.id === 'winter',
  };
}

// Aturan musim pohon & cemara Lahan Kiri (Kebun & Danau) — disamakan dengan pohon kos & pasar:
// pohon biasa mengikuti musim (semi pink sakura, panas hijau, gugur jingga, salju bertutup salju),
// sedangkan cemara tetap hijau sepanjang tahun dengan lapisan salju saat musim salju.
// Tanpa DOM / Three.js agar mudah dites.

import type { SeasonId, WeatherId } from '../core/seasons.ts';
import { resolveMarketTreeSeason } from './marketTreeSeason.ts';

export interface LeftLotTreeSeasonLook {
  readonly seasonId: SeasonId;
  /** Tiga shade warna daun pohon biasa: bawah gelap, tengah, & puncak kena matahari. */
  readonly leafColors: readonly [number, number, number];
  readonly leafEmissiveHex: number;
  readonly leafEmissiveIntensity: number;
  /** Tiga shade jarum cemara: tier bawah gelap, tengah, & puncak lebih terang. */
  readonly pineColors: readonly [number, number, number];
  readonly showSnowCaps: boolean;
}

const PINE_NEEDLE_COLORS: Readonly<
  Record<
    SeasonId,
    {
      readonly normal: readonly [number, number, number];
      readonly rain: readonly [number, number, number];
    }
  >
> = {
  // Cemara hijau abadi: tidak pernah berubah pink/jingga seperti pohon biasa,
  // hanya sedikit lebih sejuk saat hujan & musim salju (senada pine_boughs di kosan).
  spring: {
    normal: [0x2f7a4a, 0x3d8f58, 0x4da368],
    rain: [0x286a40, 0x357d4c, 0x438f5b],
  },
  summer: {
    normal: [0x2a6e42, 0x36814e, 0x45955c],
    rain: [0x245e39, 0x2f7044, 0x3c8250],
  },
  autumn: {
    normal: [0x2c6b47, 0x397b52, 0x478b5d],
    rain: [0x265c3d, 0x316a47, 0x3d7851],
  },
  winter: {
    normal: [0x4f7f74, 0x659486, 0x7aa89a],
    rain: [0x46716a, 0x58857a, 0x6c978b],
  },
};

/**
 * Musim efektif pohon & cemara Kebun & Danau untuk hari & cuaca tertentu.
 * Cuaca salju memaksa musim salju, sama seperti pohon kos & pasar.
 */
export function resolveLeftLotTreeSeason(day: number, weather: WeatherId): LeftLotTreeSeasonLook {
  const leaf = resolveMarketTreeSeason(day, weather);
  const isRain = weather === 'rain';
  const pine = PINE_NEEDLE_COLORS[leaf.seasonId];
  return {
    seasonId: leaf.seasonId,
    leafColors: leaf.colors,
    leafEmissiveHex: leaf.emissiveHex,
    leafEmissiveIntensity: leaf.emissiveIntensity,
    pineColors: isRain ? pine.rain : pine.normal,
    showSnowCaps: leaf.showSnowCaps,
  };
}

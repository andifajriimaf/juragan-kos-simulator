export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter';
export type WeatherId = 'sunny' | 'rain' | 'snow';

export const DAYS_PER_SEASON = 10;

export interface SeasonMeta {
  readonly id: SeasonId;
  readonly label: string;
  readonly shortLabel: string;
  readonly icon: string;
  readonly dayInSeason: number;
  readonly foliageTintHex: number;
  readonly foliageRainTintHex: number;
  readonly foliageEmissiveHex: number;
  readonly foliageEmissiveIntensity: number;
  readonly particleColorHex: number | null;
  readonly windSpeed: number;
  readonly windAmp: number;
  readonly applicantChanceBonus: number;
  readonly acSatisfactionBonus: number;
  readonly warungDemandBonus: number;
}

const SEASON_ORDER: readonly SeasonId[] = ['spring', 'summer', 'autumn', 'winter'];

const SEASON_DEFS: Record<SeasonId, Omit<SeasonMeta, 'dayInSeason'>> = {
  spring: {
    id: 'spring',
    label: 'Musim Semi',
    shortLabel: 'Semi',
    icon: '🌸',
    foliageTintHex: 0xffc4de,
    foliageRainTintHex: 0xe6a1c0,
    foliageEmissiveHex: 0xf472b6,
    foliageEmissiveIntensity: 0.42,
    particleColorHex: 0xf9a8d4,
    windSpeed: 1.05,
    windAmp: 0.011,
    applicantChanceBonus: 0.12,
    acSatisfactionBonus: 0,
    warungDemandBonus: 0,
  },
  summer: {
    id: 'summer',
    label: 'Musim Panas',
    shortLabel: 'Panas',
    icon: '☀️',
    foliageTintHex: 0xffffff,
    foliageRainTintHex: 0xbfd4b8,
    foliageEmissiveHex: 0x000000,
    foliageEmissiveIntensity: 0,
    particleColorHex: null,
    windSpeed: 0.85,
    windAmp: 0.008,
    applicantChanceBonus: 0,
    acSatisfactionBonus: 3,
    warungDemandBonus: 0,
  },
  autumn: {
    id: 'autumn',
    label: 'Musim Gugur',
    shortLabel: 'Gugur',
    icon: '🍂',
    foliageTintHex: 0xffc069,
    foliageRainTintHex: 0xd99b4e,
    foliageEmissiveHex: 0xc2410c,
    foliageEmissiveIntensity: 0.48,
    particleColorHex: 0xf97316,
    windSpeed: 1.35,
    windAmp: 0.016,
    applicantChanceBonus: 0,
    acSatisfactionBonus: 0,
    warungDemandBonus: 0.15,
  },
  winter: {
    id: 'winter',
    label: 'Musim Salju',
    shortLabel: 'Salju',
    icon: '❄️',
    foliageTintHex: 0xdfe9f3,
    foliageRainTintHex: 0xcbd5e1,
    foliageEmissiveHex: 0x94b8d8,
    foliageEmissiveIntensity: 0.24,
    particleColorHex: null,
    windSpeed: 0.9,
    windAmp: 0.009,
    applicantChanceBonus: 0,
    acSatisfactionBonus: 0,
    warungDemandBonus: 0.1,
  },
};

/** Cache metadata musim per (musim, hari ke-n) — dipakai jalur render/HUD agar nol alokasi per panggilan. */
const SEASON_INDEX: Readonly<Record<SeasonId, number>> = {
  spring: 0,
  summer: 1,
  autumn: 2,
  winter: 3,
};
const SEASON_META_CACHE: (SeasonMeta | undefined)[] = new Array(SEASON_ORDER.length * DAYS_PER_SEASON);

function getCachedSeasonMeta(id: SeasonId, dayInSeason: number): SeasonMeta {
  const idx = SEASON_INDEX[id] * DAYS_PER_SEASON + (dayInSeason - 1);
  const cached = SEASON_META_CACHE[idx];
  if (cached) return cached;
  const meta: SeasonMeta = { ...SEASON_DEFS[id], dayInSeason };
  SEASON_META_CACHE[idx] = meta;
  return meta;
}

export function getSeasonForDay(day: number): SeasonMeta {
  const safeDay = Math.max(1, Math.floor(Number.isFinite(day) ? day : 1));
  const zeroBased = safeDay - 1;
  const seasonIdx = Math.floor(zeroBased / DAYS_PER_SEASON) % SEASON_ORDER.length;
  const id = SEASON_ORDER[seasonIdx];
  const dayInSeason = (zeroBased % DAYS_PER_SEASON) + 1;
  return getCachedSeasonMeta(id, dayInSeason);
}

export function getSeasonMeta(id: SeasonId, dayInSeason = 1): SeasonMeta {
  const safeDay = Number.isFinite(dayInSeason)
    ? Math.max(1, Math.min(DAYS_PER_SEASON, Math.floor(dayInSeason)))
    : 1;
  return getCachedSeasonMeta(id, safeDay);
}

/** Tint jarum cemara (pine_boughs) yang sama untuk cemara kosan, pasar, & danau. */
export function resolvePineNeedleTintHex(seasonId: SeasonId, isRain: boolean): number {
  if (seasonId === 'winter') return 0xb7d4cc;
  if (isRain) return 0xc2d8c2;
  return 0xffffff;
}

export function formatSeasonBadge(meta: SeasonMeta): string {
  return `${meta.icon} ${meta.shortLabel} · H${meta.dayInSeason}`;
}

export function pickWeatherForSeason(seasonId: SeasonId, roll: number): WeatherId {
  const r = Math.max(0, Math.min(0.999999, roll));
  switch (seasonId) {
    case 'spring':
      return r < 0.25 ? 'rain' : 'sunny';
    case 'summer':
      return r < 0.22 ? 'rain' : 'sunny';
    case 'autumn':
      return r < 0.45 ? 'rain' : 'sunny';
    case 'winter':
      return r < 0.72 ? 'snow' : 'sunny';
  }
}

// Legacy ids are stable save-cycle keys and GLB material identifiers. Display labels are tropical.
export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter';
export type WeatherId = 'sunny' | 'rain' | 'cloudy';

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
    label: 'Pancaroba ke Kemarau',
    shortLabel: 'Pancaroba Kering',
    icon: '🌱',
    foliageTintHex: 0xd5efb4,
    foliageRainTintHex: 0xb4cd99,
    foliageEmissiveHex: 0x000000,
    foliageEmissiveIntensity: 0,
    particleColorHex: 0xbdd88a,
    windSpeed: 1.05,
    windAmp: 0.011,
    applicantChanceBonus: 0.12,
    acSatisfactionBonus: 0,
    warungDemandBonus: 0,
  },
  summer: {
    id: 'summer',
    label: 'Musim Kemarau',
    shortLabel: 'Kemarau',
    icon: '☀️',
    foliageTintHex: 0xf2de9c,
    foliageRainTintHex: 0xd8cb91,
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
    label: 'Pancaroba ke Hujan',
    shortLabel: 'Pancaroba Basah',
    icon: '🍃',
    foliageTintHex: 0xd7ce92,
    foliageRainTintHex: 0xadb77e,
    foliageEmissiveHex: 0x000000,
    foliageEmissiveIntensity: 0,
    particleColorHex: 0xc29c52,
    windSpeed: 1.35,
    windAmp: 0.016,
    applicantChanceBonus: 0,
    acSatisfactionBonus: 0,
    warungDemandBonus: 0.15,
  },
  winter: {
    id: 'winter',
    label: 'Musim Hujan',
    shortLabel: 'Hujan',
    icon: '🌧️',
    foliageTintHex: 0xa8d899,
    foliageRainTintHex: 0x8fbb84,
    foliageEmissiveHex: 0x000000,
    foliageEmissiveIntensity: 0,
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
  if (seasonId === 'winter') return isRain ? 0x9ac091 : 0xb4d6a3;
  if (seasonId === 'summer') return isRain ? 0xd3cb99 : 0xf4dfaa;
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
      return r < 0.25 ? 'rain' : r < 0.40 ? 'cloudy' : 'sunny';
    case 'summer':
      return r < 0.12 ? 'rain' : r < 0.22 ? 'cloudy' : 'sunny';
    case 'autumn':
      return r < 0.45 ? 'rain' : r < 0.70 ? 'cloudy' : 'sunny';
    case 'winter':
      return r < 0.72 ? 'rain' : r < 0.90 ? 'cloudy' : 'sunny';
  }
}

/** Tint for existing grass textures in each tropical phase; wet weather darkens, never whitens. */
const GRASS_DRY: Readonly<Record<SeasonId, number>> = {
  spring: 0xe2f4bc, summer: 0xe8d07c, autumn: 0xd8ce92, winter: 0xb8dca2,
};
const GRASS_WET: Readonly<Record<SeasonId, number>> = {
  spring: 0xb5cc96, summer: 0xc6b77e, autumn: 0xabb37c, winter: 0x8db982,
};
function blendHex(from: number, to: number, amount: number): number {
  const mix = (shift: number) => Math.round(((from >> shift) & 255) * (1 - amount) + ((to >> shift) & 255) * amount);
  return (mix(16) << 16) | (mix(8) << 8) | mix(0);
}
export function getSeasonGrassTint(day: number, weather: WeatherId): number {
  const meta = getSeasonForDay(day);
  const colors = weather === 'rain' ? GRASS_WET : GRASS_DRY;
  const next = SEASON_ORDER[(SEASON_INDEX[meta.id] + 1) % SEASON_ORDER.length];
  const progression = Math.max(0, (meta.dayInSeason - 7) / 4);
  return blendHex(colors[meta.id], colors[next], progression);
}

/** Older saves stored snow; in the tropical calendar it represents a rainy day. */
export function normalizeWeather(value: unknown): WeatherId {
  return value === 'snow' ? 'rain' : value === 'rain' || value === 'cloudy' ? value : 'sunny';
}

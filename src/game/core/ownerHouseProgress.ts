// Progress rumah pribadi dipisahkan dari inventaris kamar sewa dan upgrade bisnis.
import type { GameState } from '../../types.ts';

export type OwnerHouseTier = 1 | 2 | 3 | 4;
export type OwnerHouseKey = 'house' | 'bed' | 'desk' | 'storage' | 'lounge';
export type OwnerHouseProgress = Record<OwnerHouseKey, OwnerHouseTier>;

export const OWNER_HOUSE_KEYS: readonly OwnerHouseKey[] = ['house', 'bed', 'desk', 'storage', 'lounge'];
export const OWNER_HOUSE_TIER_LABELS = ['Sederhana', 'Nyaman', 'Premium', 'Mewah'] as const;
export const OWNER_HOUSE_CATALOG = {
  house: { label: 'Perluasan rumah', names: ['Ruang utama', 'Ruang santai', 'Dapur cozy', 'Ruang makan & baca'], costs: [0, 2_500_000, 6_000_000, 12_000_000] },
  bed: { label: 'Kasur', names: ['Kasur kayu', 'Kasur nyaman', 'Kasur premium', 'Kasur butik'], costs: [0, 350_000, 850_000, 1_750_000] },
  desk: { label: 'Meja kerja', names: ['Meja catatan', 'Meja berlaci', 'Meja kerja premium', 'Meja eksekutif'], costs: [0, 300_000, 750_000, 1_500_000] },
  storage: { label: 'Lemari', names: ['Lemari kayu', 'Lemari panel', 'Lemari cermin premium', 'Lemari butik'], costs: [0, 250_000, 650_000, 1_350_000] },
  lounge: { label: 'Sofa & ruang santai', names: ['Bangku kayu', 'Sofa empuk', 'Sofa premium', 'Sofa butik'], costs: [0, 400_000, 950_000, 2_000_000] },
} as const;

export function isOwnerHouseKey(value: unknown): value is OwnerHouseKey {
  return OWNER_HOUSE_KEYS.some((key) => key === value);
}

export function ownerHouseTier(value: unknown): OwnerHouseTier {
  return value === 2 || value === 3 || value === 4 ? value : 1;
}

export function normalizeOwnerHouse(value: unknown): OwnerHouseProgress {
  if (typeof value !== 'object' || value === null) {
    return { house: 1, bed: 1, desk: 1, storage: 1, lounge: 1 };
  }
  const house = ownerHouseTier('house' in value ? value.house : undefined);
  return {
    house,
    bed: ownerHouseTier('bed' in value ? value.bed : undefined),
    desk: ownerHouseTier('desk' in value ? value.desk : undefined),
    storage: ownerHouseTier('storage' in value ? value.storage : undefined),
    lounge: house === 1 ? 1 : ownerHouseTier('lounge' in value ? value.lounge : undefined),
  };
}

export function sameOwnerHouse(a: OwnerHouseProgress, b: OwnerHouseProgress): boolean {
  return OWNER_HOUSE_KEYS.every((key) => a[key] === b[key]);
}

export type OwnerHouseQuote =
  | { ok: true; target: OwnerHouseTier; price: number; name: string }
  | { ok: false; reason: string };

export function quoteOwnerHouseUpgrade(progress: OwnerHouseProgress, key: OwnerHouseKey): OwnerHouseQuote {
  if (key === 'lounge' && progress.house === 1) return { ok: false, reason: 'Buka ruang santai dulu.' };
  const current = progress[key];
  if (current === 4) return { ok: false, reason: 'Sudah level maksimal.' };
  const target = ownerHouseTier(current + 1);
  const item = OWNER_HOUSE_CATALOG[key];
  return { ok: true, target, price: item.costs[target - 1], name: item.names[target - 1] };
}

// expectedTier mencegah klik berulang pada penawaran lama membeli level berikutnya.
export function buyOwnerHouseUpgrade(
  state: Pick<GameState, 'money' | 'ownerHouse'>,
  key: OwnerHouseKey,
  expectedTier: OwnerHouseTier
): OwnerHouseQuote {
  const progress = normalizeOwnerHouse(state.ownerHouse);
  const quote = quoteOwnerHouseUpgrade(progress, key);
  if (!quote.ok) return quote;
  if (quote.target !== expectedTier) return { ok: false, reason: 'Penawaran berubah. Pilih upgrade lagi.' };
  if (!Number.isFinite(state.money) || state.money < quote.price) return { ok: false, reason: 'Saldo belum cukup.' };
  state.money -= quote.price;
  state.ownerHouse = { ...progress, [key]: quote.target };
  return quote;
}

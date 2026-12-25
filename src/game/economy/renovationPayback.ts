// Estimasi balik modal renovasi & pembangunan (tiket 61e5f449).
// Semua angka dihitung dari kenaikan sewa AKTUAL pada state saat ini (bukan tebakan statis),
// dengan asumsi semua kamar terisi penuh (okupansi 100%).

import type { FurnitureType, GameState, GlobalUpgradeType, KosThemeId, WallPaintId } from '../../types.ts';
import {
  FURNITURE_CATALOG,
  formatRp,
  GLOBAL_UPGRADES,
  KOS_THEME_CATALOG,
  WALL_PAINT_CATALOG,
} from '../../data/data.ts';
import { BILLING_CYCLE_DAYS } from '../../data/economyConfig.ts';
import { createEmptyFurniture } from '../core/furniture.ts';
import { computeRoomEffectiveRentForState } from './rentUpgrade.ts';

export const FULL_OCCUPANCY_NOTE = 'Asumsi semua kamar terisi penuh; kamar kosong belum menghasilkan.';

export interface PaybackEstimate {
  cost: number;
  /** Kenaikan sewa ekuivalen 10 hari (Rp); 0 bila tidak menaikkan sewa langsung. */
  rentIncrease10Day: number;
  /** Jumlah siklus 10 hari sampai balik modal (null bila tidak menaikkan sewa). */
  cycles: number | null;
  /** Jumlah hari sampai balik modal (null bila tidak menaikkan sewa). */
  days: number | null;
  note: string;
}

/** Hitung siklus & hari balik modal dari biaya dan kenaikan sewa ekuivalen 10 hari. */
export function estimatePaybackFromRent(cost: number, rentIncrease10Day: number): PaybackEstimate {
  const safeCost = Math.max(0, Math.round(Number.isFinite(cost) ? cost : 0));
  const inc = Math.max(0, Math.round(Number.isFinite(rentIncrease10Day) ? rentIncrease10Day : 0));
  if (safeCost <= 0) {
    return {
      cost: 0,
      rentIncrease10Day: inc,
      cycles: 0,
      days: 0,
      note: 'Gratis (Mode Tes) — langsung balik modal.',
    };
  }
  if (inc <= 0) {
    return {
      cost: safeCost,
      rentIncrease10Day: 0,
      cycles: null,
      days: null,
      note: 'Tidak menaikkan sewa langsung.',
    };
  }
  const cycles = Math.ceil(safeCost / inc);
  return {
    cost: safeCost,
    rentIncrease10Day: inc,
    cycles,
    days: cycles * BILLING_CYCLE_DAYS,
    note: FULL_OCCUPANCY_NOTE,
  };
}

/** Baris ringkas estimasi balik modal untuk kartu toko / renovasi. */
export function formatPaybackCompact(est: PaybackEstimate): string {
  if (est.cycles === null || est.days === null) return '↩ Sewa langsung: —';
  if (est.cycles === 0) return '↩ Gratis · langsung balik modal';
  return `↩ +${formatRp(est.rentIncrease10Day)}/10 hr · balik modal ±${est.cycles} siklus (${est.days} hr)`;
}

/** Versi sangat ringkas untuk chip kecil (cat dinding). */
export function formatPaybackShort(est: PaybackEstimate): string {
  if (est.cycles === null || est.days === null) return 'Sewa langsung: —';
  if (est.cycles === 0) return 'Gratis · langsung balik modal';
  return `↩ ±${est.cycles} siklus (${est.days} hr)`;
}

/** Estimasi balik modal beli furnitur untuk satu kamar terpilih. */
export function estimateFurniturePayback(
  st: GameState,
  room: Pick<GameState['rooms'][number], 'id' | 'block' | 'furniture' | 'wallPaint' | 'customRentDelta'>,
  furnitureId: FurnitureType,
  /** Biaya aktual yang dibayar (mis. harga Toko Online +15% ongkir); default harga katalog. */
  costOverride?: number
): PaybackEstimate {
  const spec = FURNITURE_CATALOG.find((f) => f.id === furnitureId);
  const baseCost = spec?.price ?? 0;
  const paidCost =
    typeof costOverride === 'number' && Number.isFinite(costOverride) ? costOverride : baseCost;
  const cost = st.testMode ? 0 : paidCost;
  if (!spec || room.furniture[furnitureId]) return estimatePaybackFromRent(cost, 0);
  const before = computeRoomEffectiveRentForState(st, room);
  const after = computeRoomEffectiveRentForState(st, {
    ...room,
    furniture: { ...room.furniture, [furnitureId]: true },
  });
  return estimatePaybackFromRent(cost, after - before);
}

/** Estimasi balik modal cat dinding untuk satu kamar terpilih. */
export function estimatePaintPayback(
  st: GameState,
  room: Pick<GameState['rooms'][number], 'id' | 'block' | 'furniture' | 'wallPaint' | 'customRentDelta'>,
  paintId: WallPaintId
): PaybackEstimate {
  const paint = WALL_PAINT_CATALOG.find((p) => p.id === paintId);
  const cost = st.testMode ? 0 : (paint?.price ?? 0);
  if (!paint || room.wallPaint === paintId) return estimatePaybackFromRent(cost, 0);
  const before = computeRoomEffectiveRentForState(st, room);
  const after = computeRoomEffectiveRentForState(st, { ...room, wallPaint: paintId });
  return estimatePaybackFromRent(cost, after - before);
}

/** Kamar baru yang dibuka oleh upgrade pembangunan (masing-masing butuh Kasur dasar). */
export const EXPANSION_ROOMS: Partial<
  Record<GlobalUpgradeType, { ids: readonly number[]; block: 'A' | 'B' }>
> = {
  lantai_2: { ids: [201, 202, 203], block: 'A' },
  lahan_baru: { ids: [301, 302, 303], block: 'B' },
  blok_b_lantai_2: { ids: [401, 402, 403], block: 'B' },
};

/**
 * Estimasi balik modal upgrade global / pembangunan.
 * - Pembangunan kamar baru: dihitung dari total sewa kamar baru (kasur dasar) saat penuh.
 * - Fasad Mewah: dihitung dari kenaikan sewa aktual semua kamar saat ini (+25%).
 * - Upgrade lain yang tidak mengubah sewa: `cycles: null` (manfaat non-sewa).
 */
export function estimateGlobalUpgradePayback(st: GameState, uid: GlobalUpgradeType): PaybackEstimate {
  const upg = GLOBAL_UPGRADES.find((u) => u.id === uid);
  const cost = st.testMode ? 0 : (upg?.price ?? 0);
  if (!upg || st.upgrades[uid]) return estimatePaybackFromRent(cost, 0);

  const expansion = EXPANSION_ROOMS[uid];
  if (expansion) {
    const furniture = createEmptyFurniture(true);
    let inc = 0;
    for (const id of expansion.ids) {
      inc += computeRoomEffectiveRentForState(st, {
        id,
        block: expansion.block,
        furniture,
        wallPaint: 'krem',
      });
    }
    return estimatePaybackFromRent(cost, inc);
  }

  if (uid === 'fasad_mewah') {
    const stWith = {
      upgrades: { ...st.upgrades, fasad_mewah: true },
      kosTheme: st.kosTheme,
      rating: st.rating,
      risk: st.risk,
      accreditation: st.accreditation,
    };
    let inc = 0;
    for (const room of st.rooms) {
      inc += computeRoomEffectiveRentForState(stWith, room) - computeRoomEffectiveRentForState(st, room);
    }
    return estimatePaybackFromRent(cost, inc);
  }

  return estimatePaybackFromRent(cost, 0);
}

/** Estimasi balik modal ganti tema kos (berdasarkan kenaikan sewa aktual semua kamar). */
export function estimateThemePayback(st: GameState, themeId: KosThemeId): PaybackEstimate {
  const theme = KOS_THEME_CATALOG.find((t) => t.id === themeId);
  const owned = themeId === 'klasik' || Boolean(st.unlockedThemes?.includes(themeId));
  const cost = st.testMode || owned ? 0 : (theme?.price ?? 0);
  if (!theme || st.kosTheme === themeId) return estimatePaybackFromRent(cost, 0);

  const before = st.rooms.reduce((sum, room) => sum + computeRoomEffectiveRentForState(st, room), 0);
  const stWith = {
    upgrades: st.upgrades,
    kosTheme: themeId,
    rating: st.rating,
    risk: st.risk,
    accreditation: st.accreditation,
  };
  const after = st.rooms.reduce((sum, room) => sum + computeRoomEffectiveRentForState(stWith, room), 0);
  return estimatePaybackFromRent(cost, after - before);
}

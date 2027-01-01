// D-34: Perbandingan kondisi sebelum & sesudah upgrade / pembelian.
// Murni: semua angka dihitung dari state saat ini (sewa efektif, rating, tagihan
// utilitas, kapasitas antrean) — bukan tebakan statis dari deskripsi katalog.

import type { FurnitureType, GameState, GlobalUpgradeType, RoomState, WallPaintId } from '../../types.ts';
import {
  FURNITURE_CATALOG,
  formatRp,
  GLOBAL_UPGRADES,
  WALL_PAINT_CATALOG,
} from '../../data/data.ts';
import { createEmptyFurniture } from '../core/furniture.ts';
import { computeRoomEffectiveRentForState } from './rentUpgrade.ts';
import {
  computeDailyUtilityBill,
  WATER_FILTER_BATHROOM_WEAR_SCALE,
} from './greenUtilities.ts';
import { getLaundryQueueCapacity } from './laundryAudit.ts';
import { laundryPricePerItem } from './laundryService.ts';
import { EXPANSION_ROOMS } from './renovationPayback.ts';

/** Rating maksimum kos di permainan. */
const MAX_RATING = 5;

export interface UpgradeCompareRow {
  label: string;
  before: string;
  after: string;
  /** True bila nilai sesudah lebih menguntungkan pemain. */
  better: boolean;
}

export interface UpgradeComparison {
  id: string;
  rows: UpgradeCompareRow[];
  /** Baris ringkas satu baris untuk kartu (kosong bila tidak ada yang bisa dibandingkan). */
  line: string;
}

type RentContext = Pick<GameState, 'upgrades' | 'kosTheme' | 'rating' | 'risk'> &
  Partial<Pick<GameState, 'accreditation'>>;

type ComparableRoom = Pick<RoomState, 'id' | 'block' | 'furniture' | 'wallPaint' | 'customRentDelta'>;

function formatStar(value: number): string {
  return `${Math.max(0, Math.min(MAX_RATING, value)).toFixed(2)}★`;
}

function totalRentFor(st: RentContext, rooms: readonly ComparableRoom[]): number {
  let total = 0;
  for (let i = 0; i < rooms.length; i++) {
    total += computeRoomEffectiveRentForState(st, rooms[i]);
  }
  return total;
}

function buildLine(rows: readonly UpgradeCompareRow[]): string {
  if (rows.length === 0) return '';
  return `📊 Sebelum → Sesudah: ${rows.map((r) => `${r.label} ${r.before} → ${r.after}`).join(' · ')}`;
}

function makeComparison(id: string, rows: UpgradeCompareRow[]): UpgradeComparison {
  return { id, rows, line: buildLine(rows) };
}

/**
 * Bandingkan kondisi kos sebelum & sesudah upgrade global dibeli:
 * jumlah kamar, total sewa 10 hari (aktual), rating, serta manfaat khusus
 * (hemat listrik/air, tarif & antrean laundry).
 */
export function compareGlobalUpgrade(st: GameState, uid: GlobalUpgradeType): UpgradeComparison {
  const upg = GLOBAL_UPGRADES.find((u) => u.id === uid);
  if (!upg) return makeComparison(`upg:${uid}`, []);
  if (st.upgrades?.[uid]) return makeComparison(`upg:${uid}`, []);

  const rows: UpgradeCompareRow[] = [];
  const upgradesAfter: Record<GlobalUpgradeType, boolean> = { ...st.upgrades };
  upgradesAfter[uid] = true;
  const stWith: GameState = { ...st, upgrades: upgradesAfter };

  const beforeRent = totalRentFor(st, st.rooms);
  let afterRent = totalRentFor(stWith, st.rooms);

  const expansion = EXPANSION_ROOMS[uid];
  if (expansion) {
    const furniture = createEmptyFurniture(true);
    for (const id of expansion.ids) {
      afterRent += computeRoomEffectiveRentForState(stWith, {
        id,
        block: expansion.block,
        furniture,
        wallPaint: 'krem',
      });
    }
    rows.push({
      label: 'Kamar',
      before: String(st.rooms.length),
      after: String(st.rooms.length + expansion.ids.length),
      better: true,
    });
  }

  if (afterRent !== beforeRent) {
    rows.push({
      label: 'Sewa 10 hari',
      before: formatRp(beforeRent),
      after: formatRp(afterRent),
      better: afterRent > beforeRent,
    });
  }

  if (upg.ratingBonus > 0) {
    rows.push({
      label: 'Rating',
      before: formatStar(st.rating),
      after: formatStar(st.rating + upg.ratingBonus),
      better: true,
    });
  }

  if (uid === 'panel_surya') {
    const beforeBill = computeDailyUtilityBill(st);
    const afterBill = computeDailyUtilityBill(stWith);
    if (beforeBill.rawElectricity > 0) {
      rows.push({
        label: 'Listrik harian',
        before: formatRp(beforeBill.electricity),
        after: formatRp(afterBill.electricity),
        better: afterBill.electricity < beforeBill.electricity,
      });
    }
  }

  if (uid === 'filter_tandon') {
    const beforeBill = computeDailyUtilityBill(st);
    const afterBill = computeDailyUtilityBill(stWith);
    if (beforeBill.rawWater > 0) {
      rows.push({
        label: 'Air harian',
        before: formatRp(beforeBill.water),
        after: formatRp(afterBill.water),
        better: afterBill.water < beforeBill.water,
      });
    }
    rows.push({
      label: 'Keausan kamar mandi',
      before: '100%',
      after: `${Math.round(WATER_FILTER_BATHROOM_WEAR_SCALE * 100)}%`,
      better: true,
    });
  }

  if (uid === 'laundry_mewah') {
    rows.push({ label: 'Layanan', before: 'Reguler', after: 'Reguler + Kilat', better: true });
    rows.push({
      label: 'Tarif laundry/pcs',
      before: formatRp(laundryPricePerItem(false)),
      after: formatRp(laundryPricePerItem(true)),
      better: true,
    });
    rows.push({
      label: 'Antrean laundry',
      before: String(getLaundryQueueCapacity(st)),
      after: String(getLaundryQueueCapacity(stWith)),
      better: getLaundryQueueCapacity(stWith) > getLaundryQueueCapacity(st),
    });
  }

  return makeComparison(`upg:${uid}`, rows);
}

/** Bandingkan sewa kamar & rating sebelum vs sesudah satu furnitur dipasang di kamar. */
export function compareFurnitureUpgrade(
  st: GameState,
  room: Pick<RoomState, 'id' | 'block' | 'furniture' | 'wallPaint' | 'customRentDelta'>,
  furnitureId: FurnitureType
): UpgradeComparison {
  const spec = FURNITURE_CATALOG.find((f) => f.id === furnitureId);
  if (!spec || room.furniture[furnitureId]) return makeComparison(`furn:${furnitureId}`, []);

  const beforeRent = computeRoomEffectiveRentForState(st, room);
  const furnitureAfter: Record<FurnitureType, boolean> = { ...room.furniture };
  furnitureAfter[furnitureId] = true;
  const afterRent = computeRoomEffectiveRentForState(st, { ...room, furniture: furnitureAfter });
  const rows: UpgradeCompareRow[] = [
    {
      label: 'Sewa',
      before: formatRp(beforeRent),
      after: formatRp(afterRent),
      better: afterRent > beforeRent,
    },
  ];
  if (spec.ratingBonus > 0) {
    rows.push({
      label: 'Rating',
      before: formatStar(st.rating),
      after: formatStar(st.rating + spec.ratingBonus),
      better: true,
    });
  }
  return makeComparison(`furn:${furnitureId}`, rows);
}

/** Bandingkan sewa kamar sebelum vs sesudah cat dinding dipilih. */
export function comparePaintUpgrade(
  st: GameState,
  room: Pick<RoomState, 'id' | 'block' | 'furniture' | 'wallPaint' | 'customRentDelta'>,
  paintId: WallPaintId
): UpgradeComparison {
  const paint = WALL_PAINT_CATALOG.find((p) => p.id === paintId);
  if (!paint || room.wallPaint === paintId) return makeComparison(`paint:${paintId}`, []);

  const beforeRent = computeRoomEffectiveRentForState(st, room);
  const afterRent = computeRoomEffectiveRentForState(st, { ...room, wallPaint: paintId });
  const rows: UpgradeCompareRow[] = [
    {
      label: 'Sewa',
      before: formatRp(beforeRent),
      after: formatRp(afterRent),
      better: afterRent > beforeRent,
    },
  ];
  return makeComparison(`paint:${paintId}`, rows);
}

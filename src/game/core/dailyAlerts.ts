// Peringatan harian yang dihitung dari state (murni, tanpa DOM):
// - tagihan jatuh tempo besok & proyeksi saldo tidak cukup (UX-89, UX-90)
// - furnitur hampir rusak di bawah 40% (UX-91)
// - penghuni yang dipenuhi syarat akan keluar (UX-92)

import type { GameState, RoomState } from '../../types.ts';
import { FURNITURE_CATALOG } from '../../data/data.ts';
import { formatRp } from '../../data/data.ts';
import { ECONOMY_CONFIG } from '../../data/economyConfig.ts';

/** Ambang kondisi furnitur "hampir rusak" (belum rusak, tapi perlu servis). */
export const FURNITURE_NEAR_BROKEN_CONDITION = 40;
/** Sisa hari minimum sebelum batas nunggak 15 hari untuk peringatan keluar. */
export const LEAVING_WARNING_DAYS = 3;

export interface DueSoonSummary {
  count: number;
  total: number;
  text: string;
}

/** Tagihan sewa yang jatuh tempo hari ini/besok (belum termasuk yang sudah nunggak). */
export function summarizeDueSoonBills(state: GameState): DueSoonSummary | null {
  let count = 0;
  let total = 0;
  for (const r of state.rooms) {
    const t = r.tenant;
    if (!t || t.rentStatus === 'late') continue;
    const due = t.nextBillDay;
    if (typeof due !== 'number') continue;
    const delta = due - state.day;
    if (delta < 0 || delta > 1) continue;
    count++;
    total += t.agreedRent ?? 0;
  }
  if (count === 0) return null;
  return {
    count,
    total,
    text: `${count} tagihan jatuh tempo ${'besok'} (${formatRp(total)})`,
  };
}

export interface CashflowWarning {
  dueTotal: number;
  projectedMoney: number;
  shortfall: number;
  text: string;
}

/**
 * Proyeksi saldo setelah tagihan jatuh tempo (hari ini/besok) dibayar:
 * kalau berakhir minus, pemain diberi peringatan lebih awal.
 */
export function predictCashShortfall(state: GameState): CashflowWarning | null {
  const due = summarizeDueSoonBills(state);
  if (!due) return null;
  // Kalau ada yang menunggak, uangnya belum masuk — abaikan dari proyeksi pemasukan.
  const projected = state.money - due.total;
  if (projected >= 0) return null;
  const shortfall = -projected;
  return {
    dueTotal: due.total,
    projectedMoney: projected,
    shortfall,
    text: `Saldo diprediksi tidak cukup: ${due.count} tagihan ${formatRp(due.total)} → kurang ${formatRp(shortfall)}. Tagih cepat atau ambil pinjaman.`,
  };
}

export interface NearBrokenFurniture {
  roomIndex: number;
  roomId: number;
  furnitureId: string;
  name: string;
  condition: number;
}

/** Daftar furnitur yang kondisinya di bawah 40% (belum rusak). */
export function findNearBrokenFurniture(state: GameState): NearBrokenFurniture[] {
  const out: NearBrokenFurniture[] = [];
  for (let i = 0; i < state.rooms.length; i++) {
    const r = state.rooms[i];
    const cond = r.furnitureCondition;
    if (!cond) continue;
    for (const fId of Object.keys(cond) as (keyof typeof cond)[]) {
      if (!r.furniture[fId]) continue;
      const value = cond[fId] ?? 100;
      if (value >= FURNITURE_NEAR_BROKEN_CONDITION) continue;
      const spec = FURNITURE_CATALOG.find((f) => f.id === fId);
      out.push({
        roomIndex: i,
        roomId: r.id,
        furnitureId: String(fId),
        name: spec?.name ?? String(fId),
        condition: Math.round(value),
      });
    }
  }
  return out;
}

export interface LeavingForecast {
  roomIndex: number;
  roomId: number;
  tenantName: string;
  reason: string;
  text: string;
}

/** Penghuni yang hampir pasti keluar: nunggak mendekati batas atau janji bayar hari ini. */
export function forecastLeavingTenants(state: GameState): LeavingForecast[] {
  const out: LeavingForecast[] = [];
  const fleeAfter = ECONOMY_CONFIG.rentAndArrears.fleeAfterLateDays;
  for (let i = 0; i < state.rooms.length; i++) {
    const r: RoomState = state.rooms[i];
    const t = r.tenant;
    if (!t) continue;
    if (t.rentStatus === 'late') {
      const dueDay = t.nextBillDay ?? state.day;
      const lateDays = Math.max(0, state.day - dueDay);
      const left = Math.max(0, fleeAfter - lateDays);
      if (left <= LEAVING_WARNING_DAYS) {
        out.push({
          roomIndex: i,
          roomId: r.id,
          tenantName: t.name,
          reason: 'nunggak',
          text: `${t.name} (K.${r.id}) nunggak ${lateDays}/${fleeAfter} hari — tinggal ${left} hari lagi sebelum dipersilakan keluar.`,
        });
        continue;
      }
    }
    if (typeof t.politePayDay === 'number' && t.politePayDay === state.day) {
      out.push({
        roomIndex: i,
        roomId: r.id,
        tenantName: t.name,
        reason: 'janji_bayar',
        text: `${t.name} (K.${r.id}) janji bayar hari ini — kalau tidak ditepati, besok dia dipersilakan keluar.`,
      });
      continue;
    }
    if (t.moveOutOnCycleEnd && typeof t.nextBillDay === 'number' && t.nextBillDay - state.day <= LEAVING_WARNING_DAYS) {
      out.push({
        roomIndex: i,
        roomId: r.id,
        tenantName: t.name,
        reason: 'pamit',
        text: `${t.name} (K.${r.id}) akan pamit pindah dalam ${Math.max(0, t.nextBillDay - state.day)} hari — siapkan penghuni baru.`,
      });
    }
  }
  return out;
}

// D-36: Aksi cepat untuk aktivitas yang sering dilakukan (kurangi jumlah klik).
// Murni: hanya menghitung aksi yang relevan dari state — eksekusinya lewat callback HP.

import type { GameState } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import { computeBulkRoomMaintenanceSummary } from '../economy/roomRent.ts';
import { supplyPackCost } from '../economy/supplyService.ts';

export type QuickActionId = 'sweep' | 'water' | 'coffee' | 'chase_rent' | 'bulk_maintain' | 'buy_supplies';

export interface QuickAction {
  id: QuickActionId;
  icon: string;
  label: string;
  hint: string;
  count?: number;
  cost?: number;
  disabled?: boolean;
}

/** Ambang stok deterjen laundry menipis (sama dengan kartu Usaha Saya). */
export const QUICK_LAUNDRY_LOW_SUPPLIES = 8;
/** Batas atas tombol aksi cepat yang ditampilkan sekaligus di Beranda HP. */
export const MAX_QUICK_ACTIONS = 6;

/**
 * Indeks kamar yang eligible menerima pengingat/tagihan sewa saat ini.
 * Satu sumber logika untuk tombol "Tagih Semua" di Tagihan & Aksi Cepat.
 */
export function getEligibleRentReminderIndices(st: GameState): number[] {
  const result: number[] = [];
  st.rooms.forEach((r, idx) => {
    const t = r.tenant;
    if (!t) return;
    const billDay = t.nextBillDay ?? st.day;
    const remain = Math.max(0, billDay - st.day);
    const reminderSent = t.rentStatus === 'paid' && t.lastScheduleReminderBillDay === billDay;
    const reminderTooEarly = t.rentStatus === 'paid' && remain > 2;
    if (!reminderSent && !reminderTooEarly) {
      result.push(idx);
    }
  });
  return result;
}

interface ChoresToday {
  sweptMorning: boolean;
  wateredAfternoon: boolean;
  coffeeSoldCount: number;
}

function choresForToday(state: GameState): ChoresToday {
  const c = state.dailyChores;
  if (!c || c.day !== state.day) {
    return { sweptMorning: false, wateredAfternoon: false, coffeeSoldCount: 0 };
  }
  return {
    sweptMorning: Boolean(c.sweptMorning),
    wateredAfternoon: Boolean(c.wateredAfternoon),
    coffeeSoldCount: c.coffeeSoldCount ?? 0,
  };
}

/** Susun tombol aksi cepat yang benar-benar bisa dipakai sekarang (tanpa navigasi menu). */
export function getQuickActions(state: GameState): QuickAction[] {
  const out: QuickAction[] = [];
  const chores = choresForToday(state);

  if (!chores.sweptMorning && state.timeOfDay < 14) {
    out.push({
      id: 'sweep',
      icon: '🧹',
      label: 'Sapu',
      hint: 'Sapu halaman pagi — langsung jalan ke halaman',
    });
  }
  if (!chores.wateredAfternoon && state.timeOfDay >= 14) {
    out.push({
      id: 'water',
      icon: '💧',
      label: 'Siram',
      hint: 'Siram tanaman sore — langsung jalan ke halaman',
    });
  }
  if (chores.coffeeSoldCount === 0 && state.rooms.some((r) => Boolean(r.tenant))) {
    out.push({
      id: 'coffee',
      icon: '☕',
      label: 'Kopi',
      hint: 'Traktir kopi hangat ke penghuni',
    });
  }

  const remindIndices = getEligibleRentReminderIndices(state);
  if (remindIndices.length > 0) {
    out.push({
      id: 'chase_rent',
      icon: '💰',
      label: `Tagih (${remindIndices.length})`,
      hint: `Kirim pengingat WA ke ${remindIndices.length} penghuni`,
      count: remindIndices.length,
    });
  }

  const bulk = computeBulkRoomMaintenanceSummary(state);
  if (bulk.totalItems > 0) {
    out.push({
      id: 'bulk_maintain',
      icon: '🔧',
      label: `Servis (${bulk.totalItems})`,
      hint: `Servis ${bulk.totalItems} item aus/lampu mati · −${formatRp(bulk.totalCost)}`,
      count: bulk.totalItems,
      cost: bulk.totalCost,
      disabled: !state.testMode && state.money < bulk.totalCost,
    });
  }

  const hasLaundry = state.sideBusiness === 'laundry';
  const stock = state.risk?.laundrySupplies ?? 0;
  if (hasLaundry && stock < QUICK_LAUNDRY_LOW_SUPPLIES) {
    const cost = state.testMode ? 0 : supplyPackCost('laundry', Boolean(state.story?.ucokCourierActive));
    out.push({
      id: 'buy_supplies',
      icon: '🧴',
      label: 'Deterjen',
      hint: `Stok deterjen tinggal ${stock} pcs · −${formatRp(cost)}`,
      cost,
      disabled: !state.testMode && state.money < cost,
    });
  }

  return out.slice(0, MAX_QUICK_ACTIONS);
}

// Pesan WA otomatis saat staf kos pulang kerja (Mbak Rini jam 18.00, Kang Ujang jam 23.00).
// Pure (tanpa DOM/Three.js) supaya aturan jam pulang & teksnya bisa diuji tanpa main.

import type { GameState } from '../../types.ts';
import { LAUNDRY_CLOSE_HOUR, LAUNDRY_OPEN_HOUR } from '../../data/data.ts';
import { KOS_GUARD_HOME_HOUR, KOS_GUARD_START_HOUR } from './businessHours.ts';
import { isStaffOnStrike } from './staffSalary.ts';

export interface StaffHomeWaMessage {
  name: string;
  role: string;
  text: string;
}

function pad2(hour: number): string {
  return String(Math.floor(hour)).padStart(2, '0');
}

function crossedHour(prevHour: number, curHour: number, hour: number): boolean {
  return curHour !== prevHour && prevHour < hour && curHour >= hour;
}

/**
 * Daftar pesan WA "staf pulang" saat jam berganti:
 * - Mbak Rini (staf Laundry) pulang jam 18.00.
 * - Kang Ujang (penjaga kos) pulang jam 23.00 setelah selesai jaga gerbang.
 */
export function staffGoingHomeWaMessages(state: GameState, prevHour: number, curHour: number): StaffHomeWaMessage[] {
  const messages: StaffHomeWaMessage[] = [];
  if (
    crossedHour(prevHour, curHour, LAUNDRY_CLOSE_HOUR) &&
    state.sideBusiness === 'laundry' &&
    state.laundryStaffHired &&
    !isStaffOnStrike(state, 'rini', state.day)
  ) {
    messages.push({
      name: 'Mbak Rini',
      role: 'Staf Penjaga Laundry',
      text: `Juragan, sudah jam ${pad2(LAUNDRY_CLOSE_HOUR)}.00. Mbak Rini pamit pulang ya. ${state.laundry?.acceptingOrders ? 'Laundry masih buka, tolong lanjut jaga atau balik papannya.' : 'Laundry sudah tutup.'} Besok masuk lagi jam ${pad2(LAUNDRY_OPEN_HOUR)}.00. 🙏`,
    });
  }
  if (
    crossedHour(prevHour, curHour, KOS_GUARD_HOME_HOUR) &&
    state.staffHired &&
    !isStaffOnStrike(state, 'ujang', state.day)
  ) {
    messages.push({
      name: 'Kang Ujang',
      role: 'Penjaga & Kebersihan Kos',
      text: `Juragan, jaga gerbang malam sudah selesai & halaman sudah saya cek aman. Kang Ujang pamit pulang dulu ya, besok pagi masuk lagi jam ${pad2(KOS_GUARD_START_HOUR)}.00. 🙏`,
    });
  }
  return messages;
}

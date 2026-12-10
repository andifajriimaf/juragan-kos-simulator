// Keputusan harian sewa & tunggakan per penghuni — dulu rantai if/else panjang di
// `main.ts` sehingga tidak bisa dites. Murni: tanpa DOM/THREE, semua masukan parameter.
// Efeknya (potong deposit, WA, event, uang) tetap dijalankan main.ts.

import { ECONOMY_CONFIG, shouldTenantFlee } from '../../data/economyConfig.ts';

export const LATE_EVICTION_DAYS = ECONOMY_CONFIG.rentAndArrears.fleeAfterLateDays;

export type RentDayActionKind =
  | 'none'
  | 'pay_promise'
  | 'evict_promise_broken'
  | 'flee'
  | 'keep_late'
  | 'start_late'
  | 'start_due';

export interface RentDayInput {
  day: number;
  rentStatus: 'paid' | 'due' | 'late';
  missedPayments?: number;
  politePayDay?: number;
  politeEvictOnMiss?: boolean;
  nextBillDay?: number;
  /** Hasil undian keterlambatan; dipakai hanya saat tagihan baru jatuh tempo hari ini. */
  isLateRoll: boolean;
}

export interface RentDayDecision {
  kind: RentDayActionKind;
  /** Hitungan nunggak setelah hari ini (dipakai saat nunggak / kabur / mulai nunggak). */
  missedPayments: number;
}

/**
 * Satu hari untuk satu penghuni, urutannya sama dengan perilaku lama:
 * janji tempo → nunggak (kabur di batas hari) → tagihan baru jatuh tempo.
 */
export function decideRentDay(input: RentDayInput): RentDayDecision {
  const missed = Math.max(0, Math.trunc(input.missedPayments ?? 0));

  if (input.rentStatus === 'late') {
    const promiseDue =
      typeof input.politePayDay === 'number' && input.day >= input.politePayDay;
    if (promiseDue) {
      return input.politeEvictOnMiss
        ? { kind: 'evict_promise_broken', missedPayments: missed }
        : { kind: 'pay_promise', missedPayments: 0 };
    }
    const nextMissed = missed + 1;
    return shouldTenantFlee(nextMissed)
      ? { kind: 'flee', missedPayments: nextMissed }
      : { kind: 'keep_late', missedPayments: nextMissed };
  }

  if (typeof input.nextBillDay === 'number' && input.day >= input.nextBillDay) {
    return input.isLateRoll
      ? { kind: 'start_late', missedPayments: 1 }
      : { kind: 'start_due', missedPayments: 0 };
  }

  return { kind: 'none', missedPayments: missed };
}

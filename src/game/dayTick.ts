// Logika rollover harian yang murni: tagihan tanggal 1, gaji staf, bunga pinjaman,
// dan bonus streak kos ramah. Dipisah dari main.ts supaya bisa diuji tanpa DOM/THREE.

import { computeMonthlyBills, loanMonthlyInterest, type MonthlyBillBreakdown } from '../economyConfig.ts';

/** Tanggal 1 tiap bulan in-game (hari ke-2 dst), saat tagihan & gaji dipotong. */
export function isMonthlyBillDay(day: number): boolean {
  if (day <= 1) return false;
  return ((day - 1) % 30) + 1 === 1;
}

export interface MonthlySettlementInput {
  day: number;
  /** Saldo sebelum potongan. */
  money: number;
  occupiedRooms: number;
  acRooms: number;
  fanOrTvRooms: number;
  /** Total gaji staf bulan ini (0 kalau tidak ada staf). */
  staffDue: number;
  loanBalance: number;
  loanRate: number;
  /** Pengali tagihan dari preset kesulitan (default 1). */
  billMultiplier?: number;
}

export interface MonthlySettlementResult {
  /** False saat bukan tanggal 1 atau Mode Tes aktif. */
  applied: boolean;
  money: number;
  bills: MonthlyBillBreakdown | null;
  staffDue: number;
  staffPaid: boolean;
  /** Saldo tidak cukup membayar gaji → staf mogok. */
  staffStrike: boolean;
  interest: number;
  loanBalance: number;
}

const EMPTY: MonthlySettlementResult = {
  applied: false,
  money: 0,
  bills: null,
  staffDue: 0,
  staffPaid: false,
  staffStrike: false,
  interest: 0,
  loanBalance: 0,
};

/**
 * Hitung & terapkan potongan bulanan berurutan: tagihan (selalu dipotong, boleh
 * sampai minus), gaji staf (hanya kalau saldo cukup, kalau tidak staf mogok),
 * lalu bunga pinjaman.
 */
export function settleMonthlyCharges(input: MonthlySettlementInput): MonthlySettlementResult {
  if (!isMonthlyBillDay(input.day)) {
    return { ...EMPTY, money: input.money, loanBalance: input.loanBalance, staffDue: input.staffDue };
  }

  const raw = computeMonthlyBills({
    day: input.day,
    occupiedRooms: input.occupiedRooms,
    acRooms: input.acRooms,
    fanOrTvRooms: input.fanOrTvRooms,
  });
  const mult = input.billMultiplier ?? 1;
  const bills: MonthlyBillBreakdown = {
    electricity: Math.round(raw.electricity * mult),
    water: Math.round(raw.water * mult),
    rt: Math.round(raw.rt * mult),
    pbb: Math.round(raw.pbb * mult),
    total: 0,
  };
  bills.total = bills.electricity + bills.water + bills.rt + bills.pbb;

  let money = input.money - bills.total;

  const staffPaid = input.staffDue > 0 && money >= input.staffDue;
  const staffStrike = input.staffDue > 0 && !staffPaid;
  if (staffPaid) money -= input.staffDue;

  let loanBalance = input.loanBalance;
  let interest = 0;
  if (loanBalance > 0) {
    const applied = loanMonthlyInterest(loanBalance, input.loanRate);
    interest = applied.interest;
    loanBalance = applied.newBalance;
  }

  return {
    applied: true,
    money,
    bills,
    staffDue: input.staffDue,
    staffPaid,
    staffStrike,
    interest,
    loanBalance,
  };
}

/** Penghuni yang dianggap "bahagia" hari ini: kepuasan >= 75% dan tidak ada keluhan terbuka. */
export interface HappyStreakTenant {
  satisfaction?: number;
  complaint?: { resolved: boolean } | null;
}

export function areAllTenantsHappy(tenants: readonly HappyStreakTenant[]): boolean {
  if (tenants.length === 0) return false;
  return tenants.every((t) => (t.satisfaction ?? 80) >= 75 && (!t.complaint || t.complaint.resolved));
}

/** Streak bertambah saat semua bahagia, dan direset begitu ada yang tidak. */
export function nextHappyStreak(current: number, allHappy: boolean): number {
  return allHappy ? current + 1 : 0;
}

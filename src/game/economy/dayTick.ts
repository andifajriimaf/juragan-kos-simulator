// Logika rollover harian yang murni: tagihan tiap siklus 10 hari, gaji staf, bunga pinjaman,
// dan bonus streak kos ramah. Dipisah dari main.ts supaya bisa diuji tanpa DOM/THREE.

import { BILLING_CYCLE_DAYS, computeBillingCycleBills, computeMinInstallment, loanMonthlyInterest, type MonthlyBillBreakdown } from '../../data/economyConfig.ts';

/** Pengali biaya kos sesuai tingkat kesulitan dan perlindungan level awal. */
export function kosBillMultiplier(difficultyMultiplier: number, level: number): number {
  return difficultyMultiplier * (level <= 5 ? 0.65 : 1);
}

/** Hari bunga pinjaman bulanan (hari 31, 61, 91, ... = awal bulan ke-2 dst). */
export function isLoanInterestDay(day: number): boolean {
  return day > 1 && (day - 1) % 30 === 0;
}

/** Hari tagihan periodik tiap siklus 10 hari (hari ke-11, 21, 31, dst), saat tagihan & gaji dipotong. */
export function isBillingDay(day: number): boolean {
  if (day <= 1) return false;
  return (day - 1) % BILLING_CYCLE_DAYS === 0;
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
  /** Tunggakan gaji staf dari bulan sebelumnya (default 0). */
  unpaidStaffSalary?: number;
  loanBalance: number;
  loanRate: number;
  /** Potong otomatis cicilan minimal tiap bulan (hari 31, 61, ...) jika saldo cukup. */
  loanAutoDebit?: boolean;
  /** Pengali tagihan dari preset kesulitan (default 1). */
  billMultiplier?: number;
  /** Diskon listrik (0..1) dari upgrade hijau seperti Panel Surya Atap. */
  electricityDiscount?: number;
  /** Diskon air (0..1) dari upgrade hijau seperti Filter Air Tandon. */
  waterDiscount?: number;
}

export interface MonthlySettlementResult {
  /** False saat bukan hari tagihan atau Mode Tes aktif. */
  applied: boolean;
  money: number;
  bills: MonthlyBillBreakdown | null;
  staffDue: number;
  /** Total gaji staf bulan ini + tunggakan sebelumnya. */
  totalStaffDue: number;
  /** Sisa tunggakan gaji staf setelah settlement (0 bila lunas). */
  unpaidStaffSalary: number;
  staffPaid: boolean;
  /** Saldo tidak cukup membayar gaji → staf mogok. */
  staffStrike: boolean;
  /** Nominal cicilan pinjaman yang berhasil dipotong lewat auto-debit (0 jika tidak). */
  loanAutoDebitPaid: number;
  /** True bila auto-debit aktif di hari bunga tapi saldo tidak cukup untuk cicilan minimal. */
  loanAutoDebitFailed: boolean;
  interest: number;
  loanBalance: number;
}

const EMPTY: MonthlySettlementResult = {
  applied: false,
  money: 0,
  bills: null,
  staffDue: 0,
  totalStaffDue: 0,
  unpaidStaffSalary: 0,
  staffPaid: false,
  staffStrike: false,
  loanAutoDebitPaid: 0,
  loanAutoDebitFailed: false,
  interest: 0,
  loanBalance: 0,
};

/**
 * Hitung & terapkan potongan tiap siklus tagihan berurutan: tagihan (selalu dipotong, boleh
 * sampai minus), gaji staf + tunggakan (hanya kalau saldo cukup, kalau tidak
 * dicatat sebagai tunggakan & staf mogok), lalu bunga pinjaman.
 */
export function settleBillingCycle(input: MonthlySettlementInput): MonthlySettlementResult {
  const unpaidCarry = Math.max(0, input.unpaidStaffSalary ?? 0);
  if (!isBillingDay(input.day)) {
    return {
      ...EMPTY,
      money: input.money,
      loanBalance: input.loanBalance,
      staffDue: input.staffDue,
      unpaidStaffSalary: unpaidCarry,
    };
  }

  const raw = computeBillingCycleBills({
    day: input.day,
    occupiedRooms: input.occupiedRooms,
    acRooms: input.acRooms,
    fanOrTvRooms: input.fanOrTvRooms,
  });
  const mult = input.billMultiplier ?? 1;
  const elecDisc = Math.max(0, Math.min(1, input.electricityDiscount ?? 0));
  const waterDisc = Math.max(0, Math.min(1, input.waterDiscount ?? 0));
  const bills: MonthlyBillBreakdown = {
    electricity: Math.round(raw.electricity * mult * (1 - elecDisc)),
    water: Math.round(raw.water * mult * (1 - waterDisc)),
    rt: Math.round(raw.rt * mult),
    pbb: Math.round(raw.pbb * mult),
    total: 0,
  };
  bills.total = bills.electricity + bills.water + bills.rt + bills.pbb;

  let money = input.money - bills.total;

  const totalStaffDue = Math.max(0, input.staffDue) + unpaidCarry;
  const staffPaid = totalStaffDue > 0 && money >= totalStaffDue;
  const staffStrike = totalStaffDue > 0 && !staffPaid;
  if (staffPaid) money -= totalStaffDue;
  const unpaidStaffSalary = staffPaid ? 0 : totalStaffDue;

  let loanBalance = input.loanBalance;
  let loanAutoDebitPaid = 0;
  let loanAutoDebitFailed = false;
  let interest = 0;
  // Bunga pinjaman tetap ditagih sebulan sekali (hari 31, 61, ...), walau tagihan
  // rutin jalan tiap 10 hari, supaya label "10%/bln" dan "20%/bln" tetap benar.
  if (loanBalance > 0 && isLoanInterestDay(input.day)) {
    if (input.loanAutoDebit) {
      const minPay = computeMinInstallment(loanBalance);
      if (money >= minPay) {
        money -= minPay;
        loanBalance = Math.max(0, loanBalance - minPay);
        loanAutoDebitPaid = minPay;
      } else {
        loanAutoDebitFailed = true;
      }
    }
    if (loanBalance > 0) {
      const applied = loanMonthlyInterest(loanBalance, input.loanRate);
      interest = applied.interest;
      loanBalance = applied.newBalance;
    }
  }

  return {
    applied: true,
    money,
    bills,
    staffDue: input.staffDue,
    totalStaffDue,
    unpaidStaffSalary,
    staffPaid,
    staffStrike,
    loanAutoDebitPaid,
    loanAutoDebitFailed,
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

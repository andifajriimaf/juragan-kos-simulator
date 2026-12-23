// Prediksi arus kas 5–10 hari ke depan (A-6):
// Memproyeksikan saldo harian dari sewa yang dijadwalkan (dengan peluang telat),
// biaya operasional & utilitas harian, tagihan 10 hari, gaji staf, PBB tahunan,
// serta cicilan/bunga pinjaman pada hari bunga. Murni tanpa DOM/Three.js.

import type { GameState } from '../../types.ts';
import {
  BILLING_CYCLE_DAYS,
  ECONOMY_CONFIG,
  computeMinInstallment,
} from '../../data/economyConfig.ts';
import { formatRp } from '../../data/data.ts';
import { isBillingDay, isLoanInterestDay } from './dayTick.ts';
import { computeRemainingCycleDue, getContractCycleDays } from './rentContracts.ts';
import { calculateKosBills } from './kosBills.ts';
import { computeDailyUtilityBill } from './greenUtilities.ts';

export const CASH_FORECAST_MIN_DAYS = 5;
export const CASH_FORECAST_MAX_DAYS = 10;
export const CASH_FORECAST_DEFAULT_DAYS = 10;

export interface CashFlowForecastRow {
  readonly day: number;
  readonly offset: number;
  readonly income: number;
  readonly expense: number;
  readonly net: number;
  readonly balance: number;
  readonly notes: readonly string[];
}

export interface CashFlowForecast {
  readonly days: number;
  readonly startBalance: number;
  readonly rows: readonly CashFlowForecastRow[];
  readonly totalIncome: number;
  readonly totalExpense: number;
  readonly lowestBalance: number;
  readonly lowestDay: number;
  readonly firstNegativeDay: number | null;
  readonly safe: boolean;
  readonly summary: string;
  readonly advice: string;
  readonly key: string;
}

function clampDays(days: number): number {
  if (!Number.isFinite(days)) return CASH_FORECAST_DEFAULT_DAYS;
  return Math.max(CASH_FORECAST_MIN_DAYS, Math.min(CASH_FORECAST_MAX_DAYS, Math.floor(days)));
}

function safeChance(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(0.95, value));
}

/**
 * Prediksi arus kas `days` (5–10) hari ke depan dari state saat ini.
 * Pendapatan sewa memakai peluang telat penghuni masing-masing (bukan janji pasti).
 */
export function forecastCashFlow(
  state: GameState,
  days: number = CASH_FORECAST_DEFAULT_DAYS
): CashFlowForecast {
  const span = clampDays(days);
  const startBalance = Number.isFinite(state.money) ? state.money : 0;

  if (state.testMode) {
    const rows: CashFlowForecastRow[] = [];
    for (let offset = 1; offset <= span; offset++) {
      rows.push({
        day: state.day + offset,
        offset,
        income: 0,
        expense: 0,
        net: 0,
        balance: startBalance,
        notes: ['Mode Tes — bebas biaya'],
      });
    }
    return {
      days: span,
      startBalance,
      rows,
      totalIncome: 0,
      totalExpense: 0,
      lowestBalance: startBalance,
      lowestDay: state.day + span,
      firstNegativeDay: null,
      safe: true,
      summary: `Mode Tes aktif — prediksi ${span} hari bebas biaya.`,
      advice: 'Matikan Mode Tes untuk melihat prediksi arus kas nyata.',
      key: `cf:${state.day}:${span}:test`,
    };
  }

  const dailyBurn = computeDailyUtilityBill(state).total + ECONOMY_CONFIG.monthlyBills.dailyMinorOpCost;
  const loanBalance = state.risk?.loanBalance ?? 0;
  const loanRate = state.risk?.loanInterestRate || ECONOMY_CONFIG.debt.bankMonthlyInterestRate;
  const loanAutoDebit = Boolean(state.risk?.loanAutoDebit);

  const rows: CashFlowForecastRow[] = [];
  let balance = startBalance;
  let totalIncome = 0;
  let totalExpense = 0;
  let lowestBalance = startBalance;
  let lowestDay = state.day;
  let firstNegativeDay: number | null = null;

  for (let offset = 1; offset <= span; offset++) {
    const day = state.day + offset;
    let income = 0;
    let expense = 0;
    const notes: string[] = [];

    // 1) Sewa yang dijadwalkan jatuh tempo hari itu (penghuni belum menunggak).
    let dueCount = 0;
    let dueExpected = 0;
    let lateCount = 0;
    for (let i = 0; i < state.rooms.length; i++) {
      const tenant = state.rooms[i].tenant;
      if (!tenant) continue;
      if (tenant.rentStatus === 'late') {
        lateCount += 1;
        continue;
      }
      // Mingguan bisa jatuh tempo dua kali dalam 10 hari. Jangan proyeksikan
      // masa sewa baru jika penyewa sudah memilih keluar.
      if (tenant.nextBillDay == null || tenant.nextBillDay <= state.day) continue;
      const sinceDue = day - tenant.nextBillDay;
      if (sinceDue >= 0 && (sinceDue === 0 || !tenant.moveOutOnCycleEnd) &&
          sinceDue % getContractCycleDays(tenant.contractType) === 0) {
        const chance = safeChance(tenant.lateChance, 0.14);
        const rent = tenant.agreedRent ?? 0;
        const due = sinceDue === 0
          ? computeRemainingCycleDue(rent, tenant.partialRentPaid)
          : tenant.pendingRent && tenant.pendingRent > 0 ? tenant.pendingRent : rent;
        dueExpected += Math.round(due * (1 - chance));
        dueCount += 1;
      }
    }
    if (dueExpected > 0) {
      income += dueExpected;
      notes.push(`${dueCount} sewa jatuh tempo (perkiraan ${formatRp(dueExpected)})`);
    }
    if (lateCount > 0) notes.push(`${lateCount} penghuni menunggak (belum dihitung)`);

    // 2) Biaya operasional ringan + utilitas harian.
    if (dailyBurn > 0) {
      expense += dailyBurn;
      notes.push(`Operasional & utilitas ${formatRp(dailyBurn)}`);
    }

    // 3) Tagihan 10 hari + gaji staf + PBB (bila tanggalnya).
    if (isBillingDay(day)) {
      const settlement = calculateKosBills(state, day);
      const billsTotal = settlement.bills?.total ?? 0;
      const pbb = settlement.bills?.pbb ?? 0;
      if (billsTotal > 0) {
        expense += billsTotal;
        notes.push(`Tagihan 10 hari${pbb > 0 ? ' + PBB' : ''} ${formatRp(billsTotal)}`);
      }
      if (settlement.totalStaffDue > 0) {
        expense += settlement.totalStaffDue;
        notes.push(`Gaji staf ${formatRp(settlement.totalStaffDue)}`);
      }
    }

    // 4) Cicilan auto-debit atau bunga pinjaman pada hari bunga (tiap 30 hari).
    if (loanBalance > 0 && isLoanInterestDay(day)) {
      if (loanAutoDebit) {
        const minPay = computeMinInstallment(loanBalance);
        expense += minPay;
        notes.push(`Auto-debit pinjaman ${formatRp(minPay)}`);
      } else {
        const interest = Math.round(loanBalance * loanRate);
        notes.push(`Bunga pinjaman +${formatRp(interest)} ditambahkan ke utang`);
      }
    }

    const net = income - expense;
    balance += net;
    totalIncome += income;
    totalExpense += expense;
    rows.push({ day, offset, income, expense, net, balance, notes });
    if (balance < lowestBalance) {
      lowestBalance = balance;
      lowestDay = day;
    }
    if (firstNegativeDay === null && balance < 0) firstNegativeDay = day;
  }

  const safe = firstNegativeDay === null && lowestBalance >= 0;
  let advice: string;
  if (!safe) {
    advice = `Saldo diprediksi minus ${formatRp(Math.abs(lowestBalance))} pada Hari ${lowestDay} — siapkan kas cadangan, tunda belanja, atau cairkan aset sebelum itu.`;
  } else if (dailyBurn > 0 && lowestBalance < dailyBurn * 3) {
    advice = `Saldo terendah ${formatRp(lowestBalance)} tipis (< 3 hari biaya operasional) — jaga bantalan kas minimal ${formatRp(dailyBurn * 3)}.`;
  } else {
    advice = `Arus kas ${span} hari aman — saldo tidak pernah minus.`;
  }
  const summary = `Prediksi ${span} hari: saldo awal ${formatRp(startBalance)} → terendah ${formatRp(lowestBalance)} (Hari ${lowestDay})${firstNegativeDay !== null ? ` · pertama minus Hari ${firstNegativeDay}` : ''}.`;
  return {
    days: span,
    startBalance,
    rows,
    totalIncome,
    totalExpense,
    lowestBalance,
    lowestDay,
    firstNegativeDay,
    safe,
    summary,
    advice,
    key: `cf:${state.day}:${span}:${lowestBalance}:${firstNegativeDay ?? 'x'}:${BILLING_CYCLE_DAYS}`,
  };
}

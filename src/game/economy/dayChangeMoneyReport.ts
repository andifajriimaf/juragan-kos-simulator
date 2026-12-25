// D-33: Rincian perubahan uang saat pergantian hari.
// Murni: dihitung dari mutasi m-banking yang tercatat untuk hari yang baru selesai,
// dipakai kartu "Ringkasan Malam → Pagi" agar pemain tahu ke mana uangnya pergi.

import type { BankTransaction, GameState } from '../../types.ts';
import { formatRp } from '../../data/data.ts';

export type MoneyChangeCategory = BankTransaction['category'];

export const MONEY_CHANGE_CATEGORY_LABELS: Readonly<Record<MoneyChangeCategory, string>> = {
  sewa: 'Sewa kamar',
  usaha: 'Usaha sampingan',
  belanja: 'Belanja & stok',
  perbaikan: 'Perbaikan',
  lainnya: 'Lain-lain',
};

export interface DayMoneyChangeRow {
  category: MoneyChangeCategory;
  label: string;
  income: number;
  expense: number;
  net: number;
  count: number;
}

export interface DayChangeMoneyReport {
  day: number;
  rows: DayMoneyChangeRow[];
  income: number;
  expense: number;
  net: number;
  txCount: number;
  incomeCount: number;
  expenseCount: number;
  topIncomeTitle: string | null;
  topExpenseTitle: string | null;
  /** Perkiraan saldo sebelum mutasi hari itu (dihitung balik dari saldo sekarang − net). */
  balanceBefore: number;
  balanceAfter: number;
  summary: string;
  advice: string;
  /** Kunci cache ringkas untuk UI (berubah hanya bila angka hari itu berubah). */
  key: string;
}

function isFiniteAmount(value: number): boolean {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Rangkum perubahan uang pada satu hari: per kategori, transaksi terbesar,
 * serta perkiraan saldo sebelum → sesudah hari tersebut.
 */
export function buildDayChangeMoneyReport(state: GameState, day: number): DayChangeMoneyReport {
  const targetDay = Math.max(1, Math.floor(Number.isFinite(day) ? day : 1));
  const txs = (state.bankHistory ?? []).filter((tx) => tx.day === targetDay && isFiniteAmount(tx.amount));

  const byCategory = new Map<MoneyChangeCategory, DayMoneyChangeRow>();
  let income = 0;
  let expense = 0;
  let incomeCount = 0;
  let expenseCount = 0;
  let topIncomeTitle: string | null = null;
  let topIncomeAmount = 0;
  let topExpenseTitle: string | null = null;
  let topExpenseAmount = 0;

  for (const tx of txs) {
    const category = tx.category ?? 'lainnya';
    let row = byCategory.get(category);
    if (!row) {
      row = {
        category,
        label: MONEY_CHANGE_CATEGORY_LABELS[category] ?? 'Lain-lain',
        income: 0,
        expense: 0,
        net: 0,
        count: 0,
      };
      byCategory.set(category, row);
    }
    row.count += 1;
    if (tx.amount > 0) {
      row.income += tx.amount;
      income += tx.amount;
      incomeCount += 1;
      if (tx.amount > topIncomeAmount) {
        topIncomeAmount = tx.amount;
        topIncomeTitle = tx.title;
      }
    } else if (tx.amount < 0) {
      const abs = Math.abs(tx.amount);
      row.expense += abs;
      expense += abs;
      expenseCount += 1;
      if (abs > topExpenseAmount) {
        topExpenseAmount = abs;
        topExpenseTitle = tx.title;
      }
    }
  }

  for (const row of byCategory.values()) {
    row.net = row.income - row.expense;
  }
  const rows = Array.from(byCategory.values()).sort(
    (a, b) => b.income + b.expense - (a.income + a.expense) || a.label.localeCompare(b.label)
  );

  const net = income - expense;
  const balanceAfter = state.money;
  const balanceBefore = state.testMode ? balanceAfter : balanceAfter - net;

  let summary: string;
  if (txs.length === 0) {
    summary = `Belum ada mutasi tercatat di Hari ${targetDay}.`;
  } else {
    const direction = net > 0 ? `naik +${formatRp(net)}` : net < 0 ? `turun −${formatRp(Math.abs(net))}` : 'tidak berubah';
    summary = `Uang ${direction} di Hari ${targetDay} — ${incomeCount} pemasukan (${formatRp(income)}) & ${expenseCount} pengeluaran (${formatRp(expense)}).`;
    if (topIncomeTitle || topExpenseTitle) {
      const parts: string[] = [];
      if (topIncomeTitle) parts.push(`masuk terbesar ${topIncomeTitle} +${formatRp(topIncomeAmount)}`);
      if (topExpenseTitle) parts.push(`keluar terbesar ${topExpenseTitle} −${formatRp(topExpenseAmount)}`);
      summary += ` ${parts.join(' · ')}.`;
    }
  }

  let advice: string;
  if (txs.length === 0) {
    advice = 'Saldo tidak berubah dari mutasi tercatat hari itu.';
  } else if (net < 0) {
    advice = `Pengeluaran lebih besar ${formatRp(Math.abs(net))} dari pemasukan — tunda belanja non-mendesak atau tagih sewa yang tertunda.`;
  } else if (net === 0) {
    advice = 'Pemasukan & pengeluaran seimbang — arus kas aman.';
  } else {
    advice = `Arus kas sehat — sisihkan ${formatRp(Math.round(net * 0.2))} untuk dana darurat atau renovasi.`;
  }

  return {
    day: targetDay,
    rows,
    income,
    expense,
    net,
    txCount: txs.length,
    incomeCount,
    expenseCount,
    topIncomeTitle,
    topExpenseTitle,
    balanceBefore,
    balanceAfter,
    summary,
    advice,
    key: `day:${targetDay}:${txs.length}:${net}:${income}:${expense}`,
  };
}

/** Baris ringkas per kategori untuk ditampilkan di modal (satu baris per kategori). */
export function formatMoneyChangeRow(row: DayMoneyChangeRow): string {
  if (row.income > 0 && row.expense > 0) {
    return `${row.label}: +${formatRp(row.income)} / −${formatRp(row.expense)} (${row.count}×)`;
  }
  if (row.income > 0) {
    return `${row.label}: +${formatRp(row.income)} (${row.count}×)`;
  }
  return `${row.label}: −${formatRp(row.expense)} (${row.count}×)`;
}

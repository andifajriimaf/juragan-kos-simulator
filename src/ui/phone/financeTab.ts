// Layar Keuangan di HP Juragan (tab "keuangan"): ringkasan pemasukan &
// pengeluaran bulanan (bulan kos = 30 hari, sama seperti Kalender dan
// m-Banking) plus grafik batang sederhana supaya arus kas gampang dipantau
// tanpa harus membuka mutasi satu per satu.

import type { BankTransaction, GameState } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import { escapeHtml } from '../html.ts';
import { renderUiState } from '../uiStates.ts';
import { getCalendarDate } from './calendarTab.ts';
import {
  renderCashFlowForecastCard,
  renderEconomyBalanceAuditCard,
  renderInvestmentPaybackCard,
} from './economyBalanceCards.ts';

const DAYS_PER_MONTH = 30;
const TREND_MONTHS = 6;

type FinanceCategory = BankTransaction['category'];

export interface FinanceCategoryTotal {
  category: FinanceCategory;
  label: string;
  amount: number;
}

export interface FinanceMonthSummary {
  monthIdx: number;
  /** Label pendek bulan untuk sumbu grafik, mis. "Agu". */
  label: string;
  monthName: string;
  year: number;
  income: number;
  expense: number;
  net: number;
  incomeByCategory: FinanceCategoryTotal[];
  expenseByCategory: FinanceCategoryTotal[];
}

const CATEGORY_LABELS: Record<FinanceCategory, string> = {
  sewa: 'Sewa Kos',
  usaha: 'Usaha & Bonus',
  perbaikan: 'Perbaikan',
  belanja: 'Belanja',
  lainnya: 'Lainnya',
};

/** Indeks bulan kos (0 = bulan pertama) dari hari ke-`day`. */
export function financeMonthIndexOf(day: number): number {
  return Math.floor((Math.max(1, day) - 1) / DAYS_PER_MONTH);
}

/** Ringkasan pemasukan, pengeluaran & rincian kategori untuk satu bulan kos. */
export function summarizeFinanceMonth(
  history: readonly BankTransaction[],
  monthIdx: number
): FinanceMonthSummary {
  const startDay = monthIdx * DAYS_PER_MONTH + 1;
  const endDay = startDay + DAYS_PER_MONTH - 1;
  const incomeMap = new Map<FinanceCategory, number>();
  const expenseMap = new Map<FinanceCategory, number>();
  let income = 0;
  let expense = 0;

  for (const tx of history) {
    if (tx.day < startDay || tx.day > endDay) continue;
    if (tx.amount > 0) {
      income += tx.amount;
      incomeMap.set(tx.category, (incomeMap.get(tx.category) ?? 0) + tx.amount);
    } else if (tx.amount < 0) {
      const abs = -tx.amount;
      expense += abs;
      expenseMap.set(tx.category, (expenseMap.get(tx.category) ?? 0) + abs);
    }
  }

  const cal = getCalendarDate(startDay);
  return {
    monthIdx,
    label: cal.monthName.slice(0, 3),
    monthName: cal.monthName,
    year: cal.year,
    income,
    expense,
    net: income - expense,
    incomeByCategory: toCategoryTotals(incomeMap),
    expenseByCategory: toCategoryTotals(expenseMap),
  };
}

function toCategoryTotals(totals: Map<FinanceCategory, number>): FinanceCategoryTotal[] {
  return [...totals.entries()]
    .filter(([, amount]) => amount > 0)
    .map(([category, amount]) => ({ category, label: CATEGORY_LABELS[category], amount }))
    .sort((a, b) => b.amount - a.amount);
}

/**
 * Deret bulanan (paling lama → bulan berjalan) untuk grafik batang.
 * Tidak pernah mundur sebelum bulan pertama kos dimulai.
 */
export function financeMonthlyTrend(
  history: readonly BankTransaction[],
  currentDay: number,
  windowSize: number = TREND_MONTHS
): FinanceMonthSummary[] {
  const current = financeMonthIndexOf(currentDay);
  const span = Math.max(1, Math.min(windowSize, current + 1));
  const out: FinanceMonthSummary[] = [];
  for (let idx = current - span + 1; idx <= current; idx++) {
    out.push(summarizeFinanceMonth(history, idx));
  }
  return out;
}

/** Konten inti Keuangan (ringkasan bulan ini, grafik arus kas, rincian kategori) untuk sub-menu m-Banking. */
export function renderFinanceBody(st: GameState): string {
  const history = st.bankHistory ?? [];
  const cal = getCalendarDate(st.day);
  const currentIdx = financeMonthIndexOf(st.day);
  const trend = financeMonthlyTrend(history, st.day);
  const month = trend[trend.length - 1] ?? summarizeFinanceMonth(history, currentIdx);
  const hasTx = month.income > 0 || month.expense > 0;
  const breakdown = hasTx
    ? `${renderCategoryGroup('Pemasukan', 'in', month.incomeByCategory, month.income)}
          ${renderCategoryGroup('Pengeluaran', 'out', month.expenseByCategory, month.expense)}`
    : renderUiState('empty', 'Belum ada transaksi bulan ini.', {
        hint: 'Terima sewa atau catat belanja lewat m-Banking agar arus kas terlihat di sini.',
        extraClass: 'phone-empty',
      });

  return `
        <div class="fin-summary-card">
          <div class="fin-summary-head">
            <span class="fin-summary-month">Arus Kas ${month.monthName} ${month.year}</span>
            <span class="fin-summary-day">Hari ke-${cal.date} dari 30</span>
          </div>
          <div class="fin-summary-nums">
            <div class="fin-summary-box in">
              <span>Pemasukan</span>
              <b>+${formatRp(month.income)}</b>
            </div>
            <div class="fin-summary-box out">
              <span>Pengeluaran</span>
              <b>−${formatRp(month.expense)}</b>
            </div>
          </div>
          <div class="fin-net-row ${month.net >= 0 ? 'in' : 'out'}">
            <span>Arus Kas Bersih (masuk − keluar)</span>
            <b>${month.net >= 0 ? '+' : '−'}${formatRp(Math.abs(month.net))}</b>
          </div>
          <small>Saldo saat ini: <b>${formatRp(st.money)}</b> · Arus kas dihitung dari mutasi tercatat bulan ini, bukan laba usaha atau saldo.</small>
        </div>
        <details class="hp-card" data-phone-section="trend"><summary>Grafik arus kas</summary>
          ${renderFinanceTrend(trend, currentIdx)}
        </details>
        <details class="hp-card fin-card" data-phone-section="breakdown">
          <summary>Rincian ${month.monthName} ${month.year}</summary>
          ${breakdown}
        </details>
        ${renderCashFlowForecastCard(st)}
        ${renderInvestmentPaybackCard(st)}
        ${renderEconomyBalanceAuditCard(st)}`;
}

/** HTML layar Keuangan: ringkasan bulan ini, grafik arus kas, dan rincian kategori. */
export function renderFinanceTab(st: GameState): string {
  const cal = getCalendarDate(st.day);
  return `
      <div class="phone-app-header fin-header">
        <div class="phone-header-copy phone-header-summary">
          <div>
            <div class="wa-chat-name">Keuangan</div>
            <div class="wa-chat-sub">${cal.dayName}, ${cal.date} ${cal.monthName} ${cal.year}</div>
          </div>
          <div class="shop-bal-pill">${formatRp(st.money)}</div>
        </div>
      </div>
      <div class="phone-scroll-body phone-clean-body">
        ${renderFinanceBody(st)}
      </div>
    `;
}

function renderFinanceTrend(trend: readonly FinanceMonthSummary[], currentIdx: number): string {
  let maxFlow = 1;
  for (const m of trend) maxFlow = Math.max(maxFlow, m.income, m.expense);
  const cols = trend
    .map((m) => {
      const title = `${m.monthName} ${m.year}: masuk ${formatRp(m.income)} · keluar ${formatRp(m.expense)}`;
      return `
          <div class="fin-chart-col ${m.monthIdx === currentIdx ? 'current' : ''}" title="${escapeHtml(title)}">
            <div class="fin-chart-bars">
              <span class="fin-bar in" style="height:${barPercent(m.income, maxFlow)}%"></span>
              <span class="fin-bar out" style="height:${barPercent(m.expense, maxFlow)}%"></span>
            </div>
            <span class="fin-chart-label">${escapeHtml(m.label)}</span>
          </div>`;
    })
    .join('');
  return `
        <div class="bill-card fin-card">
          <div class="fin-card-head">
            <span class="fin-card-title">Grafik Arus Kas</span>
            <span class="fin-chart-legend">
              <span><i class="fin-dot in"></i>Masuk</span>
              <span><i class="fin-dot out"></i>Keluar</span>
            </span>
          </div>
          <div class="fin-chart">${cols}</div>
        </div>`;
}

function renderCategoryGroup(
  title: string,
  tone: 'in' | 'out',
  totals: readonly FinanceCategoryTotal[],
  total: number
): string {
  if (totals.length === 0) return '';
  const rows = totals
    .map((t) => {
      const pct = total > 0 ? Math.max(4, Math.round((t.amount / total) * 100)) : 0;
      return `
              <div class="fin-cat-row">
                <div class="fin-cat-top">
                  <span class="fin-cat-lbl">${escapeHtml(t.label)}</span>
                  <b class="fin-cat-amt ${tone}">${tone === 'in' ? '+' : '−'}${formatRp(t.amount)}</b>
                </div>
                <span class="fin-cat-track"><span class="fin-cat-fill ${tone}" style="width:${pct}%"></span></span>
              </div>`;
    })
    .join('');
  return `
          <div class="fin-cat-group">
            <div class="fin-sec-lbl">${title}</div>
            ${rows}
          </div>`;
}

function barPercent(value: number, max: number): number {
  if (value <= 0 || max <= 0) return 0;
  return Math.max(6, Math.round((value / max) * 100));
}

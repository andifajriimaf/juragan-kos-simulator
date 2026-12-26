import { renderBreakdown } from './hubViews.ts';
// Layar aplikasi Laporan di HP Juragan: header biru tua "Laporan Minggu Ini"
// dengan tombol panah minggu di kanan, kartu ringkasan pemasukan/pengeluaran +
// statistik minggu, lalu daftar baris hari (pemasukan, pengeluaran, tugas harian).
// Ketuk baris hari untuk melihat rincian transaksi hari itu.

import type { GameState } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import { buildWeeklyReport } from '../../game/core/weeklyReport.ts';
import { getCalendarDate } from './calendarTab.ts';
import { escapeHtml } from '../html.ts';
import { renderUiState } from '../uiStates.ts';
import { transactionIconFor } from '../hud/transactionFeedback.ts';

export interface ReportTabView {
  weekOffset: number;
  selectedDay: number | null;
}

function signedRp(amount: number): string {
  return `${amount >= 0 ? '+' : '−'}${formatRp(Math.abs(amount))}`;
}

/** HTML layar Laporan Mingguan di HP Juragan. */
export function renderReportTab(st: GameState, view: ReportTabView): string {
  const report = buildWeeklyReport(st, view.weekOffset);
  const title = report.isCurrentWeek ? 'Laporan Minggu Ini' : `Laporan Minggu ${report.weekNumber}`;
  const lastDayInView = report.days.length > 0 ? report.days[report.days.length - 1].day : report.startDay;
  const taskSlots = report.days.reduce((sum, d) => sum + d.tasksTotal, 0);
  const ratingPct = report.ratingChange;
  const ratingText = `${ratingPct > 0 ? '+' : ratingPct < 0 ? '−' : ''}${Math.abs(ratingPct).toFixed(2)}★`;

  const dayCards = report.days
    .map((d) => {
      const cal = getCalendarDate(d.day);
      const open = view.selectedDay === d.day;
      const detail = open
        ? `<div class="report-day-detail">${
            d.transactions.length === 0
              ? renderUiState('empty', 'Tidak ada transaksi di hari ini.', {
                  hint: 'Mutasi sewa, belanja, atau usaha akan tampil di sini.',
                  extraClass: 'report-day-empty',
                })
              : d.transactions
                  .map(
                    (tx) =>
                      `<div class="report-tx-row"><span class="report-tx-title">${transactionIconFor(tx.category, tx.title).icon} ${escapeHtml(tx.title)}</span><span class="report-tx-amt ${tx.amount >= 0 ? 'in' : 'out'}">${signedRp(tx.amount)}</span></div>`
                  )
                  .join('')
          }</div>`
        : '';
      return `
        <div class="report-day-card${open ? ' open' : ''}">
          <button type="button" class="report-day-row" data-report-day="${d.day}" aria-expanded="${open ? 'true' : 'false'}">
            <span class="report-day-date">Hari ${d.day}<small>${cal.dayShort}</small></span>
            <span class="report-day-nums">
              <span class="report-day-in">+${formatRp(d.income)}</span>
              <span class="report-day-out">−${formatRp(d.expense)}</span>
            </span>
            <span class="report-day-tasks" title="Tugas harian selesai">${d.tasksTotal ? `✓ ${d.tasksDone}/${d.tasksTotal}` : "–"}</span>
          </button>
          ${detail}
        </div>`;
    })
    .join('');

  return `
      <div class="phone-app-header report-header">
        <div class="phone-header-copy">
          <div>
            <div class="wa-chat-name">${title}</div>
            <div class="wa-chat-sub">Hari ${report.startDay}–${lastDayInView}${report.isCurrentWeek ? ' · hingga hari ini' : ''}</div>
          </div>
        </div>
        <div class="report-week-nav" role="group" aria-label="Pindah minggu">
          <button type="button" class="report-week-btn" data-report-week="-1"${report.canGoPrev ? '' : ' disabled'} aria-label="Minggu sebelumnya">‹</button>
          <button type="button" class="report-week-btn" data-report-week="1"${report.canGoNext ? '' : ' disabled'} aria-label="Minggu berikutnya">›</button>
        </div>
      </div>
      <div class="phone-scroll-body phone-clean-body report-body">
        ${renderBreakdown(st, report.startDay, lastDayInView)}
        <div class="report-summary-card">
          <div class="report-summary-top">
            <span class="report-summary-lbl">Ringkasan 7 Hari</span>
            <b class="report-summary-net ${report.incomeTotal - report.expenseTotal >= 0 ? 'in' : 'out'}">${signedRp(report.incomeTotal - report.expenseTotal)}</b>
          </div>
          <div class="report-sum-nums">
            <div class="report-sum-box in"><span>Pemasukan</span><b>+${formatRp(report.incomeTotal)}</b></div>
            <div class="report-sum-box out"><span>Pengeluaran</span><b>−${formatRp(report.expenseTotal)}</b></div>
          </div>
          <div class="report-stats-row">
            <span class="report-stat">📋 ${report.tasksDoneTotal}/${taskSlots} tugas</span>
            <span class="report-stat">🔧 ${report.complaintsResolvedTotal} keluhan</span>
            <span class="report-stat ${ratingPct > 0 ? 'up' : ratingPct < 0 ? 'down' : ''}">★ ${ratingText}</span>
          </div>
        </div>
        ${
          report.hasData
            ? `<div class="report-day-list">${dayCards}</div>`
            : renderUiState('empty', 'Belum ada data laporan minggu ini.', {
                hint: 'Jalani beberapa hari dulu; pemasukan & pengeluaran akan direkap otomatis.',
                extraClass: 'phone-empty',
              })
        }
      </div>
    `;
}

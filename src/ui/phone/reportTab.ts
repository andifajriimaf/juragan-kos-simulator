import { renderBreakdown } from './hubViews.ts';
import { agendaIcon, agendaMenu } from './agendaUi.ts';

import type { GameState } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import { buildWeeklyReport, compareWeeklyProgress } from '../../game/core/weeklyReport.ts';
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

  const trend = compareWeeklyProgress(st, report.startDay);
  const comparison = trend ? `<p>Vs minggu lalu · ${trend.pairs} hari sepadan<br>
      Tugas selesai ${trend.tasks > 0 ? '+' : ''}${trend.tasks} · Rata-rata rating ${trend.rating > 0 ? '+' : ''}${trend.rating.toFixed(2)}★</p>` : '';
  const net = report.incomeTotal - report.expenseTotal;
  const start = getCalendarDate(report.startDay);
  const end = getCalendarDate(lastDayInView);
  const range = start.monthNum !== end.monthNum
    ? `${start.date} ${start.monthName.slice(0, 3)}–${end.date} ${end.monthName.slice(0, 3)}`
    : `${start.date === end.date ? '' : start.date + '–'}${end.date} ${end.monthName}`;
  const peak = Math.max(1, ...report.days.map(d => Math.max(d.income, d.expense)));
  const bar = (v: number) => `<i style="height:${v ? Math.max(3, v * 100 / peak) : 0}%"></i>`;
  const chart = report.days.map(d =>
    `<span><span class="week-bars">${bar(d.income)}${bar(d.expense)}</span>${getCalendarDate(d.day).dayShort}</span>`
  ).join('');
  const info = `
    <p>${title} · Hari ${report.startDay}–${lastDayInView}</p>
    <p>Pemasukan <b>+${formatRp(report.incomeTotal)}</b><br>Pengeluaran <b>−${formatRp(report.expenseTotal)}</b></p>
    <p>${report.complaintsResolvedTotal} keluhan selesai · Perubahan rating ${ratingText}</p>
    ${renderBreakdown(st, report.startDay, lastDayInView)}`;

  const dayCards = report.days.slice().reverse().map(d => {
    const cal = getCalendarDate(d.day);
    const open = view.selectedDay === d.day;
    const delta = d.income - d.expense;
    const tasks = d.tasksTotal ? `✓ ${d.tasksDone}/${d.tasksTotal}` : '–';
    const detail = open ? `
      <div class="week-detail">
        <p>Hari ${d.day} · Tugas ${tasks}</p>
        <p>Masuk +${formatRp(d.income)}<br>Keluar −${formatRp(d.expense)}</p>
        ${d.transactions.map(tx => `<p>${transactionIconFor(tx.category, tx.title).icon} ${escapeHtml(tx.title)}
          <b class="${tx.amount >= 0 ? 'in' : 'out'}">${signedRp(tx.amount)}</b></p>`
        ).join('') || '<p>Tidak ada transaksi di hari ini.</p>'}
      </div>` : '';
    return `<div>
      <button class="agenda-card" data-report-day="${d.day}" aria-expanded="${open}">
        <span>${cal.dayShort}, ${cal.date}<span class="week-month"> ${cal.monthName.slice(0, 3)}</span></span>
        <b class="${delta >= 0 ? 'in' : 'out'}">${signedRp(delta)}</b>${agendaIcon('next')}
      </button>${detail}</div>`;
  }).join('');

  return `
    <div class="phone-app-header report-header" data-agenda="report">
      ${agendaIcon('report')}
      <div class="agenda-copy">Laporan<small>Minggu ke-${report.weekNumber}</small></div>
      ${agendaMenu('Ringkasan 7 Hari', 'info', info)}
    </div>
    <div class="week-nav">
      <button data-report-week="-1"${report.canGoPrev ? '' : ' disabled'} aria-label="Minggu sebelumnya">${agendaIcon('back')}</button>
      <b>${range}</b>
      <button data-report-week="1"${report.canGoNext ? '' : ' disabled'} aria-label="Minggu berikutnya">${agendaIcon('next')}</button>
    </div>
    <div class="phone-scroll-body agenda-body operations">
      ${report.hasData ? `
        <div class="week-card">
          Selisih mingguan<strong class="${net < 0 ? 'out' : ''}">${signedRp(net)}</strong>
          <div class="week-chart" aria-hidden="true">${chart}</div>
          <div class="agenda-totals">
            <div>Masuk<b class="in">${formatRp(report.incomeTotal)}</b></div>
            <div>Keluar<b class="out">${formatRp(report.expenseTotal)}</b></div>
          </div>
        </div>
        <div class="week-stats"><span>${agendaIcon('task')} ${report.tasksDoneTotal}/${taskSlots} tugas</span>
          <span>${ratingText.replace('.', ',')}</span></div>
        ${comparison}
        ${dayCards}` : renderUiState('empty', 'Belum ada data laporan minggu ini.', {
          hint: 'Pemasukan dan pengeluaran akan direkap otomatis.',
          extraClass: 'phone-empty',
        })}
    </div>`;
}

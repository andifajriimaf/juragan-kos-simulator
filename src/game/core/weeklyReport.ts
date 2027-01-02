// Laporan Mingguan di HP Juragan: ringkasan 7 hari terakhir dari riwayat mutasi
// m-banking (pemasukan/pengeluaran per hari) + dailyChores (tugas harian selesai).
// Riwayat harian ringkas dicatat saat ganti hari agar tugas, keluhan tuntas, &
// perubahan rating tiap hari bisa direkap. Murni tanpa DOM/Three.js.

import type { BankTransaction, DailyReportSnapshot, GameState } from '../../types.ts';
import { computeDailyTaskSummary, getHistoricalTaskCounts } from './dailyTaskList.ts';
import type { DailyTaskPlanState } from './dailyTaskVariety.ts';

export const REPORT_DAYS = 7;
/** Simpan cukup 8 minggu riwayat harian supaya save tetap ringan. */
export const REPORT_HISTORY_MAX = 56;

export interface ReportDayTransaction {
  id: string;
  title: string;
  amount: number;
  category: BankTransaction['category'];
}

export interface WeeklyReportDay {
  day: number;
  income: number;
  expense: number;
  tasksDone: number;
  tasksTotal: number;
  transactions: readonly ReportDayTransaction[];
}

export interface WeeklyReport {
  /** Indeks minggu (0-based) dari Hari 1. */
  weekIndex: number;
  /** Nomor minggu (1-based). */
  weekNumber: number;
  startDay: number;
  endDay: number;
  isCurrentWeek: boolean;
  canGoPrev: boolean;
  canGoNext: boolean;
  days: readonly WeeklyReportDay[];
  incomeTotal: number;
  expenseTotal: number;
  tasksDoneTotal: number;
  complaintsResolvedTotal: number;
  ratingChange: number;
  hasData: boolean;
  key: string;
}

export type WeeklyReportInput = Pick<GameState, 'day' | 'rating'> &
  DailyTaskPlanState &
  Partial<Pick<GameState, 'bankHistory' | 'dailyReportHistory'>>;

export type DailyReportRecordInput = Pick<GameState, 'day' | 'rating' | 'dailyReportHistory'> &
  DailyTaskPlanState &
  Partial<Pick<GameState, 'bankHistory'>>;

/** Catat ringkasan hari yang sedang berjalan saat ganti hari (idempoten per hari). */
export function recordDailyReportSnapshot(state: DailyReportRecordInput): void {
  const day = Math.max(1, Math.floor(state.day));
  const list = (state.dailyReportHistory ??= []);
  const summary = computeDailyTaskSummary({ ...state, day });
  const snapshot: DailyReportSnapshot = {
    day,
    tasksDone: summary.doneCount,
    tasks: summary.tasks.map(({ id, title, done }) => ({ id, title, done })),
    completedTaskIds: summary.tasks.filter(t => t.done).map(t => t.id),
    taskReceipts: (state.bankHistory ?? []).filter(t => t.day === day && t.amount > 0 &&
      /^(Sapu pagi|Sampah bersih|Siram pot sore|Kebersihan Pagi|Bonus Kebersihan Pagi|Bonus Perawatan Teras Sore)/.test(t.title))
      .map(({title,amount})=>({title,amount})),
    complaintsTotal: state.story?.complaintsResolvedCount ?? 0,
    rating: state.rating,
  };
  const idx = list.findIndex((s) => s.day === day);
  if (idx >= 0) list[idx] = snapshot;
  else list.push(snapshot);
  if (list.length > REPORT_HISTORY_MAX) list.splice(0, list.length - REPORT_HISTORY_MAX);
}

/** Nomor minggu (0-based) untuk satu hari; minggu 7 hari mulai Hari 1. */
export function weekIndexOfDay(day: number): number {
  return Math.floor((Math.max(1, Math.floor(day)) - 1) / REPORT_DAYS);
}

/** Bangun laporan mingguan untuk `weekOffset` (0 = minggu ini, -1 = minggu lalu, dst). */
export function buildWeeklyReport(state: WeeklyReportInput, weekOffset = 0): WeeklyReport {
  const day = Math.max(1, Math.floor(Number.isFinite(state.day) ? state.day : 1));
  const currentWeekIndex = weekIndexOfDay(day);
  const rawOffset = Math.round(Number.isFinite(weekOffset) ? weekOffset : 0);
  const offset = Math.max(-currentWeekIndex, Math.min(0, rawOffset));
  const weekIndex = currentWeekIndex + offset;
  const startDay = weekIndex * REPORT_DAYS + 1;
  const endDay = startDay + REPORT_DAYS - 1;
  const isCurrentWeek = weekIndex === currentWeekIndex;

  const snapByDay = new Map<number, DailyReportSnapshot>();
  const history = state.dailyReportHistory ?? [];
  for (let i = 0; i < history.length; i++) snapByDay.set(history[i].day, history[i]);

  const taskSummary = computeDailyTaskSummary({ ...state, day });
  const todayTasks = taskSummary.doneCount;
  const tasksTotal = taskSummary.total;
  const todayComplaints = state.story?.complaintsResolvedCount ?? 0;

  const txByDay = new Map<number, ReportDayTransaction[]>();
  const bank = state.bankHistory ?? [];
  for (let i = 0; i < bank.length; i++) {
    const tx = bank[i];
    if (tx.day < startDay || tx.day > endDay) continue;
    let arr = txByDay.get(tx.day);
    if (!arr) {
      arr = [];
      txByDay.set(tx.day, arr);
    }
    arr.push({ id: tx.id, title: tx.title, amount: tx.amount, category: tx.category });
  }

  const lastDay = isCurrentWeek ? Math.min(day, endDay) : endDay;
  const days: WeeklyReportDay[] = [];
  let incomeTotal = 0;
  let expenseTotal = 0;
  let tasksDoneTotal = 0;
  for (let d = startDay; d <= lastDay; d++) {
    const txs = txByDay.get(d) ?? [];
    let income = 0;
    let expense = 0;
    for (let i = 0; i < txs.length; i++) {
      const amount = txs[i].amount;
      if (amount >= 0) income += amount;
      else expense += -amount;
    }
    const snap = snapByDay.get(d);
    const counts = d === day ? { done: todayTasks, total: tasksTotal } :
      snap ? getHistoricalTaskCounts(snap) : { done: 0, total: 0 };
    const tasksDone = counts.done;
    incomeTotal += income;
    expenseTotal += expense;
    tasksDoneTotal += tasksDone;
    days.push({ day: d, income, expense, tasksDone, tasksTotal: counts.total, transactions: txs });
  }

  // Keluhan yang tuntas di minggu ini = selisih capaian kumulatif tiap hari.
  let complaintsResolvedTotal = 0;
  let prevComplaints: number | null = snapByDay.get(startDay - 1)?.complaintsTotal ?? null;
  for (let d = startDay; d <= lastDay; d++) {
    const cur = d === day ? todayComplaints : snapByDay.get(d)?.complaintsTotal ?? null;
    if (cur === null) continue;
    if (prevComplaints !== null && cur > prevComplaints) complaintsResolvedTotal += cur - prevComplaints;
    prevComplaints = cur;
  }

  // Perubahan rating = rating akhir minggu (atau sekarang) dibanding sebelum minggu ini.
  const baselineRating = snapByDay.get(startDay - 1)?.rating ?? null;
  let endRating: number | null = null;
  if (day >= startDay && day <= endDay) {
    endRating = state.rating;
  } else {
    for (let d = lastDay; d >= startDay; d--) {
      const snap = snapByDay.get(d);
      if (snap) {
        endRating = snap.rating;
        break;
      }
    }
  }
  const ratingChange =
    baselineRating !== null && endRating !== null ? Math.round((endRating - baselineRating) * 100) / 100 : 0;

  const hasData =
    days.some(d => snapByDay.has(d.day)) || incomeTotal > 0 || expenseTotal > 0 || tasksDoneTotal > 0 || complaintsResolvedTotal > 0 || ratingChange !== 0;

  return {
    weekIndex,
    weekNumber: weekIndex + 1,
    startDay,
    endDay,
    isCurrentWeek,
    canGoPrev: offset > -currentWeekIndex,
    canGoNext: offset < 0,
    days,
    incomeTotal,
    expenseTotal,
    tasksDoneTotal,
    complaintsResolvedTotal,
    ratingChange,
    hasData,
    key: `${weekIndex}:${lastDay}:${incomeTotal}:${expenseTotal}:${tasksDoneTotal}:${complaintsResolvedTotal}:${ratingChange}:${days.map(d => `${d.tasksDone}/${d.tasksTotal}`).join(",")}:${hasData}`,
  };
}

/** Compare only finished days with a matching snapshot exactly one week earlier. */
export function compareWeeklyProgress(state: GameState, startDay: number) {
  if (startDay <= REPORT_DAYS || !state.dailyReportHistory?.length) return;
  const days = new Map(state.dailyReportHistory.map(d => [d.day, d]));
  let pairs = 0;
  let tasks = 0;
  let rating = 0;
  for (let d = startDay; d < startDay + REPORT_DAYS && d < state.day; d++) {
    const now = days.get(d);
    const last = days.get(d - REPORT_DAYS);
    if (!now || !last || ![now.rating, last.rating, now.tasksDone, last.tasksDone].every(Number.isFinite)) continue;
    pairs++;
    tasks += now.tasksDone - last.tasksDone;
    rating += now.rating - last.rating;
  }
  if (pairs) return { pairs, tasks, rating: Math.round(100 * rating / pairs) / 100 };
}

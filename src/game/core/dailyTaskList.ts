// Daftar tugas harian di HP Juragan: checklist kegiatan harian kos (sapu halaman,
// siram tanaman, seduh kopi, antar paket). Progres dibaca dari dailyChores yang
// sudah ada dan otomatis ter-reset saat ganti hari. Varian harian, tugas tambahan
// (level & fasilitas), fokus, & tantangan late game diambil dari `dailyTaskVariety.ts`.
// Murni tanpa DOM/Three.js.

import type { DailyReportSnapshot, GameState } from '../../types.ts';
import {
  buildDailyExtraTasks,
  getDailyTaskFocus,
  getDailyTaskFocusOption,
  getDailyTaskVariant,
  isDailyExtraTaskId,
  type DailyExtraTaskId,
  type DailyTaskAnyId,
  type DailyTaskPlanState,
} from './dailyTaskVariety.ts';

export type DailyTaskId = 'sweep' | 'water' | 'coffee' | 'package';

/** Field state yang dibaca ringkasan tugas harian (semua tambahan opsional). */
export type DailyTaskSummaryInput = Pick<GameState, 'day'> & DailyTaskPlanState;

export interface DailyTaskItem {
  id: DailyTaskAnyId;
  icon: string;
  title: string;
  hint: string;
  done: boolean;
  /** P4-01: id varian harian yang dipilih dari rotasi 4 aktivitas (khusus 4 tugas inti). */
  variantId?: string;
  /** P4-01/P4-03: teks bonus varian & fokus (kosong bila tanpa bonus). */
  bonusLabel?: string;
  /** P4-02: true untuk tugas tambahan dari level/fasilitas. */
  extra?: boolean;
}

export interface DailyTaskSummary {
  tasks: readonly DailyTaskItem[];
  doneCount: number;
  total: number;
  /** Persentase selesai 0..100 untuk header & progress bar. */
  percent: number;
  /** Kunci isi — berubah saat progres tugas berubah. */
  key: string;
}

export function isDailyTaskId(value: unknown): value is DailyTaskId {
  return value === 'sweep' || value === 'water' || value === 'coffee' || value === 'package';
}

/** Teks bonus (varian + fokus) untuk satu tugas inti, kosong bila tidak ada bonus. */
function buildBonusLabel(state: DailyTaskSummaryInput, activity: DailyTaskId, day: number): string {
  const variant = getDailyTaskVariant(activity, day);
  const parts: string[] = [];
  if (variant.bonusPct > 0) {
    parts.push(
      variant.bonusBeforeHour > 0
        ? `Bonus +${variant.bonusPct}% (${variant.title}) sebelum ${variant.bonusBeforeHour}.00`
        : `Bonus +${variant.bonusPct}% (${variant.title})`
    );
  }
  const focusOpt = getDailyTaskFocusOption(getDailyTaskFocus(state));
  if (focusOpt.boostedActivities.includes(activity)) {
    parts.push(`Fokus ${focusOpt.label} +${focusOpt.bonusPct}%`);
  }
  return parts.join(' · ');
}

/** Ringkasan checklist tugas harian dari dailyChores hari ini (null = belum ada = reset). */
export function computeDailyTaskSummary(state: DailyTaskSummaryInput): DailyTaskSummary {
  const day = Number.isFinite(state.day) ? Math.max(1, Math.floor(state.day)) : 1;
  const chores = state.dailyChores && state.dailyChores.day === day ? state.dailyChores : null;
  const coffeeCount = Math.max(0, chores?.coffeeSoldCount ?? 0);
  const sweepDone = Boolean(chores?.sweptMorning);
  const waterDone = Boolean(chores?.wateredAfternoon);
  const coffeeDone = coffeeCount > 0;
  const packageDone = Boolean(chores?.codDelivered);

  const sweepVariant = getDailyTaskVariant('sweep', day);
  const waterVariant = getDailyTaskVariant('water', day);
  const coffeeVariant = getDailyTaskVariant('coffee', day);
  const packageVariant = getDailyTaskVariant('package', day);

  const tasks: DailyTaskItem[] = [
    {
      id: 'sweep',
      icon: sweepVariant.icon,
      title: sweepVariant.title,
      hint: sweepVariant.hint,
      done: sweepDone,
      variantId: sweepVariant.id,
      bonusLabel: buildBonusLabel(state, 'sweep', day),
    },
    {
      id: 'water',
      icon: waterVariant.icon,
      title: waterVariant.title,
      hint: waterVariant.hint,
      done: waterDone,
      variantId: waterVariant.id,
      bonusLabel: buildBonusLabel(state, 'water', day),
    },
    {
      id: 'coffee',
      icon: coffeeVariant.icon,
      title: coffeeVariant.title,
      hint: coffeeDone ? 'Kopi hangat sudah ditraktir hari ini ✓' : coffeeVariant.hint,
      done: coffeeDone,
      variantId: coffeeVariant.id,
      bonusLabel: buildBonusLabel(state, 'coffee', day),
    },
    {
      id: 'package',
      icon: packageVariant.icon,
      title: packageVariant.title,
      hint: packageVariant.hint,
      done: packageDone,
      variantId: packageVariant.id,
      bonusLabel: buildBonusLabel(state, 'package', day),
    },
  ];

  const extras = buildDailyExtraTasks(state);
  for (let i = 0; i < extras.length; i++) {
    tasks.push({
      id: extras[i].id,
      icon: extras[i].icon,
      title: extras[i].title,
      hint: extras[i].hint,
      done: extras[i].done,
      extra: true,
    });
  }

  let doneCount = 0;
  for (let i = 0; i < tasks.length; i++) {
    if (tasks[i].done) doneCount++;
  }
  const total = tasks.length;
  const focusId = getDailyTaskFocus(state);
  let extraKey = '';
  for (let i = 0; i < extras.length; i++) extraKey += extras[i].done ? '1' : '0';
  return {
    tasks,
    doneCount,
    total,
    percent: total > 0 ? Math.round((doneCount / total) * 100) : 0,
    key: `${sweepDone ? 1 : 0}${waterDone ? 1 : 0}${coffeeDone ? 1 : 0}${packageDone ? 1 : 0}|${coffeeCount}|${
      chores?.day ?? 0
    }|${sweepVariant.id},${waterVariant.id},${coffeeVariant.id},${packageVariant.id}|${focusId}|${extraKey}`,
  };
}

/**
 * Jumlah tugas harian yang belum selesai hari ini untuk badge kecil di ikon
 * aplikasi Tugas. Ikut reset otomatis saat ganti hari.
 */
export function countPendingDailyTasks(state: DailyTaskSummaryInput): number {
  const summary = computeDailyTaskSummary(state);
  return Math.max(0, summary.total - summary.doneCount);
}

/** Teks toast perayaan kecil saat semua tugas harian tuntas. */
export const DAILY_TASKS_ALL_DONE_TOAST = '🎉 Semua Tugas Harian Tuntas!';

/**
 * True bila semua tugas hari ini sudah beres tapi perayaannya belum dijalankan
 * hari ini. Flag `celebratedAllDone` ikut tersimpan di dailyChores & reset besok.
 */
export function shouldCelebrateDailyTasks(state: DailyTaskSummaryInput): boolean {
  const summary = computeDailyTaskSummary(state);
  if (summary.total === 0 || summary.doneCount < summary.total) return false;
  const chores = state.dailyChores && state.dailyChores.day === state.day ? state.dailyChores : null;
  return !chores?.celebratedAllDone;
}

/** Tandai perayaan hari ini sudah dijalankan supaya tidak terulang di hari yang sama. */
export function markDailyTasksCelebrated(state: DailyTaskSummaryInput): void {
  const chores = state.dailyChores;
  if (chores && chores.day === state.day) chores.celebratedAllDone = true;
}

/** Jumlah hari pada strip riwayat tugas di aplikasi Tugas. */
export const TASK_HISTORY_DAYS = 7;

export interface TaskHistoryDay {
  day: number;
  done: number;
  total: number;
  isToday: boolean;
  /** Ada data tercatat (hari ini atau snapshot riwayat harian hari itu). */
  hasData: boolean;
}

const CORE_IDS: readonly DailyTaskId[] = ['sweep', 'water', 'coffee', 'package'];
const EXTRA_TITLES: Record<DailyExtraTaskId, string> = {
  laundry: 'Layani Laundry', dispenser: 'Isi Galon Bersama',
  pet: 'Main dengan Peliharaan', street: 'Bantu Warga RT 04',
};

/** New snapshots are exact; legacy snapshots can only establish a minimum total. */
export function hasHistoricalTaskDetails(snap: DailyReportSnapshot): boolean {
  return Array.isArray(snap.tasks) && snap.tasks.length > 0 &&
    snap.tasks.every(t => t && typeof t.id === 'string' && typeof t.title === 'string' && typeof t.done === 'boolean');
}

export function getHistoricalTaskDetails(snap: DailyReportSnapshot): NonNullable<DailyReportSnapshot['tasks']> | null {
  if (hasHistoricalTaskDetails(snap) && snap.tasks) return snap.tasks;
  if (!Array.isArray(snap.completedTaskIds)) return null;
  const completed = new Set(snap.completedTaskIds);
  return [
    ...CORE_IDS.map(id => ({ id, title: getDailyTaskVariant(id, snap.day).title, done: completed.has(id) })),
    ...[...completed].filter(isDailyExtraTaskId).map(id => ({ id, title: EXTRA_TITLES[id], done: true })),
  ];
}

export function getHistoricalTaskCounts(snap: DailyReportSnapshot): { done: number; total: number } {
  if (hasHistoricalTaskDetails(snap) && snap.tasks) {
    return { done: snap.tasks.filter(t => t.done).length, total: snap.tasks.length };
  }
  const done = Number.isFinite(snap.tasksDone) ? Math.max(0, Math.floor(snap.tasksDone)) : 0;
  return { done, total: Math.max(done, getHistoricalTaskDetails(snap)?.length ?? CORE_IDS.length) };
}

/**
 * Strip 7 hari terakhir (tertua → hari ini) dari progres tugas hari ini +
 * snapshot dailyChores yang dicatat otomatis saat ganti hari. Murni, tidak
 * mengubah progres hari ini.
 */
export function buildRecentTaskHistory(
  state: Pick<GameState, 'day'> &
    DailyTaskPlanState &
    Partial<Pick<GameState, 'dailyReportHistory'>>
): TaskHistoryDay[] {
  const rawDay = Number.isFinite(state.day) ? state.day : 1;
  const today = Math.max(1, Math.floor(rawDay));
  const summary = computeDailyTaskSummary({ ...state, day: today });
  const total = summary.total || 4;
  const recorded = new Map<number, { done: number; total: number }>();
  const history = state.dailyReportHistory ?? [];
  for (let i = 0; i < history.length; i++) {
    const snap = history[i];
    recorded.set(snap.day, getHistoricalTaskCounts(snap));
  }
  const days: TaskHistoryDay[] = [];
  for (let offset = TASK_HISTORY_DAYS - 1; offset >= 0; offset--) {
    const day = today - offset;
    const isToday = offset === 0;
    if (isToday) {
      days.push({ day, done: summary.doneCount, total, isToday: true, hasData: true });
    } else if (day < 1) {
      days.push({ day, done: 0, total, isToday: false, hasData: false });
    } else {
      const counts = recorded.get(day);
      days.push({ day, done: counts?.done ?? 0, total: counts?.total ?? 0, isToday: false, hasData: counts !== undefined });
    }
  }
  return days;
}

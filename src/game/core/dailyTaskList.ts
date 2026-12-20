// Daftar tugas harian di HP Juragan: checklist kegiatan harian kos (sapu halaman,
// siram tanaman, seduh kopi, antar paket). Progres dibaca dari dailyChores yang
// sudah ada dan otomatis ter-reset saat ganti hari. Murni tanpa DOM/Three.js.

import type { GameState } from '../../types.ts';

export type DailyTaskId = 'sweep' | 'water' | 'coffee' | 'package';

export interface DailyTaskItem {
  id: DailyTaskId;
  icon: string;
  title: string;
  hint: string;
  done: boolean;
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

/** Ringkasan checklist tugas harian dari dailyChores hari ini (null = belum ada = reset). */
export function computeDailyTaskSummary(
  state: Pick<GameState, 'day'> & Partial<Pick<GameState, 'dailyChores'>>
): DailyTaskSummary {
  const chores = state.dailyChores && state.dailyChores.day === state.day ? state.dailyChores : null;
  const coffeeCount = Math.max(0, chores?.coffeeSoldCount ?? 0);
  const sweepDone = Boolean(chores?.sweptMorning);
  const waterDone = Boolean(chores?.wateredAfternoon);
  const coffeeDone = coffeeCount > 0;
  const packageDone = Boolean(chores?.codDelivered);

  const tasks: DailyTaskItem[] = [
    {
      id: 'sweep',
      icon: '🧹',
      title: 'Sapu Halaman',
      hint: 'Ketuk di sini atau sapu halaman pagi (sebelum 14.00)',
      done: sweepDone,
    },
    {
      id: 'water',
      icon: '🌿',
      title: 'Siram Tanaman',
      hint: 'Ketuk di sini atau siram tanaman sore (≥14.00)',
      done: waterDone,
    },
    {
      id: 'coffee',
      icon: '☕',
      title: 'Seduh Kopi',
      hint: coffeeDone ? 'Kopi hangat sudah ditraktir hari ini ✓' : 'Traktir 1 kopi hangat ke penghuni lewat Kamar Kos',
      done: coffeeDone,
    },
    {
      id: 'package',
      icon: '📦',
      title: 'Antar Paket',
      hint: 'Tunggu paket Ojol/COD di gerbang, ambil, lalu antar ke kamar penghuni',
      done: packageDone,
    },
  ];

  let doneCount = 0;
  for (let i = 0; i < tasks.length; i++) {
    if (tasks[i].done) doneCount++;
  }
  const total = tasks.length;
  return {
    tasks,
    doneCount,
    total,
    percent: Math.round((doneCount / total) * 100),
    key: `${sweepDone ? 1 : 0}${waterDone ? 1 : 0}${coffeeDone ? 1 : 0}${packageDone ? 1 : 0}|${coffeeCount}|${chores?.day ?? 0}`,
  };
}

/**
 * Jumlah tugas harian yang belum selesai hari ini (4 dikurangi yang sudah) untuk
 * badge kecil di ikon aplikasi Tugas. Ikut reset otomatis saat ganti hari.
 */
export function countPendingDailyTasks(
  state: Pick<GameState, 'day'> & Partial<Pick<GameState, 'dailyChores'>>
): number {
  const summary = computeDailyTaskSummary(state);
  return Math.max(0, summary.total - summary.doneCount);
}

/** Teks toast perayaan kecil saat keempat tugas harian tuntas. */
export const DAILY_TASKS_ALL_DONE_TOAST = '🎉 Semua Tugas Harian Tuntas!';

/**
 * True bila keempat tugas hari ini sudah beres tapi perayaannya belum dijalankan
 * hari ini. Flag `celebratedAllDone` ikut tersimpan di dailyChores & reset besok.
 */
export function shouldCelebrateDailyTasks(
  state: Pick<GameState, 'day'> & Partial<Pick<GameState, 'dailyChores'>>
): boolean {
  const summary = computeDailyTaskSummary(state);
  if (summary.total === 0 || summary.doneCount < summary.total) return false;
  const chores = state.dailyChores && state.dailyChores.day === state.day ? state.dailyChores : null;
  return !chores?.celebratedAllDone;
}

/** Tandai perayaan hari ini sudah dijalankan supaya tidak terulang di hari yang sama. */
export function markDailyTasksCelebrated(
  state: Pick<GameState, 'day'> & Partial<Pick<GameState, 'dailyChores'>>
): void {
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

/**
 * Strip 7 hari terakhir (tertua → hari ini) dari progres tugas hari ini +
 * snapshot dailyChores yang dicatat otomatis saat ganti hari. Murni, tidak
 * mengubah progres hari ini.
 */
export function buildRecentTaskHistory(
  state: Pick<GameState, 'day'> & Partial<Pick<GameState, 'dailyChores' | 'dailyReportHistory'>>
): TaskHistoryDay[] {
  const rawDay = Number.isFinite(state.day) ? state.day : 1;
  const today = Math.max(1, Math.floor(rawDay));
  const summary = computeDailyTaskSummary({ day: today, dailyChores: state.dailyChores });
  const total = summary.total || 4;
  const recorded = new Map<number, number>();
  const history = state.dailyReportHistory ?? [];
  for (let i = 0; i < history.length; i++) {
    const snap = history[i];
    const done = Math.max(0, Math.min(total, Math.floor(snap.tasksDone)));
    recorded.set(snap.day, done);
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
      const done = recorded.get(day);
      days.push({ day, done: done ?? 0, total, isToday: false, hasData: done !== undefined });
    }
  }
  return days;
}

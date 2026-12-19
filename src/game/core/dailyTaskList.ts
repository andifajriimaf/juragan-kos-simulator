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
      hint: 'Sapu halaman & teras pagi (sebelum 14.00)',
      done: sweepDone,
    },
    {
      id: 'water',
      icon: '🌿',
      title: 'Siram Tanaman',
      hint: 'Siram tanaman & rapikan teras sore (≥14.00)',
      done: waterDone,
    },
    {
      id: 'coffee',
      icon: '☕',
      title: 'Seduh Kopi',
      hint: `Traktir kopi hangat ke penghuni (${Math.min(3, coffeeCount)}/3)`,
      done: coffeeDone,
    },
    {
      id: 'package',
      icon: '📦',
      title: 'Antar Paket',
      hint: 'Antar paket Ojol/COD ke kamar penghuni',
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

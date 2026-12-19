// Pengingat papan pengumuman di dinding teras: satu pengingat paling penting
// hari itu (tagihan jatuh tempo, keluhan aktif, event musim, atau sisa tugas
// harian di aplikasi Tugas). Murni tanpa DOM/Three.js supaya bisa dites dan
// dipakai ulang oleh papan 3D maupun HUD.

import type { GameState } from '../../types.ts';
import { countPendingDailyTasks } from './dailyTaskList.ts';

export type TerraceNoticeKind = 'due' | 'complaint' | 'season' | 'tasks' | 'calm';
/** Aplikasi HP Juragan yang dibuka saat papan pengumuman diketuk. */
export type TerraceNoticeApp = 'billing' | 'wa' | 'rival' | 'tugas' | 'home';

export type TerraceNoticeInput = Pick<GameState, 'rooms'> &
  Partial<Pick<GameState, 'day' | 'activeSeasonEvent' | 'dailyChores'>>;

export interface TerraceNotice {
  kind: TerraceNoticeKind;
  /** Judul besar di papan. */
  title: string;
  /** Keterangan kecil di bawah judul. */
  detail: string;
  app: TerraceNoticeApp;
  /** Kunci isi — berubah hanya saat data pengingat berubah. */
  key: string;
}

/**
 * Pilih satu pengingat terpenting hari ini dengan urutan prioritas:
 * tagihan jatuh tempo -> keluhan aktif -> event musim -> sisa tugas harian -> kalem.
 */
export function computeTerraceNotice(state: TerraceNoticeInput): TerraceNotice {
  let dueCount = 0;
  let complaintCount = 0;
  for (let i = 0; i < state.rooms.length; i++) {
    const tenant = state.rooms[i].tenant;
    if (!tenant) continue;
    if (tenant.rentStatus === 'due' || tenant.rentStatus === 'late') dueCount++;
    if (tenant.complaint && !tenant.complaint.resolved) complaintCount++;
  }

  if (dueCount > 0) {
    return {
      kind: 'due',
      title: 'Tagihan Jatuh Tempo',
      detail: `${dueCount} kamar belum bayar sewa`,
      app: 'billing',
      key: `due:${dueCount}`,
    };
  }

  if (complaintCount > 0) {
    return {
      kind: 'complaint',
      title: 'Ada Keluhan Anak Kos',
      detail: `${complaintCount} keluhan menunggu dicek`,
      app: 'wa',
      key: `complaint:${complaintCount}`,
    };
  }

  const ev = state.activeSeasonEvent;
  if (ev && ev.kind !== 'normal' && !(ev.kind === 'lebaran' && ev.thrPaid)) {
    return {
      kind: 'season',
      title: ev.label,
      detail: 'Event musim sedang berlangsung',
      app: 'rival',
      key: `season:${ev.kind}:${ev.label}:${ev.dayStarted}`,
    };
  }

  const day = typeof state.day === 'number' && Number.isFinite(state.day) ? Math.max(1, Math.floor(state.day)) : 1;
  const pendingTasks = countPendingDailyTasks({ day, dailyChores: state.dailyChores });
  if (pendingTasks > 0) {
    return {
      kind: 'tasks',
      title: `${pendingTasks} Tugas Harian Tersisa`,
      detail: 'Ayo tuntaskan di aplikasi Tugas',
      app: 'tugas',
      key: `tasks:${pendingTasks}`,
    };
  }

  return {
    kind: 'calm',
    title: 'Semua Aman Hari Ini',
    detail: 'Tidak ada tagihan atau keluhan',
    app: 'home',
    key: 'calm',
  };
}

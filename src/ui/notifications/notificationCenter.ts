// Pusat notifikasi: antrean berprioritas, dedupe, penggabungan pemasukan,
// riwayat yang bisa dibuka ulang. Murni (tanpa DOM/Three.js) & nol alokasi di
// loop render: `tickNotificationCenter` mengisi array output yang dipakai ulang.

import type { NotificationAction } from './notificationActions.ts';
import { classifyNotificationAction } from './notificationActions.ts';

export type NotificationLevel = 'sukses' | 'info' | 'peringatan' | 'mendesak' | 'kritis' | 'pencapaian';

export interface NotificationEntry {
  id: number;
  level: NotificationLevel;
  message: string;
  atMs: number;
  shownAtMs: number;
  /** Label pemasukan (untuk penggabungan notifikasi pemasukan serentak). */
  incomeLabel?: string;
  incomeCount?: number;
  incomeTotal?: number;
  /** D-32: tindakan terkait (aplikasi HP tujuan) untuk notifikasi penting. */
  action?: NotificationAction;
}

export interface NotificationCenter {
  readonly unreadImportant: boolean;
  readonly pendingImportant: Set<NotificationEntry>;
  nextId: number;
  queue: NotificationEntry[];
  active: NotificationEntry[];
  history: NotificationEntry[];
  lastMsg: string;
  lastMsgAt: number;
  lastShownAt: number;
  lastIncomeAt: number;
}

/** Maksimal toast yang tampil bersamaan; sisanya antre. */
export const MAX_ACTIVE_TOASTS = 2;
/** Jarak minimum antar toast yang muncul (ms). */
export const TOAST_MIN_GAP_MS = 350;
/** Lama toast tampil sebelum hilang sendiri (ms). */
export const TOAST_VISIBLE_MS = 2800;
/** Pesan sama dalam jendela ini tidak diulang. */
export const DEDUPE_WINDOW_MS = 5000;
/** Notifikasi pemasukan dalam jendela ini digabung jadi satu. */
export const INCOME_MERGE_WINDOW_MS = 8000;
/** Batas riwayat notifikasi yang disimpan. */
export const HISTORY_LIMIT = 30;

export function createNotificationCenter(): NotificationCenter {
  return {
    pendingImportant: new Set(),
    get unreadImportant() { return this.pendingImportant.size > 0; },
    nextId: 1,
    queue: [],
    active: [],
    history: [],
    lastMsg: '',
    lastMsgAt: -1e9,
    lastShownAt: -1e9,
    lastIncomeAt: -1e9,
  };
}

/** Kosongkan antrean, aktif, & riwayat notifikasi saat mulai run baru atau memuat save lain. */
export function resetNotificationCenter(center: NotificationCenter): void {
  center.pendingImportant.clear();
  center.nextId = 1;
  center.queue.length = 0;
  center.active.length = 0;
  center.history.length = 0;
  center.lastMsg = '';
  center.lastMsgAt = -1e9;
  center.lastShownAt = -1e9;
  center.lastIncomeAt = -1e9;
}

function rememberHistory(center: NotificationCenter, entry: NotificationEntry): void {
  center.history.unshift(entry);
  if (isBannerLevel(entry.level) || entry.level === 'mendesak') center.pendingImportant.add(entry);
  if (center.history.length > HISTORY_LIMIT) {
    const expired = center.history.pop();
    if (expired) center.pendingImportant.delete(expired);
  }
}

/** Membaca chat tidak menghapus riwayat atau peringatan aplikasi lain. */
export function markWaNoticesRead(center: NotificationCenter, roomId: number, hasUnreadWa: boolean): void {
  for (const entry of center.pendingImportant) {
    const action = entry.action;
    if (action?.app !== 'wa') continue;
    // Peringatan WA tanpa nomor kamar baru bisa dianggap selesai setelah semua chat dibaca.
    if (action.roomId === roomId || (action.roomId === undefined && !hasUnreadWa)) {
      center.pendingImportant.delete(entry);
    }
  }
}

/** Tambah notifikasi baru; pesan sama dalam 5 dtk atau mentok antrean → ditolak. */
export function pushNotification(
  center: NotificationCenter,
  level: NotificationLevel,
  message: string,
  nowMs: number,
  dedupe = true
): NotificationEntry | null {
  if (!message) return null;
  // Compare across interleaved messages; never suppress a severity escalation.
  if (dedupe && center.history.some(e =>
    e.level === level && e.message === message &&
    nowMs >= e.atMs && nowMs - e.atMs < DEDUPE_WINDOW_MS
  )) return null;
  center.lastMsg = message;
  center.lastMsgAt = nowMs;
  const action = classifyNotificationAction(level, message);
  const entry: NotificationEntry = {
    id: center.nextId++,
    level,
    message,
    atMs: nowMs,
    shownAtMs: 0,
    ...(action ? { action } : {}),
  };
  // Keep the newest routine notices under bursts. Never discard payments or alerts.
  if (level === 'info' && !action && center.queue.length >= 4) {
    const stale = center.queue.findIndex(e => e.level === 'info' && !e.incomeLabel && !e.action);
    if (stale >= 0) center.queue.splice(stale, 1);
  }
  center.queue.push(entry);
  rememberHistory(center, entry);
  return entry;
}

/**
 * Notifikasi pemasukan: kalau ada pemasukan lain yang belum sempat tampil
 * (masih di antrean) dalam 8 dtk terakhir, digabung jadi satu baris
 * (mis. "3 Sewa masuk +Rp 1.500.000").
 */
export function pushIncomeNotification(
  center: NotificationCenter,
  incomeLabel: string,
  amount: number,
  nowMs: number,
  formatMoney: (amount: number) => string
): NotificationEntry | null {
  if (nowMs - center.lastIncomeAt <= INCOME_MERGE_WINDOW_MS) {
    for (let i = 0; i < center.queue.length; i++) {
      const e = center.queue[i];
      if (e.incomeLabel !== incomeLabel) continue;
      e.incomeCount = (e.incomeCount ?? 1) + 1;
      e.incomeTotal = (e.incomeTotal ?? amount) + amount;
      e.message = `${e.incomeCount} ${incomeLabel} masuk +${formatMoney(e.incomeTotal)}`;
      e.atMs = nowMs;
      center.lastIncomeAt = nowMs;
      return e;
    }
  }
  const entry = pushNotification(center, 'sukses', `${incomeLabel} masuk +${formatMoney(amount)}`, nowMs, false);
  if (!entry) return null;
  entry.incomeLabel = incomeLabel;
  entry.incomeCount = 1;
  entry.incomeTotal = amount;
  center.lastIncomeAt = nowMs;
  return entry;
}

/**
 * Majukan antrean: buang toast yang sudah waktunya hilang, lalu keluarkan
 * entri baru (maks 2 aktif, jeda 350ms) ke `out` (array yang dipakai ulang).
 */
export function tickNotificationCenter(
  center: NotificationCenter,
  nowMs: number,
  out: NotificationEntry[]
): void {
  out.length = 0;
  for (let i = center.active.length - 1; i >= 0; i--) {
    if (nowMs - center.active[i].shownAtMs >= TOAST_VISIBLE_MS) center.active.splice(i, 1);
  }
  while (
    center.active.length < MAX_ACTIVE_TOASTS &&
    center.queue.length > 0 &&
    nowMs - center.lastShownAt >= TOAST_MIN_GAP_MS
  ) {
    const next = center.queue.shift();
    if (!next) break;
    next.shownAtMs = nowMs;
    center.active.push(next);
    center.lastShownAt = nowMs;
    out.push(next);
  }
}

/** Riwayat terbaru yang bisa dibuka kembali (maks 10 tampil di panel). */
export function recentHistory(center: NotificationCenter, limit = 10): NotificationEntry[] {
  return center.history.slice(0, limit);
}

/** Buka ulang notifikasi dari riwayat: masukkan lagi ke antrean depan. */
export function reopenNotification(center: NotificationCenter, id: number, nowMs: number): NotificationEntry | null {
  for (const e of center.active) if (e.id === id) return null;
  for (const e of center.queue) if (e.id === id) return e;
  const idx = center.history.findIndex((e) => e.id === id);
  if (idx < 0) return null;
  const entry = center.history[idx];
  entry.atMs = nowMs;
  center.queue.unshift(entry);
  return entry;
}

/** Tingkat yang ditampilkan sebagai banner atas (bukan toast biasa). */
export function isBannerLevel(level: NotificationLevel): boolean {
  return level === 'peringatan' || level === 'kritis';
}

/** Tingkat yang layak masuk riwayat & tombol "buka lagi". */
export function isImportantLevel(level: NotificationLevel): boolean {
  return level !== 'info';
}

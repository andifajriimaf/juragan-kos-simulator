// Transaksi pergantian hari yang tahan crash (FINAL-01 & FINAL-02):
// - Snapshot state terakhir yang valid diambil SEBELUM satu pun mutasi hari berjalan.
// - Save yang dipaksa saat hari masih berganti (pagehide/background/pause) menulis snapshot
//   itu, bukan state setengah jadi → progres penting tidak hilang saat crash.
// - Bila satu fase gagal: state di-rollback ke snapshot, kegagalan dicatat, lalu dicoba ulang
//   sekali; hasil akhir dicocokkan (hari maju tepat 1, saldo/rating valid) sebelum ditutup.
// - Penanda kecil di kunci localStorage sendiri mendeteksi crash di tengah ganti hari.
// Modul murni tanpa DOM/Three.js supaya bisa diuji dengan storage tiruan.

import type { GameState } from '../../types.ts';
import { isPlausibleGameState } from './saveManager.ts';

export const DAY_TX_KEY = 'juragan_kos_day_tx_v1';
/** Percobaan pertama + satu percobaan ulang otomatis saat satu fase gagal. */
export const MAX_DAY_ADVANCE_ATTEMPTS = 2;

export interface DayTxStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface DayAdvanceTransaction {
  /** Hari terakhir yang valid sebelum perubahan hari dimulai. */
  readonly prevDay: number;
  /** JSON state terakhir yang valid (snapshot sebelum perubahan hari). */
  readonly snapshotJson: string;
  readonly startedAt: number;
  /** Jumlah percobaan yang sudah dimulai (1 = percobaan pertama). */
  readonly attempts: number;
  /** Fase yang sudah selesai pada percobaan berjalan. */
  readonly phasesDone: number;
  readonly failedPhase: number | null;
  readonly lastError: string | null;
}

export type DayTxStatus = 'running' | 'failed' | 'rolled_back';

export interface PersistedDayTx {
  prevDay: number;
  startedAt: number;
  attempts: number;
  phasesDone: number;
  status: DayTxStatus;
  error?: string;
}

export type DayTxFailureAction = 'retry' | 'rollback';

export interface DayAdvanceFailurePlan {
  readonly action: DayTxFailureAction;
  readonly tx: DayAdvanceTransaction;
  /** State snapshot yang siap dipakai ulang (null bila snapshot rusak). */
  readonly restored: GameState | null;
  readonly errorMessage: string;
}

export interface DayAdvanceVerification {
  readonly ok: boolean;
  readonly reason?: string;
}

export type DayTxRecoveryKind = 'none' | 'unfinished_pre_day' | 'completed_after_save' | 'unexpected';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function safeDay(day: number): number {
  return Number.isFinite(day) ? Math.max(1, Math.floor(day)) : 1;
}

export function errorToMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Ambil snapshot state terakhir yang valid SEBELUM perubahan hari dimulai. */
export function createDayAdvanceTransaction(state: GameState, nowMs = Date.now()): DayAdvanceTransaction {
  const safeNow = Number.isFinite(nowMs) ? nowMs : Date.now();
  return {
    prevDay: safeDay(state.day),
    snapshotJson: JSON.stringify(state),
    startedAt: safeNow,
    attempts: 1,
    phasesDone: 0,
    failedPhase: null,
    lastError: null,
  };
}

/** Parse snapshot kembali menjadi state yang valid (null bila JSON rusak/tidak masuk akal). */
export function restoreDayAdvanceSnapshot(snapshotJson: string): GameState | null {
  try {
    const parsed: unknown = JSON.parse(snapshotJson);
    if (!isPlausibleGameState(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** Tandai satu fase selesai pada percobaan berjalan. */
export function recordDayAdvancePhase(
  tx: DayAdvanceTransaction,
  phase: number
): DayAdvanceTransaction {
  if (!Number.isFinite(phase) || phase < 0) return tx;
  const phasesDone = Math.max(tx.phasesDone, Math.floor(phase) + 1);
  if (phasesDone === tx.phasesDone) return tx;
  return { ...tx, phasesDone };
}

/** Masih boleh mencoba ulang otomatis? */
export function canRetryDayAdvance(tx: DayAdvanceTransaction): boolean {
  return tx.attempts < MAX_DAY_ADVANCE_ATTEMPTS;
}

/**
 * Rencanakan penanganan kegagalan satu fase:
 * - percobaan pertama gagal & snapshot valid → 'retry' (state dikembalikan lalu ulang dari fase 0)
 * - percobaan terakhir gagal / snapshot rusak → 'rollback' (kembali ke kondisi sebelum ganti hari)
 */
export function planDayAdvanceFailure(
  tx: DayAdvanceTransaction,
  phase: number,
  error: unknown
): DayAdvanceFailurePlan {
  const errorMessage = errorToMessage(error);
  const retry = canRetryDayAdvance(tx);
  const nextTx: DayAdvanceTransaction = {
    ...tx,
    attempts: retry ? tx.attempts + 1 : tx.attempts,
    phasesDone: 0,
    failedPhase: Number.isFinite(phase) ? Math.max(0, Math.floor(phase)) : 0,
    lastError: errorMessage,
  };
  const restored = restoreDayAdvanceSnapshot(nextTx.snapshotJson);
  return { action: retry && restored ? 'retry' : 'rollback', tx: nextTx, restored, errorMessage };
}

/** Cocokkan hasil akhir ganti hari dengan transaksinya sebelum hari ditutup/disimpan. */
export function verifyDayAdvanceResult(
  tx: DayAdvanceTransaction,
  state: GameState
): DayAdvanceVerification {
  if (!Number.isFinite(state.day) || state.day !== tx.prevDay + 1) {
    return { ok: false, reason: `Hari tidak maju tepat 1 (${tx.prevDay} → ${String(state.day)})` };
  }
  if (!Number.isFinite(state.money)) return { ok: false, reason: 'Saldo jadi tidak valid' };
  if (!Number.isFinite(state.rating)) return { ok: false, reason: 'Rating jadi tidak valid' };
  if (!Array.isArray(state.rooms) || state.rooms.length === 0) {
    return { ok: false, reason: 'Daftar kamar jadi kosong' };
  }
  if (typeof state.kosName !== 'string' || state.kosName.trim().length === 0) {
    return { ok: false, reason: 'Nama kos jadi kosong' };
  }
  return { ok: true };
}

/**
 * State yang aman ditulis ke save: saat hari masih berganti tulis snapshot terakhir yang
 * valid (bukan state setengah jadi); di luar transisi tulis state berjalan apa adanya.
 */
export function resolveStateForConsistentSave(
  isAdvancing: boolean,
  tx: DayAdvanceTransaction | null,
  liveState: GameState
): GameState {
  if (!isAdvancing || !tx) return liveState;
  return restoreDayAdvanceSnapshot(tx.snapshotJson) ?? liveState;
}

function toPersisted(tx: DayAdvanceTransaction, status: DayTxStatus): PersistedDayTx {
  const out: PersistedDayTx = {
    prevDay: tx.prevDay,
    startedAt: tx.startedAt,
    attempts: tx.attempts,
    phasesDone: tx.phasesDone,
    status,
  };
  if (tx.lastError) out.error = tx.lastError;
  return out;
}

export function writeDayTxMarker(
  storage: DayTxStorage,
  tx: DayAdvanceTransaction,
  status: DayTxStatus
): void {
  try {
    storage.setItem(DAY_TX_KEY, JSON.stringify(toPersisted(tx, status)));
  } catch {
    /* kuota penuh / storage diblokir: penanda hanya bonus diagnosa, jangan gagalkan ganti hari */
  }
}

export function readDayTxMarker(storage: DayTxStorage): PersistedDayTx | null {
  try {
    const raw = storage.getItem(DAY_TX_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    if (typeof parsed.prevDay !== 'number' || !Number.isFinite(parsed.prevDay)) return null;
    if (typeof parsed.startedAt !== 'number' || !Number.isFinite(parsed.startedAt)) return null;
    const attempts = typeof parsed.attempts === 'number' && Number.isFinite(parsed.attempts) ? parsed.attempts : 1;
    const phasesDone =
      typeof parsed.phasesDone === 'number' && Number.isFinite(parsed.phasesDone) ? parsed.phasesDone : 0;
    const status: DayTxStatus =
      parsed.status === 'failed' || parsed.status === 'rolled_back' ? parsed.status : 'running';
    const out: PersistedDayTx = {
      prevDay: parsed.prevDay,
      startedAt: parsed.startedAt,
      attempts,
      phasesDone,
      status,
    };
    if (typeof parsed.error === 'string' && parsed.error) out.error = parsed.error;
    return out;
  } catch {
    return null;
  }
}

export function clearDayTxMarker(storage: DayTxStorage): void {
  try {
    storage.removeItem(DAY_TX_KEY);
  } catch {
    /* abaikan */
  }
}

/**
 * Saat aplikasi dibuka lagi: cocokkan penanda transaksi dengan hari pada save.
 * - 'unfinished_pre_day' → crash sebelum ganti hari selesai; save berisi snapshot valid (hari lama).
 * - 'completed_after_save' → ganti hari sempat tersimpan; aman.
 * - 'unexpected' → hari pada save tidak sesuai transaksi (catat ke log error).
 */
export function classifyDayTxRecovery(
  marker: PersistedDayTx | null,
  savedDay: number | null
): DayTxRecoveryKind {
  if (!marker) return 'none';
  if (marker.status === 'rolled_back') return 'none';
  if (savedDay === null || !Number.isFinite(savedDay)) return 'unexpected';
  if (savedDay === marker.prevDay) return 'unfinished_pre_day';
  if (savedDay === marker.prevDay + 1) return 'completed_after_save';
  return 'unexpected';
}

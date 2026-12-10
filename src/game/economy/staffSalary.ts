// Negosiasi gaji staf (Kang Ujang & Mbak Rini).
// Gaji dipotong tiap siklus tagihan 10 hari dan bisa dinaikkan (moral naik →
// bonus rating harian) atau diturunkan (hemat kas, tapi staf bisa menolak & mogok).
// Bebas dependency DOM/THREE supaya bisa diuji dengan state tiruan.

import { ECONOMY_CONFIG } from '../../data/economyConfig.ts';
import type { GameState, StaffId } from '../../types.ts';

export interface StaffSalaryConfig {
  id: StaffId;
  label: string;
  /** Gaji awal saat staf direkrut */
  base: number;
  /** Batas bawah & atas yang masih masuk akal untuk ditawarkan */
  min: number;
  max: number;
}

export const STAFF_SALARY: Record<StaffId, StaffSalaryConfig> = {
  ujang: {
    id: 'ujang',
    label: 'Kang Ujang',
    base: ECONOMY_CONFIG.staff.kangUjangMonthlySalary,
    min: 300_000,
    max: 900_000,
  },
  rini: {
    id: 'rini',
    label: 'Mbak Rini',
    base: ECONOMY_CONFIG.staff.mbakRiniMonthlySalary,
    min: 350_000,
    max: 1_000_000,
  },
};

export const STAFF_MORALE_DEFAULT = 60;
export const STAFF_MORALE_MIN = 0;
export const STAFF_MORALE_MAX = 100;
/** Cooldown negosiasi gaji per staf (hari) agar moral tidak bisa di-spam dalam 1 hari */
export const STAFF_NEGOTIATION_COOLDOWN_DAYS = 7;

/** Bagian GameState yang dipakai modul ini */
export type StaffState = Pick<
  GameState,
  'staffSalary' | 'staffMorale' | 'staffStrikeDays' | 'staffSalaryNegotiatedDay' | 'risk'
>;

/** Tawaran gaji dibulatkan ke Rp 10.000 dan dijepit ke rentang wajar staf */
export function clampSalary(id: StaffId, value: number): number {
  const cfg = STAFF_SALARY[id];
  if (!Number.isFinite(value)) return cfg.base;
  const rounded = Math.round(value / 10_000) * 10_000;
  return Math.max(cfg.min, Math.min(cfg.max, rounded));
}

export function getStaffSalary(state: StaffState, id: StaffId): number {
  const stored = state.staffSalary?.[id];
  return typeof stored === 'number' && stored > 0 ? stored : STAFF_SALARY[id].base;
}

export function getStaffMorale(state: StaffState, id: StaffId): number {
  const stored = state.staffMorale?.[id];
  if (typeof stored !== 'number') return STAFF_MORALE_DEFAULT;
  return Math.max(STAFF_MORALE_MIN, Math.min(STAFF_MORALE_MAX, Math.round(stored)));
}

export function setStaffSalary(state: StaffState, id: StaffId, value: number): void {
  state.staffSalary = { ...(state.staffSalary ?? {}), [id]: clampSalary(id, value) };
}

export function setStaffMorale(state: StaffState, id: StaffId, value: number): number {
  const next = Math.max(STAFF_MORALE_MIN, Math.min(STAFF_MORALE_MAX, Math.round(value)));
  state.staffMorale = { ...(state.staffMorale ?? {}), [id]: next };
  return next;
}

/** Pilihan tawaran di UI: turun 10%, tetap, naik 10%, naik 25% */
export function salaryOfferOptions(id: StaffId, current: number): number[] {
  const values = [-0.1, 0, 0.1, 0.25].map((pct) => clampSalary(id, current * (1 + pct)));
  return [...new Set(values)];
}

export type SalaryOfferReason = 'naik' | 'tetap' | 'turun' | 'ditolak';

export interface SalaryOfferResult {
  accepted: boolean;
  /** Gaji setelah negosiasi (gaji lama kalau tawarannya ditolak) */
  salary: number;
  morale: number;
  moraleDelta: number;
  reason: SalaryOfferReason;
}

/**
 * Ajukan tawaran gaji ke staf.
 * - Naik: selalu diterima, moral naik sebanding kenaikannya.
 * - Tetap: diterima tanpa perubahan.
 * - Turun: makin besar potongannya (dan makin rendah moralnya), makin besar
 *   peluang ditolak. Kalau ditolak, gaji tidak berubah tapi moral ikut turun.
 */
export function applySalaryOffer(
  state: StaffState,
  id: StaffId,
  offer: number,
  random: () => number = Math.random
): SalaryOfferResult {
  const current = getStaffSalary(state, id);
  const morale = getStaffMorale(state, id);
  const next = clampSalary(id, offer);
  const deltaPct = current > 0 ? (next - current) / current : 0;

  if (deltaPct > 0) {
    const moraleDelta = Math.min(40, Math.max(1, Math.round(deltaPct * 120)));
    const moraleAfter = setStaffMorale(state, id, morale + moraleDelta);
    setStaffSalary(state, id, next);
    return { accepted: true, salary: next, morale: moraleAfter, moraleDelta, reason: 'naik' };
  }

  if (deltaPct === 0) {
    return { accepted: true, salary: current, morale, moraleDelta: 0, reason: 'tetap' };
  }

  const drop = -deltaPct;
  const refusalRisk = Math.min(0.85, drop * 3 + (morale < 50 ? 0.3 : 0));
  if (random() < refusalRisk) {
    const moraleAfter = setStaffMorale(state, id, morale - 6);
    return { accepted: false, salary: current, morale: moraleAfter, moraleDelta: -6, reason: 'ditolak' };
  }

  const moraleDelta = -Math.min(30, Math.max(3, Math.round(drop * 90)));
  const moraleAfter = setStaffMorale(state, id, morale + moraleDelta);
  setStaffSalary(state, id, next);
  return { accepted: true, salary: next, morale: moraleAfter, moraleDelta, reason: 'turun' };
}

/** Bonus rating harian dari moral staf (moral tinggi = kerja lebih rapi & ramah) */
export function staffProductivityRatingBonus(state: StaffState, id: StaffId): number {
  const morale = getStaffMorale(state, id);
  if (morale >= 85) return 0.03;
  if (morale >= 65) return 0.01;
  return 0;
}

/** Cek apakah staf boleh dinegosiasi gajinya hari ini (cooldown per staf) */
export function canNegotiateStaffSalary(
  state: StaffState,
  id: StaffId,
  day: number
): { allowed: boolean; daysLeft: number } {
  const lastDay = state.staffSalaryNegotiatedDay?.[id];
  if (typeof lastDay !== 'number' || !Number.isFinite(lastDay)) {
    return { allowed: true, daysLeft: 0 };
  }
  const elapsed = day - lastDay;
  if (elapsed >= STAFF_NEGOTIATION_COOLDOWN_DAYS) {
    return { allowed: true, daysLeft: 0 };
  }
  return { allowed: false, daysLeft: Math.max(1, STAFF_NEGOTIATION_COOLDOWN_DAYS - elapsed) };
}

/** Catat hari negosiasi gaji staf */
export function markStaffSalaryNegotiated(state: StaffState, id: StaffId, day: number): void {
  state.staffSalaryNegotiatedDay = { ...(state.staffSalaryNegotiatedDay ?? {}), [id]: day };
}

/** Cek apakah staf tertentu sedang mogok hari ini (mogok individu atau mogok global gagal bayar) */
export function isStaffOnStrike(state: StaffState, id: StaffId, day: number): boolean {
  const globalStrikeUntil = state.risk?.staffStrikeUntilDay ?? 0;
  if (day <= globalStrikeUntil) return true;
  const personalStrikeUntil = state.staffStrikeDays?.[id] ?? 0;
  return day <= personalStrikeUntil;
}

/** Set mogok khusus satu staf tanpa menghentikan staf lainnya */
export function setStaffStrikeUntil(state: StaffState, id: StaffId, untilDay: number): void {
  state.staffStrikeDays = { ...(state.staffStrikeDays ?? {}), [id]: untilDay };
}

/** Peluang staf tidak masuk kerja karena moralnya rendah */
export function staffStrikeChance(state: StaffState, id: StaffId): number {
  const morale = getStaffMorale(state, id);
  if (morale >= 60) return 0;
  if (morale >= 40) return 0.05;
  if (morale >= 25) return 0.15;
  return 0.35;
}

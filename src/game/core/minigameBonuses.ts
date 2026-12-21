// Aturan pure untuk Mini-Game Servis 4 Detik (#36) & Mini-Game Lipat & Setrika Kilat (#42).

export const QUICK_REPAIR_DURATION_SEC = 4.0;
export const QUICK_REPAIR_PERFECT_DISCOUNT = 0.4;

/**
 * Hitung biaya servis akhir:
 * - Sempurna di mini-game 4 detik -> hemat 40% (dibulatkan ke ribuan terdekat)
 * - Bayar instan / biasa -> biaya penuh
 */
export function computeRepairCostWithTiming(baseCost: number, isPerfect: boolean): number {
  const safe = Math.max(0, Math.round(baseCost));
  if (!isPerfect) return safe;
  return Math.max(0, Math.round((safe * (1 - QUICK_REPAIR_PERFECT_DISCOUNT)) / 1_000) * 1_000);
}

export const LAUNDRY_FOLD_DURATION_SEC = 4.0;
export const LAUNDRY_FOLD_TARGET_HITS = 3;
export const LAUNDRY_RAPI_EKSTRA_TIP = 3_000;
export const LAUNDRY_RAPI_EKSTRA_RATING = 0.04;

export interface LaundryFoldResult {
  readonly rapiEkstra: boolean;
  readonly tipBonus: number;
  readonly ratingBonus: number;
  readonly badgeLabel: string | null;
}

/** Evaluasi hasil mini-game Lipat & Setrika Kilat (3 ketukan ritme dalam 4 detik). */
export function evaluateLaundryFoldResult(hits: number, elapsedSec: number): LaundryFoldResult {
  const rapiEkstra = hits >= LAUNDRY_FOLD_TARGET_HITS && elapsedSec <= LAUNDRY_FOLD_DURATION_SEC + 0.05;
  return {
    rapiEkstra,
    tipBonus: rapiEkstra ? LAUNDRY_RAPI_EKSTRA_TIP : 0,
    ratingBonus: rapiEkstra ? LAUNDRY_RAPI_EKSTRA_RATING : 0,
    badgeLabel: rapiEkstra ? '✨ Rapi Ekstra' : null,
  };
}

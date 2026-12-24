import { BILLING_CYCLE_DAYS } from '../../data/economyConfig.ts';
import type { GameState } from '../../types.ts';

export interface MonthlyCareProgress {
  month: number;
  qualifyingDays: number;
  lastDay: number;
  badges: number;
}
export const MONTHLY_CARE_TARGET = 5;

export function getMonthlyCareProgress(state: GameState): MonthlyCareProgress {
  const month = Math.floor((Math.max(1, state.day) - 1) / BILLING_CYCLE_DAYS) + 1;
  const saved = state.monthlyCare;
  return saved?.month === month ? saved : { month, qualifyingDays: 0, lastDay: 0, badges: saved?.badges ?? 0 };
}

/** Evaluate once per completed in-game day, before the day counter advances. */
export function recordMonthlyCareDay(state: GameState): boolean {
  const progress = getMonthlyCareProgress(state);
  state.monthlyCare = progress;
  if (progress.lastDay >= state.day) return false;
  progress.lastDay = state.day;
  const occupied = state.rooms.filter(room => room.tenant);
  if (!occupied.length || state.rating < 3 || occupied.some(room => (room.tenant?.satisfaction ?? 72) < 70)) return false;
  if (progress.qualifyingDays >= MONTHLY_CARE_TARGET) return false;
  progress.qualifyingDays++;
  if (progress.qualifyingDays === MONTHLY_CARE_TARGET) {
    progress.badges++;
    return true;
  }
  return false;
}

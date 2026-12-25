import type { GameState } from '../../types.ts';

export interface RunStats {
  activeSeconds: number;
  bestRating: number;
  transactions: number;
  trackingSinceDay: number;
}

function ensureRunStats(state: GameState): RunStats {
  return state.runStats ??= { activeSeconds: 0, bestRating: state.rating, transactions: 0, trackingSinceDay: state.day };
}

export function recordRunActivity(state: GameState, seconds: number): void {
  const stats = ensureRunStats(state);
  if (Number.isFinite(seconds) && seconds > 0) stats.activeSeconds += Math.min(0.25, seconds);
  stats.bestRating = Math.max(stats.bestRating, state.rating);
}

export function recordRunTransaction(state: GameState, amount: number): void {
  if (Number.isFinite(amount) && amount !== 0) ensureRunStats(state).transactions++;
}

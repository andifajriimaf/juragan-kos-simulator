import type { GameState } from '../../types.ts';

export const CAT_MEALS = 3;

export function visitsUnlocked(state: GameState): boolean {
  return !state.hasPetCat && Boolean(state.story?.claimedChapters?.includes(4));
}

export function catVisiting(state: GameState): boolean {
  return visitsUnlocked(state) && state.timeOfDay >= 16 && state.timeOfDay < 20;
}

export function normalizeCatVisits(state: GameState): void {
  const visit = state.catVisits;
  if (state.hasPetCat || !visit || !Number.isSafeInteger(visit.meals) || visit.meals < 1 ||
      visit.meals > CAT_MEALS || !Number.isSafeInteger(visit.lastDay) ||
      visit.lastDay < visit.meals || visit.lastDay > state.day) delete state.catVisits;
}

export function canInviteCat(state: GameState): boolean {
  return catVisiting(state) && state.catVisits?.meals === CAT_MEALS;
}

export function catPrompt(state: GameState): string {
  if (state.hasPetCat) return `Elus ${state.petCatName || 'Kucing'} (Kucing Kos)`;
  if (canInviteCat(state)) return 'Ajak Oyen menetap';
  if (state.catVisits?.lastDay === state.day) return 'Sapa Oyen';
  return `Beri makan Oyen · ${state.catVisits?.meals ?? 0}/${CAT_MEALS}`;
}

export function shareCatMeal(state: GameState): 'away' | 'full' | 'fed' | 'invite' {
  if (!catVisiting(state)) return 'away';
  if (canInviteCat(state)) return 'invite';
  if (state.catVisits?.lastDay === state.day) return 'full';
  state.catVisits = { meals: (state.catVisits?.meals ?? 0) + 1, lastDay: state.day };
  return 'fed';
}

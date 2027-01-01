import type { GameState } from '../types.ts';

/** Dialog gerbang, pengakuan lewat milestone, dan akuisisi bisa terjadi dalam urutan berbeda. */
export function rivalrySettled(state: GameState): boolean {
  const story = state.story;
  return Boolean(story?.kosMelatiBought || story?.kosMelatiDefeated ||
    (story?.rivalSomadStage ?? 0) >= 3 || story?.seenMilestones?.includes('rival_act3_defeat'));
}

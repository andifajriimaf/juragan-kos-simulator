import type { GameState } from '../../types.ts';
import { areAllChaptersClaimed } from './endgameGoals.ts';
import { ensureStoryProgress } from '../../story/story.ts';

/** Called once after overnight settlement. Optional goal, never penalizes cash. */
export function tickEndgameService(state: GameState): string | null {
  if (state.testMode || !areAllChaptersClaimed(state)) return null;
  const sp = ensureStoryProgress(state);
  const before = sp.endgameService;
  if (before && before.day >= state.day) return null;
  const occupants = state.rooms.filter(r => r.tenant);
  const healthy = occupants.length >= 10 && state.rating >= 4.5 && state.money >= 0
    && occupants.every(r => (r.tenant?.satisfaction ?? 0) >= 70);
  const streak = healthy ? (before?.day === state.day - 1 ? before.streak : 0) + 1 : 0;
  sp.endgameService = { day: state.day, streak, best: Math.max(streak, before?.best ?? 0) };
  if (streak === 7) return '🌟 Pak RT mengapresiasi tujuh hari pelayanan kos yang konsisten.';
  if (streak === 30) return '🏆 30 Hari Kos Teladan! Proyek Rumah Belajar RT 04 sekarang bisa didanai lewat HP → Tugas.';
  return null;
}

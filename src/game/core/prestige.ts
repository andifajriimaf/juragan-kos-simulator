import type { GameState } from '../../types.ts';
import { createInitialState } from '../save/saveState.ts';
import { getDifficulty } from './difficulty.ts';
import { ensureStoryProgress } from '../../story/story.ts';

const SUCCESS_ENDINGS = ['emas', 'seimbang', 'bisnis', 'sahabat'];
const SCENARIOS = ['renovasi', 'komunitas', 'usaha'] as const;

export function getPrestigeEligibility(state: GameState): { ok: boolean; reason: string } {
  if (state.testMode) return { ok: false, reason: 'Prestige tidak tersedia di Mode Tes.' };
  if (!state.upgrades.lahan_baru || state.rating < 4.8) return { ok: false, reason: 'Butuh Blok B dan rating minimal 4,8★.' };
  const sp = state.story;
  if (!(sp?.endingSeen || sp?.epilogueSeen) || !sp?.seenEndings?.some(id => SUCCESS_ENDINGS.includes(id)))
    return { ok: false, reason: 'Capai ending sukses di cabang ini terlebih dahulu.' };
  // Koleksi lintas cabang bukan bukti sukses di cabang aktif.
  if (sp.endingHistory?.length && !sp.endingHistory.some(h => SUCCESS_ENDINGS.includes(h.id)))
    return { ok: false, reason: 'Capai ending sukses di cabang ini terlebih dahulu.' };
  return { ok: true, reason: '' };
}

export function getPrestigeScenarioLabel(scenario?: GameState['prestigeScenario']): string {
  return scenario === 'komunitas' ? 'Komunitas' : scenario === 'usaha' ? 'Usaha kecil' : 'Renovasi';
}

/** Build new run, carrying only non-economic collections and bounded history. */
export function buildPrestigeState(before: GameState): GameState | null {
  if (!getPrestigeEligibility(before).ok) return null;
  const previousBranch = Number.isFinite(before.branchCount) ? Math.max(1, Math.floor(before.branchCount ?? 1)) : 1;
  const branch = previousBranch + 1;
  const next = createInitialState(getDifficulty(before).id);
  next.player = { ...before.player };
  next.kosName = before.kosName;
  next.branchCount = branch;
  next.prestigeScenario = SCENARIOS[(branch - 2) % SCENARIOS.length];
  // A small capped grant replaces the old misleading, unimplemented escalating rent bonus.
  next.money += Math.min(200_000, (branch - 1) * 50_000);
  if (next.prestigeScenario === 'renovasi') next.inventory.kasur += 1;
  if (next.prestigeScenario === 'komunitas') next.reputation = 65;
  if (next.prestigeScenario === 'usaha') next.galonStock = 5;

  const old = before.story;
  const fresh = ensureStoryProgress(next);
  fresh.seenEndings = [...new Set(old?.seenEndings ?? [])];
  fresh.claimedAchievements = [...new Set(old?.claimedAchievements ?? [])];
  next.prestigeHistory = [...(before.prestigeHistory ?? []), {
    branch: previousBranch, day: before.day, rating: before.rating, revenue: before.totalEarned,
    tenants: before.tenantsServed, endings: [...(old?.endingHistory?.map(h => h.id) ?? old?.seenEndings ?? [])],
    trophies: [...(old?.claimedAchievements ?? [])],
  }].slice(-30);
  return next;
}

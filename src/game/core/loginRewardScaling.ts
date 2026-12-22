// Skala hadiah login sesuai perkembangan pemain (P4-51):
// tiap bab yang diklaim menambah +8% uang & stok bahan, tiap cabang Prestige
// menambah +10%, maksimal ×2. Pemain baru tetap mendapat hadiah dasar.
// Modul murni tanpa DOM/Three.js supaya mudah diuji & dipakai ulang.

import type { GameState } from '../../types.ts';

export const LOGIN_REWARD_PER_CHAPTER = 0.08;
export const LOGIN_REWARD_PER_BRANCH = 0.1;
export const LOGIN_REWARD_MAX_MULTIPLIER = 2;

export interface DailyLoginRewardTier {
  readonly day: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  readonly label: string;
  readonly money: number;
  readonly reputationDelta: number;
  readonly ratingDelta: number;
  readonly warungSupplies: number;
  readonly laundrySupplies: number;
  readonly summary: string;
}

/** Pengali hadiah login sesuai perkembangan pemain (bab diklaim & cabang Prestige). */
export function getLoginRewardProgressMultiplier(
  state: Partial<Pick<GameState, 'story' | 'branchCount'>>
): number {
  const claimed = Array.isArray(state.story?.claimedChapters) ? state.story.claimedChapters.length : 0;
  const rawBranch = state.branchCount;
  const branch =
    typeof rawBranch === 'number' && Number.isFinite(rawBranch) ? Math.max(1, Math.floor(rawBranch)) : 1;
  const raw = 1 + claimed * LOGIN_REWARD_PER_CHAPTER + (branch - 1) * LOGIN_REWARD_PER_BRANCH;
  return Math.min(LOGIN_REWARD_MAX_MULTIPLIER, Math.round(raw * 100) / 100);
}

function formatLoginRp(amount: number): string {
  return String(Math.max(0, Math.round(amount))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Sesuaikan uang & stok bahan hadiah login dengan perkembangan pemain. */
export function buildScaledLoginRewardTier(
  tier: DailyLoginRewardTier,
  state: Partial<Pick<GameState, 'story' | 'branchCount'>>
): DailyLoginRewardTier {
  const mult = getLoginRewardProgressMultiplier(state);
  if (mult <= 1) return tier;
  const money = Math.max(1_000, Math.round((tier.money * mult) / 1_000) * 1_000);
  const laundrySupplies = tier.laundrySupplies > 0 ? Math.ceil(tier.laundrySupplies * mult) : 0;
  const warungSupplies = tier.warungSupplies > 0 ? Math.ceil(tier.warungSupplies * mult) : 0;
  const parts: string[] = [`+Rp ${formatLoginRp(money)}`];
  if (tier.reputationDelta > 0) parts.push(`Reputasi +${tier.reputationDelta}`);
  if (laundrySupplies > 0) parts.push(`Stok Deterjen +${laundrySupplies}`);
  if (warungSupplies > 0) parts.push(`Stok Warung +${warungSupplies}`);
  if (tier.ratingDelta > 0) parts.push(`Rating +${tier.ratingDelta.toFixed(2).replace('.', ',')}★`);
  return {
    ...tier,
    money,
    laundrySupplies,
    warungSupplies,
    summary: parts.join(' · '),
  };
}

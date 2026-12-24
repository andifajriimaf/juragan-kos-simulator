// Evaluasi Retensi & Motivasi Bermain (P4-50, P4-51):
// - P4-50: evaluasi hadiah login harian selama 7 hari (total, kurva, vs biaya operasional).
// - P4-51: sesuaikan hadiah login dengan perkembangan pemain (bab diklaim & cabang Prestige).
// Modul murni tanpa DOM/Three.js supaya mudah diuji & dipakai ulang.

import type { GameState } from '../../types.ts';
import { ECONOMY_CONFIG } from '../../data/economyConfig.ts';
import { DAILY_LOGIN_REWARDS } from './retentionRules.ts';
import {
  buildScaledLoginRewardTier,
  getLoginRewardProgressMultiplier,
  LOGIN_REWARD_MAX_MULTIPLIER,
  type DailyLoginRewardTier,
} from './loginRewardScaling.ts';

/**
 * Batas rasio total hadiah login 7 hari terhadap biaya operasional harian 7 hari.
 * A-1/A-3: biaya operasional harian turun dari Rp 15.000 ke Rp 6.000, jadi batas rasio
 * ikut disesuaikan (20 × Rp 42.000 = Rp 840.000, setara batas lama 8 × Rp 105.000)
 * supaya hadiah login tetap "wajar" tanpa mengubah nominalnya.
 */
export const LOGIN_REWARD_MAX_VS_OP_COST = 20;

function fmtNumber(amount: number): string {
  return String(Math.round(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function fmtDecimal(value: number): string {
  return String(value).replace('.', ',');
}

export type DailyLoginRewardVerdict =
  | 'kurang'
  | 'wajar'
  | 'terlalu_besar'
  | 'kurva_tidak_naik';

export interface DailyLoginRewardEval {
  readonly days: number;
  readonly totalMoney: number;
  readonly totalLaundrySupplies: number;
  readonly totalWarungSupplies: number;
  readonly totalReputation: number;
  readonly totalRating: number;
  readonly avgMoneyPerDay: number;
  readonly day1Money: number;
  readonly day7Money: number;
  readonly day7VsDay1: number;
  readonly monotonicMoney: boolean;
  readonly weeklyOpCost: number;
  readonly moneyVsOpCost: number;
  readonly verdict: DailyLoginRewardVerdict;
  readonly summary: string;
  readonly advice: string;
}

/**
 * P4-50: evaluasi hadiah login 7 hari — total, rata-rata per hari, kurva naik,
 * & perbandingan terhadap biaya operasional harian selama 7 hari.
 */
export function evaluateDailyLoginRewards(): DailyLoginRewardEval {
  let totalMoney = 0;
  let totalLaundrySupplies = 0;
  let totalWarungSupplies = 0;
  let totalReputation = 0;
  let totalRating = 0;
  let monotonicMoney = true;
  for (let i = 0; i < DAILY_LOGIN_REWARDS.length; i++) {
    const tier = DAILY_LOGIN_REWARDS[i];
    totalMoney += tier.money;
    totalLaundrySupplies += tier.laundrySupplies;
    totalWarungSupplies += tier.warungSupplies;
    totalReputation += tier.reputationDelta;
    totalRating = Math.round((totalRating + tier.ratingDelta) * 100) / 100;
    if (i > 0 && tier.money < DAILY_LOGIN_REWARDS[i - 1].money) monotonicMoney = false;
  }
  const days = DAILY_LOGIN_REWARDS.length;
  const day1Money = DAILY_LOGIN_REWARDS[0].money;
  const day7Money = DAILY_LOGIN_REWARDS[days - 1].money;
  const avgMoneyPerDay = Math.round(totalMoney / Math.max(1, days));
  const day7VsDay1 = day1Money > 0 ? Math.round((day7Money / day1Money) * 100) / 100 : 0;
  const weeklyOpCost = ECONOMY_CONFIG.monthlyBills.dailyMinorOpCost * days;
  const moneyVsOpCost = weeklyOpCost > 0 ? Math.round((totalMoney / weeklyOpCost) * 100) / 100 : 0;
  let verdict: DailyLoginRewardVerdict = 'wajar';
  if (!monotonicMoney) verdict = 'kurva_tidak_naik';
  else if (totalMoney < weeklyOpCost) verdict = 'kurang';
  else if (moneyVsOpCost > LOGIN_REWARD_MAX_VS_OP_COST) verdict = 'terlalu_besar';

  const extras: string[] = [];
  if (totalLaundrySupplies > 0) extras.push(`Deterjen +${totalLaundrySupplies}`);
  if (totalWarungSupplies > 0) extras.push(`Stok Warung +${totalWarungSupplies}`);
  if (totalReputation > 0) extras.push(`Reputasi +${totalReputation}`);
  if (totalRating > 0) extras.push(`Rating +${totalRating.toFixed(2).replace('.', ',')}★`);
  const extraText = extras.length > 0 ? ` · ${extras.join(' · ')}` : '';
  const summary = `7 hari: total Rp ${fmtNumber(totalMoney)} · rata-rata Rp ${fmtNumber(avgMoneyPerDay)}/hari · Hari 7 = ${fmtDecimal(day7VsDay1)}× Hari 1${extraText} (${fmtDecimal(moneyVsOpCost)}× biaya operasional ${days} hari Rp ${fmtNumber(weeklyOpCost)}).`;
  const advice =
    verdict === 'wajar'
      ? `Hadiah login menutup ±${fmtDecimal(moneyVsOpCost)}× biaya operasional harian — cukup sebagai bonus retensi tanpa jadi pemasukan utama.`
      : verdict === 'terlalu_besar'
        ? 'Total hadiah login jauh di atas biaya operasional — pertimbangkan turunkan nominal atau perbanyak stok bahan.'
        : verdict === 'kurang'
          ? 'Total hadiah login di bawah biaya operasional 7 hari — pemain baru tetap perlu bantuan awal.'
          : 'Nominal hadiah login tidak selalu naik — perbaiki kurva agar Hari 7 paling besar.';
  return {
    days,
    totalMoney,
    totalLaundrySupplies,
    totalWarungSupplies,
    totalReputation,
    totalRating,
    avgMoneyPerDay,
    day1Money,
    day7Money,
    day7VsDay1,
    monotonicMoney,
    weeklyOpCost,
    moneyVsOpCost,
    verdict,
    summary,
    advice,
  };
}

export type LoginRewardProgressionVerdict = 'dasar' | 'berkembang' | 'maksimal';

export interface LoginRewardProgressionEval {
  readonly multiplier: number;
  readonly claimedChapters: number;
  readonly branchCount: number;
  readonly baseDay1Tier: DailyLoginRewardTier;
  readonly scaledDay1Tier: DailyLoginRewardTier;
  readonly baseDay7Tier: DailyLoginRewardTier;
  readonly scaledDay7Tier: DailyLoginRewardTier;
  readonly maxMultiplier: number;
  readonly verdict: LoginRewardProgressionVerdict;
  readonly summary: string;
  readonly advice: string;
}

/**
 * P4-51: evaluasi & sesuaikan hadiah login dengan perkembangan pemain:
 * tiap bab yang diklaim menambah +8% uang & stok, tiap cabang Prestige +10%,
 * maksimal ×2 — pemain baru tetap mendapat hadiah dasar (Hari 1 tetap Rp 25.000).
 */
export function evaluateLoginRewardProgression(state: GameState): LoginRewardProgressionEval {
  const multiplier = getLoginRewardProgressMultiplier(state);
  const claimedChapters = Array.isArray(state.story?.claimedChapters)
    ? state.story.claimedChapters.length
    : 0;
  const branchCount = Math.max(1, Math.floor(state.branchCount ?? 1));
  const baseDay1Tier = DAILY_LOGIN_REWARDS[0];
  const baseDay7Tier = DAILY_LOGIN_REWARDS[DAILY_LOGIN_REWARDS.length - 1];
  const scaledDay1Tier = buildScaledLoginRewardTier(baseDay1Tier, state);
  const scaledDay7Tier = buildScaledLoginRewardTier(baseDay7Tier, state);
  const verdict: LoginRewardProgressionVerdict =
    multiplier >= LOGIN_REWARD_MAX_MULTIPLIER
      ? 'maksimal'
      : multiplier > 1
        ? 'berkembang'
        : 'dasar';
  const summary = `Progres bab ${claimedChapters} · Cabang ${branchCount} → pengali hadiah ×${fmtDecimal(multiplier)} · Hari 1 Rp ${fmtNumber(scaledDay1Tier.money)} · Hari 7 Rp ${fmtNumber(scaledDay7Tier.money)}.`;
  const advice =
    verdict === 'dasar'
      ? 'Pemain baru mendapat hadiah dasar (Hari 1 Rp 25.000) — hadiah naik otomatis setelah bab pertama diklaim.'
      : verdict === 'berkembang'
        ? 'Hadiah login sudah mengikuti perkembangan bab & cabang — tetap seimbang dengan ekonomi pemain.'
        : `Hadiah login sudah mencapai batas pengali ×${LOGIN_REWARD_MAX_MULTIPLIER} — fokus ke target akhir & prestise kos.`;
  return {
    multiplier,
    claimedChapters,
    branchCount,
    baseDay1Tier,
    scaledDay1Tier,
    baseDay7Tier,
    scaledDay7Tier,
    maxMultiplier: LOGIN_REWARD_MAX_MULTIPLIER,
    verdict,
    summary,
    advice,
  };
}

// Audit kesejahteraan ekonomi (A-8, A-10):
// - A-8: evaluasi keuntungan Laundry, kebun, memancing, & warung (modal, laba harian,
//   laba per siklus, & estimasi balik modal).
// - A-10: evaluasi penggunaan uang untuk pemain yang sudah terlalu kaya (sisa upgrade,
//   sisa target investasi akhir, & saran menyalurkan kas berlebih ke Dana Abadi KosKita).
// Murni tanpa DOM/Three.js; angka dibaca dari state & konstanta game.

import type { GameState, LateGameInvestmentGoalId } from '../../types.ts';
import {
  GLOBAL_UPGRADES,
  SIDE_BUSINESS_CATALOG,
  formatRp,
} from '../../data/data.ts';
import { BILLING_CYCLE_DAYS } from '../../data/economyConfig.ts';
import {
  compareSideBusinessProfits,
  type SideBusinessId,
} from './sideBusinessAudit.ts';
import { estimateLaundryDailyProfit } from './laundryAudit.ts';
import {
  LATE_GAME_INVESTMENT_CATALOG,
  LATE_GAME_INVESTMENT_IDS,
  isInvestmentGoalCompleted,
} from './lateGameInvestment.ts';

// ── A-8: evaluasi keuntungan setiap usaha sampingan ──────────────────────────

export interface SideBusinessEarningRow {
  readonly id: SideBusinessId;
  readonly icon: string;
  readonly label: string;
  readonly available: boolean;
  readonly dailyProfit: number;
  readonly perCycleProfit: number;
  readonly capital: number;
  /** Hari sampai balik modal (0 = tanpa modal awal, null = belum bisa dihitung). */
  readonly paybackDays: number | null;
  readonly note: string;
}

export interface SideBusinessEarningsAudit {
  readonly rows: readonly SideBusinessEarningRow[];
  readonly bestId: SideBusinessId | null;
  readonly totalDaily: number;
  readonly totalPerCycle: number;
  /** Potensi laba harian Laundry bila belum dibuka (null bila sudah dibuka). */
  readonly laundryPotentialDaily: number | null;
  readonly summary: string;
  readonly advice: string;
  readonly key: string;
}

/** A-8: bandingkan laba bersih usaha sampingan + modal & estimasi balik modalnya. */
export function evaluateSideBusinessEarnings(state: GameState): SideBusinessEarningsAudit {
  const cmp = compareSideBusinessProfits(state);
  const laundryPrice =
    SIDE_BUSINESS_CATALOG.find((business) => business.id === 'laundry')?.price ?? 0;

  let laundryPotentialDaily: number | null = null;
  if (state.sideBusiness !== 'laundry') {
    const projected: GameState = { ...state, sideBusiness: 'laundry' };
    laundryPotentialDaily = estimateLaundryDailyProfit(projected).netProfit;
  }

  const rows: SideBusinessEarningRow[] = cmp.rows.map((row) => {
    const capital = row.id === 'laundry' ? laundryPrice : 0;
    const perCycleProfit = row.available ? row.dailyProfit * BILLING_CYCLE_DAYS : 0;
    let paybackDays: number | null = null;
    if (row.available && row.dailyProfit > 0) {
      paybackDays = capital > 0 ? Math.ceil(capital / row.dailyProfit) : 0;
    }
    let note = row.note;
    if (!row.available && row.id === 'laundry') {
      note = `${note} Modal ${formatRp(capital)}${
        laundryPotentialDaily !== null && laundryPotentialDaily > 0
          ? ` · potensi ±${formatRp(laundryPotentialDaily)}/hari`
          : ''
      }.`;
    }
    return {
      id: row.id,
      icon: row.icon,
      label: row.label,
      available: row.available,
      dailyProfit: row.dailyProfit,
      perCycleProfit,
      capital,
      paybackDays,
      note,
    };
  });

  let bestId: SideBusinessId | null = null;
  let bestProfit = 0;
  let totalDaily = 0;
  for (const row of rows) {
    if (!row.available) continue;
    totalDaily += row.dailyProfit;
    if (row.dailyProfit > bestProfit) {
      bestProfit = row.dailyProfit;
      bestId = row.id;
    }
  }
  const totalPerCycle = totalDaily * BILLING_CYCLE_DAYS;
  const best = bestId ? rows.find((r) => r.id === bestId) : undefined;
  const laundryRow = rows.find((r) => r.id === 'laundry');
  const warungRow = rows.find((r) => r.id === 'warung');

  const summary =
    totalDaily <= 0
      ? 'Belum ada usaha sampingan yang menghasilkan — buka Laundry, tanam kebun, atau isi kamar untuk titipan warung.'
      : `Total potensi usaha sampingan ${formatRp(totalDaily)}/hari (${formatRp(totalPerCycle)}/${BILLING_CYCLE_DAYS} hari)${
          best ? ` · terbaik: ${best.icon} ${best.label} ${formatRp(best.dailyProfit)}/hari` : ''
        }.`;

  const adviceParts: string[] = [];
  if (laundryRow) {
    if (!laundryRow.available) {
      if (laundryPotentialDaily !== null && laundryPotentialDaily > 0) {
        adviceParts.push(
          `Laundry belum dibuka — potensi ±${formatRp(laundryPotentialDaily)}/hari, balik modal ±${Math.ceil(laundryPrice / laundryPotentialDaily)} hari dari modal ${formatRp(laundryPrice)}.`
        );
      } else {
        adviceParts.push(
          `Laundry belum dibuka — siapkan modal ${formatRp(laundryPrice)} untuk mulai menghasilkan.`
        );
      }
    } else if (laundryRow.paybackDays !== null) {
      adviceParts.push(
        `Laundry sudah jalan: laba bersih ${formatRp(laundryRow.dailyProfit)}/hari, balik modal ±${laundryRow.paybackDays} hari.`
      );
    }
  }
  if (warungRow && !warungRow.available) {
    adviceParts.push('Warung masih 0 — butuh minimal 1 penghuni aktif untuk tip titipan Bu Dewi.');
  }
  if (best) {
    adviceParts.push(
      `Fokus ke ${best.label} (${formatRp(best.dailyProfit)}/hari), tapi tetap jaga kamar kos terisi & bersih karena usaha ikut ramai dari rating.`
    );
  }
  if (adviceParts.length === 0) {
    adviceParts.push(
      'Belum ada usaha yang menghasilkan — buka Laundry atau kejar panen kebun/memancing tanpa modal awal.'
    );
  }
  const advice = adviceParts.join(' ');

  return {
    rows,
    bestId,
    totalDaily,
    totalPerCycle,
    laundryPotentialDaily,
    summary,
    advice,
    key: `sbw:${state.day}:${rows
      .map((r) => `${r.id}=${r.available ? r.dailyProfit : 'x'}`)
      .join(',')}:${totalDaily}`,
  };
}

// ── A-10: evaluasi penggunaan uang untuk pemain yang sudah terlalu kaya ──────

export const WEALTH_RICH_THRESHOLD = 5_000_000;

export interface WealthUsageReport {
  readonly money: number;
  readonly remainingUpgradeCost: number;
  readonly remainingLateInvestmentTarget: number;
  readonly uncompletedLateGoals: readonly LateGameInvestmentGoalId[];
  readonly isRich: boolean;
  readonly summary: string;
  readonly advice: string;
  readonly key: string;
}

/** A-10: sisa upgrade & target investasi akhir, plus saran untuk kas berlebih. */
export function evaluateWealthUsage(state: GameState): WealthUsageReport {
  const money = Number.isFinite(state.money) ? state.money : 0;

  let remainingUpgradeCost = 0;
  for (const upg of GLOBAL_UPGRADES) {
    if (!state.upgrades?.[upg.id]) remainingUpgradeCost += upg.price;
  }

  const uncompletedLateGoals: LateGameInvestmentGoalId[] = [];
  let remainingLateInvestmentTarget = 0;
  for (const id of LATE_GAME_INVESTMENT_IDS) {
    if (isInvestmentGoalCompleted(state, id)) continue;
    uncompletedLateGoals.push(id);
    remainingLateInvestmentTarget += LATE_GAME_INVESTMENT_CATALOG[id].target;
  }
  const goalNames = uncompletedLateGoals
    .map((id) => {
      const spec = LATE_GAME_INVESTMENT_CATALOG[id];
      return `${spec.icon} ${spec.name} (${formatRp(spec.target)})`;
    })
    .join(', ');
  const isRich = money >= WEALTH_RICH_THRESHOLD;

  const summary = `Kas ${formatRp(money)} · sisa upgrade ${formatRp(remainingUpgradeCost)} · sisa target akhir ${formatRp(remainingLateInvestmentTarget)} (${uncompletedLateGoals.length}/${LATE_GAME_INVESTMENT_IDS.length} target).`;

  let advice: string;
  if (isRich) {
    const hasAbadi = uncompletedLateGoals.includes('dana_abadi_koskita');
    if (hasAbadi) {
      advice = `Kas ${formatRp(money)} berlebih (≥ ${formatRp(WEALTH_RICH_THRESHOLD)}) — salurkan ke target akhir yang tersisa (${goalNames}) atau wakafkan ke Dana Abadi KosKita (donasi abadi, dana tidak kembali) agar uang tidak menganggur.`;
    } else if (uncompletedLateGoals.length > 0) {
      advice = `Kas ${formatRp(money)} berlebih (≥ ${formatRp(WEALTH_RICH_THRESHOLD)}) — salurkan ke target akhir yang tersisa (${goalNames}) agar uang tidak menganggur.`;
    } else {
      advice = `Kas ${formatRp(money)} berlebih (≥ ${formatRp(WEALTH_RICH_THRESHOLD)}) — semua target akhir selesai; belanjakan untuk upgrade/renovasi atau biarkan sebagai bantalan kas.`;
    }
  } else if (remainingUpgradeCost > 0) {
    advice = `Kas ${formatRp(money)} belum berlebih — sisihkan untuk upgrade yang belum dimiliki (${formatRp(remainingUpgradeCost)}) sebelum menimbun kas.`;
  } else {
    advice = `Kas ${formatRp(money)} belum berlebih — jaga bantalan kas minimal ${formatRp(WEALTH_RICH_THRESHOLD)}.`;
  }

  return {
    money,
    remainingUpgradeCost,
    remainingLateInvestmentTarget,
    uncompletedLateGoals,
    isRich,
    summary,
    advice,
    key: `wealth:${state.day}:${money}:${remainingUpgradeCost}:${remainingLateInvestmentTarget}:${uncompletedLateGoals.join(',')}`,
  };
}

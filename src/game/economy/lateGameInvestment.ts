// Target investasi akhir permainan (tiket b7067e3b).
// Opsional & berbiaya besar untuk kas berlebih: pemain menyetor bertahap ke satu target,
// lalu saat target tercapai dana kembali + profit & manfaat. Tidak wajib, tidak ada penalti
// bila pemain memilih menyimpan uangnya di saldo biasa.

import type {
  GameState,
  LateGameInvestmentGoalId,
  LateGameInvestmentState,
} from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import { applyRatingDelta } from '../../data/economyConfig.ts';

export interface InvestmentGoalSpec {
  readonly id: LateGameInvestmentGoalId;
  readonly name: string;
  readonly icon: string;
  /** Total dana yang perlu dikumpulkan (Rp). */
  readonly target: number;
  /** Setoran minimal per kali setor (Rp). */
  readonly minDeposit: number;
  /** Persentase profit saat target tercapai (0.12 = +12%). */
  readonly profitPct: number;
  /**
   * Rasio dana yang kembali saat target selesai (default 1 + profitPct).
   * 0 = donasi abadi (dana hangus sebagai money sink untuk pemain super kaya).
   */
  readonly payoutPct?: number;
  readonly ratingBonus: number;
  readonly reputationBonus: number;
  /** Bonus kepuasan untuk semua penghuni saat target tercapai. */
  readonly satisfactionBonus: number;
  readonly description: string;
  readonly benefitLabel: string;
}

export const LATE_GAME_INVESTMENT_IDS: readonly LateGameInvestmentGoalId[] = [
  'reksa_kos',
  'dana_renovasi_megah',
  'dana_abadi_koskita',
];

export const LATE_GAME_INVESTMENT_CATALOG: Readonly<
  Record<LateGameInvestmentGoalId, InvestmentGoalSpec>
> = {
  reksa_kos: {
    id: 'reksa_kos',
    name: 'Reksa Dana KosKita',
    icon: '📈',
    target: 5_000_000,
    minDeposit: 250_000,
    profitPct: 0.12,
    ratingBonus: 0.15,
    reputationBonus: 5,
    satisfactionBonus: 0,
    description:
      'Titipkan kas berlebih ke reksa dana koperasi warga kos. Setor bertahap kapan saja — tidak wajib.',
    benefitLabel: 'Dana kembali +12% · Rating +0,15★ · Reputasi +5',
  },
  dana_renovasi_megah: {
    id: 'dana_renovasi_megah',
    name: 'Dana Renovasi Megah',
    icon: '🏛️',
    target: 15_000_000,
    minDeposit: 500_000,
    profitPct: 0.15,
    ratingBonus: 0.5,
    reputationBonus: 15,
    satisfactionBonus: 10,
    description:
      'Dana jangka panjang untuk renovasi besar kos. Setor bertahap sampai target — opsional untuk kas berlebih.',
    benefitLabel: 'Dana kembali +15% · Rating +0,5★ · Reputasi +15 · Semua penghuni +10% kepuasan',
  },
  dana_abadi_koskita: {
    id: 'dana_abadi_koskita',
    name: 'Dana Abadi KosKita',
    icon: '🏦',
    target: 20_000_000,
    minDeposit: 1_000_000,
    profitPct: 0,
    payoutPct: 0,
    ratingBonus: 0.8,
    reputationBonus: 25,
    satisfactionBonus: 15,
    description:
      'A-10: wakafkan kas berlebih untuk Dana Abadi KosKita (beasiswa anak kos & koperasi warga). Donasi abadi — dana tidak kembali, tidak wajib.',
    benefitLabel: 'Donasi abadi (dana tidak kembali) · Rating +0,8★ · Reputasi +25 · Semua penghuni +15% kepuasan',
  },
};

function ensureInvestmentState(state: GameState): LateGameInvestmentState {
  if (!state.lateGameInvestment) state.lateGameInvestment = {};
  const inv = state.lateGameInvestment;
  if (!Array.isArray(inv.completedGoalIds)) inv.completedGoalIds = [];
  if (typeof inv.saved !== 'number' || !Number.isFinite(inv.saved) || inv.saved < 0) inv.saved = 0;
  return inv;
}

function isKnownGoalId(id: unknown): id is LateGameInvestmentGoalId {
  return (
    typeof id === 'string' &&
    Object.prototype.hasOwnProperty.call(LATE_GAME_INVESTMENT_CATALOG, id)
  );
}

/** Target investasi ini sudah pernah diselesaikan? */
export function isInvestmentGoalCompleted(
  state: GameState,
  id: LateGameInvestmentGoalId
): boolean {
  const done = state.lateGameInvestment?.completedGoalIds;
  return Array.isArray(done) && done.includes(id);
}

export interface ActiveInvestmentGoalInfo {
  spec: InvestmentGoalSpec;
  saved: number;
  progressPct: number;
}

/** Target investasi yang sedang dikumpulkan (null bila belum pilih / sudah selesai). */
export function getActiveInvestmentGoal(state: GameState): ActiveInvestmentGoalInfo | null {
  const inv = state.lateGameInvestment;
  const id = inv?.activeGoalId;
  if (!isKnownGoalId(id)) return null;
  if (isInvestmentGoalCompleted(state, id)) return null;
  const spec = LATE_GAME_INVESTMENT_CATALOG[id];
  const saved = Math.max(0, Math.min(spec.target, inv?.saved ?? 0));
  return {
    spec,
    saved,
    progressPct: Math.min(100, Math.round((saved / spec.target) * 100)),
  };
}

/** Daftar target yang sudah selesai (untuk ditampilkan sebagai pencapaian). */
export function getCompletedInvestmentGoals(state: GameState): InvestmentGoalSpec[] {
  const done = state.lateGameInvestment?.completedGoalIds;
  if (!Array.isArray(done)) return [];
  return LATE_GAME_INVESTMENT_IDS.filter((id) => done.includes(id)).map(
    (id) => LATE_GAME_INVESTMENT_CATALOG[id]
  );
}

/** Pilih target investasi baru (hanya satu target aktif pada satu waktu). */
export function startInvestmentGoal(
  state: GameState,
  id: LateGameInvestmentGoalId
): { ok: boolean; reason?: string; spec?: InvestmentGoalSpec } {
  const spec = LATE_GAME_INVESTMENT_CATALOG[id];
  if (!spec) return { ok: false, reason: 'Target investasi tidak dikenal.' };
  const inv = ensureInvestmentState(state);
  if (inv.completedGoalIds!.includes(id)) {
    return { ok: false, reason: 'Target investasi ini sudah selesai.', spec };
  }
  const active = getActiveInvestmentGoal(state);
  if (active) {
    return {
      ok: false,
      reason: `Masih ada target aktif (${active.spec.name}) — selesaikan atau batalkan dulu.`,
      spec,
    };
  }
  inv.activeGoalId = id;
  inv.saved = 0;
  return { ok: true, spec };
}

export interface InvestmentDepositResult {
  ok: boolean;
  reason?: string;
  /** Nominal yang benar-benar dicatat ke progres (bisa lebih kecil dari permintaan). */
  deposited?: number;
  /** Kas yang dipotong dari saldo (0 di Mode Tes). */
  costPaid?: number;
  completed?: boolean;
  /** Dana yang kembali ke saldo saat target tercapai (termasuk profit). */
  payout?: number;
  /** Progres tersimpan setelah setoran (0 setelah selesai). */
  savedNow?: number;
  spec?: InvestmentGoalSpec;
  target?: number;
}

/** Setor kas ke target investasi aktif; selesai otomatis saat progres mencapai target. */
export function depositInvestmentGoal(
  state: GameState,
  amount: number
): InvestmentDepositResult {
  const inv = ensureInvestmentState(state);
  const active = getActiveInvestmentGoal(state);
  if (!active) {
    return { ok: false, reason: 'Pilih target investasi dulu di m-Banking.' };
  }
  const { spec } = active;
  const requested = Math.floor(Number.isFinite(amount) ? amount : 0);
  if (requested <= 0) {
    return { ok: false, reason: 'Masukkan nominal setoran yang valid.', spec, target: spec.target };
  }
  const remaining = Math.max(0, spec.target - active.saved);
  const deposit = Math.min(requested, remaining);
  if (deposit <= 0) {
    return { ok: false, reason: 'Target investasi ini sudah penuh.', spec, target: spec.target };
  }
  if (deposit < spec.minDeposit && deposit < remaining) {
    return {
      ok: false,
      reason: `Minimal setoran ${formatRp(spec.minDeposit)}.`,
      spec,
      target: spec.target,
    };
  }
  if (!state.testMode && state.money < deposit) {
    return {
      ok: false,
      reason: `Saldo belum cukup untuk setor ${formatRp(deposit)}.`,
      spec,
      target: spec.target,
    };
  }

  const costPaid = state.testMode ? 0 : deposit;
  if (costPaid > 0) state.money -= costPaid;
  const savedNow = Math.min(spec.target, active.saved + deposit);
  inv.saved = savedNow;

  if (savedNow < spec.target) {
    return {
      ok: true,
      deposited: deposit,
      costPaid,
      completed: false,
      savedNow,
      spec,
      target: spec.target,
    };
  }

  // Target tercapai → dana kembali + profit (atau donasi abadi bila payoutPct = 0),
  // lalu manfaat rating/reputasi/kepuasan.
  const payoutRatio =
    typeof spec.payoutPct === 'number' && Number.isFinite(spec.payoutPct)
      ? Math.max(0, spec.payoutPct)
      : 1 + spec.profitPct;
  const payout = state.testMode ? 0 : Math.round(spec.target * payoutRatio);
  if (payout > 0) {
    state.money += payout;
    // Seimbangkan statistik: setoran tercatat sebagai kas keluar di mutasi, jadi pencairan dicatat
    // sebagai pemasukan agar Laba Bersih hanya menghitung profitnya.
    state.totalEarned += payout;
  }
  state.rating = applyRatingDelta(state.rating, spec.ratingBonus, 'satisfaction');
  state.reputation = Math.min(
    100,
    Math.max(0, Math.round((state.reputation ?? 60) + spec.reputationBonus))
  );
  if (spec.satisfactionBonus > 0) {
    for (const room of state.rooms) {
      const t = room.tenant;
      if (!t) continue;
      const prev = t.satisfaction ?? 74;
      t.satisfaction = Math.max(0, Math.min(100, Math.round(prev + spec.satisfactionBonus)));
      t.lastSatisfactionDelta = (t.lastSatisfactionDelta ?? 0) + spec.satisfactionBonus;
    }
  }
  if (!inv.completedGoalIds!.includes(spec.id)) inv.completedGoalIds!.push(spec.id);
  inv.activeGoalId = null;
  inv.saved = 0;
  return {
    ok: true,
    deposited: deposit,
    costPaid,
    completed: true,
    payout,
    savedNow: 0,
    spec,
    target: spec.target,
  };
}

/** Batalkan target aktif & kembalikan seluruh dana yang sudah disetor (tanpa penalti). */
export function cancelInvestmentGoal(state: GameState): { ok: boolean; refund: number } {
  const inv = state.lateGameInvestment;
  if (!inv || !isKnownGoalId(inv.activeGoalId)) return { ok: false, refund: 0 };
  const refund = state.testMode ? 0 : Math.max(0, Math.round(inv.saved ?? 0));
  if (refund > 0) {
    state.money += refund;
    state.totalEarned += refund;
  }
  inv.activeGoalId = null;
  inv.saved = 0;
  return { ok: true, refund };
}

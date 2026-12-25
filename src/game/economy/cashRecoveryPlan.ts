// Panduan pemulihan saat saldo minus di m-Banking (tiket fd159ad7).
// Semua perkiraan kas & dampak dihitung dari state & memakai helper yang sama dengan
// aksi tombol darurat (phoneCallbacks) supaya angka rencana = angka yang benar-benar didapat.

import type { FurnitureType, GameState } from '../../types.ts';
import {
  BILLING_CYCLE_DAYS,
  ECONOMY_CONFIG,
  getRatingTierInfo,
  loanBalanceAfterBorrow,
} from '../../data/economyConfig.ts';
import { FURNITURE_CATALOG, formatRp, roomHasBed } from '../../data/data.ts';
import { CASH_FORECAST_MAX_DAYS, forecastCashFlow } from './cashFlowForecast.ts';

export interface EmergencyDailyRentOffer {
  roomIndex: number;
  roomId: number;
  income: number;
}

/** Kamar kosong berkasur yang bisa disewakan harian darurat (maks. 1×/hari). */
export function getEmergencyDailyRentOffer(st: GameState): EmergencyDailyRentOffer | null {
  const roomIndex = st.rooms.findIndex((r) => !r.tenant && roomHasBed(r));
  if (roomIndex < 0) return null;
  const room = st.rooms[roomIndex];
  return {
    roomIndex,
    roomId: room.id,
    income: ECONOMY_CONFIG.debt.dailyRentalMinIncome + (room.furniture.ac ? 35_000 : 0),
  };
}

export interface EmergencySellOffer {
  roomIndex: number;
  roomId: number;
  furnitureId: FurnitureType;
  label: string;
  refund: number;
}

/** Furnitur non-kasur pertama yang bisa dijual darurat (50% harga beli). */
export function getEmergencySellOffer(st: GameState): EmergencySellOffer | null {
  for (let i = 0; i < st.rooms.length; i++) {
    const room = st.rooms[i];
    for (const item of FURNITURE_CATALOG) {
      if (item.id === 'kasur' || item.id === 'kasur_mewah') continue;
      if (!room.furniture[item.id]) continue;
      return {
        roomIndex: i,
        roomId: room.id,
        furnitureId: item.id,
        label: item.name,
        refund: Math.round(item.price * ECONOMY_CONFIG.debt.sellFurnitureRefundRatio),
      };
    }
  }
  return null;
}

export interface EmergencyAdvanceOffer {
  roomIndex: number;
  roomId: number;
  tenantName: string;
  advance: number;
  newBillDay: number;
  satisfactionPenalty: number;
}

/** Penghuni aktif (jatuh tempo ≤1 siklus) yang bisa dimintai bayar di muka 50% (maks. 1×/hari). */
export function getEmergencyAdvanceRentOffer(st: GameState): EmergencyAdvanceOffer | null {
  const roomIndex = st.rooms.findIndex(
    (r) =>
      r.tenant &&
      r.tenant.rentStatus === 'paid' &&
      (r.tenant.nextBillDay ?? st.day + BILLING_CYCLE_DAYS) - st.day <= BILLING_CYCLE_DAYS
  );
  if (roomIndex < 0) return null;
  const room = st.rooms[roomIndex];
  const t = room.tenant;
  if (!t) return null;
  const billDay = t.nextBillDay ?? st.day + BILLING_CYCLE_DAYS;
  return {
    roomIndex,
    roomId: room.id,
    tenantName: t.name,
    advance: Math.round((t.agreedRent || 250_000) * 0.5),
    newBillDay: billDay + Math.ceil(BILLING_CYCLE_DAYS / 2),
    satisfactionPenalty: ECONOMY_CONFIG.debt.advanceRentSatisfactionPenalty,
  };
}

export interface LoanOffer {
  kind: 'kur' | 'bank' | 'rentenir';
  label: string;
  amount: number;
  rate: number;
  /** Total kewajiban setelah pinjaman cair (pokok + bunga bulan pertama). */
  balanceAfterBorrow: number;
}

/** Pinjaman terbaik yang tersedia sekarang (KUR → Bank/RT → Rentenir), null bila masih ada utang. */
export function getAvailableLoanOffer(st: GameState): LoanOffer | null {
  const risk = st.risk;
  if ((risk?.loanBalance ?? 0) > 0) return null;
  const tier = getRatingTierInfo(st.rating);
  const occupiedCount = st.rooms.filter((r) => r.tenant).length;
  if (tier.loanAllowed) {
    if (!st.upgrades.lantai_2 && occupiedCount >= 3) {
      const amount = 2_500_000;
      const rate = 0.05;
      return {
        kind: 'kur',
        label: 'KUR Lantai 2',
        amount,
        rate,
        balanceAfterBorrow: loanBalanceAfterBorrow(amount, rate),
      };
    }
    const amount = ECONOMY_CONFIG.debt.bankLoanAmount;
    const rate = ECONOMY_CONFIG.debt.bankMonthlyInterestRate;
    return {
      kind: 'bank',
      label: 'Pinjaman Bank/RT',
      amount,
      rate,
      balanceAfterBorrow: loanBalanceAfterBorrow(amount, rate),
    };
  }
  const amount = ECONOMY_CONFIG.debt.sharkLoanAmount;
  const rate = ECONOMY_CONFIG.debt.sharkMonthlyInterestRate;
  return {
    kind: 'rentenir',
    label: 'Pinjaman Rentenir (Bank menolak)',
    amount,
    rate,
    balanceAfterBorrow: loanBalanceAfterBorrow(amount, rate),
  };
}

export type RecoveryActionId = 'daily_rent' | 'sell_furniture' | 'advance_rent' | 'loan';

export interface CashRecoveryOption {
  id: RecoveryActionId;
  title: string;
  available: boolean;
  /** Perkiraan kas yang didapat (0 bila tidak tersedia). */
  cash: number;
  /** Dampak yang perlu diketahui pemain (kepuasan/rating/utang). */
  effectLabel: string;
  /** Alasan tindakan tidak tersedia (hanya saat `available === false`). */
  reason?: string;
  recommended?: boolean;
}

export interface RecoveryPlanStep {
  id: RecoveryActionId;
  title: string;
  /** Kas yang didapat dari langkah ini (Rp). */
  cash: number;
}

export interface CashRecoveryPlan {
  active: boolean;
  /** Sisa hari masa kritis (null bila saldo tidak minus). */
  daysLeft: number | null;
  headline: string;
  options: CashRecoveryOption[];
  /** A-5: kekurangan kas terhadap prediksi terendah 10 hari (0 bila prediksi aman). */
  needCash: number;
  /** A-5: urutan langkah paling ringan yang menutup kekurangan kas. */
  steps: RecoveryPlanStep[];
  /** A-5: ringkasan strategi yang disarankan (kosong bila tidak aktif). */
  strategyNote: string;
}

function choresUsedToday(st: GameState, kind: 'daily' | 'advance'): boolean {
  const c = st.dailyChores;
  if (!c || c.day !== st.day) return false;
  return kind === 'daily' ? Boolean(c.emergencyDailyRentUsed) : Boolean(c.emergencyAdvanceRentUsed);
}

/**
 * Susun rencana penyelamatan saat saldo minus: sisa hari kritis, opsi tersedia,
 * perkiraan kas, dampak, & alasan tindakan tidak tersedia. Opsi terbaik ditandai `recommended`.
 */
export function buildCashRecoveryPlan(st: GameState): CashRecoveryPlan {
  const criticalStart = st.risk?.criticalDebtStartDay;
  const inCritical = criticalStart != null;
  const active = inCritical || st.money < 0;
  if (!active) {
    return {
      active: false,
      daysLeft: null,
      headline: '',
      options: [],
      needCash: 0,
      steps: [],
      strategyNote: '',
    };
  }
  const daysLeft = inCritical
    ? Math.max(0, ECONOMY_CONFIG.debt.criticalDebtDays - (st.day - (criticalStart as number)))
    : ECONOMY_CONFIG.debt.criticalDebtDays;

  const dailyUsed = choresUsedToday(st, 'daily');
  const rentOffer = getEmergencyDailyRentOffer(st);
  const rentAvailable = Boolean(rentOffer) && !dailyUsed;

  const sellOffer = getEmergencySellOffer(st);
  const sellRoomHasTenant = sellOffer
    ? Boolean(st.rooms[sellOffer.roomIndex]?.tenant)
    : false;

  const advanceUsed = choresUsedToday(st, 'advance');
  const advanceOffer = getEmergencyAdvanceRentOffer(st);
  const advanceAvailable = Boolean(advanceOffer) && !advanceUsed;

  const loanOffer = getAvailableLoanOffer(st);
  const loanBalance = st.risk?.loanBalance ?? 0;
  const loanAvailable = Boolean(loanOffer);

  const options: CashRecoveryOption[] = [
    {
      id: 'daily_rent',
      title: `Sewa Harian Darurat${rentOffer && rentAvailable ? ` · K.${rentOffer.roomId}` : ''}`,
      available: rentAvailable,
      cash: rentAvailable && rentOffer ? rentOffer.income : 0,
      effectLabel: 'Kamar kosong disewakan harian · Rating −0,04★',
      reason: dailyUsed
        ? 'Sudah dipakai hari ini (maks. 1×/hari)'
        : !rentOffer
          ? 'Butuh kamar kosong berkasur'
          : undefined,
    },
    {
      id: 'advance_rent',
      title: `Minta Bayar di Muka${advanceOffer && advanceAvailable ? ` · ${advanceOffer.tenantName} (K.${advanceOffer.roomId})` : ''}`,
      available: advanceAvailable,
      cash: advanceAvailable && advanceOffer ? advanceOffer.advance : 0,
      effectLabel: advanceOffer
        ? `Kepuasan penghuni −${Math.abs(advanceOffer.satisfactionPenalty)} · jatuh tempo mundur ke Hari ${advanceOffer.newBillDay}`
        : 'Kepuasan penghuni turun · jatuh tempo mundur 5 hari',
      reason: advanceUsed
        ? 'Sudah diminta hari ini (maks. 1×/hari)'
        : !advanceOffer
          ? 'Tidak ada penghuni aktif (jatuh tempo ≤10 hari)'
          : undefined,
    },
    {
      id: 'sell_furniture',
      title: sellOffer ? `Jual Furnitur: ${sellOffer.label} (K.${sellOffer.roomId})` : 'Jual Furnitur (50%)',
      available: Boolean(sellOffer),
      cash: sellOffer ? sellOffer.refund : 0,
      effectLabel: sellOffer
        ? `Barang dilepas permanen${sellRoomHasTenant ? ' · Kepuasan penghuni −12' : ''}`
        : 'Tidak ada furnitur non-kasur terpasang',
      reason: !sellOffer ? 'Tidak ada furnitur non-kasur terpasang' : undefined,
    },
    {
      id: 'loan',
      title: loanOffer
        ? `${loanOffer.label} +${formatRp(loanOffer.amount)} (${Math.round(loanOffer.rate * 100)}%/bln)`
        : 'Pinjaman',
      available: loanAvailable,
      cash: loanOffer ? loanOffer.amount : 0,
      effectLabel: loanOffer
        ? `Utang baru ${formatRp(loanOffer.balanceAfterBorrow)} (termasuk bunga bulan pertama) · bunga ${Math.round(loanOffer.rate * 100)}%/30 hari`
        : `Utang aktif ${formatRp(loanBalance)} harus dilunasi dulu`,
      reason: !loanAvailable
        ? loanBalance > 0
          ? 'Lunasi pinjaman aktif dulu'
          : 'Pinjaman belum tersedia'
        : undefined,
    },
  ];

  // A-5: target kas = kekurangan terendah pada prediksi arus kas (maks 10 hari).
  const forecast = forecastCashFlow(
    st,
    Math.min(CASH_FORECAST_MAX_DAYS, Math.max(1, daysLeft ?? CASH_FORECAST_MAX_DAYS))
  );
  const needCash = Math.max(0, Math.ceil(-forecast.lowestBalance));

  const urgent = daysLeft <= 3;
  let bestIdx = -1;
  if (urgent && needCash > 0) {
    // Masa kritis: utamakan opsi non-pinjaman yang menutup kekurangan kas (paling ringan),
    // kalau tidak ada, ambil kas terbesar agar tidak bangkrut.
    for (let i = 0; i < options.length; i++) {
      const option = options[i];
      if (!option.available || option.id === 'loan') continue;
      if (option.cash >= needCash) {
        bestIdx = i;
        break;
      }
    }
    if (bestIdx < 0) {
      for (let i = 0; i < options.length; i++) {
        if (!options[i].available) continue;
        if (bestIdx < 0 || options[i].cash > options[bestIdx].cash) bestIdx = i;
      }
    }
  } else {
    // Normal: utamakan langkah ringan (sewa harian → bayar di muka → jual → pinjam).
    bestIdx = options.findIndex((o) => o.available);
  }
  if (bestIdx >= 0) options[bestIdx].recommended = true;

  // A-5: susun langkah (urut paling ringan) sampai kas menutup kekurangan.
  const steps: RecoveryPlanStep[] = [];
  let accumulated = 0;
  for (const option of options) {
    if (accumulated >= needCash) break;
    if (!option.available || option.cash <= 0) continue;
    steps.push({ id: option.id, title: option.title, cash: option.cash });
    accumulated += option.cash;
  }
  let strategyNote: string;
  if (needCash <= 0) {
    strategyNote = `Prediksi arus kas ${forecast.days} hari tetap aman — belum perlu langkah darurat; pantau terus saldo.`;
  } else if (steps.length === 0) {
    strategyNote = `Belum ada langkah tersedia untuk menutup kekurangan ${formatRp(needCash)} — tunda belanja dulu.`;
  } else {
    const orderedSteps = steps
      .map((step, index) => `${index + 1}) ${step.title} (+${formatRp(step.cash)})`)
      .join(' → ');
    strategyNote = `Langkah disarankan: ${orderedSteps} — target kas ${formatRp(needCash)}${
      accumulated < needCash
        ? ` (masih kurang ${formatRp(needCash - accumulated)})`
        : ''
    }.`;
  }

  const saldoText = st.money < 0 ? `Saldo minus ${formatRp(st.money)}` : 'Saldo aman';
  const headline =
    daysLeft > 0
      ? `${saldoText} · masa kritis tinggal ${daysLeft} hari. ${urgent ? 'Ambil langkah kas terbesar sekarang!' : 'Pilih satu langkah realistis di bawah.'}`
      : `${saldoText} · masa kritis habis!`;

  return {
    active: true,
    daysLeft,
    headline,
    options,
    needCash,
    steps,
    strategyNote,
  };
}

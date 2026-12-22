/**
 * Central Economy, Loss-Risk, Collection, Maintenance & Rating-Tier Configuration.
 * Semua angka keseimbangan (balancing) dikumpulkan di sini agar mudah diatur.
 * Catatan: Mode Tes tetap bebas uang & tidak terkena Game Over.
 */

export const ECONOMY_CONFIG = {
  /** Tagihan rutin otomatis tiap siklus 10 hari (hari ke-11, 21, 31, dst; mulai hari ke-2) */
  monthlyBills: {
    // A-1/A-3: biaya dasar diseimbangkan agar 1 kamar berbed (sewa min. Rp 250.000/siklus)
    // tetap menutup tagihan dasar + operasional harian — pemain pasif tidak selalu bangkrut.
    baseElectricity: 70_000,
    perAcElectricity: 75_000,
    perFanOrTvElectricity: 20_000,
    baseWater: 20_000,
    perOccupiedRoomWater: 25_000,
    rtAndTrashFee: 20_000,
    annualPbbTax: 500_000, // Setiap 360 hari (1 tahun in-game)
    // Tagihan harian kecil dinonaktifkan saat tagihan bulanan aktif agar tidak dobel,
    // tapi tetap ada biaya operasional ringan harian untuk air/lampu umum.
    dailyMinorOpCost: 6_000,
  },

  /** Gaji staf per siklus 10 hari (dipotong bersama tagihan rutin). Jika saldo kurang -> mogok 1 hari */
  staff: {
    kangUjangMonthlySalary: 450_000,
    mbakRiniMonthlySalary: 500_000,
    strikeDaysOnUnpaid: 1,
  },

  /** Kondisi barang (100% -> 0%), kerusakan (<30%), dan servis tukang murah vs resmi */
  maintenance: {
    dailyWearMin: 2, // % turun per hari untuk furnitur umum
    dailyWearMax: 5,
    acDailyWear: 5.5, // AC & mesin cuci turun lebih cepat
    laundryMachineDailyWear: 6.5,
    brokenThreshold: 30, // < 30% dianggap rusak, penghuni komplain & kepuasan turun
    brokenSatisfactionDropPerDay: 8,
    repairCostMinRatio: 0.2, // 20% - 40% dari harga beli
    repairCostMaxRatio: 0.4,
    defaultMachineRepairBase: 280_000,
    cheapTechCostRatio: 0.5, // Tukang murah: 50% biaya resmi
    cheapTechRebreakChance: 0.4, // 40% peluang rusak lagi dalam 3 hari
    cheapTechRebreakWindowDays: 3,
  },

  /** Kejadian sial acak 1x per 3-5 hari (bisa dicegah upgrade CCTV, Talang Air, MCB Baru) */
  incidents: {
    minDaysBetween: 3,
    maxDaysBetween: 5,
    roofLeakCostMin: 200_000,
    roofLeakCostMax: 400_000,
    waterPumpCost: 250_000,
    laundryTheftCompensation: 180_000,
    cloggedPipeCost: 180_000,
    shortCircuitCost: 300_000,
  },

  /** Penghuni nunggak, deposit 1 bulan, & dipersilakan keluar setelah 15 hari nunggak */
  rentAndArrears: {
    depositMonths: 1, // Deposit 1 bulan di awal sebagai pengaman
    fleeAfterLateDays: 15, // Keluar tanpa bayar kalau sudah nunggak 15 hari
    traitLateChance: {
      rapi: 0.15,
      ramah: 0.16,
      jorok: 0.2,
      berisik: 0.22,
      pelit: 0.25,
    } as Record<'rapi' | 'jorok' | 'berisik' | 'pelit' | 'ramah', number>,
  },

  /** 4 Pilihan menagih penghuni yang nunggak */
  collection: {
    politePayDelayMinDays: 1,
    politePayDelayMaxDays: 1, // Tagih baik-baik = janji bayar besok, kalau gagal dipersilakan keluar
    politePartialChance: 0.35, // Kadang dicicil 50% dulu
    graceExtraDays: 3,
    graceTipBonusChance: 0.45,
    graceTipBonusAmount: 50_000,
    graceSatisfactionGain: 10,
    graceRatingGain: 0.05,

    forceRatingPenalty: -0.2,
    forceTargetSatisfactionPenalty: -28,
    forceSensitiveExtraPenalty: -15, // Penghuni sensitif (mis. Dimas) dampak lebih besar
    forceOtherTenantsSatisfactionPenalty: -6,
    forceMonthlyAbuseLimit: 3, // >= 3x dalam 30 hari -> review jelek WA grup kampung
    forceAbuseExtraRatingPenalty: -0.3,
    forceAbuseSpawnPenaltyDays: 10,
    forceBandelLateReduction: 0.1, // Penghuni bandel (Bang Ucok) jadi kapok

    evictRatingPenalty: -0.3,
    evictDisciplineDays: 14, // Peluang telat bayar penghuni lain turun selama 2 minggu
    evictDisciplineLateMultiplier: 0.5,
  },

  /** Modal & bahan baku usaha sampingan (untung bersih ~30% di awal) */
  sideBusiness: {
    laundrySupplyPackCost: 70_000, // Deterjen + pewangi untuk 20 pakaian (~Rp 3.500/pcs)
    laundrySupplyPackUnits: 20,
    laundryCostPerItem: 3_500, // Harga jual Rp 5.000 -> untung bersih ~Rp 1.500 (30%)
    warungSupplyPackCost: 140_000, // Bahan baku dagangan untuk 10 porsi (~Rp 14.000/porsi)
    warungSupplyPackUnits: 10,
    warungBaseDailyGross: 90_000, // Turunkan pendapatan pasif awal warung
    warungDailySupplyCost: 60_000, // Modal bahan harian -> untung bersih ~Rp 30rb + jual langsung
    mbahDarmiRecipeBonusPerServe: 8_000, // Resep rahasia Mbah Darmi menaikkan margin warung!
  },

  /** Saldo minus, pinjaman bank 10% / rentenir 20%, masa kritis 14 hari & Juragan Bangkrut */
  debt: {
    bankLoanAmount: 1_000_000,
    bankMonthlyInterestRate: 0.1, // 10% per bulan (ditolak jika rating < 2.5)
    bankMinRating: 2.5,
    sharkLoanAmount: 1_200_000,
    sharkMonthlyInterestRate: 0.2, // Rentenir 20% per bulan
    powerCutDaysOnMinus: 1, // Listrik diputus 1 hari saat saldo minus
    criticalDebtDays: 14, // Masa kritis 14 hari misi "Lunasi Utang"
    sellFurnitureRefundRatio: 0.5, // Jual barang/fasilitas harga 50%
    dailyRentalMinIncome: 65_000, // Sewa kamar harian darurat
    advanceRentSatisfactionPenalty: -18, // Minta penghuni bayar di muka (kepuasan -)
  },

  /** Saingan Kos Melati (muncul mulai Bab 3 / Hari >= 4) */
  kosMelati: {
    startChapter: 3,
    baseCheapRent: 280_000,
    buyoutPrice: 4_800_000,
    ratingStart: 3.4,
    ratingMax: 4.35,
  },

  /** Perlambat kenaikan rating (naik pelan, turun cepat) */
  ratingPacing: {
    routineGainScale: 0.12, // Aksi rutin (sapu/lampu/layani) naik tipis sekali
    upgradeGainScale: 0.18, // Upgrade/furnitur jauh lebih lambat dari sebelumnya
    storyArcGainScale: 0.85, // Sumber utama naik rating: arc cerita selesai
    cleanlinessGainScale: 0.65,
    satisfactionGainScale: 0.7,
    lossScale: 1.0, // Turun tetap cepat / penuh
    emergencyLossScale: 0.5, // Rem darurat: saat rating sudah di zona darurat, turun diperlambat
  },

  /** Efek Rating Bertingkat */
  ratingTiers: {
    sultanMin: 4.5, // 4.5 - 5.0
    normalMin: 3.5, // 3.5 - 4.4
    slumpMin: 2.5, // 2.5 - 3.4
    crisisMin: 1.5, // 1.5 - 2.4
    // < 1.5 -> Darurat ("Selamatkan Nama Kos" 7 hari)
    sultanRentBonusPct: 0.15, // Sewa bisa naik 15% tanpa penalti kepuasan
    slumpSpawnPenalty: 0.5, // Peluang calon penghuni datang -50%
    crisisBizCustomerPenalty: 0.4, // Pelanggan laundry/warung -40%
    emergencyRescueDays: 7,
    emergencyTargetRating: 2.0,
  },
};

export interface MonthlyBillInput {
  /** In-game day, used to decide the yearly PBB tax. */
  day: number;
  /** Occupied rooms, which drive water and electricity. */
  occupiedRooms: number;
  /** Occupied rooms that have an AC. */
  acRooms: number;
  /** Occupied rooms with a fan/TV (or block B). */
  fanOrTvRooms: number;
}

export interface MonthlyBillBreakdown {
  electricity: number;
  water: number;
  rt: number;
  pbb: number;
  total: number;
}

/** Tagihan periodik: listrik, air, RT/trash, plus PBB tahunan sekali per 36 siklus. */
export function computeBillingCycleBills(input: MonthlyBillInput): MonthlyBillBreakdown {
  const mb = ECONOMY_CONFIG.monthlyBills;
  const electricity =
    mb.baseElectricity + input.acRooms * mb.perAcElectricity + input.fanOrTvRooms * mb.perFanOrTvElectricity;
  const water = mb.baseWater + input.occupiedRooms * mb.perOccupiedRoomWater;
  const rt = mb.rtAndTrashFee;
  // PBB tahunan: 36 siklus tagihan = 1 tahun in-game (36 × 10 hari = 360 hari). Diturunkan dari
  // BILLING_CYCLE_DAYS supaya PBB tetap di hari batas tahun walau panjang siklus diubah
  // (untuk siklus 10 hari hasilnya sama seperti sebelumnya: hari 1, 361, 721, ...).
  const pbbCycleDays = BILLING_CYCLE_DAYS * 36;
  const pbb = input.day % pbbCycleDays === 1 ? mb.annualPbbTax : 0;
  return { electricity, water, rt, pbb, total: electricity + water + rt + pbb };
}

/** Loan balance right after disbursement: principal plus the first month's interest. */
export function loanBalanceAfterBorrow(amount: number, monthlyRate: number): number {
  return Math.round(amount * (1 + monthlyRate));
}

/** Monthly interest added to an outstanding loan balance. */
export function loanMonthlyInterest(balance: number, monthlyRate: number): { interest: number; newBalance: number } {
  const interest = Math.round(balance * monthlyRate);
  return { interest, newBalance: balance + interest };
}

/** Minimal cicilan pinjaman: 10% saldo dibulatkan ke atas per Rp 10.000, minimal Rp 50.000 (atau sisa saldo). */
export function computeMinInstallment(loanBalance: number): number {
  if (!Number.isFinite(loanBalance) || loanBalance <= 0) return 0;
  return Math.min(loanBalance, Math.max(50_000, Math.ceil((loanBalance * 0.1) / 10_000) * 10_000));
}

/**
 * Stok bahan (deterjen Laundry / porsi Warung) cukup untuk sejumlah unit?
 * Dipakai Laundry (manual & staf) dan Warung supaya modal ini tidak bisa dilewati,
 * dan Mode Tes selalu lolos supaya bisa bebas mencoba.
 */
export function hasSuppliesInStock(
  supplies: number | undefined,
  unitsNeeded: number,
  testMode = false
): boolean {
  if (testMode) return true;
  const need = Math.max(1, Math.ceil(Number.isFinite(unitsNeeded) ? unitsNeeded : 1));
  return (Number.isFinite(supplies) ? (supplies as number) : 0) >= need;
}

/** Security deposit held when a tenant moves in. */
export function computeDeposit(monthlyRent: number): number {
  return Math.round(monthlyRent * ECONOMY_CONFIG.rentAndArrears.depositMonths);
}

/** Panjang 1 siklus tagihan sewa & tagihan rutin (10 hari in-game agar progres tycoon di HP terasa hidup). */
export const BILLING_CYCLE_DAYS = 10;

/** Day the next rent bill is due after paying today. */
export function nextRentBillDay(currentDay: number): number {
  return currentDay + BILLING_CYCLE_DAYS;
}

/** A tenant who has been late this many days leaves without paying. */
export function shouldTenantFlee(missedPayments: number): boolean {
  return missedPayments >= ECONOMY_CONFIG.rentAndArrears.fleeAfterLateDays;
}

/** Chance a tenant is late, by trait, reduced while the eviction discipline is active. */
export function effectiveLateChance(trait: string | undefined, fallback: number, disciplineActive: boolean): number {
  const byTrait = ECONOMY_CONFIG.rentAndArrears.traitLateChance as Record<string, number>;
  const base = byTrait[trait ?? 'ramah'] ?? fallback;
  return disciplineActive ? base * ECONOMY_CONFIG.collection.evictDisciplineLateMultiplier : base;
}

/** Days a polite reminder buys, from a 0..1 random roll. */
export function politePayDelayDays(randomValue: number): number {
  const c = ECONOMY_CONFIG.collection;
  const span = c.politePayDelayMaxDays - c.politePayDelayMinDays + 1;
  const roll = Math.max(0, Math.min(0.999999, randomValue));
  return c.politePayDelayMinDays + Math.floor(roll * span);
}

export type RatingSource = 'routine' | 'upgrade' | 'story' | 'cleanliness' | 'satisfaction';

/**
 * Apply a rating change: gains are slowed per source and damped above 4.0★,
 * losses stay full strength — kecuali saat rating sudah di zona darurat (< 1,5★):
 * penurunan diperlambat (rem darurat) supaya satu penalti tidak langsung menghantam
 * kos ke dasar. Result is clamped to 1.0–5.0 and rounded to 2 decimals.
 */
export function applyRatingDelta(currentRating: number, delta: number, source: RatingSource = 'routine'): number {
  const rp = ECONOMY_CONFIG.ratingPacing;
  let scaled = delta;
  if (delta > 0) {
    const mult =
      source === 'story'
        ? rp.storyArcGainScale
        : source === 'cleanliness'
          ? rp.cleanlinessGainScale
          : source === 'satisfaction'
            ? rp.satisfactionGainScale
            : source === 'upgrade'
              ? rp.upgradeGainScale
              : rp.routineGainScale;
    const highRatingDamp = currentRating >= 4.0 ? 0.72 : 1.0;
    scaled = Math.max(0.01, delta * mult * highRatingDamp);
  } else {
    const emergencyBrake = currentRating < ECONOMY_CONFIG.ratingTiers.crisisMin ? rp.emergencyLossScale : 1.0;
    scaled = delta * rp.lossScale * emergencyBrake;
  }
  return Math.max(1.0, Math.min(5.0, +(currentRating + scaled).toFixed(2)));
}

export interface RatingTierInfo {
  id: 'sultan' | 'normal' | 'slump' | 'crisis' | 'emergency';
  label: string;
  badgeColor: string;
  effectsSummary: string;
  rentMultiplier: number;
  spawnMultiplier: number;
  bizTrafficMultiplier: number;
  loanAllowed: boolean;
  canBuyLand: boolean;
}

export function getRatingTierInfo(rating: number): RatingTierInfo {
  const c = ECONOMY_CONFIG.ratingTiers;
  if (rating >= c.sultanMin) {
    return {
      id: 'sultan',
      label: 'Kos Favorit (4,5–5,0★)',
      badgeColor: '#15803d',
      effectsSummary: 'Calon antre ramai · Sewa +15% tanpa protes · Tawaran kerja sama · Syarat beli lahan terpenuhi',
      rentMultiplier: 1 + c.sultanRentBonusPct,
      spawnMultiplier: 1.6,
      bizTrafficMultiplier: 1.25,
      loanAllowed: true,
      canBuyLand: true,
    };
  }
  if (rating >= c.normalMin) {
    return {
      id: 'normal',
      label: 'Kos Normal (3,5–4,4★)',
      badgeColor: '#0369a1',
      effectsSummary: 'Arus calon penghuni & usaha berjalan normal',
      rentMultiplier: 1.0,
      spawnMultiplier: 1.0,
      bizTrafficMultiplier: 1.0,
      loanAllowed: true,
      canBuyLand: false,
    };
  }
  if (rating >= c.slumpMin) {
    return {
      id: 'slump',
      label: 'Kurang Diminati (2,5–3,4★)',
      badgeColor: '#b45309',
      effectsSummary: 'Calon penghuni −50% · Kamar kosong lebih lama · Rentan pindah ke Kos Melati',
      rentMultiplier: 0.9,
      spawnMultiplier: 1 - c.slumpSpawnPenalty,
      bizTrafficMultiplier: 0.85,
      loanAllowed: true,
      canBuyLand: false,
    };
  }
  if (rating >= c.crisisMin) {
    return {
      id: 'crisis',
      label: 'Reputasi Buruk (1,5–2,4★)',
      badgeColor: '#dc2626',
      effectsSummary: 'Penghuni ancam pindah tiap minggu · Teguran Pak RT · Pelanggan usaha −40% · Pinjaman ditolak',
      rentMultiplier: 0.82,
      spawnMultiplier: 0.28,
      bizTrafficMultiplier: 1 - c.crisisBizCustomerPenalty,
      loanAllowed: false,
      canBuyLand: false,
    };
  }
  return {
    id: 'emergency',
    label: 'DARURAT (<1,5★)',
    badgeColor: '#991b1b',
    effectsSummary: 'Pindah massal & viral negatif di WA RT! Selesaikan misi "Selamatkan Nama Kos" dalam 7 hari!',
    rentMultiplier: 0.75,
    spawnMultiplier: 0.1,
    bizTrafficMultiplier: 0.4,
    loanAllowed: false,
    canBuyLand: false,
  };
}

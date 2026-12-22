// Simulasi & pengujian balancing ekonomi (P4-55..P4-60).
// Model harian deterministik memakai konstanta & rumus produksi game:
// - Biaya pembangunan (Lantai 2 / Blok B) & renovasi (kasur, fasad, AC) ikut dibayar.
// - Pertambahan kamar hanya terjadi bila kas pemain cukup (kemampuan keuangan).
// - Penghuni bisa pindah, kamar kosong, menunggak, dan kabur (deposit jadi pengaman).
// - Gaya main: boros, hemat, pasif, dan agresif berekspansi.
// - Laporan ekonomi hari ke-7, 30, 90, 180, 365 untuk tiap tingkat kesulitan.

import type { FurnitureType, RentContractType } from '../../types.ts';
import { DIFFICULTY_PRESETS, scaleLateChance, type DifficultyId } from '../core/difficulty.ts';
import {
  ECONOMY_CONFIG,
  computeDeposit,
  getRatingTierInfo,
} from '../../data/economyConfig.ts';
import {
  FURNITURE_CATALOG,
  GLOBAL_UPGRADES,
  LAUNDRY_CLOSE_HOUR,
  LAUNDRY_OPEN_HOUR,
  LAUNDRY_WASH_SECONDS,
  computeRoomRent,
} from '../../data/data.ts';
import { computeEffectiveRoomRent } from './roomRent.ts';
import {
  LAUNDRY_KILAT_ONTIME_TIP,
  getLaundrySpawnDelayMultiplier,
  laundryPricePerItem,
} from './laundryService.ts';
import { decideRentDay } from './rentDay.ts';
import { buildRentContractOptions, nextContractBillDay } from './rentContracts.ts';
import { DAILY_ELEC_PER_AC, DAILY_WATER_PER_OCCUPIED_ROOM } from './greenUtilities.ts';
import { isBillingDay, kosBillMultiplier, settleBillingCycle } from './dayTick.ts';
import { SECONDS_PER_IN_GAME_HOUR } from '../core/gameClockTick.ts';
import { createSeededRandom, type RandomSource } from '../core/rng.ts';

export type SimPlayStyle = 'boros' | 'hemat' | 'pasif' | 'agresif';
export const SIM_PLAY_STYLES: readonly SimPlayStyle[] = ['boros', 'hemat', 'pasif', 'agresif'];

export const ECONOMY_REPORT_DAYS = [7, 30, 90, 180, 365] as const;
export const LONG_REPORT_DAYS = [...ECONOMY_REPORT_DAYS, 730, 1095] as const;
export type EconomyReportDay = (typeof LONG_REPORT_DAYS)[number];

export type ExpansionId = 'lantai_2' | 'lahan_baru' | 'blok_b_lantai_2';

const EXPANSION_SEQUENCE: readonly {
  readonly id: ExpansionId;
  readonly rooms: readonly number[];
  readonly block: 'A' | 'B';
}[] = [
  { id: 'lantai_2', rooms: [201, 202, 203], block: 'A' },
  { id: 'lahan_baru', rooms: [301, 302, 303], block: 'B' },
  { id: 'blok_b_lantai_2', rooms: [401, 402, 403], block: 'B' },
];

/** Aturan main tiap gaya (dipakai untuk keputusan belanja & ekspansi). */
export const PLAY_STYLE_NOTES: Readonly<Record<SimPlayStyle, string>> = {
  boros: 'Belanja fasad lalu AC lebih dulu (tanpa bantalan kas), baru ekspansi bila kebetulan cukup.',
  hemat: 'Hanya beli yang perlu; ekspansi & fasad menunggu bantalan kas Rp 1.000.000, tanpa AC.',
  pasif: 'Tidak renovasi & tidak ekspansi; hanya terima sewa, deposit, dan bayar tagihan.',
  agresif: 'Utamakan kasur & ekspansi kamar begitu mampu, baru fasad/AC setelah semua ekspansi.',
};

export interface SimReport {
  readonly day: number;
  readonly unpaidSalary: number;
  readonly outstandingLoan: number;
  readonly salaryPaid: number;
  readonly loanPaid: number;
  readonly lowestCash: number;
  readonly recoveredCrises: number;
  /** Proyeksi diteruskan untuk diagnosis, bukan kelanjutan game setelah bangkrut. */
  readonly bankruptcyDay: number | null;
  readonly money: number;
  readonly totalIncome: number;
  readonly totalExpense: number;
  readonly rentIncome: number;
  readonly billsExpense: number;
  readonly dailyOpExpense: number;
  readonly constructionSpend: number;
  readonly renovationSpend: number;
  readonly roomsTotal: number;
  readonly roomsOccupied: number;
  readonly roomsVacant: number;
  readonly vacantRoomNights: number;
  readonly tenantsMovedIn: number;
  readonly tenantsMovedOut: number;
  readonly tenantsFled: number;
  readonly arrearsEvents: number;
  readonly lateDays: number;
  readonly expansionsBuilt: number;
  readonly fasadMewah: boolean;
  readonly acUpgrades: number;
  readonly rating: number;
  readonly rentPotential10Day: number;
}

export interface EconomySimulationResult {
  readonly difficulty: DifficultyId;
  readonly playStyle: SimPlayStyle;
  readonly days: number;
  readonly seed: number;
  readonly reports: readonly SimReport[];
  readonly final: SimReport;
  readonly totalRenovationSpend: number;
  readonly totalConstructionSpend: number;
  readonly totalArrearsEvents: number;
  readonly totalMovedOut: number;
  readonly totalFled: number;
  readonly totalVacantRoomNights: number;
}

export interface EconomySimulationOptions {
  readonly difficulty: DifficultyId;
  readonly playStyle: SimPlayStyle;
  readonly days?: number;
  readonly contract?: RentContractType | 'mixed';
  /** Skenario level tetap atau jadwal level eksternal, tanpa mengarang progres cerita. */
  readonly level?: number | ((day: number) => number);
  readonly staffSalaryPerCycle?: number;
  readonly openingLoan?: number;
  readonly openingCash?: number;
  /** Cadangan kas untuk pembelian opsional setelah kasur awal. */
  readonly reserve?: number;
  readonly autoDebit?: boolean;
  /** Khusus uji stres tunggakan, bukan asumsi untuk semua pemain. */
  readonly stressArrears?: boolean;
  readonly seed?: number;
}

interface SimTenant {
  readonly rent: number;
  readonly deposit: number;
  rentStatus: 'paid' | 'late';
  nextBillDay: number;
  lateDays: number;
  readonly lateDurationDays: number;
  readonly contract: RentContractType;
  readonly stayCycles: number;
  cyclesPaid: number;
}

interface SimRoom {
  readonly id: number;
  readonly block: 'A' | 'B';
  readonly furniture: Record<FurnitureType, boolean>;
  tenant: SimTenant | null;
  fillDaysLeft: number;
}

function emptyFurniture(): Record<FurnitureType, boolean> {
  const record = {} as Record<FurnitureType, boolean>;
  for (const item of FURNITURE_CATALOG) record[item.id] = false;
  return record;
}

function withFurniture(...ids: FurnitureType[]): Record<FurnitureType, boolean> {
  const record = emptyFurniture();
  for (const id of ids) record[id] = true;
  return record;
}

function furniturePrice(id: FurnitureType): number {
  return FURNITURE_CATALOG.find((f) => f.id === id)?.price ?? 0;
}

function upgradePrice(id: ExpansionId | 'fasad_mewah'): number {
  return GLOBAL_UPGRADES.find((u) => u.id === id)?.price ?? 0;
}

function hasBed(room: Pick<SimRoom, 'furniture'>): boolean {
  return Boolean(room.furniture.kasur);
}

function roomCycleRent(
  room: Pick<SimRoom, 'block' | 'furniture'>,
  rating: number,
  fasadMewah: boolean
): number {
  const base = computeRoomRent(room.furniture, 'krem', fasadMewah, undefined, room.block);
  const tier = getRatingTierInfo(rating);
  return computeEffectiveRoomRent(base, tier.rentMultiplier, 0, undefined, room.block);
}

function expansionTotalCost(id: ExpansionId): { build: number; beds: number; total: number } {
  const build = upgradePrice(id);
  const beds = EXPANSION_SEQUENCE.find((e) => e.id === id)!.rooms.length * furniturePrice('kasur');
  return { build, beds, total: build + beds };
}

function nextFillDelay(rng: RandomSource): number {
  return 2 + Math.floor(rng() * 7); // pelanggan datang 2..8 hari setelah kamar siap/kosong
}

function makeTenant(sequence: number, base: number, day: number, rng: RandomSource, options: EconomySimulationOptions): SimTenant {
  const choices = buildRentContractOptions(base, day);
  const contract = options.contract === 'mixed'
    ? choices[(sequence - 1) % choices.length]
    : choices.find((o) => o.type === (options.contract ?? 'monthly'))!;
  return {
    contract: contract.type,
    rent: contract.cycleRent,
    deposit: computeDeposit(base),
    rentStatus: 'paid',
    nextBillDay: nextContractBillDay(day, contract.type),
    lateDays: 0,
    lateDurationDays: options.stressArrears ? (sequence === 1 ? 20 : 3) : (rng() < 0.1 ? 20 : 3),
    stayCycles: 6 + Math.floor(rng() * 7),
    cyclesPaid: 0,
  };
}

type MutableReport = { -readonly [K in keyof SimReport]: SimReport[K] };

function copyReport(r: MutableReport): SimReport {
  return { ...r };
}

/** Jalankan simulasi ekonomi harian deterministik (klan konstanta game, tanpa DOM). */
export function simulateEconomy(options: EconomySimulationOptions): EconomySimulationResult {
  const difficulty = options.difficulty;
  const playStyle = options.playStyle;
  const days = Math.max(1, Math.floor(options.days ?? 365));
  const seed = options.seed ?? 20261212;
  const rng = createSeededRandom(seed);
  const preset = DIFFICULTY_PRESETS[difficulty];
  const billMult = preset.billMultiplier;

  let money = options.openingCash ?? preset.startingMoney;
  let criticalStart: number | null = null;
  const rating = preset.startingRating;
  let fasadMewah = false;
  let acUpgrades = 0;
  let expansionsBuilt = 0;
  let tenantsCreated = 0;

  const rooms: SimRoom[] = [
    { id: 101, block: 'A', furniture: withFurniture('kasur'), tenant: null, fillDaysLeft: 0 },
    { id: 102, block: 'A', furniture: emptyFurniture(), tenant: null, fillDaysLeft: 0 },
    { id: 103, block: 'A', furniture: emptyFurniture(), tenant: null, fillDaysLeft: 0 },
  ];
  for (const room of rooms) {
    if (hasBed(room)) room.fillDaysLeft = nextFillDelay(rng);
  }

  const summary: MutableReport = {
    day: 1,
    lowestCash: money,
    unpaidSalary: 0,
    outstandingLoan: Math.max(0, options.openingLoan ?? 0),
    salaryPaid: 0,
    loanPaid: 0,
    bankruptcyDay: null,
    recoveredCrises: 0,
    money,
    totalIncome: 0,
    totalExpense: 0,
    rentIncome: 0,
    billsExpense: 0,
    dailyOpExpense: 0,
    constructionSpend: 0,
    renovationSpend: 0,
    roomsTotal: rooms.length,
    roomsOccupied: 0,
    roomsVacant: rooms.length,
    vacantRoomNights: 0,
    tenantsMovedIn: 0,
    tenantsMovedOut: 0,
    tenantsFled: 0,
    arrearsEvents: 0,
    lateDays: 0,
    expansionsBuilt: 0,
    fasadMewah: false,
    acUpgrades: 0,
    rating,
    rentPotential10Day: 0,
  };
  const reports: SimReport[] = [];

  const fillRoom = (room: SimRoom, day: number): void => {
    if (!hasBed(room) || room.tenant) return;
    const rent = roomCycleRent(room, rating, fasadMewah);
    tenantsCreated += 1;
    // Tenant masuk: bayar uang sewa siklus pertama di muka & titip deposit.
    const t = makeTenant(tenantsCreated, rent, day, rng, options);
    room.tenant = t;
    money += t.rent;
    summary.rentIncome += t.rent;
    summary.totalIncome += t.rent;
    summary.tenantsMovedIn += 1;
    room.fillDaysLeft = 0;
  };

  const vacateRoom = (room: SimRoom, kind: 'moved_out' | 'fled'): void => {
    const t = room.tenant;
    if (!t) return;
    if (kind === 'moved_out') summary.tenantsMovedOut += 1;
    else {
      // Kabur tanpa bayar: deposit yang ditahan jadi pengaman kas.
      money += t.deposit;
      summary.rentIncome += t.deposit;
      summary.totalIncome += t.deposit;
      summary.tenantsFled += 1;
    }
    room.tenant = null;
    room.fillDaysLeft = nextFillDelay(rng);
  };

  const tryBuy = (): void => {
    if (playStyle === 'pasif') return;
    const reserve = Math.max(0, options.reserve ?? 0);
    const bedPrice = furniturePrice('kasur');
    const fasadPrice = upgradePrice('fasad_mewah');
    const acPrice = furniturePrice('ac');
    const nextExpansion = EXPANSION_SEQUENCE.find(
      (e) => !rooms.some((r) => r.id === e.rooms[0])
    );

    const buyBed = (): boolean => {
      const room = rooms.find((r) => !hasBed(r));
      if (!room || money < bedPrice) return false;
      room.furniture.kasur = true;
      room.fillDaysLeft = nextFillDelay(rng);
      money -= bedPrice;
      summary.renovationSpend += bedPrice;
      summary.totalExpense += bedPrice;
      return true;
    };

    const buyFasad = (buffer: number): boolean => {
      if (fasadMewah || money < fasadPrice + Math.max(buffer, reserve)) return false;
      fasadMewah = true;
      money -= fasadPrice;
      summary.renovationSpend += fasadPrice;
      summary.totalExpense += fasadPrice;
      return true;
    };

    const buyAc = (buffer: number): boolean => {
      const room = rooms.find((r) => hasBed(r) && !r.furniture.ac);
      if (!room || money < acPrice + Math.max(buffer, reserve)) return false;
      room.furniture.ac = true;
      acUpgrades += 1;
      money -= acPrice;
      summary.renovationSpend += acPrice;
      summary.totalExpense += acPrice;
      return true;
    };

    const buildExpansion = (buffer: number): boolean => {
      if (!nextExpansion) return false;
      const cost = expansionTotalCost(nextExpansion.id);
      if (money < cost.total + Math.max(buffer, reserve)) return false;
      money -= cost.total;
      summary.constructionSpend += cost.build;
      summary.renovationSpend += cost.beds;
      summary.totalExpense += cost.total;
      expansionsBuilt += 1;
      for (const rid of nextExpansion.rooms) {
        rooms.push({
          id: rid,
          block: nextExpansion.block,
          furniture: withFurniture('kasur'),
          tenant: null,
          fillDaysLeft: nextFillDelay(rng),
        });
      }
      return true;
    };

    // Kasur dasar selalu diutamakan agar kamar bisa disewa (semua gaya non-pasif).
    if (buyBed()) return;
    if (playStyle === 'agresif') {
      if (buildExpansion(0)) return;
      if (!nextExpansion) {
        if (buyFasad(0)) return;
        buyAc(0);
      }
      return;
    }
    if (playStyle === 'hemat') {
      if (buildExpansion(1_000_000)) return;
      buyFasad(1_000_000);
      return;
    }
    // boros: fasad dulu, lalu AC, baru ekspansi (tanpa bantalan kas).
    if (buyFasad(0)) return;
    if (buyAc(0)) return;
    buildExpansion(0);
  };

  for (let day = 1; day <= days; day++) {
    summary.day = day;
    // 1) Belanja pembangunan/renovasi sesuai gaya main.
    tryBuy();

    // 2) Pagi: biaya harian dulu, kemudian tagihan rutin sebelum sewa diterima.
    const occupied = rooms.filter((r) => r.tenant);
    const acRooms = occupied.filter((r) => r.furniture.ac).length;
    const dailyCost = day === 1 ? 0 : ECONOMY_CONFIG.monthlyBills.dailyMinorOpCost +
      occupied.length * DAILY_WATER_PER_OCCUPIED_ROOM + acRooms * DAILY_ELEC_PER_AC;
    money -= dailyCost;
    summary.dailyOpExpense += dailyCost;
    summary.totalExpense += dailyCost;

    if (isBillingDay(day)) {
      const level = typeof options.level === 'function' ? options.level(day) : options.level ?? 1;
      const cycle = settleBillingCycle({
        day, money, occupiedRooms: occupied.length, acRooms,
        fanOrTvRooms: occupied.filter((r) => r.furniture.kipas || r.block === 'B').length,
        billMultiplier: kosBillMultiplier(billMult, level),
        staffDue: options.staffSalaryPerCycle ?? 0,
        unpaidStaffSalary: summary.unpaidSalary,
        loanBalance: summary.outstandingLoan,
        loanRate: ECONOMY_CONFIG.debt.bankMonthlyInterestRate,
        loanAutoDebit: options.autoDebit ?? true,
      });
      summary.billsExpense += money - cycle.money;
      summary.totalExpense += money - cycle.money;
      summary.unpaidSalary = cycle.unpaidStaffSalary;
      summary.outstandingLoan = cycle.loanBalance;
      summary.salaryPaid += cycle.staffPaid ? cycle.totalStaffDue : 0;
      summary.loanPaid += cycle.loanAutoDebitPaid;
      money = cycle.money;
    }

    // 3) Tanggal kontrak individual, bukan tanggal tagihan operasional kos.
    for (const room of occupied) {
      const t = room.tenant!;
      const due = t.rentStatus === 'paid' && day >= t.nextBillDay;
      const decision = decideRentDay({
        day, rentStatus: t.rentStatus, missedPayments: t.lateDays, nextBillDay: t.nextBillDay,
        politePayDay: t.rentStatus === 'late' ? t.nextBillDay + t.lateDurationDays : undefined,
        isLateRoll: due && (options.stressArrears ? t.cyclesPaid % 3 === 2 : rng() < scaleLateChance(0.14, preset)),
      });
      if (decision.kind === 'none') continue;
      if (decision.kind === 'flee') {
        vacateRoom(room, 'fled');
        continue;
      }
      if (decision.kind === 'keep_late' || decision.kind === 'start_late') {
        if (decision.kind === 'start_late') summary.arrearsEvents++;
        t.rentStatus = 'late';
        t.lateDays = decision.missedPayments;
        summary.lateDays++;
        continue;
      }
      money += t.rent;
      summary.rentIncome += t.rent;
      summary.totalIncome += t.rent;
      t.rentStatus = 'paid';
      t.lateDays = 0;
      if (++t.cyclesPaid >= t.stayCycles) vacateRoom(room, 'moved_out');
      else t.nextBillDay = nextContractBillDay(day, t.contract);
    }

    // 4) Masa kritis mengikuti morningSurprises, sebelum penghuni baru masuk.
    summary.lowestCash = Math.min(summary.lowestCash, money);
    if (summary.bankruptcyDay === null) {
      if (money < 0) {
        criticalStart ??= day;
        if (day - criticalStart >= ECONOMY_CONFIG.debt.criticalDebtDays) summary.bankruptcyDay = day;
      } else if (criticalStart !== null && summary.outstandingLoan <= 0) {
        summary.recoveredCrises++;
        criticalStart = null;
      }
    }

    // 5) Kamar siap huni yang kosong menarik calon penghuni setelah jeda 2..8 hari.
    for (const room of rooms) {
      if (!hasBed(room) || room.tenant) continue;
      if (room.fillDaysLeft <= 0) {
        fillRoom(room, day);
        continue;
      }
      room.fillDaysLeft -= 1;
      if (room.fillDaysLeft <= 0) fillRoom(room, day);
    }

    // 6) Catat kondisi kamar & potensi sewa untuk laporan.
    let occupiedNow = 0;
    let acNow = 0;
    let potential = 0;
    let vacantRentable = 0;
    for (const room of rooms) {
      const rentNow = roomCycleRent(room, rating, fasadMewah);
      if (hasBed(room)) potential += rentNow;
      if (room.furniture.ac) acNow += 1;
      if (room.tenant) occupiedNow += 1;
      else if (hasBed(room)) vacantRentable += 1;
    }
    if (vacantRentable > 0) summary.vacantRoomNights += vacantRentable;
    summary.money = money;
    summary.roomsTotal = rooms.length;
    summary.roomsOccupied = occupiedNow;
    summary.roomsVacant = rooms.length - occupiedNow;
    summary.expansionsBuilt = expansionsBuilt;
    summary.fasadMewah = fasadMewah;
    summary.acUpgrades = acUpgrades;
    summary.rating = rating;
    summary.rentPotential10Day = potential;

    if ((LONG_REPORT_DAYS as readonly number[]).includes(day)) {
      reports.push(copyReport(summary));
    }
  }

  summary.money = money;
  const finalReport = copyReport(summary);

  return {
    difficulty,
    playStyle,
    days,
    seed,
    reports,
    final: finalReport,
    totalRenovationSpend: summary.renovationSpend,
    totalConstructionSpend: summary.constructionSpend,
    totalArrearsEvents: summary.arrearsEvents,
    totalMovedOut: summary.tenantsMovedOut,
    totalFled: summary.tenantsFled,
    totalVacantRoomNights: summary.vacantRoomNights,
  };
}

export interface LaundryDayInput {
  readonly rating: number;
  readonly weather: 'sunny' | 'rain' | 'snow';
  readonly machineCount: number;
  /** Upgrade Laundry Mewah: tarif naik (+40%) & pengering lebih cepat (0,75×). */
  readonly luxuryUpgrade?: boolean;
}

export interface LaundryDayResult {
  readonly customersArrived: number;
  /** Kapasitas mesin: jumlah pelanggan yang benar-benar bisa dilayani hari itu. */
  readonly capacityCustomers: number;
  readonly customersServed: number;
  readonly customersLost: number;
  readonly clothesWashed: number;
  readonly revenue: number;
  readonly supplyCost: number;
  readonly profit: number;
}

/**
 * Simulasi keuntungan Laundry satu hari dari pelanggan aktual & kapasitas mesin:
 * - Jam buka 08.00–18.00 (10 jam in-game = 10 × 45 detik nyata).
 * - Pelanggan datang tiap (11–18 dtk, rata 14,5 dtk) × faktor daya tarik kos × cuaca.
 * - Tiap mesin butuh cuci 9 dtk + pengering 5,04 dtk (+2 dtk bongkar-muat); 3 mesin
 *   membatasi jumlah pelanggan yang terlayani, sisanya hilang.
 * - Tarif per pakaian dari `laundryPricePerItem` (Kilat +45%); rata-rata 2,5 pakaian
 *   per pelanggan (1..4 pakaian) & porsi Kilat sesuai cuaca, asumsi selesai tepat waktu.
 * - Modal deterjen+pewangi `laundryCostPerItem` per pakaian.
 */
export function simulateLaundryDay(input: LaundryDayInput): LaundryDayResult {
  const openSeconds =
    (LAUNDRY_CLOSE_HOUR - LAUNDRY_OPEN_HOUR) * SECONDS_PER_IN_GAME_HOUR;
  const ratingNorm = Math.max(0, Math.min(1, (input.rating - 2.5) / 2.5));
  const factor = Math.max(0.42, Math.min(1.25, 1.0 - ratingNorm * 0.36));
  const weatherMult = getLaundrySpawnDelayMultiplier(input.weather);
  const arrivalInterval = 14.5 * factor * weatherMult;
  const customersArrived = Math.floor(openSeconds / arrivalInterval);

  const drySeconds =
    (input.luxuryUpgrade
      ? LAUNDRY_WASH_SECONDS * 0.75
      : LAUNDRY_WASH_SECONDS) * 0.56;
  const handlingSeconds = 2;
  const cycleSeconds = LAUNDRY_WASH_SECONDS + drySeconds + handlingSeconds;
  const cyclesPerMachine = Math.floor(openSeconds / cycleSeconds);
  const capacityCustomers = Math.max(0, input.machineCount) * cyclesPerMachine;
  const customersServed = Math.min(customersArrived, capacityCustomers);
  const customersLost = Math.max(0, customersArrived - customersServed);

  const avgClothesPerCustomer = 2.5; // 1..4 pakaian, nilai rata-rata
  const clothesWashed = Math.round(customersServed * avgClothesPerCustomer);

  const luxury = Boolean(input.luxuryUpgrade);
  const kilatChance = input.weather === 'rain' ? 0.45 : 0.3;
  const regularPrice = laundryPricePerItem(luxury, 'reguler');
  const kilatPrice = laundryPricePerItem(luxury, 'kilat');
  const weightedPrice = Math.round(
    (1 - kilatChance) * regularPrice + kilatChance * kilatPrice
  );
  const kilatCustomers = Math.round(customersServed * kilatChance);
  const revenue = clothesWashed * weightedPrice + kilatCustomers * LAUNDRY_KILAT_ONTIME_TIP;
  const supplyCost = Math.round(
    clothesWashed * ECONOMY_CONFIG.sideBusiness.laundryCostPerItem
  );

  return {
    customersArrived,
    capacityCustomers,
    customersServed,
    customersLost,
    clothesWashed,
    revenue,
    supplyCost,
    profit: revenue - supplyCost,
  };
}

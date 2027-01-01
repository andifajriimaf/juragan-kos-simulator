// Audit Laundry Kiloan (P4-31..P4-34 & P4-37):
// - Antrean Laundry dulu dibatasi 3 pelanggan -> sekarang ikut perkembangan usaha.
// - Frekuensi kedatangan pelanggan, keuntungan bersih (gaji, listrik, air,
//   bahan baku), & perbandingan otomatis (Mbak Rini) vs kerja manual pemain.
// Murni tanpa DOM/Three.js; semua angka dibaca dari state & konstanta game.

import { laundryPhaseSeconds, needsService } from './laundryOperations.ts';
import type { GameState } from '../../types.ts';
import { LAUNDRY_CLOSE_HOUR, LAUNDRY_OPEN_HOUR, formatRp } from '../../data/data.ts';
import { BILLING_CYCLE_DAYS, ECONOMY_CONFIG } from '../../data/economyConfig.ts';
import { SECONDS_PER_IN_GAME_HOUR } from '../core/gameClockTick.ts';
import { getRiniLaundrySpeedMultiplier } from '../core/automationUpgrades.ts';
import { getStaffSalary, isStaffOnStrike } from './staffSalary.ts';
import {
  LAUNDRY_KILAT_ONTIME_TIP,
  getLaundrySpawnDelayMultiplier,
  laundryKilatChance,
  laundryPricePerItem,
} from './laundryService.ts';
import {
  DAILY_ELEC_PER_LAUNDRY_MACHINE,
  DAILY_WATER_PER_LAUNDRY_MACHINE,
  SOLAR_ELECTRICITY_DISCOUNT,
  WATER_FILTER_WATER_DISCOUNT,
} from './greenUtilities.ts';

/** Perkiraan waktu bongkar-muat satu pelanggan di mesin (detik nyata). */
const LAUNDRY_HANDLING_SECONDS = 2;
/** Rata-rata pakaian per pelanggan (1..4 pakaian). */
const LAUNDRY_AVG_CLOTHES_PER_CUSTOMER = 2.5;
/** Perkiraan waktu kerja manual pemain per pelanggan (detik nyata). */
export const LAUNDRY_MANUAL_SECONDS_PER_CUSTOMER = 30;

// ── P4-31 & P4-32: kapasitas antrean Laundry mengikuti perkembangan usaha ──

/** Batas antrean Laundry lama: 3 pelanggan (tetap). */
export const LAUNDRY_QUEUE_BASE_CAPACITY = 3;
export const LAUNDRY_QUEUE_MAX_CAPACITY = 6;
export const LAUNDRY_QUEUE_LUXURY_BONUS = 1;
export const LAUNDRY_QUEUE_STAFF_BONUS = 1;
export const LAUNDRY_QUEUE_REPUTATION_STEP = 25;
export const LAUNDRY_QUEUE_REPUTATION_MAX_BONUS = 2;

export interface LaundryQueueCapacityPart {
  readonly id: 'dasar' | 'laundry_mewah' | 'staf' | 'reputasi';
  readonly label: string;
  readonly capacity: number;
}

/** Rincian kapasitas antrean: dasar 3 pelanggan + bonus perkembangan usaha. */
export function getLaundryQueueCapacityParts(state: GameState): LaundryQueueCapacityPart[] {
  const parts: LaundryQueueCapacityPart[] = [
    { id: 'dasar', label: 'Antrean dasar', capacity: LAUNDRY_QUEUE_BASE_CAPACITY },
  ];
  if (state.upgrades?.laundry_mewah) {
    parts.push({
      id: 'laundry_mewah',
      label: 'Laundry Mewah (ruang tunggu lebih luas)',
      capacity: LAUNDRY_QUEUE_LUXURY_BONUS,
    });
  }
  if (state.laundryStaffHired) {
    parts.push({ id: 'staf', label: 'Mbak Rini membantu antrean', capacity: LAUNDRY_QUEUE_STAFF_BONUS });
  }
  const served = Math.max(0, Math.floor(state.story?.laundryServedCount ?? 0));
  const bonus = Math.min(
    LAUNDRY_QUEUE_REPUTATION_MAX_BONUS,
    Math.floor(served / LAUNDRY_QUEUE_REPUTATION_STEP)
  );
  if (bonus > 0) {
    parts.push({ id: 'reputasi', label: `Pelanggan dilayani (${served})`, capacity: bonus });
  }
  return parts;
}

/** Kapasitas antrean Laundry hari ini (3..6) — pengganti batas tetap 3 pelanggan. */
export function getLaundryQueueCapacity(state: GameState): number {
  const parts = getLaundryQueueCapacityParts(state);
  let total = 0;
  for (let i = 0; i < parts.length; i++) total += parts[i].capacity;
  return Math.max(LAUNDRY_QUEUE_BASE_CAPACITY, Math.min(LAUNDRY_QUEUE_MAX_CAPACITY, total));
}

export type LaundryQueueVerdict = 'lengang' | 'pas' | 'penuh';

export interface LaundryQueueEvaluation {
  readonly queue: number;
  readonly capacity: number;
  readonly waitingDropoff: number;
  readonly inService: number;
  readonly freeSlots: number;
  readonly verdict: LaundryQueueVerdict;
  readonly advice: string;
  readonly key: string;
}

/** Evaluasi antrean Laundry: isi antrean vs kapasitas yang ikut berkembang. */
export function evaluateLaundryQueue(state: GameState): LaundryQueueEvaluation {
  const customers = state.laundry?.customers ?? [];
  const capacity = getLaundryQueueCapacity(state);
  let waitingDropoff = 0;
  for (let i = 0; i < customers.length; i++) {
    if (customers[i].status === 'waiting_dropoff') waitingDropoff += 1;
  }
  const queue = customers.length;
  const freeSlots = Math.max(0, capacity - queue);
  const verdict: LaundryQueueVerdict =
    freeSlots === 0 ? 'penuh' : queue * 2 >= capacity ? 'pas' : 'lengang';
  const advice =
    verdict === 'penuh'
      ? `Antrean penuh (${queue}/${capacity}) — pelanggan baru ditolak. Upgrade Laundry Mewah, rekrut Mbak Rini, atau tambah pelanggan dilayani.`
      : verdict === 'pas'
        ? `Antrean terisi ${queue}/${capacity} — masih ada ${freeSlots} slot.`
        : `Antrean lengang (${queue}/${capacity}) — pelanggan langsung dilayani.`;
  return {
    queue,
    capacity,
    waitingDropoff,
    inService: queue - waitingDropoff,
    freeSlots,
    verdict,
    advice,
    key: `lqueue:${queue}:${capacity}:${waitingDropoff}`,
  };
}

// ── P4-33: frekuensi kedatangan pelanggan Laundry ──────────────────────────

/** Jeda dasar kedatangan pelanggan (detik nyata): timer spawn 11..18 dtk (rata 14,5). */
export const LAUNDRY_BASE_ARRIVAL_INTERVAL_SEC = 14.5;

/** Faktor daya tarik kos (rumus sama dengan spawn pelanggan di main): kecil = lebih cepat ramai. */
export function computeKosAttractivenessDelayFactor(state: GameState): number {
  const ratingNorm = Math.max(0, Math.min(1, (state.rating - 2.5) / 2.5));
  let factor = 1.0 - ratingNorm * 0.36;
  if (state.upgrades?.fasad_mewah) factor -= 0.08;
  if (state.upgrades?.taman_mewah) factor -= 0.06;
  if (state.upgrades?.wifi_pro) factor -= 0.05;
  if (state.hasPetCat) factor -= 0.04;
  const trashSpots = state.trashSpots ?? [];
  let dirtyTrash = 0;
  for (let i = 0; i < trashSpots.length; i++) if (trashSpots[i].active) dirtyTrash += 1;
  if (dirtyTrash === 0) factor -= 0.05;
  else factor += Math.min(0.2, dirtyTrash * 0.05);
  return Math.max(0.42, Math.min(1.25, factor));
}

/** Rata-rata jeda kedatangan pelanggan Laundry (detik nyata) dari rating, kebersihan, & cuaca. */
export function getLaundryArrivalIntervalSec(state: GameState): number {
  return (
    LAUNDRY_BASE_ARRIVAL_INTERVAL_SEC *
    computeKosAttractivenessDelayFactor(state) *
    getLaundrySpawnDelayMultiplier(state.weather)
  );
}

function countLaundryMachines(state: GameState): number {
  if (state.sideBusiness !== 'laundry') return 0;
  return state.laundry?.machines?.length ?? 0;
}

function getLaundryOpenSeconds(): number {
  return (LAUNDRY_CLOSE_HOUR - LAUNDRY_OPEN_HOUR) * SECONDS_PER_IN_GAME_HOUR;
}

function getLaundrySpeedMultiplier(state: GameState): number {
  return isStaffOnStrike(state, 'rini', state.day) ? 1 : getRiniLaundrySpeedMultiplier(state);
}

/** Satu siklus cuci + kering + bongkar-muat (detik nyata) sesuai kecepatan mesin sekarang. */
function getLaundryCycleSeconds(state: GameState): number {
  return laundryPhaseSeconds(state, false, false) + laundryPhaseSeconds(state, true, false) + LAUNDRY_HANDLING_SECONDS;
}

/** Kapasitas mesin Laundry per hari in-game (pelanggan yang sanggup dilayani). */
export function getLaundryDailyCapacity(state: GameState): number {
  if (state.sideBusiness !== 'laundry') return 0;
  const machines = state.laundry?.machines.filter(m => !needsService(m)).length ?? 0;
  if (machines <= 0) return 0;
  const cycle = getLaundryCycleSeconds(state);
  if (cycle <= 0) return 0;
  const cycles = Math.floor((getLaundryOpenSeconds() * getLaundrySpeedMultiplier(state)) / cycle);
  return Math.max(0, machines * cycles);
}

export type LaundryArrivalVerdict = 'sepi' | 'seimbang' | 'padat';

export interface LaundryArrivalEvaluation {
  readonly intervalSec: number;
  readonly arrivalsPerDay: number;
  readonly capacityPerDay: number;
  readonly queueCapacity: number;
  readonly lostPerDay: number;
  readonly verdict: LaundryArrivalVerdict;
  readonly detail: string;
  readonly advice: string;
  readonly key: string;
}

/** Evaluasi frekuensi kedatangan pelanggan vs kapasitas mesin & antrean Laundry. */
export function evaluateLaundryArrivalFrequency(state: GameState): LaundryArrivalEvaluation {
  const intervalSec = getLaundryArrivalIntervalSec(state);
  const arrivalsPerDay = intervalSec > 0 ? Math.floor(getLaundryOpenSeconds() / intervalSec) : 0;
  const capacityPerDay = getLaundryDailyCapacity(state);
  const queueCapacity = getLaundryQueueCapacity(state);
  const lostPerDay = Math.max(0, arrivalsPerDay - capacityPerDay);
  let verdict: LaundryArrivalVerdict;
  let advice: string;
  if (capacityPerDay <= 0) {
    verdict = 'sepi';
    advice = 'Laundry belum punya mesin aktif — buka usaha Laundry di Blok B dulu.';
  } else if (arrivalsPerDay > capacityPerDay) {
    verdict = 'padat';
    advice = `Pelanggan ±${arrivalsPerDay}/hari melebihi kapasitas ${capacityPerDay}/hari — ±${lostPerDay} pelanggan hilang. Upgrade Laundry Mewah, pasang Otomasi Mbak Rini, atau tambah mesin.`;
  } else if (arrivalsPerDay * 100 < capacityPerDay * 55) {
    verdict = 'sepi';
    advice = `Pelanggan ±${arrivalsPerDay}/hari masih di bawah kapasitas ${capacityPerDay}/hari — naikkan rating, pasang WiFi Pro/Fasad Mewah, & bersihkan sampah biar lebih ramai.`;
  } else {
    verdict = 'seimbang';
    advice = `Pelanggan ±${arrivalsPerDay}/hari cocok dengan kapasitas ${capacityPerDay}/hari (antrean ${queueCapacity} pelanggan).`;
  }
  return {
    intervalSec,
    arrivalsPerDay,
    capacityPerDay,
    queueCapacity,
    lostPerDay,
    verdict,
    detail: `±${arrivalsPerDay} pelanggan/hari · tiap ${intervalSec.toFixed(1)} dtk · mesin sanggup ${capacityPerDay}/hari · antrean ${queueCapacity}`,
    advice,
    key: `larr:${arrivalsPerDay}:${capacityPerDay}:${queueCapacity}:${Math.round(intervalSec * 10)}`,
  };
}

// ── P4-34: keuntungan bersih Laundry (gaji, listrik, air, bahan baku) ───────

export interface LaundryProfitReport {
  readonly revenue: number;
  readonly repairCost: number;
  readonly supplyCost: number;
  readonly electricityCost: number;
  readonly waterCost: number;
  readonly wageCost: number;
  readonly totalCost: number;
  readonly netProfit: number;
  readonly marginPct: number;
  readonly customersServed: number;
  readonly clothesWashed: number;
  readonly customersLost: number;
  readonly key: string;
}

export function getLaundryElectricityCost(state: GameState): number {
  const raw = countLaundryMachines(state) * DAILY_ELEC_PER_LAUNDRY_MACHINE;
  return state.upgrades?.panel_surya ? Math.round(raw * (1 - SOLAR_ELECTRICITY_DISCOUNT)) : raw;
}

export function getLaundryWaterCost(state: GameState): number {
  const raw = countLaundryMachines(state) * DAILY_WATER_PER_LAUNDRY_MACHINE;
  return state.upgrades?.filter_tandon ? Math.round(raw * (1 - WATER_FILTER_WATER_DISCOUNT)) : raw;
}

/** Gaji Mbak Rini dibagi rata per hari (gaji per siklus 10 hari ÷ 10). */
export function getLaundryStaffDailyWage(state: GameState): number {
  return Math.round(getStaffSalary(state, 'rini') / BILLING_CYCLE_DAYS);
}

/** Gaji Mbak Rini yang dihitung hari ini (0 bila belum direkrut / usaha belum buka). */
export function getLaundryDailyWageCost(state: GameState): number {
  if (!state.laundryStaffHired || state.sideBusiness !== 'laundry') return 0;
  return getLaundryStaffDailyWage(state);
}

function buildLaundryProfitReport(
  revenue: number,
  clothesWashed: number,
  customersServed: number,
  customersLost: number,
  state: GameState,
  keyPrefix: string,
  repairCost = 0
): LaundryProfitReport {
  const supplyCost = Math.round(clothesWashed * ECONOMY_CONFIG.sideBusiness.laundryCostPerItem);
  const electricityCost = getLaundryElectricityCost(state);
  const waterCost = getLaundryWaterCost(state);
  const wageCost = getLaundryDailyWageCost(state);
  const totalCost = supplyCost + electricityCost + waterCost + wageCost + repairCost;
  const netProfit = revenue - totalCost;
  return {
    revenue,
    repairCost,
    supplyCost,
    electricityCost,
    waterCost,
    wageCost,
    totalCost,
    netProfit,
    marginPct: revenue > 0 ? Math.round((netProfit / revenue) * 100) : 0,
    customersServed,
    clothesWashed,
    customersLost,
    key: `${keyPrefix}:${revenue}:${clothesWashed}:${totalCost}:${customersServed}`,
  };
}

/** Keuntungan bersih Laundry hari ini dari omzet aktual & semua biaya harian. */
export function computeLaundryNetProfit(state: GameState): LaundryProfitReport {
  const laundry = state.laundry;
  return buildLaundryProfitReport(
    laundry?.todayRevenue ?? 0,
    laundry?.todayClothesWashed ?? 0,
    laundry?.todayCustomersServed ?? 0,
    0,
    state,
    'laundry-now',
    laundry?.todayRepairs
  );
}

interface LaundryDayProjection {
  readonly served: number;
  readonly lost: number;
  readonly clothes: number;
  readonly revenue: number;
  readonly supplyCost: number;
}

/** Proyeksi satu hari buka Laundry dari pelanggan, mesin, cuaca, & tarif hari ini. */
function projectLaundryDay(state: GameState): LaundryDayProjection {
  const intervalSec = getLaundryArrivalIntervalSec(state);
  const arrivals = intervalSec > 0 ? Math.floor(getLaundryOpenSeconds() / intervalSec) : 0;
  const capacity = getLaundryDailyCapacity(state);
  const served = Math.min(arrivals, capacity);
  const lost = Math.max(0, arrivals - served);
  const clothes = Math.round(served * LAUNDRY_AVG_CLOTHES_PER_CUSTOMER);
  const luxury = Boolean(state.upgrades?.laundry_mewah);
  const kilatChance = laundryKilatChance(luxury, state.weather);
  const weightedPrice = Math.round(
    (1 - kilatChance) * laundryPricePerItem(luxury, 'reguler') +
      kilatChance * laundryPricePerItem(luxury, 'kilat')
  );
  const kilatCustomers = Math.round(served * kilatChance);
  const revenue = clothes * weightedPrice + kilatCustomers * LAUNDRY_KILAT_ONTIME_TIP;
  const supplyCost = Math.round(clothes * ECONOMY_CONFIG.sideBusiness.laundryCostPerItem);
  return { served, lost, clothes, revenue, supplyCost };
}

/** Perkiraan keuntungan bersih satu hari penuh (pelanggan, mesin, cuaca, & biaya hari ini). */
export function estimateLaundryDailyProfit(state: GameState): LaundryProfitReport {
  const p = projectLaundryDay(state);
  return buildLaundryProfitReport(p.revenue, p.clothes, p.served, p.lost, state, 'laundry-est');
}

// ── P4-37: keuntungan otomatis vs pekerjaan manual pemain ───────────────────

export interface LaundryAutoVsManualReport {
  readonly projectedCustomers: number;
  readonly manualNetProfit: number;
  readonly autoNetProfit: number;
  readonly dailyWage: number;
  readonly savedMinutesPerDay: number;
  readonly breakEvenCustomers: number;
  readonly staffHired: boolean;
  readonly autoCoversWage: boolean;
  readonly advice: string;
  readonly key: string;
}

/** Evaluasi otomatis (Mbak Rini) vs kerja manual: laba bersih, hemat waktu, & titik impas gaji. */
export function evaluateLaundryAutoVsManual(state: GameState): LaundryAutoVsManualReport {
  const p = projectLaundryDay(state);
  const fixedCost = getLaundryElectricityCost(state) + getLaundryWaterCost(state);
  const manualNetProfit = p.revenue - p.supplyCost - fixedCost;
  const dailyWage = getLaundryStaffDailyWage(state);
  const autoNetProfit = manualNetProfit - dailyWage;
  const marginPerCustomer = p.served > 0 ? (p.revenue - p.supplyCost) / p.served : 0;
  const breakEvenCustomers = marginPerCustomer > 0 ? Math.ceil(dailyWage / marginPerCustomer) : 0;
  const savedMinutesPerDay = Math.round((p.served * LAUNDRY_MANUAL_SECONDS_PER_CUSTOMER) / 60);
  const staffHired = Boolean(state.laundryStaffHired);
  const autoCoversWage = breakEvenCustomers <= 0 ? p.served > 0 : p.served >= breakEvenCustomers;
  let advice: string;
  if (p.served <= 0) {
    advice = 'Belum ada pelanggan — merekrut Mbak Rini belum menambah untung.';
  } else if (autoCoversWage) {
    advice = `Otomatis untung ${formatRp(autoNetProfit)}/hari setelah gaji ${formatRp(dailyWage)} & hemat ±${savedMinutesPerDay} menit kerja manual.`;
  } else {
    advice = `Pelanggan ±${p.served}/hari belum menutup gaji Mbak Rini ${formatRp(dailyWage)}/hari (impas di ${breakEvenCustomers} pelanggan/hari) — kerja manual ${formatRp(manualNetProfit)}/hari lebih hemat.`;
  }
  return {
    projectedCustomers: p.served,
    manualNetProfit,
    autoNetProfit,
    dailyWage,
    savedMinutesPerDay,
    breakEvenCustomers,
    staffHired,
    autoCoversWage,
    advice,
    key: `automan:${p.served}:${manualNetProfit}:${dailyWage}:${breakEvenCustomers}`,
  };
}

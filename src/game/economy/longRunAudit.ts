// E-39: Simulasi permainan jangka panjang 3–5 tahun dengan seluruh fitur aktif.
// Murni: memakai simulator ekonomi produksi (`simulateEconomy`) dengan kontrak campuran,
// semua usaha sampingan (Laundry + staf/mewah, kebun 4 bedeng, memancing, warung),
// 3 ekspansi (12 kamar), fasad mewah, AC, staf, & auto-debit — plus audit tahunan.

import type { DifficultyId } from '../core/difficulty.ts';
import { DIFFICULTY_PRESETS } from '../core/difficulty.ts';
import { formatRp } from '../../data/data.ts';
import { ECONOMY_CONFIG } from '../../data/economyConfig.ts';
import {
  simulateEconomy,
  type EconomySimulationResult,
  type SimPlayStyle,
  type SimReport,
} from './economySimulator.ts';
import type { SimSideBusinessOptions } from './sideBusinessDaily.ts';

/** 3 tahun (1.095 hari) & 5 tahun (1.825 hari) — batas atas simulasi jangka panjang. */
export const THREE_YEAR_DAYS = 365 * 3;
export const FIVE_YEAR_DAYS = 365 * 5;
/** Snapshot laporan tiap akhir tahun: 365, 730, 1095, 1460, 1825. */
export const YEARLY_REPORT_DAYS = [365, 730, 1095, 1460, 1825] as const;
export const LONG_RUN_SEED = 20261212;

/** Semua fitur usaha sampingan aktif (Laundry premium + staf, kebun penuh, pancing maksimal, warung). */
export const FULL_FEATURE_SIDE_BUSINESSES: SimSideBusinessOptions = {
  laundry: true,
  garden: true,
  fishing: true,
  warung: true,
  gardenPlots: 4,
  laundryMachines: 3,
  laundryLuxury: true,
  laundryStaff: true,
  fishingCasts: 30,
};

export interface LongRunScenario {
  readonly id: string;
  readonly label: string;
  readonly difficulty: DifficultyId;
  readonly playStyle: SimPlayStyle;
  readonly openingCash?: number;
  /** Gaji staf per siklus 10 hari (0 = belum ada staf di skenario ini). */
  readonly staffSalaryPerCycle?: number;
  readonly reserve?: number;
  /** True untuk skenario kaya yang wajib mencapai seluruh pengembangan (12 kamar, fasad, AC). */
  readonly expectFullDevelopment?: boolean;
}

/** Skenario "seluruh fitur aktif": sultan (modal besar), normal agresif, & normal hemat. */
export const FULL_FEATURE_SCENARIOS: readonly LongRunScenario[] = [
  {
    id: 'sultan',
    label: 'Sultan santai · semua fitur + 2 staf + semua usaha',
    difficulty: 'santai',
    playStyle: 'agresif',
    openingCash: 30_000_000,
    staffSalaryPerCycle:
      ECONOMY_CONFIG.staff.kangUjangMonthlySalary + ECONOMY_CONFIG.staff.mbakRiniMonthlySalary,
    reserve: 500_000,
    expectFullDevelopment: true,
  },
  {
    id: 'normal_agresif',
    label: 'Normal agresif · semua usaha sampingan',
    difficulty: 'normal',
    playStyle: 'agresif',
    reserve: 500_000,
  },
  {
    id: 'normal_hemat',
    label: 'Normal hemat · semua usaha sampingan',
    difficulty: 'normal',
    playStyle: 'hemat',
    reserve: 500_000,
  },
];

export interface LongRunScenarioResult {
  id: string;
  label: string;
  days: number;
  openingCash: number;
  final: SimReport;
  yearly: readonly SimReport[];
  deterministic: boolean;
  finite: boolean;
  bookkeeping: boolean;
  issues: string[];
  summary: string;
  key: string;
}

export interface LongRunAuditResult {
  scenarios: LongRunScenarioResult[];
  days: number;
  ok: boolean;
  issues: string[];
  summary: string;
  key: string;
}

const REPORT_NUMERIC_FIELDS: readonly (keyof SimReport)[] = [
  'day',
  'unpaidSalary',
  'outstandingLoan',
  'salaryPaid',
  'loanPaid',
  'lowestCash',
  'recoveredCrises',
  'money',
  'totalIncome',
  'totalExpense',
  'rentIncome',
  'sideIncome',
  'billsExpense',
  'dailyOpExpense',
  'constructionSpend',
  'renovationSpend',
  'roomsTotal',
  'roomsOccupied',
  'roomsVacant',
  'vacantRoomNights',
  'tenantsMovedIn',
  'tenantsMovedOut',
  'tenantsFled',
  'arrearsEvents',
  'lateDays',
  'expansionsBuilt',
  'acUpgrades',
  'rating',
  'rentPotential10Day',
];

function reportIsFinite(report: SimReport): boolean {
  for (const key of REPORT_NUMERIC_FIELDS) {
    const value = report[key];
    if (typeof value !== 'number' || !Number.isFinite(value)) return false;
  }
  return true;
}

function reportBookkeepingMatches(report: SimReport, openingCash: number): boolean {
  return report.money === openingCash + report.totalIncome - report.totalExpense;
}

/**
 * Jalankan satu skenario jangka panjang (default 5 tahun) dua kali untuk membuktikan
 * determinisme, lalu audit seluruh snapshot tahunan.
 */
export function runLongRunScenario(scenario: LongRunScenario, days = FIVE_YEAR_DAYS): LongRunScenarioResult {
  const safeDays = Math.max(1, Math.floor(days));
  const openingCash = scenario.openingCash ?? DIFFICULTY_PRESETS[scenario.difficulty].startingMoney;
  const reportDays = YEARLY_REPORT_DAYS.filter((d) => d <= safeDays);
  const options = {
    difficulty: scenario.difficulty,
    playStyle: scenario.playStyle,
    days: safeDays,
    seed: LONG_RUN_SEED,
    contract: 'mixed' as const,
    sideBusinesses: FULL_FEATURE_SIDE_BUSINESSES,
    autoDebit: true,
    openingCash,
    staffSalaryPerCycle: scenario.staffSalaryPerCycle,
    reserve: scenario.reserve ?? 0,
    level: (day: number) => (day <= 90 ? 1 : 10),
    reportDays,
  };
  const first: EconomySimulationResult = simulateEconomy(options);
  const second: EconomySimulationResult = simulateEconomy(options);
  const deterministic = JSON.stringify(first) === JSON.stringify(second);
  const snapshots = [...first.reports, first.final];

  const finite = snapshots.every(reportIsFinite);
  const bookkeeping = snapshots.every((r) => reportBookkeepingMatches(r, openingCash));
  const issues: string[] = [];
  if (!deterministic) issues.push('Hasil simulasi tidak deterministik antar dua kali jalan.');
  if (!finite) issues.push('Ada angka tidak terhingga/NaN di laporan simulasi.');
  if (!bookkeeping) issues.push('Buku kas tidak cocok: saldo ≠ modal awal + pemasukan − pengeluaran.');
  if (first.final.tenantsMovedIn <= 0) issues.push('Tidak ada penghuni yang masuk selama simulasi.');
  for (const report of snapshots) {
    if (report.roomsOccupied + report.roomsVacant !== report.roomsTotal) {
      issues.push(`Hari ${report.day}: kamar terisi + kosong ≠ total kamar.`);
      break;
    }
  }

  const final = first.final;
  if (scenario.expectFullDevelopment) {
    if (final.expansionsBuilt !== 3 || final.roomsTotal !== 12) {
      issues.push(`Pengembangan belum lengkap: ${final.expansionsBuilt}/3 ekspansi (${final.roomsTotal} kamar).`);
    }
    if (!final.fasadMewah) issues.push('Fasad Mewah belum terbeli pada skenario seluruh fitur.');
    if (final.acUpgrades < 3) issues.push(`AC baru terpasang ${final.acUpgrades} — fitur AC belum aktif.`);
    if (final.sideIncome <= 0) issues.push('Pemasukan usaha sampingan masih nol.');
    if (final.bankruptcyDay !== null) issues.push(`Bangkrut di hari ${final.bankruptcyDay}.`);
  }

  const yearly = first.reports;
  const summary =
    `🏁 ${scenario.label}: ${safeDays} hari (${(safeDays / 365).toFixed(1)} thn) · ` +
    `kas ${formatRp(final.money)} · ${final.roomsOccupied}/${final.roomsTotal} kamar · ` +
    `${final.tenantsMovedIn} masuk/${final.tenantsMovedOut} pindah/${final.tenantsFled} kabur · ` +
    `${final.expansionsBuilt}/3 ekspansi · samping ${formatRp(final.sideIncome)}` +
    `${final.bankruptcyDay !== null ? ` · bangkrut hari ${final.bankruptcyDay}` : ''}`;

  return {
    id: scenario.id,
    label: scenario.label,
    days: safeDays,
    openingCash,
    final,
    yearly,
    deterministic,
    finite,
    bookkeeping,
    issues,
    summary,
    key: `longrun:${scenario.id}:${safeDays}:${final.money}:${final.roomsTotal}:${issues.length}`,
  };
}

/** Jalankan seluruh skenario "fitur aktif" 3–5 tahun & gabungkan temuannya. */
export function runLongRunAudit(days = FIVE_YEAR_DAYS): LongRunAuditResult {
  const scenarios = FULL_FEATURE_SCENARIOS.map((scenario) => runLongRunScenario(scenario, days));
  const issues: string[] = [];
  for (const row of scenarios) {
    for (const issue of row.issues) issues.push(`[${row.id}] ${issue}`);
  }
  const ok = issues.length === 0;
  const summary =
    `🏁 Simulasi jangka panjang ${days} hari (${(days / 365).toFixed(1)} thn) · ` +
    `${scenarios.length} skenario · ${ok ? 'semua target & buku kas aman' : `${issues.length} temuan`}`;
  return {
    scenarios,
    days,
    ok,
    issues,
    summary,
    key: `longrun-audit:${days}:${scenarios.length}:${issues.length}`,
  };
}

import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { TenantData } from '../src/types.ts';
import { buildRentContractOptions, sariAdvance } from '../src/game/economy/rentContracts.ts';
import { canRenewQuarterly } from '../src/game/economy/rentUpgrade.ts';
import { simulateEconomy, LONG_REPORT_DAYS } from '../src/game/economy/economySimulator.ts';
import { ECONOMY_CONFIG } from '../src/data/economyConfig.ts';

const base = { difficulty: 'normal', playStyle: 'pasif', seed: 1 } as const;

test('Sari membayar tepat 60 hari untuk semua periode termasuk minggu festival', () => {
  for (const day of [1, 6]) {
    for (const c of buildRentContractOptions(500_000, day)) {
      const advance = sariAdvance(c.cycleRent, c.type);
      assert.equal(advance.days, 60);
      assert.equal(advance.amount, c.total30Day * 2);
    }
  }
  assert.equal(sariAdvance(500_000).amount, 3_000_000);
});

test('perpanjangan DP menolak cicilan, tarif tertunda, rencana pindah dan klik ulang', () => {
  const t = { rentStatus: 'due' } as TenantData;
  assert.ok(canRenewQuarterly(t));
  for (const change of [{ partialRentPaid: 1 }, { pendingRent: 500000 }, { moveOutOnCycleEnd: true },
    { rentStatus: 'paid' }, { contractType: 'quarterly' }]) {
    assert.equal(canRenewQuarterly({ ...t, ...change } as TenantData), false);
  }
});

test('jatuh tempo mengikuti hari pindah masuk, termasuk di luar tanggal tagihan kos', () => {
  for (const contract of ['weekly','monthly','quarterly'] as const) {
    const run = (days: number) => simulateEconomy({ ...base, contract, days, stressArrears: true }).final;
    const start = [2,3,4,5,6,7,8].find(day => run(day).tenantsMovedIn)!;
    const due = start + ({weekly: 5, monthly: 10, quarterly: 30})[contract];
    assert.ok(Number.isFinite(due));
    assert.equal(run(due-1).rentIncome, run(start).rentIncome);
    assert.equal(run(due).rentIncome, 2 * run(start).rentIncome);
  }
});

test('diskon level, gaji, autodebit dan saldo pinjaman didasarkan pada settlement produksi', () => {
  const config = { ...base, days: 31, openingCash: 5000000 };
  const early = simulateEconomy(config).final;
  const late = simulateEconomy({ ...config, level: 6 }).final;
  assert.ok(late.billsExpense > early.billsExpense);
  const staffSalaryPerCycle = ECONOMY_CONFIG.staff.kangUjangMonthlySalary;
  const r = simulateEconomy({ ...config, staffSalaryPerCycle, openingLoan: 1000000 }).final;
  assert.equal(r.salaryPaid, 3 * staffSalaryPerCycle);
  assert.equal(r.loanPaid, 100000);
  assert.equal(r.outstandingLoan, 990000);
  assert.equal(r.money, config.openingCash + r.totalIncome - r.totalExpense);
  const deficit = simulateEconomy({ ...config, openingCash: -5000000, staffSalaryPerCycle }).final;
  assert.equal(deficit.unpaidSalary, 3 * staffSalaryPerCycle);
  assert.equal(deficit.bankruptcyDay, 1 + ECONOMY_CONFIG.debt.criticalDebtDays);
  const rescue = simulateEconomy({ ...base, openingCash: -1000, days: 10 }).final;
  assert.equal(rescue.recoveredCrises, 1);
  assert.equal(rescue.bankruptcyDay, null);
});

test('laporan tiga tahun deterministik dan saldo selalu cocok dengan buku kas', () => {
  const config = { ...base, playStyle: 'agresif', contract: 'mixed', days: 1095, reserve: 500000,
    level: (day: number) => day <= 90 ? 1 : 6 } as const;
  const a = simulateEconomy(config);
  assert.deepEqual(a, simulateEconomy(config));
  assert.deepEqual(a.reports.map(r => r.day), LONG_REPORT_DAYS);
  for (const r of a.reports) assert.equal(r.money, 350000 + r.totalIncome - r.totalExpense);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState, TenantData } from '../src/types.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { ensureStoryProgress } from '../src/story/story.ts';
import { DIFFICULTY_ORDER } from '../src/game/core/difficulty.ts';
import { BILLING_CYCLE_DAYS, ECONOMY_CONFIG } from '../src/data/economyConfig.ts';
import {
  GLOBAL_UPGRADES,
  SIDE_BUSINESS_CATALOG,
  formatRp,
} from '../src/data/data.ts';
import { simulateEconomy } from '../src/game/economy/economySimulator.ts';
import {
  CASH_FORECAST_MAX_DAYS,
  CASH_FORECAST_MIN_DAYS,
  forecastCashFlow,
} from '../src/game/economy/cashFlowForecast.ts';
import { buildInvestmentPaybackAudit } from '../src/game/economy/investmentPaybackAudit.ts';
import {
  LATE_GAME_INVESTMENT_CATALOG,
  LATE_GAME_INVESTMENT_IDS,
  depositInvestmentGoal,
  isInvestmentGoalCompleted,
  startInvestmentGoal,
} from '../src/game/economy/lateGameInvestment.ts';
import { buildCashRecoveryPlan } from '../src/game/economy/cashRecoveryPlan.ts';
import {
  evaluateDifficultyBalance,
  evaluateNextRoomCost,
  evaluateRentVsOperationalCosts,
  getMinimumBedRoomRentPerCycle,
  investigatePassiveBankruptcy,
} from '../src/game/economy/economyBalanceAudit.ts';
import {
  WEALTH_RICH_THRESHOLD,
  evaluateSideBusinessEarnings,
  evaluateWealthUsage,
} from '../src/game/economy/economyWealthAudit.ts';
import { renderFinanceTab } from '../src/ui/phone/financeTab.ts';
import { renderBankTab } from '../src/ui/phone/bankTab.ts';

function makeTenant(overrides: Partial<TenantData> = {}): TenantData {
  return {
    id: 'tenant_audit_1',
    name: 'Budi Santoso',
    archetype: 'karyawan',
    archetypeLabel: 'Karyawan',
    bio: 'Karyawan kantoran',
    wishSummary: 'Kamar nyaman',
    preferredFurniture: [],
    excuse: 'Lagi nunggu gajian',
    dailyBudget: 600_000,
    hasHijab: false,
    hasCap: false,
    needsAC: false,
    wifiSensitive: false,
    lateChance: 0.05,
    messiness: 0.1,
    satisfaction: 70,
    rentStatus: 'paid',
    missedPayments: 0,
    daysStayed: 3,
    nextBillDay: 11,
    agreedRent: 250_000,
    matchScore: 0,
    shirtColor: 0x3b82f6,
    pantsColor: 0x1e293b,
    hairColor: 0x1f2937,
    skinColor: 0xf1c27d,
    ...overrides,
  };
}

test('A-1: pemain pasif 365 hari bertahan & biaya dasar di bawah sewa 1 kamar', () => {
  const inv = investigatePassiveBankruptcy();
  assert.equal(inv.days, 365);
  assert.equal(inv.rows.length, DIFFICULTY_ORDER.length);
  assert.equal(inv.oneRoomRentPerCycle, getMinimumBedRoomRentPerCycle());
  assert.ok(inv.oneRoomRentPerCycle >= 250_000);
  assert.ok(inv.billsPerCycle > 0);
  assert.ok(inv.dailyOpsPerCycle > 0);
  assert.equal(inv.totalCostPerCycle, inv.billsPerCycle + inv.dailyOpsPerCycle);
  assert.equal(inv.netPerCycle, inv.oneRoomRentPerCycle - inv.totalCostPerCycle);
  assert.ok(inv.netPerCycle > 0, 'sewa 1 kamar berkasur menutup biaya dasar');
  assert.equal(inv.allBankrupt, false);
  assert.equal(inv.anyBankrupt, false);
  assert.equal(inv.cause, 'seimbang');
  for (const row of inv.rows) {
    assert.equal(row.bankruptDay, null, `${row.difficulty}: pemain pasif tidak bangkrut`);
    assert.ok(row.finalMoney > 0, `${row.difficulty}: saldo akhir tetap positif`);
    assert.ok(row.finalMoney > row.startingMoney, `${row.difficulty}: pasif tetap untung`);
  }
  assert.match(inv.summary, /bertahan di semua kesulitan/);
  assert.ok(inv.advice.length > 0);
  assert.deepEqual(investigatePassiveBankruptcy(), inv);
});

test('A-2: simulasi ekonomi memasukkan pemasukan usaha sampingan secara opsional', () => {
  const base = simulateEconomy({
    difficulty: 'normal',
    playStyle: 'pasif',
    days: 30,
    seed: 20261212,
  });
  assert.equal(base.final.sideIncome, 0);
  assert.equal(base.final.totalIncome, base.final.rentIncome);

  const withSide = simulateEconomy({
    difficulty: 'normal',
    playStyle: 'pasif',
    days: 30,
    seed: 20261212,
    sideBusinesses: { laundry: true, garden: true, fishing: true, warung: true },
  });
  assert.ok(withSide.final.sideIncome > 0, 'usaha sampingan menambah pemasukan');
  assert.equal(
    withSide.final.totalIncome,
    withSide.final.rentIncome + withSide.final.sideIncome
  );
  assert.equal(withSide.final.money - base.final.money, withSide.final.sideIncome);
  assert.equal(
    withSide.final.totalExpense,
    withSide.final.billsExpense +
      withSide.final.dailyOpExpense +
      withSide.final.constructionSpend +
      withSide.final.renovationSpend
  );
});

test('A-3: sewa efektif kamar terisi dibanding tagihan + operasional + gaji staf', () => {
  const st = createInitialState('normal');
  const empty = evaluateRentVsOperationalCosts(st);
  assert.equal(empty.occupiedRooms, 0);
  assert.equal(empty.rentPerCycle, 0);
  assert.equal(empty.verdict, 'kosong');
  assert.ok(empty.billsPerCycle > 0);
  assert.ok(empty.dailyOpsPerCycle > 0);

  st.rooms[0].tenant = makeTenant();
  const healthy = evaluateRentVsOperationalCosts(st);
  assert.equal(healthy.occupiedRooms, 1);
  assert.equal(healthy.rentPerCycle, getMinimumBedRoomRentPerCycle());
  assert.equal(
    healthy.totalCostPerCycle,
    healthy.billsPerCycle + healthy.dailyOpsPerCycle + healthy.staffPerCycle
  );
  assert.equal(healthy.netPerCycle, healthy.rentPerCycle - healthy.totalCostPerCycle);
  assert.ok(healthy.netPerCycle > 0);
  assert.equal(healthy.verdict, 'sehat');
  assert.ok(healthy.marginPct >= 20);
  assert.match(healthy.advice, /sewa menutup tagihan/i);

  // Ketat, level 6, 1 kamar ber-AC tanpa kipas → biaya melebihi sewa (defisit).
  const tight = createInitialState('ketat');
  tight.rooms[0].furniture.ac = true;
  tight.rooms[0].tenant = makeTenant();
  ensureStoryProgress(tight).claimedChapters = [1, 2, 3, 4, 5];
  const deficit = evaluateRentVsOperationalCosts(tight);
  assert.ok(deficit.rentPerCycle > 0);
  assert.ok(deficit.totalCostPerCycle > deficit.rentPerCycle);
  assert.equal(deficit.netPerCycle, deficit.rentPerCycle - deficit.totalCostPerCycle);
  assert.equal(deficit.verdict, 'defisit');
  assert.ok(deficit.marginPct < 0);
  assert.match(deficit.advice, /Biaya melebihi sewa/i);
});

test('A-4: harga kasur & modal awal tiap kesulitan untuk membuka kamar berikutnya', () => {
  const st = createInitialState('normal');
  const next = evaluateNextRoomCost(st);
  const bedPrice = 350_000;
  assert.equal(next.bedPrice, bedPrice);
  assert.equal(next.oneRoomRentPerCycle, getMinimumBedRoomRentPerCycle());
  assert.equal(next.rows.length, DIFFICULTY_ORDER.length);
  assert.equal(next.roomsWithoutBed, 2);
  assert.equal(next.canOpenNextNow, true);
  assert.equal(next.cyclesToOpenNext, 0);

  const byDiff = new Map(next.rows.map((r) => [r.difficulty, r]));
  assert.equal(byDiff.get('santai')?.verdict, 'aman');
  assert.equal(byDiff.get('santai')?.cashLeftAfterBed, 250_000);
  assert.equal(byDiff.get('normal')?.verdict, 'ketat');
  assert.equal(byDiff.get('normal')?.cashLeftAfterBed, 0);
  assert.equal(byDiff.get('ketat')?.verdict, 'tunggu_penghuni');
  assert.equal(byDiff.get('ketat')?.cyclesToAfford, 1);

  st.money = 100_000;
  const waiting = evaluateNextRoomCost(st);
  assert.equal(waiting.canOpenNextNow, false);
  assert.ok(waiting.cyclesToOpenNext >= 1);
  assert.match(waiting.advice, /kurang/i);

  st.rooms[1].furniture.kasur = true;
  st.rooms[2].furniture.kasur = true;
  const full = evaluateNextRoomCost(st);
  assert.equal(full.roomsWithoutBed, 0);
  assert.equal(full.canOpenNextNow, false);
  assert.equal(full.cyclesToOpenNext, 0);
  assert.match(full.advice, /Semua kamar sudah berkasur/i);
});

test('A-5: rencana pemulihan memuat target kas & langkah menutup kekurangan', () => {
  const st = createInitialState('normal');
  st.day = 3;
  st.money = -150_000;
  st.risk!.criticalDebtStartDay = 3;
  st.risk!.loanBalance = 0;

  const plan = buildCashRecoveryPlan(st);
  assert.equal(plan.active, true);
  assert.equal(plan.daysLeft, ECONOMY_CONFIG.debt.criticalDebtDays);
  const forecast = forecastCashFlow(st, CASH_FORECAST_MAX_DAYS);
  assert.equal(plan.needCash, Math.max(0, Math.ceil(-forecast.lowestBalance)));
  assert.ok(plan.needCash > 0);
  assert.equal(plan.options.find((o) => o.id === 'daily_rent')?.recommended, true);
  assert.ok(plan.steps.length >= 1);
  assert.equal(plan.steps[0].id, 'daily_rent');
  assert.ok(plan.steps.some((s) => s.id === 'loan'));
  const stepTotal = plan.steps.reduce((sum, s) => sum + s.cash, 0);
  assert.ok(stepTotal >= plan.needCash);
  assert.match(plan.strategyNote, /^Langkah disarankan:/);
  assert.ok(plan.strategyNote.includes(formatRp(plan.needCash)));

  // Tampil di layar m-Banking (tab Pinjaman) termasuk catatan strategi.
  const bankHtml = renderBankTab(st, { bankTab: 'pinjaman', showInstallmentForm: false });
  assert.match(bankHtml, /Rencana Penyelamatan Kas/);
  assert.match(bankHtml, /Langkah disarankan/);

  // Sudah dipakai hari ini → opsi tersisa pinjaman; target tetap dihitung ulang.
  st.dailyChores = {
    day: st.day,
    sweptMorning: false,
    wateredAfternoon: false,
    codDelivered: false,
    coffeeSoldCount: 0,
    galonRefilled: false,
    emergencyDailyRentUsed: true,
    emergencyAdvanceRentUsed: true,
  };
  const plan2 = buildCashRecoveryPlan(st);
  assert.equal(plan2.options.find((o) => o.id === 'daily_rent')?.available, false);
  assert.equal(plan2.options.find((o) => o.id === 'loan')?.recommended, true);
  assert.deepEqual(plan2.steps.map((s) => s.id), ['loan']);

  // Masa kritis tinggal 2 hari → prioritaskan kas terbesar (pinjaman).
  st.risk!.criticalDebtStartDay = st.day - (ECONOMY_CONFIG.debt.criticalDebtDays - 2);
  const plan3 = buildCashRecoveryPlan(st);
  assert.equal(plan3.daysLeft, 2);
  assert.equal(plan3.options.find((o) => o.id === 'loan')?.recommended, true);
  assert.ok(plan3.strategyNote.length > 0);

  // Saldo aman → rencana tidak aktif & field baru kosong.
  const safe = buildCashRecoveryPlan(createInitialState('normal'));
  assert.equal(safe.active, false);
  assert.equal(safe.needCash, 0);
  assert.deepEqual(safe.steps, []);
  assert.equal(safe.strategyNote, '');
});

test('A-6: prediksi arus kas 5–10 hari mendeteksi tagihan & saldo minus', () => {
  const st = createInitialState('normal');
  st.day = 5;
  const forecast = forecastCashFlow(st);
  assert.equal(forecast.days, CASH_FORECAST_MAX_DAYS);
  assert.equal(forecast.rows.length, CASH_FORECAST_MAX_DAYS);
  assert.equal(forecast.rows[0].day, 6);
  assert.equal(forecast.rows[forecast.rows.length - 1].day, 15);
  assert.equal(forecast.safe, true);
  assert.equal(forecast.firstNegativeDay, null);
  assert.ok(forecast.summary.includes(formatRp(st.money)));
  assert.equal(forecastCashFlow(st, 2).days, CASH_FORECAST_MIN_DAYS);
  assert.equal(forecastCashFlow(st, 50).days, CASH_FORECAST_MAX_DAYS);

  // Hari ke-10 → tagihan 10 hari masuk di baris Hari 11.
  const billSt = createInitialState('normal');
  billSt.day = 10;
  const billForecast = forecastCashFlow(billSt, 5);
  const billRow = billForecast.rows[0];
  assert.equal(billRow.day, 11);
  assert.ok(billRow.notes.some((n) => n.includes('Tagihan 10 hari')));
  assert.ok(billRow.expense > ECONOMY_CONFIG.monthlyBills.dailyMinorOpCost);

  // Saldo minus → peringatan & saran.
  const low = createInitialState('normal');
  low.day = 10;
  low.money = -100_000;
  const lowForecast = forecastCashFlow(low, 5);
  assert.equal(lowForecast.safe, false);
  assert.notEqual(lowForecast.firstNegativeDay, null);
  assert.ok(lowForecast.lowestBalance < 0);
  assert.match(lowForecast.advice, /minus/i);

  // Mode Tes bebas biaya & tidak pernah minus.
  const tester = createInitialState('normal');
  tester.testMode = true;
  tester.money = 123_000;
  const testForecast = forecastCashFlow(tester, 7);
  assert.equal(testForecast.days, 7);
  assert.equal(testForecast.rows.length, 7);
  assert.equal(testForecast.totalExpense, 0);
  assert.equal(testForecast.lowestBalance, 123_000);
  assert.equal(testForecast.safe, true);
  assert.ok(testForecast.rows[0].notes[0].includes('Mode Tes'));
});

test('A-7: estimasi balik modal semua investasi, termasuk Laundry & target akhir', () => {
  const st = createInitialState('normal');
  const audit = buildInvestmentPaybackAudit(st);
  assert.ok(audit.rows.length > 0);
  assert.ok(audit.rows.some((r) => r.id.startsWith('furniture:')));
  assert.ok(audit.rows.some((r) => r.id.startsWith('upgrade:')));

  const laundryPrice = SIDE_BUSINESS_CATALOG.find((b) => b.id === 'laundry')?.price ?? 0;
  const laundry = audit.rows.find((r) => r.id === 'laundry');
  assert.ok(laundry, 'baris Laundry ada walau usaha belum dibuka');
  if (laundry) {
    assert.equal(laundry.cost, laundryPrice);
    assert.ok(laundry.gainPerCycle > 0);
    assert.ok(laundry.cycles !== null && laundry.cycles > 0);
    assert.ok(laundry.days !== null && laundry.days > 0);
    if (laundry.cycles !== null && laundry.days !== null) {
      assert.equal(laundry.days, laundry.cycles * BILLING_CYCLE_DAYS);
    }
    assert.match(laundry.note, /bila dibuka/i);
  }

  const abadi = audit.rows.find((r) => r.id === 'late:dana_abadi_koskita');
  assert.ok(abadi, 'target Dana Abadi KosKita ikut dievaluasi');
  if (abadi) {
    assert.equal(abadi.cost, LATE_GAME_INVESTMENT_CATALOG.dana_abadi_koskita.target);
    assert.equal(abadi.cycles, null);
    assert.match(abadi.note, /Donasi abadi/i);
  }

  // Urut dari balik modal tercepat (null di belakang) & bestId menunjuk yang pertama.
  for (let i = 1; i < audit.rows.length; i++) {
    const prev = audit.rows[i - 1].days ?? Number.POSITIVE_INFINITY;
    const curr = audit.rows[i].days ?? Number.POSITIVE_INFINITY;
    assert.ok(prev <= curr, 'baris terurut dari hari balik modal terkecil');
  }
  const firstDated = audit.rows.find((r) => r.days !== null);
  assert.equal(audit.bestId, firstDated ? firstDated.id : null);
  assert.ok(audit.bestPaybackDays !== null);
  assert.match(audit.advice, /terisi penuh/i);

  // Target yang sudah selesai hilang dari daftar.
  const rich = createInitialState('normal');
  rich.money = 25_000_000;
  assert.equal(startInvestmentGoal(rich, 'dana_abadi_koskita').ok, true);
  const deposit = depositInvestmentGoal(
    rich,
    LATE_GAME_INVESTMENT_CATALOG.dana_abadi_koskita.target
  );
  assert.equal(deposit.ok, true);
  assert.equal(deposit.completed, true);
  const after = buildInvestmentPaybackAudit(rich);
  assert.equal(after.rows.some((r) => r.id === 'late:dana_abadi_koskita'), false);
  assert.equal(after.rows.some((r) => r.id === 'late:reksa_kos'), true);
});

test('A-8: evaluasi keuntungan Laundry, kebun, memancing, & warung', () => {
  const laundryPrice = SIDE_BUSINESS_CATALOG.find((b) => b.id === 'laundry')?.price ?? 0;
  const st = createInitialState('normal');
  st.sideBusiness = 'laundry';
  const earn = evaluateSideBusinessEarnings(st);
  assert.deepEqual(
    earn.rows.map((r) => r.id),
    ['laundry', 'garden', 'fishing', 'warung']
  );
  const laundry = earn.rows[0];
  assert.equal(laundry.available, true);
  assert.equal(laundry.capital, laundryPrice);
  assert.ok(laundry.dailyProfit > 0);
  assert.equal(laundry.perCycleProfit, laundry.dailyProfit * BILLING_CYCLE_DAYS);
  assert.ok(laundry.paybackDays !== null && laundry.paybackDays > 0);
  if (laundry.paybackDays !== null) {
    assert.equal(laundry.paybackDays, Math.ceil(laundryPrice / laundry.dailyProfit));
  }
  assert.equal(earn.laundryPotentialDaily, null);
  assert.ok(earn.bestId !== null);
  const bestRow = earn.rows.find((r) => r.id === earn.bestId);
  assert.ok(bestRow);
  let totalDaily = 0;
  for (const row of earn.rows) {
    if (!row.available) continue;
    totalDaily += row.dailyProfit;
    if (bestRow) assert.ok(bestRow.dailyProfit >= row.dailyProfit);
  }
  assert.equal(earn.totalDaily, totalDaily);
  assert.equal(earn.totalPerCycle, totalDaily * BILLING_CYCLE_DAYS);
  assert.match(earn.summary, /Total potensi usaha sampingan/);

  // Kebun & memancing tanpa modal awal; warung butuh penghuni.
  const garden = earn.rows.find((r) => r.id === 'garden');
  assert.ok(garden && garden.paybackDays === 0 && garden.capital === 0);
  const gardenValue = earn.rows.find((r) => r.id === 'garden')?.dailyProfit ?? 0;
  const fishingValue = earn.rows.find((r) => r.id === 'fishing')?.dailyProfit ?? 0;
  assert.ok(gardenValue > 0);
  assert.ok(fishingValue > 0);
  assert.ok(fishingValue > gardenValue, 'memancing lebih untung dari kebun');
  const warung = earn.rows.find((r) => r.id === 'warung');
  assert.ok(warung && warung.available === false, 'warung belum ada penghuni');

  // Laundry belum dibuka → potensi & saran balik modal ditampilkan.
  const fresh = createInitialState('normal');
  const noLaundry = evaluateSideBusinessEarnings(fresh);
  const freshLaundry = noLaundry.rows.find((r) => r.id === 'laundry');
  assert.ok(freshLaundry);
  if (freshLaundry) {
    assert.equal(freshLaundry.available, false);
    assert.equal(freshLaundry.dailyProfit, 0);
    assert.equal(freshLaundry.perCycleProfit, 0);
    assert.equal(freshLaundry.paybackDays, null);
    assert.equal(freshLaundry.capital, laundryPrice);
    assert.match(freshLaundry.note, /potensi/i);
  }
  assert.ok(noLaundry.laundryPotentialDaily !== null && noLaundry.laundryPotentialDaily > 0);
  assert.match(noLaundry.advice, /Laundry belum dibuka/i);
});

test('A-9: evaluasi keseimbangan tiap tingkat kesulitan (aktif vs pasif)', () => {
  const report = evaluateDifficultyBalance();
  assert.equal(report.days, 365);
  assert.equal(report.rows.length, DIFFICULTY_ORDER.length);

  for (let i = 0; i < report.rows.length; i++) {
    const row = report.rows[i];
    assert.equal(row.difficulty, DIFFICULTY_ORDER[i]);
    const active = simulateEconomy({
      difficulty: row.difficulty,
      playStyle: 'agresif',
      days: report.days,
      seed: report.seed,
    });
    const passive = simulateEconomy({
      difficulty: row.difficulty,
      playStyle: 'pasif',
      days: report.days,
      seed: report.seed,
    });
    assert.equal(row.day365ActiveMoney, active.final.money);
    assert.equal(row.activeBankruptDay, active.final.bankruptcyDay);
    assert.equal(row.day365PassiveMoney, passive.final.money);
    assert.equal(row.passiveBankruptDay, passive.final.bankruptcyDay);
    assert.equal(row.expansionsBuilt, active.final.expansionsBuilt);
    assert.ok(Number.isFinite(row.day365ActiveMoney));
    assert.ok(Number.isFinite(row.day365PassiveMoney));
  }

  // Tingkat lebih mudah tidak boleh berakhir lebih miskin dari yang lebih ketat.
  assert.ok(
    report.rows[0].day365ActiveMoney > report.rows[1].day365ActiveMoney,
    'Santai > Normal (aktif)'
  );
  assert.ok(
    report.rows[1].day365ActiveMoney > report.rows[2].day365ActiveMoney,
    'Normal > Ketat (aktif)'
  );
  assert.equal(report.ordered, true);
  assert.equal(report.rows.every((r) => r.passiveBankruptDay === null), true);
  assert.equal(report.allPassiveSurvive, true);
  assert.equal(
    report.allActiveSurvive,
    report.rows.every((r) => r.activeBankruptDay === null)
  );
  assert.equal(
    report.verdict,
    report.allActiveSurvive && report.ordered ? 'seimbang' : 'perlu_penyesuaian'
  );
  assert.ok(report.summary.length > 0);
  assert.ok(report.advice.length > 0);
});

test('A-10: evaluasi uang berlebih & target donasi abadi Dana Abadi KosKita', () => {
  const st = createInitialState('normal');
  const report = evaluateWealthUsage(st);
  assert.equal(report.money, st.money);
  assert.equal(report.isRich, false);
  assert.equal(report.uncompletedLateGoals.length, LATE_GAME_INVESTMENT_IDS.length);
  assert.equal(
    report.remainingLateInvestmentTarget,
    LATE_GAME_INVESTMENT_IDS.reduce(
      (sum, id) => sum + LATE_GAME_INVESTMENT_CATALOG[id].target,
      0
    )
  );
  const expectedUpgradeCost = GLOBAL_UPGRADES.reduce(
    (sum, upg) => sum + (st.upgrades[upg.id] ? 0 : upg.price),
    0
  );
  assert.equal(report.remainingUpgradeCost, expectedUpgradeCost);
  assert.ok(report.summary.includes(formatRp(st.money)));
  assert.ok(report.advice.length > 0);

  const rich = createInitialState('normal');
  rich.money = 25_000_000;
  rich.rating = 3;
  rich.reputation = 60;
  rich.rooms[0].tenant = makeTenant({ satisfaction: 70 });
  const richReport = evaluateWealthUsage(rich);
  assert.equal(richReport.isRich, true);
  assert.ok(richReport.money >= WEALTH_RICH_THRESHOLD);
  assert.match(richReport.advice, /Dana Abadi KosKita/);

  // Target donasi abadi: setor penuh → selesai, payout 0, kas berkurang target.
  const target = LATE_GAME_INVESTMENT_CATALOG.dana_abadi_koskita.target;
  assert.equal(startInvestmentGoal(rich, 'dana_abadi_koskita').ok, true);
  const done = depositInvestmentGoal(rich, target);
  assert.equal(done.ok, true);
  assert.equal(done.completed, true);
  assert.equal(done.payout, 0);
  assert.equal(rich.money, 25_000_000 - target);
  assert.equal(isInvestmentGoalCompleted(rich, 'dana_abadi_koskita'), true);
  assert.ok(rich.rating > 3);
  assert.ok((rich.rooms[0].tenant?.satisfaction ?? 0) > 70);

  const after = evaluateWealthUsage(rich);
  assert.equal(after.uncompletedLateGoals.includes('dana_abadi_koskita'), false);
  assert.equal(
    after.remainingLateInvestmentTarget,
    LATE_GAME_INVESTMENT_CATALOG.reksa_kos.target +
      LATE_GAME_INVESTMENT_CATALOG.dana_renovasi_megah.target
  );
});

test('kartu prediksi arus kas, balik modal, & audit ekonomi tampil di layar Keuangan', () => {
  const st: GameState = createInitialState('normal');
  st.day = 12;
  st.money = 500_000;
  const html = renderFinanceTab(st);
  assert.match(html, /Prediksi Arus Kas 10 Hari/);
  assert.match(html, /Estimasi Balik Modal Investasi/);
  assert.match(html, /Biaya &amp; rencana belanja/);
  assert.match(html, /Prioritaskan balik modal tercepat/);
  assert.match(html, /Cadangan 10 hari/);
  assert.match(html, /Sewa vs biaya operasional/);
  assert.match(html, /Biaya buka kamar berikutnya/);
  assert.match(html, /biaya satu siklus/);
  assert.match(html, /Evaluasi keuntungan usaha sampingan/);
  assert.match(html, /Penggunaan uang berlebih/);

  // Mode Tes tetap aman dirender (prediksi bebas biaya).
  const tester = createInitialState('normal');
  tester.testMode = true;
  const testHtml = renderFinanceTab(tester);
  assert.match(testHtml, /Prediksi Arus Kas 10 Hari/);
  assert.match(testHtml, /Mode Tes/);
});

test('Proyeksi mingguan menghitung dua siklus, cicilan, tarif baru, dan kepindahan', () => {
  const st = createInitialState('normal');
  st.day = 1;
  const t = makeTenant({ contractType: 'weekly', nextBillDay: 2, lateChance: 0, agreedRent: 150_000 });
  st.rooms[0].tenant = t;
  const projection = () => forecastCashFlow(st, 10);
  assert.deepEqual(projection().rows.filter(r => r.income).map(r => [r.day, r.income]),
    [[2, 150_000], [7, 150_000]]);
  assert.equal(evaluateRentVsOperationalCosts(st).rentPerCycle, 300_000);
  t.partialRentPaid = 40_000;
  assert.equal(projection().totalIncome, 260_000);
  t.pendingRent = 275_000;
  assert.equal(projection().totalIncome, 385_000);
  t.moveOutOnCycleEnd = true;
  assert.equal(projection().totalIncome, 110_000);
  t.rentStatus = 'late';
  assert.equal(projection().totalIncome, 0);
  t.rentStatus = 'paid';
  t.nextBillDay = undefined;
  assert.equal(projection().totalIncome, 0);
});

test('Cadangan pasif melaporkan kekurangan tanpa menambah uang atau memaksa belanja', () => {
  const config = { difficulty: 'ketat', days: 30, playStyle: 'pasif', seed: 7 } as const;
  const a = simulateEconomy(config).final;
  const b = simulateEconomy({ ...config, reserve: 5_000_000 }).final;
  assert.equal(b.daysBelowReserve, 30);
  assert.ok(b.daysBelowReserve > a.daysBelowReserve);
  assert.equal(b.money, a.money);
  assert.equal(b.renovationSpend, 0);
});

test('Ketat 3 tahun tetap menantang tanpa membuat satu kamar pasti gagal', () => {
  const failures = (playStyle: 'boros' | 'pasif', reserve: number) =>
    Array.from({ length: 20 }, (_, i) => simulateEconomy({
      difficulty: 'ketat', playStyle, reserve, days: 1095, seed: i + 1, contract: 'mixed',
      level: d => d <= 90 ? 1 : 6,
    }).final.bankruptcyDay).filter(day => day !== null).length;
  const passive = failures('pasif', 0);
  assert.ok(passive > 0 && passive < 19);
  assert.ok(failures('boros', 250_000) < failures('boros', 0));
});

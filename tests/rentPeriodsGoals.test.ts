import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createInitialState } from '../src/game/save/saveState.ts';
import type { TenantData } from '../src/types.ts';
import { ECONOMY_CONFIG } from '../src/data/economyConfig.ts';
import {
  buildRentContractOptions,
  computeRemainingCycleDue,
  getContract30DayTotal,
  getContractCycleDays,
  getContractPeriodLabel,
  getContractPeriodShort,
  getContractPeriodText,
  normalizeRentTo10Day,
  nextContractBillDay,
} from '../src/game/economy/rentContracts.ts';
import { finalizeBillingCycleForTenant } from '../src/game/economy/rentUpgrade.ts';
import {
  estimateFurniturePayback,
  estimateGlobalUpgradePayback,
  estimatePaintPayback,
  estimatePaybackFromRent,
  estimateThemePayback,
  formatPaybackCompact,
} from '../src/game/economy/renovationPayback.ts';
import {
  cancelInvestmentGoal,
  depositInvestmentGoal,
  getActiveInvestmentGoal,
  getCompletedInvestmentGoals,
  isInvestmentGoalCompleted,
  LATE_GAME_INVESTMENT_CATALOG,
  startInvestmentGoal,
} from '../src/game/economy/lateGameInvestment.ts';
import {
  applyEmergencyAdvanceRent,
  buildCashRecoveryPlan,
  getAvailableLoanOffer,
  getEmergencyAdvanceRentOffer,
  getEmergencyDailyRentOffer,
  getEmergencySellOffer,
} from '../src/game/economy/cashRecoveryPlan.ts';
import { renderBillingTab } from '../src/ui/phone/billingTab.ts';
import { renderCalendarTab } from '../src/ui/phone/calendarTab.ts';
import { renderBankTab } from '../src/ui/phone/bankTab.ts';
import { renderRenovasiApp, renderShopTab } from '../src/ui/phone/shopTab.ts';

function makeTenant(overrides: Partial<TenantData> = {}): TenantData {
  return {
    id: 't_test_periode',
    name: 'Budi Santoso',
    archetype: 'mahasiswa',
    archetypeLabel: 'Mahasiswa',
    bio: 'Anak kos uji',
    wishSummary: 'Kamar rapi',
    preferredFurniture: [],
    excuse: 'Belum gajian',
    dailyBudget: 700_000,
    shirtColor: 0x3b82f6,
    pantsColor: 0x1e293b,
    skinColor: 0xf1c27d,
    hairColor: 0x1f2937,
    hasHijab: false,
    hasCap: false,
    needsAC: false,
    wifiSensitive: false,
    messiness: 0.2,
    lateChance: 0.1,
    rentStatus: 'paid',
    daysStayed: 3,
    missedPayments: 0,
    agreedRent: 500_000,
    matchScore: 0,
    trait: 'ramah',
    satisfaction: 80,
    lastSatisfactionDelta: 0,
    ...overrides,
  };
}

test('kontrak sewa: periode mingguan 5, standar 10, 3 bulan 30 & perbandingan 10/30 hari', () => {
  assert.equal(getContractCycleDays('weekly'), 5);
  assert.equal(getContractCycleDays('monthly'), 10);
  assert.equal(getContractCycleDays('quarterly'), 30);
  assert.equal(getContractPeriodText(undefined), '10 hari');
  assert.equal(getContractPeriodText('weekly'), '5 hari');
  assert.equal(getContractPeriodShort('weekly'), '5 hr');
  assert.equal(getContractPeriodLabel('monthly'), 'Bulanan 10 hari');
  assert.equal(getContractPeriodLabel('quarterly'), '3 Bulan 30 hari');

  const opts = buildRentContractOptions(500_000, 2);
  const monthly = opts.find((o) => o.type === 'monthly')!;
  const weekly = opts.find((o) => o.type === 'weekly')!;
  const quarterly = opts.find((o) => o.type === 'quarterly')!;

  assert.equal(monthly.equivalent10Day, 500_000);
  assert.equal(monthly.total30Day, 1_500_000);

  assert.equal(weekly.cycleRent, 300_000);
  assert.equal(weekly.equivalent10Day, 600_000);
  assert.equal(weekly.total30Day, 1_800_000);

  assert.equal(quarterly.upfrontPayment, 1_425_000);
  assert.equal(quarterly.equivalent10Day, 475_000);
  assert.equal(quarterly.total30Day, 1_425_000);

  assert.equal(normalizeRentTo10Day(300_000, 'weekly'), 600_000);
  assert.equal(getContract30DayTotal(300_000, 'weekly'), 1_800_000);
  assert.equal(nextContractBillDay(10, 'weekly'), 15);
  assert.equal(nextContractBillDay(10, 'quarterly'), 40);

  const peakWeekly = buildRentContractOptions(500_000, 6).find((o) => o.type === 'weekly')!;
  assert.equal(peakWeekly.isPeakSeasonBonus, true);
  assert.ok(peakWeekly.cycleRent > weekly.cycleRent);
});

test('sisa tagihan setelah cicilan tampil konsisten & dicatat (Tagihan, Kalender, WA) lalu reset saat lunas', () => {
  assert.equal(computeRemainingCycleDue(500_000, 200_000), 300_000);
  assert.equal(computeRemainingCycleDue(500_000, 900_000), 0);
  assert.equal(computeRemainingCycleDue(500_000, undefined), 500_000);

  const st = createInitialState('normal');
  st.day = 12;
  st.rooms[0].tenant = makeTenant({
    name: 'Budi Santoso',
    agreedRent: 500_000,
    partialRentPaid: 250_000,
    contractType: 'monthly',
    rentStatus: 'late',
    nextBillDay: 11,
  });

  const billHtml = renderBillingTab(st, 'A');
  assert.match(billHtml, /sisa Rp 250\.000 dari Rp 500\.000/);
  assert.match(billHtml, /Siklus sewa: mingguan 5 hari · standar 10 hari · 3 bulan 30 hari/);

  const cal = renderCalendarTab(st, 11);
  assert.match(cal.html, /Sisa Rp 250\.000 dari Rp 500\.000 · cicilan Rp 250\.000 sudah masuk/);
  assert.match(cal.html, /Bulan kalender 30 hari · siklus sewa standar 10 hari/);

  // Kontrak mingguan ditampilkan dengan periode 5 hari, bukan 10 hari
  st.rooms[1].tenant = makeTenant({
    name: 'Sari',
    agreedRent: 300_000,
    contractType: 'weekly',
    nextBillDay: 14,
  });
  const billHtml2 = renderBillingTab(st, 'A');
  assert.match(billHtml2, /Rp 300\.000\/5 hr/);
  assert.match(billHtml2, /Mingguan 5 hari/);

  // Setelah siklus dilunasi, catatan cicilan direset agar siklus berikut tidak terpotong
  const fin = finalizeBillingCycleForTenant(st, 0);
  assert.equal(fin.movedOut, false);
  assert.equal(st.rooms[0].tenant?.partialRentPaid, 0);
});

test('estimasi balik modal renovasi dihitung dari kenaikan sewa aktual & asumsi kamar terisi penuh', () => {
  const st = createInitialState('normal');
  st.money = 50_000_000;
  st.day = 5;
  st.rating = 4.0; // tier normal (pengali sewa 1.0)
  // Furnitur dasar agar tarif kamar di atas batas minimum efektif (Rp 250.000) — delta sewa jadi nyata.
  for (const room of st.rooms) {
    room.furniture.kasur = true;
    room.furniture.meja = true;
    room.furniture.lemari = true;
  }

  const ac = estimateFurniturePayback(st, st.rooms[1], 'ac');
  assert.ok(ac.rentIncrease10Day > 0);
  assert.ok(ac.cycles !== null && ac.cycles > 0);
  assert.equal(ac.days, ac.cycles! * 10);
  assert.match(formatPaybackCompact(ac), /balik modal ±\d+ siklus/);
  assert.match(ac.note, /terisi penuh/i);

  const paint = estimatePaintPayback(st, st.rooms[1], 'sage');
  assert.ok(paint.rentIncrease10Day > 0);
  assert.ok(paint.cycles !== null && paint.cycles > 0);

  const fasad = estimateGlobalUpgradePayback(st, 'fasad_mewah');
  assert.ok(fasad.rentIncrease10Day > 0);
  assert.ok(fasad.cycles !== null && fasad.cycles > 0);

  const floor2 = estimateGlobalUpgradePayback(st, 'lantai_2');
  assert.ok(floor2.rentIncrease10Day > 0);
  assert.ok(floor2.cycles !== null);

  // Upgrade yang tidak menaikkan sewa langsung tidak menjanjikan angka pasti
  const cctv = estimateGlobalUpgradePayback(st, 'cctv_gerbang');
  assert.equal(cctv.cycles, null);
  assert.equal(estimatePaybackFromRent(900_000, 0).days, null);

  const theme = estimateThemePayback(st, 'minimalis');
  assert.ok(theme.cycles !== null && theme.cycles > 0);

  const shopHtml = renderShopTab(st, {
    shopCategory: 'furnitur',
    shopRoomIdx: 1,
    renovasiFilter: 'all',
    showShopGuide: false,
  });
  assert.match(shopHtml, /Estimasi balik modal dari kenaikan sewa aktual/);
  assert.match(shopHtml, /balik modal ±\d+ siklus/);

  const renovHtml = renderRenovasiApp(st, {
    shopCategory: 'furnitur',
    shopRoomIdx: 1,
    renovasiFilter: 'all',
    showShopGuide: false,
  });
  assert.match(renovHtml, /Estimasi balik modal dari kenaikan sewa aktual/);
  assert.match(renovHtml, /balik modal/);
});

test('target investasi akhir opsional: setor bertahap, cair +profit & manfaat, bisa dibatalkan tanpa penalti', () => {
  const st = createInitialState('normal');
  st.money = 10_000_000;
  st.rating = 3.0;
  st.reputation = 60;
  st.rooms[0].tenant = makeTenant({ name: 'Rina', satisfaction: 70 });

  // Tanpa target: bukan kewajiban — saldo tetap utuh
  assert.equal(cancelInvestmentGoal(st).ok, false);
  assert.equal(getActiveInvestmentGoal(st), null);

  const spec = LATE_GAME_INVESTMENT_CATALOG.reksa_kos;
  assert.equal(startInvestmentGoal(st, 'reksa_kos').ok, true);

  // Minimal setoran
  assert.equal(depositInvestmentGoal(st, 100_000).ok, false);

  // Setor sebagian → progres tersimpan, saldo terpotong
  const first = depositInvestmentGoal(st, 2_000_000);
  assert.equal(first.ok, true);
  assert.equal(first.completed, false);
  assert.equal(first.deposited, 2_000_000);
  assert.equal(st.money, 8_000_000);
  assert.equal(getActiveInvestmentGoal(st)?.saved, 2_000_000);
  assert.equal(getActiveInvestmentGoal(st)?.progressPct, 40);

  // Batalkan → refund penuh tanpa penalti
  const cancel = cancelInvestmentGoal(st);
  assert.equal(cancel.ok, true);
  assert.equal(cancel.refund, 2_000_000);
  assert.equal(st.money, 10_000_000);

  // Selesaikan target: saldo terpotong lalu cair +12% & rating naik
  assert.equal(startInvestmentGoal(st, 'reksa_kos').ok, true);
  const ratingBefore = st.rating;
  const moneyBefore = st.money;
  const done = depositInvestmentGoal(st, spec.target);
  assert.equal(done.ok, true);
  assert.equal(done.completed, true);
  assert.equal(done.payout, Math.round(spec.target * (1 + spec.profitPct)));
  assert.equal(st.money, moneyBefore - spec.target + (done.payout ?? 0));
  assert.ok(st.rating > ratingBefore);
  assert.equal(isInvestmentGoalCompleted(st, 'reksa_kos'), true);
  assert.equal(getCompletedInvestmentGoals(st).length, 1);
  assert.equal(getActiveInvestmentGoal(st), null);
  assert.equal(startInvestmentGoal(st, 'reksa_kos').ok, false);

  // Kartu target investasi tampil di m-Banking (opsional, bukan kewajiban)
  const st2 = createInitialState('normal');
  const bankHtml = renderBankTab(st2, { bankTab: 'ringkasan', showInstallmentForm: false });
  assert.match(bankHtml, /Target Investasi Akhir \(Opsional\)/);
  assert.match(bankHtml, /data-invest-goal="reksa_kos"/);
});

test('rencana pemulihan saldo minus: sisa hari kritis, perkiraan kas, dampak, & alasan tidak tersedia', () => {
  const st = createInitialState('normal');
  st.day = 3;
  st.money = -150_000;
  st.risk!.criticalDebtStartDay = 3;
  st.risk!.loanBalance = 0;

  assert.ok(getEmergencyDailyRentOffer(st));
  assert.equal(getEmergencySellOffer(st), null);
  assert.equal(getEmergencyAdvanceRentOffer(st), null);
  assert.equal(getAvailableLoanOffer(st)?.kind, 'rentenir');

  const plan = buildCashRecoveryPlan(st);
  assert.equal(plan.active, true);
  assert.equal(plan.daysLeft, ECONOMY_CONFIG.debt.criticalDebtDays);

  const daily = plan.options.find((o) => o.id === 'daily_rent')!;
  assert.equal(daily.available, true);
  assert.ok(daily.cash > 0);
  assert.equal(daily.recommended, true);

  const sell = plan.options.find((o) => o.id === 'sell_furniture')!;
  assert.equal(sell.available, false);
  assert.ok(Boolean(sell.reason));

  const advance = plan.options.find((o) => o.id === 'advance_rent')!;
  assert.equal(advance.available, false);
  assert.match(advance.reason ?? '', /penghuni aktif/i);

  const loan = plan.options.find((o) => o.id === 'loan')!;
  assert.equal(loan.available, true);
  assert.ok(loan.cash > 0);
  assert.match(loan.effectLabel, /Utang baru/);

  // Tampil di layar m-Banking (tab Pinjaman)
  const bankHtml = renderBankTab(st, { bankTab: 'pinjaman', showInstallmentForm: false });
  assert.match(bankHtml, /Rencana Penyelamatan Kas/);
  assert.match(bankHtml, /Disarankan/);

  // Sudah dipakai hari ini → tidak tersedia + alasan jelas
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
  const daily2 = plan2.options.find((o) => o.id === 'daily_rent')!;
  assert.equal(daily2.available, false);
  assert.match(daily2.reason ?? '', /Sudah dipakai hari ini/);
  assert.equal(plan2.options.find((o) => o.id === 'loan')!.recommended, true);

  // Masa kritis tinggal ≤3 hari → prioritaskan kas terbesar (pinjaman)
  st.risk!.criticalDebtStartDay = st.day - (ECONOMY_CONFIG.debt.criticalDebtDays - 2);
  const plan3 = buildCashRecoveryPlan(st);
  assert.equal(plan3.daysLeft, 2);
  assert.equal(plan3.options.find((o) => o.id === 'loan')!.recommended, true);
});

test('pembayaran di muka 50% mengurangi tagihan siklus berikutnya, bukan membuat sewa tambahan', () => {
  for (const contractType of ['weekly', 'monthly', 'quarterly'] as const) {
    const st = createInitialState('normal');
    st.day = 20;
    st.money = -100_000;
    st.rooms[0].tenant = makeTenant({ contractType, agreedRent: 600_000, nextBillDay: 23 });
    const offer = getEmergencyAdvanceRentOffer(st);
    assert.ok(offer);
    assert.equal(offer.advance, 300_000);
    assert.equal(offer.billDay, 23);
    st.dailyChores = { day: st.day, sweptMorning: false, wateredAfternoon: false, codDelivered: false, coffeeSoldCount: 0, galonRefilled: false };
    const tenant = st.rooms[0].tenant;
    const earnedBefore = st.totalEarned;
    assert.deepEqual(applyEmergencyAdvanceRent(st), offer);
    assert.equal(st.money, 200_000);
    assert.equal(st.totalEarned, earnedBefore + 300_000);
    assert.equal(tenant.nextBillDay, 23);
    assert.equal(tenant.partialRentPaid, 300_000);
    assert.equal(applyEmergencyAdvanceRent(st), null);
    st.day++;
    st.dailyChores.day = st.day;
    st.dailyChores.emergencyAdvanceRentUsed = false;
    assert.equal(computeRemainingCycleDue(tenant.agreedRent, tenant.partialRentPaid), 300_000);
    assert.equal(getEmergencyAdvanceRentOffer(st), null, 'tidak dapat meminta 50% dua kali untuk siklus sama');
    assert.equal(applyEmergencyAdvanceRent(st), null);
    const rest = computeRemainingCycleDue(tenant.agreedRent, tenant.partialRentPaid);
    assert.equal(offer.advance + rest, tenant.agreedRent);
    finalizeBillingCycleForTenant(st, 0);
    assert.equal(tenant.partialRentPaid, 0);
  }
});

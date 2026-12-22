import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState } from '../src/types.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { ensureStoryProgress } from '../src/story/story.ts';
import { BILLING_CYCLE_DAYS, ECONOMY_CONFIG } from '../src/data/economyConfig.ts';
import {
  DAILY_ELEC_PER_LAUNDRY_MACHINE,
  DAILY_WATER_PER_LAUNDRY_MACHINE,
} from '../src/game/economy/greenUtilities.ts';
import { GARDEN_CROP_LIST } from '../src/game/sideZone/gardenRules.ts';
import { FISHING_CATCH_LIST } from '../src/game/sideZone/fishingRules.ts';
import {
  LAUNDRY_QUEUE_BASE_CAPACITY,
  LAUNDRY_QUEUE_MAX_CAPACITY,
  LAUNDRY_QUEUE_REPUTATION_STEP,
  computeKosAttractivenessDelayFactor,
  computeLaundryNetProfit,
  estimateLaundryDailyProfit,
  evaluateLaundryArrivalFrequency,
  evaluateLaundryAutoVsManual,
  evaluateLaundryQueue,
  getLaundryArrivalIntervalSec,
  getLaundryDailyCapacity,
  getLaundryQueueCapacity,
  getLaundryQueueCapacityParts,
  getLaundryStaffDailyWage,
} from '../src/game/economy/laundryAudit.ts';
import {
  compareSideBusinessProfits,
  estimateFishingDailyProfit,
  estimateGardenDailyProfit,
  estimateWarungDailyProfit,
  evaluateGardenFishPrices,
  evaluateKosRelevance,
  getExpectedFishingValuePerCast,
} from '../src/game/economy/sideBusinessAudit.ts';
import { renderSideBusinessEvalCard } from '../src/ui/phone/sideBusinessEvalCard.ts';
import { renderBusiness } from '../src/ui/phone/hubViews.ts';

type Tenant = NonNullable<GameState['rooms'][number]['tenant']>;
type LaundryCustomer = NonNullable<GameState['laundry']>['customers'][number];

function makeTenant(): Tenant {
  return { name: 'Budi', satisfaction: 80, agreedRent: 500_000 } as unknown as Tenant;
}

function makeCustomer(id: string, status: LaundryCustomer['status']): LaundryCustomer {
  return {
    id,
    name: `Pelanggan ${id}`,
    clothesCount: 2,
    status,
    shirtColor: 0x3b82f6,
    pantsColor: 0x334155,
    skinColor: 0xf1c27d,
    hairColor: 0x1e293b,
    isFemale: true,
    hasHijab: false,
  };
}

function cleanLaundryState(): GameState {
  const st = createInitialState();
  st.sideBusiness = 'laundry';
  for (const spot of st.trashSpots) spot.active = false;
  return st;
}

test('P4-31 & P4-32: kapasitas antrean Laundry ikut perkembangan usaha (dulu tetap 3)', () => {
  const base = createInitialState();
  assert.equal(LAUNDRY_QUEUE_BASE_CAPACITY, 3);
  assert.equal(getLaundryQueueCapacity(base), LAUNDRY_QUEUE_BASE_CAPACITY);

  const lux = createInitialState();
  lux.upgrades.laundry_mewah = true;
  assert.equal(getLaundryQueueCapacity(lux), 4);

  const staff = createInitialState();
  staff.laundryStaffHired = true;
  assert.equal(getLaundryQueueCapacity(staff), 4);

  const rep = createInitialState();
  const sp = ensureStoryProgress(rep);
  sp.laundryServedCount = LAUNDRY_QUEUE_REPUTATION_STEP - 1;
  assert.equal(getLaundryQueueCapacity(rep), 3);
  sp.laundryServedCount = LAUNDRY_QUEUE_REPUTATION_STEP;
  assert.equal(getLaundryQueueCapacity(rep), 4);
  sp.laundryServedCount = LAUNDRY_QUEUE_REPUTATION_STEP * 2;
  assert.equal(getLaundryQueueCapacity(rep), 5);

  rep.upgrades.laundry_mewah = true;
  rep.laundryStaffHired = true;
  sp.laundryServedCount = LAUNDRY_QUEUE_REPUTATION_STEP * 10;
  assert.equal(getLaundryQueueCapacity(rep), LAUNDRY_QUEUE_MAX_CAPACITY);
  const parts = getLaundryQueueCapacityParts(rep);
  assert.equal(parts.some((p) => p.id === 'laundry_mewah'), true);
  assert.equal(parts.some((p) => p.id === 'staf'), true);
  assert.equal(parts.some((p) => p.id === 'reputasi'), true);

  // Evaluasi antrean: penuh saat pelanggan menumpuk, lengang saat kosong.
  const baseEval = evaluateLaundryQueue(base);
  assert.equal(baseEval.capacity, 3);
  assert.equal(baseEval.verdict, 'lengang');

  const full = createInitialState();
  full.laundry!.customers = [
    makeCustomer('a', 'waiting_dropoff'),
    makeCustomer('b', 'waiting_pickup'),
    makeCustomer('c', 'waiting_dropoff'),
  ];
  const fullEval = evaluateLaundryQueue(full);
  assert.equal(fullEval.queue, 3);
  assert.equal(fullEval.waitingDropoff, 2);
  assert.equal(fullEval.inService, 1);
  assert.equal(fullEval.freeSlots, 0);
  assert.equal(fullEval.verdict, 'penuh');

  // Laundry Mewah → kapasitas 4 → antrean 3/4 tidak lagi penuh.
  full.upgrades.laundry_mewah = true;
  const luxEval = evaluateLaundryQueue(full);
  assert.equal(luxEval.capacity, 4);
  assert.equal(luxEval.freeSlots, 1);
  assert.notEqual(luxEval.verdict, 'penuh');
});

test('P4-33: frekuensi kedatangan pelanggan Laundry mengikuti rating, kebersihan, & cuaca', () => {
  const clean = cleanLaundryState();
  clean.rating = 5;
  const dirty = createInitialState();
  dirty.rating = 5;
  assert.ok(computeKosAttractivenessDelayFactor(clean) < computeKosAttractivenessDelayFactor(dirty));

  const lowRating = cleanLaundryState();
  lowRating.rating = 2.5;
  assert.ok(computeKosAttractivenessDelayFactor(lowRating) > computeKosAttractivenessDelayFactor(clean));

  const sunny = evaluateLaundryArrivalFrequency(clean);
  assert.ok(sunny.intervalSec > 0 && sunny.arrivalsPerDay > 0);
  assert.equal(sunny.capacityPerDay, getLaundryDailyCapacity(clean));
  assert.equal(sunny.queueCapacity, getLaundryQueueCapacity(clean));
  assert.ok(sunny.detail.includes('pelanggan/hari'));

  const rainState = cleanLaundryState();
  rainState.rating = 5;
  rainState.weather = 'rain';
  const rain = evaluateLaundryArrivalFrequency(rainState);
  assert.ok(rain.intervalSec < sunny.intervalSec);
  assert.ok(rain.arrivalsPerDay > sunny.arrivalsPerDay);

  // Satu mesin → kapasitas kecil → pelanggan berlebih & hilang.
  const oneMachine = cleanLaundryState();
  oneMachine.rating = 5;
  oneMachine.laundry!.machines = [oneMachine.laundry!.machines[0]];
  const tight = evaluateLaundryArrivalFrequency(oneMachine);
  assert.ok(tight.capacityPerDay < sunny.capacityPerDay);
  assert.equal(tight.verdict, 'padat');
  assert.ok(tight.lostPerDay > 0);
  assert.equal(tight.lostPerDay, tight.arrivalsPerDay - tight.capacityPerDay);

  // Tanpa usaha Laundry: belum ada mesin.
  const fresh = evaluateLaundryArrivalFrequency(createInitialState());
  assert.equal(fresh.capacityPerDay, 0);
  assert.match(fresh.advice, /Laundry/);
});

test('P4-34: keuntungan bersih Laundry setelah gaji, listrik, air, & bahan baku', () => {
  const st = createInitialState();
  st.sideBusiness = 'laundry';
  st.laundry!.todayRevenue = 200_000;
  st.laundry!.todayClothesWashed = 25;
  st.laundry!.todayCustomersServed = 10;

  const report = computeLaundryNetProfit(st);
  assert.equal(report.revenue, 200_000);
  assert.equal(report.supplyCost, 25 * ECONOMY_CONFIG.sideBusiness.laundryCostPerItem);
  assert.equal(report.electricityCost, 3 * DAILY_ELEC_PER_LAUNDRY_MACHINE);
  assert.equal(report.waterCost, 3 * DAILY_WATER_PER_LAUNDRY_MACHINE);
  assert.equal(report.wageCost, 0);
  assert.equal(report.totalCost, report.supplyCost + report.electricityCost + report.waterCost + report.wageCost);
  assert.equal(report.netProfit, report.revenue - report.totalCost);

  // Gaji Mbak Rini (per siklus 10 hari → per hari) ikut dihitung setelah direkrut.
  st.laundryStaffHired = true;
  const withStaff = computeLaundryNetProfit(st);
  assert.equal(withStaff.wageCost, getLaundryStaffDailyWage(st));
  assert.ok(withStaff.wageCost > 0);
  assert.equal(withStaff.netProfit, report.netProfit - withStaff.wageCost);

  // Panel Surya & Filter Tandon menurunkan listrik & air Laundry.
  st.upgrades.panel_surya = true;
  st.upgrades.filter_tandon = true;
  const green = computeLaundryNetProfit(st);
  assert.ok(green.electricityCost < withStaff.electricityCost);
  assert.ok(green.waterCost < withStaff.waterCost);

  // Hari tanpa pelanggan: biaya tetap (listrik, air, gaji) tetap jalan → rugi.
  const idle = createInitialState();
  idle.sideBusiness = 'laundry';
  const idleReport = computeLaundryNetProfit(idle);
  assert.equal(idleReport.revenue, 0);
  assert.ok(idleReport.netProfit < 0);

  // Perkiraan satu hari penuh: omzet − semua biaya.
  const est = estimateLaundryDailyProfit(cleanLaundryState());
  assert.ok(est.revenue > 0);
  assert.ok(est.customersServed > 0);
  assert.equal(est.netProfit, est.revenue - est.totalCost);
  assert.equal(est.totalCost, est.supplyCost + est.electricityCost + est.waterCost + est.wageCost);

  // Otomasi Mbak Rini (2× kecepatan) menaikkan kapasitas mesin per hari.
  const auto = cleanLaundryState();
  const before = getLaundryDailyCapacity(auto);
  auto.laundryStaffHired = true;
  auto.staffAutomation = { riniAutoLaundry: true };
  assert.ok(getLaundryDailyCapacity(auto) > before);
});

test('P4-35: bandingkan keuntungan Laundry, kebun, memancing, & warung', () => {
  const st = createInitialState();
  st.sideBusiness = 'laundry';
  const cmp = compareSideBusinessProfits(st);
  assert.deepEqual(
    cmp.rows.map((r) => r.id),
    ['laundry', 'garden', 'fishing', 'warung']
  );
  const laundryRow = cmp.rows.find((r) => r.id === 'laundry');
  assert.equal(laundryRow?.available, true);
  assert.equal(laundryRow?.dailyProfit, estimateLaundryDailyProfit(st).netProfit);

  // Tanpa usaha Laundry: baris laundry belum tersedia.
  const fresh = createInitialState();
  const freshCmp = compareSideBusinessProfits(fresh);
  assert.equal(freshCmp.rows.find((r) => r.id === 'laundry')?.available, false);
  assert.notEqual(freshCmp.bestId, 'laundry');

  // Kebun: panen terbaik × 2 bedeng gratis (wortel (135rb−45rb)÷3 = 30rb/hari).
  assert.equal(estimateGardenDailyProfit(fresh), 60_000);
  // Memancing: 12 cast/hari (energi 100 ÷ 8) × rata-rata tangkapan.
  assert.equal(estimateFishingDailyProfit(fresh), getExpectedFishingValuePerCast() * 12);
  assert.ok(getExpectedFishingValuePerCast() > 0);
  // Warung: belum ada penghuni → 0; setelah ada penghuni dapat tip (skala level).
  assert.equal(estimateWarungDailyProfit(fresh), 0);
  fresh.rooms[0].tenant = makeTenant();
  const lowLevelTip = estimateWarungDailyProfit(fresh);
  assert.ok(lowLevelTip > 0);
  ensureStoryProgress(fresh).claimedChapters = [1, 2, 3, 4, 5];
  assert.ok(estimateWarungDailyProfit(fresh) > lowLevelTip);

  // Baris yang tersedia punya laba; bestId menunjuk laba harian tertinggi.
  const availableRows = cmp.rows.filter((r) => r.available);
  assert.ok(availableRows.length >= 2);
  const bestRow = cmp.rows.find((r) => r.id === cmp.bestId);
  assert.ok(bestRow);
  if (bestRow) {
    for (const row of availableRows) assert.ok(bestRow.dailyProfit >= row.dailyProfit);
  }
});

test('P4-36: bisnis kos tetap relevan setelah usaha sampingan berkembang', () => {
  const st = createInitialState();
  const empty = evaluateKosRelevance(st);
  assert.equal(empty.rentPerCycle, 0);
  assert.equal(empty.verdict, 'sampingan-dominan');
  assert.ok(empty.sidePerCycle > 0);

  st.rooms[0].tenant = makeTenant();
  const one = evaluateKosRelevance(st);
  assert.ok(one.rentPerCycle > 0);
  assert.ok(one.rentSharePct > 0);
  assert.equal(
    one.rentSharePct,
    Math.round((one.rentPerCycle / (one.rentPerCycle + one.sidePerCycle)) * 100)
  );
  assert.ok(one.advice.length > 0);

  // Makin banyak kamar terisi → pangsa sewa makin besar & bisnis kos makin relevan.
  const big = createInitialState();
  for (const room of big.rooms) room.tenant = makeTenant();
  const smallShare = evaluateKosRelevance(big).rentSharePct;
  for (let i = 0; i < 12; i++) {
    big.rooms.push({ ...big.rooms[0], id: 201 + i, tenant: makeTenant() });
  }
  const bigReport = evaluateKosRelevance(big);
  assert.ok(bigReport.rentSharePct > smallShare);
  assert.ok(bigReport.rentPerCycle > 0);
  assert.notEqual(bigReport.verdict, 'sampingan-dominan');
  assert.equal(
    bigReport.rentSharePct,
    Math.round((bigReport.rentPerCycle / (bigReport.rentPerCycle + bigReport.sidePerCycle)) * 100)
  );
});

test('P4-37: keuntungan otomatis (Mbak Rini) dibanding kerja manual pemain', () => {
  const st = cleanLaundryState();
  st.rating = 4;
  const report = evaluateLaundryAutoVsManual(st);
  assert.ok(report.projectedCustomers > 0);
  assert.equal(report.staffHired, false);
  assert.equal(report.dailyWage, getLaundryStaffDailyWage(st));
  assert.ok(report.dailyWage > 0);
  assert.equal(report.autoNetProfit, report.manualNetProfit - report.dailyWage);
  assert.ok(report.manualNetProfit > report.autoNetProfit);
  assert.ok(report.savedMinutesPerDay > 0);
  assert.ok(report.breakEvenCustomers > 0);
  assert.equal(
    report.autoCoversWage,
    report.projectedCustomers >= report.breakEvenCustomers
  );
  assert.ok(report.advice.length > 0);

  st.laundryStaffHired = true;
  const hired = evaluateLaundryAutoVsManual(st);
  assert.equal(hired.staffHired, true);
  assert.equal(hired.manualNetProfit, report.manualNetProfit);
  assert.equal(hired.autoNetProfit, report.autoNetProfit);
  assert.equal(hired.dailyWage, report.dailyWage);

  // Belum ada pelanggan → merekrut belum menambah untung.
  const empty = evaluateLaundryAutoVsManual(createInitialState());
  assert.equal(empty.projectedCustomers, 0);
  assert.match(empty.advice, /Belum ada pelanggan/);
});

test('P4-38: harga jual hasil kebun & ikan berdasarkan waktu mendapatkannya', () => {
  const ev = evaluateGardenFishPrices();
  assert.equal(ev.garden.length, GARDEN_CROP_LIST.length);
  assert.equal(ev.fish.length, FISHING_CATCH_LIST.length);

  for (const row of ev.garden) {
    const crop = GARDEN_CROP_LIST.find((c) => c.id === row.id);
    assert.ok(crop);
    if (!crop) continue;
    assert.equal(row.sellPrice, crop.sellPrice);
    assert.equal(row.pricePerDay, Math.round(crop.sellPrice / Math.max(1, crop.growDays)));
    assert.equal(row.profitPerDay, Math.round((crop.sellPrice - crop.seedCost) / Math.max(1, crop.growDays)));
  }
  for (let i = 1; i < ev.garden.length; i++) {
    assert.ok(ev.garden[i].profitPerDay <= ev.garden[i - 1].profitPerDay);
  }
  assert.equal(ev.bestGardenId, ev.garden[0].id);

  let weightSum = 0;
  let valueSum = 0;
  for (const spec of FISHING_CATCH_LIST) {
    weightSum += spec.weight;
    valueSum += spec.weight * spec.sellPrice;
  }
  assert.equal(ev.expectedFishPerCast, Math.round(valueSum / weightSum));
  assert.equal(ev.bestFishId, ev.fish[0].id);
  for (let i = 1; i < ev.fish.length; i++) {
    assert.ok(ev.fish[i].expectedValue <= ev.fish[i - 1].expectedValue);
  }
  assert.ok(ev.castsPerDay > 0 && ev.castsPerDay <= 30);
  assert.match(ev.note, /Kebun/);
  assert.match(ev.note, /Ikan/);
});

test('kartu evaluasi usaha sampingan tampil di HP → Usaha Saya', () => {
  const st = createInitialState();
  st.sideBusiness = 'laundry';
  const html = renderSideBusinessEvalCard(st);
  assert.match(html, /Evaluasi Usaha Sampingan/);
  assert.match(html, /Antrean Laundry/);
  assert.match(html, /Frekuensi pelanggan/);
  assert.match(html, /Laba bersih Laundry hari ini/);
  assert.match(html, /Bandingkan usaha sampingan/);
  assert.match(html, /Relevansi bisnis kos/);
  assert.match(html, /Otomatis vs manual/);
  assert.match(html, /Harga kebun per hari/);
  assert.match(html, /Harga ikan per lemparan/);

  const businessHtml = renderBusiness(st);
  assert.match(businessHtml, /Usaha Saya/);
  assert.match(businessHtml, /Evaluasi Usaha Sampingan/);
  assert.match(businessHtml, new RegExp(`/${getLaundryQueueCapacity(st)} pelanggan`));

  // Pakai konstanta kembalian biaya bulanan agar tidak ada magic number liar di modul.
  assert.equal(BILLING_CYCLE_DAYS, 10);
});

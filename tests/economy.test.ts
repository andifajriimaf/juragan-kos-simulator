import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyRatingDelta,
  computeDeposit,
  computeMinInstallment,
  computeBillingCycleBills,
  ECONOMY_CONFIG,
  effectiveLateChance,
  hasSuppliesInStock,
  loanBalanceAfterBorrow,
  loanMonthlyInterest,
  nextRentBillDay,
  politePayDelayDays,
  shouldTenantFlee,
} from '../src/data/economyConfig.ts';
import {
  BASE_ROOM_RENT,
  computeRoomRent,
  FURNITURE_CATALOG,
  KOS_THEME_CATALOG,
  MAX_ROOM_RENT,
  WALL_PAINT_CATALOG,
} from '../src/data/data.ts';
import type { FurnitureType } from '../src/types.ts';

const emptyFurniture = Object.fromEntries(FURNITURE_CATALOG.map((i) => [i.id, false])) as Record<FurnitureType, boolean>;

const mb = ECONOMY_CONFIG.monthlyBills;

test('empty kos still pays base electricity, water and RT', () => {
  const bill = computeBillingCycleBills({ day: 2, occupiedRooms: 0, acRooms: 0, fanOrTvRooms: 0 });
  assert.equal(bill.electricity, mb.baseElectricity);
  assert.equal(bill.water, mb.baseWater);
  assert.equal(bill.rt, mb.rtAndTrashFee);
  assert.equal(bill.pbb, 0);
  assert.equal(bill.total, mb.baseElectricity + mb.baseWater + mb.rtAndTrashFee);
});

test('occupied rooms, AC and fan/TV each add their share', () => {
  const bill = computeBillingCycleBills({ day: 10, occupiedRooms: 3, acRooms: 1, fanOrTvRooms: 2 });
  assert.equal(bill.electricity, mb.baseElectricity + mb.perAcElectricity + 2 * mb.perFanOrTvElectricity);
  assert.equal(bill.water, mb.baseWater + 3 * mb.perOccupiedRoomWater);
});

test('PBB is only charged on the yearly boundary', () => {
  assert.equal(computeBillingCycleBills({ day: 1, occupiedRooms: 0, acRooms: 0, fanOrTvRooms: 0 }).pbb, mb.annualPbbTax);
  assert.equal(computeBillingCycleBills({ day: 361, occupiedRooms: 0, acRooms: 0, fanOrTvRooms: 0 }).pbb, mb.annualPbbTax);
  assert.equal(computeBillingCycleBills({ day: 360, occupiedRooms: 0, acRooms: 0, fanOrTvRooms: 0 }).pbb, 0);
  assert.equal(computeBillingCycleBills({ day: 30, occupiedRooms: 0, acRooms: 0, fanOrTvRooms: 0 }).pbb, 0);
});

test('bill total always equals the sum of its parts', () => {
  for (const day of [1, 2, 200, 360, 361]) {
    const bill = computeBillingCycleBills({ day, occupiedRooms: 4, acRooms: 2, fanOrTvRooms: 3 });
    assert.equal(bill.total, bill.electricity + bill.water + bill.rt + bill.pbb);
  }
});

test('taking a loan adds exactly the first month of interest', () => {
  const bankAmount = ECONOMY_CONFIG.debt.bankLoanAmount;
  const bankRate = ECONOMY_CONFIG.debt.bankMonthlyInterestRate;
  assert.equal(loanBalanceAfterBorrow(bankAmount, bankRate), Math.round(bankAmount * (1 + bankRate)));

  const sharkAmount = ECONOMY_CONFIG.debt.sharkLoanAmount;
  const sharkRate = ECONOMY_CONFIG.debt.sharkMonthlyInterestRate;
  assert.equal(loanBalanceAfterBorrow(sharkAmount, sharkRate), Math.round(sharkAmount * (1 + sharkRate)));
  assert.ok(loanBalanceAfterBorrow(sharkAmount, sharkRate) > loanBalanceAfterBorrow(bankAmount, bankRate));
});

test('monthly loan interest grows the balance and never shrinks it', () => {
  const start = ECONOMY_CONFIG.debt.bankLoanAmount;
  let balance = start;
  for (let month = 0; month < 6; month++) {
    const { interest, newBalance } = loanMonthlyInterest(balance, ECONOMY_CONFIG.debt.bankMonthlyInterestRate);
    assert.ok(interest > 0);
    assert.equal(newBalance, balance + interest);
    assert.ok(newBalance > balance);
    balance = newBalance;
  }
  assert.ok(balance > start);
});

test('computeMinInstallment enforces 10% rounded up to 10k, floor 50k, capped at balance', () => {
  assert.equal(computeMinInstallment(0), 0);
  assert.equal(computeMinInstallment(-50_000), 0);
  assert.equal(computeMinInstallment(30_000), 30_000);
  assert.equal(computeMinInstallment(200_000), 50_000);
  assert.equal(computeMinInstallment(1_250_000), 130_000);
});

test('deposit follows the configured number of months', () => {
  assert.equal(computeDeposit(500_000), Math.round(500_000 * ECONOMY_CONFIG.rentAndArrears.depositMonths));
  assert.ok(computeDeposit(800_000) > computeDeposit(400_000));
});

test('bare room rent is the base rent', () => {
  assert.equal(computeRoomRent(emptyFurniture), Math.min(MAX_ROOM_RENT, BASE_ROOM_RENT));
});

test('each owned furniture item raises the rent', () => {
  const item = FURNITURE_CATALOG.find((i) => i.rentBonus > 0)!;
  const withItem = computeRoomRent({ ...emptyFurniture, [item.id]: true });
  assert.equal(withItem, computeRoomRent(emptyFurniture) + item.rentBonus * 4);
});

test('painted walls, luxury facade and premium theme each add rent', () => {
  const base = computeRoomRent(emptyFurniture);
  const painted = WALL_PAINT_CATALOG.find((p) => p.id !== 'krem')!;
  assert.equal(computeRoomRent(emptyFurniture, painted.id), base + 100_000);

  const luxury = computeRoomRent(emptyFurniture, 'krem', true);
  assert.equal(luxury, Math.round(Math.round(base * 1.25) / 5_000) * 5_000);

  const theme = KOS_THEME_CATALOG.find((t) => t.rentBonusPct > 0)!;
  const themed = computeRoomRent(emptyFurniture, 'krem', false, theme.id);
  assert.ok(themed > base);
  assert.equal(themed, Math.round(Math.round(base * (1 + theme.rentBonusPct / 100)) / 5_000) * 5_000);
});

test('rent is always capped and rounded to 5.000', () => {
  const allFurniture = Object.fromEntries(FURNITURE_CATALOG.map((i) => [i.id, true])) as Record<FurnitureType, boolean>;
  const premiumTheme = KOS_THEME_CATALOG.reduce((a, b) => (b.rentBonusPct > a.rentBonusPct ? b : a));
  for (const rent of [
    computeRoomRent(allFurniture, 'krem', true, premiumTheme.id),
    computeRoomRent(emptyFurniture),
    computeRoomRent({ ...emptyFurniture, kasur: true }),
  ]) {
    assert.ok(rent <= MAX_ROOM_RENT);
    assert.equal(rent % 5_000, 0);
  }
});

test('next rent bill is one month later', () => {
  assert.equal(nextRentBillDay(1), 11);
  assert.equal(nextRentBillDay(45), 55);
});

test('tenants flee only after the allowed late days', () => {  const limit = ECONOMY_CONFIG.rentAndArrears.fleeAfterLateDays;
  assert.equal(shouldTenantFlee(limit - 1), false);
  assert.equal(shouldTenantFlee(limit), true);
  assert.equal(shouldTenantFlee(0), false);
});

test('discipline lowers late chance but never changes which trait is riskier', () => {
  const rapi = effectiveLateChance('rapi', 0.15, false);
  const pelit = effectiveLateChance('pelit', 0.15, false);
  assert.ok(pelit > rapi);
  assert.ok(effectiveLateChance('pelit', 0.15, true) < pelit);
  assert.equal(effectiveLateChance(undefined, 0.2, false), ECONOMY_CONFIG.rentAndArrears.traitLateChance.ramah);
  assert.equal(effectiveLateChance('tidak-dikenal', 0.2, false), 0.2);
});

test('polite reminder delay stays inside its configured range', () => {
  const c = ECONOMY_CONFIG.collection;
  for (const roll of [0, 0.25, 0.5, 0.75, 0.999999]) {
    const days = politePayDelayDays(roll);
    assert.ok(days >= c.politePayDelayMinDays);
    assert.ok(days <= c.politePayDelayMaxDays);
  }
  assert.equal(politePayDelayDays(0), c.politePayDelayMinDays);
  assert.equal(politePayDelayDays(0.999999), c.politePayDelayMaxDays);
});

test('rating gains are slowed by source, losses are not', () => {
  const raw = 0.5;
  const routine = applyRatingDelta(3.0, raw, 'routine') - 3.0;
  const story = applyRatingDelta(3.0, raw, 'story') - 3.0;
  assert.ok(routine > 0 && routine < raw);
  assert.ok(story > routine);

  assert.equal(applyRatingDelta(4.5, -0.2, 'story'), 4.3);
});

test('gains are damped above 4.0 stars and the rating stays in 1..5', () => {
  const low = applyRatingDelta(3.99, 0.5) - 3.99;
  const high = applyRatingDelta(4.0, 0.5) - 4.0;
  assert.ok(high < low);

  assert.equal(applyRatingDelta(4.99, 5), 5);
  assert.equal(applyRatingDelta(1.01, -5), 1);
  assert.equal(applyRatingDelta(3.456, 0), 3.46);
});

test('rem darurat memperlambat penurunan rating saat sudah di zona darurat (<1,5★)', () => {
  const normalLoss = 2.5 - applyRatingDelta(2.5, -0.4);
  const emergencyLoss = 1.2 - applyRatingDelta(1.2, -0.4);
  assert.ok(Math.abs(emergencyLoss - normalLoss * ECONOMY_CONFIG.ratingPacing.emergencyLossScale) < 0.011);
  assert.ok(emergencyLoss < normalLoss);
});

test('stok bahan (deterjen & porsi Warung) wajib cukup, kecuali di Mode Tes', () => {
  // Cukup / kurang / stok kosong / angka aneh
  assert.equal(hasSuppliesInStock(5, 3), true);
  assert.equal(hasSuppliesInStock(2, 3), false);
  assert.equal(hasSuppliesInStock(0, 1), false);
  assert.equal(hasSuppliesInStock(undefined, 1), false);
  assert.equal(hasSuppliesInStock(Number.NaN, 1), false);
  // Mode Tes selalu lolos supaya bebas mencoba
  assert.equal(hasSuppliesInStock(0, 4, true), true);
  // 1 unit minimal, jadi 0 pcs tetap butuh 1 bahan
  assert.equal(hasSuppliesInStock(1, 0), true);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDeposit,
  computeMonthlyBills,
  ECONOMY_CONFIG,
  loanBalanceAfterBorrow,
  loanMonthlyInterest,
} from '../src/economyConfig.ts';

const mb = ECONOMY_CONFIG.monthlyBills;

test('empty kos still pays base electricity, water and RT', () => {
  const bill = computeMonthlyBills({ day: 2, occupiedRooms: 0, acRooms: 0, fanOrTvRooms: 0 });
  assert.equal(bill.electricity, mb.baseElectricity);
  assert.equal(bill.water, mb.baseWater);
  assert.equal(bill.rt, mb.rtAndTrashFee);
  assert.equal(bill.pbb, 0);
  assert.equal(bill.total, mb.baseElectricity + mb.baseWater + mb.rtAndTrashFee);
});

test('occupied rooms, AC and fan/TV each add their share', () => {
  const bill = computeMonthlyBills({ day: 10, occupiedRooms: 3, acRooms: 1, fanOrTvRooms: 2 });
  assert.equal(bill.electricity, mb.baseElectricity + mb.perAcElectricity + 2 * mb.perFanOrTvElectricity);
  assert.equal(bill.water, mb.baseWater + 3 * mb.perOccupiedRoomWater);
});

test('PBB is only charged on the yearly boundary', () => {
  assert.equal(computeMonthlyBills({ day: 1, occupiedRooms: 0, acRooms: 0, fanOrTvRooms: 0 }).pbb, mb.annualPbbTax);
  assert.equal(computeMonthlyBills({ day: 361, occupiedRooms: 0, acRooms: 0, fanOrTvRooms: 0 }).pbb, mb.annualPbbTax);
  assert.equal(computeMonthlyBills({ day: 360, occupiedRooms: 0, acRooms: 0, fanOrTvRooms: 0 }).pbb, 0);
  assert.equal(computeMonthlyBills({ day: 30, occupiedRooms: 0, acRooms: 0, fanOrTvRooms: 0 }).pbb, 0);
});

test('bill total always equals the sum of its parts', () => {
  for (const day of [1, 2, 200, 360, 361]) {
    const bill = computeMonthlyBills({ day, occupiedRooms: 4, acRooms: 2, fanOrTvRooms: 3 });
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

test('deposit follows the configured number of months', () => {
  assert.equal(computeDeposit(500_000), Math.round(500_000 * ECONOMY_CONFIG.rentAndArrears.depositMonths));
  assert.ok(computeDeposit(800_000) > computeDeposit(400_000));
});

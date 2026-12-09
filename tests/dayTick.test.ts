import { test } from 'node:test';
import assert from 'node:assert/strict';
import { areAllTenantsHappy, isLoanInterestDay, isMonthlyBillDay, nextHappyStreak, settleMonthlyCharges } from '../src/game/dayTick.ts';
import { computeMonthlyBills } from '../src/economyConfig.ts';

test('hari tagihan dihitung dari siklus 10 hari, hari pertama tidak dihitung', () => {
  assert.equal(isMonthlyBillDay(1), false);
  assert.equal(isMonthlyBillDay(2), false);
  assert.equal(isMonthlyBillDay(11), true);
  assert.equal(isMonthlyBillDay(21), true);
  assert.equal(isMonthlyBillDay(31), true);
  assert.equal(isMonthlyBillDay(61), true);
  assert.equal(isMonthlyBillDay(10), false);
  assert.equal(isMonthlyBillDay(30), false);
  assert.equal(isMonthlyBillDay(32), false);
});

test('bukan tanggal 1: tidak ada potongan sama sekali', () => {
  const res = settleMonthlyCharges({
    day: 5,
    money: 1_000_000,
    occupiedRooms: 3,
    acRooms: 1,
    fanOrTvRooms: 1,
    staffDue: 450_000,
    loanBalance: 0,
    loanRate: 0.1,
  });
  assert.equal(res.applied, false);
  assert.equal(res.money, 1_000_000);
  assert.equal(res.bills, null);
  assert.equal(res.staffPaid, false);
});

test('tanggal 1 memotong tagihan, gaji staf, lalu bunga pinjaman', () => {
  const bills = computeMonthlyBills({ day: 31, occupiedRooms: 3, acRooms: 1, fanOrTvRooms: 1 });
  const res = settleMonthlyCharges({
    day: 31,
    money: 2_000_000,
    occupiedRooms: 3,
    acRooms: 1,
    fanOrTvRooms: 1,
    staffDue: 450_000,
    loanBalance: 1_000_000,
    loanRate: 0.1,
  });
  assert.equal(res.applied, true);
  assert.equal(res.bills?.total, bills.total);
  assert.equal(res.money, 2_000_000 - bills.total - 450_000);
  assert.equal(res.staffPaid, true);
  assert.equal(res.staffStrike, false);
  assert.equal(res.interest, 100_000);
  assert.equal(res.loanBalance, 1_100_000);
});

test('saldo kurang untuk gaji: tagihan tetap dipotong & staf mogok', () => {
  const bills = computeMonthlyBills({ day: 31, occupiedRooms: 3, acRooms: 0, fanOrTvRooms: 0 });
  const res = settleMonthlyCharges({
    day: 31,
    money: bills.total + 100_000,
    occupiedRooms: 3,
    acRooms: 0,
    fanOrTvRooms: 0,
    staffDue: 450_000,
    loanBalance: 0,
    loanRate: 0,
  });
  assert.equal(res.staffPaid, false);
  assert.equal(res.staffStrike, true);
  assert.equal(res.unpaidStaffSalary, 450_000);
  assert.equal(res.totalStaffDue, 450_000);
  assert.equal(res.money, 100_000);
});

test('tunggakan gaji staf menumpuk saat 2 bulan gagal bayar dan lunas penuh saat saldo cukup', () => {
  const bills = computeMonthlyBills({ day: 61, occupiedRooms: 2, acRooms: 0, fanOrTvRooms: 0 });
  const month2 = settleMonthlyCharges({
    day: 61,
    money: bills.total + 200_000,
    occupiedRooms: 2,
    acRooms: 0,
    fanOrTvRooms: 0,
    staffDue: 450_000,
    unpaidStaffSalary: 450_000,
    loanBalance: 0,
    loanRate: 0,
  });
  assert.equal(month2.staffPaid, false);
  assert.equal(month2.staffStrike, true);
  assert.equal(month2.totalStaffDue, 900_000);
  assert.equal(month2.unpaidStaffSalary, 900_000);

  const month3 = settleMonthlyCharges({
    day: 91,
    money: bills.total + 2_000_000,
    occupiedRooms: 2,
    acRooms: 0,
    fanOrTvRooms: 0,
    staffDue: 450_000,
    unpaidStaffSalary: month2.unpaidStaffSalary,
    loanBalance: 0,
    loanRate: 0,
  });
  assert.equal(month3.staffPaid, true);
  assert.equal(month3.staffStrike, false);
  assert.equal(month3.totalStaffDue, 1_350_000);
  assert.equal(month3.unpaidStaffSalary, 0);
  assert.equal(month3.money, 2_000_000 - 1_350_000);
});

test('bunga pinjaman hanya ditagih sekali per bulan, bukan tiap siklus 10 hari', () => {
  assert.equal(isLoanInterestDay(11), false);
  assert.equal(isLoanInterestDay(21), false);
  assert.equal(isLoanInterestDay(31), true);
  assert.equal(isLoanInterestDay(61), true);

  const perCycle = settleMonthlyCharges({
    day: 21,
    money: 5_000_000,
    occupiedRooms: 2,
    acRooms: 0,
    fanOrTvRooms: 0,
    staffDue: 0,
    loanBalance: 1_000_000,
    loanRate: 0.1,
  });
  assert.equal(perCycle.interest, 0);
  assert.equal(perCycle.loanBalance, 1_000_000);

  const monthly = settleMonthlyCharges({
    day: 31,
    money: 5_000_000,
    occupiedRooms: 2,
    acRooms: 0,
    fanOrTvRooms: 0,
    staffDue: 0,
    loanBalance: 1_000_000,
    loanRate: 0.1,
  });
  assert.equal(monthly.interest, 100_000);
  assert.equal(monthly.loanBalance, 1_100_000);
});

test('auto-debit pinjaman memotong cicilan minimal sebelum bunga jika saldo cukup, dan memberi tanda gagal jika kurang', () => {
  const paid = settleMonthlyCharges({
    day: 31,
    money: 5_000_000,
    occupiedRooms: 2,
    acRooms: 0,
    fanOrTvRooms: 0,
    staffDue: 0,
    loanBalance: 1_000_000,
    loanRate: 0.1,
    loanAutoDebit: true,
  });
  assert.equal(paid.loanAutoDebitPaid, 100_000);
  assert.equal(paid.loanAutoDebitFailed, false);
  // Bunga 10% dihitung dari sisa 900.000 = 90.000 → 990.000
  assert.equal(paid.interest, 90_000);
  assert.equal(paid.loanBalance, 990_000);

  const failed = settleMonthlyCharges({
    day: 31,
    money: 200_000,
    occupiedRooms: 2,
    acRooms: 0,
    fanOrTvRooms: 0,
    staffDue: 0,
    loanBalance: 1_000_000,
    loanRate: 0.1,
    loanAutoDebit: true,
  });
  assert.equal(failed.loanAutoDebitPaid, 0);
  assert.equal(failed.loanAutoDebitFailed, true);
  assert.equal(failed.interest, 100_000);
  assert.equal(failed.loanBalance, 1_100_000);
});

test('pengali tagihan dari preset kesulitan ikut dihitung', () => {
  const base = settleMonthlyCharges({
    day: 31,
    money: 5_000_000,
    occupiedRooms: 2,
    acRooms: 1,
    fanOrTvRooms: 0,
    staffDue: 0,
    loanBalance: 0,
    loanRate: 0,
  });
  const ketat = settleMonthlyCharges({
    day: 31,
    money: 5_000_000,
    occupiedRooms: 2,
    acRooms: 1,
    fanOrTvRooms: 0,
    staffDue: 0,
    loanBalance: 0,
    loanRate: 0,
    billMultiplier: 1.3,
  });
  assert.ok((ketat.bills?.total ?? 0) > (base.bills?.total ?? 0));
  assert.equal(ketat.money, 5_000_000 - (ketat.bills?.total ?? 0));
});

test('streak bahagia hanya jalan kalau semua penghuni puas & tanpa keluhan', () => {
  assert.equal(areAllTenantsHappy([]), false);
  assert.equal(areAllTenantsHappy([{ satisfaction: 80 }, { satisfaction: 90 }]), true);
  assert.equal(areAllTenantsHappy([{ satisfaction: 60 }]), false);
  assert.equal(areAllTenantsHappy([{ satisfaction: 90, complaint: { resolved: false } }]), false);
  assert.equal(areAllTenantsHappy([{ satisfaction: 90, complaint: { resolved: true } }]), true);
  assert.equal(nextHappyStreak(3, true), 4);
  assert.equal(nextHappyStreak(3, false), 0);
});

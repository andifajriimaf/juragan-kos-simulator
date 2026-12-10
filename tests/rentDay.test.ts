import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decideRentDay, LATE_EVICTION_DAYS } from '../src/game/economy/rentDay.ts';

test('penghuni nunggak menambah hitungan hari tanpa keluar sebelum batas', () => {
  const step = decideRentDay({
    day: 20,
    rentStatus: 'late',
    missedPayments: LATE_EVICTION_DAYS - 2,
    nextBillDay: 20,
    isLateRoll: true,
  });
  assert.equal(step.kind, 'keep_late');
  assert.equal(step.missedPayments, LATE_EVICTION_DAYS - 1);
});

test('penghuni nunggak tepat di batas hari dipersilakan keluar (tanpa bayar)', () => {
  const step = decideRentDay({
    day: 30,
    rentStatus: 'late',
    missedPayments: LATE_EVICTION_DAYS - 1,
    nextBillDay: 30,
    isLateRoll: true,
  });
  assert.equal(step.kind, 'flee');
  assert.equal(step.missedPayments, LATE_EVICTION_DAYS);
});

test('janji bayar besok: dibayar kalau ditepati, keluar kalau tidak', () => {
  const kept = decideRentDay({
    day: 21,
    rentStatus: 'late',
    missedPayments: 3,
    politePayDay: 21,
    nextBillDay: 21,
    isLateRoll: true,
  });
  assert.equal(kept.kind, 'pay_promise');
  assert.equal(kept.missedPayments, 0);

  const broken = decideRentDay({
    day: 21,
    rentStatus: 'late',
    missedPayments: 3,
    politePayDay: 21,
    politeEvictOnMiss: true,
    nextBillDay: 21,
    isLateRoll: true,
  });
  assert.equal(broken.kind, 'evict_promise_broken');
});

test('janji bayar belum jatuh tempo tetap nunggak', () => {
  const step = decideRentDay({
    day: 19,
    rentStatus: 'late',
    missedPayments: 1,
    politePayDay: 21,
    nextBillDay: 19,
    isLateRoll: false,
  });
  assert.equal(step.kind, 'keep_late');
  assert.equal(step.missedPayments, 2);
});

test('tagihan baru jatuh tempo: undian menentukan mulai nunggak atau jatuh tempo', () => {
  const late = decideRentDay({
    day: 11,
    rentStatus: 'paid',
    missedPayments: 0,
    nextBillDay: 11,
    isLateRoll: true,
  });
  assert.equal(late.kind, 'start_late');
  assert.equal(late.missedPayments, 1);

  const onTime = decideRentDay({
    day: 11,
    rentStatus: 'paid',
    missedPayments: 0,
    nextBillDay: 11,
    isLateRoll: false,
  });
  assert.equal(onTime.kind, 'start_due');
  assert.equal(onTime.missedPayments, 0);
});

test('sebelum tanggal tagihan tidak ada yang berubah', () => {
  const step = decideRentDay({
    day: 10,
    rentStatus: 'paid',
    missedPayments: 0,
    nextBillDay: 11,
    isLateRoll: true,
  });
  assert.equal(step.kind, 'none');
  assert.equal(step.missedPayments, 0);
  // Tanpa nextBillDay sama sekali juga tidak memicu tagihan.
  const noBill = decideRentDay({ day: 99, rentStatus: 'due', isLateRoll: true });
  assert.equal(noBill.kind, 'none');
});

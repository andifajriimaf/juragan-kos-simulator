import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applySalaryOffer,
  canNegotiateStaffSalary,
  clampSalary,
  getStaffMorale,
  getStaffSalary,
  isStaffOnStrike,
  markStaffSalaryNegotiated,
  salaryOfferOptions,
  setStaffStrikeUntil,
  STAFF_MORALE_DEFAULT,
  STAFF_NEGOTIATION_COOLDOWN_DAYS,
  STAFF_SALARY,
  staffProductivityRatingBonus,
  staffStrikeChance,
} from '../src/game/economy/staffSalary.ts';
import { ECONOMY_CONFIG } from '../src/data/economyConfig.ts';
import type { GameState } from '../src/types.ts';

function state(partial: Partial<GameState> = {}): GameState {
  return { ...partial } as GameState;
}

test('gaji default mengikuti ECONOMY_CONFIG saat belum dinegosiasi', () => {
  const st = state();
  assert.equal(getStaffSalary(st, 'ujang'), ECONOMY_CONFIG.staff.kangUjangMonthlySalary);
  assert.equal(getStaffSalary(st, 'rini'), ECONOMY_CONFIG.staff.mbakRiniMonthlySalary);
  assert.equal(getStaffMorale(st, 'ujang'), STAFF_MORALE_DEFAULT);
});

test('clampSalary membulatkan ke Rp 10.000 dan menjepit ke rentang staf', () => {
  assert.equal(clampSalary('ujang', 452_345), 450_000);
  assert.equal(clampSalary('ujang', 50_000), STAFF_SALARY.ujang.min);
  assert.equal(clampSalary('ujang', 99_000_000), STAFF_SALARY.ujang.max);
  assert.equal(clampSalary('rini', Number.NaN), STAFF_SALARY.rini.base);
});

test('salaryOfferOptions memberi 4 pilihan unik yang masih di rentang wajar', () => {
  const offers = salaryOfferOptions('ujang', 450_000);
  assert.deepEqual(offers, [410_000, 450_000, 500_000, 560_000]);
  for (const offer of offers) {
    assert.ok(offer >= STAFF_SALARY.ujang.min && offer <= STAFF_SALARY.ujang.max);
  }
});

test('tawaran naik selalu diterima dan menaikkan moral', () => {
  const st = state();
  const res = applySalaryOffer(st, 'ujang', 560_000, () => 0.99);
  assert.equal(res.accepted, true);
  assert.equal(res.reason, 'naik');
  assert.equal(res.salary, 560_000);
  assert.equal(getStaffSalary(st, 'ujang'), 560_000);
  assert.ok(res.morale > STAFF_MORALE_DEFAULT);
  assert.equal(getStaffMorale(st, 'ujang'), res.morale);
});

test('tawaran tetap tidak mengubah gaji maupun moral', () => {
  const st = state();
  const res = applySalaryOffer(st, 'rini', 500_000, () => 0.99);
  assert.equal(res.accepted, true);
  assert.equal(res.reason, 'tetap');
  assert.equal(res.moraleDelta, 0);
  assert.equal(getStaffSalary(st, 'rini'), 500_000);
});

test('potongan gaji besar bisa ditolak: gaji tetap, moral turun', () => {
  const st = state();
  const res = applySalaryOffer(st, 'ujang', 300_000, () => 0);
  assert.equal(res.accepted, false);
  assert.equal(res.reason, 'ditolak');
  assert.equal(res.salary, 450_000);
  assert.equal(getStaffSalary(st, 'ujang'), 450_000);
  assert.equal(res.moraleDelta, -6);
  assert.equal(getStaffMorale(st, 'ujang'), STAFF_MORALE_DEFAULT - 6);
});

test('potongan gaji kecil diterima kalau staf sedang bermoral baik', () => {
  const st = state({ staffMorale: { ujang: 90 } });
  const res = applySalaryOffer(st, 'ujang', 400_000, () => 0.99);
  assert.equal(res.accepted, true);
  assert.equal(res.reason, 'turun');
  assert.equal(getStaffSalary(st, 'ujang'), 400_000);
  assert.ok(res.morale < 90);
});

test('moral rendah menaikkan peluang mogok dan menurunkan bonus rating', () => {
  assert.equal(staffStrikeChance(state({ staffMorale: { ujang: 90 } }), 'ujang'), 0);
  assert.ok(staffStrikeChance(state({ staffMorale: { ujang: 30 } }), 'ujang') > 0);
  assert.ok(
    staffStrikeChance(state({ staffMorale: { ujang: 10 } }), 'ujang') >
      staffStrikeChance(state({ staffMorale: { ujang: 30 } }), 'ujang')
  );
  assert.equal(staffProductivityRatingBonus(state({ staffMorale: { ujang: 90 } }), 'ujang'), 0.03);
  assert.equal(staffProductivityRatingBonus(state({ staffMorale: { ujang: 70 } }), 'ujang'), 0.01);
  assert.equal(staffProductivityRatingBonus(state({ staffMorale: { ujang: 30 } }), 'ujang'), 0);
});

test('cooldown negosiasi gaji mencegah spam per staf secara independen', () => {
  const st = state();
  assert.deepEqual(canNegotiateStaffSalary(st, 'ujang', 10), { allowed: true, daysLeft: 0 });
  markStaffSalaryNegotiated(st, 'ujang', 10);
  assert.deepEqual(canNegotiateStaffSalary(st, 'ujang', 10), {
    allowed: false,
    daysLeft: STAFF_NEGOTIATION_COOLDOWN_DAYS,
  });
  assert.deepEqual(canNegotiateStaffSalary(st, 'ujang', 13), {
    allowed: false,
    daysLeft: STAFF_NEGOTIATION_COOLDOWN_DAYS - 3,
  });
  assert.deepEqual(canNegotiateStaffSalary(st, 'ujang', 10 + STAFF_NEGOTIATION_COOLDOWN_DAYS), {
    allowed: true,
    daysLeft: 0,
  });
  // Mbak Rini tetap bisa negosiasi meskipun Kang Ujang sedang cooldown
  assert.deepEqual(canNegotiateStaffSalary(st, 'rini', 10), { allowed: true, daysLeft: 0 });
});

test('mogok moral staf terpisah antara Kang Ujang dan Mbak Rini, sementara mogok global berlaku untuk keduanya', () => {
  const st = state();
  setStaffStrikeUntil(st, 'ujang', 15);
  assert.equal(isStaffOnStrike(st, 'ujang', 15), true);
  assert.equal(isStaffOnStrike(st, 'rini', 15), false);
  assert.equal(isStaffOnStrike(st, 'ujang', 16), false);

  // Global strike karena gaji tidak terbayar berlaku untuk kedua staf
  st.risk = { loanBalance: 0, loanSource: 'none', loanInterestRate: 0, staffStrikeUntilDay: 20 };
  assert.equal(isStaffOnStrike(st, 'ujang', 20), true);
  assert.equal(isStaffOnStrike(st, 'rini', 20), true);
  assert.equal(isStaffOnStrike(st, 'rini', 21), false);
});

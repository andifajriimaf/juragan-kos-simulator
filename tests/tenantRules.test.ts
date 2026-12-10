import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applySatisfactionChange, shouldWarnMoveOut, type MoveOutThreatInput } from '../src/game/tenant/tenantRules.ts';

function threat(overrides: Partial<MoveOutThreatInput> = {}): MoveOutThreatInput {
  return {
    testMode: false,
    tierId: 'normal',
    rivalActive: false,
    rivalWinning: true,
    rating: 4.0,
    rivalRating: 3.5,
    day: 10,
    satisfaction: 80,
    ...overrides,
  };
}

test('crisis tier threatens on day 3 mod 7 when satisfaction is low', () => {
  assert.equal(shouldWarnMoveOut(threat({ tierId: 'crisis', day: 10, satisfaction: 64 })), true);
  assert.equal(shouldWarnMoveOut(threat({ tierId: 'crisis', day: 11, satisfaction: 64 })), false);
  assert.equal(shouldWarnMoveOut(threat({ tierId: 'crisis', day: 10, satisfaction: 65 })), false);
});

test('losing to Kos Melati also threatens, but only while actually behind', () => {
  const base = { rivalActive: true, rivalWinning: false, rating: 3.0, rivalRating: 4.0, day: 10, satisfaction: 50 };
  assert.equal(shouldWarnMoveOut(threat(base)), true);
  assert.equal(shouldWarnMoveOut(threat({ ...base, rating: 4.2 })), false);
  assert.equal(shouldWarnMoveOut(threat({ ...base, rivalWinning: true })), false);
  assert.equal(shouldWarnMoveOut(threat({ ...base, rivalActive: false })), false);
});

test('no threat in test mode or on a healthy tier without rivalry', () => {
  assert.equal(shouldWarnMoveOut(threat({ tierId: 'crisis', satisfaction: 40, testMode: true })), false);
  assert.equal(shouldWarnMoveOut(threat({ tierId: 'sultan', satisfaction: 40 })), false);
});

test('missing satisfaction is treated as the default 74', () => {
  assert.equal(shouldWarnMoveOut(threat({ tierId: 'crisis', satisfaction: undefined })), false);
});

test('satisfaction changes clamp to 0..100 and report the applied delta', () => {
  assert.deepEqual(applySatisfactionChange(undefined, -10), { satisfaction: 64, applied: -10 });
  assert.deepEqual(applySatisfactionChange(98, 10), { satisfaction: 100, applied: 2 });
  assert.deepEqual(applySatisfactionChange(3, -10), { satisfaction: 0, applied: -3 });
  assert.deepEqual(applySatisfactionChange(50, 2.4), { satisfaction: 52, applied: 2 });
});

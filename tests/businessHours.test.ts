import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BU_DEWI_CLOSE_HOUR,
  BU_DEWI_OPEN_HOUR,
  isBuDewiOpenTime,
  isLaundryOpenTime,
  isWithinOpenHours,
} from '../src/game/economy/businessHours.ts';

test('jam buka normal: laundry 08.00–18.00', () => {
  assert.equal(isLaundryOpenTime(7.99), false);
  assert.equal(isLaundryOpenTime(8), true);
  assert.equal(isLaundryOpenTime(12.5), true);
  assert.equal(isLaundryOpenTime(17.99), true);
  assert.equal(isLaundryOpenTime(18), false);
  assert.equal(isLaundryOpenTime(23), false);
});

test('jam buka yang melewati tengah malam: Warung Bu Dewi 17.00–03.00', () => {
  assert.equal(isBuDewiOpenTime(16.9), false);
  assert.equal(isBuDewiOpenTime(BU_DEWI_OPEN_HOUR), true);
  assert.equal(isBuDewiOpenTime(23.5), true);
  assert.equal(isBuDewiOpenTime(0), true);
  assert.equal(isBuDewiOpenTime(BU_DEWI_CLOSE_HOUR - 0.01), true);
  assert.equal(isBuDewiOpenTime(BU_DEWI_CLOSE_HOUR), false);
  assert.equal(isBuDewiOpenTime(9), false);
});

test('jam di luar 0–24 dibungkus ke jam kos & jam buka sama dianggap selalu buka', () => {
  assert.equal(isWithinOpenHours(25, 1, 5), true);
  assert.equal(isWithinOpenHours(-1, 23, 2), true);
  assert.equal(isWithinOpenHours(3, 3, 3), true);
});

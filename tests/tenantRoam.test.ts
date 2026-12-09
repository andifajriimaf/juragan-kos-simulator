import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  chooseObstacleTurnSign,
  computeSideDetour,
  findFreeBenchSeat,
  getYardBenchSeats,
  isBenchSeatTaken,
} from '../src/world/tenantRoam.ts';

test('getYardBenchSeats returns 2 standard seats and 4 kolam mewah seats', () => {
  assert.equal(getYardBenchSeats(false).length, 2);
  assert.equal(getYardBenchSeats(true).length, 4);
});

test('findFreeBenchSeat skips seats already occupied by another tenant', () => {
  const seats = getYardBenchSeats(false);
  assert.deepEqual(findFreeBenchSeat(seats, []), seats[0]);
  assert.deepEqual(findFreeBenchSeat(seats, [seats[0]]), seats[1]);
  assert.equal(findFreeBenchSeat(seats, [seats[0], seats[1]]), undefined);
  assert.equal(isBenchSeatTaken(seats[0], [seats[0]]), true);
});

test('chooseObstacleTurnSign keeps locked turn direction to prevent left-right shuffling', () => {
  assert.equal(chooseObstacleTurnSign(0.05, -0.05, -0.2, 1), 1);
  assert.equal(chooseObstacleTurnSign(0.8, -0.8, 0.5, -1), -1);
  assert.equal(chooseObstacleTurnSign(0.7, -0.7, -0.5), 1);
  assert.equal(chooseObstacleTurnSign(0.02, -0.02, -0.3), -1);
});

test('computeSideDetour steps perpendicularly around obstacle within active yard bounds', () => {
  const rightDetour = computeSideDetour(0, 1, 0, -2, 1, 1.65, false);
  assert.ok(rightDetour.x > 1.5);
  const clampedDetour = computeSideDetour(5.8, 1, 0, -2, 1, 1.65, false);
  assert.equal(clampedDetour.x, 6.2);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findFreeBenchSeat, getYardBenchSeats, isBenchSeatTaken } from '../src/world/tenantRoam.ts';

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

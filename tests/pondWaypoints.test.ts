import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getKolamSafeWaypoints } from '../src/world/pondWaypoints.ts';

test('routes that do not cross the pond get no detour', () => {
  assert.deepEqual(getKolamSafeWaypoints(0, 4, 14, 4), []);
  assert.deepEqual(getKolamSafeWaypoints(0, 1, 3, 1), []);
});

test('crossing the pond from left to right uses the south corridor', () => {
  assert.deepEqual(getKolamSafeWaypoints(0, 1, 14, 1), [
    { x: 3.45, y: 0, z: 4.45 },
    { x: 11.45, y: 0, z: 4.45 },
  ]);
});

test('crossing the pond from right to left reverses the corridor waypoints', () => {
  assert.deepEqual(getKolamSafeWaypoints(14, 1, 0, 1), [
    { x: 11.45, y: 0, z: 4.45 },
    { x: 3.45, y: 0, z: 4.45 },
  ]);
});

test('partial pond crossings use a clamped midpoint waypoint', () => {
  assert.deepEqual(getKolamSafeWaypoints(0, 1, 8, 1), [
    { x: 4, y: 0, z: 4.45 },
  ]);
  assert.deepEqual(getKolamSafeWaypoints(12, 1, 8, 1), [
    { x: 10, y: 0, z: 4.45 },
  ]);
});

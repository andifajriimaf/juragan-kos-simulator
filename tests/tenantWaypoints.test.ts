import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  getExitRoomBaseWaypoints,
  getSkybridgeJunctionWaypoint,
  getStairwayDownWaypoints,
  getStairwayUpWaypoints,
  isInStairwayCorridor,
} from '../src/world/tenantWaypoints.ts';

const FLOOR2_Y = 3.28;

test('isInStairwayCorridor recognizes ground-level stair base approach so tenants never stall under stairs', () => {
  assert.equal(isInStairwayCorridor(-6.4, 0, 2.7, -6.82, 0, 2.05), true);
  assert.equal(isInStairwayCorridor(-6.82, 0.24, 1.5, -6.82, 3.24, -1.3), true);
  assert.equal(isInStairwayCorridor(0, 0, 3.0, -6.82, 0, 2.05), false);
  assert.equal(isInStairwayCorridor(-4.0, 0, 1.5, -4.0, 0.08, -1.95), false);
});

test('stairway up route preserves the ground approach and all stair elevations', () => {
  assert.deepEqual(getStairwayUpWaypoints(FLOOR2_Y), [
    { x: -6.82, y: 0, z: 2.05 },
    { x: -6.82, y: 0.24, z: 1.5 },
    { x: -6.82, y: 3.24, z: -1.3 },
    { x: -6.82, y: FLOOR2_Y, z: -2.22 },
  ]);
  assert.equal(getStairwayUpWaypoints(FLOOR2_Y, 0.02)[0].y, 0.02);
});

test('stairway down route reverses the shared staircase path', () => {
  assert.deepEqual(getStairwayDownWaypoints(FLOOR2_Y), [
    { x: -6.82, y: FLOOR2_Y, z: -2.22 },
    { x: -6.82, y: 3.24, z: -1.3 },
    { x: -6.82, y: 0.24, z: 1.5 },
    { x: -6.82, y: 0, z: 2.05 },
  ]);
});

test('Blok B skybridge connector stays at the shared second-floor junction', () => {
  assert.deepEqual(getSkybridgeJunctionWaypoint(FLOOR2_Y), { x: 7.25, y: FLOOR2_Y, z: -2.22 });
});



test('ground-floor room exit routes preserve the room and Block B approach points', () => {
  assert.deepEqual(getExitRoomBaseWaypoints({
    floor: 1, block: 'A', centerX: 2, floor2Y: FLOOR2_Y, useLift: false, destinationX: 0,
  }), [{ x: 2, y: 0.08, z: -1.95 }]);
  assert.deepEqual(getExitRoomBaseWaypoints({
    floor: 1, block: 'B', centerX: 9, floor2Y: FLOOR2_Y, useLift: false, destinationX: 12,
  }), [
    { x: 9, y: 0.08, z: -1.95 },
    { x: 11.8, y: 0, z: -0.35 },
  ]);
});

test('Kamar 101 routes along porch past Kamar 102 when Taman Mewah fountain is active', () => {
  assert.deepEqual(getExitRoomBaseWaypoints({
    floor: 1, block: 'A', centerX: -4.2, floor2Y: FLOOR2_Y, useLift: false, destinationX: 0, tamanPondVisible: true,
  }), [
    { x: -4.2, y: 0.08, z: -1.95 },
    { x: 0, y: 0.08, z: -1.95 },
    { x: 0, y: 0, z: -0.4 },
  ]);
  assert.deepEqual(getExitRoomBaseWaypoints({
    floor: 1, block: 'A', centerX: -4.2, floor2Y: FLOOR2_Y, useLift: false, destinationX: 0, tamanPondVisible: false,
  }), [
    { x: -4.2, y: 0.08, z: -1.95 },
  ]);
});

test('floor-2 lift exit route preserves elevator waypoints and destination-side choice', () => {
  const base = { floor: 2 as const, block: 'A' as const, centerX: 4, floor2Y: FLOOR2_Y, useLift: true };
  assert.deepEqual(getExitRoomBaseWaypoints({ ...base, destinationX: 7.25 }), [
    { x: 4, y: FLOOR2_Y, z: -2.22 },
    { x: 7.25, y: FLOOR2_Y, z: -2.22 },
    { x: 7.25, y: FLOOR2_Y, z: -3.95 },
    { x: 7.25, y: 0.16, z: -3.95 },
    { x: 7.25, y: 0, z: -2.25 },
    { x: 11.4, y: 0, z: 0.55 },
  ]);
  assert.equal(getExitRoomBaseWaypoints({ ...base, destinationX: 7.24 }).at(-1)?.x, 2.95);
});

test('floor-2 stair routes retain the Block B skybridge connector before stairs', () => {
  assert.deepEqual(getExitRoomBaseWaypoints({
    floor: 2, block: 'A', centerX: -2, floor2Y: FLOOR2_Y, useLift: false, destinationX: 0,
  }), [
    { x: -2, y: FLOOR2_Y, z: -2.22 },
    ...getStairwayDownWaypoints(FLOOR2_Y),
  ]);
  assert.deepEqual(getExitRoomBaseWaypoints({
    floor: 2, block: 'B', centerX: 8, floor2Y: FLOOR2_Y, useLift: false, destinationX: 12,
  }), [
    { x: 8, y: FLOOR2_Y, z: -2.22 },
    getSkybridgeJunctionWaypoint(FLOOR2_Y),
    ...getStairwayDownWaypoints(FLOOR2_Y),
  ]);
});

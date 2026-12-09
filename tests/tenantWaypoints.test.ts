import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  getSkybridgeJunctionWaypoint,
  getStairwayDownWaypoints,
  getStairwayUpWaypoints,
} from '../src/world/tenantWaypoints.ts';

const FLOOR2_Y = 3.28;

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

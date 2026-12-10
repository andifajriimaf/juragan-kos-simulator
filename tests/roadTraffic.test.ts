import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  getNearestRoadVehicleKind,
  getPassingVehicleSound,
  isVehicleNearRoadCrossing,
  type RoadTrafficVehicle,
} from '../src/world/roadTraffic.ts';

function vehicle(overrides: Partial<RoadTrafficVehicle> = {}): RoadTrafficVehicle {
  return {
    kind: 'car',
    group: { visible: true, position: { x: 0 } },
    laneZ: 10,
    dir: 1,
    currentSpeed: 4,
    ...overrides,
  };
}

test('nearest road vehicle ignores hidden and distant vehicles and maps bikes to motor', () => {
  assert.equal(getNearestRoadVehicleKind([
    vehicle({ kind: 'car', group: { visible: false, position: { x: 0 } } }),
    vehicle({ kind: 'mpv', group: { visible: true, position: { x: 10.5 } } }),
    vehicle({ kind: 'bike', group: { visible: true, position: { x: 3 } } }),
  ], 0, 10), 'motor');
  assert.equal(getNearestRoadVehicleKind([vehicle({ group: { visible: true, position: { x: 10.5 } } })], 0, 10), null);
});

test('passing vehicle sound considers only visible moving vehicles and keeps proximity floor', () => {
  assert.deepEqual(getPassingVehicleSound([
    vehicle({ kind: 'bike', group: { visible: false, position: { x: 0 } } }),
    vehicle({ kind: 'bike', currentSpeed: 1.19, group: { visible: true, position: { x: 0 } } }),
    vehicle({ kind: 'mpv', currentSpeed: 1.2, group: { visible: true, position: { x: 13 } } }),
  ], 0, 10), { kind: 'car', proximity: 0.25 });
  assert.equal(getPassingVehicleSound([vehicle({ currentSpeed: 1.19 })], 0, 10), null);
});

test('road crossing check respects road bounds, lane distance, and vehicle direction', () => {
  const eastbound = vehicle({ group: { visible: true, position: { x: 0 } } });
  assert.equal(isVehicleNearRoadCrossing([eastbound], 0, 10), true);
  assert.equal(isVehicleNearRoadCrossing([eastbound], 0, 7.74), false);
  assert.equal(isVehicleNearRoadCrossing([vehicle({ laneZ: 12.25 })], 0, 10), false);
  assert.equal(isVehicleNearRoadCrossing([eastbound], -3.4, 10), false);
  assert.equal(isVehicleNearRoadCrossing([eastbound], 6.2, 10), false);

  const westbound = vehicle({ dir: -1, group: { visible: true, position: { x: 0 } } });
  assert.equal(isVehicleNearRoadCrossing([westbound], -2, 10), true);
  assert.equal(isVehicleNearRoadCrossing([westbound], 2, 10), true);
});

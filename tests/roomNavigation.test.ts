import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  appendKolamSafeWaypoints,
  buildExitRoomWaypointsInRoom,
  isUnderRoofInBounds,
} from '../src/world/roomNavigation.ts';
import { OWNER_ROOM_ENTRY, OWNER_ROOM_EXTERIOR_SPAWN } from '../src/game/core/ownerRoom.ts';

const noB = { blockBActive: false };
const withB = { blockBActive: true, sideBusiness: 'laundry' };

test('Block A porch and rooms are always roofed', () => {
  assert.equal(isUnderRoofInBounds(0, 0, -5, noB), true);
  assert.equal(isUnderRoofInBounds(-7.8, 0, -1.1, noB), true);
  assert.equal(isUnderRoofInBounds(7.0, 0, -5, noB), false);
});

test('Block B is only roofed once the land is bought', () => {
  assert.equal(isUnderRoofInBounds(12, 0, -5, noB), false);
  assert.equal(isUnderRoofInBounds(12, 0, -5, withB), true);
  assert.equal(isUnderRoofInBounds(21.9, 0, -5, withB), false);
});

test('floor 2 corridor is roofed when high enough', () => {
  assert.equal(isUnderRoofInBounds(30, 2.2, -5, noB), true);
  assert.equal(isUnderRoofInBounds(30, 2.1, -5, noB), false);
  assert.equal(isUnderRoofInBounds(30, 2.2, 0, noB), false);
});

test('side business area needs both Block B and an active business', () => {
  assert.equal(isUnderRoofInBounds(19.5, 0, 2.5, withB), true);
  assert.equal(isUnderRoofInBounds(28.4, 0, 0.0, withB), false);
  assert.equal(isUnderRoofInBounds(28.4, 0, 0.0, { blockBActive: true, sideBusiness: 'laundry', laundryLuxury: true }), true);
  assert.equal(isUnderRoofInBounds(28.4, 0, 0.0, { blockBActive: true, sideBusiness: 'none' }), false);
  assert.equal(isUnderRoofInBounds(28.4, 0, 0.0, noB), false);
  assert.equal(isUnderRoofInBounds(19.5, 0, 2.5, { blockBActive: true, sideBusiness: 'warung' }), true);
});

test('Rumah Juragan interior is roofed, its exterior gate is not', () => {
  assert.equal(isUnderRoofInBounds(OWNER_ROOM_ENTRY.x, OWNER_ROOM_ENTRY.y, OWNER_ROOM_ENTRY.z, noB), true);
  assert.equal(isUnderRoofInBounds(OWNER_ROOM_EXTERIOR_SPAWN.x, OWNER_ROOM_EXTERIOR_SPAWN.y, OWNER_ROOM_EXTERIOR_SPAWN.z, noB), false);
});

test('pond waypoints are only appended when the pond is visible', () => {
  const crossing = [{ x: 0, y: 0, z: 0 }];
  const a = [...crossing];
  appendKolamSafeWaypoints(a, 0, 0, 8, 1, false);
  assert.equal(a.length, 1);

  const b = [...crossing];
  appendKolamSafeWaypoints(b, 0, 0, 8, 1, true);
  assert.ok(b.length > 1);
});

test('exit waypoints end exactly at the requested spot', () => {
  const wps = buildExitRoomWaypointsInRoom([3.5, -4.2, 0], {
    floor: 1,
    block: 'A',
    centerX: 1,
    floor2Y: 3.4,
    elevatorVisible: false,
    koiPondVisible: false,
    random: () => 0.5,
  });
  const last = wps[wps.length - 1];
  assert.equal(last.x, 3.5);
  assert.equal(last.z, -4.2);
  assert.ok(wps.length >= 1);
});

test('a floor 2 VIP exit can use the lift deterministically', () => {
  const base = {
    floor: 2 as const,
    block: 'B' as const,
    centerX: 2,
    floor2Y: 3.4,
    koiPondVisible: false,
  };
  const lift = buildExitRoomWaypointsInRoom([0, 0, 0], { ...base, elevatorVisible: true });
  const stairs = buildExitRoomWaypointsInRoom([0, 0, 0], { ...base, elevatorVisible: false });
  assert.notDeepEqual(lift, stairs);
});

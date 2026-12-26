import test from 'node:test';
import assert from 'node:assert/strict';
import { OWNER_ROOM_EXTERIOR_SPAWN, EXTERIOR_OWNER_DOOR_POS } from '../src/game/core/ownerRoom.ts';
import { NEAR_CURB_Z, FAR_CURB_Z, SIDEWALK_WIDTH, OJOL_LANE_Z, isKosSidewalk } from '../src/game/core/streetLayout.ts';
import { WALK_AREA, clampFrontSidewalkZ } from '../src/world/walkArea.ts';
import { isPlayerOnZebraCross, isVehicleNearRoadCrossing } from '../src/world/roadTraffic.ts';
import { ZONE_PORTAL_BOXES } from '../src/world/zonePortalWalkthrough.ts';

test('Trotoar 3,5 m dari pagar lama, aspal tetap 7 m, dan ojol di aspal', () => {
  assert.equal(SIDEWALK_WIDTH, 3.5);
  assert.ok(Math.abs(NEAR_CURB_Z - SIDEWALK_WIDTH - 6.075) < 1e-6);
  assert.equal(FAR_CURB_Z - NEAR_CURB_Z, 7);
  assert.ok(OJOL_LANE_Z > NEAR_CURB_Z && OJOL_LANE_Z < FAR_CURB_Z);
  assert.equal(clampFrontSidewalkZ(-15, 8.8), 8.8);
  for (const z of [6.2, 8.8, 9.4, 16.8, 19.7]) assert.ok(isKosSidewalk(z));
  for (const z of [10, 13, 16]) {
    assert.ok(!isKosSidewalk(z));
    assert.ok(isPlayerOnZebraCross(0, z));
  }
  const car = { kind: 'car', group: { visible: true, position: { x: 3 } }, laneZ: 11.325, dir: 1, currentSpeed: 5 } as const;
  assert.equal(isVehicleNearRoadCrossing([car], 4, 9.4), false);
  assert.equal(isVehicleNearRoadCrossing([car], 4, 11.3), true);
});

test('Pintu rumah juragan dan portal pasar terjangkau dari trotoar seberang', () => {
  assert.ok(isKosSidewalk(OWNER_ROOM_EXTERIOR_SPAWN.z));
  assert.ok(OWNER_ROOM_EXTERIOR_SPAWN.z <= WALK_AREA.maxZ);
  assert.ok(EXTERIOR_OWNER_DOOR_POS.z > WALK_AREA.maxZ && EXTERIOR_OWNER_DOOR_POS.z - WALK_AREA.maxZ < 0.5);
  const gate = ZONE_PORTAL_BOXES.find(p => p.id === 'kos_to_market')!;
  assert.ok(gate.minZ <= 6.35 && gate.maxZ >= WALK_AREA.maxZ && gate.minX <= WALK_AREA.maxX);
});

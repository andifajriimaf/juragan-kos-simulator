import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EXTERIOR_OWNER_DOOR_POS,
  OWNER_ROOM_ENTRY,
  OWNER_ROOM_EXTERIOR_SPAWN,
  OWNER_ROOM_ORIGIN_X,
  OWNER_ROOM_ORIGIN_Z,
  OWNER_ROOM_WALK_BOUNDS,
  isInsideOwnerRoomBounds,
} from '../src/game/core/ownerRoom.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { isInteractionSkipped, type InteractionProbe } from '../src/game/core/interactionRules.ts';
import { resolveInteractionLabel } from '../src/game/core/interactionLabels.ts';
import { interactionUnavailableReason } from '../src/game/core/interactionUnavailable.ts';

function probeAt(x: number, y: number, z: number): InteractionProbe {
  return {
    player: { x, y, z },
    isSitting: false,
    carryingPlant: false,
    ojolReadyForPickup: false,
  };
}

test('Rumah Juragan: batas interior, pintu teras, & titik masuk/keluar konsisten', () => {
  assert.equal(isInsideOwnerRoomBounds(OWNER_ROOM_ENTRY.x, OWNER_ROOM_ENTRY.z), true);
  assert.equal(isInsideOwnerRoomBounds(OWNER_ROOM_ORIGIN_X, OWNER_ROOM_ORIGIN_Z), true);
  // Di depan pintu teras & di halaman kos bukan area interior.
  assert.equal(isInsideOwnerRoomBounds(EXTERIOR_OWNER_DOOR_POS.x, EXTERIOR_OWNER_DOOR_POS.z), false);
  assert.equal(isInsideOwnerRoomBounds(0, 2.8), false);

  const b = OWNER_ROOM_WALK_BOUNDS;
  assert.ok(OWNER_ROOM_ENTRY.x > b.minX && OWNER_ROOM_ENTRY.x < b.maxX);
  assert.ok(OWNER_ROOM_ENTRY.z > b.minZ && OWNER_ROOM_ENTRY.z < b.maxZ);
  // Spawn luar berada tepat di depan pintu teras (masih di teras, bukan di dalam rumah).
  assert.equal(OWNER_ROOM_EXTERIOR_SPAWN.x, EXTERIOR_OWNER_DOOR_POS.x);
  assert.ok(OWNER_ROOM_EXTERIOR_SPAWN.z > EXTERIOR_OWNER_DOOR_POS.z);
  assert.equal(isInsideOwnerRoomBounds(OWNER_ROOM_EXTERIOR_SPAWN.x, OWNER_ROOM_EXTERIOR_SPAWN.z), false);
});

test('Rumah Juragan: label interaksi mengikuti konteks (pintu, kasur, meja)', () => {
  const st = createInitialState();
  assert.equal(resolveInteractionLabel({ id: 'owner_room_entry', kind: 'owner_room_entry', label: '' }, st), 'Masuk Rumah Juragan');
  assert.equal(resolveInteractionLabel({ id: 'owner_room_exit', kind: 'owner_room_exit', label: '' }, st), 'Keluar Rumah Juragan');
  assert.equal(resolveInteractionLabel({ id: 'owner_room_desk', kind: 'owner_room_desk', label: '' }, st), 'Baca Buku Catatan Juragan');

  st.timeOfDay = 22;
  assert.equal(resolveInteractionLabel({ id: 'bed', kind: 'owner_room_bed', label: '' }, st), 'Tidur di Kasur Rumah Juragan');
  st.timeOfDay = 10;
  assert.equal(resolveInteractionLabel({ id: 'bed', kind: 'owner_room_bed', label: '' }, st), 'Kasur Rumah Juragan');
});

test('Rumah Juragan: aturan skip & alasan terkunci memakai batas interior', () => {
  const st = createInitialState();
  const outside = probeAt(OWNER_ROOM_EXTERIOR_SPAWN.x, 0, OWNER_ROOM_EXTERIOR_SPAWN.z);
  const inside = probeAt(OWNER_ROOM_ENTRY.x, 0, OWNER_ROOM_ENTRY.z);

  const entry = { id: 'owner_door', kind: 'owner_room_entry' as const, label: '' };
  const exit = { id: 'owner_exit', kind: 'owner_room_exit' as const, label: '' };
  const bed = { id: 'owner_bed', kind: 'owner_room_bed' as const, label: '' };
  const desk = { id: 'owner_desk', kind: 'owner_room_desk' as const, label: '' };

  assert.equal(isInteractionSkipped(entry, st, outside), false);
  assert.equal(isInteractionSkipped(exit, st, outside), true);
  assert.equal(isInteractionSkipped(bed, st, outside), true);
  assert.equal(isInteractionSkipped(desk, st, outside), true);
  assert.equal(interactionUnavailableReason(exit, st, outside), 'Masuk ke Rumah Juragan dulu');

  assert.equal(isInteractionSkipped(entry, st, inside), true);
  assert.equal(isInteractionSkipped(exit, st, inside), false);
  assert.equal(isInteractionSkipped(bed, st, inside), false);
  assert.equal(isInteractionSkipped(desk, st, inside), false);
  assert.equal(interactionUnavailableReason(entry, st, inside), 'Sudah di dalam Rumah Juragan');
  assert.equal(interactionUnavailableReason(bed, st, inside), null);
});

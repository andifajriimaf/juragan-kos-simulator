import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EXTERIOR_OWNER_DOOR_POS,
  OWNER_HOME_HOUSE,
  OWNER_ROOM_ENTRY,
  OWNER_ROOM_EXTERIOR_SPAWN,
  OWNER_ROOM_ORIGIN_X,
  OWNER_ROOM_ORIGIN_Z,
  OWNER_ROOM_WALK_BOUNDS,
  isInsideOwnerRoomBounds,
} from '../src/game/core/ownerRoom.ts';
import { WALK_AREA } from '../src/world/walkArea.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { isInteractionSkipped, type InteractionProbe } from '../src/game/core/interactionRules.ts';
import { resolveInteractionLabel } from '../src/game/core/interactionLabels.ts';
import { interactionUnavailableReason } from '../src/game/core/interactionUnavailable.ts';

/** Tengah Warung Bu Dewi (lihat `warungTendaSync`: warung tenda di seberang jalan). */
const WARUNG_BU_DEWI_X = 4.7;

function probeAt(x: number, y: number, z: number): InteractionProbe {
  return {
    player: { x, y, z },
    isSitting: false,
    carryingPlant: false,
    ojolReadyForPickup: false,
  };
}

test('Rumah Juragan: batas interior, gerbang seberang jalan, & titik masuk/keluar konsisten', () => {
  assert.equal(isInsideOwnerRoomBounds(OWNER_ROOM_ENTRY.x, OWNER_ROOM_ENTRY.z), true);
  assert.equal(isInsideOwnerRoomBounds(OWNER_ROOM_ORIGIN_X, OWNER_ROOM_ORIGIN_Z), true);
  // Di depan gerbang rumah seberang & di halaman kos bukan area interior.
  assert.equal(isInsideOwnerRoomBounds(EXTERIOR_OWNER_DOOR_POS.x, EXTERIOR_OWNER_DOOR_POS.z), false);
  assert.equal(isInsideOwnerRoomBounds(0, 2.8), false);

  const b = OWNER_ROOM_WALK_BOUNDS;
  assert.ok(OWNER_ROOM_ENTRY.x > b.minX && OWNER_ROOM_ENTRY.x < b.maxX);
  assert.ok(OWNER_ROOM_ENTRY.z > b.minZ && OWNER_ROOM_ENTRY.z < b.maxZ);
  // Gerbang rumah ada di seberang jalan (bukan di halaman kos), di rumah samping warung.
  assert.ok(EXTERIOR_OWNER_DOOR_POS.z > WALK_AREA.roadZ + 8, 'gerbang Rumah Juragan di seberang jalan');
  assert.equal(EXTERIOR_OWNER_DOOR_POS.x, OWNER_HOME_HOUSE.centerX);
  assert.ok(Math.abs(EXTERIOR_OWNER_DOOR_POS.x - WARUNG_BU_DEWI_X) < 8, 'masih di samping Warung Bu Dewi');
  // Spawn keluar ada di trotoar seberang, menghadap jalan & kos (di depan gerbang).
  assert.equal(OWNER_ROOM_EXTERIOR_SPAWN.x, EXTERIOR_OWNER_DOOR_POS.x);
  assert.ok(OWNER_ROOM_EXTERIOR_SPAWN.z < EXTERIOR_OWNER_DOOR_POS.z);
  assert.ok(OWNER_ROOM_EXTERIOR_SPAWN.z > WALK_AREA.roadZ);
  assert.equal(isInsideOwnerRoomBounds(OWNER_ROOM_EXTERIOR_SPAWN.x, OWNER_ROOM_EXTERIOR_SPAWN.z), false);
});

test('Rumah Juragan: label interaksi ringkas (pintu, kasur, meja)', () => {
  const st = createInitialState();
  assert.equal(resolveInteractionLabel({ id: 'owner_room_entry', kind: 'owner_room_entry', label: '' }, st), 'Masuk Rumah');
  assert.equal(resolveInteractionLabel({ id: 'owner_room_exit', kind: 'owner_room_exit', label: '' }, st), 'Keluar Rumah');
  assert.equal(resolveInteractionLabel({ id: 'owner_room_desk', kind: 'owner_room_desk', label: '' }, st), 'Baca Buku Catatan Juragan');
  assert.equal(resolveInteractionLabel({ id: 'owner_room_switch', kind: 'owner_room_switch', label: '' }, st), 'Saklar Lampu Rumah');

  // Tombol kasur selalu ringkas "Tidur" (malam maupun siang).
  st.timeOfDay = 22;
  assert.equal(resolveInteractionLabel({ id: 'bed', kind: 'owner_room_bed', label: '' }, st), 'Tidur');
  st.timeOfDay = 10;
  assert.equal(resolveInteractionLabel({ id: 'bed', kind: 'owner_room_bed', label: '' }, st), 'Tidur');
});

test('Rumah Juragan: aturan skip & alasan terkunci memakai batas interior', () => {
  const st = createInitialState();
  const outside = probeAt(OWNER_ROOM_EXTERIOR_SPAWN.x, 0, OWNER_ROOM_EXTERIOR_SPAWN.z);
  const inside = probeAt(OWNER_ROOM_ENTRY.x, 0, OWNER_ROOM_ENTRY.z);

  const entry = { id: 'owner_door', kind: 'owner_room_entry' as const, label: '' };
  const exit = { id: 'owner_exit', kind: 'owner_room_exit' as const, label: '' };
  const bed = { id: 'owner_bed', kind: 'owner_room_bed' as const, label: '' };
  const desk = { id: 'owner_desk', kind: 'owner_room_desk' as const, label: '' };
  const switchBtn = { id: 'owner_switch', kind: 'owner_room_switch' as const, label: '' };

  assert.equal(isInteractionSkipped(entry, st, outside), false);
  assert.equal(isInteractionSkipped(exit, st, outside), true);
  assert.equal(isInteractionSkipped(bed, st, outside), true);
  assert.equal(isInteractionSkipped(desk, st, outside), true);
  assert.equal(isInteractionSkipped(switchBtn, st, outside), true);
  assert.equal(interactionUnavailableReason(exit, st, outside), 'Masuk ke Rumah Juragan dulu');

  assert.equal(isInteractionSkipped(entry, st, inside), true);
  assert.equal(isInteractionSkipped(exit, st, inside), false);
  assert.equal(isInteractionSkipped(bed, st, inside), false);
  assert.equal(isInteractionSkipped(desk, st, inside), false);
  assert.equal(isInteractionSkipped(switchBtn, st, inside), false);
  assert.equal(interactionUnavailableReason(entry, st, inside), 'Sudah di dalam Rumah Juragan');
  assert.equal(interactionUnavailableReason(bed, st, inside), null);
  assert.equal(interactionUnavailableReason(switchBtn, st, inside), null);
});

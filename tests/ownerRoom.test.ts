import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OWNER_ROOM_ENTRY,
  createDefaultOwnerRoomState,
  isInsideOwnerRoomBounds,
  normalizeOwnerRoomState,
} from '../src/game/core/ownerRoom.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { isInteractionSkipped, type InteractionProbe } from '../src/game/core/interactionRules.ts';
import { resolveInteractionLabel } from '../src/game/core/interactionLabels.ts';

test('owner room defaults match basic starter furniture', () => {
  const st = createInitialState();
  assert.deepEqual(st.ownerRoom, createDefaultOwnerRoomState());
  assert.equal(st.ownerRoom?.equippedItems.bed, 'basic_bed');
  assert.equal(st.ownerRoom?.equippedItems.desk, 'basic_desk');
  assert.equal(st.ownerRoom?.equippedItems.cooling, 'basic_fan');
  assert.equal(st.ownerRoom?.equippedItems.wardrobe, null);
});

test('owner room normalization tolerates legacy partial saves', () => {
  const normalized = normalizeOwnerRoomState({
    ownedFurnitureIds: ['basic_bed', 42, 'extra_rug'],
    equippedItems: { bed: null, rug: 'extra_rug' },
  });
  assert.deepEqual(normalized.ownedFurnitureIds, ['basic_bed', 'basic_desk', 'basic_fan', 'extra_rug']);
  assert.deepEqual(normalized.equippedItems, {
    bed: null,
    desk: 'basic_desk',
    wardrobe: null,
    rug: 'extra_rug',
    cooling: 'basic_fan',
  });
  assert.deepEqual(normalizeOwnerRoomState(null), createDefaultOwnerRoomState());
});

test('owner room interactions use bounds, labels, and skip rules', () => {
  const st = createInitialState();
  const inside = { x: OWNER_ROOM_ENTRY.x, y: 0, z: 0 };
  const outside = { x: -5.52, y: 0, z: -2.35 };
  assert.equal(isInsideOwnerRoomBounds(inside.x, inside.z), true);
  assert.equal(isInsideOwnerRoomBounds(outside.x, outside.z), false);

  const probe: InteractionProbe = {
    player: outside,
    isSitting: false,
    carryingPlant: false,
    ojolReadyForPickup: false,
  };
  assert.equal(isInteractionSkipped({ id: 'door', kind: 'owner_room_entry', label: '' }, st, probe), false);
  assert.equal(isInteractionSkipped({ id: 'exit', kind: 'owner_room_exit', label: '' }, st, probe), true);
  assert.equal(resolveInteractionLabel({ id: 'bed', kind: 'owner_room_bed', label: '' }, st), 'Tidur (Lanjut ke Pagi)');

  probe.player = inside;
  assert.equal(isInteractionSkipped({ id: 'door', kind: 'owner_room_entry', label: '' }, st, probe), true);
  assert.equal(isInteractionSkipped({ id: 'exit', kind: 'owner_room_exit', label: '' }, st, probe), false);
  assert.equal(isInteractionSkipped({ id: 'bed', kind: 'owner_room_bed', label: '' }, st, probe), false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { accessError, placementError, readLayout, type Item } from '../src/game/core/ownerDecor.ts';
import { snapToRoom } from '../src/game/core/ownerDecorTrade.ts';
import { ownerRoomSize } from '../src/game/core/ownerRoom.ts';
import { wallSlots } from '../src/game/core/ownerMounts.ts';
import { PARTITIONS, PARTITION_LIMIT, nextPartitionId } from '../src/game/core/ownerPartitions.ts';
import { createInitialState, migrateSave } from '../src/game/save/saveState.ts';

const panel: Item = { id: 'partition-wall-1', x: 0, z: -4, turn: 0, solid: true, ...PARTITIONS.wall };

test('Rumah makin dalam, posisi pintu tetap dan tembok belakang bisa dihias', () => {
  for (const tier of [1, 2, 3, 4]) {
    const size = ownerRoomSize(tier);
    assert.ok(Math.abs(size.centerZ + size.depth / 2 - 2.7) < 1e-6);
    assert.ok(Math.abs(size.depth - [5.4, 8.3, 11.2, 14.1][tier - 1]) < 1e-6);
    for (const slot of wallSlots(tier)) if (slot.roomWall === 'back') assert.equal(slot.z, size.back + .16);
    const pose = snapToRoom(panel, tier, 0, -50);
    assert.equal(placementError({ ...panel, ...pose }, [], tier), '');
    if (tier > 1) assert.match(placementError({ ...panel, ...pose }, [], tier - 1), /luar/);
  }
  assert.ok(Math.abs(ownerRoomSize(4).width - ownerRoomSize(4).depth) < 1e-6);
});

test('Partisi saling menyambung lurus dan bersiku, menghindari pintu dan perabot', () => {
  const next: Item = { ...panel, id: 'partition-wall-2' };
  assert.deepEqual(snapToRoom(next, 3, 2.15, -4.08, [panel]), { x: 2, z: -4, turn: 0 });
  const rotated = { ...next, turn: 1 };
  const corner = snapToRoom(rotated, 3, 0.88, -5.2, [panel]);
  assert.deepEqual(corner, { x: .9, z: -5.1, turn: 1 });
  assert.equal(placementError({ ...rotated, ...corner }, [panel], 3), '');
  assert.match(placementError(next, [panel], 3), /Tembok/);
  assert.match(placementError({ ...next, z: 1.3 }, [], 3), /pintu/);
  assert.match(placementError({ ...next, x: -3.3, z: 2, turn: 1 }, [], 3), /luar/);
  assert.match(placementError({ ...next, z: -1 }, [{ id: 'desk', x: 0, z: -1, turn: 0, width: 1.16, depth: 0.6, solid: true }], 3), /Meja/);
});

test('Sekat boleh membagi ruangan selama jalur ke belakang masih ada', () => {
  const row = Array.from({ length: 4 }, (_, i): Item => ({
    ...panel, id: `partition-wall-${i + 1}`, x: -2.5 + 2 * i, z: -2.7,
  }));
  row.push({ ...panel, id: 'partition-short-1', ...PARTITIONS.short, x: 5, z: -2.7 });
  assert.ok(row.every(p => !placementError(p, row, 2)));
  assert.match(accessError(row, 2), /belakang/);
  assert.equal(accessError(row.slice(1), 2), '');
  row[1] = { ...row[1], id: 'partition-window-1', ...PARTITIONS.window };
  assert.match(accessError(row, 2), /belakang/);
  row[1] = { ...row[1], id: 'partition-door-1', ...PARTITIONS.door };
  assert.equal(accessError(row, 2), '', 'bukaan pintu cukup untuk karakter');
});

test('Save lama dan partisi di belakang tersimpan tanpa mengurangi stok furnitur', () => {
  const state = createInitialState();
  state.ownerHouse = { house: 4, bed: 1, desk: 1, storage: 1, lounge: 1 };
  const bed = { x: -2.15, z: -1.35, turn: 0 };
  const part = { x: 3, z: -10, turn: 1 };
  state.ownerDecor = { bed, 'partition-slats-1': part };
  const restored = migrateSave(JSON.stringify(state));
  assert.deepEqual(restored?.ownerDecor, state.ownerDecor);
  assert.equal(restored?.ownerFurniture?.items.length, 0);
  assert.deepEqual(readLayout({ bed, 'partition-hack-1': part, 'partition-wall-99': part,
    'partition-low-2': { ...part, z: -12 }, 'partition-low-0': part }), { bed });
  const full = Array.from({ length: PARTITION_LIMIT }, (_, i) => ({ id: 'partition-low-' + (i + 1) }));
  assert.equal(nextPartitionId('wall', full), undefined);
  assert.equal(nextPartitionId('low', full.slice(1)), 'partition-low-1');
});

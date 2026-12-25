import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolvePlayerCollisions } from '../src/controls/collision.ts';
import { clampToUpperFloor, targetGroundY } from '../src/controls/floorGuards.ts';
import { isInsideLaundryArea } from '../src/controls/camera.ts';
import type { GameState } from '../src/types.ts';
import type { AABB } from '../src/world/KosWorld.ts';

const state = (upgrades: Record<string, boolean> = {}, extra: Partial<GameState> = {}) =>
  ({ upgrades, rooms: [], ...extra }) as unknown as GameState;

test('player circle is pushed out of a box collider', () => {
  const pos = { x: 0.1, y: 0, z: 0 };
  const box: AABB = { minX: 0.2, maxX: 1, minZ: -1, maxZ: 1 };
  assert.equal(resolvePlayerCollisions(pos, 0.3, [box], state()), true);
  assert.ok(pos.x <= 0.2 - 0.25 + 1e-9);
});

test('collider gated behind an unbought upgrade is ignored', () => {
  const pos = { x: 0.5, y: 0, z: 0 };
  const box: AABB = { minX: 0, maxX: 1, minZ: -1, maxZ: 1, requireBlockB: true };
  assert.equal(resolvePlayerCollisions(pos, 0.3, [box], state()), false);
  assert.deepEqual(pos, { x: 0.5, y: 0, z: 0 });
});

test('pot collider under the stairs disappears once Lantai 2 exists', () => {
  const box: AABB = { minX: 0, maxX: 1, minZ: -1, maxZ: 1, requireNoLantai2: true };
  const before = { x: 0.5, y: 0, z: 0 };
  assert.equal(resolvePlayerCollisions(before, 0.3, [box], state()), true);
  const after = { x: 0.5, y: 0, z: 0 };
  assert.equal(resolvePlayerCollisions(after, 0.3, [box], state({ lantai_2: true })), false);
  assert.deepEqual(after, { x: 0.5, y: 0, z: 0 });
});

test('open room door does not block the player', () => {
  const pos = { x: 0.5, y: 0, z: 0 };
  const box: AABB = { minX: 0, maxX: 1, minZ: -1, maxZ: 1, doorRoomIndex: 0 };
  const s = state({}, { rooms: [{ doorOpen: true }] } as unknown as Partial<GameState>);
  assert.equal(resolvePlayerCollisions(pos, 0.3, [box], s), false);
});

test('upper floor walk area stops at the Blok A edge without the Blok B 2nd floor', () => {
  const pos = { x: 12, y: 3.32, z: -2 };
  clampToUpperFloor(pos, state());
  assert.equal(pos.x, 5.82);
});

test('ground height follows the sidewalk and the stairs', () => {
  assert.equal(targetGroundY({ x: 0, y: 0, z: 6.5 }, false, state()), 0.13);
  assert.equal(targetGroundY({ x: 0, y: 0, z: 3 }, false, state()), 0);
  const midStair = targetGroundY({ x: -6.8, y: 0, z: 0.15 }, false, state({ lantai_2: true }));
  assert.ok(midStair > 1.5 && midStair < 1.8);
  assert.equal(targetGroundY({ x: 0, y: 0.7, z: 3 }, true, state()), 0.7);
});

test('laundry interior uses front kiosk before laundry_mewah and adjacent lot after laundry_mewah', () => {
  const insideBasic = { x: 19.2, y: 0, z: 2.5 };
  const insideLux = { x: 28.4, y: 0, z: 0.5 };
  assert.equal(isInsideLaundryArea(insideBasic, state({ lahan_baru: true }, { sideBusiness: 'laundry' } as Partial<GameState>)), true);
  assert.equal(isInsideLaundryArea(insideLux, state({ lahan_baru: true }, { sideBusiness: 'laundry' } as Partial<GameState>)), false);
  assert.equal(isInsideLaundryArea(insideLux, state({ lahan_baru: true, laundry_mewah: true }, { sideBusiness: 'laundry' } as Partial<GameState>)), true);
  assert.equal(isInsideLaundryArea(insideBasic, state({ lahan_baru: true, laundry_mewah: true }, { sideBusiness: 'laundry' } as Partial<GameState>)), false);
  assert.equal(isInsideLaundryArea(insideLux, state({ lahan_baru: true })), false);
});

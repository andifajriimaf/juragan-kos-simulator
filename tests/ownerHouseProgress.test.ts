import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, migrateSave } from '../src/game/save/saveState.ts';
import { normalizeOwnerHouse, quoteOwnerHouseUpgrade, buyOwnerHouseUpgrade, OWNER_HOUSE_KEYS, sameOwnerHouse } from '../src/game/core/ownerHouseProgress.ts';
import { getOwnerRoomWalkBounds, isInsideOwnerRoomBounds, OWNER_ROOM_ENTRY, OWNER_ROOM_WAKE_SPOT, OWNER_ROOM_ANNEX_WIDTH } from '../src/game/core/ownerRoom.ts';
import { isInteractionSkipped } from '../src/game/core/interactionRules.ts';
import { interactionUnavailableReason } from '../src/game/core/interactionUnavailable.ts';
import { isUnderRoofInBounds } from '../src/world/roomNavigation.ts';
import { renderOwnerHouseModal } from '../src/ui/modals/ownerHouseModal.ts';
import { computeDesiredCamera } from '../src/controls/camera.ts';
import { Vector3 } from 'three';

test('Rumah baru & save lama tetap sederhana, field impor rusak dinormalisasi', () => {
  const base = createInitialState();
  assert.deepEqual(base.ownerHouse, { house: 1, bed: 1, desk: 1, storage: 1, lounge: 1 });
  delete base.ownerHouse;
  assert.deepEqual(migrateSave(JSON.stringify(base))?.ownerHouse, normalizeOwnerHouse(null));
  assert.deepEqual(normalizeOwnerHouse({ house: 1, bed: 99, desk: '4', storage: 3, lounge: 4 }),
    { house: 1, bed: 1, desk: 1, storage: 3, lounge: 1 });
  assert.equal(sameOwnerHouse(normalizeOwnerHouse(undefined), normalizeOwnerHouse(null)), true);
});

test('Renovasi bertingkat, biaya tepat, penawaran lama & saldo kurang tidak mengubah state', () => {
  const state = createInitialState();
  const roomsBefore = JSON.stringify(state.rooms);
  const inventoryBefore = JSON.stringify(state.inventory);
  state.money = 100_000_000;
  assert.equal(buyOwnerHouseUpgrade(state, 'lounge', 2).ok, false);
  assert.equal(buyOwnerHouseUpgrade(state, 'house', 4).ok, false);
  for (const key of OWNER_HOUSE_KEYS) {
    for (const tier of [2, 3, 4] as const) {
      const price = quoteOwnerHouseUpgrade(normalizeOwnerHouse(state.ownerHouse), key);
      assert.ok(price.ok);
      if (!price.ok) throw Error('Quote unavailable');
      const before = state.money;
      assert.equal(buyOwnerHouseUpgrade(state, key, tier).ok, true);
      assert.equal(state.money, before - price.price);
      assert.equal(state.ownerHouse?.[key], tier);
      const saved = state.money;
      assert.equal(buyOwnerHouseUpgrade(state, key, tier).ok, false);
      assert.equal(state.money, saved);
    }
    assert.equal(quoteOwnerHouseUpgrade(normalizeOwnerHouse(state.ownerHouse), key).ok, false);
  }
  assert.equal(JSON.stringify(state.rooms), roomsBefore);
  assert.equal(JSON.stringify(state.inventory), inventoryBefore);
  assert.deepEqual(migrateSave(JSON.stringify(state))?.ownerHouse, state.ownerHouse);
  const broke = createInitialState();
  broke.money = 0;
  assert.equal(buyOwnerHouseUpgrade(broke, 'bed', 2).ok, false);
  assert.equal(broke.money, 0);
  assert.equal(broke.ownerHouse?.bed, 1);
});

test('Perluasan rumah menambah area jalan, tidak mengubah pintu/spawn & aturan interaksi', () => {
  const original = getOwnerRoomWalkBounds();
  const state = createInitialState();
  for (const tier of [1, 2, 3, 4] as const) {
    const b = getOwnerRoomWalkBounds(tier);
    assert.equal(b.minX, original.minX);
    assert.equal(b.minZ, original.minZ - 2.9 * (tier - 1));
    assert.equal(b.maxZ, original.maxZ);
    assert.equal(b.maxX, original.maxX + OWNER_ROOM_ANNEX_WIDTH * (tier - 1));
    assert.ok(isInsideOwnerRoomBounds(OWNER_ROOM_ENTRY.x, OWNER_ROOM_ENTRY.z, tier));
    assert.ok(isInsideOwnerRoomBounds(OWNER_ROOM_WAKE_SPOT.x, OWNER_ROOM_WAKE_SPOT.z, tier));
    assert.equal(getOwnerRoomWalkBounds(tier), b, 'bounds cached');
  }
  const expanded = getOwnerRoomWalkBounds(4);
  const player = { x: expanded.maxX - 0.2, y: 0, z: OWNER_ROOM_ENTRY.z };
  const probe = { player, isSitting: false, carryingPlant: false, ojolReadyForPickup: false };
  const exit = { id: 'owner_room_exit_door', kind: 'owner_room_exit' as const, label: '' };
  assert.equal(isInteractionSkipped(exit, state, probe), true);
  state.ownerHouse = { ...normalizeOwnerHouse(state.ownerHouse), house: 4 };
  assert.equal(isInteractionSkipped(exit, state, probe), false);
  assert.equal(interactionUnavailableReason(exit, state, probe), null);
  assert.equal(isUnderRoofInBounds(player.x, 0, player.z, { blockBActive: false, ownerHouseTier: 4 }), true);
});

test('Kamera third-person tidak terpotong di tepi ruang baru', () => {
  const b = getOwnerRoomWalkBounds(4);
  const out = { pos: new Vector3(), look: new Vector3() };
  computeDesiredCamera({
    playerPos: new Vector3(b.maxX - 0.1, 0, OWNER_ROOM_ENTRY.z),
    cameraMode: 'third_person', isoZoom: 1, isoYaw: 0, isoPitch: 0.7,
    yaw: Math.PI / 2, pitch: 0, laundryCamView: 'free', customWalkBounds: b,
  }, false, out);
  assert.ok(out.pos.x > 36);
  computeDesiredCamera({
    playerPos: new Vector3(b.minX, 0, b.minZ),
    cameraMode: 'third_person', isoZoom: 1, isoYaw: 0, isoPitch: 0.7,
    yaw: Math.PI, pitch: 0, laundryCamView: 'free', customWalkBounds: b,
  }, false, out);
  assert.ok(out.pos.z < b.minZ);
});

test('Menu renovasi menampilkan harga, status terkunci dan level maksimal', () => {
  const state = createInitialState();
  let html = renderOwnerHouseModal(state);
  assert.match(html, /Renovasi pribadi/);
  assert.match(html, /Buka ruang santai dulu/);
  assert.match(html, /owner-house-upgrade-bed/);
  state.ownerHouse = { house: 4, bed: 4, desk: 4, storage: 4, lounge: 4 };
  html = renderOwnerHouseModal(state);
  assert.equal(html.includes('owner-house-upgrade-'), false);
  assert.match(html, /Sudah level maksimal/);
  assert.match(html, /14,1 × 14,1 m/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, createRoom, migrateSave } from '../src/game/save/saveState.ts';
import { generateProspectiveTenant, GLOBAL_UPGRADES } from '../src/data/data.ts';
import { repairRoomFurnitureAction, fixRoomLampAction, type RoomsActionHost } from '../src/ui/modals/roomsModal.ts';
import { performBulkRoomMaintenance, computeBulkRoomMaintenanceSummary } from '../src/game/economy/roomRent.ts';
import { performAdjacentLotInteraction, type LotAndBannerHost } from '../src/ui/interactions/lotAndBanner.ts';
import type { GameState, RoomState } from '../src/types.ts';
import { updateFurnitureColliderBounds } from '../src/world/furnitureColliderLayout.ts';
import { createEmptyFurniture } from '../src/game/core/furniture.ts';
import { resolvePlayerCollisions } from '../src/controls/collision.ts';
import { performLampInteraction, type RoomFacilitiesHost } from '../src/ui/interactions/roomFacilities.ts';

function roomsHost(st: GameState) {
  let saves = 0;
  const host: RoomsActionHost = {
    currentState: () => st, toast: () => {}, ensureRisk: () => st.risk ?? { loanBalance: 0 },
    adjustTenantSatisfaction: () => {}, clampRating: () => {}, syncAndSave: () => { saves++; },
  };
  return { host, saves: () => saves };
}

function lampComplaint(room: RoomState) {
  room.tenant = generateProspectiveTenant(false);
  room.tenant.complaint = { id: 'lamp-test', kind: 'mati_lampu', message: 'Lampu putus', rewardMoney: 0, resolved: false };
}

test('service confirmation cannot charge twice for the same restored furniture', () => {
  const st = createInitialState();
  st.money = 1_000_000;
  st.rooms[0].furniture.kasur = true;
  st.rooms[0].furnitureCondition = { kasur: 20 };
  const { host, saves } = roomsHost(st);
  repairRoomFurnitureAction(host, 0, 'kasur');
  const money = st.money;
  assert.equal(st.rooms[0].furnitureCondition.kasur, 100);
  repairRoomFurnitureAction(host, 0, 'kasur');
  assert.equal(st.money, money);
  assert.equal(saves(), 1);
});

test('phone lamp repair resolves complaint and restores lamp even if saved broken flag is absent', () => {
  const st = createInitialState();
  st.money = 1_000_000;
  const room = st.rooms[0];
  lampComplaint(room);
  room.lampBroken = false;
  room.lampOn = false;
  const { host, saves } = roomsHost(st);
  fixRoomLampAction(host, 0);
  assert.equal(room.tenant?.complaint?.resolved, true);
  assert.equal(room.lampOn, true);
  assert.equal(st.money, 975_000);
  fixRoomLampAction(host, 0);
  assert.equal(st.money, 975_000);
  assert.equal(saves(), 1);
});

test('bulk repair fixes both flag and complaint, then stays fixed through save/load', () => {
  const st = createInitialState();
  st.money = 1_000_000;
  for (const r of st.rooms) r.lampBroken = false;
  lampComplaint(st.rooms[0]);
  st.rooms[0].lampBroken = true;
  lampComplaint(st.rooms[1]);
  st.rooms[1].lampOn = false;
  assert.equal(computeBulkRoomMaintenanceSummary(st).brokenLampCount, 2);
  const res = performBulkRoomMaintenance(st);
  assert.equal(res.fixedLamps, 2);
  assert.equal(st.money, 950_000);
  const restored = migrateSave(JSON.stringify(st));
  assert.ok(restored);
  for (const room of restored.rooms.slice(0, 2)) {
    assert.equal(room.lampBroken, false);
    assert.equal(room.tenant?.complaint?.resolved, true);
  }
  assert.equal(computeBulkRoomMaintenanceSummary(restored).brokenLampCount, 0);
  assert.equal(performBulkRoomMaintenance(restored).ok, false);
});

test('adjacent lot confirmation rechecks eligibility and rejects duplicate purchases', () => {
  const st = createInitialState();
  st.money = 100_000_000;
  st.upgrades.lantai_2 = true;
  for (const id of [201, 202, 203]) {
    const r = createRoom(id, 2, 'A', true);
    r.furniture.kipas = r.furniture.meja = r.furniture.lemari = r.furniture.kloset = true;
    r.tenant = generateProspectiveTenant(false);
    st.rooms.push(r);
  }
  const before = st.money;
  let confirm: (() => void) | undefined;
  let saves = 0;
  const host: LotAndBannerHost = {
    currentState: () => st,
    openBlockingDialogue: cfg => { confirm = cfg.choices.find(c => c.tone === 'primary')?.onSelect; },
    closeDialogueAndResume: () => {}, resumeAfterDialogue: () => {}, toast: () => {},
    clampRating: () => {}, logBankTx: () => {}, ensureRoomsAligned: () => {},
    syncAndSave: () => { saves++; }, triggerExpansionConstruction: () => {}, openPhone: () => {},
    playPlayerGesture: () => {}, spawnPlayerFeedback: () => {}, scheduleFirstProspectiveAfterLamp: () => {},
  };
  performAdjacentLotInteraction(host);
  assert.ok(confirm);
  const original = st.rooms[3].tenant;
  st.rooms[3].tenant = null;
  confirm();
  assert.equal(st.money, before);
  assert.equal(st.upgrades.lahan_baru, false);
  assert.equal(saves, 0);
  st.rooms[3].tenant = original;
  performAdjacentLotInteraction(host);
  assert.ok(confirm);
  confirm();
  const price = GLOBAL_UPGRADES.find(u => u.id === 'lahan_baru')?.price;
  assert.ok(price);
  assert.equal(st.money, before - price);
  assert.equal(st.rooms.filter(r => r.block === 'B').length, 3);
  confirm();
  assert.equal(st.money, before - price);
  assert.equal(saves, 1);
  const loaded = migrateSave(JSON.stringify(st));
  assert.ok(loaded);
  assert.equal(loaded.upgrades.lahan_baru, true);
  assert.deepEqual(loaded.rooms.filter(r => r.block === 'B').map(r => r.id), [301, 302, 303]);
  assert.equal(loaded.money, before - price);
});

// The exact original collider code chose the first saved position and rounded
// yaw to 90°; these cases represent an upgraded bed and the editor's 15° step.

test('shared collider tracks visible premium furniture and resets after layout removal', () => {
  const st = createInitialState();
  const room = st.rooms[0];
  room.furniture.kasur = room.furniture.kasur_mewah = true;
  const base = { minX: -1, maxX: 1, minZ: -2, maxZ: 2 };
  const bounds = { ...base, furnitureRoomIndex: 0, furnitureTypes: ['kasur', 'kasur_mewah'] as const };
  const placements = { kasur: { dx: -2, dz: 0, ry: 0 }, kasur_mewah: { dx: 2, dz: 0, ry: 0 } };
  updateFurnitureColliderBounds(bounds, base, bounds.furnitureTypes, room.furniture, placements, {});
  assert.deepEqual([bounds.minX, bounds.maxX], [1, 3]);
  const collider = { ...bounds, furnitureTypes: [...bounds.furnitureTypes] };
  const hiddenPosition = { x: -2, y: 0, z: 0 };
  const visiblePosition = { x: 2, y: 0, z: 0 };
  assert.equal(resolvePlayerCollisions(hiddenPosition, 0.25, [collider], st), false);
  assert.equal(resolvePlayerCollisions(visiblePosition, 0.25, [collider], st), true);
  updateFurnitureColliderBounds(bounds, base, bounds.furnitureTypes, room.furniture, { kasur: placements.kasur }, {});
  assert.deepEqual([bounds.minX, bounds.maxX], [-1, 1]);
});

test('15 degree furniture rotation expands the collision envelope without accumulating drift', () => {
  const base = { minX: -1, maxX: 1, minZ: -2, maxZ: 2 };
  const bounds = { ...base };
  const installed = createEmptyFurniture(true);
  const placements = { kasur: { dx: 0, dz: 0, ry: Math.PI / 12 } };
  updateFurnitureColliderBounds(bounds, base, ['kasur'], installed, placements, {});
  const expectedX = Math.cos(Math.PI / 12) + 2 * Math.sin(Math.PI / 12);
  assert.ok(Math.abs(bounds.maxX - expectedX) < 1e-10);
  const once = { ...bounds };
  for (let i = 0; i < 100; i++) updateFurnitureColliderBounds(bounds, base, ['kasur'], installed, placements, {});
  assert.deepEqual(bounds, once);
});

test('collider rotates around the furniture origin rather than its bounding-box center', () => {
  const base = { minX: 0, maxX: 2, minZ: -1, maxZ: 1 };
  const bounds = { ...base };
  updateFurnitureColliderBounds(bounds, base, ['kasur'], createEmptyFurniture(true), { kasur: { dx: 2, dz: 1, ry: Math.PI / 2 } }, { kasur: { x: 0, z: 0 } });
  assert.ok(Math.abs((bounds.minX + bounds.maxX) / 2 - 2) < 1e-10);
  assert.ok(Math.abs((bounds.minZ + bounds.maxZ) / 2) < 1e-10);
});


function lampRepairHost(st: GameState) {
  let select: (() => void) | undefined;
  let done: ((perfect?: boolean) => void) | undefined;
  let saves = 0;
  const host: RoomFacilitiesHost = {
    currentState: () => st, toast: () => {}, clampRating: () => {}, logBankTx: () => {},
    syncAndSave: () => { saves++; }, closeModal: () => {}, requestTenantRoomPermission: () => {},
    openRpgDialogue: cfg => { select = cfg.choices[0]?.onSelect; },
    openQuickRepairMinigame: (_title, _desc, callback) => { done = callback; },
    scheduleFirstProspectiveAfterLamp: () => {}, playPlayerGesture: () => {},
    spawnPlayerFeedback: () => {}, spawnRoomFeedback: () => {},
  };
  performLampInteraction(host, 0);
  assert.ok(select);
  select();
  assert.ok(done);
  return { done, saves: () => saves };
}

test('completed lamp minigame is idempotent and cannot spend a second time', () => {
  const st = createInitialState();
  st.money = 100_000;
  st.rooms[0].lampBroken = true;
  const { done, saves } = lampRepairHost(st);
  done(false);
  done(false);
  assert.equal(st.money, 75_000);
  assert.equal(saves(), 1);
});

test('lamp minigame checks live balance before charging at completion', () => {
  const st = createInitialState();
  st.money = 100_000;
  st.rooms[0].lampBroken = true;
  const { done, saves } = lampRepairHost(st);
  st.money = 1_000;
  done(false);
  assert.equal(st.money, 1_000);
  assert.equal(st.rooms[0].lampBroken, true);
  assert.equal(saves(), 0);
});

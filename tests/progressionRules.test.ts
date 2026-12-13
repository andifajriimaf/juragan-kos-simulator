import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canBuildBlockBFloor2,
  canBuildFloor2,
  canOpenBlockB,
  ESSENTIAL_FURNITURE_COUNT,
  floor2FurnitureComplete,
  getUpgradeRequirements,
  groundFloorFurnitureComplete,
  groundFloorFullyOccupied,
  hasKosGuard,
  isRoomEssentialsComplete,
  roomEssentialsCount,
} from '../src/game/progressionRules.ts';
import { createInitialState, createRoom } from '../src/game/save/saveState.ts';
import type { GameState } from '../src/types.ts';

function fillRoom(state: GameState, id: number): void {
  const r = state.rooms.find((x) => x.id === id);
  assert.ok(r, `kamar ${id} ada`);
  r.tenant = {
    name: 'Penghuni Uji', wallet: 1_000_000, agreedRent: 500_000, depositPaid: 500_000,
    satisfaction: 80, trait: 'ramah', preferredFurniture: [], dreamCategory: '',
    missedPayments: 0, matchScore: 90, lastSatisfactionDelta: 0, wishSummary: '',
  } as unknown as NonNullable<GameState['rooms'][number]['tenant']>;
}

function furnishEssentials(state: GameState, ids: number[], upgraded = false): void {
  for (const id of ids) {
    const r = state.rooms.find((x) => x.id === id);
    assert.ok(r, `kamar ${id} ada`);
    if (upgraded) {
      r.furniture.kasur_mewah = true;
      r.furniture.ac = true;
      r.furniture.meja_bagus = true;
    } else {
      r.furniture.kasur = true;
      r.furniture.kipas = true;
      r.furniture.meja = true;
    }
    r.furniture.lemari = true;
    r.furniture.kloset = true;
    r.furniture.shower = true;
    r.furniture.wastafel = true;
  }
}

test('aturan 1: Lantai 2 butuh kamar dasar penuh + 7 kebutuhan pokok (dekor & upgrade mewah opsional)', () => {
  const st = createInitialState();
  assert.equal(canBuildFloor2(st), false);
  for (const id of [101, 102, 103]) fillRoom(st, id);
  assert.equal(groundFloorFullyOccupied(st), true);
  assert.equal(canBuildFloor2(st), false, '7 kebutuhan pokok belum lengkap');

  furnishEssentials(st, [101, 102, 103]);
  assert.equal(roomEssentialsCount(st.rooms[0]), ESSENTIAL_FURNITURE_COUNT);
  assert.equal(isRoomEssentialsComplete(st.rooms[0]), true);
  assert.equal(groundFloorFurnitureComplete(st), true);
  assert.equal(canBuildFloor2(st), true);

  // Versi upgrade (Springbed, AC, Meja Setup) juga dihitung lengkap tanpa perlu versi dasar
  const stUp = createInitialState();
  for (const id of [101, 102, 103]) fillRoom(stUp, id);
  furnishEssentials(stUp, [101, 102, 103], true);
  assert.equal(canBuildFloor2(stUp), true);

  // Salah satu dari 7 pokok hilang (misal kloset) -> gagal lagi
  st.rooms[0].furniture.kloset = false;
  assert.equal(canBuildFloor2(st), false);
});

test('aturan 2 & 3: Blok B & Lt.2 Blok B butuh kamar lantai sebelumnya penuh + 7 kebutuhan pokok lengkap', () => {
  const st = createInitialState();
  st.upgrades.lantai_2 = true;
  st.rooms.push(createRoom(201, 2, 'A'), createRoom(202, 2, 'A'), createRoom(203, 2, 'A'));
  assert.equal(canOpenBlockB(st), false);
  for (const id of [201, 202, 203]) fillRoom(st, id);
  assert.equal(canOpenBlockB(st), false, '7 kebutuhan pokok Lt.2 Blok A belum lengkap');
  furnishEssentials(st, [201, 202, 203]);
  assert.equal(floor2FurnitureComplete(st), true);
  assert.equal(canOpenBlockB(st), true);

  st.upgrades.lahan_baru = true;
  st.rooms.push(createRoom(301, 1, 'B'), createRoom(302, 1, 'B'), createRoom(303, 1, 'B'));
  assert.equal(canBuildBlockBFloor2(st), false);
  for (const id of [301, 302, 303]) fillRoom(st, id);
  assert.equal(canBuildBlockBFloor2(st), false, '7 kebutuhan pokok Lt.1 Blok B belum lengkap');
  furnishEssentials(st, [301, 302, 303], true);
  assert.equal(canBuildBlockBFloor2(st), true);
});

test('aturan 4 & checklist: laundry butuh penjaga kos dan checklist Renovasi akurat', () => {
  const st = createInitialState();
  assert.equal(hasKosGuard(st), false);
  st.staffHired = true;
  assert.equal(hasKosGuard(st), true);

  const lt2Reqs = getUpgradeRequirements(st, 'lantai_2');
  assert.equal(lt2Reqs.length, 2);
  assert.equal(lt2Reqs.every((r) => !r.met), true);

  const liftReqs = getUpgradeRequirements(st, 'lift');
  assert.equal(liftReqs.length, 2);
  assert.equal(liftReqs.every((r) => !r.met), true);

  const laundryPremReqs = getUpgradeRequirements(st, 'laundry_mewah');
  assert.equal(laundryPremReqs.length, 1);
  assert.equal(laundryPremReqs[0].met, false);
  st.sideBusiness = 'laundry';
  assert.equal(getUpgradeRequirements(st, 'laundry_mewah')[0].met, true);
});

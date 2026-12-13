import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canBuildBlockBFloor2,
  canBuildFloor2,
  canOpenBlockB,
  groundFloorFurnitureComplete,
  groundFloorFullyOccupied,
  hasKosGuard,
} from '../src/game/progressionRules.ts';
import { createInitialState, createRoom } from '../src/game/save/saveState.ts';
import { ALL_FURNITURE_TYPES } from '../src/game/core/furniture.ts';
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

function furnishAll(state: GameState, ids: number[]): void {
  for (const id of ids) {
    const r = state.rooms.find((x) => x.id === id);
    assert.ok(r, `kamar ${id} ada`);
    for (const f of ALL_FURNITURE_TYPES) r.furniture[f] = true;
  }
}

test('aturan 1: Lantai 2 butuh kamar dasar penuh + furnitur dasar lengkap', () => {
  const st = createInitialState();
  assert.equal(canBuildFloor2(st), false);
  for (const id of [101, 102, 103]) fillRoom(st, id);
  assert.equal(groundFloorFullyOccupied(st), true);
  assert.equal(canBuildFloor2(st), false, 'furnitur belum lengkap');
  furnishAll(st, [101, 102, 103]);
  assert.equal(groundFloorFurnitureComplete(st), true);
  assert.equal(canBuildFloor2(st), true);
  // satu furnitur kurang di satu kamar -> gagal lagi
  st.rooms[0].furniture.ac = false;
  assert.equal(canBuildFloor2(st), false);
});

test('aturan 2: Blok B butuh Lantai 2 jadi + kamarnya penuh; Lt.2 Blok B butuh Lt.1 Blok B penuh', () => {
  const st = createInitialState();
  st.upgrades.lantai_2 = true;
  st.rooms.push(createRoom(201, 2, 'A'), createRoom(202, 2, 'A'), createRoom(203, 2, 'A'));
  assert.equal(canOpenBlockB(st), false);
  for (const id of [201, 202, 203]) fillRoom(st, id);
  assert.equal(canOpenBlockB(st), true);

  st.upgrades.lahan_baru = true;
  st.rooms.push(createRoom(301, 1, 'B'), createRoom(302, 1, 'B'), createRoom(303, 1, 'B'));
  assert.equal(canBuildBlockBFloor2(st), false);
  for (const id of [301, 302, 303]) fillRoom(st, id);
  assert.equal(canBuildBlockBFloor2(st), true);
});

test('aturan 3: laundry butuh penjaga kos (staffHired)', () => {
  const st = createInitialState();
  assert.equal(hasKosGuard(st), false);
  st.staffHired = true;
  assert.equal(hasKosGuard(st), true);
});

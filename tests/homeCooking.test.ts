import test from 'node:test';
import assert from 'node:assert/strict';
import { generateProspectiveTenant } from '../src/data/data.ts';
import { createInitialState, migrateSave } from '../src/game/save/saveState.ts';
import { ensureLeftLotGarden } from '../src/game/sideZone/gardenRules.ts';
import { ensureLeftLotFishing } from '../src/game/sideZone/fishingRules.ts';
import { cookAtHome, kitchenMenu } from '../src/game/core/homeCooking.ts';
import { homeRecipes } from '../src/game/core/homeRecipes.ts';
import { ensureStoryProgress } from '../src/story/story.ts';

function kitchen() {
  const st = createInitialState();
  st.energy = 40;
  return st;
}

test('Tiga masakan rumahan tetap gratis, bonus dekor termasuk, jatah sama setelah reload', () => {
  const st = kitchen();
  assert.deepEqual(kitchenMenu(st, {}).filter(i => i.ready).map(i => i.recipe.id), ['nasi', 'asem', 'mi']);
  const layout = { bookshelf: { x: 1, z: 2, turn: 0 }, sofa: { x: -1, z: -2, turn: 0 } };
  const money = st.money;
  const meal = cookAtHome(st, layout, st.day, 'nasi', 'eat');
  assert.equal(meal?.energy, 16);
  assert.equal(st.energy, 56);
  assert.equal(st.money, money);
  const next = migrateSave(JSON.stringify(st));
  assert.ok(next);
  assert.deepEqual(next.cookedRecipes, ['nasi']);
  assert.equal(cookAtHome(next, layout, next.day, 'mi', 'eat'), undefined);
  next.day++;
  assert.equal(cookAtHome(next, layout, st.day, 'mi', 'eat'), undefined);
  assert.ok(cookAtHome(next, layout, next.day, 'nasi', 'eat'));
  assert.deepEqual(next.cookedRecipes, ['nasi']);
});

test('Jaga panen emas dan ikan trofi, periksa ulang stok sesaat sebelum masak', () => {
  const st = kitchen();
  const g = ensureLeftLotGarden(st);
  const f = ensureLeftLotFishing(st);
  g.goldHarvestStock = { tomat: 2 };
  f.fishStock = { nila: 2 };
  f.trophyFishStock = { nila: 1 };
  assert.equal(cookAtHome(st, {}, st.day, 'pepes', 'eat'), undefined);
  assert.equal(f.fishStock.nila, 2);
  g.harvestStock = { tomat: 1 };
  assert.ok(kitchenMenu(st, {}).find(i => i.recipe.id === 'pepes')?.ready);
  f.fishStock.nila = 1;
  assert.equal(cookAtHome(st, {}, st.day, 'pepes', 'eat'), undefined);
  assert.equal(g.harvestStock.tomat, 1);
  assert.equal(st.energy, 40);
  f.fishStock.nila = 2;
  st.energy = 100;
  assert.equal(cookAtHome(st, {}, st.day, 'pepes', 'eat'), undefined);
  assert.equal(cookAtHome(st, {}, st.day, 'pepes', 'share'), undefined);
  st.energy = 98;
  assert.equal(cookAtHome(st, {}, st.day, 'pepes', 'eat')?.energy, 2);
  assert.equal(st.energy, 100);
  assert.equal(g.harvestStock.tomat, 0);
  assert.equal(g.goldHarvestStock.tomat, 2);
  assert.equal(f.fishStock.nila, 1);
  assert.equal(f.trophyFishStock.nila, 1);
});

test('Berbagi saat energi penuh, kepuasan dibatasi dan bahan terpakai sekali', () => {
  const st = kitchen();
  st.energy = 100;
  const garden = ensureLeftLotGarden(st);
  garden.harvestStock = { jagung: 2 };
  const t = generateProspectiveTenant(false);
  t.satisfaction = 100;
  st.rooms[0].tenant = t;
  assert.equal(cookAtHome(st, {}, st.day, 'bakwan', 'share'), undefined);
  t.satisfaction = 99;
  assert.ok(cookAtHome(st, {}, st.day, 'bakwan', 'share'));
  assert.equal(t.lastSatisfactionDelta, 1);
  assert.equal(t.satisfaction, 100);
  st.energy = 60;
  assert.equal(cookAtHome(st, {}, st.day, 'bakwan', 'eat'), undefined);
  assert.equal(garden.harvestStock.jagung, 1);
  assert.equal(st.energy, 60);
});

test('Koleksi memerlukan resep berbeda, menu Bu Dewi dan cerita Mbah Darmi', () => {
  const st = kitchen();
  ensureLeftLotGarden(st).harvestStock = { kangkung: 1, jagung: 1, sawi: 1, cabai: 2, tomat: 1, wortel: 1 };
  ensureLeftLotFishing(st).fishStock = { lele: 1, nila: 1, gurame: 1, patin: 1 };
  for (const id of ['dewi', 'darmi', 'sup', 'pindang', 'toString']) {
    assert.equal(cookAtHome(st, {}, st.day, id, 'eat'), undefined);
  }
  st.warungSpecialCount = 1;
  ensureStoryProgress(st).mbahDarmiRecipeUnlocked = true;
  for (const recipe of homeRecipes) {
    st.energy = 10;
    assert.ok(cookAtHome(st, {}, st.day, recipe.id, 'eat'), recipe.name);
    st.day++;
  }
  assert.equal(migrateSave(JSON.stringify(st))?.cookedRecipes?.length, 10);
});

test('Save lama tanpa buku resep dan ID rusak tidak memberi progres palsu', () => {
  const st = kitchen();
  assert.equal(migrateSave(JSON.stringify(st))?.cookedRecipes, undefined);
  const dirty = { ...st, cookedRecipes: ['mi', 'mi', '<b>', null, 42] };
  assert.deepEqual(migrateSave(JSON.stringify(dirty))?.cookedRecipes, ['mi']);
});

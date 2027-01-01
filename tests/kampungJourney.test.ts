import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, migrateSave } from '../src/game/save/saveState.ts';
import { ensureLeftLotGarden } from '../src/game/sideZone/gardenRules.ts';
import { ensureLeftLotFishing } from '../src/game/sideZone/fishingRules.ts';
import { warungSpecial, supplySpecial } from '../src/game/sideZone/warungSpecial.ts';
import { roomStyle, matchesStyle } from '../src/game/economy/roomStyle.ts';
import { journeyChapter, tomorrowNews } from '../src/story/kampungJourney.ts';
import { STORY_CHAPTERS } from '../src/story/story.ts';
import { generateProspectiveTenant } from '../src/data/data.ts';

test('Hari pertama cukup halaman, lampu 103, penghuni dan satu pembelian', () => {
  const st = createInitialState();
  st.pulledWeedIds = [];
  st.trashSpots.forEach(t => t.active = t.roomIndex !== null);
  st.rooms.forEach(r => r.lampBroken = r.id !== 103);
  st.rooms[0].tenant = generateProspectiveTenant(false);
  st.rooms[0].furniture.kipas = true;
  assert.equal(STORY_CHAPTERS[0].isComplete(st), true);
});

test('Menu harian menjaga trofi dan panen emas, bayar sekali meski muat ulang', () => {
  const st = createInitialState();
  const g = ensureLeftLotGarden(st);
  const f = ensureLeftLotFishing(st);
  f.fishStock = { lele: 1 };
  f.trophyFishStock = { lele: 1 };
  g.goldHarvestStock = { kangkung: 2 };
  g.harvestStock = { kangkung: 2 };
  assert.equal(supplySpecial(st), null);
  assert.equal(g.harvestStock.kangkung, 2);
  f.fishStock.lele = 3;
  const money = st.money;
  assert.equal(supplySpecial(st)?.price, 78000);
  assert.equal(st.money, money + 78000);
  assert.equal(f.fishStock.lele, 2);
  assert.equal(g.harvestStock.kangkung, 1);
  assert.equal(g.goldHarvestStock.kangkung, 2);
  const loaded = migrateSave(JSON.stringify(st))!;
  assert.equal(loaded.warungSpecialCount, 1);
  assert.equal(supplySpecial(loaded), null);
  assert.equal(loaded.money, st.money);
  assert.ok(tomorrowNews(loaded).includes(warungSpecial(loaded, 2).ingredients));
  loaded.day = 2;
  assert.equal(warungSpecial(loaded).done, false);
});

test('Konsep cocok memberi bonus sekali saat masuk dan membutuhkan furnitur berfungsi', () => {
  const st = createInitialState();
  const r = st.rooms[0];
  r.tenant = { ...generateProspectiveTenant(false), archetype: 'gamer' };
  Object.assign(r.furniture, { ac: true, poster: true, meja_bagus: true });
  assert.equal(roomStyle(r).bonus, 5);
  assert.equal(matchesStyle(r), true);
  assert.equal(roomStyle(r, 'mahasiswa').bonus, 0);
  r.furnitureCondition = { ac: 0 };
  assert.equal(matchesStyle(r), false);
  assert.equal(roomStyle(r).bonus, 0);
});

test('Progres 100 level punya 13 bab dan jalur alternatif tanpa menghapus syarat lama', () => {
  assert.equal(new Set(STORY_CHAPTERS.map(c => journeyChapter(c.id).title)).size, 13);
  const st = createInitialState();
  const m = STORY_CHAPTERS[50].missions.find(m => m.id === 'l51_days')!;
  assert.equal(m.isDone(st), false);
  st.warungSpecialCount = 4;
  assert.equal(m.isDone(st), true);
  delete st.warungSpecialCount;
  st.day = 200;
  assert.equal(m.isDone(st), true);
});

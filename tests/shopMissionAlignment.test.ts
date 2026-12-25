import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/save/saveState.ts';
import { getActiveChapter, STORY_CHAPTERS } from '../src/story/story.ts';
import {
  buyFurnitureInMarket,
  buyPlantInMarket,
  deliverPendingOnlineOrdersMorning,
  orderFurnitureOnline,
  orderPlantOnline,
} from '../src/game/sideZone/marketRules.ts';
import { evaluateFirst30Minutes } from '../src/game/core/firstSessionAudit.ts';
import { computeObjectiveHint } from '../src/game/core/objectiveHint.ts';

function mission(chapterId: number, missionId: string) {
  const chapter = STORY_CHAPTERS.find((ch) => ch.id === chapterId);
  const found = chapter?.missions.find((m) => m.id === missionId);
  assert.ok(found, `misi ${missionId} di bab ${chapterId} harus ada`);
  return found;
}

test('misi furnitur Bab 1 selesai lewat pesanan Toko Online (tiba besok) maupun beli di Pasar RT 04', () => {
  const l1 = mission(1, 'l1_upgrade');

  const fresh = createInitialState();
  fresh.money = 2_000_000;
  assert.equal(l1.isDone(fresh), false);

  // Pesan online (+15% ongkir): belum terpasang & belum tiba, tapi sudah dibeli.
  orderFurnitureOnline(fresh, 'kipas', 1, 0);
  assert.equal(l1.isDone(fresh), true);

  // Beli langsung di Pasar RT 04: masuk stok gudang, belum terpasang.
  const market = createInitialState();
  market.money = 2_000_000;
  buyFurnitureInMarket(market, 'kipas', 1);
  assert.equal(l1.isDone(market), true);
});

test('misi renovasi Bab 3 selesai lewat tanaman hias pesanan Toko Online maupun Pasar RT 04', () => {
  const l3 = mission(3, 'l3_renovate');

  const online = createInitialState();
  online.money = 2_000_000;
  assert.equal(l3.isDone(online), false);
  orderPlantOnline(online, 'bonsai');
  assert.equal(l3.isDone(online), true);

  deliverPendingOnlineOrdersMorning(online);
  assert.equal(l3.isDone(online), true, 'setelah tiba di stok tetap dihitung renovasi');

  const market = createInitialState();
  market.money = 2_000_000;
  buyPlantInMarket(market, 'maple');
  assert.equal(l3.isDone(market), true);
});

test('misi dekor/tanaman halaman menghitung stok & kiriman Toko Online, bukan hanya yang terpasang', () => {
  const decor = mission(35, 'l35_decor');

  const online = createInitialState();
  online.money = 2_000_000;
  assert.equal(decor.isDone(online), false);
  orderPlantOnline(online, 'bonsai');
  assert.equal(decor.isDone(online), true);

  const market = createInitialState();
  market.money = 2_000_000;
  buyPlantInMarket(market, 'maple');
  assert.equal(decor.isDone(market), true);
});

test('tonggak "Beli furnitur pertama" ikut menghitung pesanan online & stok gudang', () => {
  const online = createInitialState();
  online.money = 2_000_000;
  const before = evaluateFirst30Minutes(online).milestones.find((m) => m.id === 'furniture');
  assert.equal(before?.done, false);
  orderFurnitureOnline(online, 'kipas', 1);
  const after = evaluateFirst30Minutes(online).milestones.find((m) => m.id === 'furniture');
  assert.equal(after?.done, true);

  const market = createInitialState();
  market.money = 2_000_000;
  buyFurnitureInMarket(market, 'meja', 1);
  const done = evaluateFirst30Minutes(market).milestones.find((m) => m.id === 'furniture');
  assert.equal(done?.done, true);
});

test('petunjuk HUD kasur mengikuti status kiriman Toko Online & stok gudang', () => {
  const st = createInitialState();
  st.money = 2_000_000;
  st.rooms[0].furniture.kasur = false;
  orderFurnitureOnline(st, 'kasur', 1, 1);

  const hint = () =>
    computeObjectiveHint({
      state: st,
      activeChap: getActiveChapter(st),
      chapReady: false,
      day1Prefix: '',
      activeTrash: 0,
    });

  assert.match(hint(), /sedang dikirim/);
  deliverPendingOnlineOrdersMorning(st);
  assert.match(hint(), /Pasang Kasur dari stok/);
});

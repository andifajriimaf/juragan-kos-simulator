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
import { findChapterBlockers } from '../src/game/core/missionBlockers.ts';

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

test('misi furnitur/dekor/cat Bab 1 selesai lewat cat luar, tema, tanaman hias, atau dekor halaman di Pasar RT 04', () => {
  const l1 = mission(1, 'l1_upgrade');

  const paint = createInitialState();
  assert.equal(l1.isDone(paint), false);
  paint.exteriorPaint = 'sage';
  assert.equal(l1.isDone(paint), true, 'cat luar dari Toko Cat, Dekor & Material dihitung');

  const theme = createInitialState();
  theme.kosTheme = 'minimalis';
  assert.equal(l1.isDone(theme), true, 'tema kos dari Toko Cat, Dekor & Material dihitung');

  const plant = createInitialState();
  plant.plantStock = { bonsai: 1, maple: 0 };
  assert.equal(l1.isDone(plant), true, 'tanaman hias di stok gudang dihitung');

  const decor = createInitialState();
  decor.yardDecor = { lonceng_angin: true };
  assert.equal(l1.isDone(decor), true, 'dekorasi halaman dihitung');
});

test('misi renovasi Bab 3 menghitung cat kamar & dekorasi halaman dari HP maupun Pasar RT 04', () => {
  const l3 = mission(3, 'l3_renovate');

  const wallPaint = createInitialState();
  assert.equal(l3.isDone(wallPaint), false);
  wallPaint.rooms[0].wallPaint = 'sage';
  assert.equal(l3.isDone(wallPaint), true, 'cat kamar dari Toko Online dihitung renovasi');

  const yardDecor = createInitialState();
  yardDecor.yardDecor = { gazebo_taman: true };
  assert.equal(l3.isDone(yardDecor), true, 'dekorasi halaman dari Pasar RT 04 dihitung renovasi');
});

test('misi fasad Lv.16 selesai dengan Tema Kos yang dijual di Pasar RT 04', () => {
  const facade = mission(16, 'l16_facade');
  const st = createInitialState();
  assert.equal(facade.isDone(st), false);
  st.kosTheme = 'japandi';
  assert.equal(facade.isDone(st), true);
});

test('label misi yang barangnya dijual di Pasar RT 04 menyebut rute Pasar RT 04', () => {
  for (const [level, id] of [
    [10, 'l10_floor2'],
    [20, 'l20_blokb'],
    [50, 'l50_kolam'],
    [70, 'l70_fasad'],
    [16, 'l16_facade'],
    [26, 'l26_shared_facilities'],
    [35, 'l35_decor'],
  ] as const) {
    assert.match(mission(level, id).label, /Pasar RT 04/, `${id} harus menyebut Pasar RT 04`);
  }
});

test('misi aktivitas harian & peliharaan memakai nama fitur yang ada sekarang', () => {
  const daily = mission(2, 'l2_daily_activity');
  assert.doesNotMatch(daily.label, /Jual kopi/);
  assert.match(daily.label, /Traktir kopi|Kios Teras/);
  assert.match(mission(5, 'l5_pet').label, /Kucing \/ Anjing/);
});

test('misi panen & mancing menyebut pembelian bibit / joran di Pasar RT 04', () => {
  const harvest = createInitialState();
  harvest.leftLotGarden = {
    plots: [{ unlocked: true, crop: null, growthDays: 0, wateredToday: false }],
    totalHarvested: 0,
  };
  const harvestBlocker = findChapterBlockers(harvest, STORY_CHAPTERS[3]).find((b) => b.missionId === 'l4_harvest');
  assert.ok(harvestBlocker, 'bloker panen harus muncul saat belum ada bibit');
  assert.match(harvestBlocker?.fix ?? '', /Kios Bibit & Tani Pasar RT 04/);

  const fishing = createInitialState();
  fishing.leftLotFishing = { lastFishedDay: 1, castsToday: 0, totalCaught: 0 };
  const fishingBlocker = findChapterBlockers(fishing, STORY_CHAPTERS[6]).find((b) => b.missionId === 'l7_fishing');
  assert.ok(fishingBlocker, 'bloker mancing harus muncul saat belum punya joran');
  assert.match(fishingBlocker?.fix ?? '', /Joran Pemula/);
  assert.match(fishingBlocker?.fix ?? '', /Toko Pancing & Tas Pasar RT 04/);

  assert.match(mission(4, 'l4_harvest').label, /Kios Bibit & Tani Pasar RT 04/);
  assert.match(mission(7, 'l7_fishing').label, /Toko Pancing & Tas Pasar RT 04/);
});

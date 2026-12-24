import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInitialState } from '../src/game/save/saveState.ts';
import {
  MARKET_SHOP_INFO,
  formatMarketHour,
  formatMarketShopHours,
  getMarketShopNoticeLabel,
  getMarketShopStatus,
  isMarketShopOpen,
} from '../src/game/sideZone/marketHours.ts';
import { resolveInteractionLabel } from '../src/game/core/interactionLabels.ts';
import type { InteractableInfo, MarketShopId } from '../src/types.ts';

const ALL_SHOPS: readonly MarketShopId[] = [
  'seed',
  'fishing',
  'furniture',
  'electronics',
  'sanitation',
  'decor_material',
  'pet',
];

test('setiap ruko Pasar RT 04 punya jam buka-tutup realistis (tidak 24 jam)', () => {
  for (const shop of ALL_SHOPS) {
    const info = MARKET_SHOP_INFO[shop];
    assert.ok(info.name.length > 5, `ruko ${shop} harus punya nama`);
    assert.ok(info.openHour >= 6 && info.openHour <= 10, `ruko ${shop} buka pagi/siang`);
    assert.ok(info.closeHour >= 16 && info.closeHour <= 21, `ruko ${shop} tutup sore/malam`);
    assert.ok(info.openHour < info.closeHour, `ruko ${shop} buka & tutup di hari yang sama`);
    assert.equal(isMarketShopOpen(shop, info.openHour), true, `${shop} buka tepat di jam buka`);
    assert.equal(isMarketShopOpen(shop, info.openHour - 0.01), false, `${shop} belum buka sebelum jam buka`);
    assert.equal(isMarketShopOpen(shop, info.closeHour - 0.01), true, `${shop} masih buka sebelum jam tutup`);
    assert.equal(isMarketShopOpen(shop, info.closeHour), false, `${shop} tutup tepat di jam tutup`);
    assert.equal(isMarketShopOpen(shop, info.closeHour + 2), false, `${shop} tutup setelah jam tutup`);
  }
  assert.equal(formatMarketHour(7), '07.00');
  assert.equal(formatMarketHour(17.5), '17.30');
  assert.equal(formatMarketHour(25), '01.00');
  assert.match(formatMarketShopHours('seed'), /07\.00 – 17\.00/);
});

test('status toko membedakan Toko Belum Buka & Toko Sudah Tutup', () => {
  for (const shop of ALL_SHOPS) {
    const info = MARKET_SHOP_INFO[shop];
    assert.equal(getMarketShopStatus(shop, info.openHour - 1), 'belum_buka');
    assert.equal(getMarketShopStatus(shop, info.openHour), 'open');
    assert.equal(getMarketShopStatus(shop, info.closeHour - 0.1), 'open');
    assert.equal(getMarketShopStatus(shop, info.closeHour), 'sudah_tutup');
    assert.equal(getMarketShopStatus(shop, info.closeHour + 3), 'sudah_tutup');
  }
  assert.match(getMarketShopNoticeLabel('seed', 6), /Toko Belum Buka/);
  assert.match(getMarketShopNoticeLabel('seed', 18), /Toko Sudah Tutup/);
});

test('papan toko tutup menampilkan status + jam buka lewat label interaksi', () => {
  const st = createInitialState();
  const notice: InteractableInfo = {
    id: 'market_shop_notice_seed',
    kind: 'market_shop_notice',
    label: 'Kios Bibit & Tani RT 04 — Cek Jam Buka',
    marketShop: 'seed',
  };
  st.timeOfDay = MARKET_SHOP_INFO.seed.openHour - 0.5;
  const beforeOpen = resolveInteractionLabel(notice, st);
  assert.match(beforeOpen, /Toko Belum Buka/);
  assert.match(beforeOpen, /buka 07\.00/);

  st.timeOfDay = MARKET_SHOP_INFO.seed.closeHour + 0.5;
  const afterClose = resolveInteractionLabel(notice, st);
  assert.match(afterClose, /Toko Sudah Tutup/);
  assert.match(afterClose, /buka 07\.00/);

  st.timeOfDay = 12;
  assert.equal(resolveInteractionLabel(notice, st), 'Beli di Kios Bibit & Tani RT 04');
});

test('penjual NPC datang saat buka, pulang saat tutup, & papan toko ikut tersinkron', () => {
  const villagers = readFileSync(resolve('src/world/sideZone/marketVillagers.ts'), 'utf8');
  const scene = readFileSync(resolve('src/world/sideZone/marketScene.ts'), 'utf8');
  const modal = readFileSync(resolve('src/ui/modals/marketShopClosedModal.ts'), 'utf8');
  const notice = readFileSync(resolve('src/ui/interactions/marketNotice.ts'), 'utf8');
  const dispatch = readFileSync(resolve('src/ui/interactions/performInteraction.ts'), 'utf8');
  const shopModal = readFileSync(resolve('src/ui/modals/marketShopModal.ts'), 'utf8');

  // Penjual memeriksa jam buka tokonya; saat tutup grup disembunyikan & collider dilepas.
  assert.match(villagers, /isMarketShopOpen\(sellerShop, currentTimeOfDay\)/);
  assert.match(villagers, /syncOpenHours\(timeOfDay: number\)/);
  assert.match(villagers, /v\.rig\.group\.visible = present/);
  assert.match(villagers, /host\.colliders\.splice\(idx, 1\)/);

  // Pasar menyinkronkan jam buka ke penjual + papan "TUTUP" tiap ruko.
  assert.match(scene, /this\.villagers\.syncOpenHours\(normalized\)/);
  assert.match(scene, /kind: 'market_shop_notice'/);
  assert.match(scene, /market_shop_notice_\$\{shop\}/);
  assert.match(scene, /this\.syncMarketOpenHours\(timeOfDay\)/);
  assert.match(scene, /addShopClosedNotice\(g, 'seed'/);
  assert.match(scene, /addShopClosedNotice\(g, 'fishing'/);
  const loopNoticeCalls = scene.match(/addShopClosedNotice\(g, spec\.shop/g) ?? [];
  assert.equal(loopNoticeCalls.length, 2, 'ruko utara & seberang juga memasang papan tutup');

  // Modal & interaksi menampilkan "Toko Belum Buka / Toko Sudah Tutup".
  assert.match(modal, /Toko Belum Buka/);
  assert.match(modal, /Toko Sudah Tutup/);
  assert.match(dispatch, /case 'market_shop_notice'/);
  assert.match(notice, /host\.openMarketShop\(shop\)/);
  assert.match(shopModal, /getMarketShopStatus\(shop, host\.currentState\(\)\.timeOfDay\)/);
  assert.match(shopModal, /openMarketShopClosedModal\(host, shop\)/);
});

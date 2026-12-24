import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  getMarketSellerBuyLabel,
  getMarketSellerBuySublabel,
  getMarketSellerGreeting,
} from '../src/game/sideZone/marketSellerTalk.ts';
import { MARKET_DAILY_PROMO_POOL, getDailyMarketPromo } from '../src/game/sideZone/marketRules.ts';
import type { MarketShopId } from '../src/types.ts';

const villagers = readFileSync(resolve('src/world/sideZone/marketVillagers.ts'), 'utf8');
const marketScene = readFileSync(resolve('src/world/sideZone/marketScene.ts'), 'utf8');
const interactions = readFileSync(resolve('src/ui/interactions/plantsPetsAndNpcs.ts'), 'utf8');

const ALL_SHOPS: readonly MarketShopId[] = [
  'seed',
  'fishing',
  'furniture',
  'electronics',
  'sanitation',
  'decor_material',
  'pet',
];

test('setiap toko Pasar RT 04 punya satu penjual berdiri (diam) di depannya', () => {
  for (const shop of ALL_SHOPS) {
    assert.match(villagers, new RegExp(`marketShop: '${shop}'`), `toko ${shop} harus punya penjual`);
  }
  // 7 penjual menjaga toko + 4 warga belanja yang tetap mondar-mandir di trotoar.
  const specs = villagers.match(/id: 'market_villager_/g) ?? [];
  assert.equal(specs.length, 11);
  assert.match(villagers, /speed: 0,/);
  assert.match(villagers, /kind: 'street_npc'/);
});

test('jual beli lewat obrolan penjual: dialog punya tombol beli yang membuka dagangan ruko', () => {
  for (const shop of ALL_SHOPS) {
    assert.ok(getMarketSellerGreeting(shop).length > 20);
    assert.ok(getMarketSellerBuyLabel(shop).length > 5);
    assert.ok(getMarketSellerBuySublabel(shop, 1).length > 10);
  }
  // Ruko yang sedang Promo Harian menyebut diskon 15% di sub-label tombol beli.
  const promoDay = 1;
  const promo = getDailyMarketPromo(promoDay).category;
  assert.equal(MARKET_DAILY_PROMO_POOL.length, ALL_SHOPS.length);
  assert.match(getMarketSellerBuySublabel(promo, promoDay), /Promo -15%/);

  // NPC penjual membawa marketShop & dialognya memanggil openMarketShop.
  assert.match(interactions, /target\.marketShop/);
  assert.match(interactions, /host\.openMarketShop\(/);

  // Tombol "Belanja di toko" (trigger beli langsung di depan bangunan) sudah diganti obrolan penjual.
  for (const shop of ALL_SHOPS) {
    assert.doesNotMatch(marketScene, new RegExp(`kind: 'market_${shop}_shop'`));
  }
});

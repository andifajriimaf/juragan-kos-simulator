import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/save/saveState.ts';
import { isSpecial, OWNER_FURNITURE_CATALOG, OWNER_FURNITURE_LIMIT, buyOwnerFurniture } from '../src/game/core/ownerFurniture.ts';
import { buyFurnitureInMarket } from '../src/game/sideZone/marketRules.ts';
import { ownerMarketSkus, quoteOwnerMarketItem, buyOwnerFurnitureInMarket, type OwnerMarketShop } from '../src/game/sideZone/ownerFurnitureMarket.ts';
import { renderMarketDestinationTabs, renderMarketOwnerFurnitureRows } from '../src/ui/modals/marketOwnerFurnitureModal.ts';
import { renderFurnitureShop } from '../src/ui/modals/ownerFurnitureShop.ts';

const shops = ['furniture', 'electronics', 'decor_material'] as const;
const fresh = () => ({ ...createInitialState(), money: 20_000_000, day: 1, timeOfDay: 10 });

test('99 SKU rumah tersedia tepat sekali di tiga ruko, tanpa katalog ganda', () => {
  assert.deepEqual(shops.map(s => ownerMarketSkus(s).length), [42, 14, 43]);
  const all = shops.flatMap(ownerMarketSkus);
  assert.deepEqual([...new Set(all)].sort(), Object.keys(OWNER_FURNITURE_CATALOG).filter(sku => !isSpecial(sku)).sort());
});

test('seluruh barang masuk gudang Rumah Juragan yang sama dengan toko HP, bukan stok penghuni', () => {
  const st = fresh();
  st.money=25_000_000;
  const before = structuredClone(st.inventory);
  const start = st.money;
  let spent = 0;
  for (const shop of shops) {
    st.ownerFurniture = { nextId: 1, items: [] };
    for (const sku of ownerMarketSkus(shop)) {
      if(st.ownerFurniture.items.length===OWNER_FURNITURE_LIMIT)st.ownerFurniture={nextId:1,items:[]};
      const res = buyOwnerFurnitureInMarket(st, shop, sku);
      assert.ok(res.ok);
      spent += res.amount;
      assert.equal(st.ownerFurniture.items.at(-1)?.sku, sku);
    }
  }
  assert.equal(st.ownerFurniture?.items.length, 13);
  assert.equal(st.money, start-spent);
  assert.deepEqual(st.inventory, before);
  assert.match(renderFurnitureShop(st, 'warehouse'), /13 di gudang/);
  assert.ok(buyFurnitureInMarket(st, 'kasur').ok);
  assert.equal(st.inventory.kasur, (before.kasur ?? 0) + 1);
  assert.equal(st.ownerFurniture?.items.length, 13);
  assert.ok(buyOwnerFurniture(st, 'plant').ok);
  assert.equal(st.ownerFurniture?.items.length, 14);
});

test('promo -15% menggunakan harga ruko dan saldo yang ditampilkan, tanpa ongkir', () => {
  const st = fresh();
  st.day = 4; // furnitur
  const q = quoteOwnerMarketItem(st, 'furniture', 'bed');
  assert.ok(q.ok);
  assert.equal(q.price, 263500);
  st.money = q.price;
  assert.deepEqual(buyOwnerFurnitureInMarket(st, 'furniture', 'bed'), { ok: true, name: 'Kasur kayu', amount: q.price });
  assert.equal(st.money, 0);
  assert.equal(st.ownerFurniture?.items[0].sku, 'bed');
});

test('tolak SKU salah toko, toko tutup, dana kurang, gudang penuh tanpa mutasi', () => {
  const st = fresh();
  const unchanged = () => JSON.stringify(st);
  const tryBuy = (shop: OwnerMarketShop, sku: string) => {
    const snapshot = unchanged();
    assert.equal(buyOwnerFurnitureInMarket(st, shop, sku).ok, false);
    assert.equal(unchanged(), snapshot);
  };
  tryBuy('furniture', 'radio');
  tryBuy('electronics', 'missing');
  st.timeOfDay = 23;
  tryBuy('furniture', 'bed');
  st.timeOfDay = 10;
  st.money = 1;
  tryBuy('furniture', 'bed');
  st.money = 20_000_000;
  for (let i=0; i<OWNER_FURNITURE_LIMIT; i++) assert.ok(buyOwnerFurnitureInMarket(st, 'decor_material', 'bin').ok);
  tryBuy('decor_material', 'bin');
});

test('harga override invalid tidak mengubah saldo/inventory', () => {
  const st = fresh();
  for (const price of [NaN, -1, 0, 100, 999999, 25000.1]) {
    assert.equal(buyOwnerFurniture(st, 'bin', price).ok, false);
  }
  assert.equal(st.money, 20_000_000);
  assert.deepEqual(st.ownerFurniture, { nextId: 1, items: [] });
});

test('tab terpisah, baris pembelian sesuai toko, filter dan jumlah terpasang benar', () => {
  assert.match(renderMarketDestinationTabs('tenant'), /data-mkt-destination="tenant" aria-pressed="true"/);
  assert.match(renderMarketDestinationTabs('owner'), /data-mkt-destination="owner" aria-pressed="true"/);
  const st = fresh();
  const rows = renderMarketOwnerFurnitureRows(st, 'electronics', false);
  assert.equal((rows.match(/data-mkt-owner-buy=/g) ?? []).length, 14);
  assert.doesNotMatch(rows, /data-mkt-owner-buy="bed"/);
  assert.match(rows, /data-mkt-owner-buy="radio"/);
  assert.ok(buyOwnerFurnitureInMarket(st, 'electronics', 'radio').ok);
  st.ownerDecor = { 'owned-1': { x: 0, z: 0, turn: 0 } };
  assert.match(renderMarketOwnerFurnitureRows(st, 'electronics', false), /Radio retro.*Dimiliki: 1/s);
  assert.match(renderMarketOwnerFurnitureRows(st, 'electronics', false), /Gudang: 0 · Terpasang: 1/);
  st.money = 0;
  assert.equal(renderMarketOwnerFurnitureRows(st, 'electronics', true), '');
});

test('modal ruko existing beralih tab, membeli untuk rumah, mencatat transaksi, lalu kembali ke penghuni', async () => {
  const { openMarketShopModalByKind, setMarketAffordableFilter } = await import('../src/ui/modals/marketShopModal.ts');
  const st = fresh();
  const stock = structuredClone(st.inventory);
  let html = '';
  let saved = 0;
  let refreshed = 0;
  const tx: Array<[string, number, string]> = [];
  const actions = new Map<string, () => void>();
  // DOM minimal yang memverifikasi wiring aksi pada markup modal aktual tanpa browser.
  const button = (key: string, dataset: Record<string, string> = {}) => ({
    dataset,
    addEventListener(_event: string, callback: () => void) { actions.set(key, callback); },
  });
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    querySelector(selector: string) { return html.includes(selector.slice(1, -1)) ? button(selector) : null; },
    querySelectorAll(selector: string) {
      if (selector === '[data-mkt-owner-buy]') {
        return [...html.matchAll(/data-mkt-owner-buy="([^"]+)"/g)]
          .map(match => button(match[1], { mktOwnerBuy: match[1] }));
      }
      return [];
    },
    getElementById(id: string) { return html.includes(`id="${id}"`) ? button(id) : null; },
  } });
  try {
    setMarketAffordableFilter(false);
    openMarketShopModalByKind({
      currentState: () => st,
      openModal: (_title, content) => { html = content; actions.clear(); },
      closeModal: () => {},
      toast: () => {},
      logBankTx: (title, amount, category) => tx.push([title, amount, category]),
      syncAndSave: () => { saved++; },
      refreshPhone: () => { refreshed++; },
    }, 'furniture');
    assert.match(html, /data-mkt-buy-furn="kasur"/);
    assert.doesNotMatch(html, /data-mkt-owner-buy=/);
    const openOwner = actions.get('[data-mkt-destination="owner"]');
    assert.ok(openOwner);
    openOwner();
    assert.match(html, /data-mkt-owner-buy="bed"/);
    assert.doesNotMatch(html, /data-mkt-buy-furn=/);
    const buy = actions.get('bed');
    assert.ok(buy);
    buy();
    assert.equal(saved, 1);
    assert.equal(refreshed, 1);
    assert.equal(tx.length, 1);
    assert.deepEqual(tx[0], ['Beli Kasur kayu (Rumah Juragan · Pasar RT 04)', -310000, 'belanja']);
    assert.deepEqual(st.inventory, stock);
    assert.equal(st.ownerFurniture?.items[0].sku, 'bed');
    assert.match(html, /Dimiliki: 1/);
    const openTenant = actions.get('[data-mkt-destination="tenant"]');
    assert.ok(openTenant);
    openTenant();
    assert.match(html, /data-mkt-buy-furn="kasur"/);
    assert.doesNotMatch(html, /data-mkt-owner-buy=/);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'document', previous);
    else Reflect.deleteProperty(globalThis, 'document');
  }
});

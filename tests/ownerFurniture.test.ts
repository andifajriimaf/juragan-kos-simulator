import test from 'node:test';
import assert from 'node:assert/strict';
import { buyOwnerFurniture, sellOwnerFurniture, readOwnerFurniture, filterOwnedLayout,
  OWNER_FURNITURE_LIMIT, OWNER_FURNITURE_CATALOG, type OwnerFurnitureInventory } from '../src/game/core/ownerFurniture.ts';
import { readLayout, placementError, type Layout, type Item } from '../src/game/core/ownerDecor.ts';

const wallet = (money = 1_000_000) => ({ money, ownerFurniture: undefined as OwnerFurnitureInventory | undefined, ownerDecor: {} as Layout });

test('membeli beberapa furnitur identik dengan ID berbeda dan saldo benar', () => {
  const w = wallet();
  assert.equal(buyOwnerFurniture(w, 'plant').ok, true);
  assert.equal(buyOwnerFurniture(w, 'plant').ok, true);
  assert.equal(w.money, 870_000);
  assert.deepEqual(w.ownerFurniture?.items, [{ id: 'owned-1', sku: 'plant' }, { id: 'owned-2', sku: 'plant' }]);
});
test('saldo tidak cukup dan gudang penuh tidak mengubah uang', () => {
  const poor = wallet(1);
  assert.equal(buyOwnerFurniture(poor, 'plant').ok, false);
  assert.equal(poor.money, 1);
  const rich = wallet(10_000_000);
  for (let i = 0; i < OWNER_FURNITURE_LIMIT; i++) assert.equal(buyOwnerFurniture(rich, 'bin').ok, true);
  const balance = rich.money;
  assert.equal(buyOwnerFurniture(rich, 'bin').ok, false);
  assert.equal(rich.money, balance);
});
test('jual hanya dari gudang, 50% dan ID tidak digunakan ulang', () => {
  const w = wallet();
  buyOwnerFurniture(w, 'plant');
  w.ownerDecor['owned-1'] = { x: 1, z: 0, turn: 0 };
  assert.equal(sellOwnerFurniture(w, 'owned-1').ok, false);
  delete w.ownerDecor['owned-1'];
  assert.deepEqual(sellOwnerFurniture(w, 'owned-1'), { ok: true, name: 'Monstera terakota', amount: 32500 });
  assert.equal(w.money, 967500);
  assert.equal(sellOwnerFurniture(w, 'owned-1').ok, false);
  buyOwnerFurniture(w, 'bin');
  assert.equal(w.ownerFurniture?.items[0].id, 'owned-2');
});
test('save menyaring barang palsu, duplikat, SKU tidak dikenal, dan pose tanpa kepemilikan', () => {
  const inv = readOwnerFurniture({ nextId: 1, items: [
    { id: 'owned-7', sku: 'plant' }, { id: 'owned-7', sku: 'chair' },
    { id: 'owned-8', sku: 'unknown' }, { id: 'bed', sku: 'plant' }, null,
  ] });
  assert.deepEqual(inv, { nextId: 8, items: [{ id: 'owned-7', sku: 'plant' }] });
  const pose = { x: 1, z: 0, turn: 0 };
  assert.deepEqual(filterOwnedLayout(readLayout({ bed: pose, 'owned-7': pose, 'owned-8': pose }), inv), { bed: pose, 'owned-7': pose });
});
test('karpet tambahan boleh berada di bawah perabot; furnitur solid tidak tumpang tindih', () => {
  const a: Item = { id: 'owned-1', ...OWNER_FURNITURE_CATALOG.plant, x: 1, z: 0, turn: 0 };
  const rug: Item = { id: 'owned-2', ...OWNER_FURNITURE_CATALOG.rug, x: 1, z: 0, turn: 0 };
  assert.equal(placementError(rug, [a], 1), '');
  assert.match(placementError({ ...a, id: 'owned-3' }, [a], 1), /Bertabrakan/);
  assert.match(placementError({ ...a, x: 0, z: 2 }, [], 1), /pintu/);
});

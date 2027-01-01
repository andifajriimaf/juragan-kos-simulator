import test from 'node:test';
import assert from 'node:assert/strict';
import { isWeekly, buyOwnerFurniture, sellOwnerFurniture, readOwnerFurniture, filterOwnedLayout,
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

test('39 SKU reguler dapat dibeli tanpa mengubah harga delapan barang lama', () => {
  assert.equal(Object.keys(OWNER_FURNITURE_CATALOG).length,43);
  let w=wallet(20_000_000),count=0;
  for(const sku of Object.keys(OWNER_FURNITURE_CATALOG) as Array<keyof typeof OWNER_FURNITURE_CATALOG>)
    if (!isWeekly(sku)) {
      if(w.ownerFurniture?.items.length===OWNER_FURNITURE_LIMIT) w=wallet(20_000_000);
      assert.ok(buyOwnerFurniture(w,sku).ok);
      count++;
    }
  assert.equal(count,39);
  assert.equal(OWNER_FURNITURE_CATALOG.plant.price,65000);
  assert.equal(OWNER_FURNITURE_CATALOG.bin.price,25000);
});
test('mount disimpan hanya untuk ID pembelian dan anchor yang valid', () => {
  const pose={x:0,z:0,turn:0};
  const layout=readLayout({bed:{...pose,anchor:'window'},'owned-1':{...pose,anchor:'owned-2'},'owned-3':{...pose,anchor:'fake'}});
  assert.deepEqual(layout.bed,pose);
  assert.equal(layout['owned-1']?.anchor,'owned-2');
  assert.equal(layout['owned-3']?.anchor,undefined);
});
test('elektronik membutuhkan penyangga yang tersedia; dinding memakai titik sah dan unik',()=>{
  const table:Item={id:'owned-1',...OWNER_FURNITURE_CATALOG.desk,x:1,z:0,turn:0};
  const laptop:Item={id:'owned-2',...OWNER_FURNITURE_CATALOG.laptop,x:1,z:0,turn:0,anchor:table.id};
  assert.match(placementError(laptop,[],1),/titik/);
  assert.equal(placementError(laptop,[table],1),'');
  assert.match(placementError({...laptop,id:'owned-3'},[table,laptop],1),/terisi/);
  const clock:Item={id:'owned-4',...OWNER_FURNITURE_CATALOG.wall_clock,x:0,z:0,turn:0,anchor:'left-1'};
  assert.equal(placementError(clock,[],1),'');
  assert.match(placementError({...clock,anchor:'annex-1'},[],1),/titik/);
  assert.equal(placementError({...clock,anchor:'annex-1'},[],2),'');
  const wardrobe:Item={id:'owned-5',...OWNER_FURNITURE_CATALOG.wardrobe,x:-3.12,z:-1.7,turn:0};
  assert.match(placementError(clock,[wardrobe],1),/tinggi/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readLayout, halfWidth, halfDepth, placementError, type Item } from '../src/game/core/ownerDecor.ts';
import { readOwnerLife, awardDecor, roomStats } from '../src/game/core/ownerLife.ts';
import { OWNER_FURNITURE_CATALOG as catalog, type OwnedFurniture } from '../src/game/core/ownerFurniture.ts';
import { snapFurniture, buyCart } from '../src/game/core/ownerDecorTrade.ts';
import { mountChoices } from '../src/game/core/ownerMounts.ts';

const pose={x:1,z:-1,turn:.5};
const table:Item={...catalog.coffeeTable,...pose,id:'owned-1',sku:'coffeeTable'};
const vase:Item={...catalog.vase,...pose,id:'owned-2',sku:'vase',anchor:table.id};
const cart:OwnedFurniture[]=[{id:'owned-1',sku:'coffeeTable'},{id:'owned-2',sku:'vase'}];
const layout=readLayout({'owned-1':pose,'owned-2':vase});

test('putar 45° bertahan, collider mencakup keempat sudut, partisi tetap siku-siku',()=>{
  assert.equal(layout['owned-1']?.turn,.5);
  assert.equal(halfWidth(table),halfDepth(table));
  assert.ok(Math.abs(halfWidth(table)-(.96+.52)*Math.SQRT1_2/2)<1e-8);
  assert.deepEqual(readLayout({'partition-wall-1':pose,'owned-2':{...pose,turn:.25}}),{});
  assert.equal(placementError(vase,[table,vase],1),'');
});

test('keranjang gagal tanpa mengubah saldo, stok atau posisi, lalu berhasil sebagai satu transaksi',()=>{
  const cost=catalog.coffeeTable.price+catalog.vase.price;
  const wallet={money:cost-1,ownerFurniture:{nextId:1,items:[] as OwnedFurniture[]},ownerDecor:{}};
  const before=structuredClone(wallet);
  assert.equal(buyCart(wallet,cart,layout,[table,vase],1).ok,false);
  assert.deepEqual(wallet,before);
  wallet.money=cost;
  assert.equal(buyCart(wallet,cart,layout,[table,vase],1).ok,true);
  assert.equal(wallet.money,0);
  assert.deepEqual(wallet.ownerFurniture.items,cart);
  assert.equal(buyCart(wallet,cart,layout,[table,vase],1).ok,false);
});

test('favorit, warna bagian dan gorden tetap ada saat memuat ulang',()=>{
  const life=readOwnerLife({wishlist:['palm','palm','__proto__'],look:{parts:{'owned-1':[2,3,5]},openCurtains:true,windowFrame:1}});
  assert.deepEqual(life.wishlist,['palm']);
  assert.deepEqual(life.look.parts?.['owned-1'],[2,3,5]);
  assert.deepEqual(readOwnerLife(JSON.parse(JSON.stringify(life))),life);
  const score={...roomStats({},life.look),spa:true,kitchenSet:true};
  assert.equal(awardDecor(life,score),85000);
  assert.equal(awardDecor(life,score),0);
});

test('magnet perabot dapat dimatikan dan lampu gantung memakai posisi unik',()=>{
  const q={...table,turn:0};
  const p:Item={...q,id:'owned-3'};
  assert.equal(snapFurniture(p,1,2.02,-1,[],[q],true,new Set()).x,1.96);
  assert.equal(snapFurniture(p,1,2.02,-1,[],[q],false,new Set()).x,2.02);
  const light:Item={...catalog.pendant,...pose,id:'owned-4',sku:'pendant'};
  const spot=mountChoices(light,[],1)[0];
  const saved=readLayout({'owned-4':spot});
  assert.equal(saved['owned-4']?.anchor,spot.anchor);
  assert.match(placementError({...light,...spot},[{...light,...spot,id:'owned-5'}],1),/terisi/);
});

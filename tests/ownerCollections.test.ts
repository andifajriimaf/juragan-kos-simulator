import assert from 'node:assert/strict';
import test from 'node:test';
import { album,boxPrice,claimGift,mystery,openBox,showcases,stylePatch } from '../src/game/core/ownerCollections.ts';
import { buyOwnerFurniture,OWNER_FURNITURE_CATALOG as products,readOwnerFurniture,resalePrice } from '../src/game/core/ownerFurniture.ts';
import { readLayout,placementError,type Layout } from '../src/game/core/ownerDecor.ts';
import { readLook,readOwnerLife } from '../src/game/core/ownerLife.ts';
import { resolveMount } from '../src/game/core/ownerMounts.ts';
import { snapToRoom } from '../src/game/core/ownerDecorTrade.ts';
import { createInitialState, migrateSave } from '../src/game/save/saveState.ts';

const pose={x:1,z:0,turn:0};
test('Kotak misteri menjual satu item dengan harga tetap tanpa arbitrase atau saldo negatif',()=>{
  const wallet={...createInitialState(),money:boxPrice-1};
  assert.ok(!openBox(wallet).ok);
  assert.equal(wallet.money,boxPrice-1);
  wallet.money=boxPrice*mystery.length;
  mystery.forEach((id,i)=>{
    assert.ok(resalePrice(id)<boxPrice);
    assert.ok(openBox(wallet,()=>i/mystery.length).ok);
    assert.equal(wallet.ownerFurniture?.items.at(-1)?.sku,id);
  });
  assert.equal(wallet.money,0);
  wallet.money=boxPrice;
  wallet.ownerFurniture=readOwnerFurniture({items:Array.from({length:30},(_,i)=>({id:'owned-'+(i+1),sku:'desk'}))});
  assert.ok(!openBox(wallet).ok);
  assert.equal(wallet.money,boxPrice);
});
test('Koleksi memakai stok, pesanan butuh penghuni dan pemasangan, hadiah satu kali',()=>{
  const life=readOwnerLife(),state={...createInitialState(),ownerLife:life,money:3000000,day:1};
  const layout:Layout={};
  for(const sku of showcases['Taman mini'])assert.ok(buyOwnerFurniture(state,sku).ok);
  assert.equal(album(state,layout,1).jadePot,true);
  assert.equal(album(state,layout,1).coralLamp,false);
  for(const p of state.ownerFurniture!.items)layout[p.id]=pose;
  assert.ok(!claimGift(state,life,layout,'coralLamp',false));
  assert.ok(claimGift(state,life,layout,'coralLamp',true));
  assert.ok(claimGift(state,life,layout,'jadePot',true));
  assert.ok(!buyOwnerFurniture(state,'jadePot').ok);
  const loaded=migrateSave(JSON.stringify(state))!;
  assert.ok(!claimGift(loaded,loaded.ownerLife!,layout,'jadePot',true));
  assert.notEqual(album(state,layout,8).request.name,album(state,layout,1).request.name);
});
test('Posisi dua baris aman, rotasi meja dan save mempertahankan inset',()=>{
  const table={...pose,...products.diningTable,id:'owned-1',turn:1} as const;
  const a={...pose,...products.cactus,id:'owned-2',anchor:table.id,inset:-12} as const;
  const b={...a,id:'owned-3',inset:12} as const;
  assert.equal(placementError(b,[table,a],1),'');
  assert.match(placementError({...b,inset:-6},[table,a],1),/terisi/);
  assert.ok(placementError({...b,inset:39},[table,a],1));
  assert.equal(resolveMount(b,[table],1)?.x,1.12);
  assert.equal(readLayout({[b.id]:b})[b.id]?.inset,12);
  assert.equal(readLayout({[b.id]:{...b,inset:Infinity}})[b.id]?.inset,undefined);
});
test('Salin gaya independen, lampu dan nama tervalidasi',()=>{
  const look=readLook({lamps:{'owned-1':[4,3],bed:[7,-2]},automatic:true,names:[{x:0,z:0,name:' Teras '},{name:'X'}],materials:{desk:77}});
  assert.deepEqual(look.lamps,{'owned-1':[4,3]});
  assert.equal(look.automatic,true);
  assert.deepEqual(look.names,[{x:0,z:0,name:'Teras'}]);
  assert.equal(look.materials,undefined);
  const style={tone:3,parts:[1,2,3],finish:5};
  const patch=stylePatch(look,'bed',style);
  style.parts[0]=0;
  assert.equal(patch.parts.bed?.[0],1);
  assert.equal(readLook(patch).materials?.bed,5);
});
test('Magnet L menghubungkan sisi sofa dan menjaga collider independen',()=>{
  const a={...pose,...products.loungeSeat,sku:'loungeSeat',id:'owned-1'} as const;
  const b={...a,id:'owned-2',turn:1} as const;
  const joined=snapToRoom(b,1,1.09,-.91,[],[a]);
  assert.equal(joined.x,a.x);
  assert.equal(joined.z,-.87);
  assert.equal(placementError({...b,...joined},[a],1),'');
});
test('Kipas tidak menembus sisi rumah level 4 dan tidak menghalangi rak tinggi',()=>{
  const fan={...pose,...products.ceilingFan,id:'owned-1',anchor:'ceiling:10:1'} as const;
  assert.ok(!resolveMount(fan,[],4));
  const shelf={...pose,...products.wall_shelf,id:'owned-2',anchor:'back-1'} as const;
  const valid={...fan,anchor:'ceiling:2:1'};
  assert.equal(placementError(valid,[shelf],4),'');
  const panel={...pose,id:'partition-wall-1',x:2,z:1,width:1,depth:.2,solid:true} as const;
  assert.match(placementError(valid,[panel],4),/Plafon/);
});

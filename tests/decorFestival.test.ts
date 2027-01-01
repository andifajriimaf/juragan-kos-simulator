import test from 'node:test';
import assert from 'node:assert/strict';
import { awardContest, contest, kits, matchesProduct } from '../src/game/core/decorFestival.ts';
import { readLook, readOwnerLife, roomStats } from '../src/game/core/ownerLife.ts';
import { buyOwnerFurniture, ROOM_MENUS, seasonalItem, readOwnerFurniture, OWNER_FURNITURE_LIMIT } from '../src/game/core/ownerFurniture.ts';
import { createInitialState, migrateSave } from '../src/game/save/saveState.ts';

test('Paket enam ruangan cocok dengan menu dan filter harga inklusif',()=>{
  assert.deepEqual(Object.keys(kits).sort(),Object.keys(ROOM_MENUS).sort());
  for(const [room,list] of Object.entries(kits)) {
    assert.equal(list?.length,3);
    assert.ok(list?.every(id=>ROOM_MENUS[room].includes(id)));
  }
  assert.ok(matchesProduct('counter','  KABINET ',165000));
  assert.ok(!matchesProduct('counter','kabinet',164999));
  assert.ok(!matchesProduct('counter','kasur',Infinity));
});

test('Rotasi festival tidak mencabut kepemilikan dan hadiah tidak dijual',()=>{
  const state={...createInitialState(),day:1,money:500000};
  assert.deepEqual([1,14,15,28,29].map(seasonalItem),['crescentMat','crescentMat','fireworkMat','fireworkMat','crescentMat']);
  assert.ok(!buyOwnerFurniture(state,'fireworkMat').ok);
  assert.ok(!buyOwnerFurniture(state,'championSeat').ok);
  assert.ok(buyOwnerFurniture(state,'crescentMat').ok);
  state.day=15;
  assert.ok(buyOwnerFurniture(state,'fireworkMat').ok);
  assert.equal(state.money,344000);
  assert.deepEqual(readOwnerFurniture(state.ownerFurniture).items.map(p=>p.sku),['crescentMat','fireworkMat']);
});

test('Kenyamanan menghitung jarak, bukan stok dan jumlah duplikat',()=>{
  const desk={x:0,z:0,turn:0},chair={...desk,z:1};
  const inv=readOwnerFurniture({items:[{id:'owned-1',sku:'chair'}]});
  const score=(z:number)=>roomStats({desk,chair:{...chair,z}},readLook(),inv).score;
  assert.equal(score(1)-score(2),4);
  assert.deepEqual(roomStats({desk,chair,'owned-1':chair},readLook(),inv).corners,['Meja kerja']);
});

test('Hadiah juara maksimal sekali per minggu, aman saat penuh dan setelah muat ulang',()=>{
  const life=readOwnerLife();
  const state={...createInitialState(),ownerLife:life,day:7};
  const base=roomStats({},life.look);
  assert.equal(awardContest(state,life,base),false);
  const s={...base,green:true,score:54};
  assert.equal(contest(7,s).rank,1);
  assert.equal(contest(8,s).rank,2);
  state.ownerFurniture=readOwnerFurniture({items:Array.from({length:OWNER_FURNITURE_LIMIT},(_,i)=>({id:'owned-'+(i+1),sku:'desk'}))});
  assert.equal(awardContest(state,life,s),false);
  state.ownerFurniture.items.pop();
  assert.ok(awardContest(state,life,s));
  const loaded=migrateSave(JSON.stringify(state))!;
  assert.equal(loaded.ownerFurniture?.items.at(-1)?.sku,'championSeat');
  loaded.ownerFurniture!.items.pop();
  assert.equal(awardContest(loaded,loaded.ownerLife!,s),false);
  loaded.day=8;
  assert.ok(awardContest(loaded,loaded.ownerLife!,{...s,cozy:true}));
});

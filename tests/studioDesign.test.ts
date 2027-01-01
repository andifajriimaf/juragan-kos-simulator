import test from 'node:test';
import assert from 'node:assert/strict';
import {readLook,readOwnerLife,type HomeState} from '../src/game/core/ownerLife.ts';
import {designerPrize,matches,rank,readGroups} from '../src/game/core/studioDesign.ts';

test('hadiah Master Interior hanya sekali meski muat ulang',()=>{
  const life=readOwnerLife();
  const wallet={money:1000} as HomeState;
  life.awards=['a','b','c','d','e'];
  assert.equal(designerPrize(wallet,life),false);
  life.wonWeek=1;
  assert.equal(rank(life).label,'Master Interior');
  assert.equal(designerPrize(wallet,life),true);
  assert.equal(designerPrize(wallet,readOwnerLife(life)),false);
  assert.deepEqual(wallet.ownerFurniture?.items,[{id:'owned-1',sku:'trophy'}]);
  assert.equal(wallet.money,1000);
});

test('rekomendasi dan validasi aksesori studio',()=>{
  assert.ok(matches('brewer').includes('cups'));
  assert.ok(!matches('brewer').includes('brewer'));
  const look=readLook({fabric:{sofa:3,bed:4},photos:{'owned-1':null}});
  assert.deepEqual(look.fabric,{sofa:3});
  assert.equal(look.photos,undefined);
  assert.deepEqual(readGroups([{},null,42]),[]);
});

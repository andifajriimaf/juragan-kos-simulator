import { matchesProduct } from '../src/game/core/decorFestival.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { decorChange } from '../src/game/core/homeVisit.ts';
import { activityFor, readLook,readOwnerLife,restAtHome } from '../src/game/core/ownerLife.ts';
import { buyOwnerFurniture,seasonalItems,OWNER_FURNITURE_CATALOG } from '../src/game/core/ownerFurniture.ts';
import {createInitialState} from '../src/game/save/saveState.ts';

test('nama produk unik dan tidak memakai nama file atau ID internal',()=>{
  assert.ok(matchesProduct('tub','bathtub',Infinity));
  assert.ok(matchesProduct('island','pulau dapur',Infinity));
  const names=Object.values(OWNER_FURNITURE_CATALOG).map(p=>p.name);
  assert.equal(new Set(names).size,names.length);
  for(const name of names){
    assert.equal(name,name.trim());
    assert.doesNotMatch(name,/_|\.glb|batu susu|pulau dapur|^sku|undefined/i);
  }
});
test('rotasi dua pasang karpet tetap menjaga koleksi sebelumnya',()=>{
  const state={...createInitialState(),money:500000,day:14};
  assert.deepEqual(seasonalItems(state.day),['crescentMat','ketupatMat']);
  assert.ok(buyOwnerFurniture(state,'ketupatMat').ok);
  state.day++;
  assert.deepEqual(seasonalItems(state.day),['fireworkMat','pineMat']);
  assert.ok(!buyOwnerFurniture(state,'ketupatMat').ok);
  assert.ok(buyOwnerFurniture(state,'pineMat').ok);
  assert.deepEqual(state.ownerFurniture?.items.map(p=>p.sku),['ketupatMat','pineMat']);
  assert.equal(state.money,344000);
});
test('tamu mengingat perubahan aktual dan saklar lampu tersimpan',()=>{
  const look=readLook(),lit=readLook({lamps:{'owned-1':[1,0],'owned-2':[4,1]}});
  assert.equal(decorChange({}, {}, look,look,[]),undefined);
  assert.equal(decorChange({}, {}, look,lit,[]),'light');
  assert.equal(decorChange({}, {'owned-1':{x:0,z:0,turn:0}},look,look,[{id:'owned-1',sku:'brewer'}]),'coffee');
  const restored=readOwnerLife({lastChange:'coffee',look:lit});
  assert.equal(restored.lastChange,'coffee');
  assert.deepEqual(restored.look.lamps,lit.lamps);
  assert.equal(readOwnerLife({lastChange:'constructor'}).lastChange,undefined);
});
test('bonus main komputer sekali sehari termasuk setelah muat ulang',()=>{
  const state={...createInitialState(),day:3,energy:20};
  assert.equal(activityFor('owned-1','monitor'),'play');
  assert.equal(activityFor('owned-2','tub'),'bath');
  assert.ok(restAtHome(state,'play',{})>0);
  state.ownerLife=readOwnerLife(state.ownerLife);
  assert.equal(restAtHome(state,'play',{}),0);
});

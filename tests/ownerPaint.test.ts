import assert from 'node:assert/strict';
import test from 'node:test';
import { readLook, readOwnerLife } from '../src/game/core/ownerLife.ts';
import { motifs } from '../src/game/core/ownerPaintCatalog.ts';
import { buyPaint, wholeRoom } from '../src/game/core/ownerPaint.ts';
import { createInitialState, migrateSave } from '../src/game/save/saveState.ts';

test('Pratinjau dan cat serentak mengganti sisi lama tanpa menyentuh lantai, lampu atau perabot',()=>{
  const initial=readLook({wall:4,sides:{left:3,'partition-wall-1-':2},lamp:1,floor:3,rooms:[{x:1,z:1,finish:1}],colors:{bed:1}});
  for(const m of motifs){
    const next=wholeRoom(initial,m.id);
    assert.equal(next.sides,undefined);
    assert.equal(readLook(next).wall,m.id);
    assert.deepEqual({...next,wall:4,sides:initial.sides},initial);
  }
  assert.equal(initial.sides?.left,3);
  assert.equal(initial.wall,4);
});

test('Satu pembayaran per motif dan penyimpanan. Tolak saldo kurang, nilai rusak dan ID palsu',()=>{
  const state=createInitialState();
  for(const m of motifs){
    for(const amount of [m.price-1,NaN]){
      state.money=amount;
      assert.equal(buyPaint(state,m.id).ok,false);
      assert.equal(state.money,amount);
    }
    state.money=m.price;
    assert.deepEqual(buyPaint(state,m.id),{ok:true,amount:m.price});
    assert.equal(state.money,0);
    state.ownerLife!.look=wholeRoom(state.ownerLife!.look,m.id);
    const loaded=migrateSave(JSON.stringify(state))!;
    assert.equal(loaded.ownerLife?.look.wall,m.id);
    assert.deepEqual(buyPaint(loaded,m.id),{ok:true,amount:0});
  }
  assert.deepEqual(state.ownerLife!.ownedPaint,motifs.map(m=>m.id));
  assert.equal(buyPaint(state,1).ok,false);
  assert.deepEqual(readOwnerLife({ownedPaint:[7,7,100,'8']}).ownedPaint,[7]);
});

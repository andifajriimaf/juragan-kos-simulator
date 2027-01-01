import { snapToRoom } from '../src/game/core/ownerDecorTrade.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { accessError, readLayout, placementError } from '../src/game/core/ownerDecor.ts';
import { readLook, roomStats, restAtHome, readOwnerLife } from '../src/game/core/ownerLife.ts';
import { OWNER_FURNITURE_CATALOG as roomProducts } from '../src/game/core/ownerFurniture.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
const pose={x:0,z:0,turn:0};

test('Semua model pintu, cat sisi dan lantai per ruang masuk penilaian',()=>{
  const look=readLook({sides:{'partition-wall-1+':2},rooms:[{x:1,z:1,finish:3}]});
  for(const door of ['door','wood','glass','arch']){
    const stats=roomStats({'partition-wall-1':pose,['partition-'+door+'-2']:pose},look);
    assert.ok(stats.hasDoor && stats.surfaces);
    assert.equal(stats.styled,2);
  }
  assert.equal(roomStats({},look).styled,1);
  assert.equal(roomStats({},readLook({sides:{back:1}})).styled,1);
});

test('Mandi dan minum masing-masing sekali per hari, termasuk setelah muat ulang',()=>{
  const state={...createInitialState(),energy:10};
  for(const action of ['bath','drink'] as const){
    assert.ok(restAtHome(state,action,{})>0);
    state.ownerLife=readOwnerLife(state.ownerLife);
    assert.equal(restAtHome(state,action,{}),0);
  }
  state.day++;
  assert.ok(restAtHome(state,'bath',{})>0);
});

test('Barang semeja menghormati ukuran dan offset lama',()=>{
  const table={...roomProducts.teaTable,...pose,id:'owned-1'} as const;
  const plant={...roomProducts.miniPot,...pose,id:'owned-2',anchor:table.id} as const;
  const books={...roomProducts.journals,...pose,id:'owned-3',anchor:table.id,offset:-30} as const;
  const items=[table,plant,books];
  assert.equal(placementError(books,items,1),'');
  assert.ok(placementError({...books,offset:-5},items,1));
  assert.ok(placementError({...books,offset:50},items,1));
  assert.equal(readLayout({'owned-3':books})['owned-3']?.offset,-30);
});

test('Jaga akses depan modul dan titik bangun saat kasur berputar',()=>{
  for(const sku of ['stove','loungeSeat','shower','queenBed','bed'] as const){
    const p={...pose,...(sku==='bed'?{width:1.29,depth:2.095,solid:true}:roomProducts[sku]),sku,id:'owned-1',x:1,turn:1} as const;
    assert.equal(accessError([p],1),'');
    const block={...roomProducts.counter,...pose,id:'owned-2',x:1+p.depth/2+.44} as const;
    assert.match(accessError([p,block],1),/akses depan|kaki kasur/);
  }
});

test('Sofa dan kabinet menyambung di kedua orientasi',()=>{
  for(const sku of ['loungeSeat','stove'] as const){
    for(const turn of [0,1]){
      const p={...roomProducts[sku],...pose,x:1.5,id:'owned-1',sku,turn} as const;
      const q={...p,id:'owned-2',sku:sku==='stove'?'sink':sku} as const;
      const x=turn?1.5:1.5+p.width,z=turn?p.width:0;
      assert.deepEqual(snapToRoom(p,1,x+.08,z+.05,[],[q]),{x,z,turn});
    }
  }
});

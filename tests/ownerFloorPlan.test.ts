import test from 'node:test';
import assert from 'node:assert/strict';
import { accessError, readLayout, type Item } from '../src/game/core/ownerDecor.ts';
import { floorPlan, joinStroke, wallStroke } from '../src/game/core/ownerFloorPlan.ts';
import { PARTITIONS } from '../src/game/core/ownerPartitions.ts';
import { readLook, readOwnerLife } from '../src/game/core/ownerLife.ts';
import { createInitialState, migrateSave } from '../src/game/save/saveState.ts';

const panel: Item = {id:'partition-wall-1',solid:true,...PARTITIONS.wall,x:-2.25,z:0,width:2.5,turn:0};
const right: Item = {...panel,id:'partition-wall-2',x:2.25};

test('Tarik tembok pada sumbu terpanjang, batas rumah dan sambungan T',()=>{
  const pose=wallStroke(1,-10,0,10,.1);
  assert.deepEqual(pose,{x:0,z:0,turn:0,span:7});
  const t=joinStroke(wallStroke(1,-2,-2.5,-2,.1),[panel]);
  assert.equal(t.turn,1);
  assert.ok(Math.abs(t.z+t.span/2+.1)<1e-6);
  assert.equal(floorPlan(1,[panel,right]).count,1);
  const rooms=floorPlan(1,[{...panel,...pose,width:pose.span}]);
  assert.equal(rooms.count,2);
  assert.notEqual(rooms.at(0,-1),rooms.at(0,1));
  assert.equal(rooms.at(0,0),-1);
  assert.equal(rooms.at(10,0),-1);
});

test('Empat jenis pintu memisahkan lantai tetapi jalur tetap bisa dilalui',()=>{
  for(const kind of ['door','arch','glass','wood'] as const) {
    const door:Item={...panel,...PARTITIONS[kind],id:`partition-${kind}-1`,x:0};
    const row=[panel,door,right];
    assert.equal(floorPlan(1,row).count,2);
    assert.equal(accessError(row,1),'');
    assert.match(accessError([...row,{...panel,id:'wardrobe',x:0,z:-.55,width:1,depth:.6}],1),/pintu/);
  }
});

test('Sisi dinding, ruang dan lebar jendela tersimpan, ukuran pintu tetap',()=>{
  const state=createInitialState();
  const pose={x:0,z:0,turn:1,span:2.8};
  state.ownerDecor={'partition-window-1':pose};
  const raw={rooms:[{x:1,z:1,finish:5}],sides:{left:2,'partition-window-1+':3,'partition-window-1-':4}};
  const look=readLook(raw);
  assert.deepEqual(look.rooms,raw.rooms);
  assert.deepEqual(look.sides,raw.sides);
  state.ownerLife={...readOwnerLife(state.ownerLife),look};
  const loaded=migrateSave(JSON.stringify(state));
  assert.deepEqual(loaded?.ownerLife?.look,look);
  assert.deepEqual(loaded?.ownerDecor,state.ownerDecor);
  assert.equal(readLayout({'partition-door-1':pose})['partition-door-1']?.span,undefined);
  assert.equal(readLayout({'partition-window-1':{...pose,span:-1}})['partition-window-1']?.span,undefined);
  assert.deepEqual(readLook({rooms:[{x:Infinity,z:1,finish:2}],sides:{left:42,bad:2}}),readLook());
});

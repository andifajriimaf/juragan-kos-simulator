import test from 'node:test';
import assert from 'node:assert/strict';
import { readLayout, placementError, type Item } from '../src/game/core/ownerDecor.ts';
import { resolveMount } from '../src/game/core/ownerMounts.ts';
import { OWNER_FURNITURE_CATALOG } from '../src/game/core/ownerFurniture.ts';
import { PARTITIONS } from '../src/game/core/ownerPartitions.ts';

const photo: Item = { id:'owned-1', ...OWNER_FURNITURE_CATALOG.family_photo,
  x:0,z:0,turn:0,anchor:'back@187,138' };
const panel: Item = { id:'partition-short-1', ...PARTITIONS.short, solid:true,x:2,z:0,turn:1 };

test('Tinggi manual tersimpan dan posisi mengikuti renovasi tanpa mengubah slot lama', () => {
  const saved = readLayout({'owned-1':photo, homeClock:{...photo,anchor:'left@18,202'}});
  assert.equal(saved.homeClock?.anchor,'left@18,202');
  assert.equal(saved['owned-1']?.anchor,photo.anchor);
  for (const house of [1,2,3,4]) {
    const pose = resolveMount({...photo,...saved['owned-1']},[],house);
    assert.equal(pose?.y,1.38);
    assert.equal(pose?.x,1.87);
    assert.equal(resolveMount({...photo,anchor:'left-1'},[],house)?.y,1.48);
  }
  assert.equal(readLayout({'owned-1':{...photo,anchor:'left@12,NaN'}})['owned-1']?.anchor,undefined);
});

test('Dua sisi tembok bisa dihias, pintu, tepi, plafon dan jendela tetap bebas', () => {
  for (const side of ['+','-']) {
    const p = {...photo,anchor:panel.id+side+'@12,146'};
    assert.equal(placementError(p,[panel],1),'');
    assert.equal(resolveMount(p,[panel],1)?.turn,side==='+'?1:3);
    assert.ok(placementError(p,[],1));
  }
  for (const anchor of ['partition-door-1+@0,155',panel.id+'+@45,180','back@0,150','left@0,285','right@500,145','left@-200,130']) {
    assert.ok(placementError({...photo,anchor},[panel],1),anchor);
  }
});

test('Hiasan sejajar boleh disusun vertikal tanpa bertumpuk atau menembus lemari', () => {
  const other: Item = {...photo,id:'owned-2',anchor:'back@190,141'};
  assert.match(placementError(photo,[other],1),/bertumpuk/);
  assert.equal(placementError(photo,[{...other,anchor:'back@190,190'}],1),'');
  const wardrobe: Item = {id:'wardrobe',x:1.9,z:-2.1,width:1,depth:.9,turn:0,solid:true};
  assert.match(placementError(photo,[wardrobe],1),/tinggi/);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import { createInitialState, migrateSave } from '../src/game/save/saveState.ts';
import { buyCatGood, catRoutine, feedHomeCat } from '../src/game/core/homeCat.ts';
import { catRoute } from '../src/world/catRoute.ts';
import { PetRest } from '../src/world/ownerPetRest.ts';
import type { OwnerLayout } from '../src/world/ownerLayout.ts';
import { OWNER_ROOM_ORIGIN_X as x, OWNER_ROOM_ORIGIN_Z as z } from '../src/game/core/ownerRoom.ts';

test('Kucing pulang pukul 18, mangkuk dan kasur tidak tertagih dua kali, makan terpisah dari elus', () => {
  assert.deepEqual([5,6,10.9,11,15.9,16,17.9,18,23].map(catRoutine),
    ['bed','door','door','sofa','sofa','yard','yard','bed','bed']);
  const st = createInitialState();
  st.money = 100000;
  assert.equal(buyCatGood(st, 'bed'), false);
  assert.equal(feedHomeCat(st), false);
  st.hasPetCat = true;
  assert.ok(buyCatGood(st, 'bed'));
  assert.equal(buyCatGood(st, 'bed'), false);
  st.money--;
  assert.equal(buyCatGood(st, 'bowl'), false);
  st.money++;
  assert.ok(buyCatGood(st, 'bowl'));
  assert.equal(st.money, 0);
  assert.ok(feedHomeCat(st));
  const loaded = migrateSave(JSON.stringify(st))!;
  assert.ok(loaded.catBed && loaded.catBowl);
  assert.equal(feedHomeCat(loaded), false);
  assert.equal(loaded.petCatPettedDay, undefined);
  loaded.day++;
  assert.ok(feedHomeCat(loaded));
});

test('Rute kasur melewati celah, tidak menembus sekat di rumah besar', () => {
  const layout = { house: 4, items: [], colliders: [
    { minX:x-1.5, maxX:x-1.4, minZ:z-7, maxZ:z+1.2 },
  ] } as unknown as OwnerLayout;
  const route = catRoute(layout)!;
  const path = route.path(route.door, route.bed);
  assert.ok(path.length > 1);
  assert.ok(path.every(p => p.x < -1.78 || p.x > -1.12 || p.z > 1.48));
  assert.deepEqual(path.at(-1), route.point(route.bed));
});

test('Satu model dan target saat masuk ulang, dekor, sore, dan saat anjing juga dimiliki', () => {
  const st = createInitialState();
  st.hasPetDog = st.hasPetCat = st.catBed = st.catBowl = true;
  st.timeOfDay = 8;
  const rest = new PetRest(), group = new Group(), cat = new Group();
  const layout = { house: 1, items: [], colliders: [], indoorTargets: [] } as unknown as OwnerLayout;
  const poses = new Set<string>();
  cat.userData.petParts = { animation: { step: (pose: string) => poses.add(pose) } };
  const run = () => { for (let i=0; i<300; i++) rest.step(group,layout,cat,st,.05); };
  run();
  assert.deepEqual([...poses], ['Walk','Sit']);
  assert.deepEqual(layout.indoorTargets,[cat]);
  rest.invalidate(true);
  run();
  assert.equal(cat.visible,false);
  assert.equal(layout.indoorTargets.length,0);
  rest.invalidate(false);
  st.timeOfDay = 21;
  run();
  assert.ok(poses.has('Sleep'));
  assert.equal(cat.position.y,.132);
  cat.userData.mealPending = true;
  run();
  assert.ok(poses.has('Play'));
  assert.equal(group.children.length,2);
  rest.step(group,layout,null,st,.05);
  assert.equal(layout.indoorTargets.length,0);
  assert.equal(cat.visible,false);
  rest.leave();
  run();
  assert.deepEqual(layout.indoorTargets,[cat]);
});

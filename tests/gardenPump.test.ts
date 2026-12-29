import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createInitialState } from '../src/game/save/saveState.ts';
import { CAN_CAPACITY, enableGardenField, ensureLeftLotGarden, refillGardenCan,
  syncRainAutoWater, waterGardenPlot } from '../src/game/sideZone/gardenRules.ts';
import { FIELD_CENTER_X, FIELD_GATE_LEFT, GARDEN_FENCE_END, GARDEN_PUMP, LAKE_SHIPPING_BIN } from '../src/game/sideZone/lakeMapLayout.ts';
import { waterAllGardenPlots } from '../src/ui/modals/leftLotGardenModal.ts';
import { GardenFieldDecor } from '../src/world/sideZone/gardenFieldDecor.ts';
import { ShippingBinBuilder } from '../src/world/sideZone/shippingBinBuilder.ts';
import { resolvePlayerCollisions } from '../src/controls/collision.ts';

test('legacy can starts full, persists empty and refills without consuming water on failed actions or rain', () => {
  const state = createInitialState();
  const garden = enableGardenField(state);
  delete garden.waterRemaining;
  assert.equal(ensureLeftLotGarden(state).waterRemaining, CAN_CAPACITY);
  assert.equal(refillGardenCan(state), false);
  garden.fieldLevel = 2;
  for (const plot of garden.plots.slice(0,12)) plot.crop = 'tomat';
  state.weather = 'sunny';
  assert.equal(waterGardenPlot(state,0).ok,true);
  assert.equal(waterGardenPlot(state,0).ok,false);
  assert.equal(garden.waterRemaining,CAN_CAPACITY-1);
  assert.equal(waterAllGardenPlots(state).wateredIndices.length,CAN_CAPACITY-1);
  assert.equal(waterGardenPlot(state,10).ok,false);
  assert.equal(garden.plots[10].wateredToday,false);
  const restored = structuredClone(state);
  assert.equal(ensureLeftLotGarden(restored).waterRemaining,0);
  assert.equal(refillGardenCan(restored),true);
  assert.deepEqual(waterAllGardenPlots(restored).wateredIndices,[10,11]);
  assert.equal(ensureLeftLotGarden(restored).waterRemaining,CAN_CAPACITY-2);
  state.weather = 'rain';
  assert.equal(syncRainAutoWater(state),2);
  assert.equal(garden.waterRemaining,0);
});

test('pump, angled bin and garden routes stay accessible through level changes', () => {
  const scene = new THREE.Scene(), decor = new GardenFieldDecor(), bin = new ShippingBinBuilder();
  scene.add(decor.group,bin.group);
  const state = createInitialState(), bounds = bin.colliders.slice();
  const {x,z} = GARDEN_PUMP;
  assert.equal(decor.pumpTrigger.userData.interactable.kind,'left_lot_water_pump');
  assert.equal(bin.group.rotation.y,LAKE_SHIPPING_BIN.yaw);
  assert.ok(bin.colliders[0].maxX < FIELD_GATE_LEFT);
  assert.ok(bin.colliders[0].minX > GARDEN_FENCE_END);
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(bin.group.children[0]);
  assert.ok(bin.colliders[0].minX <= box.min.x && bin.colliders[0].maxX >= box.max.x);
  assert.ok(bin.colliders[0].minZ <= box.min.z && bin.colliders[0].maxZ >= box.max.z);
  const hits = (x:number,z:number) => resolvePlayerCollisions({x,y:0,z},.25,bounds,state,false);
  for (const level of [1,2,3,4,5,1]) {
    decor.sync(level,scene,bounds);
    assert.equal(bounds.length,level===5 ? 5 : 6);
    assert.ok(hits(x,z) && hits(LAKE_SHIPPING_BIN.x,LAKE_SHIPPING_BIN.z));
    for(let i=0;i<=100;i++) {
      const t=i/100;
      assert.ok(!hits(FIELD_CENTER_X,6-6.65*t));
      assert.ok(!hits(FIELD_CENTER_X-.9*t,4.3));
      assert.ok(!hits(FIELD_CENTER_X-3.4*t,z));
      assert.ok(!hits(x,5.5-2.05*t));
      assert.ok(!hits(-7.05,z-3*t));
    }
  }
  decor.dispose();
  bin.dispose();
});

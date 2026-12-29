import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { canUseLakeBench, getLakeBench, LAKE_BENCHES, LAKE_BOARDWALK_SPANS, LAKE_BENCH_SEAT_TOP, LAKE_BENCH_YAW } from '../src/game/sideZone/lakeBenchLayout.ts';
import { PIER_EAST, PIER_WEST, onLongDeck } from '../src/game/sideZone/pierLayout.ts';
import { getDockWalkableY, DOCK_DECK_Y } from '../src/game/sideZone/gardenAnimState.ts';
import { isInteractionSkipped } from '../src/game/core/interactionRules.ts';
import { interactionUnavailableReason } from '../src/game/core/interactionUnavailable.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { LakeBoardwalk } from '../src/world/sideZone/lakeBoardwalk.ts';
import { lakeDeckBoard } from '../src/world/sideZone/lakeCozyDock.ts';
import { buildRowboat } from '../src/world/sideZone/lakeRowboat.ts';
import { disposeObject3D } from '../src/world/disposeObject.ts';
import { pickTouchInteractable } from '../src/ui/interactions/touchPick.ts';
import { performLakeBenchInteraction, type LakeBenchHost } from '../src/ui/interactions/lakeBench.ts';
import type { InteractableInfo } from '../src/types.ts';

test('both remaining benches are accessible on deck and standing exits into a clear corridor', () => {
  const wood = new THREE.MeshStandardMaterial(), bulb = new THREE.MeshStandardMaterial();
  const walk = new LakeBoardwalk(wood, bulb);
  assert.equal(LAKE_BENCHES.length, 2);
  assert.deepEqual(LAKE_BENCHES.map(b => b.id), ['lake_bench_1', 'lake_bench_4']);
  assert.ok(LAKE_BENCHES[1].z - LAKE_BENCHES[0].z >= 10);
  // Every span keeps its lantern, but only occupied spans have a bench collider.
  assert.equal(walk.furniture.length, LAKE_BOARDWALK_SPANS.length + LAKE_BENCHES.length);
  LAKE_BOARDWALK_SPANS.forEach(([from, to], i) => {
    const mid = (from + to) / 2;
    const bench = getLakeBench('lake_bench_' + i);
    const atMid = walk.furniture.filter(c => c.minZ <= mid && c.maxZ >= mid);
    assert.equal(atMid.length, bench ? 1 : 0, 'no phantom bench collider in span ' + i);
    if (bench) assert.equal(bench.z, mid);
  });
  assert.equal(walk.interactables.length, LAKE_BENCHES.length);
  for (const bench of LAKE_BENCHES) {
    assert.equal(getLakeBench(bench.id), bench);
    assert.ok(onLongDeck(bench.x, bench.z));
    assert.equal(getDockWalkableY(bench.x, bench.z), DOCK_DECK_Y);
    const standX = bench.x + Math.sin(LAKE_BENCH_YAW) * .85;
    assert.ok(onLongDeck(standX, bench.z));
    assert.ok(standX + .3 < PIER_EAST);
    assert.ok(walk.furniture.every(c => standX - .3 > c.maxX || standX + .3 < c.minX || bench.z - .3 > c.maxZ || bench.z + .3 < c.minZ));
    assert.ok(canUseLakeBench(bench,standX,bench.z,false));
    assert.ok(canUseLakeBench(bench,bench.x,bench.z,true));
    assert.ok(!canUseLakeBench(bench,PIER_WEST-.01,bench.z,false));
    assert.ok(!canUseLakeBench(bench,standX,bench.z+1.6,false));
    assert.ok(!canUseLakeBench(bench,standX,bench.z,true));
    const object = walk.interactables.find(o => o.userData.interactable.id === bench.id);
    assert.ok(object);
    assert.equal(object.position.x,bench.x);
    assert.equal(object.position.z,bench.z);
    assert.equal(object.userData.interactable.kind,'lake_bench');
  }
  assert.ok(LAKE_BENCH_SEAT_TOP - DOCK_DECK_Y > .4);
  disposeObject3D(walk.group);
});

test('bench prompts are independent of kos upgrades, and fishing is disabled while seated', () => {
  const state = createInitialState();
  for (const bench of LAKE_BENCHES) {
    const info: InteractableInfo = {id:bench.id,kind:'lake_bench',label:'Duduk di dermaga'};
    const fishing: InteractableInfo = {id:'left_lot_fishing_spot',kind:'left_lot_fishing_spot',label:'Mancing'};
    const probe = {player:{x:bench.x+.85,y:DOCK_DECK_Y,z:bench.z},isSitting:false,carryingPlant:false,ojolReadyForPickup:false};
    assert.equal(isInteractionSkipped(info,state,probe),false);
    assert.equal(isInteractionSkipped(fishing,state,probe),false);
    probe.player.x = bench.x; probe.isSitting = true;
    assert.equal(isInteractionSkipped(info,state,probe),false);
    assert.equal(isInteractionSkipped(fishing,state,probe),true);
    assert.ok(interactionUnavailableReason(fishing,state,probe));
    probe.player.x = PIER_WEST-.1; probe.isSitting = false;
    assert.equal(isInteractionSkipped(info,state,probe),true);
  }
});

test('chamfered deck planks and upgraded rowboat stay low-poly with finite geometry', () => {
  const plank = lakeDeckBoard(2.3,.07,.33);
  assert.equal(plank.getAttribute('position').count/3,28);
  const uv = plank.getAttribute('uv');
  for (const v of uv.array) assert.ok(Number.isFinite(v) && v >= -.00001 && v <= 1.00001);
  plank.dispose();
  const boat = buildRowboat();
  assert.ok(boat.geometry.getAttribute('position').count/3 < 400);
  assert.ok(boat.geometry.getAttribute('color'));
  for (const v of boat.geometry.getAttribute('position').array) assert.ok(Number.isFinite(v));
  disposeObject3D(boat);
});

test('tap bench seats the player facing the water; second tap stands and ignores far targets', () => {
  const bench = LAKE_BENCHES[0];
  const player = {x:bench.x+.85,y:DOCK_DECK_Y,z:bench.z};
  let sitting = false, yaw = 0, rig = false, sitCount = 0;
  const host: LakeBenchHost = {
    playerXZ: () => player,
    isSitting: () => sitting,
    sitDownAt: (x,y,z,rot) => {
      Object.assign(player,{x,y,z}); yaw=rot; sitting=true; sitCount++;
    },
    standUp: () => { sitting=false; player.x += Math.sin(yaw)*.85; },
    setPlayerSitting: (value) => { rig=value; },
    toast: () => {},
  };
  const target: InteractableInfo = {id:bench.id,kind:'lake_bench',label:'Duduk di dermaga'};
  performLakeBenchInteraction(host,target);
  assert.equal(sitting,true);
  assert.equal(rig,true);
  assert.equal(yaw,LAKE_BENCH_YAW);
  assert.equal(player.y,DOCK_DECK_Y);
  assert.equal(player.x,bench.x);
  performLakeBenchInteraction(host,target);
  assert.equal(sitting,false);
  assert.equal(rig,false);
  assert.ok(onLongDeck(player.x,player.z));
  performLakeBenchInteraction(host,{...target,id:LAKE_BENCHES[1].id});
  assert.equal(sitCount,1);
});

test('landscape touch picks the bench from the deck but not across water', () => {
  const walk = new LakeBoardwalk(new THREE.MeshStandardMaterial(),new THREE.MeshStandardMaterial());
  const bench = LAKE_BENCHES[0];
  const camera = new THREE.PerspectiveCamera(40,844/390,.1,50);
  camera.position.set(bench.x+4,5,bench.z+4);
  camera.lookAt(bench.x,.7,bench.z); camera.updateMatrixWorld(true);
  walk.group.updateMatrixWorld(true);
  const hit = walk.interactables[0];
  const projected = hit.getWorldPosition(new THREE.Vector3()).project(camera);
  const px = (projected.x*.5+.5)*844, py = (.5-projected.y*.5)*390;
  const playerPos = new THREE.Vector3(bench.x+.85,DOCK_DECK_Y,bench.z);
  const state = createInitialState();
  const host = {
    interactables: walk.interactables, camera, playerPos, isIsometric:true,
    isInteractableSkipped: (info: InteractableInfo) => isInteractionSkipped(info,state,{
      player:playerPos,isSitting:false,carryingPlant:false,ojolReadyForPickup:false
    }),
  };
  assert.equal(pickTouchInteractable(host,px,py,false,844,390)?.id,bench.id);
  playerPos.x=PIER_WEST-.1;
  assert.equal(pickTouchInteractable(host,px,py,false,844,390),null);
  disposeObject3D(walk.group);
});

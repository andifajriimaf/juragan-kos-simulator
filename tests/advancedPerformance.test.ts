import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import type { AABB } from '../src/world/KosWorld.ts';
import { bindStaticColliderPrefix, nextColliderIndex } from '../src/world/staticColliderIndex.ts';
import { resolvePlayerCollisions } from '../src/controls/collision.ts';
import { resolveNpcColliderPushout } from '../src/world/actorCollision.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { DeferredFrameWork } from '../src/game/core/deferredFrameWork.ts';
import { updateParticleBuffer } from '../src/world/particleBufferUpdate.ts';
import { disposeObject3D, registerOwnedGltfTextures } from '../src/world/disposeObject.ts';

test('indexed static prefix preserves ordered chained pushouts and always checks dynamic suffix', () => {
  const state = createInitialState();
  const boxes: AABB[] = [
    {minX:3.75,maxX:4.15,minZ:-1,maxZ:1},
    {minX:4.18,maxX:4.5,minZ:-1,maxZ:1},
    {minX:4.55,maxX:4.8,minZ:-1,maxZ:1},
  ];
  for (let i=0;i<500;i++) boxes.push({minX:50+i*2,maxX:51+i*2,minZ:20,maxZ:21});
  const dynamic: AABB = {minX:4.8,maxX:5.1,minZ:-1,maxZ:1};
  const indexed = [...boxes,dynamic];
  const reference = [...indexed];
  bindStaticColliderPrefix(boxes,indexed);
  assert.equal(nextColliderIndex(indexed,4,0,.25,10),boxes.length);
  for(const x of [3.6,3.95,4.05,4.2,4.63,4.85,5.15,50.5,99.8,120.1,-15]){
    const a={x,y:0,z:0}, b={...a};
    assert.equal(resolvePlayerCollisions(a,.25,indexed,state),resolvePlayerCollisions(b,.25,reference,state));
    assert.deepEqual(a,b);
  }
  dynamic.minX = 9; dynamic.maxX = 10;
  const a={x:9.1,y:0,z:0},b={...a};
  resolvePlayerCollisions(a,.25,indexed,state);
  resolvePlayerCollisions(b,.25,reference,state);
  assert.deepEqual(a,b);
});

test('NPC index retains exact linear resolution through cell changes and appended colliders', () => {
  const state = createInitialState();
  const boxes: AABB[] = [{minX:3.9,maxX:4.1,minZ:-1,maxZ:1},{minX:4.3,maxX:4.5,minZ:-1,maxZ:1}];
  bindStaticColliderPrefix(boxes);
  boxes.push({minX:8,maxX:8.5,minZ:-1,maxZ:1});
  bindStaticColliderPrefix(boxes);
  for(const x of [3.8,4,4.25,4.45,8.2,10]){
    const a=new THREE.Vector3(x,0,0), b=a.clone();
    resolveNpcColliderPushout(a,boxes,state);
    resolveNpcColliderPushout(b,[...boxes],state);
    assert.deepEqual(a.toArray(),b.toArray());
  }
});

test('heavy work waits only up to its deadline and idle runs immediately', () => {
  const gate=new DeferredFrameWork();
  assert.equal(gate.canRun(100,true,1000),false);
  assert.equal(gate.canRun(1099,true,1000),false);
  assert.equal(gate.canRun(1100,true,1000),true);
  assert.equal(gate.canRun(1110,true,1000),false);
  assert.equal(gate.canRun(1111,false,1000),true);
});

test('particle updates retain capacity and reuse the exact upload range', () => {
  const attr=new THREE.BufferAttribute(new Float32Array(300),3);
  updateParticleBuffer(attr,20);
  assert.equal(attr.count,100);
  const range=attr.updateRanges[0];
  assert.deepEqual(range,{start:0,count:60});
  attr.clearUpdateRanges();
  updateParticleBuffer(attr,Infinity);
  assert.equal(attr.updateRanges[0],range);
  assert.equal(range.count,300);
});

test('only the graph owning an exclusive GLB texture disposes it, not its material clones', () => {
  const tex=new THREE.Texture(), shared=new THREE.Texture();
  shared.userData.shared=true;
  let disposed=0, sharedDisposed=0;
  tex.addEventListener('dispose',()=>{disposed++;});
  shared.addEventListener('dispose',()=>{sharedDisposed++;});
  const root=new THREE.Group();
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial({map:tex,normalMap:shared}));
  root.add(mesh);
  registerOwnedGltfTextures(root);
  const clone=new THREE.Group();
  clone.add(new THREE.Mesh(mesh.geometry.clone(),mesh.material.clone()));
  disposeObject3D(clone);
  assert.equal(disposed,0);
  const container=new THREE.Group();
  container.add(root);
  disposeObject3D(container);
  assert.equal(disposed,1);
  assert.equal(sharedDisposed,0);
});

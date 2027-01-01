import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createInitialState, migrateSave } from '../src/game/save/saveState.ts';
import { ensureStoryProgress } from '../src/story/story.ts';
import { fundProject, projects, villageProgress } from '../src/game/core/villageProjects.ts';
import { syncVillageTrim } from '../src/world/villageProjects.ts';
import { villageCard } from '../src/ui/phone/villageProjects.ts';

function home(level: number) {
  const st = createInitialState();
  ensureStoryProgress(st).claimedChapters = Array.from({length:level-1},(_,i)=>i+1);
  return st;
}

test('Pembangunan otomatis mengikuti level termasuk pada save lama tanpa biaya', () => {
  for (const [i,p] of projects.entries()) {
    const old = home(p.level);
    const st = migrateSave(JSON.stringify(old))!;
    assert.equal(villageProgress(st).stage,i+1);
    assert.equal(st.money, old.money);
    assert.match(villageCard(st),new RegExp(p.title));
    assert.equal(fundProject(st,p.level),undefined);
  }
  assert.equal(villageProgress(home(100)).stage,5);
  assert.doesNotMatch(villageCard(home(100)),/data-village-project/);
});

test('Patungan harus sesuai urutan dan saldo, hanya sekali meski reload', () => {
  const st=home(2);
  st.money=49999;
  assert.equal(fundProject(st,3),undefined);
  st.money=1000000;
  assert.equal(fundProject(st,10),undefined);
  assert.ok(fundProject(st,3));
  assert.equal(fundProject(st,3),undefined);
  assert.equal(st.money,950000);
  const save=migrateSave(JSON.stringify(st))!;
  assert.ok(villageProgress(save).early);
  assert.equal(fundProject(save,10),undefined);
  save.story!.claimedChapters.push(2);
  assert.equal(villageProgress(save).stage,1);
  assert.ok(fundProject(save,10));
  assert.equal(save.money,775000);
});

test('Tidak ada lompatan proyek saat dana tersimpan tidak valid', () => {
  const st=home(1);
  st.villageFundedLevel=40;
  assert.equal(villageProgress(st).stage,0);
  assert.equal(fundProject(st,3),undefined);
  st.money=NaN;
  st.story!.claimedChapters.push(1);
  assert.equal(fundProject(st,3),undefined);
});

test('Pindah save dan sinkronisasi berulang menggunakan satu mesh per map tanpa lampu atau bayangan tambahan', () => {
  for(const [zone,min] of [['kos',1],['market',3],['left_lot',4]] as const){
    const scene=new THREE.Scene();
    syncVillageTrim(scene,zone,min-1);
    assert.equal(scene.children.length,0);
    syncVillageTrim(scene,zone,min);
    const mesh=scene.children[0] as THREE.Mesh;
    assert.ok(mesh.isMesh && mesh.visible);
    assert.equal(mesh.castShadow,false);
    const first=mesh.geometry.drawRange.count;
    for(let i=0;i<10;i++)syncVillageTrim(scene,zone,5);
    assert.equal(scene.children.length,1);
    assert.equal(scene.children[0],mesh);
    if(zone==='kos')assert.ok(mesh.geometry.drawRange.count>first);
    assert.ok(mesh.geometry.attributes.position.count/3<=320);
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
    syncVillageTrim(scene,zone,0);
    assert.equal(mesh.visible,false);
    syncVillageTrim(scene,zone,min);
    assert.equal(mesh.geometry.drawRange.count,first);
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
  }
});

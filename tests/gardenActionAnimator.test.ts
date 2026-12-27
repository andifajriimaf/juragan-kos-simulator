import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GardenActionAnimator } from '../src/world/sideZone/gardenActionAnimator.ts';

test('garden tools batch particles and clear all effects on cancellation', () => {
  const animator = new GardenActionAnimator();
  const player = new THREE.Group();
  const visible = () => {
    const meshes: THREE.Mesh[] = [];
    animator.group.traverseVisible(o=>{ if(o instanceof THREE.Mesh) meshes.push(o); });
    return meshes;
  };
  try {
    for(const kind of ['hoe','plant','water','harvest'] as const) {
      player.position.set(1,0,0);
      animator.trigger(kind,0,0,0,0xffffff,player,'tomat');
      for(let i=0;i<6;i++) animator.update(.1,player);
      assert.equal(visible().length,kind==='water'?3:2);
      player.position.x += 1;
      animator.update(.05,player);
      assert.equal(visible().length,0);
      assert.equal(player.position.y,0);
    }
  } finally { animator.dispose(); }
});

test('six harvest models are distinct and reused on repeat harvests',()=>{
  const animator = new GardenActionAnimator();
  const models = new Set<THREE.BufferGeometry>();
  try {
    for(let pass=0;pass<2;pass++){
      for(const id of ['sawi','tomat','kangkung','wortel','cabai','jagung'] as const){
        animator.trigger('harvest',0,0,0,0xffffff,null,id);
        animator.update(.1);
        const fruit=animator.group.children.find(o=>o instanceof THREE.InstancedMesh && o.visible && o.material instanceof THREE.MeshStandardMaterial);
        assert.ok(fruit instanceof THREE.InstancedMesh);
        models.add(fruit.geometry);
      }
      assert.equal(models.size,6);
    }
  } finally { animator.dispose(); }
});

import { GardenPose } from '../src/world/characters/gardenPose.ts';

test('owner grip follows the moving palm and restores the arm on cancel', () => {
  const player=new THREE.Group(), rig=new THREE.Group(), arm=new THREE.Group();
  const wrist=new THREE.Group(), elbow=new THREE.Group();
  player.add(rig); rig.add(arm); arm.add(elbow); elbow.add(wrist);
  elbow.position.set(-.22,1,.12); wrist.position.set(0,0,.22);
  const pose=new GardenPose(rig,{
    bArmR:arm,bForeR:elbow,bHandR:wrist,bArmL:null,bForeL:elbow,bHandL:wrist,
    bSpine:null,bHead:null,bThighR:null,bThighL:null,bFootR:null,bFootL:null,bShinR:null,bShinL:null,
  }, joint=>{ if(joint===arm) arm.rotation.x=.2; });
  const anim=new GardenActionAnimator();
  try {
    player.position.set(-6,0,2);
    anim.trigger('water',-5,2,1,0xffffff,player);
    for(let i=0;i<6;i++){
      anim.update(.1,player);
      const can=anim.group.children.find(o=>o.visible && o instanceof THREE.Group);
      assert.ok(can);
      const handle=can.localToWorld(new THREE.Vector3(0,.279,-.023));
      assert.ok(handle.distanceTo(pose.right)<1e-6);
    }
    player.position.x+=1;
    anim.update(.05,player);
    assert.ok(Math.abs(arm.rotation.x)<1e-6);
  } finally { anim.dispose(); }
});

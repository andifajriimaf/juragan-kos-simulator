import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { getRigTemplate } from '../src/world/characters/rigTemplate.ts';
import { gestureEnvelope, applySocialGesture } from '../src/world/characters/socialGesturePose.ts';
import { WorldAtmosphereFx } from '../src/world/atmosphereFx.ts';

test('jog is a cached, seamless, distinct in-place clip of the actual owner rig', async () => {
  const bytes = readFileSync('public/models/characters/pemilik-pria.glb');
  const array = Uint8Array.from(bytes);
  const loader = new GLTFLoader().register(() => ({ name: 'testTextures', loadTexture: async () => new THREE.Texture() }));
  const {scene, animations} = await loader.parseAsync(array.buffer, '');
  const bundle = { scene, clips: animations };
  const template = getRigTemplate(bundle, scene);
  const jog = template.clipRun;
  assert.ok(jog && template.clipWalk);
  assert.notEqual(jog, template.clipWalk);
  assert.equal(jog, getRigTemplate(bundle, scene).clipRun);
  assert.ok(jog.duration < template.clipWalk.duration);
  for (const t of jog.tracks) {
    assert.ok(t.values.every(Number.isFinite));
    const size = t.getValueSize();
    for (let i = 0; i < size; i++) assert.ok(Math.abs(t.values[i] - t.values[t.values.length-size+i]) < 0.03);
  }
  const hips = jog.tracks.find(t => t.name === 'Hips.position');
  assert.ok(hips);
  for (let i = 0; i < hips.values.length; i += 3) {
    assert.equal(hips.values[i], hips.values[0]);
    assert.equal(hips.values[i+2], hips.values[2]);
  }
});

test('social gestures have distinct pose commands and eased endpoints', () => {
  assert.equal(gestureEnvelope(0), 0);
  assert.equal(gestureEnvelope(1), 0);
  assert.equal(gestureEnvelope(0.5), 1);
  assert.equal(gestureEnvelope(NaN), 0);
  const joint = new THREE.Object3D();
  const b = { bArmR: joint, bForeR: joint, bHandR: joint, bArmL: joint, bForeL: joint, bHandL: joint };
  const signatures = new Set<string>();
  for (const kind of ['knock','repair','nod','shake','celebrate'] as const) {
    const calls: number[][] = [];
    const pitch = applySocialGesture(kind, .5, b, (_b,_c,x,y,z,w) => calls.push([x,y,z,w]));
    signatures.add(JSON.stringify([calls,pitch]));
    applySocialGesture(kind, 1, b, (_b,_c,_x,_y,_z,w) => assert.equal(w,0));
  }
  assert.equal(signatures.size,5);
});

test('rain splashes and leaves use one instanced batch each, honor season, quality, and off switch', () => {
  const scene = new THREE.Scene();
  const fx = new WorldAtmosphereFx(scene);
  const splash = scene.getObjectByName('rain-splash-pool');
  const leaves = scene.getObjectByName('wind-leaf-pool');
  assert.ok(splash instanceof THREE.InstancedMesh && leaves instanceof THREE.InstancedMesh);
  assert.ok(leaves.material instanceof THREE.MeshBasicMaterial && leaves.material.forceSinglePass);
  fx.update(.1,16,true,false,10,20,'winter');
  assert.equal(splash.count,16);
  const matrix = new THREE.Matrix4();
  splash.getMatrixAt(0,matrix);
  assert.ok(matrix.elements[12] > 0 && matrix.elements[14] > 0);
  fx.setPresetScale(.5);
  fx.update(.1,16,true,false,10,20,'winter');
  assert.equal(splash.count,8);
  fx.update(.1,16,false,false,0,0,'autumn');
  assert.equal(leaves.count,4);
  fx.update(.1,16,false,false,0,0,'winter');
  assert.equal(leaves.count,1);
  fx.update(.1,16,true,false,0,0,'winter',false);
  assert.equal(fx.isSplashVisible(),false);
  fx.update(.1,16,false,false,0,0,'autumn',false);
  assert.equal(fx.isLeavesVisible(),false);
  fx.dispose();
  assert.equal(scene.children.length,0);
});

import { GardenPose } from '../src/world/characters/gardenPose.ts';
test('garden crouch preserves supporting ankle height and restores hip translation', () => {
  const root = new THREE.Group();
  const hips = new THREE.Bone(); hips.position.y = 0.9; root.add(hips);
  const joint = (parent: THREE.Object3D, x: number, y: number) => {
    const child = new THREE.Bone(); child.position.set(x,y,0); parent.add(child); return child;
  };
  const tl = joint(hips,.1,0), tr = joint(hips,-.1,0);
  const sl = joint(tl,0,-.35), sr = joint(tr,0,-.35);
  const fl = joint(sl,0,-.35), fr = joint(sr,0,-.35);
  const al = joint(hips,.2,.3), ar = joint(hips,-.2,.3);
  const el = joint(al,0,-.2), er = joint(ar,0,-.2);
  const hl = joint(el,0,-.2), hr = joint(er,0,-.2);
  const v = new THREE.Vector3();
  const before = fl.getWorldPosition(v).y;
  const pose = new GardenPose(root,{bArmR:ar,bForeR:er,bHandR:hr,bArmL:al,bForeL:el,bHandL:hl,bSpine:null,bHead:null,bThighR:tr,bThighL:tl,bShinR:sr,bShinL:sl,bFootR:fr,bFootL:fl},
    (bone,_child,_x,_y,_z,w=1) => {
      if (bone === tl || bone === tr) bone.rotation.x = -.7*w;
      if (bone === sl || bone === sr) bone.rotation.x = 1.4*w;
    });
  pose.apply('hoe',.5);
  assert.ok(hips.position.y < .9);
  assert.ok(Math.abs(fl.getWorldPosition(v).y-before)<.001);
  assert.ok(Math.abs(fr.getWorldPosition(v).y-before)<.001);
  pose.restore();
  assert.equal(hips.position.y,.9);
  assert.ok(Math.abs(tl.rotation.x) < 1e-6);
});

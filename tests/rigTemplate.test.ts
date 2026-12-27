import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { getRigTemplate } from '../src/world/characters/rigTemplate.ts';
import { computeSkinnedBox3 } from '../src/world/characters/modelUtils.ts';

test('dua juragan berbagi data awal, tetapi pose dan waktu mixer independen', async () => {
  const data = readFileSync('public/models/characters/pemilik-pria.glb', 'latin1');
  const bytes = Uint8Array.from(data, c => c.charCodeAt(0));
  const loader = new GLTFLoader().register(() => ({
    name: 'testTextures', loadTexture: async () => new THREE.Texture(),
  }));
  const { scene, animations } = await loader.parseAsync(bytes.buffer, '');
  const bundle = { scene, clips: animations };
  const first = clone(scene);
  const second = clone(scene);
  assert.ok(first instanceof THREE.Group && second instanceof THREE.Group);
  const template = getRigTemplate(bundle, first);
  const walk = template.clipWalk;
  assert.ok(walk && template.explicitIdle);
  assert.ok(!animations.includes(walk));
  assert.ok(template.box.equals(computeSkinnedBox3(second)));
  const mixer = new THREE.AnimationMixer(first);
  const other = new THREE.AnimationMixer(second);
  mixer.clipAction(walk).play();
  const action = other.clipAction(walk).play();
  mixer.update(0.2);
  assert.equal(action.time, 0);
  assert.equal(getRigTemplate(bundle, second), template);
  mixer.stopAllAction();
  mixer.uncacheRoot(first);
  other.update(0.1);
  assert.ok(action.time > 0);
  assert.notEqual(getRigTemplate({ scene, clips: animations }, second), template);
});

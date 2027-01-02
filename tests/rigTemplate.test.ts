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

for (const model of ['pria', 'wanita']) {
  test(`langkah pemilik ${model} lebih rapat tanpa silang atau mengubah lari dan diam`, async () => {
    const modelUrl = `./models/characters/pemilik-${model}.glb?v=4`;
    const bytes = Uint8Array.from(readFileSync(`public/models/characters/pemilik-${model}.glb`));
    const loader = new GLTFLoader().register(() => ({
      name: 'testTextures', loadTexture: async () => new THREE.Texture(),
    }));
    const { scene, animations: clips } = await loader.parseAsync(bytes.buffer, '');
    const bundle = { scene, clips, modelUrl };
    const owner = getRigTemplate(bundle, scene);
    const npc = getRigTemplate({ scene, clips, modelUrl: 'warga.glb' }, scene);
    assert.equal(getRigTemplate(bundle, scene), owner);
    assert.deepEqual(owner.clipRun?.tracks, npc.clipRun?.tracks);
    assert.deepEqual(owner.explicitIdle?.tracks, npc.explicitIdle?.tracks);
    assert.ok(owner.clipWalk && npc.clipWalk);
    assert.equal(owner.clipWalk.duration, npc.clipWalk.duration);
    const hips = (clip: THREE.AnimationClip) => clip.tracks.find(t => t.name === 'Hips.position')!.values;
    const original = hips(npc.clipWalk);
    const adjusted = hips(owner.clipWalk);
    for (let i = 0; i < original.length; i++) {
      assert.ok(Math.abs(adjusted[i] - original[i] * (i % 3 === 0 ? 0.7 : 1)) < 1e-6);
    }
    function widths(clip: THREE.AnimationClip) {
      const rig = clone(scene);
      const mixer = new THREE.AnimationMixer(rig);
      mixer.clipAction(clip).play();
      const left = rig.getObjectByName('LeftFoot')!;
      const right = rig.getObjectByName('RightFoot')!;
      return Array.from({ length: 104 }, (_, i) => {
        mixer.setTime(clip.duration * i / 104);
        return left.getWorldPosition(new THREE.Vector3()).x - right.getWorldPosition(new THREE.Vector3()).x;
      });
    }
    const before = widths(npc.clipWalk);
    const after = widths(owner.clipWalk);
    assert.ok(after.every((width, i) => width > 0.14 && width < before[i] - 0.04));
  });
}

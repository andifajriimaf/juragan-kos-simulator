import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { createPetAnimation } from '../src/world/petAnimation.ts';

for (const name of ['cat_oyen', 'pug_dog']) {
  test(name + ' has the animated pet rig and self-contained clips', () => {
    const bytes: Uint8Array = readFileSync('public/models/pets/' + name + '.glb');
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const decoder = new TextDecoder();
    assert.equal(decoder.decode(bytes.subarray(0, 4)), 'glTF');
    assert.equal(view.getUint32(8, true), bytes.length);
    const data = JSON.parse(decoder.decode(bytes.subarray(20, 20 + view.getUint32(12, true))));
    for (const bone of ['leg_fl', 'leg_fr', 'leg_bl', 'leg_br', 'tail']) {
      assert.ok(data.nodes.some((node: { name: string }) => node.name === bone));
    }
    assert.equal(data.skins.length, 1);
    assert.equal(data.buffers[0].uri, undefined);
    for (const pose of ['Idle', 'Walk', 'Play', 'Sit', 'Sleep']) {
      assert.ok(data.animations.find((a: { name: string }) => a.name === pose)?.channels.length);
    }
  });
}

test('pet clips advance continuously, change speed and release bindings', () => {
  const model = new THREE.Group();
  const clips = ['Idle', 'Walk', 'Play', 'Sit', 'Sleep'].map((pose, i) =>
    new THREE.AnimationClip(pose, 2, [
      new THREE.NumberKeyframeTrack('.position[x]', [0, 2], [i, i + 2]),
    ])
  );
  assert.equal(createPetAnimation(model, clips.slice(1)), undefined);
  const animation = createPetAnimation(model, clips);
  assert.ok(animation);
  animation.step('Idle', 0.25);
  animation.step('Idle', 0.25);
  assert.equal(model.position.x, 0.5);
  animation.step('Walk', 0.25, 2);
  assert.equal(model.position.x, 2);
  animation.dispose();
  assert.equal(model.position.x, 0);
});

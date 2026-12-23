import { describe, it, test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FeedbackSystem } from '../src/world/feedback.ts';

describe('FeedbackSystem object pooling & lifecycle', () => {
  it('reuses pooled meshes/materials across bursts without growing unboundedly', () => {
    const scene = new THREE.Scene();
    const fb = new FeedbackSystem();
    const origin = new THREE.Vector3(0, 0, 0);

    assert.deepEqual(fb.getStats(), { active: 0, pooled: 12 });

    fb.spawn(scene, origin, 'cash', true);
    assert.deepEqual(fb.getStats(), { active: 6, pooled: 6 });
    assert.equal(scene.children.length, 6);

    // Advance past max particle life (0.97s)
    fb.update(1.2, scene);
    assert.deepEqual(fb.getStats(), { active: 0, pooled: 12 });
    assert.equal(scene.children.length, 0);

    // Second burst reuses the pooled instances cleanly
    fb.spawn(scene, origin, 'heart', false);
    assert.deepEqual(fb.getStats(), { active: 12, pooled: 0 });
    fb.update(1.2, scene);
    assert.deepEqual(fb.getStats(), { active: 0, pooled: 12 });

    // dispose clears both active & pooled entries
    fb.spawn(scene, origin, 'dust', true);
    fb.dispose(scene);
    assert.deepEqual(fb.getStats(), { active: 0, pooled: 0 });
    assert.equal(scene.children.length, 0);
  });
});

test('F6-07: FeedbackSystem.spawn menghormati skala preset grafis tanpa menambah pool', () => {
  const scene = new THREE.Scene();
  const fb = new FeedbackSystem();
  const origin = new THREE.Vector3(0, 0, 0);
  fb.spawn(scene, origin, 'cash', false, 0.45);
  const lowCount = fb.getStats().active;
  assert.ok(lowCount >= 2 && lowCount < 12, `hemat harus lebih sedikit dari 12, aktual=${lowCount}`);
  fb.update(1.2, scene);
  fb.dispose(scene);
  assert.deepEqual(fb.getStats(), { active: 0, pooled: 0 });
});

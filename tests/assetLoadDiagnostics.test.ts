import test from 'node:test';
import assert from 'node:assert/strict';
import { LoadingManager } from 'three';
import { trackAssetLoads } from '../src/world/assetLoadDiagnostics.ts';

test('GLTF lifecycle waits for fetch, parse and blob texture, even for the same URL', () => {
  const manager = new LoadingManager();
  let now = 100;
  let completed = 0;
  manager.onLoad = () => { completed++; };
  const snapshot = trackAssetLoads(manager, () => now);
  manager.itemStart('motor_sport.glb'); // GLTF parse
  manager.itemStart('motor_sport.glb'); // FileLoader fetch
  manager.itemStart('blob:texture');
  assert.equal(snapshot().totalStarted, 3);
  manager.itemEnd('motor_sport.glb');
  assert.deepEqual(snapshot().pending, [{ url: 'motor_sport.glb', count: 1 }, { url: 'blob:texture', count: 1 }]);
  manager.itemEnd('blob:texture');
  assert.deepEqual(snapshot().pending, [{ url: 'motor_sport.glb', count: 1 }]);
  now = 200;
  manager.itemEnd('motor_sport.glb');
  assert.deepEqual(snapshot().pending, []);
  assert.equal(snapshot().lastActivityMs, 200);
  assert.equal(completed, 1);
});

test('real missing assets and imbalanced lifecycle remain visible, not silently passed', () => {
  const manager = new LoadingManager();
  const snapshot = trackAssetLoads(manager);
  manager.itemStart('broken.glb');
  manager.itemError('broken.glb');
  assert.deepEqual(snapshot().errors, ['broken.glb']);
  assert.equal(snapshot().pending.length, 1);
  manager.itemEnd('broken.glb');
  assert.deepEqual(snapshot().pending, []);
  assert.deepEqual(snapshot().errors, ['broken.glb']);
  manager.itemEnd('unknown.glb');
  assert.deepEqual(snapshot().unmatchedEnds, ['unknown.glb']);
});

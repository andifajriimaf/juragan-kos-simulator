import test from 'node:test';
import assert from 'node:assert/strict';
import { LoadingManager } from 'three';
import { trackAssetLoads } from '../src/world/assetLoadDiagnostics.ts';
import { mapAssetProgress, waitForMapAssets, warmMapShaders, withMapBuildDeadline } from '../src/world/mapAssetReadiness.ts';

test('map progress includes already pending requests and newly discovered textures', () => {
  const manager = new LoadingManager();
  const snapshot = trackAssetLoads(manager);
  manager.itemStart('tree.glb');
  const start = snapshot();
  manager.itemStart('texture.webp');
  manager.itemEnd('tree.glb');
  assert.deepEqual(mapAssetProgress(start, snapshot()), { loaded: 1, total: 2, errors: [] });
  manager.itemEnd('texture.webp');
  assert.equal(mapAssetProgress(start, snapshot()).loaded, 2);
});

test('map does not unlock while GLTF is parsing, then settles after nested texture load', async () => {
  const manager = new LoadingManager();
  const snapshot = trackAssetLoads(manager);
  const start = snapshot();
  manager.itemStart('model.glb');
  let done = false;
  const waiting = waitForMapAssets(start, () => {}, new AbortController().signal, snapshot, 2000)
    .then(result => { done = true; return result; });
  manager.itemStart('blob:texture');
  manager.itemEnd('model.glb');
  await new Promise(resolve => setTimeout(resolve, 100));
  assert.equal(done, false);
  manager.itemEnd('blob:texture');
  assert.deepEqual(await waiting, { loaded: 2, total: 2, errors: [] });
});

test('timeout or disposal rejects instead of unlocking an unfinished map', async () => {
  const manager = new LoadingManager();
  const snapshot = trackAssetLoads(manager);
  const start = snapshot();
  manager.itemStart('stalled.glb');
  const timedOut = await waitForMapAssets(start, () => {}, new AbortController().signal, snapshot, 20).catch((err: unknown) => err);
  assert.equal(timedOut instanceof Error && timedOut.message.includes('timed out'), true);
  const abort = new AbortController();
  abort.abort();
  const cancelled = await waitForMapAssets(start, () => {}, abort.signal, snapshot).catch((err: unknown) => err);
  assert.equal(cancelled instanceof DOMException && cancelled.name === 'AbortError', true);
});

test('optional failures are reported after the actual lifecycle completes', async () => {
  const manager = new LoadingManager();
  const snapshot = trackAssetLoads(manager, () => Date.now() - 1000);
  const start = snapshot();
  manager.itemStart('broken.glb');
  manager.itemError('broken.glb');
  manager.itemEnd('broken.glb');
  assert.deepEqual(await waitForMapAssets(start, () => {}, new AbortController().signal, snapshot), {
    loaded: 1, total: 1, errors: ['broken.glb'],
  });
});

test('shader failure and cancellation cannot lock a transition', async () => {
  await warmMapShaders(() => Promise.reject(new Error('compile')), new AbortController().signal);
  const abort = new AbortController();
  const pending = warmMapShaders(() => new Promise(() => {}), abort.signal);
  abort.abort();
  await pending;
});

test('stalled map code import is bounded and cannot hold the transition indefinitely', async () => {
  const result = await withMapBuildDeadline(() => new Promise(() => {}), new AbortController().signal, 10)
    .catch((err: unknown) => err);
  assert.equal(result instanceof Error && result.message.includes('timed out'), true);
});

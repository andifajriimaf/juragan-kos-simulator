import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AsyncLoadCache } from '../src/world/asyncLoadCache.ts';
import { runGameBoot } from '../src/ui/bootFailure.ts';

test('boot gagal memanggil error handler bukan meneruskan startup', () => {
  const error = Error('WebGL unavailable');
  let received: unknown;
  runGameBoot(() => { throw error; }, value => { received = value; });
  assert.equal(received, error);
  received = undefined;
  runGameBoot(() => {}, value => { received = value; });
  assert.equal(received, undefined);
});

test('GLB cache deduplikasi sukses dan buang kegagalan supaya bisa retry', async () => {
  let attempts = 0;
  const cache = new AsyncLoadCache(async () => {
    attempts++;
    if (attempts === 1) throw Error('network');
    return 'loaded';
  }, 2, next => next());
  const first = cache.get('a');
  assert.equal(cache.get('a'), first);
  let failed = false;
  try { await first; } catch { failed = true; }
  assert.equal(failed, true);
  assert.equal(await cache.get('a'), 'loaded');
  assert.equal(await cache.get('a'), 'loaded');
  assert.equal(attempts, 2);
});

test('slot GLB yang sudah dijadwalkan tidak dapat direbut request baru', async () => {
  const scheduled: (() => void)[] = [];
  const finish = new Map<string, (value: string) => void>();
  const cache = new AsyncLoadCache<string>(key => new Promise(resolve => finish.set(key, resolve)), 2, next => scheduled.push(next));
  const a = cache.get('a');
  const b = cache.get('b');
  const c = cache.get('c');
  await Promise.resolve();
  assert.deepEqual([...finish.keys()], ['a', 'b']);
  finish.get('a')?.('a');
  await a;
  const d = cache.get('d');
  await Promise.resolve();
  assert.deepEqual([...finish.keys()], ['a', 'b']);
  scheduled.shift()?.();
  await Promise.resolve();
  assert.deepEqual([...finish.keys()], ['a', 'b', 'c']);
  finish.get('b')?.('b');
  await b;
  scheduled.shift()?.();
  await Promise.resolve();
  finish.get('c')?.('c');
  finish.get('d')?.('d');
  assert.deepEqual(await Promise.all([c, d]), ['c', 'd']);
});

test('render loop tidak mengubah preset, benchmark membaca preset eksplisit', () => {
  const main = readFileSync('src/main.ts', 'utf8');
  const animate = main.slice(main.indexOf('private animate ='), main.indexOf('private _gameClockTickHost'));
  assert.doesNotMatch(animate, /applyGraphicsPreset\(/);
  const bench = readFileSync('scripts/phase2-benchmark.mjs', 'utf8');
  assert.match(bench, /--preset=/);
  assert.match(bench, /applyGraphicsPreset\(preset, false, false\)/);
});

test('slot manual tidak menyalin autosave lama dari debounce', () => {
  const settings = readFileSync('src/ui/modals/settingsModal.ts', 'utf8');
  assert.match(settings, /host\.flushSaveNow\(\) && saveToSlot\(/);
});

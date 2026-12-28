// Run: node scripts/asset-cache-regression.mjs
// Execute the same worker code against a deterministic CacheStorage/network fake.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash, webcrypto } from 'node:crypto';
import vm from 'node:vm';

const original = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
const scopeUrl = 'https://test.invalid/dev/';
const shell = '<!doctype html><title>Game</title>';
const storage = new Map();
const downloads = new Map();
const network = new Map([['index.html', shell], ['models/a.glb', 'asset-a'], ['models/b.glb', 'asset-b']]);
const pathOf = req => new URL(typeof req === 'string' ? req : req.url).pathname.slice('/dev/'.length);
const keyOf = req => typeof req === 'string' ? req : req.url;
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const entry = bytes => ({ sha256: hash(bytes), bytes: Buffer.byteLength(bytes) });
let offline = false;
const cacheStorage = {
  async keys() { return [...storage.keys()]; },
  async delete(name) { return storage.delete(name); },
  async match(req) {
    for (const values of storage.values()) if (values.has(keyOf(req))) return values.get(keyOf(req)).clone();
  },
  async open(name) {
    if (!storage.has(name)) storage.set(name, new Map());
    const values = storage.get(name);
    return {
      async match(req) { return values.get(keyOf(req))?.clone(); },
      async put(req, response) {
        // Fully drain the response, matching CacheStorage's write semantics.
        values.set(keyOf(req), new Response(await response.arrayBuffer(), { status: response.status, headers: response.headers }));
      },
      async add() { /* Optional preload not relevant to fixture. */ },
      async keys() { return [...values.keys()].map(url => new Request(url)); },
      async delete(req) { return values.delete(keyOf(req)); },
    };
  },
};

function worker(version, manifest) {
  const handlers = new Map();
  const self = {
    registration: { scope: scopeUrl },
    clients: { claim: async () => {} },
    skipWaiting() {},
    addEventListener(type, listener) { handlers.set(type, listener); },
  };
  const code = original
    .replace("const APP_CACHE = 'juragan-kos-app-v335';", `const APP_CACHE = '${version}';`)
    .replace('const ASSET_MANIFEST = {};', 'const ASSET_MANIFEST = ' + JSON.stringify(manifest) + ';')
    .replace("const APP_SHELL_HASH = '';", `const APP_SHELL_HASH = '${hash(shell)}';`);
  vm.runInNewContext(code, {
    self, URL, Request, Response, crypto: webcrypto, caches: cacheStorage,
    setTimeout: fn => setTimeout(fn, 0),
    fetch: async req => {
      const path = pathOf(req);
      downloads.set(path, (downloads.get(path) ?? 0) + 1);
      if (offline) throw new Error('offline');
      return network.has(path) ? new Response(network.get(path)) : new Response('not found', { status: 404 });
    },
  });
  return {
    async lifecycle(type) {
      let task;
      handlers.get(type)({ waitUntil: p => { task = p; } });
      await task;
    },
    async request(path) {
      let result; const tasks = [];
      handlers.get('fetch')({
        request: new Request(scopeUrl + path), respondWith: p => { result = p; }, waitUntil: p => tasks.push(p),
      });
      const response = await result;
      await Promise.all(tasks);
      return response;
    },
    async navigate() {
      let result;
      handlers.get('fetch')({ request: { method: 'GET', url: scopeUrl, headers: new Headers(), mode: 'navigate' }, respondWith: p => { result = p; } });
      return result;
    },
  };
}

const v1 = worker('v1', { 'models/a.glb': entry('asset-a'), 'models/b.glb': entry('asset-b') });
await v1.lifecycle('install'); await v1.lifecycle('activate');
const pair = await Promise.all([v1.request('models/a.glb'), v1.request('models/a.glb')]);
assert.equal(await pair[0].text(), 'asset-a');
assert.equal(await pair[1].text(), 'asset-a');
assert.equal(downloads.get('models/a.glb'), 1);
assert.equal(await (await v1.request('models/b.glb')).text(), 'asset-b');
offline = true;
assert.equal(await (await v1.request('models/a.glb')).text(), 'asset-a');
assert.equal(await (await v1.navigate()).text(), shell);
offline = false;
network.set('models/b.glb', 'updated-b');
await cacheStorage.open('other-app-cache');
const v2 = worker('v2', { 'models/a.glb': entry('asset-a'), 'models/b.glb': entry('updated-b') });
await v2.lifecycle('install'); await v2.lifecycle('activate');
assert.ok(storage.has('other-app-cache'));
assert.equal(await (await v2.request('models/a.glb')).text(), 'asset-a');
assert.equal(downloads.get('models/a.glb'), 1);
assert.equal(await (await v2.request('models/b.glb')).text(), 'updated-b');
assert.equal(downloads.get('models/b.glb'), 2);
const v3 = worker('v3', { 'models/a.glb': entry('asset-a'), 'models/b.glb': entry('new-b-is-not-on-server') });
await v3.lifecycle('install'); await v3.lifecycle('activate');
assert.equal((await v3.request('models/b.glb')).status, 503);
assert.equal(downloads.get('models/b.glb'), 4, 'corrupt response must retry exactly once');
assert.equal(await (await v3.request('models/a.glb')).text(), 'asset-a');
network.set('models/b.glb', 'new-b-is-not-on-server');
assert.equal(await (await v3.request('models/b.glb')).text(), 'new-b-is-not-on-server');
assert.equal((await v3.request('models/missing.glb')).status, 404);
console.log('PASS asset-cache: dedupe, offline, versioned per-file reuse, integrity, retry, scope isolation, recovery.');

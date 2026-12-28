const APP_CACHE = 'juragan-kos-app-v337';
const ASSET_MANIFEST = {};
const APP_SHELL_HASH = '';
const CORE_ASSETS = ['./favicon.svg', './manifest.json', './juragan-kampung.webp', './title-courtyard.webp', './intro/fredoka-latin-700-normal.woff2', './apple-touch-icon.png?v=7', './icon-192.png?v=7', './icon-512.png?v=7'];
const scope = new URL(self.registration.scope);
const cachePrefix = 'juragan-kos-scope-' + encodeURIComponent(scope.pathname) + '-';
const shellCacheName = cachePrefix + APP_CACHE;
const contentCacheName = cachePrefix + 'content-v1';
const shellUrl = new URL('index.html', scope).href;
const RETRY_DELAY_MS = 350;
const pendingContent = new Map();
const PREFETCH_FILES = ['models/props/cozy-trees-v3.glb', 'models/market-v4/shops.glb'];

function relativePath(url) {
  return decodeURIComponent(url.pathname.slice(scope.pathname.length));
}

function assetEntry(url) {
  try { const path = relativePath(url); return Object.hasOwn(ASSET_MANIFEST, path) ? ASSET_MANIFEST[path] : undefined; }
  catch { return undefined; }
}

function contentKey(url, entry) {
  const key = new URL(url.href);
  key.searchParams.set('__kos_content', entry.sha256);
  return key.href;
}

async function validResponse(response, entry) {
  if (!response?.ok || response.type === 'opaque') return false;
  if (!entry) return true;
  try {
    const bytes = await response.clone().arrayBuffer();
    if (bytes.byteLength !== entry.bytes) return false;
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const hex = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
    return hex === entry.sha256;
  } catch { return false; }
}

function unavailable() {
  return new Response('Aset belum tersedia. Coba lagi saat online.', { status: 503 });
}

async function fetchVerified(request, entry) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(request, { cache: 'no-cache' });
      if (response.ok && await validResponse(response, entry)) return response;
      if (!response.ok && response.status !== 408 && response.status !== 429 && response.status < 500) return response;
    } catch { /* Retry once on connection failure. */ }
    if (attempt === 0) await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS));
  }
  return unavailable();
}

async function loadContent(request, url, entry) {
  const key = contentKey(url, entry);
  let cache;
  try {
    cache = await caches.open(contentCacheName);
    const cached = await cache.match(key);
    if (cached) return cached;
    // Upgrade from a legacy cache without downloading unchanged data. Never
    // adopt bytes until their content hash has been verified.
    const legacy = await caches.match(request);
    if (legacy && await validResponse(legacy, entry)) {
      await cache.put(key, legacy.clone()).catch(() => {});
      return legacy;
    }
  } catch { /* Storage unavailable: network remains usable. */ }
  const response = await fetchVerified(request, entry);
  if (cache && response.ok) await cache.put(key, response.clone()).catch(() => {});
  return response;
}

async function getContent(request, url, entry) {
  const key = contentKey(url, entry);
  let pending = pendingContent.get(key);
  if (!pending) {
    pending = loadContent(request, url, entry).finally(() => pendingContent.delete(key));
    pendingContent.set(key, pending);
  }
  return (await pending).clone();
}

async function getAppAsset(request, event) {
  let cache;
  try {
    cache = await caches.open(shellCacheName);
    const cached = await cache.match(request);
    if (cached) return cached;
  } catch { /* CacheStorage unavailable. */ }
  const response = await fetchVerified(request);
  if (cache && response.ok) event.waitUntil(cache.put(request, response.clone()).catch(() => {}));
  return response;
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(shellCacheName);
    const response = await fetch(shellUrl, { cache: 'reload' });
    if (!response.ok) throw new Error('App shell unavailable');
    if (APP_SHELL_HASH) {
      const bytes = await response.clone().arrayBuffer();
      if (!await validResponse(response, { bytes: bytes.byteLength, sha256: APP_SHELL_HASH })) {
        throw new Error('App shell version mismatch');
      }
    }
    await cache.put(shellUrl, response);
    // Optional artwork failure must not discard the valid app shell.
    await Promise.allSettled(CORE_ASSETS.map(path => cache.add(new URL(path, scope).href)));
  })());
});

self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
  else if (event.data?.type === 'PREFETCH_MAP_ASSETS') {
    event.waitUntil((async () => {
      for (const path of PREFETCH_FILES) {
        const url = new URL(path, scope);
        const entry = assetEntry(url);
        if (entry) {
          const response = await getContent(new Request(url), url, entry);
          void response.body?.cancel().catch(() => {});
        }
      }
    })().catch(() => {}));
  }
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith(cachePrefix) && k !== shellCacheName && k !== contentCacheName).map(k => caches.delete(k)));
    const content = await caches.open(contentCacheName);
    for (const request of await content.keys()) {
      const url = new URL(request.url);
      const entry = assetEntry(url);
      if (!entry || url.searchParams.get('__kos_content') !== entry.sha256) await content.delete(request);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  if (scope.pathname === '/' && /^\/(?:dev|test)\//.test(url.pathname)) return;

  // Serve the installed shell until a new verified worker is activated.
  // Never replace a failed model/module request with index.html.
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const cached = await (await caches.open(shellCacheName)).match(shellUrl);
        if (cached) return cached;
      } catch { /* Network fallback. */ }
      return fetchVerified(req);
    })());
    return;
  }
  const entry = assetEntry(url);
  if (entry) {
    event.respondWith(getContent(req, url, entry));
    return;
  }
  if (/\.(?:js|css|png|jpg|jpeg|webp|mp4|svg|woff2?|wasm|ktx2|bin|gltf|glb|fbx)$/i.test(url.pathname)) {
    event.respondWith(getAppAsset(req, event));
  }
});

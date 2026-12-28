const APP_CACHE = 'juragan-kos-app-v335';
const MODELS_CACHE = 'juragan-kos-models-v86';
const STATIC_CACHE = 'juragan-kos-static-v1';
const CORE_ASSETS = ['./', './index.html', './manifest.json', './juragan-kampung.webp', './title-courtyard.webp', './intro/fredoka-latin-700-normal.woff2', './apple-touch-icon.png?v=6', './apple-touch-icon-120.png?v=6', './apple-touch-icon-152.png?v=6', './apple-touch-icon-167.png?v=6', './icon-192.png?v=6', './icon-512.png?v=6', './icon-512-maskable.png?v=6'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(APP_CACHE)
      .then((cache) => cache.addAll(CORE_ASSETS).catch(() => {}))
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== APP_CACHE && k !== MODELS_CACHE && k !== STATIC_CACHE)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Subpath environments (/dev/, /test/) have their OWN service-worker scope. The root
  // SW must never intercept them: its offline fallback would serve the ROOT index.html,
  // whose hashed assets do not exist under the subpath (unstyled page).
  const scopePath = new URL(self.registration.scope).pathname;
  const swIsSubpath = /\/(?:dev|test)\/$/.test(scopePath);
  if (!swIsSubpath && /\/(?:dev|test)\//.test(url.pathname)) return;

  // Separate persistent cache for 3D models (~28 MB, WebP-compressed) so code-only deploys never re-download them
  const isModelAsset =
    url.pathname.includes('/models/') ||
    /\.(?:glb|fbx)$/i.test(url.pathname);

  // Textures & portraits juga jarang berubah, tapi beda dari model: dipisah supaya update kode
  // tidak mengunduhnya ulang (dan sebaliknya, ganti tekstur tidak menghapus cache model).
  const isMediaAsset =
    url.pathname.includes('/textures/') ||
    url.pathname.includes('/portraits/');

  // Cache-first for static app assets (Vite JS/CSS bundles, textures, icons)
  const isStaticAsset =
    isModelAsset ||
    url.pathname.includes('/assets/') ||
    url.pathname.includes('/textures/') ||
    /\.(?:js|css|png|jpg|jpeg|webp|mp4|svg|woff2?|wasm|ktx2|bin|gltf)$/i.test(url.pathname);

  if (isStaticAsset) {
    const targetCache = isModelAsset ? MODELS_CACHE : isMediaAsset ? STATIC_CACHE : APP_CACHE;
    event.respondWith(
      caches.open(targetCache).then((cache) =>
        cache.match(req, { ignoreSearch: false }).then((cached) => {
          if (cached) return cached;
          return fetch(req, { cache: 'no-cache' })
            .then((res) => {
              if (res && res.ok) {
                event.waitUntil(cache.put(req, res.clone()).catch(() => {}));
              }
              return res;
            })
            .catch(() => new Response('Aset belum tersedia offline.', { status: 503 }));
        })
      )
    );
    return;
  }

  // Network-first with fast timeout + offline fallback for HTML navigation
  event.respondWith(
    new Promise((resolve) => {
      let settled = false;
      const fallback = () =>
        caches
          .match(req)
          .then((hit) => hit || caches.match('./index.html') || caches.match('./'))
          .then((hit) => {
            if (!settled) {
              settled = true;
              resolve(hit || new Response('Offline — buka sekali saat online agar tersimpan.', { status: 503 }));
            }
          });

      const timer = setTimeout(fallback, 2500);

      fetch(req, { cache: 'no-cache' })
        .then((res) => {
          clearTimeout(timer);
          if (res && res.ok) {
            const copy = res.clone();
            caches
              .open(APP_CACHE)
              .then((c) => c.put(req, copy))
              .catch(() => {});
            if (!settled) {
              settled = true;
              resolve(res);
            }
          } else {
            fallback();
          }
        })
        .catch(() => {
          clearTimeout(timer);
          fallback();
        });
    })
  );
});

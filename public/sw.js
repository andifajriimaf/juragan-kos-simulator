const CACHE_NAME = 'juragan-kos-v102';
const CORE_ASSETS = ['./', './index.html', './manifest.json', './icon-512.svg', './apple-touch-icon.png', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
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
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Cache-first for all static assets (Vite JS/CSS bundles, 3D models, textures, icons)
  const isStaticAsset =
    url.pathname.includes('/assets/') ||
    url.pathname.includes('/models/') ||
    url.pathname.includes('/textures/') ||
    /\.(?:js|css|glb|fbx|png|jpg|jpeg|webp|svg|woff2?)$/i.test(url.pathname);

  if (isStaticAsset) {
    event.respondWith(
      caches.match(req, { ignoreSearch: false }).then((cached) => {
        if (cached) return cached;
        return fetch(req)
          .then((res) => {
            if (res && res.ok) {
              const copy = res.clone();
              caches
                .open(CACHE_NAME)
                .then((c) => c.put(req, copy))
                .catch(() => {});
            }
            return res;
          })
          .catch(() => caches.match(req, { ignoreSearch: true }));
      })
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
              .open(CACHE_NAME)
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

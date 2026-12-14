// CACHE must equal 'dapar-' plus the hash the sw.test.mjs test prints; run the suite after any change under /dapar/ and paste the new value.
const CACHE = 'dapar-800afcea';
const FILES = [
  '/dapar/',
  '/dapar/dapar.css',
  '/dapar/js/adaptive.mjs',
  '/dapar/js/app.mjs',
  '/dapar/js/config.mjs',
  '/dapar/js/drill.mjs',
  '/dapar/js/gen-figural-analogy.mjs',
  '/dapar/js/gen-instructions.mjs',
  '/dapar/js/gen-matrix.mjs',
  '/dapar/js/gen-quant.mjs',
  '/dapar/js/generators.mjs',
  '/dapar/js/profiles.mjs',
  '/dapar/js/quant-templates.mjs',
  '/dapar/js/rng.mjs',
  '/dapar/js/scoring.mjs',
  '/dapar/js/shapes.mjs',
  '/dapar/js/stats.mjs',
  '/dapar/js/storage.mjs',
  '/dapar/js/test-session.mjs',
  '/dapar/js/views/drill.mjs',
  '/dapar/js/views/history.mjs',
  '/dapar/js/views/home.mjs',
  '/dapar/js/views/person-bar.mjs',
  '/dapar/js/views/picker.mjs',
  '/dapar/js/views/progress.mjs',
  '/dapar/js/views/question-dom.mjs',
  '/dapar/js/views/results.mjs',
  '/dapar/js/views/test.mjs',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('dapar-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith('/dapar/')) return;
  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch((err) => {
        if (req.mode === 'navigate') {
          return caches.match('/dapar/').then((page) => { if (page) return page; throw err; });
        }
        throw err;
      });
    })
  );
});

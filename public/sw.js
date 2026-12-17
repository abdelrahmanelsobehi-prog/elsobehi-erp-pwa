const CACHE_NAME = 'elsobehi-erp-pwa-v2.5.1';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './js/app.js',
  './js/core/plugin-registry.js',
  './js/core/tenant-auth.js',
  './js/core/quality-gate.js',
  './js/modules/ingestion-engine.js',
  './js/modules/omnichannel-engine.js',
  './js/modules/or-optimizer.js',
  './js/modules/content-intelligence.js',
  './js/modules/safe-group-distributor.js',
  './data/lesson-1-1-question-bank-ar.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || event.request.url.includes('/api/')) return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        const clone = res.clone();
        caches.open(CACHE_NAME).then((c) => c.put(event.request, clone)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});

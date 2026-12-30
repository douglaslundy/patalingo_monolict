const CACHE_NAME = 'patalingo-v61-health-products-pdf';
const SHELL_ASSETS = ['./', './index.html', './config.js', './api-bridge.js', './health-core.js', './health-catalog.js', './health-ui.js', './health-pdf.js', './vendor/jspdf.umd.min.js', './health.css', './manifest.json'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(SHELL_ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('patalingo-') && k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin || url.pathname.includes('/api/')) return;
  // Always check the network for the app shell, so F5 receives published fixes.
  if (e.request.mode === 'navigate' || /\.(html|js|css|json)$/.test(url.pathname)) {
    e.respondWith(fetch(e.request).then(response => {
      if (response.ok) {
        const copy = response.clone();
        e.waitUntil(caches.open(CACHE_NAME).then(cache => cache.put(e.request, copy)));
      }
      return response;
    }).catch(() => caches.match(e.request).then(cached => cached || (e.request.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
    return;
  }
  e.respondWith(
    caches.match(e.request).then((cached) => cached || fetch(e.request))
  );
});

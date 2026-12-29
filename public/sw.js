const CACHE_NAME = 'patalingo-v47-shell';
const SHELL_ASSETS = ['./', './index.html', './config.js', './api-bridge.js', './manifest.json', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(SHELL_ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.pathname.includes('/api/')) return; // Nunca cachear chamadas da API Laravel
  e.respondWith(
    caches.match(e.request).then((cached) => cached || fetch(e.request))
  );
});

// Kaizen service worker: offline support.
// Bump VERSION whenever you upload new app files so phones pick up the update.
const VERSION = 'dc-v5';
const FILES = ['./', './index.html', './styles.css', './app.js', './manifest.webmanifest',
  './fonts/figtree.woff2', './fonts/bricolage.woff2', './icon-192-v3.png', './icon-512-v3.png', './apple-touch-icon-v3.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))
  ).then(() => self.clients.claim()));
});

// Network first (so updates show up), fall back to cache when offline.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request).then(res => {
      const copy = res.clone();
      caches.open(VERSION).then(c => c.put(e.request, copy)).catch(() => {});
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});

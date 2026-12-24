importScripts('/push-handlers.js');

const CACHE_NAME = 'afrisos-founder-v0.9.2-portal';
const SW_VERSION = 'v1.4.8';
console.log('[SW-Founder] Founder Service Worker version:', SW_VERSION);

const ASSETS_TO_CACHE = [
  '/The_Throne_Of_Sylvester_Founder',
  '/index.html',
  '/founder-manifest.json',
  '/icons/founder-admin.svg',
  '/icons/founder-admin-192.png',
  '/icons/founder-admin-512.png',
  '/icons/founder-admin-maskable-192.png',
  '/icons/founder-admin-maskable-512.png',
  '/icons/founder-portal-192.png',
  '/icons/founder-portal-512.png',
  '/icons/founder-portal-maskable-192.png',
  '/icons/founder-portal-maskable-512.png',
  '/icons/founder-portal-v2-192.png',
  '/icons/founder-portal-v2-512.png',
  '/icons/founder-portal-v2-maskable-192.png',
  '/icons/founder-portal-v2-maskable-512.png'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS_TO_CACHE))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            return caches.delete(cacheName);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (!url.protocol.startsWith('http')) return;

  // Pas d'interception en dev ou pour les APIs
  if (url.pathname.startsWith('/src/') || url.pathname.startsWith('/api/') || url.hostname.includes('firebase')) return;

  // Fallback vers /index.html pour le routing SPA dans le scope /The_Throne_Of_Sylvester_Founder
  if (event.request.mode === 'navigate' && url.pathname.startsWith('/The_Throne_Of_Sylvester_Founder')) {
    event.respondWith(
      fetch(event.request).catch(() => caches.match('/index.html'))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((response) => {
      return response || fetch(event.request);
    })
  );
});

// Handle messages from client
self.addEventListener('message', (event) => {
  if (event.data) {
    if (event.data.action === 'skipWaiting' || event.data.type === 'SKIP_WAITING') {
      self.skipWaiting();
    }
    if (event.data.action === 'getSWVersion' || event.data.type === 'GET_VERSION') {
      if (event.ports && event.ports[0]) {
        event.ports[0].postMessage({
          version: SW_VERSION,
          activatedAt: self.__activatedAt || Date.now()
        });
      }
    }
  }
});

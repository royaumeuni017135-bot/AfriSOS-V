importScripts('/push-handlers.js');

const CACHE_NAME = 'afrisos-v0.9.2-beta';
const SW_VERSION = 'v1.4.6';
console.log('[SW] AfriSOS Service Worker version:', SW_VERSION);
const ASSETS_TO_CACHE = [
  '/',
  '/index.html',
  '/manifest.json',
  '/version.json',
  '/.well-known/assetlinks.json',
  '/branding/afrisos-symbol.svg',
  '/branding/afrisos-symbol-light.svg',
  '/branding/afrisos-symbol-dark.png',
  '/branding/afrisos-logo.svg',
  '/branding/afrisos-logo-dark.svg',
  '/branding/afrisos-logo-light.svg',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/badge-96.png',
  '/icons/badge-sos-96.png',
  '/icons/icon-sos-192.png',
  '/icons/icon-maskable-192.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/icons/favicon.png',
  '/icons/favicon-16.png',
  '/icons/favicon-32.png',
  '/icons/favicon-48.png'
];

// Installation: Cache core shell resiliently and skip waiting
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      console.log('[SW] Pre-caching core app shell');
      await Promise.allSettled(
        ASSETS_TO_CACHE.map((url) => 
          cache.add(url).catch((err) => console.warn(`[SW] Pre-cache failed for ${url}:`, err))
        )
      );
    })
  );
});

// Activation: Clean up stale caches & claim clients immediately
self.addEventListener('activate', (event) => {
  self.__activatedAt = Date.now();
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            console.log('[SW] Deleting old cache:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch handling: Full offline PWA support required by Chromium
self.addEventListener('fetch', (event) => {
  // Only handle GET requests
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // Only handle standard HTTP/HTTPS protocols to prevent extension/chrome errors
  if (!url.protocol.startsWith('http')) return;

  // Crucial: Never intercept dev server files, scripts, modules, or APIs
  if (
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/node_modules/') ||
    url.pathname.startsWith('/api/') ||
    url.pathname.endsWith('.ts') ||
    url.pathname.endsWith('.tsx') ||
    url.search.includes('v=') ||
    url.search.includes('t=') ||
    url.search.includes('import') ||
    url.hostname.includes('firebase') ||
    url.hostname.includes('googleapis') ||
    url.hostname.includes('googleusercontent') ||
    url.hostname.includes('sentry.io') ||
    url.pathname.startsWith('/__/auth/')
  ) {
    return; // Let browser handle these directly
  }

  // 1. Navigation requests (HTML page loads / SPA routes): Network-first
  if (event.request.mode === 'navigate' || event.request.headers.get('accept')?.includes('text/html')) {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/', copy));
          }
          return networkResponse;
        })
        .catch(() => {
          console.log('[SW] Offline navigation fallback triggered');
          return caches.match('/') || caches.match('/index.html');
        })
    );
    return;
  }

  // 2. Network-first for dynamic files (manifest, version, assetlinks, API)
  if (url.pathname.endsWith('/version.json') || url.pathname.endsWith('/manifest.json') || url.pathname.includes('/.well-known/')) {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const resClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, resClone));
          }
          return networkResponse;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // 3. Stale-while-revalidate for images and icons only
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      const fetchPromise = fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const resClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, resClone));
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);

      return cachedResponse || fetchPromise;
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


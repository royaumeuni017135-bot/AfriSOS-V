const CACHE_NAME = 'afrisos-v2.2.0-brand';
const ASSETS_TO_CACHE = [
  '/',
  '/index.html',
  '/manifest.json',
  '/version.json',
  '/.well-known/assetlinks.json',
  '/branding/afrisos-symbol.svg',
  '/branding/afrisos-symbol-light.svg',
  '/branding/afrisos-logo.svg',
  '/branding/afrisos-logo-dark.svg',
  '/branding/afrisos-logo-light.svg',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-192.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/icons/favicon.png'
];

// Installation: Cache core shell resiliently
self.addEventListener('install', (event) => {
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

  // Crucial: Exclude Firebase Auth, Firestore, FCM, Google login APIs and services
  // This guarantees that sessions persist correctly, login states aren't cached stale,
  // and real-time database channels aren't hijacked or delayed.
  if (
    url.hostname.includes('firebase') ||
    url.hostname.includes('googleapis') ||
    url.hostname.includes('googleusercontent') ||
    url.hostname.includes('sentry.io') ||
    url.pathname.startsWith('/__/auth/')
  ) {
    return; // Let browser handle these directly
  }

  // 1. Navigation requests (HTML page loads / SPA routes)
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
          return caches.match('/') || caches.match('/index.html') || fetch(event.request);
        })
    );
    return;
  }

  // 2. Network-first for dynamic files (manifest, version, assetlinks, API)
  if (url.pathname.endsWith('/version.json') || url.pathname.endsWith('/manifest.json') || url.pathname.includes('/.well-known/') || url.pathname.startsWith('/api/')) {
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

  // 3. Stale-while-revalidate / cache-first for static assets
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

// Handle skipWaiting message from client for updates
self.addEventListener('message', (event) => {
  if (event.data && event.data.action === 'skipWaiting') {
    self.skipWaiting();
  }
});

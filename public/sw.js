importScripts('/push-handlers.js');

const CACHE_NAME = 'afrisos-v1.0.1';
const SW_VERSION = 'v1.4.11';
console.log('[SW] AfriSOS Service Worker version:', SW_VERSION);
const OFFLINE_FALLBACK_URL = '/offline.html';
const ASSETS_TO_CACHE = [
  '/',
  '/index.html',
  OFFLINE_FALLBACK_URL,
  '/manifest.json',
  '/.well-known/assetlinks.json',
  // Logo léger (139 Ko). Les anciens fichiers du logo (600 Ko à 1,1 Mo chacun) ne sont plus téléchargés d'avance.
  '/branding/afrisos-symbol-dark-384.png',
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

// Fetch handling: Full offline PWA support required by Chromium & PWABuilder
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
    url.pathname.startsWith('/__/auth/') ||
    url.pathname.startsWith('/auth/action')
  ) {
    return; // Let browser handle these directly
  }

  // 1. Navigation requests (HTML page loads / SPA routes): Network-first with 4s timeout & French offline fallback
  if (event.request.mode === 'navigate' || event.request.headers.get('accept')?.includes('text/html')) {
    event.respondWith(
      (async () => {
        let timerId;
        const networkPromise = fetch(event.request)
          .then((networkResponse) => {
            // Écran de secours : on ne mémorise QUE la page d'accueil (jamais /faq, /s/..., etc.)
            if (networkResponse && networkResponse.status === 200 && url.pathname === '/') {
              const copy = networkResponse.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put('/', copy));
            }
            return networkResponse;
          })
          .catch(async () => {
            console.log('[SW] Offline navigation fallback triggered');
            const cachedShell = (await caches.match('/')) || (await caches.match('/index.html'));
            if (cachedShell) return cachedShell;
            const offlineFallback = await caches.match(OFFLINE_FALLBACK_URL);
            if (offlineFallback) return offlineFallback;
            return new Response(
              '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AfriSOS — Pas de connexion</title></head><body style="font-family:sans-serif;text-align:center;padding:40px;"><h1>Pas de connexion</h1><p>Vérifiez votre connexion Internet et réessayez.</p><button onclick="location.reload()">Réessayer</button></body></html>',
              { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
            );
          });

        const timeoutPromise = new Promise((resolve) => {
          timerId = setTimeout(async () => {
            const cachedShell = (await caches.match('/')) || (await caches.match('/index.html'));
            if (cachedShell) {
              console.log('[SW] Navigation network timeout (4s): serving cached shell');
              resolve(cachedShell);
            }
          }, 4000);
        });

        const response = await Promise.race([networkPromise, timeoutPromise]);
        if (response) {
          clearTimeout(timerId);
          return response;
        }
        return await networkPromise;
      })()
    );
    return;
  }

  // 2. Network-first without cache for /version.json
  if (url.pathname === '/version.json' || url.pathname.endsWith('/version.json')) {
    event.respondWith(
      fetch(event.request, { cache: 'no-store' }).catch(() => {
        return new Response('{}', { status: 503, headers: { 'Content-Type': 'application/json' } });
      })
    );
    return;
  }

  // 2b. Network-first for dynamic files (manifest, assetlinks)
  if (url.pathname.endsWith('/manifest.json') || url.pathname.includes('/.well-known/')) {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const resClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, resClone));
          }
          return networkResponse;
        })
        .catch(async () => {
          const cached = await caches.match(event.request);
          return cached || new Response('{}', { status: 503, headers: { 'Content-Type': 'application/json' } });
        })
    );
    return;
  }

  // 3. Stale-while-revalidate for static assets, images and icons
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
        .catch(() => {
          return cachedResponse || new Response('', { status: 504, statusText: 'Offline' });
        });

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


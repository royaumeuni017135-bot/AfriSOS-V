const CACHE_NAME = 'afrisos-v0.9.2-beta';
const SW_VERSION = 'v1.4.5';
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

// ==========================================
// METADATA STORAGE (IndexedDB)
// ==========================================

async function storeLastPushMetadata(type) {
  try {
    const dbName = 'afrisos-sw-meta';
    const storeName = 'meta';
    
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(dbName, 1);
      
      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(storeName)) {
          db.createObjectStore(storeName);
        }
      };
      
      request.onsuccess = (event) => {
        const db = event.target.result;
        try {
          const transaction = db.transaction(storeName, 'readwrite');
          const store = transaction.objectStore(storeName);
          store.put({ timestamp: Date.now(), type }, 'lastPush');
          transaction.oncomplete = () => {
            db.close();
            resolve();
          };
          transaction.onerror = () => reject(transaction.error);
        } catch (e) {
          reject(e);
        }
      };
      
      request.onerror = () => reject(request.error);
    });
  } catch (e) {
    console.warn('[SW] IndexedDB storage failed:', e);
  }
}

// ==========================================
// PUSH NOTIFICATIONS SYSTÈME ANDROID / PWA (Phase 13.1)
// ==========================================

self.addEventListener('push', (event) => {
  console.log('[SW] Push message received');
  event.waitUntil(
    (async () => {
      try {
        let data = {};
        if (event.data) {
          try {
            data = event.data.json();
          } catch (e) {
            data = { body: event.data.text() };
          }
        }

        const notifType = data.type || (data.data && data.data.type) || "INFO";
        const title = notifType === 'SOS' ? `🚨 SOS - ${data.title || 'AfriSOS'}` : (data.title || 'AfriSOS');
        const isUrgent = notifType === 'TOPUP_REQUEST' || notifType === 'SOS';

        // Record metadata in IndexedDB (Primary)
        const storagePromise = storeLastPushMetadata(notifType);

        const options = {
          body: data.body || data.message || 'Notification de sécurité citoyenne AfriSOS.',
          icon: notifType === 'SOS' ? '/icons/icon-sos-192.png' : '/icons/icon-192.png',
          badge: notifType === 'SOS' ? '/icons/badge-sos-96.png' : '/icons/badge-96.png',
          tag: data.tag || `afrisos_notif_${Date.now()}`,
          data: data.data || { 
            type: notifType,
            route: data.route || 'notifications', 
            url: data.url || `/?route=${data.route || 'notifications'}` 
          },
          renotify: data.renotify !== undefined ? data.renotify : true,
          requireInteraction: isUrgent,
          silent: false,
          vibrate: notifType === 'SOS' ? [500, 200, 500, 200, 500] : [200, 100, 200]
        };

        const notificationPromise = self.registration.showNotification(title, options);
        
        await Promise.all([storagePromise, notificationPromise]);
      } catch (err) {
        console.error('[SW] Push error fallback caught:', err);
        await self.registration.showNotification('AfriSOS', {
          body: 'Nouvelle alerte',
          icon: '/icons/icon-192.png',
          badge: '/icons/badge-96.png',
          tag: `afrisos_fallback_${Date.now()}`
        });
      }
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  console.log('[SW] Notification clicked');
  event.notification.close();

  const notifData = event.notification.data || {};
  const targetRoute = notifData.route || 'notifications';
  const targetUrl = notifData.url || `/?route=${targetRoute}`;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // If a window is already open, focus it and notify client
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          if ('postMessage' in client) {
            client.postMessage({
              type: 'NOTIFICATION_CLICK',
              route: targetRoute,
              url: targetUrl,
              data: notifData
            });
          }
          if ('navigate' in client && targetUrl) {
            const currentUrl = new URL(client.url);
            const destUrl = new URL(targetUrl, self.location.origin);
            if (currentUrl.pathname !== destUrl.pathname || currentUrl.search !== destUrl.search) {
              client.navigate(targetUrl);
            }
          }
          return;
        }
      }
      // If no window is currently open, open a new window with the target deep-link
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});


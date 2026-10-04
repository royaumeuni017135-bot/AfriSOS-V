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

// Motifs de vibration distincts (le téléphone décide s'il les applique quand il est verrouillé).
// SOS : 3 longues secousses · alerte / danger : 2 secousses fermes · paiement : 3 très courtes · reste : 2 courtes.
function vibrationPatternFor(type) {
  const t = String(type || '').toUpperCase();
  if (t === 'SOS') return [500, 200, 500, 200, 500];
  if (/(ALERT|INCIDENT|DANGER|CRITIQUE)/.test(t)) return [400, 150, 400];
  if (/(TOPUP|PAYMENT|PAIEMENT|WALLET|PURCHASE|ACHAT)/.test(t)) return [100, 60, 100, 60, 100];
  return [200, 100, 200];
}

// ==========================================
// METADATA STORAGE (IndexedDB)
// ==========================================

async function storeLastPushMetadata(type) {
  try {
    const dbName = 'afrisos-sw-meta';
    const storeName = 'meta';
    
    return await new Promise((resolve) => {
      try {
        if (typeof indexedDB === 'undefined' || !indexedDB) {
          resolve();
          return;
        }

        const request = indexedDB.open(dbName, 1);
        
        request.onupgradeneeded = (event) => {
          try {
            const db = event.target.result;
            if (!db.objectStoreNames.contains(storeName)) {
              db.createObjectStore(storeName);
            }
          } catch (e) {
            console.warn('[SW] IndexedDB upgrade error ignored:', e);
          }
        };
        
        request.onsuccess = (event) => {
          const db = event.target.result;
          try {
            const transaction = db.transaction(storeName, 'readwrite');
            const store = transaction.objectStore(storeName);
            store.put({ timestamp: Date.now(), type }, 'lastPush');
            transaction.oncomplete = () => {
              try { db.close(); } catch (_) {}
              resolve();
            };
            transaction.onerror = () => {
              try { db.close(); } catch (_) {}
              resolve(); // Résolution douce sans rejet
            };
          } catch (e) {
            try { db.close(); } catch (_) {}
            resolve(); // Résolution douce sans rejet
          }
        };
        
        request.onerror = () => {
          resolve(); // Résolution douce sans rejet
        };
      } catch (err) {
        resolve(); // Résolution douce sans rejet
      }
    });
  } catch (e) {
    console.warn('[SW] IndexedDB storage failed (safe ignored):', e);
  }
}

// ==========================================
// PUSH NOTIFICATIONS SYSTÈME ANDROID / PWA (Phase 13.1)
// ==========================================

self.addEventListener('push', (event) => {
  console.log('[SW] Push message received');
  event.waitUntil(
    (async () => {
      let mainNotificationShown = false;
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

        // 1. Enregistrement asynchrone des métadonnées (non bloquant et n'échoue jamais)
        try {
          storeLastPushMetadata(notifType).catch(() => {});
        } catch (_) {}

        // 3. Tag stable : priorise data.tag, data.id, ou l'identifiant métier stable
        const stableTag =
          data.tag ||
          (data.id ? `afrisos_notif_${data.id}` : null) ||
          (data.data && data.data.id ? `afrisos_notif_${data.data.id}` : null) ||
          (data.data && data.data.notificationId ? `afrisos_notif_${data.data.notificationId}` : null) ||
          (data.data && data.data.targetId && notifType ? `afrisos_reaction_${notifType}_${data.data.targetId}` : null) ||
          (notifType === 'SOS' ? 'afrisos_sos_tag' : null) ||
          `afrisos_notif_${notifType}`;

        const payloadData = data.data || {};
        const targetId = payloadData.targetId || data.targetId || payloadData.incidentId || payloadData.publicationId || null;
        const targetRoute = data.route || payloadData.route || (targetId ? 'publication' : 'notifications');
        const targetUrl = data.url || payloadData.url || (targetId ? `/?route=${targetRoute}&targetId=${encodeURIComponent(targetId)}` : `/?route=${targetRoute}`);

        const options = {
          body: data.body || data.message || 'Notification de sécurité citoyenne AfriSOS.',
          icon: notifType === 'SOS' ? '/icons/icon-sos-192.png' : '/icons/icon-192.png',
          badge: notifType === 'SOS' ? '/icons/badge-sos-96.png' : '/icons/badge-96.png',
          tag: stableTag,
          data: { 
            type: notifType,
            route: targetRoute, 
            targetId: targetId,
            url: targetUrl,
            ...payloadData
          },
          renotify: data.renotify !== undefined ? data.renotify : true,
          requireInteraction: isUrgent,
          silent: false,
          vibrate: vibrationPatternFor(notifType)
        };

        // 2. Affichage de la notification principale
        await self.registration.showNotification(title, options);
        mainNotificationShown = true;
      } catch (err) {
        console.error('[SW] Push error fallback caught:', err);
        // (2) La notification de secours ne s'affiche QUE si showNotification n'a pas déjà été appelé avec succès
        if (!mainNotificationShown) {
          try {
            await self.registration.showNotification('AfriSOS', {
              body: 'Nouvelle alerte',
              icon: '/icons/icon-192.png',
              badge: '/icons/badge-96.png',
              tag: 'afrisos_fallback'
            });
          } catch (fallbackErr) {
            console.error('[SW] Fallback notification failed:', fallbackErr);
          }
        }
      }
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  console.log('[SW] Notification clicked');
  event.notification.close();

  const notifData = event.notification.data || {};
  const targetId = notifData.targetId || notifData.incidentId || notifData.publicationId || null;
  const targetRoute = notifData.route || (targetId ? 'publication' : 'notifications');
  // Sécurité : on n'accepte qu'une adresse de notre propre domaine (jamais un site extérieur).
  let urlIsOurs = false;
  try { urlIsOurs = typeof notifData.url === 'string' && new URL(notifData.url, self.location.origin).origin === self.location.origin; } catch (e) { urlIsOurs = false; }
  const hasRouteInUrl = urlIsOurs && /[?&](route|tab|view|notification)=/.test(notifData.url);
  const routeUrl = targetId ? `/?route=${targetRoute}&targetId=${encodeURIComponent(targetId)}` : `/?route=${targetRoute}`;
  const targetUrl = hasRouteInUrl ? notifData.url : routeUrl;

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
              targetId: targetId,
              url: targetUrl,
              data: {
                ...notifData,
                route: targetRoute,
                targetId: targetId
              }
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

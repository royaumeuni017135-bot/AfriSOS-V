/**
 * AfriSOS Sovereign Push Notification Service (Phase 13.1)
 * Standard Web Push (VAPID) implementation for Chromium / Android PWA
 */

import { doc, setDoc, deleteDoc } from 'firebase/firestore';
import { db, auth } from '../config/firebase';

export interface PushStatus {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribed: boolean;
  isIframe: boolean;
  subscriptionEndpoint?: string;
  error?: string;
}

export interface ServiceWorkerDiagnostic {
  version: string;
  expectedVersion: string;
  activatedAt?: number;
  updateAvailable: boolean;
  state: string;
  permission: string;
  endpointTail: string;
  scriptName?: string;
  scope?: string;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, '+')
    .replace(/_/g, '/');

  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export class PushNotificationService {
  /**
   * Check if the current browser/device supports Web Push and Service Workers
   */
  static isPushSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      'Notification' in window
    );
  }

  /**
   * Check if app is running inside an iframe (e.g. AI Studio preview)
   */
  static isInsideIframe(): boolean {
    try {
      return typeof window !== 'undefined' && window.self !== window.top;
    } catch {
      return true;
    }
  }

  /**
   * Get current browser notification permission
   */
  static getPermission(): NotificationPermission | 'unsupported' {
    if (typeof Notification === 'undefined') return 'unsupported';
    return Notification.permission;
  }

  /**
   * Get the current active PushSubscription if any
   */
  static async getCurrentSubscription(): Promise<PushSubscription | null> {
    if (!this.isPushSupported()) return null;
    try {
      const registration = await navigator.serviceWorker.ready;
      return await registration.pushManager.getSubscription();
    } catch (e) {
      console.warn('[PushService] Failed to get existing subscription:', e);
      return null;
    }
  }

  /**
   * Retrieve the VAPID Public Key from backend
   */
  static async getVapidPublicKey(): Promise<string> {
    const response = await fetch('/api/notifications/vapid-public-key');
    if (!response.ok) {
      throw new Error(`Échec récupération clé VAPID: statut HTTP ${response.status}`);
    }
    const data = await response.json();
    if (!data.publicKey) {
      throw new Error('Clé publique VAPID absente de la réponse serveur.');
    }
    return data.publicKey;
  }

  /**
   * Get complete status of Push on the current device
   */
  static async getPushStatus(): Promise<PushStatus> {
    const isIframe = this.isInsideIframe();
    const supported = this.isPushSupported();
    const permission = this.getPermission();

    if (!supported) {
      return {
        supported: false,
        permission: 'unsupported',
        subscribed: false,
        isIframe,
      };
    }

    const sub = await this.getCurrentSubscription();
    return {
      supported: true,
      permission,
      subscribed: Boolean(sub),
      isIframe,
      subscriptionEndpoint: sub?.endpoint,
    };
  }

  /**
   * Request browser notification permission explicitly
   */
  static async requestPermission(): Promise<NotificationPermission> {
    if (typeof Notification === 'undefined') {
      throw new Error("L'API Notification n'est pas supportée sur cet appareil.");
    }
    return await Notification.requestPermission();
  }

  /**
   * Subscribe user to Android Push Notifications
   */
  static async subscribeToPush(
    userId: string,
    idToken?: string
  ): Promise<{ success: boolean; subscription?: PushSubscription; error?: string }> {
    if (!this.isPushSupported()) {
      return { success: false, error: 'Les notifications Push ne sont pas supportées par ce navigateur.' };
    }

    if (this.isInsideIframe()) {
      return { 
        success: false, 
        error: "L'environnement d'aperçu en iframe restreint l'API de notifications. Veuillez ouvrir l'application directement dans son onglet dédié ou sur votre téléphone Android." 
      };
    }

    try {
      // 1. Request user permission
      let perm: NotificationPermission;
      try {
        perm = await this.requestPermission();
      } catch (permErr: any) {
        return { success: false, error: `[Permission] ${permErr?.message || 'Accès notification non disponible.'}` };
      }

      if (perm !== 'granted') {
        return { 
          success: false, 
          error: perm === 'denied' 
            ? 'Permission de notification refusée. Activez les notifications dans les paramètres du navigateur ou d\'Android.' 
            : 'Permission non accordée.' 
        };
      }

      // 2. Fetch server VAPID key
      let publicKey: string;
      try {
        publicKey = await this.getVapidPublicKey();
      } catch (vapidErr: any) {
        return { success: false, error: `[VAPID] ${vapidErr?.message || 'Impossible de récupérer la clé VAPID.'}` };
      }

      const applicationServerKey = urlBase64ToUint8Array(publicKey);

      // 3. Obtain service worker registration
      let registration: ServiceWorkerRegistration;
      try {
        registration = await navigator.serviceWorker.ready;
        if (!registration) {
          throw new Error('Service Worker non actif.');
        }
      } catch (swErr: any) {
        return { success: false, error: `[Service Worker] ${swErr?.message || 'Service Worker indisponible.'}` };
      }

      // 4. Create or get push subscription
      let subscription: PushSubscription | null = null;
      try {
        subscription = await registration.pushManager.getSubscription();
        if (!subscription) {
          subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: applicationServerKey as any,
          });
        }
      } catch (pmErr: any) {
        return { success: false, error: `[PushManager] ${pmErr?.message || 'Échec de création du PushSubscription.'}` };
      }

      const rawSub = subscription.toJSON();
      if (!rawSub.endpoint || !rawSub.keys?.p256dh || !rawSub.keys?.auth) {
        return { success: false, error: '[PushManager] Format de souscription Push navigateur incomplet.' };
      }

      // 5. Send subscription to server backend
      const token = idToken || await auth.currentUser?.getIdToken();
      if (!token) return { success: false, error: 'Authentification requise.' };

      let res: Response;
      try {
        res = await fetch('/api/notifications/subscribe', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({
            subscription: rawSub,
            userAgent: navigator.userAgent
          })
        });
      } catch (netErr: any) {
        return { success: false, error: `[Backend Network] ${netErr?.message || 'Serveur injoignable.'}` };
      }

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        const stage = errJson.stage ? `[Backend/${errJson.stage}] ` : '[Backend] ';
        return { success: false, error: `${stage}${errJson.error || `Erreur serveur HTTP ${res.status}`}` };
      }

      return { success: true, subscription };
    } catch (err: any) {
      console.error('[PushService] Subscription error:', err);
      return { success: false, error: err?.message || "Erreur lors de l'activation des notifications." };
    }
  }

  /**
   * Unsubscribe user from Android Push Notifications
   */
  static async unsubscribeFromPush(
    userId: string,
    idToken?: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const sub = await this.getCurrentSubscription();
      if (sub) {
        const endpoint = sub.endpoint;
        await sub.unsubscribe();

        // Notify backend
        const token = idToken || await auth.currentUser?.getIdToken();
        if (token) {
          await fetch('/api/notifications/unsubscribe', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ endpoint })
          }).catch((e) => console.warn('[PushService] Backend unsubscribe warn:', e));
        }
      }
      return { success: true };
    } catch (err: any) {
      console.error('[PushService] Unsubscribe error:', err);
      return { success: false, error: err?.message || 'Erreur lors de la désactivation.' };
    }
  }

  /**
   * Trigger a test notification from backend to the user's active device
   */
  static async sendTestNotification(
    userId: string,
    idToken?: string,
    userEmail?: string
  ): Promise<{ success: boolean; message?: string; error?: string; sentCount?: number }> {
    try {
      const token = idToken || await auth.currentUser?.getIdToken();
      if (!token) return { success: false, error: 'Authentification requise.' };
      
      // Get current local push subscription if available to guarantee delivery even if cache missed
      const localSub = await this.getCurrentSubscription();
      const rawSub = localSub ? localSub.toJSON() : undefined;

      let res: Response;
      try {
        res = await fetch('/api/notifications/test', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({
            title: 'AfriSOS',
            message: 'Les notifications AfriSOS sont maintenant activées.',
            subscription: rawSub,
            userEmail
          })
        });
      } catch (netErr: any) {
        return { success: false, error: `[Réseau] Impossible de joindre le serveur: ${netErr?.message || 'Connexion refusée'}` };
      }

      const contentType = res.headers.get('content-type') || '';
      const rawText = await res.text();
      let data: any = null;

      if (contentType.includes('application/json') || rawText.trim().startsWith('{')) {
        try {
          data = JSON.parse(rawText);
        } catch {
          data = null;
        }
      }

      if (!res.ok) {
        const errorMsg = data?.error || (rawText ? rawText.slice(0, 120) : `HTTP ${res.status}`);
        const stage = data?.stage ? `[Backend/${data.stage}] ` : '[Backend] ';
        return { success: false, error: `${stage}${errorMsg}` };
      }

      if (data && data.success) {
        return { success: true, message: data.message || "Notification système transmise avec succès.", sentCount: data.sentCount };
      }

      return {
        success: false,
        error: data?.error || "[Push] Échec lors de la transmission de la notification test."
      };
    } catch (err: any) {
      return { success: false, error: `[Test Push] ${err?.message || "Erreur inattendue lors de l'envoi."}` };
    }
  }

  /**
   * Get Service Worker Diagnostic information
   */
  static async getServiceWorkerDiagnostic(): Promise<ServiceWorkerDiagnostic> {
    let version = 'inconnue';
    let expectedVersion = 'inconnue';
    let activatedAt: number | undefined = undefined;
    let state = 'non enregistré';
    let endpointTail = 'aucun';
    let scriptName: string | undefined = undefined;
    let scope: string | undefined = undefined;
    const permission = this.getPermission();

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          scope = reg.scope;
          const activeWorker = reg.active || reg.waiting || reg.installing;
          if (activeWorker && activeWorker.scriptURL) {
            const urlObj = new URL(activeWorker.scriptURL);
            scriptName = urlObj.pathname.split('/').pop() || activeWorker.scriptURL;
          }

          if (reg.active) state = 'actif';
          else if (reg.waiting) state = 'en attente';
          else if (reg.installing) state = 'en installation';

          const sub = await reg.pushManager.getSubscription();
          if (sub && sub.endpoint) {
            endpointTail = sub.endpoint.slice(-16);
          }

          if (reg.active) {
            const activeSw = reg.active;
            const swResult = await new Promise<{ version: string; activatedAt?: number }>((resolve) => {
              const channel = new MessageChannel();
              let isResolved = false;

              channel.port1.onmessage = (event) => {
                if (!isResolved) {
                  isResolved = true;
                  if (event.data && event.data.version) {
                    resolve({ version: event.data.version, activatedAt: event.data.activatedAt });
                  } else {
                    resolve({ version: 'inconnue' });
                  }
                }
              };

              try {
                activeSw.postMessage({ action: 'getSWVersion', type: 'GET_VERSION' }, [channel.port2]);
                setTimeout(() => {
                  if (!isResolved) {
                    isResolved = true;
                    resolve({ version: 'inconnue' });
                  }
                }, 500);
              } catch {
                if (!isResolved) {
                  isResolved = true;
                  resolve({ version: 'inconnue' });
                }
              }
            });

            version = swResult.version || 'inconnue';
            activatedAt = swResult.activatedAt;
          }
        }

        // Récupération de la version attendue du SW servi sur le réseau (fetch no-store)
        try {
          const isFounderRoute = typeof window !== 'undefined' && window.location.pathname === '/The_Throne_Of_Sylvester_Founder';
          const swPath = isFounderRoute ? '/founder-sw.js' : '/sw.js';
          const res = await fetch(swPath, { cache: 'no-store' });
          if (res.ok) {
            const scriptText = await res.text();
            const match = scriptText.match(/SW_VERSION\s*=\s*['"]([^'"]+)['"]/);
            if (match && match[1]) {
              expectedVersion = match[1];
            }
          }
        } catch (fetchErr) {
          console.warn('[PushService] Failed to fetch expected SW script version:', fetchErr);
        }

      } catch (e) {
        console.warn('[PushService] SW diagnostic error:', e);
      }
    }

    const updateAvailable = version !== 'inconnue' && expectedVersion !== 'inconnue' && version !== expectedVersion;

    return { 
      version, 
      expectedVersion, 
      activatedAt, 
      updateAvailable, 
      state, 
      permission, 
      endpointTail,
      scriptName: scriptName || 'sw.js',
      scope: scope || '/'
    };
  }

  /**
   * Trigger a local notification directly using registration.showNotification (without server)
   */
  static async showLocalTestNotification(): Promise<boolean> {
    if (!this.isPushSupported()) return false;
    try {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification('AfriSOS — Test Local', {
        body: 'Notification locale réussie (sans serveur).',
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        tag: 'afrisos_local_test'
      });
      return true;
    } catch (e) {
      console.error('[PushService] Local notification error:', e);
      return false;
    }
  }

  /**
   * Update Service Worker and reload
   */
  static async updateServiceWorker(): Promise<{ success: boolean; message: string }> {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return { success: false, message: 'Service Worker non supporté sur cet appareil.' };
    }

    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) {
        return { success: false, message: 'Aucun Service Worker actuellement enregistré.' };
      }

      await reg.update();

      const waitingWorker = reg.waiting || reg.installing;
      if (waitingWorker) {
        waitingWorker.postMessage({ action: 'skipWaiting', type: 'SKIP_WAITING' });
      }

      let reloaded = false;
      const reloadPage = () => {
        if (!reloaded) {
          reloaded = true;
          window.location.reload();
        }
      };

      navigator.serviceWorker.addEventListener('controllerchange', reloadPage);

      setTimeout(() => {
        reloadPage();
      }, 1200);

      return { success: true, message: 'Mise à jour démarrée, rechargement...' };
    } catch (err: any) {
      return { success: false, message: `Échec mise à jour SW: ${err?.message || 'erreur'}` };
    }
  }

  /**
   * Get metadata of last push received by SW (from IndexedDB)
   */
  static async getLastPushReceivedTime(): Promise<{ timestamp: number; type: string } | null> {
    if (typeof window === 'undefined' || !('indexedDB' in window)) return null;
    
    try {
      return new Promise((resolve) => {
        const dbName = 'afrisos-sw-meta';
        const storeName = 'meta';
        const request = indexedDB.open(dbName, 1);
        
        request.onsuccess = (event: any) => {
          const db = event.target.result;
          if (!db.objectStoreNames.contains(storeName)) {
            db.close();
            resolve(null);
            return;
          }
          
          try {
            const transaction = db.transaction(storeName, 'readonly');
            const store = transaction.objectStore(storeName);
            const getReq = store.get('lastPush');
            
            getReq.onsuccess = () => {
              db.close();
              resolve(getReq.result || null);
            };
            getReq.onerror = () => {
              db.close();
              resolve(null);
            };
          } catch {
            db.close();
            resolve(null);
          }
        };
        
        request.onerror = () => resolve(null);
        request.onupgradeneeded = () => resolve(null); // Should have been created by SW
      });
    } catch {
      return null;
    }
  }

  /**
   * Send an empty / silent payload push test
   */
  static async sendEmptyTestNotification(
    userId: string,
    idToken?: string
  ): Promise<{ success: boolean; message?: string; error?: string; sentCount?: number }> {
    try {
      const token = idToken || await auth.currentUser?.getIdToken();
      if (!token) {
        return { success: false, error: "Authentification requise pour envoyer un push test vide." };
      }

      const res = await fetch('/api/notifications/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ emptyPayload: true })
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        return { success: true, message: data.message || "Push sans contenu transmis.", sentCount: data.sentCount };
      }
      return { success: false, error: data.error || "Échec de l'envoi du push sans contenu." };
    } catch (err: any) {
      return { success: false, error: err?.message || "Erreur réseau." };
    }
  }
}

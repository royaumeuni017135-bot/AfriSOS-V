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

      // 6. Non-blocking mirror into Firestore for cross-session redundancy if online
      if (db && userId && userId !== 'guest_user_id' && !userId.startsWith('guest_')) {
        try {
          const tokenHash = btoa(rawSub.endpoint.slice(-24)).replace(/[^a-zA-Z0-9]/g, '_');
          const tokenRef = doc(db, 'users', userId, 'push_tokens', tokenHash);
          await setDoc(tokenRef, {
            endpoint: rawSub.endpoint,
            keys: rawSub.keys,
            userAgent: navigator.userAgent,
            active: true,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          }, { merge: true });
        } catch (fsErr) {
          console.warn('[PushService] Firestore mirror non-blocking warning:', fsErr);
        }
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

        // Delete from Firestore
        if (db && userId && userId !== 'guest_user_id') {
          try {
            const tokenHash = btoa(endpoint.slice(-24)).replace(/[^a-zA-Z0-9]/g, '_');
            const tokenRef = doc(db, 'users', userId, 'push_tokens', tokenHash);
            await deleteDoc(tokenRef);
          } catch (e) {
            console.warn('[PushService] Firestore token deletion warning:', e);
          }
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
}

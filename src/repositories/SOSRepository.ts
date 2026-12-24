import { SOSAlertData, SOSStatus, SOSEmergencyType, CityPreset } from '../types';
import { db, auth, isFirebaseConfigured } from '../config/firebase';
import { isSupremeFounder } from '../config/founder';
import { collection, doc, setDoc, updateDoc, getDocs, query, where } from 'firebase/firestore';
import { UserRepository } from './UserRepository';
import { ProtectedTripRepository } from './ProtectedTripRepository';
import { NotificationService } from '../services/NotificationService';
import { EmergencyContactRepository } from './EmergencyContactRepository';

const ACTIVE_SOS_STORAGE_KEY = 'afrisos_active_sos_v1';
const SOS_HISTORY_STORAGE_KEY = 'afrisos_sos_history_v1';
const SOS_QUEUE_STORAGE_KEY = 'afrisos_sos_queue_v1';
const lastSOSCreationTimes = new Map<string, number>();
const SOS_COOLDOWN_MS = 30 * 1000; // Cooldown anti-spam 30s

export class SOSRepository {
  private static listenersInitialized = false;
  private static isSyncingContactsNotification = false;

  /**
   * Reset listener status for tests
   */
  static resetAutoSyncForTests(): void {
    this.listenersInitialized = false;
    this.isSyncingContactsNotification = false;
  }

  /**
   * Initializes network listener to automatically flush queued SOS alerts
   * and notify contacts if within 30 minutes when reconnected.
   */
  static initAutoSync(): void {
    if (this.listenersInitialized || typeof window === 'undefined') return;
    this.listenersInitialized = true;

    window.addEventListener('online', () => {
      console.log('[SOSRepository] Network restored. Flushing offline SOS queue...');
      this.flushQueue().catch((err) => console.warn('[SOSRepository] Queue flush error:', err));
      this.syncPendingSOSNotification().catch((err) => console.warn('[SOSRepository] Pending SOS notification error:', err));
    });
  }

  /**
   * Au retour du réseau : si un SOS actif non résolu a moins de 30 minutes et que la notification
   * des contacts n'a pas été confirmée, appelle UNE fois /api/sos/notify-contacts (même corps qu'au déclenchement, avec jeton Firebase),
   * puis mémorise le résultat pour ne pas rappeler. Après 30 minutes, ne rien envoyer et notifier l'interface.
   */
  static async syncPendingSOSNotification(): Promise<{ called: boolean; expired: boolean; sentCount: number }> {
    if (this.isSyncingContactsNotification) return { called: false, expired: false, sentCount: 0 };
    if (typeof navigator !== 'undefined' && !navigator.onLine) return { called: false, expired: false, sentCount: 0 };

    const active = this.getActiveSOS();
    if (!active || active.status === 'RESOLVED' || active.status === 'CANCELLED') {
      return { called: false, expired: false, sentCount: 0 };
    }

    // Si la notification des contacts a déjà été confirmée ou tentée, ne pas rappeler
    if (active.contactsNotificationConfirmed || active.contactsNotificationAttempted) {
      return { called: false, expired: false, sentCount: 0 };
    }

    const createdAtMs = active.createdAt
      ? new Date(active.createdAt).getTime()
      : active.timestamp
        ? new Date(active.timestamp).getTime()
        : 0;
    const now = Date.now();
    const ageMs = now - createdAtMs;

    // Si l'alerte a plus de 30 minutes : ne rien envoyer et afficher dans l'écran SOS
    if (ageMs > 30 * 60 * 1000) {
      active.contactsNotificationAttempted = true;
      this.setActiveSOS(active);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('afrisos:sos-contacts-notified', {
          detail: {
            sosId: active.id,
            expired: true,
            message: 'Réseau revenu : prévenez vos proches manuellement',
            results: [],
            sentCount: 0
          }
        }));
      }
      return { called: false, expired: true, sentCount: 0 };
    }

    this.isSyncingContactsNotification = true;
    // Mémoriser la tentative immédiatement pour empêcher tout double appel concurrent
    active.contactsNotificationAttempted = true;
    this.setActiveSOS(active);

    let sentCount = 0;
    let results: any[] = [];
    let token = '';

    try {
      if (auth?.currentUser && typeof auth.currentUser.getIdToken === 'function') {
        try {
          token = await auth.currentUser.getIdToken();
        } catch {
          token = '';
        }
      }

      const contacts = EmergencyContactRepository.getAll().slice(0, 5);
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      let timeoutId: any = null;
      const timeoutPromise = new Promise<null>((resolve) => {
        timeoutId = setTimeout(() => {
          if (controller) controller.abort();
          resolve(null);
        }, 5000);
      });

      const fetchPromise = fetch('/api/sos/notify-contacts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          sosId: active.id,
          shareId: active.shareId || undefined,
          contacts: contacts.map(c => ({
            id: c.id,
            name: c.name,
            relation: c.relation,
            phone: c.phone
          }))
        }),
        ...(controller ? { signal: controller.signal } : {})
      });

      const res = await Promise.race([fetchPromise, timeoutPromise]);
      if (timeoutId) clearTimeout(timeoutId);

      if (res && (res as Response).ok) {
        const response = res as Response;
        const data = await response.json().catch(() => null);
        if (data && data.disabled !== true) {
          results = Array.isArray(data.results) ? data.results : [];
          for (const r of results) {
            const st = String(r?.status || '').toLowerCase().trim();
            const ok = r?.ok === true || r?.success === true || st === 'envoyé' || st === 'sent' || st === 'livré' || st === 'delivered';
            if (ok) sentCount++;
          }
        }
        active.contactsNotificationConfirmed = true;
      }
    } catch (err) {
      console.warn('[SOSRepository] notify-contacts on reconnect warning:', err);
    } finally {
      this.isSyncingContactsNotification = false;
      active.contactsNotifiedAt = new Date().toISOString();
      this.setActiveSOS(active);
    }

    const message = sentCount > 0
      ? `Alerte enregistrée. SMS envoyés à ${sentCount} contact(s)`
      : "Alerte enregistrée. Aucun SMS automatique n'a été envoyé. Prévenez vos proches avec les boutons ci-dessous et appelez les secours (180, 185, 170)";

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('afrisos:sos-contacts-notified', {
        detail: {
          sosId: active.id,
          expired: false,
          sentCount,
          results,
          message
        }
      }));
    }

    return { called: true, expired: false, sentCount };
  }

  /**
   * Returns current active SOS if any, or null
   */
  static getActiveSOS(): SOSAlertData | null {
    try {
      const raw = localStorage.getItem(ACTIVE_SOS_STORAGE_KEY);
      if (!raw) return null;
      const sos: SOSAlertData = JSON.parse(raw);
      if (sos.status === 'RESOLVED' || sos.status === 'CANCELLED') {
        localStorage.removeItem(ACTIVE_SOS_STORAGE_KEY);
        return null;
      }
      return sos;
    } catch {
      return null;
    }
  }

  /**
   * Save or update the active SOS locally
   */
  static setActiveSOS(sos: SOSAlertData | null): void {
    try {
      if (!sos || sos.status === 'RESOLVED' || sos.status === 'CANCELLED') {
        localStorage.removeItem(ACTIVE_SOS_STORAGE_KEY);
        if (sos) {
          this.addToHistory(sos);
        }
      } else {
        localStorage.setItem(ACTIVE_SOS_STORAGE_KEY, JSON.stringify(sos));
        this.addToHistory(sos);
      }
    } catch (e) {
      console.error('[SOSRepository] Failed to update active SOS:', e);
    }
  }

  /**
   * Store history of all SOS alerts
   */
  static getHistory(): SOSAlertData[] {
    try {
      const raw = localStorage.getItem(SOS_HISTORY_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  private static addToHistory(sos: SOSAlertData): void {
    try {
      const history = this.getHistory();
      const index = history.findIndex(h => h.id === sos.id);
      let updated: SOSAlertData[];
      if (index >= 0) {
        updated = [...history];
        updated[index] = sos;
      } else {
        updated = [sos, ...history];
      }
      localStorage.setItem(SOS_HISTORY_STORAGE_KEY, JSON.stringify(updated.slice(0, 50)));
    } catch (e) {
      console.error('[SOSRepository] Failed to save history:', e);
    }
  }

  /**
   * Queue unsynced SOS for offline storage
   */
  private static enqueueOffline(sos: SOSAlertData): void {
    try {
      const raw = localStorage.getItem(SOS_QUEUE_STORAGE_KEY);
      const queue: SOSAlertData[] = raw ? JSON.parse(raw) : [];
      const index = queue.findIndex(q => q.id === sos.id);
      if (index >= 0) {
        queue[index] = sos;
      } else {
        queue.push(sos);
      }
      localStorage.setItem(SOS_QUEUE_STORAGE_KEY, JSON.stringify(queue));
    } catch (e) {
      console.error('[SOSRepository] Failed to enqueue offline SOS:', e);
    }
  }

  /**
   * Flush queued offline SOS alerts to Firestore when online
   */
  static async flushQueue(): Promise<void> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    if (!isFirebaseConfigured || !db) return;

    try {
      const raw = localStorage.getItem(SOS_QUEUE_STORAGE_KEY);
      if (!raw) return;
      const queue: SOSAlertData[] = JSON.parse(raw);
      if (queue.length === 0) return;

      const remainingQueue: SOSAlertData[] = [];

      for (const sos of queue) {
        try {
          const docRef = doc(db, 'sosAlerts', sos.id);
          const keepFinalStatus = sos.status === 'RESOLVED' || sos.status === 'CANCELLED';
          const syncNowIso = new Date().toISOString();
          const syncedSos: SOSAlertData = { 
            ...sos, 
            status: keepFinalStatus ? sos.status : 'RECEIVED',
            syncedToCloud: true, 
            syncedAt: syncNowIso,
            updatedAt: syncNowIso 
          } as SOSAlertData;
          await setDoc(docRef, syncedSos, { merge: true });
          
          // Update active or history
          const active = this.getActiveSOS();
          if (active && active.id === sos.id) {
            this.setActiveSOS(syncedSos);
          } else {
            this.addToHistory(syncedSos);
          }

          if (!keepFinalStatus) NotificationService.dispatchNotification({
            title: `🔄 SOS Synchronisé #${sos.id.slice(-6)}`,
            message: `L'alerte SOS précédemment hors-ligne a été synchronisée au réseau central.`,
            type: 'security',
            severity: 'critique'
          });
        } catch (e) {
          console.warn(`[SOSRepository] Could not sync SOS ${sos.id}:`, e);
          remainingQueue.push(sos);
        }
      }

      if (remainingQueue.length > 0) {
        localStorage.setItem(SOS_QUEUE_STORAGE_KEY, JSON.stringify(remainingQueue));
      } else {
        localStorage.removeItem(SOS_QUEUE_STORAGE_KEY);
      }
    } catch (e) {
      console.error('[SOSRepository] Flush queue failed:', e);
    }
  }

  /**
   * Triggers a new SOS or updates an existing SOS
   */
  static async triggerSOS(payload: {
    emergencyType: SOSEmergencyType;
    cityPreset: CityPreset;
    locationData: { lat: number; lng: number; accuracy: number | null; locationAvailable: boolean; addressName: string };
    deviceStatus: { batteryLevel: number | null; batteryCharging: boolean | null; batteryAvailable: boolean; networkStatus: 'online' | 'offline' };
    emergencyContactsNotified?: string[];
    customNote?: string;
  }): Promise<SOSAlertData> {
    const user = UserRepository.get() || {
      id: auth?.currentUser?.uid || 'guest_user',
      name: 'Citoyen Invité',
      email: auth?.currentUser?.email || 'guest_at_afrisos.org',
      role: 'CITIZEN',
      level: 1,
      avatar: ''
    };
    const userKey = user.id || auth?.currentUser?.uid || 'guest';
    const now = Date.now();
    const activeExisting = this.getActiveSOS();
    if (activeExisting) {
      return activeExisting;
    }
    lastSOSCreationTimes.set(userKey, now);

    const nowIso = new Date().toISOString();
    
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine && payload.deviceStatus.networkStatus === 'online' : payload.deviceStatus.networkStatus === 'online';

    const activeTrip = ProtectedTripRepository.getActiveTrip();
    let autoDestinationRoute: string | null = null;
    if (activeTrip) {
      const threatCount = activeTrip.activeImpacts.length;
      autoDestinationRoute = `Trajet Protégé: ${activeTrip.origin.name} ➔ ${activeTrip.destination.name} (${activeTrip.distanceKm} km, Statut: ${activeTrip.status}, Perturbations: ${threatCount})`;
    }

    // Strict real GPS check: never invent coordinates
    const hasValidGps = Boolean(
      payload.locationData.locationAvailable &&
      typeof payload.locationData.lat === 'number' &&
      typeof payload.locationData.lng === 'number' &&
      Number.isFinite(payload.locationData.lat) &&
      Number.isFinite(payload.locationData.lng) &&
      !(payload.locationData.lat === 0 && payload.locationData.lng === 0)
    );

    const randomSuffix = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).substring(2, 9);
    const uniqueId = `sos_${Date.now()}_${randomSuffix}`;

    const newSOS: SOSAlertData = {
      id: uniqueId,
      userId: user.id,
      userName: user.name,
      userAvatar: user.avatar,
      userLevel: String(user.level),
      userPhone: user.email || '',
      city: payload.cityPreset.name,
      location: hasValidGps ? {
        lat: payload.locationData.lat,
        lng: payload.locationData.lng,
        accuracy: payload.locationData.accuracy || undefined,
        addressName: payload.locationData.addressName
      } : undefined,
      locationAvailable: hasValidGps,
      timestamp: nowIso,
      batteryLevel: payload.deviceStatus.batteryLevel,
      batteryCharging: payload.deviceStatus.batteryCharging,
      batteryAvailable: payload.deviceStatus.batteryAvailable,
      networkStatus: payload.deviceStatus.networkStatus,
      destinationRoute: autoDestinationRoute,
      emergencyType: payload.emergencyType,
      status: isOnline ? 'ACTIVE' : 'QUEUED_OFFLINE',
      customNote: payload.customNote || '',
      emergencyContactsNotified: payload.emergencyContactsNotified || [],
      syncedToCloud: false,
      createdAt: nowIso,
      updatedAt: nowIso
    };

    // Save locally first
    this.setActiveSOS(newSOS);

    // Try cloud sync if online & Firestore available
    if (isOnline && isFirebaseConfigured && db) {
      try {
        newSOS.status = 'TRANSMITTING';
        this.setActiveSOS(newSOS);

        const docRef = doc(db, 'sosAlerts', newSOS.id);
        const cloudData: SOSAlertData = { 
          ...newSOS, 
          syncedToCloud: true, 
          status: 'RECEIVED' as SOSStatus, 
          updatedAt: new Date().toISOString() 
        };
        // Plafond de 4 s : au-delà, l'alerte est gardée sur le téléphone et renvoyée automatiquement (file hors ligne).
        await Promise.race([
          setDoc(docRef, cloudData),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error('SOS_WRITE_TIMEOUT')), 4000))
        ]);

        cloudData.status = 'RECEIVED';
        cloudData.syncedToCloud = true;
        this.setActiveSOS(cloudData);

        // Dispatch real in-app notification
        NotificationService.dispatchNotification({
          title: `🚨 SOS Déclenché (#${newSOS.id.slice(-6)})`,
          message: `Alerte ${payload.emergencyType} activée et transmise avec succès au réseau d'urgence.`,
          type: 'security',
          severity: 'critique'
        });

        return cloudData;
      } catch (err) {
        console.warn('[SOSRepository] Firestore sync failed, saved locally:', err);
        newSOS.status = 'QUEUED_OFFLINE';
        newSOS.syncedToCloud = false;
        this.setActiveSOS(newSOS);
        this.enqueueOffline(newSOS);
      }
    } else {
      // Offline mode
      newSOS.status = 'QUEUED_OFFLINE';
      newSOS.syncedToCloud = false;
      this.setActiveSOS(newSOS);
      this.enqueueOffline(newSOS);
    }

    // Dispatch notification for local/offline trigger
    NotificationService.dispatchNotification({
      title: `🚨 SOS Actif (#${newSOS.id.slice(-6)})`,
      message: `Alerte ${payload.emergencyType} enregistrée localement (en attente de réseau).`,
      type: 'security',
      severity: 'critique'
    });

    return newSOS;
  }

  /**
   * Resolves (Clôturer) an active SOS
   */
  static async resolveSOS(sosId: string, resolutionNote?: string, resolvedBy?: string): Promise<SOSAlertData | null> {
    const active = this.getActiveSOS();
    const history = this.getHistory();
    const target = (active && active.id === sosId) ? active : history.find(h => h.id === sosId);

    if (!target) return null;

    const user = UserRepository.get();
    const nowIso = new Date().toISOString();

    const resolvedSOS: SOSAlertData = {
      ...target,
      status: 'RESOLVED',
      resolvedAt: nowIso,
      resolvedBy: resolvedBy || user?.name || 'Utilisateur',
      resolutionNote: resolutionNote || 'SOS résolu en sécurité.',
      updatedAt: nowIso
    };

    // Update local state & history
    this.setActiveSOS(resolvedSOS);

    // Sync resolution to cloud if possible
    if (navigator.onLine && isFirebaseConfigured && db) {
      try {
        const docRef = doc(db, 'sosAlerts', sosId);
        await updateDoc(docRef, {
          status: 'RESOLVED',
          resolvedAt: nowIso,
          resolvedBy: resolvedBy || user?.name || 'Utilisateur',
          resolutionNote: resolutionNote || 'SOS résolu en sécurité.',
          updatedAt: nowIso
        });
      } catch (err) {
        console.warn('[SOSRepository] Cloud resolution sync deferred:', err);
        this.enqueueOffline(resolvedSOS);
      }
    } else {
      this.enqueueOffline(resolvedSOS);
    }

    // Dispatch resolution notification
    NotificationService.dispatchNotification({
      title: `🟢 SOS Clôturé (#${sosId.slice(-6)})`,
      message: `Alerte résolue. Vous êtes en sécurité.`,
      type: 'security',
      severity: 'faible'
    });

    return resolvedSOS;
  }

  /**
   * Clôture d'un SOS par le Fondateur (Centre d'Urgence).
   * Fonctionne même si le SOS n'est pas enregistré sur cet appareil (SOS d'un autre membre, ou oublié depuis plus de 24 h).
   * Retourne un résultat clair : ok, ou le message d'erreur à afficher.
   */
  static async resolveSOSAsAdmin(sosId: string, resolutionNote?: string, resolvedBy?: string): Promise<{ ok: boolean; error?: string }> {
    if (!sosId) return { ok: false, error: 'Identifiant du SOS manquant.' };
    const nowIso = new Date().toISOString();
    const note = resolutionNote || 'SOS clôturé par le Fondateur.';
    const by = resolvedBy || "Centre d'Urgence Admin";
    try {
      if (!(typeof navigator !== 'undefined' && navigator.onLine && isFirebaseConfigured && db)) {
        return { ok: false, error: 'Pas de connexion : impossible de clôturer ce SOS pour tout le monde. Réessaie avec le réseau.' };
      }
      await updateDoc(doc(db, 'sosAlerts', sosId), {
        status: 'RESOLVED',
        resolvedAt: nowIso,
        resolvedBy: by,
        resolutionNote: note,
        updatedAt: nowIso
      });
    } catch (err: any) {
      console.warn('[SOSRepository] Clôture Fondateur refusée:', err);
      const denied = String(err?.code || '').includes('permission-denied');
      return { ok: false, error: denied ? "Clôture refusée par la base de données (droits Fondateur manquants)." : `Clôture impossible : ${err?.message || 'erreur inconnue'}` };
    }
    // Nettoyage de la copie locale si elle existe sur cet appareil (sans bloquer le résultat)
    try {
      const active = this.getActiveSOS();
      const history = this.getHistory();
      if ((active && active.id === sosId) || history.some(h => h.id === sosId)) {
        await this.resolveSOS(sosId, note, by);
      }
    } catch {}
    return { ok: true };
  }

  /**
   * Fetch all active SOS alerts (for Admin Center & Map)
   */
  static async getAllActiveAlerts(): Promise<SOSAlertData[]> {
    const localActive = this.getActiveSOS();
    const localHistory = this.getHistory().filter(h => h.status !== 'RESOLVED' && h.status !== 'CANCELLED');
    
    const alertMap = new Map<string, SOSAlertData>();
    
    if (localActive && localActive.status !== 'RESOLVED' && localActive.status !== 'CANCELLED') {
      alertMap.set(localActive.id, localActive);
    }
    localHistory.forEach(h => alertMap.set(h.id, h));

    // Try fetching from Firestore if available (Founder only)
    if (typeof navigator !== 'undefined' && navigator.onLine && isFirebaseConfigured && db && isSupremeFounder()) {
      try {
        const sosRef = collection(db, 'sosAlerts');
        const q = query(sosRef, where('status', 'in', ['ACTIVE', 'TRANSMITTING', 'RECEIVED', 'QUEUED_OFFLINE']));
        const snapshot = await getDocs(q);
        snapshot.forEach((d) => {
          const cloudSOS = d.data() as SOSAlertData;
          alertMap.set(cloudSOS.id, cloudSOS);
        });
      } catch {
        // Ignoré silencieusement, repli sur le cache local
      }
    }

    return Array.from(alertMap.values()).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }
}

// Initialize listener
SOSRepository.initAutoSync();

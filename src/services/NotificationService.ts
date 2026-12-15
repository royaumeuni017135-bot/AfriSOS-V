import { NotificationItem, IncidentType, Alert, SentinelMission } from '../types';
import { NotificationRepository } from '../repositories/NotificationRepository';
import { SmartAlertDistributionEngine, SEVERITY_POLICIES, SIMULATION_USERS } from './SmartAlertDistributionEngine';
import { getStoredPreferences } from '../utils/storage';
import { triggerHapticVibration } from '../utils/haptic';
import { playCustomNotificationSound } from './notificationSoundService';
import { auth } from '../config/firebase';

export interface NotificationPreferences {
  categories: Record<string, boolean>;
  channels: {
    inApp: boolean;
    push: boolean;
    email: boolean;
    sms: boolean;
  };
  minSeverity: 'faible' | 'modere' | 'eleve' | 'critique';
  quietHours: {
    enabled: boolean;
    start: string;
    end: string;
  };
}

export interface DeliveryLog {
  id: string;
  userId: string;
  userName: string;
  type: string;
  title: string;
  channel: 'inApp' | 'push' | 'email' | 'sms';
  status: 'DELIVERED' | 'MUTED' | 'FAILED' | 'PENDING' | 'BLOQUÉ PAR INFRASTRUCTURE';
  reason?: string;
  timestamp: string;
  relevanceScore: number;
}

const PREFS_STORAGE_KEY = 'afrisos_notif_preferences_v1';
const DELIVERY_LOGS_KEY = 'afrisos_delivery_logs_v1';

const DEFAULT_PREFS: NotificationPreferences = {
  categories: {
    accident: true,
    inondation: true,
    incendie: true,
    route_bloquee: true,
    trafic: true,
    coupure: true,
    danger: true,
    mission: true,
    wallet: true,
    security: true,
    system: true,
    support: true
  },
  channels: {
    inApp: true,
    push: true,
    email: false,
    sms: false
  },
  minSeverity: 'faible',
  quietHours: {
    enabled: true,
    start: '22:00',
    end: '07:00'
  }
};

export class NotificationService {
  private static listeners: Set<(notifs: NotificationItem[]) => void> = new Set();

  public static subscribe(listener: (notifs: NotificationItem[]) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** À appeler après un changement local (corbeille, restauration…) pour rafraîchir les écrans abonnés. */
  public static emitChange(): void {
    this.notifyListeners();
  }

  private static notifyListeners(): void {
    const all = NotificationRepository.getAll();
    this.listeners.forEach(l => l(all));
  }

  /**
   * Synchronise les notifications serveur déposées pour l'utilisateur connecté (/api/citizen/notifications)
   * et les fusionne dans le localStorage (afrisos_notifs_v2) SANS doublon (clé = id).
   */
  public static async syncCitizenNotifications(): Promise<void> {
    try {
      const currentUser = auth.currentUser;
      if (!currentUser) return;
      const token = await currentUser.getIdToken();
      if (!token) return;

      const res = await fetch('/api/citizen/notifications', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) return;

      const data = await res.json();
      if (data && data.success && Array.isArray(data.notifications) && data.notifications.length > 0) {
        const SYNCED_IDS_KEY = 'afrisos_synced_server_notif_ids';
        let syncedIds: string[] = [];
        try {
          const raw = localStorage.getItem(SYNCED_IDS_KEY);
          syncedIds = raw ? JSON.parse(raw) : [];
          if (!Array.isArray(syncedIds)) syncedIds = [];
        } catch {
          syncedIds = [];
        }

        const syncedIdsSet = new Set(syncedIds);
        const existingInRepo = NotificationRepository.getAllIncludingTrashed();
        const existingByIdMap = new Map(existingInRepo.map(n => [n.id, n]));
        let addedCount = 0;

        for (const remoteNotif of data.notifications) {
          if (!remoteNotif.id) continue;
          const existingLocal = existingByIdMap.get(remoteNotif.id);
          if (existingLocal) {
            const remoteCount = remoteNotif.metadata?.reactionCount ?? remoteNotif.metadata?.commentCount;
            const localCount = existingLocal.metadata?.reactionCount ?? existingLocal.metadata?.commentCount;
            const hasChanged =
              (remoteNotif.message && remoteNotif.message !== existingLocal.message) ||
              (typeof remoteCount === 'number' && remoteCount !== localCount);
            if (!hasChanged) continue;

            NotificationRepository.upsert({
              id: remoteNotif.id,
              title: remoteNotif.title || existingLocal.title || 'Notification',
              message: remoteNotif.message || existingLocal.message || '',
              type: remoteNotif.type || existingLocal.type || 'system',
              severity: remoteNotif.severity || existingLocal.severity || 'faible',
              iconName: remoteNotif.iconName || existingLocal.iconName,
              incidentId: remoteNotif.incidentId || remoteNotif.metadata?.incidentId || existingLocal.incidentId,
              deepLink: remoteNotif.metadata?.actionUrl || existingLocal.deepLink,
              createdAt: remoteNotif.updatedAt ?? remoteNotif.createdAt ?? existingLocal.createdAt,
              read: Boolean(remoteNotif.read),
              metadata: remoteNotif.metadata || remoteNotif.data || existingLocal.metadata
            });
            addedCount++;
            continue;
          }

          if (syncedIdsSet.has(remoteNotif.id)) continue;
          
          NotificationRepository.add({
            id: remoteNotif.id,
            title: remoteNotif.title || 'Notification',
            message: remoteNotif.message || '',
            type: remoteNotif.type || 'system',
            severity: remoteNotif.severity || 'faible',
            iconName: remoteNotif.iconName,
            incidentId: remoteNotif.incidentId || remoteNotif.metadata?.incidentId || remoteNotif.data?.incidentId,
            deepLink: remoteNotif.metadata?.actionUrl,
            createdAt: remoteNotif.createdAt ?? remoteNotif.timestamp,
            metadata: remoteNotif.metadata || remoteNotif.data || undefined
          });
          
          syncedIds.unshift(remoteNotif.id);
          addedCount++;
        }

        if (addedCount > 0) {
          // Limiter à 200 IDs max
          const finalIds = syncedIds.slice(0, 200);
          try {
            localStorage.setItem(SYNCED_IDS_KEY, JSON.stringify(finalIds));
          } catch (e) {
            console.warn('[NotificationService] Failed to save synced IDs', e);
          }
          this.notifyListeners();
        }
      }
    } catch {
      // Erreur réseau = silence, aucune boucle
    }
  }

  // ==========================================
  // PREFERENCES MANAGEMENT
  // ==========================================
  public static getPreferences(): NotificationPreferences {
    try {
      const raw = localStorage.getItem(PREFS_STORAGE_KEY);
      if (!raw) {
        this.savePreferences(DEFAULT_PREFS);
        return DEFAULT_PREFS;
      }
      return JSON.parse(raw);
    } catch {
      return DEFAULT_PREFS;
    }
  }

  public static savePreferences(prefs: NotificationPreferences): void {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('afrisos_notif_prefs_updated', { detail: prefs }));
      }
    } catch (e) {
      console.error('Failed to save notification preferences', e);
    }
  }

  // ==========================================
  // INFRASTRUCTURE REALITY CHECKS
  // ==========================================
  public static checkInfrastructureStatus(): {
    pushEnabled: boolean;
    fcmConnected: boolean;
    serviceWorkerActive: boolean;
    iframeBlocked: boolean;
    reason: string;
    details: string;
  } {
    const isIframe = typeof window !== 'undefined' ? window.self !== window.top : false;
    let pushEnabled = false;
    let fcmConnected = false;
    let serviceWorkerActive = false;
    let reason = 'FONCTIONNEL : Mode local actif.';
    let details = 'Les notifications In-App et la synchronisation locale sont pleinement opérationnelles.';

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      serviceWorkerActive = true;
    }

    if (typeof window !== 'undefined' && 'Notification' in window) {
      pushEnabled = window.Notification.permission === 'granted';
    }

    // FCM connects only with real production keys and browser API context
    // Inside a sandboxed iframe preview, FCM is consistently blocked or lacks configuration
    const hasFcmKeys = false; // Configured via backend secrets only

    if (!hasFcmKeys) {
      reason = 'BLOQUÉ PAR INFRASTRUCTURE : FCM non configuré.';
      details = 'Le serveur de messagerie Firebase Cloud Messaging (FCM) requiert une clé d\'API serveur valide et un certificat Webpush VAPID qui ne sont pas présents dans cet environnement de preview.';
    } else if (isIframe) {
      reason = 'BLOQUÉ PAR INFRASTRUCTURE : Iframe restreint.';
      details = 'Les APIs d\'enregistrement Service Worker de Push et de Permissions sont bloquées par les politiques de bac à sable (Sandbox iframe) de l\'environnement de prévisualisation.';
    }

    return {
      pushEnabled,
      fcmConnected,
      serviceWorkerActive,
      iframeBlocked: isIframe,
      reason,
      details
    };
  }

  // ==========================================
  // DELIVERY TRACKER LOGS
  // ==========================================
  public static getDeliveryLogs(): DeliveryLog[] {
    try {
      const raw = localStorage.getItem(DELIVERY_LOGS_KEY);
      if (!raw) return [];
      return JSON.parse(raw);
    } catch {
      return [];
    }
  }

  public static addDeliveryLog(log: Omit<DeliveryLog, 'id' | 'timestamp'>): void {
    const all = this.getDeliveryLogs();
    const newLog: DeliveryLog = {
      ...log,
      id: `log_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      timestamp: new Date().toISOString()
    };
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(DELIVERY_LOGS_KEY, JSON.stringify([newLog, ...all].slice(0, 100)));
      }
    } catch (e) {
      // Ignore in SSR
    }
  }

  public static clearDeliveryLogs(): void {
    try {
      localStorage.removeItem(DELIVERY_LOGS_KEY);
    } catch {}
  }

  // ==========================================
  // CORE NOTIFICATION DISPATCH ENGINE
  // ==========================================
  public static dispatchNotification(
    payload: {
      title: string;
      message: string;
      type: NotificationItem['type'];
      severity?: 'faible' | 'modere' | 'eleve' | 'critique';
      incidentId?: string;
      alertId?: string;
      deepLink?: string;
      iconName?: string;
      metadata?: Record<string, any>;
    }
  ): NotificationItem {
    const prefs = this.getPreferences();
    const now = new Date();
    
    // 1. Anti-Spam Category check
    const isCategoryEnabled = prefs.categories[payload.type] !== false;
    
    // 2. Quiet hours check
    let isMutedByQuietHours = false;
    if (prefs.quietHours.enabled && payload.severity !== 'critique') {
      const nowStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      isMutedByQuietHours = this.evaluateQuietHours(nowStr, prefs.quietHours.start, prefs.quietHours.end);
    }

    // 3. Severity check
    const severityOrder = { faible: 0, modere: 1, eleve: 2, critique: 3 };
    const payloadSev = payload.severity || 'faible';
    const isMutedBySeverity = severityOrder[payloadSev] < severityOrder[prefs.minSeverity];

    // Build the Notification Item
    const finalNotif: NotificationItem = {
      id: `notif_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      title: payload.title,
      message: payload.message,
      timeAgo: 'À l\'instant',
      type: payload.type,
      read: false,
      incidentId: payload.incidentId,
      iconName: payload.iconName || this.getDefaultIcon(payload.type),
      severity: payload.severity || 'faible',
      alertId: payload.alertId,
      deepLink: payload.deepLink,
      createdAt: now.toISOString(),
      status: 'UNREAD',
      metadata: payload.metadata
    };

    const infra = this.checkInfrastructureStatus();
    const userAppPrefs = getStoredPreferences();

    // Filtres spécifiques aux préférences d'alertes & notifications de l'utilisateur
    const isAssistanceType = payload.type === 'support' || payload.type === 'sentinel' || (payload.title && payload.title.toLowerCase().includes('assistance'));
    const isEmergencyType = payload.type === 'alert' || payload.type === 'security' || payload.severity === 'critique' || (payload.title && payload.title.toLowerCase().includes('crise'));

    const isMutedByAssistancePref = isAssistanceType && userAppPrefs.assistanceNotifs === false;
    const isMutedByEmergencyPref = isEmergencyType && userAppPrefs.emergencyAlerts === false;

    // Log the delivery processes (In-App Channel)
    if (isMutedByAssistancePref) {
      this.addDeliveryLog({
        userId: 'user_me',
        userName: 'Citoyen AfriSOS',
        type: payload.type,
        title: payload.title,
        channel: 'inApp',
        status: 'MUTED',
        reason: 'Filtré par la préférence "Réponses de l\'assistance citoyenne".',
        relevanceScore: 0
      });
    } else if (isMutedByEmergencyPref) {
      this.addDeliveryLog({
        userId: 'user_me',
        userName: 'Citoyen AfriSOS',
        type: payload.type,
        title: payload.title,
        channel: 'inApp',
        status: 'MUTED',
        reason: 'Filtré par la préférence "Alertes territoriales de crise".',
        relevanceScore: 0
      });
    } else if (!isCategoryEnabled) {
      this.addDeliveryLog({
        userId: 'user_me',
        userName: 'Koffi Diallo (Moi)',
        type: payload.type,
        title: payload.title,
        channel: 'inApp',
        status: 'MUTED',
        reason: 'Filtré par préférences de catégories de l\'utilisateur.',
        relevanceScore: 0
      });
    } else if (isMutedByQuietHours) {
      this.addDeliveryLog({
        userId: 'user_me',
        userName: 'Koffi Diallo (Moi)',
        type: payload.type,
        title: payload.title,
        channel: 'inApp',
        status: 'MUTED',
        reason: `Filtré par heures calmes (${prefs.quietHours.start} - ${prefs.quietHours.end}).`,
        relevanceScore: 10
      });
    } else if (isMutedBySeverity) {
      this.addDeliveryLog({
        userId: 'user_me',
        userName: 'Koffi Diallo (Moi)',
        type: payload.type,
        title: payload.title,
        channel: 'inApp',
        status: 'MUTED',
        reason: `Gravité insuffisante (${payloadSev} < ${prefs.minSeverity}).`,
        relevanceScore: 20
      });
    } else {
      // Deliver in-app successfully
      NotificationRepository.add(finalNotif);

      // Déclenchement haptique et sonore si les préférences utilisateur l'autorisent
      // Motifs distincts : critique (SOS) = 3 longues · élevé = 2 fermes · paiement = 3 très courtes · reste = 1 courte
      if (payload.severity === 'critique') {
        triggerHapticVibration([500, 200, 500, 200, 500]);
      } else if (payload.severity === 'eleve') {
        triggerHapticVibration([400, 150, 400]);
      } else if (payload.type === 'wallet') {
        triggerHapticVibration([100, 60, 100, 60, 100]);
      } else {
        triggerHapticVibration(120);
      }
      this.playNotificationSound(payload.severity || 'faible');
      this.addDeliveryLog({
        userId: 'user_me',
        userName: 'Koffi Diallo (Moi)',
        type: payload.type,
        title: payload.title,
        channel: 'inApp',
        status: 'DELIVERED',
        relevanceScore: 100
      });

      // Dispatch real browser notification if permission is granted
      if ('Notification' in window && Notification.permission === 'granted' && prefs.channels.inApp) {
        try {
          new window.Notification(payload.title, {
            body: payload.message,
            icon: '/icons/icon-192.png'
          });
        } catch (e) {
          console.warn('[NotificationService] Native browser notification dispatch failed', e);
        }
      }
    }

    // Log the Push channel (FCM)
    if (prefs.channels.push) {
      this.addDeliveryLog({
        userId: 'user_me',
        userName: 'Koffi Diallo (Moi)',
        type: payload.type,
        title: payload.title,
        channel: 'push',
        status: 'BLOQUÉ PAR INFRASTRUCTURE',
        reason: infra.reason,
        relevanceScore: isCategoryEnabled && !isMutedByQuietHours && !isMutedBySeverity ? 90 : 0
      });
    }

    // Log other simulated channels
    if (prefs.channels.email) {
      this.addDeliveryLog({
        userId: 'user_me',
        userName: 'Koffi Diallo (Moi)',
        type: payload.type,
        title: payload.title,
        channel: 'email',
        status: 'BLOQUÉ PAR INFRASTRUCTURE',
        reason: 'SMTP / SendGrid non raccordé dans cet environnement.',
        relevanceScore: 50
      });
    }

    if (prefs.channels.sms) {
      this.addDeliveryLog({
        userId: 'user_me',
        userName: 'Koffi Diallo (Moi)',
        type: payload.type,
        title: payload.title,
        channel: 'sms',
        status: 'BLOQUÉ PAR INFRASTRUCTURE',
        reason: 'Passerelle Twilio non approvisionnée.',
        relevanceScore: payload.severity === 'critique' ? 95 : 40
      });
    }

    this.notifyListeners();
    return finalNotif;
  }

  // ==========================================
  // UTILS
  // ==========================================
  private static evaluateQuietHours(nowStr: string, startStr: string, endStr: string): boolean {
    const [nowH, nowM] = nowStr.split(':').map(Number);
    const [startH, startM] = startStr.split(':').map(Number);
    const [endH, endM] = endStr.split(':').map(Number);

    const nowMinutes = nowH * 60 + nowM;
    const startMinutes = startH * 60 + startM;
    const endMinutes = endH * 60 + endM;

    if (startMinutes < endMinutes) {
      return nowMinutes >= startMinutes && nowMinutes <= endMinutes;
    } else {
      return nowMinutes >= startMinutes || nowMinutes <= endMinutes;
    }
  }

  /**
   * Synthesize and play a premium system alert sound using the Web Audio API.
   * This guarantees true device audio playback even if local audio files are missing.
   */
  public static playNotificationSound(severity: string = 'faible'): void {
    try {
      const userAppPrefs = getStoredPreferences();
      if (userAppPrefs.soundAlerts === false) {
        // Alerte sonore désactivée par l'utilisateur
        return;
      }

      // Son personnalisé ajouté par le Fondateur (module « Sons de notification », verrouillé par défaut)
      if (playCustomNotificationSound(severity)) return;

      // @ts-ignore
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      const ctx = new AudioContext();
      
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      if (severity === 'critique') {
        // Double beep alarm for critical SOS
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        osc.start();
        osc.stop(ctx.currentTime + 0.15);
        
        setTimeout(() => {
          try {
            const ctx2 = new AudioContext();
            const osc2 = ctx2.createOscillator();
            const gain2 = ctx2.createGain();
            osc2.connect(gain2);
            gain2.connect(ctx2.destination);
            osc2.type = 'sawtooth';
            osc2.frequency.setValueAtTime(880, ctx2.currentTime);
            gain2.gain.setValueAtTime(0.15, ctx2.currentTime);
            osc2.start();
            osc2.stop(ctx2.currentTime + 0.15);
          } catch {}
        }, 200);
      } else {
        // Friendly, soft chime for low/moderate notifications
        osc.type = 'sine';
        osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
        osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15); // A5
        gain.gain.setValueAtTime(0.1, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
        osc.start();
        osc.stop(ctx.currentTime + 0.3);
      }
    } catch (e) {
      console.warn('[NotificationService] Failed to play synthesized alert sound:', e);
    }
  }

  private static getDefaultIcon(type: NotificationItem['type']): string {
    switch (type) {
      case 'alert': return 'AlertTriangle';
      case 'alert_update': return 'RefreshCw';
      case 'alert_resolved': return 'CheckCircle';
      case 'mission': return 'Compass';
      case 'sentinel': return 'Shield';
      case 'wallet': return 'Coins';
      case 'security': return 'Lock';
      case 'system': return 'Activity';
      case 'support': return 'HelpCircle';
      default: return 'Bell';
    }
  }

  // ==========================================
  // PROGRAMMATIC DIAGNOSTIC TEST RUNNER (C6.3 compliance)
  // Runs a battery of tests validating anti-spam, quiet hours, geo-range, etc.
  // ==========================================
  public static runDiagnosticTests(): { id: string; name: string; status: 'PASSED' | 'FAILED'; details: string }[] {
    const results: { id: string; name: string; status: 'PASSED' | 'FAILED'; details: string }[] = [];

    // Test 1: Geodetic math accuracy
    const engineTests = SmartAlertDistributionEngine.runDiagnosticTests();
    engineTests.forEach((t, i) => {
      results.push({
        id: `c63_t${i + 1}`,
        name: t.name,
        status: t.result === 'SUCCESS' ? 'PASSED' : 'FAILED',
        details: t.details
      });
    });

    // Test 20: Preference muting logic
    try {
      const prefs = this.getPreferences();
      const mockPayload = {
        title: 'Alerte Inondation Modérée',
        message: 'Inondation modérée sur l\'autoroute',
        type: 'alert' as const,
        severity: 'modere' as const
      };
      
      // Temporarily set severity to eleve to test muting
      const originalMin = prefs.minSeverity;
      prefs.minSeverity = 'eleve';
      this.savePreferences(prefs);
      
      const notif = this.dispatchNotification(mockPayload);
      
      // Since it was muted, let's verify if the last log is MUTED
      const logs = this.getDeliveryLogs();
      const lastLog = logs[0];
      
      // Restore original
      prefs.minSeverity = originalMin;
      this.savePreferences(prefs);

      if (lastLog && lastLog.status === 'MUTED' && lastLog.reason?.includes('Gravité insuffisante')) {
        results.push({
          id: 'c63_t20',
          name: '20. Moteur de Filtrage Personnel (Sévérité Seuil)',
          status: 'PASSED',
          details: 'Une notification "modere" a été correctement filtrée et consignée comme mutes suite à un seuil "eleve".'
        });
      } else {
        results.push({
          id: 'c63_t20',
          name: '20. Moteur de Filtrage Personnel (Sévérité Seuil)',
          status: 'FAILED',
          details: `La notification n'a pas été mutes correctement ou le log est manquant. Log: ${lastLog ? lastLog.status : 'Aucun'}`
        });
      }
    } catch (e: any) {
      results.push({
        id: 'c63_t20',
        name: '20. Moteur de Filtrage Personnel (Sévérité Seuil)',
        status: 'FAILED',
        details: e.message
      });
    }

    return results;
  }
}

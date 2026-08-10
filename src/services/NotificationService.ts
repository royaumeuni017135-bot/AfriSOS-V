import { NotificationItem, IncidentType, Alert, SentinelMission } from '../types';
import { NotificationRepository } from '../repositories/NotificationRepository';
import { SmartAlertDistributionEngine, SEVERITY_POLICIES, SIMULATION_USERS } from './SmartAlertDistributionEngine';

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

  private static notifyListeners(): void {
    const all = NotificationRepository.getAll();
    this.listeners.forEach(l => l(all));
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
    const isIframe = window.self !== window.top;
    let pushEnabled = false;
    let fcmConnected = false;
    let serviceWorkerActive = false;
    let reason = 'FONCTIONNEL : Mode local actif.';
    let details = 'Les notifications In-App et la synchronisation locale sont pleinement opérationnelles.';

    if ('serviceWorker' in navigator) {
      serviceWorkerActive = true;
    }

    if ('Notification' in window) {
      pushEnabled = Notification.permission === 'granted';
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
      localStorage.setItem(DELIVERY_LOGS_KEY, JSON.stringify([newLog, ...all].slice(0, 100)));
    } catch (e) {
      console.error('Failed to save delivery log', e);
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

    // Log the delivery processes (In-App Channel)
    if (!isCategoryEnabled) {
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

import { db, isFirebaseConfigured, auth } from '../config/firebase';
import { collection, doc, getDocs, setDoc, deleteDoc, onSnapshot, Unsubscribe } from 'firebase/firestore';
import { Alert, AlertAudit, IncidentType, LocationCoordinates, SentinelRole } from '../types';
import { getAlertRadiusKm } from '../config/businessPlans';
import { calculateDistanceMeters } from '../services/IntelligenceService';
import { UserRepository } from './UserRepository';

const ALERTS_STORAGE_KEY = 'afrisos_alerts_v1';
const AUDITS_STORAGE_KEY = 'afrisos_audits_v1';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid || null,
      email: auth?.currentUser?.email || null,
      emailVerified: auth?.currentUser?.emailVerified || null,
      isAnonymous: auth?.currentUser?.isAnonymous || null,
      tenantId: auth?.currentUser?.tenantId || null,
      providerInfo: auth?.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Alert Error: ', JSON.stringify(errInfo));
}

const INITIAL_ALERTS: Alert[] = [];

const INITIAL_AUDITS: AlertAudit[] = [];

export class AlertRepository {
  private static readonly ALERTS_COLLECTION = 'alerts';
  private static readonly AUDITS_COLLECTION = 'alertAudits';
  private static cachedAlerts: Alert[] = [];
  private static cachedAudits: AlertAudit[] = [];
  private static isSubscribed = false;

  static getAll(): Alert[] {
    try {
      if (this.cachedAlerts.length > 0) {
        return this.cachedAlerts;
      }
      const raw = localStorage.getItem(ALERTS_STORAGE_KEY);
      if (!raw) {
        this.saveAll(INITIAL_ALERTS);
        this.cachedAlerts = INITIAL_ALERTS;
        return INITIAL_ALERTS;
      }
      const parsed = JSON.parse(raw);
      const cleaned = Array.isArray(parsed) ? parsed.filter(a => !a.simulation) : [];
      this.cachedAlerts = cleaned;
      return this.cachedAlerts;
    } catch {
      return INITIAL_ALERTS;
    }
  }

  static getActive(): Alert[] {
    const all = this.getAll();
    const now = new Date().toISOString();
    return all.map(alert => {
      if (alert.status === 'ACTIVE' && alert.expiresAt && alert.expiresAt < now) {
        return { ...alert, status: 'EXPIRED' as const, updatedAt: now };
      }
      return alert;
    });
  }

  static saveAll(alerts: Alert[]): void {
    try {
      this.cachedAlerts = alerts;
      localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(alerts));
    } catch (e) {
      console.error('Failed to save alerts repository', e);
    }
  }

  static getAudits(): AlertAudit[] {
    try {
      if (this.cachedAudits.length > 0) {
        return this.cachedAudits;
      }
      const raw = localStorage.getItem(AUDITS_STORAGE_KEY);
      if (!raw) {
        this.saveAudits(INITIAL_AUDITS);
        this.cachedAudits = INITIAL_AUDITS;
        return INITIAL_AUDITS;
      }
      this.cachedAudits = JSON.parse(raw);
      return this.cachedAudits;
    } catch {
      return INITIAL_AUDITS;
    }
  }

  static saveAudits(audits: AlertAudit[]): void {
    try {
      this.cachedAudits = audits;
      localStorage.setItem(AUDITS_STORAGE_KEY, JSON.stringify(audits));
    } catch (e) {
      console.error('Failed to save audits repository', e);
    }
  }

  static addAudit(audit: Omit<AlertAudit, 'auditId' | 'timestamp'>): AlertAudit {
    const audits = this.getAudits();
    const newAudit: AlertAudit = {
      ...audit,
      userId: audit.userId || auth?.currentUser?.uid || audit.actorId,
      auditId: `audit_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      timestamp: new Date().toISOString()
    };
    const updated = [newAudit, ...audits];
    this.saveAudits(updated);

    // Sync to Firestore in background
    if (isFirebaseConfigured && db) {
      const docPath = `${this.AUDITS_COLLECTION}/${newAudit.auditId}`;
      setDoc(doc(db, this.AUDITS_COLLECTION, newAudit.auditId), newAudit)
        .catch(err => handleFirestoreError(err, OperationType.WRITE, docPath));
    }

    return newAudit;
  }

  static addAlert(alert: Alert): Alert[] {
    const alerts = this.getAll();
    const updated = [alert, ...alerts];
    this.saveAll(updated);

    // Sync to Firestore in background
    if (isFirebaseConfigured && db) {
      const user = UserRepository.get();
      const role = user?.role || 'USER';
      const isPrivileged = role === 'ADMIN' || role === 'SENTINEL' || role === 'SENIOR_SENTINEL' || role === 'LEAD_SENTINEL' || role === 'FOUNDER' || role === 'COFOUNDER';

      if (!isPrivileged) {
        // Déplacer la création d'alerte côté serveur (Admin SDK) pour éviter l'erreur permission-denied client
        this.syncAlertViaServer(alert).catch(err => {
          console.warn('[AlertRepository] syncAlertViaServer non-blocking warning:', err?.message || err);
        });
        return updated;
      }

      const docPath = `${this.ALERTS_COLLECTION}/${alert.alertId}`;
      const payload = {
        alertId: alert.alertId,
        type: alert.type,
        severity: alert.severity,
        status: alert.status,
        title: alert.title,
        description: alert.description,
        latitude: alert.location.lat,
        longitude: alert.location.lng,
        city: alert.location.city || '',
        district: alert.location.district || '',
        addressName: alert.location.addressName || '',
        radius: alert.radius || 300,
        riskScore: alert.riskScore || 0,
        confidenceScore: alert.confidenceScore || 0,
        sourceEventIds: alert.sourceEventIds || [],
        sourceClusterIds: alert.sourceClusterIds || [],
        acknowledgedCount: alert.acknowledgedCount || 0,
        createdAt: alert.createdAt,
        updatedAt: alert.updatedAt,
        expiresAt: alert.expiresAt || '',
        createdBy: alert.createdBy || 'system',
        engineVersion: alert.engineVersion || 'AFRISOS_INTELLIGENCE_2.2',
        location: alert.location
      };
      setDoc(doc(db, this.ALERTS_COLLECTION, alert.alertId), payload)
        .catch(err => handleFirestoreError(err, OperationType.WRITE, docPath));
    }

    return updated;
  }

  static updateAlert(alertId: string, updates: Partial<Alert>): Alert[] {
    const alerts = this.getAll();
    const nowIso = new Date().toISOString();
    const updated = alerts.map(alert => 
      alert.alertId === alertId 
        ? { ...alert, ...updates, updatedAt: nowIso } 
        : alert
    );
    this.saveAll(updated);

    // Sync to Firestore in background (send only updated keys + updatedAt)
    if (isFirebaseConfigured && db) {
      const user = UserRepository.get();
      const role = user?.role || 'USER';
      const isPrivileged = role === 'ADMIN' || role === 'SENTINEL' || role === 'SENIOR_SENTINEL' || role === 'LEAD_SENTINEL' || role === 'FOUNDER' || role === 'COFOUNDER';

      if (!isPrivileged) {
        // Seuls les modérateurs/fondateurs synchronisent les modifications d'alerte dans Firestore
        return updated;
      }

      const docPath = `${this.ALERTS_COLLECTION}/${alertId}`;
      const cleanUpdates: Record<string, any> = { ...updates, updatedAt: nowIso };
      Object.keys(cleanUpdates).forEach(k => {
        if (cleanUpdates[k] === undefined) delete cleanUpdates[k];
      });
      setDoc(doc(db, this.ALERTS_COLLECTION, alertId), cleanUpdates, { merge: true })
        .catch(err => handleFirestoreError(err, OperationType.UPDATE, docPath));
    }

    return updated;
  }

  private static async syncAlertViaServer(alert: Alert): Promise<void> {
    try {
      if (typeof window === 'undefined' || !window.location?.origin) return;
      const incidentId = alert.sourceEventIds?.[0] || (alert.alertId.startsWith('alert_inc_') ? alert.alertId.replace(/^alert_/, '') : undefined);
      if (!incidentId) return;

      const token = await auth?.currentUser?.getIdToken().catch(() => null);
      if (!token) return;

      await fetch('/api/alerts/evaluate-incident', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ incidentId })
      });
    } catch (e) {
      console.warn('[AlertRepository] syncAlertViaServer non-blocking error:', e);
    }
  }

  static deleteAlert(alertId: string): Alert[] {
    const alerts = this.getAll();
    const updated = alerts.filter(a => a.alertId !== alertId);
    this.saveAll(updated);

    if (isFirebaseConfigured && db) {
      const docPath = `${this.ALERTS_COLLECTION}/${alertId}`;
      deleteDoc(doc(db, this.ALERTS_COLLECTION, alertId))
        .catch(err => handleFirestoreError(err, OperationType.DELETE, docPath));
    }

    return updated;
  }

  /**
   * Realtime Firestore listener for live alerts synchronization
   */
  static subscribeToAlerts(onUpdate: (alerts: Alert[]) => void): Unsubscribe | null {
    if (!isFirebaseConfigured || !db) {
      return null;
    }

    try {
      const colRef = collection(db, this.ALERTS_COLLECTION);
      return onSnapshot(colRef, (snapshot) => {
        const liveAlerts: Alert[] = [];
        snapshot.forEach((d) => {
          const data = d.data() as any;
          liveAlerts.push({
            alertId: data.alertId || d.id,
            type: data.type || 'autre',
            severity: data.severity || 'modere',
            status: data.status || 'ACTIVE',
            title: data.title || '',
            description: data.description || '',
            sourceEventIds: data.sourceEventIds || [],
            sourceClusterIds: data.sourceClusterIds || [],
            riskScore: data.riskScore ?? 50,
            confidenceScore: data.confidenceScore ?? 50,
            location: data.location || {
              lat: data.latitude || 0,
              lng: data.longitude || 0,
              city: data.city || 'Zone non définie',
              district: data.district || '',
              addressName: data.addressName || ''
            },
            radius: data.radius || 300,
            createdAt: data.createdAt || new Date().toISOString(),
            updatedAt: data.updatedAt || new Date().toISOString(),
            expiresAt: data.expiresAt || new Date(Date.now() + 4 * 3600000).toISOString(),
            createdBy: data.createdBy || 'system',
            validatedBy: data.validatedBy,
            resolvedBy: data.resolvedBy,
            engineVersion: data.engineVersion || 'AFRISOS_INTELLIGENCE_2.2',
            simulation: Boolean(data.simulation),
            acknowledgedCount: data.acknowledgedCount || 0
          });
        });

        this.saveAll(liveAlerts);
        onUpdate(liveAlerts);
      }, (err) => {
        console.warn('[AlertRepository] Firestore sync notice (using local store):', err?.message);
      });
    } catch (e) {
      console.warn('[AlertRepository] Subscription failed, using local store:', e);
      return null;
    }
  }

  static resetDemoData(): { alerts: Alert[]; audits: AlertAudit[] } {
    this.saveAll(INITIAL_ALERTS);
    this.saveAudits(INITIAL_AUDITS);
    return { alerts: INITIAL_ALERTS, audits: INITIAL_AUDITS };
  }

  static filterAlertsByRadius(alerts: Alert[], centerLat: number, centerLng: number, planId?: string): Alert[] {
    const maxRadiusKm = getAlertRadiusKm(planId);
    return alerts.filter(alert => {
      if (!alert?.location || typeof alert.location.lat !== 'number' || typeof alert.location.lng !== 'number') {
        return false;
      }
      const meters = calculateDistanceMeters(centerLat, centerLng, alert.location.lat, alert.location.lng);
      return meters <= maxRadiusKm * 1000;
    });
  }
}


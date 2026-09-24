import { db, isFirebaseConfigured, auth } from '../config/firebase';
import { collection, doc, getDocs, setDoc, deleteDoc, onSnapshot, Unsubscribe } from 'firebase/firestore';
import { Alert, AlertAudit, IncidentType, LocationCoordinates, SentinelRole } from '../types';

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

const INITIAL_ALERTS: Alert[] = [
  {
    alertId: 'alert_inondation_cocody_1',
    type: 'inondation',
    severity: 'critique',
    status: 'ACTIVE',
    title: '🚨 CRITIQUE : Voie Inondée au Carrefour de la Vie',
    description: 'Hauteur d\'eau supérieure à 45cm constatée. Axe impraticable pour les véhicules légers. Déviation recommandée via le Boulevard Mitterrand.',
    sourceEventIds: ['inc_inond_demo_1', 'inc_inond_demo_2'],
    sourceClusterIds: ['sit_cocody_0'],
    riskScore: 88,
    confidenceScore: 85,
    location: {
      lat: 5.333,
      lng: -4.018,
      city: 'Abidjan',
      district: 'Cocody',
      addressName: 'Carrefour de la Vie'
    },
    radius: 350,
    createdAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
    expiresAt: new Date(Date.now() + 3.5 * 60 * 60 * 1000).toISOString(),
    createdBy: 'system',
    engineVersion: 'AFRISOS_INTELLIGENCE_2.2',
    simulation: true,
    acknowledgedCount: 14
  },
  {
    alertId: 'alert_incendie_plateau_1',
    type: 'incendie',
    severity: 'eleve',
    status: 'PENDING_REVIEW',
    title: '⚠️ EN ATTENTE : Incendie de détritus à proximité des tours administratives',
    description: 'Forte fumée signalée près de la Tour C. Les sapeurs-pompiers sont alertés. Attente de confirmation officielle ou validation du Fondateur.',
    sourceEventIds: ['inc_incendie_demo_1'],
    sourceClusterIds: ['sit_plateau_1'],
    riskScore: 72,
    confidenceScore: 48,
    location: {
      lat: 5.325,
      lng: -4.019,
      city: 'Abidjan',
      district: 'Plateau',
      addressName: 'Avenue des Ministères'
    },
    radius: 200,
    createdAt: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
    expiresAt: new Date(Date.now() + 3.75 * 60 * 60 * 1000).toISOString(),
    createdBy: 'user_sentinel_12',
    engineVersion: 'AFRISOS_INTELLIGENCE_2.2',
    simulation: true,
    acknowledgedCount: 0
  },
  {
    alertId: 'alert_accident_yop_1',
    type: 'accident',
    severity: 'modere',
    status: 'RESOLVED',
    title: '✅ RÉSOLU : Collision Boulevard Principal Yopougon',
    description: 'Accident dégagé par les services de sécurité. Le trafic reprend progressivement sur la voie rapide.',
    sourceEventIds: ['inc_acc_demo_1'],
    sourceClusterIds: ['sit_yopougon_0'],
    riskScore: 45,
    confidenceScore: 90,
    location: {
      lat: 5.312,
      lng: -4.022,
      city: 'Abidjan',
      district: 'Yopougon',
      addressName: 'Siporex, Boulevard Principal'
    },
    radius: 250,
    createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
    expiresAt: new Date(Date.now() + 1 * 60 * 60 * 1000).toISOString(),
    createdBy: 'system',
    resolvedBy: 'jhs.kmj7@gmail.com',
    engineVersion: 'AFRISOS_INTELLIGENCE_2.2',
    simulation: true,
    acknowledgedCount: 22
  },
  {
    alertId: 'alert_coupure_abobo_1',
    type: 'coupure',
    severity: 'faible',
    status: 'EXPIRED',
    title: '🕒 EXPIRÉ : Baisse de tension réseau CIE',
    description: 'Instabilité signalée sur le sous-secteur Abobo-Té. Durée estimée 2h.',
    sourceEventIds: ['inc_coupure_demo_1'],
    sourceClusterIds: ['sit_abobo_0'],
    riskScore: 25,
    confidenceScore: 65,
    location: {
      lat: 5.362,
      lng: -4.035,
      city: 'Abidjan',
      district: 'Abobo',
      addressName: 'Abobo Baoulé'
    },
    radius: 500,
    createdAt: new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    expiresAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    createdBy: 'system',
    engineVersion: 'AFRISOS_INTELLIGENCE_2.2',
    simulation: true,
    acknowledgedCount: 5
  }
];

const INITIAL_AUDITS: AlertAudit[] = [
  {
    auditId: 'audit_1',
    actorId: 'system',
    actorRole: 'FOUNDER',
    action: 'CREATE',
    alertId: 'alert_inondation_cocody_1',
    timestamp: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
    reason: 'Génération automatique d\'alerte critique via Intelligence Engine (Confiance: 85%)'
  },
  {
    auditId: 'audit_2',
    actorId: 'user_sentinel_12',
    actorRole: 'SENTINEL',
    action: 'CREATE',
    alertId: 'alert_incendie_plateau_1',
    timestamp: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
    reason: 'Signalement d\'un incendie présumé près de la Tour Administrative.'
  },
  {
    auditId: 'audit_3',
    actorId: 'jhs.kmj7@gmail.com',
    actorRole: 'FOUNDER',
    action: 'RESOLVE',
    alertId: 'alert_accident_yop_1',
    timestamp: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
    reason: 'Dégagement officiel constaté par les Sentinelles locales. Circulation fluide.'
  }
];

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
      this.cachedAlerts = JSON.parse(raw);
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
    const updated = alerts.map(alert => 
      alert.alertId === alertId 
        ? { ...alert, ...updates, updatedAt: new Date().toISOString() } 
        : alert
    );
    this.saveAll(updated);

    // Sync to Firestore in background
    if (isFirebaseConfigured && db) {
      const docPath = `${this.ALERTS_COLLECTION}/${alertId}`;
      const target = updated.find(a => a.alertId === alertId);
      if (target) {
        setDoc(doc(db, this.ALERTS_COLLECTION, alertId), target, { merge: true })
          .catch(err => handleFirestoreError(err, OperationType.UPDATE, docPath));
      }
    }

    return updated;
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

        if (liveAlerts.length > 0) {
          this.saveAll(liveAlerts);
          onUpdate(liveAlerts);
        }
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
}

import { Alert, AlertAudit, IncidentType, LocationCoordinates } from '../types';

const ALERTS_STORAGE_KEY = 'afrisos_alerts_v1';
const AUDITS_STORAGE_KEY = 'afrisos_audits_v1';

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
    createdAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(), // 30 mins ago
    updatedAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
    expiresAt: new Date(Date.now() + 3.5 * 60 * 60 * 1000).toISOString(),
    createdBy: 'system',
    engineVersion: 'AFRISOS_INTELLIGENCE_2.2',
    simulation: false,
    acknowledgedCount: 14
  },
  {
    alertId: 'alert_incendie_plateau_1',
    type: 'incendie',
    severity: 'eleve',
    status: 'PENDING_REVIEW',
    title: '⚠️ EN ATTENTE : Incendie de détritus à proximité des tours administrative',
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
    createdAt: new Date(Date.now() - 15 * 60 * 1000).toISOString(), // 15 mins ago
    updatedAt: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
    expiresAt: new Date(Date.now() + 3.75 * 60 * 60 * 1000).toISOString(),
    createdBy: 'user_sentinel_12',
    engineVersion: 'AFRISOS_INTELLIGENCE_2.2',
    simulation: false,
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
    createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(), // 3h ago
    updatedAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
    expiresAt: new Date(Date.now() + 1 * 60 * 60 * 1000).toISOString(),
    createdBy: 'system',
    resolvedBy: 'founder_account_1',
    engineVersion: 'AFRISOS_INTELLIGENCE_2.2',
    simulation: false,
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
    createdAt: new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString(), // 6h ago
    updatedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    expiresAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    createdBy: 'system',
    engineVersion: 'AFRISOS_INTELLIGENCE_2.2',
    simulation: false,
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
    actorId: 'founder_account_1',
    actorRole: 'FOUNDER',
    action: 'RESOLVE',
    alertId: 'alert_accident_yop_1',
    timestamp: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
    reason: 'Dégagement officiel constaté par les Sentinelles locales. Circulation fluide.'
  }
];

export class AlertRepository {
  static getAll(): Alert[] {
    try {
      const raw = localStorage.getItem(ALERTS_STORAGE_KEY);
      if (!raw) {
        this.saveAll(INITIAL_ALERTS);
        return INITIAL_ALERTS;
      }
      return JSON.parse(raw);
    } catch {
      return INITIAL_ALERTS;
    }
  }

  static getActive(): Alert[] {
    const all = this.getAll();
    const now = new Date().toISOString();
    return all.map(alert => {
      // Auto expire checking
      if (alert.status === 'ACTIVE' && alert.expiresAt < now) {
        return { ...alert, status: 'EXPIRED' as const, updatedAt: now };
      }
      return alert;
    });
  }

  static saveAll(alerts: Alert[]): void {
    try {
      localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(alerts));
    } catch (e) {
      console.error('Failed to save alerts repository', e);
    }
  }

  static getAudits(): AlertAudit[] {
    try {
      const raw = localStorage.getItem(AUDITS_STORAGE_KEY);
      if (!raw) {
        this.saveAudits(INITIAL_AUDITS);
        return INITIAL_AUDITS;
      }
      return JSON.parse(raw);
    } catch {
      return INITIAL_AUDITS;
    }
  }

  static saveAudits(audits: AlertAudit[]): void {
    try {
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
    this.saveAudits([newAudit, ...audits]);
    return newAudit;
  }

  static addAlert(alert: Alert): Alert[] {
    const alerts = this.getAll();
    const updated = [alert, ...alerts];
    this.saveAll(updated);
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
    return updated;
  }

  static resetDemoData(): { alerts: Alert[]; audits: AlertAudit[] } {
    this.saveAll(INITIAL_ALERTS);
    this.saveAudits(INITIAL_AUDITS);
    return { alerts: INITIAL_ALERTS, audits: INITIAL_AUDITS };
  }
}

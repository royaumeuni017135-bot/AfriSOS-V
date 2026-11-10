import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import fs from 'fs';
import path from 'path';

import { registerProFleetRoutes } from '../../server/pro/fleetRoutes';
import { CANONICAL_DEFAULT_MODULES } from '../config/defaultModules';
import { BUSINESS_PLANS } from '../config/businessPlans';
import { PLAN_LIMITS } from '../shared/proLimits';
import { FOUNDER_UID, FOUNDER_EMAIL } from '../config/founder';
import { ProDashboardView } from '../components/Views/ProDashboardView';

// Mock Auth & ModuleRegistry & EffectivePlan for UI tests
let mockAuthValue: any = {
  user: { id: 'u_owner_1', name: 'Patron Taxi', email: 'patron@taxi.ci', role: 'USER' },
  firebaseUser: { uid: 'u_owner_1', email: 'patron@taxi.ci', emailVerified: true },
  isAuthenticated: true,
  isGuest: false
};

let mockEffectivePlanValue: any = {
  planId: 'FREE',
  userPlan: { userId: 'u_owner_1', planId: 'FREE', status: 'active' },
  isFounder: false,
  clearSimulatedPlan: vi.fn()
};

let mockModuleRegistryValue: any = {
  isModuleActive: () => true,
  isSuperFounder: false
};

vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockAuthValue
}));

vi.mock('../hooks/useEffectivePlan', () => ({
  useEffectivePlan: () => mockEffectivePlanValue
}));

vi.mock('../context/ModuleRegistryContext', () => ({
  useModuleRegistry: () => mockModuleRegistryValue,
  useSubFeature: () => ({ isActive: true, isVisible: true })
}));

const mockFetchProWorkspaceFirestore = vi.fn();
const mockGetLivePositionsFirestore = vi.fn();
const mockToggleMemberDutyStatusFirestore = vi.fn();
const mockTriggerFleetAlertFirestore = vi.fn();
const mockAcknowledgeFleetAlertFirestore = vi.fn();
const mockCloseFleetAlertFirestore = vi.fn();
const mockAssignVehicleDriverFirestore = vi.fn();
const mockJoinBusinessTeamFirestore = vi.fn();

vi.mock('../services/proBusinessService', async () => {
  const actual = await vi.importActual<any>('../services/proBusinessService');
  return {
    ...actual,
    fetchProWorkspaceFirestore: (...args: any[]) => mockFetchProWorkspaceFirestore(...args),
    getLivePositionsFirestore: (...args: any[]) => mockGetLivePositionsFirestore(...args),
    toggleMemberDutyStatusFirestore: (...args: any[]) => mockToggleMemberDutyStatusFirestore(...args),
    triggerFleetAlertFirestore: (...args: any[]) => mockTriggerFleetAlertFirestore(...args),
    acknowledgeFleetAlertFirestore: (...args: any[]) => mockAcknowledgeFleetAlertFirestore(...args),
    closeFleetAlertFirestore: (...args: any[]) => mockCloseFleetAlertFirestore(...args),
    assignVehicleDriverFirestore: (...args: any[]) => mockAssignVehicleDriverFirestore(...args),
    joinBusinessTeamFirestore: (...args: any[]) => mockJoinBusinessTeamFirestore(...args)
  };
});

function createInMemoryFirestore() {
  const store = new Map<string, Record<string, any>>();
  let idCounter = 1;

  function makeDocRef(docPath: string): any {
    return {
      id: docPath.split('/').pop() || '',
      path: docPath,
      async get() {
        const data = store.get(docPath);
        return {
          id: docPath.split('/').pop() || '',
          exists: data !== undefined,
          ref: makeDocRef(docPath),
          data: () => (data ? JSON.parse(JSON.stringify(data)) : undefined)
        };
      },
      async set(data: Record<string, any>, options?: { merge?: boolean }) {
        const cloned = JSON.parse(JSON.stringify(data));
        if (options?.merge && store.has(docPath)) {
          store.set(docPath, { ...store.get(docPath)!, ...cloned });
        } else {
          store.set(docPath, cloned);
        }
      },
      async update(data: Record<string, any>) {
        const existing = store.get(docPath) || {};
        const cloned = JSON.parse(JSON.stringify(data));
        store.set(docPath, { ...existing, ...cloned });
      },
      async delete() {
        store.delete(docPath);
      },
      collection(subName: string) {
        return makeCollectionRef(`${docPath}/${subName}`);
      }
    };
  }

  function makeQuery(
    colPath: string,
    filters: Array<{ field: string; op: string; val: any }> = [],
    limitCount?: number
  ): any {
    return {
      where(field: string, op: string, val: any) {
        return makeQuery(colPath, [...filters, { field, op, val }], limitCount);
      },
      limit(n: number) {
        return makeQuery(colPath, filters, n);
      },
      async get() {
        const prefix = `${colPath}/`;
        let docs: any[] = [];
        for (const [k, v] of store.entries()) {
          if (k.startsWith(prefix)) {
            const rest = k.slice(prefix.length);
            if (!rest.includes('/')) {
              const matches = filters.every((f) => {
                const fieldVal = v[f.field];
                if (f.op === '==') return fieldVal === f.val;
                if (f.op === 'array-contains') {
                  return Array.isArray(fieldVal) && fieldVal.includes(f.val);
                }
                return true;
              });
              if (matches) {
                docs.push({
                  id: rest,
                  ref: makeDocRef(k),
                  exists: true,
                  data: () => JSON.parse(JSON.stringify(v))
                });
              }
            }
          }
        }
        if (typeof limitCount === 'number') {
          docs = docs.slice(0, limitCount);
        }
        return {
          docs,
          size: docs.length,
          empty: docs.length === 0,
          forEach(cb: (d: any) => void) {
            docs.forEach(cb);
          }
        };
      }
    };
  }

  function makeCollectionRef(colPath: string): any {
    const q = makeQuery(colPath);
    return {
      ...q,
      doc(id?: string) {
        const actualId = id || `doc_${idCounter++}`;
        return makeDocRef(`${colPath}/${actualId}`);
      },
      async add(data: Record<string, any>) {
        const id = `doc_${idCounter++}`;
        const ref = makeDocRef(`${colPath}/${id}`);
        await ref.set(data);
        return ref;
      }
    };
  }

  return {
    store,
    collection(name: string) {
      return makeCollectionRef(name);
    },
    batch() {
      const ops: Array<() => Promise<void>> = [];
      return {
        set(ref: any, data: any, opts?: any) {
          ops.push(() => ref.set(data, opts));
        },
        update(ref: any, data: any) {
          ops.push(() => ref.update(data));
        },
        delete(ref: any) {
          ops.push(() => ref.delete());
        },
        async commit() {
          for (const op of ops) await op();
        }
      };
    }
  };
}

function createFleetTestApp(db: any, moduleOperational = true) {
  const routes = new Map<string, (req: any, res: any) => Promise<any>>();
  const app = {
    get(routePath: string, handler: any) {
      routes.set(`GET ${routePath}`, handler);
    },
    post(routePath: string, handler: any) {
      routes.set(`POST ${routePath}`, handler);
    }
  };

  registerProFleetRoutes(app as any, {
    getAdminDb: () => db,
    authenticateFirebaseRequest: async (req: any) => req._testAuthUser || null,
    rejectIfEmailUnverified: (res: any, authUser: any) => {
      if (authUser && authUser.email && authUser.email_verified === false && !authUser.supremeFounder) {
        res.status(403).json({ error: 'Veuillez vérifier votre adresse e-mail.' });
        return true;
      }
      return false;
    },
    assertModuleOperationalForCitizen: async (req: any) => {
      if (req._testAuthUser?.supremeFounder) {
        return { allowed: true };
      }
      if (!moduleOperational) {
        return {
          allowed: false,
          status: 403,
          error: 'Le module « Espace Flotte Pro » est actuellement verrouillé (HIDDEN).'
        };
      }
      return { allowed: true };
    },
    verifyFounderAuth: async (req: any) => {
      if (req._testAuthUser?.supremeFounder) {
        return { authorized: true, uid: req._testAuthUser.uid, email: req._testAuthUser.email };
      }
      return { authorized: false, error: 'Droits Fondateur requis.' };
    }
  });

  async function callRoute(
    method: 'GET' | 'POST',
    routePath: string,
    options: { authUser?: any; body?: any; query?: any } = {}
  ) {
    const handler = routes.get(`${method} ${routePath}`);
    if (!handler) throw new Error(`Route not found: ${method} ${routePath}`);
    let statusCode = 200;
    let jsonBody: any = null;
    const req = {
      _testAuthUser: options.authUser || null,
      _testDb: db,
      body: options.body || {},
      query: options.query || {},
      headers: {}
    };
    const res = {
      status(code: number) {
        statusCode = code;
        return res;
      },
      json(payload: any) {
        jsonBody = payload;
        return res;
      }
    };
    await handler(req, res);
    return { status: statusCode, body: jsonBody };
  }

  return { callRoute };
}

describe('Chantier Espace Flotte Pro — Sécurité, Vie Privée, Rôles & Espace 6 Onglets', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('1. Verrouille par défaut les modules Pro en HIDDEN (isCitizenVisible = false) dans defaultModules.ts', () => {
    const proModIds = ['pro_dashboard', 'pro_verification', 'pro_fleet_monitoring', 'pro_zone_alerts'];
    for (const id of proModIds) {
      const mod = CANONICAL_DEFAULT_MODULES.find((m) => m.id === id);
      expect(mod).toBeDefined();
      expect(mod?.status).toBe('HIDDEN');
      expect(mod?.isCitizenVisible).toBe(false);
    }
  });

  it('2. Aligne businessPlans.ts sur la source unique PLAN_LIMITS sans promesses fictives ("illimité", "API")', () => {
    expect(BUSINESS_PLANS.FREE.limits.maxActiveAlertsRadiusKm).toBe(PLAN_LIMITS.FREE.alertRadiusKm);
    expect(BUSINESS_PLANS.PREMIUM_CHAUFFEUR.limits.maxActiveAlertsRadiusKm).toBe(
      PLAN_LIMITS.PREMIUM_CHAUFFEUR.alertRadiusKm
    );
    expect(BUSINESS_PLANS.PRO.limits.maxActiveAlertsRadiusKm).toBe(PLAN_LIMITS.PRO.alertRadiusKm);
    expect(BUSINESS_PLANS.ENTERPRISE.limits.maxActiveAlertsRadiusKm).toBe(
      PLAN_LIMITS.ENTERPRISE.alertRadiusKm
    );
    expect(BUSINESS_PLANS.ENTERPRISE.features.join(' ')).toContain(
      `Jusqu'à ${PLAN_LIMITS.ENTERPRISE.maxMembers} membres`
    );

    const allFeaturesText = Object.values(BUSINESS_PLANS)
      .flatMap((p) => p.features)
      .join(' ');
    expect(allFeaturesText).not.toMatch(/illimit/i);
    expect(allFeaturesText).not.toMatch(/API & Intégration SI/i);
  });

  it('3. Refuse les citoyens quand le module est HIDDEN (403), mais laisse toujours passer le Fondateur', async () => {
    const db = createInMemoryFirestore();
    const { callRoute } = createFleetTestApp(db, false); // module locked (HIDDEN)

    const citizenRes = await callRoute('GET', '/api/pro/workspace', {
      authUser: { uid: 'u_citizen', email: 'citoyen@afrisos.ci', email_verified: true, supremeFounder: false }
    });
    expect(citizenRes.status).toBe(403);
    expect(citizenRes.body.error).toMatch(/verrouillé/i);

    const founderRes = await callRoute('GET', '/api/pro/workspace', {
      authUser: { uid: FOUNDER_UID, email: FOUNDER_EMAIL, email_verified: true, supremeFounder: true }
    });
    expect(founderRes.status).toBe(200);
    expect(founderRes.body.success).toBe(true);
  });

  it('4. Refuse les comptes à e-mail non vérifié sur les routes /api/pro/*', async () => {
    const db = createInMemoryFirestore();
    const { callRoute } = createFleetTestApp(db, true);

    const unverifiedRes = await callRoute('POST', '/api/pro/duty/toggle', {
      authUser: { uid: 'u_unverified', email: 'unverified@afrisos.ci', email_verified: false },
      body: { businessId: 'biz_1', onDuty: true }
    });
    expect(unverifiedRes.status).toBe(403);
    expect(unverifiedRes.body.error).toMatch(/vérifier votre adresse e-mail/i);
  });

  it('5. VIE PRIVÉE : stocke les positions dans businesses/{id}/livePositions/{uid}, un chauffeur ne voit que lui-même, le Patron voit tous les agents en service, et "Hors service" supprime immédiatement la position', async () => {
    const db = createInMemoryFirestore();
    const { callRoute } = createFleetTestApp(db, true);

    const bizId = 'biz_taxis_1';
    await db.collection('businesses').doc(bizId).set({
      id: bizId,
      companyName: 'Taxis Ivoire',
      sector: 'Transport',
      ownerUserId: 'u_patron',
      memberUids: ['u_patron', 'u_chef', 'u_driver_1', 'u_driver_2'],
      managerUids: ['u_patron', 'u_chef']
    });
    await db.collection('businesses').doc(bizId).collection('members').doc('u_patron').set({
      id: 'u_patron',
      userId: 'u_patron',
      name: 'Patron Kouadio',
      role: 'OWNER',
      status: 'active'
    });
    await db.collection('businesses').doc(bizId).collection('members').doc('u_chef').set({
      id: 'u_chef',
      userId: 'u_chef',
      name: 'Chef Bakary',
      role: 'FIELD_ORGANIZER',
      status: 'active'
    });
    await db.collection('businesses').doc(bizId).collection('members').doc('u_driver_1').set({
      id: 'u_driver_1',
      userId: 'u_driver_1',
      name: 'Chauffeur Yao',
      role: 'MEMBER',
      status: 'active',
      assignedVehicleName: 'Toyota Corolla #01'
    });
    await db.collection('businesses').doc(bizId).collection('members').doc('u_driver_2').set({
      id: 'u_driver_2',
      userId: 'u_driver_2',
      name: 'Chauffeur Koné',
      role: 'MEMBER',
      status: 'active',
      assignedVehicleName: 'Hyundai i10 #02'
    });

    // Les 2 chauffeurs passent "En service"
    const d1On = await callRoute('POST', '/api/pro/duty/toggle', {
      authUser: { uid: 'u_driver_1', email: 'yao@taxi.ci', email_verified: true },
      body: { businessId: bizId, onDuty: true, location: { lat: 5.351, lng: -4.012 } }
    });
    expect(d1On.status).toBe(200);

    const d2On = await callRoute('POST', '/api/pro/duty/toggle', {
      authUser: { uid: 'u_driver_2', email: 'kone@taxi.ci', email_verified: true },
      body: { businessId: bizId, onDuty: true, location: { lat: 5.362, lng: -4.025 } }
    });
    expect(d2On.status).toBe(200);

    // 1) Vérifie que le document de l'entreprise NE CONTIENT AUCUNE position GPS
    const bizDoc = (await db.collection('businesses').doc(bizId).get()).data();
    expect(bizDoc.livePositions).toBeUndefined();
    expect(bizDoc.lat).toBeUndefined();

    // 2) Vérifie que la sous-collection livePositions contient expiresAt à ~30 jours
    const pos1Doc = (
      await db.collection('businesses').doc(bizId).collection('livePositions').doc('u_driver_1').get()
    ).data();
    expect(pos1Doc).toBeDefined();
    expect(pos1Doc.lat).toBe(5.351);
    expect(new Date(pos1Doc.expiresAt).getTime()).toBeGreaterThan(Date.now() + 29 * 24 * 60 * 60 * 1000);

    // 3) Le Chauffeur 1 appelle /api/pro/live-positions -> il ne voit QUE lui-même !
    const driverViewRes = await callRoute('GET', '/api/pro/live-positions', {
      authUser: { uid: 'u_driver_1', email: 'yao@taxi.ci', email_verified: true },
      query: { businessId: bizId }
    });
    expect(driverViewRes.status).toBe(200);
    expect(driverViewRes.body.positions).toHaveLength(1);
    expect(driverViewRes.body.positions[0].userId).toBe('u_driver_1');

    // 4) Le Chef de terrain et le Patron voient les 2 chauffeurs en service
    const chefViewRes = await callRoute('GET', '/api/pro/live-positions', {
      authUser: { uid: 'u_chef', email: 'chef@taxi.ci', email_verified: true },
      query: { businessId: bizId }
    });
    expect(chefViewRes.status).toBe(200);
    expect(chefViewRes.body.positions).toHaveLength(2);

    // 5) Dès que Chauffeur 1 passe "Hors service", sa position est immédiatement supprimée de Firestore
    const d1Off = await callRoute('POST', '/api/pro/duty/toggle', {
      authUser: { uid: 'u_driver_1', email: 'yao@taxi.ci', email_verified: true },
      body: { businessId: bizId, onDuty: false }
    });
    expect(d1Off.status).toBe(200);

    const deletedSnap = await db
      .collection('businesses')
      .doc(bizId)
      .collection('livePositions')
      .doc('u_driver_1')
      .get();
    expect(deletedSnap.exists).toBe(false);

    const patronAfterOff = await callRoute('GET', '/api/pro/live-positions', {
      authUser: { uid: 'u_patron', email: 'patron@taxi.ci', email_verified: true },
      query: { businessId: bizId }
    });
    expect(patronAfterOff.body.positions).toHaveLength(1);
    expect(patronAfterOff.body.positions[0].userId).toBe('u_driver_2');
  });

  it('6. Gère l’assignation Chauffeur ↔ Véhicule et le cycle complet d’une Alerte Flotte (Ouverte → Prise en charge → Clôturée)', async () => {
    const db = createInMemoryFirestore();
    const { callRoute } = createFleetTestApp(db, true);

    const bizId = 'biz_sec_1';
    await db.collection('businesses').doc(bizId).set({
      id: bizId,
      companyName: 'Gardiennage Élite',
      sector: 'Autre',
      ownerUserId: 'u_patron',
      memberUids: ['u_patron', 'u_chef', 'u_agent'],
      managerUids: ['u_patron', 'u_chef']
    });
    await db.collection('businesses').doc(bizId).collection('members').doc('u_patron').set({
      id: 'u_patron',
      userId: 'u_patron',
      name: 'Directeur Touré',
      role: 'OWNER',
      status: 'active'
    });
    await db.collection('businesses').doc(bizId).collection('members').doc('u_chef').set({
      id: 'u_chef',
      userId: 'u_chef',
      name: 'Chef Superviseur',
      role: 'FIELD_ORGANIZER',
      status: 'active'
    });
    await db.collection('businesses').doc(bizId).collection('members').doc('u_agent').set({
      id: 'u_agent',
      userId: 'u_agent',
      name: 'Agent Bamba',
      role: 'MEMBER',
      status: 'active'
    });
    await db.collection('businesses').doc(bizId).collection('vehicles').doc('veh_1').set({
      id: 'veh_1',
      businessId: bizId,
      fleetId: 'fl_1',
      name: 'Pickup Intervention 04',
      type: 'Utilitaire',
      status: 'ACTIF'
    });

    // Un simple agent (MEMBER) ne peut pas assigner un véhicule
    const forbiddenAssign = await callRoute('POST', '/api/pro/vehicle/assign', {
      authUser: { uid: 'u_agent', email: 'bamba@sec.ci', email_verified: true },
      body: { businessId: bizId, vehicleId: 'veh_1', driverMemberId: 'u_agent' }
    });
    expect(forbiddenAssign.status).toBe(403);

    // Le Chef de terrain assigne Agent Bamba au Pickup 04
    const okAssign = await callRoute('POST', '/api/pro/vehicle/assign', {
      authUser: { uid: 'u_chef', email: 'chef@sec.ci', email_verified: true },
      body: { businessId: bizId, vehicleId: 'veh_1', driverMemberId: 'u_agent' }
    });
    expect(okAssign.status).toBe(200);
    expect(okAssign.body.assignedDriverName).toBe('Agent Bamba');

    // Agent Bamba déclenche une alerte SOS Flotte
    const triggerRes = await callRoute('POST', '/api/pro/alerts/trigger', {
      authUser: { uid: 'u_agent', email: 'bamba@sec.ci', email_verified: true },
      body: {
        businessId: bizId,
        type: 'SOS',
        message: 'Besoin de renfort immédiat zone industrielle',
        lat: 5.34,
        lng: -4.02
      }
    });
    expect(triggerRes.status).toBe(201);
    const alertId = triggerRes.body.alert.id;
    expect(triggerRes.body.alert.status).toBe('OPEN');
    expect(triggerRes.body.alert.vehicleName).toBe('Pickup Intervention 04');

    // Le Chef de terrain prend l'alerte en charge
    const ackRes = await callRoute('POST', '/api/pro/alerts/acknowledge', {
      authUser: { uid: 'u_chef', email: 'chef@sec.ci', email_verified: true },
      body: { businessId: bizId, alertId }
    });
    expect(ackRes.status).toBe(200);

    const afterAck = (
      await db.collection('businesses').doc(bizId).collection('alerts').doc(alertId).get()
    ).data();
    expect(afterAck.status).toBe('ACKNOWLEDGED');
    expect(afterAck.acknowledgedByName).toBe('Chef Superviseur');

    // Le Chef de terrain clôture l'alerte avec une note
    const closeRes = await callRoute('POST', '/api/pro/alerts/close', {
      authUser: { uid: 'u_chef', email: 'chef@sec.ci', email_verified: true },
      body: { businessId: bizId, alertId, closingNote: 'Équipe de renfort sur place, situation calme' }
    });
    expect(closeRes.status).toBe(200);

    const afterClose = (
      await db.collection('businesses').doc(bizId).collection('alerts').doc(alertId).get()
    ).data();
    expect(afterClose.status).toBe('CLOSED');
    expect(afterClose.closingNote).toBe('Équipe de renfort sur place, situation calme');
  });

  it('7. MIGRATION FONDATEUR (/api/pro/admin/migrate-member-uids) : ajoute memberUids, managerUids et inviteCode aux entreprises existantes sans rien supprimer', async () => {
    const db = createInMemoryFirestore();
    const { callRoute } = createFleetTestApp(db, true);

    // Ancienne entreprise sans memberUids ni inviteCode
    await db.collection('businesses').doc('biz_legacy_1').set({
      id: 'biz_legacy_1',
      companyName: 'Ancienne Flotte Scolaire',
      ownerUserId: 'u_legacy_owner',
      sector: 'Transport'
    });
    await db
      .collection('businesses')
      .doc('biz_legacy_1')
      .collection('members')
      .doc('m_driver_legacy')
      .set({
        id: 'm_driver_legacy',
        userId: 'u_legacy_driver',
        name: 'Chauffeur Car Scolaire',
        role: 'MEMBER',
        status: 'active'
      });

    // Un citoyen non-fondateur est refusé
    const citizenTry = await callRoute('POST', '/api/pro/admin/migrate-member-uids', {
      authUser: { uid: 'u_legacy_owner', email: 'owner@ecole.ci', email_verified: true, supremeFounder: false }
    });
    expect(citizenTry.status).toBe(403);

    // Le Fondateur exécute la migration
    const founderMigrate = await callRoute('POST', '/api/pro/admin/migrate-member-uids', {
      authUser: { uid: FOUNDER_UID, email: FOUNDER_EMAIL, email_verified: true, supremeFounder: true }
    });
    expect(founderMigrate.status).toBe(200);
    expect(founderMigrate.body.migratedCount).toBe(1);

    const migratedBiz = (await db.collection('businesses').doc('biz_legacy_1').get()).data();
    expect(migratedBiz.companyName).toBe('Ancienne Flotte Scolaire');
    expect(migratedBiz.memberUids).toEqual(expect.arrayContaining(['u_legacy_owner', 'u_legacy_driver']));
    expect(migratedBiz.managerUids).toContain('u_legacy_owner');
    expect(migratedBiz.inviteCode).toMatch(/^AFS-PRO-/);
  });

  it('8. Vérifie que firestore.rules ferme toutes les écritures clientes sur businesses et protège livePositions', () => {
    const rulesContent = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf-8');
    expect(rulesContent).toContain('match /businesses/{bizId}');
    expect(rulesContent).toContain('match /livePositions/{posUid}');
    expect(rulesContent).toContain('(isAuthenticated() && request.auth.uid == posUid) || isBusinessManager()');
  });

  it('9. Affiche les 6 onglets (Accueil, Équipe, Véhicules, Carte, Alertes, Réglages) et masque la barre mode test pour un citoyen', async () => {
    mockFetchProWorkspaceFirestore.mockResolvedValue({
      business: {
        id: 'biz_ui_1',
        companyName: 'Flotte Express Abidjan',
        sector: 'Livraison',
        ownerUserId: 'u_owner_1',
        contactEmail: 'contact@express.ci',
        verificationStatus: 'verified',
        inviteCode: 'AFS-PRO-EXP1',
        planId: 'PRO',
        createdAt: new Date().toISOString()
      },
      myRole: 'OWNER',
      fleets: [{ id: 'fl_1', businessId: 'biz_ui_1', name: 'Flotte Sud', vehiclesCount: 1, driversCount: 1 }],
      vehicles: [
        {
          id: 'v_1',
          businessId: 'biz_ui_1',
          fleetId: 'fl_1',
          name: 'Fourgon 01',
          type: 'Utilitaire',
          registration: '1234-CI-01',
          status: 'ACTIF',
          assignedDriverName: 'Patron Taxi'
        }
      ],
      members: [
        {
          id: 'u_owner_1',
          businessId: 'biz_ui_1',
          userId: 'u_owner_1',
          name: 'Patron Taxi',
          email: 'patron@taxi.ci',
          role: 'OWNER',
          status: 'active',
          onDuty: true
        }
      ],
      alerts: []
    });
    mockGetLivePositionsFirestore.mockResolvedValue([
      {
        userId: 'u_owner_1',
        businessId: 'biz_ui_1',
        memberName: 'Patron Taxi',
        role: 'OWNER',
        vehicleName: 'Fourgon 01',
        lat: 5.3484,
        lng: -4.0197,
        updatedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 86400000).toISOString()
      }
    ]);

    render(<ProDashboardView onBack={vi.fn()} onOpenPlans={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByTestId('pro-workspace-tabs')).toBeTruthy();
    });

    // Les 6 onglets sont présents
    expect(screen.getByTestId('pro-tab-accueil')).toBeTruthy();
    expect(screen.getByTestId('pro-tab-equipe')).toBeTruthy();
    expect(screen.getByTestId('pro-tab-vehicules')).toBeTruthy();
    expect(screen.getByTestId('pro-tab-carte')).toBeTruthy();
    expect(screen.getByTestId('pro-tab-alertes')).toBeTruthy();
    expect(screen.getByTestId('pro-tab-reglages')).toBeTruthy();

    // Citoyen ordinaire : aucune barre mode test Fondateur visible
    expect(screen.queryByLabelText(/Mode test fondateur/i)).toBeNull();

    // Navigation entre les onglets Alertes et Carte
    fireEvent.click(screen.getByTestId('pro-tab-alertes'));
    expect(screen.getByTestId('pro-alerts-tab')).toBeTruthy();

    fireEvent.click(screen.getByTestId('pro-tab-carte'));
    expect(screen.getByTestId('pro-map-tab')).toBeTruthy();
  });
});

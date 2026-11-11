import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('vite', () => ({
  createServer: vi.fn()
}));

import {
  handleWalletSpend,
  handleFamilyAdminTrialSettings,
  handleFamilyGetTrialInfo,
  handleFamilyTrialStart,
  handleFamilyInviteMember,
  handleFamilyGetMyInvitations,
  handleFamilyJoinCircle,
  handleFamilyDowngradeFree,
  handleFamilySosBroadcast
} from '../../server';
import { CANONICAL_DEFAULT_MODULES } from '../config/defaultModules';
import { DEFAULT_FAMILY_PLANS, isFamilySubscriptionExpired } from '../config/familyPlans';
import { FOUNDER_UID, FOUNDER_EMAIL } from '../config/founder';

function createInMemoryFirestore() {
  const store = new Map<string, Record<string, any>>();
  let idCounter = 1;

  function makeDocRef(path: string): any {
    return {
      id: path.split('/').pop() || '',
      path,
      async get() {
        const data = store.get(path);
        return {
          id: path.split('/').pop() || '',
          exists: data !== undefined,
          data: () => (data ? JSON.parse(JSON.stringify(data)) : undefined)
        };
      },
      async set(data: Record<string, any>, options?: { merge?: boolean }) {
        const cloned = JSON.parse(JSON.stringify(data));
        if (options?.merge && store.has(path)) {
          store.set(path, { ...store.get(path)!, ...cloned });
        } else {
          store.set(path, cloned);
        }
      },
      async update(data: Record<string, any>) {
        const existing = store.get(path) || {};
        const cloned = JSON.parse(JSON.stringify(data));
        store.set(path, { ...existing, ...cloned });
      },
      async delete() {
        store.delete(path);
      },
      collection(subName: string) {
        return makeCollectionRef(`${path}/${subName}`);
      }
    };
  }

  function makeQuery(colPath: string, filters: Array<{ field: string; op: string; val: any }> = [], limitCount?: number): any {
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
                if (f.op === 'array-contains') return Array.isArray(fieldVal) && fieldVal.includes(f.val);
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
          empty: docs.length === 0,
          forEach(cb: (d: any) => void) {
            docs.forEach(cb);
          }
        };
      }
    };
  }

  function makeCollectionRef(colPath: string): any {
    const baseQuery = makeQuery(colPath);
    return {
      doc(docId?: string) {
        const id = docId || `doc_${idCounter++}`;
        return makeDocRef(`${colPath}/${id}`);
      },
      async add(data: Record<string, any>) {
        const id = `doc_${idCounter++}`;
        const fullPath = `${colPath}/${id}`;
        store.set(fullPath, JSON.parse(JSON.stringify(data)));
        return makeDocRef(fullPath);
      },
      where: baseQuery.where.bind(baseQuery),
      limit: baseQuery.limit.bind(baseQuery),
      get: baseQuery.get.bind(baseQuery)
    };
  }

  return {
    store,
    collection(name: string) {
      return makeCollectionRef(name);
    },
    async runTransaction(fn: (tx: any) => Promise<any>) {
      const pendingOps: Array<() => Promise<void>> = [];
      const tx = {
        async get(ref: any) {
          return ref.get();
        },
        set(ref: any, data: any, opts?: any) {
          pendingOps.push(() => ref.set(data, opts));
        },
        update(ref: any, data: any) {
          pendingOps.push(() => ref.update(data));
        }
      };
      const result = await fn(tx);
      for (const op of pendingOps) {
        await op();
      }
      return result;
    }
  };
}

function makeRes() {
  const res: any = {
    statusCode: 200,
    body: null,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: any) {
      this.body = payload;
      return this;
    }
  };
  return res;
}

describe('Cercle Familial (AfriSOS Family) — Achat, Expiration, Essai gratuit, Invitations, SOS partagé et Sécurité', () => {
  let db: ReturnType<typeof createInMemoryFirestore>;

  beforeEach(() => {
    db = createInMemoryFirestore();
  });

  it('1. Configuration par défaut : le module family reste HIDDEN (masqué aux citoyens) et les textes des formules ne contiennent aucune promesse non codée', () => {
    const familyMod = CANONICAL_DEFAULT_MODULES.find((m) => m.id === 'family');
    expect(familyMod).toBeDefined();
    expect(familyMod?.status).toBe('HIDDEN');
    expect(familyMod?.isCitizenVisible).toBe(false);

    const allFeatures = Object.values(DEFAULT_FAMILY_PLANS).flatMap((p) => p.features).join(' ');
    expect(allFeatures).not.toContain('Analyse de risques');
    expect(allFeatures).not.toContain('Outils Guardian');
    expect(allFeatures).not.toContain('Support 24/7');
    expect(allFeatures).not.toContain('Support VIP');
    expect(allFeatures).not.toContain('Accès exclusif');
    expect(allFeatures).not.toContain('Extensions futures');

    expect(DEFAULT_FAMILY_PLANS.FREE.maxMembers).toBe(2);
    expect(DEFAULT_FAMILY_PLANS.PLUS.maxMembers).toBe(5);
    expect(DEFAULT_FAMILY_PLANS.PRO.maxMembers).toBe(10);
    expect(DEFAULT_FAMILY_PLANS.MAX.maxMembers).toBe(15);
  });

  it('2. Achat Family Plan via Wallet : écrit maxMembers, lit les tarifs dynamiques, cumule la durée au renouvellement et génère un reçu FAMILY_PLAN', async () => {
    const ownerUid = 'user_owner_1';
    await db.collection('creditAccounts').doc(ownerUid).set({
      userId: ownerUid,
      availableCredits: 10000,
      heldCredits: 0,
      currency: 'XOF'
    });

    await db.collection('familyCircles').doc('circle_1').set({
      id: 'circle_1',
      name: 'Famille Koffi',
      code: 'AFS-FAM-1111',
      ownerId: ownerUid,
      plan: 'FREE',
      maxMembers: 2,
      status: 'ACTIVE',
      memberIds: [ownerUid],
      members: [
        {
          id: 'mem_1',
          userId: ownerUid,
          circleId: 'circle_1',
          name: 'Kouadio Koffi',
          email: 'koffi@example.com',
          role: 'OWNER',
          status: 'ACTIVE',
          permissions: { locationOnSos: true, locationOnActiveRoute: true, emergencyAlerts: true, routeAlerts: true },
          joinedAt: new Date().toISOString()
        }
      ],
      invitations: []
    });

    // Le Fondateur personnalise le tarif PLUS mensuel à 1 200 FCFA (au lieu de 1 500)
    await db.collection('pricing_config').doc('family_plans').set({
      plans: {
        PLUS: { name: 'Family Plus', priceMonthlyXof: 1200, priceYearlyXof: 12000, maxMembers: 5 }
      }
    });

    const verifiedOwner = {
      uid: ownerUid,
      email: 'koffi@example.com',
      email_verified: true
    };

    // 1er achat mensuel
    const req1: any = {
      _testDb: db,
      _testAuthUser: verifiedOwner,
      _skipModuleCheck: true,
      body: {
        type: 'FAMILY_PLAN',
        targetId: 'circle_1',
        itemId: 'PLUS',
        period: 'monthly',
        idempotencyKey: 'idem_buy_plus_1001'
      }
    };
    const res1 = makeRes();
    await handleWalletSpend(req1, res1);

    expect(res1.statusCode).toBe(200);
    expect(res1.body.success).toBe(true);
    expect(res1.body.newBalance).toBe(8800);
    expect(res1.body.maxMembers).toBe(5);

    const circleAfter1 = (await db.collection('familyCircles').doc('circle_1').get()).data();
    expect(circleAfter1?.plan).toBe('PLUS');
    expect(circleAfter1?.maxMembers).toBe(5);
    expect(circleAfter1?.isTrial).toBe(false);
    const firstExpiryMs = Date.parse(circleAfter1?.expiryDate);
    expect(firstExpiryMs).toBeGreaterThan(Date.now() + 28 * 24 * 3600 * 1000);

    // Vérifier qu'un reçu FAMILY_PLAN a été créé dans la collection receipts
    const receiptsSnap = await db.collection('receipts').get();
    expect(receiptsSnap.docs.length).toBe(1);
    const receiptData = receiptsSnap.docs[0].data();
    expect(receiptData.kind).toBe('FAMILY_PLAN');
    expect(receiptData.amountXof).toBe(1200);
    expect(receiptData.userId).toBe(ownerUid);

    // Renouvellement avant expiration -> la durée de 30 jours se cumule sur firstExpiryMs
    const req2: any = {
      _testDb: db,
      _testAuthUser: verifiedOwner,
      _skipModuleCheck: true,
      body: {
        type: 'FAMILY_PLAN',
        targetId: 'circle_1',
        itemId: 'PLUS',
        period: 'monthly',
        idempotencyKey: 'idem_buy_plus_1002'
      }
    };
    const res2 = makeRes();
    await handleWalletSpend(req2, res2);
    expect(res2.statusCode).toBe(200);

    const circleAfter2 = (await db.collection('familyCircles').doc('circle_1').get()).data();
    const secondExpiryMs = Date.parse(circleAfter2?.expiryDate);
    expect(secondExpiryMs - firstExpiryMs).toBeGreaterThanOrEqual(29 * 24 * 3600 * 1000);
  });

  it('3. Sécurité Achat : refuse un non-propriétaire, un cercle BLOCKED et un compte e-mail non vérifié (403 EMAIL_NOT_VERIFIED)', async () => {
    const ownerUid = 'owner_u';
    const memberUid = 'member_u';

    await db.collection('creditAccounts').doc(memberUid).set({
      userId: memberUid,
      availableCredits: 20000,
      heldCredits: 0,
      currency: 'XOF'
    });
    await db.collection('creditAccounts').doc(ownerUid).set({
      userId: ownerUid,
      availableCredits: 20000,
      heldCredits: 0,
      currency: 'XOF'
    });

    await db.collection('familyCircles').doc('circle_sec').set({
      id: 'circle_sec',
      name: 'Famille Sec',
      ownerId: ownerUid,
      plan: 'FREE',
      maxMembers: 2,
      status: 'ACTIVE',
      memberIds: [ownerUid, memberUid],
      members: [
        { id: 'm1', userId: ownerUid, role: 'OWNER', status: 'ACTIVE', name: 'Owner', email: 'o@example.com', permissions: {} },
        { id: 'm2', userId: memberUid, role: 'MEMBER', status: 'ACTIVE', name: 'Member', email: 'member@example.com', permissions: {} }
      ]
    });

    // A) Compte e-mail non vérifié -> bloqué dès l'entrée (403 EMAIL_NOT_VERIFIED)
    const resUnverified = makeRes();
    await handleWalletSpend(
      {
        _testDb: db,
        _testAuthUser: { uid: ownerUid, email: 'o@example.com', email_verified: false },
        _skipModuleCheck: true,
        body: {
          type: 'FAMILY_PLAN',
          targetId: 'circle_sec',
          itemId: 'PLUS',
          period: 'monthly',
          idempotencyKey: 'idem_unverified_1001'
        }
      } as any,
      resUnverified
    );
    expect(resUnverified.statusCode).toBe(403);
    expect(resUnverified.body.error).toBe('EMAIL_NOT_VERIFIED');

    // B) Membre non propriétaire tente d'acheter -> refusé
    const resNonOwner = makeRes();
    await handleWalletSpend(
      {
        _testDb: db,
        _testAuthUser: { uid: memberUid, email: 'member@example.com', email_verified: true },
        _skipModuleCheck: true,
        body: {
          type: 'FAMILY_PLAN',
          targetId: 'circle_sec',
          itemId: 'PLUS',
          period: 'monthly',
          idempotencyKey: 'idem_non_owner_1001'
        }
      } as any,
      resNonOwner
    );
    expect(resNonOwner.statusCode).toBe(400);
    expect(resNonOwner.body.error).toContain('propriétaire');

    // C) Cercle BLOCKED par le Fondateur -> refusé
    await db.collection('familyCircles').doc('circle_sec').update({ status: 'BLOCKED' });

    const resBlocked = makeRes();
    await handleWalletSpend(
      {
        _testDb: db,
        _testAuthUser: { uid: ownerUid, email: 'o@example.com', email_verified: true },
        _skipModuleCheck: true,
        body: {
          type: 'FAMILY_PLAN',
          targetId: 'circle_sec',
          itemId: 'PLUS',
          period: 'monthly',
          idempotencyKey: 'idem_blocked_1001'
        }
      } as any,
      resBlocked
    );
    expect(resBlocked.statusCode).toBe(400);
    expect(resBlocked.body.error).toContain('suspendu');
  });

  it('4. Expiration automatique : un abonnement expiré repasse en FREE (maxMembers: 2) et bloque toute 3e invitation', async () => {
    const ownerUid = 'owner_exp';
    const pastDate = new Date(Date.now() - 48 * 3600 * 1000).toISOString();

    await db.collection('familyCircles').doc('circle_exp').set({
      id: 'circle_exp',
      name: 'Famille Expirée',
      code: 'AFS-FAM-9999',
      ownerId: ownerUid,
      plan: 'PLUS',
      maxMembers: 5,
      expiryDate: pastDate,
      status: 'ACTIVE',
      memberIds: [ownerUid, 'mem_2'],
      members: [
        { id: 'm1', userId: ownerUid, role: 'OWNER', status: 'ACTIVE', name: 'Owner', email: 'owner@test.ci', permissions: {} },
        { id: 'm2', userId: 'mem_2', role: 'MEMBER', status: 'ACTIVE', name: 'Membre 2', email: 'm2@test.ci', permissions: {} }
      ],
      invitations: []
    });

    expect(isFamilySubscriptionExpired({ plan: 'PLUS', expiryDate: pastDate })).toBe(true);

    // Le propriétaire tente d'inviter un 3e membre alors que l'abonnement PLUS a expiré -> repasse en FREE (2 max) et refuse (403)
    const resInvite = makeRes();
    await handleFamilyInviteMember(
      {
        _testDb: db,
        _testAuthUser: { uid: ownerUid, email: 'owner@test.ci', email_verified: true },
        _skipModuleCheck: true,
        body: { circleId: 'circle_exp', email: 'troisieme@test.ci' }
      } as any,
      resInvite
    );

    expect(resInvite.statusCode).toBe(403);
    const syncedCircle = (await db.collection('familyCircles').doc('circle_exp').get()).data();
    expect(syncedCircle?.plan).toBe('FREE');
    expect(syncedCircle?.maxMembers).toBe(2);
    expect(syncedCircle?.active).toBe(false);
  });

  it('5. Essai Gratuit commandé par le Fondateur : activation 1 seule fois par campagne, refus au 2nd essai (409), réautorisé si nouvelle campagne', async () => {
    const citizenUid = 'citizen_trial_1';
    await db.collection('familyCircles').doc('circle_trial').set({
      id: 'circle_trial',
      name: 'Famille Essai',
      code: 'AFS-FAM-7777',
      ownerId: citizenUid,
      plan: 'FREE',
      maxMembers: 2,
      status: 'ACTIVE',
      memberIds: [citizenUid],
      members: [
        { id: 'm1', userId: citizenUid, role: 'OWNER', status: 'ACTIVE', name: 'Citoyen', email: 'cit@test.ci', permissions: {} }
      ],
      invitations: []
    });

    const founderUser = {
      uid: FOUNDER_UID,
      email: FOUNDER_EMAIL,
      email_verified: true,
      supremeFounder: true
    };

    const citizenUser = {
      uid: citizenUid,
      email: 'cit@test.ci',
      email_verified: true
    };

    // 1. Le Fondateur active l'essai gratuit (10 jours)
    const resAdmin = makeRes();
    await handleFamilyAdminTrialSettings(
      {
        _testDb: db,
        _testAuthUser: founderUser,
        body: { trialEnabled: true, trialDays: 10, newCampaign: false }
      } as any,
      resAdmin
    );
    expect(resAdmin.statusCode).toBe(200);
    expect(resAdmin.body.settings.trialEnabled).toBe(true);
    expect(resAdmin.body.settings.trialDays).toBe(10);

    // 2. Le citoyen démarre son essai gratuit
    const resStart1 = makeRes();
    await handleFamilyTrialStart(
      {
        _testDb: db,
        _testAuthUser: citizenUser,
        _skipModuleCheck: true,
        body: { circleId: 'circle_trial' }
      } as any,
      resStart1
    );
    expect(resStart1.statusCode).toBe(200);
    expect(resStart1.body.plan).toBe('PLUS');
    expect(resStart1.body.maxMembers).toBe(5);

    const circleAfterTrial = (await db.collection('familyCircles').doc('circle_trial').get()).data();
    expect(circleAfterTrial?.plan).toBe('PLUS');
    expect(circleAfterTrial?.maxMembers).toBe(5);
    expect(circleAfterTrial?.isTrial).toBe(true);

    // 3. Le citoyen repasse en FREE puis tente de reprendre l'essai dans la même campagne -> refusé (409)
    await handleFamilyDowngradeFree(
      { _testDb: db, _testAuthUser: citizenUser, body: { circleId: 'circle_trial' } } as any,
      makeRes()
    );

    const resStart2 = makeRes();
    await handleFamilyTrialStart(
      {
        _testDb: db,
        _testAuthUser: citizenUser,
        _skipModuleCheck: true,
        body: { circleId: 'circle_trial' }
      } as any,
      resStart2
    );
    expect(resStart2.statusCode).toBe(409);

    // 4. Le Fondateur lance une nouvelle campagne (newCampaign: true) -> le citoyen redevient éligible
    await handleFamilyAdminTrialSettings(
      {
        _testDb: db,
        _testAuthUser: founderUser,
        body: { trialEnabled: true, trialDays: 7, newCampaign: true }
      } as any,
      makeRes()
    );

    const resInfo = makeRes();
    await handleFamilyGetTrialInfo(
      { _testDb: db, _testAuthUser: citizenUser, _skipModuleCheck: true } as any,
      resInfo
    );
    expect(resInfo.body.alreadyUsed).toBe(false);

    const resStart3 = makeRes();
    await handleFamilyTrialStart(
      {
        _testDb: db,
        _testAuthUser: citizenUser,
        _skipModuleCheck: true,
        body: { circleId: 'circle_trial' }
      } as any,
      resStart3
    );
    expect(resStart3.statusCode).toBe(200);
  });

  it('6. Invitations réelles, adhésion par code et diffusion SOS Familial avec position d’urgence réelle', async () => {
    const ownerUid = 'owner_real';
    const inviteeUid = 'invitee_real';

    await db.collection('familyCircles').doc('circle_real').set({
      id: 'circle_real',
      name: 'Famille Koné',
      code: 'AFS-FAM-2026',
      ownerId: ownerUid,
      plan: 'FREE',
      maxMembers: 2,
      status: 'ACTIVE',
      memberIds: [ownerUid],
      members: [
        {
          id: 'm_owner',
          userId: ownerUid,
          circleId: 'circle_real',
          name: 'Moussa Koné',
          email: 'moussa@test.ci',
          role: 'OWNER',
          status: 'ACTIVE',
          permissions: { locationOnSos: true, locationOnActiveRoute: true, emergencyAlerts: true, routeAlerts: true },
          joinedAt: new Date().toISOString()
        }
      ],
      invitations: [],
      activityLog: []
    });

    const ownerUser = {
      uid: ownerUid,
      email: 'moussa@test.ci',
      email_verified: true
    };

    const inviteeUser = {
      uid: inviteeUid,
      email: 'awa@test.ci',
      email_verified: true
    };

    // 1. Le propriétaire invite Awa par e-mail
    const resInv = makeRes();
    await handleFamilyInviteMember(
      {
        _testDb: db,
        _testAuthUser: ownerUser,
        _skipModuleCheck: true,
        body: { circleId: 'circle_real', email: 'awa@test.ci' }
      } as any,
      resInv
    );
    expect(resInv.statusCode).toBe(200);
    const invitationId = resInv.body.invitation.id;

    // 2. Awa consulte ses invitations en attente
    const resMyInv = makeRes();
    await handleFamilyGetMyInvitations(
      { _testDb: db, _testAuthUser: inviteeUser, _skipModuleCheck: true } as any,
      resMyInv
    );
    expect(resMyInv.statusCode).toBe(200);
    expect(resMyInv.body.invitations.length).toBe(1);
    expect(resMyInv.body.invitations[0].circleName).toBe('Famille Koné');

    // 3. Awa accepte l'invitation et rejoint le cercle
    const resJoin = makeRes();
    await handleFamilyJoinCircle(
      {
        _testDb: db,
        _testAuthUser: inviteeUser,
        _skipModuleCheck: true,
        body: { circleId: 'circle_real', invitationId, name: 'Awa Koné' }
      } as any,
      resJoin
    );
    expect(resJoin.statusCode).toBe(200);
    expect(resJoin.body.circle.memberIds).toContain(inviteeUid);
    expect(resJoin.body.circle.members.length).toBe(2);

    // 4. Un 3e citoyen tente de rejoindre avec le code AFS-FAM-2026 alors que le quota FREE (2) est atteint -> 403
    const resThird = makeRes();
    await handleFamilyJoinCircle(
      {
        _testDb: db,
        _testAuthUser: { uid: 'third_user', email: 'third@test.ci', email_verified: true },
        _skipModuleCheck: true,
        body: { code: 'AFS-FAM-2026', name: 'Troisième' }
      } as any,
      resThird
    );
    expect(resThird.statusCode).toBe(403);

    // 5. Awa déclenche un SOS Familial -> sa position d'urgence et sa batterie sont partagées dans le cercle et ajoutées au journal
    const resSos = makeRes();
    await handleFamilySosBroadcast(
      {
        _testDb: db,
        _testAuthUser: inviteeUser,
        body: {
          circleId: 'circle_real',
          action: 'TRIGGER',
          emergencyType: 'MEDICAL',
          batteryLevel: 0.76,
          location: {
            lat: 5.35,
            lng: -4.01,
            addressName: 'Cocody Angré 8e Tranche'
          }
        }
      } as any,
      resSos
    );
    expect(resSos.statusCode).toBe(200);

    const circleWithSos = (await db.collection('familyCircles').doc('circle_real').get()).data();
    const awaMember = circleWithSos?.members.find((m: any) => m.userId === inviteeUid);
    expect(awaMember?.activeSos).toBeTruthy();
    expect(awaMember?.activeSos.emergencyType).toBe('MEDICAL');
    expect(awaMember?.lastKnownLocation.addressName).toBe('Cocody Angré 8e Tranche');
    expect(awaMember?.lastKnownLocation.batteryLevel).toBe(76);
    expect(circleWithSos?.activityLog[0].type).toBe('sos');
    expect(circleWithSos?.activityLog[0].text).toContain('Awa Koné');

    // 6. Awa clôture son SOS -> activeSos passe à null mais lastKnownLocation reste conservée
    const resResolve = makeRes();
    await handleFamilySosBroadcast(
      {
        _testDb: db,
        _testAuthUser: inviteeUser,
        body: { circleId: 'circle_real', action: 'RESOLVE' }
      } as any,
      resResolve
    );
    expect(resResolve.statusCode).toBe(200);

    const circleResolved = (await db.collection('familyCircles').doc('circle_real').get()).data();
    const awaAfterResolve = circleResolved?.members.find((m: any) => m.userId === inviteeUid);
    expect(awaAfterResolve?.activeSos).toBeNull();
    expect(awaAfterResolve?.lastKnownLocation.addressName).toBe('Cocody Angré 8e Tranche');
  });
});

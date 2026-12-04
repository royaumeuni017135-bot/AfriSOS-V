import { describe, it, expect, vi } from 'vitest';
import * as fs from 'node:fs';

vi.mock('vite', () => ({
  createServer: vi.fn(),
}));

import { handleWalletSpend } from '../../server';
import { buildOfferDefs } from '../components/OffersPage';
import { BUSINESS_PLANS } from '../config/businessPlans';
import { SENTINEL_PASS_CONFIG } from '../config/sentinelPass';
import { DEFAULT_FAMILY_PLANS } from '../config/familyPlans';

function createInMemoryDb() {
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
          data: () => (data ? JSON.parse(JSON.stringify(data)) : undefined),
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
      collection(subName: string) {
        return makeCollectionRef(`${path}/${subName}`);
      },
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
          if (k.startsWith(prefix) && !k.slice(prefix.length).includes('/')) {
            const matches = filters.every((f) => {
              const fieldVal = v[f.field];
              if (f.op === '==') return fieldVal === f.val;
              if (f.op === 'array-contains') return Array.isArray(fieldVal) && fieldVal.includes(f.val);
              return true;
            });
            if (matches) {
              docs.push({
                id: k.slice(prefix.length),
                ref: makeDocRef(k),
                exists: true,
                data: () => JSON.parse(JSON.stringify(v)),
              });
            }
          }
        }
        if (typeof limitCount === 'number') docs = docs.slice(0, limitCount);
        return { docs, empty: docs.length === 0, forEach: (cb: (d: any) => void) => docs.forEach(cb) };
      },
    };
  }

  function makeCollectionRef(colPath: string): any {
    const baseQuery = makeQuery(colPath);
    return {
      doc(docId?: string) {
        return makeDocRef(`${colPath}/${docId || `doc_${idCounter++}`}`);
      },
      where: baseQuery.where.bind(baseQuery),
      limit: baseQuery.limit.bind(baseQuery),
      get: baseQuery.get.bind(baseQuery),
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
        get: (ref: any) => ref.get(),
        set: (ref: any, data: any, opts?: any) => { pendingOps.push(() => ref.set(data, opts)); },
        update: (ref: any, data: any) => { pendingOps.push(() => ref.update(data)); },
      };
      const result = await fn(tx);
      for (const op of pendingOps) await op();
      return result;
    },
  };
}

function makeRes() {
  const res: any = {
    statusCode: 200,
    body: null,
    status(c: number) { this.statusCode = c; return this; },
    json(b: any) { this.body = b; return this; },
  };
  return res;
}

describe('Firestore rules — durcissements mineurs sûrs', () => {
  const rules = fs.readFileSync('firestore.rules', 'utf8');

  it('verrouille les champs style et compte réservés au serveur sur users create et update', () => {
    const protectedFields = [
      'styleNameColor',
      'styleBanner',
      'styleTitle',
      'styleVoice',
      'styleAmbiance',
      'styleWallpaper',
      'isDeleted',
      'homeZoneId',
      'welcomeDoneAt',
    ];
    for (const f of protectedFields) {
      expect(rules.split(f).length - 1).toBeGreaterThanOrEqual(2);
    }
  });

  it('aligne authorPseudo des commentaires sur users/{uid}.publicPseudo et le transmet côté client', () => {
    expect(rules).toContain("request.resource.data.get('authorPseudo', '') == get(/databases/$(database)/documents/users/$(request.auth.uid)).data.publicPseudo");
    expect(fs.readFileSync('src/components/publications/CommentsBottomSheet.tsx', 'utf8')).toContain('publicPseudo: user.publicPseudo');
    expect(fs.readFileSync('src/components/Views/PublicationsView.tsx', 'utf8')).toContain('publicPseudo: user.publicPseudo');
  });

  it('durcit sentinelApplications create (!hasUnverifiedEmail, status PENDING, taille <= 60)', () => {
    const start = rules.indexOf('match /sentinelApplications/{appId}');
    const block = rules.slice(start, start + 500);
    expect(block).toContain('!hasUnverifiedEmail()');
    expect(block).toContain("request.resource.data.status == 'PENDING'");
    expect(block).toContain('request.resource.data.keys().size() <= 60');
  });

  it('durcit l auto-départ d un membre familyCircles avec toSet().difference() et plafond activityLog <= 50', () => {
    const start = rules.indexOf('match /familyCircles/{circleId}');
    const block = rules.slice(start, start + 3500);
    expect(block).toContain(".toSet().difference([request.auth.uid].toSet())");
    expect(block).toContain("request.resource.data.get('activityLog', []).size() <= 50");
  });
});

describe('Achat Family direct depuis Offres (sans cercle préalable)', () => {
  it('crée automatiquement un cercle actif lors d un achat FAMILY_PLAN sans targetId', async () => {
    const db = createInMemoryDb();
    const uid = 'buyer_no_circle_1';
    await db.collection('users').doc(uid).set({
      displayName: 'Aminata Touré',
      email: 'aminata@example.com',
      phone: '+2250700000001',
    });
    await db.collection('creditAccounts').doc(uid).set({
      userId: uid,
      availableCredits: 5000,
      heldCredits: 0,
      currency: 'XOF',
    });

    const res = makeRes();
    await handleWalletSpend(
      {
        _testDb: db,
        _testAuthUser: { uid, email: 'aminata@example.com', email_verified: true },
        _skipModuleCheck: true,
        body: {
          type: 'FAMILY_PLAN',
          itemId: 'PLUS',
          period: 'monthly',
          targetId: '',
          idempotencyKey: 'idem_auto_circle_1',
        },
      } as any,
      res
    );

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.circleId).toBeTruthy();

    const circlesSnap = await db.collection('familyCircles').where('ownerId', '==', uid).get();
    expect(circlesSnap.docs.length).toBe(1);
    const created = circlesSnap.docs[0].data();
    expect(created.plan).toBe('PLUS');
    expect(created.active).toBe(true);
    expect(created.maxMembers).toBe(5);
    expect(created.memberIds).toEqual([uid]);
  });

  it('met à niveau le cercle déjà possédé si targetId est vide, et refuse un simple membre non-propriétaire', async () => {
    const db = createInMemoryDb();
    const ownerUid = 'owner_existing_1';
    const memberUid = 'member_existing_1';

    await db.collection('creditAccounts').doc(ownerUid).set({ userId: ownerUid, availableCredits: 10000, heldCredits: 0, currency: 'XOF' });
    await db.collection('creditAccounts').doc(memberUid).set({ userId: memberUid, availableCredits: 10000, heldCredits: 0, currency: 'XOF' });
    await db.collection('familyCircles').doc('circle_existing_1').set({
      id: 'circle_existing_1',
      ownerId: ownerUid,
      plan: 'FREE',
      maxMembers: 2,
      status: 'ACTIVE',
      memberIds: [ownerUid, memberUid],
      members: [
        { userId: ownerUid, role: 'OWNER', name: 'Owner' },
        { userId: memberUid, role: 'MEMBER', name: 'Member' },
      ],
    });

    const resMember = makeRes();
    await handleWalletSpend(
      {
        _testDb: db,
        _testAuthUser: { uid: memberUid, email: 'm@example.com', email_verified: true },
        _skipModuleCheck: true,
        body: { type: 'FAMILY_PLAN', itemId: 'PRO', period: 'monthly', targetId: '', idempotencyKey: 'idem_mem_block_1' },
      } as any,
      resMember
    );
    expect(resMember.statusCode).toBe(400);
    expect(resMember.body.error).toContain('propriétaire');

    const resOwner = makeRes();
    await handleWalletSpend(
      {
        _testDb: db,
        _testAuthUser: { uid: ownerUid, email: 'o@example.com', email_verified: true },
        _skipModuleCheck: true,
        body: { type: 'FAMILY_PLAN', itemId: 'PRO', period: 'monthly', targetId: '', idempotencyKey: 'idem_own_upg_1' },
      } as any,
      resOwner
    );
    expect(resOwner.statusCode).toBe(200);
    const updated = (await db.collection('familyCircles').doc('circle_existing_1').get()).data();
    expect(updated?.plan).toBe('PRO');
    expect(updated?.maxMembers).toBe(10);
  });
});

describe('Parcours Offres & statut clair dans Famille et Pro', () => {
  it('OffersPage ne redirige jamais vers la page Family avant achat et ouvre FamilyPlansModal / SubscriptionPlansModal pré-sélectionnée', () => {
    const offers = fs.readFileSync('src/components/OffersPage.tsx', 'utf8');
    expect(offers).toContain('<FamilyPlansModal');
    expect(offers).toContain('setShowFamilyPlans(true)');
    expect(offers).toContain('initialPlanId={plansInitialPlanId}');
    expect(offers).toContain('initialFocus={plansInitialFocus}');
    expect(offers).not.toMatch(/else if \(o\.action === 'family'\) onOpenFamily/);
  });

  it('FamilyPlansModal garde tous les hooks avant le return anticipé', () => {
    const s = fs.readFileSync('src/components/Family/FamilyPlansModal.tsx', 'utf8');
    const i = s.indexOf('if (!isOpen) return null;');
    expect(i).toBeGreaterThan(0);
    expect(s.slice(i)).not.toMatch(/\buse(State|Effect|Callback|Memo|Ref)\s*[<(]/);
  });

  it('Pro et Famille affichent clairement le statut d abonnement (Vous êtes ... / Aucun abonnement payant)', () => {
    const proCard = fs.readFileSync('src/components/pro/ProSubscriptionCard.tsx', 'utf8');
    expect(proCard).toContain("userPlan.planId === 'PREMIUM_CHAUFFEUR'");
    expect(proCard).toContain('Vous êtes ${planInfo.name}');

    const proView = fs.readFileSync('src/components/Views/ProDashboardView.tsx', 'utf8');
    expect(proView).toContain('pro-plan-status-banner');
    expect(proView).toContain('Aucun abonnement payant actif');

    const famView = fs.readFileSync('src/components/Views/FamilyDashboardView.tsx', 'utf8');
    expect(famView).toContain('family-plan-status-banner');
    expect(famView).toContain('void refreshCircle();');
    expect(famView).toContain('Vous êtes ${currentPlanInfo?.name}');
  });

  it('Offres indépendantes (Pro 10 500 F, Chauffeur, Ultra, Pass Sentinelle, Family) détaillent leurs vraies fonctionnalités et suivent la config Fondateur', () => {
    const defs = buildOfferDefs(DEFAULT_FAMILY_PLANS);
    const byId = Object.fromEntries(defs.map((d) => [d.id, d]));

    expect(byId.pro.benefits?.length).toBeGreaterThanOrEqual(8);
    expect(byId.pro.benefits?.join(' ')).toContain('10 membres');
    expect(byId.pro.benefits?.join(' ')).toContain('150 km');
    expect(byId.pro.benefits?.join(' ')).toContain('Pro Vérifié');
    expect(BUSINESS_PLANS.PRO.features.length).toBeGreaterThanOrEqual(8);

    expect(byId.chauffeur.benefits?.length).toBeGreaterThanOrEqual(6);
    expect(byId.ultra.benefits?.length).toBeGreaterThanOrEqual(8);
    expect(byId.sentinel_pass.benefits).toEqual(SENTINEL_PASS_CONFIG.features);

    const customFamily = {
      ...DEFAULT_FAMILY_PLANS,
      PLUS: { ...DEFAULT_FAMILY_PLANS.PLUS, priceMonthlyXof: 2000, maxMembers: 6 },
    };
    const customDefs = buildOfferDefs(customFamily);
    const fam = customDefs.find((d) => d.id === 'family')!;
    expect(fam.price).toContain('2');
    expect(fam.benefits?.join(' ')).toContain('6 membres');
  });
});

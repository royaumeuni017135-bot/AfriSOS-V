import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';

vi.mock('vite', () => ({
  createServer: vi.fn()
}));

import {
  handleCreateMissingPerson,
  handleListMissingPersons,
  handleGetMissingPersonPhotoUrl,
  handleSubmitMissingPersonTip,
  handleWithdrawMissingPerson,
  handleFounderListMissingPersons,
  handleFounderModerateMissingPerson,
  purgeExpiredMissingPersonPhotos,
  setMissingPersonR2TestHooks
} from '../../server';
import { CANONICAL_DEFAULT_MODULES } from '../config/defaultModules';
import { FOUNDER_UID } from '../config/founder';
import { LeftDrawer } from '../components/Navigation/LeftDrawer';
import { CITY_PRESETS } from '../data/mockData';

// Mock contexts for LeftDrawer rendering test
let mockModuleVisibilityMap: Record<string, boolean> = {};
let mockModuleStatusMap: Record<string, string> = {};
let mockRegistrySuperFounder = false;

vi.mock('../context/ModuleRegistryContext', () => ({
  useModuleRegistry: () => ({
    isModuleVisible: (id: string) => Boolean(mockModuleVisibilityMap[id]),
    getModuleStatus: (id: string) => mockModuleStatusMap[id] || 'HIDDEN',
    isSuperFounder: mockRegistrySuperFounder
  })
}));

vi.mock('../context/CountryRegistryContext', () => ({
  useCountryRegistry: () => ({
    visibleCountriesList: [{ code: 'CI', name: "Côte d'Ivoire", flag: '🇨🇮' }]
  })
}));

const mockAuthValue = {
  isGuest: false,
  isAuthenticated: true,
  signOutUser: vi.fn(),
  triggerAuthRequiredModal: vi.fn(),
  user: { id: 'citizen_1', name: 'Citoyen Test', role: 'USER' },
  firebaseUser: { uid: 'citizen_1', emailVerified: true }
};

vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockAuthValue,
  useOptionalAuth: () => mockAuthValue
}));

vi.mock('../context/HeaderSyncContext', () => ({
  useHeaderSyncContext: () => ({
    locationStatus: 'ready',
    locationText: 'Abidjan',
    weatherStatus: 'ready',
    weatherData: null,
    localTimeStr: '12:00',
    criticalAlertsCount: 0,
    activeAlertsCount: 0
  })
}));

vi.mock('../hooks/useFounderPendingCounts', () => ({
  useFounderPendingCounts: () => ({
    totalPendingCount: 0,
    formatBadge: () => ''
  }),
  formatPendingBadge: () => ''
}));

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
          data: () => (data ? { ...data } : undefined)
        };
      },
      async set(data: Record<string, any>, options?: { merge?: boolean }) {
        if (options?.merge && store.has(path)) {
          store.set(path, { ...store.get(path)!, ...data });
        } else {
          store.set(path, { ...data });
        }
      },
      async update(data: Record<string, any>) {
        const existing = store.get(path) || {};
        store.set(path, { ...existing, ...data });
      },
      async delete() {
        store.delete(path);
      },
      collection(subName: string) {
        return makeCollectionRef(`${path}/${subName}`);
      }
    };
  }

  function makeCollectionRef(colPath: string): any {
    return {
      doc(docId?: string) {
        const id = docId || `doc_${idCounter++}`;
        return makeDocRef(`${colPath}/${id}`);
      },
      async add(data: Record<string, any>) {
        const id = `doc_${idCounter++}`;
        const fullPath = `${colPath}/${id}`;
        store.set(fullPath, { ...data });
        return makeDocRef(fullPath);
      },
      async get() {
        const prefix = `${colPath}/`;
        const docs: any[] = [];
        for (const [k, v] of store.entries()) {
          if (k.startsWith(prefix)) {
            const rest = k.slice(prefix.length);
            if (!rest.includes('/')) {
              docs.push({
                id: rest,
                exists: true,
                data: () => ({ ...v })
              });
            }
          }
        }
        return { docs, empty: docs.length === 0 };
      }
    };
  }

  return {
    store,
    collection(name: string) {
      return makeCollectionRef(name);
    },
    async runTransaction(fn: (tx: any) => Promise<any>) {
      const tx = {
        async get(ref: any) {
          return ref.get();
        },
        set(ref: any, data: any, opts?: any) {
          ref.set(data, opts);
        }
      };
      return fn(tx);
    }
  };
}

function createMockRes() {
  const res: any = {
    statusCode: 200,
    body: null as any,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: any) {
      this.body = payload;
      return this;
    },
    send(payload: any) {
      this.body = payload;
      return this;
    }
  };
  return res;
}

describe('Module Personnes disparues (missing_persons) — Sécurité, Verrouillage par défaut & Modération', () => {
  let mockDb: ReturnType<typeof createInMemoryFirestore>;
  let deletedR2Keys: string[];

  beforeEach(() => {
    mockDb = createInMemoryFirestore();
    deletedR2Keys = [];
    setMissingPersonR2TestHooks({
      deleteObject: async (_bucket, key) => {
        deletedR2Keys.push(key);
      },
      getSignedReadUrl: async (_bucket, key, expiresIn) => {
        return `https://private-r2.afrisos.test/${key}?sig=valid&exp=${expiresIn}`;
      }
    });
  });

  it('1) est enregistré dans defaultModules.ts conformément à sa configuration actuelle (ACTIVE et visible dans le tiroir)', () => {
    const mod = CANONICAL_DEFAULT_MODULES.find((m) => m.id === 'missing_persons');
    expect(mod).toBeDefined();
    expect(mod?.status).toBe('ACTIVE');
    expect(mod?.isCitizenVisible).toBe(true);
    expect(mod?.showInDrawer).toBe(true);
    expect(mod?.showInNav).toBe(false);
    expect(mod?.showInHome).toBe(false);
    expect(mod?.showInExplore).toBe(false);
    expect(mod?.showInProfile).toBe(false);
  });

  it('2) refuse toute action et lecture aux citoyens tant que le module est HIDDEN (même sans document dans systemModules), mais autorise le Fondateur', async () => {
    // Aucun document dans systemModules -> defaultStatus: "HIDDEN" bloque le citoyen
    const citizenReq: any = {
      query: {},
      _testAdminDb: mockDb,
      _testAuthUser: { uid: 'citizen_1', email: 'c1@test.com', email_verified: true }
    };
    const citizenRes = createMockRes();
    await handleListMissingPersons(citizenReq, citizenRes);
    expect(citizenRes.statusCode).toBe(403);
    expect(citizenRes.body?.error).toBe('MODULE_INACTIVE');

    // Le Fondateur passe même quand le module est HIDDEN
    const founderReq: any = {
      query: {},
      _testAdminDb: mockDb,
      _testAuthUser: { uid: FOUNDER_UID, email: 'founder@test.com', email_verified: true, supremeFounder: true }
    };
    const founderRes = createMockRes();
    await handleListMissingPersons(founderReq, founderRes);
    expect(founderRes.statusCode).toBe(200);
    expect(founderRes.body?.success).toBe(true);
  });

  it('3) refuse toute lecture (fiches et photos) à un compte non connecté (401)', async () => {
    await mockDb.collection('systemModules').doc('missing_persons').set({
      status: 'ACTIVE',
      isCitizenVisible: true
    });

    const unauthListReq: any = {
      headers: {},
      query: {},
      _testAdminDb: mockDb,
      _testAuthUser: null
    };
    const unauthListRes = createMockRes();
    await handleListMissingPersons(unauthListReq, unauthListRes);
    expect(unauthListRes.statusCode).toBe(401);

    const unauthPhotoReq: any = {
      headers: {},
      query: { id: 'doc_1', key: 'missing-persons/u1/photo1.jpg' },
      _testAdminDb: mockDb,
      _testAuthUser: null
    };
    const unauthPhotoRes = createMockRes();
    await handleGetMissingPersonPhotoUrl(unauthPhotoReq, unauthPhotoRes);
    expect(unauthPhotoRes.statusCode).toBe(401);
  });

  it('4) bloque un compte avec e-mail non vérifié pour créer une fiche ou envoyer une information (403)', async () => {
    await mockDb.collection('systemModules').doc('missing_persons').set({
      status: 'ACTIVE',
      isCitizenVisible: true
    });

    const unverifiedUser = {
      uid: 'unverified_u1',
      email: 'unverified@test.com',
      email_verified: false
    };

    const createReq: any = {
      body: {
        firstNameOrUnknown: 'Aya',
        approxAge: '10 ans',
        gender: 'F',
        category: 'ENFANT_MINEUR',
        description: 'Robe bleue et sac d’école noir, vue près du marché.',
        city: 'Abidjan - Cocody',
        district: 'Angré',
        lastSeenDate: '2026-11-09',
        relationship: 'FAMILLE',
        certifiedAccurate: true,
        photoKeys: ['missing-persons/unverified_u1/p1.jpg']
      },
      _testAdminDb: mockDb,
      _testAuthUser: unverifiedUser
    };
    const createRes = createMockRes();
    await handleCreateMissingPerson(createReq, createRes);
    expect(createRes.statusCode).toBe(403);
    expect(createRes.body?.error).toBe('EMAIL_NOT_VERIFIED');

    const tipReq: any = {
      params: { id: 'doc_1' },
      body: { message: 'Aperçue vers l’arrêt de bus ce matin.', seenDistrict: 'Angré' },
      _testAdminDb: mockDb,
      _testAuthUser: unverifiedUser
    };
    const tipRes = createMockRes();
    await handleSubmitMissingPersonTip(tipReq, tipRes);
    expect(tipRes.statusCode).toBe(403);
    expect(tipRes.body?.error).toBe('EMAIL_NOT_VERIFIED');
  });

  it('5) sépare strictement missingPersons/{id} (public) et missingPersons/{id}/private/data (privé), interdit GPS/adresse précise, et protège les fiches PENDING et leurs photos', async () => {
    await mockDb.collection('systemModules').doc('missing_persons').set({
      status: 'ACTIVE',
      isCitizenVisible: true
    });

    const declarantUser = { uid: 'declarant_1', email: 'decl@test.com', email_verified: true };
    const otherCitizen = { uid: 'other_citizen_2', email: 'other@test.com', email_verified: true };
    const founderUser = { uid: FOUNDER_UID, email: 'founder@test.com', email_verified: true, supremeFounder: true };

    // Rejet si coordonnées GPS ou adresse précise fournies
    const gpsReq: any = {
      body: {
        firstNameOrUnknown: 'Koffi',
        approxAge: '8 ans',
        gender: 'M',
        category: 'ENFANT_MINEUR',
        description: 'T-shirt jaune et short bleu.',
        city: 'Yopougon',
        district: 'Maroc',
        lat: 5.34,
        lng: -4.02,
        lastSeenDate: '2026-11-09',
        relationship: 'FAMILLE',
        certifiedAccurate: true,
        photoKeys: ['missing-persons/declarant_1/photo1.jpg']
      },
      _testAdminDb: mockDb,
      _testAuthUser: declarantUser
    };
    const gpsRes = createMockRes();
    await handleCreateMissingPerson(gpsReq, gpsRes);
    expect(gpsRes.statusCode).toBe(400);
    expect(gpsRes.body?.error).toBe('NO_GPS_OR_EXACT_ADDRESS');

    // Création valide avec numéro de plainte
    const createReq: any = {
      body: {
        firstNameOrUnknown: 'Koffi',
        approxAge: '8 ans',
        gender: 'M',
        category: 'ENFANT_MINEUR',
        description: 'T-shirt jaune et short bleu, sac à dos gris.',
        city: 'Yopougon',
        district: 'Maroc',
        lastSeenDate: '2026-11-09',
        relationship: 'FAMILLE',
        policeReportNumber: 'PV-2026-9988-COMMISSARIAT',
        certifiedAccurate: true,
        photoKeys: ['missing-persons/declarant_1/photo1.jpg']
      },
      _testAdminDb: mockDb,
      _testAuthUser: declarantUser
    };
    const createRes = createMockRes();
    await handleCreateMissingPerson(createReq, createRes);
    expect(createRes.statusCode).toBe(200);
    expect(createRes.body?.status).toBe('PENDING');
    const ficheId = createRes.body.id;

    // Vérification directe en base : le document public ne contient AUCUN champ privé
    const rawPublicDoc = mockDb.store.get(`missingPersons/${ficheId}`)!;
    expect(rawPublicDoc).toBeDefined();
    expect(rawPublicDoc.reporterUid).toBeUndefined();
    expect(rawPublicDoc.relationship).toBeUndefined();
    expect(rawPublicDoc.policeReportNumber).toBeUndefined();
    expect(rawPublicDoc.moderationNotes).toBeUndefined();

    // Le document privé contient bien les champs privés
    const rawPrivateDoc = mockDb.store.get(`missingPersons/${ficheId}/private/data`)!;
    expect(rawPrivateDoc).toBeDefined();
    expect(rawPrivateDoc.reporterUid).toBe('declarant_1');
    expect(rawPrivateDoc.relationship).toBe('FAMILLE');
    expect(rawPrivateDoc.policeReportNumber).toBe('PV-2026-9988-COMMISSARIAT');

    // A) Tant que la fiche est PENDING, un autre citoyen ne la voit PAS dans la liste publique
    const listOtherReq: any = {
      query: {},
      _testAdminDb: mockDb,
      _testAuthUser: otherCitizen
    };
    const listOtherRes = createMockRes();
    await handleListMissingPersons(listOtherReq, listOtherRes);
    expect(listOtherRes.statusCode).toBe(200);
    expect(listOtherRes.body.items).toHaveLength(0);

    // B) Tant que la fiche est PENDING, un autre citoyen NE PEUT PAS obtenir l'URL signée de sa photo (403)
    const photoOtherReq: any = {
      query: { id: ficheId, key: 'missing-persons/declarant_1/photo1.jpg' },
      _testAdminDb: mockDb,
      _testAuthUser: otherCitizen
    };
    const photoOtherRes = createMockRes();
    await handleGetMissingPersonPhotoUrl(photoOtherReq, photoOtherRes);
    expect(photoOtherRes.statusCode).toBe(403);
    expect(photoOtherRes.body?.error).toBe('PHOTO_NOT_AUTHORIZED');

    // Le déclarant et le Fondateur peuvent voir la photo pendant qu'elle est PENDING
    const photoDeclarantReq: any = {
      query: { id: ficheId, key: 'missing-persons/declarant_1/photo1.jpg' },
      _testAdminDb: mockDb,
      _testAuthUser: declarantUser
    };
    const photoDeclarantRes = createMockRes();
    await handleGetMissingPersonPhotoUrl(photoDeclarantReq, photoDeclarantRes);
    expect(photoDeclarantRes.statusCode).toBe(200);
    expect(photoDeclarantRes.body?.signedUrl).toContain('missing-persons/declarant_1/photo1.jpg');

    // C) Approbation par le Fondateur
    const approveReq: any = {
      params: { id: ficheId },
      body: { action: 'APPROVE', moderationNotes: 'Vérifié auprès de la famille' },
      _testAdminDb: mockDb,
      _testAuthUser: founderUser
    };
    const approveRes = createMockRes();
    await handleFounderModerateMissingPerson(approveReq, approveRes);
    expect(approveRes.statusCode).toBe(200);
    expect(approveRes.body?.status).toBe('APPROVED');

    // D) Après approbation, l'autre citoyen lit la fiche mais AUCUN champ privé n'est renvoyé par l'API publique
    const listApprovedRes = createMockRes();
    await handleListMissingPersons(listOtherReq, listApprovedRes);
    expect(listApprovedRes.statusCode).toBe(200);
    expect(listApprovedRes.body.items).toHaveLength(1);
    const publicItem = listApprovedRes.body.items[0];
    expect(publicItem.firstNameOrUnknown).toBe('Koffi');
    expect(publicItem.reporterUid).toBeUndefined();
    expect(publicItem.relationship).toBeUndefined();
    expect(publicItem.policeReportNumber).toBeUndefined();
    expect(publicItem.moderationNotes).toBeUndefined();
    expect(publicItem.rejectionReason).toBeUndefined();
    expect(publicItem.privateData).toBeUndefined();

    // Le Fondateur voit le numéro de plainte et les notes dans /api/admin/missing-persons
    const founderListReq: any = {
      _testAdminDb: mockDb,
      _testAuthUser: founderUser
    };
    const founderListRes = createMockRes();
    await handleFounderListMissingPersons(founderListReq, founderListRes);
    expect(founderListRes.statusCode).toBe(200);
    expect(founderListRes.body.items[0].privateData.policeReportNumber).toBe('PV-2026-9988-COMMISSARIAT');
    expect(founderListRes.body.items[0].privateData.moderationNotes).toBe('Vérifié auprès de la famille');
  });

  it('6) applique les limites anti-abus : 2 déclarations / 24h et 10 informations / 24h par UID', async () => {
    await mockDb.collection('systemModules').doc('missing_persons').set({
      status: 'ACTIVE',
      isCitizenVisible: true
    });

    const user = { uid: 'rate_user_1', email: 'r1@test.com', email_verified: true };
    const makePayload = (name: string) => ({
      firstNameOrUnknown: name,
      approxAge: '70 ans',
      gender: 'M',
      category: 'PERSONNE_AGEE_VULNERABLE',
      description: 'Boubou blanc et chapeau noir, désorienté.',
      city: 'Abobo',
      district: 'Avocatier',
      lastSeenDate: '2026-11-09',
      relationship: 'FAMILLE',
      certifiedAccurate: true,
      photoKeys: ['missing-persons/rate_user_1/p1.jpg']
    });

    const r1 = createMockRes();
    await handleCreateMissingPerson({ body: makePayload('P1'), _testAdminDb: mockDb, _testAuthUser: user } as any, r1);
    expect(r1.statusCode).toBe(200);

    const r2 = createMockRes();
    await handleCreateMissingPerson({ body: makePayload('P2'), _testAdminDb: mockDb, _testAuthUser: user } as any, r2);
    expect(r2.statusCode).toBe(200);

    // 3e déclaration dans les 24h -> bloquée 429
    const r3 = createMockRes();
    await handleCreateMissingPerson({ body: makePayload('P3'), _testAdminDb: mockDb, _testAuthUser: user } as any, r3);
    expect(r3.statusCode).toBe(429);
    expect(r3.body?.error).toBe('RATE_LIMITED');

    // Approbation de la 1re fiche pour tester les 10 tips max / 24h
    const ficheId = r1.body.id;
    await mockDb.collection('missingPersons').doc(ficheId).update({ status: 'APPROVED' });

    const tipper = { uid: 'tipper_1', email: 'tip@test.com', email_verified: true };
    for (let i = 1; i <= 10; i++) {
      const tr = createMockRes();
      await handleSubmitMissingPersonTip(
        {
          params: { id: ficheId },
          body: { message: `Information utile numéro ${i} vérifiée.`, seenDistrict: 'Abobo' },
          _testAdminDb: mockDb,
          _testAuthUser: tipper
        } as any,
        tr
      );
      expect(tr.statusCode).toBe(200);
    }

    // 11e information dans les 24h -> bloquée 429
    const tr11 = createMockRes();
    await handleSubmitMissingPersonTip(
      {
        params: { id: ficheId },
        body: { message: 'Onzième information au-delà du quota.', seenDistrict: 'Abobo' },
        _testAdminDb: mockDb,
        _testAuthUser: tipper
      } as any,
      tr11
    );
    expect(tr11.statusCode).toBe(429);
    expect(tr11.body?.error).toBe('RATE_LIMITED');
  });

  it('7) supprime immédiatement la fiche et ses photos R2 quand le déclarant clique sur « Retirer ma fiche », et purge les photos 30 jours après RETROUVÉ(E)', async () => {
    await mockDb.collection('systemModules').doc('missing_persons').set({
      status: 'ACTIVE',
      isCitizenVisible: true
    });

    const declarant = { uid: 'decl_withdraw', email: 'dw@test.com', email_verified: true };
    const createRes = createMockRes();
    await handleCreateMissingPerson(
      {
        body: {
          firstNameOrUnknown: 'Inconnu',
          approxAge: 'env. 35 ans',
          gender: 'M',
          category: 'VICTIME_NON_IDENTIFIEE',
          description: 'Victime prise en charge par les secours près du carrefour.',
          city: 'Yamoussoukro',
          district: 'Habitat',
          lastSeenDate: '2026-11-09',
          relationship: 'TEMOIN',
          certifiedAccurate: true,
          photoKeys: ['missing-persons/decl_withdraw/picA.jpg', 'missing-persons/decl_withdraw/picB.jpg']
        },
        _testAdminDb: mockDb,
        _testAuthUser: declarant
      } as any,
      createRes
    );
    const ficheId = createRes.body.id;

    // Retrait immédiat par le déclarant
    const withdrawRes = createMockRes();
    await handleWithdrawMissingPerson(
      {
        params: { id: ficheId },
        _testAdminDb: mockDb,
        _testAuthUser: declarant
      } as any,
      withdrawRes
    );
    expect(withdrawRes.statusCode).toBe(200);
    expect(deletedR2Keys).toEqual([
      'missing-persons/decl_withdraw/picA.jpg',
      'missing-persons/decl_withdraw/picB.jpg'
    ]);
    expect(mockDb.store.has(`missingPersons/${ficheId}`)).toBe(false);
    expect(mockDb.store.has(`missingPersons/${ficheId}/private/data`)).toBe(false);

    // Purge à 30 jours après RETROUVÉ(E)
    deletedR2Keys = [];
    const thirtyOneDaysAgo = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000).toISOString();
    await mockDb.collection('missingPersons').doc('found_old').set({
      firstNameOrUnknown: 'Aminata',
      approxAge: '12 ans',
      gender: 'F',
      category: 'ENFANT_MINEUR',
      description: 'Retrouvée saine et sauve.',
      city: 'Bouaké',
      district: 'Commerce',
      lastSeenDate: '2026-09-01',
      status: 'FOUND',
      photoKeys: ['missing-persons/u9/old_found_photo.jpg'],
      createdAt: thirtyOneDaysAgo,
      updatedAt: thirtyOneDaysAgo,
      resolvedAt: thirtyOneDaysAgo
    });

    const purgeResult = await purgeExpiredMissingPersonPhotos(mockDb);
    expect(purgeResult.purgedFichesCount).toBe(1);
    expect(deletedR2Keys).toEqual(['missing-persons/u9/old_found_photo.jpg']);
    expect(mockDb.store.get('missingPersons/found_old')?.photoKeys).toEqual([]);
  });

  it('refuse une date de dernière apparition postérieure à aujourd’hui', async () => {
    await mockDb.collection('systemModules').doc('missing_persons').set({ status: 'ACTIVE', isCitizenVisible: true });
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const futureDate = [tomorrow.getUTCFullYear(), String(tomorrow.getUTCMonth() + 1).padStart(2, '0'), String(tomorrow.getUTCDate()).padStart(2, '0')].join('-');
    const response = createMockRes();
    await handleCreateMissingPerson({
      body: {
        firstNameOrUnknown: 'Awa', approxAge: '12 ans', gender: 'F', category: 'ENFANT_MINEUR',
        description: 'Robe bleue, sandales noires et sac scolaire rouge.',
        city: 'Abidjan', district: 'Cocody', lastSeenDate: futureDate,
        relationship: 'FAMILLE', certifiedAccurate: true,
        photoKeys: ['missing-persons/future_date_user/photo.jpg']
      },
      _testAdminDb: mockDb,
      _testAuthUser: { uid: 'future_date_user', email: 'future@test.com', email_verified: true }
    } as any, response);
    expect(response.statusCode).toBe(400);
    expect(response.body?.error).toBe('INVALID_LAST_SEEN_DATE');
  });

  it('8) masque le bouton « Personnes disparues » dans LeftDrawer pour un citoyen quand le module est HIDDEN, mais l’affiche pour le Fondateur', () => {
    mockModuleVisibilityMap = {
      drawer_menu_content: true,
      drawer_discovery_services: true,
      services: true,
      missing_persons: false
    };
    mockModuleStatusMap = {
      drawer_discovery_services: 'ACTIVE',
      services: 'ACTIVE',
      missing_persons: 'HIDDEN'
    };
    mockRegistrySuperFounder = false;

    const baseProps = {
      isOpen: true,
      onClose: vi.fn(),
      user: { id: 'citizen_1', name: 'Citoyen', role: 'USER' } as any,
      selectedCity: CITY_PRESETS[0],
      theme: 'dark' as const,
      onOpenProfile: vi.fn(),
      onOpenMonetization: vi.fn(),
      onOpenPro: vi.fn(),
      onOpenServices: vi.fn(),
      onOpenMissingPersons: vi.fn(),
      onOpenSettings: vi.fn()
    };

    const { unmount } = render(<LeftDrawer {...baseProps} isSuperFounder={false} />);
    fireEvent.click(screen.getByTestId('drawer-section-toggle-discovery'));
    expect(screen.queryByText('Personnes disparues')).toBeNull();
    unmount();

    mockRegistrySuperFounder = true;
    render(<LeftDrawer {...baseProps} isSuperFounder={true} />);
    fireEvent.click(screen.getByTestId('drawer-section-toggle-discovery'));
    expect(screen.getByText('Personnes disparues')).toBeTruthy();
  });
});

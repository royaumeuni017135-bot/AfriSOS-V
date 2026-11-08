import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, waitFor, act } from '@testing-library/react';

vi.mock('vite', () => ({
  createServer: vi.fn()
}));

import { executeEnsureUserProfile, executeEnsurePublicPseudo } from '../../server';

// Simulated in-memory Firestore store shared between client SDK mocks and server Admin SDK mocks
const mockStore: Record<string, Record<string, any>> = {
  users: {},
  watcherNumberOwners: {},
  publicConfig: {},
  adminPermissions: {}
};

const snapshotListeners: Record<string, Array<(snap: any) => void>> = {};

function createInMemoryAdminDb() {
  const getDocRef = (colName: string, docId: string) => {
    if (!mockStore[colName]) mockStore[colName] = {};
    const ref = {
      id: docId,
      path: `${colName}/${docId}`,
      get: vi.fn(async () => {
        const data = mockStore[colName][docId];
        return {
          exists: data !== undefined,
          id: docId,
          data: () => (data !== undefined ? { ...data } : undefined)
        };
      }),
      set: vi.fn(async (data: any, options?: { merge?: boolean }) => {
        if (options?.merge && mockStore[colName][docId]) {
          mockStore[colName][docId] = { ...mockStore[colName][docId], ...data };
        } else {
          mockStore[colName][docId] = { ...data };
        }
      }),
      update: vi.fn(async (data: any) => {
        if (!mockStore[colName][docId]) {
          throw new Error(`Document ${colName}/${docId} does not exist`);
        }
        mockStore[colName][docId] = { ...mockStore[colName][docId], ...data };
      })
    };
    return ref;
  };

  return {
    collection: vi.fn((colName: string) => ({
      doc: vi.fn((docId: string) => getDocRef(colName, docId))
    })),
    runTransaction: vi.fn(async (updateFn: (tx: any) => Promise<any>) => {
      const tx = {
        get: vi.fn(async (ref: any) => ref.get()),
        set: vi.fn((ref: any, data: any, options?: { merge?: boolean }) => {
          ref.set(data, options);
        }),
        update: vi.fn((ref: any, data: any) => {
          ref.update(data);
        })
      };
      return await updateFn(tx);
    })
  };
}

let authStateCallback: ((user: any) => void) | null = null;

vi.mock('../config/firebase', () => ({
  auth: { currentUser: null },
  db: { __isMockFirestore: true },
  isFirebaseConfigured: true,
  googleProvider: {},
  appleProvider: {},
  isFirestore: () => true
}));

vi.mock('firebase/auth', () => ({
  onAuthStateChanged: vi.fn((_auth: any, cb: (user: any) => void) => {
    authStateCallback = cb;
    return () => {
      authStateCallback = null;
    };
  }),
  onIdTokenChanged: vi.fn(() => () => {}),
  signInWithPopup: vi.fn(),
  signInWithRedirect: vi.fn(),
  getRedirectResult: vi.fn(() => Promise.resolve(null)),
  signOut: vi.fn(() => Promise.resolve())
}));

vi.mock('firebase/firestore', () => ({
  doc: vi.fn((_db: any, colName: string, docId: string) => ({
    colName,
    docId,
    path: `${colName}/${docId}`
  })),
  getDoc: vi.fn(async (ref: { colName: string; docId: string }) => {
    const data = mockStore[ref.colName]?.[ref.docId];
    return {
      exists: () => data !== undefined,
      data: () => (data !== undefined ? { ...data } : undefined)
    };
  }),
  setDoc: vi.fn(async (ref: { colName: string; docId: string }, data: any, options?: { merge?: boolean }) => {
    if (!mockStore[ref.colName]) mockStore[ref.colName] = {};
    if (options?.merge && mockStore[ref.colName][ref.docId]) {
      mockStore[ref.colName][ref.docId] = { ...mockStore[ref.colName][ref.docId], ...data };
    } else {
      mockStore[ref.colName][ref.docId] = { ...data };
    }
  }),
  deleteDoc: vi.fn(),
  collection: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  getDocs: vi.fn(async () => ({ docs: [], empty: true })),
  onSnapshot: vi.fn((ref: { colName: string; docId: string; path: string }, onNext: (snap: any) => void) => {
    if (!snapshotListeners[ref.path]) snapshotListeners[ref.path] = [];
    snapshotListeners[ref.path].push(onNext);
    const data = mockStore[ref.colName]?.[ref.docId];
    onNext({
      exists: () => data !== undefined,
      data: () => (data !== undefined ? { ...data } : undefined)
    });
    return () => {
      snapshotListeners[ref.path] = (snapshotListeners[ref.path] || []).filter((fn) => fn !== onNext);
    };
  })
}));

import { AuthProvider } from '../context/AuthContext';

describe('Intégration réelle : executeEnsureUserProfile, executeEnsurePublicPseudo & AuthContext', () => {
  let adminDb: ReturnType<typeof createInMemoryAdminDb>;

  beforeEach(() => {
    mockStore.users = {};
    mockStore.watcherNumberOwners = {};
    mockStore.publicConfig = {};
    mockStore.adminPermissions = {};
    Object.keys(snapshotListeners).forEach((k) => delete snapshotListeners[k]);
    adminDb = createInMemoryAdminDb();
    localStorage.clear();
  });

  it('(a) document squelette => complété sans écraser les champs existants + attribution publicPseudo via AuthContext (garde-fou 1 seule fois en onSnapshot)', async () => {
    const uid = 'user_skeleton_001';
    const fUser = {
      uid,
      email: 'skeleton@afrisos.com',
      displayName: 'Nom Auth Ignoré Car Déjà Présent',
      providerData: [{ providerId: 'google.com' }],
      getIdToken: vi.fn(async () => 'valid-token-skeleton')
    };

    // Document squelette pré-existant (ex: créé par /api/consent ou écriture partielle)
    mockStore.users[uid] = {
      displayName: 'Koffi Citoyen',
      pseudo: 'koffi_custom',
      bio: 'Bio personnalisée à préserver',
      city: 'Bouaké',
      district: 'Air France',
      preferences: { darkMode: true },
      privacyVersion: 2,
      termsVersion: 3,
      acceptedAt: '2026-02-01T10:00:00.000Z'
    };

    // 1. Test direct de la vraie fonction serveur executeEnsureUserProfile
    const ensureRes = await executeEnsureUserProfile(adminDb, fUser);
    expect(ensureRes).toEqual({
      success: true,
      created: false,
      completed: true
    });

    const afterEnsure = mockStore.users[uid];
    // Champs existants strictement préservés
    expect(afterEnsure.displayName).toBe('Koffi Citoyen');
    expect(afterEnsure.pseudo).toBe('koffi_custom');
    expect(afterEnsure.bio).toBe('Bio personnalisée à préserver');
    expect(afterEnsure.city).toBe('Bouaké');
    expect(afterEnsure.district).toBe('Air France');
    expect(afterEnsure.preferences).toEqual({ darkMode: true });
    expect(afterEnsure.privacyVersion).toBe(2);
    expect(afterEnsure.termsVersion).toBe(3);
    expect(afterEnsure.acceptedAt).toBe('2026-02-01T10:00:00.000Z');

    // Champs squelette absents complétés avec les valeurs initiales
    expect(afterEnsure.role).toBe('USER');
    expect(afterEnsure.level).toBe('Nouveau');
    expect(afterEnsure.trustScore).toBe(10);
    expect(afterEnsure.points).toBe(0);
    expect(afterEnsure.contributions).toBe(0);
    expect(afterEnsure.status).toBe('Membre AfriSOS');
    expect(afterEnsure.sentinelStatus).toBe('NONE');
    expect(afterEnsure.sentinelRankTitle).toBe('');
    expect(afterEnsure.email).toBe('skeleton@afrisos.com');
    expect(typeof afterEnsure.createdAt).toBe('string');
    expect(typeof afterEnsure.photoURL).toBe('string');

    // 2. Test d'intégration AuthContext quand users/{uid} existe mais n'a pas encore de publicPseudo
    const callOrder: string[] = [];
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any) => {
      const url = typeof input === 'string' ? input : input.url;
      callOrder.push(url);
      if (url === '/api/profile/ensure') {
        const res = await executeEnsureUserProfile(adminDb, fUser);
        return new Response(JSON.stringify(res), { status: 200 });
      }
      if (url === '/api/identity/ensure-public-pseudo') {
        const res = await executeEnsurePublicPseudo(adminDb, fUser);
        return new Response(JSON.stringify(res), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    render(
      React.createElement(AuthProvider, null, React.createElement('div', { 'data-testid': 'child' }))
    );

    await act(async () => {
      authStateCallback?.(fUser);
    });

    await waitFor(() => {
      expect(mockStore.users[uid].publicPseudo).toMatch(/^Veilleur-\d{3}-\d{3}$/);
      expect(callOrder.filter((u) => u === '/api/identity/ensure-public-pseudo').length).toBeGreaterThanOrEqual(1);
    });

    // Vérifie l'enchaînement ensureServerProfile -> ensurePublicPseudo
    expect(callOrder[0]).toBe('/api/profile/ensure');
    expect(callOrder).toContain('/api/identity/ensure-public-pseudo');

    await waitFor(() => {
      // On accepte 4 ou 5 appels selon les races entre getDoc et onSnapshot
      expect(callOrder.length).toBeGreaterThanOrEqual(4);
    });
    const countBeforeReemit = callOrder.length;
    const listeners = snapshotListeners[`users/${uid}`] || [];
    await act(async () => {
      listeners.forEach((cb) =>
        cb({
          exists: () => true,
          data: () => ({ ...mockStore.users[uid], publicPseudo: undefined })
        })
      );
    });
    // Le garde-fou doit empêcher une nouvelle explosion d'appels (un seul au max si race)
    expect(callOrder.length).toBeLessThanOrEqual(countBeforeReemit + 1);

    fetchSpy.mockRestore();
  });

  it('(b) document complet => aucun champ modifié (completed: false, zéro écriture)', async () => {
    const uid = 'user_complete_002';
    const completeDoc = {
      displayName: 'Citoyen Complet',
      email: 'complet@afrisos.com',
      pseudo: 'citoyen_complet',
      publicPseudo: 'Veilleur-842-193',
      bio: 'Bio intacte',
      photoURL: 'https://custom.avatar/pic.png',
      city: 'Abidjan',
      district: 'Marcory',
      role: 'SENTINEL',
      level: 'Éclaireur',
      trustScore: 55,
      points: 900,
      contributions: 9,
      status: 'Sentinelle Active',
      sentinelStatus: 'ACTIVE',
      sentinelRankTitle: '🌱 SENTINELLE INITIÉE',
      createdAt: '2025-05-01T00:00:00.000Z',
      updatedAt: '2025-06-01T00:00:00.000Z',
      privacyVersion: 1,
      termsVersion: 1,
      acceptedAt: '2025-05-01T00:00:00.000Z'
    };
    mockStore.users[uid] = { ...completeDoc };

    const res = await executeEnsureUserProfile(adminDb, {
      uid,
      email: 'autre@afrisos.com',
      displayName: 'Autre Nom'
    });

    expect(res).toEqual({
      success: true,
      created: false,
      completed: false
    });
    // Strictement aucun champ modifié
    expect(mockStore.users[uid]).toEqual(completeDoc);
  });

  it('(c) document absent => créé intégralement comme avant (created: true, completed: false)', async () => {
    const uid = 'user_absent_003';
    const fUser = {
      uid,
      email: 'nouveau@afrisos.com',
      displayName: 'Awa Koné'
    };

    expect(mockStore.users[uid]).toBeUndefined();

    const res = await executeEnsureUserProfile(adminDb, fUser);
    expect(res).toEqual({
      success: true,
      created: true,
      completed: false
    });

    const createdDoc = mockStore.users[uid];
    expect(createdDoc).toBeDefined();
    expect(createdDoc.displayName).toBe('Awa Koné');
    expect(createdDoc.email).toBe('nouveau@afrisos.com');
    expect(createdDoc.pseudo).toBe('awa_kon_');
    expect(createdDoc.role).toBe('USER');
    expect(createdDoc.level).toBe('Nouveau');
    expect(createdDoc.trustScore).toBe(10);
    expect(createdDoc.points).toBe(0);
    expect(createdDoc.contributions).toBe(0);
    expect(createdDoc.status).toBe('Membre AfriSOS');
    expect(createdDoc.sentinelStatus).toBe('NONE');
    expect(createdDoc.sentinelRankTitle).toBe('');
    expect(typeof createdDoc.createdAt).toBe('string');
    expect(typeof createdDoc.updatedAt).toBe('string');
  });
});

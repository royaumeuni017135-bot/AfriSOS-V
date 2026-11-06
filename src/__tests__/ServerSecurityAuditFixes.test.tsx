import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';

vi.mock('vite', () => ({
  createServer: vi.fn()
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: null,
    isGuest: false,
    systemConfig: { topupEnabled: true }
  })
}));

vi.mock('../context/ModuleRegistryContext', () => ({
  useSubFeature: () => ({ active: true, visible: true }),
  useModuleRegistry: () => ({
    getModuleStatus: () => 'ACTIVE',
    isModuleCitizenVisible: () => true,
    isSuperFounder: false
  })
}));

import {
  __setMockAdminDbForTests,
  __setMockAuthUserForTests,
  handleWalletSpend,
  handleWalletTopupRequest,
  handleContactsList,
  handleContactsSync,
  handleContactDelete,
  handleContactInvite,
  handleContactConfirm,
  handleSosNotifyContacts,
  handleSmsDeliveryStatus,
  isValidIdempotencyKey,
  normalizeBillingPeriod,
  isValidUserProofMediaUrl,
  evaluateFirestoreRateLimitWindow,
  encryptSecretText,
  decryptSecretText,
  hashInviteToken,
  hashPhoneNumberForContact
} from '../../server';
import { CANONICAL_DEFAULT_MODULES } from '../config/defaultModules';
import { EmergencyContactRepository } from '../repositories/EmergencyContactRepository';
import { UserRepository } from '../repositories/UserRepository';
import { WalletView } from '../components/Views/WalletView';
import {
  getPaymentMethodsConfig,
  savePaymentMethodConfig,
  resetPaymentMethodsForTests
} from '../services/businessService';

function createInMemoryFirestore(initialStore: Record<string, Record<string, any>> = {}) {
  const store: Record<string, Record<string, any>> = {};
  for (const [col, docs] of Object.entries(initialStore)) {
    store[col] = { ...docs };
  }

  const getCol = (name: string) => {
    if (!store[name]) store[name] = {};
    return store[name];
  };

  const makeDocRef = (colPath: string, docId: string): any => {
    const id = docId || `auto_${Math.random().toString(36).slice(2, 10)}`;
    return {
      id,
      path: `${colPath}/${id}`,
      get: async () => {
        const col = getCol(colPath);
        const data = col[id];
        return {
          id,
          exists: data !== undefined,
          data: () => (data !== undefined ? { ...data } : undefined),
          ref: makeDocRef(colPath, id)
        };
      },
      set: async (payload: Record<string, any>, options?: { merge?: boolean }) => {
        const col = getCol(colPath);
        const resolved: Record<string, any> = {};
        const prev = col[id] || {};
        for (const [k, v] of Object.entries(payload)) {
          if (v && typeof v === 'object' && typeof (v as any).operand === 'number') {
            resolved[k] = Number(prev[k] || 0) + (v as any).operand;
          } else {
            resolved[k] = v;
          }
        }
        col[id] = options?.merge ? { ...prev, ...resolved } : { ...resolved };
      },
      update: async (payload: Record<string, any>) => {
        const col = getCol(colPath);
        const prev = col[id] || {};
        const resolved: Record<string, any> = {};
        for (const [k, v] of Object.entries(payload)) {
          if (v && typeof v === 'object' && typeof (v as any).operand === 'number') {
            resolved[k] = Number(prev[k] || 0) + (v as any).operand;
          } else {
            resolved[k] = v;
          }
        }
        col[id] = { ...prev, ...resolved };
      },
      delete: async () => {
        const col = getCol(colPath);
        delete col[id];
      },
      collection: (subColName: string) => makeColRef(`${colPath}/${id}/${subColName}`)
    };
  };

  const makeColRef = (colPath: string): any => {
    return {
      doc: (docId?: string) => makeDocRef(colPath, docId || `auto_${Math.random().toString(36).slice(2, 10)}`),
      add: async (payload: Record<string, any>) => {
        const ref = makeDocRef(colPath, `auto_${Math.random().toString(36).slice(2, 10)}`);
        await ref.set(payload);
        return ref;
      },
      get: async () => {
        const col = getCol(colPath);
        const docs = Object.entries(col).map(([id, data]) => ({
          id,
          exists: true,
          data: () => ({ ...data }),
          ref: makeDocRef(colPath, id)
        }));
        return {
          empty: docs.length === 0,
          size: docs.length,
          docs
        };
      },
      where: (field: string, op: string, value: any) => {
        const filters: Array<{ field: string; op: string; value: any }> = [{ field, op, value }];
        const runQuery = async () => {
          const col = getCol(colPath);
          const matched = Object.entries(col)
            .filter(([, d]) =>
              filters.every((f) => {
                if (f.op === 'array-contains') {
                  return Array.isArray(d?.[f.field]) && d[f.field].includes(f.value);
                }
                return d?.[f.field] === f.value;
              })
            )
            .map(([id, data]) => ({
              id,
              exists: true,
              data: () => ({ ...data }),
              ref: makeDocRef(colPath, id)
            }));
          return {
            empty: matched.length === 0,
            size: matched.length,
            docs: matched
          };
        };
        const queryObj: any = {
          where: (f2: string, op2: string, v2: any) => {
            filters.push({ field: f2, op: op2, value: v2 });
            return queryObj;
          },
          limit: (_n: number) => queryObj,
          get: runQuery
        };
        return queryObj;
      }
    };
  };

  const db = {
    store,
    collection: (name: string) => makeColRef(name),
    runTransaction: async (fn: (t: any) => Promise<any>) => {
      const stagedWrites: Array<() => Promise<void>> = [];
      const tx = {
        get: async (ref: any) => ref.get(),
        set: (ref: any, payload: Record<string, any>, options?: { merge?: boolean }) => {
          stagedWrites.push(() => ref.set(payload, options));
        },
        update: (ref: any, payload: Record<string, any>) => {
          stagedWrites.push(() => ref.update(payload));
        }
      };
      const result = await fn(tx);
      for (const write of stagedWrites) {
        await write();
      }
      return result;
    }
  };

  return db;
}

function createMockRes() {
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

describe('Audit Sécurité server.ts — Correctifs des 6 points', () => {
  beforeEach(() => {
    process.env.SMS_PROVIDER = 'EMPTY';
    process.env.SMS_API_URL = 'https://sms.example.test/send';
    process.env.SMS_API_KEY = 'test-sms-key';
    process.env.SMS_SENDER_ID = 'AfriSOS';
    process.env.SMS_WEBHOOK_SECRET = 'super-secret-webhook-token-2026';
    process.env.R2_PUBLIC_BASE_URL = 'https://cdn.afrisos.online';
    __setMockAuthUserForTests({ uid: 'user_citoyen_1', email: 'citoyen1@afrisos.online' });
  });

  // ==========================================================================
  // POINT 1 : SOS — Contacts de confiance vérifiés (/api/contacts/invite, /confirm, /notify-contacts)
  // ==========================================================================
  describe('1. SOS — Contacts vérifiés, invitation 48h, opt-out, idempotence et réserve plafond', () => {
    it('invite un contact, chiffre/masque son numéro, respecte la limite de 5/jour/uid et la réserve mensuelle SOS', async () => {
      const mockDb = createInMemoryFirestore({
        publicConfig: {
          system: {
            smsServerEnabled: true,
            smsMonthlyLimit: 100,
            smsMonthlyCount: 0,
            smsInviteMonthlyCount: 0
          }
        },
        users: {
          user_citoyen_1: {
            name: 'Kouassi Marc'
          }
        }
      });
      __setMockAdminDbForTests(mockDb);

      // 1re invitation valide
      const req1: any = {
        headers: { authorization: 'Bearer test' },
        body: { phone: '+225 07 08 09 10 11', name: 'Maman' }
      };
      const res1 = createMockRes();
      await handleContactInvite(req1, res1);

      expect(res1.statusCode).toBe(200);
      expect(res1.body?.success).toBe(true);
      expect(res1.body?.status).toBe('PENDING');

      const contactId = res1.body.contactId;
      const savedContact = mockDb.store['users/user_citoyen_1/trustedContacts']?.[contactId];
      expect(savedContact).toBeDefined();
      expect(savedContact.status).toBe('PENDING');
      expect(savedContact.phoneHash).toMatch(/^[a-f0-9]{64}$/);
      expect(JSON.stringify(savedContact.phoneEncrypted)).not.toContain('0708091011');
      expect(decryptSecretText(savedContact.phoneEncrypted)).toBe('+2250708091011');
      expect(savedContact.phoneMasked).toContain('*');
      expect(savedContact.phone).toBeUndefined(); // Jamais en clair

      // Vérifie qu'un jeton de 48h avec TTL Firestore (expiresAt) a été créé
      const inviteTokens = Object.values(mockDb.store['trustedContactInvites'] || {});
      expect(inviteTokens.length).toBe(1);
      expect(inviteTokens[0].expiresAt).toBeDefined();
      expect(typeof inviteTokens[0].expiresAt.toMillis).toBe('function');

      // Envoie 4 autres invitations (total = 5/jour)
      for (let i = 2; i <= 5; i++) {
        const reqI: any = {
          headers: { authorization: 'Bearer test' },
          body: { phone: `+225070809101${i}`, name: `Proche ${i}` }
        };
        const resI = createMockRes();
        await handleContactInvite(reqI, resI);
        expect(resI.statusCode).toBe(200);
      }

      // La 6e invitation le même jour est refusée (429)
      const req6: any = {
        headers: { authorization: 'Bearer test' },
        body: { phone: '+2250708091099', name: 'Trop' }
      };
      const res6 = createMockRes();
      await handleContactInvite(req6, res6);
      expect(res6.statusCode).toBe(429);
    });

    it('empêche un flood d’invitations d’épuiser le plafond mensuel réservé aux vrais SOS', async () => {
      // Plafond global = 100, mais déjà 50 SMS envoyés -> plafond invitations (50%) atteint, alors que les vrais SOS ont encore 50 SMS de réserve
      const mockDb = createInMemoryFirestore({
        publicConfig: {
          system: {
            smsServerEnabled: true,
            smsMonthlyLimit: 100,
            smsMonthlyCount: 50,
            smsInviteMonthlyCount: 50
          }
        }
      });
      __setMockAdminDbForTests(mockDb);

      const reqInvite: any = {
        headers: { authorization: 'Bearer test' },
        body: { phone: '+2250711223344', name: 'Ami' }
      };
      const resInvite = createMockRes();
      await handleContactInvite(reqInvite, resInvite);
      expect(resInvite.statusCode).toBe(403);
      expect(resInvite.body?.error).toContain('réserve SOS protégée');
    });

    it('confirme (VERIFIED) ou refuse (OPTED_OUT) un contact de façon idempotente et rate-limitée par IP', async () => {
      const rawTokenAccept = 'a'.repeat(48);
      const rawTokenRefuse = 'b'.repeat(48);
      const hashAccept = hashInviteToken(rawTokenAccept);
      const hashRefuse = hashInviteToken(rawTokenRefuse);
      const nowMs = Date.now();

      const mockDb = createInMemoryFirestore({
        'users/user_citoyen_1/trustedContacts': {
          cnt_accept: {
            id: 'cnt_accept',
            uid: 'user_citoyen_1',
            phoneHash: 'h1',
            phoneEncrypted: encryptSecretText('+2250700000001'),
            phoneMasked: '+22507******01',
            status: 'PENDING',
            verifiedAt: null
          },
          cnt_refuse: {
            id: 'cnt_refuse',
            uid: 'user_citoyen_1',
            phoneHash: 'h2',
            phoneEncrypted: encryptSecretText('+2250700000002'),
            phoneMasked: '+22507******02',
            status: 'PENDING',
            verifiedAt: null
          }
        },
        trustedContactInvites: {
          [hashAccept]: {
            tokenHash: hashAccept,
            uid: 'user_citoyen_1',
            contactId: 'cnt_accept',
            phoneHash: 'h1',
            status: 'PENDING',
            expiresAtMs: nowMs + 3600_000,
            usedAt: null
          },
          [hashRefuse]: {
            tokenHash: hashRefuse,
            uid: 'user_citoyen_1',
            contactId: 'cnt_refuse',
            phoneHash: 'h2',
            status: 'PENDING',
            expiresAtMs: nowMs + 3600_000,
            usedAt: null
          }
        }
      });
      __setMockAdminDbForTests(mockDb);

      // 1. Acceptation -> VERIFIED
      const reqAccept: any = {
        headers: { 'x-forwarded-for': '192.0.2.10' },
        query: { token: rawTokenAccept, action: 'accept' },
        body: {}
      };
      const resAccept = createMockRes();
      await handleContactConfirm(reqAccept, resAccept);
      expect(resAccept.statusCode).toBe(200);
      expect(resAccept.body?.status).toBe('VERIFIED');
      expect(mockDb.store['users/user_citoyen_1/trustedContacts'].cnt_accept.status).toBe('VERIFIED');
      expect(mockDb.store['users/user_citoyen_1/trustedContacts'].cnt_accept.verifiedAt).toBeTruthy();

      // 2. Rejeu idempotent du même jeton d'acceptation -> 200 idempotent
      const resReplay = createMockRes();
      await handleContactConfirm(reqAccept, resReplay);
      expect(resReplay.statusCode).toBe(200);
      expect(resReplay.body?.idempotent).toBe(true);

      // 3. Refus -> OPTED_OUT
      const reqRefuse: any = {
        headers: { 'x-forwarded-for': '192.0.2.11' },
        query: { token: rawTokenRefuse, action: 'refuse' },
        body: {}
      };
      const resRefuse = createMockRes();
      await handleContactConfirm(reqRefuse, resRefuse);
      expect(resRefuse.statusCode).toBe(200);
      expect(resRefuse.body?.status).toBe('OPTED_OUT');
      expect(mockDb.store['users/user_citoyen_1/trustedContacts'].cnt_refuse.status).toBe('OPTED_OUT');
    });

    it('notify-contacts ignore les numéros du body, n’envoie qu’aux contacts VERIFIED, réserve en transaction et est fail-closed sur les compteurs', async () => {
      const mockDb = createInMemoryFirestore({
        publicConfig: {
          system: {
            smsServerEnabled: true,
            smsMonthlyLimit: 100,
            smsMonthlyCount: 10
          }
        },
        sosAlerts: {
          sos_test_1: {
            id: 'sos_test_1',
            userId: 'user_citoyen_1',
            userName: 'Kouassi Marc',
            city: 'Cocody',
            location: { lat: 5.345, lng: -4.012 }
          }
        },
        'users/user_citoyen_1/trustedContacts': {
          c_verified: {
            id: 'c_verified',
            status: 'VERIFIED',
            phoneEncrypted: encryptSecretText('+2250701020304'),
            phoneMasked: '+22507******04'
          },
          c_pending: {
            id: 'c_pending',
            status: 'PENDING',
            phoneEncrypted: encryptSecretText('+2250705060708'),
            phoneMasked: '+22507******08'
          },
          c_opted_out: {
            id: 'c_opted_out',
            status: 'OPTED_OUT',
            phoneEncrypted: encryptSecretText('+2250709101112'),
            phoneMasked: '+22507******12'
          }
        }
      });
      __setMockAdminDbForTests(mockDb);

      // Le client tente d'injecter un numéro arbitraire dans req.body.contacts
      const reqSos: any = {
        headers: { authorization: 'Bearer test' },
        body: {
          sosId: 'sos_test_1',
          contacts: [{ id: 'attacker', phone: '+2250199999999' }]
        }
      };
      const resSos = createMockRes();
      await handleSosNotifyContacts(reqSos, resSos);

      expect(resSos.statusCode).toBe(200);
      expect(resSos.body?.sentCount).toBe(1);
      expect(resSos.body?.results).toHaveLength(1);
      expect(resSos.body?.results[0].contactId).toBe('c_verified');
      // Le numéro injecté dans le body et les contacts PENDING / OPTED_OUT n'ont reçu aucun SMS
      expect(mockDb.store['publicConfig'].system.smsMonthlyCount).toBe(11);
      expect(mockDb.store['sosAlerts'].sos_test_1.serverContactsNotifiedAt).toBeTruthy();

      // Deuxième appel sur le même SOS -> bloqué par l'idempotence transactionnelle (400)
      const resDuplicate = createMockRes();
      await handleSosNotifyContacts(reqSos, resDuplicate);
      expect(resDuplicate.statusCode).toBe(400);
      expect(mockDb.store['publicConfig'].system.smsMonthlyCount).toBe(11);

      // Test Fail-Closed : si la transaction Firestore échoue lors de la lecture du compteur, l'envoi SMS est refusé (503)
      mockDb.store['sosAlerts'].sos_test_2 = {
        id: 'sos_test_2',
        userId: 'user_citoyen_1',
        userName: 'Kouassi Marc',
        city: 'Cocody'
      };
      const brokenDb = {
        ...mockDb,
        runTransaction: async () => {
          throw new Error('FIRESTORE_UNAVAILABLE');
        }
      };
      __setMockAdminDbForTests(brokenDb);

      const resFailClosed = createMockRes();
      await handleSosNotifyContacts(
        { headers: { authorization: 'Bearer test' }, body: { sosId: 'sos_test_2' } } as any,
        resFailClosed
      );
      expect(resFailClosed.statusCode).toBe(503);
      expect(resFailClosed.body?.error).toContain('fail-closed');
    });
  });

  // ==========================================================================
  // POINT 2 : Codes promo (/api/wallet/spend)
  // ==========================================================================
  describe('2. Codes promo (/api/wallet/spend) : usage unique/uid, expiresAt, maxUses obligatoire, arrondi XOF entier', () => {
    it('applique un code promo valide en arrondissant à l’entier XOF et refuse un second usage par le même utilisateur', async () => {
      const mockDb = createInMemoryFirestore({
        creditAccounts: {
          user_citoyen_1: { availableCredits: 10000 }
        },
        promoCodes: {
          PROMO33: {
            code: 'PROMO33',
            active: true,
            discountType: 'PERCENTAGE',
            discountValue: 33.33, // 33.33% sur 2500 XOF = 833.25 -> arrondi à 833 XOF, prix final = 1667 XOF
            maxUses: 10,
            currentUses: 0,
            expiresAt: new Date(Date.now() + 86400_000).toISOString()
          }
        }
      });
      __setMockAdminDbForTests(mockDb);

      const req1: any = {
        headers: { authorization: 'Bearer test' },
        body: {
          type: 'SUBSCRIPTION',
          itemId: 'PREMIUM_CHAUFFEUR',
          period: 'monthly',
          idempotencyKey: 'idem_promo_test_0001',
          promoCode: 'PROMO33'
        }
      };
      const res1 = createMockRes();
      await handleWalletSpend(req1, res1);

      expect(res1.statusCode).toBe(200);
      expect(res1.body?.success).toBe(true);
      // 3000 XOF - round(3000 * 0.3333 = 999.9 -> 1000) = 2000 XOF débités -> solde restant = 8000 XOF (entier)
      expect(Number.isInteger(res1.body?.newBalance)).toBe(true);
      expect(res1.body?.newBalance).toBe(10000 - 2000);
      expect(mockDb.store['promoRedemptions']?.['PROMO33_user_citoyen_1']).toBeDefined();

      // 2e tentative avec le même code promo par le même utilisateur (nouvelle clé d'idempotence) -> refusé (400)
      const req2: any = {
        headers: { authorization: 'Bearer test' },
        body: {
          type: 'SUBSCRIPTION',
          itemId: 'PREMIUM_CHAUFFEUR',
          period: 'monthly',
          idempotencyKey: 'idem_promo_test_0002',
          promoCode: 'PROMO33'
        }
      };
      const res2 = createMockRes();
      await handleWalletSpend(req2, res2);
      expect(res2.statusCode).toBe(400);
      expect(res2.body?.error).toContain('déjà utilisé');
    });

    it('refuse un code promo expiré ou sans maxUses (et non marqué illimité)', async () => {
      const mockDb = createInMemoryFirestore({
        creditAccounts: {
          user_citoyen_1: { availableCredits: 20000 }
        },
        promoCodes: {
          EXPIRED10: {
            code: 'EXPIRED10',
            active: true,
            discountType: 'FIXED',
            discountValue: 500,
            maxUses: 10,
            currentUses: 0,
            expiresAt: new Date(Date.now() - 3600_000).toISOString()
          },
          NOMAXUSES: {
            code: 'NOMAXUSES',
            active: true,
            discountType: 'FIXED',
            discountValue: 500
            // maxUses absent et unlimited non défini
          }
        }
      });
      __setMockAdminDbForTests(mockDb);

      const resExpired = createMockRes();
      await handleWalletSpend(
        {
          headers: { authorization: 'Bearer test' },
          body: {
            type: 'SUBSCRIPTION',
            itemId: 'PREMIUM_CHAUFFEUR',
            period: 'monthly',
            idempotencyKey: 'idem_expired_0001',
            promoCode: 'EXPIRED10'
          }
        } as any,
        resExpired
      );
      expect(resExpired.statusCode).toBe(400);
      expect(resExpired.body?.error).toContain('expiré');

      const resNoMax = createMockRes();
      await handleWalletSpend(
        {
          headers: { authorization: 'Bearer test' },
          body: {
            type: 'SUBSCRIPTION',
            itemId: 'PREMIUM_CHAUFFEUR',
            period: 'monthly',
            idempotencyKey: 'idem_nomax_00001',
            promoCode: 'NOMAXUSES'
          }
        } as any,
        resNoMax
      );
      expect(resNoMax.statusCode).toBe(400);
      expect(resNoMax.body?.error).toContain('limite d\'utilisation');
    });
  });

  // ==========================================================================
  // POINT 3 : Pass Sentinelle (SENTINEL_PASS fail-closed + masqué en boutique)
  // ==========================================================================
  describe('3. Pass Sentinelle : refusé par défaut (fail-closed) si module absent ou inactif', () => {
    it('refuse l’achat de SENTINEL_PASS si systemModules/monetization_sentinel_pass est absent ou inactif', async () => {
      // Cas 1 : document absent
      const mockDbMissing = createInMemoryFirestore({
        creditAccounts: {
          user_citoyen_1: { availableCredits: 50000 }
        }
      });
      __setMockAdminDbForTests(mockDbMissing);

      const resMissing = createMockRes();
      await handleWalletSpend(
        {
          headers: { authorization: 'Bearer test' },
          body: {
            type: 'SENTINEL_PASS',
            itemId: 'SENTINEL_PASS',
            idempotencyKey: 'idem_sentinel_pass_1'
          }
        } as any,
        resMissing
      );
      expect(resMissing.statusCode).toBe(403);

      // Cas 2 : document présent mais active !== true (status: 'COMING_SOON')
      const mockDbComingSoon = createInMemoryFirestore({
        creditAccounts: {
          user_citoyen_1: { availableCredits: 50000 }
        },
        systemModules: {
          monetization_sentinel_pass: {
            id: 'monetization_sentinel_pass',
            status: 'COMING_SOON',
            active: false
          }
        }
      });
      __setMockAdminDbForTests(mockDbComingSoon);

      const resInactive = createMockRes();
      await handleWalletSpend(
        {
          headers: { authorization: 'Bearer test' },
          body: {
            type: 'SENTINEL_PASS',
            itemId: 'SENTINEL_PASS',
            idempotencyKey: 'idem_sentinel_pass_2'
          }
        } as any,
        resInactive
      );
      expect(resInactive.statusCode).toBe(403);
    });

    it('configure monetization_sentinel_pass en COMING_SOON et non visible dans defaultModules.ts', () => {
      const mod = CANONICAL_DEFAULT_MODULES.find((m) => m.id === 'monetization_sentinel_pass');
      expect(mod).toBeDefined();
      expect(mod?.status).toBe('COMING_SOON');
      expect(mod?.isCitizenVisible).toBe(false);
    });
  });

  // ==========================================================================
  // POINT 4 : Validation d'entrée (idempotencyKey, period, topup-request)
  // ==========================================================================
  describe('4. Validation d’entrée : idempotencyKey, period, et /api/wallet/topup-request', () => {
    it('valide strictement idempotencyKey (8..64 chars [A-Za-z0-9_-]) et normalise period', () => {
      expect(isValidIdempotencyKey('short')).toBe(false);
      expect(isValidIdempotencyKey('a'.repeat(65))).toBe(false);
      expect(isValidIdempotencyKey('bad/key/with/slash')).toBe(false);
      expect(isValidIdempotencyKey('bad key with spaces')).toBe(false);
      expect(isValidIdempotencyKey('valid_Key-12345678')).toBe(true);

      expect(normalizeBillingPeriod('monthly')).toBe('monthly');
      expect(normalizeBillingPeriod('yearly')).toBe('yearly');
      expect(normalizeBillingPeriod('weekly')).toBe('monthly');
      expect(normalizeBillingPeriod(undefined)).toBe('monthly');
    });

    it('valide proofMediaUrl (uniquement clé R2 du uid ou URL https du bucket configuré, refuse data: et URL arbitraire)', () => {
      const uid = 'user_citoyen_1';
      expect(isValidUserProofMediaUrl(`wallet/proofs/${uid}/1700000_recu.png`, uid, 'wallet/proofs')).toBe(true);
      expect(isValidUserProofMediaUrl(`https://cdn.afrisos.online/wallet/proofs/${uid}/1700000_recu.png`, uid, 'wallet/proofs')).toBe(true);

      // Refuse la clé d'un autre utilisateur ou path traversal
      expect(isValidUserProofMediaUrl('wallet/proofs/other_user/1700000_recu.png', uid, 'wallet/proofs')).toBe(false);
      expect(isValidUserProofMediaUrl(`wallet/proofs/${uid}/../other/recu.png`, uid, 'wallet/proofs')).toBe(false);

      // Refuse data: URL et domaine externe arbitraire
      expect(isValidUserProofMediaUrl('data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==', uid, 'wallet/proofs')).toBe(false);
      expect(isValidUserProofMediaUrl(`https://evil.example.com/wallet/proofs/${uid}/recu.png`, uid, 'wallet/proofs')).toBe(false);
    });

    it('rejette dans /api/wallet/topup-request les champs trop longs et les proofMediaUrl non conformes', async () => {
      const mockDb = createInMemoryFirestore({});
      __setMockAdminDbForTests(mockDb);

      // accountName > 80 caractères
      const resLongName = createMockRes();
      await handleWalletTopupRequest(
        {
          headers: { authorization: 'Bearer test' },
          body: {
            amountXof: 5000,
            paymentMethod: 'WAVE',
            senderPhone: '+2250708091011',
            accountName: 'X'.repeat(85),
            operatorReference: 'REF12345',
            transferTimestamp: new Date().toISOString(),
            proofMediaUrl: 'wallet/proofs/user_citoyen_1/recu.png'
          }
        } as any,
        resLongName
      );
      expect(resLongName.statusCode).toBe(400);

      // proofMediaUrl en data: URL
      const resDataUrl = createMockRes();
      await handleWalletTopupRequest(
        {
          headers: { authorization: 'Bearer test' },
          body: {
            amountXof: 5000,
            paymentMethod: 'WAVE',
            senderPhone: '+2250708091011',
            accountName: 'Kouassi Marc',
            operatorReference: 'REF12345',
            transferTimestamp: new Date().toISOString(),
            proofMediaUrl: 'data:image/png;base64,AAAA'
          }
        } as any,
        resDataUrl
      );
      expect(resDataUrl.statusCode).toBe(400);
      expect(resDataUrl.body?.error).toContain('Preuve de paiement invalide');
    });
  });

  // ==========================================================================
  // POINT 5 : /api/sms/delivery-status (secret uniquement dans Authorization)
  // ==========================================================================
  describe('5. /api/sms/delivery-status : secret uniquement dans l’en-tête Authorization', () => {
    it('refuse ?secret= dans la query string même si le secret est exact, et accepte Bearer dans Authorization', async () => {
      const mockDb = createInMemoryFirestore({
        sosAlerts: {
          sos_1: {
            id: 'sos_1',
            serverSmsNotifiedIds: ['msg_123'],
            serverSmsNotified: {
              c1: { providerMessageId: 'msg_123', status: 'envoyé', timestamp: new Date().toISOString() }
            }
          }
        }
      });
      __setMockAdminDbForTests(mockDb);

      // 1. Secret dans ?secret= -> 401
      const resQuery = createMockRes();
      await handleSmsDeliveryStatus(
        {
          headers: {},
          query: { secret: 'super-secret-webhook-token-2026' },
          body: { providerMessageId: 'msg_123', status: 'delivered' }
        } as any,
        resQuery
      );
      expect(resQuery.statusCode).toBe(401);

      // 2. Secret dans Authorization ET dans ?secret= -> 401 (query secret interdit)
      const resBoth = createMockRes();
      await handleSmsDeliveryStatus(
        {
          headers: { authorization: 'Bearer super-secret-webhook-token-2026' },
          query: { secret: 'super-secret-webhook-token-2026' },
          body: { providerMessageId: 'msg_123', status: 'delivered' }
        } as any,
        resBoth
      );
      expect(resBoth.statusCode).toBe(401);

      // 3. Secret uniquement dans Authorization -> 200
      const resHeaderOnly = createMockRes();
      await handleSmsDeliveryStatus(
        {
          headers: { authorization: 'Bearer super-secret-webhook-token-2026' },
          query: {},
          body: { providerMessageId: 'msg_123', status: 'delivered' }
        } as any,
        resHeaderOnly
      );
      expect(resHeaderOnly.statusCode).toBe(200);
      expect(resHeaderOnly.body?.success).toBe(true);
    });
  });

  // ==========================================================================
  // POINT 6 : Rate limiter transactionnel Firestore avec TTL
  // ==========================================================================
  describe('6. Rate limiter transactionnel Firestore avec TTL (invitations, SOS, topup)', () => {
    it('évalue la fenêtre et applique la limite de 5 demandes/heure sur /api/wallet/topup-request avec TTL expiresAt', async () => {
      const nowMs = 1_700_000_000_000;
      const d1 = evaluateFirestoreRateLimitWindow(undefined, 5, 3600_000, nowMs);
      expect(d1).toMatchObject({ allowed: true, nextCount: 1, resetAtMs: nowMs + 3600_000 });

      const dBlocked = evaluateFirestoreRateLimitWindow({ count: 5, resetAtMs: nowMs + 10_000 }, 5, 3600_000, nowMs);
      expect(dBlocked.allowed).toBe(false);

      const dReset = evaluateFirestoreRateLimitWindow({ count: 5, resetAtMs: nowMs - 1 }, 5, 3600_000, nowMs);
      expect(dReset).toMatchObject({ allowed: true, nextCount: 1, resetAtMs: nowMs + 3600_000 });

      const mockDb = createInMemoryFirestore({});
      __setMockAdminDbForTests(mockDb);

      for (let i = 1; i <= 5; i++) {
        const resI = createMockRes();
        await handleWalletTopupRequest(
          {
            headers: { authorization: 'Bearer test' },
            body: {
              amountXof: 5000,
              paymentMethod: 'WAVE',
              senderPhone: '+2250708091011',
              accountName: 'Kouassi Marc',
              operatorReference: `REF_TOPUP_${i}`,
              transferTimestamp: new Date().toISOString(),
              proofMediaUrl: `wallet/proofs/user_citoyen_1/recu_${i}.png`
            }
          } as any,
          resI
        );
        expect(resI.statusCode).toBe(200);
        // Valide la demande pour ne pas bloquer sur la règle métier de 3 demandes PENDING max simultanées
        for (const docData of Object.values(mockDb.store['creditTopups'] || {})) {
          docData.status = 'VALIDATED';
        }
      }

      // Vérifie que le document rateLimits/wallet_topup_user_citoyen_1 possède bien expiresAt (Timestamp TTL)
      const rlDoc = mockDb.store['rateLimits']?.['wallet_topup_user_citoyen_1'];
      expect(rlDoc).toBeDefined();
      expect(rlDoc.count).toBe(5);
      expect(typeof rlDoc.expiresAt?.toMillis).toBe('function');

      // La 6e demande de recharge dans l'heure est bloquée (429)
      const res6 = createMockRes();
      await handleWalletTopupRequest(
        {
          headers: { authorization: 'Bearer test' },
          body: {
            amountXof: 5000,
            paymentMethod: 'WAVE',
            senderPhone: '+2250708091011',
            accountName: 'Kouassi Marc',
            operatorReference: 'REF_TOPUP_6',
            transferTimestamp: new Date().toISOString(),
            proofMediaUrl: 'wallet/proofs/user_citoyen_1/recu_6.png'
          }
        } as any,
        res6
      );
      expect(res6.statusCode).toBe(429);
    });
  });

  // ==========================================================================
  // POINT 7 : Cercle de confiance amélioré (Cloud sync, migration unique, lien 0 SMS, retrait à tout moment, in-app SOS, hors ligne)
  // ==========================================================================
  describe('7. Cercle de confiance : sauvegarde/restauration cloud, migration unique, lien /c/{jeton} (0 SMS), retrait et hors-ligne', () => {
    beforeEach(() => {
      localStorage.clear();
      vi.restoreAllMocks();
      vi.spyOn(UserRepository, 'get').mockReturnValue({
        id: 'user_citoyen_1',
        name: 'Kouassi Marc',
        email: 'citoyen1@afrisos.online',
        role: 'CITIZEN',
        level: 1
      } as any);
    });

    it('synchronise et restaure le cercle depuis le cloud (chiffré/masqué en base) et effectue une migration unique depuis localStorage', async () => {
      const mockDb = createInMemoryFirestore({
        users: {
          user_citoyen_1: { name: 'Kouassi Marc' }
        }
      });
      __setMockAdminDbForTests(mockDb);

      // Contacts pré-existants dans localStorage avant la migration
      localStorage.setItem(
        'afrisos_emergency_contacts_v1_user_citoyen_1',
        JSON.stringify([
          { id: 'local_1', name: 'Maman', relation: 'Parent', phone: '+2250701020304', whatsappEnabled: true },
          { id: 'local_2', name: 'Sœur', relation: 'Frère/Sœur', phone: '+2250501020304', whatsappEnabled: false }
        ])
      );
      expect(EmergencyContactRepository.isMigrated()).toBe(false);

      // Stub fetch vers handleContactsSync
      const fetchMock = vi.fn(async (_url: string, init?: any) => {
        const body = init?.body ? JSON.parse(init.body) : {};
        const req: any = { headers: { authorization: 'Bearer test' }, body };
        const res = createMockRes();
        await handleContactsSync(req, res);
        return {
          ok: res.statusCode === 200,
          status: res.statusCode,
          json: async () => res.body
        };
      });
      vi.stubGlobal('fetch', fetchMock);

      // 1re synchronisation : migre les 2 contacts locaux vers users/{uid}/trustedContacts
      const merged = await EmergencyContactRepository.syncWithServer('test_token');
      expect(merged).toHaveLength(2);
      expect(EmergencyContactRepository.isMigrated()).toBe(true);

      // Vérifie que dans Firestore les numéros sont chiffrés/masqués (jamais en clair)
      const cloudDocs = Object.values(mockDb.store['users/user_citoyen_1/trustedContacts'] || {});
      expect(cloudDocs).toHaveLength(2);
      for (const docData of cloudDocs) {
        expect(docData.phone).toBeUndefined();
        expect(docData.phoneEncrypted).toBeDefined();
        expect(docData.phoneMasked).toContain('*');
        expect(docData.status).toBe('PENDING');
      }

      // Simule un nouvel appareil / cache local vidé : localStorage est effacé
      localStorage.clear();
      expect(EmergencyContactRepository.getAll()).toHaveLength(0);

      // Au chargement sur le nouvel appareil, syncWithServer restaure le cercle depuis le cloud
      const restored = await EmergencyContactRepository.syncWithServer('test_token');
      expect(restored).toHaveLength(2);
      expect(restored.map((c) => c.name).sort()).toEqual(['Maman', 'Sœur']);
      expect(restored.find((c) => c.name === 'Maman')?.phone).toBe('+2250701020304');
    });

    it('génère un lien 48h /c/{jeton} en mode link avec 0 SMS serveur, permet J’accepte, Je refuse, et le retrait à tout moment', async () => {
      const mockDb = createInMemoryFirestore({
        publicConfig: {
          system: {
            smsServerEnabled: false, // Même avec SMS serveur désactivé, le mode lien (0 SMS) fonctionne !
            smsMonthlyLimit: 100,
            smsMonthlyCount: 7,
            smsInviteMonthlyCount: 2
          }
        },
        users: {
          user_citoyen_1: { name: 'Kouassi Marc' }
        }
      });
      __setMockAdminDbForTests(mockDb);

      // 1. Génération du lien 48h (mode: 'link', sendSms: false -> 0 SMS serveur)
      const reqInvite: any = {
        headers: { authorization: 'Bearer test' },
        body: {
          phone: '+2250711223344',
          name: 'Oncle Yao',
          relation: 'Parent',
          mode: 'link',
          sendSms: false
        }
      };
      const resInvite = createMockRes();
      await handleContactInvite(reqInvite, resInvite);

      expect(resInvite.statusCode).toBe(200);
      expect(resInvite.body?.success).toBe(true);
      expect(resInvite.body?.smsSent).toBe(false);
      expect(resInvite.body?.invitePath).toMatch(/^\/c\/[a-f0-9]{48}$/);
      // Aucun SMS serveur consommé !
      expect(mockDb.store['publicConfig'].system.smsMonthlyCount).toBe(7);
      expect(mockDb.store['publicConfig'].system.smsInviteMonthlyCount).toBe(2);

      const rawToken = resInvite.body.token;
      const contactId = resInvite.body.contactId;

      // 2. Lecture publique des informations de l'invitation (/c/{jeton} -> action=info)
      const resInfo = createMockRes();
      await handleContactConfirm(
        {
          path: '/api/contacts/confirm',
          headers: { 'x-forwarded-for': '198.51.100.10' },
          query: { token: rawToken, action: 'info' },
          body: {}
        } as any,
        resInfo
      );
      expect(resInfo.statusCode).toBe(200);
      expect(resInfo.body?.inviterName).toBe('Kouassi Marc');
      expect(resInfo.body?.contactName).toBe('Oncle Yao');
      expect(resInfo.body?.status).toBe('PENDING');

      // 3. Le contact clique sur « J'accepte » -> passe à VERIFIED
      const resAccept = createMockRes();
      await handleContactConfirm(
        {
          path: '/api/contacts/confirm',
          headers: { 'x-forwarded-for': '198.51.100.10' },
          query: {},
          body: { token: rawToken, action: 'accept' }
        } as any,
        resAccept
      );
      expect(resAccept.statusCode).toBe(200);
      expect(resAccept.body?.status).toBe('VERIFIED');
      expect(mockDb.store['users/user_citoyen_1/trustedContacts'][contactId].status).toBe('VERIFIED');

      // 4. Plus tard, le contact décide de se retirer à tout moment (« Me retirer » -> action='withdraw')
      const resWithdraw = createMockRes();
      await handleContactConfirm(
        {
          path: '/api/contacts/confirm',
          headers: { 'x-forwarded-for': '198.51.100.10' },
          query: {},
          body: { token: rawToken, action: 'withdraw' }
        } as any,
        resWithdraw
      );
      expect(resWithdraw.statusCode).toBe(200);
      expect(resWithdraw.body?.status).toBe('OPTED_OUT');
      expect(resWithdraw.body?.withdrawn).toBe(true);
      expect(mockDb.store['users/user_citoyen_1/trustedContacts'][contactId].status).toBe('OPTED_OUT');

      // 5. Rejeu idempotent du retrait -> 200 idempotent
      const resWithdrawReplay = createMockRes();
      await handleContactConfirm(
        {
          path: '/api/contacts/confirm',
          headers: { 'x-forwarded-for': '198.51.100.10' },
          query: {},
          body: { token: rawToken, action: 'withdraw' }
        } as any,
        resWithdrawReplay
      );
      expect(resWithdrawReplay.statusCode).toBe(200);
      expect(resWithdrawReplay.body?.idempotent).toBe(true);
      expect(resWithdrawReplay.body?.status).toBe('OPTED_OUT');
    });

    it('envoie une notification in-app aux contacts VERIFIED qui possèdent un compte AfriSOS lors d’un SOS', async () => {
      const verifiedPhone = '+2250799887766';
      const verifiedHash = hashPhoneNumberForContact(verifiedPhone);

      const mockDb = createInMemoryFirestore({
        publicConfig: {
          system: {
            smsServerEnabled: true,
            smsMonthlyLimit: 100,
            smsMonthlyCount: 0
          }
        },
        users: {
          user_citoyen_1: { name: 'Kouassi Marc' },
          user_proche_afrisos: {
            id: 'user_proche_afrisos',
            name: 'Awa Koné',
            phone: verifiedPhone,
            phoneHash: verifiedHash
          }
        },
        sosAlerts: {
          sos_inapp_1: {
            id: 'sos_inapp_1',
            userId: 'user_citoyen_1',
            userName: 'Kouassi Marc',
            city: 'Abidjan',
            location: { lat: 5.35, lng: -4.01 }
          }
        },
        'users/user_citoyen_1/trustedContacts': {
          c_verif_account: {
            id: 'c_verif_account',
            status: 'VERIFIED',
            phoneHash: verifiedHash,
            phoneEncrypted: encryptSecretText(verifiedPhone),
            phoneMasked: '+22507******66'
          },
          c_pending_account: {
            id: 'c_pending_account',
            status: 'PENDING',
            phoneEncrypted: encryptSecretText('+2250700112233'),
            phoneMasked: '+22507******33'
          }
        }
      });
      __setMockAdminDbForTests(mockDb);

      const resSos = createMockRes();
      await handleSosNotifyContacts(
        {
          headers: { authorization: 'Bearer test' },
          body: { sosId: 'sos_inapp_1' }
        } as any,
        resSos
      );

      expect(resSos.statusCode).toBe(200);
      expect(resSos.body?.inAppNotifiedCount).toBe(1);
      expect(resSos.body?.inAppNotifiedUserIds).toEqual(['user_proche_afrisos']);

      const inAppNotifs = Object.values(mockDb.store['users/user_proche_afrisos/notifications'] || {});
      expect(inAppNotifs).toHaveLength(1);
      expect(inAppNotifs[0].type).toBe('sos_trusted_contact');
      expect(inAppNotifs[0].title).toContain('Kouassi Marc');
    });

    it('mode hors-ligne : conserve les ajouts/suppressions en file d’attente locale et synchronise au retour du réseau', async () => {
      const mockDb = createInMemoryFirestore({
        users: {
          user_citoyen_1: { name: 'Kouassi Marc' }
        }
      });
      __setMockAdminDbForTests(mockDb);

      const onLineSpy = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);

      // Ajout hors ligne
      const afterAdd = EmergencyContactRepository.add({
        name: 'Frère Koffi',
        relation: 'Frère/Sœur',
        phone: '+2250744556677',
        whatsappEnabled: true
      });
      expect(afterAdd).toHaveLength(1);
      expect(afterAdd[0].status).toBe('PENDING');

      // La file d'attente contient l'ajout en attente de réseau
      expect(EmergencyContactRepository.getSyncQueue().upserts).toHaveLength(1);

      // Retour du réseau
      onLineSpy.mockReturnValue(true);
      const fetchMock = vi.fn(async (_url: string, init?: any) => {
        const body = init?.body ? JSON.parse(init.body) : {};
        const req: any = { headers: { authorization: 'Bearer test' }, body };
        const res = createMockRes();
        await handleContactsSync(req, res);
        return {
          ok: res.statusCode === 200,
          status: res.statusCode,
          json: async () => res.body
        };
      });
      vi.stubGlobal('fetch', fetchMock);

      const synced = await EmergencyContactRepository.syncWithServer('test_token');
      expect(synced).toHaveLength(1);
      expect(synced[0].name).toBe('Frère Koffi');
      // File d'attente vidée après synchronisation réussie
      expect(EmergencyContactRepository.getSyncQueue().upserts).toHaveLength(0);
    });
  });

  // ==========================================================================
  // POINT 8 : Moyen de paiement PI-SPI (tous réseaux)
  // ==========================================================================
  describe('8. Moyen de paiement PI-SPI (tous réseaux) : serveur, unicité de référence et visibilité WalletView', () => {
    beforeEach(() => {
      resetPaymentMethodsForTests();
    });

    it('accepte le réseau PI_SPI sur /api/wallet/topup-request et refuse une référence en double sur PI_SPI', async () => {
      const mockDb = createInMemoryFirestore({});
      __setMockAdminDbForTests(mockDb);

      const nowIso = new Date().toISOString();

      // 1. Première demande PI_SPI valide -> 200
      const res1 = createMockRes();
      await handleWalletTopupRequest(
        {
          headers: { authorization: 'Bearer test' },
          body: {
            amountXof: 5000,
            paymentMethod: 'PI_SPI',
            senderPhone: '+2250708091011',
            accountName: 'Kouassi Marc',
            operatorReference: 'PISPI-2026-0001',
            transferTimestamp: nowIso,
            proofMediaUrl: 'wallet/proofs/user_citoyen_1/recu_pispi_1.png'
          }
        } as any,
        res1
      );

      expect(res1.statusCode).toBe(200);
      expect(res1.body?.success).toBe(true);
      expect(res1.body?.topupId).toMatch(/^top_/);

      const storedDoc = mockDb.store['creditTopups']?.[res1.body.topupId];
      expect(storedDoc).toBeDefined();
      expect(storedDoc.method).toBe('PI_SPI');
      expect(storedDoc.operatorReference).toBe('PISPI-2026-0001');

      // 2. Même référence sur PI_SPI (même avec espaces/casse différents) -> 400 refusée
      const resDuplicate = createMockRes();
      await handleWalletTopupRequest(
        {
          headers: { authorization: 'Bearer test' },
          body: {
            amountXof: 5000,
            paymentMethod: 'PI_SPI',
            senderPhone: '+2250708091011',
            accountName: 'Kouassi Marc',
            operatorReference: '  pispi-2026-0001  ',
            transferTimestamp: nowIso,
            proofMediaUrl: 'wallet/proofs/user_citoyen_1/recu_pispi_2.png'
          }
        } as any,
        resDuplicate
      );

      expect(resDuplicate.statusCode).toBe(400);
      expect(resDuplicate.body?.error).toContain('Cette référence de transaction a déjà été utilisée pour ce réseau');
    });

    it('est inactif par défaut (alias vide) et masque PI-SPI dans WalletView tant que l’alias est vide ou l’interrupteur inactif', async () => {
      // Par défaut : alias vide, statut INACTIVE
      const initialCfg = getPaymentMethodsConfig().pi_spi;
      expect(initialCfg.phoneNumber).toBe('');
      expect(initialCfg.status).toBe('INACTIVE');

      // Même si on tente d'activer PI-SPI avec un alias vide, il reste INACTIVE
      await act(async () => {
        await savePaymentMethodConfig('pi_spi', { phoneNumber: '   ', status: 'ACTIVE' });
      });
      expect(getPaymentMethodsConfig().pi_spi.status).toBe('INACTIVE');

      render(
        <WalletView
          userId="user_citoyen_1"
          userName="Kouassi Marc"
          onOpenPlans={() => {}}
        />
      );

      // Ouvre l'onglet Recharger
      const rechargeBtns = screen.getAllByRole('button', { name: /Recharger/i });
      fireEvent.click(rechargeBtns[0]);

      // Wave est visible, mais PI-SPI (tous réseaux) est masqué car l'alias est vide
      expect(screen.getByRole('button', { name: /Wave/i })).toBeTruthy();
      expect(screen.queryByRole('button', { name: /PI-SPI/i })).toBeNull();

      // Si l'alias est renseigné mais l'interrupteur est INACTIVE, PI-SPI reste masqué
      await act(async () => {
        await savePaymentMethodConfig('pi_spi', { phoneNumber: '@afrisos.bceao', status: 'INACTIVE' });
      });
      expect(screen.queryByRole('button', { name: /PI-SPI/i })).toBeNull();
    });

    it('affiche PI-SPI (tous réseaux), la consigne exacte, l’alias et le bouton Copier lorsque l’alias est configuré et l’interrupteur actif', async () => {
      await act(async () => {
        await savePaymentMethodConfig('pi_spi', {
          phoneNumber: 'AFRISOS@PISPI',
          alias: 'AFRISOS@PISPI',
          status: 'ACTIVE'
        });
      });

      render(
        <WalletView
          userId="user_citoyen_1"
          userName="Kouassi Marc"
          onOpenPlans={() => {}}
        />
      );

      // Ouvre l'onglet Recharger
      const rechargeBtns = screen.getAllByRole('button', { name: /Recharger/i });
      fireEvent.click(rechargeBtns[0]);

      // Le bouton PI-SPI (tous réseaux) est maintenant visible
      const piSpiBtn = screen.getByRole('button', { name: /PI-SPI \(tous réseaux\)/i });
      expect(piSpiBtn).toBeTruthy();

      // Sélectionne PI-SPI
      fireEvent.click(piSpiBtn);

      // Vérifie la consigne exacte, l'alias et le bouton Copier
      expect(
        screen.getByText(
          /Dans votre appli \(Wave, Orange Money, MTN ou Moov\), choisissez PI-SPI \/ payer avec un alias, saisissez l'alias ci-dessous, le montant exact, puis copiez la référence de la transaction/i
        )
      ).toBeTruthy();
      expect(screen.getByText('AFRISOS@PISPI')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Copier' })).toBeTruthy();
    });
  });
});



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

      // 1. Acceptation en POST -> VERIFIED
      const reqAccept: any = {
        method: 'POST',
        ip: '192.0.2.10',
        headers: {},
        query: {},
        body: { token: rawTokenAccept, action: 'accept' }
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

      // 3. Refus en POST -> OPTED_OUT
      const reqRefuse: any = {
        method: 'POST',
        ip: '192.0.2.11',
        headers: {},
        query: {},
        body: { token: rawTokenRefuse, action: 'refuse' }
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

      // 2. Lecture publique des informations de l'invitation (/c/{jeton} -> GET action=info)
      const resInfo = createMockRes();
      await handleContactConfirm(
        {
          method: 'GET',
          path: '/api/contacts/confirm',
          ip: '198.51.100.10',
          headers: {},
          query: { token: rawToken, action: 'info' },
          body: {}
        } as any,
        resInfo
      );
      expect(resInfo.statusCode).toBe(200);
      expect(resInfo.body?.inviterName).toBe('Kouassi Marc');
      expect(resInfo.body?.contactName).toBe('Oncle Yao');
      expect(resInfo.body?.status).toBe('PENDING');

      // 3. Le contact clique sur « J'accepte » (POST) -> passe à VERIFIED
      const resAccept = createMockRes();
      await handleContactConfirm(
        {
          method: 'POST',
          path: '/api/contacts/confirm',
          ip: '198.51.100.10',
          headers: {},
          query: {},
          body: { token: rawToken, action: 'accept' }
        } as any,
        resAccept
      );
      expect(resAccept.statusCode).toBe(200);
      expect(resAccept.body?.status).toBe('VERIFIED');
      expect(mockDb.store['users/user_citoyen_1/trustedContacts'][contactId].status).toBe('VERIFIED');

      // 4. Plus tard, le contact décide de se retirer à tout moment (« Me retirer » -> POST action='withdraw')
      const resWithdraw = createMockRes();
      await handleContactConfirm(
        {
          method: 'POST',
          path: '/api/contacts/confirm',
          ip: '198.51.100.10',
          headers: {},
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
          method: 'POST',
          path: '/api/contacts/confirm',
          ip: '198.51.100.10',
          headers: {},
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
            phoneHash: verifiedHash,
            phoneVerified: true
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

    it('DÉFAUT 3 : GET est refusé (405) pour accept/refuse/sans action (aucune mutation) et accepté (200) pour info ; POST sans action ou action inconnue -> 400', async () => {
      const rawToken = 'c'.repeat(48);
      const tokenHash = hashInviteToken(rawToken);
      const nowMs = Date.now();

      const mockDb = createInMemoryFirestore({
        users: {
          user_citoyen_1: { name: 'Kouassi Marc' }
        },
        'users/user_citoyen_1/trustedContacts': {
          cnt_d3: {
            id: 'cnt_d3',
            uid: 'user_citoyen_1',
            name: 'Tante Awa',
            phoneHash: 'h_d3',
            phoneEncrypted: encryptSecretText('+2250700000099'),
            phoneMasked: '+22507******99',
            status: 'PENDING',
            verifiedAt: null
          }
        },
        trustedContactInvites: {
          [tokenHash]: {
            tokenHash,
            uid: 'user_citoyen_1',
            contactId: 'cnt_d3',
            phoneHash: 'h_d3',
            status: 'PENDING',
            expiresAtMs: nowMs + 3600_000,
            usedAt: null
          }
        }
      });
      __setMockAdminDbForTests(mockDb);

      // 1. GET sans action -> 405 (ne doit PAS accepter par défaut)
      const resGetNoAction = createMockRes();
      await handleContactConfirm(
        {
          method: 'GET',
          path: '/api/contacts/confirm',
          ip: '198.51.100.20',
          headers: {},
          query: { token: rawToken },
          body: {}
        } as any,
        resGetNoAction
      );
      expect(resGetNoAction.statusCode).toBe(405);
      expect(mockDb.store['users/user_citoyen_1/trustedContacts'].cnt_d3.status).toBe('PENDING');

      // 2. GET avec action=accept ou action=refuse -> 405
      for (const forbiddenGetAction of ['accept', 'refuse', 'opt_out', 'withdraw']) {
        const resGetMut = createMockRes();
        await handleContactConfirm(
          {
            method: 'GET',
            path: '/api/contacts/confirm',
            ip: '198.51.100.20',
            headers: {},
            query: { token: rawToken, action: forbiddenGetAction },
            body: {}
          } as any,
          resGetMut
        );
        expect(resGetMut.statusCode).toBe(405);
        expect(mockDb.store['users/user_citoyen_1/trustedContacts'].cnt_d3.status).toBe('PENDING');
      }

      // 3. GET avec action=info -> 200 (lecture seule)
      const resGetInfo = createMockRes();
      await handleContactConfirm(
        {
          method: 'GET',
          path: '/api/contacts/confirm',
          ip: '198.51.100.20',
          headers: {},
          query: { token: rawToken, action: 'info' },
          body: {}
        } as any,
        resGetInfo
      );
      expect(resGetInfo.statusCode).toBe(200);
      expect(resGetInfo.body?.status).toBe('PENDING');
      expect(mockDb.store['trustedContactInvites'][tokenHash].usedAt).toBeNull();

      // 4. POST sans action -> 400
      const resPostNoAction = createMockRes();
      await handleContactConfirm(
        {
          method: 'POST',
          path: '/api/contacts/confirm',
          ip: '198.51.100.20',
          headers: {},
          query: {},
          body: { token: rawToken }
        } as any,
        resPostNoAction
      );
      expect(resPostNoAction.statusCode).toBe(400);
      expect(mockDb.store['users/user_citoyen_1/trustedContacts'].cnt_d3.status).toBe('PENDING');

      // 5. POST avec action inconnue -> 400
      const resPostUnknown = createMockRes();
      await handleContactConfirm(
        {
          method: 'POST',
          path: '/api/contacts/confirm',
          ip: '198.51.100.20',
          headers: {},
          query: {},
          body: { token: rawToken, action: 'hack_something' }
        } as any,
        resPostUnknown
      );
      expect(resPostUnknown.statusCode).toBe(400);
      expect(mockDb.store['users/user_citoyen_1/trustedContacts'].cnt_d3.status).toBe('PENDING');
    });

    it('DÉFAUT 2 : un en-tête x-forwarded-for forgé ne contourne plus la limite anti-abus par IP (utilise req.ip)', async () => {
      const rawToken = 'd'.repeat(48);
      const tokenHash = hashInviteToken(rawToken);
      const nowMs = Date.now();

      const mockDb = createInMemoryFirestore({
        users: {
          user_citoyen_1: { name: 'Kouassi Marc' }
        },
        'users/user_citoyen_1/trustedContacts': {
          cnt_d2: {
            id: 'cnt_d2',
            uid: 'user_citoyen_1',
            status: 'PENDING'
          }
        },
        trustedContactInvites: {
          [tokenHash]: {
            tokenHash,
            uid: 'user_citoyen_1',
            contactId: 'cnt_d2',
            status: 'PENDING',
            expiresAtMs: nowMs + 3600_000,
            usedAt: null
          }
        }
      });
      __setMockAdminDbForTests(mockDb);

      // L'attaquant garde la même vraie IP (req.ip = 203.0.113.55) mais forge un x-forwarded-for différent à chaque requête
      for (let i = 1; i <= 20; i++) {
        const resI = createMockRes();
        await handleContactConfirm(
          {
            method: 'GET',
            path: '/api/contacts/confirm',
            ip: '203.0.113.55',
            headers: { 'x-forwarded-for': `10.0.${Math.floor(i / 255)}.${i}` },
            query: { token: rawToken, action: 'info' },
            body: {}
          } as any,
          resI
        );
        expect(resI.statusCode).toBe(200);
      }

      // La 21e tentative est bloquée en 429 malgré un x-forwarded-for inédit
      const res21 = createMockRes();
      await handleContactConfirm(
        {
          method: 'GET',
          path: '/api/contacts/confirm',
          ip: '203.0.113.55',
          headers: { 'x-forwarded-for': '199.99.99.99' },
          query: { token: rawToken, action: 'info' },
          body: {}
        } as any,
        res21
      );
      expect(res21.statusCode).toBe(429);
    });

    it('DÉFAUT 1 (a) : applique le plafond par destinataire (max 5 notifications / 24h et max 2 émetteurs distincts / 24h) sans bloquer le reste du SOS', async () => {
      const targetPhone = '+2250711112222';
      const targetHash = hashPhoneNumberForContact(targetPhone);
      const otherPhone = '+2250733334444';
      const otherHash = hashPhoneNumberForContact(otherPhone);

      const mockDb = createInMemoryFirestore({
        publicConfig: {
          system: {
            smsServerEnabled: true,
            smsMonthlyLimit: 500,
            smsMonthlyCount: 0
          }
        },
        securitySettings: {
          main: {
            freeDailySosSmsLimit: 10
          }
        },
        users: {
          sender_1: { name: 'Émetteur 1' },
          sender_2: { name: 'Émetteur 2' },
          sender_3: { name: 'Émetteur 3' }
        },
        sosAlerts: {},
        'users/sender_1/trustedContacts': {
          c_shared: {
            id: 'c_shared',
            status: 'VERIFIED',
            phoneHash: targetHash,
            phoneEncrypted: encryptSecretText(targetPhone),
            phoneMasked: '+22507******22'
          }
        },
        'users/sender_2/trustedContacts': {
          c_shared: {
            id: 'c_shared',
            status: 'VERIFIED',
            phoneHash: targetHash,
            phoneEncrypted: encryptSecretText(targetPhone),
            phoneMasked: '+22507******22'
          }
        },
        'users/sender_3/trustedContacts': {
          c_shared: {
            id: 'c_shared',
            status: 'VERIFIED',
            phoneHash: targetHash,
            phoneEncrypted: encryptSecretText(targetPhone),
            phoneMasked: '+22507******22'
          },
          c_other: {
            id: 'c_other',
            status: 'VERIFIED',
            phoneHash: otherHash,
            phoneEncrypted: encryptSecretText(otherPhone),
            phoneMasked: '+22507******44'
          }
        }
      });
      __setMockAdminDbForTests(mockDb);

      // 1. sender_1 déclenche 1 SOS -> destinataire notifié (1/5, émetteurs = [sender_1])
      mockDb.store['sosAlerts']['sos_s1_1'] = { id: 'sos_s1_1', userId: 'sender_1', userName: 'Émetteur 1', city: 'Abidjan' };
      const resS1 = createMockRes();
      await handleSosNotifyContacts(
        { _testAuthUser: { uid: 'sender_1' }, body: { sosId: 'sos_s1_1' } } as any,
        resS1
      );
      expect(resS1.statusCode).toBe(200);
      expect(resS1.body?.sentCount).toBe(1);

      // 2. sender_2 déclenche 1 SOS -> destinataire notifié (2/5, émetteurs = [sender_1, sender_2])
      mockDb.store['sosAlerts']['sos_s2_1'] = { id: 'sos_s2_1', userId: 'sender_2', userName: 'Émetteur 2', city: 'Abidjan' };
      const resS2 = createMockRes();
      await handleSosNotifyContacts(
        { _testAuthUser: { uid: 'sender_2' }, body: { sosId: 'sos_s2_1' } } as any,
        resS2
      );
      expect(resS2.statusCode).toBe(200);
      expect(resS2.body?.sentCount).toBe(1);

      // 3. sender_3 (3e émetteur distinct sur 24h) déclenche un SOS ayant c_shared ET c_other :
      //    c_shared est ignoré (max 2 émetteurs distincts), mais le SOS continue et c_other est bien notifié !
      mockDb.store['sosAlerts']['sos_s3_1'] = { id: 'sos_s3_1', userId: 'sender_3', userName: 'Émetteur 3', city: 'Abidjan' };
      const resS3 = createMockRes();
      await handleSosNotifyContacts(
        { _testAuthUser: { uid: 'sender_3' }, body: { sosId: 'sos_s3_1' } } as any,
        resS3
      );
      expect(resS3.statusCode).toBe(200);
      expect(resS3.body?.sentCount).toBe(1);
      expect(resS3.body?.results).toHaveLength(1);
      expect(resS3.body?.results[0].contactId).toBe('c_other');

      // 4. sender_1 envoie encore 3 SOS (total = 5 notifications pour targetHash sur 24h) -> tous passent
      for (let k = 2; k <= 4; k++) {
        const sosId = `sos_s1_${k}`;
        mockDb.store['sosAlerts'][sosId] = { id: sosId, userId: 'sender_1', userName: 'Émetteur 1', city: 'Abidjan' };
        const resK = createMockRes();
        await handleSosNotifyContacts(
          { _testAuthUser: { uid: 'sender_1' }, body: { sosId } } as any,
          resK
        );
        expect(resK.statusCode).toBe(200);
        expect(resK.body?.sentCount).toBe(1);
      }

      // 5. 6e notification vers targetHash en 24h (par sender_1) -> targetHash ignoré (plafond 5/24h atteint), la requête SOS réussit (200)
      mockDb.store['sosAlerts']['sos_s1_6'] = { id: 'sos_s1_6', userId: 'sender_1', userName: 'Émetteur 1', city: 'Abidjan' };
      const res6 = createMockRes();
      await handleSosNotifyContacts(
        { _testAuthUser: { uid: 'sender_1' }, body: { sosId: 'sos_s1_6' } } as any,
        res6
      );
      expect(res6.statusCode).toBe(200);
      expect(res6.body?.sentCount).toBe(0);
      expect(res6.body?.results).toHaveLength(0);
    });

    it('DÉFAUT 1 (b) : interdit au propriétaire d’accepter son propre lien (403), exige le compte lié si le numéro appartient à un compte AfriSOS vérifié (403), mais autorise toujours refus et retrait sans compte', async () => {
      const verifiedPhone = '+2250755556666';
      const verifiedHash = hashPhoneNumberForContact(verifiedPhone);
      const tokenNoAccount = 'e'.repeat(48);
      const hashNoAccount = hashInviteToken(tokenNoAccount);
      const tokenWithAccount = 'f'.repeat(48);
      const hashWithAccount = hashInviteToken(tokenWithAccount);
      const nowMs = Date.now();

      const mockDb = createInMemoryFirestore({
        users: {
          user_citoyen_1: { name: 'Kouassi Marc' },
          user_verified_contact: {
            id: 'user_verified_contact',
            name: 'Konan Serge',
            phone: verifiedPhone,
            phoneHash: verifiedHash,
            phoneVerified: true
          }
        },
        'users/user_citoyen_1/trustedContacts': {
          cnt_no_account: {
            id: 'cnt_no_account',
            uid: 'user_citoyen_1',
            phoneHash: 'hash_sans_compte',
            phoneEncrypted: encryptSecretText('+2250788889999'),
            phoneMasked: '+22507******99',
            status: 'PENDING'
          },
          cnt_with_account: {
            id: 'cnt_with_account',
            uid: 'user_citoyen_1',
            phoneHash: verifiedHash,
            phoneEncrypted: encryptSecretText(verifiedPhone),
            phoneMasked: '+22507******66',
            status: 'PENDING'
          }
        },
        trustedContactInvites: {
          [hashNoAccount]: {
            tokenHash: hashNoAccount,
            uid: 'user_citoyen_1',
            contactId: 'cnt_no_account',
            phoneHash: 'hash_sans_compte',
            status: 'PENDING',
            expiresAtMs: nowMs + 3600_000,
            usedAt: null
          },
          [hashWithAccount]: {
            tokenHash: hashWithAccount,
            uid: 'user_citoyen_1',
            contactId: 'cnt_with_account',
            phoneHash: verifiedHash,
            status: 'PENDING',
            expiresAtMs: nowMs + 3600_000,
            usedAt: null
          }
        }
      });
      __setMockAdminDbForTests(mockDb);

      // 1. Le propriétaire (user_citoyen_1) tente d'accepter lui-même son propre lien -> 403
      const resOwnerSelfAccept = createMockRes();
      await handleContactConfirm(
        {
          method: 'POST',
          path: '/api/contacts/confirm',
          ip: '198.51.100.30',
          headers: { authorization: 'Bearer owner_token' },
          _testAuthUser: { uid: 'user_citoyen_1' },
          query: {},
          body: { token: tokenNoAccount, action: 'accept' }
        } as any,
        resOwnerSelfAccept
      );
      expect(resOwnerSelfAccept.statusCode).toBe(403);
      expect(mockDb.store['users/user_citoyen_1/trustedContacts'].cnt_no_account.status).toBe('PENDING');

      // 2. Pour un contact ayant un compte AfriSOS vérifié, tentative d'acceptation sans être connecté -> 403
      const resUnauthAccountAccept = createMockRes();
      await handleContactConfirm(
        {
          method: 'POST',
          path: '/api/contacts/confirm',
          ip: '198.51.100.31',
          headers: {},
          query: {},
          body: { token: tokenWithAccount, action: 'accept' }
        } as any,
        resUnauthAccountAccept
      );
      expect(resUnauthAccountAccept.statusCode).toBe(403);
      expect(resUnauthAccountAccept.body?.error).toBe('Connecte-toi avec le compte lié à ce numéro pour confirmer');
      expect(mockDb.store['users/user_citoyen_1/trustedContacts'].cnt_with_account.status).toBe('PENDING');

      // 3. Tentative d'acceptation avec un mauvais compte AfriSOS -> 403
      const resWrongAccountAccept = createMockRes();
      await handleContactConfirm(
        {
          method: 'POST',
          path: '/api/contacts/confirm',
          ip: '198.51.100.31',
          headers: { authorization: 'Bearer wrong_token' },
          _testAuthUser: { uid: 'other_random_user' },
          query: {},
          body: { token: tokenWithAccount, action: 'accept' }
        } as any,
        resWrongAccountAccept
      );
      expect(resWrongAccountAccept.statusCode).toBe(403);
      expect(resWrongAccountAccept.body?.error).toBe('Connecte-toi avec le compte lié à ce numéro pour confirmer');

      // 4. Acceptation avec le bon compte AfriSOS (user_verified_contact) -> 200 VERIFIED
      const resValidAccountAccept = createMockRes();
      await handleContactConfirm(
        {
          method: 'POST',
          path: '/api/contacts/confirm',
          ip: '198.51.100.31',
          headers: { authorization: 'Bearer valid_contact_token' },
          _testAuthUser: { uid: 'user_verified_contact' },
          query: {},
          body: { token: tokenWithAccount, action: 'accept' }
        } as any,
        resValidAccountAccept
      );
      expect(resValidAccountAccept.statusCode).toBe(200);
      expect(resValidAccountAccept.body?.status).toBe('VERIFIED');
      expect(mockDb.store['users/user_citoyen_1/trustedContacts'].cnt_with_account.status).toBe('VERIFIED');

      // 5. Retrait (withdraw) par tout porteur du lien SANS être connecté -> 200 OPTED_OUT
      const resWithdrawNoAuth = createMockRes();
      await handleContactConfirm(
        {
          method: 'POST',
          path: '/api/contacts/confirm',
          ip: '198.51.100.31',
          headers: {},
          query: {},
          body: { token: tokenWithAccount, action: 'withdraw' }
        } as any,
        resWithdrawNoAuth
      );
      expect(resWithdrawNoAuth.statusCode).toBe(200);
      expect(resWithdrawNoAuth.body?.status).toBe('OPTED_OUT');
      expect(mockDb.store['users/user_citoyen_1/trustedContacts'].cnt_with_account.status).toBe('OPTED_OUT');

      // 6. Refus (refuse) sans compte -> toujours possible (200 OPTED_OUT)
      const resRefuseNoAuth = createMockRes();
      await handleContactConfirm(
        {
          method: 'POST',
          path: '/api/contacts/confirm',
          ip: '198.51.100.32',
          headers: {},
          query: {},
          body: { token: tokenNoAccount, action: 'refuse' }
        } as any,
        resRefuseNoAuth
      );
      expect(resRefuseNoAuth.statusCode).toBe(200);
      expect(resRefuseNoAuth.body?.status).toBe('OPTED_OUT');
      expect(mockDb.store['users/user_citoyen_1/trustedContacts'].cnt_no_account.status).toBe('OPTED_OUT');
    });

    it('Anti-usurpation phoneHash/phone : refuse les profils avec phoneHash/phone falsifié (sans phoneVerified === true ni phoneLinks ACTIVE), refuse les hashes ambigus, protège firestore.rules et maintient le SOS + notification Fondateur', async () => {
      // 1. Vérification statique de firestore.rules : phoneHash, phoneVerified, isPhoneVerified et linkedUserId sont interdits en create et update sur /users/{userId}
      const fs = await import('fs');
      const path = await import('path');
      const rulesContent = fs.readFileSync(path.join(process.cwd(), 'firestore.rules'), 'utf8');
      const usersMatchBlock = rulesContent.slice(
        rulesContent.indexOf('match /users/{userId}'),
        rulesContent.indexOf('match /tokenWallet/{docId}')
      );
      for (const field of ['phoneHash', 'phoneVerified', 'isPhoneVerified', 'linkedUserId']) {
        const occurrences = usersMatchBlock.split(`'${field}'`).length - 1;
        // Doit figurer à la fois dans allow create et dans allow update
        expect(occurrences).toBeGreaterThanOrEqual(2);
      }

      const victimPhone = '+2250766667777';
      const victimHash = hashPhoneNumberForContact(victimPhone);
      const ambiguousPhone = '+2250788880000';
      const ambiguousHash = hashPhoneNumberForContact(ambiguousPhone);

      const mockDb = createInMemoryFirestore({
        publicConfig: {
          system: {
            smsServerEnabled: true,
            smsMonthlyLimit: 200,
            smsMonthlyCount: 0
          }
        },
        users: {
          user_citoyen_1: { name: 'Kouassi Marc' },
          // Attaquant qui a écrit phone, phoneNumber, phoneHash et isPhoneVerified: true sur son profil (sans phoneVerified === true)
          attacker_forged_profile: {
            id: 'attacker_forged_profile',
            name: 'Attaquant',
            phone: victimPhone,
            phoneNumber: victimPhone,
            phoneHash: victimHash,
            isPhoneVerified: true
          },
          // Deux comptes qui partagent le même phoneHash (même avec phoneVerified: true) -> ambiguïté
          ambiguous_user_1: {
            id: 'ambiguous_user_1',
            name: 'Doublon 1',
            phoneHash: ambiguousHash,
            phoneVerified: true
          },
          ambiguous_user_2: {
            id: 'ambiguous_user_2',
            name: 'Doublon 2',
            phoneHash: ambiguousHash,
            phoneVerified: true
          }
        },
        sosAlerts: {
          sos_strict_1: {
            id: 'sos_strict_1',
            userId: 'user_citoyen_1',
            userName: 'Kouassi Marc',
            city: 'Cocody',
            location: { lat: 5.35, lng: -4.01 }
          }
        },
        'users/user_citoyen_1/trustedContacts': {
          c_victim: {
            id: 'c_victim',
            status: 'VERIFIED',
            phoneHash: victimHash,
            phoneEncrypted: encryptSecretText(victimPhone),
            phoneMasked: '+22507******77'
          },
          c_ambiguous: {
            id: 'c_ambiguous',
            status: 'VERIFIED',
            phoneHash: ambiguousHash,
            phoneEncrypted: encryptSecretText(ambiguousPhone),
            phoneMasked: '+22507******00'
          }
        }
      });
      __setMockAdminDbForTests(mockDb);

      // 2. Déclenchement du SOS :
      // - Ni attacker_forged_profile (pas de phoneVerified === true) ni ambiguous_user_1/2 (hash ambigu) ne reçoivent l'alerte in-app !
      // - Le SOS continue normalement (200 OK, SMS envoyés aux contacts, et notification Fondateur déclenchée / dédupliquée).
      const resSos = createMockRes();
      await handleSosNotifyContacts(
        {
          _testAuthUser: { uid: 'user_citoyen_1' },
          body: { sosId: 'sos_strict_1' }
        } as any,
        resSos
      );

      expect(resSos.statusCode).toBe(200);
      expect(resSos.body?.inAppNotifiedCount).toBe(0);
      expect(resSos.body?.inAppNotifiedUserIds).toEqual([]);
      expect(mockDb.store['users/attacker_forged_profile/notifications']).toBeUndefined();
      expect(mockDb.store['users/ambiguous_user_1/notifications']).toBeUndefined();
      expect(mockDb.store['users/ambiguous_user_2/notifications']).toBeUndefined();

      // Le SOS lui-même n'est jamais bloqué : les 2 contacts VERIFIED sont traités par le flux SOS et le Fondateur est notifié
      expect(resSos.body?.sentCount).toBe(2);
      expect(mockDb.store['sosAlerts'].sos_strict_1.founderNotifiedAt).toBeTruthy();
      expect(mockDb.store['sosAlerts'].sos_strict_1.serverContactsNotifiedAt).toBeTruthy();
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
      // Le pop-up propose le formulaire manuel en petit bouton
      fireEvent.click(await screen.findByTestId('recharge-manual-button'));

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
      // Le pop-up propose le formulaire manuel en petit bouton
      fireEvent.click(await screen.findByTestId('recharge-manual-button'));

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



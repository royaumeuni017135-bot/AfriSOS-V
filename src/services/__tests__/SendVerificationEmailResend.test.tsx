import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, act } from '@testing-library/react';

vi.mock('vite', () => ({
  createServer: vi.fn()
}));

const { mockSendEmailVerification, mockCreateUserWithEmailAndPassword } = vi.hoisted(() => ({
  mockSendEmailVerification: vi.fn().mockResolvedValue(undefined),
  mockCreateUserWithEmailAndPassword: vi.fn()
}));

vi.mock('firebase/auth', async (importOriginal) => {
  const actual = await importOriginal<any>();
  return {
    ...actual,
    getAuth: vi.fn(() => ({ currentUser: null, languageCode: 'fr' })),
    onAuthStateChanged: vi.fn(() => () => {}),
    onIdTokenChanged: vi.fn(() => () => {}),
    getRedirectResult: vi.fn().mockResolvedValue(null),
    sendEmailVerification: mockSendEmailVerification,
    createUserWithEmailAndPassword: mockCreateUserWithEmailAndPassword
  };
});

import {
  handleSendVerificationEmail,
  __setMockAdminDbForTests,
  __setMockAuthUserForTests
} from '../../../server';
import { auth } from '../../config/firebase';
import { AuthProvider, useAuth } from '../../context/AuthContext';

function createInMemoryFirestoreMock() {
  const store = new Map<string, Record<string, any>>();

  const getDocRef = (collectionName: string, docId: string) => {
    const key = `${collectionName}/${docId}`;
    return {
      id: docId,
      path: key,
      get: async () => ({
        exists: store.has(key),
        data: () => (store.has(key) ? { ...store.get(key)! } : undefined)
      }),
      set: async (data: Record<string, any>, options?: { merge?: boolean }) => {
        if (options?.merge && store.has(key)) {
          store.set(key, { ...store.get(key)!, ...data });
        } else {
          store.set(key, { ...data });
        }
      }
    };
  };

  return {
    store,
    collection: (collectionName: string) => ({
      doc: (docId: string) => getDocRef(collectionName, docId)
    }),
    runTransaction: async (updateFn: (tx: any) => Promise<any>) => {
      const tx = {
        get: async (ref: any) => ref.get(),
        set: (ref: any, data: Record<string, any>, options?: { merge?: boolean }) => {
          ref.set(data, options);
        },
        update: (ref: any, data: Record<string, any>) => {
          ref.set(data, { merge: true });
        }
      };
      return updateFn(tx);
    }
  };
}

function createMockRes() {
  let statusCode = 200;
  let jsonBody: any = null;
  const res: any = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: any) {
      jsonBody = payload;
      return res;
    },
    getStatus: () => statusCode,
    getBody: () => jsonBody
  };
  return res;
}

describe('POST /api/auth/send-verification-email (Resend & Admin SDK)', () => {
  const originalEnv = process.env;
  let mockDb: ReturnType<typeof createInMemoryFirestoreMock>;
  let fetchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv, VITEST: 'true' };
    mockDb = createInMemoryFirestoreMock();
    __setMockAdminDbForTests(mockDb);
    fetchSpy = vi.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
    __setMockAuthUserForTests(null);
    __setMockAdminDbForTests(null);
    process.env = originalEnv;
  });

  it('1. Pas de jeton -> 401', async () => {
    __setMockAuthUserForTests({
      uid: 'user_unverified_1',
      email: 'awa@afrisos.online',
      email_verified: false
    });

    const req: any = {
      headers: {},
      ip: '192.0.2.10',
      body: {}
    };
    const res = createMockRes();

    await handleSendVerificationEmail(req, res);

    expect(res.getStatus()).toBe(401);
    expect(res.getBody()?.success).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('2. Adresse déjà vérifiée -> 200 { success: true, alreadyVerified: true } et rien envoyé', async () => {
    const generateLinkMock = vi.fn();
    __setMockAuthUserForTests({
      uid: 'user_verified_1',
      email: 'deja.verifie@afrisos.online',
      email_verified: true,
      generateEmailVerificationLink: generateLinkMock
    });
    process.env.RESEND_API_KEY = 'test_simulated_key_only';

    const req: any = {
      headers: { authorization: 'Bearer valid_firebase_token' },
      ip: '192.0.2.11',
      body: { email: 'autre@afrisos.online' }
    };
    const res = createMockRes();

    await handleSendVerificationEmail(req, res);

    expect(res.getStatus()).toBe(200);
    expect(res.getBody()).toEqual({ success: true, alreadyVerified: true });
    expect(generateLinkMock).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('3. 6e demande dans l’heure -> 429 (et respect du délai de 60s + refus si Firestore indisponible)', async () => {
    process.env.RESEND_API_KEY = 'test_simulated_key_only';
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ id: 'email_123' }), { status: 200 }));

    __setMockAuthUserForTests({
      uid: 'user_rate_limit_1',
      email: 'citoyen.limite@afrisos.online',
      email_verified: false,
      generateEmailVerificationLink: vi.fn().mockResolvedValue(
        'https://afri-3e790.firebaseapp.com/__/auth/action?mode=verifyEmail&oobCode=code_secret_test_999'
      )
    });

    const baseTimeMs = 1_700_000_000_000;

    // 5 envois espacés de 65 secondes dans la même heure -> tous acceptés (200)
    for (let i = 0; i < 5; i++) {
      const req: any = {
        headers: { authorization: 'Bearer valid_firebase_token' },
        ip: '192.0.2.20',
        _testNowMs: baseTimeMs + i * 65_000,
        body: {}
      };
      const res = createMockRes();
      await handleSendVerificationEmail(req, res);
      expect(res.getStatus()).toBe(200);
      expect(res.getBody()).toEqual({ success: true });
    }

    expect(fetchSpy).toHaveBeenCalledTimes(5);

    // 6e demande dans la même heure (après 65s supplémentaires, soit ~5min25s) -> 429
    const sixthReq: any = {
      headers: { authorization: 'Bearer valid_firebase_token' },
      ip: '192.0.2.20',
      _testNowMs: baseTimeMs + 5 * 65_000,
      body: {}
    };
    const sixthRes = createMockRes();
    await handleSendVerificationEmail(sixthReq, sixthRes);

    expect(sixthRes.getStatus()).toBe(429);
    expect(sixthRes.getBody()?.success).toBe(false);
    expect(sixthRes.getBody()?.error).toContain('Patiente quelques minutes');
    expect(fetchSpy).toHaveBeenCalledTimes(5);

    // Vérifie aussi que si Firestore est indisponible, le serveur refuse et n'envoie rien
    __setMockAdminDbForTests(null);
    const noDbReq: any = {
      headers: { authorization: 'Bearer valid_firebase_token' },
      ip: '192.0.2.99',
      _testNowMs: baseTimeMs + 7_200_000,
      body: {}
    };
    const noDbRes = createMockRes();
    await handleSendVerificationEmail(noDbReq, noDbRes);
    expect(noDbRes.getStatus()).toBe(503);
    expect(fetchSpy).toHaveBeenCalledTimes(5);
  });

  it('4. Clé Resend absente -> 503 sans détail sensible et sans appeler Resend', async () => {
    delete process.env.RESEND_API_KEY;

    __setMockAuthUserForTests({
      uid: 'user_no_key_1',
      email: 'nokey@afrisos.online',
      email_verified: false
    });

    const req: any = {
      headers: { authorization: 'Bearer valid_firebase_token' },
      ip: '192.0.2.30',
      body: {}
    };
    const res = createMockRes();

    await handleSendVerificationEmail(req, res);

    expect(res.getStatus()).toBe(503);
    expect(res.getBody()?.success).toBe(false);
    expect(typeof res.getBody()?.error).toBe('string');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('5. Cas normal -> Resend appelé une fois avec le bon destinataire, le lien reconstruit et le style AfriSOS', async () => {
    process.env.RESEND_API_KEY = 'test_simulated_key_only';
    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ id: 'resend_msg_001' }), { status: 200 }));

    const generateLinkMock = vi.fn().mockResolvedValue(
      'https://afri-3e790.firebaseapp.com/__/auth/action?mode=verifyEmail&oobCode=OOB_SECRET_CODE_42%2B7&apiKey=fake'
    );

    const logSpy = vi.spyOn(console, 'log');
    const warnSpy = vi.spyOn(console, 'warn');
    const errorSpy = vi.spyOn(console, 'error');

    __setMockAuthUserForTests({
      uid: 'user_normal_1',
      email: 'koffi.citoyen@afrisos.online',
      email_verified: false,
      generateEmailVerificationLink: generateLinkMock
    });

    const req: any = {
      headers: { authorization: 'Bearer valid_firebase_token' },
      ip: '192.0.2.40',
      // Même si le corps contient une autre adresse, elle doit être ignorée au profit de l'Admin SDK
      body: { email: ' attaquant@pirate.com ' }
    };
    const res = createMockRes();

    await handleSendVerificationEmail(req, res);

    expect(res.getStatus()).toBe(200);
    expect(res.getBody()).toEqual({ success: true });

    expect(generateLinkMock).toHaveBeenCalledTimes(1);
    expect(generateLinkMock).toHaveBeenCalledWith('koffi.citoyen@afrisos.online', {
      url: 'https://afrisos.online',
      handleCodeInApp: false
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = fetchSpy.mock.calls[0];
    expect(calledUrl).toBe('https://api.resend.com/emails');
    expect(calledInit?.method).toBe('POST');
    expect((calledInit?.headers as any)?.Authorization).toBe('Bearer test_simulated_key_only');

    const sentPayload = JSON.parse(String(calledInit?.body));
    expect(sentPayload.from).toBe('AfriSOS <noreply@afrisos.online>');
    expect(sentPayload.reply_to).toBe('afrisos.app@gmail.com');
    expect(sentPayload.to).toBe('koffi.citoyen@afrisos.online');
    expect(sentPayload.subject).toBe('Confirme ton adresse e-mail pour AfriSOS');

    const expectedLink =
      'https://afrisos.online/auth/action?mode=verifyEmail&oobCode=OOB_SECRET_CODE_42%2B7&continueUrl=https%3A%2F%2Fafrisos.online&lang=fr';
    expect(sentPayload.html).toContain(expectedLink);
    expect(sentPayload.text).toContain(expectedLink);
    expect(sentPayload.html).toContain('https://afrisos.online/icons/icon-192.png');
    expect(sentPayload.html).toContain('width="72"');
    expect(sentPayload.html).toContain('alt="AfriSOS"');
    expect(sentPayload.html).toContain('Bienvenue sur AfriSOS');
    expect(sentPayload.html).toContain('Valider mon adresse');
    expect(sentPayload.html).toContain('#D4AF37');
    expect(sentPayload.html).toContain("L'équipe AfriSOS");
    expect(sentPayload.html).not.toContain('Afri SOS');
    expect(sentPayload.text).not.toContain('Afri SOS');

    // Vérifie que l'oobCode n'est jamais journalisé
    const allLogs = [
      ...logSpy.mock.calls.flat(),
      ...warnSpy.mock.calls.flat(),
      ...errorSpy.mock.calls.flat()
    ].join(' ');
    expect(allLogs).not.toContain('OOB_SECRET_CODE_42');

    logSpy.mockRestore();
    warnSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it('6. Client AuthContext : bascule sur sendEmailVerification de Firebase en cas de 503, mais bloque sans repli en cas de 429', async () => {
    const fakeFirebaseUser: any = {
      uid: 'client_user_1',
      email: 'client@afrisos.online',
      emailVerified: false,
      getIdToken: vi.fn().mockResolvedValue('mock_id_token_client')
    };
    (auth as any).currentUser = fakeFirebaseUser;

    let capturedAuth: any = null;
    const Consumer = () => {
      capturedAuth = useAuth();
      return null;
    };

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>
    );

    // Cas A : Le serveur répond 503 -> le client repasse sur sendEmailVerification de Firebase
    fetchSpy.mockImplementation(async (input: any) => {
      const url = typeof input === 'string' ? input : input?.url || '';
      if (url.includes('/api/auth/send-verification-email')) {
        return new Response(JSON.stringify({ success: false, error: 'Indisponible' }), { status: 503 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    await act(async () => {
      const res = await capturedAuth.resendVerificationEmail();
      expect(res.success).toBe(true);
    });
    expect(mockSendEmailVerification).toHaveBeenCalledTimes(1);

    // Cas B : Le serveur répond 429 -> affiche le message de patience et NE passe PAS sur Firebase
    mockSendEmailVerification.mockClear();
    fetchSpy.mockImplementation(async (input: any) => {
      const url = typeof input === 'string' ? input : input?.url || '';
      if (url.includes('/api/auth/send-verification-email')) {
        return new Response(JSON.stringify({ success: false }), { status: 429 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    let caughtError: Error | null = null;
    await act(async () => {
      try {
        await capturedAuth.resendVerificationEmail();
      } catch (err: any) {
        caughtError = err;
      }
    });

    expect(caughtError).not.toBeNull();
    expect((caughtError as unknown as Error).message).toBe(
      'Patiente quelques minutes avant de demander un nouvel e-mail.'
    );
    expect(mockSendEmailVerification).not.toHaveBeenCalled();
  });
});

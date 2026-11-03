import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('vite', () => ({
  createServer: vi.fn()
}));

import {
  copilotRateLimiter,
  resetCopilotRateLimitStore,
  COPILOT_GUEST_DAILY_LIMIT,
  COPILOT_AUTH_DAILY_LIMIT,
  COPILOT_MINUTE_LIMIT,
  COPILOT_MAX_PROMPT_LENGTH,
  COPILOT_IP_GLOBAL_DAILY_LIMIT
} from '../../../server';

function createMockReqRes(params: {
  prompt?: string;
  guestId?: string;
  ip?: string;
  headers?: Record<string, string>;
  authUser?: { uid: string; email?: string } | null;
}) {
  const req: any = {
    body: {
      prompt: params.prompt ?? 'Bonjour Raphaël, quelle est la situation ?',
      ...(params.guestId ? { guestId: params.guestId } : {})
    },
    headers: params.headers ?? {},
    ip: params.ip ?? '203.0.113.10',
    socket: { remoteAddress: params.ip ?? '203.0.113.10' },
    copilotAuthUser: params.authUser ?? null
  };

  let statusCode = 200;
  let jsonBody: any = null;
  let nextCalled = false;

  const res: any = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: any) {
      jsonBody = payload;
      return res;
    }
  };

  const next = () => {
    nextCalled = true;
  };

  return {
    req,
    res,
    next,
    getStatus: () => statusCode,
    getBody: () => jsonBody,
    wasNextCalled: () => nextCalled
  };
}

describe('Copilot Rate Limiter & Anti-Abus Coût (/api/copilot/query)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-03T10:00:00.000Z'));
    resetCopilotRateLimitStore();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('1. Invité : 5 requêtes autorisées, la 6e requête renvoie HTTP 429 avec "Limite de questions atteinte. Connecte-toi pour continuer."', async () => {
    expect(COPILOT_GUEST_DAILY_LIMIT).toBe(5);

    for (let i = 1; i <= 5; i++) {
      const ctx = createMockReqRes({
        prompt: `Question invité ${i}`,
        guestId: 'guest_abc_123',
        ip: '198.51.100.25',
        authUser: null
      });
      await copilotRateLimiter(ctx.req, ctx.res, ctx.next);
      expect(ctx.wasNextCalled()).toBe(true);
      expect(ctx.getStatus()).toBe(200);
    }

    // 6e requête -> HTTP 429
    const sixth = createMockReqRes({
      prompt: 'Question invité 6',
      guestId: 'guest_abc_123',
      ip: '198.51.100.25',
      authUser: null
    });
    await copilotRateLimiter(sixth.req, sixth.res, sixth.next);
    expect(sixth.wasNextCalled()).toBe(false);
    expect(sixth.getStatus()).toBe(429);
    expect(sixth.getBody()?.error).toBe('Limite de questions atteinte. Connecte-toi pour continuer.');
  });

  it('2. Invité qui invente un nouveau guestId à chaque requête ne contourne pas la limite par IP (6e requête = 429)', async () => {
    for (let i = 1; i <= 5; i++) {
      const ctx = createMockReqRes({
        prompt: `Question ${i}`,
        guestId: `fake_guest_${i}_${Date.now()}`,
        ip: '198.51.100.77',
        authUser: null
      });
      await copilotRateLimiter(ctx.req, ctx.res, ctx.next);
      expect(ctx.wasNextCalled()).toBe(true);
    }

    // 6e requête depuis la même IP avec un tout nouveau guestId -> bloquée en 429
    const sixth = createMockReqRes({
      prompt: 'Question 6 avec guestId forgé',
      guestId: 'brand_new_guest_999',
      ip: '198.51.100.77',
      authUser: null
    });
    await copilotRateLimiter(sixth.req, sixth.res, sixth.next);
    expect(sixth.wasNextCalled()).toBe(false);
    expect(sixth.getStatus()).toBe(429);
    expect(sixth.getBody()?.error).toBe('Limite de questions atteinte. Connecte-toi pour continuer.');
  });

  it('3. Utilisateur connecté : 30 requêtes autorisées par uid sur la journée (en respectant 10/min), la 31e requête renvoie HTTP 429', async () => {
    expect(COPILOT_AUTH_DAILY_LIMIT).toBe(30);
    expect(COPILOT_MINUTE_LIMIT).toBe(10);
    const authUser = { uid: 'verified_citizen_uid_42', email: 'citoyen@example.com' };

    for (let i = 1; i <= 30; i++) {
      const ctx = createMockReqRes({
        prompt: `Question citoyenne ${i}`,
        ip: '198.51.100.88',
        authUser
      });
      await copilotRateLimiter(ctx.req, ctx.res, ctx.next);
      expect(ctx.wasNextCalled()).toBe(true);
      expect(ctx.getStatus()).toBe(200);

      if (i % 10 === 0) {
        // Avancer d'un peu plus d'une minute sur la même journée
        vi.advanceTimersByTime(61_000);
      }
    }

    // 31e requête -> HTTP 429
    const thirtyFirst = createMockReqRes({
      prompt: 'Question citoyenne 31',
      ip: '198.51.100.88',
      authUser
    });
    await copilotRateLimiter(thirtyFirst.req, thirtyFirst.res, thirtyFirst.next);
    expect(thirtyFirst.wasNextCalled()).toBe(false);
    expect(thirtyFirst.getStatus()).toBe(429);
  });

  it('4. Question trop longue (> 1000 caractères) : renvoie HTTP 400', async () => {
    expect(COPILOT_MAX_PROMPT_LENGTH).toBe(1000);

    // Exactement 1000 caractères -> accepté
    const okPrompt = 'a'.repeat(1000);
    const okCtx = createMockReqRes({
      prompt: okPrompt,
      guestId: 'guest_len_ok',
      ip: '198.51.100.99',
      authUser: null
    });
    await copilotRateLimiter(okCtx.req, okCtx.res, okCtx.next);
    expect(okCtx.wasNextCalled()).toBe(true);
    expect(okCtx.getStatus()).toBe(200);

    // 1001 caractères -> HTTP 400
    const tooLongPrompt = 'a'.repeat(1001);
    const badCtx = createMockReqRes({
      prompt: tooLongPrompt,
      guestId: 'guest_len_bad',
      ip: '198.51.100.99',
      authUser: null
    });
    await copilotRateLimiter(badCtx.req, badCtx.res, badCtx.next);
    expect(badCtx.wasNextCalled()).toBe(false);
    expect(badCtx.getStatus()).toBe(400);
  });

  it('5. Un en-tête x-forwarded-for changeant à chaque requête ne contourne pas la limite de 5 par jour pour un invité (lecture exclusive de req.ip)', async () => {
    for (let i = 1; i <= 5; i++) {
      const ctx = createMockReqRes({
        prompt: `Question invité spoof XFF ${i}`,
        guestId: `spoof_guest_${i}`,
        ip: '198.51.100.120',
        headers: {
          'x-forwarded-for': `203.0.113.${i}, 10.0.0.${i}`
        },
        authUser: null
      });
      await copilotRateLimiter(ctx.req, ctx.res, ctx.next);
      expect(ctx.wasNextCalled()).toBe(true);
      expect(ctx.getStatus()).toBe(200);
    }

    // 6e requête avec un nouvel en-tête x-forwarded-for forgé et un nouveau guestId -> bloquée en 429 grâce à req.ip
    const sixth = createMockReqRes({
      prompt: 'Question 6 avec x-forwarded-for forgé',
      guestId: 'spoof_guest_6',
      ip: '198.51.100.120',
      headers: {
        'x-forwarded-for': '192.0.2.250'
      },
      authUser: null
    });
    await copilotRateLimiter(sixth.req, sixth.res, sixth.next);
    expect(sixth.wasNextCalled()).toBe(false);
    expect(sixth.getStatus()).toBe(429);
    expect(sixth.getBody()?.error).toBe('Limite de questions atteinte. Connecte-toi pour continuer.');
  });

  it('6. Plafond global par IP (F10) : maximum COPILOT_IP_GLOBAL_DAILY_LIMIT requêtes par jour par IP même avec plusieurs comptes connectés', async () => {
    const sharedIp = '198.51.100.130';

    const totalAccounts = Math.ceil(COPILOT_IP_GLOBAL_DAILY_LIMIT / 30);
    let totalRequests = 0;
    for (let userIdx = 1; userIdx <= totalAccounts && totalRequests < COPILOT_IP_GLOBAL_DAILY_LIMIT; userIdx++) {
      const authUser = { uid: `citizen_account_${userIdx}`, email: `user${userIdx}@example.com` };
      const requestsForThisUser = Math.min(30, COPILOT_IP_GLOBAL_DAILY_LIMIT - totalRequests);
      for (let reqIdx = 1; reqIdx <= requestsForThisUser; reqIdx++) {
        totalRequests++;
        const ctx = createMockReqRes({
          prompt: `Question compte ${userIdx} - n°${reqIdx}`,
          ip: sharedIp,
          authUser
        });
        await copilotRateLimiter(ctx.req, ctx.res, ctx.next);
        expect(ctx.wasNextCalled()).toBe(true);
        expect(ctx.getStatus()).toBe(200);

        if (reqIdx % 10 === 0) {
          vi.advanceTimersByTime(61_000);
        }
      }
    }

    // Requête suivante au-delà du plafond global -> 429
    const overflowUser = { uid: `citizen_overflow_user`, email: 'overflow@example.com' };
    const overflowCtx = createMockReqRes({
      prompt: 'Question au-delà du plafond global sur la même IP',
      ip: sharedIp,
      authUser: overflowUser
    });
    await copilotRateLimiter(overflowCtx.req, overflowCtx.res, overflowCtx.next);
    expect(overflowCtx.wasNextCalled()).toBe(false);
    expect(overflowCtx.getStatus()).toBe(429);
    expect(overflowCtx.getBody()?.error).toContain(`Limite quotidienne globale de ${COPILOT_IP_GLOBAL_DAILY_LIMIT} questions atteinte pour cette adresse IP`);
  });
});

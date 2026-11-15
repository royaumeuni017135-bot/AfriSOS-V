import { describe, it, expect } from 'vitest';
import { getActiveExternalProviders, runExternalFallback, createExternalFallbackState } from '../shared/externalAiFallback';

const okFetch = (text: string, anthropic = false) =>
  (async () => ({ ok: true, status: 200, json: async () => (anthropic ? { content: [{ text }] } : { choices: [{ message: { content: text } }] }) })) as any;
const failFetch = (async () => ({ ok: false, status: 503, json: async () => ({}) })) as any;

describe('Secours externe de Raphaël', () => {
  it('est désactivé sans aucune clé', () => {
    expect(getActiveExternalProviders({})).toEqual([]);
  });
  it('met les gratuits avant les payants et exige le drapeau pour les payants', () => {
    const env = { ANTHROPIC_API_KEY: 'a', GROQ_API_KEY: 'g' };
    expect([...new Set(getActiveExternalProviders(env).map((p) => p.id))]).toEqual(['groq']);
    expect([...new Set(getActiveExternalProviders({ ...env, EXTERNAL_AI_PAID_FALLBACK: 'on' }).map((p) => p.id))]).toEqual(['groq', 'anthropic']);
  });
  it('OpenAI reste inactif sans nom de modèle', () => {
    expect(getActiveExternalProviders({ OPENAI_API_KEY: 'k', EXTERNAL_AI_PAID_FALLBACK: 'on' })).toEqual([]);
  });
  it('bascule sur le suivant quand le premier échoue, puis met en pause le fautif', async () => {
    const state = createExternalFallbackState();
    let calls: string[] = [];
    const f = (async (url: string) => { calls.push(url); return url.includes('groq') ? failFetch() : okFetch('salut')(); }) as any;
    const env = { GROQ_API_KEY: 'g', MISTRAL_API_KEY: 'm' };
    const r = await runExternalFallback({ env, system: 's', prompt: 'p', state, fetchImpl: f, now: 1000 });
    expect(r?.providerId).toBe('mistral');
    calls = [];
    await runExternalFallback({ env, system: 's', prompt: 'p', state, fetchImpl: f, now: 2000 });
    expect(calls.some((u) => u.includes('groq'))).toBe(false);
  });
  it('Claude en dernier recours et plafond quotidien respecté', async () => {
    const state = createExternalFallbackState();
    const env = { ANTHROPIC_API_KEY: 'a', EXTERNAL_AI_PAID_FALLBACK: 'on' };
    const f = okFetch('ok', true);
    expect((await runExternalFallback({ env, system: 's', prompt: 'p', state, fetchImpl: f, paidDailyMax: 1 }))?.tier).toBe('paid');
    expect(await runExternalFallback({ env, system: 's', prompt: 'p', state, fetchImpl: f, paidDailyMax: 1 })).toBeNull();
  });

  it('si le modèle principal est retiré (404), essaie le modèle de rechange du même fournisseur', async () => {
    const seen: string[] = [];
    const f = (async (_u: string, init: any) => {
      const model = JSON.parse(init.body).model;
      seen.push(model);
      if (model === 'openai/gpt-oss-120b') return { ok: false, status: 404, json: async () => ({}) } as any;
      return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'ok' } }] }) } as any;
    }) as any;
    const r = await runExternalFallback({ env: { GROQ_API_KEY: 'k' }, system: 's', prompt: 'p', state: createExternalFallbackState(), fetchImpl: f });
    expect(r?.model).toBe('openai/gpt-oss-20b');
    expect(seen[0]).toBe('openai/gpt-oss-120b');
  });
});

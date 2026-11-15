/**
 * Secours multi-fournisseurs pour Raphaël.
 * Utilisé UNIQUEMENT quand tous les modèles Gemini ont échoué.
 * - Chaque fournisseur n'est actif que si sa clé est présente dans l'environnement (Render).
 *   Sans clé : rien ne change (désactivé par défaut).
 * - Ordre : gratuits d'abord, puis payants (Claude, OpenAI) en dernier.
 * - Les payants exigent EXTERNAL_AI_PAID_FALLBACK=on et un plafond d'appels par jour.
 * - Réponse texte seulement (pas d'outils, pas d'image).
 */

export type ExternalProviderTier = 'free' | 'paid';

export interface ExternalProviderDef {
  id: string;
  label: string;
  tier: ExternalProviderTier;
  format: 'openai' | 'anthropic';
  baseUrl: string;
  keyEnv: string;
  modelEnv: string;
  defaultModel: string | null;
  /** Modèles de rechange essayés dans l'ordre si le principal est retiré (404) ou refusé. */
  altModels?: string[];
}

export const EXTERNAL_PROVIDERS: ExternalProviderDef[] = [
  { id: 'groq', label: 'Groq', tier: 'free', format: 'openai', baseUrl: 'https://api.groq.com/openai/v1', keyEnv: 'GROQ_API_KEY', modelEnv: 'GROQ_MODEL', defaultModel: 'openai/gpt-oss-120b', altModels: ['openai/gpt-oss-20b'] },
  { id: 'cerebras', label: 'Cerebras', tier: 'free', format: 'openai', baseUrl: 'https://api.cerebras.ai/v1', keyEnv: 'CEREBRAS_API_KEY', modelEnv: 'CEREBRAS_MODEL', defaultModel: 'gpt-oss-120b', altModels: ['llama-3.3-70b'] },
  { id: 'openrouter', label: 'OpenRouter', tier: 'free', format: 'openai', baseUrl: 'https://openrouter.ai/api/v1', keyEnv: 'OPENROUTER_API_KEY', modelEnv: 'OPENROUTER_MODEL', defaultModel: 'qwen/qwen3.8-27b:free', altModels: ['nvidia/nemotron-3-super-120b-a12b:free', 'openrouter/free', 'meta-llama/llama-3.3-70b-instruct:free'] },
  { id: 'github', label: 'GitHub Models', tier: 'free', format: 'openai', baseUrl: 'https://models.github.ai/inference', keyEnv: 'GITHUB_MODELS_TOKEN', modelEnv: 'GITHUB_MODELS_MODEL', defaultModel: 'openai/gpt-4.1-mini' },
  { id: 'mistral', label: 'Mistral', tier: 'free', format: 'openai', baseUrl: 'https://api.mistral.ai/v1', keyEnv: 'MISTRAL_API_KEY', modelEnv: 'MISTRAL_MODEL', defaultModel: 'mistral-small-latest' },
  { id: 'anthropic', label: 'Claude', tier: 'paid', format: 'anthropic', baseUrl: 'https://api.anthropic.com/v1', keyEnv: 'ANTHROPIC_API_KEY', modelEnv: 'ANTHROPIC_MODEL', defaultModel: 'claude-haiku-5-5' },
  // Pas de modèle par défaut : il faut renseigner OPENAI_MODEL (nom vérifié par le Fondateur).
  { id: 'openai', label: 'OpenAI', tier: 'paid', format: 'openai', baseUrl: 'https://api.openai.com/v1', keyEnv: 'OPENAI_API_KEY', modelEnv: 'OPENAI_MODEL', defaultModel: null }
];

type Env = Record<string, string | undefined>;

export const PAID_DAILY_MAX_DEFAULT = 500;
const COOLDOWN_MS = 60_000;

export function isPaidFallbackEnabled(env: Env): boolean {
  return String(env.EXTERNAL_AI_PAID_FALLBACK || '').trim().toLowerCase() === 'on';
}

/** Fournisseurs utilisables maintenant, dans l'ordre : gratuits puis payants. */
export function getActiveExternalProviders(env: Env): Array<ExternalProviderDef & { model: string; apiKey: string }> {
  const paidOk = isPaidFallbackEnabled(env);
  const out: Array<ExternalProviderDef & { model: string; apiKey: string }> = [];
  for (const tier of ['free', 'paid'] as const) {
    for (const p of EXTERNAL_PROVIDERS) {
      if (p.tier !== tier) continue;
      if (tier === 'paid' && !paidOk) continue;
      const apiKey = String(env[p.keyEnv] || '').trim();
      const model = String(env[p.modelEnv] || '').trim() || p.defaultModel || '';
      if (!apiKey || !model) continue;
      out.push({ ...p, model, apiKey });
      // Si le Fondateur a imposé un modèle (variable *_MODEL), on ne tente pas d'autres modèles.
      if (!String(env[p.modelEnv] || '').trim()) {
        for (const alt of p.altModels || []) out.push({ ...p, model: alt, apiKey });
      }
    }
  }
  return out;
}

export interface ExternalAttempt { model: string; attempt: number; durationMs: number; result: string }

export interface ExternalFallbackState {
  cooldownUntil: Map<string, number>;
  paidDay: string;
  paidCount: number;
  /** Modèles retirés (404) : ignorés 30 min pour ne pas ralentir chaque réponse. */
  badModelUntil?: Map<string, number>;
}

export function createExternalFallbackState(): ExternalFallbackState {
  return { cooldownUntil: new Map(), paidDay: '', paidCount: 0 };
}

async function callOne(
  p: ExternalProviderDef & { model: string; apiKey: string },
  system: string,
  prompt: string,
  maxTokens: number,
  timeoutMs: number,
  fetchImpl: typeof fetch
): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    let res: Response;
    if (p.format === 'anthropic') {
      res = await fetchImpl(`${p.baseUrl}/messages`, {
        method: 'POST',
        signal: ctrl.signal,
        headers: { 'content-type': 'application/json', 'x-api-key': p.apiKey, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: p.model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: prompt }] })
      });
    } else {
      res = await fetchImpl(`${p.baseUrl}/chat/completions`, {
        method: 'POST',
        signal: ctrl.signal,
        headers: { 'content-type': 'application/json', authorization: `Bearer ${p.apiKey}` },
        body: JSON.stringify({
          model: p.model,
          // Les modèles OpenAI « gpt-5* » / « o* » refusent max_tokens et une température personnalisée.
          ...(p.id === 'openai' && /^(gpt-5|o\d)/i.test(p.model)
            ? { max_completion_tokens: maxTokens }
            : { max_tokens: maxTokens, temperature: 0.6 }),
          // Modèles « gpt-oss » : réflexion courte, sinon la réponse peut rester vide.
          ...((p.id === 'groq' || p.id === 'cerebras') && /gpt-oss/i.test(p.model) ? { reasoning_effort: 'low' } : {}),
          messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }]
        })
      });
    }
    if (!res.ok) throw new Error(`HTTP_${res.status}`);
    const data: any = await res.json();
    const text = p.format === 'anthropic'
      ? (Array.isArray(data?.content) ? data.content.map((c: any) => c?.text || '').join('') : '')
      : String(data?.choices?.[0]?.message?.content || '');
    const clean = text.trim();
    if (!clean) throw new Error('EMPTY');
    return clean;
  } catch (e: any) {
    throw new Error(e?.name === 'AbortError' ? `TIMEOUT_${timeoutMs}MS` : String(e?.message || e));
  } finally {
    clearTimeout(timer);
  }
}

export async function runExternalFallback(params: {
  env: Env;
  system: string;
  prompt: string;
  maxTokens?: number;
  timeoutMs?: number;
  attemptsRecord?: ExternalAttempt[];
  state: ExternalFallbackState;
  now?: number;
  paidDailyMax?: number;
  fetchImpl?: typeof fetch;
}): Promise<{ text: string; providerId: string; model: string; tier: ExternalProviderTier } | null> {
  const now = params.now ?? Date.now();
  const fetchImpl = params.fetchImpl ?? fetch;
  const today = new Date(now).toISOString().slice(0, 10);
  const st = params.state;
  if (st.paidDay !== today) { st.paidDay = today; st.paidCount = 0; }
  const paidMax = params.paidDailyMax ?? (Number(params.env.EXTERNAL_AI_PAID_DAILY_MAX) || PAID_DAILY_MAX_DEFAULT);

  for (const p of getActiveExternalProviders(params.env)) {
    if ((st.cooldownUntil.get(p.id) || 0) > now) continue;
    const modelKey = `${p.id}:${p.model}`;
    if ((st.badModelUntil?.get(modelKey) || 0) > now) continue;
    if (p.tier === 'paid' && st.paidCount >= paidMax) continue;
    const t0 = Date.now();
    try {
      if (p.tier === 'paid') st.paidCount += 1;
      const text = await callOne(p, params.system, params.prompt, params.maxTokens ?? 600, params.timeoutMs ?? 8000, fetchImpl);
      params.attemptsRecord?.push({ model: `${p.id}:${p.model}`, attempt: 1, durationMs: Date.now() - t0, result: 'OK' });
      return { text, providerId: p.id, model: p.model, tier: p.tier };
    } catch (e: any) {
      const msg = String(e?.message || e);
      if (/HTTP_(404|400)/.test(msg)) {
        // Modèle retiré ou refusé : on essaie le modèle de rechange du même fournisseur.
        (st.badModelUntil ||= new Map()).set(modelKey, now + 30 * 60_000);
      } else {
        st.cooldownUntil.set(p.id, now + COOLDOWN_MS);
      }
      params.attemptsRecord?.push({ model: `${p.id}:${p.model}`, attempt: 1, durationMs: Date.now() - t0, result: msg.slice(0, 60) });
    }
  }
  return null;
}

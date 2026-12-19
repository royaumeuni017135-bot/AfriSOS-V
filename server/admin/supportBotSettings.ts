import type { Express, Request, Response } from "express";
import { publicErrorMessage } from "../security/publicError";

/**
 * Assistant IA du Support (réglage du Fondateur).
 * - ÉTEINT par défaut : tant que le Fondateur ne l'active pas, aucun texte de citoyen n'est envoyé à une IA.
 * - Le fournisseur (Gemini, Anthropic, OpenAI) et le modèle se choisissent ici ; les clés restent dans le coffre / l'environnement.
 * - Le conseiller humain n'est jamais concerné par cet interrupteur.
 */
export type SupportBotProvider = "gemini" | "anthropic" | "openai";
export interface SupportBotConfig { enabled: boolean; provider: SupportBotProvider; model: string }

export const SUPPORT_BOT_PROVIDERS: SupportBotProvider[] = ["gemini", "anthropic", "openai"];
export const SUPPORT_BOT_DEFAULTS: SupportBotConfig = { enabled: false, provider: "gemini", model: "" };
const MODEL_RE = /^[A-Za-z0-9._:-]{0,80}$/;

let cache: { at: number; cfg: SupportBotConfig } | null = null;

export function normalizeSupportBotConfig(raw: any): SupportBotConfig {
  const provider = SUPPORT_BOT_PROVIDERS.includes(raw?.provider) ? raw.provider : "gemini";
  const model = typeof raw?.model === "string" && MODEL_RE.test(raw.model.trim()) ? raw.model.trim() : "";
  return { enabled: raw?.enabled === true, provider, model };
}

export async function getSupportBotConfig(db: any): Promise<SupportBotConfig> {
  if (cache && Date.now() - cache.at < 30_000) return cache.cfg;
  let cfg = SUPPORT_BOT_DEFAULTS;
  try {
    const snap = await db.collection("appSettings").doc("supportBot").get();
    if (snap.exists) cfg = normalizeSupportBotConfig(snap.data());
  } catch { /* en cas de doute : éteint */ }
  cache = { at: Date.now(), cfg };
  return cfg;
}

const DEFAULT_MODELS: Record<SupportBotProvider, string> = { gemini: "", anthropic: "claude-haiku-5-5", openai: "gpt-4o-mini" };

/** Appel direct (sans bibliothèque) à Anthropic ou OpenAI. Renvoie "" si la clé manque ou si l'appel échoue. */
export async function callExternalSupportModel(provider: "anthropic" | "openai", model: string, system: string, user: string): Promise<string> {
  const key = provider === "anthropic" ? process.env.ANTHROPIC_API_KEY : process.env.OPENAI_API_KEY;
  if (!key) return "";
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20_000);
  try {
    if (provider === "anthropic") {
      const r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST", signal: ctrl.signal,
        headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({ model: model || DEFAULT_MODELS.anthropic, max_tokens: 400, temperature: 0.4, system, messages: [{ role: "user", content: user }] }),
      });
      if (!r.ok) return "";
      const j: any = await r.json();
      return String(j?.content?.[0]?.text || "");
    }
    const r = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST", signal: ctrl.signal,
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: model || DEFAULT_MODELS.openai, max_tokens: 400, temperature: 0.4, messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
    });
    if (!r.ok) return "";
    const j: any = await r.json();
    return String(j?.choices?.[0]?.message?.content || "");
  } catch { return ""; } finally { clearTimeout(timer); }
}

interface Deps {
  getAdminDb: () => any;
  verifyFounderAuth: (req: Request) => Promise<{ authorized: boolean; uid?: string; email?: string; error?: string }>;
  /** Présence des clés (jamais leur valeur). */
  keyPresence: () => Record<SupportBotProvider, boolean>;
}

export function registerSupportBotSettingsRoutes(app: Express, deps: Deps) {
  const guard = async (req: Request, res: Response) => {
    const auth = await deps.verifyFounderAuth(req);
    if (!auth.authorized) { res.status(403).json({ success: false, error: "FORBIDDEN" }); return null; }
    return auth;
  };

  app.get("/api/admin/support-bot/settings", async (req, res) => {
    try {
      if (!(await guard(req, res))) return;
      const db = deps.getAdminDb();
      if (!db) return res.status(503).json({ success: false, error: "DB_UNAVAILABLE" });
      cache = null;
      const cfg = await getSupportBotConfig(db);
      return res.json({ success: true, settings: cfg, keys: deps.keyPresence() });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: publicErrorMessage(err) });
    }
  });

  app.post("/api/admin/support-bot/settings", async (req, res) => {
    try {
      const auth = await guard(req, res);
      if (!auth) return;
      const db = deps.getAdminDb();
      if (!db) return res.status(503).json({ success: false, error: "DB_UNAVAILABLE" });
      const body = req.body || {};
      if (body.provider !== undefined && !SUPPORT_BOT_PROVIDERS.includes(body.provider)) return res.status(400).json({ success: false, error: "BAD_PROVIDER" });
      if (body.model !== undefined && !(typeof body.model === "string" && MODEL_RE.test(body.model.trim()))) return res.status(400).json({ success: false, error: "BAD_MODEL" });
      const current = await getSupportBotConfig(db);
      const next = normalizeSupportBotConfig({
        enabled: body.enabled === undefined ? current.enabled : body.enabled === true,
        provider: body.provider ?? current.provider,
        model: body.model ?? current.model,
      });
      await db.collection("appSettings").doc("supportBot").set({ ...next, updatedAt: new Date().toISOString(), updatedBy: auth.uid || "" }, { merge: true });
      try { await db.collection("adminAuditLogs").add({ actorUid: auth.uid || "", actorEmail: auth.email || "", targetUid: "", action: "support_bot_settings", at: new Date().toISOString(), enabled: next.enabled, provider: next.provider }); } catch {}
      cache = { at: Date.now(), cfg: next };
      return res.json({ success: true, settings: next, keys: deps.keyPresence() });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: publicErrorMessage(err) });
    }
  });
}

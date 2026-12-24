// Coffre des variables Render : réservé au Fondateur, protégé par un code propre (haché, jamais dans le code de l'app).
// - Les valeurs peu sensibles s'affichent en clair ; les clés secrètes ne s'affichent JAMAIS en entier (début masqué + longueur).
// - 3 mauvais codes => blocage 15 min + alerte. Chaque consultation est notée (sans les valeurs) et alertée.
import crypto from "crypto";
import type express from "express";

export interface EnvVaultDeps {
  getAdminDb: () => any;
  verifyFounderAuth: (req: express.Request) => Promise<{ authorized: boolean; uid?: string }>;
  sendAlerts: (alert: { title: string; body: string; email: boolean; sms: boolean }) => Promise<void>;
}

const MIN_CODE_LEN = 10;
const MAX_FAILS = 3;
const LOCK_MS = 15 * 60 * 1000;
const SESSION_MS = 5 * 60 * 1000;

type Level = "obligatoire" | "conseillée" | "facultative" | "interdite";
export interface KnownVar { name: string; group: string; level: Level; note?: string; clear?: boolean; hidden?: boolean }

export const KNOWN_VARS: KnownVar[] = [
  { name: "FIREBASE_SERVICE_ACCOUNT", group: "Base", level: "obligatoire" },
  { name: "ENGINE_ENCRYPTION_SECRET", group: "Base", level: "obligatoire" },
  { name: "FOUNDER_EMAIL", group: "Base", level: "obligatoire", clear: true },
  { name: "SUPER_FOUNDER_EMAIL", group: "Base", level: "obligatoire", clear: true },
  { name: "APP_ORIGIN", group: "Base", level: "obligatoire", clear: true },
  { name: "GEMINI_API_KEY", group: "IA", level: "obligatoire" },
  { name: "VITE_FIREBASE_API_KEY", group: "Base", level: "obligatoire" },
  { name: "VITE_FIREBASE_PROJECT_ID", group: "Base", level: "obligatoire", clear: true },
  { name: "CLOUDFLARE_R2_ACCOUNT_ID", group: "Fichiers", level: "obligatoire" },
  { name: "CLOUDFLARE_R2_ACCESS_KEY_ID", group: "Fichiers", level: "obligatoire" },
  { name: "CLOUDFLARE_R2_SECRET_ACCESS_KEY", group: "Fichiers", level: "obligatoire" },
  { name: "CLOUDFLARE_R2_BUCKET_NAME", group: "Fichiers", level: "obligatoire", clear: true },
  { name: "CLOUDFLARE_R2_PRIVATE_BUCKET_NAME", group: "Fichiers", level: "obligatoire", clear: true },
  { name: "CLOUDFLARE_R2_PUBLIC_DOMAIN", group: "Fichiers", level: "obligatoire", clear: true },
  { name: "RESEND_API_KEY", group: "Alertes", level: "conseillée" },
  { name: "FOUNDER_ALERT_EMAIL", group: "Alertes", level: "conseillée", clear: true },
  { name: "FOUNDER_ALERT_PHONE", group: "Alertes", level: "conseillée" },
  { name: "VAPID_PUBLIC_KEY", group: "Alertes", level: "conseillée", clear: true },
  { name: "VAPID_PRIVATE_KEY", group: "Alertes", level: "conseillée" },
  { name: "VAPID_SUBJECT", group: "Alertes", level: "conseillée", clear: true },
  { name: "SMS_PROVIDER", group: "SMS Orange", level: "conseillée", note: "valeur : ORANGE", clear: true },
  { name: "ORANGE_CLIENT_ID", group: "SMS Orange", level: "conseillée", note: "donné par Orange ; jamais affiché", hidden: true },
  { name: "ORANGE_CLIENT_SECRET", group: "SMS Orange", level: "conseillée", note: "donné par Orange ; jamais affiché", hidden: true },
  { name: "ORANGE_SMS_AUTH", group: "SMS Orange", level: "facultative", note: "secours seulement (chaîne Basic déjà prête)", hidden: true },
  { name: "ORANGE_SMS_SENDER", group: "SMS Orange", level: "conseillée" },
  { name: "SMS_SENDER_ID", group: "SMS Orange", level: "conseillée", note: "valeur : AfriSOS", clear: true },
  { name: "SMS_WEBHOOK_SECRET", group: "SMS Orange", level: "conseillée" },
  { name: "SMS_LIVE", group: "SMS Orange", level: "facultative", note: "ne pas créer tant que le solde Orange est à 0", clear: true },
  { name: "SMS_TEST_ONLY_PHONE", group: "SMS Orange", level: "facultative" },
  { name: "SMS_DAILY_GLOBAL_MAX", group: "SMS Orange", level: "facultative", clear: true },
  { name: "RECHARGE_CODE_PEPPER", group: "Facultatives", level: "facultative" },
  { name: "OTP_PEPPER", group: "Facultatives", level: "facultative" },
  { name: "SOS_NOTIFY_DAILY_LIMIT", group: "Facultatives", level: "facultative", clear: true },
  { name: "USSD_SHARED_SECRET", group: "Facultatives", level: "facultative" },
  { name: "SMS_SHARED_SECRET", group: "Facultatives", level: "facultative" },
  { name: "SASPAY_SECRET_KEY", group: "Paiement SasPay", level: "facultative", note: "sk_test_… sur le site de test seulement ; absente = paiement éteint" },
  { name: "SASPAY_WEBHOOK_SECRET", group: "Paiement SasPay", level: "facultative" },
  { name: "APP_PUBLIC_URL", group: "Paiement SasPay", level: "facultative", note: "site de test : https://afrisos-test.onrender.com", clear: true },
  { name: "FOUNDER_GATE_DISABLED", group: "Interrupteurs dangereux", level: "interdite", note: "ne doit PAS exister en Production", clear: true },
  { name: "FOUNDER_GATE_SETUP_OPEN", group: "Interrupteurs dangereux", level: "interdite", note: "ne doit PAS exister en Production", clear: true },
];

const SYSTEM_PREFIX = /^(PATH|HOME|PWD|SHLVL|LANG|LC_|TERM|HOSTNAME|USER|LOGNAME|_|OLDPWD|NODE|NPM_|npm_|YARN|RENDER|IS_PULL_REQUEST|PORT|TZ|SHELL|LS_COLORS|DEBIAN|PNPM|XDG|INIT_CWD|COLOR|VITEST|VERCEL)/;

/** Valeur affichable : en clair si la variable est connue comme peu sensible, sinon masquée (début + longueur). */
export function displayValue(raw: string, clear: boolean, hidden = false): { value?: string; masked?: string; length: number } {
  const v = String(raw ?? "");
  if (clear) return { value: v, length: v.length };
  if (hidden) return { masked: `définie (${v.length} caractères)`, length: v.length };
  const head = v.length >= 16 ? v.slice(0, 3) : "";
  return { masked: `${head}${head ? "…" : ""}(${v.length} caractères)`, length: v.length };
}

const scryptHash = (value: string, saltHex: string) => crypto.scryptSync(value, Buffer.from(saltHex, "hex"), 32).toString("hex");
const safeEqualHex = (a: string, b: string) => {
  try {
    const x = Buffer.from(String(a), "hex"), y = Buffer.from(String(b), "hex");
    return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
  } catch { return false; }
};

export function registerEnvVaultRoutes(app: express.Express, deps: EnvVaultDeps) {
  const col = () => deps.getAdminDb()?.collection("founderVault");

  const guard = async (req: express.Request, res: express.Response): Promise<string | null> => {
    const a = await deps.verifyFounderAuth(req);
    if (!a?.authorized || !a.uid) { res.status(403).json({ error: "FORBIDDEN - Reserve aux Fondateurs" }); return null; }
    if (!col()) { res.status(500).json({ error: "Base de donnees non disponible." }); return null; }
    return a.uid;
  };
  const audit = async (uid: string, action: string) => {
    try { await deps.getAdminDb().collection("founderVaultAudit").add({ uid, action, at: new Date().toISOString() }); } catch {}
  };
  const isUnlocked = async (uid: string) => {
    const s = await col()!.doc(`session_${uid}`).get();
    return !!(s.exists && Number(s.data()?.expiresAt) > Date.now());
  };

  app.get("/api/founder/vault/status", async (req, res) => {
    try {
      const uid = await guard(req, res); if (!uid) return;
      const cfg = await col()!.doc("config").get();
      const att = await col()!.doc(`attempts_${uid}`).get();
      const lockedUntil = Number(att.exists ? att.data()?.lockedUntil : 0) || 0;
      res.json({ configured: cfg.exists && !!cfg.data()?.hash, unlocked: await isUnlocked(uid), lockedUntil: lockedUntil > Date.now() ? lockedUntil : 0 });
    } catch { res.status(500).json({ error: "Verification impossible." }); }
  });

  app.post("/api/founder/vault/setup", async (req, res) => {
    try {
      const uid = await guard(req, res); if (!uid) return;
      const code = String(req.body?.code || "");
      if (code.length < MIN_CODE_LEN || code.length > 200) return res.status(400).json({ error: `Le code doit faire au moins ${MIN_CODE_LEN} caractères.` });
      if (new Set(code).size < 5) return res.status(400).json({ error: "Code trop simple. Mélange lettres, chiffres et symboles." });
      const ref = col()!.doc("config");
      const salt = crypto.randomBytes(16).toString("hex");
      const hash = scryptHash(code, salt);
      // Création unique : refuse si un code existe déjà (transaction, pas de course).
      const created = await deps.getAdminDb().runTransaction(async (tx: any) => {
        const snap = await tx.get(ref);
        if (snap.exists && snap.data()?.hash) return false;
        tx.set(ref, { salt, hash, createdAt: new Date().toISOString(), createdBy: uid });
        return true;
      });
      if (!created) return res.status(409).json({ error: "Un code existe déjà." });
      await col()!.doc(`session_${uid}`).set({ expiresAt: Date.now() + SESSION_MS });
      await audit(uid, "code_cree");
      res.json({ ok: true });
    } catch { res.status(500).json({ error: "Creation impossible." }); }
  });

  app.post("/api/founder/vault/unlock", async (req, res) => {
    try {
      const uid = await guard(req, res); if (!uid) return;
      const code = String(req.body?.code || "").slice(0, 200);
      const cfgSnap = await col()!.doc("config").get();
      const cfg: any = cfgSnap.exists ? cfgSnap.data() : null;
      if (!cfg?.hash) return res.status(409).json({ error: "Aucun code créé." });
      const attRef = col()!.doc(`attempts_${uid}`);
      const att: any = (await attRef.get()).data() || { count: 0, lockedUntil: 0 };
      if (Number(att.lockedUntil) > Date.now()) return res.status(429).json({ error: "Trop d'essais. Patiente 15 minutes." });
      if (safeEqualHex(scryptHash(code, cfg.salt), cfg.hash)) {
        await attRef.set({ count: 0, lockedUntil: 0 });
        await col()!.doc(`session_${uid}`).set({ expiresAt: Date.now() + SESSION_MS });
        await audit(uid, "deverrouille");
        return res.json({ ok: true });
      }
      const count = (Number(att.count) || 0) + 1;
      const locked = count >= MAX_FAILS;
      await attRef.set({ count: locked ? 0 : count, lockedUntil: locked ? Date.now() + LOCK_MS : 0 });
      await audit(uid, locked ? "code_faux_blocage" : "code_faux");
      if (locked) {
        deps.sendAlerts({ title: "⚠️ AfriSOS : coffre des variables bloqué", body: `${MAX_FAILS} mauvais codes sur le coffre des variables. Blocage 15 min.`, email: true, sms: false }).catch(() => {});
      }
      res.status(401).json({ error: "Code incorrect.", remaining: locked ? 0 : MAX_FAILS - count });
    } catch { res.status(500).json({ error: "Verification impossible." }); }
  });

  app.post("/api/founder/vault/lock", async (req, res) => {
    try {
      const uid = await guard(req, res); if (!uid) return;
      await col()!.doc(`session_${uid}`).set({ expiresAt: 0 });
      res.json({ ok: true });
    } catch { res.status(500).json({ error: "Erreur." }); }
  });

  app.get("/api/founder/vault/env", async (req, res) => {
    try {
      const uid = await guard(req, res); if (!uid) return;
      if (!(await isUnlocked(uid))) return res.status(423).json({ error: "Coffre verrouillé." });
      const raw = (n: string) => String(process.env[n] ?? "");
      const knownNames = new Set(KNOWN_VARS.map((k) => k.name));
      const items = KNOWN_VARS.map((k) => {
        const present = raw(k.name).trim().length > 0;
        return { name: k.name, group: k.group, level: k.level, note: k.note, present, ...(present ? displayValue(raw(k.name), !!k.clear, !!k.hidden) : {}) };
      });
      const others = Object.keys(process.env)
        .filter((n) => !knownNames.has(n) && !SYSTEM_PREFIX.test(n)).sort()
        .map((n) => ({ name: n, present: true, ...displayValue(raw(n), false) }));
      await audit(uid, "consultation");
      deps.sendAlerts({ title: "🔐 AfriSOS : coffre des variables consulté", body: "Le coffre des variables Render vient d'être ouvert avec le bon code.", email: true, sms: false }).catch(() => {});
      res.set("Cache-Control", "no-store");
      res.json({ checkedAt: new Date().toISOString(), items, others, expiresInSec: SESSION_MS / 1000 });
    } catch { res.status(500).json({ error: "Lecture impossible." }); }
  });
}

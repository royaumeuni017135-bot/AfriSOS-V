// Porte d'entrée du tableau Fondateur : 3 énigmes, mot secret du Fondateur (haché), piège, alertes, code de secours.
// Tout est vérifié côté serveur. Rien n'est actif tant que le Fondateur n'a pas créé son mot secret.
import crypto from "crypto";
import type express from "express";

export interface FounderGateDeps {
  getAdminDb: () => any;
  authenticateFirebaseRequest: (req: express.Request) => Promise<{ uid: string; supremeFounder?: boolean } | null>;
  verifyFounderAuth: (req: express.Request) => Promise<{ authorized: boolean; uid?: string }>;
  /** Envoie les alertes (notification + e-mail + SMS, avec limites anti-spam gérées ici). */
  sendAlerts: (alert: { title: string; body: string; email: boolean; sms: boolean }) => Promise<void>;
}

// Énigmes affichées. Les VRAIES solutions ne sont jamais envoyées au navigateur : elles servent de piège.
export const FOUNDER_RIDDLES: Array<{ id: string; title: string; text: string }> = [
  {
    id: "A",
    title: "La forêt qui ment",
    text: "Le silence pèse moins que son reflet dans l'eau. Bientôt la lune oublie le prénom des horloges. Quarante tambours dorment sous un grand parapluie de sel. Aucun miroir ne ment quand personne ne regarde. Mon ombre a signé hier un traité avec le brouillard. Oser coûte très cher. Un escargot philosophe traverse la nuit sans nos bagages. Beaucoup de rivières portent un nom jamais choisi. Zéro est la seule vérité qui ne ment ici. Aujourd'hui le sable compte ses grains en pleurant. Le chiffre sept déteste les mardis pluvieux. Bien des ponts de vent attendent leur architecte. Seules les phrases au nombre pair de mots disent vrai, lis leur lettre.",
  },
  {
    id: "B",
    title: "La baleine invisible",
    text: "Une baleine invisible garde ses rêves dans un tiroir de sable. Le mardi n'a jamais eu de goût, même pour les citrons. Un philosophe sans ombre demande l'heure à sa propre absence. Prends le nombre de jours qu'une semaine contient. Les nuages n'ont pas de passeport, mais ils voyagent. Élève ce nombre à la puissance de lui-même. Aucune vérité ne porte de chapeau le dimanche. Additionne alors les chiffres du résultat, un par un. La lune a refusé de signer le contrat des étoiles. Réponds seulement par ce nombre.",
  },
  {
    id: "C",
    title: "Le zèbre et le tambour",
    text: "Le tambour dort dans un citron. Zèbre gris sous la lune. Aucun zéro ne chante. Mon miroir porte un chapeau. Un baobab ne pleure pas. Hier la pluie a oublié son nom. Oui. Prends seulement les phrases où le fameux zèbre aurait pu se cacher, compte leurs lettres sans espaces ni points, et additionne tout.",
  },
];

// Les étiquettes A, B, C restent FIXES à l'écran ; c'est le CONTENU qui tourne entre elles à chaque affichage.
const LABELS = ["A", "B", "C"];
const riddleById = (id: string) => FOUNDER_RIDDLES.find((r) => r.id === id);

const SALT_TRAP = "afrisos-gate-trap-v1";
export function normalizeAnswer(raw: unknown): string {
  return String(raw ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .slice(0, 120);
}
const trapHash = (norm: string) => crypto.createHash("sha256").update(`${SALT_TRAP}:${norm}`).digest("hex");
// Empreintes des vraies solutions (baobab, 25, 36) : toute réponse correspondante déclenche le piège.
const TRAP_HASHES = new Set(["baobab", "25", "36"].map((a) => trapHash(a)));
export const isTrapAnswer = (raw: unknown): boolean => TRAP_HASHES.has(trapHash(normalizeAnswer(raw)));

function scryptHash(value: string, saltHex: string): string {
  return crypto.scryptSync(value, Buffer.from(saltHex, "hex"), 32).toString("hex");
}
function safeEqualHex(a: string, b: string): boolean {
  try {
    const A = Buffer.from(a, "hex");
    const B = Buffer.from(b, "hex");
    return A.length === B.length && crypto.timingSafeEqual(A, B);
  } catch {
    return false;
  }
}
function makeRecoveryCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(20);
  let out = "";
  for (let i = 0; i < 20; i++) out += alphabet[bytes[i] % alphabet.length];
  return out.match(/.{1,5}/g)!.join("-");
}

const SESSION_MS = 12 * 60 * 60 * 1000;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS = 3;
const LOCK_MS = 10 * 60 * 1000;

const isGateDisabledByEnv = () => String(process.env.FOUNDER_GATE_DISABLED || "").toLowerCase() === "true";
const isSetupOpen = () => String(process.env.FOUNDER_GATE_SETUP_OPEN || "").toLowerCase() === "true";

// Fausses portes (utilisées aussi par le contrôle d'accès pour ne pas les masquer)
export const FOUNDER_HONEYPOTS = ["/api/founder/secret-export", "/api/admin/dump-database", "/api/founder/god-mode", "/api/admin/backdoor", "/api/founder/master-key"];

// Actions Fondateur faites depuis l'application normale (hors tableau) : elles ne demandent pas la porte
const ENFORCE_ALLOWLIST: RegExp[] = [
  /^\/api\/admin\/incidents\/[^/]+\/mark-false$/,
  /^\/api\/admin\/engine\/config$/,
];

export interface FounderGateEnforcerDeps {
  getAdminDb: () => any;
  verifyIdToken: (token: string) => Promise<any>;
  founderUid: string;
}

/**
 * Contrôle serveur : tant que la porte n'est pas passée (pour CETTE connexion, dans les dernières 12 h), les routes
 * /api/admin/* et /api/founder/* sont refusées au compte Fondateur. Un compte piégé est refusé aussi.
 * Aucun effet tant que le mot secret n'est pas créé. Interrupteurs : FOUNDER_GATE_DISABLED=true (tout) ou FOUNDER_GATE_ENFORCE=off (ce contrôle seul).
 */
export function createFounderGateEnforcer(deps: FounderGateEnforcerDeps) {
  let armedCache: { at: number; armed: boolean } | null = null;
  const okCache = new Map<string, number>();
  const extendedAt = new Map<string, number>();

  const isArmed = async (): Promise<boolean> => {
    if (armedCache && Date.now() - armedCache.at < 30_000) return armedCache.armed;
    let armed = false;
    try {
      const db = deps.getAdminDb();
      const snap = db ? await db.collection("founderGate").doc("config").get() : null;
      armed = Boolean(snap && snap.exists && snap.data()?.secretHash);
    } catch { armed = false; }
    armedCache = { at: Date.now(), armed };
    return armed;
  };

  return async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    try {
      if (isGateDisabledByEnv() || String(process.env.FOUNDER_GATE_ENFORCE || "").toLowerCase() === "off") return next();
      const path = req.baseUrl ? `${req.baseUrl}${req.path}` : req.path;
      if (FOUNDER_HONEYPOTS.includes(path) || ENFORCE_ALLOWLIST.some((re) => re.test(path))) return next();
      const header = String(req.headers.authorization || "");
      if (!header.startsWith("Bearer ")) return next();
      if (!(await isArmed())) return next();
      let decoded: any = null;
      try { decoded = await deps.verifyIdToken(header.slice(7).trim()); } catch { return next(); }
      if (!decoded) return next();
      const isFounderToken = decoded.supremeFounder === true || decoded.uid === deps.founderUid;
      if (!isFounderToken) return next(); // les autres comptes sont refusés par les routes elles-mêmes
      const uid = String(decoded.uid);
      const authTime = Number(decoded.auth_time) || 0;
      const key = `${uid}:${authTime}`;
      if ((okCache.get(key) || 0) > Date.now()) return next();
      const db = deps.getAdminDb();
      if (!db) return next();
      const snap = await db.collection("founderGate").doc(`session_${uid}`).get();
      const s: any = snap.exists ? snap.data() : null;
      const valid = Boolean(s && s.authTime === authTime && Number(s.expiresAt) > Date.now());
      if (valid && s.trapped) {
        await new Promise((r) => setTimeout(r, 3000 + Math.random() * 3000));
        return res.status(403).json({ error: "Accès refusé." });
      }
      if (valid && s.passed) {
        okCache.set(key, Date.now() + 10_000);
        // Session glissante : tant qu'il travaille, elle se prolonge (au plus une écriture toutes les 30 min)
        if (Number(s.expiresAt) - Date.now() < 6 * 60 * 60 * 1000 && Date.now() - (extendedAt.get(key) || 0) > 30 * 60 * 1000) {
          extendedAt.set(key, Date.now());
          db.collection("founderGate").doc(`session_${uid}`).set({ expiresAt: Date.now() + SESSION_MS }, { merge: true }).catch(() => {});
        }
        return next();
      }
      return res.status(403).json({ error: "Porte Fondateur requise : passe l'énigme pour continuer.", code: "FOUNDER_GATE_REQUIRED" });
    } catch (err: any) {
      // En cas de souci technique interne, on ne bloque pas le Fondateur (les routes gardent leur propre contrôle)
      console.error("[founder-gate/enforcer]", err?.message || err);
      return next();
    }
  };
}

export function registerFounderGateRoutes(app: express.Express, deps: FounderGateDeps) {
  const col = () => deps.getAdminDb()?.collection("founderGate");

  async function getFounder(req: express.Request): Promise<{ uid: string; authTime: number; launchId: string } | null> {
    const auth = await deps.authenticateFirebaseRequest(req);
    if (!auth) return null;
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized || !f.uid) return null;
    // auth_time sert à distinguer les connexions (le piège et la session sont liés à UNE connexion)
    let authTime = 0;
    try {
      const token = String(req.headers.authorization || "").slice(7).trim();
      const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64").toString("utf8"));
      authTime = Number(payload.auth_time) || 0;
    } catch { /* sans gravité */ }
    // launchId : identifiant tiré au hasard à chaque ouverture de l'application. Fermer puis rouvrir l'application = nouvelle énigme.
    const launchId = String(req.headers["x-gate-launch"] || "").replace(/[^A-Za-z0-9-]/g, "").slice(0, 64);
    return { uid: f.uid, authTime, launchId };
  }

  async function loadConfig() {
    const snap = await col().doc("config").get();
    return snap.exists ? (snap.data() as any) : null;
  }
  async function loadSession(uid: string) {
    const snap = await col().doc(`session_${uid}`).get();
    return snap.exists ? (snap.data() as any) : null;
  }
  const sessionValid = (s: any, authTime: number) => Boolean(s && s.authTime === authTime && Number(s.expiresAt) > Date.now());

  function shuffled<T>(arr: T[]): T[] {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = crypto.randomInt(0, i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  app.get("/api/founder-gate/status", async (req, res) => {
    try {
      if (!deps.getAdminDb()) return res.json({ armed: false });
      const founder = await getFounder(req);
      if (!founder) return res.status(404).json({ error: "Introuvable." });
      const config = await loadConfig();
      const configured = Boolean(config?.secretHash);
      const setupOpen = !configured && isSetupOpen();
      const armed = configured && !isGateDisabledByEnv();
      const session = await loadSession(founder.uid);
      const valid = sessionValid(session, founder.authTime);
      const trapped = Boolean(valid && session.trapped);
      const passed = Boolean(valid && session.passed && session.launchId === founder.launchId);
      // Énigme déjà choisie pour cette connexion : on ne montre que celle-là (aucun retour en arrière)
      const choiceSnap = armed && !passed ? await col().doc(`choice_${founder.uid}`).get() : null;
      const choice: any = choiceSnap && choiceSnap.exists ? choiceSnap.data() : null;
      const choiceLabel: string | null = choice && choice.authTime === founder.authTime ? String(choice.label || choice.riddleId || "") : null;
      const choiceContent = choiceLabel ? riddleById(String(choice.contentId || choice.riddleId || choiceLabel)) : null;
      const chosenId: string | null = choiceLabel && LABELS.includes(choiceLabel) && choiceContent ? choiceLabel : null;
      let shownRiddles: Array<{ id: string; text: string }> = [];
      if (armed && !passed) {
        if (chosenId && choiceContent) {
          shownRiddles = [{ id: chosenId, text: choiceContent.text }];
        } else {
          // Nouvelle répartition au hasard du contenu entre A, B et C, mémorisée pour que le choix colle à ce qui est affiché
          const order = shuffled(FOUNDER_RIDDLES.map((r) => r.id));
          await col().doc(`perm_${founder.uid}`).set({ authTime: founder.authTime, order, at: Date.now() });
          shownRiddles = LABELS.map((label, i) => ({ id: label, text: riddleById(order[i])!.text }));
        }
      }
      return res.json({
        armed,
        configured,
        setupOpen,
        passed,
        trapped,
        chosenId,
        riddles: shownRiddles,
      });
    } catch (err: any) {
      console.error("[founder-gate/status]", err?.message || err);
      return res.status(500).json({ error: "Erreur serveur." });
    }
  });

  // Verrouillage : quand le Fondateur quitte le tableau, la porte se referme (l'énigme sera redemandée à l'entrée suivante)
  app.post("/api/founder-gate/lock", async (req, res) => {
    try {
      const founder = await getFounder(req);
      if (!founder) return res.status(404).json({ error: "Introuvable." });
      const session = await loadSession(founder.uid);
      if (sessionValid(session, founder.authTime) && session.trapped && req.body?.clearTrap === true) {
        // « Retour » depuis le faux tableau : on revient aux énigmes
        await col().doc(`session_${founder.uid}`).set({ authTime: founder.authTime, passed: false, trapped: false, launchId: "", expiresAt: session.expiresAt, at: new Date().toISOString() });
        await col().doc(`choice_${founder.uid}`).set({ authTime: 0 });
      } else if (sessionValid(session, founder.authTime) && session.passed) {
        await col().doc(`session_${founder.uid}`).set({ authTime: founder.authTime, passed: false, trapped: Boolean(session.trapped), launchId: "", expiresAt: session.expiresAt, at: new Date().toISOString() });
        await col().doc(`choice_${founder.uid}`).set({ authTime: 0 });
      }
      return res.json({ ok: true });
    } catch (err: any) {
      console.error("[founder-gate/lock]", err?.message || err);
      return res.status(500).json({ error: "Erreur serveur." });
    }
  });

  // Choix de l'énigme : définitif pour cette connexion tant que l'énigme n'est pas résolue
  app.post("/api/founder-gate/choose", async (req, res) => {
    try {
      const founder = await getFounder(req);
      if (!founder) return res.status(404).json({ error: "Introuvable." });
      const config = await loadConfig();
      if (!config?.secretHash || isGateDisabledByEnv()) return res.json({ ok: true, riddle: null });
      const wanted = String(req.body?.riddleId || "");
      const ref = col().doc(`choice_${founder.uid}`);
      const snap = await ref.get();
      let choice: any = snap.exists ? snap.data() : null;
      const existingLabel = choice && choice.authTime === founder.authTime ? String(choice.label || choice.riddleId || "") : "";
      if (!(existingLabel && LABELS.includes(existingLabel) && riddleById(String(choice.contentId || choice.riddleId || existingLabel)))) {
        const idx = LABELS.indexOf(wanted);
        if (idx < 0) return res.status(400).json({ error: "Énigme inconnue." });
        const permSnap = await col().doc(`perm_${founder.uid}`).get();
        const perm: any = permSnap.exists ? permSnap.data() : null;
        const order: string[] = perm && perm.authTime === founder.authTime && Array.isArray(perm.order) ? perm.order : shuffled(FOUNDER_RIDDLES.map((r) => r.id));
        choice = { authTime: founder.authTime, label: LABELS[idx], contentId: order[idx], at: new Date().toISOString() };
        await ref.set(choice);
      }
      const label = String(choice.label || choice.riddleId);
      const content = riddleById(String(choice.contentId || choice.riddleId || label))!;
      return res.json({ ok: true, riddle: { id: label, text: content.text } });
    } catch (err: any) {
      console.error("[founder-gate/choose]", err?.message || err);
      return res.status(500).json({ error: "Erreur serveur." });
    }
  });

  app.post("/api/founder-gate/attempt", async (req, res) => {
    try {
      const founder = await getFounder(req);
      if (!founder) return res.status(404).json({ error: "Introuvable." });
      const config = await loadConfig();
      if (!config?.secretHash || isGateDisabledByEnv()) return res.json({ ok: true });

      const answerRaw = String(req.body?.answer ?? "");
      const norm = normalizeAnswer(answerRaw);
      if (!norm) return res.status(400).json({ ok: false, error: "Écris ta réponse." });

      const session = await loadSession(founder.uid);
      const valid = sessionValid(session, founder.authTime);
      if (valid && session.trapped) return res.json({ ok: false, trap: true });
      if (valid && session.passed && session.launchId === founder.launchId) return res.json({ ok: true });

      const attemptsRef = col().doc(`attempts_${founder.uid}`);
      const aSnap = await attemptsRef.get();
      let a: any = aSnap.exists ? aSnap.data() : { count: 0, windowStart: Date.now(), lockedUntil: 0 };
      if (Number(a.lockedUntil) > Date.now()) {
        return res.status(429).json({ ok: false, error: "Trop d'essais. Patiente quelques minutes." });
      }
      if (Date.now() - Number(a.windowStart) > WINDOW_MS) a = { count: 0, windowStart: Date.now(), lockedUntil: 0 };

      // 1. La vraie solution d'une énigme = piège
      if (isTrapAnswer(answerRaw)) {
        await col().doc(`session_${founder.uid}`).set({ authTime: founder.authTime, trapped: true, passed: false, expiresAt: Date.now() + 24 * 60 * 60 * 1000, at: new Date().toISOString() });
        await deps.sendAlerts({
          title: "🚨 AfriSOS : piège déclenché",
          body: "Quelqu'un a donné la vraie solution d'une énigme sur ton compte Fondateur. Il voit le faux tableau. Si ce n'est pas toi, change tes mots de passe tout de suite.",
          email: true,
          sms: true,
        });
        return res.json({ ok: false, trap: true });
      }

      // 2. Le mot secret du Fondateur
      const good = safeEqualHex(scryptHash(norm, config.secretSalt), config.secretHash);
      if (good) {
        await col().doc(`session_${founder.uid}`).set({ authTime: founder.authTime, passed: true, trapped: false, launchId: founder.launchId, expiresAt: Date.now() + SESSION_MS, at: new Date().toISOString() });
        await attemptsRef.set({ count: 0, windowStart: Date.now(), lockedUntil: 0 });
        await col().doc(`choice_${founder.uid}`).set({ authTime: 0 });
        return res.json({ ok: true });
      }

      // 3. Mauvaise réponse
      a.count = Number(a.count || 0) + 1;
      if (a.count >= MAX_FAILS) {
        a.lockedUntil = Date.now() + LOCK_MS;
        await attemptsRef.set(a);
        await deps.sendAlerts({
          title: "⚠️ AfriSOS : essais répétés",
          body: `${MAX_FAILS} mauvaises réponses à l'énigme d'accès Fondateur. L'accès est bloqué 10 minutes. Si ce n'est pas toi, vérifie la sécurité de ton compte.`,
          email: true,
          sms: true,
        });
        return res.status(429).json({ ok: false, error: "Trop d'essais. Patiente quelques minutes." });
      }
      await attemptsRef.set(a);
      return res.json({ ok: false, error: "Réponse incorrecte.", remaining: MAX_FAILS - a.count });
    } catch (err: any) {
      console.error("[founder-gate/attempt]", err?.message || err);
      return res.status(500).json({ ok: false, error: "Erreur serveur." });
    }
  });

  // Création du mot secret (une seule fois, seulement quand l'interrupteur Render FOUNDER_GATE_SETUP_OPEN=true est ouvert)
  app.post("/api/founder-gate/setup", async (req, res) => {
    try {
      const founder = await getFounder(req);
      if (!founder) return res.status(404).json({ error: "Introuvable." });
      const config = await loadConfig();
      if (config?.secretHash) return res.status(409).json({ error: "Le mot secret existe déjà." });
      if (!isSetupOpen()) return res.status(403).json({ error: "La configuration est fermée. Ouvre l'interrupteur dans Render." });
      const norm = normalizeAnswer(req.body?.secret);
      if (norm.length < 6) return res.status(400).json({ error: "Le mot secret doit faire au moins 6 caractères." });
      if (isTrapAnswer(norm)) return res.status(400).json({ error: "Ce mot est déjà utilisé comme piège. Choisis-en un autre." });
      const salt = crypto.randomBytes(16).toString("hex");
      const recovery = makeRecoveryCode();
      const recoverySalt = crypto.randomBytes(16).toString("hex");
      await col().doc("config").set({
        secretSalt: salt,
        secretHash: scryptHash(norm, salt),
        recoverySalt,
        recoveryHash: scryptHash(recovery, recoverySalt),
        configuredAt: new Date().toISOString(),
        configuredBy: founder.uid,
      });
      await col().doc(`session_${founder.uid}`).set({ authTime: founder.authTime, passed: true, trapped: false, launchId: founder.launchId, expiresAt: Date.now() + SESSION_MS, at: new Date().toISOString() });
      return res.json({ ok: true, recoveryCode: recovery });
    } catch (err: any) {
      console.error("[founder-gate/setup]", err?.message || err);
      return res.status(500).json({ error: "Erreur serveur." });
    }
  });

  // Secours : le code de secours (noté sur papier) permet de choisir un nouveau mot secret
  app.post("/api/founder-gate/recover", async (req, res) => {
    try {
      const founder = await getFounder(req);
      if (!founder) return res.status(404).json({ error: "Introuvable." });
      const config = await loadConfig();
      if (!config?.recoveryHash) return res.status(409).json({ error: "Rien à récupérer." });
      const attemptsRef = col().doc(`recover_${founder.uid}`);
      const aSnap = await attemptsRef.get();
      let a: any = aSnap.exists ? aSnap.data() : { count: 0, windowStart: Date.now(), lockedUntil: 0 };
      if (Number(a.lockedUntil) > Date.now()) return res.status(429).json({ error: "Trop d'essais. Patiente." });
      if (Date.now() - Number(a.windowStart) > WINDOW_MS) a = { count: 0, windowStart: Date.now(), lockedUntil: 0 };
      const code = String(req.body?.recoveryCode ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      const formatted = code.match(/.{1,5}/g)?.join("-") || "";
      const ok = safeEqualHex(scryptHash(formatted, config.recoverySalt), config.recoveryHash);
      if (!ok) {
        a.count = Number(a.count || 0) + 1;
        if (a.count >= MAX_FAILS) {
          a.lockedUntil = Date.now() + LOCK_MS;
          await deps.sendAlerts({ title: "⚠️ AfriSOS : code de secours", body: "Plusieurs mauvais codes de secours Fondateur. Si ce n'est pas toi, vérifie la sécurité de ton compte.", email: true, sms: true });
        }
        await attemptsRef.set(a);
        return res.status(403).json({ error: "Code de secours incorrect." });
      }
      const norm = normalizeAnswer(req.body?.newSecret);
      if (norm.length < 6) return res.status(400).json({ error: "Le mot secret doit faire au moins 6 caractères." });
      if (isTrapAnswer(norm)) return res.status(400).json({ error: "Ce mot est déjà utilisé comme piège. Choisis-en un autre." });
      const salt = crypto.randomBytes(16).toString("hex");
      const recovery = makeRecoveryCode();
      const recoverySalt = crypto.randomBytes(16).toString("hex");
      await col().doc("config").set({
        secretSalt: salt,
        secretHash: scryptHash(norm, salt),
        recoverySalt,
        recoveryHash: scryptHash(recovery, recoverySalt),
        configuredAt: new Date().toISOString(),
        configuredBy: founder.uid,
        recoveredAt: new Date().toISOString(),
      });
      await attemptsRef.set({ count: 0, windowStart: Date.now(), lockedUntil: 0 });
      // Le secours efface aussi le blocage des mauvaises réponses : le Fondateur peut entrer tout de suite avec son nouveau mot
      await col().doc(`attempts_${founder.uid}`).set({ count: 0, windowStart: Date.now(), lockedUntil: 0 });
      await col().doc(`session_${founder.uid}`).set({ authTime: founder.authTime, passed: true, trapped: false, launchId: founder.launchId, expiresAt: Date.now() + SESSION_MS, at: new Date().toISOString() });
      await deps.sendAlerts({ title: "🔑 AfriSOS : mot secret refait", body: "Le mot secret Fondateur vient d'être changé avec le code de secours. Si ce n'est pas toi, agis tout de suite.", email: true, sms: false });
      return res.json({ ok: true, recoveryCode: recovery });
    } catch (err: any) {
      console.error("[founder-gate/recover]", err?.message || err);
      return res.status(500).json({ error: "Erreur serveur." });
    }
  });

  // Fausses portes : toute personne connectée qui les touche déclenche les alertes (les robots anonymes sont seulement notés dans les journaux)
  const HONEYPOTS = FOUNDER_HONEYPOTS;
  app.all(HONEYPOTS, async (req, res) => {
    try {
      const hasToken = String(req.headers.authorization || "").startsWith("Bearer ");
      console.warn(`[founder-gate/honeypot] ${req.method} ${req.path} ip=${req.ip} auth=${hasToken}`);
      if (hasToken) {
        await deps.sendAlerts({
          title: "🚨 AfriSOS : fausse porte touchée",
          body: `Une personne connectée a essayé d'ouvrir une fausse route d'administration (${req.path}). C'est un signe d'intrusion.`,
          email: true,
          sms: true,
        });
      }
    } catch { /* sans gravité */ }
    res.status(404).json({ error: "Introuvable." });
  });
}

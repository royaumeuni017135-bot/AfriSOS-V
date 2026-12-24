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
  /** Envoie le code d'entrée à 8 caractères au Fondateur (notification + e-mail, sans délai anti-spam). Renvoie true si au moins un canal a livré. */
  sendLoginCode?: (code: string, founderUid?: string) => Promise<boolean>;
}

// Énigmes SANS SOLUTION : elles donnent l'espoir d'une réponse, mais aucune vraie réponse n'existe.
// La seule « réponse » acceptée est une phrase fixe liée au CONTENU (pas à l'étiquette A/B/C affichée) : c'est un appât
// qui mène au faux écran de code puis au faux tableau. La vraie porte est le mot secret du Fondateur.
export const FOUNDER_RIDDLES: Array<{ id: string; title: string; text: string }> = [
  {
    id: "A",
    title: "Le nombre impossible",
    text: "Trouve le nombre pair dont la moitié est un nombre impair et dont le double est un nombre premier. Il est plus petit que dix. Quand on l'écrit en lettres, il porte le nom d'un jour de la semaine. Donne ce nombre.",
  },
  {
    id: "B",
    title: "Le mot sans voyelle",
    text: "Un mot de six lettres se lit de la même façon dans les deux sens. Il ne contient aucune voyelle et c'est le nom d'un arbre de chez nous. Les six lettres sont toutes différentes. Donne ce mot.",
  },
  {
    id: "C",
    title: "L'horloge du village",
    text: "L'horloge du village sonne sept coups en six secondes. Combien de secondes lui faut-il pour sonner quatre coups, sachant qu'elle ne sonne jamais un nombre pair de coups ? Réponds en secondes.",
  },
  {
    id: "D",
    title: "Le nombre miroir",
    text: "Trouve un nombre à trois chiffres, multiple de 9, dont la somme des chiffres est 10 et qui se lit pareil de gauche à droite et de droite à gauche. Donne ce nombre.",
  },
  {
    id: "E",
    title: "Les mangues du marché",
    text: "Koffi, Awa et Moussa ont ensemble 30 mangues. Koffi en a deux fois plus qu'Awa, Awa en a deux fois plus que Moussa, et Moussa en a plus de quatre. Combien Koffi en a-t-il ?",
  },
  {
    id: "F",
    title: "La cour du fermier",
    text: "Dans une cour, il y a des poules et des chèvres : 15 têtes et 47 pattes en tout, avec plus de chèvres que de poules. Combien y a-t-il de chèvres ?",
  },
  {
    id: "G",
    title: "Les deux premiers",
    text: "Deux nombres premiers ont pour somme 27 et leur produit est inférieur à 100. Donne le plus grand des deux.",
  },
  {
    id: "H",
    title: "Les deux trains",
    text: "Un train quitte la gare à 8 h et roule à 60 km/h. Un second train quitte la même gare à 9 h, sur la même voie, lui aussi à 60 km/h. À quelle heure le second rattrape-t-il le premier ?",
  },
  {
    id: "I",
    title: "Les deux chiffres",
    text: "Trouve le nombre à deux chiffres égal à trois fois la somme de ses chiffres, dont le chiffre des unités est le double de celui des dizaines. Donne ce nombre.",
  },
  {
    id: "J",
    title: "Les sacs de riz",
    text: "Un marchand achète 3 sacs de riz pour 4 500 F au total, puis les revend 1 500 F pièce. Il dit avoir gagné exactement 600 F. Combien de sacs a-t-il vendus ?",
  },
  {
    id: "K",
    title: "Trois voisins",
    text: "La somme de trois entiers qui se suivent est égale à 100. Quel est le plus petit des trois ?",
  },
];

/** Phrase-appât fixe attachée au contenu : « sans solution énigme A » (ou B, C), peu importe l'étiquette affichée. */
export const decoyPhraseFor = (contentId: string) => `sanssolutionenigme${String(contentId).toLowerCase()}`;
/** Écrit sans accents, espaces ni ponctuation : « Sans solution : énigme A » vaut « sans solution énigme a ». */
export const squashAnswer = (raw: unknown) => normalizeAnswer(raw).replace(/[^a-z0-9]/g, "");

/** Code appât à 10 chiffres calculé à partir de la phrase-appât (rang des lettres A=1…Z=26, additionné par colonne de 10, dernier chiffre gardé). */
export function decoyCodeFor(contentId: string): string {
  const letters = decoyPhraseFor(contentId).split("").filter((c) => /[a-z]/.test(c));
  const sums = new Array(10).fill(0);
  letters.forEach((c, i) => { sums[i % 10] += c.charCodeAt(0) - 96; });
  return sums.map((n) => String(n % 10)).join("");
}
export const DECOY_CODE_HINT = "Code d'accès à 10 chiffres. Écris ta réponse sans espaces et remplace chaque lettre par son rang (A=1 … Z=26). Additionne les rangs de la 1re, 11e, 21e… lettre pour le 1er chiffre, de la 2e, 12e… pour le 2e, et ainsi de suite jusqu'au 10e. Garde seulement le dernier chiffre de chaque somme.";

// Les étiquettes A, B, C restent FIXES à l'écran ; c'est le CONTENU qui tourne entre elles à chaque affichage.
const LABELS = ["A", "B", "C"];
const riddleById = (id: string) => FOUNDER_RIDDLES.find((r) => r.id === id);

export function normalizeAnswer(raw: unknown): string {
  return String(raw ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .slice(0, 120);
}
/** Vrai si la réponse est une phrase-appât de n'importe quelle énigme (interdit comme mot secret). */
export const isDecoyPhrase = (raw: unknown): boolean => FOUNDER_RIDDLES.some((r) => squashAnswer(raw) === decoyPhraseFor(r.id));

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

/** Version de la porte : le mot secret de l'ancienne version (énigmes avec solutions) est ignoré, le Fondateur en crée un nouveau. */
export const GATE_VERSION = 2;
const hasValidConfig = (c: any) => Boolean(c && c.secretHash && Number(c.version) === GATE_VERSION);
const CODE_TTL_MS = 2 * 60 * 1000;
const CODE_MAX_TRIES = 5;
const isCodeDisabledByEnv = () => String(process.env.FOUNDER_GATE_CODE || "").toLowerCase() === "off";
function makeLoginCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 8; i++) out += alphabet[crypto.randomInt(0, alphabet.length)];
  return out;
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
      armed = hasValidConfig(snap && snap.exists ? snap.data() : null);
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
      const configured = hasValidConfig(config);
      const setupOpen = !configured && isSetupOpen();
      const armed = configured && !isGateDisabledByEnv();
      const session = await loadSession(founder.uid);
      const valid = sessionValid(session, founder.authTime);
      const trapped = Boolean(valid && session.trapped);
      const passed = Boolean(valid && session.passed && session.launchId === founder.launchId);
      // Étape « code » : mot secret juste (code reçu) ou appât (faux code à 10 chiffres). Même réponse côté navigateur pour l'intrus.
      const stage: string | null = valid && !passed && !trapped && (session.stage === "code" || session.stage === "decoy") && session.launchId === founder.launchId ? String(session.stage) : null;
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
        riddles: stage ? [] : shownRiddles,
        ...(stage ? { codeStep: { kind: stage === "decoy" ? "digits10" : "chars8", ...(stage === "decoy" ? { hint: DECOY_CODE_HINT } : {}) } } : {}),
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
      if (!hasValidConfig(config) || isGateDisabledByEnv()) return res.json({ ok: true, riddle: null });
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
      if (!hasValidConfig(config) || isGateDisabledByEnv()) return res.json({ ok: true });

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

      const choiceSnap2 = await col().doc(`choice_${founder.uid}`).get();
      const choice2: any = choiceSnap2.exists ? choiceSnap2.data() : null;
      const contentId = choice2 && choice2.authTime === founder.authTime ? String(choice2.contentId || choice2.riddleId || "") : "";
      const squashed = squashAnswer(answerRaw);

      // 1. Appât : la phrase « sans solution énigme X » liée au CONTENU affiché → faux écran de code (10 chiffres)
      if (contentId && squashed === decoyPhraseFor(contentId)) {
        await col().doc(`session_${founder.uid}`).set({ authTime: founder.authTime, passed: false, trapped: false, stage: "decoy", decoyContent: contentId, launchId: founder.launchId, expiresAt: Date.now() + SESSION_MS, at: new Date().toISOString() });
        await deps.sendAlerts({
          title: "⚠️ AfriSOS : appât touché",
          body: `Quelqu'un a donné la phrase-appât de l'énigme (contenu ${contentId}) sur ton compte Fondateur. Il est maintenant devant le faux écran de code. Si ce n'est pas toi, surveille ton compte.`,
          email: true,
          sms: false,
        });
        return res.json({ ok: false, next: "code", codeStep: { kind: "digits10", hint: DECOY_CODE_HINT } });
      }

      // 2. Le mot secret du Fondateur → code à 8 caractères envoyé au Fondateur (deuxième clé)
      const good = safeEqualHex(scryptHash(norm, config.secretSalt), config.secretHash);
      if (good) {
        await attemptsRef.set({ count: 0, windowStart: Date.now(), lockedUntil: 0 });
        await col().doc(`choice_${founder.uid}`).set({ authTime: 0 });
        // Anti-doublon : si un code vient d'être envoyé (double clic, nouvel essai immédiat), on ne renvoie pas un 2e code
        // qui rendrait le premier invalide. Le code déjà envoyé reste valable.
        let recentCode: any = null;
        try { const rc = await col().doc(`code_${founder.uid}`).get(); recentCode = rc.exists ? rc.data() : null; } catch { /* sans effet */ }
        if (!isCodeDisabledByEnv() && deps.sendLoginCode && recentCode && recentCode.authTime === founder.authTime && Date.now() - Number(recentCode.sentAt || 0) < 20_000 && Date.now() < Number(recentCode.expiresAt || 0)) {
          await col().doc(`session_${founder.uid}`).set({ authTime: founder.authTime, passed: false, trapped: false, stage: "code", launchId: founder.launchId, expiresAt: Date.now() + SESSION_MS, at: new Date().toISOString() });
          return res.json({ ok: false, next: "code", codeStep: { kind: "chars8" } });
        }
        if (!isCodeDisabledByEnv() && deps.sendLoginCode) {
          const code = makeLoginCode();
          let delivered = false;
          try { delivered = await deps.sendLoginCode(code, founder.uid); } catch { delivered = false; }
          if (delivered) {
            const cs = crypto.randomBytes(16).toString("hex");
            await col().doc(`code_${founder.uid}`).set({ authTime: founder.authTime, salt: cs, hash: scryptHash(code, cs), expiresAt: Date.now() + CODE_TTL_MS, tries: 0, sentAt: Date.now() });
            await col().doc(`session_${founder.uid}`).set({ authTime: founder.authTime, passed: false, trapped: false, stage: "code", launchId: founder.launchId, expiresAt: Date.now() + SESSION_MS, at: new Date().toISOString() });
            return res.json({ ok: false, next: "code", codeStep: { kind: "chars8" } });
          }
          // Aucun canal n'a pu livrer le code : on ne ferme pas la porte au Fondateur (mot secret juste), mais on le note
          console.error("[founder-gate] code d'entrée non livré : accès accordé avec le seul mot secret");
        }
        await col().doc(`session_${founder.uid}`).set({ authTime: founder.authTime, passed: true, trapped: false, launchId: founder.launchId, expiresAt: Date.now() + SESSION_MS, at: new Date().toISOString() });
        return res.json({ ok: true });
      }

      // 3. Mauvaise réponse
      a.count = Number(a.count || 0) + 1;
      if (a.count >= MAX_FAILS) {
        a.lockedUntil = Date.now() + LOCK_MS;
        await attemptsRef.set(a);
        await deps.sendAlerts({
          title: "⚠️ AfriSOS : essais répétés",
          body: `${MAX_FAILS} mauvaises réponses à l'énigme d'accès Fondateur (dernière tentative : « ${answerRaw.slice(0, 60)} », énigme ${contentId || "?"}). L'accès est bloqué 10 minutes. Si ce n'est pas toi, vérifie la sécurité de ton compte.`,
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

  // Étape « code » : vrai code à 8 caractères reçu par le Fondateur, ou faux code à 10 chiffres de l'appât
  app.post("/api/founder-gate/code", async (req, res) => {
    try {
      const founder = await getFounder(req);
      if (!founder) return res.status(404).json({ error: "Introuvable." });
      const session = await loadSession(founder.uid);
      if (!sessionValid(session, founder.authTime) || session.launchId !== founder.launchId || (session.stage !== "code" && session.stage !== "decoy")) {
        return res.status(409).json({ ok: false, error: "Recommence depuis l'énigme." });
      }
      const attemptsRef = col().doc(`attempts_${founder.uid}`);
      const aSnap = await attemptsRef.get();
      let a: any = aSnap.exists ? aSnap.data() : { count: 0, windowStart: Date.now(), lockedUntil: 0 };
      if (Number(a.lockedUntil) > Date.now()) return res.status(429).json({ ok: false, error: "Trop d'essais. Patiente quelques minutes." });
      if (Date.now() - Number(a.windowStart) > WINDOW_MS) a = { count: 0, windowStart: Date.now(), lockedUntil: 0 };
      const raw = String(req.body?.code ?? "");

      if (session.stage === "decoy") {
        const digits = raw.replace(/\D/g, "");
        if (digits === decoyCodeFor(String(session.decoyContent || ""))) {
          await col().doc(`session_${founder.uid}`).set({ authTime: founder.authTime, trapped: true, passed: false, stage: "", expiresAt: Date.now() + 24 * 60 * 60 * 1000, at: new Date().toISOString() });
          await deps.sendAlerts({
            title: "🚨 AfriSOS : piège déclenché",
            body: "Quelqu'un a trouvé le faux code et voit maintenant le faux tableau Fondateur. Si ce n'est pas toi, change tes mots de passe tout de suite.",
            email: true,
            sms: true,
          });
          return res.json({ ok: false, trap: true });
        }
        a.count = Number(a.count || 0) + 1;
        if (a.count >= MAX_FAILS) {
          a.lockedUntil = Date.now() + LOCK_MS;
          await attemptsRef.set(a);
          await deps.sendAlerts({ title: "⚠️ AfriSOS : faux code répété", body: `${MAX_FAILS} mauvais codes sur le faux écran (code tenté : « ${raw.slice(0, 20)} »). Accès bloqué 10 minutes.`, email: true, sms: false });
          return res.status(429).json({ ok: false, error: "Trop d'essais. Patiente quelques minutes." });
        }
        await attemptsRef.set(a);
        return res.json({ ok: false, error: "Code incorrect.", remaining: MAX_FAILS - a.count });
      }

      // Vrai code
      const codeRef = col().doc(`code_${founder.uid}`);
      const cSnap = await codeRef.get();
      const c: any = cSnap.exists ? cSnap.data() : null;
      if (!c || c.authTime !== founder.authTime || Number(c.expiresAt) < Date.now()) {
        return res.status(410).json({ ok: false, expired: true, error: "Code expiré. Demande un nouveau code." });
      }
      const entered = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (entered.length === 8 && safeEqualHex(scryptHash(entered, c.salt), c.hash)) {
        await codeRef.set({ authTime: 0 });
        await col().doc(`session_${founder.uid}`).set({ authTime: founder.authTime, passed: true, trapped: false, stage: "", launchId: founder.launchId, expiresAt: Date.now() + SESSION_MS, at: new Date().toISOString() });
        await attemptsRef.set({ count: 0, windowStart: Date.now(), lockedUntil: 0 });
        return res.json({ ok: true });
      }
      const tries = Number(c.tries || 0) + 1;
      if (tries >= CODE_MAX_TRIES) {
        await codeRef.set({ authTime: 0 });
        await col().doc(`session_${founder.uid}`).set({ authTime: founder.authTime, passed: false, trapped: false, stage: "", launchId: "", expiresAt: Date.now() + SESSION_MS, at: new Date().toISOString() });
        a.lockedUntil = Date.now() + LOCK_MS;
        await attemptsRef.set(a);
        await deps.sendAlerts({
          title: "🚨 AfriSOS : ton mot secret est connu !",
          body: "Quelqu'un a donné ton vrai mot secret mais n'a pas le code envoyé. Il est bloqué. Change ton mot secret (code de secours) et tes mots de passe tout de suite.",
          email: true,
          sms: true,
        });
        return res.status(429).json({ ok: false, error: "Trop d'essais. Recommence plus tard." });
      }
      await codeRef.set({ tries }, { merge: true });
      return res.json({ ok: false, error: "Code incorrect.", remaining: CODE_MAX_TRIES - tries });
    } catch (err: any) {
      console.error("[founder-gate/code]", err?.message || err);
      return res.status(500).json({ ok: false, error: "Erreur serveur." });
    }
  });

  // Renvoyer un nouveau code (au plus un toutes les 30 secondes)
  app.post("/api/founder-gate/code/resend", async (req, res) => {
    try {
      const founder = await getFounder(req);
      if (!founder) return res.status(404).json({ error: "Introuvable." });
      const session = await loadSession(founder.uid);
      if (!sessionValid(session, founder.authTime) || session.stage !== "code" || session.launchId !== founder.launchId || !deps.sendLoginCode) {
        return res.status(409).json({ ok: false, error: "Rien à renvoyer." });
      }
      const codeRef = col().doc(`code_${founder.uid}`);
      const cSnap = await codeRef.get();
      const prev: any = cSnap.exists ? cSnap.data() : null;
      if (prev && Date.now() - Number(prev.sentAt || 0) < 30_000) return res.status(429).json({ ok: false, error: "Patiente quelques secondes avant de redemander." });
      const code = makeLoginCode();
      let delivered = false;
      try { delivered = await deps.sendLoginCode(code, founder.uid); } catch { delivered = false; }
      if (!delivered) return res.status(503).json({ ok: false, error: "Envoi impossible pour le moment." });
      const cs = crypto.randomBytes(16).toString("hex");
      await codeRef.set({ authTime: founder.authTime, salt: cs, hash: scryptHash(code, cs), expiresAt: Date.now() + CODE_TTL_MS, tries: 0, sentAt: Date.now() });
      return res.json({ ok: true });
    } catch (err: any) {
      console.error("[founder-gate/code/resend]", err?.message || err);
      return res.status(500).json({ ok: false, error: "Erreur serveur." });
    }
  });

  // Création du mot secret (une seule fois, seulement quand l'interrupteur Render FOUNDER_GATE_SETUP_OPEN=true est ouvert)
  app.post("/api/founder-gate/setup", async (req, res) => {
    try {
      const founder = await getFounder(req);
      if (!founder) return res.status(404).json({ error: "Introuvable." });
      const config = await loadConfig();
      if (hasValidConfig(config)) return res.status(409).json({ error: "Le mot secret existe déjà." });
      if (!isSetupOpen()) return res.status(403).json({ error: "La configuration est fermée. Ouvre l'interrupteur dans Render." });
      const norm = normalizeAnswer(req.body?.secret);
      if (norm.length < 6) return res.status(400).json({ error: "Le mot secret doit faire au moins 6 caractères." });
      if (isDecoyPhrase(norm)) return res.status(400).json({ error: "Ce mot est déjà utilisé comme piège. Choisis-en un autre." });
      const salt = crypto.randomBytes(16).toString("hex");
      const recovery = makeRecoveryCode();
      const recoverySalt = crypto.randomBytes(16).toString("hex");
      await col().doc("config").set({
        secretSalt: salt,
        secretHash: scryptHash(norm, salt),
        recoverySalt,
        recoveryHash: scryptHash(recovery, recoverySalt),
        version: GATE_VERSION,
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
      if (isDecoyPhrase(norm)) return res.status(400).json({ error: "Ce mot est déjà utilisé comme piège. Choisis-en un autre." });
      const salt = crypto.randomBytes(16).toString("hex");
      const recovery = makeRecoveryCode();
      const recoverySalt = crypto.randomBytes(16).toString("hex");
      await col().doc("config").set({
        secretSalt: salt,
        secretHash: scryptHash(norm, salt),
        recoverySalt,
        recoveryHash: scryptHash(recovery, recoverySalt),
        version: GATE_VERSION,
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

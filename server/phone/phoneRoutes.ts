import type { Express } from "express";
import crypto from "crypto";
import { publicErrorMessage } from "../security/publicError";
import { smsBlockedReason, userMessageFor } from "../sms/smsGuard";
import { handleUssd, hashPhoneNumber, getPhoneLast3, hashOtp } from "../ussd/menuEngine";

/**
 * Simulateur USSD du Fondateur, connexion par téléphone (OTP) et liaison / déliaison du numéro.
 * Déplacé tel quel depuis server.ts (aucun changement de comportement).
 */
export interface PhoneDeps {
  getAdminDb: () => any;
  getAdminAuth: () => any;
  getActiveEngineConfig: () => any;
  authenticateFirebaseRequest: (req: any) => Promise<any>;
  verifyFounderAuth: (req: any) => Promise<any>;
  consumeFirestoreRateLimit: (...args: any[]) => Promise<any>;
  getClientIpAddress: (req: any) => string;
  normalizeCiPhone: (raw: string) => string;
  normalizePhoneNumber: (phone: string) => string;
  rejectIfEmailUnverified: (...args: any[]) => boolean;
  sendOtpBySms: (...args: any[]) => Promise<{ sent: boolean; reason?: string }>;
}

export function registerPhoneRoutes(app: Express, deps: PhoneDeps) {
  const { authenticateFirebaseRequest, verifyFounderAuth, consumeFirestoreRateLimit, getClientIpAddress, normalizeCiPhone, normalizePhoneNumber, rejectIfEmailUnverified, sendOtpBySms } = deps;

  app.post("/api/founder/ussd/simulate", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const adminAuth = deps.getAdminAuth();
    const auth = await verifyFounderAuth(req);
    if (!auth.authorized) {
      res.status(403).json({ error: auth.error || "403 Forbidden: Accès réservé au Fondateur." });
      return;
    }

    const { sessionId, phoneNumber, input } = req.body;
    const phone = (phoneNumber || "+2250700000000").trim();
    const effectiveSessionId = sessionId || `sim_${Date.now()}`;
    const isDryRun = true; // Forcé côté serveur, ignore totalement le champ du client

    try {
      const result = await handleUssd({
        sessionId: effectiveSessionId,
        phone,
        input: input || "",
        dryRun: isDryRun,
        db: adminDb || undefined
      });

      return res.json({
        success: true,
        sessionId: effectiveSessionId,
        response: result.text,
        endSession: result.endSession,
        dryRun: true,
        phoneLast3: getPhoneLast3(phone)
      });
    } catch (err: any) {
      console.error("[Founder USSD Simulate] Erreur:", err);
      return res.status(500).json({ success: false, error: "SIMULATION_ERROR", message: publicErrorMessage(err) });
    }
  });

  // ─── Lier un numéro (profil) : réservé au Fondateur tant que l'interrupteur « Lier un numéro » n'est pas activé ───
  async function phoneLinkAllowed(req: any): Promise<boolean> {
    const adminDb = deps.getAdminDb();
    try {
      if (adminDb) {
        const snap = await adminDb.collection("publicConfig").doc("system").get();
        if (snap.exists && snap.data()?.phoneLinkEnabled === true) return true;
      }
      return (await verifyFounderAuth(req)).authorized === true;
    } catch {
      return false;
    }
  }
  const PHONE_LINK_OFF = { success: false, error: "FEATURE_OFF", message: "Cette option n'est pas encore disponible." };

  // ─── Connexion par téléphone : code envoyé par Orange (commandée par l'interrupteur « Connexion Téléphone ») ───
  async function isPhoneLoginEnabledServer(): Promise<boolean> {
    const adminDb = deps.getAdminDb();
    try {
      if (!adminDb) return false;
      const snap = await adminDb.collection("publicConfig").doc("system").get();
      return Boolean(snap.exists && snap.data()?.phoneLoginEnabled === true);
    } catch {
      return false;
    }
  }

  app.post("/api/auth/phone/request", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const adminAuth = deps.getAdminAuth();
    try {
      if (!(await isPhoneLoginEnabledServer())) {
        return res.status(403).json({ success: false, error: "PHONE_LOGIN_DISABLED", message: "La connexion par téléphone est désactivée." });
      }
      const raw = String(req.body?.phone || "");
      const phone = normalizeCiPhone(raw);
      if (!/^\+225\d{10}$/.test(phone)) {
        return res.status(400).json({ success: false, error: "INVALID_PHONE", message: "Numéro ivoirien invalide (+225 suivi de 10 chiffres)." });
      }
      const phoneHash = hashPhoneNumber(phone);
      // Garde SMS (SMS_LIVE, plafond du jour, pause « solde insuffisant ») : vérifié AVANT tout envoi, sans consommer les limites de la personne.
      const otpBlock = await smsBlockedReason({ db: adminDb }, "OTP");
      if (otpBlock) {
        return res.status(200).json({ success: false, error: "SMS_UNAVAILABLE", message: `${userMessageFor("échec", otpBlock)} Réessaie plus tard.` });
      }
      // Limites AVANT envoi : par IP, par numéro, par appareil (heure + jour)
      const rawDevice = String(req.body?.deviceId || "");
      const deviceId = /^[A-Za-z0-9_-]{16,64}$/.test(rawDevice) ? rawDevice : null;
      const DAY = 24 * 60 * 60 * 1000;
      const limitChecks = await Promise.all([
        consumeFirestoreRateLimit({ scope: "phone_login_req_ip", subject: getClientIpAddress(req), max: 20, windowMs: 60 * 60 * 1000 } as any),
        consumeFirestoreRateLimit({ scope: "phone_login_req_ip_day", subject: getClientIpAddress(req), max: 40, windowMs: DAY } as any),
        consumeFirestoreRateLimit({ scope: "phone_login_req_phone", subject: phoneHash, max: 5, windowMs: 60 * 60 * 1000 } as any),
        consumeFirestoreRateLimit({ scope: "phone_login_req_phone_day", subject: phoneHash, max: 10, windowMs: DAY } as any),
        ...(deviceId ? [
          consumeFirestoreRateLimit({ scope: "phone_login_req_device", subject: deviceId, max: 6, windowMs: 60 * 60 * 1000 } as any),
          consumeFirestoreRateLimit({ scope: "phone_login_req_device_day", subject: deviceId, max: 15, windowMs: DAY } as any),
        ] : []),
      ]);
      if (limitChecks.some((r: any) => !r.allowed)) {
        return res.status(429).json({ success: false, error: "RATE_LIMIT_EXCEEDED", message: "Trop de demandes de code. Réessayez plus tard." });
      }
      if (!adminDb) return res.status(500).json({ success: false, error: "DB_UNAVAILABLE", message: "Service indisponible." });

      const ref = adminDb.collection("phoneLoginChallenges").doc(phoneHash);
      const existing = await ref.get();
      if (existing.exists) {
        const createdMs = new Date(String(existing.data()?.createdAt || 0)).getTime();
        if (Date.now() - createdMs < 60 * 1000) {
          return res.status(429).json({ success: false, error: "COOLDOWN_ACTIVE", message: "Patientez 60 secondes avant de redemander un code." });
        }
      }
      const otp = crypto.randomInt(100000, 1000000).toString();
      const now = Date.now();
      await ref.set({
        otpHash: hashOtp(otp),
        attempts: 0,
        createdAt: new Date(now).toISOString(),
        expiresAt: new Date(now + 5 * 60 * 1000).toISOString()
      });
      const outcome = await sendOtpBySms(phone, otp, { forLogin: true });
      if (!outcome.sent) {
        await ref.delete().catch(() => {});
        // L'application bascule alors sur l'ancien chemin (Firebase) si disponible.
        return res.status(200).json({ success: false, error: "SMS_UNAVAILABLE", message: outcome.reason || "Envoi du SMS indisponible." });
      }
      return res.json({ success: true, expiresInSec: 300, message: "Code envoyé par SMS. Il est valable 5 minutes." });
    } catch (err: any) {
      console.error("[Phone Login Request] Erreur:", err?.message || err);
      return res.status(500).json({ success: false, error: "SERVER_ERROR", message: "Une erreur est survenue. Réessayez." });
    }
  });

  app.post("/api/auth/phone/verify", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const adminAuth = deps.getAdminAuth();
    try {
      if (!(await isPhoneLoginEnabledServer())) {
        return res.status(403).json({ success: false, error: "PHONE_LOGIN_DISABLED", message: "La connexion par téléphone est désactivée." });
      }
      const phone = normalizeCiPhone(String(req.body?.phone || ""));
      const code = String(req.body?.code || "").trim();
      if (!/^\+225\d{10}$/.test(phone) || !/^\d{6}$/.test(code)) {
        return res.status(400).json({ success: false, error: "INVALID_INPUT", message: "Numéro ou code invalide." });
      }
      const ipRl = await consumeFirestoreRateLimit({ scope: "phone_login_verify_ip", subject: getClientIpAddress(req), max: 40, windowMs: 60 * 60 * 1000 } as any);
      if (!ipRl.allowed) {
        return res.status(429).json({ success: false, error: "RATE_LIMIT_EXCEEDED", message: "Trop de tentatives. Réessayez plus tard." });
      }
      if (!adminDb || !adminAuth) return res.status(500).json({ success: false, error: "AUTH_UNAVAILABLE", message: "Service indisponible." });

      const phoneHash = hashPhoneNumber(phone);
      const ref = adminDb.collection("phoneLoginChallenges").doc(phoneHash);
      const verdict: "OK" | "NONE" | "EXPIRED" | "TOO_MANY" | "BAD" = await adminDb.runTransaction(async (tx: any) => {
        const snap = await tx.get(ref);
        if (!snap.exists) return "NONE";
        const c: any = snap.data() || {};
        if (new Date(String(c.expiresAt || 0)).getTime() < Date.now()) { tx.delete(ref); return "EXPIRED"; }
        const attempts = Number(c.attempts || 0);
        if (attempts >= 5) { tx.delete(ref); return "TOO_MANY"; }
        const a = Buffer.from(hashOtp(code), "utf8");
        const b = Buffer.from(String(c.otpHash || ""), "utf8");
        const match = a.length === b.length && crypto.timingSafeEqual(a, b);
        if (!match) { tx.update(ref, { attempts: attempts + 1 }); return "BAD"; }
        tx.delete(ref); // code à usage unique
        return "OK";
      });
      if (verdict === "NONE" || verdict === "EXPIRED") {
        return res.status(400).json({ success: false, error: "OTP_EXPIRED", message: "Code expiré ou introuvable. Demandez un nouveau code." });
      }
      if (verdict === "TOO_MANY") {
        return res.status(429).json({ success: false, error: "TOO_MANY_ATTEMPTS", message: "Trop d'essais. Demandez un nouveau code." });
      }
      if (verdict === "BAD") {
        return res.status(400).json({ success: false, error: "INVALID_OTP", message: "Code incorrect." });
      }

      // Code valide : retrouver le compte de ce numéro (anciens comptes Firebase inclus) ou le créer.
      let record: any;
      // Numéro lié (vérifié par SMS) au compte d'une personne : on ouvre CE compte, on n'en crée pas un second.
      try {
        const linkSnap = await adminDb.collection("phoneLinks").doc(phoneHash).get();
        const ld: any = linkSnap.exists ? linkSnap.data() : null;
        if (ld && ld.status === "ACTIVE" && typeof ld.userId === "string" && ld.userId) {
          record = await adminAuth.getUser(ld.userId);
        }
      } catch { record = undefined; }
      try {
        if (!record) record = await adminAuth.getUserByPhoneNumber(phone);
      } catch (e: any) {
        if (e?.code === "auth/user-not-found") {
          record = await adminAuth.createUser({ phoneNumber: phone });
        } else {
          throw e;
        }
      }
      if (record?.disabled) {
        return res.status(403).json({ success: false, error: "ACCOUNT_DISABLED", message: "Ce compte est suspendu." });
      }
      const customToken = await adminAuth.createCustomToken(record.uid);
      return res.json({ success: true, customToken });
    } catch (err: any) {
      console.error("[Phone Login Verify] Erreur:", err?.message || err);
      return res.status(500).json({ success: false, error: "SERVER_ERROR", message: "Une erreur est survenue. Réessayez." });
    }
  });

  // Liaisons citoyennes (utilisateurs authentifiés via token Firebase)

  // Un numéro déjà lié une fois à un compte (même délié depuis) ne peut plus jamais être lié à un AUTRE compte.
  const PHONE_RESERVED_MESSAGE = "Ce numéro a déjà été utilisé sur un autre compte. Il ne peut plus être lié à un autre compte.";
  function isPhoneReservedByOtherAccount(linkData: any, uid: string): boolean {
    return Boolean(linkData && linkData.userId && linkData.userId !== uid);
  }

  app.post("/api/phone/link/request", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const adminAuth = deps.getAdminAuth();
    if (!(await phoneLinkAllowed(req))) return res.status(403).json(PHONE_LINK_OFF);
    const authUser = await authenticateFirebaseRequest(req);
    if (!authUser) {
      return res.status(401).json({ success: false, error: "UNAUTHORIZED", message: "Authentification requise." });
    }
    if (rejectIfEmailUnverified(res, authUser)) return;
    // Le Fondateur n'a aucune limite de demandes de code (le plafond global de SMS par jour reste actif).
    const founderNoLimit = authUser.supremeFounder === true || (await verifyFounderAuth(req)).authorized === true;
    if (!founderNoLimit) {
      try {
        const phoneRl = await consumeFirestoreRateLimit({ scope: "phone_link_request_user", subject: authUser.uid, max: 6, windowMs: 60 * 60 * 1000 } as any);
        if (!phoneRl.allowed) {
          return res.status(429).json({ success: false, error: "RATE_LIMIT_EXCEEDED", message: "Trop de demandes. Réessaie plus tard." });
        }
      } catch {
        return res.status(503).json({ success: false, error: "RATE_LIMIT_UNAVAILABLE", message: "Vérification anti-abus indisponible." });
      }
    }

    const { phone } = req.body;
    if (!phone) {
      return res.status(400).json({ success: false, error: "PHONE_REQUIRED", message: "Numéro de téléphone requis." });
    }

    const normalizedPhone = normalizeCiPhone(String(phone));
    // Sécurité : un SMS n'est envoyé qu'à un numéro ivoirien valide (+225 et 10 chiffres), comme pour la connexion par téléphone.
    if (!/^\+225\d{10}$/.test(normalizedPhone)) {
      return res.status(400).json({ success: false, error: "INVALID_PHONE", message: "Numéro ivoirien invalide (+225 suivi de 10 chiffres)." });
    }
    const phoneHash = hashPhoneNumber(normalizedPhone);
    const phoneLast3 = getPhoneLast3(normalizedPhone);

    if (!adminDb) {
      return res.status(500).json({ success: false, error: "DB_UNAVAILABLE" });
    }

    try {
      const now = Date.now();
      const oneHourAgo = new Date(now - 3600 * 1000).toISOString();
      const sixtySecondsAgo = new Date(now - 60 * 1000).toISOString();

      // Deux égalités seulement (pas d'index composite requis) ; le filtre « dernière heure » se fait ici.
      const challengesAll = await adminDb.collection("otpChallenges")
        .where("userId", "==", authUser.uid)
        .where("phoneHash", "==", phoneHash)
        .get();
      const challengesSnap = { docs: challengesAll.docs.filter((d: any) => String(d.data()?.createdAt || "") >= oneHourAgo) } as { docs: any[]; size?: number };
      challengesSnap.size = challengesSnap.docs.length;

      // Si un défi PENDING créé il y a moins de 60 secondes existe pour ce couple, répondre 429
      const recentPending = challengesSnap.docs.some((doc: any) => {
        const data = doc.data();
        return data.status === "PENDING" && data.createdAt >= sixtySecondsAgo;
      });
      if (recentPending && !founderNoLimit) {
        return res.status(429).json({ success: false, error: "COOLDOWN_ACTIVE", message: "Veuillez patienter 60 secondes avant de demander un nouveau code." });
      }

      // Compte la limite 3/heure sur ces documents (tous statuts)
      if (challengesSnap.size >= 3 && !founderNoLimit) {
        return res.status(429).json({ success: false, error: "RATE_LIMIT_EXCEEDED", message: "Trop de demandes de liaison (maximum 3 par heure)." });
      }

      // Un numéro = un compte : refuser si déjà lié à un autre compte
      const existingLinkSnap = await adminDb.collection("phoneLinks").doc(phoneHash).get();
      if (existingLinkSnap.exists) {
        const linkData = existingLinkSnap.data();
        if (isPhoneReservedByOtherAccount(linkData, authUser.uid)) {
          return res.status(400).json({ success: false, error: "PHONE_ALREADY_LINKED", message: PHONE_RESERVED_MESSAGE });
        }
      }

      // Créer un otpChallenge (6 chiffres, haché, 5 min) - chaque demande crée un nouveau document
      const testOtp = crypto.randomInt(100000, 1000000).toString();
      const otpHash = hashOtp(testOtp);
      const expiresAt = new Date(now + 5 * 60 * 1000).toISOString();
      const challengeId = `${authUser.uid}_${phoneHash}_${now}`;

      await adminDb.collection("otpChallenges").doc(challengeId).set({
        phoneHash,
        userId: authUser.uid,
        otpHash,
        attempts: 0,
        expiresAt,
        status: "PENDING",
        createdAt: new Date(now).toISOString()
      });

      const founderAuth = await verifyFounderAuth(req);
      const isFounder = founderAuth.authorized;
      const isTestNumber = deps.getActiveEngineConfig().otpTestNumbers && deps.getActiveEngineConfig().otpTestNumbers.includes(normalizedPhone);

      if (isFounder && isTestNumber) {
        return res.json({
          success: true,
          phoneHash,
          phoneLast3,
          testOtp,
          expiresAt,
          message: "Code OTP généré (mode test fondateur)."
        });
      } else {
        const smsOutcome = await sendOtpBySms(normalizedPhone, testOtp, { forLogin: true });
        if (!smsOutcome.sent) {
          // Aucun SMS parti : on supprime le défi pour ne pas consommer la limite horaire du citoyen
          await adminDb.collection("otpChallenges").doc(challengeId).delete().catch(() => {});
          return res.status(200).json({
            success: false,
            error: "SMS_UNAVAILABLE",
            phoneLast3,
            message: smsOutcome.reason || "La vérification par SMS n'est pas encore disponible."
          });
        }
        return res.json({
          success: true,
          phoneHash,
          phoneLast3,
          smsSent: true,
          message: "Code envoyé par SMS. Il est valable 5 minutes."
        });
      }
    } catch (err: any) {
      console.error("[Phone Link Request] Erreur:", err);
      return res.status(500).json({ success: false, error: "SERVER_ERROR", message: publicErrorMessage(err) });
    }
  });

  app.post("/api/phone/link/verify", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const adminAuth = deps.getAdminAuth();
    if (!(await phoneLinkAllowed(req))) return res.status(403).json(PHONE_LINK_OFF);
    const authUser = await authenticateFirebaseRequest(req);
    if (!authUser) {
      return res.status(401).json({ success: false, error: "UNAUTHORIZED", message: "Authentification requise." });
    }

    // Anti-devinette : plafond par compte, en plus des 5 essais par code.
    try {
      const vRl = await consumeFirestoreRateLimit({ scope: "phone_link_verify_user", subject: authUser.uid, max: 20, windowMs: 60 * 60 * 1000 } as any);
      if (!vRl.allowed) return res.status(429).json({ success: false, error: "RATE_LIMIT_EXCEEDED", message: "Trop de tentatives. Réessaie plus tard." });
    } catch {
      return res.status(503).json({ success: false, error: "RATE_LIMIT_UNAVAILABLE", message: "Vérification anti-abus indisponible." });
    }

    const { phone, code } = req.body;
    if (!phone || !code) {
      return res.status(400).json({ success: false, error: "PARAMS_MISSING", message: "Numéro et code OTP requis." });
    }

    const normalizedPhone = normalizeCiPhone(String(phone));
    const phoneHash = hashPhoneNumber(normalizedPhone);
    const phoneLast3 = getPhoneLast3(normalizedPhone);
    const cleanOtp = String(code).trim();

    if (!adminDb) {
      return res.status(500).json({ success: false, error: "DB_UNAVAILABLE" });
    }

    try {
      // Un numéro = un compte
      const existingLinkSnap = await adminDb.collection("phoneLinks").doc(phoneHash).get();
      if (existingLinkSnap.exists) {
        const linkData = existingLinkSnap.data();
        if (isPhoneReservedByOtherAccount(linkData, authUser.uid)) {
          return res.status(400).json({ success: false, error: "PHONE_ALREADY_LINKED", message: PHONE_RESERVED_MESSAGE });
        }
      }

      // Cherche le dernier défi PENDING de CET utilisateur pour ce numéro
      // Deux égalités seulement (pas d'index composite requis) ; filtre et tri faits ici.
      const challengesSnap = await adminDb.collection("otpChallenges")
        .where("userId", "==", authUser.uid)
        .where("phoneHash", "==", phoneHash)
        .get();

      const linkChallengeDoc = challengesSnap.docs
        .filter((d: any) => d.data()?.status === "PENDING" && d.data()?.purpose !== "UNLINK")
        .sort((a: any, b: any) => String(b.data()?.createdAt || "").localeCompare(String(a.data()?.createdAt || "")))[0];
      if (!linkChallengeDoc) {
        return res.status(404).json({ success: false, error: "NO_PENDING_CHALLENGE", message: "Aucun défi OTP en cours pour ce numéro." });
      }

      const challengeDoc = linkChallengeDoc;
      const challenge = challengeDoc.data() as any;
      const challengeRef = challengeDoc.ref;

      const now = Date.now();
      const isExpired = new Date(challenge.expiresAt).getTime() < now;

      if (isExpired) {
        await challengeRef.update({ status: "EXPIRED" });
        return res.status(400).json({ success: false, error: "OTP_EXPIRED", message: "Ce code OTP a expiré." });
      }

      const currentAttempts = challenge.attempts || 0;
      if (currentAttempts >= 5) {
        await challengeRef.update({ status: "INVALIDATED" });
        return res.status(429).json({ success: false, error: "TOO_MANY_ATTEMPTS", message: "Nombre maximal de tentatives dépassé. Défi invalidé." });
      }

      const newAttempts = currentAttempts + 1;
      const computedOtpHash = hashOtp(cleanOtp);
      const bufA = Buffer.from(computedOtpHash, 'utf8');
      const bufB = Buffer.from(challenge.otpHash, 'utf8');
      const isMatch = bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);

      if (!isMatch) {
        await challengeRef.update({ attempts: newAttempts });
        if (newAttempts >= 5) {
          await challengeRef.update({ status: "INVALIDATED" });
        }
        return res.status(400).json({ success: false, error: "INVALID_OTP", message: "Code OTP incorrect." });
      }

      await challengeRef.update({ status: "VERIFIED" });
      await adminDb.collection("phoneLinks").doc(phoneHash).set({
        phoneHash,
        userId: authUser.uid,
        phoneLast3,
        linkedAt: new Date(now).toISOString(),
        status: "ACTIVE"
      });

      return res.json({
        success: true,
        phoneHash,
        phoneLast3,
        userId: authUser.uid,
        message: `Numéro (...${phoneLast3}) lié avec succès au compte !`
      });
    } catch (err: any) {
      console.error("[Phone Link Verify] Erreur:", err);
      return res.status(500).json({ success: false, error: "SERVER_ERROR", message: publicErrorMessage(err) });
    }
  });

  app.get("/api/phone/link/status", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const adminAuth = deps.getAdminAuth();
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser || !authUser.uid) return res.status(401).json({ success: false, error: "UNAUTHORIZED" });
      if (!adminDb) return res.status(200).json({ success: true, linked: false });
      const snap = await adminDb.collection("phoneLinks").where("userId", "==", authUser.uid).where("status", "==", "ACTIVE").limit(1).get();
      if (snap.empty) return res.json({ success: true, linked: false });
      return res.json({ success: true, linked: true, phoneLast3: snap.docs[0].data()?.phoneLast3 || "" });
    } catch {
      return res.status(200).json({ success: true, linked: false });
    }
  });

  // Déliage d'un numéro : étape 1 — le citoyen retape son numéro, un code est envoyé par SMS à ce numéro.
  app.post("/api/phone/link/unlink-request", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const adminAuth = deps.getAdminAuth();
    if (!(await phoneLinkAllowed(req))) return res.status(403).json(PHONE_LINK_OFF);
    const authUser = await authenticateFirebaseRequest(req);
    if (!authUser) {
      return res.status(401).json({ success: false, error: "UNAUTHORIZED", message: "Authentification requise." });
    }
    if (rejectIfEmailUnverified(res, authUser)) return;
    if (!adminDb) return res.status(500).json({ success: false, error: "DB_UNAVAILABLE" });
    const { phone } = req.body || {};
    if (!phone) return res.status(400).json({ success: false, error: "PHONE_REQUIRED", message: "Numéro de téléphone requis." });
    try {
      const rl = await consumeFirestoreRateLimit({ scope: "phone_unlink_request_user", subject: authUser.uid, max: 6, windowMs: 60 * 60 * 1000 } as any);
      if (!rl.allowed) return res.status(429).json({ success: false, error: "RATE_LIMIT_EXCEEDED", message: "Trop de demandes. Réessaie plus tard." });
    } catch {
      return res.status(503).json({ success: false, error: "RATE_LIMIT_UNAVAILABLE", message: "Vérification anti-abus indisponible." });
    }
    const normalizedPhone = normalizeCiPhone(String(phone));
    const phoneHash = hashPhoneNumber(normalizedPhone);
    const phoneLast3 = getPhoneLast3(normalizedPhone);
    try {
      const linkSnap = await adminDb.collection("phoneLinks").doc(phoneHash).get();
      const link = linkSnap.exists ? (linkSnap.data() as any) : null;
      if (!link || link.status !== "ACTIVE" || link.userId !== authUser.uid) {
        return res.status(400).json({ success: false, error: "NOT_YOUR_NUMBER", message: "Ce numéro n'est pas le numéro lié à ton compte." });
      }
      const now = Date.now();
      // Deux égalités seulement (pas d'index composite requis) ; le filtre « dernière heure » se fait ici.
      const recentAll = await adminDb.collection("otpChallenges")
        .where("userId", "==", authUser.uid)
        .where("phoneHash", "==", phoneHash)
        .get();
      const oneHourAgoIso = new Date(now - 3600 * 1000).toISOString();
      const recentDocs = recentAll.docs.filter((d: any) => String(d.data()?.createdAt || "") >= oneHourAgoIso);
      const recent = { docs: recentDocs, size: recentDocs.length };
      const sixtySecondsAgo = new Date(now - 60 * 1000).toISOString();
      if (recent.docs.some(d => { const x: any = d.data(); return x.status === "PENDING" && x.createdAt >= sixtySecondsAgo; })) {
        return res.status(429).json({ success: false, error: "COOLDOWN_ACTIVE", message: "Veuillez patienter 60 secondes avant de demander un nouveau code." });
      }
      if (recent.size >= 3) {
        return res.status(429).json({ success: false, error: "RATE_LIMIT_EXCEEDED", message: "Trop de demandes (maximum 3 par heure)." });
      }
      const otp = crypto.randomInt(100000, 1000000).toString();
      const challengeId = `${authUser.uid}_${phoneHash}_unlink_${now}`;
      await adminDb.collection("otpChallenges").doc(challengeId).set({
        phoneHash,
        userId: authUser.uid,
        otpHash: hashOtp(otp),
        attempts: 0,
        expiresAt: new Date(now + 5 * 60 * 1000).toISOString(),
        status: "PENDING",
        purpose: "UNLINK",
        createdAt: new Date(now).toISOString()
      });
      const founderAuth = await verifyFounderAuth(req);
      const isTestNumber = deps.getActiveEngineConfig().otpTestNumbers && deps.getActiveEngineConfig().otpTestNumbers.includes(normalizedPhone);
      if (founderAuth.authorized && isTestNumber) {
        return res.json({ success: true, phoneLast3, testOtp: otp, message: "Code généré (mode test fondateur)." });
      }
      const smsOutcome = await sendOtpBySms(normalizedPhone, otp, { forLogin: true });
      if (!smsOutcome.sent) {
        await adminDb.collection("otpChallenges").doc(challengeId).delete().catch(() => {});
        return res.status(200).json({ success: false, error: "SMS_UNAVAILABLE", message: smsOutcome.reason || "La vérification par SMS n'est pas encore disponible." });
      }
      return res.json({ success: true, phoneLast3, smsSent: true, message: "Code envoyé par SMS. Il est valable 5 minutes." });
    } catch (err: any) {
      console.error("[Phone Unlink Request] Erreur:", err);
      return res.status(500).json({ success: false, error: "SERVER_ERROR", message: publicErrorMessage(err) });
    }
  });

  // Déliage d'un numéro : étape 2 — le code SMS est obligatoire. Le numéro reste réservé à ce compte (jamais réutilisable par un autre).
  app.post("/api/phone/link/unlink", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const adminAuth = deps.getAdminAuth();
    if (!(await phoneLinkAllowed(req))) return res.status(403).json(PHONE_LINK_OFF);
    const authUser = await authenticateFirebaseRequest(req);
    if (!authUser) {
      return res.status(401).json({ success: false, error: "UNAUTHORIZED", message: "Authentification requise." });
    }
    if (!adminDb) return res.status(500).json({ success: false, error: "DB_UNAVAILABLE" });
    const { phone, code } = req.body || {};
    if (!phone || !code) {
      return res.status(400).json({ success: false, error: "PARAMS_MISSING", message: "Numéro et code reçu par SMS requis." });
    }
    const normalizedPhone = normalizeCiPhone(String(phone));
    const phoneHash = hashPhoneNumber(normalizedPhone);
    const cleanOtp = String(code).trim();
    try {
      const linkRef = adminDb.collection("phoneLinks").doc(phoneHash);
      const linkSnap = await linkRef.get();
      const link = linkSnap.exists ? (linkSnap.data() as any) : null;
      if (!link || link.status !== "ACTIVE" || link.userId !== authUser.uid) {
        return res.status(400).json({ success: false, error: "NOT_YOUR_NUMBER", message: "Ce numéro n'est pas le numéro lié à ton compte." });
      }
      const snap = await adminDb.collection("otpChallenges")
        .where("userId", "==", authUser.uid)
        .where("phoneHash", "==", phoneHash)
        .get();
      const doc = snap.docs
        .filter((d: any) => d.data()?.status === "PENDING" && d.data()?.purpose === "UNLINK")
        .sort((a: any, b: any) => String(b.data()?.createdAt || "").localeCompare(String(a.data()?.createdAt || "")))[0];
      if (!doc) return res.status(404).json({ success: false, error: "NO_PENDING_CHALLENGE", message: "Aucun code en cours. Demande d'abord un code." });
      const challenge = doc.data() as any;
      if (new Date(challenge.expiresAt).getTime() < Date.now()) {
        await doc.ref.update({ status: "EXPIRED" });
        return res.status(400).json({ success: false, error: "OTP_EXPIRED", message: "Ce code a expiré. Demande un nouveau code." });
      }
      const attempts = challenge.attempts || 0;
      if (attempts >= 5) {
        await doc.ref.update({ status: "INVALIDATED" });
        return res.status(429).json({ success: false, error: "TOO_MANY_ATTEMPTS", message: "Trop d'essais. Demande un nouveau code." });
      }
      const a = Buffer.from(hashOtp(cleanOtp), "utf8");
      const b = Buffer.from(String(challenge.otpHash), "utf8");
      if (!(a.length === b.length && crypto.timingSafeEqual(a, b))) {
        await doc.ref.update({ attempts: attempts + 1, ...(attempts + 1 >= 5 ? { status: "INVALIDATED" } : {}) });
        return res.status(400).json({ success: false, error: "INVALID_OTP", message: "Code incorrect." });
      }
      await doc.ref.update({ status: "VERIFIED" });
      // On garde la trace (réservation du numéro à ce compte) : statut UNLINKED, userId conservé.
      await linkRef.set({ ...link, status: "UNLINKED", unlinkedAt: new Date().toISOString() });
      return res.json({ success: true, message: "Numéro délié. Il reste réservé à ton compte." });
    } catch (err: any) {
      console.error("[Phone Link Unlink] Erreur:", err);
      return res.status(500).json({ success: false, error: "SERVER_ERROR", message: publicErrorMessage(err) });
    }
  });

  // Génération d'un défi OTP de test pour lier un numéro de test
  app.post("/api/founder/ussd/test-link-otp", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const adminAuth = deps.getAdminAuth();
    const auth = await verifyFounderAuth(req);
    if (!auth.authorized) {
      res.status(403).json({ error: auth.error || "403 Forbidden: Accès réservé au Fondateur." });
      return;
    }

    const { phoneNumber, userId } = req.body;
    if (!phoneNumber) {
      return res.status(400).json({ success: false, error: "PHONE_REQUIRED", message: "Numéro de téléphone requis." });
    }

    const phone = String(phoneNumber).trim();
    const normalizedPhone = normalizePhoneNumber(phone);
    const phoneHash = hashPhoneNumber(normalizedPhone);
    const phoneLast3 = getPhoneLast3(normalizedPhone);
    const targetUserId = userId || auth.uid || "founder_test_user";

    if (adminDb) {
      try {
        // Limite horaire (3 par heure)
        const oneHourAgo = new Date(Date.now() - 3600 * 1000).toISOString();
        const challengesSnap = await adminDb.collection("otpChallenges")
          .where("userId", "==", targetUserId)
          .where("createdAt", ">=", oneHourAgo)
          .get();
        if (challengesSnap.size >= 3) {
          return res.status(429).json({ success: false, error: "RATE_LIMIT_EXCEEDED", message: "Trop de demandes (max 3/heure)." });
        }

        // Un numéro = un compte
        const existingLinkSnap = await adminDb.collection("phoneLinks").doc(phoneHash).get();
        if (existingLinkSnap.exists) {
          const linkData = existingLinkSnap.data();
          if (isPhoneReservedByOtherAccount(linkData, targetUserId)) {
            return res.status(400).json({ success: false, error: "PHONE_ALREADY_LINKED", message: PHONE_RESERVED_MESSAGE });
          }
        }
      } catch (e) {}
    }

    // Code OTP de test à 6 chiffres
    const testOtp = crypto.randomInt(100000, 1000000).toString();
    const otpHash = hashOtp(testOtp);
    const now = Date.now();
    const expiresAt = new Date(now + 5 * 60 * 1000).toISOString(); // 5 minutes

    if (adminDb) {
      try {
        await adminDb.collection("otpChallenges").doc(phoneHash).set({
          phoneHash,
          userId: targetUserId,
          otpHash,
          attempts: 0,
          expiresAt,
          status: "PENDING",
          createdAt: new Date(now).toISOString()
        });
      } catch (dbErr) {
        console.warn("[USSD OTP Challenge] Erreur écriture:", dbErr);
      }
    }

    return res.json({
      success: true,
      phoneHash,
      phoneLast3,
      testOtp,
      expiresAt,
      targetUserId,
      message: "Code OTP de test généré (valide 5 min). Aucun SMS réel émis."
    });
  });

  // Vérification du défi OTP pour lier le compte
  app.post("/api/founder/ussd/verify-link-otp", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const adminAuth = deps.getAdminAuth();
    const auth = await verifyFounderAuth(req);
    if (!auth.authorized) {
      res.status(403).json({ error: auth.error || "403 Forbidden: Accès réservé au Fondateur." });
      return;
    }

    const { phoneNumber, otp, userId } = req.body;
    if (!phoneNumber || !otp) {
      return res.status(400).json({ success: false, error: "PARAMS_MISSING", message: "Numéro et code OTP requis." });
    }

    const phone = String(phoneNumber).trim();
    const normalizedPhone = normalizePhoneNumber(phone);
    const phoneHash = hashPhoneNumber(normalizedPhone);
    const phoneLast3 = getPhoneLast3(normalizedPhone);
    const cleanOtp = String(otp).trim();
    const targetUid = userId || auth.uid;

    if (!adminDb) {
      return res.status(500).json({ success: false, error: "DB_UNAVAILABLE" });
    }

    try {
      // Un numéro = un compte
      const existingLinkSnap = await adminDb.collection("phoneLinks").doc(phoneHash).get();
      if (existingLinkSnap.exists) {
        const linkData = existingLinkSnap.data();
        if (isPhoneReservedByOtherAccount(linkData, targetUid)) {
          return res.status(400).json({ success: false, error: "PHONE_ALREADY_LINKED", message: PHONE_RESERVED_MESSAGE });
        }
      }

      const challengeRef = adminDb.collection("otpChallenges").doc(phoneHash);
      const challengeSnap = await challengeRef.get();

      if (!challengeSnap.exists) {
        return res.status(404).json({ success: false, error: "NO_PENDING_CHALLENGE", message: "Aucun défi OTP en cours pour ce numéro." });
      }

      const challenge = challengeSnap.data() as any;
      const now = Date.now();
      const isExpired = new Date(challenge.expiresAt).getTime() < now;

      if (isExpired || challenge.status !== "PENDING") {
        return res.status(400).json({ success: false, error: "OTP_EXPIRED", message: "Ce code OTP a expiré." });
      }

      if (challenge.attempts >= 5) {
        await challengeRef.update({ status: "INVALIDATED" });
        return res.status(429).json({ success: false, error: "TOO_MANY_ATTEMPTS", message: "Nombre maximal de tentatives dépassé." });
      }

      const computedOtpHash = hashOtp(cleanOtp);
      if (computedOtpHash !== challenge.otpHash) {
        const newAttempts = (challenge.attempts || 0) + 1;
        await challengeRef.update({ attempts: newAttempts });
        if (newAttempts >= 5) {
          await challengeRef.update({ status: "INVALIDATED" });
        }
        return res.status(400).json({ success: false, error: "INVALID_OTP", message: "Code OTP incorrect." });
      }

      // Succès de la liaison
      await challengeRef.update({ status: "VERIFIED" });

      await adminDb.collection("phoneLinks").doc(phoneHash).set({
        phoneHash,
        userId: targetUid,
        phoneLast3,
        linkedAt: new Date(now).toISOString(),
        status: "ACTIVE"
      });

      return res.json({
        success: true,
        phoneHash,
        phoneLast3,
        userId: targetUid,
        message: `Numéro (...${phoneLast3}) lié avec succès au compte !`
      });
    } catch (err: any) {
      console.error("[Founder USSD Verify OTP] Erreur:", err);
      return res.status(500).json({ success: false, error: "SERVER_ERROR", message: publicErrorMessage(err) });
    }
  });

  // Consultation de l'état de liaison d'un numéro
  app.get("/api/founder/ussd/link-status", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const adminAuth = deps.getAdminAuth();
    const auth = await verifyFounderAuth(req);
    if (!auth.authorized) {
      res.status(403).json({ error: auth.error || "403 Forbidden: Accès réservé au Fondateur." });
      return;
    }

    const phone = String(req.query.phoneNumber || "").trim();
    if (!phone) {
      return res.status(400).json({ success: false, error: "PHONE_REQUIRED" });
    }

    const phoneHash = hashPhoneNumber(phone);
    const phoneLast3 = getPhoneLast3(phone);

    if (!adminDb) {
      return res.status(500).json({ success: false, error: "DB_UNAVAILABLE" });
    }

    try {
      const linkSnap = await adminDb.collection("phoneLinks").doc(phoneHash).get();
      if (!linkSnap.exists) {
        return res.json({ success: true, linked: false, phoneLast3, phoneHash });
      }

      const data = linkSnap.data() as any;
      return res.json({
        success: true,
        linked: data?.status === "ACTIVE",
        userId: data?.userId,
        phoneLast3: data?.phoneLast3 || phoneLast3,
        linkedAt: data?.linkedAt,
        phoneHash
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: "SERVER_ERROR", message: publicErrorMessage(err) });
    }
  });

  // Révocation de liaison (Espace Fondateur)
  app.post("/api/founder/ussd/unlink-phone", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const adminAuth = deps.getAdminAuth();
    const auth = await verifyFounderAuth(req);
    if (!auth.authorized) {
      res.status(403).json({ error: auth.error || "403 Forbidden: Accès réservé au Fondateur." });
      return;
    }

    const phone = String(req.body.phoneNumber || "").trim();
    if (!phone) {
      return res.status(400).json({ success: false, error: "PHONE_REQUIRED" });
    }

    const phoneHash = hashPhoneNumber(phone);

    if (!adminDb) {
      return res.status(500).json({ success: false, error: "DB_UNAVAILABLE" });
    }

    try {
      await adminDb.collection("phoneLinks").doc(phoneHash).delete();
      return res.json({ success: true, message: "Liaison supprimée avec succès." });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: "SERVER_ERROR", message: publicErrorMessage(err) });
    }
  });
}

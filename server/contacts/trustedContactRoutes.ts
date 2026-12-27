import express from "express";
import crypto from "crypto";

type TrustedContactsDeps = Record<string, any>;

/**
 * Routes du cercle de confiance : synchronisation, invitations, consentement
 * explicite, vérification et retrait (opt-out).
 */
export function registerTrustedContactRoutes(app: any, deps: TrustedContactsDeps) {
  const {
    authenticateFirebaseRequest,
    rejectIfEmailUnverified,
    encryptSecretText,
    decryptSecretText,
    normalizePhoneNumber,
    evaluateFirestoreRateLimitWindow,
    Timestamp,
    isFounderSender,
    consumeFirestoreRateLimit,
    findVerifiedAfriSosAccountForContact,
    sendSmsGuarded,
    cleanSmsText,
    buildInviteSmsProvider
  } = deps;

const TRUSTED_CONTACT_INVITE_DAILY_LIMIT = 5;
const TRUSTED_CONTACT_INVITE_TTL_MS = 48 * 60 * 60 * 1000; // 48 heures
const TRUSTED_CONTACT_CONFIRM_IP_LIMIT = 20;
const TRUSTED_CONTACT_CONFIRM_IP_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

function hashPhoneNumberForContact(cleanPhone: string): string {
  return crypto.createHash("sha256").update(cleanPhone).digest("hex");
}

function maskPhoneNumberForContact(cleanPhone: string): string {
  const normalized = cleanPhone.trim();
  if (normalized.length <= 4) return "****";
  const prefix = normalized.slice(0, Math.min(6, Math.max(2, normalized.length - 4)));
  const suffix = normalized.slice(-2);
  const starsCount = Math.max(4, normalized.length - prefix.length - suffix.length);
  return `${prefix}${"*".repeat(starsCount)}${suffix}`;
}

function hashInviteToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

function getClientIpAddress(req: express.Request): string {
  const rawIp = req.ip || req.socket?.remoteAddress || "unknown";
  return String(rawIp || "unknown").trim().slice(0, 128);
}

function decryptTrustedContactPhone(phoneEncrypted: any): string {
  if (!phoneEncrypted) return "";
  try {
    const encObj = typeof phoneEncrypted === "string"
      ? JSON.parse(phoneEncrypted)
      : phoneEncrypted;
    if (!encObj) return "";
    return decryptSecretText(encObj).trim();
  } catch {
    return "";
  }
}

function serializeTrustedContactForOwner(docId: string, data: Record<string, any>) {
  const decryptedPhone = decryptTrustedContactPhone(data?.phoneEncrypted);
  const phoneMasked = String(
    data?.phoneMasked || (decryptedPhone ? maskPhoneNumberForContact(decryptedPhone) : "****")
  );
  const rawStatus = String(data?.status || "PENDING").toUpperCase();
  const status: "PENDING" | "VERIFIED" | "OPTED_OUT" =
    rawStatus === "VERIFIED" ? "VERIFIED" : rawStatus === "OPTED_OUT" ? "OPTED_OUT" : "PENDING";

  return {
    id: String(data?.id || docId),
    name: String(data?.name || "Proche"),
    relation: String(data?.relation || "Proche"),
    phone: decryptedPhone || phoneMasked,
    phoneMasked,
    phoneHash: String(data?.phoneHash || ""),
    whatsappEnabled: data?.whatsappEnabled !== false,
    status,
    verifiedAt: data?.verifiedAt || null,
    optedOutAt: data?.optedOutAt || null,
    invitedAt: data?.invitedAt || null,
    inviteUrl: data?.inviteUrl || undefined,
    inviteExpiresAt: data?.inviteExpiresAt || null,
    updatedAt: data?.updatedAt || null
  };
}

const handleContactsList = async (req: express.Request, res: express.Response) => {
  const authUser = await authenticateFirebaseRequest(req);
  if (!authUser || !authUser.uid) {
    res.status(401).json({ error: "Authentification requise." });
    return;
  }

  if (!deps.getAdminDb()) {
    res.status(503).json({ error: "Service de base de données indisponible." });
    return;
  }

  try {
    const snap = await deps.getAdminDb()
      .collection("users")
      .doc(authUser.uid)
      .collection("trustedContacts")
      .get();

    const contacts = (snap.docs || [])
      .map((docSnap) => serializeTrustedContactForOwner(docSnap.id, docSnap.data() || {}))
      .filter((c) => Boolean(c.phone || c.phoneMasked));

    res.status(200).json({
      success: true,
      contacts
    });
  } catch (err: any) {
    console.error("[Contacts List Error]:", err);
    res.status(500).json({ error: "Erreur lors du chargement du cercle de confiance." });
  }
};

app.get("/api/contacts", handleContactsList);

const handleContactsSync = async (req: express.Request, res: express.Response) => {
  const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
  if (!authUser || !authUser.uid) {
    res.status(401).json({ error: "Authentification requise." });
    return;
  }
  if (rejectIfEmailUnverified(res, authUser)) return;

  if (!deps.getAdminDb()) {
    res.status(503).json({ error: "Service de base de données indisponible." });
    return;
  }

  const uid = authUser.uid;
  const contactsCol = deps.getAdminDb().collection("users").doc(uid).collection("trustedContacts");
  const rawContacts = Array.isArray(req.body?.contacts) ? req.body.contacts.slice(0, 10) : [];
  const rawDeletedIds = Array.isArray(req.body?.deletedIds) ? req.body.deletedIds.slice(0, 20) : [];
  const rawDeletedPhones = Array.isArray(req.body?.deletedPhones) ? req.body.deletedPhones.slice(0, 20) : [];
  const nowIso = new Date().toISOString();

  try {
    // 1. Apply explicit deletions
    const idsToDelete = new Set<string>();
    for (const rawId of rawDeletedIds) {
      if (typeof rawId === "string" && rawId.trim()) {
        idsToDelete.add(rawId.trim().slice(0, 80));
      }
    }
    for (const rawPhone of rawDeletedPhones) {
      if (typeof rawPhone === "string" && rawPhone.trim()) {
        const clean = normalizePhoneNumber(rawPhone.trim());
        if (clean) {
          const pHash = hashPhoneNumberForContact(clean);
          idsToDelete.add(`contact_${pHash.slice(0, 24)}`);
        }
      }
    }

    for (const delId of idsToDelete) {
      const docRef = contactsCol.doc(delId);
      if (typeof docRef.delete === "function") {
        await docRef.delete().catch(() => {});
      }
    }

    // 2. Apply upserts (preserving server-authoritative status VERIFIED / OPTED_OUT)
    for (const item of rawContacts) {
      if (!item || typeof item !== "object") continue;
      const rawPhone = typeof item.phone === "string" ? item.phone.trim() : "";
      if (!rawPhone || rawPhone.includes("*")) continue;
      const cleanPhone = normalizePhoneNumber(rawPhone);
      const digitsOnly = cleanPhone.replace(/[^0-9]/g, "");
      if (digitsOnly.length < 8 || digitsOnly.length > 15) continue;

      const phoneHash = hashPhoneNumberForContact(cleanPhone);
      const contactId = `contact_${phoneHash.slice(0, 24)}`;
      if (idsToDelete.has(contactId) || (typeof item.id === "string" && idsToDelete.has(item.id))) {
        continue;
      }

      const contactRef = contactsCol.doc(contactId);
      const existingSnap = await contactRef.get();
      const existingData = existingSnap.exists ? existingSnap.data() || {} : {};

      // Never allow client sync to forge VERIFIED or overwrite server status
      const preservedStatus: "PENDING" | "VERIFIED" | "OPTED_OUT" =
        existingData.status === "VERIFIED"
          ? "VERIFIED"
          : existingData.status === "OPTED_OUT"
            ? "OPTED_OUT"
            : "PENDING";

      const name = typeof item.name === "string" && item.name.trim()
        ? item.name.trim().slice(0, 60)
        : String(existingData.name || "Proche");
      const relation = typeof item.relation === "string" && item.relation.trim()
        ? item.relation.trim().slice(0, 40)
        : String(existingData.relation || "Proche");
      const whatsappEnabled = item.whatsappEnabled !== undefined
        ? Boolean(item.whatsappEnabled)
        : existingData.whatsappEnabled !== false;

      const phoneEncrypted = encryptSecretText(cleanPhone);
      const phoneMasked = maskPhoneNumberForContact(cleanPhone);

      await contactRef.set({
        id: contactId,
        uid,
        name,
        relation,
        whatsappEnabled,
        phoneHash,
        phoneEncrypted,
        phoneMasked,
        status: preservedStatus,
        verifiedAt: existingData.verifiedAt || null,
        optedOutAt: existingData.optedOutAt || null,
        invitedAt: existingData.invitedAt || null,
        updatedAt: nowIso
      }, { merge: true });
    }

    const finalSnap = await contactsCol.get();
    const syncedContacts = (finalSnap.docs || [])
      .map((docSnap) => serializeTrustedContactForOwner(docSnap.id, docSnap.data() || {}));

    res.status(200).json({
      success: true,
      contacts: syncedContacts
    });
  } catch (err: any) {
    console.error("[Contacts Sync Error]:", err);
    res.status(500).json({ error: "Erreur lors de la synchronisation du cercle de confiance." });
  }
};

app.post("/api/contacts/sync", handleContactsSync);

const handleContactDelete = async (req: express.Request, res: express.Response) => {
  const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
  if (!authUser || !authUser.uid) {
    res.status(401).json({ error: "Authentification requise." });
    return;
  }
  if (rejectIfEmailUnverified(res, authUser)) return;

  if (!deps.getAdminDb()) {
    res.status(503).json({ error: "Service de base de données indisponible." });
    return;
  }

  const rawId = typeof req.params?.id === "string" ? req.params.id.trim() : "";
  const rawPhone = typeof req.query?.phone === "string"
    ? req.query.phone.trim()
    : typeof req.body?.phone === "string"
      ? req.body.phone.trim()
      : "";

  if (!rawId && !rawPhone) {
    res.status(400).json({ error: "Identifiant du contact requis." });
    return;
  }

  try {
    const contactsCol = deps.getAdminDb().collection("users").doc(authUser.uid).collection("trustedContacts");
    if (rawId) {
      const ref = contactsCol.doc(rawId);
      if (typeof ref.delete === "function") {
        await ref.delete().catch(() => {});
      }
    }
    if (rawPhone && !rawPhone.includes("*")) {
      const cleanPhone = normalizePhoneNumber(rawPhone);
      if (cleanPhone) {
        const phoneHash = hashPhoneNumberForContact(cleanPhone);
        const refByHash = contactsCol.doc(`contact_${phoneHash.slice(0, 24)}`);
        if (typeof refByHash.delete === "function") {
          await refByHash.delete().catch(() => {});
        }
      }
    }

    res.status(200).json({ success: true, deletedId: rawId });
  } catch (err: any) {
    console.error("[Contact Delete Error]:", err);
    res.status(500).json({ error: "Erreur lors de la suppression du contact." });
  }
};

app.delete("/api/contacts/:id", handleContactDelete);

const handleContactInvite = async (req: express.Request, res: express.Response) => {
  const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
  if (!authUser || !authUser.uid) {
    res.status(401).json({ error: "Authentification requise." });
    return;
  }
  if (rejectIfEmailUnverified(res, authUser)) return;

  // Contrôle d'adresse e-mail vérifiée : invitation de contacts bloquée si non vérifiée
  if (authUser.email && authUser.email_verified === false && !authUser.supremeFounder) {
    res.status(403).json({
      success: false,
      error: "EMAIL_NOT_VERIFIED",
      message: "Veuillez confirmer votre adresse e-mail pour inviter des contacts de confiance."
    });
    return;
  }

  const rawPhone = typeof req.body?.phone === "string" ? req.body.phone.trim() : "";
  const rawName = typeof req.body?.name === "string" ? req.body.name.trim().slice(0, 60) : "";
  const rawRelation = typeof req.body?.relation === "string" ? req.body.relation.trim().slice(0, 40) : "Proche";
  const whatsappEnabled = req.body?.whatsappEnabled !== false;
  // Mode 'link' (ou sendSms === false) : génère uniquement le lien 48h /c/{jeton} (0 SMS serveur)
  const isLinkOnlyMode = req.body?.mode === "link" || req.body?.sendSms === false;

  const cleanPhone = normalizePhoneNumber(rawPhone);
  const digitsOnly = cleanPhone.replace(/[^0-9]/g, "");

  if (digitsOnly.length < 8 || digitsOnly.length > 15) {
    res.status(400).json({ error: "Numéro de téléphone invalide (8 à 15 chiffres requis)." });
    return;
  }

  if (!deps.getAdminDb() || typeof deps.getAdminDb().runTransaction !== "function") {
    res.status(503).json({ error: "Service de base de données indisponible (fail-closed)." });
    return;
  }

  const uid = authUser.uid;
  const phoneHash = hashPhoneNumberForContact(cleanPhone);
  const contactId = `contact_${phoneHash.slice(0, 24)}`;
  const phoneEncrypted = encryptSecretText(cleanPhone);
  const phoneMasked = maskPhoneNumberForContact(cleanPhone);

  const rawToken = crypto.randomBytes(24).toString("hex");
  const tokenHash = hashInviteToken(rawToken);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresAtMs = nowMs + TRUSTED_CONTACT_INVITE_TTL_MS;
  const expiresAtIso = new Date(expiresAtMs).toISOString();
  const dayBucket = nowIso.slice(0, 10); // YYYY-MM-DD UTC
  const dayEndMs = Date.parse(`${dayBucket}T23:59:59.999Z`) + 24 * 60 * 60 * 1000;

  const baseUrl = (process.env.APP_PUBLIC_URL || "https://afrisos.online").replace(/\/+$/, "");
  const invitePath = `/c/${rawToken}`;
  const inviteUrl = `${baseUrl}${invitePath}`;

  const userRef = deps.getAdminDb().collection("users").doc(uid);
  const contactRef = userRef.collection("trustedContacts").doc(contactId);
  const inviteDocRef = deps.getAdminDb().collection("trustedContactInvites").doc(tokenHash);
  const rateLimitRef = deps.getAdminDb().collection("rateLimits").doc(`contact_invite_${uid}_${dayBucket}`);
  const configDocRef = deps.getAdminDb().collection("publicConfig").doc("system");

  let inviterDisplayName = "Un proche";
  let alreadyVerified = false;

  try {
    await deps.getAdminDb().runTransaction(async (t) => {
      // 1. READ PHASE (Fail-closed)
      const [userSnap, contactSnap, rateSnap, configSnap] = await Promise.all([
        t.get(userRef),
        t.get(contactRef),
        t.get(rateLimitRef),
        t.get(configDocRef)
      ]);

      const userData = userSnap.exists ? userSnap.data() : {};
      const candidateName = String(userData?.name || userData?.displayName || authUser.email?.split("@")[0] || "Un proche").trim();
      if (candidateName) {
        inviterDisplayName = candidateName.slice(0, 40);
      }

      if (contactSnap.exists) {
        const existingContact = contactSnap.data();
        if (existingContact?.status === "OPTED_OUT") {
          throw new Error("CONTACT_OPTED_OUT");
        }
        if (existingContact?.status === "VERIFIED") {
          alreadyVerified = true;
          return;
        }
      }

      // Rate limit: 5 invitations/jour/uid (avec TTL Firestore)
      const rateDecision = evaluateFirestoreRateLimitWindow(
        rateSnap.exists ? rateSnap.data() : undefined,
        TRUSTED_CONTACT_INVITE_DAILY_LIMIT,
        24 * 60 * 60 * 1000,
        nowMs
      );
      if (!rateDecision.allowed) {
        throw new Error("INVITE_RATE_LIMIT_EXCEEDED");
      }

      const configData = configSnap.exists ? configSnap.data() : {};
      const smsMonthlyCount = Number(configData?.smsMonthlyCount || 0);
      const smsInviteMonthlyCount = Number(configData?.smsInviteMonthlyCount || 0);

      if (!isLinkOnlyMode) {
        // Vérification plafond SMS : réserve dédiée aux invitations pour ne jamais épuiser le quota des vrais SOS
        const smsEnabled = Boolean(configData?.smsServerEnabled) || isFounderSender(authUser);
        const smsMonthlyLimit = Number(configData?.smsMonthlyLimit || 1000);
        // Plafond mensuel des invitations plafonné à 50% par défaut (ou smsInviteMonthlyLimit configuré)
        // afin de toujours préserver au moins 50% du plafond mensuel pour les alertes SOS réelles.
        const configuredInviteLimit = Number(configData?.smsInviteMonthlyLimit || 0);
        const smsInviteMonthlyLimit = configuredInviteLimit > 0 && configuredInviteLimit < smsMonthlyLimit
          ? configuredInviteLimit
          : Math.max(1, Math.floor(smsMonthlyLimit * 0.5));

        const providerEnv = process.env.SMS_PROVIDER;
        const apiUrlEnv = process.env.SMS_API_URL;
        const apiKeyEnv = process.env.SMS_API_KEY;
        const senderIdEnv = process.env.SMS_SENDER_ID;

        if (!smsEnabled || !providerEnv || !apiUrlEnv || !apiKeyEnv || !senderIdEnv) {
          throw new Error("SMS_SERVICE_DISABLED");
        }

        if (
          smsMonthlyCount + 1 > smsInviteMonthlyLimit ||
          smsInviteMonthlyCount + 1 > smsInviteMonthlyLimit ||
          smsMonthlyCount + 1 > smsMonthlyLimit
        ) {
          throw new Error("INVITE_MONTHLY_CEILING_REACHED");
        }
      }

      // 2. WRITE PHASE
      t.set(rateLimitRef, {
        key: `contact_invite_${uid}_${dayBucket}`,
        uid,
        count: rateDecision.nextCount,
        resetAtMs: dayEndMs,
        expiresAt: Timestamp.fromMillis(dayEndMs),
        updatedAt: nowIso
      }, { merge: true });

      if (!isLinkOnlyMode) {
        t.set(configDocRef, {
          smsMonthlyCount: smsMonthlyCount + 1,
          smsInviteMonthlyCount: smsInviteMonthlyCount + 1,
          updatedAt: nowIso
        }, { merge: true });
      }

      t.set(contactRef, {
        id: contactId,
        uid,
        name: rawName || null,
        relation: rawRelation || "Proche",
        whatsappEnabled,
        phoneHash,
        phoneEncrypted,
        phoneMasked,
        status: "PENDING",
        verifiedAt: null,
        optedOutAt: null,
        invitedAt: nowIso,
        inviteExpiresAt: expiresAtIso,
        updatedAt: nowIso
      }, { merge: true });

      t.set(inviteDocRef, {
        tokenHash,
        uid,
        inviterName: inviterDisplayName,
        contactId,
        contactName: rawName || null,
        phoneHash,
        status: "PENDING",
        createdAt: nowIso,
        expiresAtMs,
        expiresAt: Timestamp.fromMillis(expiresAtMs),
        usedAt: null
      });
    });
  } catch (txErr: any) {
    const msg = txErr?.message || "";
    if (msg === "CONTACT_OPTED_OUT") {
      res.status(403).json({ error: "Ce contact a refusé de recevoir des alertes AfriSOS (opt-out)." });
      return;
    }
    if (msg === "INVITE_RATE_LIMIT_EXCEEDED") {
      res.status(429).json({ error: "Limite de 5 invitations de contacts de confiance par jour atteinte." });
      return;
    }
    if (msg === "SMS_SERVICE_DISABLED") {
      res.status(503).json({ error: "Le service d'envoi de SMS est actuellement désactivé ou non configuré." });
      return;
    }
    if (msg === "INVITE_MONTHLY_CEILING_REACHED") {
      res.status(403).json({ error: "Plafond mensuel de SMS d'invitation atteint (réserve SOS protégée)." });
      return;
    }
    console.error("[Contact Invite Transaction Error (fail-closed)]:", txErr);
    res.status(503).json({ error: "Impossible de vérifier les compteurs de sécurité. Envoi refusé (fail-closed)." });
    return;
  }

  if (alreadyVerified) {
    res.status(200).json({
      success: true,
      alreadyVerified: true,
      contactId,
      phoneMasked,
      status: "VERIFIED",
      message: "Ce contact de confiance est déjà vérifié."
    });
    return;
  }

  // Mode lien uniquement (0 SMS serveur) : renvoie directement le lien 48h /c/{jeton}
  if (isLinkOnlyMode) {
    res.status(200).json({
      success: true,
      mode: "link",
      smsSent: false,
      contactId,
      phoneMasked,
      status: "PENDING",
      token: rawToken,
      invitePath,
      inviteUrl,
      inviterName: inviterDisplayName,
      expiresAt: expiresAtIso,
      message: "Lien d'invitation valable 48h généré (0 SMS serveur)."
    });
    return;
  }

  // Envoi du SMS court d'invitation avec liens d'acceptation et de refus (valable 48h)
  const acceptUrl = `${baseUrl}/api/contacts/confirm?token=${encodeURIComponent(rawToken)}&action=accept`;
  const declineUrl = `${baseUrl}/api/contacts/confirm?token=${encodeURIComponent(rawToken)}&action=refuse`;
  const rawSms = `${inviterDisplayName} vous ajoute comme contact de confiance AfriSOS. Pour accepter : ${acceptUrl}, pour refuser : ${declineUrl}`;
  const smsText = cleanSmsText(rawSms);

  try {
    const inviteProvider = buildInviteSmsProvider();

    const smsResult = await sendSmsGuarded("INVITE", inviteProvider, cleanPhone, smsText, {
      sosId: `invite_${contactId}`,
      contactId
    });

    if (!smsResult.sent) {
      res.status(502).json({
        success: false,
        contactId,
        phoneMasked,
        status: "PENDING",
        token: rawToken,
        invitePath,
        inviteUrl,
        error: smsResult.reason === "FAILED" ? "Échec de l'envoi du SMS d'invitation par l'opérateur." : `${smsResult.userMessage} Partage le lien d'invitation à la place.`
      });
      return;
    }

    res.status(200).json({
      success: true,
      smsSent: true,
      contactId,
      phoneMasked,
      status: "PENDING",
      token: rawToken,
      invitePath,
      inviteUrl,
      inviterName: inviterDisplayName,
      expiresAt: expiresAtIso,
      message: "Invitation SMS envoyée au contact de confiance."
    });
  } catch (smsErr: any) {
    console.error("[Contact Invite SMS Error]:", smsErr);
    res.status(502).json({ error: "Erreur lors de l'envoi du SMS d'invitation." });
  }
};

app.post("/api/contacts/invite", handleContactInvite);

const handleContactConfirm = async (req: express.Request, res: express.Response) => {
  if (!deps.getAdminDb() || typeof deps.getAdminDb().runTransaction !== "function") {
    res.status(503).json({ error: "Service de base de données indisponible." });
    return;
  }

  // Rate limit par IP dans Firestore avec TTL (fail-closed)
  const clientIp = getClientIpAddress(req);
  const ipHash = crypto.createHash("sha256").update(clientIp).digest("hex").slice(0, 32);
  try {
    const rateResult = await consumeFirestoreRateLimit(
      `contact_confirm_ip_${ipHash}`,
      TRUSTED_CONTACT_CONFIRM_IP_LIMIT,
      TRUSTED_CONTACT_CONFIRM_IP_WINDOW_MS
    );
    if (!rateResult.allowed) {
      res.status(429).json({ error: "Trop de tentatives. Veuillez réessayer ultérieurement." });
      return;
    }
  } catch (rlErr) {
    res.status(503).json({ error: "Vérification anti-abus indisponible." });
    return;
  }

  const method = String(req.method || "GET").toUpperCase();
  const rawAction = String(
    req.query?.action ?? req.body?.action ?? req.query?.decision ?? req.body?.decision ?? ""
  ).trim().toLowerCase();

  const isInfoRequest = req.path === "/api/contacts/invite-info" || rawAction === "info";

  if (method === "GET") {
    if (!isInfoRequest) {
      res.status(405).json({
        error: "Méthode GET non autorisée pour modifier l'état d'un contact. Utilisez POST pour accept, refuse, opt_out ou withdraw."
      });
      return;
    }
  } else if (method !== "POST") {
    res.status(405).json({
      error: "Méthode HTTP non autorisée. Utilisez GET (action=info) ou POST."
    });
    return;
  }

  const rawToken = typeof req.query?.token === "string"
    ? req.query.token.trim()
    : typeof req.body?.token === "string"
      ? req.body.token.trim()
      : "";

  if (!rawToken || !/^[A-Za-z0-9_-]{16,128}$/.test(rawToken)) {
    res.status(400).json({ error: "Jeton de confirmation invalide ou manquant." });
    return;
  }

  const tokenHash = hashInviteToken(rawToken);
  const inviteDocRef = deps.getAdminDb().collection("trustedContactInvites").doc(tokenHash);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  // Consultation publique légère pour /c/{jeton} sans consommer le jeton (GET uniquement)
  if (method === "GET" && isInfoRequest) {
    try {
      const inviteSnap = await inviteDocRef.get();
      if (!inviteSnap.exists) {
        res.status(404).json({ error: "Jeton de confirmation introuvable." });
        return;
      }
      const inviteData = inviteSnap.data() || {};
      const uid = String(inviteData.uid || "");
      const contactId = String(inviteData.contactId || "");
      if (!uid || !contactId) {
        res.status(404).json({ error: "Jeton de confirmation introuvable." });
        return;
      }
      const [userSnap, contactSnap] = await Promise.all([
        deps.getAdminDb().collection("users").doc(uid).get(),
        deps.getAdminDb().collection("users").doc(uid).collection("trustedContacts").doc(contactId).get()
      ]);
      const userData = userSnap.exists ? userSnap.data() || {} : {};
      const contactData = contactSnap.exists ? contactSnap.data() || {} : {};
      const inviterName = String(
        inviteData.inviterName || userData.name || userData.displayName || "Un proche"
      ).trim();
      const contactName = String(
        contactData.name || inviteData.contactName || ""
      ).trim();
      const currentStatus = String(contactData.status || inviteData.finalStatus || inviteData.status || "PENDING");
      const expiresAtMs = Number(inviteData.expiresAtMs || 0);
      const expired = Boolean(expiresAtMs && nowMs > expiresAtMs && currentStatus === "PENDING");

      res.status(200).json({
        success: true,
        inviterName,
        contactName: contactName || null,
        contactId,
        status: currentStatus,
        expired,
        expiresAt: expiresAtMs ? new Date(expiresAtMs).toISOString() : null
      });
      return;
    } catch (infoErr) {
      console.error("[Contact Invite Info Error]:", infoErr);
      res.status(500).json({ error: "Erreur serveur lors de la lecture de l'invitation." });
      return;
    }
  }

  const ALLOWED_POST_ACTIONS = ["accept", "refuse", "decline", "reject", "opt_out", "optout", "stop", "withdraw"];
  if (!rawAction || !ALLOWED_POST_ACTIONS.includes(rawAction)) {
    res.status(400).json({
      error: "Action manquante ou inconnue. Valeurs autorisées en POST : accept, refuse, opt_out, withdraw."
    });
    return;
  }

  const isDecline = ["refuse", "decline", "reject", "opt_out", "optout", "stop", "withdraw"].includes(rawAction);
  const targetStatus: "VERIFIED" | "OPTED_OUT" = isDecline ? "OPTED_OUT" : "VERIFIED";

  // Si l'appelant envoie un jeton Firebase (ou _testAuthUser uniquement sous VITEST), on identifie son uid
  const callerAuthUser =
    targetStatus === "VERIFIED"
      ? (process.env.VITEST ? (req as any)._testAuthUser : null) || (await authenticateFirebaseRequest(req))
      : null;

  let idempotentReplay = false;
  let withdrawnAfterVerify = false;
  let resultingStatus: "VERIFIED" | "OPTED_OUT" = targetStatus;
  let targetContactId = "";
  let inviterName = "Un proche";

  try {
    await deps.getAdminDb().runTransaction(async (t) => {
      const inviteSnap = await t.get(inviteDocRef);
      if (!inviteSnap.exists) {
        throw new Error("TOKEN_NOT_FOUND");
      }

      const inviteData = inviteSnap.data() || {};
      const uid = String(inviteData.uid || "");
      const contactId = String(inviteData.contactId || "");
      if (!uid || !contactId) {
        throw new Error("TOKEN_NOT_FOUND");
      }
      targetContactId = contactId;
      if (inviteData.inviterName) {
        inviterName = String(inviteData.inviterName);
      }

      const contactRef = deps.getAdminDb()!.collection("users").doc(uid).collection("trustedContacts").doc(contactId);
      const contactSnap = await t.get(contactRef);
      const contactData = contactSnap.exists ? contactSnap.data() || {} : {};
      const currentContactStatus = contactData.status;

      // Protection DÉFAUT 1 (b) sur l'acceptation (VERIFIED uniquement ; refus et retrait restent libres sans compte) :
      // 1. Le propriétaire de l'invitation ne peut jamais accepter à la place de son contact.
      // 2. Si le numéro du contact correspond à un compte AfriSOS vérifié, l'acceptation exige un jeton Bearer de ce compte.
      let linkedVerifiedUid: string | null = null;
      if (targetStatus === "VERIFIED") {
        if (callerAuthUser && callerAuthUser.uid === uid) {
          throw new Error("OWNER_SELF_CONFIRM_FORBIDDEN");
        }

        const contactPhoneHash = String(contactData.phoneHash || inviteData.phoneHash || "").trim();
        const decryptedContactPhone = decryptTrustedContactPhone(contactData.phoneEncrypted);
        linkedVerifiedUid = await findVerifiedAfriSosAccountForContact({
          phoneHash: contactPhoneHash,
          cleanPhone: decryptedContactPhone,
          linkedUserId: contactData.linkedUserId || inviteData.linkedUserId
        });

        if (linkedVerifiedUid) {
          if (linkedVerifiedUid === uid) {
            throw new Error("OWNER_SELF_CONFIRM_FORBIDDEN");
          }
          if (!callerAuthUser || callerAuthUser.uid !== linkedVerifiedUid) {
            throw new Error("LINKED_ACCOUNT_AUTH_REQUIRED");
          }
        }
      }

      // Idempotence & retrait à tout moment :
      // - Si la décision demandée est identique à l'état actuel -> rejeu idempotent (200)
      // - Si le contact était VERIFIED et demande à se retirer (OPTED_OUT) -> retrait autorisé à tout moment !
      // - Si le contact était OPTED_OUT et tente d'accepter avec le même jeton -> jeton déjà utilisé (409)
      if (inviteData.usedAt) {
        const previousDecision = currentContactStatus || inviteData.finalStatus;
        if (previousDecision === targetStatus) {
          idempotentReplay = true;
          resultingStatus = previousDecision;
          return;
        }
        if (previousDecision === "VERIFIED" && targetStatus === "OPTED_OUT") {
          withdrawnAfterVerify = true;
          resultingStatus = "OPTED_OUT";
          t.set(contactRef, {
            status: "OPTED_OUT",
            optedOutAt: nowIso,
            updatedAt: nowIso
          }, { merge: true });
          t.set(inviteDocRef, {
            finalStatus: "OPTED_OUT",
            optedOutAt: nowIso,
            updatedAt: nowIso
          }, { merge: true });
          return;
        }
        throw new Error("TOKEN_ALREADY_USED");
      }

      const expiresAtMs = Number(inviteData.expiresAtMs || 0);
      if (targetStatus === "VERIFIED" && (!expiresAtMs || nowMs > expiresAtMs)) {
        throw new Error("TOKEN_EXPIRED");
      }
      if (targetStatus === "OPTED_OUT" && !expiresAtMs) {
        throw new Error("TOKEN_EXPIRED");
      }

      const contactUpdate: Record<string, any> = {
        status: targetStatus,
        updatedAt: nowIso
      };
      if (targetStatus === "VERIFIED") {
        contactUpdate.verifiedAt = nowIso;
        contactUpdate.optedOutAt = null;
        if (linkedVerifiedUid) {
          contactUpdate.linkedUserId = linkedVerifiedUid;
        }
      } else {
        contactUpdate.optedOutAt = nowIso;
      }

      t.set(contactRef, contactUpdate, { merge: true });
      t.set(inviteDocRef, {
        usedAt: nowIso,
        finalStatus: targetStatus,
        updatedAt: nowIso
      }, { merge: true });
    });

    res.status(200).json({
      success: true,
      idempotent: idempotentReplay,
      withdrawn: withdrawnAfterVerify,
      contactId: targetContactId,
      inviterName,
      status: resultingStatus,
      message: resultingStatus === "VERIFIED"
        ? "Votre numéro est désormais confirmé comme contact de confiance AfriSOS."
        : "Votre refus a été enregistré. Vous ne recevrez aucun SMS d'alerte."
    });
  } catch (err: any) {
    const msg = err?.message || "";
    if (msg === "OWNER_SELF_CONFIRM_FORBIDDEN") {
      res.status(403).json({
        error: "Le propriétaire de l'invitation ne peut pas accepter à la place de son contact de confiance."
      });
      return;
    }
    if (msg === "LINKED_ACCOUNT_AUTH_REQUIRED") {
      res.status(403).json({
        error: "Connecte-toi avec le compte lié à ce numéro pour confirmer"
      });
      return;
    }
    if (msg === "TOKEN_NOT_FOUND") {
      res.status(404).json({ error: "Jeton de confirmation introuvable." });
      return;
    }
    if (msg === "TOKEN_EXPIRED") {
      res.status(410).json({ error: "Ce lien de confirmation a expiré (validité 48h)." });
      return;
    }
    if (msg === "TOKEN_ALREADY_USED") {
      res.status(409).json({ error: "Ce jeton à usage unique a déjà été utilisé." });
      return;
    }
    console.error("[Contact Confirm Error]:", err);
    res.status(500).json({ error: "Erreur serveur lors de la confirmation du contact." });
  }
};

app.get("/api/contacts/confirm", handleContactConfirm);
app.post("/api/contacts/confirm", handleContactConfirm);
app.get("/api/contacts/invite-info", handleContactConfirm);


  return {
    handleContactsList,
    handleContactsSync,
    handleContactDelete,
    handleContactInvite,
    handleContactConfirm,
    hashPhoneNumberForContact,
    maskPhoneNumberForContact,
    hashInviteToken,
    decryptTrustedContactPhone
  };
}

import express from "express";
import crypto from "crypto";

/**
 * Routes SOS/SMS. Les règles métier, quotas, transactions et contrôles d'accès
 * restent inchangés; les dépendances sont injectées depuis le serveur principal.
 */
export function registerSosSmsAlertRoutes(app: express.Express, deps: Record<string, any>) {
  const { authenticateFirebaseRequest, triggerFounderSosPushWithDeduplication, isFounderSender, getOrangeAuth, smsBlockedReason, decryptTrustedContactPhone, hashPhoneNumberForContact, reserveSosRecipientNotificationSlot, notifyVerifiedAfriSosContactsInAppAndPush, userMessageFor, isBackgroundJobsDisabled, evaluateFirestoreRateLimitWindow, Timestamp, FieldValue, OrangeSmsProvider, HttpSmsProvider, EmptySmsProvider, buildSosSmsPositionText, cleanSmsText, sendSmsGuarded, normalizePhoneNumber, maskPhoneNumberForContact, getFounderUids, buildSmsProvider, publicErrorMessage } = deps;

// 8. POST /api/sos/notify-contacts (Phase B Full Server-Side Envoi)
let handleSosNotifyContacts: (req: express.Request, res: express.Response) => Promise<void>;
app.post("/api/sos/notify-contacts", (handleSosNotifyContacts = async (req: express.Request, res: express.Response) => {
  const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
  if (!authUser) {
    res.status(401).json({ error: "Authentification requise." });
    return;
  }

  // Note de sécurité : les numéros du body (req.body.contacts) sont strictement ignorés.
  // Seuls les contacts VERIFIED stockés dans users/{uid}/trustedContacts sont utilisés.
  const { sosId } = req.body || {};
  if (!sosId || typeof sosId !== "string") {
    res.status(400).json({ error: "sosId manquant." });
    return;
  }

  try {
    if (!deps.getAdminDb()) {
      res.status(500).json({ error: "Base de données non disponible." });
      return;
    }

    // 1. Fetch the SOS Alert to verify ownership
    const sosDocRef = deps.getAdminDb().collection("sosAlerts").doc(sosId);
    const sosSnap = await sosDocRef.get();
    if (!sosSnap.exists) {
      res.status(404).json({ error: "Alerte SOS introuvable." });
      return;
    }

    const sosData = sosSnap.data();
    if (sosData?.userId !== authUser.uid) {
      res.status(403).json({ error: "Vous n'êtes pas l'auteur de ce SOS." });
      return;
    }

    // Always notify the Founder on SOS trigger with strict deduplication, regardless of SMS or contacts state.
    // Un vrai SOS n'est JAMAIS bloqué par une erreur SMS.
    const shareId = req.body?.shareId || sosData?.shareId;
    const shareUrl = shareId ? `https://afrisos.online/s/${shareId}` : `https://afrisos.online/?route=sos_monitoring&sosId=${sosId}`;
    triggerFounderSosPushWithDeduplication(sosId, sosData, shareUrl, 'REST_NOTIFY').catch((pushErr) => {
      console.warn("[SOS Notify Push Notification Warning]:", pushErr);
    });

    // 2. Fast pre-check for idempotence (strict check is inside Firestore transaction below)
    if (sosData?.serverContactsNotifiedAt) {
      res.status(400).json({ error: "Les contacts de confiance ont déjà été notifiés par le serveur pour ce SOS." });
      return;
    }

    // 3. Check SMS environment variables
    const providerEnv = process.env.SMS_PROVIDER;
    const apiUrlEnv = process.env.SMS_API_URL;
    const apiKeyEnv = process.env.SMS_API_KEY;
    const senderIdEnv = process.env.SMS_SENDER_ID;

    const configDocRef = deps.getAdminDb().collection("publicConfig").doc("system");
    const configSnap = await configDocRef.get();
    const configData = configSnap.exists ? configSnap.data() : {};
    const smsEnabled = Boolean(configData?.smsServerEnabled) || isFounderSender(authUser);

    // 4. Verification if SMS Server is enabled and environment variables are present
    // (Orange : ORANGE_SMS_AUTH suffit ; autre fournisseur HTTP : URL + clé + expéditeur)
    const smsProviderReady = providerEnv === "ORANGE"
      ? Boolean(getOrangeAuth())
      : Boolean(apiUrlEnv && apiKeyEnv && senderIdEnv);
    // Garde SMS (SMS_LIVE, plafond du jour, pause « solde insuffisant ») : si aucun SMS ne peut partir,
    // on prévient quand même dans l'application, et on le dit honnêtement à la personne.
    const smsGuardBlock = await smsBlockedReason({ db: deps.getAdminDb() }, "SOS");
    // Mode « manuel » choisi par la personne : pas de SMS serveur, mais l'alerte et les notifications dans l'application restent actives.
    const manualSmsMode = req.body?.skipSms === true;
    if (manualSmsMode || !smsEnabled || !providerEnv || !smsProviderReady || smsGuardBlock) {
      // Même si le serveur SMS est désactivé, les contacts VERIFIED qui ont un compte AfriSOS
      // reçoivent leur notification in-app + WebPush (dans la limite du plafond par destinataire).
      const { getUtcDateString: getUtcDateStrDisabled } = await import("../../src/config/securityPacks");
      const nowDisabled = new Date();
      const utcDateDisabled = getUtcDateStrDisabled(nowDisabled);
      const dayEndDisabledMs = Date.parse(`${utcDateDisabled}T23:59:59.999Z`) + 24 * 60 * 60 * 1000;
      const nowDisabledIso = nowDisabled.toISOString();

      const trustedSnapDisabled = await deps.getAdminDb()
        .collection("users")
        .doc(authUser.uid)
        .collection("trustedContacts")
        .get()
        .catch(() => null);
      const verifiedWhenDisabled = (trustedSnapDisabled?.docs || [])
        .map((d: any) => ({ id: d.id, ...(d.data() as any) }))
        .filter((c: any) => c && c.status === "VERIFIED");

      const allowedWhenDisabled: Array<Record<string, any>> = [];
      for (const c of verifiedWhenDisabled) {
        const decryptedPhone = decryptTrustedContactPhone(c.phoneEncrypted);
        const cleanPhone = decryptedPhone ? decryptedPhone.trim().replace(/\s+/g, "") : "";
        const phoneHash = String(c.phoneHash || (cleanPhone ? hashPhoneNumberForContact(cleanPhone) : "")).trim();
        if (!phoneHash) continue;
        const slot = await reserveSosRecipientNotificationSlot(
          phoneHash,
          authUser.uid,
          utcDateDisabled,
          dayEndDisabledMs,
          nowDisabledIso
        );
        if (!slot.allowed) {
          console.warn(
            `[SOS Notify] Contact ignoré (${slot.reason}) pour contactId=${c.id} (phoneHash=${phoneHash.slice(0, 12)}...).`
          );
          continue;
        }
        allowedWhenDisabled.push(c);
      }

      const inAppNotifiedUserIds = await notifyVerifiedAfriSosContactsInAppAndPush(
        authUser.uid,
        sosId,
        sosData || {},
        shareUrl,
        allowedWhenDisabled
      );

      res.status(200).json({
        success: false,
        disabled: true,
        results: [],
        sentCount: 0,
        inAppNotifiedCount: inAppNotifiedUserIds.length,
        inAppNotifiedUserIds,
        smsReason: manualSmsMode ? "MANUAL" : (smsGuardBlock || "DISABLED"),
        message: manualSmsMode
          ? "Mode manuel : envoie le SMS à tes proches depuis ta liste de contacts."
          : smsGuardBlock
          ? `${userMessageFor("échec", smsGuardBlock)} Ton alerte SOS est enregistrée et tes proches qui ont AfriSOS sont notifiés dans l'application. Appelle-les aussi directement.`
          : "L'envoi automatique de SMS par le serveur est actuellement désactivé ou non configuré."
      });
      return;
    }

    // 5. Compute effective Security Pack / Free limits (dailySosSmsLimit, maxAutoContacts)
    const {
      computeEffectiveSecurityLimits,
      getUtcDateString,
      isSecurityPackEntitlementActive: isPackEntActive
    } = await import("../../src/config/securityPacks");
    const [entitlementSnap, secSettingsSnap] = await Promise.all([
      deps.getAdminDb().collection("users").doc(authUser.uid).collection("entitlements").doc("securityPack").get().catch(() => null),
      deps.getAdminDb().collection("securitySettings").doc("main").get().catch(() => null)
    ]);

    const { effective } = computeEffectiveSecurityLimits({
      entitlement: entitlementSnap && entitlementSnap.exists ? (entitlementSnap.data() as any) : null,
      settings: secSettingsSnap && secSettingsSnap.exists ? (secSettingsSnap.data() as any) : null,
      envDailyLimit: process.env.SOS_NOTIFY_DAILY_LIMIT
    });
    // Le compte Fondateur peut tester plusieurs fois par jour (le plafond global de SMS du jour, SMS_DAILY_GLOBAL_MAX, reste appliqué).
    const dailyLimit = isFounderSender(authUser) ? Math.max(Number(effective.dailySosSmsLimit) || 0, 30) : effective.dailySosSmsLimit;
    const maxAutoContacts = effective.maxAutoContacts;

    // 6. Load ONLY server-side VERIFIED trusted contacts from users/{uid}/trustedContacts
    // Client-supplied contacts in req.body are completely ignored. OPTED_OUT and PENDING are never notified.
    const trustedSnap = await deps.getAdminDb()
      .collection("users")
      .doc(authUser.uid)
      .collection("trustedContacts")
      .get();

    const verifiedContactsRaw = (trustedSnap.docs || [])
      .map((docSnap) => ({ id: docSnap.id, ...(docSnap.data() as any) }))
      .filter((c) => c && c.status === "VERIFIED");

    const contacts: Array<{ id: string; phone: string; phoneHash: string; rawContact: Record<string, any> }> = [];
    for (const c of verifiedContactsRaw) {
      if (contacts.length >= maxAutoContacts) break;
      const decryptedPhone = decryptTrustedContactPhone(c.phoneEncrypted);
      if (!decryptedPhone) continue;
      const digitsOnly = decryptedPhone.replace(/[^0-9]/g, "");
      if (digitsOnly.length >= 8 && digitsOnly.length <= 15) {
        const cleanPhone = decryptedPhone.trim().replace(/\s+/g, "");
        const phoneHash = String(c.phoneHash || hashPhoneNumberForContact(cleanPhone)).trim();
        contacts.push({
          id: String(c.id).slice(0, 64),
          phone: decryptedPhone,
          phoneHash,
          rawContact: c
        });
      }
    }

    if (contacts.length === 0) {
      res.status(200).json({
        success: true,
        results: [],
        sentCount: 0,
        inAppNotifiedCount: 0,
        inAppNotifiedUserIds: [],
        message: "Aucun contact de confiance vérifié disponible pour ce compte."
      });
      return;
    }

    // 7. Transactional Reservation & Fail-Closed Rate Limit / Ceiling Protection
    // On réserve l'envoi dans une transaction Firestore AVANT d'appeler le fournisseur SMS :
    // - Vérifie que serverContactsNotifiedAt n'est pas déjà défini (idempotence stricte anti-concurrence)
    // - Vérifie et incrémente le compteur quotidien sosNotifyCounters/{uid}_{YYYY-MM-DD} + rateLimits avec TTL
    // - Vérifie et incrémente le compteur mensuel global publicConfig/system.smsMonthlyCount
    // - Si la lecture ou la transaction échoue, l'envoi SMS est REFUSÉ (fail-closed).
    if (typeof deps.getAdminDb().runTransaction !== "function") {
      res.status(503).json({ error: "Transactions indisponibles. Envoi SMS refusé par sécurité (fail-closed)." });
      return;
    }

    const nowDate = new Date();
    const utcDateStr = getUtcDateString(nowDate);
    const reservedAtIso = nowDate.toISOString();
    const dayEndMs = Date.parse(`${utcDateStr}T23:59:59.999Z`) + 24 * 60 * 60 * 1000;
    const counterDocRef = deps.getAdminDb().collection("sosNotifyCounters").doc(`${authUser.uid}_${utcDateStr}`);
    const rateLimitDocRef = deps.getAdminDb().collection("rateLimits").doc(`sos_notify_${authUser.uid}_${utcDateStr}`);
    const packEntRef = deps.getAdminDb().collection("users").doc(authUser.uid).collection("entitlements").doc("securityPack");

    let reservedMonthlyCount = 0;
    let effectiveMonthlyLimit = 1000;
    // null = pas de plafond de pack ; sinon nombre de SMS serveur autorisés pour ce SOS (peut être 0)
    let packSmsAllowed: number | null = null;

    try {
      await deps.getAdminDb().runTransaction(async (t) => {
        const [freshSosSnap, freshConfigSnap, counterSnap, rateSnap, packEntSnap] = await Promise.all([
          t.get(sosDocRef),
          t.get(configDocRef),
          t.get(counterDocRef),
          t.get(rateLimitDocRef),
          t.get(packEntRef)
        ]);

        if (!freshSosSnap.exists) {
          throw new Error("SOS_NOT_FOUND");
        }
        const freshSosData = freshSosSnap.data() || {};
        if (freshSosData.serverContactsNotifiedAt) {
          throw new Error("ALREADY_NOTIFIED");
        }

        const freshConfig = freshConfigSnap.exists ? freshConfigSnap.data() : {};
        if (!freshConfig?.smsServerEnabled && !isFounderSender(authUser)) {
          throw new Error("SMS_DISABLED");
        }

        const smsMonthlyLimit = Number(freshConfig?.smsMonthlyLimit || 1000);
        const smsMonthlyCount = Number(freshConfig?.smsMonthlyCount || 0);
        effectiveMonthlyLimit = smsMonthlyLimit;

        if (smsMonthlyCount >= smsMonthlyLimit || smsMonthlyCount + contacts.length > smsMonthlyLimit) {
          throw new Error("MONTHLY_CEILING_REACHED");
        }

        const usedTodayCounter = counterSnap.exists ? Number(counterSnap.data()?.count || 0) : 0;
        const rateDecision = evaluateFirestoreRateLimitWindow(
          rateSnap.exists ? rateSnap.data() : undefined,
          dailyLimit,
          24 * 60 * 60 * 1000,
          nowDate.getTime()
        );

        if (usedTodayCounter >= dailyLimit || !rateDecision.allowed) {
          throw new Error("DAILY_LIMIT_REACHED");
        }

        reservedMonthlyCount = smsMonthlyCount + contacts.length;

        // Plafond TOTAL de SMS du pack (si le pack en définit un) : on réserve avant l'envoi, jamais de dépassement.
        const packEntData: any = packEntSnap && packEntSnap.exists ? packEntSnap.data() : null;
        const packCapTotal = packEntData && isPackEntActive(packEntData, nowDate.getTime()) ? Number(packEntData.smsCapTotal || 0) : 0;
        if (packCapTotal > 0) {
          const packUsed = Math.max(0, Number(packEntData.smsUsed || 0));
          const packRemaining = Math.max(0, packCapTotal - packUsed);
          packSmsAllowed = Math.min(contacts.length, packRemaining);
          if (packSmsAllowed > 0) {
            t.set(packEntRef, { smsUsed: packUsed + packSmsAllowed, updatedAt: reservedAtIso }, { merge: true });
          }
        }

        // WRITE PHASE: Réservation atomique avant l'envoi SMS
        t.set(sosDocRef, {
          serverContactsNotifiedAt: reservedAtIso,
          serverContactsNotifying: true
        }, { merge: true });

        t.set(counterDocRef, {
          uid: authUser.uid,
          date: utcDateStr,
          count: usedTodayCounter + 1,
          expiresAt: Timestamp.fromMillis(dayEndMs),
          updatedAt: reservedAtIso
        }, { merge: true });

        t.set(rateLimitDocRef, {
          key: `sos_notify_${authUser.uid}_${utcDateStr}`,
          uid: authUser.uid,
          count: Math.max(usedTodayCounter + 1, rateDecision.nextCount),
          resetAtMs: dayEndMs,
          expiresAt: Timestamp.fromMillis(dayEndMs),
          updatedAt: reservedAtIso
        }, { merge: true });

        t.set(configDocRef, {
          smsMonthlyCount: reservedMonthlyCount,
          updatedAt: reservedAtIso
        }, { merge: true });
      });
    } catch (txErr: any) {
      const code = txErr?.message || "";
      if (code === "ALREADY_NOTIFIED") {
        res.status(400).json({ error: "Les contacts de confiance ont déjà été notifiés par le serveur pour ce SOS." });
        return;
      }
      if (code === "SMS_DISABLED") {
        res.status(200).json({
          success: false,
          disabled: true,
          results: [],
          sentCount: 0,
          message: "L'envoi automatique de SMS par le serveur est actuellement désactivé."
        });
        return;
      }
      if (code === "MONTHLY_CEILING_REACHED") {
        res.status(403).json({ error: "Plafond global de SMS mensuels atteint par le système." });
        return;
      }
      if (code === "DAILY_LIMIT_REACHED") {
        res.status(429).json({
          error: `Limite de ${dailyLimit} SOS avec SMS automatiques atteinte aujourd'hui. Appelez directement les secours. Le Pack Sécurité augmente cette limite.`
        });
        return;
      }
      console.error("[SOS Notify] Échec lecture/transaction compteur (fail-closed):", txErr);
      res.status(503).json({
        error: "Vérification des compteurs SMS indisponible. Envoi SMS refusé par sécurité (fail-closed), mais votre alerte SOS est bien enregistrée."
      });
      return;
    }

    // 7bis. Garde-fou DÉFAUT 1 (a) : Plafond par destinataire sur tout le serveur
    // Maximum 5 notifications par 24h et maximum 2 émetteurs (uid) différents par 24h par phoneHash.
    // Si le plafond est atteint ou si le compteur destinataire échoue, on ignore CE contact seulement
    // (sans bloquer le reste du SOS ni les autres contacts).
    const allowedContactsForSms: Array<{ id: string; phone: string; phoneHash: string; rawContact: Record<string, any> }> = [];
    const allowedVerifiedContactsForInApp: Array<Record<string, any>> = [];

    for (const c of contacts) {
      const slot = await reserveSosRecipientNotificationSlot(
        c.phoneHash,
        authUser.uid,
        utcDateStr,
        dayEndMs,
        reservedAtIso
      );
      if (!slot.allowed) {
        console.warn(
          `[SOS Notify] Contact ignoré pour plafond/erreur compteur destinataire (${slot.reason}) : contactId=${c.id}, phoneHash=${c.phoneHash ? c.phoneHash.slice(0, 12) + "..." : "unknown"}`
        );
        continue;
      }
      allowedContactsForSms.push(c);
      allowedVerifiedContactsForInApp.push(c.rawContact);
    }

    // 8. Notification in-app + WebPush pour les contacts VERIFIED autorisés ayant un compte AfriSOS
    const inAppNotifiedUserIds = await notifyVerifiedAfriSosContactsInAppAndPush(
      authUser.uid,
      sosId,
      sosData || {},
      shareUrl,
      allowedVerifiedContactsForInApp
    );

    // 9. Choose SmsProvider (Orange ou HTTP ; jamais de faux succès avec un fournisseur inconnu)
    const smsProvider: any = providerEnv === 'ORANGE' && getOrangeAuth()
      ? new OrangeSmsProvider(getOrangeAuth(), process.env.ORANGE_SMS_SENDER || "tel:+2250000", senderIdEnv || undefined)
      : providerEnv === 'HTTP' && apiUrlEnv && apiKeyEnv && senderIdEnv
        ? new HttpSmsProvider(apiUrlEnv, apiKeyEnv, senderIdEnv)
        : new EmptySmsProvider();

    // Clean text for optimal characters count & removing accents
    const firstName = (sosData?.userName || "Un proche").split(' ')[0];
    const zoneName = sosData?.city || "Sa position";
    const positionText = buildSosSmsPositionText(sosData);
    const rawMessage = `${firstName} a declenche une alerte SOS AfriSOS a ${zoneName}. ${positionText}. Appelle-le ou prevenez les secours (170/180/185).`;
    const messageToSend = cleanSmsText(rawMessage);

    // 10. Process and send SMS notifications (un vrai SOS ne plante jamais si un SMS échoue)
    const serverSmsNotified = sosData?.serverSmsNotified || {};
    const notifiedIds: string[] = sosData?.serverSmsNotifiedIds || [];
    let smsSentCount = 0;
    let lastSmsBlockReason: string | null = null;
    const smsRawStatuses: Record<string, string> = {};
    const results: Array<{
      contactId: string;
      phone: string;
      providerMessageId?: string;
      status: string;
      ok: boolean;
    }> = [];

    const smsTargets = packSmsAllowed === null ? allowedContactsForSms : allowedContactsForSms.slice(0, packSmsAllowed);
    for (const c of smsTargets) {
      if (!c.phone) continue;
      const cleanPhone = normalizePhoneNumber(c.phone);

      let smsResult: any;
      try {
        const g = await sendSmsGuarded("SOS", smsProvider, cleanPhone, messageToSend, { sosId, contactId: c.id });
        if (!g.sent && g.reason) lastSmsBlockReason = g.reason;
        smsResult = { id: g.id || "", status: g.sent ? 'envoyé' : (g.status === 'simulé' ? 'simulé' : 'échec') };
        smsRawStatuses[c.id] = g.status;
      } catch (sendErr) {
        console.warn("[SOS Notify] Erreur fournisseur SMS isolée (SOS maintenu):", sendErr);
        smsResult = { id: "", status: 'échec' };
      }

      const nowEntryIso = new Date().toISOString();
      const deliveryLabel = smsResult.status === 'envoyé' ? 'livré' : 'échec';
      serverSmsNotified[c.id] = {
        providerMessageId: smsResult.id,
        status: smsResult.status,
        timestamp: nowEntryIso
      };
      if (smsResult.id) notifiedIds.push(smsResult.id);

      if (smsResult.status === 'envoyé') {
        smsSentCount++;
      }

      results.push({
        contactId: c.id,
        phone: maskPhoneNumberForContact(cleanPhone),
        providerMessageId: smsResult.id,
        status: smsRawStatuses[c.id] || smsResult.status,
        ok: smsResult.status === 'envoyé'
      });

      if (typeof sosDocRef.collection === "function") {
        await sosDocRef.collection("notifications").doc(c.id).set({
          contactId: c.id,
          phoneMasked: maskPhoneNumberForContact(cleanPhone),
          providerMessageId: smsResult.id || null,
          status: deliveryLabel,
          rawStatus: smsResult.status,
          timestamp: nowEntryIso
        }, { merge: true }).catch(() => {});
      }
    }

    // Plafond de pack : on rend au pack les SMS réservés mais non envoyés (échec ou contact ignoré).
    if (packSmsAllowed !== null && packSmsAllowed > smsSentCount) {
      await packEntRef.update({ smsUsed: FieldValue.increment(-(packSmsAllowed - smsSentCount)) }).catch(() => {});
    }
    const packSmsCapReached = packSmsAllowed !== null && packSmsAllowed < contacts.length;

    const isCeilingAlertActive = reservedMonthlyCount >= (effectiveMonthlyLimit * 0.8);

    // 11. Finalize SOS Alert Document with SMS delivery statuses
    const notifiedAt = new Date().toISOString();
    await sosDocRef.update({
      serverContactsNotifiedAt: reservedAtIso,
      serverContactsNotifying: false,
      serverSmsNotified,
      serverSmsNotifiedIds: notifiedIds,
      trustedContactsInAppNotifiedUserIds: inAppNotifiedUserIds
    }).catch(() => {});

    // 12. Log in deploymentAuditLogs
    await deps.getAdminDb().collection("deploymentAuditLogs").add({
      timestamp: notifiedAt,
      who: authUser.email || authUser.uid || "unknown",
      action: "SMS_NOTIFY_CONTACTS",
      sosId,
      sentCount: smsSentCount,
      inAppNotifiedCount: inAppNotifiedUserIds.length,
      warningAt80: isCeilingAlertActive
    }).catch(() => {});

    res.json({
      success: smsSentCount > 0,
      sosRecorded: true,
      results,
      sentCount: smsSentCount,
      inAppNotifiedCount: inAppNotifiedUserIds.length,
      inAppNotifiedUserIds,
      packSmsCapReached,
      message: smsSentCount > 0
        ? `${smsSentCount} SMS envoyé(s) avec succès par le serveur.${packSmsCapReached ? " Le plafond de SMS de ton pack est atteint : envoie aussi le SOS depuis ton propre téléphone." : ""}`
        : (packSmsCapReached
            ? "Alerte SOS maintenue. Le plafond de SMS de ton pack est atteint : envoie le SOS depuis ton propre téléphone (gratuit)."
            : (lastSmsBlockReason && lastSmsBlockReason !== "FAILED"
                ? `${userMessageFor("échec", lastSmsBlockReason as any)} Ton alerte SOS est enregistrée et tes proches qui ont AfriSOS sont notifiés dans l'application. Appelle-les aussi directement.`
                : "Alerte SOS maintenue, mais l'envoi SMS aux contacts a échoué.")),
      warningAt80: isCeilingAlertActive
    });
  } catch (err: any) {
    console.error("[Notify Contacts server error]:", err);
    res.status(500).json({ error: "Erreur serveur lors de la notification des contacts." });
  }
}));

// 9. POST /api/sms/delivery-status Webhook (Secured by Secret Token in Authorization header ONLY)
const handleSmsDeliveryStatus = async (req: express.Request, res: express.Response) => {
  const webhookSecret = (process.env.SMS_WEBHOOK_SECRET || "").trim();
  if (!webhookSecret) {
    res.status(503).json({ error: "Webhook non configuré" });
    return;
  }

  // Sécurité : refuser tout secret passé dans l'URL (?secret=...) pour éviter la fuite dans les journaux HTTP
  if (req.query && req.query.secret !== undefined) {
    res.status(401).json({ error: "Non autorise. Le secret ne doit jamais etre transmis dans l'URL (?secret=)." });
    return;
  }

  const authHeader = typeof req.headers["authorization"] === "string" ? req.headers["authorization"].trim() : "";
  if (!authHeader) {
    res.status(401).json({ error: "Non autorise. En-tete Authorization requis." });
    return;
  }

  const providedToken = authHeader.replace(/^Bearer\s+/i, "").trim();

  const expectedBuf = Buffer.from(webhookSecret, "utf8");
  const providedBuf = Buffer.from(providedToken, "utf8");
  const isValidSecret =
    providedBuf.length > 0 &&
    expectedBuf.length === providedBuf.length &&
    crypto.timingSafeEqual(expectedBuf, providedBuf);

  if (!isValidSecret) {
    res.status(401).json({ error: "Non autorise. Jeton de securite non valide." });
    return;
  }

  const { providerMessageId, status } = req.body || {};
  if (!providerMessageId || !status) {
    res.status(400).json({ error: "providerMessageId et status requis." });
    return;
  }

  try {
    if (!deps.getAdminDb()) {
      res.status(500).json({ error: "Base de donnees non disponible." });
      return;
    }

    // Find the SOS Alert containing this message ID in serverSmsNotifiedIds array
    const qSnap = await deps.getAdminDb().collection("sosAlerts")
      .where("serverSmsNotifiedIds", "array-contains", providerMessageId)
      .limit(1)
      .get();

    if (qSnap.empty) {
      res.status(404).json({ error: "Alerte SOS correspondante non trouvee." });
      return;
    }

    const sosDoc = qSnap.docs[0];
    const sosData = sosDoc.data();
    const updatedNotified = { ...sosData.serverSmsNotified };

    for (const contactId in updatedNotified) {
      if (updatedNotified[contactId].providerMessageId === providerMessageId) {
        const normalizedDelivery = status === 'delivered' ? 'livré' : 'échec';
        const updatedAtIso = new Date().toISOString();
        updatedNotified[contactId].status = normalizedDelivery;
        updatedNotified[contactId].timestamp = updatedAtIso;
        if (typeof sosDoc.ref.collection === "function") {
          await sosDoc.ref.collection("notifications").doc(contactId).set({
            contactId,
            providerMessageId,
            status: normalizedDelivery,
            timestamp: updatedAtIso
          }, { merge: true }).catch(() => {});
        }
      }
    }

    await sosDoc.ref.update({
      serverSmsNotified: updatedNotified
    });

    res.json({ success: true, message: "Statut mis a jour." });
  } catch (err: any) {
    console.error("[SMS Webhook Error]:", err);
    res.status(500).json({ error: "Erreur serveur." });
  }
};

app.post("/api/sms/delivery-status", handleSmsDeliveryStatus);

// 9bis. POST /api/sos/send-contact-sms : envoi automatique d'UN SMS d'alerte vers UN proche vérifié (bouton « SMS » en mode automatique).
// Mêmes protections que notify-contacts : contact VERIFIED du compte, interrupteur SMS, garde SMS, plafond quotidien et mensuel.
// En cas de refus, la réponse porte fallback:true : l'application ouvre alors le SMS du téléphone (mode manuel).
app.post("/api/sos/send-contact-sms", async (req, res) => {
  const authUser = await authenticateFirebaseRequest(req);
  if (!authUser) {
    res.status(401).json({ error: "Authentification requise." });
    return;
  }
  const fail = (status: number, message: string) => res.status(status).json({ success: false, fallback: true, message });
  let stage = "debut";
  try {
    if (!deps.getAdminDb()) return fail(500, "Base de données non disponible.");
    const contactId = typeof req.body?.contactId === "string" ? req.body.contactId.slice(0, 64) : "";
    const sosId = typeof req.body?.sosId === "string" ? req.body.sosId.slice(0, 128) : "";
    if (!contactId) return fail(400, "Contact manquant.");

    stage = "config";
    const providerEnv = process.env.SMS_PROVIDER;
    const apiUrlEnv = process.env.SMS_API_URL;
    const apiKeyEnv = process.env.SMS_API_KEY;
    const senderIdEnv = process.env.SMS_SENDER_ID;
    const configDocRef = deps.getAdminDb().collection("publicConfig").doc("system");
    const configSnap = await configDocRef.get();
    const configData: any = configSnap.exists ? configSnap.data() : {};
    const smsEnabled = Boolean(configData?.smsServerEnabled) || isFounderSender(authUser);
    const smsProviderReady = providerEnv === "ORANGE"
      ? Boolean(getOrangeAuth())
      : Boolean(apiUrlEnv && apiKeyEnv && senderIdEnv);
    if (!smsEnabled || !providerEnv || !smsProviderReady) {
      return fail(200, "L'envoi automatique n'est pas disponible. Ouverture de ton SMS.");
    }
    stage = "garde-sms";
    const guardBlock = await smsBlockedReason({ db: deps.getAdminDb() }, "SOS");
    if (guardBlock) return fail(200, `${userMessageFor("échec", guardBlock)} Ouverture de ton SMS.`);

    stage = "contact";
    const contactSnap = await deps.getAdminDb().collection("users").doc(authUser.uid).collection("trustedContacts").doc(contactId).get();
    const contact: any = contactSnap.exists ? contactSnap.data() : null;
    if (!contact || contact.status !== "VERIFIED") {
      return fail(200, "Ce proche n'est pas encore vérifié. Ouverture de ton SMS.");
    }
    const decryptedPhone = decryptTrustedContactPhone(contact.phoneEncrypted);
    const digits = (decryptedPhone || "").replace(/[^0-9]/g, "");
    if (!decryptedPhone || digits.length < 8 || digits.length > 15) {
      return fail(200, "Numéro du proche invalide. Ouverture de ton SMS.");
    }

    stage = "alerte-sos";
    // Texte : on reprend la position du SOS actif s'il appartient bien à la personne.
    let sosData: any = null;
    if (sosId) {
      const sosSnap = await deps.getAdminDb().collection("sosAlerts").doc(sosId).get();
      const d: any = sosSnap.exists ? sosSnap.data() : null;
      if (d && d.userId === authUser.uid) sosData = d;
    }

    stage = "plafonds";
    // Plafond quotidien (même compteur que le SOS) + plafond mensuel, réservés AVANT l'envoi (fail-closed).
    const { computeEffectiveSecurityLimits, getUtcDateString } = await import("../../src/config/securityPacks");
    const [entitlementSnap, secSettingsSnap] = await Promise.all([
      deps.getAdminDb().collection("users").doc(authUser.uid).collection("entitlements").doc("securityPack").get().catch(() => null),
      deps.getAdminDb().collection("securitySettings").doc("main").get().catch(() => null)
    ]);
    const { effective } = computeEffectiveSecurityLimits({
      entitlement: entitlementSnap && entitlementSnap.exists ? (entitlementSnap.data() as any) : null,
      settings: secSettingsSnap && secSettingsSnap.exists ? (secSettingsSnap.data() as any) : null,
      envDailyLimit: process.env.SOS_NOTIFY_DAILY_LIMIT
    });
    const perContactDailyMax = isFounderSender(authUser) ? 30 : Math.max(1, Number(effective.dailySosSmsLimit) || 3);
    if (typeof deps.getAdminDb().runTransaction !== "function") return fail(503, "Envoi refusé par sécurité.");
    const now = new Date();
    const dateStr = getUtcDateString(now);
    const dayEndMs = Date.parse(`${dateStr}T23:59:59.999Z`) + 24 * 60 * 60 * 1000;
    const quotaRef = deps.getAdminDb().collection("sosContactSmsCounters").doc(`${authUser.uid}_${contactId}_${dateStr}`);
    try {
      await deps.getAdminDb().runTransaction(async (t: any) => {
        const [q, cfg] = await Promise.all([t.get(quotaRef), t.get(configDocRef)]);
        const used = q.exists ? Number(q.data()?.count || 0) : 0;
        if (used >= perContactDailyMax) throw new Error("DAILY_LIMIT_REACHED");
        const monthlyCount = Number((cfg.exists ? cfg.data() : {})?.smsMonthlyCount || 0);
        const monthlyLimit = Number((cfg.exists ? cfg.data() : {})?.smsMonthlyLimit || 1000);
        if (monthlyCount + 1 > monthlyLimit) throw new Error("MONTHLY_CEILING_REACHED");
        t.set(quotaRef, { uid: authUser.uid, contactId, date: dateStr, count: used + 1, expiresAt: Timestamp.fromMillis(dayEndMs), updatedAt: now.toISOString() }, { merge: true });
        t.set(configDocRef, { smsMonthlyCount: monthlyCount + 1, updatedAt: now.toISOString() }, { merge: true });
      });
    } catch (txErr: any) {
      const code = txErr?.message || "";
      if (code === "DAILY_LIMIT_REACHED") return fail(200, "Limite d'envois du jour atteinte pour ce proche. Ouverture de ton SMS.");
      if (code === "MONTHLY_CEILING_REACHED") return fail(200, "Limite mensuelle de SMS atteinte. Ouverture de ton SMS.");
      return fail(503, "Envoi refusé par sécurité. Ouverture de ton SMS.");
    }

    stage = "fournisseur";
    const smsProvider: any = providerEnv === 'ORANGE' && getOrangeAuth()
      ? new OrangeSmsProvider(getOrangeAuth(), process.env.ORANGE_SMS_SENDER || "tel:+2250000", senderIdEnv || undefined)
      : providerEnv === 'HTTP' && apiUrlEnv && apiKeyEnv && senderIdEnv
        ? new HttpSmsProvider(apiUrlEnv, apiKeyEnv, senderIdEnv)
        : new EmptySmsProvider();
    const firstName = String(sosData?.userName || "Un proche").split(' ')[0];
    const zoneName = sosData?.city || "Sa position";
    const positionText = buildSosSmsPositionText(sosData);
    const messageToSend = cleanSmsText(`${firstName} a declenche une alerte SOS AfriSOS a ${zoneName}. ${positionText}. Appelle-le ou prevenez les secours (170/180/185).`);
    stage = "envoi";
    const g = await sendSmsGuarded("SOS", smsProvider, normalizePhoneNumber(decryptedPhone.trim().replace(/\s+/g, "")), messageToSend, { sosId: sosId || undefined, contactId });
    if (!g.sent) {
      // Aucun SMS n'est parti : on rend la place réservée (plafond du proche et plafond mensuel).
      await Promise.allSettled([
        quotaRef.set({ count: FieldValue.increment(-1), updatedAt: new Date().toISOString() }, { merge: true }),
        configDocRef.set({ smsMonthlyCount: FieldValue.increment(-1), updatedAt: new Date().toISOString() }, { merge: true })
      ]);
      return fail(200, `${userMessageFor("échec", (g.reason as any) || "FAILED")} Ouverture de ton SMS.`);
    }
    res.status(200).json({ success: true, fallback: false, message: "SMS remis à l'opérateur. S'il n'arrive pas, vérifie le numéro et le réseau de ton proche." });
  } catch (err) {
    console.error("[send-contact-sms] étape=" + stage, (err as any)?.message || err);
    return res.status(500).json({ success: false, fallback: true, stage, message: `Erreur serveur (étape : ${stage}). Ouverture de ton SMS.` });
  }
});

// 10. POST /api/sos/test-sms-founder (Sovereign Founder Only Test SMS)
app.post("/api/sos/test-sms-founder", async (req, res) => {
  const authUser = await authenticateFirebaseRequest(req);
  if (!authUser) {
    res.status(401).json({ error: "Authentification requise." });
    return;
  }

  try {
    if (!deps.getAdminDb()) {
      res.status(500).json({ error: "Base de donnees non disponible." });
      return;
    }

    // Check founder status strictly
    const founderUids = await getFounderUids(authUser);
    if (!founderUids.has(authUser.uid)) {
      res.status(403).json({ error: "FORBIDDEN - Reserve aux Fondateurs" });
      return;
    }

    // Get Founder's registered phone
    const userSnap = await deps.getAdminDb().collection("users").doc(authUser.uid).get();
    const userData = userSnap.data();
    const founderPhone = userData?.phone;

    if (!founderPhone) {
      res.status(400).json({ error: "Aucun numero de telephone enregistre dans votre profil Fondateur." });
      return;
    }

    const cleanPhone = normalizePhoneNumber(founderPhone);
    const smsProvider: any = buildSmsProvider() || new EmptySmsProvider();

    const textToSend = "TEST : Ceci est un SMS d'alerte de test AfriSOS.";
    const guarded = await sendSmsGuarded("TEST", smsProvider, cleanPhone, textToSend);
    const result = { id: guarded.id || "", status: guarded.status };

    await deps.getAdminDb().collection("deploymentAuditLogs").add({
      timestamp: new Date().toISOString(),
      who: authUser.email,
      action: "SMS_TEST_FOUNDER",
      to: cleanPhone.replace(/.(?=.{2})/g, "*"),
      status: result.status
    });

    res.json({
      success: guarded.sent,
      phone: cleanPhone.replace(/.(?=.{2})/g, "*"),
      status: result.status,
      message: guarded.sent
        ? `SMS de test envoyé au ${cleanPhone.replace(/.(?=.{2})/g, "*")}.`
        : guarded.userMessage
    });
  } catch (err: any) {
    console.error("[Test SMS Founder Error]:", err);
    res.status(500).json({ error: publicErrorMessage(err, "Erreur interne") });
  }
});


  return { handleSosNotifyContacts, handleSmsDeliveryStatus };
}

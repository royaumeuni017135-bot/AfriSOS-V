import type express from "express";

export const TOPUP_RATE_LIMIT_MAX_PER_HOUR = 5;
export const TOPUP_RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 heure

/**
 * Normalisation stricte de la référence de transaction Mobile Money.
 * Partagée avec les routes d'abonnement Pro et de vérification.
 */
export function normalizeTransactionReference(rawRef: any): string {
  return String(rawRef || "").trim().toUpperCase().replace(/\\s+/g, "");
}

export interface WalletTopupRequestDeps {
  getAdminDb: () => any;
  authenticateFirebaseRequest: (req: any) => Promise<any>;
  assertModuleOperationalForCitizen: (
    req: any,
    moduleId: string,
    displayName: string,
    options?: { parentId?: string; parentDisplayName?: string }
  ) => Promise<{ allowed: boolean; status?: number; error?: string }>;
  isValidUserProofMediaUrl: (url: string, uid: string, folderPrefix: string) => boolean;
  evaluateFirestoreRateLimitWindow: (existingData: any, options: any) => any;
  getFounderUids: (authUser?: any) => Promise<Set<string>>;
  sendFounderPushNotification: (
    title: string,
    body: string,
    data?: Record<string, string>
  ) => Promise<any>;
}

/**
 * Construit le gestionnaire de demande de recharge Wallet.
 * Les dépendances sont injectées depuis server.ts pour garder le comportement
 * et les points d'intégration existants tout en isolant cette route.
 */
export function createWalletTopupRequestHandler(deps: WalletTopupRequestDeps) {
  const {
    getAdminDb,
    authenticateFirebaseRequest,
    assertModuleOperationalForCitizen,
    isValidUserProofMediaUrl,
    evaluateFirestoreRateLimitWindow,
    getFounderUids,
    sendFounderPushNotification
  } = deps;

async function handleWalletTopupRequest(req: express.Request, res: express.Response) {
  const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
  if (!authUser) {
    return res.status(401).json({ 
      success: false, 
      error: "Non autorisé: Authentification requise." 
    });
  }

  // Contrôle d'adresse e-mail vérifiée : les utilisateurs avec e-mail non vérifié ne peuvent pas recharger
  if (authUser.email && authUser.email_verified === false && !authUser.supremeFounder) {
    return res.status(403).json({
      success: false,
      error: "EMAIL_NOT_VERIFIED",
      message: "Veuillez confirmer votre adresse e-mail pour accéder aux recharges de portefeuille."
    });
  }

  const adminDb = getAdminDb();
  const db = (req as any)._testDb || adminDb;

  // Contrôle du statut et de la visibilité du module wallet_recharge et du parent wallet (fail-closed, fondateur exempté)
  if (!(req as any)._skipModuleCheck) {
    const modCheck = await assertModuleOperationalForCitizen(req, "wallet_recharge", "Recharge Wallet", {
      parentId: "wallet",
      parentDisplayName: "Wallet Souverain"
    });
    if (!modCheck.allowed) {
      return res.status(modCheck.status || 403).json({ success: false, error: modCheck.error });
    }
  }

  const {
    amount: rawAmount,
    amountXof: rawAmountXof,
    method: rawMethod,
    paymentMethod: rawPaymentMethod,
    senderPhone,
    accountName,
    transferTimestamp,
    operatorReference,
    proofMediaUrl,
    userName
  } = req.body || {};

  const amount = rawAmount !== undefined ? rawAmount : rawAmountXof;
  const method = rawMethod || rawPaymentMethod;

  if (
    amount === undefined ||
    !method ||
    !senderPhone ||
    !accountName ||
    !transferTimestamp ||
    !operatorReference ||
    !proofMediaUrl
  ) {
    return res.status(400).json({
      success: false,
      error: "Tous les champs sont obligatoires (montant, réseau, numéro émetteur, nom du compte, date/heure, référence et capture d'écran)."
    });
  }

  const cleanAccountName = typeof accountName === "string" ? accountName.trim() : "";
  const cleanUserName = userName !== undefined && userName !== null ? String(userName).trim() : "";
  const cleanSenderPhone = typeof senderPhone === "string" ? senderPhone.trim() : "";
  const rawOperatorReference = typeof operatorReference === "string" ? operatorReference.trim() : "";

  if (!cleanAccountName || cleanAccountName.length > 80) {
    return res.status(400).json({
      success: false,
      error: "Le nom du compte (accountName) est obligatoire et ne doit pas dépasser 80 caractères."
    });
  }

  if (cleanUserName.length > 80) {
    return res.status(400).json({
      success: false,
      error: "Le nom d'utilisateur (userName) ne doit pas dépasser 80 caractères."
    });
  }

  if (!cleanSenderPhone || cleanSenderPhone.length > 20) {
    return res.status(400).json({
      success: false,
      error: "Le numéro émetteur (senderPhone) est obligatoire et ne doit pas dépasser 20 caractères."
    });
  }

  if (!rawOperatorReference || rawOperatorReference.length > 64) {
    return res.status(400).json({
      success: false,
      error: "La référence de transaction (operatorReference) est obligatoire et ne doit pas dépasser 64 caractères."
    });
  }

  // Validation stricte de proofMediaUrl : clé R2 de l'utilisateur (wallet/proofs/{uid}/) ou https vers le domaine de stockage R2 configuré (refuse data: et URL libres)
  const cleanProofKey = String(proofMediaUrl || "").trim();
  if (!isValidUserProofMediaUrl(cleanProofKey, authUser.uid, "wallet/proofs")) {
    return res.status(400).json({
      success: false,
      error: "Preuve de paiement invalide : clé de reçu non autorisée. La preuve de transfert doit être une clé de stockage valide de votre compte ou une URL https vers le domaine de stockage officiel (data: et URL externes refusés)."
    });
  }

  let minTopupAmount = 500;
  let maxTopupAmount = 500000;
  try {
    if (db) {
      const configSnap = await db.collection("appConfig").doc("wallet").get();
      if (configSnap.exists) {
        const cfg = configSnap.data();
        if (typeof cfg?.minTopupAmount === "number" && cfg.minTopupAmount > 0) {
          minTopupAmount = cfg.minTopupAmount;
        }
        if (typeof cfg?.maxTopupAmount === "number" && cfg.maxTopupAmount > 0) {
          maxTopupAmount = cfg.maxTopupAmount;
        }
      }
    }
  } catch (cfgErr) {
    console.warn("[Topup Config Warning]: Could not fetch appConfig/wallet, using defaults:", cfgErr);
  }

  const parsedAmount = Number(amount);
  if (!Number.isFinite(parsedAmount) || parsedAmount < minTopupAmount || parsedAmount > maxTopupAmount) {
    return res.status(400).json({
      success: false,
      error: `Le montant de recharge doit être compris entre ${minTopupAmount.toLocaleString("fr-FR")} et ${maxTopupAmount.toLocaleString("fr-FR")} XOF.`
    });
  }

  const validMethods = ["WAVE", "ORANGE_MONEY", "MTN_MOMO", "MOOV_MONEY", "PI_SPI"];
  if (!validMethods.includes(method)) {
    return res.status(400).json({
      success: false,
      error: "Réseau Mobile Money invalide."
    });
  }

  const transferDate = new Date(transferTimestamp);
  if (isNaN(transferDate.getTime())) {
    return res.status(400).json({
      success: false,
      error: "Date et heure du transfert invalides."
    });
  }
  const now = Date.now();
  const transferTime = transferDate.getTime();
  if (transferTime > now + 5 * 60 * 1000) {
    return res.status(400).json({
      success: false,
      error: "La date et l'heure du transfert ne peuvent pas être dans le futur."
    });
  }
  const maxPastAge = 72 * 60 * 60 * 1000;
  if (now - transferTime > maxPastAge) {
    return res.status(400).json({
      success: false,
      error: "La date du transfert ne peut pas dater de plus de 72 heures."
    });
  }

  const normalizedReference = normalizeTransactionReference(rawOperatorReference);
  if (!normalizedReference || normalizedReference.length < 3 || normalizedReference.length > 64) {
    return res.status(400).json({
      success: false,
      error: "Référence de transaction invalide (3 à 64 caractères requis)."
    });
  }

  if (!db) {
    return res.status(503).json({ success: false, error: "Base de données indisponible." });
  }

  try {
    const topupId = `top_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    const result = await db.runTransaction(async (transaction: any) => {
      const rateLimitDocId = `wallet_topup_${authUser.uid}`.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 128);
      const rateLimitRef = db.collection("rateLimits").doc(rateLimitDocId);

      // 1. ALL READS FIRST
      const rlSnap = await transaction.get(rateLimitRef);
      const rlEval = evaluateFirestoreRateLimitWindow(rlSnap.exists ? rlSnap.data() : null, {
        scope: "wallet_topup",
        subject: authUser.uid,
        windowMs: TOPUP_RATE_LIMIT_WINDOW_MS,
        max: TOPUP_RATE_LIMIT_MAX_PER_HOUR,
        nowMs: now
      });
      if (!rlEval.allowed) {
        const rlErr: any = new Error("RATE_LIMIT_EXCEEDED: Trop de demandes de recharge récentes. Veuillez patienter avant de réessayer.");
        rlErr.statusCode = 429;
        rlErr.retryAfterSec = rlEval.retryAfterSec;
        throw rlErr;
      }

      const founderUids = await getFounderUids(authUser);
      if (!founderUids.has(authUser.uid)) {
        const moduleRef = db.collection("systemModules").doc("wallet_recharge");
        const moduleSnap = await transaction.get(moduleRef);
        if (moduleSnap.exists && moduleSnap.data()?.active === false) {
          throw new Error("MODULE_DISABLED: Le module de rechargement du Wallet est temporairement suspendu.");
        }
      }

      const existingRefQuery = db.collection("creditTopups")
        .where("method", "==", method)
        .where("operatorReference", "==", normalizedReference);

      const existingRefSnap = await transaction.get(existingRefQuery);
      if (!existingRefSnap.empty) {
        throw new Error("Cette référence de transaction a déjà été utilisée pour ce réseau.");
      }

      const userPendingQuery = db.collection("creditTopups")
        .where("userId", "==", authUser.uid)
        .where("status", "==", "PENDING");

      const userPendingSnap = await transaction.get(userPendingQuery);
      if (userPendingSnap.size >= 3) {
        throw new Error("Vous avez déjà 3 demandes de recharge en attente de validation. Veuillez patienter avant d'en soumettre une nouvelle.");
      }

      const finalUserName = (cleanUserName || authUser.email || "Citoyen AfriSOS").slice(0, 80);

      const newTopupDoc = {
        id: topupId,
        userId: authUser.uid,
        userName: finalUserName,
        userPhone: cleanSenderPhone,
        senderPhone: cleanSenderPhone,
        accountName: cleanAccountName,
        amount: parsedAmount,
        currency: "XOF",
        method,
        operatorReference: normalizedReference,
        transferTimestamp: transferDate.toISOString(),
        proofMediaUrl: cleanProofKey,
        status: "PENDING",
        createdAt: new Date().toISOString()
      };

      // 2. WRITES
      transaction.set(rateLimitRef, rlEval.docPayload);
      transaction.set(db.collection("creditTopups").doc(topupId), newTopupDoc);
      return { success: true, topupId };
    });

    // Création notification interne + Push VAPID au Fondateur
    if (result && result.success && result.topupId && adminDb) {
      try {
        const notifId = `notif_topup_${result.topupId}`;
        const notifPayload = {
          id: notifId,
          title: "Nouvelle demande de recharge",
          message: `${parsedAmount.toLocaleString("fr-FR")} XOF via ${method} (${normalizedReference})`,
          type: "TOPUP_REQUEST",
          amount: parsedAmount,
          operator: method,
          topupId: result.topupId,
          read: false,
          createdAt: new Date().toISOString(),
          userId: "FOUNDER_BROADCAST",
          targetRole: "FOUNDER",
          route: "founder_finance",
          url: `/?route=founder_finance&topupId=${result.topupId}`
        };

        await adminDb.collection("notifications").doc(notifId).set(notifPayload);
        await adminDb.collection("founder_notifications").doc(notifId).set(notifPayload);

        // Envoi push VAPID asynchrone non-bloquant
        sendFounderPushNotification(
          "Nouvelle demande de recharge",
          `${parsedAmount.toLocaleString("fr-FR")} XOF via ${method}`,
          {
            type: "TOPUP_REQUEST",
            route: "founder_finance",
            topupId: result.topupId,
            url: `/?route=founder_finance&topupId=${result.topupId}`
          }
        ).catch((pErr) => {
          console.warn("[Topup Push Warning]:", pErr);
        });
      } catch (notifErr) {
        console.warn("[Topup Notif Warning]:", notifErr);
      }
    }

    return res.status(200).json(result);
  } catch (err: any) {
    console.error("[Topup Request Error]:", err);
    const statusCode = err?.statusCode === 429 ? 429 : 400;
    if (statusCode === 429 && err?.retryAfterSec && typeof res.setHeader === "function") {
      res.setHeader("Retry-After", String(err.retryAfterSec));
    }
    return res.status(statusCode).json({
      success: false,
      error: err.message || "Erreur lors de l'enregistrement de la recharge."
    });
  }
}


  return handleWalletTopupRequest;
}

export function registerWalletTopupRequestRoute(app: express.Express, deps: WalletTopupRequestDeps) {
  const handleWalletTopupRequest = createWalletTopupRequestHandler(deps);
  app.post("/api/wallet/topup-request", handleWalletTopupRequest);
  return { handleWalletTopupRequest };
}

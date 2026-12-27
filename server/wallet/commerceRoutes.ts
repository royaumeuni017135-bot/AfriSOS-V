import type express from "express";
import { BUSINESS_PLANS as SERVER_BUSINESS_PLANS } from "../../shared/pricing";
import { publicErrorMessage } from "../security/publicError";

export interface CommerceRoutesDeps {
  getAdminDb: () => any;
  getAdminAuth: () => any;
  authenticateFirebaseRequest: (req: any) => Promise<any>;
  verifyFounderAuth: (req: any) => Promise<{ authorized: boolean; email?: string; uid?: string; error?: string }>;
  assertModuleOperationalForCitizen: (
    req: any,
    moduleId: string,
    displayName: string,
    options?: { parentId?: string; parentDisplayName?: string; defaultStatus?: string }
  ) => Promise<{ allowed: boolean; status?: number; error?: string }>;
  rejectIfEmailUnverified: (res: any, authUser: any, customMessage?: string) => boolean;
  isValidUserProofMediaUrl: (proofMediaUrl: unknown, uid: string, folderPrefix?: string) => boolean;
  normalizeTransactionReference: (rawRef: any) => string;
  isReceiptAutoSendEnabled: () => Promise<boolean>;
  deliverReceiptEmail: (receiptId: string) => Promise<any>;
}

export function registerCommerceRoutes(app: express.Express, deps: CommerceRoutesDeps): void {
  const {
    getAdminDb,
    getAdminAuth,
    authenticateFirebaseRequest,
    verifyFounderAuth,
    assertModuleOperationalForCitizen,
    rejectIfEmailUnverified,
    isValidUserProofMediaUrl,
    normalizeTransactionReference,
    isReceiptAutoSendEnabled,
    deliverReceiptEmail,
  } = deps;

  app.get("/api/admin/promo-codes", async (req, res) => {
    const authUser = await verifyFounderAuth(req);
    if (!authUser.authorized) return res.status(403).json({ success: false, error: "FORBIDDEN", message: authUser.error });
    const adminDb = getAdminDb();
    try {
      const snap = await adminDb.collection("promoCodes").get();
      const items = snap.docs.map((d: any) => ({ id: d.id, ...d.data() }))
        .sort((x: any, y: any) => String(y.createdAt || "").localeCompare(String(x.createdAt || "")));
      return res.json({ success: true, items });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: publicErrorMessage(err) });
    }
  });

  app.post("/api/admin/promo-codes", async (req, res) => {
    const authUser = await verifyFounderAuth(req);
    if (!authUser.authorized) return res.status(403).json({ success: false, error: "FORBIDDEN", message: authUser.error });

    const { code, discountPercentage, discountXof, maxUses, expiresAt } = req.body || {};
    if (!code || typeof code !== 'string') return res.status(400).json({ success: false, error: "Code promo invalide" });
    const cleanCode = code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,32}$/.test(cleanCode)) return res.status(400).json({ success: false, error: "Le code doit faire 3 à 32 caractères (lettres, chiffres, - ou _)." });
    const pct = Number(discountPercentage || 0);
    const fixed = Number(discountXof || 0);
    if (!Number.isFinite(pct) || !Number.isFinite(fixed) || pct < 0 || pct > 100 || fixed < 0) return res.status(400).json({ success: false, error: "Réduction invalide (pourcentage de 0 à 100, ou montant en francs positif)." });
    if (!(pct > 0) && !(fixed > 0)) return res.status(400).json({ success: false, error: "Indique une réduction en pourcentage OU en francs." });
    if (pct > 0 && fixed > 0) return res.status(400).json({ success: false, error: "Choisis soit un pourcentage, soit un montant, pas les deux." });
    const uses = Number(maxUses || 100);
    if (!Number.isFinite(uses) || uses < 1 || uses > 1000000) return res.status(400).json({ success: false, error: "Nombre d'utilisations invalide." });
    let expIso: string | null = null;
    if (expiresAt) {
      const t = new Date(String(expiresAt)).getTime();
      if (!Number.isFinite(t) || t <= Date.now()) return res.status(400).json({ success: false, error: "La date d'expiration doit être dans le futur." });
      expIso = new Date(t).toISOString();
    }

    const adminDb = getAdminDb();
    try {
      const ref = adminDb.collection("promoCodes").doc(cleanCode);
      const existing = await ref.get();
      if (existing.exists) return res.status(409).json({ success: false, error: "Ce code existe déjà." });
      await ref.set({
        code: cleanCode,
        discountPercentage: pct,
        discountXof: fixed,
        maxUses: Math.floor(uses),
        usesCount: 0,
        active: true,
        ...(expIso ? { expiresAt: expIso } : {}),
        createdAt: new Date().toISOString(),
        createdBy: authUser.email || authUser.uid
      });
      return res.json({ success: true, message: `Code promo ${cleanCode} créé avec succès.` });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: publicErrorMessage(err) });
    }
  });

  app.post("/api/admin/promo-codes/:code/active", async (req, res) => {
    const authUser = await verifyFounderAuth(req);
    if (!authUser.authorized) return res.status(403).json({ success: false, error: "FORBIDDEN", message: authUser.error });
    const cleanCode = String(req.params.code || "").trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,32}$/.test(cleanCode) || typeof req.body?.active !== "boolean") return res.status(400).json({ success: false, error: "Demande invalide." });
    const adminDb = getAdminDb();
    try {
      const ref = adminDb.collection("promoCodes").doc(cleanCode);
      const snap = await ref.get();
      if (!snap.exists) return res.status(404).json({ success: false, error: "Code introuvable." });
      await ref.set({ active: req.body.active, updatedAt: new Date().toISOString() }, { merge: true });
      // Ancien emplacement public : supprimé dès que les préférences sont enregistrées au bon endroit.
      try { await adminDb.collection("publicConfig").doc("founderNotifPrefs").delete(); } catch { /* absent */ }
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: publicErrorMessage(err) });
    }
  });

  app.post("/api/admin/commissions", async (req, res) => {
    const authUser = await verifyFounderAuth(req);
    if (!authUser.authorized) return res.status(403).json({ success: false, error: "FORBIDDEN", message: authUser.error });

    const { partnerId, partnerName, totalAmount, commissionRate, idempotencyKey } = req.body || {};
    if (!partnerId || typeof partnerId !== "string" || !totalAmount || !(Number(totalAmount) > 0) || Number(totalAmount) > 100000000) {
      return res.status(400).json({ success: false, error: "Données de commission invalides." });
    }

    const rate = commissionRate !== undefined ? Number(commissionRate) : 10;
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
      return res.status(400).json({ success: false, error: "Taux de commission invalide (0 à 100)." });
    }
    const commissionAmount = (totalAmount * rate) / 100;
    const partnerShare = totalAmount - commissionAmount;
    const adminDb = getAdminDb();

    try {
      // Clé anti-doublon : un double clic ou un renvoi ne peut jamais enregistrer deux fois la même commission
      const safeKey = typeof idempotencyKey === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(idempotencyKey) ? idempotencyKey : null;
      const entryId = safeKey ? `cld_comm_${safeKey}` : `cld_comm_${Date.now()}`;
      if (safeKey) {
        const dup = await adminDb.collection("creditLedger").doc(entryId).get();
        if (dup.exists) return res.status(409).json({ success: false, error: "Cette commission a déjà été enregistrée." });
      }
      const now = new Date().toISOString();

      const batch = adminDb.batch();
      batch.set(adminDb.collection("creditLedger").doc(entryId), {
        id: entryId,
        userId: partnerId,
        type: 'COMMISSION_CAPTURE',
        amount: commissionAmount,
        currency: 'XOF',
        relatedEntityId: partnerId,
        status: 'VALIDATED',
        validatedBy: `Commission AfriSOS (${rate}%) - ${partnerName || partnerId}`,
        createdAt: now
      });

      const dueRef = adminDb.collection("partnerDues").doc(partnerId);
      const dueSnap = await dueRef.get();
      const currentDue = dueSnap.exists ? (dueSnap.data().amountDue || 0) : 0;
      batch.set(dueRef, {
        partnerId,
        partnerName: partnerName || partnerId,
        amountDue: currentDue + partnerShare,
        lastUpdated: now
      }, { merge: true });

      await batch.commit();

      return res.json({
        success: true,
        commissionAmount,
        partnerShare,
        message: `Commission enregistrée : AfriSOS ${commissionAmount} XOF, Prestataire ${partnerShare} XOF.`
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: publicErrorMessage(err) });
    }
  });

  // Route officielle de soumission d'une demande d'abonnement Business manuel
  app.post("/api/subscriptions/request", async (req, res) => {
    const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
    if (!authUser) {
      return res.status(401).json({
        success: false,
        error: "Non autorisé: Authentification requise."
      });
    }
    if (rejectIfEmailUnverified(res, authUser)) return;

    const modCheck = await assertModuleOperationalForCitizen(req, "monetization_plans", "Plans de Monétisation");
    if (!modCheck.allowed) {
      return res.status(modCheck.status || 503).json({ success: false, error: "Les abonnements sont bientôt disponibles" });
    }

    const {
      planId,
      billingPeriod,
      paymentMethod,
      payerPhone,
      payerName,
      transactionRef,
      transferTimestamp,
      proofMediaUrl
    } = req.body || {};

    if (
      !planId ||
      !billingPeriod ||
      !paymentMethod ||
      !payerPhone ||
      !transactionRef ||
      !transferTimestamp ||
      !proofMediaUrl
    ) {
      return res.status(400).json({
        success: false,
        error: "Tous les champs sont requis (forfait, période, mode de paiement, téléphone émetteur, référence de transaction, date/heure et capture du reçu)."
      });
    }

    // Périmètre : forfaits Business uniquement (PREMIUM_CHAUFFEUR, PRO, ENTERPRISE)
    const ALLOWED_BUSINESS_PLANS = ["PREMIUM_CHAUFFEUR", "COMMUNAUTE", "PRO", "ENTERPRISE"] as const;
    if (!ALLOWED_BUSINESS_PLANS.includes(planId)) {
      return res.status(400).json({
        success: false,
        error: "Plan d'abonnement invalide. Seuls les forfaits Business (PREMIUM_CHAUFFEUR, COMMUNAUTE, PRO, ENTERPRISE) sont autorisés."
      });
    }

    if (billingPeriod !== "monthly" && billingPeriod !== "yearly") {
      return res.status(400).json({
        success: false,
        error: "Période de facturation invalide (mensuel ou annuel uniquement)."
      });
    }

    // IGNORE tout montant venant du client et calcule amountXof elle-même dans shared/pricing.ts
    const planConfig = SERVER_BUSINESS_PLANS[planId as keyof typeof SERVER_BUSINESS_PLANS];
    if (!planConfig) {
      return res.status(400).json({
        success: false,
        error: "Configuration du forfait introuvable."
      });
    }
    const amountXof = billingPeriod === "yearly" ? planConfig.priceYearlyXof : planConfig.priceMonthlyXof;
    if (!amountXof || amountXof <= 0) {
      return res.status(400).json({
        success: false,
        error: "Tarif du forfait non configuré ou nul."
      });
    }

    // Normalisation du mode de paiement
    const rawMethod = String(paymentMethod).trim().toLowerCase();
    const normalizedMethod =
      rawMethod === "orange" ? "orange_money" :
      rawMethod === "mtn" ? "mtn_momo" :
      rawMethod === "moov" ? "moov_money" : rawMethod;
    const VALID_PAYMENT_METHODS = new Set(["wave", "orange_money", "mtn_momo", "moov_money"]);
    if (!VALID_PAYMENT_METHODS.has(normalizedMethod)) {
      return res.status(400).json({
        success: false,
        error: "Mode de paiement invalide (Wave, Orange Money, MTN MoMo, Moov Money autorisés)."
      });
    }

    // Validation stricte de proofMediaUrl (subscriptions/proofs/<uid>/ ou https vers le domaine de stockage R2 configuré)
    const cleanProofKey = String(proofMediaUrl || "").trim();
    if (!isValidUserProofMediaUrl(cleanProofKey, authUser.uid, "subscriptions/proofs")) {
      return res.status(400).json({
        success: false,
        error: "Clé de reçu invalide ou non autorisée. La preuve de transfert doit vous appartenir."
      });
    }

    // Validation temporelle du transfert (non future et pas plus de 72 h)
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

    // Normalisation de la référence opérateur
    const normalizedRef = normalizeTransactionReference(transactionRef);
    if (!normalizedRef || normalizedRef.length < 3 || normalizedRef.length > 64) {
      return res.status(400).json({
        success: false,
        error: "Référence de transaction invalide (3 à 64 caractères requis)."
      });
    }

    const adminDb = getAdminDb();
    if (!adminDb) {
      return res.status(503).json({ success: false, error: "Base de données non disponible." });
    }

    try {
      const requestId = `sub_req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const result = await adminDb.runTransaction(async (transaction: any) => {
        // 1. Unicité de la référence dans subscriptionRequests
        const existingSubRefQuery = adminDb.collection("subscriptionRequests")
          .where("transactionRef", "==", normalizedRef);
        const existingSubRefSnap = await transaction.get(existingSubRefQuery);
        if (!existingSubRefSnap.empty) {
          throw new Error("Cette référence de transaction a déjà été utilisée pour une demande d'abonnement.");
        }

        // 2. Unicité de la référence dans creditTopups
        const existingTopupRefQuery = adminDb.collection("creditTopups")
          .where("operatorReference", "==", normalizedRef);
        const existingTopupRefSnap = await transaction.get(existingTopupRefQuery);
        if (!existingTopupRefSnap.empty) {
          throw new Error("Cette référence de transaction a déjà été utilisée pour une recharge.");
        }

        // 3. Maximum 3 demandes PENDING par utilisateur
        const userPendingQuery = adminDb.collection("subscriptionRequests")
          .where("userId", "==", authUser.uid)
          .where("status", "==", "PENDING");
        const userPendingSnap = await transaction.get(userPendingQuery);
        if (userPendingSnap.size >= 3) {
          throw new Error("Vous avez déjà 3 demandes d'abonnement en attente de validation. Veuillez patienter avant d'en soumettre une nouvelle.");
        }

        // 4. Une seule demande PENDING par plan pour cet utilisateur
        let hasPendingForPlan = false;
        userPendingSnap.forEach((docSnap: any) => {
          if (docSnap.data()?.planId === planId) {
            hasPendingForPlan = true;
          }
        });
        if (hasPendingForPlan) {
          throw new Error(`Une demande d'abonnement pour le forfait "${planConfig.name}" est déjà en cours de vérification.`);
        }

        // 5. Écriture atomique dans subscriptionRequests
        const newRequestDoc = {
          id: requestId,
          userId: authUser.uid,
          userEmail: authUser.email || "",
          planId,
          billingPeriod,
          amountXof,
          paymentMethod: normalizedMethod,
          payerPhone: String(payerPhone).trim(),
          payerName: String(payerName || authUser.email || "Citoyen AfriSOS").trim(),
          transactionRef: normalizedRef,
          transferTimestamp: transferDate.toISOString(),
          proofMediaUrl: cleanProofKey,
          status: "PENDING",
          createdAt: new Date().toISOString()
        };
        transaction.set(adminDb.collection("subscriptionRequests").doc(requestId), newRequestDoc);

        return { success: true, requestId };
      });

      // Notification broadcast pour l'équipe / fondateur
      if (result && result.success && result.requestId) {
        try {
          const notifId = `notif_sub_${result.requestId}`;
          await adminDb.collection("notifications").doc(notifId).set({
            id: notifId,
            title: "Nouvelle demande d'abonnement",
            message: `${planConfig.name} (${billingPeriod === 'yearly' ? 'Annuel' : 'Mensuel'}) - ${amountXof.toLocaleString("fr-FR")} FCFA via ${normalizedMethod.toUpperCase()} (${normalizedRef})`,
            type: "SUBSCRIPTION_REQUEST",
            requestId: result.requestId,
            userId: "FOUNDER_BROADCAST",
            read: false,
            createdAt: new Date().toISOString()
          });
        } catch (notifErr) {
          console.warn("[Subscription Request Notification Warning]:", notifErr);
        }
      }

      return res.status(200).json({
        success: true,
        requestId: result.requestId,
        message: "Demande reçue, en attente de validation"
      });
    } catch (err: any) {
      console.error("[Subscription Request Error]:", err);
      return res.status(400).json({
        success: false,
        error: err.message || "Erreur lors de l'enregistrement de la demande d'abonnement."
      });
    }
  });

  // --- Reçus e-mail : liste, réglage envoi automatique, renvoi (Fondateur uniquement) ---
  app.get("/api/admin/receipts", async (req, res) => {
    const authUser = await verifyFounderAuth(req);
    if (!authUser.authorized) {
      return res.status(403).json({ success: false, error: authUser.error || "Accès strictement réservé au Fondateur AfriSOS." });
    }
    const adminDb = getAdminDb();
    const adminAuth = getAdminAuth();
    if (!adminDb) return res.status(503).json({ success: false, error: "Base de données non disponible." });
    try {
      const [snap, autoSend] = await Promise.all([
        adminDb.collection("receipts").orderBy("createdAt", "desc").limit(50).get(),
        isReceiptAutoSendEnabled()
      ]);
      const items: any[] = [];
      snap.forEach((d: any) => items.push(d.data()));
      const emailByUid: Record<string, string> = {};
      const uids = Array.from(new Set(items.map((i) => String(i.userId || "")).filter(Boolean)));
      if (adminAuth && uids.length > 0) {
        try {
          const found = await adminAuth.getUsers(uids.slice(0, 100).map((uid: string) => ({ uid })));
          (found?.users || []).forEach((u: any) => { if (u?.uid && u?.email) emailByUid[u.uid] = u.email; });
        } catch {
          // e-mails non résolus : on affiche seulement l'identifiant
        }
      }
      return res.json({
        success: true,
        autoSend,
        receipts: items.map((i) => ({ ...i, email: emailByUid[String(i.userId)] || null }))
      });
    } catch (err: any) {
      console.error("[Admin Receipts List Error]:", err);
      return res.status(500).json({ success: false, error: "Impossible de lire les reçus." });
    }
  });

  app.post("/api/admin/receipts/settings", async (req, res) => {
    const authUser = await verifyFounderAuth(req);
    if (!authUser.authorized) {
      return res.status(403).json({ success: false, error: authUser.error || "Accès strictement réservé au Fondateur AfriSOS." });
    }
    const adminDb = getAdminDb();
    if (!adminDb) return res.status(503).json({ success: false, error: "Base de données non disponible." });
    const { autoSend } = req.body || {};
    if (typeof autoSend !== "boolean") {
      return res.status(400).json({ success: false, error: "autoSend doit être vrai ou faux." });
    }
    try {
      await adminDb.collection("appSettings").doc("receipts").set(
        { autoSend, updatedAt: new Date().toISOString(), updatedBy: "Fondateur" },
        { merge: true }
      );
      return res.json({ success: true, autoSend, message: autoSend ? "Envoi automatique des reçus activé." : "Envoi automatique des reçus désactivé." });
    } catch (err: any) {
      console.error("[Admin Receipts Settings Error]:", err);
      return res.status(500).json({ success: false, error: "Impossible d'enregistrer le réglage." });
    }
  });

  app.post("/api/admin/receipts/resend", async (req, res) => {
    const authUser = await verifyFounderAuth(req);
    if (!authUser.authorized) {
      return res.status(403).json({ success: false, error: authUser.error || "Accès strictement réservé au Fondateur AfriSOS." });
    }
    const adminDb = getAdminDb();
    if (!adminDb) return res.status(503).json({ success: false, error: "Base de données non disponible." });
    const receiptId = typeof req.body?.receiptId === "string" ? req.body.receiptId.trim() : "";
    if (!receiptId || !receiptId.startsWith("rcpt_")) {
      return res.status(400).json({ success: false, error: "Identifiant de reçu invalide." });
    }
    try {
      const result = await deliverReceiptEmail(receiptId);
      if (!result.ok) {
        return res.status(502).json({ success: false, status: result.status, error: result.error || "Envoi impossible." });
      }
      return res.json({ success: true, status: "SENT", message: "Reçu envoyé par e-mail." });
    } catch (err: any) {
      console.error("[Admin Receipts Resend Error]:", err);
      return res.status(500).json({ success: false, error: "Impossible de renvoyer le reçu." });
    }
  });
}

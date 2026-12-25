import express from "express";

/** Routes de consultation du solde et d’administration des recharges du Wallet. */
export function registerWalletAdminRoutes(app: express.Application, deps: any) {
  const { authenticateFirebaseRequest, adminDb, verifyFounderAuth, createReceiptAndSend } = deps;

app.get("/api/wallet/balance", async (req, res) => {
  const authUser = await authenticateFirebaseRequest(req);
  if (!authUser) {
    return res.status(401).json({
      success: false,
      error: "UNAUTHORIZED",
      message: "Authentification requise."
    });
  }

  try {
    const accountDoc = await adminDb.collection("creditAccounts").doc(authUser.uid).get();

    if (!accountDoc.exists) {
      return res.status(200).json({
        success: true,
        userId: authUser.uid,
        availableCredits: 0,
        heldCredits: 0,
        balance: 0,
        currency: "XOF",
        updatedAt: null,
        isNewAccount: true
      });
    }

    const data = accountDoc.data() || {};
    const availableCredits = typeof data.availableCredits === "number" ? data.availableCredits : 0;
    const heldCredits = typeof data.heldCredits === "number" ? data.heldCredits : 0;

    return res.status(200).json({
      success: true,
      userId: authUser.uid,
      availableCredits,
      heldCredits,
      balance: availableCredits,
      currency: data.currency || "XOF",
      updatedAt: data.updatedAt || null,
      lastRechargeAt: data.lastRechargeAt || null,
      lastManualCreditAt: data.lastManualCreditAt || null
    });
  } catch (err: any) {
    console.error("[Wallet Balance Error]:", err);
    return res.status(500).json({
      success: false,
      error: "INTERNAL_SERVER_ERROR",
      message: "Erreur lors de la récupération du solde du wallet."
    });
  }
});

app.post("/api/admin/wallet/validate-topup", async (req, res) => {
  const authUser = await verifyFounderAuth(req);
  if (!authUser.authorized) {
    return res.status(403).json({ success: false, error: "FORBIDDEN", message: authUser.error || "Accès strictement réservé au Fondateur AfriSOS." });
  }

  const { requestId, approved, rejectionReason, validatedAmount } = req.body || {};
  if (!requestId) {
    return res.status(400).json({ success: false, error: "ID de requête manquant." });
  }

  if (!approved && (!rejectionReason || !rejectionReason.trim())) {
    return res.status(400).json({ success: false, error: "Le motif du refus est obligatoire." });
  }

  try {
    const result = await adminDb.runTransaction(async (transaction) => {
      const topupRef = adminDb.collection("creditTopups").doc(requestId);
      const topupSnap = await transaction.get(topupRef);

      if (!topupSnap.exists) throw new Error("Requête introuvable.");
      const topupData = topupSnap.data();
      if (topupData?.status !== "PENDING") throw new Error("Cette requête a déjà été traitée.");

      if (!approved) {
        transaction.update(topupRef, {
          status: "REJECTED",
          rejectionReason: String(rejectionReason).trim(),
          validatedAt: new Date().toISOString(),
          validatedBy: authUser.email || "Fondateur"
        });
        return { success: true, message: "Recharge refusée avec motif." };
      }

      const uid = topupData.userId;
      const parsedValidatedAmount = Number(validatedAmount);
      const finalAmount = (Number.isFinite(parsedValidatedAmount) && parsedValidatedAmount > 0)
        ? parsedValidatedAmount
        : topupData.amount;

      const accountRef = adminDb.collection("creditAccounts").doc(uid);
      const accountSnap = await transaction.get(accountRef);

      const currentAvailable = accountSnap.exists ? (accountSnap.data()?.availableCredits || 0) : 0;
      const currentHeld = accountSnap.exists ? (accountSnap.data()?.heldCredits || 0) : 0;

      transaction.set(
        accountRef,
        {
          userId: uid,
          availableCredits: currentAvailable + finalAmount,
          heldCredits: currentHeld,
          currency: "XOF",
          updatedAt: new Date().toISOString(),
          lastRechargeAt: new Date().toISOString()
        },
        { merge: true }
      );

      const ledgerId = `cld_top_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      transaction.set(adminDb.collection("creditLedger").doc(ledgerId), {
        id: ledgerId,
        userId: uid,
        type: "TOPUP",
        amount: finalAmount,
        declaredAmount: topupData.amount,
        currency: "XOF",
        relatedEntityId: requestId,
        operatorReference: topupData.operatorReference,
        status: "VALIDATED",
        validatedBy: `Approbation Fondateur (${authUser.email})`,
        createdAt: new Date().toISOString()
      });

      transaction.update(topupRef, {
        status: "VALIDATED",
        validatedAmount: finalAmount,
        validatedAt: new Date().toISOString(),
        validatedBy: authUser.email || "Fondateur"
      });

      return { 
        success: true, 
        message: `Recharge validée : +${finalAmount.toLocaleString("fr-FR")} XOF crédités.`,
        _receipt: { uid, amount: finalAmount, reference: topupData.operatorReference || "" }
      };
    });

    const { _receipt, ...topupResponse } = result as any;
    if (_receipt) {
      void createReceiptAndSend({
        userId: _receipt.uid,
        kind: "TOPUP",
        title: "Recharge du portefeuille AfriSOS",
        amountXof: _receipt.amount,
        reference: _receipt.reference ? String(_receipt.reference) : undefined,
        dedupeKey: `topup_${requestId}`
      });
    }
    return res.status(200).json(topupResponse);
  } catch (err: any) {
    console.error("[Topup Validation Error]:", err);
    return res.status(400).json({ success: false, error: err.message });
  }
});

app.post("/api/admin/wallet/manual-credit", async (req, res) => {
  const authUser = await verifyFounderAuth(req);
  if (!authUser.authorized) {
    return res.status(403).json({ success: false, error: "FORBIDDEN", message: authUser.error || "Accès strictement réservé au Fondateur AfriSOS." });
  }

  const { targetUserId, amount, reason } = req.body || {};
  if (!targetUserId || typeof targetUserId !== "string" || !targetUserId.trim()) {
    return res.status(400).json({ success: false, error: "Identifiant utilisateur (UID) manquant." });
  }

  const parsedAmount = Number(amount);
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
    return res.status(400).json({ success: false, error: "Le montant de crédit doit être supérieur à 0 XOF." });
  }

  if (!reason || typeof reason !== "string" || !reason.trim()) {
    return res.status(400).json({ success: false, error: "Le motif du crédit manuel est obligatoire pour la traçabilité comptable." });
  }

  const cleanUid = targetUserId.trim();
  const cleanReason = reason.trim();
  let manualCreditLedgerId = "";

  try {
    const result = await adminDb.runTransaction(async (transaction) => {
      const accountRef = adminDb.collection("creditAccounts").doc(cleanUid);
      const accountSnap = await transaction.get(accountRef);

      const currentAvailable = accountSnap.exists ? (accountSnap.data()?.availableCredits || 0) : 0;
      const currentHeld = accountSnap.exists ? (accountSnap.data()?.heldCredits || 0) : 0;
      const newAvailable = currentAvailable + parsedAmount;

      transaction.set(
        accountRef,
        {
          userId: cleanUid,
          availableCredits: newAvailable,
          heldCredits: currentHeld,
          currency: "XOF",
          updatedAt: new Date().toISOString(),
          lastManualCreditAt: new Date().toISOString()
        },
        { merge: true }
      );

      const ledgerId = `cld_man_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      manualCreditLedgerId = ledgerId;
      transaction.set(adminDb.collection("creditLedger").doc(ledgerId), {
        id: ledgerId,
        userId: cleanUid,
        type: "TOPUP",
        amount: parsedAmount,
        currency: "XOF",
        status: "VALIDATED",
        reason: cleanReason,
        isManualCredit: true,
        validatedBy: `Crédit Manuel Fondateur (${authUser.email})`,
        createdAt: new Date().toISOString()
      });

      const auditLogId = `audit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      transaction.set(adminDb.collection("deploymentAuditLogs").doc(auditLogId), {
        id: auditLogId,
        targetType: "SYSTEM",
        targetId: cleanUid,
        action: `Crédit manuel de +${parsedAmount.toLocaleString("fr-FR")} XOF accordé au compte ${cleanUid}. Motif : ${cleanReason}`,
        performedBy: authUser.email,
        timestamp: new Date().toISOString(),
        category: "security"
      });

      return {
        success: true,
        newBalance: newAvailable,
        message: `Crédit manuel de ${parsedAmount.toLocaleString("fr-FR")} XOF effectué avec succès.`
      };
    });

    if (manualCreditLedgerId) {
      void createReceiptAndSend({
        userId: cleanUid,
        kind: "MANUAL_CREDIT",
        title: "Crédit offert sur ton portefeuille AfriSOS",
        amountXof: parsedAmount,
        detail: cleanReason.slice(0, 120),
        dedupeKey: `manual_${manualCreditLedgerId}`
      });
    }

    return res.status(200).json(result);
  } catch (err: any) {
    console.error("[Manual Credit Error]:", err);
    return res.status(400).json({ success: false, error: err.message || "Erreur lors du crédit manuel." });
  }
});

app.post("/api/admin/wallet/update-config", async (req, res) => {
  const authUser = await verifyFounderAuth(req);
  if (!authUser.authorized) {
    return res.status(403).json({ success: false, error: "FORBIDDEN", message: authUser.error || "Accès strictement réservé au Fondateur AfriSOS." });
  }

  const { minTopupAmount, maxTopupAmount, quickTopupAmounts, betaInfoText, depositDelayText, depositWarningText } = req.body || {};

  const minAmt = Number(minTopupAmount);
  const maxAmt = Number(maxTopupAmount);

  if (!Number.isFinite(minAmt) || minAmt <= 0) {
    return res.status(400).json({ success: false, error: "Le montant minimum doit être supérieur à 0 XOF." });
  }

  if (!Number.isFinite(maxAmt) || maxAmt < minAmt) {
    return res.status(400).json({ success: false, error: "Le montant maximum doit être supérieur ou égal au montant minimum." });
  }

  let quickAmts: number[] = [1000, 2000, 5000, 10000];
  if (Array.isArray(quickTopupAmounts)) {
    quickAmts = quickTopupAmounts.map(n => Number(n)).filter(n => Number.isFinite(n) && n > 0);
  }

  try {
    const updatedConfig: any = {
      minTopupAmount: minAmt,
      maxTopupAmount: maxAmt,
      quickTopupAmounts: quickAmts,
      currency: "XOF",
      updatedAt: new Date().toISOString(),
      updatedBy: "Fondateur" // lisible par tous les connectés : jamais l'adresse e-mail du Fondateur
    };

    if (typeof betaInfoText === 'string') updatedConfig.betaInfoText = betaInfoText.trim();
    if (typeof depositDelayText === 'string') updatedConfig.depositDelayText = depositDelayText.trim();
    if (typeof depositWarningText === 'string') updatedConfig.depositWarningText = depositWarningText.trim();

    await adminDb.collection("appConfig").doc("wallet").set(updatedConfig, { merge: true });

    const auditLogId = `audit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    await adminDb.collection("deploymentAuditLogs").doc(auditLogId).set({
      id: auditLogId,
      targetType: "SYSTEM",
      targetId: "appConfig/wallet",
      action: `Mise à jour configuration Wallet : Min ${minAmt} XOF, Max ${maxAmt} XOF, Info Bêta/Délai/Avertissement`,
      performedBy: authUser.email,
      timestamp: new Date().toISOString(),
      category: "security"
    });

    return res.status(200).json({
      success: true,
      config: updatedConfig,
      message: "Configuration du Wallet mise à jour avec succès."
    });
  } catch (err: any) {
    console.error("[Update Wallet Config Error]:", err);
    return res.status(400).json({ success: false, error: err.message || "Erreur lors de la mise à jour." });
  }
});
}

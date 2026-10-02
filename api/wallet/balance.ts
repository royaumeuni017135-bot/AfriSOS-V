import { adminDb } from "../_lib/firebaseAdmin";
import { verifyRequest } from "../_lib/auth";
import { applyCors } from "../_lib/cors";

export default async function handler(req: any, res: any) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  const { isOptions } = applyCors(req, res);
  if (isOptions) return;

  if (req.method !== "GET") {
    return res.status(405).json({
      success: false,
      error: "METHOD_NOT_ALLOWED",
      message: "Seule la méthode GET est autorisée."
    });
  }

  const authUser = await verifyRequest(req);
  if (!authUser) {
    return res.status(401).json({
      success: false,
      error: "UNAUTHORIZED",
      message: "Jeton d'authentification manquant, invalide ou expiré."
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
}

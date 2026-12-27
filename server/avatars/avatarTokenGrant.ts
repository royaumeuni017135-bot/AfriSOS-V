import type { Express } from "express";
import type express from "express";
import { capBalance } from "../wallet/balanceCap";

export interface AvatarTokenGrantRoutesDeps {
  getAdminDb: () => any;
  verifyFounderAuth: (req: express.Request) => Promise<{ authorized: boolean; email?: string; uid?: string; error?: string }>;
  publicErrorMessage: (err: any, fallback?: string) => string;
}

export function registerAvatarTokenGrantRoutes(app: Express, deps: AvatarTokenGrantRoutesDeps) {
  // fonctions hissées de server.ts : wrappers paresseux
  const verifyFounderAuth = (...a: any[]): any => (deps.verifyFounderAuth as any)(...a);
  const publicErrorMessage = (...a: any[]): any => (deps.publicErrorMessage as any)(...a);


  // 2. Admin / Founder: Octroyer des jetons d'avatars à un utilisateur (uid)
  const handleGrantAvatarTokens = async (req: express.Request, res: express.Response) => {
    try {
      const auth = await verifyFounderAuth(req);
      if (!auth.authorized) {
        return res.status(403).json({ success: false, error: auth.error || "Accès non autorisé : réservé au Fondateur." });
      }
      if (!deps.getAdminDb()) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const { uid, targetUid, amount, amountTokens, reason } = req.body || {};
      const rawUid = (targetUid || uid || "").toString().trim();
      const rawAmount = Number(amount ?? amountTokens ?? 0);
      const grantReason = (reason ? String(reason).trim() : "Attribution souveraine de jetons d'avatars");

      if (!rawUid) {
        return res.status(400).json({ success: false, error: "targetUid requis." });
      }
      if (isNaN(rawAmount) || rawAmount <= 0) {
        return res.status(400).json({ success: false, error: "Le montant de jetons doit être un entier supérieur à 0." });
      }

      // Plafond de sécurité côté serveur (max 100 000 jetons par don)
      const MAX_GRANT_AMOUNT = 100_000;
      if (rawAmount > MAX_GRANT_AMOUNT) {
        return res.status(400).json({
          success: false,
          error: `Le montant demandé dépasse le plafond autorisé de ${MAX_GRANT_AMOUNT.toLocaleString('fr-FR')} jetons.`
        });
      }

      const creditAmount = Math.floor(rawAmount);
      const nowIso = new Date().toISOString();

      const walletRefMain = deps.getAdminDb().collection("users").doc(rawUid).collection("tokenWallet").doc("main");
      const walletRefCurrent = deps.getAdminDb().collection("users").doc(rawUid).collection("tokenWallet").doc("current");
      const ledgerRef = deps.getAdminDb().collection("tokenLedger").doc();
      const auditRef = deps.getAdminDb().collection("adminAuditLogs").doc();

      let newBalance = creditAmount;

      await deps.getAdminDb().runTransaction(async (transaction) => {
        // Lectures d'abord
        const walletSnap = await transaction.get(walletRefMain);
        let currentBalance = 0;
        if (walletSnap.exists) {
          currentBalance = Number(walletSnap.data()?.balance || 0);
        } else {
          const fallbackSnap = await transaction.get(walletRefCurrent);
          if (fallbackSnap.exists) {
            currentBalance = Number(fallbackSnap.data()?.balance || 0);
          }
        }

        newBalance = capBalance(currentBalance + creditAmount);

        const actorTag = auth.email || `inconnu_${auth.uid || "anon"}`;

        // Écritures ensuite
        transaction.set(walletRefMain, {
          balance: newBalance,
          updatedAt: nowIso,
          updatedBy: actorTag
        }, { merge: true });

        transaction.set(walletRefCurrent, {
          balance: newBalance,
          updatedAt: nowIso,
          updatedBy: actorTag
        }, { merge: true });

        transaction.set(ledgerRef, {
          id: ledgerRef.id,
          uid: rawUid,
          type: 'admin_credit',
          amount: creditAmount,
          reason: grantReason,
          balanceAfter: newBalance,
          performedBy: actorTag,
          createdAt: nowIso
        });

        transaction.set(auditRef, {
          id: auditRef.id,
          action: 'GRANT_AVATAR_TOKENS',
          targetUid: rawUid,
          amount: creditAmount,
          reason: grantReason,
          performedBy: actorTag,
          performedByUid: auth.uid,
          timestamp: nowIso
        });
      });

      return res.json({
        success: true,
        uid: rawUid,
        targetUid: rawUid,
        amount: creditAmount,
        newBalance,
        message: `${creditAmount} jetons crédités avec succès à l'utilisateur ${rawUid}. Nouveau solde : ${newBalance}.`
      });
    } catch (err: any) {
      console.error("[Admin Tokens Grant Error]:", err);
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur lors de l'octroi de jetons.") });
    }
  };

  app.post("/api/admin/avatars/grant-tokens", handleGrantAvatarTokens);
  app.post("/api/admin/tokens/credit", handleGrantAvatarTokens);
}

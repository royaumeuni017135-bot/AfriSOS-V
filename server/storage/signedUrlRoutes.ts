import type { Express } from "express";
import { GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { publicErrorMessage } from "../security/publicError";

/**
 * Liens de téléchargement sécurisés (pièces d'identité, justificatifs de recharge) et état des variables.
 * Déplacé tel quel depuis server.ts (aucun changement de comportement).
 */
export interface SignedUrlDeps {
  getAdminDb: () => any;
  verifyFounderAuth: (req: any) => Promise<any>;
  authenticateFirebaseRequest: (req: any) => Promise<any>;
  assertModuleOperationalForCitizen: (...args: any[]) => Promise<any>;
  getFounderUids: (...args: any[]) => Promise<any>;
  getR2Client: () => any;
}

export function registerSignedUrlRoutes(app: Express, deps: SignedUrlDeps) {
  // Secure signed download URL endpoint for private identity documents (Founder only)
  app.get("/api/admin/identity/signed-url", async (req, res) => {
    const adminDb = deps.getAdminDb();
    try {
      const authUser = await deps.verifyFounderAuth(req);
      if (!authUser.authorized) {
        return res.status(403).json({ error: authUser.error || "Accès non autorisé" });
      }

      const objectKey = (req.query.key as string) || "";
      if (!objectKey || !objectKey.startsWith("identity/sentinel-applications/")) {
        return res.status(400).json({ error: "Clé de document d'identité invalide" });
      }

      const s3 = deps.getR2Client();
      if (!s3) {
        return res.status(503).json({ error: "Stockage indisponible" });
      }

      const privateBucket = process.env.R2_PRIVATE_BUCKET_NAME || process.env.CLOUDFLARE_R2_PRIVATE_BUCKET_NAME || "afrisos-private";

      // Les documents sensibles restent exclusivement dans le bucket privé.
      // Toute erreur (objet absent, permission, réseau ou configuration) échoue sans repli public.
      const headCommand = new HeadObjectCommand({
        Bucket: privateBucket,
        Key: objectKey,
      });
      await s3.send(headCommand);

      const command = new GetObjectCommand({
        Bucket: privateBucket,
        Key: objectKey,
      });

      const signedUrl = await getSignedUrl(s3, command, { expiresIn: 300 }); // 5 minutes expiration
      res.json({ success: true, signedUrl });
    } catch (err: any) {
      console.error("[Identity Signed URL Error]:", err);
      res.status(500).json({ error: publicErrorMessage(err, "Erreur lors de la génération de l'URL signée") });
    }
  });

  // Secure signed download URL endpoint for private wallet proof documents (Founder only)
  app.get("/api/admin/wallet/proof-signed-url", async (req, res) => {
    const adminDb = deps.getAdminDb();
    try {
      const authUser = await deps.verifyFounderAuth(req);
      if (!authUser.authorized) {
        return res.status(403).json({ error: authUser.error || "Accès non autorisé" });
      }

      const objectKey = (req.query.key as string) || "";
      if (!objectKey || (!objectKey.startsWith("wallet/proofs/") && !objectKey.startsWith("subscriptions/proofs/"))) {
        return res.status(400).json({ error: "Clé de reçu de virement invalide" });
      }

      const s3 = deps.getR2Client();
      if (!s3) {
        return res.status(503).json({ error: "Stockage indisponible" });
      }

      const privateBucket = process.env.R2_PRIVATE_BUCKET_NAME || process.env.CLOUDFLARE_R2_PRIVATE_BUCKET_NAME || "afrisos-private";

      // Les justificatifs restent exclusivement dans le bucket privé.
      // Aucune erreur de stockage ne doit provoquer un repli vers le bucket public.
      const headCommand = new HeadObjectCommand({
        Bucket: privateBucket,
        Key: objectKey,
      });
      await s3.send(headCommand);

      const command = new GetObjectCommand({
        Bucket: privateBucket,
        Key: objectKey,
      });

      const signedUrl = await getSignedUrl(s3, command, { expiresIn: 300 }); // 5 minutes expiration
      res.json({ success: true, signedUrl });
    } catch (err: any) {
      console.error("[Wallet Proof Signed URL Error]:", err);
      res.status(500).json({ error: publicErrorMessage(err, "Erreur lors de la génération de l'URL signée") });
    }
  });

  // Secure endpoint to check environment variables presence (Founder only)
  app.get("/api/admin/system/env-status", async (req, res) => {
    const adminDb = deps.getAdminDb();
    try {
      const authUser = await deps.verifyFounderAuth(req);
      if (!authUser.authorized) {
        return res.status(403).json({ error: authUser.error || "Accès non autorisé" });
      }

      const keysToCheck = [
        'VAPID_PUBLIC_KEY',
        'VAPID_PRIVATE_KEY',
        'VAPID_SUBJECT',
        'CLOUDFLARE_R2_ACCOUNT_ID',
        'CLOUDFLARE_R2_ACCESS_KEY_ID',
        'CLOUDFLARE_R2_SECRET_ACCESS_KEY',
        'R2_PRIVATE_BUCKET_NAME',
        'CLOUDFLARE_R2_BUCKET_NAME'
      ];

      const status: Record<string, string> = {};
      keysToCheck.forEach(k => {
        status[k] = process.env[k] ? 'présente' : 'manquante';
      });

      res.json({ success: true, status });
    } catch (err: any) {
      console.error("[System Env Status Error]:", err);
      res.status(500).json({ error: publicErrorMessage(err, "Erreur lors de l'analyse système") });
    }
  });

  // Secure signed download URL endpoint for citizens to view their own topup receipts
  app.get("/api/wallet/proof-signed-url", async (req, res) => {
    const adminDb = deps.getAdminDb();
    try {
      const authUser = await deps.authenticateFirebaseRequest(req);
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ error: "Authentification requise" });
      }

      const modCheck = await deps.assertModuleOperationalForCitizen(req, "wallet_recharge", "Recharge Wallet", {
        parentId: "wallet"
      });
      if (!modCheck.allowed) {
        return res.status(modCheck.status || 403).json({ error: modCheck.error });
      }

      const topupId = (req.query.topupId as string) || "";
      if (!topupId || typeof topupId !== "string") {
        return res.status(400).json({ error: "Identifiant de recharge requis" });
      }

      if (!adminDb) {
        return res.status(503).json({ error: "Base de données indisponible" });
      }

      const topupDoc = await adminDb.collection("creditTopups").doc(topupId).get();
      if (!topupDoc.exists) {
        return res.status(404).json({ error: "Demande de recharge introuvable" });
      }

      const topupData = topupDoc.data() || {};
      const founderUids = await deps.getFounderUids(authUser);
      const isFounder = founderUids.has(authUser.uid);

      if (topupData.userId !== authUser.uid && !isFounder) {
        return res.status(403).json({ error: "Accès non autorisé à ce reçu" });
      }

      const objectKey = (topupData.proofMediaUrl || topupData.proofObjectKey || "").toString().trim();
      if (!objectKey) {
        return res.status(404).json({ error: "Aucun reçu n'est associé à cette demande" });
      }

      // Les reçus doivent être des objets privés R2. Ne jamais renvoyer directement
      // une URL historique publique ou une data URL depuis cet endpoint.
      const expectedOwnerPrefix = `wallet/proofs/${topupData.userId}/`;
      if (
        typeof topupData.userId !== "string" ||
        !objectKey.startsWith("wallet/proofs/") ||
        (!isFounder && !objectKey.startsWith(expectedOwnerPrefix))
      ) {
        return res.status(400).json({ error: "Format de clé de reçu privé invalide" });
      }

      const s3 = deps.getR2Client();
      if (!s3) {
        return res.status(503).json({ error: "Service de stockage indisponible" });
      }

      const privateBucket = process.env.R2_PRIVATE_BUCKET_NAME || process.env.CLOUDFLARE_R2_PRIVATE_BUCKET_NAME || "afrisos-private";

      // Un reçu privé n'est jamais recherché dans le bucket public, même en cas d'échec.
      const headCommand = new HeadObjectCommand({
        Bucket: privateBucket,
        Key: objectKey,
      });
      await s3.send(headCommand);

      const command = new GetObjectCommand({
        Bucket: privateBucket,
        Key: objectKey,
      });

      const signedUrl = await getSignedUrl(s3, command, { expiresIn: 300 }); // 5 minutes
      res.json({ success: true, signedUrl });
    } catch (err: any) {
      console.error("[User Proof Signed URL Error]:", err);
      res.status(500).json({ error: publicErrorMessage(err, "Erreur lors de la génération de l'URL du reçu") });
    }
  });
}

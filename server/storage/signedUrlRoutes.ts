import type { Express } from "express";
import { GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { publicErrorMessage } from "../security/publicError";

/**
 * Liens de téléchargement sécurisés (pièces d'identité, justificatifs d'abonnement) et état des variables.
 */
export interface SignedUrlDeps {
  getAdminDb: () => any;
  verifyFounderAuth: (req: any) => Promise<any>;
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

  // Secure signed download URL endpoint for private subscription proof documents (Founder only)
  app.get("/api/admin/wallet/proof-signed-url", async (req, res) => {
    const adminDb = deps.getAdminDb();
    try {
      const authUser = await deps.verifyFounderAuth(req);
      if (!authUser.authorized) {
        return res.status(403).json({ error: authUser.error || "Accès non autorisé" });
      }

      const objectKey = (req.query.key as string) || "";
      // Anciens reçus de recharge (historique FinanceCenter) : toujours lus dans le bucket PRIVÉ uniquement.
      if (!objectKey || (!objectKey.startsWith("subscriptions/proofs/") && !objectKey.startsWith("wallet/proofs/"))) {
        return res.status(400).json({ error: "Clé de justificatif d'abonnement invalide" });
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
      console.error("[Subscription Proof Signed URL Error]:", err);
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
}

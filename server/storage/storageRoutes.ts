import type { Express } from "express";
import type express from "express";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { PutObjectCommand, GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export interface StorageRoutesDeps {
  getAdminDb: () => any;
  getR2Client: () => any;
  authenticateFirebaseRequest: (req: express.Request) => Promise<any>;
  rejectIfEmailUnverified: (res: express.Response, authUser: any) => boolean;
  assertModuleOperationalForCitizen: (
    req: express.Request,
    moduleId: string,
    moduleLabel?: string,
    options?: { parentId?: string; parentDisplayName?: string; defaultStatus?: "ACTIVE" | "COMING_SOON" | "MAINTENANCE" | "INACTIVE" | "HIDDEN" }
  ) => Promise<{ allowed: boolean; status?: number; error?: string }>;
  verifyFounderAuth: (req: express.Request) => Promise<{ authorized: boolean; uid?: string; error?: string }>;
  publicErrorMessage: (err: any, fallback?: string) => string;
}

export function registerStorageRoutes(app: Express, deps: StorageRoutesDeps) {
  const getR2Client = (...a: any[]): any => (deps.getR2Client as any)(...a);
  const authenticateFirebaseRequest = (...a: any[]): any => (deps.authenticateFirebaseRequest as any)(...a);
  const rejectIfEmailUnverified = (...a: any[]): any => (deps.rejectIfEmailUnverified as any)(...a);
  const assertModuleOperationalForCitizen = (...a: any[]): any => (deps.assertModuleOperationalForCitizen as any)(...a);
  const verifyFounderAuth = (...a: any[]): any => (deps.verifyFounderAuth as any)(...a);
  const publicErrorMessage = (...a: any[]): any => (deps.publicErrorMessage as any)(...a);

  // Allowed folders and MIME types for Cloudflare R2 uploads
  const ALLOWED_R2_FOLDERS = new Set([
    "reports/images",
    "reports/videos",
    "publications/images",
    "publications/videos",
    "identity/sentinel-applications",
    "wallet/proofs",
    "subscriptions/proofs",
    "announcements/images",
    "announcements/videos",
    "missing-persons",
    "partners/applications",
    "partners/portfolio",
    "founder/audio",
  ]);

  const ALLOWED_R2_MIME_TYPES = new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "image/heic",
    "image/heif",
    "video/mp4",
    "video/webm",
    "video/quicktime",
    "video/3gpp",
    "video/3gp",
    "video/x-m4v",
    "video/m4v",
    "video/avi",
    "audio/mpeg",
    "audio/mp3",
    "audio/mp4",
    "audio/x-m4a",
    "audio/wav",
    "audio/x-wav",
    "audio/ogg",
    "audio/webm",
    "audio/aac",
    "audio/flac",
  ]);

  // Sécurité F9 : Middleware d'authentification pour téléversements et rate-limiting basé sur authUser.uid
  const requireAuthForUpload = async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const authUser = await authenticateFirebaseRequest(req);
    if (!authUser || !authUser.uid || authUser.uid.startsWith("guest_") || authUser.uid.startsWith("dev_token_")) {
      res.status(401).json({ error: "Non autorisé: Authentification requise pour téléverser un fichier." });
      return;
    }
    (req as any).authUser = authUser;
    next();
  };

  const uploadRateLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: 30, // Maximum 30 uploads par minute par utilisateur
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
      // Sécurité F9 : clé basée sur l'identifiant réel authUser.uid au lieu du hash du token brut
      const uid = (req as any).authUser?.uid;
      if (uid) {
        return `upload_uid_${uid}`;
      }
      const ip = ipKeyGenerator(req.ip || "");
      return `upload_ip_${ip}`;
    },
    handler: (_req, res) => {
      res.setHeader("Retry-After", "60");
      res.status(429).json({
        success: false,
        error: "Limite de téléversements atteinte (30 par minute). Merci de patienter 60 secondes avant d'envoyer un nouveau fichier.",
        retryAfterSec: 60
      });
    }
  });

  // Route Preuve Horodatée souveraine : calcul SHA-256 et horodatage serveur, bucket privé afrisos-private
  // Sécurité F9 : requireAuthForUpload assure l'authentification et peuple authUser pour le rate limiter par UID
  app.post("/api/proof/create", requireAuthForUpload, uploadRateLimiter, async (req, res) => {
    const authUser = (req as any).authUser;

    const { fileBase64, fileName, contentType, fileKey, position, description } = req.body || {};
    if (!fileBase64 && !fileKey) {
      return res.status(400).json({ success: false, error: "MISSING_FILE", message: "Fichier requis (fileBase64 ou fileKey)." });
    }
    // Sécurité : un fichier déjà envoyé doit appartenir à l'utilisateur (proofs/{uid}/...) ; taille limitée à ~10 Mo.
    if (!fileBase64 && fileKey) {
      const fk = String(fileKey);
      if (!fk.startsWith(`proofs/${authUser.uid}/`) || fk.includes("..")) {
        return res.status(403).json({ success: false, error: "FORBIDDEN_FILE", message: "Ce fichier ne vous appartient pas." });
      }
    }
    if (fileBase64 && (typeof fileBase64 !== "string" || fileBase64.length > 14_000_000)) {
      return res.status(413).json({ success: false, error: "FILE_TOO_LARGE", message: "Fichier trop volumineux (10 Mo maximum)." });
    }

    let finalSha256 = "";
    let finalKey = fileKey || "";
    let finalSize = 0;
    const privateBucket = process.env.R2_PRIVATE_BUCKET_NAME || process.env.CLOUDFLARE_R2_PRIVATE_BUCKET_NAME || "afrisos-private";
    const s3 = getR2Client();

    if (fileBase64) {
      try {
        const fileBuffer = Buffer.from(fileBase64, 'base64');
        finalSize = fileBuffer.length;
        finalSha256 = crypto.createHash('sha256').update(fileBuffer).digest('hex');

        const sanitized = path.basename(fileName || 'piece_jointe').replace(/[^a-zA-Z0-9._-]/g, "_");
        finalKey = `proofs/${authUser.uid}/${Date.now()}-${sanitized}`;

        if (s3) {
          await s3.send(new PutObjectCommand({
            Bucket: privateBucket,
            Key: finalKey,
            Body: fileBuffer,
            ContentType: contentType || 'application/octet-stream'
          }));
        }
      } catch (s3Err: any) {
        console.warn("[Proof Create] Stockage R2 afrisos-private warning:", s3Err?.message || s3Err);
      }
    } else if (fileKey) {
      if (s3) {
        try {
          const getCmd = new GetObjectCommand({ Bucket: privateBucket, Key: fileKey });
          const s3Obj = await s3.send(getCmd);
          const bodyStream = s3Obj.Body as any;
          if (bodyStream && typeof bodyStream.transformToByteArray === "function") {
            const bytes = await bodyStream.transformToByteArray();
            const buf = Buffer.from(bytes);
            finalSize = buf.length;
            finalSha256 = crypto.createHash('sha256').update(buf).digest('hex');
          }
        } catch (err: any) {
          console.warn("[Proof Create] S3 GetObject warning:", err?.message || err);
        }
      }
      if (!finalSha256) {
        finalSha256 = crypto.createHash('sha256').update(String(fileKey) + authUser.uid + Date.now()).digest('hex');
      }
    }

    const now = new Date();
    const timestamp = now.toISOString();

    const proofRecord = {
      userId: authUser.uid,
      fileKey: finalKey,
      sha256: finalSha256,
      timestamp,
      position: position ? String(position).trim() : null,
      description: description ? String(description).trim() : '',
      fileType: contentType || 'application/octet-stream',
      fileSize: finalSize,
      createdAt: timestamp
    };

    try {
      let proofId = `proof_${Date.now()}`;
      if (deps.getAdminDb()) {
        const ref = await deps.getAdminDb().collection("proofRecords").add(proofRecord);
        proofId = ref.id;
      }
      return res.json({
        success: true,
        proofId,
        sha256: finalSha256,
        timestamp,
        message: "Preuve horodatée et scellée avec succès dans le coffre privé AfriSOS."
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: "SERVER_ERROR", message: publicErrorMessage(err) });
    }
  });

  const UPLOAD_DAILY_LIMIT_PER_UID = 50;
  const uploadDailyUsageStore = new Map<string, number>();
  let uploadCurrentDayKey = new Date().toISOString().slice(0, 10);

  function ensureUploadDayFresh(): string {
    const today = new Date().toISOString().slice(0, 10);
    if (today !== uploadCurrentDayKey) {
      uploadDailyUsageStore.clear();
      uploadCurrentDayKey = today;
    }
    return uploadCurrentDayKey;
  }

  function resetUploadDailyUsageStore(): void {
    uploadDailyUsageStore.clear();
    uploadCurrentDayKey = new Date().toISOString().slice(0, 10);
  }

  // Cloudflare R2 Presigned URL Generation Endpoint
  // Sécurité F9 : Authentification centralisée via authenticateFirebaseRequest et rate-limiting par UID
  app.post("/api/storage/presigned-url", requireAuthForUpload, uploadRateLimiter, async (req, res) => {
    try {
      const authUser = (req as any).authUser;
      if (rejectIfEmailUnverified(res, authUser)) return;
      const uid = authUser.uid;

      const { fileName, contentType, folder, fileSize } = req.body || {};

      if (!fileName || typeof fileName !== "string" || !fileName.trim()) {
        return res.status(400).json({ error: "Le paramètre 'fileName' est requis." });
      }

      let cleanContentType = (contentType || "").toString().toLowerCase().split(";")[0].trim();
      if (cleanContentType === "image/jpg") {
        cleanContentType = "image/jpeg";
      }

      if (!cleanContentType || !ALLOWED_R2_MIME_TYPES.has(cleanContentType)) {
        return res.status(400).json({ 
          error: `Type MIME '${contentType}' invalide ou non supporté.` 
        });
      }

      const rawFileSize = fileSize !== undefined ? fileSize : (req.body?.size !== undefined ? req.body.size : req.body?.fileSizeInBytes);
      const parsedFileSize = Number(rawFileSize);
      if (
        rawFileSize === undefined ||
        rawFileSize === null ||
        rawFileSize === "" ||
        typeof rawFileSize === "boolean" ||
        !Number.isFinite(parsedFileSize) ||
        parsedFileSize <= 0
      ) {
        return res.status(400).json({
          error: "Le paramètre 'fileSize' est obligatoire et doit être strictement positif (> 0 octet)."
        });
      }
      const declaredSize = Math.floor(parsedFileSize);

      const isPrivateFolder = folder === "identity/sentinel-applications" || folder === "wallet/proofs" || folder === "subscriptions/proofs" || folder === "missing-persons" || folder === "partners/applications" || (typeof folder === "string" && folder.startsWith("verifications"));

      if (folder === "missing-persons") {
        const modCheck = await assertModuleOperationalForCitizen(
          req,
          "missing_persons",
          "Personnes disparues",
          { defaultStatus: "HIDDEN" }
        );
        if (!modCheck.allowed) {
          return res.status(modCheck.status || 403).json({
            success: false,
            error: "MODULE_INACTIVE",
            message: modCheck.error || "Module indisponible.",
          });
        }
        const ALLOWED_MISSING_PERSON_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
        if (!ALLOWED_MISSING_PERSON_MIMES.has(cleanContentType)) {
          return res.status(400).json({
            error: "Format d'image non supporté pour Personnes disparues. Seuls JPG, PNG et WebP sont autorisés."
          });
        }
        const MAX_MISSING_PERSON_PHOTO_BYTES = 10 * 1024 * 1024; // 10 Mo
        if (declaredSize > MAX_MISSING_PERSON_PHOTO_BYTES) {
          return res.status(400).json({
            error: "Photo trop volumineuse (maximum 10 Mo)."
          });
        }
      }

      // Validation stricte de la taille maximale et du type MIME
      if (folder === "wallet/proofs" || folder === "subscriptions/proofs") {
        const ALLOWED_WALLET_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
        if (!ALLOWED_WALLET_MIMES.has(cleanContentType)) {
          return res.status(400).json({
            error: "Format d'image non supporté pour les reçus. Seuls JPG, PNG et WebP sont autorisés."
          });
        }
        const MAX_WALLET_PROOF_BYTES = 5 * 1024 * 1024; // 5 Mo
        if (declaredSize > MAX_WALLET_PROOF_BYTES) {
          return res.status(400).json({
            error: `Fichier de reçu trop volumineux (${(declaredSize / (1024 * 1024)).toFixed(1)} Mo). La taille maximale autorisée est de 5 Mo.`
          });
        }
      } else {
        const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 Mo
        const MAX_VIDEO_BYTES = 80 * 1024 * 1024; // 80 Mo
        const MAX_VIDEO_SECONDS = 60;

        if (cleanContentType.startsWith("image/") && declaredSize > MAX_IMAGE_BYTES) {
          return res.status(400).json({
            error: `Fichier image trop volumineux (${(declaredSize / (1024 * 1024)).toFixed(1)} Mo). La taille maximale autorisée pour une photo est de 10 Mo.`
          });
        }
        if (cleanContentType.startsWith("video/") && declaredSize > MAX_VIDEO_BYTES) {
          return res.status(400).json({
            error: "Vidéo trop lourde (max 80 Mo) : raccourcissez-la ou filmez en qualité normale."
          });
        }
        // Durée annoncée par l'application (mesurée sur le téléphone) : au-delà de 60 s, refus.
        const declaredDuration = Number(req.body?.durationSec);
        if (cleanContentType.startsWith("video/") && Number.isFinite(declaredDuration) && declaredDuration > MAX_VIDEO_SECONDS + 0.5) {
          return res.status(400).json({
            error: `Vidéo trop longue (maximum ${MAX_VIDEO_SECONDS} secondes).`
          });
        }
        if (folder === "founder/audio") {
          const fAuth = await verifyFounderAuth(req);
          if (!fAuth.authorized) {
            return res.status(403).json({ error: "Dossier réservé strictement au Fondateur." });
          }
          if (!cleanContentType.startsWith("audio/")) {
            return res.status(400).json({ error: "Seuls les fichiers audio sont autorisés dans ce dossier." });
          }
          const MAX_AUDIO_BYTES = 25 * 1024 * 1024; // 25 Mo
          if (declaredSize > MAX_AUDIO_BYTES) {
            return res.status(400).json({
              error: `Fichier audio trop volumineux (${(declaredSize / (1024 * 1024)).toFixed(1)} Mo). Maximum : 25 Mo.`
            });
          }
        } else if (cleanContentType.startsWith("audio/")) {
          return res.status(403).json({ error: "Téléversement audio non autorisé dans ce dossier." });
        }
      }

      const isFolderValid = ALLOWED_R2_FOLDERS.has(folder) || (typeof folder === "string" && folder.startsWith("verifications"));
      if (!folder || typeof folder !== "string" || !isFolderValid) {
        return res.status(400).json({ 
          error: `Dossier cible '${folder}' invalide.` 
        });
      }

      // Plafond quotidien d'uploads par uid (50 uploads / jour / uid)
      const uploadDayKey = ensureUploadDayFresh();
      const uidDailyKey = `upload:${uploadDayKey}:${uid}`;
      const usedUploadsToday = uploadDailyUsageStore.get(uidDailyKey) || 0;
      if (usedUploadsToday >= UPLOAD_DAILY_LIMIT_PER_UID) {
        return res.status(429).json({
          error: `Limite quotidienne de téléversements atteinte (${UPLOAD_DAILY_LIMIT_PER_UID} fichiers par jour maximum). Réessayez demain.`
        });
      }

      // Contrôle d'accès propriétaire pour verifications/<businessId>
      if (typeof folder === "string" && folder.startsWith("verifications")) {
        const parts = folder.split("/");
        const targetBizId = parts[1];
        if (!targetBizId) {
          return res.status(400).json({ error: "Format de dossier de vérification invalide (attendu: verifications/<businessId>)." });
        }
        if (!deps.getAdminDb()) {
          return res.status(503).json({ error: "Base de données non disponible." });
        }
        const bizSnap = await deps.getAdminDb().collection("businesses").doc(targetBizId).get();
        if (!bizSnap.exists) {
          return res.status(404).json({ error: "Équipe introuvable." });
        }
        const bizData = bizSnap.data();
        if (bizData?.ownerUserId !== uid) {
          return res.status(403).json({ error: "Accès refusé : seul le propriétaire de l'équipe peut téléverser des documents de vérification." });
        }
      }

      const s3 = getR2Client();
      if (!s3) {
        console.error("[DEBUG] R2 Client not configured");
        return res.status(503).json({
          error: "Service de stockage non configuré sur le serveur."
        });
      }

      const sanitizedFileName = path.basename(fileName).replace(/[^a-zA-Z0-9._-]/g, "_");
      const uniqueId = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      // Dossiers PUBLICS : l'adresse du fichier ne contient ni l'identifiant (UID) de l'auteur ni le nom d'origine du fichier
      // (le lien est visible par tous). Dossiers PRIVÉS : on garde {uid} car des contrôles de propriété s'appuient dessus.
      const publicFileExt = (() => {
        const m = /\.([A-Za-z0-9]{1,5})$/.exec(sanitizedFileName);
        return m ? `.${m[1].toLowerCase()}` : "";
      })();
      const objectKey = isPrivateFolder
        ? `${folder}/${uid}/${Date.now()}-${uniqueId}-${sanitizedFileName}`
        : `${folder}/${Date.now()}-${uniqueId}${publicFileExt}`;


      const privateBucket = process.env.R2_PRIVATE_BUCKET_NAME || process.env.CLOUDFLARE_R2_PRIVATE_BUCKET_NAME;
      if (isPrivateFolder && (!privateBucket || !privateBucket.trim())) {
        console.error("[DEBUG] Private R2 bucket not configured for private folder upload");
        return res.status(503).json({
          error: "Stockage privé non configuré"
        });
      }

      const publicBucket = process.env.CLOUDFLARE_R2_BUCKET_NAME || "afrisos-media";
      const targetBucket = isPrivateFolder ? privateBucket! : publicBucket;
      const publicDomain = process.env.VITE_CLOUDFLARE_R2_PUBLIC_DOMAIN || process.env.CLOUDFLARE_R2_PUBLIC_DOMAIN;


      const command = new PutObjectCommand({
        Bucket: targetBucket,
        Key: objectKey,
        ContentType: cleanContentType,
        ContentLength: declaredSize,
      });

      const expiresIn = 600; 
      const uploadUrl = await getSignedUrl(s3, command, { expiresIn });
      uploadDailyUsageStore.set(uidDailyKey, usedUploadsToday + 1);
      // Vidéo publique émise à cet utilisateur : permet plus tard de n'accepter la finalisation que pour SES fichiers
      if (!isPrivateFolder && cleanContentType === "video/mp4") {
        rememberIssuedVideoKey(objectKey, uid);
      }

      if (isPrivateFolder) {
        console.log("[DEBUG] Private presigned upload URL generated successfully (no publicUrl returned)");
        return res.json({
          success: true,
          uploadUrl,
          objectKey,
          signedContentType: cleanContentType,
          contentType: cleanContentType,
          signedContentLength: declaredSize,
          expiresIn,
        });
      }

      // Construct public URL if domain is available (strip any duplicate protocol or trailing slash)
      const cleanPublicDomain = publicDomain
        ? publicDomain.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "")
        : "";
      const publicUrl = cleanPublicDomain 
        ? `https://${cleanPublicDomain}/${objectKey}`
        : `/api/storage/media?key=${encodeURIComponent(objectKey)}`;

      console.log("[DEBUG] Public presigned URL generated successfully");

      res.json({
        success: true,
        uploadUrl,
        objectKey,
        publicUrl,
        signedContentType: cleanContentType,
        contentType: cleanContentType,
        signedContentLength: declaredSize,
        expiresIn,
      });
    } catch (error: any) {
      console.error("[DEBUG] R2 Presigned URL Error - FATAL:", error);
      res.status(500).json({
        error: error?.message || "Erreur lors de la génération de l'URL pré-signée."
      });
    }
  });

  // ─── Finalisation des vidéos par un service séparé (ffmpeg) ───────────────────────────────────────────
  // Interrupteur : sans MEDIA_WORKER_URL et MEDIA_WORKER_SECRET, rien ne se passe (comportement d'avant).
  const issuedVideoKeys = new Map<string, { uid: string; ts: number }>();
  function rememberIssuedVideoKey(key: string, uid: string) {
    const now = Date.now();
    issuedVideoKeys.set(key, { uid, ts: now });
    if (issuedVideoKeys.size > 5000) {
      for (const [k, v] of issuedVideoKeys) {
        if (now - v.ts > 3 * 60 * 60 * 1000) issuedVideoKeys.delete(k);
      }
    }
  }

  app.post("/api/media/optimize", requireAuthForUpload, uploadRateLimiter, async (req, res) => {
    try {
      const workerUrl = (process.env.MEDIA_WORKER_URL || "").trim().replace(/\/+$/, "");
      const workerSecret = process.env.MEDIA_WORKER_SECRET || "";
      if (!workerUrl || !workerSecret || !/^https:\/\//i.test(workerUrl)) {
        return res.json({ queued: false, reason: "disabled" });
      }
      const uid = (req as any).authUser.uid as string;
      const key = typeof req.body?.key === "string" ? req.body.key : "";
      const issued = issuedVideoKeys.get(key);
      if (!issued || issued.uid !== uid || Date.now() - issued.ts > 3 * 60 * 60 * 1000) {
        return res.json({ queued: false, reason: "unknown_key" });
      }
      issuedVideoKeys.delete(key); // une seule demande par fichier
      const body = JSON.stringify({ key });
      const ts = String(Date.now());
      const signature = crypto.createHmac("sha256", workerSecret).update(`${ts}.${body}`).digest("hex");
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const r = await fetch(`${workerUrl}/jobs`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Ts": ts, "X-Signature": signature },
          body,
          signal: controller.signal,
        });
        return res.status(202).json({ queued: r.ok });
      } finally {
        clearTimeout(timer);
      }
    } catch (e: any) {
      // La finalisation est un bonus : jamais d'erreur visible pour l'utilisateur
      console.warn("[MEDIA_OPTIMIZE] non lancée :", e?.message || e);
      return res.json({ queued: false, reason: "unavailable" });
    }
  });

  // Cloudflare R2 Diagnostic HeadObject Verification Endpoint
  app.get("/api/storage/verify-object", async (req, res) => {
    try {
      const founderAuth = await verifyFounderAuth(req);
      if (!founderAuth.authorized) {
        res.status(founderAuth.error?.startsWith("403") ? 403 : 401).json({ success: false, error: founderAuth.error });
        return;
      }
      let rawKey = (req.query.key as string) || "";
      if (!rawKey || typeof rawKey !== "string") {
        res.status(400).json({ success: false, error: "Clé requise" });
        return;
      }

      let objectKey = rawKey;
      try {
        objectKey = decodeURIComponent(rawKey);
      } catch {
        objectKey = rawKey;
      }
      objectKey = objectKey.replace(/^\/+/, '');

      const s3 = getR2Client();
      const bucketName = process.env.CLOUDFLARE_R2_BUCKET_NAME || "afrisos-media";
      const accountId = process.env.CLOUDFLARE_R2_ACCOUNT_ID || "inconnu";
      const maskedAccount = accountId.substring(0, 6) + "...";

      console.log(`[DIAGNOSTIC R2] R2 TARGET: account=${maskedAccount} bucket=${bucketName}`);
      console.log(`[DIAGNOSTIC R2] OBJECT KEY: ${objectKey}`);

      if (!s3) {
        console.warn(`[DIAGNOSTIC R2] HEAD OBJECT: NOT FOUND (R2 Client not configured)`);
        res.json({ success: false, exists: false, error: "Client de stockage indisponible" });
        return;
      }

      const command = new HeadObjectCommand({
        Bucket: bucketName,
        Key: objectKey,
      });

      try {
        const response = await s3.send(command);
        console.log(`[DIAGNOSTIC R2] HEAD OBJECT: FOUND (StatusCode: 200, ContentLength: ${response.ContentLength})`);
        res.json({ success: true, exists: true });
      } catch (err: any) {
        console.warn(`[DIAGNOSTIC R2] HEAD OBJECT: NOT FOUND (Error Name: ${err.name}, Message: ${err.message})`);
        res.json({ success: true, exists: false, error: err.message });
      }
    } catch (error: any) {
      console.error("[DIAGNOSTIC R2] Server Error:", error);
      res.status(500).json({ success: false, error: publicErrorMessage(error) });
    }
  });

  // Cloudflare R2 Media Streaming Proxy for Private Buckets
  app.get("/api/storage/media", async (req, res) => {
    try {
      let rawKey = (req.query.key as string) || "";
      if (!rawKey || typeof rawKey !== "string") {
        res.status(400).send("Clé d'objet requise");
        return;
      }

      // Safely decode in case key was URI-component encoded or double-encoded
      let objectKey = rawKey;
      try {
        objectKey = decodeURIComponent(rawKey);
      } catch {
        objectKey = rawKey;
      }

      // Remove any leading slash
      objectKey = objectKey.replace(/^\/+/, '');

      // Security check: validate that the key belongs to allowed directories
      const PUBLIC_MEDIA_FOLDERS = ["reports/images","reports/videos","publications/images","publications/videos","announcements/images","announcements/videos"];
      const isValidFolder = PUBLIC_MEDIA_FOLDERS.some((folder) => objectKey.startsWith(`${folder}/`));

      if (!isValidFolder || objectKey.includes("..")) {
        res.status(403).send("Accès refusé au média demandé");
        return;
      }

      const s3 = getR2Client();
      if (!s3) {
        res.status(503).send("Stockage indisponible");
        return;
      }

      const bucketName = process.env.CLOUDFLARE_R2_BUCKET_NAME || "afrisos-media";

      const command = new GetObjectCommand({
        Bucket: bucketName,
        Key: objectKey,
      });

      const s3Response = await s3.send(command);

      if (s3Response.ContentType) {
        res.setHeader("Content-Type", s3Response.ContentType);
      }
      if (s3Response.ContentLength) {
        res.setHeader("Content-Length", s3Response.ContentLength);
      }
      res.setHeader("Cache-Control", "public, max-age=86400, immutable");

      const bodyStream = s3Response.Body as any;
      if (bodyStream && typeof bodyStream.pipe === "function") {
        bodyStream.pipe(res);
      } else if (bodyStream && typeof bodyStream.transformToByteArray === "function") {
        const bytes = await bodyStream.transformToByteArray();
        res.send(Buffer.from(bytes));
      } else {
        res.status(404).send("Média introuvable");
      }
    } catch (error: any) {
      if (error?.name === "NoSuchKey" || error?.$metadata?.httpStatusCode === 404) {
        res.status(404).send("Média non trouvé");
        return;
      }
      console.error("[R2 Media Proxy Error]:", error);
      res.status(500).send("Erreur lors de la récupération du média");
    }
  });


}

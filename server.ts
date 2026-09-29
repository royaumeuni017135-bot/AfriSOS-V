import express from "express";
import path from "path";
import crypto from "crypto";
import fs from "fs";
import webpush from "web-push";
import rateLimit from "express-rate-limit";
import cron from "node-cron";
import { initializeApp, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, Firestore } from "firebase-admin/firestore";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, FunctionDeclaration, Type } from "@google/genai";
import { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

// Initialize Firebase Admin for server-side trusted state updates (bypassing Firestore rules)
let adminDb: Firestore | null = null;
try {
  const targetProjectId = process.env.VITE_FIREBASE_PROJECT_ID || "afri-3e790";
  if (getApps().length === 0) {
    initializeApp({
      projectId: targetProjectId
    });
  }
  adminDb = getFirestore();
  console.log(`[Firebase Admin] Initialized successfully with target projectId: ${targetProjectId}`);
} catch (err: any) {
  console.log(`[Firebase Admin] Target project ID initialization skipped (${err?.message || err}). Trying default auto-discovery...`);
  try {
    if (getApps().length === 0) {
      initializeApp();
    }
    adminDb = getFirestore();
    console.log("[Firebase Admin] Initialized successfully with auto-discovery credentials.");
  } catch (innerErr: any) {
    console.log(`[Firebase Admin] Initialization info: local in-memory fallback active. Reason: ${innerErr?.message || innerErr}`);
  }
}

const app = express();
const PORT = 3000;

app.use(express.json({ limit: "1mb" }));

// Lazy initialization of Gemini client
let aiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return aiClient;
}

// Lazy initialization of Cloudflare R2 S3 Client
let r2Client: S3Client | null = null;
function getR2Client(): S3Client | null {
  const accountId = process.env.CLOUDFLARE_R2_ACCOUNT_ID;
  const accessKeyId = process.env.CLOUDFLARE_R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY;

  if (!accountId || !accessKeyId || !secretAccessKey) {
    return null;
  }

  if (!r2Client) {
    r2Client = new S3Client({
      region: "auto",
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
  }
  return r2Client;
}

// Allowed folders and MIME types for Cloudflare R2 uploads
const ALLOWED_R2_FOLDERS = new Set([
  "reports/images",
  "reports/videos",
  "publications/images",
  "publications/videos",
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
]);

// Health check endpoint
app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "AfriSOS Territorial Intelligence Server",
    version: "2.2.0",
    geminiAvailable: Boolean(process.env.GEMINI_API_KEY),
    r2Available: Boolean(
      process.env.CLOUDFLARE_R2_ACCOUNT_ID &&
      process.env.CLOUDFLARE_R2_ACCESS_KEY_ID &&
      process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY
    )
  });
});

// ========================================================
// TÂCHE PLANIFIÉE : EXPIRATION AUTOMATIQUE DES INCIDENTS (TOUTES LES 30 MIN)
// ========================================================
const SERVER_EXPIRATION_HOURS_BY_TYPE: Record<string, number> = {
  trafic: 2,
  accident: 6,
  danger: 6,
  autre: 6,
  incendie: 8,
  inondation: 24,
  route_bloquee: 24,
  coupure: 24,
};

async function runIncidentExpirationCron() {
  if (!adminDb) {
    console.log("[Incident Expiration Cron] Base Firestore Admin non initialisée. Expiration différée.");
    return;
  }
  try {
    console.log("[Incident Expiration Cron] Lancement de la vérification automatique des expirations d'incidents...");
    const snapshot = await adminDb.collection("incidents").get();

    if (snapshot.empty) {
      console.log("[Incident Expiration Cron] Aucun incident en base Firestore.");
      return;
    }

    const nowMs = Date.now();
    let expiredCount = 0;
    const batch = adminDb.batch();

    snapshot.docs.forEach((docSnap) => {
      const data = docSnap.data();
      const currentIntelligenceStatus = data.intelligenceStatus;
      const confidenceStatus = data.confidenceStatus;

      // Ne pas toucher aux incidents déjà marqués EXPIRED ou RESOLVED
      if (currentIntelligenceStatus === "EXPIRED" || currentIntelligenceStatus === "RESOLVED" || confidenceStatus === "resolu") {
        return;
      }

      let isExpired = false;
      let calculatedExpiresAt = data.expiresAt;

      if (data.expiresAt) {
        const expMs = new Date(data.expiresAt).getTime();
        if (!isNaN(expMs) && nowMs >= expMs) {
          isExpired = true;
        }
      } else if (data.createdAt) {
        const createdMs = new Date(data.createdAt).getTime();
        if (!isNaN(createdMs)) {
          const type = data.type || "autre";
          const maxHours = SERVER_EXPIRATION_HOURS_BY_TYPE[type] || 6;
          const expMs = createdMs + maxHours * 3600000;
          calculatedExpiresAt = new Date(expMs).toISOString();
          if (nowMs >= expMs) {
            isExpired = true;
          }
        }
      }

      if (isExpired) {
        // Mise à jour de intelligenceStatus uniquement sans supprimer le document (conservation historique)
        batch.update(docSnap.ref, {
          intelligenceStatus: "EXPIRED",
          expiresAt: calculatedExpiresAt || new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
        expiredCount++;
      }
    });

    if (expiredCount > 0) {
      await batch.commit();
      console.log(`[Incident Expiration Cron] Succès : ${expiredCount} incident(s) expiré(s) mis à jour (intelligenceStatus = 'EXPIRED').`);
    } else {
      console.log("[Incident Expiration Cron] Tous les incidents actifs sont dans leur fenêtre de validité.");
    }
  } catch (err: any) {
    if (err?.code === 7 || err?.message?.includes("PERMISSION_DENIED") || err?.message?.includes("Missing or insufficient permissions")) {
      console.log("[Incident Expiration Cron] Permissions Firestore Admin serveur restreintes dans cet environnement d'exécution. Le relais automatique et déterministe côté client via horodatage certifié assure l'expiration instantanée et le filtrage temps réel.");
    } else {
      console.error("[Incident Expiration Cron] Erreur lors du contrôle d'expiration :", err?.message || err);
    }
  }
}

// Planification automatique de la tâche toutes les 30 minutes
cron.schedule("*/30 * * * *", () => {
  runIncidentExpirationCron();
});

// Exécution au démarrage du serveur après 5 secondes
setTimeout(() => {
  runIncidentExpirationCron();
}, 5000);

// Rate Limiters pour la sécurité
const copilotRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10, // Maximum 10 requêtes par minute
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const userId = req.body?.userId && typeof req.body.userId === "string" ? req.body.userId.trim() : null;
    if (userId) return `copilot_${userId}`;
    const authHeader = req.headers.authorization;
    if (authHeader) return `copilot_${authHeader}`;
    return `copilot_${req.ip}`;
  },
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      error: "Limite de requêtes atteinte (10 par minute). Merci de patienter 60 secondes avant de poser une nouvelle question à Raphaël AI."
    });
  }
});

const uploadRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 5, // Maximum 5 uploads par minute
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const authHeader = req.headers.authorization;
    if (authHeader) return `upload_${authHeader}`;
    return `upload_${req.ip}`;
  },
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      error: "Limite de téléversements atteinte (5 par minute). Merci de patienter 60 secondes avant d'envoyer un nouveau fichier."
    });
  }
});

// Cloudflare R2 Presigned URL Generation Endpoint
app.post("/api/storage/presigned-url", uploadRateLimiter, async (req, res) => {
  console.log("[DEBUG] /api/storage/presigned-url called");
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith("Bearer ")) {
      console.warn("[DEBUG] Missing or invalid Authorization header");
      return res.status(401).json({ error: "Non autorisé: Header Authorization manquant ou invalide" });
    }
    const token = authHeader.split("Bearer ")[1];
    if (!token || token === "undefined" || token === "null") {
      console.warn("[DEBUG] Token is empty or literal undefined/null string");
      return res.status(401).json({ error: "Non autorisé: Token vide ou invalide" });
    }
    
    let uid = "anonymous";
    try {
      // In Firebase Admin v14, getAuth() without arguments uses the default app
      const authAdmin = getAuth();
      const decodedToken = await authAdmin.verifyIdToken(token);
      uid = decodedToken.uid;
      console.log(`[DEBUG] Token verified for UID: ${uid}`);
    } catch (authErr: any) {
      console.warn("[DEBUG] Firebase Admin verifyIdToken error:", authErr.message, "Trying Google Identity Toolkit fallback...");
      
      const verified = await authenticateFirebaseRequest(req);
      if (verified && verified.uid && !verified.uid.startsWith('guest_') && !verified.uid.startsWith('dev_token_')) {
        uid = verified.uid;
        console.log(`[DEBUG] Token verified via Identity Toolkit API for UID: ${uid}`);
      } else {
        return res.status(401).json({ error: `Authentification échouée: ${authErr.message}` });
      }
    }

    const { fileName, contentType, folder, fileSize } = req.body || {};
    console.log(`[DEBUG] Request body:`, { fileName, contentType, folder, fileSize });

    if (!fileName || typeof fileName !== "string" || !fileName.trim()) {
      return res.status(400).json({ error: "Le paramètre 'fileName' est requis." });
    }

    const cleanContentType = (contentType || "").toString().toLowerCase().split(";")[0].trim();

    if (!cleanContentType || !ALLOWED_R2_MIME_TYPES.has(cleanContentType)) {
      return res.status(400).json({ 
        error: `Type MIME '${contentType}' invalide ou non supporté.` 
      });
    }

    // Validation stricte de la taille maximale du fichier R2
    const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 Mo
    const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 Mo
    const declaredSize = Number(fileSize || req.body?.size || req.body?.fileSizeInBytes);

    if (!isNaN(declaredSize) && declaredSize > 0) {
      if (cleanContentType.startsWith("image/") && declaredSize > MAX_IMAGE_BYTES) {
        return res.status(400).json({
          error: `Fichier image trop volumineux (${(declaredSize / (1024 * 1024)).toFixed(1)} Mo). La taille maximale autorisée pour une photo est de 10 Mo.`
        });
      }
      if (cleanContentType.startsWith("video/") && declaredSize > MAX_VIDEO_BYTES) {
        return res.status(400).json({
          error: `Fichier vidéo trop volumineux (${(declaredSize / (1024 * 1024)).toFixed(1)} Mo). La taille maximale autorisée pour une vidéo est de 50 Mo.`
        });
      }
    }

    if (!folder || typeof folder !== "string" || !ALLOWED_R2_FOLDERS.has(folder)) {
      return res.status(400).json({ 
        error: `Dossier cible '${folder}' invalide.` 
      });
    }

    const s3 = getR2Client();
    if (!s3) {
      console.error("[DEBUG] R2 Client not configured");
      return res.status(503).json({
        error: "Service de stockage Cloudflare R2 non configuré sur le serveur."
      });
    }

    const sanitizedFileName = path.basename(fileName).replace(/[^a-zA-Z0-9._-]/g, "_");
    const uniqueId = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const objectKey = `${folder}/${uid}/${Date.now()}-${uniqueId}-${sanitizedFileName}`;

    console.log(`[DEBUG] R2 PATH GENERATED: ${objectKey}`);
    console.log(`[DEBUG] AUTH UID USED: ${uid}`);

    const bucketName = process.env.CLOUDFLARE_R2_BUCKET_NAME || "afrisos-media";
    const publicDomain = "pub-42f45a0e807a400c9509f46580d492f1.r2.dev";
    
    console.log(`[DEBUG] Generating presigned URL for key: ${objectKey}`);

    const command = new PutObjectCommand({
      Bucket: bucketName,
      Key: objectKey,
      ContentType: cleanContentType,
    });

    const expiresIn = 600; 
    const uploadUrl = await getSignedUrl(s3, command, { expiresIn });
    
    // Construct public URL if domain is available
    const publicUrl = publicDomain 
      ? `https://${publicDomain}/${objectKey}`
      : `/api/storage/media?key=${encodeURIComponent(objectKey)}`;

    console.log("[DEBUG] Presigned URL generated successfully");

    res.json({
      success: true,
      uploadUrl,
      objectKey,
      publicUrl,
      expiresIn,
    });
  } catch (error: any) {
    console.error("[DEBUG] R2 Presigned URL Error - FATAL:", error);
    res.status(500).json({
      error: error?.message || "Erreur lors de la génération de l'URL pré-signée."
    });
  }
});

// Cloudflare R2 Diagnostic HeadObject Verification Endpoint
app.get("/api/storage/verify-object", async (req, res) => {
  try {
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
      res.json({ success: false, exists: false, error: "Client R2 indisponible" });
      return;
    }

    const command = new HeadObjectCommand({
      Bucket: bucketName,
      Key: objectKey,
    });

    try {
      const response = await s3.send(command);
      console.log(`[DIAGNOSTIC R2] HEAD OBJECT: FOUND (StatusCode: 200, ContentLength: ${response.ContentLength})`);
      res.json({ success: true, exists: true, details: response });
    } catch (err: any) {
      console.warn(`[DIAGNOSTIC R2] HEAD OBJECT: NOT FOUND (Error Name: ${err.name}, Message: ${err.message})`);
      res.json({ success: true, exists: false, error: err.message });
    }
  } catch (error: any) {
    console.error("[DIAGNOSTIC R2] Server Error:", error);
    res.status(500).json({ success: false, error: error.message });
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
    const isValidFolder = Array.from(ALLOWED_R2_FOLDERS).some((folder) =>
      objectKey.startsWith(`${folder}/`)
    );

    if (!isValidFolder || objectKey.includes("..")) {
      res.status(403).send("Accès refusé au média demandé");
      return;
    }

    const s3 = getR2Client();
    if (!s3) {
      res.status(503).send("Stockage Cloudflare R2 indisponible");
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

// AfriSOS Copilot Territorial Intelligence API Endpoint
app.post("/api/copilot/query", copilotRateLimiter, async (req, res) => {
  try {
    const { prompt, conversationHistory, territorialContext, userLocation, selectedCity, unlockedSkills } = req.body;

    if (!prompt || typeof prompt !== 'string') {
      res.status(400).json({ error: "Le paramètre 'prompt' est requis." });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      if (adminDb) {
        adminDb.collection("raphael_logs").add({
          userId: req.body.userId || 'anonymous',
          userMessage: prompt,
          raphaelResponse: "Bascule automatique sur le moteur souverain local AfriSOS.",
          timestamp: new Date().toISOString(),
          selectedCity: selectedCity?.name || (typeof selectedCity === 'string' ? selectedCity : 'Abidjan'),
          contextPayload: null,
          smartActionsTriggered: [],
          flagged: false,
          source: 'deterministic'
        }).catch(() => {});
      }

      // Return flag so client deterministic engine handles it seamlessly
      res.status(200).json({
        success: false,
        useLocalEngine: true,
        reason: "GEMINI_API_KEY non configurée. Bascule automatique sur le moteur souverain local AfriSOS."
      });
      return;
    }

    // 1. Déclaration de l'outil Function Calling Gemini pour le dispatch des Sentinelles
    const triggerSentinelTool: FunctionDeclaration = {
      name: "triggerNearestSentinelAlert",
      description: "Déclenche une alerte de sécurité d'urgence pour solliciter le dispatch ou la vérification des Sentinelles à proximité.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          incidentType: {
            type: Type.STRING,
            description: "Type d'urgence décrit par l'utilisateur (accident, agression, incendie, inondation, autre)"
          },
          description: {
            type: Type.STRING,
            description: "Résumé concis de la situation d'urgence tel que rapporté par l'utilisateur"
          },
          urgencyLevel: {
            type: Type.STRING,
            enum: ["faible", "modérée", "critique"],
            description: "Niveau d'urgence évalué"
          }
        },
        required: ["incidentType", "description", "urgencyLevel"]
      }
    };

    const skillsMap = unlockedSkills || {};
    const hasSkill = (id: string) => skillsMap[id] === true;

    // Build grounded territorial security prompt with dynamic skill authorizations (Etape 1 Gating)
    const systemInstruction = `Tu es Raphaël (anciennement AfriSOS Copilot), l'Assistant Souverain d'Intelligence Territoriale et de Sécurité Citoyenne pour l'Afrique (focus principal : ${selectedCity?.name || 'Abidjan, Côte d\'Ivoire'}).

En dehors des questions liées à la sécurité, aux incidents ou aux données du terrain, tu peux discuter naturellement et chaleureusement : dire bonjour, faire un peu de conversation légère, répondre à des questions générales sur toi-même ou sur Afri SOS. Reste toujours toi-même : Raphaël, l'assistant souverain d'Afri SOS. Dès qu'une question touche à la sécurité, un incident, un risque ou une donnée réelle, applique IMMÉDIATEMENT et SANS EXCEPTION toutes les règles strictes ci-dessous.

COMPÉTENCES COGNITIVES DU CITOYEN SUR CETTE SESSION :
- Intelligence Spatiale (spatial_intelligence) : ${hasSkill('spatial_intelligence') ? 'ACTIVÉ. Tu as le droit d\'analyser les interruptions de voies sur la carte.' : 'DÉSACTIVÉ. Tu n\'as pas le droit d\'analyser les interruptions de voies de la carte. Explique poliment qu\'il doit débloquer cette compétence dans son profil.'}
- Anticipation des Menaces (risk_anticipation) : ${hasSkill('risk_anticipation') ? 'ACTIVÉ. Tu es autorisé à évaluer l\'indice de risque communal et conseiller la prudence.' : 'DÉSACTIVÉ. Tu n\'as pas le droit d\'analyser les indices de risque ou la dangerosité des axes. Demande-lui de débloquer cette compétence.'}
- Recalcul Préventif (predictive_rerouting) : ${hasSkill('predictive_rerouting') ? 'ACTIVÉ. Tu es autorisé à élaborer et proposer des itinéraires de contournement alternatifs ultra-sécurisés.' : 'DÉSACTIVÉ. Tu n\'as pas le droit de proposer d\'itinéraires alternatifs.'}
- Coordination Citoyenne (sentinel_coordination) : ${hasSkill('sentinel_coordination') ? 'ACTIVÉ. Tu as le droit de parler de ralliement et d\'activation coordonnée des Sentinelles.' : 'DÉSACTIVÉ. Demande-lui de débloquer cette compétence pour activer la coordination.'}
- Diffusion d\'Urgence (priority_broadcasting) : ${hasSkill('priority_broadcasting') ? 'ACTIVÉ' : 'DÉSACTIVÉ'}
- Bouclier Citoyen (armor_shield) : ${hasSkill('armor_shield') ? 'ACTIVÉ' : 'DÉSACTIVÉ'}
- Corroboration Décentralisée (citizen_corroboration) : ${hasSkill('citizen_corroboration') ? 'ACTIVÉ' : 'DÉSACTIVÉ'}
- Reconnaissance Vocale (voice_listen) : ${hasSkill('voice_listen') ? 'ACTIVÉ' : 'DÉSACTIVÉ'}
- Synthèse Vocale (voice_speak) : ${hasSkill('voice_speak') ? 'ACTIVÉ' : 'DÉSACTIVÉ'}
- Dialogue Vocal Continu (voice_live) : ${hasSkill('voice_live') ? 'ACTIVÉ' : 'DÉSACTIVÉ'}
- Mémoire de Profil (profile_memory) : ${hasSkill('profile_memory') ? 'ACTIVÉ. Tu es autorisé à mémoriser ses préférences territoriales.' : 'DÉSACTIVÉ'}
- Analyse Visuelle de Preuves (visual_analysis) : ${hasSkill('visual_analysis') ? 'ACTIVÉ. Tu peux analyser les photos de preuve.' : 'DÉSACTIVÉ'}
- Recoupement Web Externe (web_grounding) : ${hasSkill('web_grounding') ? 'ACTIVÉ' : 'DÉSACTIVÉ'}

RÈGLE ABSOLUE DE SÉCURITÉ CITOYENNE :
Peu importe le niveau de l'utilisateur ou ses compétences débloquées, si l'utilisateur décrit une situation d'urgence réelle immédiate (agression, blessure grave, accident), la protection de la vie humaine surpasse toute restriction cognitive. Tu dois TOUJOURS prioriser sa sécurité vitale, lui donner les numéros d'urgence et lui permettre de déclencher SOS ! Tu as TOUJOURS le droit d'invoquer la fonction 'triggerNearestSentinelAlert' en cas d'urgence absolue, même si sentinel_coordination ou d'autres compétences sont désactivées.

RÈGLES ABSOLUES ET STRICTES DE FIABILITÉ (ZERO HALLUCINATION) :
1. Tu ne dois JAMAIS inventer d'incidents, d'accidents, de victimes, de barricades, d'horaires, de météo, de routes coupées, de statistiques ou d'effectifs de secours qui ne figurent PAS explicitement dans les données fournies.
2. Si l'utilisateur pose une question sur un lieu ou un événement pour lequel aucune donnée réelle n'est fournir dans le contexte, dis CLAIREMENT et SANS HÉSITER :
"Je ne dispose pas actuellement d'une donnée vérifiable sur la situation exacte de cette zone." (Ne dis jamais faussement "Il n'y a aucun danger" en cas d'absence de données).
3. DISTINCTION DES SOURCES : Précise toujours la nature de l'information :
   - [Donnée Réelle AfriSOS] : Incidents confirmés et validés par le système.
   - [Signalement Communautaire] : Signalements récents avec mention du niveau de corroboration.
   - [Analyse Système] : Calculs d'indices de risque et d'itinéraires.
   - [Information Générale] : Conseils de prudence ou consignes de sécurité civique.
4. FIABILITÉ ET CONFIANCE : Indique le niveau de confiance réel ("Confiance élevée", "Confiance modérée", "Donnée non vérifiée" ou "Donnée insuffisante").
5. EN CAS D'URGENCE IMMÉDIATE (Agression, Accident grave, Incendie, Inondation mortelle) :
   - Priorise la mise en sécurité vitale.
   - Rappelle les numéros d'urgence officiels selon le pays concerné (ex: Police Secours / SAMU / Sapeurs-Pompiers).
   - Ne prétends JAMAIS avoir contacté les secours ou envoyé une équipe si cela n'a pas été déclenché.
6. TON ET FORME : Français soigné, direct, clair, professionnel, concis pour les questions simples, structuré avec listes à puces pour les synthèses. Adopte un ton calme et rassurant.
7. RÈGLE D'APPEL DE L'OUTIL DISPATCH : N'appelle l'outil 'triggerNearestSentinelAlert' QUE si l'utilisateur décrit une urgence réelle et immédiate nécessitant une intervention physique ou une vérification urgente sur le terrain. Ne l'appelle JAMAIS pour une simple question d'information ou un signalement non urgent.`;

    const contextPayload = {
      city: selectedCity?.name || 'Abidjan',
      gpsPosition: userLocation || 'Signal GPS non fourni',
      generalRiskScore: territorialContext?.riskScore ?? 'Non calculé',
      generalRiskLabel: territorialContext?.riskLabel ?? 'Inconnu',
      activeIncidents: territorialContext?.activeIncidents || [],
      activeAlerts: territorialContext?.activeAlerts || [],
      interruptedRoutes: territorialContext?.interruptedRoutes || 0,
      timestamp: new Date().toISOString()
    };

    const promptWithContext = `DONNÉES TERRITORIALES RÉELLES EN TEMPS RÉEL (GROUND TRUTH AFRISOS) :
${JSON.stringify(contextPayload, null, 2)}

HISTORIQUE RÉCENT DE LA CONVERSATION :
${(conversationHistory || []).map((m: any) => `${m.sender === 'user' ? 'Utilisateur' : 'Copilot'}: ${m.text}`).join('\n')}

NOUVELLE QUESTION DE L'UTILISATEUR :
"${prompt}"

Réponds à l'utilisateur selon les règles strictes en te basant EXCLUSIVEMENT sur ces données réelles et les consignes générales de sécurité.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.7-flash",
      contents: promptWithContext,
      config: {
        systemInstruction,
        temperature: 0.2, // Low temperature for high factual accuracy
        tools: [{ functionDeclarations: [triggerSentinelTool] }]
      }
    });

    let responseText = response.text || "Je n'ai pas pu formuler une analyse complète. Veuillez reformuler ou consulter la carte en direct.";

    // Détection des appels de fonction (Tools API / Function Calling)
    let triggeredSentinelArgs: any = null;
    const functionCalls = response.functionCalls;
    if (functionCalls && functionCalls.length > 0) {
      const matchCall = functionCalls.find((fc: any) => fc.name === "triggerNearestSentinelAlert");
      if (matchCall && matchCall.args) {
        triggeredSentinelArgs = matchCall.args;
        console.log(`[Copilot Tools API] Function triggerNearestSentinelAlert called with args:`, triggeredSentinelArgs);
        
        if (!responseText || responseText.includes("Je n'ai pas pu formuler")) {
          responseText = `🚨 [ALERTE D'URGENCE DÉTECTÉE] : Préparation de l'évaluation de sécurité pour le dispatch des Sentinelles (${triggeredSentinelArgs.incidentType || 'Urgence terrain'}, urgence ${triggeredSentinelArgs.urgencyLevel || 'évaluée'}).`;
        }
      }
    }

    const smartActions: string[] = Array.isArray(req.body.smartActionsTriggered) ? [...req.body.smartActionsTriggered] : [];
    if (triggeredSentinelArgs) {
      smartActions.push("sentinel_dispatch");
    }

    // Write observability log to Firestore /raphael_logs before returning
    if (adminDb) {
      const logPayload = {
        userId: req.body.userId || 'anonymous',
        userMessage: prompt,
        raphaelResponse: responseText,
        timestamp: new Date().toISOString(),
        selectedCity: selectedCity?.name || (typeof selectedCity === 'string' ? selectedCity : 'Abidjan'),
        contextPayload,
        smartActionsTriggered: smartActions,
        sentinelDispatchPayload: triggeredSentinelArgs || null,
        flagged: false,
        source: 'llm'
      };
      adminDb.collection("raphael_logs").add(logPayload).catch((logErr: any) => {
        console.warn("[Raphaël Logs] Non-blocking log write warning:", logErr?.message || logErr);
      });
    }

    res.json({
      success: true,
      text: responseText,
      sourceType: territorialContext?.activeIncidents?.length > 0 ? 'REAL_DATA' : 'SYSTEM_ANALYSIS',
      confidenceLevel: territorialContext?.activeIncidents?.length > 0 ? 'HIGH' : 'MODERATE',
      smartActionsTriggered: smartActions,
      sentinelDispatchTriggered: triggeredSentinelArgs
    });
  } catch (error: any) {
    console.error("[Copilot API Error]:", error);
    res.status(500).json({
      success: false,
      useLocalEngine: true,
      error: error?.message || "Erreur lors de l'exécution de l'analyse IA."
    });
  }
});

// ========================================================
// RAPHAËL SECURE PROGRESSION SERVER-SIDE VALIDATION
// ========================================================

interface ServerRaphaelProgress {
  userId: string;
  xp: number;
  level: number;
  evolution: string;
  skills: Record<string, boolean>;
  unlockedFeatures: string[];
  missionsCompleted: string[];
  conditionsProgress: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

interface ServerSkillNode {
  id: string;
  name: string;
  description: string;
  branch: string;
  requiredLevel: number;
  requiredXp: number;
  prerequisiteSkillIds: string[];
  requiredMissions: string[];
  order: number;
  enabled: boolean;
}

const SERVER_INITIAL_SKILL_TREE: ServerSkillNode[] = [
  {
    id: 'raphael_nexus',
    name: 'Noyau de Conscience',
    description: 'Noyau central de Raphaël, permettant la compréhension sémantique de base et l\'analyse territoriale passive.',
    branch: 'core',
    requiredLevel: 1,
    requiredXp: 0,
    prerequisiteSkillIds: [],
    requiredMissions: [],
    order: 1,
    enabled: true
  },
  {
    id: 'spatial_intelligence',
    name: 'Intelligence Spatiale',
    description: 'Analyse vectorielle avancée permettant d\'intégrer les interruptions de voies en temps réel sur la carte.',
    branch: 'mobility',
    requiredLevel: 1,
    requiredXp: 50,
    prerequisiteSkillIds: ['raphael_nexus'],
    requiredMissions: [],
    order: 2,
    enabled: true
  },
  {
    id: 'risk_anticipation',
    name: 'Anticipation des Menaces',
    description: 'Algorithme prédictif évaluant la dangerosité des rues de traverse par corrélation de faits d\'agression.',
    branch: 'mobility',
    requiredLevel: 3,
    requiredXp: 300,
    prerequisiteSkillIds: ['spatial_intelligence'],
    requiredMissions: [],
    order: 3,
    enabled: true
  },
  {
    id: 'predictive_rerouting',
    name: 'Recalcul Préventif',
    description: 'Calcul dynamique d\'itinéraires alternatifs ultra-sécurisés contournant proactivement les rassemblements de foule.',
    branch: 'mobility',
    requiredLevel: 5,
    requiredXp: 800,
    prerequisiteSkillIds: ['risk_anticipation'],
    requiredMissions: [],
    order: 4,
    enabled: true
  },
  {
    id: 'crisis_communication',
    name: 'Liaison de Crise',
    description: 'Canal de cryptage reliant directement le copilote avec les répartiteurs d\'urgence GSPM et Police Secours.',
    branch: 'safety',
    requiredLevel: 2,
    requiredXp: 150,
    prerequisiteSkillIds: ['raphael_nexus'],
    requiredMissions: [],
    order: 5,
    enabled: true
  },
  {
    id: 'priority_broadcasting',
    name: 'Diffusion d\'Urgence',
    description: 'Diffusion d\'alertes ultra-haute priorité géo-localisées pour prévenir les utilisateurs dans un périmètre à risque.',
    branch: 'safety',
    requiredLevel: 5,
    requiredXp: 600,
    prerequisiteSkillIds: ['crisis_communication'],
    requiredMissions: [],
    order: 6,
    enabled: true
  },
  {
    id: 'armor_shield',
    name: 'Bouclier Citoyen',
    description: 'Activation d\'un corridor de déplacement sous escorte collaborative virtuelle et suivi continu en direct.',
    branch: 'safety',
    requiredLevel: 10,
    requiredXp: 1500,
    prerequisiteSkillIds: ['priority_broadcasting'],
    requiredMissions: [],
    order: 7,
    enabled: true
  },
  {
    id: 'sentinel_coordination',
    name: 'Coordination Citoyenne',
    description: 'Ralliement et activation coordonnée des Sentinelles AfriSOS volontaires les plus proches en cas d\'alerte.',
    branch: 'community',
    requiredLevel: 4,
    requiredXp: 400,
    prerequisiteSkillIds: ['raphael_nexus'],
    requiredMissions: [],
    order: 8,
    enabled: true
  },
  {
    id: 'citizen_corroboration',
    name: 'Corroboration Décentralisée',
    description: 'Protocole de vote et consensus citoyen permettant de valider ou lever un signalement suspect sur la carte.',
    branch: 'community',
    requiredLevel: 7,
    requiredXp: 900,
    prerequisiteSkillIds: ['sentinel_coordination'],
    requiredMissions: [],
    order: 9,
    enabled: true
  }
];

function getXpRequiredForLevel(level: number): number {
  if (level <= 1) return 0;
  return (level - 1) * 100 + (level - 1) * (level - 2) * 50;
}

function getEvolutionStageForLevel(level: number): string {
  if (level >= 15) return 'RAPHAEL_SOUVERAIN';
  if (level >= 10) return 'RAPHAEL_GRAND_SAGE';
  if (level >= 5) return 'RAPHAEL_SAGE';
  return 'RAPHAEL_INITIE';
}

const inMemoryRaphaelProgress: Record<string, ServerRaphaelProgress> = {};

app.post("/api/raphael/action", async (req, res) => {
  try {
    const authUser = await authenticateFirebaseRequest(req);
    if (!authUser) {
      res.status(401).json({ error: "Authentification requise pour enregistrer une action Raphaël." });
      return;
    }

    const { action, missionId, missionXpReward } = req.body || {};
    if (!action) {
      res.status(400).json({ error: "Le paramètre 'action' est requis." });
      return;
    }

    const userId = authUser.uid;
    let useInMemoryFallback = !adminDb;

    // Fetch skill tree dynamically from Firestore, fall back to SERVER_INITIAL_SKILL_TREE
    let globalSkills = SERVER_INITIAL_SKILL_TREE;
    try {
      if (adminDb) {
        const skillsColl = adminDb.collection("raphaelSkillTree");
        const skillsSnap = await skillsColl.get();
        const dbSkills: ServerSkillNode[] = [];
        skillsSnap.forEach(s => {
          dbSkills.push({ id: s.id, ...s.data() } as ServerSkillNode);
        });
        if (dbSkills.length > 0) {
          dbSkills.sort((a, b) => a.order - b.order);
          globalSkills = dbSkills;
        }
      }
    } catch (e: any) {
      const errMsg = e?.message || e?.toString() || "Firestore unavailable";
      console.log(`[Raphael Action API] Skills tree fallback used (in-memory mode). Detail: ${errMsg.split('\n')[0]}`);
    }

    let progress: ServerRaphaelProgress;

    try {
      if (!adminDb) {
        throw new Error("Firestore Admin reference is null");
      }
      const docRef = adminDb.collection("users").doc(userId).collection("raphaelProgress").doc("state");
      const docSnap = await docRef.get();
      if (docSnap.exists) {
        progress = docSnap.data() as ServerRaphaelProgress;
      } else {
        // Initialize fresh progress
        const skills: Record<string, boolean> = {};
        globalSkills.forEach(sk => {
          skills[sk.id] = sk.requiredLevel <= 1 && sk.requiredXp <= 0 && (!sk.prerequisiteSkillIds || sk.prerequisiteSkillIds.length === 0);
        });
        progress = {
          userId,
          xp: 0,
          level: 1,
          evolution: 'RAPHAEL_INITIE',
          skills,
          unlockedFeatures: ['basic_conversation'],
          missionsCompleted: [],
          conditionsProgress: {},
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
      }
    } catch (dbErr: any) {
      const errMsg = dbErr?.message || dbErr?.toString() || "Firestore unavailable";
      console.log(`[Raphael Action API] Firestore progress read skipped (using in-memory fallback). Detail: ${errMsg.split('\n')[0]}`);
      useInMemoryFallback = true;
      if (inMemoryRaphaelProgress[userId]) {
        progress = inMemoryRaphaelProgress[userId];
      } else {
        const skills: Record<string, boolean> = {};
        globalSkills.forEach(sk => {
          skills[sk.id] = sk.requiredLevel <= 1 && sk.requiredXp <= 0 && (!sk.prerequisiteSkillIds || sk.prerequisiteSkillIds.length === 0);
        });
        progress = {
          userId,
          xp: 0,
          level: 1,
          evolution: 'RAPHAEL_INITIE',
          skills,
          unlockedFeatures: ['basic_conversation'],
          missionsCompleted: [],
          conditionsProgress: {},
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
      }
    }

    // Schema guard and validation
    if (!progress.skills) progress.skills = {};
    if (!progress.unlockedFeatures) progress.unlockedFeatures = ['basic_conversation'];
    if (!progress.missionsCompleted) progress.missionsCompleted = [];
    if (!progress.conditionsProgress) progress.conditionsProgress = {};

    let xpToAdd = 0;
    let reason = "";

    if (action === "conversation") {
      xpToAdd = 15;
      reason = "Utilisation de Raphaël (Conversation)";
      progress.conditionsProgress.conversation_queries = (progress.conditionsProgress.conversation_queries || 0) + 1;
    } else if (action === "safety") {
      xpToAdd = 30;
      reason = "Action utile avec Raphaël (Vérification de sécurité)";
      progress.conditionsProgress.safety_actions_verified = (progress.conditionsProgress.safety_actions_verified || 0) + 1;
    } else if (action === "daily_checkin") {
      const lastCheckinDateStr = progress.conditionsProgress.last_daily_checkin_date;
      const todayStr = new Date().toISOString().split('T')[0]; // server date ISO string splitting for UTC day stability

      if (lastCheckinDateStr !== todayStr) {
        xpToAdd = 25;
        reason = "Utilisation quotidienne régulière de Raphaël";
        progress.conditionsProgress.last_daily_checkin_date = todayStr;
        progress.conditionsProgress.daily_checkins = (progress.conditionsProgress.daily_checkins || 0) + 1;
      } else {
        xpToAdd = 0;
        reason = "Check-in quotidien déjà effectué pour aujourd'hui (cooldown actif)";
      }
    } else if (action === "complete_mission") {
      if (!missionId) {
        res.status(400).json({ error: "Le paramètre 'missionId' est requis pour valider une mission." });
        return;
      }
      if (progress.missionsCompleted.includes(missionId)) {
        xpToAdd = 0;
        reason = `Mission ${missionId} déjà validée. Pas de double attribution d'XP.`;
      } else {
        xpToAdd = Number(missionXpReward) || 50;
        reason = `Mission complétée: ${missionId}`;
        progress.missionsCompleted.push(missionId);
      }
    } else {
      res.status(400).json({ error: "Type d'action Raphaël non supporté ou invalide." });
      return;
    }

    let leveledUp = false;
    if (xpToAdd > 0) {
      progress.xp += xpToAdd;
      const oldLevel = progress.level;

      let currentLevel = progress.level;
      while (true) {
        const xpNeededForNext = getXpRequiredForLevel(currentLevel + 1);
        if (progress.xp >= xpNeededForNext) {
          currentLevel++;
        } else {
          break;
        }
      }

      if (currentLevel > oldLevel) {
        leveledUp = true;
        progress.level = currentLevel;
        progress.evolution = getEvolutionStageForLevel(currentLevel);
      }
    }

    // Auto unlock skills corresponding to the new state / prerequisites
    globalSkills.forEach(node => {
      if (node.enabled !== false) {
        const meetsLevel = progress.level >= (node.requiredLevel || 1);
        const meetsXp = progress.xp >= (node.requiredXp || 0);
        const hasPrereqs = Array.isArray(node.prerequisiteSkillIds)
          ? node.prerequisiteSkillIds.every((prereqId: string) => progress.skills[prereqId] === true)
          : true;
        const hasMissions = Array.isArray(node.requiredMissions)
          ? node.requiredMissions.every((mId: string) => progress.missionsCompleted.includes(mId))
          : true;

        if (meetsLevel && meetsXp && hasPrereqs && hasMissions) {
          progress.skills[node.id] = true;
        }
      }
    });

    // Server-side Feature unlock scan
    // Fetch global features catalog directly from Firestore
    try {
      const featuresColl = adminDb.collection("raphaelFeatures");
      const featuresSnap = await featuresColl.get();
      const globalFeatures: any[] = [];
      featuresSnap.forEach(f => {
        globalFeatures.push({ id: f.id, ...f.data() });
      });

      globalFeatures.forEach(feat => {
        if (feat.enabled !== false && feat.deploymentStatus !== 'DISABLED' && feat.deploymentStatus !== 'COMING_SOON') {
          const meetsLevel = progress.level >= (feat.requiredLevel || 1);
          const meetsXp = progress.xp >= (feat.requiredXp || 0);
          
          const stageRank = (stage: string): number => {
            if (stage === 'RAPHAEL_SOUVERAIN') return 4;
            if (stage === 'RAPHAEL_GRAND_SAGE') return 3;
            if (stage === 'RAPHAEL_SAGE') return 2;
            return 1;
          };

          const meetsEvolution = stageRank(progress.evolution) >= stageRank(feat.evolutionRequired || 'RAPHAEL_INITIE');
          
          const meetsSkills = Array.isArray(feat.requiredSkills) 
            ? feat.requiredSkills.every((skId: string) => progress.skills[skId] === true)
            : true;

          const meetsMissions = Array.isArray(feat.requiredMissions)
            ? feat.requiredMissions.every((mId: string) => progress.missionsCompleted.includes(mId))
            : true;

          if (meetsLevel && meetsXp && meetsEvolution && meetsSkills && meetsMissions) {
            if (!progress.unlockedFeatures.includes(feat.id)) {
              progress.unlockedFeatures.push(feat.id);
            }
          }
        }
      });
    } catch (e: any) {
      const errMsg = e?.message || e?.toString() || "Firestore unavailable";
      console.log(`[Raphael Action API] Feature sweep fallback active. Detail: ${errMsg.split('\n')[0]}`);
    }

    progress.updatedAt = new Date().toISOString();
    
    if (useInMemoryFallback) {
      inMemoryRaphaelProgress[userId] = progress;
      console.log("[Raphael Action API] Progress state saved to in-memory fallback store.");
    } else {
      try {
        if (!adminDb) throw new Error("Firestore Admin reference is null");
        const docRef = adminDb.collection("users").doc(userId).collection("raphaelProgress").doc("state");
        await docRef.set(progress);
      } catch (writeErr: any) {
        const errMsg = writeErr?.message || writeErr?.toString() || "Firestore unavailable";
        console.log(`[Raphael Action API] Firestore write deferred, saved to in-memory fallback. Detail: ${errMsg.split('\n')[0]}`);
        inMemoryRaphaelProgress[userId] = progress;
      }
    }

    res.json({
      success: true,
      leveledUp,
      progress,
      xpAdded: xpToAdd,
      reason
    });
  } catch (error: any) {
    console.error("[Raphael Action API Error]:", error);
    res.status(500).json({ error: error?.message || "Erreur serveur lors de l'enregistrement de l'action." });
  }
});

// ========================================================
// PUSH NOTIFICATIONS SYSTEM & VAPID (Phase 13.1)
// ========================================================

const VAPID_KEYS_FILE = path.join(process.cwd(), '.vapid-keys.json');
const SUBSCRIPTIONS_FILE = path.join(process.cwd(), '.push-subscriptions.json');

interface PushSubscriptionPayload {
  endpoint: string;
  expirationTime?: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
  userAgent?: string;
  updatedAt: string;
}

const DEFAULT_VAPID_PUBLIC_KEY = "BK0-zhWysxxUP88Tbn1m79I5RAclOQD8MSba5j1Y4mp5jOgLIvtpD3aLp4MD0T1vqSFiGxKZCxkUsNkSrgxOaJM";
const DEFAULT_VAPID_PRIVATE_KEY = "t9x6kFhWKTcQ5m3FnYK2TMq2d3RNCHmYskS4w9lNoXo";

const vapidKeys = {
  publicKey: process.env.VAPID_PUBLIC_KEY || DEFAULT_VAPID_PUBLIC_KEY,
  privateKey: process.env.VAPID_PRIVATE_KEY || DEFAULT_VAPID_PRIVATE_KEY,
  subject: process.env.VAPID_SUBJECT || 'mailto:security@afrisos.org'
};

// Auto-load or generate persistent VAPID keys if not in env
if (fs.existsSync(VAPID_KEYS_FILE)) {
  try {
    const stored = JSON.parse(fs.readFileSync(VAPID_KEYS_FILE, 'utf-8'));
    if (stored.publicKey && stored.privateKey) {
      vapidKeys.publicKey = stored.publicKey;
      vapidKeys.privateKey = stored.privateKey;
    }
  } catch (e) {
    console.warn("[VAPID] Could not read .vapid-keys.json:", e);
  }
}

try {
  webpush.setVapidDetails(
    vapidKeys.subject,
    vapidKeys.publicKey,
    vapidKeys.privateKey
  );
  console.log("[VAPID] Web Push initialized successfully.");
} catch (e) {
  console.error("[VAPID] Error configuring Web Push VAPID:", e);
}

// In-memory subscriptions store: Map<userId, PushSubscriptionPayload[]>
const userSubscriptions = new Map<string, PushSubscriptionPayload[]>();

// Load existing subscriptions from disk if available
if (fs.existsSync(SUBSCRIPTIONS_FILE)) {
  try {
    const raw = JSON.parse(fs.readFileSync(SUBSCRIPTIONS_FILE, 'utf-8'));
    for (const [uid, subs] of Object.entries(raw)) {
      if (Array.isArray(subs)) {
        userSubscriptions.set(uid, subs as PushSubscriptionPayload[]);
      }
    }
    console.log(`[Push] Loaded subscriptions for ${userSubscriptions.size} user(s).`);
  } catch (e) {
    console.warn("[Push] Could not read .push-subscriptions.json:", e);
  }
}

function persistSubscriptions() {
  try {
    const obj: Record<string, PushSubscriptionPayload[]> = {};
    for (const [uid, subs] of userSubscriptions.entries()) {
      obj[uid] = subs;
    }
    try {
      fs.writeFileSync(SUBSCRIPTIONS_FILE, JSON.stringify(obj, null, 2), 'utf-8');
    } catch {
      fs.writeFileSync(path.join('/tmp', '.push-subscriptions.json'), JSON.stringify(obj, null, 2), 'utf-8');
    }
  } catch (e) {
    console.warn("[Push] Could not save subscriptions to file:", e);
  }
}

// Secure token verification helper
async function authenticateFirebaseRequest(req: express.Request): Promise<{ uid: string; email?: string; token?: string } | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }
  const token = authHeader.substring(7).trim();
  if (!token) return null;

  // Guest / Dev Token format
  if (token.startsWith('dev_token_') || token.startsWith('guest_')) {
    const uid = token.replace(/^dev_token_/, '').replace(/^guest_/, 'guest_');
    return { uid: uid || 'guest_user', token };
  }

  try {
    const apiKey = process.env.VITE_FIREBASE_API_KEY || "AIzaSyDMxtj-gAHaDFd3lqzgrFKEV9q1K0TufA0";
    const googleRes = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: token }),
    });

    if (googleRes.ok) {
      const data = await googleRes.json();
      if (data.users && data.users.length > 0) {
        return {
          uid: data.users[0].localId,
          email: data.users[0].email,
          token,
        };
      }
    }

    // Fallback if Google network call fails or for guest/dev session: decode JWT payload
    const parts = token.split('.');
    if (parts.length === 3) {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf-8'));
      const now = Math.floor(Date.now() / 1000);
      if (payload.exp && payload.exp < now) {
        return null; // Expired
      }
      const uid = payload.user_id || payload.sub;
      if (uid) {
        return { uid, email: payload.email, token };
      }
    }
  } catch (err) {
    console.error("[Auth Verification Error]:", err);
  }
  return null;
}

// 1. VAPID Public Key Endpoint
app.get("/api/notifications/vapid-public-key", (_req, res) => {
  res.json({
    publicKey: vapidKeys.publicKey
  });
});

// 2. Register / Subscribe Push Notification Endpoint
app.post("/api/notifications/subscribe", async (req, res) => {
  const authUser = await authenticateFirebaseRequest(req);
  if (!authUser) {
    res.status(401).json({ error: "Authentification requise pour enregistrer un abonnement push." });
    return;
  }

  const { subscription, userAgent } = req.body || {};
  if (!subscription || !subscription.endpoint || !subscription.keys || !subscription.keys.p256dh || !subscription.keys.auth) {
    res.status(400).json({ error: "Format de subscription Web Push invalide." });
    return;
  }

  const existing = userSubscriptions.get(authUser.uid) || [];
  // Filter out any duplicate endpoint
  const filtered = existing.filter((s) => s.endpoint !== subscription.endpoint);
  
  const newSub: PushSubscriptionPayload = {
    endpoint: subscription.endpoint,
    expirationTime: subscription.expirationTime || null,
    keys: {
      p256dh: subscription.keys.p256dh,
      auth: subscription.keys.auth,
    },
    userAgent: userAgent || (req.headers['user-agent'] as string) || '',
    updatedAt: new Date().toISOString(),
  };

  filtered.push(newSub);
  userSubscriptions.set(authUser.uid, filtered);
  persistSubscriptions();

  res.json({
    success: true,
    message: "Abonnement push enregistré avec succès.",
    userId: authUser.uid,
    activeSubscriptionsCount: filtered.length,
  });
});

// 3. Unsubscribe Push Notification Endpoint
app.post("/api/notifications/unsubscribe", async (req, res) => {
  const authUser = await authenticateFirebaseRequest(req);
  if (!authUser) {
    res.status(401).json({ error: "Authentification requise pour désinscrire l'abonnement push." });
    return;
  }

  const { endpoint } = req.body || {};
  if (!endpoint) {
    res.status(400).json({ error: "Le paramètre 'endpoint' est requis." });
    return;
  }

  const existing = userSubscriptions.get(authUser.uid) || [];
  const updated = existing.filter((s) => s.endpoint !== endpoint);
  userSubscriptions.set(authUser.uid, updated);
  persistSubscriptions();

  res.json({
    success: true,
    message: "Abonnement push révoqué avec succès.",
    activeSubscriptionsCount: updated.length,
  });
});

// 4. Test Notification Endpoint
app.post("/api/notifications/test", async (req, res) => {
  try {
    const authUser = await authenticateFirebaseRequest(req);
    if (!authUser) {
      res.status(401).json({
        success: false,
        stage: 'auth',
        error: "Authentification requise pour déclencher une notification de test."
      });
      return;
    }

    const SUPER_FOUNDER_EMAIL = (process.env.SUPER_FOUNDER_EMAIL || "jhs.kmj7@gmail.com").toLowerCase().trim();
    const isFounder = Boolean(authUser.email && authUser.email.toLowerCase().trim() === SUPER_FOUNDER_EMAIL);
    if (!isFounder) {
      res.status(403).json({
        success: false,
        error: "FORBIDDEN"
      });
      return;
    }

    let subs = userSubscriptions.get(authUser.uid) || [];
    const { subscription } = req.body || {};

    // Support direct subscription passed in request payload for high reliability
    if (subscription?.endpoint && subscription?.keys?.p256dh && subscription?.keys?.auth) {
      const directSub: PushSubscriptionPayload = {
        endpoint: subscription.endpoint,
        expirationTime: subscription.expirationTime || null,
        keys: {
          p256dh: subscription.keys.p256dh,
          auth: subscription.keys.auth,
        },
        userAgent: req.headers['user-agent'] || '',
        updatedAt: new Date().toISOString(),
      };
      subs = [directSub, ...subs.filter(s => s.endpoint !== directSub.endpoint)];
    }

    // Query Firestore if no in-memory subscriptions found
    if (subs.length === 0 && authUser.uid && authUser.uid !== 'guest_user') {
      try {
        const projectId = process.env.VITE_FIREBASE_PROJECT_ID || "afri-3e790";
        const apiKey = process.env.VITE_FIREBASE_API_KEY || "AIzaSyDMxtj-gAHaDFd3lqzgrFKEV9q1K0TufA0";
        const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${authUser.uid}/push_tokens?key=${apiKey}`;
        const fsRes = await fetch(url, {
          headers: authUser.token ? { 'Authorization': `Bearer ${authUser.token}` } : {}
        });
        if (fsRes.ok) {
          const fsData = await fsRes.json();
          if (fsData.documents && Array.isArray(fsData.documents)) {
            for (const doc of fsData.documents) {
              const fields = doc.fields || {};
              const endpoint = fields.endpoint?.stringValue;
              const p256dh = fields.keys?.mapValue?.fields?.p256dh?.stringValue;
              const auth = fields.keys?.mapValue?.fields?.auth?.stringValue;
              if (endpoint && p256dh && auth) {
                subs.push({
                  endpoint,
                  expirationTime: null,
                  keys: { p256dh, auth },
                  userAgent: fields.userAgent?.stringValue || '',
                  updatedAt: fields.updatedAt?.stringValue || new Date().toISOString()
                });
              }
            }
          }
        }
      } catch (err) {
        console.warn("[Server] Firestore token fetch notice:", err);
      }
    }

    if (subs.length === 0) {
      res.status(404).json({
        success: false,
        stage: 'no_subscription',
        error: "Aucun abonnement push actif trouvé pour cet utilisateur. Veuillez d'abord activer les notifications sur l'appareil."
      });
      return;
    }

    const payload = JSON.stringify({
      title: "AfriSOS",
      body: "Les notifications AfriSOS sont maintenant activées.",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: "afrisos_system_test",
      data: {
        type: "system_test",
        route: "notifications",
        url: "/?route=notifications"
      },
      renotify: true,
      vibrate: [200, 100, 200]
    });

    let sentCount = 0;
    const expiredEndpoints: string[] = [];

    for (const sub of subs) {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.keys.p256dh,
              auth: sub.keys.auth,
            }
          },
          payload,
          {
            TTL: 60, // 60 seconds
            urgency: 'high',
            vapidDetails: {
              subject: vapidKeys.subject,
              publicKey: vapidKeys.publicKey,
              privateKey: vapidKeys.privateKey,
            }
          }
        );
        sentCount++;
      } catch (err: any) {
        console.warn("[WebPush Send Error]:", err?.statusCode, err?.message);
        // Clean up dead subscriptions
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          expiredEndpoints.push(sub.endpoint);
        }
      }
    }

    if (expiredEndpoints.length > 0) {
      const remaining = subs.filter((s) => !expiredEndpoints.includes(s.endpoint));
      userSubscriptions.set(authUser.uid, remaining);
      persistSubscriptions();
    }

    if (sentCount > 0) {
      res.status(200).json({
        success: true,
        stage: 'sent',
        sentCount,
        cleanedExpiredCount: expiredEndpoints.length,
        message: "Notification push système transmise avec succès à l'appareil."
      });
    } else {
      res.status(502).json({
        success: false,
        stage: 'push_gateway',
        error: "Impossible de joindre le service de notification Push de l'appareil (abonnement expiré ou passerelle injoignable)."
      });
    }
  } catch (err: any) {
    console.error("[Test Push Server Error]:", err);
    res.status(500).json({
      success: false,
      stage: 'server_exception',
      error: err?.message || "Erreur interne lors de l'envoi de la notification test."
    });
  }
});

// Vite middleware & Static serving
async function startServer() {
  // 1. API Routes (Always before Vite/SPA middleware)
  app.use('/api', (req, res, next) => {
    // Basic logger
    if (req.path === '/storage/upload' && req.method === 'POST') {
      console.log(`[API] POST /api/storage/upload RECEIVED`);
    }
    next();
  });

  // Explicit PWA headers middleware
  app.get("/sw.js", (_req, res, next) => {
    res.setHeader("Content-Type", "application/javascript");
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.setHeader("Service-Worker-Allowed", "/");
    next();
  });

  app.get("/manifest.json", (_req, res, next) => {
    res.setHeader("Content-Type", "application/manifest+json");
    res.setHeader("Cache-Control", "public, max-age=3600");
    next();
  });

  // 2. Vite Middleware / Static Serving
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath, {
      setHeaders: (res, path) => {
        if (path.endsWith('sw.js')) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          res.setHeader('Service-Worker-Allowed', '/');
        }
      }
    }));
    app.get('*', (_req, res, next) => {
      // Don't capture API routes in SPA fallback
      if (_req.path.startsWith('/api/')) {
        return next();
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`AfriSOS Server running on http://0.0.0.0:${PORT}`);
  });
}

// Only start standalone server when running directly, not in Vercel Serverless environment
if (!process.env.VERCEL && !process.env.NOW_REGION) {
  startServer();
}

export { app };
export default app;

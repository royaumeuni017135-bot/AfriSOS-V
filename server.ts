import express from "express";
import path from "path";
import crypto from "crypto";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const app = express();
const PORT = 3000;

app.use(express.json({ limit: "10mb" }));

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

// Cloudflare R2 Presigned URL Generation Endpoint
app.post("/api/storage/presigned-url", async (req, res) => {
  try {
    const { fileName, contentType, folder } = req.body || {};

    if (!fileName || typeof fileName !== "string" || !fileName.trim()) {
      res.status(400).json({ error: "Le paramètre 'fileName' est requis." });
      return;
    }

    if (!contentType || typeof contentType !== "string" || !ALLOWED_R2_MIME_TYPES.has(contentType.toLowerCase())) {
      res.status(400).json({ 
        error: "Type MIME invalide ou non supporté. Types autorisés : images (jpeg, png, webp, gif, heic) et vidéos (mp4, webm, quicktime, 3gpp)." 
      });
      return;
    }

    if (!folder || typeof folder !== "string" || !ALLOWED_R2_FOLDERS.has(folder)) {
      res.status(400).json({ 
        error: "Dossier cible invalide. Dossiers autorisés : reports/images, reports/videos, publications/images, publications/videos." 
      });
      return;
    }

    const s3 = getR2Client();
    if (!s3) {
      res.status(503).json({
        error: "Service de stockage Cloudflare R2 non configuré sur le serveur (variables d'environnement manquantes)."
      });
      return;
    }

    // Sanitize file name to prevent path traversal and special character injection
    const sanitizedFileName = path.basename(fileName).replace(/[^a-zA-Z0-9._-]/g, "_");
    const uniqueId = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const objectKey = `${folder}/${Date.now()}-${uniqueId}-${sanitizedFileName}`;

    const bucketName = process.env.CLOUDFLARE_R2_BUCKET_NAME || "afrisos-media";

    const command = new PutObjectCommand({
      Bucket: bucketName,
      Key: objectKey,
      ContentType: contentType,
    });

    const expiresIn = 600; // 10 minutes (600 seconds)
    const uploadUrl = await getSignedUrl(s3, command, { expiresIn });

    res.json({
      success: true,
      uploadUrl,
      objectKey,
      expiresIn,
    });
  } catch (error: any) {
    console.error("[R2 Presigned URL Error]:", error);
    res.status(500).json({
      error: error?.message || "Erreur lors de la génération de l'URL pré-signée."
    });
  }
});

// Cloudflare R2 Media Streaming Proxy for Private Buckets
app.get("/api/storage/media", async (req, res) => {
  try {
    const objectKey = req.query.key as string;
    if (!objectKey || typeof objectKey !== "string") {
      res.status(400).send("Clé d'objet requise");
      return;
    }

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
app.post("/api/copilot/query", async (req, res) => {
  try {
    const { prompt, conversationHistory, territorialContext, userLocation, selectedCity } = req.body;

    if (!prompt || typeof prompt !== 'string') {
      res.status(400).json({ error: "Le paramètre 'prompt' est requis." });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      // Return flag so client deterministic engine handles it seamlessly
      res.status(200).json({
        success: false,
        useLocalEngine: true,
        reason: "GEMINI_API_KEY non configurée. Bascule automatique sur le moteur souverain local AfriSOS."
      });
      return;
    }

    // Build grounded territorial security prompt
    const systemInstruction = `Tu es AfriSOS Copilot 2.0, l'Assistant Souverain d'Intelligence Territoriale et de Sécurité Citoyenne pour l'Afrique (focus principal : ${selectedCity?.name || 'Abidjan, Côte d\'Ivoire'}).

RÈGLES ABSOLUES ET STRICTES DE FIABILITÉ (ZERO HALLUCINATION) :
1. Tu ne dois JAMAIS inventer d'incidents, d'accidents, de victimes, de barricades, d'horaires, de météo, de routes coupées, de statistiques ou d'effectifs de secours qui ne figurent PAS explicitement dans les données fournies.
2. Si l'utilisateur pose une question sur un lieu ou un événement pour lequel aucune donnée réelle n'est fournie dans le contexte, dis CLAIREMENT et SANS HÉSITER :
"Je ne dispose pas actuellement d'une donnée vérifiable sur la situation exacte de cette zone." (Ne dis jamais faussement "Il n'y a aucun danger" en cas d'absence de données).
3. DISTINCTION DES SOURCES : Précise toujours la nature de l'information :
   - [Donnée Réelle AfriSOS] : Incidents confirmés et validés par le système.
   - [Signalement Communautaire] : Signalements récents avec mention du niveau de corroboration.
   - [Analyse Système] : Calculs d'indices de risque et d'itinéraires.
   - [Information Générale] : Conseils de prudence ou consignes de sécurité civique.
4. FIABILITÉ ET CONFIANCE : Indique le niveau de confiance réel ("Confiance élevée", "Confiance modérée", "Donnée non vérifiée" ou "Donnée insuffisante").
5. EN CAS D'URGENCE IMMÉDIATE (Agression, Accident grave, Incendie, Inondation mortelle) :
   - Priorise la mise en sécurité vitale.
   - Rappelle les numéros d'urgence officiels en Côte d'Ivoire (Police Secours : 170 / 110, SAMU : 185, Sapeurs-Pompiers Militaires GSPM : 180).
   - Ne prétends JAMAIS avoir contacté les secours ou envoyé une équipe si cela n'a pas été déclenché.
6. TON ET FORME : Français soigné, direct, clair, professionnel, concis pour les questions simples, structuré avec listes à puces pour les synthèses. Adopte un ton calme et rassurant.`;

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
      }
    });

    const responseText = response.text || "Je n'ai pas pu formuler une analyse complète. Veuillez reformuler ou consulter la carte en direct.";

    res.json({
      success: true,
      text: responseText,
      sourceType: territorialContext?.activeIncidents?.length > 0 ? 'REAL_DATA' : 'SYSTEM_ANALYSIS',
      confidenceLevel: territorialContext?.activeIncidents?.length > 0 ? 'HIGH' : 'MODERATE'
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

// Vite middleware & Static serving
async function startServer() {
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
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`AfriSOS Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();

import express from "express";
import path from "path";
import crypto from "crypto";
import fs from "fs";
import webpush from "web-push";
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
    const systemInstruction = `Tu es Raphaël (anciennement AfriSOS Copilot), l'Assistant Souverain d'Intelligence Territoriale et de Sécurité Citoyenne pour l'Afrique (focus principal : ${selectedCity?.name || 'Abidjan, Côte d\'Ivoire'}).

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

// Only start standalone server when running directly, not in Vercel Serverless environment
if (!process.env.VERCEL && !process.env.NOW_REGION) {
  startServer();
}

export { app };
export default app;

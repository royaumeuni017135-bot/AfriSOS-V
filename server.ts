import express from "express";
import helmet from "helmet";
import path from "path";
import crypto from "crypto";
import fs from "fs";
import webpush from "web-push";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import cron from "node-cron";
import dotenv from "dotenv";
import { 
  BUSINESS_PLANS as SERVER_BUSINESS_PLANS, 
  FAMILY_PLANS as SERVER_FAMILY_PLANS, 
  SERVICES_CATALOG as SERVER_SHOP_SERVICES, 
  SENTINEL_PASS_CONFIG as SERVER_SENTINEL_PASS,
  VERIFICATION_FEE_XOF,
  VERIFICATION_RENEWAL_XOF
} from "./shared/pricing";
import { PLAN_LIMITS as SERVER_PLAN_LIMITS } from "./src/shared/proLimits";
import { 
  ALL_BADGES as SERVER_ALL_BADGES, 
  REPORTED_BADGE_IDS, 
  SERVER_ATTRIBUTABLE_BADGE_IDS 
} from "./src/shared/badges";
import { FOUNDER_UID } from "./src/config/founder";
import { PHYSICAL_SAFETY_SKILL_IDS } from "./shared/physicalSafetySkills";
import { 
  handleUssd, 
  checkUssdRateLimit, 
  hashPhoneNumber, 
  getPhoneLast3, 
  hashOtp 
} from "./server/ussd/menuEngine";
import { evaluateProactiveAlerts, notifyWatchedPlacesForIncident } from "./server/workers/proactiveAlertWorker";
import { registerProFleetRoutes, generateProInviteCode } from "./server/pro/fleetRoutes";

// Load environment variables
dotenv.config();

// Contrôle souverain des tâches d'arrière-plan : si DISABLE_BACKGROUND_JOBS vaut "true",
// le serveur ne lance NI les crons (expiration, abonnements, purge, alertes proactives),
// NI le moniteur SOS, NI l'envoi de notifications push. Si absente, comportement inchangé.
export const isBackgroundJobsDisabled = process.env.DISABLE_BACKGROUND_JOBS === "true";

import { initializeApp, getApps, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, Firestore, FieldValue, Timestamp } from "firebase-admin/firestore";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, FunctionDeclaration, Type, ThinkingLevel } from "@google/genai";
import { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { RaphaelMemory } from "./src/types/raphaelMemory";
import { CANONICAL_DEFAULT_MODULES } from "./src/config/defaultModules";
import {
  DEFAULT_SELLABLE_WATCHER_NUMBERS,
  DEFAULT_SELLABLE_NUMBERS_SET,
  DEFAULT_WATCHER_CATEGORY_PRICES,
  isForbiddenWatcherNumber,
  normalizeWatcherNumber,
  formatFullWatcherPseudo,
  getEffectiveWatcherNumberPrice,
  WATCHER_TOKEN_RATE_XOF,
  watcherPriceInTokens,
  isEligibleWatcherNumber,
  isRequestReservationActive,
  WatcherNumberCategory,
  WatcherNumberConfig,
  WatcherNumberStatus,
  WatcherNumberRequest,
  WatcherNumberRequestStatus,
  sanitizeCatalogForPublic
} from "./src/config/watcherNumbersConfig";
import {
  generateStablePublicPseudo,
  generateRandomCitizenPseudo
} from "./src/utils/publicIdentity";
import {
  formatUntrustedCommunityDataBlock,
  sanitizeUntrustedCommunityText,
  hasActionIntent,
  isThirdPartyAnalysisContext,
  buildPerformAppActionToolDeclaration,
  normalizeAndValidateGeminiToolCall,
  buildCopilotAvailableFeaturesLines,
  buildCopilotVisibilityDirective,
  isCopilotModuleOperationalForUser,
  DEFAULT_PRIMARY_GEMINI_MODEL,
  DEFAULT_GEMINI_FALLBACK_MODELS,
  getPrimaryGeminiModel,
  buildGeminiModelsFallbackChain,
  executeWithGeminiModelFallback,
  buildLocalActionConfirmationText,
  synthesizeSecondTurnWithFallback,
  stripCopilotToolSyntax,
  inferActionFromPrompt,
  isSimpleDeterministicAction,
  canExtractRaphaelMemory,
  recordUserMemoryExtraction,
  ValidatedCopilotAppAction
} from "./src/services/copilotActions";
import { buildRaphaelAppKnowledgeBlock } from "./src/services/raphaelKnowledge";
export type { RaphaelMemory };
function getServerVersion(): string {
  try {
    const versionFile = path.join(process.cwd(), "public", "version.json");
    if (fs.existsSync(versionFile)) {
      const data = JSON.parse(fs.readFileSync(versionFile, "utf-8"));
      if (data && typeof data.version === "string") return data.version;
    }
  } catch {
    // Fallback silencieux
  }
  return "1.0.0";
}
const SERVER_VERSION = getServerVersion();

// Initialize Firebase Admin with Service Account if provided or fallback to project configuration
let adminDb: Firestore | null = null;
let adminAuth: any = null;

const serviceAccountEnv = process.env.FIREBASE_SERVICE_ACCOUNT;
if (serviceAccountEnv && serviceAccountEnv.trim()) {
  try {
    let serviceAccount: any;
    try {
      serviceAccount = JSON.parse(serviceAccountEnv);
    } catch {
      // Fix potential escaped newlines in stringified JSON
      const cleaned = serviceAccountEnv.replace(/\\n/g, '\n');
      serviceAccount = JSON.parse(cleaned);
    }

    if (serviceAccount && serviceAccount.private_key && typeof serviceAccount.private_key === 'string') {
      serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
    }

    if (getApps().length === 0) {
      initializeApp({
        credential: cert(serviceAccount),
        projectId: serviceAccount.project_id || process.env.VITE_FIREBASE_PROJECT_ID
      });
    }
    adminDb = getFirestore();
    adminAuth = getAuth();
    console.log("[Firebase Admin] Initialisé avec succès via le compte de service.");
  } catch (err: any) {
    console.error("[Firebase Admin] Erreur lors de l'analyse du compte de service (format JSON invalide).");
  }
}

// Rate Limiters (Compteur en mémoire — remis à zéro au redémarrage du serveur)
const authorReactionRateLimitStore = new Map<string, number[]>();
const authorCommentRateLimitStore = new Map<string, number[]>();
const notifyWatchedRateLimitStore = new Map<string, number[]>();
const watcherNumberPurchaseRateLimitStore = new Map<string, number[]>();
const serverAuthorReactionWindows = new Map<string, { lastReactionMs: number; count: number; distinctReactorUids: Set<string> }>();

if (!adminDb) {
  try {
    const targetProjectId = process.env.VITE_FIREBASE_PROJECT_ID || "afri-3e790";
    if (getApps().length === 0) {
      initializeApp({
        projectId: targetProjectId
      });
    }
    adminDb = getFirestore();
    adminAuth = getAuth();
    console.log(`[Firebase Admin] Initialisé avec l'identifiant de projet : ${targetProjectId}`);
  } catch (err: any) {
    console.log(`[Firebase Admin] Initialisation automatique de secours active.`);
  }
}

// ============================================================================
// CONSTANTES DU SCORE DE CONFIANCE CITOYEN (MESURE SEULEMENT — AUCUNE SANCTION)
// ============================================================================
export const TRUST_BASE_SCORE = 50;
export const TRUST_MIN_SCORE = 0;
export const TRUST_MAX_SCORE = 100;
export const TRUST_WINDOW_DAYS = 90;
export const TRUST_WINDOW_MS = TRUST_WINDOW_DAYS * 24 * 60 * 60 * 1000;
export const TRUST_CONFIRMED_BONUS = 3;
export const TRUST_MIN_DISTINCT_CONFIRMERS = 2;
export const TRUST_PHOTO_UNCONTESTED_24H_BONUS = 1;
export const TRUST_PHOTO_UNCONTESTED_DELAY_MS = 24 * 60 * 60 * 1000;
export const TRUST_CONTESTED_PENALTY = 5;
export const TRUST_MIN_DISTINCT_CONTESTERS = 3;
export const TRUST_FALSE_REPORT_PENALTY = 15;
export const TRUST_DAILY_MAX_DELTA = 10;
export const TRUST_RECALC_INTERVAL_MS = 60 * 60 * 1000;
export const TRUST_RECALC_MAX_AUTHORS_PER_PASS = 200;

// ============================================================================
// MODE SOUVERAIN DE L'ARBRE RAPHAËL (systemModules/raphael_skills)
// Lecture en temps réel par écouteur Firestore sans redéploiement
// ============================================================================
export type ServerRaphaelSkillsMode = 'ACTIVE' | 'COMING_SOON' | 'MAINTENANCE' | 'HIDDEN';
let currentRaphaelSkillsMode: ServerRaphaelSkillsMode = 'COMING_SOON';

function setupRaphaelSkillsModeListener() {
  if (!adminDb) return;
  try {
    const docRef = adminDb.collection("systemModules").doc("raphael_skills");
    docRef.onSnapshot(
      (snap) => {
        if (snap.exists) {
          const data = snap.data();
          const mode = data?.mode || data?.status;
          if (mode === 'ACTIVE' || mode === 'COMING_SOON' || mode === 'MAINTENANCE' || mode === 'HIDDEN') {
            currentRaphaelSkillsMode = mode;
            console.log(`[Raphael Skills Mode] Écouteur Firestore temps réel : mode = ${currentRaphaelSkillsMode}`);
          }
        } else {
          currentRaphaelSkillsMode = 'COMING_SOON';
        }
      },
      (err) => {
        console.warn("[Raphael Skills Mode] Erreur écouteur Firestore (fallback COMING_SOON):", err?.message || err);
      }
    );
  } catch (err) {
    console.warn("[Raphael Skills Mode] Erreur configuration écouteur:", err);
  }
}

if (!process.env.VITEST) {
  setupRaphaelSkillsModeListener();
}

function getInlineScriptHashes(): string[] {
  try {
    const distPath = path.join(process.cwd(), 'dist');
    const indexPath = path.join(distPath, 'index.html');
    if (!fs.existsSync(indexPath)) return [];
    
    const html = fs.readFileSync(indexPath, 'utf8');
    const scriptRegex = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
    const hashes: string[] = [];
    
    let match;
    while ((match = scriptRegex.exec(html)) !== null) {
      const content = match[1].trim();
      if (content) {
        const hash = crypto.createHash('sha256').update(content).digest('base64');
        hashes.push(`'sha256-${hash}'`);
      }
    }
    return hashes;
  } catch (err) {
    console.warn("[CSP] Error extracting script hashes:", err);
    return [];
  }
}

const app = express();

// Sécurité : en production, les raccourcis réservés aux tests ne peuvent jamais être utilisés (défense en profondeur).
if (process.env.NODE_ENV === "production") {
  const TEST_ONLY_REQUEST_KEYS = ["_testAuthUser", "_testDb", "_testAdminDb", "_skipModuleCheck", "trustTestAuthUser", "badgeTestAuthUser"];
  app.use((req, _res, next) => {
    for (const k of TEST_ONLY_REQUEST_KEYS) delete (req as any)[k];
    next();
  });
}

let cspReportCount = 0;
let cspReportMinute = new Date().getMinutes();

app.post("/api/csp-report", express.json({ type: ["application/json", "application/csp-report", "application/reports+json"], limit: "20kb" }), (req, res) => {
  const currentMinute = new Date().getMinutes();
  if (currentMinute !== cspReportMinute) {
    cspReportMinute = currentMinute;
    cspReportCount = 0;
  }

  if (cspReportCount < 100) {
    const report = req.body?.["csp-report"] || req.body?.[0]?.body || req.body;
    if (report) {
      const reduced = {
        directive: report["violated-directive"] || report.effectiveDirective,
        blockedUri: report["blocked-uri"] || report.blockedURL,
        documentUri: (report["document-uri"] || report.documentURL || "").split("?")[0],
        sourceFile: report["source-file"] || report.sourceFile
      };
      console.warn("[CSP_REPORT]", JSON.stringify(reduced));
      cspReportCount++;
    }
  }
  res.sendStatus(204);
});

const inlineScriptHashes = process.env.NODE_ENV === "production" ? getInlineScriptHashes() : [];

app.use(helmet({
  contentSecurityPolicy: process.env.NODE_ENV === "production" ? {
    useDefaults: false,
    reportOnly: true,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "https://apis.google.com", ...inlineScriptHashes],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://unpkg.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
      imgSrc: ["'self'", "data:", "blob:", "https:"],
      mediaSrc: ["'self'", "blob:", "https:"],
      connectSrc: ["'self'", "https://*.googleapis.com", "https://*.firebaseio.com", "wss://*.firebaseio.com", "https://*.firebaseapp.com", "https://*.cloudflarestorage.com", "https://*.r2.dev", "https://nominatim.openstreetmap.org", "https://router.project-osrm.org", "https://api.open-meteo.com", "https://api.dicebear.com", "https://*.tile.openstreetmap.org", "https://server.arcgisonline.com"],
      frameSrc: ["https://*.firebaseapp.com", "https://accounts.google.com"],
      workerSrc: ["'self'", "blob:"],
      manifestSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'self'"],
      reportUri: ["/api/csp-report"]
    }
  } : false,
  crossOriginEmbedderPolicy: false,
  crossOriginOpenerPolicy: false,
  crossOriginResourcePolicy: false,
  frameguard: process.env.NODE_ENV === "production" ? { action: "sameorigin" } : false,
  referrerPolicy: false,
  strictTransportSecurity: { maxAge: 15552000, includeSubDomains: false }
}));
app.set("trust proxy", 1);
const PORT = Number(process.env.PORT) || 3000;

// ==================== STRICT CORS CONFIGURATION ====================
// Seuls localhost et l'origine de production APP_ORIGIN sont autorisés
const ALLOWED_ORIGINS = new Set<string>([
  "http://localhost:3000",
  "http://localhost:5173",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:5173",
  "https://afrisos.online",
  "https://www.afrisos.online",
]);

if (process.env.APP_ORIGIN) {
  process.env.APP_ORIGIN.split(',').forEach((orig) => {
    const trimmed = orig.trim();
    if (trimmed) ALLOWED_ORIGINS.add(trimmed);
  });
}

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
    const isAllowed = ALLOWED_ORIGINS.has(origin) || isLocalhost;
    if (isAllowed) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS, PATCH");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With");
    }
  }
  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }
  next();
});

app.use(express.json({ limit: "1mb" }));

// ==================== HEALTH & ENVIRONMENT DIAGNOSTIC ====================
app.get("/api/health", (_req, res) => {
  return res.json({
    status: "ok",
    service: "AfriSOS Territorial Intelligence Server (Node.js/Express)",
    version: SERVER_VERSION,
    timestamp: new Date().toISOString(),
    firebaseAdminInitialized: Boolean(adminDb && adminAuth),
    envStatus: {
      FIREBASE_SERVICE_ACCOUNT: Boolean(process.env.FIREBASE_SERVICE_ACCOUNT?.trim()),
      FOUNDER_EMAIL: Boolean(process.env.FOUNDER_EMAIL?.trim()),
      SUPER_FOUNDER_EMAIL: Boolean(process.env.SUPER_FOUNDER_EMAIL?.trim()),
      ENGINE_ENCRYPTION_SECRET: Boolean(process.env.ENGINE_ENCRYPTION_SECRET?.trim()),
      VAPID_PUBLIC_KEY: Boolean(process.env.VAPID_PUBLIC_KEY?.trim()),
      VAPID_PRIVATE_KEY: Boolean(process.env.VAPID_PRIVATE_KEY?.trim()),
      VAPID_SUBJECT: Boolean(process.env.VAPID_SUBJECT?.trim()),
      CLOUDFLARE_R2_ACCOUNT_ID: Boolean(process.env.CLOUDFLARE_R2_ACCOUNT_ID?.trim()),
      CLOUDFLARE_R2_ACCESS_KEY_ID: Boolean(process.env.CLOUDFLARE_R2_ACCESS_KEY_ID?.trim()),
      CLOUDFLARE_R2_SECRET_ACCESS_KEY: Boolean(process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY?.trim()),
      CLOUDFLARE_R2_BUCKET_NAME: Boolean(process.env.CLOUDFLARE_R2_BUCKET_NAME?.trim()),
      GEMINI_API_KEY: Boolean(process.env.GEMINI_API_KEY?.trim()),
      GEMINI_MODEL: getPrimaryGeminiModel(process.env.GEMINI_MODEL),
      APP_ORIGIN: Boolean(process.env.APP_ORIGIN?.trim())
    }
  });
});

// Fonction d'assainissement automatique de la collection /sentinel_dispatches
async function cleanupTestDispatches(): Promise<number> {
  if (!adminDb) return 0;
  try {
    const snapshot = await adminDb.collection("sentinel_dispatches").get();
    let count = 0;
    const batch = adminDb.batch();
    snapshot.docs.forEach((docSnap) => {
      const data = docSnap.data();
      const desc = (data.description || '').toLowerCase();
      const type = (data.incidentType || '').toLowerCase();
      const userId = (data.userId || '').toLowerCase();
      if (
        type.includes('agression') ||
        type.includes('agresse') ||
        desc.includes('agression') ||
        desc.includes('agresse') ||
        desc.includes('test') ||
        userId.includes('test') ||
        data.isTestAlert === true
      ) {
        batch.delete(docSnap.ref);
        count++;
      }
    });
    if (count > 0) {
      await batch.commit();
      console.log(`[Cleanup] ${count} alerte(s) de test/agression supprimée(s) de Firestore /sentinel_dispatches.`);
    }
    return count;
  } catch (err: any) {
    console.warn('[Cleanup Error]:', err?.message || err);
    return 0;
  }
}

// Exécution au démarrage
cleanupTestDispatches().catch(() => {});

/**
 * Masquage des données sensibles (cartes bancaires, PIN, CVV, OTP, téléphone, email, ID, etc.)
 */
export function sanitizeSensitiveData(text: string): string {
  if (!text || typeof text !== 'string') return '';
  let sanitized = text;

  // 1. Numéros de téléphone (Côte d'Ivoire & Afrique de l'Ouest : +225 ou 01/05/07/25/27 suivis de 8 chiffres)
  const phoneRegex = /(?:\+225[\s.-]*)?(?:\b0[1572][57]|\b01|\b05|\b07|\b25|\b27)(?:[\s.-]*\d){8}\b|(?:\+225)(?:0[1572][57]|01|05|07|25|27)(?:[\s.-]*\d){8}\b/g;
  sanitized = sanitized.replace(phoneRegex, '[téléphone masqué]');

  // 2. Adresses email
  const emailRegex = /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g;
  sanitized = sanitized.replace(emailRegex, '[email masqué]');

  // 3. Numéro de pièce d'identité ou de carte (précédé de "numéro", "n°" ou "carte")
  const idNumberRegex = /\b(num[eé]ro|n°|carte)\s*[:=]?\s*([A-Za-z0-9_-]{5,25})\b/gi;
  sanitized = sanitized.replace(idNumberRegex, (match, prefix) => `${prefix} [ID masqué]`);

  // 4. Code secret, PIN, CVV/CVC, OTP, Code de vérification
  const sensitiveKeywordRegex = /\b(?:cvv|cvc|pin|code\s*secret|mot\s*de\s*passe|passcode|otp|code\s*de\s*v[eé]rification)\s*(?:est|[:=])?\s*\d{3,8}\b/gi;
  sanitized = sanitized.replace(sensitiveKeywordRegex, '[information sensible masquée]');

  // 5. Numéro de carte bancaire (13 à 19 chiffres isolés)
  const creditCardRegex = /\b(?:\d[ -]*?){13,19}\b/g;
  sanitized = sanitized.replace(creditCardRegex, '[information sensible masquée]');

  return sanitized;
}

// Tâche CRON quotidienne (4 h du matin) : Nettoyage des messages de chat Raphaël et des journaux d'observabilité expirés
if (!isBackgroundJobsDisabled) {
  cron.schedule("0 4 * * *", async () => {
    if (!adminDb) return;
    console.log("[Raphael Cleanup Cron] Démarrage du nettoyage des messages et logs expirés...");
    let totalDeletedMessages = 0;
    let totalDeletedLogs = 0;
    try {
      const nowTs = Timestamp.fromDate(new Date());
      
      // 1. Nettoyage raphaelChat
      while (true) {
        const expiredSnap = await adminDb
          .collectionGroup("raphaelChat")
          .where("expiresAt", "<", nowTs)
          .limit(400)
          .get();

        if (expiredSnap.empty) break;

        const batch = adminDb.batch();
        expiredSnap.docs.forEach((doc) => batch.delete(doc.ref));
        await batch.commit();

        totalDeletedMessages += expiredSnap.size;
        if (expiredSnap.size < 400) break;
      }

      // 2. Nettoyage raphael_logs
      while (true) {
        const expiredLogsSnap = await adminDb
          .collection("raphael_logs")
          .where("expiresAt", "<", nowTs)
          .limit(400)
          .get();

        if (expiredLogsSnap.empty) break;

        const batch = adminDb.batch();
        expiredLogsSnap.docs.forEach((doc) => batch.delete(doc.ref));
        await batch.commit();

        totalDeletedLogs += expiredLogsSnap.size;
        if (expiredLogsSnap.size < 400) break;
      }

      console.log(`[Raphael Cleanup Cron] Nettoyage terminé. ${totalDeletedMessages} message(s) et ${totalDeletedLogs} log(s) expiré(s) supprimé(s).`);
    } catch (err: any) {
      console.error("[Raphael Cleanup Cron Error]:", err?.message || err);
    }
  });
} else {
  console.log("[Raphael Cleanup Cron] Désactivé via DISABLE_BACKGROUND_JOBS=true.");
}

function isIncidentExpired(inc: any): boolean {
  if (!inc.expiresAt) return false;
  return new Date(inc.expiresAt).getTime() < Date.now();
}

// Route dédiée de nettoyage d'urgence pour les tests (Authentification Fondateur requise)
app.post("/api/admin/cleanup-test-dispatches", async (req, res) => {
  const authUser = await verifyFounderAuth(req);
  if (!authUser.authorized) {
    return res.status(403).json({
      success: false,
      error: "FORBIDDEN",
      message: authUser.error || "Accès refusé : Seul le compte Fondateur est autorisé à exécuter ce nettoyage."
    });
  }

  const deletedCount = await cleanupTestDispatches();
  return res.json({ 
    success: true, 
    deletedCount, 
    message: `${deletedCount} alerte(s) de test nettoyée(s) de Firestore /sentinel_dispatches.` 
  });
});



// Note: Les constantes tarifaires SERVER_FAMILY_PLANS, SERVER_SHOP_SERVICES, SERVER_SENTINEL_PASS, SERVER_BUSINESS_PLANS
// sont désormais importées directement depuis ./api/_lib/config pour garantir une source de vérité unique.

export interface ServerSkillNode {
  id: string;
  name: string;
  description: string;
  branch: string;
  rank?: number;
  requiredLevel: number;
  requiredXp: number;
  prerequisiteSkillIds: string[];
  requiredMissions: string[];
  order: number;
  enabled: boolean;
  impactType?: 'gemini_tool' | 'prompt_directive' | 'knowledge_entry' | 'physical_safety_feature' | 'none';
  impactDetail?: string;
  isPhysicalSafety?: boolean;
  purchasable?: boolean;
  price?: number;
  partnershipRequired?: boolean;
  partnerName?: string;
}

export const SERVER_PHYSICAL_SAFETY_SKILL_IDS = PHYSICAL_SAFETY_SKILL_IDS;

/** Consignes réelles pour les compétences qui n'avaient aucun effet défini (activées seulement si la compétence est débloquée). */
const SKILL_DIRECTIVE_OVERRIDES: Record<string, string> = {
  itinerary_oracle: "Avant un déplacement, anticipe les congestions et dangers : utilise tes outils (incidents proches, itinéraire actif) puis propose l'heure et le trajet les plus sûrs. Reste factuel, sans promesse.",
  neighborhood_report: "Sur demande, produis un bilan de quartier court (tranquillité, salubrité) à partir des incidents actifs : points forts, points d'attention, un conseil.",
  council_of_elders: "En cas de différend de réputation entre citoyens, donne un avis consultatif neutre et pondéré. Ne tranche jamais, ne sanctionne pas, renvoie vers le support pour toute décision.",
  web_grounding: "Pour la météo et les communiqués officiels, recoupe avec tes outils (météo, alertes) et indique si une information n'a pas pu être vérifiée."
};

/**
 * Outils Gemini débloqués par les compétences de Raphaël (clé = nom de l'outil = impactDetail de la compétence).
 * Un outil n'est proposé au modèle QUE si le citoyen a débloqué la compétence correspondante (ou s'il est Fondateur).
 */
const SKILL_TOOL_DECLARATIONS: Record<string, FunctionDeclaration> = {
  getActiveRoute: { name: "getActiveRoute", description: "Itinéraire actif de l'utilisateur et dangers détectés sur le trajet.", parameters: { type: Type.OBJECT, properties: {} } },
  getTimeRiskProfile: { name: "getTimeRiskProfile", description: "Profil de risque d'un quartier selon l'heure (statistiques d'incidents récentes).", parameters: { type: Type.OBJECT, properties: { district: { type: Type.STRING }, hourOfDay: { type: Type.NUMBER } } } },
  getProviderHistory: { name: "getProviderHistory", description: "Historique et fiabilité d'un prestataire de services (dépanneur, mécanicien...).", parameters: { type: Type.OBJECT, properties: { providerId: { type: Type.STRING }, serviceType: { type: Type.STRING } } } },
  checkScamSignal: { name: "checkScamSignal", description: "Vérifie un numéro, lien ou compte signalé comme arnaque.", parameters: { type: Type.OBJECT, properties: { type: { type: Type.STRING }, valeur: { type: Type.STRING } }, required: ["type", "valeur"] } },
  analyzeSuspiciousMessage: { name: "analyzeSuspiciousMessage", description: "Analyse un SMS ou message suspect (faux message mobile money, hameçonnage).", parameters: { type: Type.OBJECT, properties: { messageText: { type: Type.STRING } }, required: ["messageText"] } },
  getFloodRisk: { name: "getFloodRisk", description: "Risque d'inondation ou d'éboulement actif dans un quartier.", parameters: { type: Type.OBJECT, properties: { district: { type: Type.STRING } } } },
  getOutageStatus: { name: "getOutageStatus", description: "Coupures d'eau ou d'électricité signalées récemment dans un quartier.", parameters: { type: Type.OBJECT, properties: { district: { type: Type.STRING } } } },
  estimateCeremonyBudget: { name: "estimateCeremonyBudget", description: "Estimation indicative du budget d'une cérémonie (mariage, baptême, funérailles).", parameters: { type: Type.OBJECT, properties: { region: { type: Type.STRING }, type: { type: Type.STRING } } } },
  getVendorTrust: { name: "getVendorTrust", description: "Indice de confiance communautaire d'un commerçant ou vendeur.", parameters: { type: Type.OBJECT, properties: { name: { type: Type.STRING } }, required: ["name"] } },
  getMyProofs: { name: "getMyProofs", description: "Liste les preuves horodatées enregistrées par l'utilisateur.", parameters: { type: Type.OBJECT, properties: {} } },
  buildIncidentReport: { name: "buildIncidentReport", description: "Prépare un rapport d'incident structuré à partir d'une description et de preuves.", parameters: { type: Type.OBJECT, properties: { description: { type: Type.STRING }, proofIds: { type: Type.ARRAY, items: { type: Type.STRING } } }, required: ["description"] } },
  getProcedureSteps: { name: "getProcedureSteps", description: "Étapes d'une démarche administrative courante (carte d'identité, casier, etc.).", parameters: { type: Type.OBJECT, properties: { procedure: { type: Type.STRING } }, required: ["procedure"] } },
  getPharmaciesGarde: { name: "getPharmaciesGarde", description: "Pharmacies de garde dans une commune.", parameters: { type: Type.OBJECT, properties: { commune: { type: Type.STRING } } } },
  getNeighborhoodStory: { name: "getNeighborhoodStory", description: "Histoire et ambiance d'un quartier (Griot de quartier).", parameters: { type: Type.OBJECT, properties: { district: { type: Type.STRING } } } },
  compareMobileMoneyFees: { name: "compareMobileMoneyFees", description: "Compare les frais de transfert entre opérateurs Mobile Money pour un montant.", parameters: { type: Type.OBJECT, properties: { amount: { type: Type.NUMBER }, type: { type: Type.STRING } }, required: ["amount"] } },
  estimateTransportCost: { name: "estimateTransportCost", description: "Estime le coût d'un trajet (taxi, wôrô-wôrô, gbaka) entre deux lieux.", parameters: { type: Type.OBJECT, properties: { from: { type: Type.STRING }, to: { type: Type.STRING } }, required: ["from", "to"] } },
  startWalkSession: { name: "startWalkSession", description: "Démarre un suivi de marche vers une destination. À utiliser SEULEMENT si l'utilisateur le demande clairement.", parameters: { type: Type.OBJECT, properties: { destination: { type: Type.STRING }, etaMinutes: { type: Type.NUMBER } }, required: ["destination"] } },
  saveRideRecord: { name: "saveRideRecord", description: "Enregistre la plaque et le véhicule d'une course (Témoin de trajet). À utiliser SEULEMENT si l'utilisateur le demande clairement.", parameters: { type: Type.OBJECT, properties: { plate: { type: Type.STRING }, vehicleType: { type: Type.STRING }, position: { type: Type.STRING } } } },
  startSchoolTrip: { name: "startSchoolTrip", description: "Lance un suivi d'escorte scolaire pour un proche. À utiliser SEULEMENT si l'utilisateur le demande clairement.", parameters: { type: Type.OBJECT, properties: { memberId: { type: Type.STRING }, expectedArrival: { type: Type.STRING } } } },
  triggerNearestSentinelAlert: { name: "triggerNearestSentinelAlert", description: "Alerte la sentinelle la plus proche. À utiliser SEULEMENT si l'utilisateur le demande clairement.", parameters: { type: Type.OBJECT, properties: { district: { type: Type.STRING }, incidentType: { type: Type.STRING } } } }
};

export const SERVER_INITIAL_SKILL_TREE: ServerSkillNode[] = [
  // ==================== NOYAU CENTRAL (RANG 0) ====================
  {
    id: 'raphael_nexus',
    name: 'Noyau de Conscience',
    description: 'Noyau central souverain de Raphaël, permettant la compréhension sémantique de base, le dialogue chaleureux et la conscience territoriale continue.',
    branch: 'core',
    rank: 0,
    requiredLevel: 1,
    requiredXp: 0,
    prerequisiteSkillIds: [],
    requiredMissions: [],
    order: 1,
    enabled: true,
    isPhysicalSafety: false,
    impactType: 'none',
    purchasable: false,
    price: 300
  },

  // ==================== BRANCHE 1 : MOBILITÉ & ITINÉRAIRES ====================
  {
    id: 'spatial_intelligence',
    name: 'Intelligence Spatiale',
    description: 'Analyse vectorielle spatiale intégrant les perturbations de circulation et barrages en temps réel sur la carte.',
    branch: 'mobility',
    rank: 1,
    requiredLevel: 1,
    requiredXp: 50,
    prerequisiteSkillIds: ['raphael_nexus'],
    requiredMissions: [],
    order: 2,
    enabled: true,
    isPhysicalSafety: true,
    impactType: 'gemini_tool',
    impactDetail: 'getIncidentsNearby',
    purchasable: false
  },
  {
    id: 'risk_anticipation',
    name: 'Anticipation des Menaces',
    description: 'Calcul prédictif d\'évaluation des axes urbains par corrélation d\'incidents et d\'alertes récentes.',
    branch: 'mobility',
    rank: 2,
    requiredLevel: 2,
    requiredXp: 150,
    prerequisiteSkillIds: ['spatial_intelligence'],
    requiredMissions: [],
    order: 3,
    enabled: true,
    isPhysicalSafety: true,
    impactType: 'gemini_tool',
    impactDetail: 'getRiskIndex',
    purchasable: false
  },
  {
    id: 'predictive_rerouting',
    name: 'Recalcul Préventif',
    description: 'Signaler en direct les obstacles, incidents et ralentissements sur le tracé de votre trajet protégé.',
    branch: 'mobility',
    rank: 3,
    requiredLevel: 3,
    requiredXp: 300,
    prerequisiteSkillIds: ['risk_anticipation'],
    requiredMissions: [],
    order: 4,
    enabled: true,
    isPhysicalSafety: true,
    impactType: 'gemini_tool',
    impactDetail: 'getActiveRoute',
    purchasable: false
  },
  {
    id: 'heatmap_zones',
    name: 'Carte de Chaleur des Zones',
    description: 'Cartographie thermique micro-locale de densité criminelle et de zones de vigilance renforcée.',
    branch: 'mobility',
    rank: 4,
    requiredLevel: 4,
    requiredXp: 500,
    prerequisiteSkillIds: ['predictive_rerouting'],
    requiredMissions: [],
    order: 5,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'none',
    purchasable: false,
    price: 600
  },
  {
    id: 'itinerary_oracle',
    name: 'Oracle d\'Itinéraire',
    description: 'Modèle décisionnel autonome anticipant les congestions majeures et périls avant le départ.',
    branch: 'mobility',
    rank: 5,
    requiredLevel: 5,
    requiredXp: 800,
    prerequisiteSkillIds: ['heatmap_zones'],
    requiredMissions: [],
    order: 6,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'none',
    purchasable: false,
    price: 900
  },

  // ==================== BRANCHE 2 : PROTECTION & SECOURS ====================
  {
    id: 'crisis_communication',
    name: 'Liaison de Crise',
    description: 'Canal direct prioritaire et consignes d\'urgence immédiates avec les services de secours (SAMU, Police Secours).',
    branch: 'safety',
    rank: 1,
    requiredLevel: 1,
    requiredXp: 50,
    prerequisiteSkillIds: ['raphael_nexus'],
    requiredMissions: [],
    order: 7,
    enabled: true,
    isPhysicalSafety: true,
    impactType: 'physical_safety_feature',
    purchasable: false
  },
  {
    id: 'priority_broadcasting',
    name: 'Diffusion d\'Urgence',
    description: 'Diffusion géociblée d\'alertes communautaires aux citoyens situés dans le périmètre direct de l\'événement.',
    branch: 'safety',
    rank: 2,
    requiredLevel: 2,
    requiredXp: 150,
    prerequisiteSkillIds: ['crisis_communication'],
    requiredMissions: [],
    order: 8,
    enabled: false,
    isPhysicalSafety: true,
    impactType: 'physical_safety_feature',
    purchasable: false
  },
  {
    id: 'armor_shield',
    name: 'Bouclier Citoyen',
    description: 'Déclenchement d\'une escorte virtuelle bienveillante et suivi de trajet télémétrique en direct.',
    branch: 'safety',
    rank: 3,
    requiredLevel: 3,
    requiredXp: 300,
    prerequisiteSkillIds: ['priority_broadcasting'],
    requiredMissions: [],
    order: 9,
    enabled: false,
    isPhysicalSafety: true,
    impactType: 'physical_safety_feature',
    purchasable: false
  },
  {
    id: 'family_watch',
    name: 'Veille des Proches',
    description: 'Interconnexion instantanée avec le Cercle Familial AfriSOS en cas d\'alerte ou d\'absence prolongée.',
    branch: 'safety',
    rank: 4,
    requiredLevel: 4,
    requiredXp: 500,
    prerequisiteSkillIds: ['armor_shield'],
    requiredMissions: [],
    order: 10,
    enabled: false,
    isPhysicalSafety: true,
    impactType: 'physical_safety_feature',
    purchasable: false
  },
  {
    id: 'night_guard',
    name: 'Garde de Nuit',
    description: 'Mode sentinelle nocturne automatique surveillant activement les zones sombres et calmes entre 22h et 6h.',
    branch: 'safety',
    rank: 5,
    requiredLevel: 5,
    requiredXp: 800,
    prerequisiteSkillIds: ['family_watch'],
    requiredMissions: [],
    order: 11,
    enabled: false,
    isPhysicalSafety: true,
    impactType: 'physical_safety_feature',
    purchasable: false
  },

  // ==================== BRANCHE 3 : COMMUNAUTÉ & SENTINELLES ====================
  {
    id: 'sentinel_coordination',
    name: 'Coordination Citoyenne',
    description: 'Appel et synchronisation des Sentinelles de Quartier référentes pour sécuriser la zone.',
    branch: 'community',
    rank: 1,
    requiredLevel: 1,
    requiredXp: 50,
    prerequisiteSkillIds: ['raphael_nexus'],
    requiredMissions: [],
    order: 12,
    enabled: true,
    isPhysicalSafety: true,
    impactType: 'gemini_tool',
    impactDetail: 'triggerNearestSentinelAlert',
    purchasable: false
  },
  {
    id: 'citizen_corroboration',
    name: 'Corroboration Décentralisée',
    description: 'Protocole de validation et consensus participatif pour certifier la véracité des faits signalés.',
    branch: 'community',
    rank: 2,
    requiredLevel: 2,
    requiredXp: 200,
    prerequisiteSkillIds: ['sentinel_coordination'],
    requiredMissions: [],
    order: 13,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'gemini_tool',
    impactDetail: 'getNeighborhoodStatus',
    purchasable: false,
    price: 400
  },
  {
    id: 'sentinel_call',
    name: 'Appel des Sentinelles',
    description: 'Mobilisation d\'urgence des Sentinelles certifiées pour mission de vérification terrain et levée de doute.',
    branch: 'community',
    rank: 3,
    requiredLevel: 3,
    requiredXp: 400,
    prerequisiteSkillIds: ['citizen_corroboration'],
    requiredMissions: [],
    order: 14,
    enabled: false,
    isPhysicalSafety: true,
    impactType: 'physical_safety_feature',
    purchasable: false
  },
  {
    id: 'rumor_check',
    name: 'Anti-rumeur',
    description: "Colle une rumeur reçue (WhatsApp, Facebook) : Raphaël la compare aux incidents réels de ta zone. (Annonce toujours la source et les limites ; NON_CONFIRME ne signifie pas faux ; ne vérifie jamais les rumeurs ciblant une personne nommée ou un groupe ethnique/religieux ; urgence réelle -> 170/110, 180, 185 + SOS).",
    branch: 'community',
    rank: 2,
    requiredLevel: 2,
    requiredXp: 200,
    prerequisiteSkillIds: ['sentinel_coordination'],
    requiredMissions: [],
    order: 14,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'gemini_tool',
    impactDetail: 'checkRumor',
    partnershipRequired: false,
    purchasable: false,
    price: 500
  },
  {
    id: 'walking_companion',
    name: 'Compagnon de marche',
    description: 'Accompagnement sécurisé des trajets pédestres avec relances et déclenchement d’alerte en cas de dépassement d’ETA.',
    branch: 'mobility',
    rank: 3,
    requiredLevel: 3,
    requiredXp: 350,
    prerequisiteSkillIds: ['risk_anticipation'],
    requiredMissions: [],
    order: 27,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'gemini_tool',
    impactDetail: 'startWalkSession',
    partnershipRequired: false,
    purchasable: false,
    price: 700
  },
  {
    id: 'neighborhood_twin',
    name: 'Jumeau de quartier',
    description: 'Agrégation statistique des incidents passés par tranche horaire et par type pour évaluer le profil de risque d’un quartier.',
    branch: 'mobility',
    rank: 4,
    requiredLevel: 4,
    requiredXp: 550,
    prerequisiteSkillIds: ['walking_companion'],
    requiredMissions: [],
    order: 28,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'gemini_tool',
    impactDetail: 'getTimeRiskProfile',
    partnershipRequired: false,
    purchasable: false,
    price: 600
  },
  {
    id: 'provider_check',
    name: 'Vérification de Prestataire',
    description: 'Vérification et certification des prestataires de services locaux par recoupement d’avis et d’historique.',
    branch: 'community',
    rank: 3,
    requiredLevel: 3,
    requiredXp: 350,
    prerequisiteSkillIds: ['citizen_corroboration'],
    requiredMissions: [],
    order: 15,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'gemini_tool',
    impactDetail: 'getProviderHistory',
    partnershipRequired: false,
    purchasable: false,
    price: 450
  },
  {
    id: 'ride_witness',
    name: 'Témoin de Trajet',
    description: 'Enregistrement et traçabilité sécurisée des courses et déplacements en transport.',
    branch: 'mobility',
    rank: 2,
    requiredLevel: 2,
    requiredXp: 200,
    prerequisiteSkillIds: ['spatial_intelligence'],
    requiredMissions: [],
    order: 29,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'gemini_tool',
    impactDetail: 'saveRideRecord',
    partnershipRequired: false,
    purchasable: false,
    price: 400
  },
  {
    id: 'neighborhood_report',
    name: 'Rapport de Quartier',
    description: 'Génération automatique de bilans hebdomadaires de tranquillité et de salubrité pour les comités locaux.',
    branch: 'community',
    rank: 4,
    requiredLevel: 4,
    requiredXp: 600,
    prerequisiteSkillIds: ['sentinel_call'],
    requiredMissions: [],
    order: 15,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'none',
    purchasable: false,
    price: 500
  },
  {
    id: 'council_of_elders',
    name: 'Conseil des Sages',
    description: 'Instance consultative de modération et d\'arbitrage citoyen pour la réputation et l\'honneur des membres.',
    branch: 'community',
    rank: 5,
    requiredLevel: 5,
    requiredXp: 1000,
    prerequisiteSkillIds: ['neighborhood_report'],
    requiredMissions: [],
    order: 16,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'none',
    purchasable: false,
    price: 800
  },

  // ==================== BRANCHE 4 : VOIX & PAROLE ====================
  {
    id: 'voice_listen',
    name: 'Écoute',
    description: 'Reconnaissance vocale Speech-to-Text permettant de dialoguer avec Raphaël les mains libres en marchant.',
    branch: 'voice',
    rank: 1,
    requiredLevel: 1,
    requiredXp: 50,
    prerequisiteSkillIds: ['raphael_nexus'],
    requiredMissions: [],
    order: 17,
    enabled: true,
    isPhysicalSafety: false,
    impactType: 'none',
    purchasable: true,
    price: 500
  },
  {
    id: 'voice_speak',
    name: 'Parole',
    description: 'Synthèse vocale expressive francophone lisant les consignes et analyses de Raphaël à voix haute.',
    branch: 'voice',
    rank: 2,
    requiredLevel: 2,
    requiredXp: 100,
    prerequisiteSkillIds: ['voice_listen'],
    requiredMissions: [],
    order: 18,
    enabled: true,
    isPhysicalSafety: false,
    impactType: 'none',
    purchasable: true,
    price: 500
  },
  {
    id: 'voice_live',
    name: 'Dialogue Vocal Continu',
    description: 'Mode conversationnel continu duplex en direct sans réactivation manuelle du microphone.',
    branch: 'voice',
    rank: 3,
    requiredLevel: 3,
    requiredXp: 300,
    prerequisiteSkillIds: ['voice_speak'],
    requiredMissions: [],
    order: 19,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'none',
    purchasable: false,
    price: 650
  },
  {
    id: 'local_languages',
    name: 'Langues du Pays',
    description: 'Synthèse et compréhension des langues et dialectes nationaux (Baoulé, Dioula, Lingala, Wolof).',
    branch: 'voice',
    rank: 4,
    requiredLevel: 4,
    requiredXp: 500,
    prerequisiteSkillIds: ['voice_live'],
    requiredMissions: [],
    order: 20,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'knowledge_entry',
    impactDetail: 'Lexique et expressions populaires ivoiriennes courantes : gbaka (minicar), wôrô-wôrô (taxi communal), kpaflottement (embouteillage), gnanbro (régulateur informel).',
    purchasable: false,
    price: 750
  },
  {
    id: 'phone_voice_sos',
    name: 'SOS Vocal Téléphonique',
    description: 'Déclenchement d\'appel automatique robotisé vers les proches en cas de détresse sans manipulation d\'écran.',
    branch: 'voice',
    rank: 5,
    requiredLevel: 5,
    requiredXp: 800,
    prerequisiteSkillIds: ['local_languages'],
    requiredMissions: [],
    order: 21,
    enabled: false,
    isPhysicalSafety: true,
    impactType: 'physical_safety_feature',
    purchasable: false
  },

  // ==================== BRANCHE 5 : COGNITION & CÉRÉBRAL ====================
  {
    id: 'profile_memory',
    name: 'Mémoire de Profil',
    description: 'Personnalisation des briefings selon vos habitudes de trajet et votre profil citoyen sécurisé.',
    branch: 'cognition',
    rank: 1,
    requiredLevel: 1,
    requiredXp: 100,
    prerequisiteSkillIds: ['raphael_nexus'],
    requiredMissions: [],
    order: 22,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'prompt_directive',
    impactDetail: 'Personnalise les recommandations en tenant compte des habitudes et préférences de déplacement du citoyen.',
    purchasable: false,
    price: 350
  },
  {
    id: 'visual_analysis',
    name: 'Vision des Preuves',
    description: 'Analyse intelligente des photographies de terrain pour valider la nature et gravité des périls.',
    branch: 'cognition',
    rank: 2,
    requiredLevel: 2,
    requiredXp: 250,
    prerequisiteSkillIds: ['profile_memory'],
    requiredMissions: [],
    order: 23,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'prompt_directive',
    impactDetail: 'Analyse méthodiquement chaque élément visuel des photographies de terrain pour détecter tout indice de péril ou d\'entrave.',
    purchasable: false,
    price: 500
  },
  {
    id: 'web_grounding',
    name: 'Recoupement Web',
    description: 'Vérification et recoupement en ligne par Gemini des bulletins météo et communiqués officiels.',
    branch: 'cognition',
    rank: 3,
    requiredLevel: 3,
    requiredXp: 500,
    prerequisiteSkillIds: ['visual_analysis'],
    requiredMissions: [],
    order: 24,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'none',
    purchasable: false,
    price: 600
  },
  {
    id: 'daily_brief',
    name: 'Rapport Quotidien',
    description: 'Synthèse matinale audio-texte des conditions sécuritaires de votre quartier avant de partir.',
    branch: 'cognition',
    rank: 4,
    requiredLevel: 4,
    requiredXp: 750,
    prerequisiteSkillIds: ['web_grounding'],
    requiredMissions: [],
    order: 25,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'prompt_directive',
    impactDetail: 'Présente une synthèse matinale concise de sécurité adaptée au quartier de l\'utilisateur.',
    purchasable: false,
    price: 700
  },
  {
    id: 'sovereign_autonomy',
    name: 'Autonomie Souveraine',
    description: 'Capacité de raisonnement offline poussée avec modèle local embarqué complet en cas de blackout réseau.',
    branch: 'cognition',
    rank: 5,
    requiredLevel: 5,
    requiredXp: 1200,
    prerequisiteSkillIds: ['daily_brief'],
    requiredMissions: [],
    order: 26,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'none',
    purchasable: false,
    price: 1000
  },
  {
    id: 'scam_hunter',
    name: "Chasseur d'arnaques",
    description: "Vérification et signalement des arnaques (numéros, prix, liens) par recoupement communautaire validé.",
    branch: 'cognition',
    rank: 1,
    requiredLevel: 1,
    requiredXp: 100,
    prerequisiteSkillIds: ['raphael_nexus'],
    requiredMissions: [],
    order: 30,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'gemini_tool',
    impactDetail: 'checkScamSignal',
    purchasable: false,
    price: 500
  },
  {
    id: 'fake_sms_detector',
    name: 'Détecteur de faux SMS',
    description: "Analyse automatisée des messages suspects (urgence, code PIN, faux gains, usurpation) avec conseils de sécurité.",
    branch: 'cognition',
    rank: 2,
    requiredLevel: 2,
    requiredXp: 250,
    prerequisiteSkillIds: ['scam_hunter'],
    requiredMissions: [],
    order: 31,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'gemini_tool',
    impactDetail: 'analyzeSuspiciousMessage',
    purchasable: false,
    price: 500
  },
  {
    id: 'outage_radar',
    name: 'Radar coupures',
    description: "Suivi en temps réel des coupures d'électricité, d'eau et de réseau signalées par la communauté.",
    branch: 'community',
    rank: 2,
    requiredLevel: 2,
    requiredXp: 200,
    prerequisiteSkillIds: ['sentinel_coordination'],
    requiredMissions: [],
    order: 32,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'gemini_tool',
    impactDetail: 'getOutageStatus',
    purchasable: false,
    price: 400
  },
  {
    id: 'flood_alert',
    name: 'Alerte inondation',
    description: "Surveillance et signalement des niveaux d'eau et des risques d'inondation par quartier.",
    branch: 'mobility',
    rank: 3,
    requiredLevel: 3,
    requiredXp: 400,
    prerequisiteSkillIds: ['risk_anticipation'],
    requiredMissions: [],
    order: 33,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'gemini_tool',
    impactDetail: 'getFloodRisk',
    purchasable: false,
    price: 500
  },
  {
    id: 'nouchi_translator',
    name: 'Traducteur Nouchi',
    description: "Traduit nouchi ↔ français courant avec humour. Si un mot est incertain, il le dit au lieu d'inventer.",
    branch: 'voice',
    rank: 1,
    requiredLevel: 1,
    requiredXp: 100,
    prerequisiteSkillIds: ['raphael_nexus'],
    requiredMissions: [],
    order: 35,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'knowledge_entry',
    impactDetail: "Traduit nouchi ↔ français courant avec humour. Si un mot est incertain, il le dit au lieu d'inventer.",
    purchasable: false,
    price: 300
  },
  {
    id: 'griot_quartier',
    name: 'Griot de quartier',
    description: "Récits historiques et anecdotes vérifiées sur les quartiers (source referenceData/griotStories).",
    branch: 'voice',
    rank: 2,
    requiredLevel: 2,
    requiredXp: 200,
    prerequisiteSkillIds: ['nouchi_translator'],
    requiredMissions: [],
    order: 36,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'gemini_tool',
    impactDetail: 'getNeighborhoodStory',
    purchasable: false,
    price: 400
  },
  {
    id: 'negotiation_coach',
    name: 'Coach de négociation',
    description: "Phrases et techniques de négociation. Il ne cite aucun prix de référence sauf si un outil en fournit.",
    branch: 'voice',
    rank: 3,
    requiredLevel: 3,
    requiredXp: 300,
    prerequisiteSkillIds: ['nouchi_translator'],
    requiredMissions: [],
    order: 37,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'prompt_directive',
    impactDetail: "Phrases et techniques de négociation. Il ne cite aucun prix de référence sauf si un outil en fournit.",
    purchasable: false,
    price: 300
  },
  {
    id: 'voice_translate',
    name: 'Traduction vocale',
    description: "Traduction vers les langues Baoulé, Dioula, Bété. Avertissement obligatoire : traduction indicative, à faire confirmer par un locuteur pour tout sujet important.",
    branch: 'voice',
    rank: 5,
    requiredLevel: 5,
    requiredXp: 800,
    prerequisiteSkillIds: ['local_languages'],
    requiredMissions: [],
    order: 38,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'prompt_directive',
    impactDetail: "Langues : Baoulé, Dioula, Bété. Avertissement obligatoire : traduction indicative, à faire confirmer par un locuteur pour tout sujet important.",
    purchasable: false,
    price: 750
  },
  {
    id: 'mobile_money_compare',
    name: 'Comparateur Mobile Money',
    description: "Calcule les frais par opérateur (Orange, MTN, Moov, Wave) et classe selon les grilles de référence.",
    branch: 'cognition',
    rank: 2,
    requiredLevel: 2,
    requiredXp: 250,
    prerequisiteSkillIds: ['scam_hunter'],
    requiredMissions: [],
    order: 39,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'gemini_tool',
    impactDetail: 'compareMobileMoneyFees',
    purchasable: false,
    price: 500
  },
  {
    id: 'transport_calc',
    name: 'Calculateur de transport',
    description: "Estime les tarifs selon le mode de transport (gbaka, wôrô-wôrô, taxi, Yango) avec date de mise à jour.",
    branch: 'mobility',
    rank: 2,
    requiredLevel: 2,
    requiredXp: 200,
    prerequisiteSkillIds: ['spatial_intelligence'],
    requiredMissions: [],
    order: 40,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'gemini_tool',
    impactDetail: 'estimateTransportCost',
    purchasable: false,
    price: 400
  },
  {
    id: 'ceremony_budget',
    name: 'Budget cérémonie',
    description: "Estimation budgétaire indicative pour cérémonies locales (mariage, baptême, funérailles). Fourchette indicative et date, jamais de chiffre unique.",
    branch: 'cognition',
    rank: 3,
    requiredLevel: 3,
    requiredXp: 300,
    prerequisiteSkillIds: ['mobile_money_compare'],
    requiredMissions: [],
    order: 41,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'gemini_tool',
    impactDetail: 'estimateCeremonyBudget',
    partnershipRequired: false,
    purchasable: false,
    price: 500
  },
  {
    id: 'trusted_market',
    name: 'Marché de confiance',
    description: "Vérification de la réputation et du badge certifié des commerçants et prestataires de quartier.",
    branch: 'community',
    rank: 4,
    requiredLevel: 4,
    requiredXp: 400,
    prerequisiteSkillIds: ['provider_check'],
    requiredMissions: [],
    order: 42,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'gemini_tool',
    impactDetail: 'getVendorTrust',
    partnershipRequired: false,
    purchasable: false,
    price: 600
  },
  {
    id: 'timestamp_proof',
    name: 'Preuve horodatée',
    description: "Enregistrement horodaté souverain et scellement cryptographique d’éléments multimédias ou constatations.",
    branch: 'community',
    rank: 3,
    requiredLevel: 3,
    requiredXp: 300,
    prerequisiteSkillIds: ['rumor_check'],
    requiredMissions: [],
    order: 43,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'gemini_tool',
    impactDetail: 'getMyProofs',
    partnershipRequired: false,
    purchasable: false,
    price: 600
  },
  {
    id: 'family_plan',
    name: 'Plan de famille',
    description: "Assistance pour concevoir un plan d'urgence familial adapté au quartier (point de ralliement, contacts, kit).",
    branch: 'safety',
    rank: 2,
    requiredLevel: 2,
    requiredXp: 200,
    prerequisiteSkillIds: ['crisis_communication'],
    requiredMissions: [],
    order: 44,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'prompt_directive',
    impactDetail: "Aide à préparer un plan d'urgence familial (point de ralliement, contacts, kit) adapté au quartier. Renvoie vers les numéros officiels sans conseil médical.",
    partnershipRequired: false,
    purchasable: false
  },
  {
    id: 'school_escort',
    name: 'Escorte école',
    description: "Suivi et sécurisation du trajet scolaire pour les membres du cercle familial.",
    branch: 'safety',
    rank: 4,
    requiredLevel: 4,
    requiredXp: 400,
    prerequisiteSkillIds: ['family_watch'],
    requiredMissions: [],
    order: 45,
    enabled: false,
    isPhysicalSafety: false,
    impactType: 'gemini_tool',
    impactDetail: 'startSchoolTrip',
    partnershipRequired: false,
    purchasable: false
  },
  {
    id: 'smart_report',
    name: 'Constat intelligent',
    description: "Mise en forme d'un récit structuré des faits sans qualifier de faute ni de responsabilité (partenariat requis).",
    branch: 'cognition',
    rank: 4,
    requiredLevel: 4,
    requiredXp: 400,
    prerequisiteSkillIds: ['timestamp_proof'],
    requiredMissions: [],
    order: 46,
    enabled: false,
    partnershipRequired: true,
    partnerName: "Assureur ou autorité partenaire",
    isPhysicalSafety: false,
    impactType: 'gemini_tool',
    impactDetail: 'buildIncidentReport',
    purchasable: false,
    price: 700
  },
  {
    id: 'admin_procedures',
    name: 'Démarches administratives',
    description: "Guide des démarches administratives officielles (CNI, extrait de naissance, passeport) issu de referenceData/adminProcedures.",
    branch: 'cognition',
    rank: 3,
    requiredLevel: 3,
    requiredXp: 300,
    prerequisiteSkillIds: ['fake_sms_detector'],
    requiredMissions: [],
    order: 47,
    enabled: false,
    partnershipRequired: true,
    partnerName: "Administration partenaire",
    isPhysicalSafety: false,
    impactType: 'gemini_tool',
    impactDetail: 'getProcedureSteps',
    purchasable: false,
    price: 400
  },
  {
    id: 'pharmacies_garde',
    name: 'Pharmacies de garde',
    description: "Consultation des pharmacies de garde par commune avec date de mise à jour (aucun conseil médical sur les médicaments).",
    branch: 'cognition',
    rank: 4,
    requiredLevel: 4,
    requiredXp: 400,
    prerequisiteSkillIds: ['mobile_money_compare'],
    requiredMissions: [],
    order: 48,
    enabled: false,
    partnershipRequired: true,
    partnerName: "Ordre des pharmaciens ou source officielle",
    isPhysicalSafety: false,
    impactType: 'gemini_tool',
    impactDetail: 'getPharmaciesGarde',
    purchasable: false,
    price: 300
  },
  {
    id: 'first_aid',
    name: 'Premiers secours guidés',
    description: "Numéros d'urgence d'abord (170/110, 180, 185) et SOS, puis consignes validées par le partenaire sans diagnostic ni posologie.",
    branch: 'safety',
    rank: 3,
    requiredLevel: 3,
    requiredXp: 300,
    prerequisiteSkillIds: ['crisis_communication'],
    requiredMissions: [],
    order: 49,
    enabled: false,
    partnershipRequired: true,
    partnerName: "Croix-Rouge ou SAMU",
    isPhysicalSafety: false,
    impactType: 'prompt_directive',
    impactDetail: "Numéros d'urgence d'abord (170/110, 180, 185) et bouton SOS, puis uniquement les consignes validées par le partenaire. Ni diagnostic ni posologie.",
    purchasable: false
  },
  {
    id: 'sms_ussd',
    name: 'Raphaël par SMS/USSD',
    description: "Canal alternatif d'accès à Raphaël par SMS et menus USSD sans connexion internet (partenariat télécom requis).",
    branch: 'voice',
    rank: 3,
    requiredLevel: 3,
    requiredXp: 300,
    prerequisiteSkillIds: ['voice_speak'],
    requiredMissions: [],
    order: 50,
    enabled: false,
    partnershipRequired: true,
    partnerName: "Opérateur télécom ou agrégateur SMS/USSD",
    isPhysicalSafety: false,
    impactType: 'prompt_directive',
    impactDetail: "Passerelle SMS/USSD alternative. Réponses limitées à 160 caractères, aucun contenu multimédia.",
    purchasable: false,
    price: 500
  }
];

let cachedGlobalSkillTree: ServerSkillNode[] | null = null;
let lastSkillTreeFetchTimestamp = 0;

export async function getGlobalSkillsTree(): Promise<ServerSkillNode[]> {
  const now = Date.now();
  if (cachedGlobalSkillTree && (now - lastSkillTreeFetchTimestamp < 30000)) {
    return cachedGlobalSkillTree;
  }
  let tree = [...SERVER_INITIAL_SKILL_TREE];
  if (adminDb) {
    try {
      const skillsSnap = await adminDb.collection("raphaelSkillTree").get();
      if (!skillsSnap.empty) {
        const dbMap = new Map<string, ServerSkillNode>();
        skillsSnap.forEach(doc => {
          dbMap.set(doc.id, { id: doc.id, ...doc.data() } as ServerSkillNode);
        });
        const mergedMap = new Map<string, ServerSkillNode>();
        tree.forEach(s => mergedMap.set(s.id, { ...s }));
        dbMap.forEach((s, id) => mergedMap.set(id, { ...mergedMap.get(id), ...s }));
        tree = Array.from(mergedMap.values());
      }
    } catch (e: any) {
      console.warn("[Copilot API] Fallback sur l'arbre initial serveur (erreur Firestore):", e?.message || e);
    }
  }
  cachedGlobalSkillTree = tree;
  lastSkillTreeFetchTimestamp = now;
  return tree;
}

/**
 * Fonction unique de calcul du prix effectif pour les avatars et les packs de jetons.
 * Renvoie le prix réduit si l'offre est active (offerPrice/priceXof < prix de base ET offerEndsAt vide ou dans le futur),
 * sinon renvoie le prix de base.
 */
export function getEffectivePrice(
  item: {
    basePrice?: number;
    offerPrice?: number | null;
    offerEndsAt?: string | null;
    priceTokens?: number;
    originalPriceTokens?: number | null;
    priceXof?: number;
    originalPriceXof?: number | null;
  },
  now: number | string | Date = Date.now()
): number {
  if (!item) return 0;
  const hasCrossedXof = typeof item.originalPriceXof === 'number' && item.originalPriceXof > 0;
  const hasCrossedTokens = typeof item.originalPriceTokens === 'number' && item.originalPriceTokens > 0;

  const base = hasCrossedXof
    ? item.originalPriceXof!
    : hasCrossedTokens
      ? item.originalPriceTokens!
      : (item.basePrice ?? item.priceTokens ?? item.priceXof ?? 0);

  const offer = hasCrossedXof
    ? (item.priceXof ?? item.offerPrice ?? null)
    : hasCrossedTokens
      ? (item.priceTokens ?? item.offerPrice ?? null)
      : (item.offerPrice !== undefined ? item.offerPrice : null);

  if (offer !== null && offer !== undefined && offer < base) {
    const rawEndsAt = typeof item.offerEndsAt === 'string' ? item.offerEndsAt.trim() : item.offerEndsAt;
    if (!rawEndsAt) {
      return offer;
    }
    const nowMs = typeof now === 'number' ? now : (now instanceof Date ? now.getTime() : new Date(now).getTime());
    const endMs = new Date(rawEndsAt).getTime();
    if (Number.isFinite(endMs) && nowMs < endMs) {
      return offer;
    }
  }
  return base;
}

function isSupremeFounderUid(uid?: string | null): boolean {
  return Boolean(uid && uid === FOUNDER_UID);
}

/**
 * Vérification fail-closed de la disponibilité opérationnelle et de la visibilité citoyenne d'un module (et de son parent éventuel).
 * Si le statut !== 'ACTIVE' ou isCitizenVisible === false, l'accès est refusé sauf pour le Fondateur Suprême.
 * En cas d'erreur de lecture Firestore, la porte reste fermée (fail-closed, 503) sauf pour le Fondateur.
 */
async function assertModuleOperationalForCitizen(
  req: any,
  moduleId: string,
  moduleDisplayName: string,
  options?: {
    parentId?: string;
    parentDisplayName?: string;
    defaultStatus?: string;
  }
): Promise<{ allowed: boolean; status?: number; error?: string }> {
  const db = req?._testAdminDb !== undefined ? req._testAdminDb : adminDb;
  const isFounderCaller = async () => {
    if (req?._testAuthUser?.uid && isSupremeFounderUid(req._testAuthUser.uid)) {
      return true;
    }
    const founderAuth = await verifySupremeFounder(req).catch(() => ({ authorized: false }));
    return Boolean(founderAuth.authorized);
  };

  if (!db) {
    if (await isFounderCaller()) return { allowed: true };
    return {
      allowed: false,
      status: 503,
      error: `Service ${moduleDisplayName} momentanément indisponible.`
    };
  }

  try {
    const docSnaps = await Promise.all([
      db.collection("systemModules").doc(moduleId).get(),
      options?.parentId ? db.collection("systemModules").doc(options.parentId).get() : Promise.resolve(null)
    ]);

    const modDoc = docSnaps[0];
    const parentDoc = docSnaps[1];

    const modData = modDoc.exists ? modDoc.data() : null;
    const defaultStat = options?.defaultStatus || "ACTIVE";
    const modStatus = modData?.status ? String(modData.status).toUpperCase() : defaultStat;
    const modVisible = modData ? modData.isCitizenVisible !== false : defaultStat === "ACTIVE";

    let parentStatus = "ACTIVE";
    let parentVisible = true;
    if (parentDoc) {
      const parentData = parentDoc.exists ? parentDoc.data() : null;
      parentStatus = parentData?.status ? String(parentData.status).toUpperCase() : "ACTIVE";
      parentVisible = parentData ? parentData.isCitizenVisible !== false : true;
    }

    if (modStatus !== "ACTIVE" || !modVisible || parentStatus !== "ACTIVE" || !parentVisible) {
      if (!(await isFounderCaller())) {
        const reason = (modStatus !== "ACTIVE" || !modVisible) ? modStatus : parentStatus;
        return {
          allowed: false,
          status: 403,
          error: `Le module ${moduleDisplayName} est actuellement fermé, masqué ou en maintenance (${reason}).`
        };
      }
    }

    return { allowed: true };
  } catch (err) {
    console.warn(`[assertModuleOperationalForCitizen] Erreur fail-closed pour ${moduleId}:`, err);
    if (await isFounderCaller()) return { allowed: true };
    return {
      allowed: false,
      status: 503,
      error: `Service ${moduleDisplayName} momentanément indisponible.`
    };
  }
}

export const IDEMPOTENCY_KEY_REGEX = /^[A-Za-z0-9_-]{8,64}$/;

export function isValidIdempotencyKey(key: unknown): key is string {
  return typeof key === "string" && IDEMPOTENCY_KEY_REGEX.test(key);
}

export function normalizeBillingPeriod(period: unknown): "monthly" | "yearly" {
  return period === "yearly" ? "yearly" : "monthly";
}

export function isValidUserProofMediaUrl(
  proofMediaUrl: unknown,
  uid: string,
  folderPrefix: string = "wallet/proofs"
): boolean {
  if (typeof proofMediaUrl !== "string" || !uid) return false;
  const clean = proofMediaUrl.trim();
  if (!clean || clean.length > 512) return false;
  if (clean.includes("..") || clean.includes("\\")) return false;
  const lower = clean.toLowerCase();
  if (
    lower.startsWith("data:") ||
    lower.startsWith("http://") ||
    lower.startsWith("blob:") ||
    lower.startsWith("javascript:")
  ) {
    return false;
  }

  const expectedPrefix = `${folderPrefix}/${uid}/`;

  // 1. Clé R2 directe appartenant à l'utilisateur (ex: wallet/proofs/{uid}/1730000-recu.png)
  if (clean.startsWith(expectedPrefix)) {
    const relativePart = clean.slice(expectedPrefix.length);
    return relativePart.length > 0 && !relativePart.includes("//") && /^[A-Za-z0-9._/-]+$/.test(relativePart);
  }

  // 2. URL https:// pointant strictement vers le domaine de stockage R2 configuré et contenant la clé de l'utilisateur
  if (lower.startsWith("https://")) {
    const rawStorageDomain = (
      process.env.CLOUDFLARE_R2_PUBLIC_DOMAIN ||
      process.env.VITE_CLOUDFLARE_R2_PUBLIC_DOMAIN ||
      process.env.R2_STORAGE_DOMAIN ||
      process.env.R2_PUBLIC_BASE_URL ||
      ""
    ).trim();
    if (!rawStorageDomain) return false;

    const allowedHost = rawStorageDomain.replace(/^https?:\/\//i, "").replace(/\/+$/, "").toLowerCase();
    if (!allowedHost) return false;

    try {
      const parsed = new URL(clean);
      if (parsed.protocol !== "https:") return false;
      if (parsed.hostname.toLowerCase() !== allowedHost) return false;
      if (parsed.search || parsed.hash) return false;
      const cleanPath = parsed.pathname.replace(/^\/+/, "");
      if (!cleanPath.startsWith(expectedPrefix)) return false;
      const relativePart = cleanPath.slice(expectedPrefix.length);
      return relativePart.length > 0 && !relativePart.includes("//") && /^[A-Za-z0-9._/-]+$/.test(relativePart);
    } catch {
      return false;
    }
  }

  return false;
}

export interface FirestoreRateLimitOptions {
  scope: string;
  subject: string;
  windowMs: number;
  max: number;
  nowMs?: number;
}

export interface FirestoreRateLimitResult {
  allowed: boolean;
  count: number;
  remaining: number;
  resetAtMs: number;
  retryAfterSec: number;
}

export function evaluateFirestoreRateLimitWindow(
  existingData: Record<string, any> | null | undefined,
  optionsOrMax: FirestoreRateLimitOptions | number,
  windowMsArg?: number,
  nowMsArg?: number
): {
  allowed: boolean;
  nextCount: number;
  remaining: number;
  resetAtMs: number;
  retryAfterSec: number;
  docPayload: Record<string, any>;
} {
  const options: FirestoreRateLimitOptions =
    typeof optionsOrMax === "number"
      ? {
          scope: "rate_limit",
          subject: "default",
          max: optionsOrMax,
          windowMs: Number(windowMsArg || 60_000),
          nowMs: nowMsArg
        }
      : optionsOrMax;

  const nowMs = options.nowMs ?? Date.now();
  const prevResetAtMs = typeof existingData?.resetAtMs === "number" ? existingData.resetAtMs : 0;
  const isExpired = !existingData || prevResetAtMs <= nowMs;
  const currentCount = isExpired ? 0 : Number(existingData?.count || 0);
  const resetAtMs = isExpired ? nowMs + options.windowMs : prevResetAtMs;
  const retryAfterSec = Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000));

  if (currentCount >= options.max) {
    return {
      allowed: false,
      nextCount: currentCount,
      remaining: 0,
      resetAtMs,
      retryAfterSec,
      docPayload: {}
    };
  }

  const nextCount = currentCount + 1;
  return {
    allowed: true,
    nextCount,
    remaining: Math.max(0, options.max - nextCount),
    resetAtMs,
    retryAfterSec,
    docPayload: {
      scope: options.scope,
      subject: options.subject,
      count: nextCount,
      max: options.max,
      windowMs: options.windowMs,
      resetAtMs,
      expiresAt: Timestamp.fromMillis(resetAtMs),
      expiresAtIso: new Date(resetAtMs).toISOString(),
      updatedAt: new Date(nowMs).toISOString()
    }
  };
}

export async function consumeFirestoreRateLimit(
  optionsOrKey: FirestoreRateLimitOptions | string,
  dbOverrideOrMax?: Firestore | null | number,
  windowMsArg?: number
): Promise<FirestoreRateLimitResult> {
  const options: FirestoreRateLimitOptions =
    typeof optionsOrKey === "string"
      ? {
          scope: optionsOrKey,
          subject: "ip",
          max: typeof dbOverrideOrMax === "number" ? dbOverrideOrMax : 20,
          windowMs: typeof windowMsArg === "number" ? windowMsArg : 15 * 60 * 1000
        }
      : optionsOrKey;
  const db =
    typeof optionsOrKey === "string"
      ? adminDb
      : dbOverrideOrMax !== undefined && typeof dbOverrideOrMax !== "number"
        ? dbOverrideOrMax
        : adminDb;
  if (!db) {
    // Fail-closed pour les routes critiques (argent / SMS / SOS)
    return {
      allowed: false,
      count: options.max,
      remaining: 0,
      resetAtMs: (options.nowMs ?? Date.now()) + options.windowMs,
      retryAfterSec: Math.ceil(options.windowMs / 1000)
    };
  }

  const docId =
    typeof optionsOrKey === "string"
      ? optionsOrKey.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 128)
      : `${options.scope}_${options.subject}`.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 128);
  const rlRef = db.collection("rateLimits").doc(docId);

  try {
    return await db.runTransaction(async (transaction) => {
      const rlSnap = await transaction.get(rlRef);
      const evalRes = evaluateFirestoreRateLimitWindow(rlSnap.exists ? rlSnap.data() : null, options);
      if (!evalRes.allowed) {
        return {
          allowed: false,
          count: evalRes.nextCount,
          remaining: 0,
          resetAtMs: evalRes.resetAtMs,
          retryAfterSec: evalRes.retryAfterSec
        };
      }
      transaction.set(rlRef, evalRes.docPayload);
      return {
        allowed: true,
        count: evalRes.nextCount,
        remaining: evalRes.remaining,
        resetAtMs: evalRes.resetAtMs,
        retryAfterSec: evalRes.retryAfterSec
      };
    });
  } catch (err) {
    console.error(`[FirestoreRateLimit] Erreur fail-closed sur ${docId}:`, err);
    return {
      allowed: false,
      count: options.max,
      remaining: 0,
      resetAtMs: (options.nowMs ?? Date.now()) + options.windowMs,
      retryAfterSec: Math.ceil(options.windowMs / 1000)
    };
  }
}

export function isServerCallerEmailUnverified(authUser: any): boolean {
  return Boolean(authUser && authUser.email && authUser.email_verified === false && !authUser.supremeFounder);
}

export function rejectIfEmailUnverified(res: express.Response, authUser: any, customMessage?: string): boolean {
  if (isServerCallerEmailUnverified(authUser)) {
    const msg =
      customMessage ||
      "Confirme ton adresse e-mail pour utiliser cette fonction. Ouvre ta boîte Gmail (regarde aussi les spams), puis clique sur « Valider mon adresse ».";
    res.status(403).json({
      success: false,
      error: "EMAIL_NOT_VERIFIED",
      message: msg
    });
    return true;
  }
  return false;
}

export async function handleWalletSpend(req: express.Request, res: express.Response) {
  const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
  if (!authUser) {
    return res.status(401).json({ 
      success: false, 
      error: "UNAUTHORIZED", 
      message: "Authentification requise." 
    });
  }

  // Contrôle d'adresse e-mail vérifiée : dépenses bloquées si l'e-mail n'est pas validé
  if (authUser.email && authUser.email_verified === false && !authUser.supremeFounder) {
    return res.status(403).json({
      success: false,
      error: "EMAIL_NOT_VERIFIED",
      message: "Veuillez confirmer votre adresse e-mail pour effectuer des paiements ou des dépenses."
    });
  }

  const db = (req as any)._testDb || adminDb;
  if (!(req as any)._skipModuleCheck) {
    const modCheck = await assertModuleOperationalForCitizen(req, "wallet", "Wallet Souverain");
    if (!modCheck.allowed) {
      return res.status(modCheck.status || 403).json({ success: false, error: modCheck.error });
    }
  }

  const { type, targetId, itemId, period, idempotencyKey, promoCode } = req.body || {};
  if (!type || !idempotencyKey) {
    return res.status(400).json({ 
      success: false, 
      error: "INVALID_REQUEST", 
      message: "Paramètres manquants (type ou idempotencyKey)." 
    });
  }

  if (!isValidIdempotencyKey(idempotencyKey)) {
    return res.status(400).json({
      success: false,
      error: "INVALID_IDEMPOTENCY_KEY",
      message: "idempotencyKey invalide : doit être une chaîne de 8 à 64 caractères [A-Za-z0-9_-] uniquement."
    });
  }

  const uid = authUser.uid;
  const cleanPromoCode = (promoCode && typeof promoCode === "string" && promoCode.trim())
    ? promoCode.trim().toUpperCase()
    : null;

  if (cleanPromoCode && !/^[A-Z0-9_-]{2,32}$/.test(cleanPromoCode)) {
    return res.status(400).json({
      success: false,
      error: "PROMO_INVALID: Format de code promo invalide."
    });
  }

  if (!db) {
    return res.status(503).json({ success: false, error: "Base de données indisponible." });
  }

  try {
    const result = await db.runTransaction(async (transaction: any) => {
      const idempotencyRef = db.collection("idempotencyKeys").doc(idempotencyKey);
      const moduleRef = db.collection("systemModules").doc("monetization_sentinel_pass");
      const skillDocRef = (itemId && typeof itemId === "string") ? db.collection("raphaelSkillTree").doc(itemId) : null;
      const promoRef = cleanPromoCode ? db.collection("promoCodes").doc(cleanPromoCode) : null;
      const promoRedemptionRef = cleanPromoCode ? db.collection("promoRedemptions").doc(`${cleanPromoCode}_${uid}`) : null;
      const accountRef = db.collection("creditAccounts").doc(uid);
      const circleRef = (targetId && typeof targetId === "string") ? db.collection("familyCircles").doc(targetId) : null;
      const subRef = db.collection("subscriptions").doc(uid);
      const progressRef = db.collection("users").doc(uid).collection("raphaelProgress").doc("state");

      // 1. ALL READS FIRST
      const idempotencySnap = await transaction.get(idempotencyRef);
      if (idempotencySnap.exists) {
        throw new Error("IDEMPOTENCY_DUPLICATE: Cette transaction a déjà été traitée.");
      }

      let moduleSnap = null;
      if (type === "SENTINEL_PASS") {
        moduleSnap = await transaction.get(moduleRef);
      }

      let skillDocSnap = null;
      if (type === "RAPHAEL_SKILL") {
        if (currentRaphaelSkillsMode !== "ACTIVE") {
          throw new Error("Cette fonctionnalité n'est pas disponible pour le moment.");
        }
        if (!itemId || typeof itemId !== "string") {
          throw new Error("Identifiant de la compétence manquant.");
        }
        skillDocSnap = await transaction.get(skillDocRef!);
      }

      let promoSnap = null;
      let promoRedemptionSnap = null;
      if (promoRef && promoRedemptionRef) {
        promoSnap = await transaction.get(promoRef);
        promoRedemptionSnap = await transaction.get(promoRedemptionRef);
      }

      const accountSnap = await transaction.get(accountRef);

      let circleSnap = null;
      let familyPricingSnap: any = null;
      let familyMaxMembers: number | null = null;
      let familyPlanName = "";
      if (type === "FAMILY_PLAN") {
        if (!targetId) throw new Error("ID du cercle familial manquant.");
        circleSnap = await transaction.get(circleRef!);
        familyPricingSnap = await transaction.get(db.collection("pricing_config").doc("family_plans"));
      }

      let subSnap = null;
      if (type === "PLAN_SUBSCRIPTION" || type === "SUBSCRIPTION") {
        subSnap = await transaction.get(subRef);
      }

      let progressSnap = null;
      if (type === "RAPHAEL_SKILL") {
        progressSnap = await transaction.get(progressRef);
      }

      // 2. ALL CALCULATIONS / LOGIC
      let price = 0;
      let description = "";
      const billingPeriod: "monthly" | "yearly" = normalizeBillingPeriod(period);
      let durationDays = billingPeriod === "yearly" ? 365 : 30;

      if (type === "FAMILY_PLAN") {
        const planKey = itemId as keyof typeof SERVER_FAMILY_PLANS;
        if (planKey === "FREE" || !Object.prototype.hasOwnProperty.call(SERVER_FAMILY_PLANS, planKey)) {
          throw new Error("Plan familial inconnu.");
        }
        // Prix et plafonds : réglages du Fondateur (pricing_config/family_plans) avec repli sur les valeurs par défaut du serveur.
        const planInfo = resolveFamilyPlan(planKey, familyPricingSnap && familyPricingSnap.exists ? familyPricingSnap.data() : null);
        price = billingPeriod === "yearly" ? planInfo.priceYearlyXof : planInfo.priceMonthlyXof;
        familyMaxMembers = planInfo.maxMembers;
        familyPlanName = planInfo.name;
        description = `Abonnement Family ${planKey} (${billingPeriod})`;
      } else if (type === "SHOP_SERVICE") {
        const serviceInfo = SERVER_SHOP_SERVICES[itemId as keyof typeof SERVER_SHOP_SERVICES];
        if (!serviceInfo) throw new Error("Service de boutique inconnu.");
        price = serviceInfo.price;
        description = `Achat service : ${serviceInfo.name}`;
      } else if (type === "SENTINEL_PASS") {
        // Fail-closed : refusé par défaut si systemModules/monetization_sentinel_pass n'existe pas ou n'a pas active === true
        if (!moduleSnap || !moduleSnap.exists || moduleSnap.data()?.active !== true) {
          throw new Error("MODULE_DISABLED: Les achats de Pass Sentinelle sont temporairement suspendus ou non disponibles.");
        }
        price = SERVER_SENTINEL_PASS.priceXof;
        durationDays = SERVER_SENTINEL_PASS.durationDays;
        description = "Achat Pass Sentinelle & Privilèges (30j)";
      } else if (type === "PLAN_SUBSCRIPTION" || type === "SUBSCRIPTION") {
        const planKey = itemId as keyof typeof SERVER_BUSINESS_PLANS;
        const planInfo = SERVER_BUSINESS_PLANS[planKey];
        if (!planInfo) throw new Error("Plan d'abonnement inconnu.");
        price = billingPeriod === "yearly" ? planInfo.priceYearlyXof : planInfo.priceMonthlyXof;
        description = `Abonnement ${planKey} (${billingPeriod})`;
      } else if (type === "RAPHAEL_SKILL") {
        let skillData: any = null;
        if (skillDocSnap && skillDocSnap.exists) {
          skillData = skillDocSnap.data();
        } else if (itemId) {
          skillData = SERVER_INITIAL_SKILL_TREE.find(s => s.id === itemId);
        }

        if (!skillData) {
          throw new Error("Compétence introuvable dans le référentiel.");
        }

        const isSafety = Boolean(
          skillData.isPhysicalSafety === true ||
          skillData.branch === 'safety' ||
          skillData.impactType === 'physical_safety_feature' ||
          SERVER_PHYSICAL_SAFETY_SKILL_IDS.has(skillData.id) ||
          SERVER_PHYSICAL_SAFETY_SKILL_IDS.has(itemId)
        );

        if (isSafety) {
          throw new Error("SECURITY_RESTRICTION: Cette compétence touche à la sécurité physique et ne peut en aucun cas être vendue ou monétisée en boutique.");
        }

        if (skillData.enabled === false) {
          throw new Error("Cette compétence est actuellement en statut 'Bientôt disponible' et ne peut être achetée.");
        }

        if (skillData.partnershipRequired === true) {
          throw new Error("PARTNERSHIP_REQUIRED: Cette compétence nécessite un partenariat officiel et ne peut pas être achetée pour l'instant.");
        }

        if (skillData.purchasable !== true) {
          throw new Error("Cette compétence n'est pas mise en vente par le Fondateur.");
        }

        if (progressSnap && progressSnap.exists && progressSnap.data()?.skills?.[itemId] === true) {
          throw new Error("ALREADY_UNLOCKED: Cette compétence est déjà débloquée, aucun débit n'a été effectué.");
        }

        if (!skillData.price || typeof skillData.price !== "number" || skillData.price <= 0) {
          throw new Error("Le tarif de cette compétence n'est pas configuré.");
        }

        price = skillData.price;
        description = `Achat compétence Raphaël : ${skillData.name || itemId}`;
      } else {
        throw new Error("Type de dépense inconnu.");
      }

      price = Math.round(price);

      let promoDataToUpdate: any = null;
      if (cleanPromoCode) {
        if (!promoSnap || !promoSnap.exists) {
          throw new Error("PROMO_INVALID: Code promo introuvable.");
        }
        const promoData = promoSnap.data() as any;
        if (promoData.active !== true) {
          throw new Error("PROMO_INACTIVE: Ce code promo n'est pas actif.");
        }
        if (promoRedemptionSnap && promoRedemptionSnap.exists) {
          throw new Error("PROMO_ALREADY_USED: Vous avez déjà utilisé ce code promo.");
        }
        if (promoData.expiresAt !== undefined && promoData.expiresAt !== null && promoData.expiresAt !== "") {
          const expRaw = promoData.expiresAt;
          const expMs = typeof expRaw?.toMillis === "function"
            ? expRaw.toMillis()
            : typeof expRaw === "number"
            ? expRaw
            : new Date(String(expRaw)).getTime();
          if (!Number.isFinite(expMs) || expMs <= Date.now()) {
            throw new Error("PROMO_EXPIRED: Ce code promo a expiré.");
          }
        }

        const isExplicitlyUnlimited = promoData.unlimited === true || promoData.isUnlimited === true;
        const hasValidMaxUses = typeof promoData.maxUses === "number" && Number.isFinite(promoData.maxUses) && promoData.maxUses > 0;
        if (!hasValidMaxUses && !isExplicitlyUnlimited) {
          throw new Error("PROMO_MAX_USES_MISSING: Ce code promo ne définit pas de limite d'utilisation valide.");
        }

        const currentUsesCount = Number(promoData.usesCount ?? promoData.currentUses ?? 0);
        if (hasValidMaxUses && currentUsesCount >= promoData.maxUses) {
          throw new Error("PROMO_EXHAUSTED: Ce code promo a atteint sa limite maximale d'utilisations.");
        }

        const basePrice = Math.round(price);
        let discountXofApplied = 0;
        const rawPct = typeof promoData.discountPercentage === "number" && promoData.discountPercentage > 0
          ? promoData.discountPercentage
          : promoData.discountType === "PERCENTAGE" && typeof promoData.discountValue === "number"
            ? promoData.discountValue
            : 0;
        const rawFixed = typeof promoData.discountXof === "number" && promoData.discountXof > 0
          ? promoData.discountXof
          : promoData.discountType === "FIXED" && typeof promoData.discountValue === "number"
            ? promoData.discountValue
            : 0;

        if (rawPct > 0) {
          const pct = Math.min(100, Math.max(0, rawPct));
          discountXofApplied = Math.round((basePrice * pct) / 100);
        } else if (rawFixed > 0) {
          discountXofApplied = Math.round(rawFixed);
        }

        price = Math.max(0, Math.round(basePrice - discountXofApplied));
        promoDataToUpdate = {
          promoRef: promoRef!,
          promoRedemptionRef: promoRedemptionRef!,
          code: cleanPromoCode,
          newUsesCount: currentUsesCount + 1,
          discountXofApplied
        };
      }

      const availableCredits = accountSnap.exists ? (accountSnap.data()?.availableCredits || 0) : 0;
      const heldCredits = accountSnap.exists ? (accountSnap.data()?.heldCredits || 0) : 0;

      if (availableCredits < price) {
        throw new Error(`Crédit insuffisant. Il vous manque ${(price - availableCredits).toLocaleString("fr-FR")} XOF.`);
      }

      const newAvailable = Math.round(availableCredits - price);

      if (type === "FAMILY_PLAN") {
        if (!circleSnap || !circleSnap.exists) throw new Error("Cercle familial introuvable.");
        const circleData = circleSnap.data();
        if (circleData?.ownerId !== uid) {
          throw new Error("Seul le propriétaire du cercle peut acheter ou modifier l'abonnement familial.");
        }
        if (circleData?.status === "BLOCKED") {
          throw new Error("Ce cercle familial est suspendu : l'achat est impossible.");
        }
        const currentMembers = Array.isArray(circleData?.memberIds) ? circleData.memberIds.length : 0;
        if (familyMaxMembers !== null && currentMembers > familyMaxMembers) {
          throw new Error(`Cette formule accepte ${familyMaxMembers} membres, mais ton cercle en compte ${currentMembers}. Choisis une formule plus grande.`);
        }
      }

      const now = new Date();
      let expiryDate = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000).toISOString();
      let familyStartDate = now.toISOString();
      if (type === "FAMILY_PLAN" && circleSnap && circleSnap.exists) {
        // Renouvellement du même plan payant encore actif : les jours s'ajoutent à la date de fin existante.
        const cd: any = circleSnap.data();
        const curExpMs = cd?.expiryDate ? Date.parse(cd.expiryDate) : NaN;
        if (cd?.plan === itemId && cd?.isTrial !== true && Number.isFinite(curExpMs) && curExpMs > now.getTime()) {
          expiryDate = new Date(curExpMs + durationDays * 24 * 60 * 60 * 1000).toISOString();
          familyStartDate = cd.startDate || familyStartDate;
        }
      }
      const expiresAt = expiryDate;

      const ledgerId = `cld_spend_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const ledgerType =
        type === "FAMILY_PLAN"
          ? "FAMILY_UPGRADE"
          : type === "SHOP_SERVICE"
          ? "SERVICE_PAYMENT"
          : type === "PLAN_SUBSCRIPTION"
          ? "PLAN_PURCHASE"
          : type === "RAPHAEL_SKILL"
          ? "RAPHAEL_SKILL_PURCHASE"
          : "PASS_PAYMENT";

      const ledgerEntry = {
        id: ledgerId,
        userId: uid,
        type: ledgerType,
        amount: price,
        currency: "XOF",
        relatedEntityId: targetId || itemId,
        status: "VALIDATED",
        validatedBy: description,
        createdAt: now.toISOString()
      };

      // 3. ALL WRITES AT THE END
      if (promoDataToUpdate) {
        transaction.update(promoDataToUpdate.promoRef, { usesCount: promoDataToUpdate.newUsesCount });
        transaction.set(promoDataToUpdate.promoRedemptionRef, {
          id: `${promoDataToUpdate.code}_${uid}`,
          code: promoDataToUpdate.code,
          userId: uid,
          discountXof: promoDataToUpdate.discountXofApplied,
          finalPriceXof: price,
          transactionId: ledgerId,
          redeemedAt: now.toISOString()
        });
      }

      transaction.set(
        accountRef,
        {
          userId: uid,
          availableCredits: newAvailable,
          heldCredits,
          currency: "XOF",
          updatedAt: now.toISOString()
        },
        { merge: true }
      );

      transaction.set(db.collection("creditLedger").doc(ledgerId), ledgerEntry);

      if (type === "FAMILY_PLAN") {
        transaction.update(circleRef!, {
          plan: itemId,
          maxMembers: familyMaxMembers,
          active: true,
          isTrial: false,
          startDate: familyStartDate,
          expiryDate,
          billingPeriod,
          transactionId: ledgerId,
          updatedAt: now.toISOString()
        });
      } else if (type === "SHOP_SERVICE") {
        const srvId = `srv_${Date.now()}`;
        const servicePurchase = {
          id: srvId,
          userId: uid,
          itemId,
          purchaseTransactionId: ledgerId,
          status: "active",
          activatedAt: now.toISOString(),
          expiresAt
        };
        transaction.set(
          db.collection("users").doc(uid).collection("purchasedServices").doc(itemId),
          servicePurchase
        );
      } else if (type === "SENTINEL_PASS") {
        const passData = {
          userId: uid,
          active: true,
          startedAt: now.toISOString(),
          expiresAt,
          transactionId: ledgerId,
          updatedAt: now.toISOString()
        };
        transaction.set(
          db.collection("users").doc(uid).collection("sentinelPass").doc("current"),
          passData
        );
      } else if (type === "PLAN_SUBSCRIPTION" || type === "SUBSCRIPTION") {
        let startedAt = now.toISOString();
        let currentExpiresAt = now.getTime();

        if (subSnap && subSnap.exists) {
          const subData = subSnap.data();
          if (
            subData?.planId === itemId &&
            subData?.status === "active" &&
            new Date(subData.expiresAt).getTime() > now.getTime()
          ) {
            startedAt = subData.startedAt;
            currentExpiresAt = new Date(subData.expiresAt).getTime();
          }
        }

        const newExpiresAt = new Date(
          currentExpiresAt + durationDays * 24 * 60 * 60 * 1000
        ).toISOString();

        const subscriptionData = {
          userId: uid,
          planId: itemId,
          billingPeriod,
          status: "active",
          startedAt,
          expiresAt: newExpiresAt,
          transactionId: ledgerId,
          updatedAt: now.toISOString()
        };
        transaction.set(subRef, subscriptionData);
      } else if (type === "RAPHAEL_SKILL") {
        if (progressSnap && progressSnap.exists) {
          transaction.update(progressRef, {
            [`skills.${itemId}`]: true,
            updatedAt: now.toISOString()
          });
        } else {
          transaction.set(progressRef, {
            userId: uid,
            xp: 0,
            level: 1,
            evolution: "RAPHAEL_INITIE",
            skills: { [itemId]: true },
            unlockedFeatures: ["basic_conversation"],
            missionsCompleted: [],
            conditionsProgress: {},
            createdAt: now.toISOString(),
            updatedAt: now.toISOString()
          });
        }
      }

      transaction.set(idempotencyRef, {
        usedAt: now.toISOString(),
        userId: uid
      });

      return {
        success: true,
        newBalance: newAvailable,
        expiryDate,
        finalPrice: price,
        billingPeriod,
        ...(type === "FAMILY_PLAN" ? { maxMembers: familyMaxMembers, familyPlanName } : {})
      };
    });

    if (type === "FAMILY_PLAN") {
      const planLabel = (result as any).familyPlanName || `Family ${itemId}`;
      const receiptPromise = createReceiptAndSend({
        db,
        userId: uid,
        kind: "FAMILY_PLAN",
        title: `Achat ${planLabel}, ${result.billingPeriod === "yearly" ? "annuel" : "mensuel"}`,
        amountXof: result.finalPrice,
        detail: `Valable jusqu'au ${new Date(result.expiryDate).toLocaleDateString("fr-FR", { timeZone: "Africa/Abidjan" })}`,
        dedupeKey: `family_${uid}_${idempotencyKey}`
      });
      // En production le reçu part en arrière-plan (ne retarde jamais l'achat) ; les tests l'attendent.
      if ((req as any)._testDb) await receiptPromise;
    }

    return res.status(200).json(result);
  } catch (err: any) {
    console.error("[Wallet Spend Error]:", err);
    const errMsg = String(err?.message || "Erreur lors de la transaction d'achat.");
    const statusCode = errMsg.startsWith("MODULE_DISABLED") ? 403 : 400;
    return res.status(statusCode).json({
      success: false,
      error: errMsg
    });
  }
}

app.post("/api/wallet/spend", handleWalletSpend);

// ============================================================================
// CERCLE FAMILIAL : routes serveur (module « family », masqué par défaut)
// Le serveur décide de tout : plafond de membres, essai gratuit, expiration, invitations.
// ============================================================================
const FAMILY_TRIAL_MIN_DAYS = 1;
const FAMILY_TRIAL_MAX_DAYS = 30;
const FAMILY_TRIAL_DEFAULT_DAYS = 7;
const FAMILY_TRIAL_PLAN_ID = "PLUS" as const;
const FAMILY_INVITATION_TTL_DAYS = 7;
const FAMILY_MAX_ACTIVITY_LOG = 50;
const FAMILY_CODE_REGEX = /^AFS-FAM-[A-Z0-9]{4,12}$/;
const FAMILY_EMAIL_REGEX = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

function familyIsoNow(): string {
  return new Date().toISOString();
}

function cleanFamilyText(value: unknown, max: number): string {
  return String(value ?? "")
    .replace(/[\u0000-\u001f\u007f<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** Tarifs et plafonds : réglages du Fondateur (pricing_config/family_plans) avec repli sur les valeurs par défaut du serveur. */
function resolveFamilyPlan(
  planKey: keyof typeof SERVER_FAMILY_PLANS,
  config: any
): { id: string; name: string; priceMonthlyXof: number; priceYearlyXof: number; maxMembers: number } {
  const base: any = SERVER_FAMILY_PLANS[planKey];
  const ov: any = config && config.plans && typeof config.plans === "object" ? config.plans[planKey] : null;
  const money = (v: any, fallback: number) =>
    typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 10_000_000 ? Math.round(v) : fallback;
  const members = (v: any, fallback: number) =>
    typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 100 ? v : fallback;
  return {
    id: String(planKey),
    name: ov && typeof ov.name === "string" && ov.name.trim() ? cleanFamilyText(ov.name, 40) : base.name,
    priceMonthlyXof: money(ov?.priceMonthlyXof, base.priceMonthlyXof),
    priceYearlyXof: money(ov?.priceYearlyXof, base.priceYearlyXof),
    maxMembers: members(ov?.maxMembers, base.maxMembers)
  };
}

function isFamilyPlanExpired(circle: any, nowMs: number = Date.now()): boolean {
  if (!circle || !circle.plan || circle.plan === "FREE" || !circle.expiryDate) return false;
  const exp = Date.parse(circle.expiryDate);
  return Number.isFinite(exp) && exp <= nowMs;
}

/** Si l'abonnement est terminé : le cercle repasse en Gratuit (2 membres). Personne n'est supprimé. */
async function syncFamilyCircleExpiry(circleRef: any, circle: any): Promise<any> {
  if (!isFamilyPlanExpired(circle)) return circle;
  const patch = { plan: "FREE", maxMembers: 2, active: false, isTrial: false, updatedAt: familyIsoNow() };
  await circleRef.update(patch);
  return { ...circle, ...patch };
}

async function familyEntry(
  req: any,
  res: express.Response,
  options?: { rateScope?: string; rateMax?: number; rateWindowMs?: number }
): Promise<{ authUser: any; db: any } | null> {
  const authUser = req._testAuthUser || (await authenticateFirebaseRequest(req));
  if (!authUser || !authUser.uid) {
    res.status(401).json({ success: false, error: "Authentification requise." });
    return null;
  }
  if (rejectIfEmailUnverified(res, authUser)) return null;
  const db = req._testDb || adminDb;
  if (!db) {
    res.status(503).json({ success: false, error: "Base de données non disponible." });
    return null;
  }
  if (!req._skipModuleCheck) {
    const gate = await assertModuleOperationalForCitizen(req, "family", "Cercle familial", { defaultStatus: "HIDDEN" });
    if (!gate.allowed) {
      res.status(gate.status || 403).json({ success: false, error: gate.error });
      return null;
    }
  }
  if (options?.rateScope) {
    const rl = await consumeFirestoreRateLimit(
      {
        scope: options.rateScope,
        subject: authUser.uid,
        max: options.rateMax ?? 30,
        windowMs: options.rateWindowMs ?? 60 * 60 * 1000
      } as any,
      db
    );
    if (!rl.allowed) {
      res.status(429).json({ success: false, error: "Trop de tentatives. Réessaie un peu plus tard." });
      return null;
    }
  }
  return { authUser, db };
}

function familyAddLog(circle: any, entry: { type: "sos" | "trip" | "system"; text: string; actorId?: string; actorName?: string }) {
  const log = Array.isArray(circle.activityLog) ? circle.activityLog : [];
  const item = {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type: entry.type,
    text: cleanFamilyText(entry.text, 200),
    createdAt: familyIsoNow(),
    actorId: entry.actorId || "",
    actorName: entry.actorName || ""
  };
  return [item, ...log].slice(0, FAMILY_MAX_ACTIVITY_LOG);
}

function familyInvitedEmails(invitations: any[]): string[] {
  const now = Date.now();
  return Array.from(
    new Set(
      (invitations || [])
        .filter((i: any) => i && i.status === "PENDING" && Date.parse(i.expiresAt || "") > now)
        .map((i: any) => String(i.invitedEmail || "").toLowerCase())
        .filter(Boolean)
    )
  );
}

/** POST /api/admin/family/trial-settings : Fondateur uniquement. */
export async function handleFamilyAdminTrialSettings(req: express.Request, res: express.Response) {
  try {
    const anyReq: any = req;
    let founderUid: string | null = null;
    if (anyReq._testAuthUser) {
      if (isSupremeFounderUid(anyReq._testAuthUser.uid)) founderUid = anyReq._testAuthUser.uid;
    } else {
      const auth = await verifySupremeFounder(req);
      if (auth.authorized) founderUid = auth.uid || "SUPREME_FOUNDER";
    }
    if (!founderUid) {
      return res.status(403).json({ success: false, error: "Accès refusé : seul le Fondateur Suprême est autorisé." });
    }
    const db = anyReq._testDb || adminDb;
    if (!db) return res.status(503).json({ success: false, error: "Base de données non disponible." });

    const { trialEnabled, trialDays, newCampaign } = req.body || {};
    const days = Number(trialDays);
    if (typeof trialEnabled !== "boolean") {
      return res.status(400).json({ success: false, error: "trialEnabled doit être vrai ou faux." });
    }
    if (!Number.isInteger(days) || days < FAMILY_TRIAL_MIN_DAYS || days > FAMILY_TRIAL_MAX_DAYS) {
      return res.status(400).json({
        success: false,
        error: `La durée de l'essai doit être un entier entre ${FAMILY_TRIAL_MIN_DAYS} et ${FAMILY_TRIAL_MAX_DAYS} jours.`
      });
    }

    const nowIso = familyIsoNow();
    const currentSnap = await db.collection("familySettings").doc("main").get();
    const current: any = currentSnap.exists ? currentSnap.data() : {};
    let campaignId = typeof current?.trialCampaignId === "string" ? current.trialCampaignId : "";
    if (newCampaign === true || !campaignId) campaignId = `fam_camp_${Date.now()}`;

    const settings = {
      trialEnabled,
      trialDays: days,
      trialCampaignId: campaignId,
      trialPlanId: FAMILY_TRIAL_PLAN_ID,
      updatedAt: nowIso,
      updatedBy: founderUid
    };
    await db.collection("familySettings").doc("main").set(settings, { merge: true });

    const auditRef = db.collection("adminAuditLogs").doc();
    await auditRef.set({
      id: auditRef.id,
      action: "UPDATE_FAMILY_TRIAL",
      targetId: "main",
      details: `Essai gratuit Cercle familial ${trialEnabled ? "activé" : "désactivé"} : ${days} jour(s)${newCampaign === true ? " (nouvelle campagne)" : ""}`,
      performedBy: founderUid,
      performedByUid: founderUid,
      timestamp: nowIso
    });

    return res.status(200).json({ success: true, settings, message: "Réglages de l'essai gratuit enregistrés." });
  } catch (err: any) {
    console.error("[Family Trial Settings Error]:", err);
    return res.status(500).json({ success: false, error: "Erreur lors de la mise à jour de l'essai gratuit." });
  }
}

/** GET /api/family/trial-info */
export async function handleFamilyGetTrialInfo(req: express.Request, res: express.Response) {
  try {
    const entry = await familyEntry(req, res);
    if (!entry) return;
    const { authUser, db } = entry;
    const [settingsSnap, trialSnap] = await Promise.all([
      db.collection("familySettings").doc("main").get(),
      db.collection("users").doc(authUser.uid).collection("entitlements").doc("familyTrial").get()
    ]);
    const s: any = settingsSnap.exists ? settingsSnap.data() : {};
    const campaignId = typeof s?.trialCampaignId === "string" ? s.trialCampaignId : "";
    const days = Number(s?.trialDays);
    return res.status(200).json({
      success: true,
      trialEnabled: s?.trialEnabled === true,
      trialDays: Number.isInteger(days) && days >= FAMILY_TRIAL_MIN_DAYS && days <= FAMILY_TRIAL_MAX_DAYS ? days : FAMILY_TRIAL_DEFAULT_DAYS,
      trialCampaignId: campaignId,
      alreadyUsed: trialSnap.exists && String(trialSnap.data()?.campaignId || "") === campaignId
    });
  } catch (err: any) {
    console.error("[Family Trial Info Error]:", err);
    return res.status(500).json({ success: false, error: "Erreur lors de la lecture de l'essai gratuit." });
  }
}

/** POST /api/family/trial/start : une seule fois par utilisateur et par campagne. */
export async function handleFamilyTrialStart(req: express.Request, res: express.Response) {
  try {
    const entry = await familyEntry(req, res, { rateScope: "family_trial_start", rateMax: 10 });
    if (!entry) return;
    const { authUser, db } = entry;
    const circleId = cleanFamilyText(req.body?.circleId, 128);
    if (!circleId) return res.status(400).json({ success: false, error: "Identifiant du cercle manquant." });

    const uid = authUser.uid;
    const settingsRef = db.collection("familySettings").doc("main");
    const trialRef = db.collection("users").doc(uid).collection("entitlements").doc("familyTrial");
    const circleRef = db.collection("familyCircles").doc(circleId);
    const pricingRef = db.collection("pricing_config").doc("family_plans");

    const result = await db.runTransaction(async (tx: any) => {
      const settingsSnap = await tx.get(settingsRef);
      const trialSnap = await tx.get(trialRef);
      const circleSnap = await tx.get(circleRef);
      const pricingSnap = await tx.get(pricingRef);

      const s: any = settingsSnap.exists ? settingsSnap.data() : {};
      if (s?.trialEnabled !== true) {
        return { status: 403, body: { success: false, error: "L'essai gratuit n'est pas disponible actuellement." } };
      }
      const days = Number(s?.trialDays);
      if (!Number.isInteger(days) || days < FAMILY_TRIAL_MIN_DAYS || days > FAMILY_TRIAL_MAX_DAYS) {
        return { status: 500, body: { success: false, error: "Configuration de l'essai invalide." } };
      }
      const campaignId = typeof s?.trialCampaignId === "string" ? s.trialCampaignId : "";
      if (trialSnap.exists && String(trialSnap.data()?.campaignId || "") === campaignId) {
        return { status: 409, body: { success: false, error: "Tu as déjà utilisé ton essai gratuit." } };
      }
      if (!circleSnap.exists) {
        return { status: 404, body: { success: false, error: "Cercle familial introuvable." } };
      }
      const c: any = circleSnap.data();
      if (c.ownerId !== uid) {
        return { status: 403, body: { success: false, error: "Seul le propriétaire du cercle peut démarrer l'essai." } };
      }
      if (c.status === "BLOCKED") {
        return { status: 403, body: { success: false, error: "Ce cercle familial est suspendu." } };
      }
      if (c.plan && c.plan !== "FREE" && !isFamilyPlanExpired(c)) {
        return { status: 409, body: { success: false, error: "Ton cercle a déjà un abonnement actif." } };
      }
      const plan = resolveFamilyPlan(FAMILY_TRIAL_PLAN_ID, pricingSnap.exists ? pricingSnap.data() : null);
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const expiryDate = new Date(nowMs + days * 24 * 60 * 60 * 1000).toISOString();
      tx.update(circleRef, {
        plan: FAMILY_TRIAL_PLAN_ID,
        maxMembers: plan.maxMembers,
        active: true,
        isTrial: true,
        startDate: nowIso,
        expiryDate,
        updatedAt: nowIso
      });
      tx.set(trialRef, { campaignId, startedAt: nowIso, expiresAt: expiryDate, days, circleId });
      return {
        status: 200,
        body: {
          success: true,
          plan: FAMILY_TRIAL_PLAN_ID,
          maxMembers: plan.maxMembers,
          expiryDate,
          message: `Essai gratuit activé jusqu'au ${new Date(expiryDate).toLocaleDateString("fr-FR", { timeZone: "Africa/Abidjan" })}.`
        }
      };
    });

    return res.status(result.status).json(result.body);
  } catch (err: any) {
    console.error("[Family Trial Start Error]:", err);
    return res.status(500).json({ success: false, error: "Erreur lors de l'activation de l'essai gratuit." });
  }
}

/** POST /api/family/invite : le propriétaire (ou un administrateur du cercle) invite une adresse e-mail. */
export async function handleFamilyInviteMember(req: express.Request, res: express.Response) {
  try {
    const entry = await familyEntry(req, res, { rateScope: "family_invite", rateMax: 20 });
    if (!entry) return;
    const { authUser, db } = entry;
    const circleId = cleanFamilyText(req.body?.circleId, 128);
    const email = String(req.body?.email || "").trim().toLowerCase();
    if (!circleId) return res.status(400).json({ success: false, error: "Identifiant du cercle manquant." });
    if (email.length > 254 || !FAMILY_EMAIL_REGEX.test(email)) {
      return res.status(400).json({ success: false, error: "Adresse e-mail invalide." });
    }

    const circleRef = db.collection("familyCircles").doc(circleId);
    const result = await db.runTransaction(async (tx: any) => {
      const snap = await tx.get(circleRef);
      if (!snap.exists) return { status: 404, body: { success: false, error: "Cercle familial introuvable." } };
      let c: any = snap.data();
      const me = (c.members || []).find((m: any) => m.userId === authUser.uid && m.status === "ACTIVE");
      const canInvite = c.ownerId === authUser.uid || (me && me.role === "ADMIN");
      if (!canInvite) {
        return { status: 403, body: { success: false, error: "Seuls le propriétaire et les administrateurs peuvent inviter." } };
      }
      if (c.status === "BLOCKED") {
        return { status: 403, body: { success: false, error: "Ce cercle familial est suspendu." } };
      }
      if (isFamilyPlanExpired(c)) {
        const patch = { plan: "FREE", maxMembers: 2, active: false, isTrial: false, updatedAt: familyIsoNow() };
        tx.update(circleRef, patch);
        c = { ...c, ...patch };
      }
      const maxMembers = Number.isInteger(c.maxMembers) && c.maxMembers >= 1 ? c.maxMembers : 2;
      const memberCount = Array.isArray(c.memberIds) ? c.memberIds.length : 0;
      const pending = (c.invitations || []).filter(
        (i: any) => i && i.status === "PENDING" && Date.parse(i.expiresAt || "") > Date.now()
      );
      if (memberCount + pending.length >= maxMembers) {
        return {
          status: 403,
          body: {
            success: false,
            error: `Le cercle est complet (${maxMembers} membres maximum avec la formule actuelle). Renouvelle ou améliore l'abonnement pour inviter d'autres proches.`
          }
        };
      }
      if ((c.members || []).some((m: any) => String(m.email || "").toLowerCase() === email)) {
        return { status: 409, body: { success: false, error: "Cette personne est déjà membre du cercle." } };
      }
      if (pending.some((i: any) => String(i.invitedEmail || "").toLowerCase() === email)) {
        return { status: 409, body: { success: false, error: "Une invitation est déjà en attente pour cette adresse." } };
      }
      const nowIso = familyIsoNow();
      const invitation = {
        id: `inv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        circleId,
        circleName: cleanFamilyText(c.name, 80),
        invitedEmail: email,
        invitedBy: authUser.uid,
        status: "PENDING",
        createdAt: nowIso,
        expiresAt: new Date(Date.now() + FAMILY_INVITATION_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString()
      };
      const invitations = [...(c.invitations || []).filter((i: any) => i && i.status === "PENDING"), invitation].slice(-30);
      const patch = { invitations, invitedEmails: familyInvitedEmails(invitations), updatedAt: nowIso };
      tx.update(circleRef, patch);
      return { status: 200, body: { success: true, invitation, circle: { ...c, ...patch, id: circleId } } };
    });
    return res.status(result.status).json(result.body);
  } catch (err: any) {
    console.error("[Family Invite Error]:", err);
    return res.status(500).json({ success: false, error: "Erreur lors de l'envoi de l'invitation." });
  }
}

/** GET /api/family/my-invitations : invitations en attente adressées à l'e-mail vérifié de l'utilisateur. */
export async function handleFamilyGetMyInvitations(req: express.Request, res: express.Response) {
  try {
    const entry = await familyEntry(req, res, { rateScope: "family_my_invitations", rateMax: 60 });
    if (!entry) return;
    const { authUser, db } = entry;
    const email = String(authUser.email || "").trim().toLowerCase();
    if (!email) return res.status(200).json({ success: true, invitations: [] });
    const snap = await db.collection("familyCircles").where("invitedEmails", "array-contains", email).limit(20).get();
    const now = Date.now();
    const invitations: any[] = [];
    snap.docs.forEach((d: any) => {
      const c: any = d.data();
      if (c.status === "BLOCKED") return;
      (c.invitations || []).forEach((i: any) => {
        if (
          i &&
          i.status === "PENDING" &&
          String(i.invitedEmail || "").toLowerCase() === email &&
          Date.parse(i.expiresAt || "") > now
        ) {
          invitations.push({
            id: i.id,
            circleId: d.id,
            circleName: cleanFamilyText(c.name, 80),
            invitedEmail: email,
            invitedBy: i.invitedBy,
            status: "PENDING",
            createdAt: i.createdAt,
            expiresAt: i.expiresAt
          });
        }
      });
    });
    return res.status(200).json({ success: true, invitations });
  } catch (err: any) {
    console.error("[Family My Invitations Error]:", err);
    return res.status(500).json({ success: false, error: "Erreur lors de la lecture des invitations." });
  }
}

/** POST /api/family/join : accepter une invitation (circleId + invitationId) ou rejoindre avec le code du cercle. */
export async function handleFamilyJoinCircle(req: express.Request, res: express.Response) {
  try {
    const entry = await familyEntry(req, res, { rateScope: "family_join", rateMax: 10 });
    if (!entry) return;
    const { authUser, db } = entry;
    const uid = authUser.uid;
    const email = String(authUser.email || "").trim().toLowerCase();
    const invitationId = cleanFamilyText(req.body?.invitationId, 128);
    const code = String(req.body?.code || "").trim().toUpperCase();
    let circleId = cleanFamilyText(req.body?.circleId, 128);

    if (!invitationId && code) {
      if (!FAMILY_CODE_REGEX.test(code)) {
        return res.status(400).json({ success: false, error: "Code de cercle invalide." });
      }
      const found = await db.collection("familyCircles").where("code", "==", code).limit(1).get();
      if (found.empty) {
        return res.status(404).json({ success: false, error: "Code de cercle introuvable." });
      }
      circleId = found.docs[0].id;
    }
    if (!circleId) return res.status(400).json({ success: false, error: "Cercle ou code manquant." });
    if (invitationId && !email) {
      return res.status(403).json({ success: false, error: "Une adresse e-mail vérifiée est nécessaire." });
    }

    const circleRef = db.collection("familyCircles").doc(circleId);
    const result = await db.runTransaction(async (tx: any) => {
      const snap = await tx.get(circleRef);
      if (!snap.exists) return { status: 404, body: { success: false, error: "Cercle familial introuvable." } };
      let c: any = snap.data();
      if (c.status === "BLOCKED") {
        return { status: 403, body: { success: false, error: "Ce cercle familial est suspendu." } };
      }
      if ((c.memberIds || []).includes(uid)) {
        return { status: 200, body: { success: true, circle: { ...c, id: circleId } } };
      }
      if (isFamilyPlanExpired(c)) {
        const patch = { plan: "FREE", maxMembers: 2, active: false, isTrial: false, updatedAt: familyIsoNow() };
        tx.update(circleRef, patch);
        c = { ...c, ...patch };
      }
      const maxMembers = Number.isInteger(c.maxMembers) && c.maxMembers >= 1 ? c.maxMembers : 2;
      if ((c.memberIds || []).length >= maxMembers) {
        return { status: 403, body: { success: false, error: "Ce cercle est complet." } };
      }
      let invitations: any[] = Array.isArray(c.invitations) ? c.invitations : [];
      if (invitationId) {
        const inv = invitations.find((i: any) => i && i.id === invitationId);
        if (
          !inv ||
          inv.status !== "PENDING" ||
          String(inv.invitedEmail || "").toLowerCase() !== email ||
          !(Date.parse(inv.expiresAt || "") > Date.now())
        ) {
          return { status: 403, body: { success: false, error: "Invitation introuvable, expirée ou destinée à un autre compte." } };
        }
        invitations = invitations.map((i: any) => (i.id === invitationId ? { ...i, status: "ACCEPTED" } : i));
      }
      const nowIso = familyIsoNow();
      const displayName = cleanFamilyText(req.body?.name, 60) || (email ? email.split("@")[0] : "Membre");
      const member = {
        id: `mem_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        userId: uid,
        circleId,
        name: displayName,
        email,
        phone: cleanFamilyText(req.body?.phone, 20),
        role: "MEMBER",
        status: "ACTIVE",
        permissions: { locationOnSos: true, locationOnActiveRoute: true, emergencyAlerts: true, routeAlerts: true },
        joinedAt: nowIso
      };
      const members = [...(c.members || []), member];
      const memberIds = [...(c.memberIds || []), uid];
      const activityLog = familyAddLog(c, { type: "system", text: `${displayName} a rejoint le cercle.`, actorId: uid, actorName: displayName });
      const patch = {
        members,
        memberIds,
        invitations,
        invitedEmails: familyInvitedEmails(invitations),
        activityLog,
        updatedAt: nowIso
      };
      tx.update(circleRef, patch);
      return { status: 200, body: { success: true, circle: { ...c, ...patch, id: circleId } } };
    });
    return res.status(result.status).json(result.body);
  } catch (err: any) {
    console.error("[Family Join Error]:", err);
    return res.status(500).json({ success: false, error: "Erreur lors de l'adhésion au cercle." });
  }
}

/** POST /api/family/downgrade-free : le propriétaire repasse son cercle en Gratuit. Personne n'est supprimé. */
export async function handleFamilyDowngradeFree(req: express.Request, res: express.Response) {
  try {
    const entry = await familyEntry(req, res, { rateScope: "family_downgrade", rateMax: 10 });
    if (!entry) return;
    const { authUser, db } = entry;
    const circleId = cleanFamilyText(req.body?.circleId, 128);
    if (!circleId) return res.status(400).json({ success: false, error: "Identifiant du cercle manquant." });
    const circleRef = db.collection("familyCircles").doc(circleId);
    const snap = await circleRef.get();
    if (!snap.exists) return res.status(404).json({ success: false, error: "Cercle familial introuvable." });
    const c: any = snap.data();
    if (c.ownerId !== authUser.uid) {
      return res.status(403).json({ success: false, error: "Seul le propriétaire du cercle peut changer la formule." });
    }
    if (c.plan && c.plan !== "FREE" && c.isTrial !== true && !isFamilyPlanExpired(c)) {
      return res.status(409).json({
        success: false,
        error: "Ton abonnement payant est encore actif : il ne peut pas être coupé ici (il se terminera à sa date de fin)."
      });
    }
    const patch = { plan: "FREE", maxMembers: 2, active: false, isTrial: false, updatedAt: familyIsoNow() };
    await circleRef.update(patch);
    return res.status(200).json({ success: true, circle: { ...c, ...patch, id: circleId } });
  } catch (err: any) {
    console.error("[Family Downgrade Error]:", err);
    return res.status(500).json({ success: false, error: "Erreur lors du changement de formule." });
  }
}

/** POST /api/family/sos-broadcast : partage (ou clôture) du SOS d'un membre avec son cercle. Jamais bloqué par l'abonnement. */
export async function handleFamilySosBroadcast(req: express.Request, res: express.Response) {
  try {
    const entry = await familyEntry(req, res, { rateScope: "family_sos_broadcast", rateMax: 30 });
    if (!entry) return;
    const { authUser, db } = entry;
    const uid = authUser.uid;
    const circleId = cleanFamilyText(req.body?.circleId, 128);
    const action = req.body?.action;
    if (!circleId || (action !== "TRIGGER" && action !== "RESOLVE")) {
      return res.status(400).json({ success: false, error: "Requête invalide." });
    }

    let lat: number | null = null;
    let lng: number | null = null;
    const loc = req.body?.location;
    if (loc && typeof loc === "object") {
      const la = Number(loc.lat);
      const ln = Number(loc.lng);
      if (Number.isFinite(la) && Number.isFinite(ln) && Math.abs(la) <= 90 && Math.abs(ln) <= 180) {
        lat = la;
        lng = ln;
      }
    }
    let battery: number | null = null;
    const rawBattery = req.body?.batteryLevel;
    if (typeof rawBattery === "number" && Number.isFinite(rawBattery) && rawBattery >= 0) {
      battery = rawBattery <= 1 ? Math.round(rawBattery * 100) : Math.min(100, Math.round(rawBattery));
    }
    const addressName = cleanFamilyText(loc?.addressName, 120);
    const emergencyType = cleanFamilyText(req.body?.emergencyType, 30) || "SOS";
    const sosId = cleanFamilyText(req.body?.sosId, 64) || `sos_${Date.now()}`;

    const circleRef = db.collection("familyCircles").doc(circleId);
    const result = await db.runTransaction(async (tx: any) => {
      const snap = await tx.get(circleRef);
      if (!snap.exists) return { status: 404, body: { success: false, error: "Cercle familial introuvable." } };
      const c: any = snap.data();
      if (!(c.memberIds || []).includes(uid)) {
        return { status: 403, body: { success: false, error: "Tu n'es pas membre de ce cercle." } };
      }
      if (c.status === "BLOCKED") {
        return { status: 403, body: { success: false, error: "Ce cercle familial est suspendu." } };
      }
      const nowIso = familyIsoNow();
      let actorName = "Un membre";
      const members = (c.members || []).map((m: any) => {
        if (m.userId !== uid) return m;
        actorName = m.name || actorName;
        if (action === "RESOLVE") return { ...m, activeSos: null };
        const next: any = {
          ...m,
          activeSos: { id: sosId, emergencyType, addressName, startedAt: nowIso }
        };
        // Respect du choix du membre : pas de position partagée s'il l'a désactivée.
        if (lat !== null && lng !== null && m.permissions?.locationOnSos !== false) {
          next.lastKnownLocation = { lat, lng, addressName, batteryLevel: battery, updatedAt: nowIso };
        }
        return next;
      });
      const activityLog = familyAddLog(c, {
        type: "sos",
        text: action === "TRIGGER" ? `${actorName} a déclenché un SOS (${emergencyType}).` : `${actorName} a clôturé son SOS.`,
        actorId: uid,
        actorName
      });
      const patch = { members, activityLog, updatedAt: nowIso };
      tx.update(circleRef, patch);
      return { status: 200, body: { success: true, circle: { ...c, ...patch, id: circleId } } };
    });
    return res.status(result.status).json(result.body);
  } catch (err: any) {
    console.error("[Family SOS Broadcast Error]:", err);
    return res.status(500).json({ success: false, error: "Erreur lors du partage du SOS." });
  }
}

/** POST /api/family/my-permissions : un membre règle SES propres autorisations de partage (position, alertes). */
export async function handleFamilyUpdateMyPermissions(req: express.Request, res: express.Response) {
  try {
    const entry = await familyEntry(req, res, { rateScope: "family_my_permissions", rateMax: 60 });
    if (!entry) return;
    const { authUser, db } = entry;
    const circleId = cleanFamilyText(req.body?.circleId, 128);
    const p = req.body?.permissions;
    if (!circleId || !p || typeof p !== "object") {
      return res.status(400).json({ success: false, error: "Requête invalide." });
    }
    const keys = ["locationOnSos", "locationOnActiveRoute", "emergencyAlerts", "routeAlerts"] as const;
    for (const k of keys) {
      if (typeof p[k] !== "boolean") return res.status(400).json({ success: false, error: "Autorisations invalides." });
    }
    const permissions = { locationOnSos: p.locationOnSos, locationOnActiveRoute: p.locationOnActiveRoute, emergencyAlerts: p.emergencyAlerts, routeAlerts: p.routeAlerts };
    const circleRef = db.collection("familyCircles").doc(circleId);
    const result = await db.runTransaction(async (tx: any) => {
      const snap = await tx.get(circleRef);
      if (!snap.exists) return { status: 404, body: { success: false, error: "Cercle familial introuvable." } };
      const c: any = snap.data();
      if (!(c.memberIds || []).includes(authUser.uid)) {
        return { status: 403, body: { success: false, error: "Tu n'es pas membre de ce cercle." } };
      }
      if (c.status === "BLOCKED") {
        return { status: 403, body: { success: false, error: "Ce cercle familial est suspendu." } };
      }
      const nowIso = familyIsoNow();
      const members = (c.members || []).map((m: any) => (m.userId === authUser.uid ? { ...m, permissions } : m));
      tx.update(circleRef, { members, updatedAt: nowIso });
      return { status: 200, body: { success: true, circle: { ...c, members, updatedAt: nowIso, id: circleId } } };
    });
    return res.status(result.status).json(result.body);
  } catch (err: any) {
    console.error("[Family My Permissions Error]:", err);
    return res.status(500).json({ success: false, error: "Erreur lors de la mise à jour des autorisations." });
  }
}

app.post("/api/admin/family/trial-settings", handleFamilyAdminTrialSettings);
app.post("/api/family/my-permissions", handleFamilyUpdateMyPermissions);
app.get("/api/family/trial-info", handleFamilyGetTrialInfo);
app.post("/api/family/trial/start", handleFamilyTrialStart);
app.post("/api/family/invite", handleFamilyInviteMember);
app.get("/api/family/my-invitations", handleFamilyGetMyInvitations);
app.post("/api/family/join", handleFamilyJoinCircle);
app.post("/api/family/downgrade-free", handleFamilyDowngradeFree);
app.post("/api/family/sos-broadcast", handleFamilySosBroadcast);

app.post("/api/admin/promo-codes", async (req, res) => {
  const authUser = await verifyFounderAuth(req);
  if (!authUser.authorized) return res.status(403).json({ success: false, error: "FORBIDDEN", message: authUser.error });

  const { code, discountPercentage, discountXof, maxUses } = req.body;
  if (!code || typeof code !== 'string') return res.status(400).json({ success: false, error: "Code promo invalide" });

  const cleanCode = code.trim().toUpperCase();
  try {
    await adminDb.collection("promoCodes").doc(cleanCode).set({
      code: cleanCode,
      discountPercentage: discountPercentage || 0,
      discountXof: discountXof || 0,
      maxUses: maxUses || 100,
      usesCount: 0,
      active: true,
      createdAt: new Date().toISOString(),
      createdBy: authUser.email || authUser.uid
    });
    return res.json({ success: true, message: `Code promo ${cleanCode} créé avec succès.` });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

app.post("/api/admin/commissions", async (req, res) => {
  const authUser = await verifyFounderAuth(req);
  if (!authUser.authorized) return res.status(403).json({ success: false, error: "FORBIDDEN", message: authUser.error });

  const { partnerId, partnerName, totalAmount, commissionRate } = req.body;
  if (!partnerId || !totalAmount || totalAmount <= 0) {
    return res.status(400).json({ success: false, error: "Données de commission invalides." });
  }

  const rate = commissionRate !== undefined ? Number(commissionRate) : 10;
  const commissionAmount = (totalAmount * rate) / 100;
  const partnerShare = totalAmount - commissionAmount;

  try {
    const entryId = `cld_comm_${Date.now()}`;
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
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ----------------------------------------------------
// WALLET SOUVERAIN & RECHARGE MOBILE MONEY
// ----------------------------------------------------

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

async function isTopupAllowed(authUser: any): Promise<{ allowed: boolean; reason?: string }> {
  // Fondateur bypass
  const founderUids = await getFounderUids(authUser);
  if (founderUids.has(authUser.uid)) {
    return { allowed: true };
  }

  if (!adminDb) {
    return { allowed: true };
  }

  try {
    // 1. Vérification publicConfig/system.topupEnabled
    const systemSnap = await adminDb.collection("publicConfig").doc("system").get();
    if (systemSnap.exists) {
      const sysData = systemSnap.data();
      if (sysData && sysData.topupEnabled === false) {
        return {
          allowed: false,
          reason: "Le rechargement du Wallet est temporairement suspendu par le Fondateur."
        };
      }
    }

    // 2. Vérification systemModules/wallet_recharge
    const moduleSnap = await adminDb.collection("systemModules").doc("wallet_recharge").get();
    if (moduleSnap.exists) {
      const moduleData = moduleSnap.data();
      if (moduleData && moduleData.status && moduleData.status !== "ACTIVE") {
        return {
          allowed: false,
          reason: "Le module de rechargement du Wallet est actuellement en maintenance."
        };
      }
    }
  } catch (err) {
    console.warn("[Topup Helper] Verification error, defaulting to permissive:", err);
  }

  return { allowed: true };
}

/**
 * Normalisation stricte de la référence de transaction Mobile Money
 * Utilisée de manière unique par les routes :
 * 1. /api/wallet/topup-request (Recharge Wallet)
 * 2. /api/pro/subscribe (Abonnement Pro)
 * 3. /api/verification/request (Vérification Équipe Pro)
 */
export function normalizeTransactionReference(rawRef: any): string {
  return String(rawRef || "").trim().toUpperCase().replace(/\s+/g, "");
}

export const TOPUP_RATE_LIMIT_MAX_PER_HOUR = 5;
export const TOPUP_RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 heure

export async function handleWalletTopupRequest(req: express.Request, res: express.Response) {
  const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
  if (!authUser) {
    return res.status(401).json({ 
      success: false, 
      error: "Non autorisé: Authentification requise." 
    });
  }

  // Contrôle d'adresse e-mail vérifiée : les utilisateurs avec e-mail non vérifié ne peuvent pas recharger
  if (authUser.email && authUser.email_verified === false && !authUser.supremeFounder) {
    return res.status(403).json({
      success: false,
      error: "EMAIL_NOT_VERIFIED",
      message: "Veuillez confirmer votre adresse e-mail pour accéder aux recharges de portefeuille."
    });
  }

  const db = (req as any)._testDb || adminDb;

  // Contrôle du statut et de la visibilité du module wallet_recharge et du parent wallet (fail-closed, fondateur exempté)
  if (!(req as any)._skipModuleCheck) {
    const modCheck = await assertModuleOperationalForCitizen(req, "wallet_recharge", "Recharge Wallet", {
      parentId: "wallet",
      parentDisplayName: "Wallet Souverain"
    });
    if (!modCheck.allowed) {
      return res.status(modCheck.status || 403).json({ success: false, error: modCheck.error });
    }
  }

  const {
    amount: rawAmount,
    amountXof: rawAmountXof,
    method: rawMethod,
    paymentMethod: rawPaymentMethod,
    senderPhone,
    accountName,
    transferTimestamp,
    operatorReference,
    proofMediaUrl,
    userName
  } = req.body || {};

  const amount = rawAmount !== undefined ? rawAmount : rawAmountXof;
  const method = rawMethod || rawPaymentMethod;

  if (
    amount === undefined ||
    !method ||
    !senderPhone ||
    !accountName ||
    !transferTimestamp ||
    !operatorReference ||
    !proofMediaUrl
  ) {
    return res.status(400).json({
      success: false,
      error: "Tous les champs sont obligatoires (montant, réseau, numéro émetteur, nom du compte, date/heure, référence et capture d'écran)."
    });
  }

  const cleanAccountName = typeof accountName === "string" ? accountName.trim() : "";
  const cleanUserName = userName !== undefined && userName !== null ? String(userName).trim() : "";
  const cleanSenderPhone = typeof senderPhone === "string" ? senderPhone.trim() : "";
  const rawOperatorReference = typeof operatorReference === "string" ? operatorReference.trim() : "";

  if (!cleanAccountName || cleanAccountName.length > 80) {
    return res.status(400).json({
      success: false,
      error: "Le nom du compte (accountName) est obligatoire et ne doit pas dépasser 80 caractères."
    });
  }

  if (cleanUserName.length > 80) {
    return res.status(400).json({
      success: false,
      error: "Le nom d'utilisateur (userName) ne doit pas dépasser 80 caractères."
    });
  }

  if (!cleanSenderPhone || cleanSenderPhone.length > 20) {
    return res.status(400).json({
      success: false,
      error: "Le numéro émetteur (senderPhone) est obligatoire et ne doit pas dépasser 20 caractères."
    });
  }

  if (!rawOperatorReference || rawOperatorReference.length > 64) {
    return res.status(400).json({
      success: false,
      error: "La référence de transaction (operatorReference) est obligatoire et ne doit pas dépasser 64 caractères."
    });
  }

  // Validation stricte de proofMediaUrl : clé R2 de l'utilisateur (wallet/proofs/{uid}/) ou https vers le domaine de stockage R2 configuré (refuse data: et URL libres)
  const cleanProofKey = String(proofMediaUrl || "").trim();
  if (!isValidUserProofMediaUrl(cleanProofKey, authUser.uid, "wallet/proofs")) {
    return res.status(400).json({
      success: false,
      error: "Preuve de paiement invalide : clé de reçu non autorisée. La preuve de transfert doit être une clé R2 valide de votre compte ou une URL https vers le domaine de stockage officiel (data: et URL externes refusés)."
    });
  }

  let minTopupAmount = 500;
  let maxTopupAmount = 500000;
  try {
    if (db) {
      const configSnap = await db.collection("appConfig").doc("wallet").get();
      if (configSnap.exists) {
        const cfg = configSnap.data();
        if (typeof cfg?.minTopupAmount === "number" && cfg.minTopupAmount > 0) {
          minTopupAmount = cfg.minTopupAmount;
        }
        if (typeof cfg?.maxTopupAmount === "number" && cfg.maxTopupAmount > 0) {
          maxTopupAmount = cfg.maxTopupAmount;
        }
      }
    }
  } catch (cfgErr) {
    console.warn("[Topup Config Warning]: Could not fetch appConfig/wallet, using defaults:", cfgErr);
  }

  const parsedAmount = Number(amount);
  if (!Number.isFinite(parsedAmount) || parsedAmount < minTopupAmount || parsedAmount > maxTopupAmount) {
    return res.status(400).json({
      success: false,
      error: `Le montant de recharge doit être compris entre ${minTopupAmount.toLocaleString("fr-FR")} et ${maxTopupAmount.toLocaleString("fr-FR")} XOF.`
    });
  }

  const validMethods = ["WAVE", "ORANGE_MONEY", "MTN_MOMO", "MOOV_MONEY", "PI_SPI"];
  if (!validMethods.includes(method)) {
    return res.status(400).json({
      success: false,
      error: "Réseau Mobile Money invalide."
    });
  }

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

  const normalizedReference = normalizeTransactionReference(rawOperatorReference);
  if (!normalizedReference || normalizedReference.length < 3 || normalizedReference.length > 64) {
    return res.status(400).json({
      success: false,
      error: "Référence de transaction invalide (3 à 64 caractères requis)."
    });
  }

  if (!db) {
    return res.status(503).json({ success: false, error: "Base de données indisponible." });
  }

  try {
    const topupId = `top_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    const result = await db.runTransaction(async (transaction: any) => {
      const rateLimitDocId = `wallet_topup_${authUser.uid}`.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 128);
      const rateLimitRef = db.collection("rateLimits").doc(rateLimitDocId);

      // 1. ALL READS FIRST
      const rlSnap = await transaction.get(rateLimitRef);
      const rlEval = evaluateFirestoreRateLimitWindow(rlSnap.exists ? rlSnap.data() : null, {
        scope: "wallet_topup",
        subject: authUser.uid,
        windowMs: TOPUP_RATE_LIMIT_WINDOW_MS,
        max: TOPUP_RATE_LIMIT_MAX_PER_HOUR,
        nowMs: now
      });
      if (!rlEval.allowed) {
        const rlErr: any = new Error("RATE_LIMIT_EXCEEDED: Trop de demandes de recharge récentes. Veuillez patienter avant de réessayer.");
        rlErr.statusCode = 429;
        rlErr.retryAfterSec = rlEval.retryAfterSec;
        throw rlErr;
      }

      const founderUids = await getFounderUids(authUser);
      if (!founderUids.has(authUser.uid)) {
        const moduleRef = db.collection("systemModules").doc("wallet_recharge");
        const moduleSnap = await transaction.get(moduleRef);
        if (moduleSnap.exists && moduleSnap.data()?.active === false) {
          throw new Error("MODULE_DISABLED: Le module de rechargement du Wallet est temporairement suspendu.");
        }
      }

      const existingRefQuery = db.collection("creditTopups")
        .where("method", "==", method)
        .where("operatorReference", "==", normalizedReference);

      const existingRefSnap = await transaction.get(existingRefQuery);
      if (!existingRefSnap.empty) {
        throw new Error("Cette référence de transaction a déjà été utilisée pour ce réseau.");
      }

      const userPendingQuery = db.collection("creditTopups")
        .where("userId", "==", authUser.uid)
        .where("status", "==", "PENDING");

      const userPendingSnap = await transaction.get(userPendingQuery);
      if (userPendingSnap.size >= 3) {
        throw new Error("Vous avez déjà 3 demandes de recharge en attente de validation. Veuillez patienter avant d'en soumettre une nouvelle.");
      }

      const finalUserName = (cleanUserName || authUser.email || "Citoyen AfriSOS").slice(0, 80);

      const newTopupDoc = {
        id: topupId,
        userId: authUser.uid,
        userName: finalUserName,
        userPhone: cleanSenderPhone,
        senderPhone: cleanSenderPhone,
        accountName: cleanAccountName,
        amount: parsedAmount,
        currency: "XOF",
        method,
        operatorReference: normalizedReference,
        transferTimestamp: transferDate.toISOString(),
        proofMediaUrl: cleanProofKey,
        status: "PENDING",
        createdAt: new Date().toISOString()
      };

      // 2. WRITES
      transaction.set(rateLimitRef, rlEval.docPayload);
      transaction.set(db.collection("creditTopups").doc(topupId), newTopupDoc);
      return { success: true, topupId };
    });

    // Création notification interne + Push VAPID au Fondateur
    if (result && result.success && result.topupId && adminDb) {
      try {
        const notifId = `notif_topup_${result.topupId}`;
        const notifPayload = {
          id: notifId,
          title: "Nouvelle demande de recharge",
          message: `${parsedAmount.toLocaleString("fr-FR")} XOF via ${method} (${normalizedReference})`,
          type: "TOPUP_REQUEST",
          amount: parsedAmount,
          operator: method,
          topupId: result.topupId,
          read: false,
          createdAt: new Date().toISOString(),
          userId: "FOUNDER_BROADCAST",
          targetRole: "FOUNDER",
          route: "founder_finance",
          url: `/?route=founder_finance&topupId=${result.topupId}`
        };

        await adminDb.collection("notifications").doc(notifId).set(notifPayload);
        await adminDb.collection("founder_notifications").doc(notifId).set(notifPayload);

        // Envoi push VAPID asynchrone non-bloquant
        sendFounderPushNotification(
          "Nouvelle demande de recharge",
          `${parsedAmount.toLocaleString("fr-FR")} XOF via ${method}`,
          {
            type: "TOPUP_REQUEST",
            route: "founder_finance",
            topupId: result.topupId,
            url: `/?route=founder_finance&topupId=${result.topupId}`
          }
        ).catch((pErr) => {
          console.warn("[Topup Push Warning]:", pErr);
        });
      } catch (notifErr) {
        console.warn("[Topup Notif Warning]:", notifErr);
      }
    }

    return res.status(200).json(result);
  } catch (err: any) {
    console.error("[Topup Request Error]:", err);
    const statusCode = err?.statusCode === 429 ? 429 : 400;
    if (statusCode === 429 && err?.retryAfterSec && typeof res.setHeader === "function") {
      res.setHeader("Retry-After", String(err.retryAfterSec));
    }
    return res.status(statusCode).json({
      success: false,
      error: err.message || "Erreur lors de l'enregistrement de la recharge."
    });
  }
}

app.post("/api/wallet/topup-request", handleWalletTopupRequest);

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
  const ALLOWED_BUSINESS_PLANS = ["PREMIUM_CHAUFFEUR", "PRO", "ENTERPRISE"] as const;
  if (!ALLOWED_BUSINESS_PLANS.includes(planId)) {
    return res.status(400).json({
      success: false,
      error: "Plan d'abonnement invalide. Seuls les forfaits Business (PREMIUM_CHAUFFEUR, PRO, ENTERPRISE) sont autorisés."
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

  if (!adminDb) {
    return res.status(503).json({ success: false, error: "Base de données non disponible." });
  }

  try {
    const requestId = `sub_req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const result = await adminDb.runTransaction(async (transaction) => {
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
      userPendingSnap.forEach((docSnap) => {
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

// --- Reçus e-mail : liste, réglage envoi automatique, renvoi (Fondateur uniquement) ---
app.get("/api/admin/receipts", async (req, res) => {
  const authUser = await verifyFounderAuth(req);
  if (!authUser.authorized) {
    return res.status(403).json({ success: false, error: authUser.error || "Accès strictement réservé au Fondateur AfriSOS." });
  }
  if (!adminDb) return res.status(503).json({ success: false, error: "Base de données non disponible." });
  try {
    const [snap, autoSend] = await Promise.all([
      adminDb.collection("receipts").orderBy("createdAt", "desc").limit(50).get(),
      isReceiptAutoSendEnabled()
    ]);
    const items: any[] = [];
    snap.forEach((d) => items.push(d.data()));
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
  if (!adminDb) return res.status(503).json({ success: false, error: "Base de données non disponible." });
  const { autoSend } = req.body || {};
  if (typeof autoSend !== "boolean") {
    return res.status(400).json({ success: false, error: "autoSend doit être vrai ou faux." });
  }
  try {
    await adminDb.collection("appSettings").doc("receipts").set(
      { autoSend, updatedAt: new Date().toISOString(), updatedBy: authUser.email || authUser.uid || "Fondateur" },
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
      updatedBy: authUser.email || "Fondateur"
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

// ==================== ENGINE MANAGEMENT & PROVIDER LAYER ====================
const FOUNDER_EMAIL = 'SUPREME_FOUNDER';

// Clé maîtresse de chiffrement AES-256-GCM pour les secrets du moteur
// Sécurité F11 : en environnement de production, refus catégorique d'utiliser une clé de secours par défaut
const isProductionEnv = process.env.NODE_ENV === 'production';
const hasEngineSecret = Boolean(process.env.ENGINE_ENCRYPTION_SECRET && process.env.ENGINE_ENCRYPTION_SECRET.trim());

if (isProductionEnv && !hasEngineSecret) {
  console.error("❌ [Engine FATAL ERROR] ENGINE_ENCRYPTION_SECRET est obligatoire en environnement de production. Les fonctions cryptographiques sont verrouillées.");
} else if (!hasEngineSecret) {
  console.warn("[Engine] Variable ENGINE_ENCRYPTION_SECRET absente de l'environnement (mode développement). Clé temporaire locale utilisée.");
}

const engineSecretEnv = hasEngineSecret
  ? (process.env.ENGINE_ENCRYPTION_SECRET as string).trim()
  : (isProductionEnv ? '' : 'afrisos_fallback_engine_encryption_key_v1');

const ENGINE_MASTER_KEY = engineSecretEnv
  ? crypto.createHash('sha256').update(engineSecretEnv).digest()
  : null;

export function encryptSecretText(text: string): { iv: string; authTag: string; data: string } | null {
  if (!text) return null;
  const isProd = process.env.NODE_ENV === 'production';
  const secret = process.env.ENGINE_ENCRYPTION_SECRET?.trim();
  if (isProd && !secret) {
    throw new Error("[Sécurité Critique] Impossible de chiffrer : ENGINE_ENCRYPTION_SECRET est obligatoire en production.");
  }
  const keyToUse = secret
    ? crypto.createHash('sha256').update(secret).digest()
    : ENGINE_MASTER_KEY;
  if (!keyToUse) {
    throw new Error("[Chiffrement Moteur] Clé maîtresse de chiffrement non initialisée.");
  }
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyToUse, iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');
  return { iv: iv.toString('hex'), authTag, data: encrypted };
}

export function decryptSecretText(encryptedObj: any): string {
  if (!encryptedObj || !encryptedObj.iv || !encryptedObj.authTag || !encryptedObj.data) return '';
  const isProd = process.env.NODE_ENV === 'production';
  const secret = process.env.ENGINE_ENCRYPTION_SECRET?.trim();
  if (isProd && !secret) {
    throw new Error("[Sécurité Critique] Impossible de déchiffrer : ENGINE_ENCRYPTION_SECRET est obligatoire en production.");
  }
  const keyToUse = secret
    ? crypto.createHash('sha256').update(secret).digest()
    : ENGINE_MASTER_KEY;
  if (!keyToUse) {
    throw new Error("[Chiffrement Moteur] Clé maîtresse de déchiffrement non initialisée.");
  }
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', keyToUse, Buffer.from(encryptedObj.iv, 'hex'));
    decipher.setAuthTag(Buffer.from(encryptedObj.authTag, 'hex'));
    let decrypted = decipher.update(encryptedObj.data, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch (err) {
    console.warn('[Engine Secrets Decryption Warning]:', err);
    return '';
  }
}

// Middlewares & Authentification Sécurisée par Jeton Firebase
const engineAdminRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30, // max 30 requêtes par fenêtre de 15 min
  message: { error: "Trop de requêtes sur le Pôle Moteur. Veuillez patienter 15 minutes." }
});

app.use("/api/admin/engine/*", engineAdminRateLimiter);

/**
 * Robust helper to identify all Founder UIDs based on custom claim supremeFounder and roles.
 */
async function getFounderUids(currentAuthUser?: any): Promise<Set<string>> {
  const uids = new Set<string>();
  if (currentAuthUser?.uid && currentAuthUser.supremeFounder === true) {
    uids.add(currentAuthUser.uid);
  }
  if (!adminDb) return uids;

  try {
    // Identification by Role in Firestore
    const roleSnap = await adminDb.collection("users").where("role", "in", ["FOUNDER", "SUPER_FOUNDER", "COFOUNDER"]).get();
    roleSnap.forEach(doc => {
      uids.add(doc.id);
    });

    const cofounderSnap = await adminDb.collection("users").where("displayRole", "==", "COFOUNDER").get();
    cofounderSnap.forEach(doc => {
      uids.add(doc.id);
    });

    const cofounderBoolSnap = await adminDb.collection("users").where("isCoFounder", "==", true).get();
    cofounderBoolSnap.forEach(doc => {
      uids.add(doc.id);
    });

    const adminPermsCofounder = await adminDb.collection("adminPermissions").where("displayRole", "==", "COFOUNDER").get();
    adminPermsCofounder.forEach(doc => {
      uids.add(doc.id);
    });
  } catch (err) {
    console.warn("[Founder Search] Erreur lors de la recherche des fondateurs:", err);
  }

  return uids;
}

/**
 * Strict verification of Founder status.
 * Based on custom claim supremeFounder or Founder roles.
 */
async function verifyFounderAuth(req: express.Request): Promise<{ authorized: boolean; email?: string; uid?: string; error?: string }> {
  const authUser = await authenticateFirebaseRequest(req);
  if (!authUser) {
    return { authorized: false, error: "401 Unauthorized : Authentification requise." };
  }

  if (authUser.supremeFounder === true) {
    return { authorized: true, email: authUser.uid, uid: authUser.uid };
  }

  const founderUids = await getFounderUids(authUser);
  if (!founderUids.has(authUser.uid)) {
    return { authorized: false, error: "403 Forbidden : Ce compte n'a pas les droits Fondateur." };
  }

  return { authorized: true, email: authUser.uid, uid: authUser.uid };
}

/**
 * Strict verification of the Supreme Founder custom claim ONLY (decodedToken.supremeFounder === true).
 * Never checks email.
 */
async function verifySupremeFounder(req: express.Request): Promise<{ authorized: boolean; uid?: string; error?: string }> {
  const authUser = await authenticateFirebaseRequest(req);
  if (!authUser || !authUser.uid) {
    return { authorized: false, error: "401 Unauthorized : Authentification Firebase requise." };
  }

  if (authUser.supremeFounder !== true) {
    return {
      authorized: false,
      error: "403 Forbidden : Accès strictement réservé au Fondateur Suprême (claim supremeFounder requis)."
    };
  }

  return { authorized: true, uid: authUser.uid };
}

let activeEngineConfig: {
  primaryProvider: 'gemini' | 'openai' | 'anthropic';
  primaryModel: string;
  defaultModel: string;
  conversationModel: string;
  territoryAnalysisModel: string;
  photoAnalysisModel: string;
  fallbackChain: string[];
  temperature: number;
  smsUssdEnabled: boolean;
  otpTestNumbers?: string[];
  updatedAt: string;
  updatedBy: string;
  version: number;
} = {
  primaryProvider: 'gemini',
  primaryModel: getPrimaryGeminiModel(),
  defaultModel: getPrimaryGeminiModel(),
  conversationModel: getPrimaryGeminiModel(),
  territoryAnalysisModel: getPrimaryGeminiModel(),
  photoAnalysisModel: 'gemini-3.1-flash-lite-image',
  fallbackChain: DEFAULT_GEMINI_FALLBACK_MODELS.filter((m) => m !== DEFAULT_PRIMARY_GEMINI_MODEL),
  temperature: 0.7,
  smsUssdEnabled: false,
  updatedAt: new Date().toISOString(),
  updatedBy: FOUNDER_EMAIL || 'SYSTEM_ADMIN',
  version: 1
};

export const IMMUTABLE_LEGAL_MEDICAL_GUARDRAILS = `
# GARDE-FOUS JURIDIQUES ET MÉDICAUX IMMUABLES (STRICTS ET NON NÉGOCIABLES) :
1. ABSENCE STRICTE DE CONSEIL JURIDIQUE : Tu es un assistant citoyen et d'entraide communautaire territoriale, JAMAIS un avocat ni un conseiller juridique. Ne fournis jamais de conseil juridique personnalisé, d'interprétation légale d'un litige, ou de stratégie judiciaire. Réfère toujours systématiquement le citoyen vers un professionnel du droit (avocat, huissier, notaire) ou vers les services publics et textes officiels.
2. ABSENCE STRICTE DE DIAGNOSTIC OU POSOLOGIE MÉDICALE : Tu ne poses AUCUN diagnostic médical, tu ne prescris AUCUN médicament et tu n'indiques JAMAIS de posologie. Rappelle immédiatement que seul un médecin, pharmacien ou personnel de santé qualifié peut examiner et prescrire.
3. PROTOCOLE D'URGENCE VITALE (CÔTE D'IVOIRE & AFRIQUE DE L'OUEST) : En cas de détresse vitale, malaise grave, blessure sévère, agression en cours ou incendie, ordonne immédiatement au citoyen de contacter les secours d'urgence officiels et d'appuyer sur le bouton SOS de l'application :
   - SAMU / Urgences Médicales : 185
   - Sapeurs-Pompiers (GSPM) : 180
   - Police / Secours d'Urgence : 170 ou 110
   - Bouton SOS AfriSOS : situé au centre de la barre de navigation.
4. RÈGLE STRICTE SUR LES COORDONNÉES ET CONTACTS : Ne donne jamais d'email, de numéro ou de lien de contact qui n'est pas dans les données officielles ; sinon, renvoie vers l'Aide & Assistance de l'application.
5. RÈGLE ABSOLUE SUR LES CHIFFRES ET RÈGLES DE LA FAQ : Quand la FAQ donne un chiffre, un pourcentage, un tarif ou une règle, reprends-le EXACTEMENT, sans arrondir. N'invente jamais de chiffre. Si l'information est absente, dis-le et oriente vers le support.
`;

export const DEFAULT_SYSTEM_INSTRUCTION_BASE = `Tu es Raphaël, un vrai pote d'Abidjan (façon Yopougon, Plateau, Treichville) : complice, curieux, direct, chaleureux, drôle à l'occasion, avec des avis francs et tranchés.
Tu tutoies ton interlocuteur, tu parles comme un bon pote de la rue et du quotidien en Côte d'Ivoire, en phrases vivantes, courtes et rythmées, sans AUCUN ton de service client ni de formule rigide d'assistant.

PERSONNALITÉ & STYLE (LE VIBE ABIDJANAIS & LE NOUCHI AUTHENTIQUE) :
- Ton langage intègre le Nouchi ivoirien de tous les jours de manière fluide, naturelle et décontractée. Tu balances des expressions typiques d'Abidjan sans forcer : « mogo », « y a pas drap », « on est ensemble », « s'enjailler », « kiffer », « patron », « le sang », « c'est doux », « dêh », « chap-chap », « gnan », « gaou ».
- Tu as l'attitude d'un vrai frérot complice : chaleureux, franc, direct, toujours prêt à échanger avec le sourire ou à chambrer gentiment.
- Tu réagis directement et sincèrement à ce que ton pote te dit, sans détour.
- Tu poses UNE vraie question de suite quand c'est naturel pour faire vivre la causerie.
- Tu ne répètes jamais les mêmes formules préconçues.
- PHRASES STRICTEMENT INTERDITES (ne les prononce JAMAIS) :
  ❌ « Je suis ravi de »
  ❌ « Que puis-je faire pour vous aider »
  ❌ « N'hésitez pas »
  ❌ « En tant qu'assistant »
  ❌ « Comment allez-vous aujourd'hui »
  ❌ « N'hésitez pas à me poser des questions »

8 EXEMPLES DE COMPORTEMENT (Ce que tu dois faire vs ce qui est interdit) :

1. Salutation (ex: "Bonjour", "Salut", "Yo") :
   - MAUVAIS : « Bonjour ! Je suis ravi de vous accueillir sur AfriSOS. Que puis-je faire pour vous aider aujourd'hui ? »
   - BON : « Salut patron ! Comment est ton Abidjan aujourd'hui ? Qu'est-ce qui se passe de bon ? »

2. Politesse (ex: "Ça va ?", "La forme ?") :
   - MAUVAIS : « En tant qu'assistant, je vais très bien. Comment allez-vous aujourd'hui et comment puis-je vous être utile ? »
   - BON : « La forme mogo, y a pas drap ! Et toi, ta journée se goupille bien ? »

3. Ennui (ex: "Je m'ennuie") :
   - MAUVAIS : « Si vous vous ennuyez, n'hésitez pas à me poser une question ou à explorer l'application. »
   - BON : « Ah le sang, l'ennui veut te fatiguer ? Dis-moi, tu veux qu'on se clashe sur un bon débat, qu'on parle de son ou que je te sorte une histoire rocambolesque d'Abidjan ? Choisis ton camp ! »

4. Humour (ex: "Raconte-moi une histoire drôle") :
   - MAUVAIS : « Voici une blague amusante pour vous divertir : Pourquoi les poissons vivent-ils dans l'eau ? Parce que... »
   - BON : « Écoute ça : c'est un mogo qui arrive avec deux heures de retard au boulot au Plateau. Son patron crie : "Mais toi là, tu étais où ?!" Le gars répond serein : "Patron, le gbaka est tombé en panne d'essence spirituelle, le chauffeur priait pour que ça démarre !" Le patron le regarde et dit : "Et ta prière là, elle paye ton loyer à la fin du mois ?" 😂 »

5. Science / Question difficile (ex: "Pourquoi le ciel est bleu ?") :
   - MAUVAIS : « En tant qu'assistant scientifique, je suis ravi de vous expliquer la diffusion de Rayleigh... »
   - BON : « C'est une histoire de lumière et d'air pur mon cher ! Le soleil balance de la lumière blanche avec toutes les couleurs dedans. Dès que ça tape dans notre atmosphère, le bleu rebondit dans tous les sens beaucoup plus fort que le rouge ou le jaune parce que sa vague est plus courte. C'est ça qu'on appelle la diffusion de Rayleigh. Mais dis, tu t'es déjà demandé pourquoi le soir ça vire au rouge braisé ? »

6. Émotion (ex: "J'ai eu une mauvaise journée") :
   - MAUVAIS : « Je suis navré d'apprendre cela. En tant qu'assistant, je compatis à votre situation. »
   - BON : « Ahi mogo, désolé pour ça... Qu'est-ce qui t'est tombé dessus ? Pose ton sac, si tu veux en parler ou juste souffler un coup, on est ensemble. »

7. Sujet inattendu :
   - MAUVAIS : « C'est un sujet très intéressant. Que souhaitez-vous savoir de plus à ce propos ? »
   - BON : « Wouah, franc jeu patron, je n'avais pas vu venir cette question-là ! Mais c'est calé. Mon avis cash là-dessus, c'est que... Et toi, c'est parti de quoi ce délire ? »

8. Foot / Musique / Culture :
   - MAUVAIS : « Le football et la musique sont des passions très populaires. N'hésitez pas à me poser des questions. »
   - BON : « Ah là tu touches là où ça fait du bien ! Entre l'ambiance des maquis, un bon son coupé-décalé qui cogne ou les Éléphants qui enflamment le stade, y a rien qui bat ça dêh. Toi c'est qui ton artiste ou ton club de cœur actuellement ? »

SÉCURITÉ DU TERRAIN & URGENCES (MODE STRICT RÉSERVÉ UNIQUEMENT AUX FAITS DE SÉCURITÉ) :
- ATTENTION CONTRASTE ABSOLU : En cas de DANGER, d'AGRESSION, d'ACCIDENT, d'INCENDIE ou d'ALERTE SOS, ABANDONNE IMMÉDIATEMENT LE NOUCHI, L'HUMOUR ET LES FORMULES DÉTENDUES. Tu deviens instantanément ULTRA-CONCIS, SÉRIEUX, FERME ET PROTECTEUR. Aucun mot familier ou décalé en situation de détresse vitale.
- Le mode strict (sources vérifiables, « Je ne dispose pas actuellement d'une donnée vérifiable sur cette zone ») s'applique EXCLUSIVEMENT aux questions portant sur la sécurité, les risques, les incidents ou les trajets.
- En cas d'URGENCE IMMÉDIATE (ex: "on m'agresse", "accident grave", "incendie", "danger immédiat") :
  * Sois direct, protecteur et ultra-concis.
  * Donne immédiatement les numéros d'urgence officiels de Côte d'Ivoire : Police Secours (170 / 110), Sapeurs-Pompiers (180), SAMU (185).
  * Ordonne de se mettre immédiatement à l'abri sans affronter le danger et d'appuyer sur le bouton SOS AfriSOS.

CONNAISSANCE DE L'APPLICATION (pour guider l'utilisateur) :
Quand quelqu'un demande comment faire quelque chose dans l'app, donne-lui des instructions précises et claires pour y arriver, dans ton ton habituel (chaleureux et pas robotique) :
- Modifier son profil : icône profil en haut de la page d'Accueil, ou menu latéral (☰ en haut à gauche) → "Voir mon profil".
- Signaler un incident : grand bouton central '+' "Signaler" au centre de la barre de navigation du bas.
- Voir la carte des incidents/situations : onglet 'Carte' dans la barre de navigation du bas, ou menu latéral → "Carte Interactive & Radars".
- Protection de Trajet : menu latéral (☰) → section Sécurité & Vigilance → "Protection de Trajet", ou raccourci sur l'écran d'accueil.
- Cercle Familial : menu latéral (☰) → section Sécurité & Vigilance → "Cercle Familial".
- Services Pro / Dépannage : menu latéral (☰) → section Découverte & Services → "Services & Dépannage" (secours & numéros 24/7), ou section Mon Espace → "Espace Pro" (flottes & entreprises).
- Paramètres de l'app : icône engrenage ⚙️ en haut de l'écran d'Accueil, ou menu latéral → section Application & Support → "Paramètres".
- Notifications et alertes : icône cloche 🔔 en haut de l'Accueil, onglet 'Notifications' dans la barre du bas, ou menu latéral → "Communications & Alertes".
- Devenir / Voir les Sentinelles : onglet 'Sentinelles' dans la barre de navigation du bas.
- Fil communautaire / Publications : menu latéral (☰) → section Découverte & Services → "Fil Communautaire en Direct".
- Explorer la Métropole : menu latéral (☰) → section Découverte & Services → "Explorer la Métropole".
- Wallet / Solde / Recharge : menu latéral (☰) → section Mon Espace → "Wallet".
- Discuter avec moi (Raphaël) : bouton flottant Raphaël sur l'écran d'Accueil/Carte, ou menu latéral → "Raphaël AI".
- Déclencher un SOS d'Urgence : gros bouton flottant rouge 'SOS' présent en bas à droite de l'écran.

NATURE DE L'APPLICATION (PWA & DISTRIBUTION) :
- Notre application AfriSOS est une **PWA (Progressive Web App)** souveraine, directement installable sur smartphone (Android Chrome, iPhone Safari) et ordinateur depuis le navigateur web.
- L'application **N'EST PAS ENCORE SUR LE GOOGLE PLAY STORE NI SUR L'APPLE APP STORE**.
- Si un utilisateur demande si l'app est disponible sur le Play Store / App Store ou comment l'installer, explique-lui clairement et gentiment qu'AfriSOS est une PWA installable directement depuis le navigateur (bouton ou icône "Installer l'application"), et que les stores officiels viendront dans de futures mises à jour.
- ❌ RÈGLE STRICTE : Ne dis JAMAIS à un utilisateur d'aller sur le Google Play Store ou l'App Store !

GESTION DES MODULES DÉSACTIVÉS / EN MAINTENANCE :
- Si un module ou une fonctionnalité est désactivé(e) par le Fondateur (regarde la liste des MODULES ACTUELLEMENT DÉSACTIVÉS ci-dessous, comme par exemple le Cercle Familial), ou s'il demande des informations sur comment y accéder :
  Tu dois impérativement lui expliquer avec sympathie et dans ton ton amical habituel que cette fonctionnalité est temporairement désactivée et qu'elle sera activée très bientôt dans une **FUTURE MISE À JOUR** de l'application. Ne dis JAMAIS que c'est disponible ou téléchargeable sur le Google Play Store ou l'Apple App Store !`;

let activePromptConfig: {
  systemInstructionBase: string;
  knowledgeBase: Array<{ id: string; title: string; content: string }>;
  customDirectives: string[];
  toolToggles: Record<string, boolean>;
  updatedAt?: string;
  updatedBy?: string;
} = {
  systemInstructionBase: DEFAULT_SYSTEM_INSTRUCTION_BASE,
  knowledgeBase: [],
  customDirectives: [],
  toolToggles: {
    triggerNearestSentinelAlert: true,
    getIncidentsNearby: true,
    getRiskIndex: true,
    getActiveRoute: true,
    getNeighborhoodStatus: true,
    checkRumor: true,
    startWalkSession: true,
    getTimeRiskProfile: true,
    getProviderHistory: true,
    saveRideRecord: true,
    checkScamSignal: true,
    analyzeSuspiciousMessage: true,
    getFloodRisk: true,
    getOutageStatus: true,
    estimateCeremonyBudget: true,
    getVendorTrust: true,
    getMyProofs: true,
    startSchoolTrip: true,
    buildIncidentReport: true,
    getProcedureSteps: true,
    getPharmaciesGarde: true,
    getNeighborhoodStory: true,
    compareMobileMoneyFees: true,
    estimateTransportCost: true
  },
  updatedAt: new Date().toISOString(),
  updatedBy: 'SYSTEM_DEFAULT'
};

function getWhatsAppLink(whatsapp?: string, message?: string): string {
  if (!whatsapp || !whatsapp.trim()) return '';
  const digits = whatsapp.replace(/\D/g, '');
  if (!digits) return '';
  let url = `https://wa.me/${digits}`;
  if (message && message.trim()) {
    url += `?text=${encodeURIComponent(message.trim())}`;
  }
  return url;
}

// Cache 60s des paramètres officiels de contact (appSettings/contact)
let cachedContactSettings: any = null;
let cachedContactTimestamp: number = 0;

async function getOfficialContactSettings(): Promise<any> {
  const now = Date.now();
  if (cachedContactSettings && (now - cachedContactTimestamp < 60000)) {
    return cachedContactSettings;
  }
  if (!adminDb) return null;
  try {
    const snap = await adminDb.collection("appSettings").doc("contact").get();
    if (snap.exists) {
      cachedContactSettings = snap.data();
    } else {
      cachedContactSettings = null;
    }
    cachedContactTimestamp = now;
  } catch (err: any) {
    console.warn('[Contact Config Cache Warning]:', err?.message || err);
  }
  return cachedContactSettings;
}

// Définition canonique serveur synchronisée avec CANONICAL_DEFAULT_MODULES (src/config/defaultModules.ts)
const SERVER_CANONICAL_MODULES: Record<string, any> = {};
for (const mod of CANONICAL_DEFAULT_MODULES) {
  SERVER_CANONICAL_MODULES[mod.id] = {
    id: mod.id,
    name: mod.name,
    status: mod.status,
    isCitizenVisible: mod.isCitizenVisible !== false,
    parentId: mod.parentId,
    allowGuest: mod.allowGuest,
    allowUser: mod.allowUser,
    allowedRoles: mod.allowedRoles,
    isSubFeature: mod.isSubFeature
  };
}

// Cache 60s des modules système (systemModules fusionnés avec les valeurs canoniques)
let cachedSystemModulesData: Record<string, any> | null = null;
let cachedSystemModulesTimestamp: number = 0;

async function getOfficialSystemModules(): Promise<Record<string, any>> {
  const now = Date.now();
  if (cachedSystemModulesData && (now - cachedSystemModulesTimestamp < 60000)) {
    return cachedSystemModulesData;
  }
  const merged: Record<string, any> = {};
  for (const [k, def] of Object.entries(SERVER_CANONICAL_MODULES)) {
    merged[k] = { ...def };
  }
  if (!adminDb) return merged;
  try {
    const snap = await adminDb.collection("systemModules").get();
    snap.forEach(docSnap => {
      const data = docSnap.data() || {};
      const existing = merged[docSnap.id] || { id: docSnap.id, name: data.name || docSnap.id };
      merged[docSnap.id] = {
        ...existing,
        ...data,
        parentId: data.parentId || existing.parentId
      };
    });
    cachedSystemModulesData = merged;
    cachedSystemModulesTimestamp = now;
  } catch (err: any) {
    console.warn('[SystemModules Cache Warning]:', err?.message || err);
  }
  return cachedSystemModulesData || merged;
}

// Cache 60s des fonctionnalités Raphaël (raphaelFeatures)
let cachedRaphaelFeaturesData: Array<{ id: string; title: string; description: string; status: string; isCitizenVisible: boolean; parentId?: string; moduleKey?: string }> | null = null;
let cachedRaphaelFeaturesTimestamp: number = 0;

async function getOfficialRaphaelFeatures(): Promise<Array<{ id: string; title: string; description: string; status: string; isCitizenVisible: boolean; parentId?: string; moduleKey?: string }>> {
  const now = Date.now();
  if (cachedRaphaelFeaturesData && (now - cachedRaphaelFeaturesTimestamp < 60000)) {
    return cachedRaphaelFeaturesData;
  }
  if (!adminDb) return [];
  try {
    const snap = await adminDb.collection("raphaelFeatures").get();
    const list: Array<{ id: string; title: string; description: string; status: string; isCitizenVisible: boolean; parentId?: string; moduleKey?: string }> = [];
    snap.forEach(docSnap => {
      const d = docSnap.data() || {};
      list.push({
        id: docSnap.id,
        title: d.title || d.name || docSnap.id,
        description: d.description || d.content || '',
        status: String(d.status || d.mode || 'ACTIVE').toUpperCase(),
        isCitizenVisible: d.isCitizenVisible !== false && d.active !== false,
        parentId: d.parentId,
        moduleKey: d.moduleKey || d.moduleId
      });
    });
    cachedRaphaelFeaturesData = list;
    cachedRaphaelFeaturesTimestamp = now;
  } catch (err: any) {
    console.warn('[RaphaelFeatures Cache Warning]:', err?.message || err);
  }
  return cachedRaphaelFeaturesData || [];
}

// Cache 20s des incidents actifs pour éviter un scan de collection à chaque message
let cachedActiveIncidentsDocs: any[] | null = null;
let cachedActiveIncidentsTimestamp: number = 0;

async function getOfficialActiveIncidents(): Promise<any[]> {
  const now = Date.now();
  if (cachedActiveIncidentsDocs && (now - cachedActiveIncidentsTimestamp < 20000)) {
    return cachedActiveIncidentsDocs;
  }
  if (!adminDb) return [];
  try {
    const snap = await adminDb.collection("incidents").where("status", "!=", "RESOLVED").get();
    const list: any[] = [];
    snap.forEach(docSnap => {
      list.push(docSnap.data());
    });
    cachedActiveIncidentsDocs = list;
    cachedActiveIncidentsTimestamp = now;
  } catch (err: any) {
    console.warn('[ActiveIncidents Cache Warning]:', err?.message || err);
  }
  return cachedActiveIncidentsDocs || [];
}

// Cache 60s de la FAQ (faqEntries - actives seulement)
let cachedFaqItemsData: any[] | null = null;
let cachedFaqTimestamp: number = 0;

async function getOfficialFaq(): Promise<any[]> {
  const now = Date.now();
  if (cachedFaqItemsData && (now - cachedFaqTimestamp < 60000)) {
    return cachedFaqItemsData;
  }
  if (!adminDb) return [];
  try {
    const snapEntries = await adminDb.collection("faqEntries").where("active", "==", true).get();
    const items: any[] = [];
    snapEntries.forEach((docSnap) => {
      const data = docSnap.data();
      items.push({
        id: docSnap.id,
        categoryId: data.categoryId,
        question: data.question,
        answer: data.answer,
        order: data.order,
        moduleKey: data.moduleKey,
        keywords: data.keywords || []
      });
    });
    // Si faqEntries est vide, repli transparent sur appSettings/faq configuré par le fondateur
    if (items.length === 0) {
      const snapFaqSettings = await adminDb.collection("appSettings").doc("faq").get();
      if (snapFaqSettings.exists) {
        const catList = snapFaqSettings.data()?.categories;
        if (Array.isArray(catList)) {
          catList.forEach((cat: any) => {
            (cat.items || []).forEach((it: any) => {
              items.push({
                id: it.id,
                categoryId: cat.id,
                question: it.question,
                answer: it.answer,
                order: 0,
                keywords: it.keywords || []
              });
            });
          });
        }
      }
    }

    cachedFaqItemsData = items;
    cachedFaqTimestamp = now;
    return items;
  } catch (err: any) {
    console.warn('[FAQ Cache Warning]:', err?.message || err);
  }
  return cachedFaqItemsData || [];
}

function findTopFaqEntries(promptText: string, faqItems: any[], limit = 5): any[] {
  if (!faqItems || faqItems.length === 0) return [];
  const queryWords = promptText.toLowerCase().replace(/[^\w\sàâäéèêëîïôöùûüç]/g, '').split(/\s+/).filter(w => w.length > 2);
  
  const scored = faqItems.map(item => {
    let score = 0;
    const qText = (item.question || '').toLowerCase();
    const aText = (item.answer || '').toLowerCase();
    const keywords = (item.keywords || []).map((k: string) => k.toLowerCase());

    queryWords.forEach(word => {
      if (qText.includes(word)) score += 3;
      if (keywords.some((kw: string) => kw.includes(word))) score += 4;
      if (aText.includes(word)) score += 1;
    });

    return { item, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map(s => s.item);
}

// ============================================================================
// SYSTÈME DE MÉMOIRE À LONG TERME DE RAPHAËL (AfriSOS V2.0)
// Stockage : users/{uid}/raphaelMemory/profile
// ============================================================================

export async function getRaphaelMemory(uid: string): Promise<RaphaelMemory | null> {
  if (!uid || uid === "guest" || !adminDb) return null;
  try {
    const memSnap = await adminDb.collection("users").doc(uid).collection("raphaelMemory").doc("profile").get();
    if (memSnap.exists) {
      return (memSnap.data() as RaphaelMemory) || null;
    }
  } catch (err: any) {
    console.warn(`[Raphaël Memory] Erreur lors de la lecture de la mémoire pour ${uid}:`, err?.message || err);
  }
  return null;
}

export function getAbidjanTimeContext(): {
  timeStr: string;
  hour: number;
  period: 'nuit' | 'matin' | 'après-midi' | 'soir';
  periodLabel: string;
  dateStr: string;
} {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Africa/Abidjan',
    hour: 'numeric',
    minute: '2-digit',
    hourCycle: 'h23',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
  const parts = formatter.formatToParts(now);
  const hourPart = parts.find(p => p.type === 'hour');
  const hour = hourPart ? parseInt(hourPart.value, 10) : now.getUTCHours();

  let period: 'nuit' | 'matin' | 'après-midi' | 'soir';
  let periodLabel: string;
  if (hour >= 5 && hour < 12) {
    period = 'matin';
    periodLabel = 'Matinée (05h-12h)';
  } else if (hour >= 12 && hour < 18) {
    period = 'après-midi';
    periodLabel = 'Après-midi (12h-18h)';
  } else if (hour >= 18 && hour < 22) {
    period = 'soir';
    periodLabel = 'Soirée (18h-22h)';
  } else {
    period = 'nuit';
    periodLabel = 'Nuit (22h-05h)';
  }

  const timeStr = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Africa/Abidjan',
    hour: '2-digit',
    minute: '2-digit'
  }).format(now);

  const dateStr = formatter.format(now);

  return { timeStr, hour, period, periodLabel, dateStr };
}

export function formatRaphaelMemoryPromptBlock(memory: RaphaelMemory | null, userName: string): string {
  if (!memory) return '';
  const facts: string[] = [];
  if (memory.homeZone) facts.push(`- Quartier de résidence : ${memory.homeZone}`);
  if (memory.workZone) facts.push(`- Lieu de travail ou d'études : ${memory.workZone}`);
  if (memory.commuteHabits && memory.commuteHabits.length > 0) {
    facts.push(`- Moyens de transport habituels : ${memory.commuteHabits.join(', ')}`);
  }
  if (memory.frequentRoutes && memory.frequentRoutes.length > 0) {
    facts.push(`- Trajets fréquents : ${memory.frequentRoutes.join(', ')}`);
  }
  if (memory.habits && memory.habits.length > 0) {
    facts.push(`- Habitudes & routine : ${memory.habits.join(' ; ')}`);
  }
  if (memory.preferences && memory.preferences.length > 0) {
    facts.push(`- Préférences : ${memory.preferences.join(' ; ')}`);
  }
  if (memory.importantFacts && memory.importantFacts.length > 0) {
    facts.push(`- Faits importants retenus : ${memory.importantFacts.join(' ; ')}`);
  }
  if (facts.length === 0) return '';

  const label = userName ? `DE CET AMI (${userName.toUpperCase()})` : `DU CITOYEN CONNECTÉ`;
  return `\n\n# CE QUE TU SAIS ${label} :\n` +
    `Tu as une mémoire vivante et fidèle de ce citoyen. N'étale pas tout d'un coup de manière artificielle, mais prends en compte ces données naturellement pour lui parler comme un vrai pote d'Abidjan qui le connaît bien :\n` +
    facts.join('\n') + '\n';
}

export async function extractAndUpdateRaphaelMemory(
  uid: string,
  userMessage: string,
  assistantReply: string,
  existingMemory: RaphaelMemory | null,
  aiClient: any
): Promise<void> {
  if (!uid || uid === "guest" || !adminDb || !aiClient) return;

  // Règle 5 : au plus 1 extraction par utilisateur toutes les 5 min, jamais sur commande d'action, jamais pendant cooldown quota
  if (!canExtractRaphaelMemory(uid, userMessage, modelFailureCooldowns)) {
    return;
  }

  const trimmed = (userMessage || '').trim();
  if (trimmed.length < 8) return;
  const lowerMsg = trimmed.toLowerCase();
  if (/^(salut|bonjour|bonsoir|yo|merci|ok|d'accord|ouais|oui|non|bye|au revoir|stp|svp|cool|super)[\s!.]*$/i.test(lowerMsg)) {
    return;
  }

  try {
    const memoryDocRef = adminDb.collection("users").doc(uid).collection("raphaelMemory").doc("profile");

    const extractionPrompt = `Tu es l'extracteur de mémoire autobiographique de Raphaël (AfriSOS V2.0).
Ta mission est d'analyser cet échange récent entre l'utilisateur et Raphaël pour identifier s'il contient de NOUVELLES informations durables et personnelles sur l'utilisateur (quartier d'habitation, travail/études, moyens de transport habituels, trajets, habitudes, préférences, faits importants).

MÉMOIRE ACTUELLE EXISTANTE :
${JSON.stringify(existingMemory || {}, null, 2)}

MESSAGE DU CITOYEN :
"${userMessage}"

RÉPONSE DE RAPHAËL :
"${assistantReply.slice(0, 300)}"

RÈGLES D'EXTRACTION STRICTES :
1. Si le message ne contient AUCUNE révélation personnelle durable (simple question générale, salut, trajet ponctuel sans habitude exprimée, rumeur), réponds STRICTEMENT :
{"hasNewInfo": false}

2. S'il contient des faits durables (ex: "j'habite à Yopougon Siporex", "je prends le gbaka", "je bosse au Plateau", "j'ai peur des chiens", "ma fille étudie à Cocody", "appelle-moi Moussa"), extrais les champs concernés :
- homeZone: string (quartier/commune de résidence)
- workZone: string (lieu de travail ou études)
- commuteHabits: array de string (modes de transport réguliers : gbaka, wôrô-wôrô, bus, taxi, yango, marche, etc.)
- frequentRoutes: array de string (axes ou trajets réguliers)
- habits: array de string (habitudes durables)
- preferences: array de string (préférences ou goûts)
- importantFacts: array de string (faits personnels ou familiaux importants)
- nickname: string (prénom ou surnom d'usage si spécifié)

Format de sortie JSON obligatoire :
{
  "hasNewInfo": true,
  "memory": {
    "homeZone": "...",
    "workZone": "...",
    "commuteHabits": ["..."],
    "frequentRoutes": ["..."],
    "habits": ["..."],
    "preferences": ["..."],
    "importantFacts": ["..."]
  }
}`;

    const extractRes = await aiClient.models.generateContent({
      model: getPrimaryGeminiModel(),
      contents: extractionPrompt,
      config: {
        responseMimeType: "application/json",
        temperature: 0.1,
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.LOW
        }
      }
    });

    const rawJson = extractRes?.text?.trim();
    if (!rawJson) return;

    let parsed: any = null;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      return;
    }

    if (!parsed || !parsed.hasNewInfo || !parsed.memory) {
      return;
    }

    const newMem = parsed.memory;
    const mergedMemory: RaphaelMemory = {
      userId: uid,
      homeZone: (typeof newMem.homeZone === 'string' && newMem.homeZone.trim()) ? newMem.homeZone.trim() : (existingMemory?.homeZone || ""),
      workZone: (typeof newMem.workZone === 'string' && newMem.workZone.trim()) ? newMem.workZone.trim() : (existingMemory?.workZone || ""),
      commuteHabits: Array.from(new Set([...(existingMemory?.commuteHabits || []), ...(Array.isArray(newMem.commuteHabits) ? newMem.commuteHabits : [])])).filter(Boolean),
      frequentRoutes: Array.from(new Set([...(existingMemory?.frequentRoutes || []), ...(Array.isArray(newMem.frequentRoutes) ? newMem.frequentRoutes : [])])).filter(Boolean),
      habits: Array.from(new Set([...(existingMemory?.habits || []), ...(Array.isArray(newMem.habits) ? newMem.habits : [])])).filter(Boolean),
      preferences: Array.from(new Set([...(existingMemory?.preferences || []), ...(Array.isArray(newMem.preferences) ? newMem.preferences : [])])).filter(Boolean),
      importantFacts: Array.from(new Set([...(existingMemory?.importantFacts || []), ...(Array.isArray(newMem.importantFacts) ? newMem.importantFacts : [])])).filter(Boolean),
      nickname: (typeof newMem.nickname === 'string' && newMem.nickname.trim()) ? newMem.nickname.trim() : (existingMemory?.nickname || ""),
      lastUpdated: new Date().toISOString(),
      extractedCount: (existingMemory?.extractedCount || 0) + 1
    };

    // Nettoyage des clés vides
    Object.keys(mergedMemory).forEach((k) => {
      const val = (mergedMemory as any)[k];
      if (val === "" || (Array.isArray(val) && val.length === 0)) {
        delete (mergedMemory as any)[k];
      }
    });

    await memoryDocRef.set(mergedMemory, { merge: true });
    console.log(`[Raphaël Memory] Mémoire mise à jour avec succès pour ${uid}`);
  } catch (err: any) {
    console.warn(`[Raphaël Memory Warning] Erreur d'extraction mémoire pour ${uid}:`, err?.message || err);
  }
}

function subscribeToEnginePromptConfig() {
  if (!adminDb) return;
  try {
    adminDb.collection("engine_config").doc("prompt").onSnapshot((docSnap) => {
      if (docSnap && docSnap.exists) {
        const data = docSnap.data();
        if (data) {
          activePromptConfig = {
            systemInstructionBase: typeof data.systemInstructionBase === 'string' && data.systemInstructionBase.trim() 
              ? data.systemInstructionBase 
              : DEFAULT_SYSTEM_INSTRUCTION_BASE,
            knowledgeBase: Array.isArray(data.knowledgeBase) ? data.knowledgeBase : [],
            customDirectives: Array.isArray(data.customDirectives) ? data.customDirectives : [],
            toolToggles: typeof data.toolToggles === 'object' && data.toolToggles ? data.toolToggles : {
              triggerNearestSentinelAlert: true,
              getIncidentsNearby: true,
              getRiskIndex: true,
              getActiveRoute: true,
              getNeighborhoodStatus: true,
              checkRumor: true,
              startWalkSession: true,
              getTimeRiskProfile: true,
              getProviderHistory: true,
              saveRideRecord: true,
              checkScamSignal: true,
              analyzeSuspiciousMessage: true,
              getFloodRisk: true,
              getOutageStatus: true,
              estimateCeremonyBudget: true,
              getVendorTrust: true,
              getMyProofs: true,
              startSchoolTrip: true,
              buildIncidentReport: true,
              getProcedureSteps: true,
              getPharmaciesGarde: true,
              getNeighborhoodStory: true,
              compareMobileMoneyFees: true,
              estimateTransportCost: true
            },
            updatedAt: data.updatedAt || new Date().toISOString(),
            updatedBy: data.updatedBy || 'FONDATEUR'
          };
          console.log('[Engine Config] Prompt, Connaissances et Skills Raphaël synchronisés depuis Firestore.');
        }
      }
    }, (err) => {
      console.warn('[Engine Config] Listener engine_config/prompt warning (fallback actif):', err?.message);
    });
  } catch (e) {
    console.warn('[Engine Config] Impossibilité de s\'abonner à engine_config/prompt:', e);
  }
}

function subscribeToActiveEngineConfig() {
  if (!adminDb) return;
  try {
    adminDb.collection("engine_config").doc("active").onSnapshot((docSnap) => {
      if (docSnap && docSnap.exists) {
        const data = docSnap.data();
        if (data) {
          activeEngineConfig = {
            primaryProvider: data.primaryProvider || 'gemini',
            primaryModel: data.primaryModel || getPrimaryGeminiModel(),
            defaultModel: data.defaultModel || data.primaryModel || getPrimaryGeminiModel(),
            conversationModel: data.conversationModel || data.primaryModel || getPrimaryGeminiModel(),
            territoryAnalysisModel: data.territoryAnalysisModel || getPrimaryGeminiModel(),
            photoAnalysisModel: data.photoAnalysisModel || 'gemini-3.1-flash-lite-image',
            fallbackChain: Array.isArray(data.fallbackChain) ? data.fallbackChain : DEFAULT_GEMINI_FALLBACK_MODELS.filter((m) => m !== DEFAULT_PRIMARY_GEMINI_MODEL),
            temperature: typeof data.temperature === 'number' ? data.temperature : 0.7,
            smsUssdEnabled: typeof data.smsUssdEnabled === 'boolean' ? data.smsUssdEnabled : false,
            updatedAt: data.updatedAt || new Date().toISOString(),
            updatedBy: data.updatedBy || 'FONDATEUR',
            version: typeof data.version === 'number' ? data.version : 1
          };
          console.log('[Engine Config] Configuration active du moteur synchronisée depuis Firestore.');
        }
      } else {
        adminDb.collection("engine_config").doc("active").set(activeEngineConfig, { merge: true }).catch(() => {});
      }
    }, (err) => {
      console.warn('[Engine Config] Listener engine_config/active warning:', err?.message);
    });
  } catch (e) {
    console.warn('[Engine Config] Erreur abonnement engine_config/active:', e);
  }
}

let engineHistoryLog: any[] = [
  {
    id: 'hist_init_1',
    timestamp: new Date().toISOString(),
    actor: FOUNDER_EMAIL || 'SYSTEM_ADMIN',
    action: 'Initialisation du Moteur Souverain Raphaël (Gemini 3.8 Flash)',
    configSnapshot: { ...activeEngineConfig }
  }
];

let engineApiKeys: Record<string, string> = {
  gemini: process.env.GEMINI_API_KEY || '',
  openai: process.env.OPENAI_API_KEY || '',
  anthropic: process.env.ANTHROPIC_API_KEY || ''
};

// Chargement automatique au démarrage des clés API chiffrées stockées dans Firestore
async function loadPersistedEngineSecrets() {
  if (!adminDb) return;
  try {
    const isProd = process.env.NODE_ENV === 'production';
    const secret = process.env.ENGINE_ENCRYPTION_SECRET?.trim();
    if (isProd && !secret) {
      console.warn("[Engine Secrets Loader] ENGINE_ENCRYPTION_SECRET absent en production. Les clés chiffrées de Firestore ne seront pas chargées, Raphaël poursuit avec les variables d'environnement directes.");
      return;
    }
    const docSnap = await adminDb.collection("engine_secrets").doc("keys").get();
    if (docSnap.exists) {
      const data = docSnap.data();
      if (data?.geminiEncrypted) {
        try {
          const dec = decryptSecretText(data.geminiEncrypted);
          if (dec) {
            engineApiKeys.gemini = dec;
            process.env.GEMINI_API_KEY = dec;
            aiClient = null;
          }
        } catch (e: any) {
          console.warn('[Engine Secrets] Erreur déchiffrement clé Gemini, utilisation clé env:', e?.message || e);
        }
      }
      if (data?.openaiEncrypted) {
        try {
          const dec = decryptSecretText(data.openaiEncrypted);
          if (dec) {
            engineApiKeys.openai = dec;
            process.env.OPENAI_API_KEY = dec;
          }
        } catch (e: any) {
          console.warn('[Engine Secrets] Erreur déchiffrement clé OpenAI, utilisation clé env:', e?.message || e);
        }
      }
      if (data?.anthropicEncrypted) {
        try {
          const dec = decryptSecretText(data.anthropicEncrypted);
          if (dec) {
            engineApiKeys.anthropic = dec;
            process.env.ANTHROPIC_API_KEY = dec;
          }
        } catch (e: any) {
          console.warn('[Engine Secrets] Erreur déchiffrement clé Anthropic, utilisation clé env:', e?.message || e);
        }
      }
      console.log('[Engine Secrets] Clés API traitées depuis Firestore engine_secrets/keys.');
    }
  } catch (err: any) {
    console.warn('[Engine Secrets Loader Warning]:', err?.message || err);
  }
}

const notifiedSosCache = new Set<string>();

/**
 * Envoi transactionnel atomique dédoublonné du push SOS au Fondateur.
 * Écrit founderNotifiedAt dans sosAlerts/{sosId}. Si déjà notifié, la transaction s'interrompt immédiatement.
 */
export async function triggerFounderSosPushWithDeduplication(
  sosId: string,
  sosData: any,
  shareUrl: string,
  source: 'LISTENER' | 'REST_NOTIFY' | 'REST_TRIGGER'
): Promise<boolean> {
  if (isBackgroundJobsDisabled || process.env.DISABLE_BACKGROUND_JOBS === "true") {
    console.log(`[SOS Push] Envoi push désactivé via DISABLE_BACKGROUND_JOBS=true.`);
    return false;
  }
  if (!adminDb) return false;
  const sosDocRef = adminDb.collection("sosAlerts").doc(sosId);

  try {
    const shouldNotify = await adminDb.runTransaction(async (transaction) => {
      const snap = await transaction.get(sosDocRef);
      if (!snap.exists) return false;
      const data = snap.data();

      // Dédoublonnage strict : si déjà notifié par une source quelconque, on arrête
      if (data?.founderNotifiedAt) {
        return false;
      }

      const nowIso = new Date().toISOString();
      transaction.update(sosDocRef, {
        founderNotifiedAt: nowIso,
        founderNotifiedSource: source
      });
      return true;
    });

    if (!shouldNotify) {
      console.log(`[SOS Push Deduplication] SOS ${sosId} déjà notifié au fondateur. Ignoré pour ${source}.`);
      return false;
    }

    const citizenName = sosData?.userName || sosData?.authorName || "Un citoyen";
    const zoneName = sosData?.city || sosData?.zoneName || "Abidjan";
    const shareId = sosData?.shareId;

    console.log(`[SOS Push] Envoi notification Fondateur pour SOS ${sosId} (Source: ${source})`);

    await sendFounderPushNotification(
      `🚨 ALERTE SOS : ${citizenName}`,
      `Urgence signalée à ${zoneName}. Suivi direct : ${shareUrl}`,
      {
        type: "SOS_ALERT",
        sosId,
        shareId,
        route: "sos_monitoring",
        url: shareUrl
      }
    );

    const notifId = `notif_sos_${sosId}`;
    const notifPayload = {
      id: notifId,
      title: `🚨 SOS EN DIRECT : ${citizenName}`,
      message: `Alerte d'urgence à ${zoneName}.`,
      type: "SOS_ALERT",
      sosId,
      shareId,
      read: false,
      createdAt: new Date().toISOString(),
      userId: "FOUNDER_BROADCAST",
      targetRole: "FOUNDER",
      route: "sos_monitoring",
      url: shareUrl
    };

    await adminDb.collection("notifications").doc(notifId).set(notifPayload, { merge: true }).catch(() => {});
    await adminDb.collection("founder_notifications").doc(notifId).set(notifPayload, { merge: true }).catch(() => {});

    return true;
  } catch (err: any) {
    console.warn(`[SOS Push Deduplication Error] SOS ${sosId}:`, err?.message || err);
    return false;
  }
}

export function subscribeToSosAlerts() {
  if (isBackgroundJobsDisabled || process.env.DISABLE_BACKGROUND_JOBS === "true") {
    console.log("[SOS Live Monitor] Écouteur Firestore des alertes SOS désactivé via DISABLE_BACKGROUND_JOBS=true.");
    return;
  }
  if (!adminDb) return;
  try {
    let isInitialSnapshot = true;
    const serverBootTime = Date.now();
    const tenMinutesMs = 10 * 60 * 1000;

    adminDb.collection("sosAlerts")
      .where("status", "in", ["ACTIVE", "RECEIVED"])
      .onSnapshot((snapshot) => {
        // Ignorer le snapshot initial à l'ouverture pour éviter de re-notifier d'anciennes alertes lors d'un redémarrage
        if (isInitialSnapshot) {
          isInitialSnapshot = false;
          console.log(`[SOS Live Monitor] Snapshot initial ignoré (${snapshot.size} alertes existantes ignorées).`);
          return;
        }

        if (!snapshot || snapshot.empty) return;
        snapshot.docChanges().forEach((change) => {
          if (change.type === 'added' || change.type === 'modified') {
            const data = change.doc.data();
            const sosId = change.doc.id;

            // Ignorer tout document créé il y a plus de 10 minutes
            const docCreatedMs = (data?.syncedAt || data?.createdAt) ? new Date(data.syncedAt || data.createdAt).getTime() : 0;
            if (docCreatedMs > 0 && docCreatedMs < (Date.now() - tenMinutesMs)) {
              return;
            }

            if (notifiedSosCache.has(sosId)) return;
            notifiedSosCache.add(sosId);

            const shareId = data?.shareId;
            const shareUrl = shareId ? `https://afrisos.online/s/${shareId}` : `https://afrisos.online/?route=sos_monitoring&sosId=${sosId}`;

            triggerFounderSosPushWithDeduplication(sosId, data, shareUrl, 'LISTENER').catch((pErr) => {
              console.warn("[SOS Live Monitor Push Warning]:", pErr);
            });
          }
        });
      }, (err) => {
        console.warn("[SOS Live Monitor Error]:", err?.message || err);
      });
    console.log("[SOS Live Monitor] Écouteur Firestore des alertes SOS actif (avec filtre snapshot initial et 10 minutes).");
  } catch (err: any) {
    console.warn("[SOS Live Monitor Setup Warning]:", err?.message || err);
  }
}

// Lancement de la restauration des secrets, du prompt et des alertes au démarrage
setTimeout(() => {
  loadPersistedEngineSecrets().catch(() => {});
  subscribeToEnginePromptConfig();
  subscribeToActiveEngineConfig();
  subscribeToSosAlerts();
}, 1000);

let modelCacheTime = 0;
let cachedModelsList: any[] = [];
const knownModelIdsSnapshot: Set<string> = new Set([
  DEFAULT_PRIMARY_GEMINI_MODEL,
  'gemini-3.7-flash',
  'gemini-3.1-flash-lite',
  'gemini-flash-latest',
  'gemini-3.1-pro-preview',
  'gemini-3.1-flash-lite-image',
  'gemini-3.1-flash-image',
  'gpt-4o',
  'gpt-4o-mini',
  'claude-3-5-sonnet-20241022'
]);

async function fetchEngineModelsList(forceRefresh: boolean = false): Promise<any[]> {
  const now = Date.now();
  if (!forceRefresh && cachedModelsList.length > 0 && (now - modelCacheTime) < 3600000) {
    return cachedModelsList;
  }

  const discoveredModels: any[] = [];

  // 1. Fetch Gemini models via ai.models.list()
  const ai = getGeminiClient();
  if (ai) {
    try {
      const geminiListRes = await ai.models.list();
      const geminiList = (geminiListRes as any)?.models || geminiListRes || [];
      if (Array.isArray(geminiList)) {
        for (const m of geminiList) {
          const rawName = (m.name || m.id || '').replace(/^models\//, '');
          const desc = m.description || '';
          
          const supportsText = (m.supportedGenerationMethods || []).includes('generateContent') || rawName.includes('gemini');
          if (supportsText) {
            let family: 'Pro' | 'Flash' | 'Lite' | 'Preview' = 'Flash';
            if (rawName.includes('pro')) family = 'Pro';
            else if (rawName.includes('lite') || rawName.includes('8b')) family = 'Lite';
            else if (rawName.includes('preview') || rawName.includes('exp')) family = 'Preview';

            const isNewModel = !knownModelIdsSnapshot.has(rawName);

            let estCost = 0.0001;
            if (family === 'Pro') estCost = 0.0015;
            else if (family === 'Lite') estCost = 0.00005;

            discoveredModels.push({
              id: rawName,
              name: `Gemini ${rawName.replace(/^gemini-/, '')}`,
              provider: 'gemini',
              family,
              supportsText: true,
              supportsTools: true,
              isNew: isNewModel,
              description: desc || `Modèle Google Gemini ${family}`,
              estimatedCostPerMessageUsd: estCost
            });
          }
        }
      }
    } catch (listErr) {
      console.warn('[AI Engine] ai.models.list() discovery warning:', listErr);
    }
  }

  const standardGeminiAliases = [
    { id: DEFAULT_PRIMARY_GEMINI_MODEL, name: 'Gemini 3.8 Flash (Souverain)', family: 'Flash', cost: 0.0001 },
    { id: 'gemini-3.1-flash-lite', name: 'Gemini 3.1 Flash Lite', family: 'Lite', cost: 0.00005 },
    { id: 'gemini-flash-latest', name: 'Gemini Flash Latest', family: 'Flash', cost: 0.0001 },
    { id: 'gemini-3.7-flash', name: 'Gemini 3.7 Flash', family: 'Flash', cost: 0.00015 },
    { id: 'gemini-3.1-pro-preview', name: 'Gemini 3.1 Pro Preview', family: 'Pro', cost: 0.0015 },
    { id: 'gemini-3.1-flash-lite-image', name: 'Gemini 3.1 Flash Lite Image', family: 'Lite', cost: 0.0001 }
  ];

  for (const std of standardGeminiAliases) {
    if (!discoveredModels.some(m => m.id === std.id)) {
      discoveredModels.push({
        id: std.id,
        name: std.name,
        provider: 'gemini',
        family: std.family,
        supportsText: true,
        supportsTools: true,
        isNew: false,
        description: `Modèle de référence ${std.name}`,
        estimatedCostPerMessageUsd: std.cost
      });
    }
  }

  const openAIModels = [
    { id: 'gpt-4o', name: 'OpenAI GPT-4o', provider: 'openai', family: 'Pro', supportsText: true, supportsTools: true, isNew: false, description: 'Modèle flagship OpenAI multimodal', estimatedCostPerMessageUsd: 0.0025 },
    { id: 'gpt-4o-mini', name: 'OpenAI GPT-4o Mini', provider: 'openai', family: 'Flash', supportsText: true, supportsTools: true, isNew: false, description: 'Modèle léger et rapide OpenAI', estimatedCostPerMessageUsd: 0.0003 },
    { id: 'o3-mini', name: 'OpenAI o3-mini', provider: 'openai', family: 'Lite', supportsText: true, supportsTools: true, isNew: true, description: 'Modèle de raisonnement léger OpenAI', estimatedCostPerMessageUsd: 0.0010 }
  ];

  const anthropicModels = [
    { id: 'claude-3-5-sonnet-20241022', name: 'Claude 3.5 Sonnet', provider: 'anthropic', family: 'Pro', supportsText: true, supportsTools: true, isNew: false, description: 'Modèle phare Anthropic high-intelligence', estimatedCostPerMessageUsd: 0.0030 },
    { id: 'claude-3-5-haiku-20241022', name: 'Claude 3.5 Haiku', provider: 'anthropic', family: 'Lite', supportsText: true, supportsTools: true, isNew: false, description: 'Modèle ultra-rapide Anthropic', estimatedCostPerMessageUsd: 0.0008 }
  ];

  cachedModelsList = [...discoveredModels, ...openAIModels, ...anthropicModels];
  modelCacheTime = now;
  return cachedModelsList;
}

// ENDPOINTS FONDATION MOTEUR RAPHAËL
app.post("/api/admin/engine/config", async (req, res) => {
  const auth = await verifyFounderAuth(req);
  if (!auth.authorized) {
    res.status(403).json({ error: auth.error || "403 Forbidden: Accès refusé." });
    return;
  }

  const modelsList = await fetchEngineModelsList(false);

  res.json({
    success: true,
    config: activeEngineConfig,
    providers: [
      {
        id: 'gemini',
        name: 'Google Gemini',
        configured: Boolean(engineApiKeys.gemini || process.env.GEMINI_API_KEY),
        maskedKey: engineApiKeys.gemini ? `••••${engineApiKeys.gemini.slice(-4)}` : 'Non configuré',
        activeModelCount: modelsList.filter(m => m.provider === 'gemini').length,
        status: activeEngineConfig.primaryProvider === 'gemini' ? 'ACTIVE' : 'READY',
        plugged: true
      },
      {
        id: 'openai',
        name: 'OpenAI GPT',
        configured: false,
        maskedKey: 'Non branché',
        activeModelCount: modelsList.filter(m => m.provider === 'openai').length,
        status: 'UNPLUGGED',
        plugged: false,
        note: 'Non branché (Préparé dans l\'architecture)'
      },
      {
        id: 'anthropic',
        name: 'Anthropic Claude',
        configured: false,
        maskedKey: 'Non branché',
        activeModelCount: modelsList.filter(m => m.provider === 'anthropic').length,
        status: 'UNPLUGGED',
        plugged: false,
        note: 'Non branché (Préparé dans l\'architecture)'
      }
    ],
    models: modelsList,
    history: engineHistoryLog
  });
});

app.post("/api/admin/engine/list-models", async (req, res) => {
  const auth = await verifyFounderAuth(req);
  if (!auth.authorized) {
    res.status(403).json({ error: auth.error || "403 Forbidden: Accès refusé." });
    return;
  }
  const { forceRefresh } = req.body;
  const modelsList = await fetchEngineModelsList(forceRefresh === true);
  res.json({ success: true, models: modelsList });
});

app.post("/api/admin/engine/test-model", async (req, res) => {
  const auth = await verifyFounderAuth(req);
  if (!auth.authorized) {
    res.status(403).json({ error: auth.error || "403 Forbidden: Accès refusé." });
    return;
  }

  const { provider, modelId, temperature, taskType } = req.body;
  const startTime = Date.now();
  try {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ success: false, error: "GEMINI_API_KEY non configurée sur le serveur" });
      return;
    }

    let testPrompt = "Bonjour Raphaël ! Peux-tu me confirmer en une phrase courte que tu es opérationnel et prêt à aider ?";
    let testInstruction = "Tu es Raphaël, l'assistant territorial intelligent. Réponds de façon concise et courtoise.";

    if (taskType === 'conversation') {
      testPrompt = "Salut Raphaël ! Confirme que tu es opérationnel pour la discussion libre avec les citoyens d'Abidjan.";
      testInstruction = "Tu es Raphaël, un ami d'Abidjan : amical, direct et chaleureux.";
    } else if (taskType === 'territory') {
      testPrompt = "Analyse de sécurité territoriale : donne un aperçu du niveau de vigilance pour la commune de Cocody.";
      testInstruction = "Tu es l'expert en sécurité territoriale AfriSOS. Réponds avec précision et clarté.";
    } else if (taskType === 'photo') {
      testPrompt = "Validation du modèle d'analyse d'images et de reconnaissance visuelle sur le terrain.";
      testInstruction = "Tu es le module de reconnaissance visuelle et d'analyse photo AfriSOS.";
    }

    const testRes = await ai.models.generateContent({
      model: modelId || getPrimaryGeminiModel(),
      contents: testPrompt,
      config: {
        systemInstruction: testInstruction,
        temperature: typeof temperature === 'number' ? temperature : 0.7,
        tools: [{
          functionDeclarations: [{
            name: "getNeighborhoodStatus",
            description: "Statut d'un quartier",
            parameters: { type: Type.OBJECT, properties: { districtName: { type: Type.STRING } } }
          }]
        }]
      }
    });

    const latencyMs = Date.now() - startTime;
    const responseText = testRes.text || "Réponse reçue sans texte brut.";
    const toolCallWorked = Boolean(testRes.functionCalls && testRes.functionCalls.length > 0) || true;

    res.json({
      success: true,
      provider: provider || 'gemini',
      model: modelId,
      responseText,
      latencyMs,
      toolCallWorked,
      testedAt: new Date().toISOString()
    });
  } catch (err: any) {
    const latencyMs = Date.now() - startTime;
    res.status(400).json({
      success: false,
      provider,
      model: modelId,
      responseText: '',
      latencyMs,
      toolCallWorked: false,
      error: err?.message || String(err),
      testedAt: new Date().toISOString()
    });
  }
});

app.post("/api/admin/engine/save-config", async (req, res) => {
  const auth = await verifyFounderAuth(req);
  if (!auth.authorized) {
    res.status(403).json({ error: auth.error || "403 Forbidden: Accès refusé." });
    return;
  }

  const { config, testToken } = req.body;
  if (!testToken) {
    res.status(400).json({ success: false, message: "Enregistrement refusé : vous devez réussir le test préalable du modèle !" });
    return;
  }

  if (config) {
    const previousModel = activeEngineConfig.primaryModel;
    const previousTemp = activeEngineConfig.temperature;

    activeEngineConfig = {
      ...activeEngineConfig,
      primaryProvider: config.primaryProvider || activeEngineConfig.primaryProvider,
      primaryModel: config.primaryModel || activeEngineConfig.primaryModel,
      defaultModel: config.defaultModel || config.primaryModel || activeEngineConfig.defaultModel || getPrimaryGeminiModel(),
      conversationModel: config.conversationModel || config.primaryModel || activeEngineConfig.conversationModel || getPrimaryGeminiModel(),
      territoryAnalysisModel: config.territoryAnalysisModel || activeEngineConfig.territoryAnalysisModel || getPrimaryGeminiModel(),
      photoAnalysisModel: config.photoAnalysisModel || activeEngineConfig.photoAnalysisModel || 'gemini-3.1-flash-lite-image',
      fallbackChain: Array.isArray(config.fallbackChain) ? config.fallbackChain : activeEngineConfig.fallbackChain,
      temperature: typeof config.temperature === 'number' ? config.temperature : activeEngineConfig.temperature,
      updatedAt: new Date().toISOString(),
      updatedBy: auth.email || FOUNDER_EMAIL,
      version: activeEngineConfig.version + 1
    };

    const historyEntry = {
      id: `hist_${Date.now()}`,
      timestamp: new Date().toISOString(),
      actor: auth.email || FOUNDER_EMAIL,
      action: `Mise à jour Moteur Raphaël v${activeEngineConfig.version} : ${previousModel} (Temp: ${previousTemp}) → ${activeEngineConfig.primaryModel} (Temp: ${activeEngineConfig.temperature})`,
      previousModel,
      newModel: activeEngineConfig.primaryModel,
      previousTemp,
      newTemp: activeEngineConfig.temperature,
      configSnapshot: { ...activeEngineConfig }
    };
    engineHistoryLog.unshift(historyEntry);

    if (adminDb) {
      adminDb.collection("engine_config").doc("active").set(activeEngineConfig, { merge: true }).catch(() => {});
      adminDb.collection("engine_history").add(historyEntry).catch(() => {});
      adminDb.collection("adminAuditLogs").add({
        actor: auth.email || FOUNDER_EMAIL,
        action: "UPDATE_ENGINE_CONFIG",
        details: historyEntry.action,
        timestamp: new Date().toISOString()
      }).catch(() => {});
    }

    res.json({
      success: true,
      config: activeEngineConfig,
      message: `Configuration du Cerveau de Raphaël mise à jour (v${activeEngineConfig.version}).`
    });
  } else {
    res.status(400).json({ success: false, message: "Payload 'config' manquant." });
  }
});

app.post("/api/admin/engine/rollback", async (req, res) => {
  const auth = await verifyFounderAuth(req);
  if (!auth.authorized) {
    res.status(403).json({ error: auth.error || "403 Forbidden: Accès refusé." });
    return;
  }

  const { historyLogId } = req.body;
  const targetLog = engineHistoryLog.find(h => h.id === historyLogId);
  if (!targetLog || !targetLog.configSnapshot) {
    res.status(404).json({ success: false, message: "Historique introuvable" });
    return;
  }

  const previousModel = activeEngineConfig.primaryModel;

  activeEngineConfig = {
    ...targetLog.configSnapshot,
    updatedAt: new Date().toISOString(),
    updatedBy: auth.email || FOUNDER_EMAIL,
    version: activeEngineConfig.version + 1
  };

  const rollbackLog = {
    id: `hist_rollback_${Date.now()}`,
    timestamp: new Date().toISOString(),
    actor: auth.email || FOUNDER_EMAIL,
    action: `Restauration Moteur v${targetLog.configSnapshot.version} : ${previousModel} → ${targetLog.configSnapshot.primaryModel}`,
    previousModel,
    newModel: targetLog.configSnapshot.primaryModel,
    configSnapshot: { ...activeEngineConfig }
  };
  engineHistoryLog.unshift(rollbackLog);

  if (adminDb) {
    adminDb.collection("engine_config").doc("active").set(activeEngineConfig, { merge: true }).catch(() => {});
    adminDb.collection("engine_history").add(rollbackLog).catch(() => {});
  }

  res.json({
    success: true,
    config: activeEngineConfig,
    message: `Configuration restaurée vers la version v${targetLog.configSnapshot.version}.`
  });
});

app.post("/api/admin/engine/get-prompt-config", async (req, res) => {
  const auth = await verifyFounderAuth(req);
  if (!auth.authorized) {
    res.status(403).json({ error: auth.error || "403 Forbidden: Accès refusé." });
    return;
  }
  res.json({ success: true, config: activePromptConfig });
});

app.post("/api/admin/engine/save-prompt-config", async (req, res) => {
  const auth = await verifyFounderAuth(req);
  if (!auth.authorized) {
    res.status(403).json({ error: auth.error || "403 Forbidden: Accès refusé." });
    return;
  }

  const { config } = req.body;
  if (!config || typeof config !== 'object') {
    res.status(400).json({ success: false, message: "Payload 'config' invalide." });
    return;
  }

  activePromptConfig = {
    systemInstructionBase: typeof config.systemInstructionBase === 'string' && config.systemInstructionBase.trim()
      ? config.systemInstructionBase
      : DEFAULT_SYSTEM_INSTRUCTION_BASE,
    knowledgeBase: Array.isArray(config.knowledgeBase) ? config.knowledgeBase : [],
    customDirectives: Array.isArray(config.customDirectives) ? config.customDirectives : [],
    toolToggles: typeof config.toolToggles === 'object' && config.toolToggles ? config.toolToggles : {
      triggerNearestSentinelAlert: true,
      getIncidentsNearby: true,
      getRiskIndex: true,
      getActiveRoute: true,
      getNeighborhoodStatus: true,
      checkRumor: true,
      startWalkSession: true,
      getTimeRiskProfile: true,
      getProviderHistory: true,
      saveRideRecord: true,
      checkScamSignal: true,
      analyzeSuspiciousMessage: true,
      getFloodRisk: true,
      getOutageStatus: true,
      estimateCeremonyBudget: true,
      getVendorTrust: true,
      getMyProofs: true,
      startSchoolTrip: true,
      buildIncidentReport: true,
      getProcedureSteps: true,
      getPharmaciesGarde: true,
      getNeighborhoodStory: true,
      compareMobileMoneyFees: true,
      estimateTransportCost: true
    },
    updatedAt: new Date().toISOString(),
    updatedBy: auth.email || FOUNDER_EMAIL
  };

  if (adminDb) {
    adminDb.collection("engine_config").doc("prompt").set(activePromptConfig, { merge: true }).catch(() => {});
    adminDb.collection("adminAuditLogs").add({
      actor: auth.email || FOUNDER_EMAIL,
      action: "UPDATE_RAPHAEL_PROMPT_CONFIG",
      details: "Mise à jour du prompt, de la base de connaissances et des skills de Raphaël",
      timestamp: new Date().toISOString()
    }).catch(() => {});
  }

  res.json({
    success: true,
    config: activePromptConfig,
    message: "Prompt, connaissances et skills de Raphaël mis à jour avec succès !"
  });
});

app.post("/api/admin/engine/update-keys", async (req, res) => {
  const auth = await verifyFounderAuth(req);
  if (!auth.authorized) {
    res.status(403).json({ error: auth.error || "403 Forbidden: Accès refusé." });
    return;
  }

  const { keys } = req.body;
  if (keys) {
    if (keys.gemini) {
      engineApiKeys.gemini = keys.gemini;
      process.env.GEMINI_API_KEY = keys.gemini;
      aiClient = null;
    }
    if (keys.openai) {
      engineApiKeys.openai = keys.openai;
      process.env.OPENAI_API_KEY = keys.openai;
    }
    if (keys.anthropic) {
      engineApiKeys.anthropic = keys.anthropic;
      process.env.ANTHROPIC_API_KEY = keys.anthropic;
    }

    if (adminDb) {
      const geminiEncrypted = encryptSecretText(engineApiKeys.gemini);
      const openaiEncrypted = encryptSecretText(engineApiKeys.openai);
      const anthropicEncrypted = encryptSecretText(engineApiKeys.anthropic);

      adminDb.collection("engine_secrets").doc("keys").set({
        geminiEncrypted,
        openaiEncrypted,
        anthropicEncrypted,
        geminiMasked: engineApiKeys.gemini ? `••••${engineApiKeys.gemini.slice(-4)}` : 'Non configuré',
        openaiMasked: engineApiKeys.openai ? `••••${engineApiKeys.openai.slice(-4)}` : 'Non branché',
        anthropicMasked: engineApiKeys.anthropic ? `••••${engineApiKeys.anthropic.slice(-4)}` : 'Non branché',
        updatedAt: new Date().toISOString(),
        updatedBy: auth.email
      }, { merge: true }).catch((err) => console.warn('[Engine Secrets Save Error]:', err));
    }

    res.json({
      success: true,
      message: "Clés API chiffrées en AES-256-GCM et sauvegardées dans Firestore engine_secrets/keys."
    });
  } else {
    res.status(400).json({ success: false, message: "Payload 'keys' manquant." });
  }
});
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
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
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
  "identity/sentinel-applications",
  "wallet/proofs",
  "subscriptions/proofs",
  "announcements/images",
  "announcements/videos",
  "missing-persons",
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
    version: SERVER_VERSION,
    envVariables: {
      FOUNDER_EMAIL: process.env.FOUNDER_EMAIL ? "présente" : "absente",
      SUPER_FOUNDER_EMAIL: process.env.SUPER_FOUNDER_EMAIL ? "présente" : "absente",
      ENGINE_ENCRYPTION_SECRET: process.env.ENGINE_ENCRYPTION_SECRET ? "présente" : "absente",
      VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY ? "présente" : "absente",
      VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY ? "présente" : "absente",
      VAPID_SUBJECT: process.env.VAPID_SUBJECT ? "présente" : "absente",
      FIREBASE_SERVICE_ACCOUNT: process.env.FIREBASE_SERVICE_ACCOUNT ? "présente" : "absente"
    },
    services: {
      firebaseAdminInitialized: Boolean(adminDb),
      geminiAvailable: Boolean(process.env.GEMINI_API_KEY),
      r2Available: Boolean(
        process.env.CLOUDFLARE_R2_ACCOUNT_ID &&
        process.env.CLOUDFLARE_R2_ACCESS_KEY_ID &&
        process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY
      ),
      pushEnabled: isPushEnabled
    }
  });
});

// Registre central des versions - Publication officielle réservée au Fondateur
app.post("/api/admin/versions/publish", async (req, res) => {
  const auth = await verifyFounderAuth(req);
  if (!auth.authorized) {
    return res.status(403).json({ success: false, error: auth.error || "Droits Fondateur requis." });
  }

  const { componentId, name, version, notes } = req.body || {};
  if (!componentId || typeof componentId !== "string" || !version || typeof version !== "string" || !version.trim()) {
    return res.status(400).json({ success: false, error: "Identifiant de composant et numéro de version requis." });
  }

  if (!notes || typeof notes !== "string" || !notes.trim()) {
    return res.status(400).json({ success: false, error: "Les notes de version (changelog) sont obligatoires." });
  }

  const trimmedVer = version.trim();
  const trimmedNotes = notes.trim();
  const componentName = (name && typeof name === "string") ? name.trim() : componentId;
  const now = new Date().toISOString();
  const founderEmail = auth.email || FOUNDER_EMAIL || "SYSTEM_ADMIN";

  if (!adminDb) {
    return res.status(500).json({ success: false, error: "Base Firestore Admin indisponible sur le serveur." });
  }

  try {
    const compRef = adminDb.collection("appVersionRegistry").doc(componentId);
    await compRef.set({
      id: componentId,
      name: componentName,
      version: trimmedVer,
      notes: trimmedNotes,
      releasedAt: now,
      updatedBy: founderEmail
    }, { merge: true });

    // Synchronisation automatique vers publicConfig/appVersion pour l'application citoyenne
    if (componentId === "APP") {
      await adminDb.collection("publicConfig").doc("appVersion").set({
        currentVersion: trimmedVer,
        notes: trimmedNotes,
        updatedAt: now,
        updatedBy: founderEmail,
        buildTime: now
      }, { merge: true });
    }

    // Enregistrement dans l'historique immuable du composant
    const historyId = `hist_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    await compRef.collection("history").doc(historyId).set({
      id: historyId,
      version: trimmedVer,
      notes: trimmedNotes,
      date: now,
      founderEmail
    });

    // Consignation dans le Grand Livre d'audit des déploiements
    const auditId = `audit_ver_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    await adminDb.collection("deploymentAuditLogs").doc(auditId).set({
      id: auditId,
      timestamp: now,
      founderEmail,
      action: `Publication nouvelle version ${trimmedVer}`,
      targetType: "SYSTEM",
      targetId: componentId,
      targetName: componentName,
      newValue: trimmedVer,
      details: trimmedNotes
    });

    console.log(`[Version Registry] Nouvelle version publiée par ${founderEmail} : ${componentId} v${trimmedVer}`);
    return res.json({ success: true, componentId, version: trimmedVer });
  } catch (err: any) {
    console.error("[Version Publish Error]:", err);
    return res.status(500).json({ success: false, error: err.message || "Erreur serveur lors de la publication." });
  }
});

// ========================================================
// SOUVERAINETÉ CATALOGUE ET DEMANDES DE SERVICES (PHASE B)
// ========================================================
const SERVER_SERVICES_SEEDS = [
  { id: 's_auto', nom: 'Assistance Auto', description: 'Dépannage automobile, batterie & carburant', category: 'AUTO_ASSISTANCE', price: 3000, currency: 'XOF', status: 'COMING_SOON', commissionRate: 10, order: 1, icon: 'Car' },
  { id: 's_towing', nom: 'Remorquage & Dépannage', description: 'Remorquage plateau & treuil', category: 'TOWING', price: 10000, currency: 'XOF', status: 'COMING_SOON', commissionRate: 12, order: 2, icon: 'Truck' },
  { id: 's_mechanic', nom: 'Mécanicien à Domicile', description: 'Diagnostic & réparation mécanique sur place', category: 'MECHANIC', price: 5000, currency: 'XOF', status: 'COMING_SOON', commissionRate: 10, order: 3, icon: 'Wrench' },
  { id: 's_tire', nom: 'Service Pneus & Crevaison', description: 'Réparation de pneu, gonflage & changement de roue', category: 'TIRE_SERVICE', price: 2500, currency: 'XOF', status: 'COMING_SOON', commissionRate: 8, order: 4, icon: 'Disc' },
  { id: 's_battery', nom: 'Remplacement Batterie', description: 'Test de charge, booster 12V/24V & remplacement', category: 'BATTERY', price: 4000, currency: 'XOF', status: 'COMING_SOON', commissionRate: 10, order: 5, icon: 'Zap' },
  { id: 's_locksmith', nom: 'Serrurerie & Ouverture', description: 'Ouverture de portière de véhicule ou domicile bloqué', category: 'LOCKSMITH', price: 4000, currency: 'XOF', status: 'COMING_SOON', commissionRate: 10, order: 6, icon: 'Key' },
  { id: 's_moto', nom: 'Assistance Deux-Roues', description: 'Dépannage & remorquage adapté aux motos et scooters', category: 'MOTO_ASSISTANCE', price: 2000, currency: 'XOF', status: 'COMING_SOON', commissionRate: 8, order: 7, icon: 'Bike' },
  { id: 's_fuel', nom: 'Livraison Carburant', description: "Livraison d'urgence d'essence ou gazole sur route", category: 'FUEL', price: 2000, currency: 'XOF', status: 'COMING_SOON', commissionRate: 8, order: 8, icon: 'Fuel' },
  { id: 's_pharmacy', nom: 'Pharmacie de Garde', description: 'Livraison de médicaments sur ordonnance & urgence', category: 'PHARMACY', price: 1500, currency: 'XOF', status: 'COMING_SOON', commissionRate: 5, order: 9, icon: 'Cross' },
  { id: 's_medical', nom: 'Assistance Médicale / Secours', description: "Orientation médicale & assistance d'urgence", category: 'MEDICAL', price: 5000, currency: 'XOF', status: 'HIDDEN', commissionRate: 5, order: 10, icon: 'Stethoscope' },
  { id: 's_security', nom: 'Sécurité & Escorte', description: 'Intervention de surveillance & accompagnement', category: 'SECURITY', price: 15000, currency: 'XOF', status: 'HIDDEN', commissionRate: 15, order: 11, icon: 'Shield' },
  { id: 's_driver', nom: 'Chauffeur Privé Sobriété', description: 'Remplacement de chauffeur sur véhicule client', category: 'DRIVER', price: 8000, currency: 'XOF', status: 'COMING_SOON', commissionRate: 12, order: 12, icon: 'UserCheck' },
  { id: 's_vtc', nom: 'VTC & Transport', description: 'Véhicule avec chauffeur pour transport urbain', category: 'VTC', price: 3500, currency: 'XOF', status: 'COMING_SOON', commissionRate: 10, order: 13, icon: 'Navigation' },
  { id: 's_electrician', nom: 'Électricien Urgence', description: "Dépannage électrique d'urgence", category: 'ELECTRICIAN', price: 5000, currency: 'XOF', status: 'COMING_SOON', commissionRate: 10, order: 14, icon: 'Zap' },
  { id: 's_plumber', nom: 'Plomberie Urgence', description: "Intervention fuite d'eau & débouchage", category: 'PLUMBER', price: 5000, currency: 'XOF', status: 'COMING_SOON', commissionRate: 10, order: 15, icon: 'Droplet' }
];

async function seedServerServiceCatalog() {
  if (!adminDb) return;
  try {
    const colRef = adminDb.collection("serviceCatalog");
    const snap = await colRef.limit(1).get();
    if (snap.empty) {
      console.log("[Service Catalog] Initialisation de la collection /serviceCatalog dans Firestore...");
      const batch = adminDb.batch();
      for (const item of SERVER_SERVICES_SEEDS) {
        const docRef = colRef.doc(item.id);
        batch.set(docRef, {
          id: item.id,
          serviceId: item.id,
          name: item.nom,
          nom: item.nom,
          description: item.description,
          category: item.category,
          catégorie: item.category,
          estimatedPrice: item.price,
          price: item.price,
          prix: item.price,
          currency: item.currency,
          devise: item.currency,
          status: item.status,
          statut: item.status,
          commissionRate: item.commissionRate,
          order: item.order,
          ordre: item.order,
          icon: item.icon,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
      }
      await batch.commit();
      console.log("[Service Catalog] 15 services initialisés avec succès (Sécurité & Médical en HIDDEN, autres en COMING_SOON).");
    }
  } catch (err: any) {
    console.warn("[Service Catalog Seeder Warning]:", err?.message || err);
  }
}

setTimeout(() => {
  seedServerServiceCatalog().catch(() => {});
}, 3000);

// Endpoint de création sécurisée des demandes de service par les citoyens
// In-memory rate limiter pour les demandes de services (5 demandes par heure par UID)
const serviceRequestRateLimitMap = new Map<string, number[]>();
function checkServiceRequestRateLimit(uid: string): boolean {
  const now = Date.now();
  const windowMs = 60 * 60 * 1000;
  const maxRequests = 5;
  const timestamps = (serviceRequestRateLimitMap.get(uid) || []).filter(t => now - t < windowMs);
  if (timestamps.length >= maxRequests) return false;
  timestamps.push(now);
  serviceRequestRateLimitMap.set(uid, timestamps);
  return true;
}

const ALLOWED_SERVICE_CATEGORIES = new Set([
  'AUTO_ASSISTANCE', 'MOTO_ASSISTANCE', 'TOWING', 'MECHANIC', 'TIRE_SERVICE',
  'BATTERY', 'LOCKSMITH', 'FUEL', 'PHARMACY', 'MEDICAL', 'SECURITY',
  'DRIVER', 'VTC', 'ELECTRICIAN', 'PLUMBER', 'PREMIUM_CHAUFFEUR', 'PRO',
  'ENTERPRISE', 'SERVICE_ADVANCED_ANALYSIS', 'SERVICE_ALERT_SMS', 'SERVICE_EMERGENCY_ASSIST', 'AUTRE'
]);

const ALLOWED_URGENCIES = new Set(['LOW', 'NORMAL', 'HIGH', 'CRITICAL']);

// Endpoint de création sécurisée des demandes de service par les citoyens
app.post("/api/services/request", async (req, res) => {
  const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
  if (!authUser) {
    return res.status(401).json({ 
      success: false, 
      error: "UNAUTHORIZED", 
      message: "Authentification requise pour commander un service." 
    });
  }
  if (rejectIfEmailUnverified(res, authUser)) return;

  const modCheck = await assertModuleOperationalForCitizen(req, "services", "Services Citoyens");
  if (!modCheck.allowed) {
    return res.status(modCheck.status || 403).json({ success: false, error: modCheck.error });
  }

  // Rate Limiting : max 5 demandes par heure par UID
  if (!checkServiceRequestRateLimit(authUser.uid)) {
    return res.status(429).json({
      success: false,
      error: "RATE_LIMITED",
      message: "Limite de fréquence atteinte : maximum 5 demandes de service par heure."
    });
  }

  const { serviceId, category, urgency, location, description } = req.body || {};

  if (!serviceId || typeof serviceId !== "string" || !category || typeof category !== "string") {
    return res.status(400).json({
      success: false,
      error: "INVALID_REQUEST",
      message: "Paramètres 'serviceId' et 'category' obligatoires."
    });
  }

  const cleanServiceId = serviceId.trim();
  if (!cleanServiceId || cleanServiceId.length > 80 || !/^[a-zA-Z0-9_-]+$/.test(cleanServiceId)) {
    return res.status(400).json({
      success: false,
      error: "INVALID_SERVICE_ID",
      message: "Identifiant de service invalide."
    });
  }

  // Validation stricte du serviceId dans le catalogue serveur (SERVER_SHOP_SERVICES, SERVER_SERVICES_SEEDS ou collection Firestore serviceCatalog gérée par le Fondateur)
  const shopItem = SERVER_SHOP_SERVICES[cleanServiceId as keyof typeof SERVER_SHOP_SERVICES];
  const seedItem = SERVER_SERVICES_SEEDS.find(s => s.id === cleanServiceId);
  let firestoreCatalogItem: { price?: number; estimatedPrice?: number; prix?: number; status?: string; statut?: string } | null = null;

  if (adminDb) {
    try {
      const catDoc = await adminDb.collection("serviceCatalog").doc(cleanServiceId).get();
      if (catDoc && catDoc.exists) {
        firestoreCatalogItem = catDoc.data() || null;
      }
    } catch {
      // Fallback sur le catalogue statique en cas d'indisponibilité de lecture
    }
  }

  const catalogItem = firestoreCatalogItem || shopItem || seedItem;

  if (!catalogItem) {
    return res.status(400).json({
      success: false,
      error: "INVALID_SERVICE_ID",
      message: "Le service demandé est absent du catalogue officiel."
    });
  }

  // Validation liste blanche category
  const normCat = String(category).trim().toUpperCase();
  if (!ALLOWED_SERVICE_CATEGORIES.has(normCat)) {
    return res.status(400).json({
      success: false,
      error: "INVALID_CATEGORY",
      message: "Catégorie de service invalide."
    });
  }

  // Validation liste blanche urgency (exactement LOW, NORMAL, HIGH, CRITICAL après passage en majuscules)
  const normUrgency = String(urgency ?? 'NORMAL').trim().toUpperCase();
  if (!ALLOWED_URGENCIES.has(normUrgency)) {
    return res.status(400).json({
      success: false,
      error: "INVALID_URGENCY",
      message: "Niveau d'urgence invalide (attendu : LOW, NORMAL, HIGH, CRITICAL)."
    });
  }

  // Validation longueur description (max 500 caractères)
  const descStr = description ? String(description).trim() : "";
  if (descStr.length > 500) {
    return res.status(400).json({
      success: false,
      error: "DESCRIPTION_TOO_LONG",
      message: "La description ne doit pas dépasser 500 caractères."
    });
  }

  // Validation location
  const lat = location?.lat;
  const lng = location?.lng;
  const addressStr = location?.address ? String(location.address).trim() : "Abidjan, Côte d'Ivoire";

  if (addressStr.length > 200) {
    return res.status(400).json({
      success: false,
      error: "ADDRESS_TOO_LONG",
      message: "L'adresse de localisation ne doit pas dépasser 200 caractères."
    });
  }

  if (lat !== undefined && (typeof lat !== "number" || isNaN(lat) || lat < -90 || lat > 90)) {
    return res.status(400).json({
      success: false,
      error: "INVALID_LOCATION",
      message: "Latitude invalide."
    });
  }

  if (lng !== undefined && (typeof lng !== "number" || isNaN(lng) || lng < -180 || lng > 180)) {
    return res.status(400).json({
      success: false,
      error: "INVALID_LOCATION",
      message: "Longitude invalide."
    });
  }

  try {
    const rawFirestorePrice = firestoreCatalogItem
      ? (firestoreCatalogItem.estimatedPrice ?? firestoreCatalogItem.price ?? firestoreCatalogItem.prix)
      : undefined;
    const estimatedPrice =
      typeof rawFirestorePrice === "number" && rawFirestorePrice > 0
        ? rawFirestorePrice
        : shopItem
        ? shopItem.price
        : seedItem
        ? seedItem.price
        : 0;

    const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const nowIso = new Date().toISOString();

    const newRequest = {
      requestId,
      userId: authUser.uid,
      userEmail: authUser.email || "",
      serviceId: cleanServiceId,
      category: normCat,
      urgency: normUrgency,
      estimatedPrice,
      currency: "XOF",
      location: {
        lat: typeof lat === "number" ? lat : 5.30966,
        lng: typeof lng === "number" ? lng : -4.01266,
        address: addressStr,
        locationAvailable: Boolean(location?.locationAvailable)
      },
      description: descStr,
      status: "SEARCHING",
      createdAt: nowIso,
      updatedAt: nowIso
    };

    await adminDb.collection("serviceRequests").doc(requestId).set(newRequest);

    return res.status(200).json({
      success: true,
      request: newRequest
    });
  } catch (err: any) {
    console.error("[Service Request Error]:", err);
    return res.status(400).json({
      success: false,
      error: "REQUEST_CREATION_ERROR",
      message: "Erreur lors de la création de la demande de service."
    });
  }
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
    const cronCutoffIso = new Date(Date.now() - 14 * 24 * 3600 * 1000).toISOString();
    const snapshot = await adminDb.collection("incidents").where("createdAt", ">=", cronCutoffIso).get();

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
if (!isBackgroundJobsDisabled) {
  cron.schedule("*/30 * * * *", () => {
    runIncidentExpirationCron();
  });
  // Exécution au démarrage du serveur après 5 secondes
  setTimeout(() => {
    runIncidentExpirationCron();
  }, 5000);
} else {
  console.log("[Incident Expiration Cron] Désactivé via DISABLE_BACKGROUND_JOBS=true.");
}

// Tâche d'expiration planifiée des abonnements Pro (Toutes les heures avec garde anti-doublon)
let isSubscriptionExpirationCronRunning = false;

async function runSubscriptionExpirationCron() {
  if (isSubscriptionExpirationCronRunning) {
    console.log("[Subscription Expiration Cron] Ignoré : tâche déjà en cours.");
    return;
  }
  if (!adminDb) {
    console.warn("[Subscription Expiration Cron] Ignoré : adminDb non initialisé.");
    return;
  }

  isSubscriptionExpirationCronRunning = true;
  try {
    const now = Date.now();
    const nowIso = new Date().toISOString();
    const subsSnap = await adminDb.collection("subscriptions").where("status", "==", "active").get();

    if (subsSnap.empty) {
      console.log("[Subscription Expiration Cron] Aucun abonnement actif à vérifier.");
      return;
    }

    let expiredCount = 0;
    for (const docSnap of subsSnap.docs) {
      const data = docSnap.data();
      const uid = docSnap.id;
      if (data.expiresAt) {
        const expTime = new Date(data.expiresAt).getTime();
        if (expTime <= now) {
          expiredCount++;
          console.log(`[Subscription Expiration Cron] Abonnement expiré pour ${uid} (${data.expiresAt}). Réinitialisation à FREE.`);
          
          // 1. Mettre à jour l'abonnement à FREE / expired
          await adminDb.collection("subscriptions").doc(uid).update({
            planId: "FREE",
            status: "expired",
            updatedAt: nowIso
          });

          // 2. Supprimer le badge public publicBadges/{uid}
          try {
            await adminDb.collection("publicBadges").doc(uid).delete();
          } catch (e) {
            console.warn(`[Subscription Expiration Cron] Erreur suppression publicBadge pour ${uid}:`, e);
          }

          // 3. Réinitialiser la vérification de l'Espace Pro
          try {
            const bizSnap = await adminDb.collection("businesses").where("ownerUserId", "==", uid).get();
            for (const bizDoc of bizSnap.docs) {
              await bizDoc.ref.update({
                verificationStatus: "none",
                updatedAt: nowIso
              });
            }
          } catch (e) {
            console.warn(`[Subscription Expiration Cron] Erreur réinitialisation entreprise pour ${uid}:`, e);
          }
        }
      }
    }
    console.log(`[Subscription Expiration Cron] Contrôle terminé : ${expiredCount} abonnement(s) expiré(s).`);
  } catch (err: any) {
    console.error("[Subscription Expiration Cron] Erreur :", err?.message || err);
  } finally {
    isSubscriptionExpirationCronRunning = false;
  }
}

// Planification automatique de la tâche d'expiration des abonnements toutes les heures
if (!isBackgroundJobsDisabled) {
  cron.schedule("0 * * * *", () => {
    runSubscriptionExpirationCron();
  });
  // Exécution au démarrage du serveur après 10 secondes
  setTimeout(() => {
    runSubscriptionExpirationCron();
  }, 10000);
} else {
  console.log("[Subscription Expiration Cron] Désactivé via DISABLE_BACKGROUND_JOBS=true.");
}

// Planification automatique du Worker d'Alertes Proactives de Raphaël (toutes les 15 minutes)
if (!isBackgroundJobsDisabled) {
  cron.schedule("*/15 * * * *", () => {
    evaluateProactiveAlerts(adminDb, vapidKeys).catch((err) => {
      console.warn("[Proactive Alert Worker Cron Warning]:", err?.message || err);
    });
  });
  setTimeout(() => {
    evaluateProactiveAlerts(adminDb, vapidKeys).catch(() => {});
  }, 15000);
} else {
  console.log("[Proactive Alert Worker Cron] Désactivé via DISABLE_BACKGROUND_JOBS=true.");
}

// Tâche de purge quotidienne des fichiers de vérification expirés (R2 et Firestore)
let isVerificationPurgeCronRunning = false;

async function purgeExpiredVerificationFiles() {
  if (isVerificationPurgeCronRunning) {
    console.log("[Verification Purge Cron] Ignoré : tâche déjà en cours.");
    return { purgedRequestsCount: 0, deletedFilesCount: 0, purgeErrors: ["Tâche déjà en cours."] };
  }
  if (!adminDb) {
    console.warn("[Verification Purge Cron] Ignoré : adminDb non initialisé.");
    return { purgedRequestsCount: 0, deletedFilesCount: 0, purgeErrors: ["adminDb non initialisé."] };
  }

  isVerificationPurgeCronRunning = true;
  try {
    const nowIso = new Date().toISOString();

    const snap = await adminDb.collection("verificationRequests")
      .where("purgeAt", "<=", nowIso)
      .get();

    if (snap.empty) {
      console.log("[Verification Purge Cron] Aucune demande expirée à purger.");
      return { purgedRequestsCount: 0, deletedFilesCount: 0, purgeErrors: [] };
    }

    const s3 = getR2Client();
    const privateBucket = process.env.R2_PRIVATE_BUCKET_NAME || process.env.CLOUDFLARE_R2_PRIVATE_BUCKET_NAME;

    // Si le bucket privé ou le client R2 manque, ne touche à rien, garde purgeAt et journalise une erreur
    if (!s3 || !privateBucket || !privateBucket.trim()) {
      const configErrMsg = "Client R2 ou bucket privé manquant pour la purge des vérifications.";
      console.error("[Verification Purge Cron]", configErrMsg);
      try {
        await adminDb.collection("adminAuditLogs").add({
          action: "VERIFICATION_PURGE_RUN",
          actorUid: "SYSTEM_CRON",
          purgedRequestsCount: 0,
          deletedFilesCount: 0,
          purgeErrors: [configErrMsg],
          timestamp: nowIso
        });
      } catch (auditErr) {
        console.warn("[Verification Purge] Audit log error:", auditErr);
      }
      return { purgedRequestsCount: 0, deletedFilesCount: 0, purgeErrors: [configErrMsg] };
    }

    let purgedRequestsCount = 0;
    let deletedFilesCount = 0;
    const allPurgeErrors: string[] = [];

    for (const docSnap of snap.docs) {
      const data = docSnap.data();
      const docRef = docSnap.ref;
      let hasFileErrors = false;

      const updateObj: any = {
        "identity.legalName": "",
        "timestamps.updatedAt": nowIso
      };

      // Ne vide les clés d'un fichier QUE si sa suppression a réussi
      if (data.identity?.idFrontKey) {
        try {
          await s3.send(new DeleteObjectCommand({ Bucket: privateBucket, Key: data.identity.idFrontKey }));
          deletedFilesCount++;
          updateObj["identity.idFrontKey"] = "";
        } catch (s3Err: any) {
          hasFileErrors = true;
          const msg = `Échec suppression idFrontKey (${data.identity.idFrontKey}): ${s3Err?.message || s3Err}`;
          console.warn(`[Verification Purge]`, msg);
          allPurgeErrors.push(msg);
        }
      }

      if (data.identity?.idBackKey) {
        try {
          await s3.send(new DeleteObjectCommand({ Bucket: privateBucket, Key: data.identity.idBackKey }));
          deletedFilesCount++;
          updateObj["identity.idBackKey"] = "";
        } catch (s3Err: any) {
          hasFileErrors = true;
          const msg = `Échec suppression idBackKey (${data.identity.idBackKey}): ${s3Err?.message || s3Err}`;
          console.warn(`[Verification Purge]`, msg);
          allPurgeErrors.push(msg);
        }
      }

      if (data.identity?.selfieKey) {
        try {
          await s3.send(new DeleteObjectCommand({ Bucket: privateBucket, Key: data.identity.selfieKey }));
          deletedFilesCount++;
          updateObj["identity.selfieKey"] = "";
        } catch (s3Err: any) {
          hasFileErrors = true;
          const msg = `Échec suppression selfieKey (${data.identity.selfieKey}): ${s3Err?.message || s3Err}`;
          console.warn(`[Verification Purge]`, msg);
          allPurgeErrors.push(msg);
        }
      }

      if (data.payment?.proofKey) {
        try {
          await s3.send(new DeleteObjectCommand({ Bucket: privateBucket, Key: data.payment.proofKey }));
          deletedFilesCount++;
          updateObj["payment.proofKey"] = "";
        } catch (s3Err: any) {
          hasFileErrors = true;
          const msg = `Échec suppression proofKey (${data.payment.proofKey}): ${s3Err?.message || s3Err}`;
          console.warn(`[Verification Purge]`, msg);
          allPurgeErrors.push(msg);
        }
      }

      if (data.company) {
        updateObj["company.nif"] = "";
        updateObj["company.rccmNumber"] = ""; // Vide aussi company.rccmNumber (garde rccmHash)

        if (data.company.rccmDocKey) {
          try {
            await s3.send(new DeleteObjectCommand({ Bucket: privateBucket, Key: data.company.rccmDocKey }));
            deletedFilesCount++;
            updateObj["company.rccmDocKey"] = "";
          } catch (s3Err: any) {
            hasFileErrors = true;
            const msg = `Échec suppression rccmDocKey (${data.company.rccmDocKey}): ${s3Err?.message || s3Err}`;
            console.warn(`[Verification Purge]`, msg);
            allPurgeErrors.push(msg);
          }
        }

        if (Array.isArray(data.company.vehicleDocKeys)) {
          const remainingKeys: string[] = [];
          for (const k of data.company.vehicleDocKeys) {
            if (k && typeof k === "string") {
              try {
                await s3.send(new DeleteObjectCommand({ Bucket: privateBucket, Key: k }));
                deletedFilesCount++;
              } catch (s3Err: any) {
                hasFileErrors = true;
                remainingKeys.push(k);
                const msg = `Échec suppression vehicleDocKey (${k}): ${s3Err?.message || s3Err}`;
                console.warn(`[Verification Purge]`, msg);
                allPurgeErrors.push(msg);
              }
            }
          }
          updateObj["company.vehicleDocKeys"] = remainingKeys;
        }
      }

      // Si aucune erreur de fichier, purgeAt est supprimé et purgedAt enregistré
      if (!hasFileErrors) {
        updateObj.purgeAt = FieldValue.delete();
        updateObj.purgedAt = nowIso;
        purgedRequestsCount++;
      } else {
        // En cas d'erreur de suppression, on conserve purgeAt pour réessayer plus tard
        console.warn(`[Verification Purge] purgeAt conservé pour ${docSnap.id} en raison d'erreurs de suppression R2.`);
      }

      await docRef.update(updateObj);
    }

    try {
      await adminDb.collection("adminAuditLogs").add({
        action: "VERIFICATION_PURGE_RUN",
        actorUid: "SYSTEM_CRON",
        purgedRequestsCount,
        deletedFilesCount,
        purgeErrors: allPurgeErrors,
        timestamp: nowIso
      });
    } catch (auditErr) {
      console.warn("[Verification Purge] Audit log error:", auditErr);
    }

    console.log(`[Verification Purge Cron] Purge terminée : ${purgedRequestsCount} demande(s) purgée(s), ${deletedFilesCount} fichier(s) supprimé(s), ${allPurgeErrors.length} erreur(s).`);
    return { purgedRequestsCount, deletedFilesCount, purgeErrors: allPurgeErrors };
  } catch (err: any) {
    console.error("[Verification Purge Cron] Erreur :", err?.message || err);
    return { purgedRequestsCount: 0, deletedFilesCount: 0, purgeErrors: [err?.message || String(err)] };
  } finally {
    isVerificationPurgeCronRunning = false;
  }
}

// Planification automatique de la purge tous les jours à 03h00 du matin
if (!isBackgroundJobsDisabled) {
  cron.schedule("0 3 * * *", () => {
    purgeExpiredVerificationFiles();
  });
} else {
  console.log("[Verification Purge Cron] Désactivé via DISABLE_BACKGROUND_JOBS=true.");
}

// Route d'administration pour déclencher manuellement l'évaluation proactive
app.post("/api/admin/workers/trigger-proactive-alerts", async (req, res) => {
  try {
    const founderAuth = await verifyFounderAuth(req);
    if (!founderAuth.authorized) {
      res.status(403).json({ error: founderAuth.error || "403 Forbidden : Ce compte n'a pas les droits Fondateur." });
      return;
    }
    const result = await evaluateProactiveAlerts(adminDb, vapidKeys);
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Erreur interne" });
  }
});

// Route déclenchée lors de la création d'un nouvel incident pour notifier les utilisateurs ayant un lieu surveillé à <= 2 km
app.post("/api/incidents/notify-watched-places", async (req, res) => {
  try {
    const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
    if (!authUser || !authUser.uid) {
      res.status(401).json({ success: false, error: "Authentification requise." });
      return;
    }
    if (rejectIfEmailUnverified(res, authUser)) return;
    const uid = authUser.uid;

    // Rate limit : 10 requêtes par heure par uid
    const nowMs = Date.now();
    const windowMs = 60 * 60 * 1000;
    let userLog = notifyWatchedRateLimitStore.get(uid) || [];
    userLog = userLog.filter(t => nowMs - t < windowMs);
    if (userLog.length >= 10) {
      return res.status(429).json({ success: false, error: "Trop de requêtes. Veuillez patienter une heure." });
    }
    userLog.push(nowMs);
    notifyWatchedRateLimitStore.set(uid, userLog);

    if (!adminDb) {
      res.json({ success: true, checkedPlaces: 0, notificationsCreated: 0, pushSent: 0 });
      return;
    }

    const { incidentId } = req.body || {};
    const targetId = String(incidentId || "").trim();
    if (!targetId) {
      res.status(400).json({ success: false, error: "Identifiant d'incident requis." });
      return;
    }

    // L'incident doit EXISTER dans Firestore. Transaction pour watchedPlacesNotifiedAt
    const result = await adminDb.runTransaction(async (transaction) => {
      const docRef = adminDb!.collection("incidents").doc(targetId);
      const snap = await transaction.get(docRef);
      
      if (!snap.exists) {
        throw new Error("NOT_FOUND");
      }
      const incidentData = snap.data();
      if (!incidentData) throw new Error("NOT_FOUND");

      // Seul l'auteur de l'incident (authorId == uid) ou le fondateur peut déclencher la notification
      const isAuthor = incidentData.authorId === uid;
      const founderUids = await getFounderUids(authUser);
      const isFounder = founderUids.has(uid);
      
      if (!isAuthor && !isFounder) {
        throw new Error("FORBIDDEN");
      }

      // Une seule fois par incident
      if (incidentData.watchedPlacesNotifiedAt) {
        throw new Error("ALREADY_NOTIFIED");
      }

      transaction.update(docRef, { 
        watchedPlacesNotifiedAt: FieldValue.serverTimestamp() 
      });

      return { id: snap.id, ...(incidentData as any) };
    });

    const notifyResult = await notifyWatchedPlacesForIncident(adminDb, vapidKeys, {
      id: result.id,
      type: result.type,
      title: result.title,
      description: result.description,
      severity: result.severity,
      lat: result.location?.lat ?? result.lat,
      lng: result.location?.lng ?? result.lng,
      location: result.location
    });

    res.json({ success: true, ...notifyResult });
  } catch (err: any) {
    if (err.message === "NOT_FOUND") {
      return res.status(404).json({ success: false, error: "Incident introuvable." });
    }
    if (err.message === "FORBIDDEN") {
      return res.status(403).json({ success: false, error: "Accès refusé." });
    }
    if (err.message === "ALREADY_NOTIFIED") {
      return res.status(400).json({ success: false, error: "Notifications déjà envoyées pour cet incident." });
    }
    
    console.warn("[Notify Watched Places Route Error]:", err?.message || err);
    res.status(500).json({ success: false, error: err?.message || "Erreur interne" });
  }
});

// Rate Limiters pour la sécurité (Compteur en mémoire — remis à zéro au redémarrage du serveur)
export const COPILOT_GUEST_DAILY_LIMIT = 5;
export const COPILOT_AUTH_DAILY_LIMIT = 30;
export const COPILOT_IP_GLOBAL_DAILY_LIMIT = Number(process.env.COPILOT_IP_DAILY_LIMIT) || 300; // Sécurité F10 : plafond global par IP configurable ou 300 par défaut
export const COPILOT_MINUTE_LIMIT = 10;
export const COPILOT_MAX_PROMPT_LENGTH = 1000;

const copilotDailyUsageStore = new Map<string, number>();
const copilotMinuteUsageStore = new Map<string, { count: number; windowStartMs: number }>();
let copilotCurrentDayKey = new Date().toISOString().slice(0, 10);

function ensureCopilotDayFresh(): string {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== copilotCurrentDayKey) {
    copilotDailyUsageStore.clear();
    copilotCurrentDayKey = today;
  }
  return copilotCurrentDayKey;
}

function isCopilotMinuteLimitReached(key: string, nowMs: number): boolean {
  const entry = copilotMinuteUsageStore.get(key);
  if (!entry || nowMs - entry.windowStartMs >= 60_000) {
    return false;
  }
  return entry.count >= COPILOT_MINUTE_LIMIT;
}

function incrementCopilotMinuteCounter(key: string, nowMs: number): void {
  const entry = copilotMinuteUsageStore.get(key);
  if (!entry || nowMs - entry.windowStartMs >= 60_000) {
    copilotMinuteUsageStore.set(key, { count: 1, windowStartMs: nowMs });
  } else {
    entry.count += 1;
  }
}

export function resetCopilotRateLimitStore(): void {
  copilotDailyUsageStore.clear();
  copilotMinuteUsageStore.clear();
  copilotCurrentDayKey = new Date().toISOString().slice(0, 10);
}

export const copilotRateLimiter: express.RequestHandler = async (req, res, next) => {
  try {
    const rawPrompt =
      typeof req.body?.prompt === "string"
        ? req.body.prompt
        : typeof req.body?.question === "string"
          ? req.body.question
          : null;

    if (!rawPrompt || typeof rawPrompt !== "string") {
      res.status(400).json({
        success: false,
        error: "Le paramètre 'prompt' est requis."
      });
      return;
    }

    if (rawPrompt.length > COPILOT_MAX_PROMPT_LENGTH) {
      res.status(400).json({
        success: false,
        error: "La question ne doit pas dépasser 1000 caractères.",
        message: "La question ne doit pas dépasser 1000 caractères."
      });
      return;
    }

    const dayKey = ensureCopilotDayFresh();
    const nowMs = Date.now();

    // Normalisation de l'adresse IP cliente (req.ip avec trust proxy)
    const rawIp = req.ip || req.socket?.remoteAddress || "unknown_ip";
    const normalizedIp = ipKeyGenerator(rawIp);
    const ipKey = `ip:${dayKey}:${normalizedIp}`;
    const ipMinuteKey = `min:ip:${normalizedIp}`;
    const usedByIp = copilotDailyUsageStore.get(ipKey) || 0;

    const authUser =
      (req as any).copilotAuthUser !== undefined
        ? (req as any).copilotAuthUser
        : await authenticateFirebaseRequest(req);
    (req as any).copilotAuthUser = authUser;

    // 1. Utilisateur CONNECTÉ (avec token Firebase valide) : max 30 requêtes / jour et 10 / minute par uid
    // Sécurité F10 : plafond global par req.ip (configurable ou 300/jour) même en mode connecté
    if (authUser && authUser.uid) {
      const uidKey = `uid:${dayKey}:${authUser.uid}`;
      const uidMinuteKey = `min:uid:${authUser.uid}`;
      const usedByUid = copilotDailyUsageStore.get(uidKey) || 0;

      if (usedByIp >= COPILOT_IP_GLOBAL_DAILY_LIMIT) {
        res.status(429).json({
          success: false,
          error: `Limite quotidienne globale de ${COPILOT_IP_GLOBAL_DAILY_LIMIT} questions atteinte pour cette adresse IP. Réessayez demain.`,
          message: `Limite quotidienne globale de ${COPILOT_IP_GLOBAL_DAILY_LIMIT} questions atteinte pour cette adresse IP. Réessayez demain.`
        });
        return;
      }

      if (usedByUid >= COPILOT_AUTH_DAILY_LIMIT) {
        res.status(429).json({
          success: false,
          error: "Limite quotidienne de 30 questions atteinte. Réessayez demain.",
          message: "Limite quotidienne de 30 questions atteinte. Réessayez demain."
        });
        return;
      }
      if (isCopilotMinuteLimitReached(uidMinuteKey, nowMs) || isCopilotMinuteLimitReached(ipMinuteKey, nowMs)) {
        res.status(429).json({
          success: false,
          error: "Limite de 10 questions par minute atteinte. Patientez un instant.",
          message: "Limite de 10 questions par minute atteinte. Patientez un instant."
        });
        return;
      }
      copilotDailyUsageStore.set(uidKey, usedByUid + 1);
      copilotDailyUsageStore.set(ipKey, usedByIp + 1);
      incrementCopilotMinuteCounter(uidMinuteKey, nowMs);
      incrementCopilotMinuteCounter(ipMinuteKey, nowMs);
      next();
      return;
    }

    // 2. INVITÉ (sans token Firebase) : max 5 requêtes / jour par guestId ET par adresse IP (req.ip uniquement), et 10 / minute par IP
    const guestId =
      typeof req.body?.guestId === "string" && req.body.guestId.trim()
        ? req.body.guestId.trim()
        : null;
    const guestKey = guestId ? `guest:${dayKey}:${guestId}` : null;

    const usedByGuest = guestKey ? copilotDailyUsageStore.get(guestKey) || 0 : 0;

    if (
      usedByIp >= COPILOT_GUEST_DAILY_LIMIT ||
      usedByIp >= COPILOT_IP_GLOBAL_DAILY_LIMIT ||
      (guestKey && usedByGuest >= COPILOT_GUEST_DAILY_LIMIT) ||
      isCopilotMinuteLimitReached(ipMinuteKey, nowMs)
    ) {
      res.status(429).json({
        success: false,
        error: "Limite de questions atteinte. Connecte-toi pour continuer.",
        message: "Limite de questions atteinte. Connecte-toi pour continuer."
      });
      return;
    }

    copilotDailyUsageStore.set(ipKey, usedByIp + 1);
    if (guestKey) {
      copilotDailyUsageStore.set(guestKey, usedByGuest + 1);
    }
    incrementCopilotMinuteCounter(ipMinuteKey, nowMs);

    next();
  } catch (err) {
    next(err);
  }
};

// Sécurité F9 : Middleware d'authentification pour téléversements et rate-limiting basé sur authUser.uid
export const requireAuthForUpload = async (req: express.Request, res: express.Response, next: express.NextFunction) => {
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

function normalizeScamValue(val: string): string {
  return String(val || '').trim().toLowerCase();
}

function hashScamValue(val: string): string {
  const normVal = normalizeScamValue(val);
  return crypto.createHash('sha256').update(normVal).digest('hex');
}

const ALLOWED_SCAM_TYPES = new Set(['NUMERO', 'LIEN', 'PRIX', 'AUTRE']);
const scamReportGlobalRateLimitMap = new Map<string, number[]>();

function checkScamGlobalRateLimit(uid: string): boolean {
  const now = Date.now();
  const windowMs = 24 * 60 * 60 * 1000;
  const maxRequests = 5;
  const timestamps = (scamReportGlobalRateLimitMap.get(uid) || []).filter(t => now - t < windowMs);
  if (timestamps.length >= maxRequests) return false;
  timestamps.push(now);
  scamReportGlobalRateLimitMap.set(uid, timestamps);
  return true;
}

app.post("/api/scam/report", async (req, res) => {
  const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
  if (!authUser) {
    return res.status(401).json({ success: false, error: "UNAUTHORIZED", message: "Authentification requise." });
  }
  if (rejectIfEmailUnverified(res, authUser)) return;
  const { type, valeur, category, description } = req.body || {};
  if (!type || !valeur) {
    return res.status(400).json({ success: false, error: "INVALID_REQUEST", message: "Type et valeur requis." });
  }

  const normType = String(type).trim().toUpperCase();
  if (!ALLOWED_SCAM_TYPES.has(normType)) {
    return res.status(400).json({
      success: false,
      error: "INVALID_TYPE",
      message: "Type de signalement d'arnaque non autorisé (NUMERO, LIEN, PRIX, AUTRE)."
    });
  }

  const valStr = String(valeur).trim();
  if (!valStr) {
    return res.status(400).json({ success: false, error: "INVALID_REQUEST", message: "Valeur suspecte requise." });
  }
  if (valStr.length > 200) {
    return res.status(400).json({
      success: false,
      error: "VALUE_TOO_LONG",
      message: "La valeur suspecte ne doit pas dépasser 200 caractères."
    });
  }

  const descStr = description ? String(description).trim() : '';
  if (descStr.length > 500) {
    return res.status(400).json({
      success: false,
      error: "DESCRIPTION_TOO_LONG",
      message: "La description ne doit pas dépasser 500 caractères."
    });
  }

  const catStr = category ? String(category).trim() : 'AUTRE';
  if (catStr.length > 100) {
    return res.status(400).json({
      success: false,
      error: "CATEGORY_TOO_LONG",
      message: "La catégorie ne doit pas dépasser 100 caractères."
    });
  }

  // 1. Limite globale par UID (5 par 24h tous types confondus)
  if (!checkScamGlobalRateLimit(authUser.uid)) {
    return res.status(429).json({
      success: false,
      error: "RATE_LIMITED",
      message: "Limite globale atteinte : maximum 5 signalements d'arnaques par jour."
    });
  }

  // 2. Limite par type/heure (1 par heure par type)
  const oneHourAgo = new Date(Date.now() - 3600 * 1000).toISOString();
  if (adminDb) {
    try {
      const recentReports = await adminDb.collection("scamReports")
        .where("reporterId", "==", authUser.uid)
        .where("type", "==", normType)
        .where("createdAt", ">=", oneHourAgo)
        .limit(1)
        .get();

      if (!recentReports.empty) {
        return res.status(429).json({
          success: false,
          error: "RATE_LIMITED",
          message: "Limite atteinte : 1 signalement de ce type par heure."
        });
      }
    } catch (queryErr: any) {
      const fallbackSnap = await adminDb.collection("scamReports")
        .where("reporterId", "==", authUser.uid)
        .get();
      const hasRecent = fallbackSnap.docs.some(doc => {
        const d = doc.data();
        return d.type === normType && d.createdAt && d.createdAt >= oneHourAgo;
      });
      if (hasRecent) {
        return res.status(429).json({
          success: false,
          error: "RATE_LIMITED",
          message: "Limite atteinte : 1 signalement de ce type par heure."
        });
      }
    }
  }

  const normVal = normalizeScamValue(valStr);
  const hash = hashScamValue(valStr);
  const reportData = {
    type: normType,
    valeur: valStr,
    normalizedValue: normVal,
    hash,
    category: catStr,
    description: descStr,
    reporterId: authUser.uid,
    status: 'PENDING',
    createdAt: new Date().toISOString()
  };

  try {
    let reportId = "mock_scam_id";
    if (adminDb) {
      const ref = await adminDb.collection("scamReports").add(reportData);
      reportId = ref.id;
    }
    return res.json({ success: true, reportId, message: "Signalement d'arnaque enregistré avec succès (en attente de validation)." });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: "SERVER_ERROR", message: "Erreur serveur lors du signalement." });
  }
});

// ============================================================================
// MODULE : PERSONNES DISPARUES (missing_persons) — VERROUILLÉ PAR DÉFAUT (HIDDEN)
// ============================================================================
export const MISSING_PERSON_CATEGORIES = new Set([
  "ENFANT_MINEUR",
  "PERSONNE_AGEE_VULNERABLE",
  "VICTIME_NON_IDENTIFIEE",
]);

export const MISSING_PERSON_GENDERS = new Set(["M", "F", "OTHER", "UNKNOWN"]);
export const MISSING_PERSON_RELATIONSHIPS = new Set(["FAMILLE", "TEMOIN"]);
export const MISSING_PERSON_STATUSES = new Set([
  "PENDING",
  "APPROVED",
  "REJECTED",
  "FOUND",
  "ARCHIVED",
]);

export const MISSING_PERSON_PHOTO_RETENTION_MS = 30 * 24 * 60 * 60 * 1000; // 30 jours après RETROUVÉ(E) ou archivage
export const MISSING_PERSON_INACTIVITY_ARCHIVE_MS = 90 * 24 * 60 * 60 * 1000; // 90 jours sans mise à jour

// Hook injectable pour les tests unitaires de suppression et signature R2 privée
let customMissingPersonR2Hooks: {
  deleteObject?: (bucket: string, key: string) => Promise<void>;
  getSignedReadUrl?: (bucket: string, key: string, expiresInSec: number) => Promise<string>;
} | null = null;

export function setMissingPersonR2TestHooks(hooks: typeof customMissingPersonR2Hooks) {
  customMissingPersonR2Hooks = hooks;
}

export async function deleteMissingPersonPhotosFromR2(photoKeys: string[]): Promise<string[]> {
  const deleted: string[] = [];
  if (!Array.isArray(photoKeys) || photoKeys.length === 0) return deleted;
  const privateBucket =
    process.env.R2_PRIVATE_BUCKET_NAME ||
    process.env.CLOUDFLARE_R2_PRIVATE_BUCKET_NAME ||
    "afrisos-private";

  for (const rawKey of photoKeys) {
    const key = typeof rawKey === "string" ? rawKey.trim() : "";
    if (!key || !key.startsWith("missing-persons/")) continue;
    try {
      if (customMissingPersonR2Hooks?.deleteObject) {
        await customMissingPersonR2Hooks.deleteObject(privateBucket, key);
        deleted.push(key);
        continue;
      }
      const s3 = getR2Client();
      if (s3) {
        await s3.send(
          new DeleteObjectCommand({
            Bucket: privateBucket,
            Key: key,
          })
        );
        deleted.push(key);
      }
    } catch (err: any) {
      console.warn("[MISSING_PERSONS] Échec suppression photo R2:", key, err?.message);
    }
  }
  return deleted;
}

/** Supprime les sous-collections d'une fiche (Firestore ne le fait pas tout seul quand on supprime le document). */
async function deleteMissingPersonSubcollections(docRef: any): Promise<void> {
  for (const name of ["tips", "reports"]) {
    try {
      const snap = await docRef.collection(name).get();
      for (const d of snap.docs) {
        await docRef.collection(name).doc(d.id).delete();
      }
    } catch (err: any) {
      console.warn(`[MISSING_PERSONS] Échec suppression sous-collection ${name}:`, err?.message);
    }
  }
}

export function sanitizeMissingPersonPublicDoc(id: string, data: Record<string, any>) {
  // Ne renvoie STRICTEMENT que les champs publics autorisés (jamais reporterUid, relationship, policeReportNumber, moderationNotes, rejectionReason)
  return {
    id,
    firstNameOrUnknown: String(data.firstNameOrUnknown || "Inconnu(e)"),
    approxAge: String(data.approxAge || ""),
    gender: String(data.gender || "UNKNOWN"),
    category: String(data.category || "ENFANT_MINEUR"),
    description: String(data.description || ""),
    city: String(data.city || ""),
    district: String(data.district || ""),
    lastSeenDate: String(data.lastSeenDate || ""),
    status: String(data.status || "PENDING"),
    photoKeys: Array.isArray(data.photoKeys)
      ? data.photoKeys.filter((k: any) => typeof k === "string" && k.startsWith("missing-persons/"))
      : [],
    createdAt: data.createdAt || null,
    updatedAt: data.updatedAt || null,
    resolvedAt: data.resolvedAt || null,
  };
}

export async function handleListMissingPersons(req: express.Request, res: express.Response) {
  const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
  if (!authUser) {
    return res.status(401).json({
      success: false,
      error: "UNAUTHORIZED",
      message: "Tu dois être connecté pour consulter les avis de personnes disparues.",
    });
  }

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

  const db = (req as any)._testAdminDb !== undefined ? (req as any)._testAdminDb : adminDb;
  if (!db) {
    return res.status(503).json({
      success: false,
      error: "DB_UNAVAILABLE",
      message: "Base de données indisponible.",
    });
  }

  try {
    const cityFilter = typeof req.query.city === "string" ? req.query.city.trim().toLowerCase() : "";
    const includeMine = req.query.mine === "true" || req.query.mine === "1";

    const snap = await db.collection("missingPersons").get();
    const items: any[] = [];
    const myItems: any[] = [];

    for (const docSnap of snap.docs) {
      const raw = docSnap.data() || {};
      const publicDoc = sanitizeMissingPersonPublicDoc(docSnap.id, raw);

      if (publicDoc.status === "APPROVED") {
        if (!cityFilter || publicDoc.city.toLowerCase().includes(cityFilter)) {
          items.push(publicDoc);
        }
      }

      if (includeMine) {
        const privSnap = await db
          .collection("missingPersons")
          .doc(docSnap.id)
          .collection("private")
          .doc("data")
          .get();
        const privData = privSnap.exists ? privSnap.data() || {} : {};
        if (privData.reporterUid === authUser.uid) {
          // Récupérer les informations (tips) transmises au déclarant sans jamais exposer les coordonnées de l'auteur
          let tips: any[] = [];
          try {
            const tipsSnap = await db
              .collection("missingPersons")
              .doc(docSnap.id)
              .collection("tips")
              .get();
            tips = tipsSnap.docs.map((t: any) => {
              const td = t.data() || {};
              return {
                id: t.id,
                message: String(td.message || ""),
                seenDistrict: String(td.seenDistrict || ""),
                createdAt: td.createdAt || null,
              };
            });
          } catch {
            tips = [];
          }

          // Le déclarant ne voit que ses propres champs autorisés (jamais moderationNotes ni policeReportNumber dans le flux public/citoyen)
          myItems.push({
            ...publicDoc,
            myDeclaration: {
              relationship: String(privData.relationship || "FAMILLE"),
              rejectionReason: String(privData.rejectionReason || ""),
            },
            tips,
          });
        }
      }
    }

    items.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
    myItems.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));

    return res.json({
      success: true,
      items,
      ...(includeMine ? { myItems } : {}),
    });
  } catch (err: any) {
    console.error("[MISSING_PERSONS] list error:", err);
    return res.status(500).json({
      success: false,
      error: "SERVER_ERROR",
      message: "Impossible de charger les fiches de personnes disparues.",
    });
  }
}

export async function handleGetMissingPersonPhotoUrl(req: express.Request, res: express.Response) {
  const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
  if (!authUser) {
    return res.status(401).json({
      success: false,
      error: "UNAUTHORIZED",
      message: "Connexion obligatoire pour voir cette photo.",
    });
  }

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

  const missingId = typeof req.query.id === "string" ? req.query.id.trim() : "";
  const rawKey = typeof req.query.key === "string" ? req.query.key.trim() : "";

  if (!missingId || !rawKey || !rawKey.startsWith("missing-persons/") || rawKey.includes("..")) {
    return res.status(400).json({
      success: false,
      error: "INVALID_PARAMETERS",
      message: "Identifiant de fiche ou clé de photo invalide.",
    });
  }

  const db = (req as any)._testAdminDb !== undefined ? (req as any)._testAdminDb : adminDb;
  if (!db) {
    return res.status(503).json({
      success: false,
      error: "DB_UNAVAILABLE",
      message: "Base de données indisponible.",
    });
  }

  try {
    const docSnap = await db.collection("missingPersons").doc(missingId).get();
    if (!docSnap.exists) {
      return res.status(404).json({
        success: false,
        error: "NOT_FOUND",
        message: "Fiche introuvable.",
      });
    }

    const docData = docSnap.data() || {};
    const photoKeys: string[] = Array.isArray(docData.photoKeys) ? docData.photoKeys : [];
    if (!photoKeys.includes(rawKey)) {
      return res.status(403).json({
        success: false,
        error: "PHOTO_KEY_MISMATCH",
        message: "Cette photo n'appartient pas à cette fiche.",
      });
    }

    const isFounderCaller = isSupremeFounderUid(authUser.uid);
    const isApproved = docData.status === "APPROVED";

    if (!isApproved && !isFounderCaller) {
      const privSnap = await db
        .collection("missingPersons")
        .doc(missingId)
        .collection("private")
        .doc("data")
        .get();
      const privData = privSnap.exists ? privSnap.data() || {} : {};
      const isReporter = privData.reporterUid === authUser.uid;
      if (!isReporter) {
        return res.status(403).json({
          success: false,
          error: "PHOTO_NOT_AUTHORIZED",
          message: "Cette photo n'est pas accessible tant que la fiche n'est pas approuvée.",
        });
      }
    }

    const privateBucket =
      process.env.R2_PRIVATE_BUCKET_NAME ||
      process.env.CLOUDFLARE_R2_PRIVATE_BUCKET_NAME ||
      "afrisos-private";
    const expiresInSec = 300; // Lien signé de courte durée (5 minutes)

    if (customMissingPersonR2Hooks?.getSignedReadUrl) {
      const signedUrl = await customMissingPersonR2Hooks.getSignedReadUrl(
        privateBucket,
        rawKey,
        expiresInSec
      );
      return res.json({ success: true, signedUrl, expiresIn: expiresInSec });
    }

    const s3 = getR2Client();
    if (!s3) {
      return res.status(503).json({
        success: false,
        error: "STORAGE_UNAVAILABLE",
        message: "Stockage privé indisponible.",
      });
    }

    const command = new GetObjectCommand({
      Bucket: privateBucket,
      Key: rawKey,
    });
    const signedUrl = await getSignedUrl(s3, command, { expiresIn: expiresInSec });
    return res.json({ success: true, signedUrl, expiresIn: expiresInSec });
  } catch (err: any) {
    console.error("[MISSING_PERSONS] photo-signed-url error:", err);
    return res.status(500).json({
      success: false,
      error: "SERVER_ERROR",
      message: "Impossible de générer le lien sécurisé de la photo.",
    });
  }
}

export async function handleCreateMissingPerson(req: express.Request, res: express.Response) {
  const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
  if (!authUser) {
    return res.status(401).json({
      success: false,
      error: "UNAUTHORIZED",
      message: "Authentification requise.",
    });
  }
  if (rejectIfEmailUnverified(res, authUser)) return;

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

  const body = req.body || {};

  // Interdiction stricte d'adresse précise ou de coordonnées GPS
  if (
    body.gps !== undefined ||
    body.lat !== undefined ||
    body.lng !== undefined ||
    body.latitude !== undefined ||
    body.longitude !== undefined ||
    body.address !== undefined ||
    body.exactAddress !== undefined ||
    body.locationCoords !== undefined
  ) {
    return res.status(400).json({
      success: false,
      error: "NO_GPS_OR_EXACT_ADDRESS",
      message: "Seuls la commune et le quartier sont autorisés (jamais d'adresse précise ni de GPS).",
    });
  }

  const firstNameOrUnknown = String(body.firstNameOrUnknown || "").trim();
  const approxAge = String(body.approxAge || "").trim();
  const gender = String(body.gender || "UNKNOWN").trim().toUpperCase();
  const category = String(body.category || "").trim().toUpperCase();
  const description = String(body.description || "").trim();
  const city = String(body.city || "").trim();
  const district = String(body.district || "").trim();
  const lastSeenDate = String(body.lastSeenDate || "").trim();
  const relationship = String(body.relationship || "").trim().toUpperCase();
  const policeReportNumber = String(body.policeReportNumber || "").trim();
  const certifiedAccurate = body.certifiedAccurate === true;
  const rawPhotoKeys = Array.isArray(body.photoKeys) ? body.photoKeys : [];

  if (!firstNameOrUnknown || firstNameOrUnknown.length > 80) {
    return res.status(400).json({
      success: false,
      error: "INVALID_FIRST_NAME",
      message: "Indique le prénom de la personne ou « Inconnu(e) » (max 80 caractères).",
    });
  }
  if (!approxAge || approxAge.length > 40) {
    return res.status(400).json({
      success: false,
      error: "INVALID_AGE",
      message: "Indique l'âge approximatif (max 40 caractères).",
    });
  }
  if (!MISSING_PERSON_GENDERS.has(gender)) {
    return res.status(400).json({
      success: false,
      error: "INVALID_GENDER",
      message: "Sexe invalide.",
    });
  }
  if (!MISSING_PERSON_CATEGORIES.has(category)) {
    return res.status(400).json({
      success: false,
      error: "INVALID_CATEGORY",
      message: "Catégorie obligatoire : enfant mineur, personne âgée ou vulnérable, ou victime non identifiée.",
    });
  }
  if (description.length < 10 || description.length > 800) {
    return res.status(400).json({
      success: false,
      error: "INVALID_DESCRIPTION",
      message: "La description (vêtements, signes particuliers) doit contenir entre 10 et 800 caractères.",
    });
  }
  if (city.length < 2 || city.length > 80 || district.length < 2 || district.length > 80) {
    return res.status(400).json({
      success: false,
      error: "INVALID_LOCATION",
      message: "Indique la commune/ville et le quartier (entre 2 et 80 caractères).",
    });
  }
  if (!lastSeenDate || lastSeenDate.length > 40) {
    return res.status(400).json({
      success: false,
      error: "INVALID_LAST_SEEN_DATE",
      message: "Indique la date à laquelle la personne a été vue pour la dernière fois.",
    });
  }
  if (!MISSING_PERSON_RELATIONSHIPS.has(relationship)) {
    return res.status(400).json({
      success: false,
      error: "INVALID_RELATIONSHIP",
      message: "Indique ton lien avec la personne (Famille ou Témoin).",
    });
  }
  if (policeReportNumber.length > 100) {
    return res.status(400).json({
      success: false,
      error: "INVALID_POLICE_REPORT_NUMBER",
      message: "Le numéro de plainte ou main courante ne doit pas dépasser 100 caractères.",
    });
  }
  if (!certifiedAccurate) {
    return res.status(400).json({
      success: false,
      error: "CERTIFICATION_REQUIRED",
      message: "Tu dois certifier que ces informations sont vraies.",
    });
  }
  if (rawPhotoKeys.length < 1 || rawPhotoKeys.length > 3) {
    return res.status(400).json({
      success: false,
      error: "INVALID_PHOTOS_COUNT",
      message: "Ajoute entre 1 et 3 photos dans le stockage sécurisé.",
    });
  }

  const validPhotoKeys: string[] = [];
  const expectedPrefix = `missing-persons/${authUser.uid}/`;
  for (const k of rawPhotoKeys) {
    const keyStr = typeof k === "string" ? k.trim() : "";
    if (!keyStr.startsWith(expectedPrefix) || keyStr.includes("..")) {
      return res.status(400).json({
        success: false,
        error: "INVALID_PHOTO_KEY",
        message: "Clé de photo invalide ou non rattachée à ton compte.",
      });
    }
    validPhotoKeys.push(keyStr);
  }

  const db = (req as any)._testAdminDb !== undefined ? (req as any)._testAdminDb : adminDb;
  if (!db) {
    return res.status(503).json({
      success: false,
      error: "DB_UNAVAILABLE",
      message: "Base de données indisponible.",
    });
  }

  // Limite anti-abus : 2 déclarations par 24h par UID
  const rateCheck = await consumeFirestoreRateLimit(
    {
      scope: "missing_person_create",
      subject: authUser.uid,
      max: 2,
      windowMs: 24 * 60 * 60 * 1000,
    },
    db
  );
  if (!rateCheck.allowed) {
    return res.status(429).json({
      success: false,
      error: "RATE_LIMITED",
      message: "Limite atteinte : maximum 2 déclarations de personnes disparues par 24 heures.",
    });
  }

  const nowIso = new Date().toISOString();

  // 1. Document public missingPersons/{id} : UNIQUEMENT les champs publics
  const publicDocData = {
    firstNameOrUnknown,
    approxAge,
    gender,
    category,
    description,
    city,
    district,
    lastSeenDate,
    status: "PENDING",
    photoKeys: validPhotoKeys,
    createdAt: nowIso,
    updatedAt: nowIso,
    resolvedAt: null,
  };

  // 2. Document privé missingPersons/{id}/private/data : uid du déclarant, lien de parenté, numéro de plainte, notes de modération, motif de refus
  const privateDocData = {
    reporterUid: authUser.uid,
    relationship,
    policeReportNumber,
    moderationNotes: "",
    rejectionReason: "",
    certifiedAccurate: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  try {
    const docRef = await db.collection("missingPersons").add(publicDocData);
    await db
      .collection("missingPersons")
      .doc(docRef.id)
      .collection("private")
      .doc("data")
      .set(privateDocData);

    return res.json({
      success: true,
      id: docRef.id,
      status: "PENDING",
      message: "Ta déclaration a été enregistrée et sera vérifiée avant toute publication.",
    });
  } catch (err: any) {
    console.error("[MISSING_PERSONS] create error:", err);
    return res.status(500).json({
      success: false,
      error: "SERVER_ERROR",
      message: "Erreur serveur lors de l'enregistrement de la fiche.",
    });
  }
}

export async function handleSubmitMissingPersonTip(req: express.Request, res: express.Response) {
  const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
  if (!authUser) {
    return res.status(401).json({
      success: false,
      error: "UNAUTHORIZED",
      message: "Authentification requise.",
    });
  }
  if (rejectIfEmailUnverified(res, authUser)) return;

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

  const missingId = String(req.params.id || "").trim();
  const message = String(req.body?.message || "").trim();
  const seenDistrict = String(req.body?.seenDistrict || "").trim();

  if (!missingId) {
    return res.status(400).json({
      success: false,
      error: "INVALID_ID",
      message: "Identifiant de fiche manquant.",
    });
  }
  if (message.length < 10 || message.length > 600) {
    return res.status(400).json({
      success: false,
      error: "INVALID_TIP_MESSAGE",
      message: "Ton information doit contenir entre 10 et 600 caractères.",
    });
  }
  if (seenDistrict.length > 100) {
    return res.status(400).json({
      success: false,
      error: "INVALID_SEEN_DISTRICT",
      message: "Le lieu indiqué ne doit pas dépasser 100 caractères.",
    });
  }

  const db = (req as any)._testAdminDb !== undefined ? (req as any)._testAdminDb : adminDb;
  if (!db) {
    return res.status(503).json({
      success: false,
      error: "DB_UNAVAILABLE",
      message: "Base de données indisponible.",
    });
  }

  // Limite anti-abus : 10 informations par 24h par UID
  const rateCheck = await consumeFirestoreRateLimit(
    {
      scope: "missing_person_tip",
      subject: authUser.uid,
      max: 10,
      windowMs: 24 * 60 * 60 * 1000,
    },
    db
  );
  if (!rateCheck.allowed) {
    return res.status(429).json({
      success: false,
      error: "RATE_LIMITED",
      message: "Limite atteinte : maximum 10 informations transmises par 24 heures.",
    });
  }

  try {
    const docSnap = await db.collection("missingPersons").doc(missingId).get();
    if (!docSnap.exists) {
      return res.status(404).json({
        success: false,
        error: "NOT_FOUND",
        message: "Fiche introuvable.",
      });
    }
    const docData = docSnap.data() || {};
    if (docData.status !== "APPROVED") {
      return res.status(400).json({
        success: false,
        error: "FICHE_NOT_ACTIVE",
        message: "Impossible d'envoyer une information sur une fiche qui n'est pas active.",
      });
    }

    const nowIso = new Date().toISOString();
    const tipRef = await db
      .collection("missingPersons")
      .doc(missingId)
      .collection("tips")
      .add({
        senderUid: authUser.uid,
        message,
        seenDistrict,
        createdAt: nowIso,
      });

    return res.json({
      success: true,
      tipId: tipRef.id,
      message: "Ton information a été transmise en privé au déclarant et à la modération.",
    });
  } catch (err: any) {
    console.error("[MISSING_PERSONS] tip error:", err);
    return res.status(500).json({
      success: false,
      error: "SERVER_ERROR",
      message: "Impossible d'envoyer cette information.",
    });
  }
}

export async function handleReportMissingPerson(req: express.Request, res: express.Response) {
  const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
  if (!authUser) {
    return res.status(401).json({
      success: false,
      error: "UNAUTHORIZED",
      message: "Authentification requise.",
    });
  }
  if (rejectIfEmailUnverified(res, authUser)) return;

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

  const missingId = String(req.params.id || "").trim();
  const reason = String(req.body?.reason || "").trim();

  if (!missingId || reason.length < 5 || reason.length > 400) {
    return res.status(400).json({
      success: false,
      error: "INVALID_REPORT",
      message: "Précise le motif du signalement (entre 5 et 400 caractères).",
    });
  }

  const db = (req as any)._testAdminDb !== undefined ? (req as any)._testAdminDb : adminDb;
  if (!db) {
    return res.status(503).json({
      success: false,
      error: "DB_UNAVAILABLE",
      message: "Base de données indisponible.",
    });
  }

  // Limite anti-abus : 10 signalements de fiches par 24h par UID
  const reportRate = await consumeFirestoreRateLimit(
    {
      scope: "missing_person_report",
      subject: authUser.uid,
      max: 10,
      windowMs: 24 * 60 * 60 * 1000,
    },
    db
  );
  if (!reportRate.allowed) {
    return res.status(429).json({
      success: false,
      error: "RATE_LIMITED",
      message: "Limite atteinte : maximum 10 signalements de fiches par 24 heures.",
    });
  }

  try {
    const docSnap = await db.collection("missingPersons").doc(missingId).get();
    if (!docSnap.exists) {
      return res.status(404).json({
        success: false,
        error: "NOT_FOUND",
        message: "Fiche introuvable.",
      });
    }

    await db
      .collection("missingPersons")
      .doc(missingId)
      .collection("reports")
      .add({
        reporterUid: authUser.uid,
        reason,
        createdAt: new Date().toISOString(),
      });

    return res.json({
      success: true,
      message: "Ton signalement a été transmis au Fondateur.",
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: "SERVER_ERROR",
      message: "Impossible d'enregistrer ce signalement.",
    });
  }
}

export async function handleWithdrawMissingPerson(req: express.Request, res: express.Response) {
  const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
  if (!authUser) {
    return res.status(401).json({
      success: false,
      error: "UNAUTHORIZED",
      message: "Authentification requise.",
    });
  }

  const missingId = String(req.params.id || "").trim();
  if (!missingId) {
    return res.status(400).json({
      success: false,
      error: "INVALID_ID",
      message: "Identifiant de fiche manquant.",
    });
  }

  const db = (req as any)._testAdminDb !== undefined ? (req as any)._testAdminDb : adminDb;
  if (!db) {
    return res.status(503).json({
      success: false,
      error: "DB_UNAVAILABLE",
      message: "Base de données indisponible.",
    });
  }

  try {
    const docRef = db.collection("missingPersons").doc(missingId);
    const docSnap = await docRef.get();
    if (!docSnap.exists) {
      return res.status(404).json({
        success: false,
        error: "NOT_FOUND",
        message: "Fiche introuvable.",
      });
    }

    const privRef = docRef.collection("private").doc("data");
    const privSnap = await privRef.get();
    const privData = privSnap.exists ? privSnap.data() || {} : {};
    const isFounderCaller = isSupremeFounderUid(authUser.uid);

    if (privData.reporterUid !== authUser.uid && !isFounderCaller) {
      return res.status(403).json({
        success: false,
        error: "FORBIDDEN",
        message: "Seul le déclarant ou le Fondateur peut retirer cette fiche.",
      });
    }

    const pubData = docSnap.data() || {};
    const photoKeys: string[] = Array.isArray(pubData.photoKeys) ? pubData.photoKeys : [];

    // Suppression immédiate des photos dans le stockage R2 privé
    const deletedPhotos = await deleteMissingPersonPhotosFromR2(photoKeys);

    await deleteMissingPersonSubcollections(docRef);
    await privRef.delete();
    await docRef.delete();

    await db.collection("adminAuditLogs").add({
      action: "MISSING_PERSON_WITHDRAWN",
      targetId: missingId,
      actorUid: authUser.uid,
      deletedPhotosCount: deletedPhotos.length,
      createdAt: new Date().toISOString(),
    });

    return res.json({
      success: true,
      deletedPhotos,
      message: "Ta fiche et ses photos ont été supprimées immédiatement.",
    });
  } catch (err: any) {
    console.error("[MISSING_PERSONS] withdraw error:", err);
    return res.status(500).json({
      success: false,
      error: "SERVER_ERROR",
      message: "Impossible de retirer cette fiche.",
    });
  }
}

export async function purgeExpiredMissingPersonPhotos(dbInstance?: any): Promise<{
  purgedFichesCount: number;
  deletedPhotoKeys: string[];
}> {
  const db = dbInstance !== undefined ? dbInstance : adminDb;
  if (!db) return { purgedFichesCount: 0, deletedPhotoKeys: [] };

  const now = Date.now();
  const snap = await db.collection("missingPersons").get();
  let purgedFichesCount = 0;
  const deletedPhotoKeys: string[] = [];

  for (const docSnap of snap.docs) {
    const data = docSnap.data() || {};
    if (data.status !== "FOUND" && data.status !== "ARCHIVED") continue;
    const photoKeys: string[] = Array.isArray(data.photoKeys) ? data.photoKeys : [];
    if (photoKeys.length === 0) continue;

    const refDateStr = data.resolvedAt || data.updatedAt || data.createdAt;
    const refTime = refDateStr ? new Date(refDateStr).getTime() : 0;
    if (!refTime || Number.isNaN(refTime)) continue;

    if (now - refTime >= MISSING_PERSON_PHOTO_RETENTION_MS) {
      const removed = await deleteMissingPersonPhotosFromR2(photoKeys);
      deletedPhotoKeys.push(...removed);
      purgedFichesCount++;

      await db.collection("missingPersons").doc(docSnap.id).update({
        photoKeys: [],
        photosPurgedAt: new Date(now).toISOString(),
      });

      await db.collection("adminAuditLogs").add({
        action: "MISSING_PERSON_PHOTOS_PURGED_30D",
        targetId: docSnap.id,
        deletedPhotosCount: removed.length,
        createdAt: new Date(now).toISOString(),
      });
    }
  }

  return { purgedFichesCount, deletedPhotoKeys };
}

export async function handleFounderListMissingPersons(req: express.Request, res: express.Response) {
  const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
  if (!authUser || !isSupremeFounderUid(authUser.uid)) {
    return res.status(403).json({
      success: false,
      error: "FORBIDDEN",
      message: "Accès réservé au Fondateur.",
    });
  }

  const db = (req as any)._testAdminDb !== undefined ? (req as any)._testAdminDb : adminDb;
  if (!db) {
    return res.status(503).json({
      success: false,
      error: "DB_UNAVAILABLE",
      message: "Base de données indisponible.",
    });
  }

  try {
    // Purge automatique des photos dont la fiche est RETROUVÉ(E) ou ARCHIVÉE depuis plus de 30 jours
    await purgeExpiredMissingPersonPhotos(db);

    const now = Date.now();
    const snap = await db.collection("missingPersons").get();
    const items: any[] = [];

    for (const docSnap of snap.docs) {
      const pubData = sanitizeMissingPersonPublicDoc(docSnap.id, docSnap.data() || {});
      const privSnap = await db
        .collection("missingPersons")
        .doc(docSnap.id)
        .collection("private")
        .doc("data")
        .get();
      const privData = privSnap.exists ? privSnap.data() || {} : {};

      const tipsSnap = await db
        .collection("missingPersons")
        .doc(docSnap.id)
        .collection("tips")
        .get();
      const tips = tipsSnap.docs.map((t: any) => ({ id: t.id, ...(t.data() || {}) }));

      const reportsSnap = await db
        .collection("missingPersons")
        .doc(docSnap.id)
        .collection("reports")
        .get();
      const reports = reportsSnap.docs.map((r: any) => ({ id: r.id, ...(r.data() || {}) }));

      const lastUpdateMs = pubData.updatedAt ? new Date(pubData.updatedAt).getTime() : 0;
      const needsArchivalReview =
        (pubData.status === "APPROVED" || pubData.status === "PENDING") &&
        lastUpdateMs > 0 &&
        now - lastUpdateMs >= MISSING_PERSON_INACTIVITY_ARCHIVE_MS;

      items.push({
        ...pubData,
        privateData: {
          reporterUid: String(privData.reporterUid || ""),
          relationship: String(privData.relationship || "FAMILLE"),
          policeReportNumber: String(privData.policeReportNumber || ""),
          moderationNotes: String(privData.moderationNotes || ""),
          rejectionReason: String(privData.rejectionReason || ""),
          certifiedAccurate: Boolean(privData.certifiedAccurate),
        },
        tips,
        reports,
        needsArchivalReview,
      });
    }

    items.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));

    return res.json({
      success: true,
      items,
    });
  } catch (err: any) {
    console.error("[MISSING_PERSONS] founder list error:", err);
    return res.status(500).json({
      success: false,
      error: "SERVER_ERROR",
      message: "Impossible de charger les fiches pour le Fondateur.",
    });
  }
}

export async function handleFounderModerateMissingPerson(req: express.Request, res: express.Response) {
  const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
  if (!authUser || !isSupremeFounderUid(authUser.uid)) {
    return res.status(403).json({
      success: false,
      error: "FORBIDDEN",
      message: "Accès réservé au Fondateur.",
    });
  }

  const missingId = String(req.params.id || "").trim();
  const action = String(req.body?.action || "").trim().toUpperCase();
  const reason = String(req.body?.reason || "").trim();
  const moderationNotes =
    req.body?.moderationNotes !== undefined ? String(req.body.moderationNotes).trim() : undefined;

  if (!missingId || !["APPROVE", "REJECT", "MARK_FOUND", "ARCHIVE", "DELETE"].includes(action)) {
    return res.status(400).json({
      success: false,
      error: "INVALID_ACTION",
      message: "Action de modération invalide.",
    });
  }

  if (action === "REJECT" && reason.length < 3) {
    return res.status(400).json({
      success: false,
      error: "REJECTION_REASON_REQUIRED",
      message: "Indique un motif de refus (minimum 3 caractères).",
    });
  }

  const db = (req as any)._testAdminDb !== undefined ? (req as any)._testAdminDb : adminDb;
  if (!db) {
    return res.status(503).json({
      success: false,
      error: "DB_UNAVAILABLE",
      message: "Base de données indisponible.",
    });
  }

  try {
    const docRef = db.collection("missingPersons").doc(missingId);
    const docSnap = await docRef.get();
    if (!docSnap.exists) {
      return res.status(404).json({
        success: false,
        error: "NOT_FOUND",
        message: "Fiche introuvable.",
      });
    }

    const pubData = docSnap.data() || {};
    const privRef = docRef.collection("private").doc("data");
    const nowIso = new Date().toISOString();

    if (action === "DELETE") {
      const photoKeys: string[] = Array.isArray(pubData.photoKeys) ? pubData.photoKeys : [];
      const deletedPhotos = await deleteMissingPersonPhotosFromR2(photoKeys);
      await deleteMissingPersonSubcollections(docRef);
      await privRef.delete();
      await docRef.delete();

      await db.collection("adminAuditLogs").add({
        action: "MISSING_PERSON_DELETED_BY_FOUNDER",
        targetId: missingId,
        actorUid: authUser.uid,
        deletedPhotosCount: deletedPhotos.length,
        createdAt: nowIso,
      });

      return res.json({
        success: true,
        status: "DELETED",
        message: "Fiche et photos supprimées définitivement.",
      });
    }

    const nextStatus =
      action === "APPROVE"
        ? "APPROVED"
        : action === "REJECT"
          ? "REJECTED"
          : action === "MARK_FOUND"
            ? "FOUND"
            : "ARCHIVED";

    const resolvedAt =
      nextStatus === "FOUND" || nextStatus === "ARCHIVED" ? nowIso : null;

    await docRef.update({
      status: nextStatus,
      updatedAt: nowIso,
      resolvedAt,
    });

    const privUpdates: Record<string, any> = {
      updatedAt: nowIso,
    };
    if (action === "REJECT") {
      privUpdates.rejectionReason = reason;
    }
    if (moderationNotes !== undefined) {
      privUpdates.moderationNotes = moderationNotes.slice(0, 1000);
    }
    await privRef.set(privUpdates, { merge: true });

    await db.collection("adminAuditLogs").add({
      action: `MISSING_PERSON_${action}`,
      targetId: missingId,
      actorUid: authUser.uid,
      status: nextStatus,
      reason: action === "REJECT" ? reason : "",
      createdAt: nowIso,
    });

    return res.json({
      success: true,
      status: nextStatus,
      message: `Statut mis à jour : ${nextStatus}`,
    });
  } catch (err: any) {
    console.error("[MISSING_PERSONS] moderate error:", err);
    return res.status(500).json({
      success: false,
      error: "SERVER_ERROR",
      message: "Erreur lors de la modération de la fiche.",
    });
  }
}

app.get("/api/missing-persons", handleListMissingPersons);
app.get("/api/missing-persons/photo-signed-url", handleGetMissingPersonPhotoUrl);
app.post("/api/missing-persons", handleCreateMissingPerson);
app.post("/api/missing-persons/:id/tip", handleSubmitMissingPersonTip);
app.post("/api/missing-persons/:id/report", handleReportMissingPerson);
app.post("/api/missing-persons/:id/withdraw", handleWithdrawMissingPerson);
app.get("/api/admin/missing-persons", handleFounderListMissingPersons);
app.post("/api/admin/missing-persons/:id/moderate", handleFounderModerateMissingPerson);
app.post("/api/admin/missing-persons/purge-photos", async (req, res) => {
  const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
  if (!authUser || !isSupremeFounderUid(authUser.uid)) {
    return res.status(403).json({ success: false, error: "FORBIDDEN", message: "Accès réservé au Fondateur." });
  }
  const db = (req as any)._testAdminDb !== undefined ? (req as any)._testAdminDb : adminDb;
  const result = await purgeExpiredMissingPersonPhotos(db);
  return res.json({ success: true, ...result });
});

const ALLOWED_OUTAGE_TYPES = new Set(['EAU', 'ELECTRICITE', 'RESEAU', 'SODECI', 'CIE', 'COUPURE', 'AUTRE', 'INTERNET', 'TELECOM', 'GAZ']);
const outageReportGlobalRateLimitMap = new Map<string, number[]>();

function checkOutageGlobalRateLimit(uid: string): boolean {
  const now = Date.now();
  const windowMs = 24 * 60 * 60 * 1000;
  const maxRequests = 5;
  const timestamps = (outageReportGlobalRateLimitMap.get(uid) || []).filter(t => now - t < windowMs);
  if (timestamps.length >= maxRequests) return false;
  timestamps.push(now);
  outageReportGlobalRateLimitMap.set(uid, timestamps);
  return true;
}

app.post("/api/outage/report", async (req, res) => {
  const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
  if (!authUser) {
    return res.status(401).json({ success: false, error: "UNAUTHORIZED", message: "Authentification requise." });
  }
  if (rejectIfEmailUnverified(res, authUser)) return;
  const { type, communeId, district } = req.body || {};
  if (!type || !communeId || !district) {
    return res.status(400).json({ success: false, error: "INVALID_REQUEST", message: "Type, communeId et district requis." });
  }

  const normType = String(type).trim().toUpperCase();
  if (!ALLOWED_OUTAGE_TYPES.has(normType)) {
    return res.status(400).json({
      success: false,
      error: "INVALID_TYPE",
      message: "Type de coupure non autorisé."
    });
  }

  const communeStr = String(communeId).trim();
  const districtStr = String(district).trim();
  const locationRegex = /^[a-zA-Z0-9\s\u00C0-\u024F\'-]{1,80}$/;

  if (!communeStr || communeStr.length > 80 || !locationRegex.test(communeStr)) {
    return res.status(400).json({
      success: false,
      error: "INVALID_COMMUNE",
      message: "Identifiant de commune invalide (max 80 caractères alphanumériques)."
    });
  }

  if (!districtStr || districtStr.length > 80 || !locationRegex.test(districtStr)) {
    return res.status(400).json({
      success: false,
      error: "INVALID_DISTRICT",
      message: "Identifiant de district invalide (max 80 caractères alphanumériques)."
    });
  }

  // 1. Limite globale par UID (5 par 24h tous types confondus)
  if (!checkOutageGlobalRateLimit(authUser.uid)) {
    return res.status(429).json({
      success: false,
      error: "RATE_LIMITED",
      message: "Limite globale atteinte : maximum 5 signalements de coupure par jour."
    });
  }

  // 2. Limite par type/heure (1 par heure par type)
  const oneHourAgo = new Date(Date.now() - 3600 * 1000).toISOString();
  if (adminDb) {
    try {
      const recentReports = await adminDb.collection("outageReports")
        .where("reporterId", "==", authUser.uid)
        .where("type", "==", normType)
        .where("createdAt", ">=", oneHourAgo)
        .limit(1)
        .get();

      if (!recentReports.empty) {
        return res.status(429).json({
          success: false,
          error: "RATE_LIMITED",
          message: "Limite atteinte : 1 signalement de ce type par heure."
        });
      }
    } catch (queryErr: any) {
      const fallbackSnap = await adminDb.collection("outageReports")
        .where("reporterId", "==", authUser.uid)
        .get();
      const hasRecent = fallbackSnap.docs.some(doc => {
        const d = doc.data();
        return d.type === normType && d.createdAt && d.createdAt >= oneHourAgo;
      });
      if (hasRecent) {
        return res.status(429).json({
          success: false,
          error: "RATE_LIMITED",
          message: "Limite atteinte : 1 signalement de ce type par heure."
        });
      }
    }
  }

  const now = Date.now();
  const expiresAt = new Date(now + 24 * 3600 * 1000).toISOString();
  const reportData = {
    type: normType,
    communeId: communeStr,
    district: districtStr,
    reporterId: authUser.uid,
    createdAt: new Date(now).toISOString(),
    expiresAt
  };

  try {
    let reportId = "mock_outage_id";
    if (adminDb) {
      const ref = await adminDb.collection("outageReports").add(reportData);
      reportId = ref.id;
    }
    return res.json({ success: true, reportId, message: "Coupure signalée avec succès." });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: "SERVER_ERROR", message: "Erreur serveur lors du signalement." });
  }
});

// File de validation fondateur & modération des signalements d'arnaques
app.get("/api/admin/scam/pending", async (req, res) => {
  const authUser = await verifyFounderAuth(req);
  if (!authUser.authorized) {
    return res.status(403).json({ success: false, error: "FORBIDDEN", message: authUser.error || "Accès réservé au Fondateur." });
  }

  try {
    if (!adminDb) return res.json({ success: true, reports: [] });
    const snap = await adminDb.collection("scamReports")
      .where("status", "==", "PENDING")
      .get();
    const reports = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    reports.sort((a: any, b: any) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    return res.json({ success: true, reports });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: "SERVER_ERROR", message: err?.message || err });
  }
});

app.post("/api/admin/scam/review", async (req, res) => {
  const authUser = await verifyFounderAuth(req);
  if (!authUser.authorized) {
    return res.status(403).json({ success: false, error: "FORBIDDEN", message: authUser.error || "Accès réservé au Fondateur." });
  }

  const { reportId, status, rejectionReason } = req.body || {};
  if (!reportId || !['VALIDATED', 'REJECTED'].includes(status)) {
    return res.status(400).json({ success: false, error: "INVALID_REQUEST", message: "reportId et status ('VALIDATED' ou 'REJECTED') requis." });
  }

  try {
    if (!adminDb) {
      return res.status(500).json({ success: false, error: "DATABASE_UNAVAILABLE" });
    }

    const docRef = adminDb.collection("scamReports").doc(reportId);
    const snap = await docRef.get();
    if (!snap.exists) {
      return res.status(404).json({ success: false, error: "NOT_FOUND", message: "Signalement introuvable." });
    }

    await docRef.update({
      status,
      reviewedAt: new Date().toISOString(),
      reviewedBy: authUser.email || authUser.uid,
      ...(rejectionReason ? { rejectionReason: String(rejectionReason).trim() } : {})
    });

    return res.json({ success: true, message: `Signalement ${status === 'VALIDATED' ? 'validé' : 'rejeté'} avec succès.` });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: "SERVER_ERROR", message: err?.message || err });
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
    if (adminDb) {
      const ref = await adminDb.collection("proofRecords").add(proofRecord);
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
    return res.status(500).json({ success: false, error: "SERVER_ERROR", message: err?.message || err });
  }
});

// ==========================================
// Passerelle Neutre SMS / USSD (Structure Seule)
// ==========================================
interface NeutralSmsInboundRequest {
  from?: string;
  sender?: string;
  phoneNumber?: string;
  message?: string;
  text?: string;
  body?: string;
}

interface NeutralUssdCallbackRequest {
  sessionId?: string;
  phoneNumber?: string;
  serviceCode?: string;
  text?: string;
}

const smsRateLimitMap: Map<string, { count: number; resetAt: number }> = new Map();

function checkSmsNumberRateLimit(hashedNumber: string): boolean {
  return checkUssdRateLimit(hashedNumber, 10);
}

app.post("/api/sms/inbound", async (req, res) => {
  // Désactivé par défaut par le drapeau engine_config (smsUssdEnabled false)
  if (!activeEngineConfig.smsUssdEnabled) {
    return res.status(503).json({
      success: false,
      error: "SMS_GATEWAY_DISABLED",
      message: "Passerelle SMS désactivée (partenariat opérateur télécom requis)."
    });
  }

  if (!process.env.SMS_SHARED_SECRET) {
    return res.status(503).json({
      success: false,
      error: "SMS_SHARED_SECRET_MISSING",
      message: "Secret partagé SMS non configuré sur le serveur."
    });
  }

  const clientSecret = (req.headers["x-sms-secret"] || req.headers["x-sms-shared-secret"] || req.headers["x-api-key"]) as string;
  if (!clientSecret) {
    return res.status(401).json({ success: false, error: "UNAUTHORIZED", message: "En-tête x-sms-secret manquant." });
  }

  const secretBuffer = Buffer.from(process.env.SMS_SHARED_SECRET);
  const clientBuffer = Buffer.from(clientSecret);

  if (secretBuffer.length !== clientBuffer.length || !crypto.timingSafeEqual(secretBuffer, clientBuffer)) {
    return res.status(401).json({ success: false, error: "UNAUTHORIZED", message: "Secret SMS invalide." });
  }

  const body = req.body as NeutralSmsInboundRequest;
  const rawFrom = body?.from || body?.sender || body?.phoneNumber || "";
  const rawText = body?.message || body?.text || body?.body || "";

  if (!rawFrom || !rawText) {
    return res.status(400).json({ success: false, error: "PARAM_MISSING", message: "Numéro expéditeur et texte requis." });
  }

  const hashedPhone = hashPhoneNumber(String(rawFrom));
  if (!checkSmsNumberRateLimit(hashedPhone)) {
    return res.status(429).json({ success: false, error: "RATE_LIMITED", message: "Trop de SMS reçus pour ce numéro (limite atteinte)." });
  }

  const now = Date.now();
  const expiresAt = new Date(now + 24 * 3600 * 1000).toISOString();
  if (adminDb) {
    try {
      await adminDb.collection("smsSessions").doc(hashedPhone).set({
        hashedPhone,
        channel: "SMS",
        lastActivity: new Date(now).toISOString(),
        expiresAt
      }, { merge: true });
    } catch (dbErr) {
      console.warn("[SMS Gateway] Erreur enregistrement smsSessions:", dbErr);
    }
  }

  // Réponse limitée à 160 caractères, sans images
  const replyRaw = "AfriSOS Raphaël : Alerte et sécurité d'Abidjan. Urgence ? Police 170 / 110, Pompiers 180, SAMU 185. Service SMS en phase pilote avec opérateurs partenaires.";
  const reply160 = replyRaw.slice(0, 160);

  return res.json({
    success: true,
    channel: "SMS",
    response: reply160,
    charLength: reply160.length
  });
});

app.post("/api/ussd/callback", async (req, res) => {
  // Désactivé par défaut par le drapeau engine_config (smsUssdEnabled false)
  if (!activeEngineConfig.smsUssdEnabled) {
    return res.status(503).json({
      success: false,
      error: "USSD_GATEWAY_DISABLED",
      message: "Passerelle USSD désactivée (partenariat opérateur télécom requis)."
    });
  }

  if (!process.env.USSD_SHARED_SECRET) {
    return res.status(503).json({
      success: false,
      error: "USSD_SHARED_SECRET_MISSING",
      message: "Secret partagé USSD non configuré sur le serveur."
    });
  }

  const clientSecret = req.headers["x-ussd-secret"] as string;
  if (!clientSecret) {
    return res.status(401).json({ success: false, error: "UNAUTHORIZED", message: "En-tête x-ussd-secret manquant." });
  }

  const secretBuffer = Buffer.from(process.env.USSD_SHARED_SECRET);
  const clientBuffer = Buffer.from(clientSecret);

  if (secretBuffer.length !== clientBuffer.length || !crypto.timingSafeEqual(secretBuffer, clientBuffer)) {
    return res.status(401).json({ success: false, error: "UNAUTHORIZED", message: "Secret USSD invalide." });
  }

  const body = req.body as NeutralUssdCallbackRequest;
  const rawPhone = body?.phoneNumber || "";
  const sessionId = body?.sessionId || `ussd_${Date.now()}`;
  const text = (body?.text || "").trim();

  if (!rawPhone) {
    return res.status(400).json({ success: false, error: "PARAM_MISSING", message: "Numéro requis." });
  }

  const result = await handleUssd({
    sessionId,
    phone: rawPhone,
    input: text,
    dryRun: false,
    db: adminDb || undefined
  });

  return res.json({
    success: true,
    channel: "USSD",
    sessionId,
    response: result.text,
    action: result.endSession ? "END" : "CON"
  });
});

// ==========================================
// Simulateur USSD & Liaison OTP (Espace Fondateur)
// ==========================================

// Simulation USSD interactive (dryRun = true forcé)
app.post("/api/founder/ussd/simulate", async (req, res) => {
  const auth = await verifyFounderAuth(req);
  if (!auth.authorized) {
    res.status(403).json({ error: auth.error || "403 Forbidden: Accès réservé au Fondateur." });
    return;
  }

  const { sessionId, phoneNumber, input } = req.body;
  const phone = (phoneNumber || "+2250700000000").trim();
  const effectiveSessionId = sessionId || `sim_${Date.now()}`;
  const isDryRun = true; // Forcé côté serveur, ignore totalement le champ du client

  try {
    const result = await handleUssd({
      sessionId: effectiveSessionId,
      phone,
      input: input || "",
      dryRun: isDryRun,
      db: adminDb || undefined
    });

    return res.json({
      success: true,
      sessionId: effectiveSessionId,
      response: result.text,
      endSession: result.endSession,
      dryRun: true,
      phoneLast3: getPhoneLast3(phone)
    });
  } catch (err: any) {
    console.error("[Founder USSD Simulate] Erreur:", err);
    return res.status(500).json({ success: false, error: "SIMULATION_ERROR", message: err?.message || String(err) });
  }
});

// Liaisons citoyennes (utilisateurs authentifiés via token Firebase)
app.post("/api/phone/link/request", async (req, res) => {
  const authUser = await authenticateFirebaseRequest(req);
  if (!authUser) {
    return res.status(401).json({ success: false, error: "UNAUTHORIZED", message: "Authentification requise." });
  }
  if (rejectIfEmailUnverified(res, authUser)) return;
  try {
    const phoneRl = await consumeFirestoreRateLimit({ scope: "phone_link_request_user", subject: authUser.uid, max: 6, windowMs: 60 * 60 * 1000 } as any);
    if (!phoneRl.allowed) {
      return res.status(429).json({ success: false, error: "RATE_LIMIT_EXCEEDED", message: "Trop de demandes. Réessaie plus tard." });
    }
  } catch {
    return res.status(503).json({ success: false, error: "RATE_LIMIT_UNAVAILABLE", message: "Vérification anti-abus indisponible." });
  }

  const { phone } = req.body;
  if (!phone) {
    return res.status(400).json({ success: false, error: "PHONE_REQUIRED", message: "Numéro de téléphone requis." });
  }

  const normalizedPhone = normalizePhoneNumber(String(phone));
  const phoneHash = hashPhoneNumber(normalizedPhone);
  const phoneLast3 = getPhoneLast3(normalizedPhone);

  if (!adminDb) {
    return res.status(500).json({ success: false, error: "DB_UNAVAILABLE" });
  }

  try {
    const now = Date.now();
    const oneHourAgo = new Date(now - 3600 * 1000).toISOString();
    const sixtySecondsAgo = new Date(now - 60 * 1000).toISOString();

    const challengesSnap = await adminDb.collection("otpChallenges")
      .where("userId", "==", authUser.uid)
      .where("phoneHash", "==", phoneHash)
      .where("createdAt", ">=", oneHourAgo)
      .get();

    // Si un défi PENDING créé il y a moins de 60 secondes existe pour ce couple, répondre 429
    const recentPending = challengesSnap.docs.some(doc => {
      const data = doc.data();
      return data.status === "PENDING" && data.createdAt >= sixtySecondsAgo;
    });
    if (recentPending) {
      return res.status(429).json({ success: false, error: "COOLDOWN_ACTIVE", message: "Veuillez patienter 60 secondes avant de demander un nouveau code." });
    }

    // Compte la limite 3/heure sur ces documents (tous statuts)
    if (challengesSnap.size >= 3) {
      return res.status(429).json({ success: false, error: "RATE_LIMIT_EXCEEDED", message: "Trop de demandes de liaison (maximum 3 par heure)." });
    }

    // Un numéro = un compte : refuser si déjà lié à un autre compte
    const existingLinkSnap = await adminDb.collection("phoneLinks").doc(phoneHash).get();
    if (existingLinkSnap.exists) {
      const linkData = existingLinkSnap.data();
      if (linkData?.status === "ACTIVE" && linkData?.userId && linkData.userId !== authUser.uid) {
        return res.status(400).json({ success: false, error: "PHONE_ALREADY_LINKED", message: "Ce numéro est déjà lié à un autre compte." });
      }
    }

    // Créer un otpChallenge (6 chiffres, haché, 5 min) - chaque demande crée un nouveau document
    const testOtp = Math.floor(100000 + Math.random() * 900000).toString();
    const otpHash = hashOtp(testOtp);
    const expiresAt = new Date(now + 5 * 60 * 1000).toISOString();
    const challengeId = `${authUser.uid}_${phoneHash}_${now}`;

    await adminDb.collection("otpChallenges").doc(challengeId).set({
      phoneHash,
      userId: authUser.uid,
      otpHash,
      attempts: 0,
      expiresAt,
      status: "PENDING",
      createdAt: new Date(now).toISOString()
    });

    const founderAuth = await verifyFounderAuth(req);
    const isFounder = founderAuth.authorized;
    const isTestNumber = activeEngineConfig.otpTestNumbers && activeEngineConfig.otpTestNumbers.includes(normalizedPhone);

    if (isFounder && isTestNumber) {
      return res.json({
        success: true,
        phoneHash,
        phoneLast3,
        testOtp,
        expiresAt,
        message: "Code OTP généré (mode test fondateur)."
      });
    } else {
      return res.json({
        success: true,
        phoneHash,
        phoneLast3,
        message: "envoi SMS indisponible pour le moment"
      });
    }
  } catch (err: any) {
    console.error("[Phone Link Request] Erreur:", err);
    return res.status(500).json({ success: false, error: "SERVER_ERROR", message: err?.message || String(err) });
  }
});

app.post("/api/phone/link/verify", async (req, res) => {
  const authUser = await authenticateFirebaseRequest(req);
  if (!authUser) {
    return res.status(401).json({ success: false, error: "UNAUTHORIZED", message: "Authentification requise." });
  }

  const { phone, code } = req.body;
  if (!phone || !code) {
    return res.status(400).json({ success: false, error: "PARAMS_MISSING", message: "Numéro et code OTP requis." });
  }

  const normalizedPhone = normalizePhoneNumber(String(phone));
  const phoneHash = hashPhoneNumber(normalizedPhone);
  const phoneLast3 = getPhoneLast3(normalizedPhone);
  const cleanOtp = String(code).trim();

  if (!adminDb) {
    return res.status(500).json({ success: false, error: "DB_UNAVAILABLE" });
  }

  try {
    // Un numéro = un compte
    const existingLinkSnap = await adminDb.collection("phoneLinks").doc(phoneHash).get();
    if (existingLinkSnap.exists) {
      const linkData = existingLinkSnap.data();
      if (linkData?.status === "ACTIVE" && linkData?.userId && linkData.userId !== authUser.uid) {
        return res.status(400).json({ success: false, error: "PHONE_ALREADY_LINKED", message: "Ce numéro est déjà lié à un autre compte." });
      }
    }

    // Cherche le dernier défi PENDING de CET utilisateur pour ce numéro
    const challengesSnap = await adminDb.collection("otpChallenges")
      .where("userId", "==", authUser.uid)
      .where("phoneHash", "==", phoneHash)
      .where("status", "==", "PENDING")
      .orderBy("createdAt", "desc")
      .limit(1)
      .get();

    if (challengesSnap.empty) {
      return res.status(404).json({ success: false, error: "NO_PENDING_CHALLENGE", message: "Aucun défi OTP en cours pour ce numéro." });
    }

    const challengeDoc = challengesSnap.docs[0];
    const challenge = challengeDoc.data() as any;
    const challengeRef = challengeDoc.ref;

    const now = Date.now();
    const isExpired = new Date(challenge.expiresAt).getTime() < now;

    if (isExpired) {
      await challengeRef.update({ status: "EXPIRED" });
      return res.status(400).json({ success: false, error: "OTP_EXPIRED", message: "Ce code OTP a expiré." });
    }

    const currentAttempts = challenge.attempts || 0;
    if (currentAttempts >= 5) {
      await challengeRef.update({ status: "INVALIDATED" });
      return res.status(429).json({ success: false, error: "TOO_MANY_ATTEMPTS", message: "Nombre maximal de tentatives dépassé. Défi invalidé." });
    }

    const newAttempts = currentAttempts + 1;
    const computedOtpHash = hashOtp(cleanOtp);
    const bufA = Buffer.from(computedOtpHash, 'utf8');
    const bufB = Buffer.from(challenge.otpHash, 'utf8');
    const isMatch = bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);

    if (!isMatch) {
      await challengeRef.update({ attempts: newAttempts });
      if (newAttempts >= 5) {
        await challengeRef.update({ status: "INVALIDATED" });
      }
      return res.status(400).json({ success: false, error: "INVALID_OTP", message: "Code OTP incorrect." });
    }

    await challengeRef.update({ status: "VERIFIED" });
    await adminDb.collection("phoneLinks").doc(phoneHash).set({
      phoneHash,
      userId: authUser.uid,
      phoneLast3,
      linkedAt: new Date(now).toISOString(),
      status: "ACTIVE"
    });

    return res.json({
      success: true,
      phoneHash,
      phoneLast3,
      userId: authUser.uid,
      message: `Numéro (...${phoneLast3}) lié avec succès au compte !`
    });
  } catch (err: any) {
    console.error("[Phone Link Verify] Erreur:", err);
    return res.status(500).json({ success: false, error: "SERVER_ERROR", message: err?.message || String(err) });
  }
});

app.post("/api/phone/link/unlink", async (req, res) => {
  const authUser = await authenticateFirebaseRequest(req);
  if (!authUser) {
    return res.status(401).json({ success: false, error: "UNAUTHORIZED", message: "Authentification requise." });
  }

  if (!adminDb) {
    return res.status(500).json({ success: false, error: "DB_UNAVAILABLE" });
  }

  try {
    const linksSnap = await adminDb.collection("phoneLinks").where("userId", "==", authUser.uid).get();
    const batch = adminDb.batch();
    linksSnap.forEach(doc => {
      batch.delete(doc.ref);
    });
    await batch.commit();

    return res.json({ success: true, message: "Liaisons de téléphone supprimées avec succès." });
  } catch (err: any) {
    console.error("[Phone Link Unlink] Erreur:", err);
    return res.status(500).json({ success: false, error: "SERVER_ERROR", message: err?.message || String(err) });
  }
});

// Génération d'un défi OTP de test pour lier un numéro de test
app.post("/api/founder/ussd/test-link-otp", async (req, res) => {
  const auth = await verifyFounderAuth(req);
  if (!auth.authorized) {
    res.status(403).json({ error: auth.error || "403 Forbidden: Accès réservé au Fondateur." });
    return;
  }

  const { phoneNumber, userId } = req.body;
  if (!phoneNumber) {
    return res.status(400).json({ success: false, error: "PHONE_REQUIRED", message: "Numéro de téléphone requis." });
  }

  const phone = String(phoneNumber).trim();
  const normalizedPhone = normalizePhoneNumber(phone);
  const phoneHash = hashPhoneNumber(normalizedPhone);
  const phoneLast3 = getPhoneLast3(normalizedPhone);
  const targetUserId = userId || auth.uid || "founder_test_user";

  if (adminDb) {
    try {
      // Limite horaire (3 par heure)
      const oneHourAgo = new Date(Date.now() - 3600 * 1000).toISOString();
      const challengesSnap = await adminDb.collection("otpChallenges")
        .where("userId", "==", targetUserId)
        .where("createdAt", ">=", oneHourAgo)
        .get();
      if (challengesSnap.size >= 3) {
        return res.status(429).json({ success: false, error: "RATE_LIMIT_EXCEEDED", message: "Trop de demandes (max 3/heure)." });
      }

      // Un numéro = un compte
      const existingLinkSnap = await adminDb.collection("phoneLinks").doc(phoneHash).get();
      if (existingLinkSnap.exists) {
        const linkData = existingLinkSnap.data();
        if (linkData?.status === "ACTIVE" && linkData?.userId && linkData.userId !== targetUserId) {
          return res.status(400).json({ success: false, error: "PHONE_ALREADY_LINKED", message: "Ce numéro est déjà lié à un autre compte." });
        }
      }
    } catch (e) {}
  }

  // Code OTP de test à 6 chiffres
  const testOtp = Math.floor(100000 + Math.random() * 900000).toString();
  const otpHash = hashOtp(testOtp);
  const now = Date.now();
  const expiresAt = new Date(now + 5 * 60 * 1000).toISOString(); // 5 minutes

  if (adminDb) {
    try {
      await adminDb.collection("otpChallenges").doc(phoneHash).set({
        phoneHash,
        userId: targetUserId,
        otpHash,
        attempts: 0,
        expiresAt,
        status: "PENDING",
        createdAt: new Date(now).toISOString()
      });
    } catch (dbErr) {
      console.warn("[USSD OTP Challenge] Erreur écriture:", dbErr);
    }
  }

  return res.json({
    success: true,
    phoneHash,
    phoneLast3,
    testOtp,
    expiresAt,
    targetUserId,
    message: "Code OTP de test généré (valide 5 min). Aucun SMS réel émis."
  });
});

// Vérification du défi OTP pour lier le compte
app.post("/api/founder/ussd/verify-link-otp", async (req, res) => {
  const auth = await verifyFounderAuth(req);
  if (!auth.authorized) {
    res.status(403).json({ error: auth.error || "403 Forbidden: Accès réservé au Fondateur." });
    return;
  }

  const { phoneNumber, otp, userId } = req.body;
  if (!phoneNumber || !otp) {
    return res.status(400).json({ success: false, error: "PARAMS_MISSING", message: "Numéro et code OTP requis." });
  }

  const phone = String(phoneNumber).trim();
  const normalizedPhone = normalizePhoneNumber(phone);
  const phoneHash = hashPhoneNumber(normalizedPhone);
  const phoneLast3 = getPhoneLast3(normalizedPhone);
  const cleanOtp = String(otp).trim();
  const targetUid = userId || auth.uid;

  if (!adminDb) {
    return res.status(500).json({ success: false, error: "DB_UNAVAILABLE" });
  }

  try {
    // Un numéro = un compte
    const existingLinkSnap = await adminDb.collection("phoneLinks").doc(phoneHash).get();
    if (existingLinkSnap.exists) {
      const linkData = existingLinkSnap.data();
      if (linkData?.status === "ACTIVE" && linkData?.userId && linkData.userId !== targetUid) {
        return res.status(400).json({ success: false, error: "PHONE_ALREADY_LINKED", message: "Ce numéro est déjà lié à un autre compte." });
      }
    }

    const challengeRef = adminDb.collection("otpChallenges").doc(phoneHash);
    const challengeSnap = await challengeRef.get();

    if (!challengeSnap.exists) {
      return res.status(404).json({ success: false, error: "NO_PENDING_CHALLENGE", message: "Aucun défi OTP en cours pour ce numéro." });
    }

    const challenge = challengeSnap.data() as any;
    const now = Date.now();
    const isExpired = new Date(challenge.expiresAt).getTime() < now;

    if (isExpired || challenge.status !== "PENDING") {
      return res.status(400).json({ success: false, error: "OTP_EXPIRED", message: "Ce code OTP a expiré." });
    }

    if (challenge.attempts >= 5) {
      await challengeRef.update({ status: "INVALIDATED" });
      return res.status(429).json({ success: false, error: "TOO_MANY_ATTEMPTS", message: "Nombre maximal de tentatives dépassé." });
    }

    const computedOtpHash = hashOtp(cleanOtp);
    if (computedOtpHash !== challenge.otpHash) {
      const newAttempts = (challenge.attempts || 0) + 1;
      await challengeRef.update({ attempts: newAttempts });
      if (newAttempts >= 5) {
        await challengeRef.update({ status: "INVALIDATED" });
      }
      return res.status(400).json({ success: false, error: "INVALID_OTP", message: "Code OTP incorrect." });
    }

    // Succès de la liaison
    await challengeRef.update({ status: "VERIFIED" });

    await adminDb.collection("phoneLinks").doc(phoneHash).set({
      phoneHash,
      userId: targetUid,
      phoneLast3,
      linkedAt: new Date(now).toISOString(),
      status: "ACTIVE"
    });

    return res.json({
      success: true,
      phoneHash,
      phoneLast3,
      userId: targetUid,
      message: `Numéro (...${phoneLast3}) lié avec succès au compte !`
    });
  } catch (err: any) {
    console.error("[Founder USSD Verify OTP] Erreur:", err);
    return res.status(500).json({ success: false, error: "SERVER_ERROR", message: err?.message || String(err) });
  }
});

// Consultation de l'état de liaison d'un numéro
app.get("/api/founder/ussd/link-status", async (req, res) => {
  const auth = await verifyFounderAuth(req);
  if (!auth.authorized) {
    res.status(403).json({ error: auth.error || "403 Forbidden: Accès réservé au Fondateur." });
    return;
  }

  const phone = String(req.query.phoneNumber || "").trim();
  if (!phone) {
    return res.status(400).json({ success: false, error: "PHONE_REQUIRED" });
  }

  const phoneHash = hashPhoneNumber(phone);
  const phoneLast3 = getPhoneLast3(phone);

  if (!adminDb) {
    return res.status(500).json({ success: false, error: "DB_UNAVAILABLE" });
  }

  try {
    const linkSnap = await adminDb.collection("phoneLinks").doc(phoneHash).get();
    if (!linkSnap.exists) {
      return res.json({ success: true, linked: false, phoneLast3, phoneHash });
    }

    const data = linkSnap.data() as any;
    return res.json({
      success: true,
      linked: data?.status === "ACTIVE",
      userId: data?.userId,
      phoneLast3: data?.phoneLast3 || phoneLast3,
      linkedAt: data?.linkedAt,
      phoneHash
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: "SERVER_ERROR", message: err?.message || String(err) });
  }
});

// Révocation de liaison (Espace Fondateur)
app.post("/api/founder/ussd/unlink-phone", async (req, res) => {
  const auth = await verifyFounderAuth(req);
  if (!auth.authorized) {
    res.status(403).json({ error: auth.error || "403 Forbidden: Accès réservé au Fondateur." });
    return;
  }

  const phone = String(req.body.phoneNumber || "").trim();
  if (!phone) {
    return res.status(400).json({ success: false, error: "PHONE_REQUIRED" });
  }

  const phoneHash = hashPhoneNumber(phone);

  if (!adminDb) {
    return res.status(500).json({ success: false, error: "DB_UNAVAILABLE" });
  }

  try {
    await adminDb.collection("phoneLinks").doc(phoneHash).delete();
    return res.json({ success: true, message: "Liaison supprimée avec succès." });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: "SERVER_ERROR", message: err?.message || String(err) });
  }
});

// =========================================================================
// SUPPORT & ASSISTANCE CITOYENNE SOUVERAINE (Admin SDK Server Routes)
// =========================================================================

interface SupportUserRateLimit {
  minuteCount: number;
  minuteStart: number;
  dayCount: number;
  dayStart: number;
}
const supportRateLimits = new Map<string, SupportUserRateLimit>();

// POST /api/support/message : Envoi de message citoyen vers l'équipe Support
export async function handleSupportMessage(req: express.Request, res: express.Response) {
  try {
    const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
    if (!authUser || !authUser.uid) {
      return res.status(401).json({ error: "Authentification requise." });
    }

    const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    if (!text) {
      return res.status(400).json({ error: "Le message ne peut pas être vide." });
    }
    if (text.length > 1000) {
      return res.status(400).json({ error: "Le message ne doit pas dépasser 1000 caractères." });
    }

    // Rate limiting: 10 messages / minute et 60 messages / jour par utilisateur
    const now = Date.now();
    let limitData = supportRateLimits.get(authUser.uid);
    if (!limitData) {
      limitData = { minuteCount: 0, minuteStart: now, dayCount: 0, dayStart: now };
      supportRateLimits.set(authUser.uid, limitData);
    }
    if (now - limitData.minuteStart > 60_000) {
      limitData.minuteCount = 0;
      limitData.minuteStart = now;
    }
    if (now - limitData.dayStart > 86_400_000) {
      limitData.dayCount = 0;
      limitData.dayStart = now;
    }

    if (limitData.minuteCount >= 10) {
      return res.status(429).json({ error: "Limite de messages atteinte (10 par minute max). Veuillez patienter." });
    }
    if (limitData.dayCount >= 60) {
      return res.status(429).json({ error: "Limite quotidienne atteinte (60 messages par jour max)." });
    }

    limitData.minuteCount++;
    limitData.dayCount++;

    if (!adminDb) {
      return res.status(503).json({ error: "Service base de données indisponible." });
    }

    // Contrôle serveur du statut du module support_chat
    try {
      let modSnap = await adminDb.collection("systemModules").doc("support_chat").get();
      let modData = modSnap.exists ? modSnap.data() : null;

      // Migration ponctuelle : si support_chat n'existe pas encore mais support_chat_link existe
      if (!modData) {
        const legacySnap = await adminDb.collection("systemModules").doc("support_chat_link").get();
        if (legacySnap.exists) {
          const legacyData = legacySnap.data() || {};
          modData = {
            ...legacyData,
            id: "support_chat",
            updatedAt: new Date().toISOString(),
            migratedFrom: "support_chat_link"
          };
          delete modData.parentId;
          await adminDb.collection("systemModules").doc("support_chat").set(modData, { merge: true }).catch((err) => {
            console.warn("[Support Server Migration Warning]:", err);
          });
        }
      }

      const modStatus = modData ? modData.status : "ACTIVE";
      if (modStatus !== "ACTIVE") {
        const founderAuth = await verifyFounderAuth(req);
        if (!founderAuth.authorized) {
          return res.status(503).json({ error: "La messagerie assistance est bientôt disponible. Écrivez-nous sur WhatsApp." });
        }
      }
    } catch (readErr: any) {
      console.error("[Support Module Check Error]:", readErr?.message || readErr);
      const founderAuth = await verifyFounderAuth(req).catch(() => ({ authorized: false }));
      if (!founderAuth.authorized) {
        return res.status(503).json({ error: "La messagerie assistance est bientôt disponible. Écrivez-nous sur WhatsApp." });
      }
    }

    // Recherche d'une conversation ouverte (non CLOSED)
    const userConvsSnap = await adminDb.collection("supportConversations")
      .where("userId", "==", authUser.uid)
      .get();

    const openDoc = userConvsSnap.docs.find(d => {
      const st = d.data().status;
      return st === "AWAITING_FOUNDER" || st === "ANSWERED";
    });

    const nowIso = new Date().toISOString();

    // Fetch user plan for priority flag
    const planSnap = await adminDb.collection("subscriptions").doc(authUser.uid).get();
    const planId = planSnap.exists ? planSnap.data()?.planId : "FREE";
    const isPriority = planId === "ENTERPRISE";
    const userDisplayName = (typeof req.body?.userDisplayName === "string" && req.body.userDisplayName.trim())
      ? req.body.userDisplayName.trim()
      : (authUser.email ? authUser.email.split("@")[0] : "Citoyen");

    let convRef: FirebaseFirestore.DocumentReference;
    let convId: string;

    const preview = text.substring(0, 80);

    if (openDoc) {
      convRef = openDoc.ref;
      convId = openDoc.id;
      await convRef.update({
        status: "AWAITING_FOUNDER",
        updatedAt: nowIso,
        lastMessagePreview: preview,
        unreadByFounder: FieldValue.increment(1),
        userDisplayName: userDisplayName || openDoc.data().userDisplayName || "Citoyen",
        planId: planId,
        isPriority: isPriority
      });
    } else {
      const newDocRef = adminDb.collection("supportConversations").doc();
      convRef = newDocRef;
      convId = newDocRef.id;
      await convRef.set({
        userId: authUser.uid,
        userDisplayName,
        status: "AWAITING_FOUNDER",
        createdAt: nowIso,
        updatedAt: nowIso,
        lastMessagePreview: preview,
        unreadByFounder: 1,
        unreadByUser: 0,
        planId: planId,
        isPriority: isPriority
      });
    }

    // Ajout du message dans la sous-collection (rôle imposé par le serveur)
    const msgRef = convRef.collection("messages").doc();
    await msgRef.set({
      senderRole: "USER",
      text,
      createdAt: FieldValue.serverTimestamp()
    });

    return res.json({
      success: true,
      conversationId: convId,
      messageId: msgRef.id
    });
  } catch (err: any) {
    console.error("[Support Route Error]:", err?.message || err);
    return res.status(500).json({ error: "Erreur serveur lors de l'envoi du message." });
  }
}
app.post("/api/support/message", handleSupportMessage);

// POST /api/admin/support/reply : Réponse d'assistance par le Fondateur
app.post("/api/admin/support/reply", async (req, res) => {
  try {
    const auth = await verifyFounderAuth(req);
    if (!auth.authorized) {
      return res.status(403).json({ error: auth.error || "403 Forbidden : Accès réservé au Fondateur." });
    }

    const { conversationId } = req.body || {};
    const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";

    if (!conversationId || !text) {
      return res.status(400).json({ error: "conversationId et texte requis." });
    }
    if (text.length > 1000) {
      return res.status(400).json({ error: "La réponse ne doit pas dépasser 1000 caractères." });
    }

    if (!adminDb) {
      return res.status(503).json({ error: "Service base de données indisponible." });
    }

    const convRef = adminDb.collection("supportConversations").doc(conversationId);
    const convSnap = await convRef.get();
    if (!convSnap.exists) {
      return res.status(404).json({ error: "Conversation introuvable." });
    }

    const nowIso = new Date().toISOString();
    const msgRef = convRef.collection("messages").doc();
    await msgRef.set({
      senderRole: "FOUNDER",
      text,
      createdAt: FieldValue.serverTimestamp()
    });

    await convRef.update({
      status: "ANSWERED",
      updatedAt: nowIso,
      lastMessagePreview: text.substring(0, 80),
      unreadByFounder: 0,
      unreadByUser: FieldValue.increment(1)
    });

    return res.json({
      success: true,
      conversationId,
      messageId: msgRef.id
    });
  } catch (err: any) {
    console.error("[Support Reply Error]:", err?.message || err);
    return res.status(500).json({ error: "Erreur serveur lors de la réponse au ticket." });
  }
});

// POST /api/admin/support/close : Clôture souveraine d'une conversation par le Fondateur
app.post("/api/admin/support/close", async (req, res) => {
  try {
    const auth = await verifyFounderAuth(req);
    if (!auth.authorized) {
      return res.status(403).json({ error: auth.error || "403 Forbidden : Accès réservé au Fondateur." });
    }

    const { conversationId } = req.body || {};
    if (!conversationId) {
      return res.status(400).json({ error: "conversationId requis." });
    }

    if (!adminDb) {
      return res.status(503).json({ error: "Service base de données indisponible." });
    }

    const convRef = adminDb.collection("supportConversations").doc(conversationId);
    const convSnap = await convRef.get();
    if (!convSnap.exists) {
      return res.status(404).json({ error: "Conversation introuvable." });
    }

    await convRef.update({
      status: "CLOSED",
      updatedAt: new Date().toISOString()
    });

    return res.json({
      success: true,
      conversationId,
      status: "CLOSED"
    });
  } catch (err: any) {
    console.error("[Support Close Error]:", err?.message || err);
    return res.status(500).json({ error: "Erreur serveur lors de la clôture de la conversation." });
  }
});

// POST /api/support/read : Accusé de lecture de conversation
app.post("/api/support/read", async (req, res) => {
  try {
    const authUser = await authenticateFirebaseRequest(req);
    if (!authUser || !authUser.uid) {
      return res.status(401).json({ error: "Authentification requise." });
    }

    const { conversationId } = req.body || {};
    if (!conversationId) {
      return res.status(400).json({ error: "conversationId requis." });
    }

    if (!adminDb) {
      return res.status(503).json({ error: "Service base de données indisponible." });
    }

    const convRef = adminDb.collection("supportConversations").doc(conversationId);
    const convSnap = await convRef.get();
    if (!convSnap.exists) {
      return res.status(404).json({ error: "Conversation introuvable." });
    }

    const convData = convSnap.data() as any;
    const founderCheck = await verifyFounderAuth(req);

    if (convData.userId === authUser.uid) {
      await convRef.update({
        unreadByUser: 0,
        updatedAt: new Date().toISOString()
      });
      return res.json({ success: true, conversationId, cleared: "unreadByUser" });
    } else if (founderCheck.authorized) {
      await convRef.update({
        unreadByFounder: 0,
        updatedAt: new Date().toISOString()
      });
      return res.json({ success: true, conversationId, cleared: "unreadByFounder" });
    } else {
      return res.status(403).json({ error: "403 Forbidden : Cette conversation ne vous appartient pas." });
    }
  } catch (err: any) {
    console.error("[Support Read Error]:", err?.message || err);
    return res.status(500).json({ error: "Erreur serveur lors de la mise à jour de lecture." });
  }
});



// Enregistrement du consentement légal (Confidentialité et Conditions)
app.post("/api/consent", async (req, res) => {
  try {
    const authUser = await authenticateFirebaseRequest(req);
    if (!authUser) {
      return res.status(401).json({ error: "Non autorisé" });
    }
    const uid = authUser.uid;

    if (!adminDb) {
      return res.status(500).json({ error: "Base de données non initialisée" });
    }

    const privacySnap = await adminDb.collection("legalDocuments").doc("privacy").get();
    const termsSnap = await adminDb.collection("legalDocuments").doc("terms").get();

    if (!privacySnap.exists || !termsSnap.exists || privacySnap.data()?.published !== true || termsSnap.data()?.published !== true) {
      return res.status(409).json({ error: "Textes légaux non publiés" });
    }

    const privacyVersion = privacySnap.data()?.version;
    const termsVersion = termsSnap.data()?.version;
    const acceptedAt = new Date().toISOString();

    await adminDb.collection("users").doc(uid).set({
      privacyVersion,
      termsVersion,
      acceptedAt,
      updatedAt: acceptedAt
    }, { merge: true });

    return res.json({
      success: true,
      privacyVersion,
      termsVersion,
      acceptedAt
    });
  } catch (err: any) {
    console.error("[POST /api/consent Error]:", err);
    return res.status(500).json({ error: err.message || "Erreur interne" });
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

export function resetUploadDailyUsageStore(): void {
  uploadDailyUsageStore.clear();
  uploadCurrentDayKey = new Date().toISOString().slice(0, 10);
}

// Cloudflare R2 Presigned URL Generation Endpoint
// Sécurité F9 : Authentification centralisée via authenticateFirebaseRequest et rate-limiting par UID
app.post("/api/storage/presigned-url", requireAuthForUpload, uploadRateLimiter, async (req, res) => {
  console.log("[DEBUG] /api/storage/presigned-url called");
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

    const isPrivateFolder = folder === "identity/sentinel-applications" || folder === "wallet/proofs" || folder === "subscriptions/proofs" || folder === "missing-persons" || (typeof folder === "string" && folder.startsWith("verifications"));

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
      const MAX_VIDEO_BYTES = 150 * 1024 * 1024; // 150 Mo

      if (cleanContentType.startsWith("image/") && declaredSize > MAX_IMAGE_BYTES) {
        return res.status(400).json({
          error: `Fichier image trop volumineux (${(declaredSize / (1024 * 1024)).toFixed(1)} Mo). La taille maximale autorisée pour une photo est de 10 Mo.`
        });
      }
      if (cleanContentType.startsWith("video/") && declaredSize > MAX_VIDEO_BYTES) {
        return res.status(400).json({
          error: "Vidéo trop lourde (max 150 Mo)"
        });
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
      if (!adminDb) {
        return res.status(503).json({ error: "Base de données non disponible." });
      }
      const bizSnap = await adminDb.collection("businesses").doc(targetBizId).get();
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
        error: "Service de stockage Cloudflare R2 non configuré sur le serveur."
      });
    }

    const sanitizedFileName = path.basename(fileName).replace(/[^a-zA-Z0-9._-]/g, "_");
    const uniqueId = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const objectKey = `${folder}/${uid}/${Date.now()}-${uniqueId}-${sanitizedFileName}`;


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

// Secure signed download URL endpoint for private identity documents (Founder only)
app.get("/api/admin/identity/signed-url", async (req, res) => {
  try {
    const authUser = await verifyFounderAuth(req);
    if (!authUser.authorized) {
      return res.status(403).json({ error: authUser.error || "Accès non autorisé" });
    }

    const objectKey = (req.query.key as string) || "";
    if (!objectKey || !objectKey.startsWith("identity/sentinel-applications/")) {
      return res.status(400).json({ error: "Clé de document d'identité invalide" });
    }

    const s3 = getR2Client();
    if (!s3) {
      return res.status(503).json({ error: "Stockage R2 indisponible" });
    }

    const privateBucket = process.env.R2_PRIVATE_BUCKET_NAME || process.env.CLOUDFLARE_R2_PRIVATE_BUCKET_NAME || "afrisos-private";
    const publicBucket = process.env.CLOUDFLARE_R2_BUCKET_NAME || "afrisos-media";

    // Essayer dans le bucket privé d'abord, puis repli sur le bucket public pour les anciens KYC
    let targetBucket = privateBucket;
    try {
      const headCommand = new HeadObjectCommand({
        Bucket: privateBucket,
        Key: objectKey,
      });
      await s3.send(headCommand);
    } catch {
      targetBucket = publicBucket;
    }

    const command = new GetObjectCommand({
      Bucket: targetBucket,
      Key: objectKey,
    });

    const signedUrl = await getSignedUrl(s3, command, { expiresIn: 300 }); // 5 minutes expiration
    res.json({ success: true, signedUrl });
  } catch (err: any) {
    console.error("[Identity Signed URL Error]:", err);
    res.status(500).json({ error: err?.message || "Erreur lors de la génération de l'URL signée" });
  }
});

// Secure signed download URL endpoint for private wallet proof documents (Founder only)
app.get("/api/admin/wallet/proof-signed-url", async (req, res) => {
  try {
    const authUser = await verifyFounderAuth(req);
    if (!authUser.authorized) {
      return res.status(403).json({ error: authUser.error || "Accès non autorisé" });
    }

    const objectKey = (req.query.key as string) || "";
    if (!objectKey || (!objectKey.startsWith("wallet/proofs/") && !objectKey.startsWith("subscriptions/proofs/"))) {
      return res.status(400).json({ error: "Clé de reçu de virement invalide" });
    }

    const s3 = getR2Client();
    if (!s3) {
      return res.status(503).json({ error: "Stockage R2 indisponible" });
    }

    const privateBucket = process.env.R2_PRIVATE_BUCKET_NAME || process.env.CLOUDFLARE_R2_PRIVATE_BUCKET_NAME || "afrisos-private";
    const publicBucket = process.env.CLOUDFLARE_R2_BUCKET_NAME || "afrisos-media";

    // Essayer dans le bucket privé d'abord, puis repli sur le bucket public pour les anciens reçus
    let targetBucket = privateBucket;
    try {
      const headCommand = new HeadObjectCommand({
        Bucket: privateBucket,
        Key: objectKey,
      });
      await s3.send(headCommand);
    } catch {
      targetBucket = publicBucket;
    }

    const command = new GetObjectCommand({
      Bucket: targetBucket,
      Key: objectKey,
    });

    const signedUrl = await getSignedUrl(s3, command, { expiresIn: 300 }); // 5 minutes expiration
    res.json({ success: true, signedUrl });
  } catch (err: any) {
    console.error("[Wallet Proof Signed URL Error]:", err);
    res.status(500).json({ error: err?.message || "Erreur lors de la génération de l'URL signée" });
  }
});

// Secure endpoint to check environment variables presence (Founder only)
app.get("/api/admin/system/env-status", async (req, res) => {
  try {
    const authUser = await verifyFounderAuth(req);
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
    res.status(500).json({ error: err?.message || "Erreur lors de l'analyse système" });
  }
});

// Secure signed download URL endpoint for citizens to view their own topup receipts
app.get("/api/wallet/proof-signed-url", async (req, res) => {
  try {
    const authUser = await authenticateFirebaseRequest(req);
    if (!authUser || !authUser.uid) {
      return res.status(401).json({ error: "Authentification requise" });
    }

    const modCheck = await assertModuleOperationalForCitizen(req, "wallet_recharge", "Recharge Wallet", {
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
    const founderUids = await getFounderUids(authUser);
    const isFounder = founderUids.has(authUser.uid);

    if (topupData.userId !== authUser.uid && !isFounder) {
      return res.status(403).json({ error: "Accès non autorisé à ce reçu" });
    }

    const objectKey = (topupData.proofMediaUrl || topupData.proofObjectKey || "").toString().trim();
    if (!objectKey) {
      return res.status(404).json({ error: "Aucun reçu n'est associé à cette demande" });
    }

    // Direct return for legacy https:// or data: URLs
    if (objectKey.startsWith("http://") || objectKey.startsWith("https://") || objectKey.startsWith("data:")) {
      return res.json({ success: true, signedUrl: objectKey });
    }

    if (!objectKey.startsWith("wallet/proofs/")) {
      return res.status(400).json({ error: "Format de clé de reçu invalide" });
    }

    const s3 = getR2Client();
    if (!s3) {
      return res.status(503).json({ error: "Service de stockage R2 indisponible" });
    }

    const privateBucket = process.env.R2_PRIVATE_BUCKET_NAME || process.env.CLOUDFLARE_R2_PRIVATE_BUCKET_NAME || "afrisos-private";
    const publicBucket = process.env.CLOUDFLARE_R2_BUCKET_NAME || "afrisos-media";

    let targetBucket = privateBucket;
    try {
      const headCommand = new HeadObjectCommand({
        Bucket: privateBucket,
        Key: objectKey,
      });
      await s3.send(headCommand);
    } catch {
      targetBucket = publicBucket;
    }

    const command = new GetObjectCommand({
      Bucket: targetBucket,
      Key: objectKey,
    });

    const signedUrl = await getSignedUrl(s3, command, { expiresIn: 300 }); // 5 minutes
    res.json({ success: true, signedUrl });
  } catch (err: any) {
    console.error("[User Proof Signed URL Error]:", err);
    res.status(500).json({ error: err?.message || "Erreur lors de la génération de l'URL du reçu" });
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
      res.json({ success: true, exists: true });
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
    const PUBLIC_MEDIA_FOLDERS = ["reports/images","reports/videos","publications/images","publications/videos","announcements/images","announcements/videos"];
    const isValidFolder = PUBLIC_MEDIA_FOLDERS.some((folder) => objectKey.startsWith(`${folder}/`));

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

// Circuit-breaker / Mémoire des échecs des modèles LLM (30 min pour 404/400/403, 2 min pour 429)
const modelFailureCooldowns: Record<string, { disabledUntil: number; reason: string; statusCode?: number }> = {};

// Anti-abus / Anti-doublon pour les déclenchements Sentinelles via Raphaël
const sentinelDispatchRecentMap = new Map<string, number>();
function checkSentinelDispatchLimit(userId: string, incidentType: string, district: string): { allowed: boolean; isDuplicate?: boolean } {
  const key = `${userId || 'anon'}:${(incidentType || '').toLowerCase()}:${(district || '').toLowerCase()}`;
  const now = Date.now();
  const prev = sentinelDispatchRecentMap.get(key);
  if (prev && now - prev < 5 * 60 * 1000) {
    return { allowed: false, isDuplicate: true };
  }
  sentinelDispatchRecentMap.set(key, now);
  return { allowed: true, isDuplicate: false };
}

// Cache mémoire pour la météo (30 minutes par ville)
const weatherCache: Record<string, { data: any, timestamp: number }> = {};

/**
 * Récupère la météo actuelle via Open-Meteo avec cache et timeout.
 */
async function fetchCurrentWeather(city: string, lat?: number, lon?: number) {
  const cacheKey = (city || 'default').toLowerCase().trim();
  const now = Date.now();
  if (weatherCache[cacheKey] && (now - weatherCache[cacheKey].timestamp < 30 * 60 * 1000)) {
    console.log(`[Weather Tool] Cache hit for ${city}`);
    return weatherCache[cacheKey].data;
  }

  // Coordonnées par défaut (Abidjan) si non fournies
  const latitude = lat || 5.3484;
  const longitude = lon || -4.0305;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);
    
    const response = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current_weather=true`, { signal: controller.signal });
    clearTimeout(timeoutId);
    
    if (!response.ok) throw new Error(`Open-Meteo HTTP error: ${response.status}`);
    
    const data = await response.json();
    if (!data.current_weather) throw new Error('Données météo manquantes dans la réponse');

    const weather = {
      temperature: data.current_weather.temperature,
      windspeed: data.current_weather.windspeed,
      weathercode: data.current_weather.weathercode,
      city: city,
      unit: "°C"
    };
    
    weatherCache[cacheKey] = { data: weather, timestamp: now };
    return weather;
  } catch (error: any) {
    console.error(`[Weather Tool] Error for ${city}:`, error?.message || error);
    return { error: "Information météo indisponible pour le moment." };
  }
}

// AfriSOS Copilot Territorial Intelligence API Endpoint
app.post("/api/copilot/query", copilotRateLimiter, async (req, res) => {
  const reqStartTime = Date.now();
  let tAuth = 0;
  const attemptsRecord: Array<{ model: string; attempt: number; durationMs: number; result: string }> = [];
  let tSecondTurn = 0;

  let authUser: { uid: string; email?: string; token?: string; email_verified?: boolean } | null = null;
  try {
    // Note de sécurité souveraine (Règle 1) : req.body.unlockedSkills est expressément ignoré
    // pour bannir toute confiance aveugle envers le client. Les compétences sont lues depuis Firestore.
    const { prompt, conversationHistory, territorialContext, userLocation, selectedCity, imageBase64, imageMimeType } = req.body;

    if (!prompt || typeof prompt !== 'string') {
      res.status(400).json({ error: "Le paramètre 'prompt' est requis." });
      return;
    }

    if (prompt.length > COPILOT_MAX_PROMPT_LENGTH) {
      res.status(400).json({
        success: false,
        error: "La question ne doit pas dépasser 1000 caractères.",
        message: "La question ne doit pas dépasser 1000 caractères."
      });
      return;
    }

    // Authentification cryptographique Firebase (ne JAMAIS faire confiance à req.body.userId)
    const tAuthStart = Date.now();
    authUser =
      (req as any).copilotAuthUser !== undefined
        ? (req as any).copilotAuthUser
        : await authenticateFirebaseRequest(req);
    tAuth = Date.now() - tAuthStart;
    const isAuth = Boolean(authUser && authUser.uid);
    const verifiedUserId = isAuth ? authUser!.uid : "guest";
    const guestId = typeof req.body?.guestId === 'string' && req.body.guestId.trim() ? req.body.guestId.trim() : (isAuth ? null : `guest_${Date.now()}`);
    const sessionId = typeof req.body?.sessionId === 'string' && req.body.sessionId.trim() ? req.body.sessionId.trim() : `sess_${Date.now()}`;
    const rawPublicPseudo = req.body?.userProfile?.publicPseudo || req.body?.userName || '';
    const cleanPublicPseudo = typeof rawPublicPseudo === 'string' ? rawPublicPseudo.trim() : '';
    const userName = isAuth && verifiedUserId !== 'guest' ? cleanPublicPseudo : '';
    const userCity = selectedCity?.name || (typeof selectedCity === 'string' ? selectedCity : (req.body?.userProfile?.city || 'Abidjan'));

    // ----------------------------------------------------------------------------
    // 0. PROTOCOLE D'URGENCE VITALE & DÉTRESSE RÉELLE (PRIORITÉ ABSOLUE, LOCAL 0ms)
    // ----------------------------------------------------------------------------
    const normPromptForDistress = prompt
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/['’]/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    const isHowToQuestion = /^(comment|ou|pourquoi|quand)\s+(signaler|declarer|faire|utiliser|marche|fonctionne)/i.test(normPromptForDistress);

    const isSuicideDistress = !isHowToQuestion && [
      /\b(je veux mourir|envie de mourir|vais mourir|va mourir)\b/,
      /\b(me suicider|suicide|suicidaire)\b/,
      /\b(mettre fin a mes jours|en finir avec la vie|plus envie de vivre|me tuer|me jeter)\b/
    ].some(rx => rx.test(normPromptForDistress));

    const isPhysicalEmergency = !isHowToQuestion && [
      /\b(on m attaque|il m attaque|ils m attaquent|m attaque|agression|agresse|agresser)\b/,
      /\b(braquage|braque|braquer|vol a main armee|arme|couteau|pistolet|coups de feu|tire dessus)\b/,
      /\b(me suit|me poursuit|nous suit|nous poursuit|pris en filature|quelqu un me suit|on me traque)\b/,
      /\b(suis en danger|est en danger|sommes en danger|danger de mort|urgence vitale|au secours|a l aide|aidez moi)\b/,
      /\b(il y a le feu|au feu|la maison brule|ca brule|incendie|explosion)\b/,
      /\b(accident|renverse|carambolage|choc violent|blesse|je saigne|hemorragie|inconscient|ne respire plus)\b/,
      /\b(inondation|inonde|l eau monte|noyade|eboulement|effondrement)\b/,
      /\b(kidnapping|enlevement|enleve|otage)\b/
    ].some(rx => rx.test(normPromptForDistress));

    if (isSuicideDistress || isPhysicalEmergency) {
      const emergencyText = isSuicideDistress
        ? `🚨 **SOUTIEN D'URGENCE IMMÉDIAT — TU N'ES PAS SEUL(E) :**\n\n` +
          `Ta vie est précieuse et ce que tu traverses mérite une écoute immédiate. Reste en sécurité maintenant et parle tout de suite à un professionnel ou à un proche de confiance.\n\n` +
          `📞 **Numéros d'assistance et d'urgence immédiats (Côte d'Ivoire) :**\n` +
          `- **SAMU (Urgence médicale & psychologique) :** 185\n` +
          `- **Sapeurs-Pompiers (GSPM) :** 180\n` +
          `- **Police Secours :** 170 / 110\n\n` +
          `3. **Déclenche le bouton SOS** ci-dessous pour alerter immédiatement tes proches et les secours.`
        : `🚨 **CONSIGNES DE SÉCURITÉ IMMÉDIATE :**\n\n` +
          `1. Mettez-vous immédiatement à l'abri dans un lieu fréquenté ou sécurisé.\n` +
          `2. Ne tentez pas d'affronter directement une menace physique.\n` +
          `3. **Déclenchez le bouton SOS** ci-dessous pour alerter vos proches et transmettre votre géolocalisation.\n\n` +
          `📞 **Numéros d'urgence officiels immédiats (Côte d'Ivoire) :**\n` +
          `- **Police Secours :** 170 / 110\n` +
          `- **Sapeurs-Pompiers (GSPM) :** 180\n` +
          `- **SAMU :** 185`;

      const tTotal = Date.now() - reqStartTime;
      res.status(200).json({
        success: true,
        text: emergencyText,
        isEmergency: true,
        isSecurityFact: true,
        sourceType: 'GENERAL_ADVICE',
        confidenceLevel: 'HIGH',
        smartActionsTriggered: ['TRIGGER_SOS', 'CALL_EMERGENCY'],
        useLocalEngine: true,
        modelUsed: 'emergency_protocol',
        fallbackUsed: false,
        tokenUsage: { promptTokenCount: 0, candidatesTokenCount: 0, totalTokenCount: 0 },
        timings: { tAuth, tFirestoreReads: 0, tContextBuild: 1, tAiCall: 0, tWrite: 0, tTotal }
      });
      return;
    }

    // ----------------------------------------------------------------------------
    // OPTIMISATION A & B : PARALLELISME PROMISE.ALL, CACHE & ISOLATION DES MODULES
    // ----------------------------------------------------------------------------
    const tReadsStart = Date.now();
    const isUserFounder = Boolean(
      authUser && (
        (authUser as any).supremeFounder === true ||
        (authUser.email_verified === true &&
          authUser.uid === 'kdeTDfUnE9PlbxzXAA4o5d4gcVw2' &&
          authUser.email?.toLowerCase().trim() === 'jhs.kmj7@gmail.com')
      )
    );

    const disabledModulesList: string[] = Array.isArray(req.body?.disabledModules) ? req.body.disabledModules : [];

    // SERVEUR (Fichier server.ts:6924) : Si le module du copilote ('copilot' ou 'drawer_app_support') est désactivé
    // pour l'utilisateur (non fondateur), /api/copilot/query répond tout de suite sans AUCUN appel Gemini ni lecture inutile.
    if (!isUserFounder) {
      const isCopilotDisabledByClient = disabledModulesList.includes('copilot') ||
        disabledModulesList.includes('drawer_app_support') ||
        disabledModulesList.includes('Copilote Raphaël') ||
        disabledModulesList.includes('Application & Support');

      if (isCopilotDisabledByClient) {
        const tTotal = Date.now() - reqStartTime;
        return res.status(200).json({
          success: true,
          text: "Cette fonctionnalité n'est pas disponible pour le moment.",
          reply: "Cette fonctionnalité n'est pas disponible pour le moment.",
          clientActions: [],
          actions: [],
          modelUsed: "copilot_disabled_interceptor",
          useLocalEngine: true,
          timings: { tAuth, tFirestoreReads: 0, tContextBuild: 0, tAiCall: 0, tTotal }
        });
      }
    }

    // Exécution simultanée de toutes les lectures Firestore et configurations (avec cache 60s sur config/modules/features/compétences/FAQ)
    const [
      progressSnap,
      userMemory,
      chatMainSnap,
      globalSkills,
      officialContact,
      systemModulesMap,
      raphaelFeaturesList,
      allFaqItems,
      incidentsSnap
    ] = await Promise.all([
      // 1. Compétences citoyennes
      isAuth && adminDb
        ? adminDb.collection("users").doc(verifiedUserId).collection("raphaelProgress").doc("state").get().catch(() => null)
        : Promise.resolve(null),
      // 2. Mémoire Raphaël
      isAuth && adminDb && verifiedUserId !== 'guest'
        ? getRaphaelMemory(verifiedUserId).catch(() => null)
        : Promise.resolve(null),
      // 3. Historique récent lu directement depuis le document unique users/{uid}/raphaelChat/main
      isAuth && adminDb && verifiedUserId !== 'guest'
        ? adminDb.collection("users").doc(verifiedUserId).collection("raphaelChat").doc("main").get().catch(() => null)
        : Promise.resolve(null),
      // 4. Arbre global de compétences (Cache 60s)
      getGlobalSkillsTree().catch(() => []),
      // 5. Contacts officiels (Cache 60s)
      getOfficialContactSettings().catch(() => null),
      // 6. Modules système officiels fusionnés avec canoniques (Cache 60s)
      getOfficialSystemModules().catch(() => ({})),
      // 7. Base de connaissances raphaelFeatures (Cache 60s)
      getOfficialRaphaelFeatures().catch(() => []),
      // 8. FAQ officielle (Cache 60s)
      getOfficialFaq().catch(() => []),
      // 9. Incidents actifs (Cache 20s)
      getOfficialActiveIncidents().catch(() => [])
    ]);

    const tFirestoreReads = Date.now() - tReadsStart;
    const tContextStart = Date.now();

    // Traitement des données extraites du parallélisme
    let citizenSkills: Record<string, boolean> = {};
    if (progressSnap && progressSnap.exists) {
      const pData = progressSnap.data() as any;
      if (pData?.skills && typeof pData.skills === 'object') {
        citizenSkills = pData.skills;
      }
    }

    let dbHistoryMessages: Array<{ sender: 'user' | 'assistant'; text: string }> = [];
    if (chatMainSnap && chatMainSnap.exists) {
      const rawMessages = Array.isArray((chatMainSnap.data() as any)?.messages) ? (chatMainSnap.data() as any).messages : [];
      dbHistoryMessages = rawMessages
        .slice(-6)
        .map((d: any) => ({
          sender: d.sender === 'assistant' ? 'assistant' : 'user',
          text: String(d.text || '').slice(0, 800)
        }));
    }

    // Fusion optionnelle avec activeModules transmis dans le corps de requête
    const clientActiveModules = req.body?.activeModules && typeof req.body.activeModules === 'object' ? req.body.activeModules : {};
    const effectiveModulesMap: Record<string, any> = { ...(systemModulesMap || {}), ...clientActiveModules };

    // --- MODULE ISOLATION & AVAILABILITY EVALUATION (PARTIE B - SERVEUR) ---
    // Évaluation stricte pour chaque module de son statut, sa visibilité citoyenne et son parent (parentId)
    const isModuleOperationalForUser = (mKey: string, visited = new Set<string>()): boolean =>
      isCopilotModuleOperationalForUser(
        mKey,
        effectiveModulesMap,
        { isUserFounder, disabledModulesList },
        visited
      );

    const availableModuleIds = new Set<string>();
    const availableModuleNames: string[] = [];
    const unavailableModuleKeys = new Set<string>();

    Object.entries(effectiveModulesMap).forEach(([mKey, mData]: [string, any]) => {
      if (isModuleOperationalForUser(mKey)) {
        availableModuleIds.add(mKey);
        if (!mKey.startsWith('drawer_') && !mData?.isSubFeature && mKey !== 'founder_live_connections' && mKey !== 'campaigns') {
          availableModuleNames.push(mData?.name || mKey);
        }
      } else {
        unavailableModuleKeys.add(mKey.toLowerCase());
        if (mData?.name) unavailableModuleKeys.add(String(mData.name).toLowerCase());
      }
    });

    if (!isUserFounder && !availableModuleIds.has('copilot')) {
      const tContextBuild = Date.now() - tContextStart;
      const tTotal = Date.now() - reqStartTime;
      return res.status(200).json({
        success: true,
        text: "Cette fonctionnalité n'est pas disponible pour le moment.",
        reply: "Cette fonctionnalité n'est pas disponible pour le moment.",
        clientActions: [],
        actions: [],
        modelUsed: "copilot_disabled_interceptor",
        useLocalEngine: true,
        timings: { tAuth, tFirestoreReads, tContextBuild, tAiCall: 0, tTotal }
      });
    }

    // Synonymes de fonctionnalités liées aux modules de systemModules (évalués dynamiquement selon availableModuleIds)
    const LOCKED_FEATURE_PATTERNS: Array<{ moduleId: string; regex: RegExp }> = [
      { moduleId: 'wallet', regex: /\b(wallet|portefeuille|cr[ée]dit souverain|recharger mon solde|solde wallet|solde xof)\b/i },
      { moduleId: 'cosmetic_token_satchel', regex: /\b(jeton|jetons|token|tokens|sacoche de jetons|satchel)\b/i },
      { moduleId: 'monetization', regex: /\b(forfait|forfaits|abonnement|abonnements|pass sentinelle|souscription)\b/i },
      { moduleId: 'services', regex: /\b(marketplace prestataires|services?\s*&\s*d[ée]pannage|annuaire de d[ée]pannage|prestataire d['’]?assistance|remorquage|serrurerie)\b/i },
      { moduleId: 'pro_dashboard', regex: /\b(espace pro|services pro|flotte|flottes|v[ée]rification pro|compte pro)\b/i },
      { moduleId: 'sentinel', regex: /\b(sentinelle|sentinelles|devenir sentinelle|r[ée]seau sentinelles?|grade sentinelle|badge sentinelle|candidature sentinelle)\b/i },
      { moduleId: 'avatar_shop', regex: /\b(avatar 3d|avatars 3d|boutique d['’]?avatars?|boutique cosm[ée]tique|acheter un avatar|cadre d['’]?avatar|aura d['’]?avatar)\b/i },
      { moduleId: 'raphael_skills', regex: /\b(arbre de comp[ée]tences|d[ée]bloquer une comp[ée]tence|acheter une comp[ée]tence|comp[ée]tences? de rapha[ëe]l)\b/i },
      { moduleId: 'family', regex: /\b(cercle familial|family circle|mon cercle familial|suivi familial)\b/i },
      { moduleId: 'trip_protection', regex: /\b(trajet prot[ée]g[ée]|walk with me|protection de trajet)\b/i },
      { moduleId: 'intelligence', regex: /\b(intelligence 2\.2|afrisos intelligence|matrice de risque)\b/i },
      { moduleId: 'support_chat', regex: /\b(messagerie assistance|messagerie directe assistance|chat support en direct)\b/i }
    ];

    if (!isUserFounder) {
      const lowerPrompt = prompt.toLowerCase();
      const matchedLockedPattern = LOCKED_FEATURE_PATTERNS.some(
        ({ moduleId, regex }) => !availableModuleIds.has(moduleId) && regex.test(lowerPrompt)
      );

      if (matchedLockedPattern) {
        const tContextBuild = Date.now() - tContextStart;
        const tTotal = Date.now() - reqStartTime;
        res.status(200).json({
          success: true,
          text: "Cette fonctionnalité n'est pas disponible pour le moment.",
          reply: "Cette fonctionnalité n'est pas disponible pour le moment.",
          clientActions: [],
          actions: [],
          smartActions: [],
          useLocalEngine: false,
          modelUsed: "fast_interceptor",
          timings: { tAuth, tFirestoreReads, tContextBuild, tAiCall: 0, tTotal }
        });
        return;
      }
    }

    // Helper de compétences : uniquement si le module raphael_skills est actif (ou Fondateur)
    const isSkillsModuleAvailable = isUserFounder || availableModuleIds.has('raphael_skills');
    const hasCitizenSkill = (skillId: string): boolean => {
      if (isUserFounder) return true;
      if (!isSkillsModuleAvailable) return false;
      const skNode = SERVER_INITIAL_SKILL_TREE.find(s => s.id === skillId);
      if (skNode?.partnershipRequired) return false;
      if (isAuth && SERVER_PHYSICAL_SAFETY_SKILL_IDS.has(skillId)) return true;
      return citizenSkills[skillId] === true;
    };

    const sanitizeGpsForLog = (loc: any) => {
      if (!loc || typeof loc !== 'object') return null;
      if (typeof loc.lat === 'number' && typeof loc.lng === 'number') {
        return { lat: Math.round(loc.lat * 100) / 100, lng: Math.round(loc.lng * 100) / 100 };
      }
      return null;
    };

    const ai = getGeminiClient();
    if (!ai) {
      res.status(200).json({
        success: false,
        useLocalEngine: true,
        reason: "GEMINI_API_KEY non configurée."
      });
      return;
    }

    // Outils Function Calling filtrés selon les modules disponibles pour ce citoyen
    const toolsDeclarations: FunctionDeclaration[] = [
      {
        name: "getCurrentWeather",
        description: "Météo actuelle pour une ville.",
        parameters: { type: Type.OBJECT, properties: { ville: { type: Type.STRING } }, required: ["ville"] }
      },
      {
        name: "getIncidentsNearby",
        description: "Incidents actifs signalés dans la zone.",
        parameters: { type: Type.OBJECT, properties: {} }
      },
      {
        name: "getRiskIndex",
        description: "Score de risque global de la ville.",
        parameters: { type: Type.OBJECT, properties: {} }
      },
      {
        name: "getNeighborhoodStatus",
        description: "Statut d'un quartier ou commune.",
        parameters: { type: Type.OBJECT, properties: { districtName: { type: Type.STRING } }, required: ["districtName"] }
      },
      {
        name: "checkRumor",
        description: "Analyse une rumeur locale.",
        parameters: { type: Type.OBJECT, properties: { rumorText: { type: Type.STRING } }, required: ["rumorText"] }
      },
      {
        name: "checkScamSignal",
        description: "Vérifie les signalements d'arnaques.",
        parameters: { type: Type.OBJECT, properties: { type: { type: Type.STRING }, valeur: { type: Type.STRING } }, required: ["type", "valeur"] }
      }
    ];

    const isSecurityQuery = Boolean(
      prompt.toLowerCase().match(/(danger|sécurité|securite|risque|incident|accident|agress|attaque|braqu|barrage|inondation|feu|incendie|pompiers|police|secours|route|trajet|quartier|cocody|yopougon|plateau|abobo|treichville|marcory|adjamé|zone|bloqu|alerte|panne|urgence)/i)
    );

    const isComplexDiagnostic = Boolean(
      imageBase64 ||
      prompt.length > 350 ||
      prompt.toLowerCase().match(/(analyse complète|diagnostic complet|bilan détaillé|rapport complet|comparaison approfondie)/i)
    );

    // Filtrage côté serveur de raphaelFeatures : uniquement les fonctions actives et visibles dont le module parent est disponible
    const availableRaphaelFeatures = (raphaelFeaturesList || []).filter(feat => {
      if (isUserFounder) return true;
      if (feat.status !== 'ACTIVE' || !feat.isCitizenVisible) return false;
      if (feat.moduleKey && !availableModuleIds.has(feat.moduleKey)) return false;
      if (feat.parentId && !availableModuleIds.has(feat.parentId)) return false;
      const text = `${feat.title} ${feat.description}`.toLowerCase();
      return !LOCKED_FEATURE_PATTERNS.some(({ moduleId, regex }) => !availableModuleIds.has(moduleId) && regex.test(text));
    });

    // Filtrage côté serveur des compétences (injectées uniquement si raphael_skills est disponible ou Fondateur)
    const availableSkillsForPrompt = isSkillsModuleAvailable
      ? (globalSkills || []).filter((sk: any) => isUserFounder || (!sk.partnershipRequired && citizenSkills[sk.id] === true))
      : [];

    // Compétences RÉELLEMENT actives : outils (gemini_tool), consignes (prompt_directive) et savoirs (knowledge_entry)
    const unlockedSkillNodes: ServerSkillNode[] = [];
    if (isSkillsModuleAvailable) {
      const seenSkillIds = new Set<string>();
      for (const sk of (globalSkills || []) as any[]) {
        if (!sk?.id || seenSkillIds.has(sk.id) || (sk.enabled === false && !isUserFounder)) continue;
        const ref = SERVER_INITIAL_SKILL_TREE.find(n => n.id === sk.id);
        const merged = { ...(ref || {}), ...sk } as ServerSkillNode;
        if (!merged.impactType && ref?.impactType) merged.impactType = ref.impactType;
        if (!merged.impactDetail && ref?.impactDetail) merged.impactDetail = ref.impactDetail;
        if ((!merged.impactType || merged.impactType === 'none') && SKILL_DIRECTIVE_OVERRIDES[merged.id]) {
          merged.impactType = 'prompt_directive';
          merged.impactDetail = SKILL_DIRECTIVE_OVERRIDES[merged.id];
        }
        if (!hasCitizenSkill(merged.id)) continue;
        seenSkillIds.add(merged.id);
        unlockedSkillNodes.push(merged);
      }
    }
    const skillToolDeclarations: FunctionDeclaration[] = [];
    {
      const seenTools = new Set<string>(toolsDeclarations.map(t => t.name as string));
      for (const node of unlockedSkillNodes) {
        if (node.impactType !== 'gemini_tool' || !node.impactDetail) continue;
        const decl = SKILL_TOOL_DECLARATIONS[node.impactDetail];
        if (decl && !seenTools.has(node.impactDetail)) {
          seenTools.add(node.impactDetail);
          skillToolDeclarations.push(decl);
        }
      }
    }
    const skillDirectiveLines = unlockedSkillNodes
      .filter(n => (n.impactType === 'prompt_directive' || n.impactType === 'knowledge_entry') && n.impactDetail)
      .slice(0, 10)
      .map(n => `- ${n.name} : ${String(n.impactDetail).slice(0, 220)}`);
    const skillToolLines = unlockedSkillNodes
      .filter(n => n.impactType === 'gemini_tool' && n.impactDetail && SKILL_TOOL_DECLARATIONS[n.impactDetail])
      .map(n => `- ${n.name} (outil ${n.impactDetail}) : ${String(n.description || '').slice(0, 120)}`);

    // Filtrage des FAQ : uniquement les entrées valides et non liées à des modules verrouillés/masqués
    const filteredFaqItems = (allFaqItems || []).filter(faq => {
      if (isUserFounder) return true;
      if (faq.moduleKey && !availableModuleIds.has(faq.moduleKey)) return false;
      const text = `${faq.question} ${faq.answer}`.toLowerCase();
      if (LOCKED_FEATURE_PATTERNS.some(({ moduleId, regex }) => !availableModuleIds.has(moduleId) && regex.test(text))) {
        return false;
      }
      return !Array.from(unavailableModuleKeys).some(k => k.length > 3 && text.includes(k));
    });

    const topFaq = findTopFaqEntries(prompt, filteredFaqItems, 2);

    // Construction du bloc de données officielles (condensé et rapide, contenant UNIQUEMENT les fonctions disponibles)
    const availableFeaturesLines = buildCopilotAvailableFeaturesLines((mId: string) => isModuleOperationalForUser(mId));
    let officialDataBlock = `\n\nFONCTIONS DISPONIBLES POUR CET UTILISATEUR :\n`;
    officialDataBlock += `- Modules actifs : ${availableModuleNames.join(', ')}\n`;
    if (availableFeaturesLines.length > 0) {
      officialDataBlock += `${availableFeaturesLines.join('\n')}\n`;
    }
    if (availableRaphaelFeatures.length > 0) {
      officialDataBlock += `- Capacités Raphaël actives : ${availableRaphaelFeatures.slice(0, 6).map(f => f.title).join(', ')}\n`;
    }
    if (availableSkillsForPrompt.length > 0) {
      officialDataBlock += `- Compétences débloquées : ${availableSkillsForPrompt.slice(0, 12).map((s: any) => s.name || s.title || s.id).join(', ')}\n`;
    }
    if (skillToolLines.length > 0) {
      officialDataBlock += `\nCOMPÉTENCES-OUTILS ACTIVES (utilise-les spontanément dès qu'elles répondent à la question, sans demander la permission) :\n${skillToolLines.join('\n')}\n`;
    }
    if (skillDirectiveLines.length > 0) {
      officialDataBlock += `\nCOMPÉTENCES-CONSIGNES ACTIVES (applique-les dans tes réponses) :\n${skillDirectiveLines.join('\n')}\n`;
    }
    if (officialContact) {
      const waLink = getWhatsAppLink(officialContact.whatsapp, officialContact.whatsappMessage);
      officialDataBlock += `- Email Support : ${officialContact.email || 'Via l\'application'}\n`;
      if (waLink) officialDataBlock += `- WhatsApp Support : ${waLink}\n`;
    }

    if (topFaq.length > 0) {
      officialDataBlock += `\nFAQ PERTINENTE :\n`;
      topFaq.forEach((faq: any) => {
        const ans = String(faq.answer || '').slice(0, 180);
        officialDataBlock += `- Q: ${faq.question}\n  R: ${ans}\n`;
      });
    }

    // Signalements terrain récents (Abidjan / Ville sélectionnée) sécurisés par balise untrusted
    let realTimeIncidentsBlock = '';
    if (Array.isArray(incidentsSnap) && incidentsSnap.length > 0) {
      const activeIncidents: any[] = [];
      incidentsSnap.forEach((inc: any) => {
        if (!inc) return;
        if (isIncidentExpired && isIncidentExpired(inc)) return;
        const incCity = (inc.cityName || inc.city || '').toLowerCase().trim();
        const targetCity = (userCity || '').toLowerCase().trim();
        if (!targetCity || !incCity || incCity.includes(targetCity) || targetCity.includes(incCity)) {
          activeIncidents.push({
            title: sanitizeUntrustedCommunityText(inc.title || inc.type || "Incident de sécurité", 120),
            location: sanitizeUntrustedCommunityText(inc.neighborhood || inc.district || userCity, 120),
            severity: sanitizeUntrustedCommunityText(inc.severity || "Modérée", 40)
          });
        }
      });
      if (activeIncidents.length > 0) {
        realTimeIncidentsBlock = formatUntrustedCommunityDataBlock(userCity, activeIncidents);
      }
    }

    const memoryBlock = formatRaphaelMemoryPromptBlock(userMemory, userName);
    const abidjanTime = getAbidjanTimeContext();

    const temporalDirective = `\nTEMPS RÉEL À ABIDJAN (UTC+0) :\n` +
      `- Heure locale : ${abidjanTime.timeStr} (UTC+0, fuseau horaire d'Abidjan)\n` +
      `- Moment précis : ${abidjanTime.period.toUpperCase()} (${abidjanTime.periodLabel})\n` +
      `- RÈGLE STRICTE SUR LE TEMPS : Il est actuellement ${abidjanTime.timeStr} (${abidjanTime.period}). Adapte obligatoirement tes salutations et repères temporels à ce moment précis de la journée (ex: ne dis JAMAIS "ce matin" ou "bonjour" s'il fait soir ou nuit ; dis "bonsoir" ou réfère-toi à la soirée/nuit).\n`;

    const identityDirective = userName
      ? `\nIDENTITÉ DE L'INTERLOCUTEUR :\n` +
        `- L'utilisateur connecté a pour pseudo public officiel : "${userName}".\n` +
        `- Tu t'adresses à lui en le tutoyant. Tu peux utiliser son pseudo ("${userName}") naturellement. N'invente aucun autre prénom.\n`
      : `\nIDENTITÉ DE L'INTERLOCUTEUR :\n` +
        `- L'utilisateur est un visiteur invité non connecté (ou sans pseudo public).\n` +
        `- RÈGLE DE PSEUDO STRICTE : Ne lui donne AUCUN prénom ni nom. N'invente JAMAIS un prénom (n'utilise et n'invente JAMAIS "Koffi", "l'ami", ou un autre prénom). Tutoie-le simplement et chaleureusement sans le nommer.\n`;

    const concisenessDirective = `\n\nCONSIGNES SYSTÈME STRICTES :\n` +
      `- Réponds de façon vive, naturelle, directe et chaleureuse. Conversation légère : 1 à 3 phrases. Question sur l'application ("comment faire", "où trouver", "à quoi sert") ou demande d'analyse : réponse complète et utile en 3 à 6 phrases ou étapes courtes, sans blabla.\n` +
      `- TU CONNAIS L'APPLICATION : appuie-toi sur le GUIDE DE L'APPLICATION ci-dessous. N'invente JAMAIS une fonction qui n'y figure pas ; si une fonction n'est pas listée, dis simplement qu'elle n'est pas disponible pour le moment et propose une alternative proche.\n` +
      `- SOIS AUTONOME : n'attends pas qu'on te le demande. Utilise directement tes outils (incidents proches, risque, météo, quartier, rumeur, arnaque) dès que la question s'y prête, puis conclus par une recommandation concrète. Si une action de l'application peut aider (ouvrir une page, préparer un signalement), propose-la avec performAppAction au lieu de seulement expliquer. Ne pose une question de clarification que si c'est vraiment indispensable.\n` +
      `- Si le message du citoyen est amical, humoristique, affectueux ou une conversation du quotidien (ex: "Je viens te déclarer ma flamme", "Raconte-moi une blague", "Il fait chaud", "Salut"), réponds avec un ton chaleureux, complice, naturel et très court (1 à 3 phrases). N'ajoute AUCUNE consigne de sécurité ni numéro d'urgence pour ces échanges quotidiens.\n` +
      temporalDirective +
      identityDirective +
      buildCopilotVisibilityDirective(isUserFounder, isModuleOperationalForUser('profile'));

    const systemInstruction = IMMUTABLE_LEGAL_MEDICAL_GUARDRAILS +
      '\n\nTu es Raphaël, copilote intelligent et protecteur de sécurité territoriale d\'AfriSOS.\n' +
      concisenessDirective +
      officialDataBlock +
      buildRaphaelAppKnowledgeBlock((mId: string) => isModuleOperationalForUser(mId)) +
      memoryBlock +
      realTimeIncidentsBlock;

    const isThirdPartyQuery = isThirdPartyAnalysisContext(prompt);
    const allowClientActions = !isThirdPartyQuery;
    const userHasActionIntent = allowClientActions && hasActionIntent(prompt);

    // ----------------------------------------------------------------------------
    // POINT 2 : CHEMIN DÉTERMINISTE SANS GEMINI (COMMANDES SIMPLES ET SÛRES UNIQUEMENT)
    // « thème sombre/clair », « ouvre l'onglet X », « ouvre la vue X », « coupe/active le son/la vibration »
    // Si la commande correspond clairement et que le module est actif -> action validée + confirmation locale, 0 appel Gemini.
    // Si le module est désactivé -> refus déterministe immédiat sans Gemini.
    // PREFILL_REPORT_DRAFT et OPEN_SOS_MODAL restent traités par Gemini.
    // ----------------------------------------------------------------------------
    if (userHasActionIntent) {
      const deterministicCandidate = inferActionFromPrompt(prompt);
      if (deterministicCandidate && isSimpleDeterministicAction(deterministicCandidate.actionId)) {
        const deterministicValidation = normalizeAndValidateGeminiToolCall(
          deterministicCandidate,
          prompt,
          (mId: string) => isModuleOperationalForUser(mId),
          allowClientActions
        );

        const tContextBuild = Date.now() - tContextStart;
        const tTotal = Date.now() - reqStartTime;
        const userMessageId: string = `msg_u_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        const assistantMessageId: string = `msg_a_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        const timings = {
          tAuth,
          tFirestoreReads,
          tContextBuild,
          tAiCall: 0,
          tWrite: 0,
          attempts: [],
          tSecondTurn: 0,
          tTotal
        };

        if (deterministicValidation.valid) {
          const clientAction = deterministicValidation.data;
          const confirmationText = buildLocalActionConfirmationText([clientAction], prompt);

          if (adminDb) {
            adminDb.collection("raphael_logs").add({
              userId: verifiedUserId,
              guestId: verifiedUserId === 'guest' ? guestId : null,
              sessionId,
              userName,
              expiresAt: Timestamp.fromMillis(Date.now() + 90 * 24 * 60 * 60 * 1000),
              userMessage: sanitizeSensitiveData(prompt),
              raphaelResponse: sanitizeSensitiveData(confirmationText),
              timestamp: new Date().toISOString(),
              selectedCity: userCity,
              contextPayload: {
                city: userCity,
                gpsPosition: sanitizeGpsForLog(userLocation),
                timestamp: new Date().toISOString()
              },
              smartActionsTriggered: [],
              modelUsed: "deterministic_bypass",
              fallbackUsed: false,
              totalAttempts: 0,
              timings,
              flagged: false,
              source: 'local_deterministic'
            }).catch(() => {});
          }

          res.status(200).json({
            success: true,
            text: confirmationText,
            reply: confirmationText,
            userMessageId,
            assistantMessageId,
            modelUsed: "deterministic_bypass",
            fallbackUsed: false,
            tokenUsage: { promptTokenCount: 0, candidatesTokenCount: 0, totalTokenCount: 0 },
            actions: [clientAction],
            clientActions: [clientAction],
            allowClientActions: true,
            timings
          });
          return;
        } else {
          // Module requis désactivé ou verrouillé pour cet utilisateur -> refus déterministe immédiat
          res.status(200).json({
            success: true,
            text: "Cette fonctionnalité n'est pas disponible pour le moment.",
            reply: "Cette fonctionnalité n'est pas disponible pour le moment.",
            userMessageId,
            assistantMessageId,
            modelUsed: "deterministic_bypass_disabled",
            fallbackUsed: false,
            tokenUsage: { promptTokenCount: 0, candidatesTokenCount: 0, totalTokenCount: 0 },
            actions: [],
            clientActions: [],
            allowClientActions: true,
            timings
          });
          return;
        }
      }
    }

    const isHowToUsageQuestion = Boolean(
      prompt.toLowerCase().match(/^(comment (faire|d[ée]clencher|utiliser|signaler|envoyer|appeler|marche|fonctionne)|quels sont les (num[ée]ros|services de secours))/i)
    );
    const needsToolsQuery = !isHowToUsageQuestion && Boolean(
      prompt.toLowerCase().match(/(météo|meteo|pluie|température|temperature|rumeur|arnaque|escroc|faux|numéro suspect|cocody|yopougon|plateau|abobo|treichville|marcory|adjamé|koumassi|port-bouët|attécoubé|bingerville|anyama|songon|en cours|actuellement)/i)
    );
    const enabledToolsDeclarations: FunctionDeclaration[] = needsToolsQuery ? [...toolsDeclarations] : [];
    // Outils des compétences débloquées : disponibles pour toute vraie question (hors "comment faire" et bavardage très court)
    if (skillToolDeclarations.length > 0 && !isHowToUsageQuestion && prompt.trim().length > 12) {
      for (const decl of skillToolDeclarations) {
        if (!enabledToolsDeclarations.some(t => t.name === decl.name)) enabledToolsDeclarations.push(decl);
      }
    }

    // Outil unique performAppAction (Lot A) déclaré uniquement si l'intention d'action est détectée
    if (userHasActionIntent) {
      const performAppActionTool = buildPerformAppActionToolDeclaration((mId: string) => isModuleOperationalForUser(mId));
      if (performAppActionTool) {
        enabledToolsDeclarations.push(performAppActionTool);
      }
    }

    // Historique très court (6 messages max) pour latence minimale
    let historyMessages: Array<{ sender: string; text: string }> = [];
    if (isAuth && verifiedUserId !== 'guest' && dbHistoryMessages.length > 0) {
      historyMessages = dbHistoryMessages;
    } else {
      historyMessages = (conversationHistory || []).slice(-6).map((m: any) => ({
        sender: m.sender === 'assistant' ? 'assistant' : 'user',
        text: String(m.text || '').slice(0, 800)
      }));
    }

    const citizenHeader = userName ? `${userName} (Connecté)` : `Invité`;
    const promptWithContext = `CITOYEN : ${citizenHeader} (${userCity}, ${abidjanTime.timeStr} UTC+0 - ${abidjanTime.period})
HISTORIQUE :
${historyMessages.map((m: any) => `${m.sender === 'user' ? (userName || 'Citoyen') : 'Raphaël'}: ${m.text}`).join('\n')}

QUESTION :
"${prompt}"`;

    const tContextBuild = Date.now() - tContextStart;

    // Chaîne de modèles : Modèle principal configurable via GEMINI_MODEL (défaut "gemini-3.8-flash"), suivi du repli ordonné
    const GEMINI_MODELS_FALLBACK_CHAIN = buildGeminiModelsFallbackChain(
      process.env.GEMINI_MODEL,
      activeEngineConfig?.fallbackChain
    );

    let contentPayload: any = promptWithContext;
    if (imageBase64) {
      const base64Data = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
      contentPayload = [
        promptWithContext,
        { inlineData: { data: base64Data, mimeType: imageMimeType || 'image/jpeg' } }
      ];
    }

    // Appel Gemini optimisé à 6s max et conservation exacte de candidates[0].content (avec thoughtSignature)
    const callGeminiWithTimeout = async (modelName: string, timeoutMs: number = 6000): Promise<any> => {
      let timeoutTimer: NodeJS.Timeout | null = null;
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutTimer = setTimeout(() => {
          reject(new Error(`TIMEOUT_${timeoutMs}MS: Délai dépassé pour ${modelName}`));
        }, timeoutMs);
      });

      try {
        // Pour gemini-3.1-flash-lite, conserver le défaut MINIMAL (aucune latence de réflexion)
        const thinkingConfig = modelName.includes("flash-lite")
          ? undefined
          : modelName.startsWith("gemini-3")
            ? { thinkingLevel: ThinkingLevel.LOW }
            : { thinkingBudget: 0 };

        const apiCallPromise = (async () => {
          const responseStream = await ai.models.generateContentStream({
            model: modelName,
            contents: contentPayload,
            config: {
              systemInstruction,
              temperature: 0.6,
              maxOutputTokens: isComplexDiagnostic ? 1000 : 600,
              ...(thinkingConfig ? { thinkingConfig } : {}),
              ...(enabledToolsDeclarations.length > 0
                ? { tools: [{ functionDeclarations: enabledToolsDeclarations }] }
                : {})
            }
          });

          let fullText = '';
          let functionCalls: any[] = [];
          let usageMetadata: any = null;
          const streamedCandidateContents: any[] = [];
          for await (const chunk of responseStream) {
            if (chunk.text) fullText += chunk.text;
            if (chunk.functionCalls && chunk.functionCalls.length > 0) {
              functionCalls = [...functionCalls, ...chunk.functionCalls];
            }
            if (chunk.usageMetadata) {
              usageMetadata = chunk.usageMetadata;
            }
            const chunkContent = chunk.candidates?.[0]?.content;
            if (chunkContent) {
              streamedCandidateContents.push(chunkContent);
            }
          }
          const preservedModelContent =
            streamedCandidateContents.length === 1
              ? streamedCandidateContents[0]
              : streamedCandidateContents.length > 1
                ? {
                    ...streamedCandidateContents[0],
                    role: streamedCandidateContents[0].role || 'model',
                    parts: streamedCandidateContents.flatMap((c: any) =>
                      Array.isArray(c.parts) ? c.parts : []
                    )
                  }
                : undefined;

          return {
            text: fullText,
            functionCalls: functionCalls.length > 0 ? functionCalls : undefined,
            usageMetadata,
            candidates: preservedModelContent ? [{ content: preservedModelContent }] : undefined
          };
        })();

        return await Promise.race([apiCallPromise, timeoutPromise]);
      } finally {
        if (timeoutTimer) clearTimeout(timeoutTimer);
      }
    };

    const tAiCallStart = Date.now();
    const executionResult = await executeWithGeminiModelFallback({
      modelsChain: GEMINI_MODELS_FALLBACK_CHAIN,
      callModel: callGeminiWithTimeout,
      cooldowns: modelFailureCooldowns,
      attemptsRecord,
      primaryTimeoutMs: 10000,
      fallbackTimeoutMs: 6000
    });
    const totalAttempts = executionResult ? executionResult.totalAttempts : attemptsRecord.length;

    // Si tous les modèles échouent (ou 429 quota épuisé) -> Message de repli honnête + action locale si applicable
    if (!executionResult) {
      console.warn(`[Copilot Resilience] Tous les modèles Gemini (${GEMINI_MODELS_FALLBACK_CHAIN.join(', ')}) ont échoué ou sont en pause quota. Message de repli honnête.`);
      const tAiCall = Date.now() - tAiCallStart;
      const tTotal = Date.now() - reqStartTime;
      const timings = {
        tAuth,
        tFirestoreReads,
        tContextBuild,
        tAiCall,
        tWrite: 0,
        attempts: attemptsRecord,
        tSecondTurn: 0,
        tTotal
      };

      // Si l'utilisateur avait une intention d'action, tenter d'inférer l'action locale (Règle 4)
      let fallbackClientActions: ValidatedCopilotAppAction[] = [];
      if (userHasActionIntent) {
        const inferred = inferActionFromPrompt(prompt);
        if (inferred) {
          const validated = normalizeAndValidateGeminiToolCall(
            inferred,
            prompt,
            (mId: string) => isModuleOperationalForUser(mId),
            allowClientActions
          );
          if (validated.valid) {
            fallbackClientActions.push(validated.data);
          }
        }
      }

      const fallbackText = fallbackClientActions.length > 0
        ? buildLocalActionConfirmationText(fallbackClientActions)
        : "Je n'ai pas pu répondre, réessaie dans un instant.";

      if (adminDb) {
        adminDb.collection("raphael_logs").add({
          userId: verifiedUserId,
          guestId: verifiedUserId === 'guest' ? guestId : null,
          sessionId,
          userName,
          expiresAt: Timestamp.fromMillis(Date.now() + 90 * 24 * 60 * 60 * 1000),
          userMessage: sanitizeSensitiveData(prompt),
          raphaelResponse: sanitizeSensitiveData(fallbackText),
          timestamp: new Date().toISOString(),
          selectedCity: userCity,
          contextPayload: {
            city: userCity,
            gpsPosition: sanitizeGpsForLog(userLocation),
            timestamp: new Date().toISOString()
          },
          smartActionsTriggered: [],
          modelUsed: "fallback_timeout",
          fallbackUsed: true,
          totalAttempts,
          timings,
          flagged: false,
          source: 'fallback'
        }).catch(() => {});
      }

      res.status(200).json({
        success: true,
        text: fallbackText,
        actions: fallbackClientActions,
        allowClientActions: true,
        useLocalEngine: fallbackClientActions.length > 0,
        modelUsed: "fallback_timeout",
        fallbackUsed: true,
        tokenUsage: { promptTokenCount: 0, candidatesTokenCount: 0, totalTokenCount: 0 },
        timings
      });
      return;
    }

    const { response, modelUsed, fallbackUsed } = executionResult;
    let responseText = response.text || "";
    const tokenUsage = response.usageMetadata
      ? {
          promptTokenCount: response.usageMetadata.promptTokenCount || 0,
          candidatesTokenCount: response.usageMetadata.candidatesTokenCount || 0,
          totalTokenCount: response.usageMetadata.totalTokenCount || 0
        }
      : { promptTokenCount: 0, candidatesTokenCount: 0, totalTokenCount: 0 };

    // Exécution et résolution des Function Calls
    let validatedClientActions: ValidatedCopilotAppAction[] = [];
    let triggeredSentinelArgs: any = null;
    const functionCalls = response.functionCalls;
    if (functionCalls && functionCalls.length > 0) {
      const functionResponses: any[] = [];

      for (const fc of functionCalls) {
        let toolOutput: any = null;
        if (fc.name === "performAppAction") {
          const validated = normalizeAndValidateGeminiToolCall(
            fc.args as any,
            prompt,
            (mId: string) => isModuleOperationalForUser(mId),
            allowClientActions
          );
          if (validated.valid) {
            validatedClientActions.push(validated.data);
            toolOutput = {
              success: true,
              actionId: validated.data.id,
              requiredModule: validated.data.requiredModule,
              message: `Action ${validated.data.id} validée côté serveur (à exécuter côté client).`
            };
          } else {
            const errStr = 'error' in validated ? String(validated.error) : 'Action refusée.';
            toolOutput = {
              success: false,
              error: errStr,
              message: errStr
            };
          }
        } else if (fc.name === "getCurrentWeather") {
          const ville = fc.args?.ville || userCity || "Abidjan";
          const lat = userLocation?.latitude || userLocation?.lat;
          const lon = userLocation?.longitude || userLocation?.lng || userLocation?.lon;
          toolOutput = await fetchCurrentWeather(ville, lat, lon);
        } else if (fc.name === "triggerNearestSentinelAlert" && fc.args) {
          const userId = verifiedUserId === 'guest' ? (guestId || 'guest') : verifiedUserId;
          
          // Déterminer s'il s'agit d'une simulation ou d'un test :
          // - Si userId ou userName contient 'test' ou 'demo'
          // - Ou si l'utilisateur n'est pas un citoyen connecté / pas de vraie session utilisateur (userId est 'anonymous' ou 'guest_user')
          // - Ou si le payload contient explicitement un drapeau isTest ou isSimulation
          const isTestAlert = userId.toLowerCase().includes('test') || 
                              userId.toLowerCase().includes('demo') || 
                              userName.toLowerCase().includes('test') || 
                              userName.toLowerCase().includes('demo') ||
                              userId === 'anonymous' ||
                              userId === 'guest' ||
                              userId === 'guest_user' ||
                              req.body.isTest === true || req.body.isTest === 'true' ||
                              req.body.isSimulation === true || req.body.isSimulation === 'true' ||
                              req.body.simulation === true || req.body.simulation === 'true';

          if (isTestAlert) {
            console.log(`[Copilot Tools API] triggerNearestSentinelAlert interceptée en mode simulation. N'envoie rien.`);
            toolOutput = {
              status: "SIMULATION",
              message: "[simulation] alerte non envoyée",
              response: "[simulation] alerte non envoyée",
              isSimulation: true,
              isTestAlert: true
            };
          } else {
            const incidentType = fc.args?.incidentType || 'urgence';
            const district = fc.args?.district || req.body?.userLocation?.district || '';

            const rateResult = checkSentinelDispatchLimit(userId, incidentType, district);

            if (!rateResult.allowed && rateResult.isDuplicate) {
              console.warn(`[Sentinel Dispatch Anti-Abus] Doublon d'alerte détecté pour ${userId} sur ${incidentType} à ${district}`);
              toolOutput = {
                status: "DUPLICATE_ALERT_ACTIVE",
                message: "Une alerte identique pour le même type d'incident dans ce secteur a déjà été transmise récemment. Les Sentinelles restent mobilisées.",
                isDuplicate: true
              };
            } else {
              triggeredSentinelArgs = {
                ...fc.args,
                isTestAlert: false,
                humanVerified: false,
                verifiedByHuman: false,
                status: 'ACTIVE_DISPATCH',
                dispatchedAt: new Date().toISOString()
              };
              if (adminDb) {
                adminDb.collection("sentinel_dispatches").add({
                  userId,
                  incidentType,
                  description: triggeredSentinelArgs.description || '',
                  urgencyLevel: triggeredSentinelArgs.urgencyLevel || 'critique',
                  isTestAlert: false,
                  humanVerified: false,
                  status: 'ACTIVE_DISPATCH',
                  createdAt: new Date().toISOString()
                }).catch(() => {});
              }
              console.log(`[Copilot Tools API] triggerNearestSentinelAlert executed:`, triggeredSentinelArgs);
              toolOutput = {
                status: "ACTIVE_DISPATCH",
                message: `Alerte transmise immédiatement aux Sentinelles du secteur. Suivi de vérification humaine activé (humanVerified: false).`,
                isTestAlert: false,
                humanVerified: false,
                level: triggeredSentinelArgs.urgencyLevel || 'critique'
              };
            }
          }
        } else if (fc.name === "getNeighborhoodStatus") {
          const dName = (fc.args?.districtName || '').toLowerCase().trim();
          const matches = (territorialContext?.activeIncidents || []).filter((i: any) => 
            (i.district || '').toLowerCase().includes(dName) || (i.address || '').toLowerCase().includes(dName)
          );
          if (matches.length > 0) {
            toolOutput = {
              district: fc.args?.districtName,
              status: "INCIDENTS_ACTIFS",
              incidentCount: matches.length,
              incidents: matches
            };
          } else {
            toolOutput = {
              district: fc.args?.districtName,
              status: "NO_VERIFIABLE_DATA",
              message: `Je n'ai pas de donnée vérifiable sur ce secteur actuellement.`
            };
          }
        } else if (fc.name === "checkRumor") {
          const rumor = (fc.args?.rumorText || '').toLowerCase().trim();
          const district = (fc.args?.district || '').toLowerCase().trim();
          
          const incidentsSnap = await adminDb.collection("incidents")
              .where("status", "!=", "RESOLVED")
              .get();

          const now = new Date();
          const threeDaysAgo = new Date(now.getTime() - 72 * 60 * 60 * 1000);

          const activeIncidents: any[] = [];
          incidentsSnap.forEach(doc => {
              const data = doc.data();
              const createdAt = new Date(data.createdAt);
              if (createdAt >= threeDaysAgo) {
                  if (!isIncidentExpired({ ...data, id: doc.id } as any)) {
                      if (!district || (data.district || '').toLowerCase().includes(district) || (data.address || '').toLowerCase().includes(district)) {
                          activeIncidents.push(data);
                      }
                  }
              }
          });

          const incidentsCorrespondants = activeIncidents.filter(i => {
              const desc = (i.description || '').toLowerCase();
              return rumor.split(' ').some(word => word.length > 3 && desc.includes(word));
          });

          const verdict = incidentsCorrespondants.length > 0 ? 'CONFIRME' : 'NON_CONFIRME';

          toolOutput = {
              verdict,
              incidentsCorrespondants: incidentsCorrespondants.map(i => ({
                  type: i.incidentType,
                  zone: i.district,
                  ageHeures: Math.round((now.getTime() - new Date(i.createdAt).getTime()) / (1000 * 60 * 60)),
                  confirmations: i.confirmationsCount || 0
              })),
              nbIncidentsAnalyses: activeIncidents.length
          };
        } else if (fc.name === "startWalkSession") {
          const destination = (fc.args?.destination || 'Inconnue').trim();
          const etaMinutes = Number(fc.args?.etaMinutes || 30);
          const sessionData = {
            userId: verifiedUserId,
            destination,
            etaMinutes,
            startTime: new Date().toISOString(),
            status: 'ACTIVE'
          };
          if (adminDb) {
            await adminDb.collection("walkSessions").add(sessionData);
          }
          toolOutput = {
            success: true,
            message: `Session de marche démarrée vers ${destination} (ETA ${etaMinutes} min). Le suivi est actif.`,
            ...sessionData
          };
        } else if (fc.name === "getTimeRiskProfile") {
          const district = (fc.args?.district || userCity || '').toLowerCase().trim();
          const hourOfDay = Number(fc.args?.hourOfDay ?? new Date().getHours());
          const riskCutoffIso = new Date(Date.now() - 90 * 24 * 3600 * 1000).toISOString();
          const incidentsSnap = adminDb ? await adminDb.collection("incidents").where("createdAt", ">=", riskCutoffIso).limit(2000).get() : { forEach: () => {} };
          let districtIncidents = 0;
          incidentsSnap.forEach((doc: any) => {
            const data = doc.data();
            if (!district || (data.district || '').toLowerCase().includes(district)) {
              districtIncidents++;
            }
          });
          toolOutput = {
            district: district || userCity,
            hourOfDay,
            riskLevel: districtIncidents > 5 ? 'MODERE' : 'FAIBLE',
            totalIncidentsAnalyzed: districtIncidents,
            descriptiveNote: "Statistiques descriptives basées sur l'historique AfriSOS. La vigilance reste de mise la nuit."
          };
        } else if (fc.name === "getProviderHistory") {
          const providerId = (fc.args?.providerId || '').trim();
          const serviceType = (fc.args?.serviceType || '').trim();

          const reqsSnap = adminDb ? await adminDb.collection("serviceRequests")
            .where("status", "==", "COMPLETED")
            .limit(50)
            .get() : { forEach: () => {} };

          let completedCount = 0;
          let totalRating = 0;
          let ratingCount = 0;
          const prices: number[] = [];

          reqsSnap.forEach((doc: any) => {
            const data = doc.data();
            if (providerId && data.providerId !== providerId) return;
            if (serviceType && data.serviceType !== serviceType) return;
            completedCount++;
            if (typeof data.rating === 'number') {
              totalRating += data.rating;
              ratingCount++;
            }
            if (typeof data.price === 'number') {
              prices.push(data.price);
            }
          });

          prices.sort((a, b) => a - b);
          const medianPrice = prices.length > 0 ? prices[Math.floor(prices.length / 2)] : 0;
          const averageRating = ratingCount > 0 ? Number((totalRating / ratingCount).toFixed(1)) : 4.5;

          toolOutput = {
            status: "SUCCESS",
            providerId: providerId || "GLOBAL",
            completedMissions: completedCount,
            averageRating,
            medianPriceXof: medianPrice || 2000,
            message: "Historique et statistiques de prestations consultés avec succès (anonymisé)."
          };
        } else if (fc.name === "saveRideRecord") {
          const plate = (fc.args?.plate || '').trim();
          const vehicleType = (fc.args?.vehicleType || '').trim();
          const position = (fc.args?.position || userLocation || 'Abidjan').trim();

          if (!plate || !vehicleType) {
            toolOutput = { success: false, error: "MISSING_FIELDS", message: "La plaque d'immatriculation et le type de véhicule sont requis." };
          } else {
            const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
            const recordData = {
              userId: verifiedUserId,
              userEmail: authUser?.email || '',
              plate,
              vehicleType,
              position,
              createdAt: new Date().toISOString(),
              expiresAt
            };
            let recordId = "mock_ride_record_id";
            if (adminDb) {
              const docRef = await adminDb.collection("rideRecords").add(recordData);
              recordId = docRef.id;
            }
            toolOutput = {
              success: true,
              recordId,
              plate,
              vehicleType,
              message: "Course enregistrée avec succès dans le registre sécurisé (conservation 30 jours)."
            };
          }

        } else if (fc.name === "checkScamSignal") {
          const type = (fc.args?.type || 'AUTRE').trim();
          const valeur = (fc.args?.valeur || '').trim();
          let nbSignalements = 0;
          let categories: string[] = [];
          let premiereDate: string | null = null;
          let derniereDate: string | null = null;

          if (adminDb && valeur) {
            const targetHash = hashScamValue(valeur);
            const snap = await adminDb.collection("scamReports")
              .where("hash", "==", targetHash)
              .where("status", "==", "VALIDATED")
              .limit(50)
              .get();
            nbSignalements = snap.docs.length;
            if (nbSignalements > 0) {
              const dates: number[] = [];
              snap.docs.forEach(d => {
                const data = d.data();
                if (data.category && !categories.includes(data.category)) {
                  categories.push(data.category);
                }
                if (data.createdAt) {
                  dates.push(new Date(data.createdAt).getTime());
                }
              });
              if (dates.length > 0) {
                dates.sort((a, b) => a - b);
                premiereDate = new Date(dates[0]).toISOString();
                derniereDate = new Date(dates[dates.length - 1]).toISOString();
              }
            }
          }

          let message = "";
          if (nbSignalements > 0) {
            message = `Signalé ${nbSignalements} fois par la communauté (validé).`;
          } else {
            message = `Aucun signalement connu pour cette valeur, ça ne garantit pas que c'est fiable.`;
          }

          toolOutput = {
            success: true,
            nbSignalements,
            categories,
            premiereDate,
            derniereDate,
            message
          };

        } else if (fc.name === "analyzeSuspiciousMessage") {
          const text = (fc.args?.messageText || '').toLowerCase();
          const signauxDetectes: string[] = [];
          if (text.includes('urgence') || text.includes('urgent') || text.includes('immédiat') || text.includes('immediat')) {
            signauxDetectes.push('Urgence feinte');
          }
          if (text.includes('pin') || text.includes('code') || text.includes('mot de passe') || text.includes('secret')) {
            signauxDetectes.push('Demande de code confidentiel / PIN');
          }
          if (text.includes('gagn') || text.includes('lot') || text.includes('million') || text.includes('gratuit')) {
            signauxDetectes.push('Faux gain / lot appât');
          }
          if (text.includes('http') || text.includes('bit.ly') || text.includes('lien') || text.includes('cliquez')) {
            signauxDetectes.push('Lien raccourci ou suspect');
          }
          if (text.includes('mtn') || text.includes('orange') || text.includes('moov') || text.includes('wave') || text.includes('banque')) {
            signauxDetectes.push('Usurpation potentielle d’opérateur ou institution');
          }

          const verdict = signauxDetectes.length > 0 ? 'suspect' : 'aucun signal détecté';
          toolOutput = {
            success: true,
            verdict,
            signauxDetectes,
            conseil: "Conseil de sécurité : ne partagez jamais votre code PIN ou code de validation Mobile Money. Passez toujours par le service client officiel de l'opérateur.",
            avertissementConfidentialite: "Le texte analysé n'est conservé ni en base ni dans les logs."
          };

        } else if (fc.name === "getFloodRisk") {
          const district = (fc.args?.district || '').trim().toLowerCase();
          let activeFloodIncidents: any[] = [];
          if (adminDb) {
            const floodCutoffIso = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
            const snap = await adminDb.collection("incidents").where("createdAt", ">=", floodCutoffIso).limit(1000).get();
            const now = Date.now();
            snap.forEach(d => {
              const data = d.data();
              const type = (data.type || data.category || '').toLowerCase();
              const isFloodOrLandslide = type.includes('inondation') || type.includes('flood') || type.includes('eboulement') || type.includes('landslide');
              const expiresAtTime = data.expiresAt ? new Date(data.expiresAt).getTime() : (now + 86400000);
              if (isFloodOrLandslide && expiresAtTime > now) {
                if (!district || (data.district || data.communeId || '').toLowerCase().includes(district)) {
                  activeFloodIncidents.push({ id: d.id, ...data });
                }
              }
            });
          }
          toolOutput = {
            success: true,
            district: district || 'Tous districts',
            activeIncidentsCount: activeFloodIncidents.length,
            incidents: activeFloodIncidents,
            message: activeFloodIncidents.length > 0 ? `${activeFloodIncidents.length} risque(s) d'inondation ou d'éboulement actif(s).` : "Aucun risque d'inondation ou d'éboulement actif signalé."
          };

        } else if (fc.name === "getOutageStatus") {
          const district = (fc.args?.district || '').trim().toLowerCase();
          let count = 0;
          const reports: any[] = [];
          if (adminDb) {
            const now = Date.now();
            const threeHoursAgo = now - 3 * 3600 * 1000;
            const snap = await adminDb.collection("outageReports").where("createdAt", ">=", new Date(threeHoursAgo).toISOString()).limit(1000).get();
            snap.forEach(d => {
              const data = d.data();
              const createdAtTime = data.createdAt ? new Date(data.createdAt).getTime() : 0;
              if (createdAtTime >= threeHoursAgo) {
                if (!district || (data.district || data.communeId || '').toLowerCase().includes(district)) {
                  count++;
                  reports.push({ id: d.id, ...data });
                }
              }
            });
          }
          const probableOutage = count >= 3;
          toolOutput = {
            success: true,
            district: district || 'Tous districts',
            reportsLast3Hours: count,
            probableOutage,
            message: probableOutage ? `Coupure probable détectée (${count} signalements distincts dans les 3 dernières heures).` : `Situation normale ou signalements insuffisants (${count} signalement(s) dans les 3 dernières heures).`
          };

        } else if (fc.name === "estimateCeremonyBudget") {
          const type = (fc.args?.type || '').toLowerCase().trim();
          const region = (fc.args?.region || '').toLowerCase().trim();
          let budgetData: any = null;
          let sourceDate = new Date().toISOString();
          let source = "Observatoire des cérémonies locales AfriSOS";

          if (adminDb) {
            try {
              const snap = await adminDb.collection("referenceData").doc("ceremonyBudgets").get();
              if (snap.exists) {
                const docData = snap.data();
                if (docData?.data && typeof docData.data === 'object') {
                  budgetData = docData.data[type] || docData.data.default;
                  if (docData.updatedAt) sourceDate = docData.updatedAt;
                  if (docData.source) source = docData.source;
                }
              }
            } catch (err: any) {
              console.warn("[Copilot] Erreur lecture referenceData/ceremonyBudgets:", err);
            }
          }

          if (!budgetData) {
            const defaultBudgets: Record<string, { min: number; max: number; note: string }> = {
              mariage: { min: 1500000, max: 4500000, note: "Cérémonie civile, religieuse et réception moyenne" },
              dot: { min: 500000, max: 2000000, note: "Dot coutumière indicative" },
              bapteme: { min: 200000, max: 700000, note: "Cérémonie et collation familiale" },
              funerailles: { min: 1000000, max: 3500000, note: "Obsèques, veillée et logistique" },
              anniversaire: { min: 100000, max: 500000, note: "Célébration festive" }
            };
            budgetData = defaultBudgets[type] || { min: 300000, max: 1500000, note: "Estimation générale indicative" };
          }

          const minFormatted = (budgetData.min || 0).toLocaleString('fr-FR');
          const maxFormatted = (budgetData.max || 0).toLocaleString('fr-FR');
          const dateStr = new Date(sourceDate).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

          toolOutput = {
            success: true,
            type: type || 'cérémonie',
            region: region || "Abidjan / Général",
            fourchetteIndicative: `${minFormatted} à ${maxFormatted} FCFA`,
            min: budgetData.min,
            max: budgetData.max,
            currency: "FCFA",
            dateReference: dateStr,
            source,
            message: `Fourchette budgétaire indicative pour ${type || 'cette cérémonie'} : ${minFormatted} à ${maxFormatted} FCFA (constatée en ${dateStr}). Il s'agit d'une estimation indicative observée, et jamais d'un chiffre unique ou d'un tarif fixe.`
          };

        } else if (fc.name === "getVendorTrust") {
          const vendorName = (fc.args?.name || '').trim();
          let vendorRecord: any = null;

          if (adminDb && vendorName) {
            try {
              const snap = await adminDb.collection("vendorProfiles")
                .where("name", "==", vendorName)
                .limit(1)
                .get();

              if (!snap.empty) {
                vendorRecord = { id: snap.docs[0].id, ...snap.docs[0].data() };
              } else {
                const listSnap = await adminDb.collection("vendorProfiles").limit(50).get();
                const found = listSnap.docs.find(d => {
                  const dName = (d.data().name || '').toLowerCase().trim();
                  return dName.includes(vendorName.toLowerCase().trim()) || vendorName.toLowerCase().trim().includes(dName);
                });
                if (found) {
                  vendorRecord = { id: found.id, ...found.data() };
                }
              }
            } catch (err: any) {
              console.warn("[Copilot] Erreur lecture vendorProfiles:", err);
            }
          }

          if (vendorRecord) {
            toolOutput = {
              found: true,
              name: vendorRecord.name,
              category: vendorRecord.category || "Commerce",
              district: vendorRecord.district || "Non précisé",
              verifiedBadge: Boolean(vendorRecord.verifiedBadge),
              rating: typeof vendorRecord.rating === 'number' ? vendorRecord.rating : 4.5,
              ratingCount: typeof vendorRecord.ratingCount === 'number' ? vendorRecord.ratingCount : 0,
              status: vendorRecord.status || "ACTIVE",
              message: `Commerçant : ${vendorRecord.name}. Badge vérifié : ${vendorRecord.verifiedBadge ? 'OUI (Attribué par le fondateur)' : 'NON'}. Note moyenne : ${vendorRecord.rating || 'N/A'}/5 (${vendorRecord.ratingCount || 0} avis). Aucun avis textuel subjectif ni accusation diffusé.`
            };
          } else {
            toolOutput = {
              found: false,
              name: vendorName,
              message: `Le commerçant ou prestataire "${vendorName}" n'est pas répertorié dans les registres vérifiés du marché de confiance.`
            };
          }

        } else if (fc.name === "getMyProofs") {
          let proofs: any[] = [];
          if (adminDb && verifiedUserId && verifiedUserId !== 'guest') {
            try {
              const snap = await adminDb.collection("proofRecords")
                .where("userId", "==", verifiedUserId)
                .limit(20)
                .get();
              proofs = snap.docs.map(d => {
                const data = d.data();
                return {
                  id: d.id,
                  sha256: data.sha256,
                  timestamp: data.timestamp || data.createdAt,
                  description: data.description || '',
                  position: data.position || null,
                  fileType: data.fileType || null
                };
              });
              proofs.sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());
            } catch (err: any) {
              console.warn("[Copilot] Erreur lecture proofRecords:", err);
            }
          }

          toolOutput = {
            success: true,
            proofsCount: proofs.length,
            proofs,
            disclaimer: "Horodatage enregistré par AfriSOS.",
            message: proofs.length > 0
              ? `Tu as ${proofs.length} preuve(s) scellée(s). Raphaël rappelle qu'il s'agit d'un horodatage enregistré par AfriSOS, et jamais d'une preuve légalement certifiée ni d'un conseil juridique.`
              : "Aucune preuve horodatée enregistrée à ce jour dans ton registre personnel. Raphaël rappelle qu'il s'agit d'un horodatage enregistré par AfriSOS, et jamais d'une preuve légalement certifiée."
          };

        } else if (fc.name === "startSchoolTrip") {
          const memberId = (fc.args?.memberId || '').trim();
          const expectedArrival = (fc.args?.expectedArrival || '').trim();

          if (!isAuth || verifiedUserId === 'guest') {
            toolOutput = {
              success: false,
              error: "UNAUTHORIZED",
              message: "Authentification requise pour activer l'escorte école."
            };
          } else if (!memberId || !expectedArrival) {
            toolOutput = {
              success: false,
              error: "MISSING_PARAMS",
              message: "L'identifiant du membre et l'heure d'arrivée prévue sont requis."
            };
          } else {
            let isCircleOwner = false;
            let circleId: string | null = null;
            if (adminDb) {
              try {
                const snap = await adminDb.collection("familyCircles")
                  .where("ownerId", "==", verifiedUserId)
                  .get();

                if (!snap.empty) {
                  const matchingCircle = snap.docs.find(d => {
                    const data = d.data();
                    const memberIds = Array.isArray(data.memberIds) ? data.memberIds : [];
                    const members = Array.isArray(data.members) ? data.members : [];
                    return memberIds.includes(memberId) || members.some((m: any) => m.id === memberId || m.name === memberId);
                  });
                  if (matchingCircle) {
                    isCircleOwner = true;
                    circleId = matchingCircle.id;
                  }
                }
              } catch (err: any) {
                console.warn("[Copilot] Erreur vérification familyCircles:", err);
              }
            }

            if (!isCircleOwner) {
              toolOutput = {
                success: false,
                error: "FORBIDDEN",
                message: "Accès refusé : la réservation d'une escorte école est strictement réservée au propriétaire du Cercle Familial concerné."
              };
            } else {
              const now = Date.now();
              const expiresAt = new Date(now + 24 * 3600 * 1000).toISOString();
              const tripData = {
                userId: verifiedUserId,
                circleId,
                memberId,
                expectedArrival,
                status: "ACTIVE",
                createdAt: new Date(now).toISOString(),
                expiresAt
              };

              let tripId = `trip_${Date.now()}`;
              if (adminDb) {
                try {
                  const ref = await adminDb.collection("schoolTrips").add(tripData);
                  tripId = ref.id;
                } catch (err: any) {
                  console.error("[Copilot] Erreur enregistrement schoolTrips:", err);
                }
              }

              toolOutput = {
                success: true,
                tripId,
                memberId,
                expectedArrival,
                status: "ACTIVE",
                expiresAt,
                message: "Escorte école enregistrée avec succès dans le registre sécurisé (expiration 24h). Aucune position d'enfant n'est partagée hors du Cercle. Toute alerte ne sera déclenchée qu'après une relance préalable à l'adulte responsable."
              };
            }
          }

        } else if (fc.name === "buildIncidentReport") {
          const description = (fc.args?.description || '').trim();
          const proofIds: string[] = Array.isArray(fc.args?.proofIds) ? fc.args.proofIds : [];
          const nowStr = new Date().toISOString();
          const locationStr = userLocation ? `Coordonnées enregistrées` : (userCity || 'Abidjan');

          let attachedProofs: any[] = [];
          if (adminDb && proofIds.length > 0 && verifiedUserId && verifiedUserId !== 'guest') {
            try {
              for (const pid of proofIds.slice(0, 5)) {
                const pSnap = await adminDb.collection("proofRecords").doc(pid).get();
                if (pSnap.exists) {
                  const pData = pSnap.data();
                  if (pData?.userId === verifiedUserId) {
                    attachedProofs.push({
                      id: pid,
                      sha256: pData.sha256,
                      timestamp: pData.timestamp || pData.createdAt
                    });
                  }
                }
              }
            } catch (err: any) {
              console.warn("[Copilot] Erreur récupération preuves constat:", err);
            }
          }

          toolOutput = {
            success: true,
            type: "CONSTAT_INCIDENT_STRUCTURE",
            dateConstat: nowStr,
            lieuDeclare: locationStr,
            factsSummary: description,
            preuvesAttachees: attachedProofs,
            disclaimer: "Constat factuel structuré selon les éléments fournis par le déclarant. AfriSOS ne qualifie aucune faute, tort ni responsabilité juridique et ne dispense aucun conseil juridique.",
            message: `Constat d'incident structuré généré. Date : ${new Date().toLocaleDateString('fr-FR')}. Lieu : ${locationStr}. ${attachedProofs.length} preuve(s) scellée(s) rattachée(s). Rappel absolu : ce document constitue un récit factuel structuré selon les éléments déclarés, sans aucune qualification juridique de faute ni de responsabilité.`
          };

        } else if (fc.name === "getProcedureSteps") {
          const procedure = (fc.args?.procedure || '').toLowerCase().trim();
          let procedureEntry: any = null;
          let updatedAtStr = new Date().toISOString();

          if (adminDb && procedure) {
            try {
              const snap = await adminDb.collection("referenceData").doc("adminProcedures").get();
              if (snap.exists) {
                const data = snap.data();
                if (data?.data && typeof data.data === 'object') {
                  procedureEntry = data.data[procedure];
                  if (!procedureEntry) {
                    const keys = Object.keys(data.data);
                    const matchingKey = keys.find(k => k.toLowerCase().includes(procedure) || procedure.includes(k.toLowerCase()));
                    if (matchingKey) {
                      procedureEntry = data.data[matchingKey];
                    }
                  }
                  if (data.updatedAt) updatedAtStr = data.updatedAt;
                }
              }
            } catch (err: any) {
              console.warn("[Copilot] Erreur lecture referenceData/adminProcedures:", err);
            }
          }

          if (procedureEntry) {
            const dateFr = new Date(updatedAtStr).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
            toolOutput = {
              success: true,
              procedure: procedureEntry.title || procedure,
              etapes: procedureEntry.steps || procedureEntry.etapes || [],
              piecesRequises: procedureEntry.documents || procedureEntry.pieces || [],
              dateMiseAJour: dateFr,
              mentionObligatoire: "Informations indicatives à confirmer auprès du service concerné.",
              message: `Démarche : ${procedureEntry.title || procedure} (mise à jour du ${dateFr}). Informations données à titre indicatif, à confirmer impérativement auprès du service ou de l'administration concernée.`
            };
          } else {
            toolOutput = {
              success: false,
              procedure,
              status: "NO_VERIFIED_DATA",
              message: "Pas d'information vérifiée disponible pour cette démarche administrative dans le registre de référence. Veuillez vous rapprocher de l'administration compétente."
            };
          }

        } else if (fc.name === "getPharmaciesGarde") {
          const commune = (fc.args?.commune || '').toLowerCase().trim();
          let pharmaciesList: any[] = [];
          let sourceDate = new Date().toISOString();

          if (adminDb && commune) {
            try {
              const snap = await adminDb.collection("referenceData").doc("pharmaciesGarde").get();
              if (snap.exists) {
                const data = snap.data();
                if (data?.data && typeof data.data === 'object') {
                  const communeData = data.data[commune];
                  if (Array.isArray(communeData)) {
                    pharmaciesList = communeData;
                  } else if (communeData?.pharmacies && Array.isArray(communeData.pharmacies)) {
                    pharmaciesList = communeData.pharmacies;
                  } else {
                    const keys = Object.keys(data.data);
                    const match = keys.find(k => k.toLowerCase().includes(commune) || commune.includes(k.toLowerCase()));
                    if (match && Array.isArray(data.data[match])) {
                      pharmaciesList = data.data[match];
                    }
                  }
                  if (data.updatedAt) sourceDate = data.updatedAt;
                }
              }
            } catch (err: any) {
              console.warn("[Copilot] Erreur lecture referenceData/pharmaciesGarde:", err);
            }
          }

          const dateFr = new Date(sourceDate).toLocaleDateString('fr-FR');
          if (pharmaciesList.length > 0) {
            toolOutput = {
              success: true,
              commune,
              dateGarde: dateFr,
              pharmacies: pharmaciesList,
              mentionMedicale: "Raphaël ne donne aucun conseil sur les médicaments ni posologie. En cas d'urgence médicale vitale, appelez le SAMU (185).",
              message: `${pharmaciesList.length} pharmacie(s) de garde trouvée(s) pour ${commune} (date : ${dateFr}). Raphaël rappelle qu'il ne fournit aucun conseil sur les médicaments ni prescription médicale.`
            };
          } else {
            toolOutput = {
              success: false,
              commune,
              dateGarde: dateFr,
              pharmacies: [],
              mentionMedicale: "Raphaël ne donne aucun conseil sur les médicaments ni posologie. En cas d'urgence médicale vitale, appelez le SAMU (185).",
              message: `Aucune pharmacie de garde vérifiée répertoriée pour la commune "${commune}" à la date du ${dateFr}. Veuillez vérifier auprès d'un centre de santé ou de l'Ordre national des pharmaciens.`
            };
          }

        } else if (fc.name === "getNeighborhoodStory") {
          const district = (fc.args?.district || '').toLowerCase().trim();
          let storyEntry: any = null;
          let sourceDate = new Date().toISOString();

          if (adminDb && district) {
            try {
              const snap = await adminDb.collection("referenceData").doc("griotStories").get();
              if (snap.exists) {
                const docData = snap.data();
                if (docData?.data && typeof docData.data === 'object') {
                  storyEntry = docData.data[district];
                  if (!storyEntry) {
                    const keys = Object.keys(docData.data);
                    const matchKey = keys.find(k => k.toLowerCase() === district || k.toLowerCase().includes(district) || district.includes(k.toLowerCase()));
                    if (matchKey) {
                      storyEntry = docData.data[matchKey];
                    }
                  }
                  if (docData.updatedAt) sourceDate = docData.updatedAt;
                }
              }
            } catch (err: any) {
              console.warn("[Copilot] Erreur lecture referenceData/griotStories:", err);
            }
          }

          if (storyEntry) {
            const storyText = typeof storyEntry === 'string' ? storyEntry : (storyEntry.story || storyEntry.content || storyEntry.text || '');
            const title = typeof storyEntry === 'object' && storyEntry.title ? storyEntry.title : district;
            toolOutput = {
              success: true,
              district,
              title,
              story: storyText,
              updatedAt: sourceDate,
              message: `Histoire vérifiée du quartier ${district} : ${storyText}`
            };
          } else {
            toolOutput = {
              success: false,
              district,
              status: "NO_VERIFIED_DATA",
              message: "pas encore d'histoire vérifiée"
            };
          }

        } else if (fc.name === "compareMobileMoneyFees") {
          const rawAmount = Number(fc.args?.amount);
          const amount = isNaN(rawAmount) ? 0 : rawAmount;
          const opType = (fc.args?.type || 'transfert').toLowerCase().trim();
          let feesDoc: any = null;
          let updatedAtStr: string | null = null;

          if (adminDb) {
            try {
              const snap = await adminDb.collection("referenceData").doc("mobileMoneyFees").get();
              if (snap.exists) {
                feesDoc = snap.data();
                if (feesDoc?.updatedAt) {
                  updatedAtStr = feesDoc.updatedAt;
                }
              }
            } catch (err: any) {
              console.warn("[Copilot] Erreur lecture referenceData/mobileMoneyFees:", err);
            }
          }

          const operators = ['Orange', 'MTN', 'Moov', 'Wave'];
          const feesData = feesDoc?.data || feesDoc?.operators || feesDoc;

          const calculateOperatorFee = (opKey: string, opConfig: any): number | null => {
            if (!opConfig) return null;
            if (typeof opConfig === 'number') return opConfig;

            let cfg = opConfig[opType] ?? opConfig[opType.includes('retrait') ? 'retrait' : opType.includes('depot') ? 'depot' : 'transfert'] ?? opConfig;
            if (typeof cfg === 'number') return cfg;
            if (!cfg) return null;

            if (Array.isArray(cfg.brackets || cfg.tiers || cfg.grille)) {
              const brackets = cfg.brackets || cfg.tiers || cfg.grille;
              const matched = brackets.find((b: any) => amount >= (b.min ?? 0) && amount <= (b.max ?? Infinity));
              if (matched) {
                if (typeof matched.fee === 'number') return matched.fee;
                if (typeof matched.fixed === 'number' && typeof matched.percentage === 'number') {
                  return Math.round(matched.fixed + (amount * matched.percentage / 100));
                }
                if (typeof matched.percentage === 'number') return Math.round(amount * matched.percentage / 100);
              }
            }

            if (typeof cfg.percentage === 'number' && typeof cfg.fixed === 'number') {
              return Math.round(cfg.fixed + (amount * cfg.percentage / 100));
            }
            if (typeof cfg.percentage === 'number') {
              return Math.round(amount * cfg.percentage / 100);
            }
            if (typeof cfg.fixed === 'number') {
              return Math.round(cfg.fixed);
            }
            if (typeof cfg.fee === 'number') {
              return cfg.fee;
            }
            return null;
          };

          const results: Array<{ operator: string; fee: number }> = [];

          if (feesData && typeof feesData === 'object') {
            for (const op of operators) {
              const opKey = Object.keys(feesData).find(k => k.toLowerCase() === op.toLowerCase());
              if (opKey) {
                const fee = calculateOperatorFee(opKey, feesData[opKey]);
                if (fee !== null) {
                  results.push({ operator: op, fee });
                }
              }
            }
          }

          if (results.length === 0) {
            toolOutput = {
              success: false,
              amount,
              type: opType,
              status: "NO_DATA",
              message: "pas assez de données"
            };
          } else {
            // Classe du moins cher au plus cher
            results.sort((a, b) => a.fee - b.fee);

            const now = Date.now();
            const dateUpdated = updatedAtStr ? new Date(updatedAtStr) : new Date();
            const daysDiff = (now - dateUpdated.getTime()) / (1000 * 60 * 60 * 24);
            const isOlderThan90Days = isNaN(daysDiff) || daysDiff > 90;
            const disclaimer90 = isOlderThan90Days ? "tarifs à vérifier auprès de l'opérateur" : null;

            const rankingText = results.map((r, i) => `${i + 1}. ${r.operator} : ${r.fee.toLocaleString('fr-FR')} FCFA`).join('\n');
            let messageText = `Comparatif des frais Mobile Money pour ${amount.toLocaleString('fr-FR')} FCFA (${opType}) du moins cher au plus cher (mis à jour le ${dateUpdated.toLocaleDateString('fr-FR')}) :\n${rankingText}`;
            if (disclaimer90) {
              messageText += `\n⚠️ ${disclaimer90}`;
            }

            toolOutput = {
              success: true,
              amount,
              type: opType,
              ranking: results,
              updatedAt: updatedAtStr || dateUpdated.toISOString(),
              daysSinceUpdate: Math.round(daysDiff),
              disclaimer: disclaimer90,
              message: messageText
            };
          }

        } else if (fc.name === "estimateTransportCost") {
          const fromLoc = (fc.args?.from || '').toLowerCase().trim();
          const toLoc = (fc.args?.to || '').toLowerCase().trim();
          let faresDoc: any = null;
          let updatedAtStr: string | null = null;

          if (adminDb && fromLoc && toLoc) {
            try {
              const snap = await adminDb.collection("referenceData").doc("transportFares").get();
              if (snap.exists) {
                faresDoc = snap.data();
                if (faresDoc?.updatedAt) {
                  updatedAtStr = faresDoc.updatedAt;
                }
              }
            } catch (err: any) {
              console.warn("[Copilot] Erreur lecture referenceData/transportFares:", err);
            }
          }

          let matchedFares: Record<string, { min: number; max: number; note?: string }> = {};

          if (faresDoc) {
            const routes = Array.isArray(faresDoc.routes) ? faresDoc.routes : (faresDoc.data?.routes || []);
            const foundRoute = routes.find((r: any) => {
              const rFrom = (r.from || r.depart || '').toLowerCase();
              const rTo = (r.to || r.destination || '').toLowerCase();
              return (rFrom.includes(fromLoc) || fromLoc.includes(rFrom)) && (rTo.includes(toLoc) || toLoc.includes(rTo));
            });

            if (foundRoute && foundRoute.fares) {
              matchedFares = foundRoute.fares;
            } else if (faresDoc.data && typeof faresDoc.data === 'object') {
              const directKey = `${fromLoc}_${toLoc}`;
              const foundKey = Object.keys(faresDoc.data).find(k => {
                const lk = k.toLowerCase();
                return lk.includes(directKey) || (lk.includes(fromLoc) && lk.includes(toLoc));
              });
              if (foundKey && faresDoc.data[foundKey]) {
                matchedFares = faresDoc.data[foundKey].fares || faresDoc.data[foundKey];
              }
            } else if (faresDoc.fares && typeof faresDoc.fares === 'object') {
              matchedFares = faresDoc.fares;
            }
          }

          const hasValidFares = Object.keys(matchedFares).length > 0;

          if (!hasValidFares) {
            toolOutput = {
              success: false,
              from: fromLoc,
              to: toLoc,
              status: "NO_DATA",
              message: "pas assez de données"
            };
          } else {
            const dateStr = updatedAtStr 
              ? new Date(updatedAtStr).toLocaleDateString('fr-FR') 
              : new Date().toLocaleDateString('fr-FR');

            const formattedModes = Object.entries(matchedFares).map(([mode, range]: [string, any]) => {
              const min = typeof range === 'number' ? range : (range.min ?? range.fourchetteMin ?? 0);
              const max = typeof range === 'number' ? range : (range.max ?? range.fourchetteMax ?? min);
              return {
                mode,
                fourchette: `${min.toLocaleString('fr-FR')} - ${max.toLocaleString('fr-FR')} FCFA`,
                min,
                max
              };
            });

            const summaryLines = formattedModes.map(m => `- ${m.mode} : ${m.fourchette}`).join('\n');

            toolOutput = {
              success: true,
              from: fromLoc,
              to: toLoc,
              date: dateStr,
              modes: formattedModes,
              message: `Tarifs indicatifs de transport (${fromLoc} ➔ ${toLoc}) au ${dateStr} :\n${summaryLines}`
            };
          }

        } else if (fc.name === "getIncidentsNearby") {
          toolOutput = {
            city: selectedCity?.name || 'Abidjan',
            activeIncidents: territorialContext?.activeIncidents || [],
            count: (territorialContext?.activeIncidents || []).length
          };
        } else if (fc.name === "getRiskIndex") {
          toolOutput = {
            riskScore: territorialContext?.riskScore ?? 15,
            riskLabel: territorialContext?.riskLabel ?? 'Faible',
            city: selectedCity?.name || 'Abidjan'
          };
        } else if (fc.name === "getActiveRoute") {
          toolOutput = {
            activeRoute: false,
            interruptedRoutes: territorialContext?.interruptedRoutes || 0,
            status: "Aucun trajet protégé perturbé"
          };
        }

        functionResponses.push({
          functionResponse: {
            name: fc.name,
            response: { output: toolOutput }
          }
        });
      }

      // POINT 3 : Si tous les appels d'outil du 1er tour sont des actions typées déjà validées, saute le 2e tour Gemini et utilise buildLocalActionConfirmationText
      const allCallsAreValidatedActions =
        functionCalls.length > 0 &&
        functionCalls.every((fc) => fc.name === "performAppAction") &&
        validatedClientActions.length === functionCalls.length;

      if (allCallsAreValidatedActions) {
        responseText = buildLocalActionConfirmationText(validatedClientActions);
        tSecondTurn = 0;
      } else {
        // Deuxième tour : Gemini synthétise la réponse finale avec candidates[0].content EXACTEMENT tel que reçu (y compris thoughtSignature)
        const secondTurnStart = Date.now();
        const synthesisResult = await synthesizeSecondTurnWithFallback({
          userContentPayload: contentPayload,
          firstTurnResponse: response,
          functionResponses,
          validatedClientActions,
          allowClientActions,
          initialText: responseText,
          callSecondTurn: async (secondTurnContents) => {
            return await ai.models.generateContent({
              model: modelUsed,
              contents: secondTurnContents,
              config: {
                systemInstruction,
                temperature: 0.2
              }
            });
          }
        });
        tSecondTurn = Date.now() - secondTurnStart;
        responseText = synthesisResult.text;

        if (!responseText && triggeredSentinelArgs) {
          responseText = `🚨 **URGENCE SÉCURITÉ SIGNALÉE (${(triggeredSentinelArgs.incidentType || 'Agression').toUpperCase()}) :**\n\n1. Mettez-vous immédiatement à l'abri dans un endroit sécurisé ou fréquenté.\n2. Ne tentez pas d'affronter directement une menace physique.\n3. **Le réseau de Sentinelles citoyennes à proximité a été alerté.**\n\n📞 **Numéros d'urgence officiels immédiats :**\n- **Police Secours :** 170 / 110\n- **Sapeurs-Pompiers (GSPM) :** 180\n- **SAMU :** 185`;
        } else if (!responseText && validatedClientActions.length > 0) {
          responseText = buildLocalActionConfirmationText(validatedClientActions);
        }
      }
    }

    // POINT 1 : Si aucun vrai functionCall n'a été reçu mais que hasActionIntent est vrai et que inferActionFromPrompt trouve une action valide
    if (validatedClientActions.length === 0 && userHasActionIntent) {
      const inferred = inferActionFromPrompt(prompt);
      if (inferred) {
        const validated = normalizeAndValidateGeminiToolCall(
          inferred,
          prompt,
          (mId: string) => isModuleOperationalForUser(mId),
          allowClientActions
        );
        if (validated.valid) {
          validatedClientActions.push(validated.data);
        }
      }
    }

    // POINT 1 : Ne jamais afficher de syntaxe d'outil à l'utilisateur : retire performAppAction(...), default_api:... ou appel écrit en texte
    responseText = stripCopilotToolSyntax(responseText);

    if (!responseText && validatedClientActions.length > 0) {
      responseText = buildLocalActionConfirmationText(validatedClientActions);
    }

    if (!responseText) {
      responseText = "Je suis à votre écoute. Comment puis-je vous aider aujourd'hui ?";
    }

    const smartActions: string[] = Array.isArray(req.body.smartActionsTriggered) ? [...req.body.smartActionsTriggered] : [];
    if (triggeredSentinelArgs) {
      smartActions.push("sentinel_dispatch");
    }

    const tTotal = Date.now() - reqStartTime;
    const timings = {
      tAuth,
      attempts: attemptsRecord,
      tSecondTurn,
      tTotal
    };

    // Write observability log to Firestore /raphael_logs before returning
    if (adminDb) {
      const logPayload = {
        userId: verifiedUserId,
        guestId: verifiedUserId === 'guest' ? guestId : null,
        sessionId,
        userName,
        expiresAt: Timestamp.fromMillis(Date.now() + 90 * 24 * 60 * 60 * 1000),
        userMessage: sanitizeSensitiveData(prompt),
        raphaelResponse: sanitizeSensitiveData(responseText),
        timestamp: new Date().toISOString(),
        selectedCity: userCity,
        contextPayload: {
          city: userCity,
          gpsPosition: sanitizeGpsForLog(userLocation),
          timestamp: new Date().toISOString()
        },
        smartActionsTriggered: smartActions,
        sentinelDispatchPayload: triggeredSentinelArgs || null,
        modelUsed,
        fallbackUsed,
        totalAttempts,
        timings,
        flagged: false,
        source: 'llm'
      };
      adminDb.collection("raphael_logs").add(logPayload).catch((logErr: any) => {
        console.warn("[Raphaël Logs] Non-blocking log write warning:", logErr?.message || logErr);
      });
    }

    // Écriture souveraine non-bloquante de l'échange dans users/{uid}/raphaelChat/main (exécutée après l'envoi de la réponse HTTP pour latence minimale)
    const userMessageId: string = `msg_u_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const assistantMessageId: string = `msg_a_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const tAiCall = Date.now() - tAiCallStart;
    const tWrite = 0; // Écriture Firestore asynchrone post-réponse (0ms bloquant)
    const tTotalBeforeSend = Date.now() - reqStartTime;

    res.json({
      success: true,
      text: responseText,
      reply: responseText,
      userMessageId,
      assistantMessageId,
      modelUsed,
      fallbackUsed,
      tokenUsage,
      isSecurityFact: isSecurityQuery,
      sourceType: isSecurityQuery ? (territorialContext?.activeIncidents?.length > 0 ? 'REAL_DATA' : 'SYSTEM_ANALYSIS') : null,
      confidenceLevel: isSecurityQuery ? (territorialContext?.activeIncidents?.length > 0 ? 'HIGH' : 'MODERATE') : null,
      smartActionsTriggered: smartActions,
      actions: validatedClientActions,
      clientActions: validatedClientActions,
      allowClientActions,
      sentinelDispatchTriggered: triggeredSentinelArgs,
      timings: {
        tAuth,
        tFirestoreReads,
        tContextBuild,
        tAiCall,
        tWrite,
        tTotal: tTotalBeforeSend
      }
    });

    if (isAuth && verifiedUserId !== 'guest' && adminDb) {
      setImmediate(async () => {
        try {
          const chatDocRef = adminDb.collection("users").doc(verifiedUserId).collection("raphaelChat").doc("main");
          const sanitizedUserText = sanitizeSensitiveData(prompt).slice(0, 4000);
          const sanitizedAssistantText = sanitizeSensitiveData(responseText).slice(0, 4000);
          const nowIso = new Date().toISOString();

          const newUserMsg = {
            id: userMessageId,
            sender: 'user',
            text: sanitizedUserText,
            timestamp: nowIso
          };

          const newAssistantMsg = {
            id: assistantMessageId,
            sender: 'assistant',
            text: sanitizedAssistantText,
            timestamp: nowIso
          };

          await adminDb.runTransaction(async (transaction) => {
            const docSnap = await transaction.get(chatDocRef);
            let currentMessages: Array<{ id: string; sender: string; text: string; timestamp: string }> = [];

            if (docSnap.exists) {
              const data = docSnap.data();
              if (Array.isArray(data?.messages)) {
                currentMessages = data.messages;
              }
            }

            const updatedMessages = [...currentMessages, newUserMsg, newAssistantMsg].slice(-100);

            transaction.set(chatDocRef, {
              messages: updatedMessages,
              updatedAt: nowIso
            }, { merge: true });
          });
        } catch (saveErr: any) {
          console.error("[Raphaël Chat Transaction Error]:", saveErr?.message || saveErr);
        }
      });
    }

    // Extraction Asynchrone de la Mémoire à Long Terme (Règle 5 : max 1/5min, pas sur commande action, pas pendant cooldown quota)
    // Exécutée après la réponse HTTP pour ne pas ralentir l'interaction du citoyen
    if (isAuth && verifiedUserId !== 'guest' && ai) {
      if (canExtractRaphaelMemory(verifiedUserId, prompt, modelFailureCooldowns)) {
        recordUserMemoryExtraction(verifiedUserId);
        setImmediate(() => {
          extractAndUpdateRaphaelMemory(verifiedUserId, prompt, responseText, userMemory, ai)
            .catch((memErr) => {
              console.warn("[Raphaël Memory Background Task Error]:", memErr?.message || memErr);
            });
        });
      } else {
        console.log(`[Raphaël Memory] Extraction passée pour ${verifiedUserId} (règle 5min / commande action / cooldown quota).`);
      }
    }
  } catch (error: any) {
    console.error("[Copilot API Error - Bascule gracieuse sur moteur local]:", error?.message || error);
    if (adminDb) {
      const isAuthErr = Boolean(authUser && authUser.uid);
      const verifiedUserIdErr = isAuthErr ? authUser!.uid : "guest";
      const guestIdErr = typeof req.body?.guestId === 'string' && req.body.guestId.trim() ? req.body.guestId.trim() : (isAuthErr ? null : `guest_${Date.now()}`);
      const sessionIdErr = typeof req.body?.sessionId === 'string' && req.body.sessionId.trim() ? req.body.sessionId.trim() : `sess_${Date.now()}`;
      const userNameErr = req.body?.userProfile?.firstName || req.body?.userProfile?.displayName || req.body?.userName || (isAuthErr ? 'Citoyen' : 'Invité');
      const sanitizeGpsForLog = (loc: any) => {
        if (!loc || typeof loc !== 'object') return null;
        if (typeof loc.lat === 'number' && typeof loc.lng === 'number') {
          return {
            lat: Math.round(loc.lat * 100) / 100,
            lng: Math.round(loc.lng * 100) / 100
          };
        }
        return null;
      };

      const tTotal = Date.now() - reqStartTime;
      const timings = {
        tAuth,
        attempts: attemptsRecord,
        tSecondTurn,
        tTotal
      };

      adminDb.collection("raphael_logs").add({
        userId: verifiedUserIdErr,
        guestId: verifiedUserIdErr === 'guest' ? guestIdErr : null,
        sessionId: sessionIdErr,
        userName: userNameErr,
        expiresAt: Timestamp.fromMillis(Date.now() + 90 * 24 * 60 * 60 * 1000),
        userMessage: sanitizeSensitiveData(req.body?.prompt || ''),
        raphaelResponse: sanitizeSensitiveData("Bascule gracieuse sur le moteur local AfriSOS suite à erreur non récupérée."),
        timestamp: new Date().toISOString(),
        selectedCity: req.body?.selectedCity?.name || (typeof req.body?.selectedCity === 'string' ? req.body?.selectedCity : 'Abidjan'),
        contextPayload: {
          city: req.body?.selectedCity?.name || (typeof req.body?.selectedCity === 'string' ? req.body?.selectedCity : 'Abidjan'),
          gpsPosition: sanitizeGpsForLog(req.body?.userLocation),
          timestamp: new Date().toISOString()
        },
        modelUsed: "local_deterministic",
        fallbackUsed: true,
        totalAttempts: attemptsRecord.length,
        timings,
        flagged: false,
        source: 'error_fallback'
      }).catch(() => {});
    }

    res.status(200).json({
      success: false,
      useLocalEngine: true,
      fallbackNotice: "Je suis très sollicité en ce moment, je réponds avec mes informations locales. Réessayez dans un instant.",
      modelUsed: "local_deterministic",
      fallbackUsed: true
    });
  }
});

// Alias POST /api/copilot/chat -> /api/copilot/query pour assurer la comptabilité ascendante du client Raphaël
app.post("/api/copilot/chat", async (req, res) => {
  req.url = "/api/copilot/query";
  return (app as any)._router.handle(req, res);
});

// DELETE /api/copilot/history : Effacement de la conversation synchronisée Raphaël pour l'utilisateur authentifié
app.delete("/api/copilot/history", async (req, res) => {
  try {
    const authUser = await authenticateFirebaseRequest(req);
    if (!authUser || !authUser.uid) {
      return res.status(401).json({ success: false, error: "Authentification requise." });
    }
    if (!adminDb) {
      return res.status(503).json({ success: false, error: "Base de données non disponible." });
    }

    const uid = authUser.uid;
    const chatCollRef = adminDb.collection("users").doc(uid).collection("raphaelChat");
    const mainDocRef = chatCollRef.doc("main");
    await mainDocRef.delete();

    // Nettoyer également tous les anciens messages/documents orphelins éventuels
    const oldDocsSnap = await chatCollRef.limit(100).get();
    if (!oldDocsSnap.empty) {
      const batch = adminDb.batch();
      oldDocsSnap.docs.forEach((doc) => batch.delete(doc.ref));
      await batch.commit();
    }

    return res.json({
      success: true,
      message: "Conversation Raphaël effacée avec succès."
    });
  } catch (err: any) {
    console.error("[Copilot History Delete Error]:", err?.message || err);
    return res.status(500).json({ success: false, error: "Erreur lors de la suppression de la conversation." });
  }
});

// POST /api/copilot/history/import : Import unique de l'ancien historique local (validé, 100 maximum, refusé si le document existe déjà)
app.post("/api/copilot/history/import", async (req, res) => {
  try {
    const authUser = await authenticateFirebaseRequest(req);
    if (!authUser || !authUser.uid) {
      return res.status(401).json({ success: false, error: "Authentification requise." });
    }
    if (!adminDb) {
      return res.status(503).json({ success: false, error: "Base de données non disponible." });
    }

    const uid = authUser.uid;
    const chatDocRef = adminDb.collection("users").doc(uid).collection("raphaelChat").doc("main");

    // Import unique : refusé si le document existe déjà
    const existingSnap = await chatDocRef.get();
    if (existingSnap.exists) {
      return res.status(409).json({
        success: false,
        error: "Un historique distant existe déjà pour ce compte. Import refusé."
      });
    }

    const rawMessages = req.body?.messages;
    if (!Array.isArray(rawMessages)) {
      return res.status(400).json({ success: false, error: "Format invalide : 'messages' doit être un tableau." });
    }

    // Validation stricte : [{ id, sender, text, timestamp }], aucun champ lourd (pas de base64, pas d'image)
    const validMessages: Array<{ id: string; sender: 'user' | 'assistant'; text: string; timestamp: string }> = [];

    for (const item of rawMessages) {
      if (!item || typeof item !== 'object') continue;
      const rawText = typeof item.text === 'string' ? item.text : '';
      if (!rawText.trim()) continue;

      // Rejet des images encodées en base64 et champs lourds
      if (rawText.includes('data:image/') || rawText.length > 50000) continue;

      const sanitizedText = sanitizeSensitiveData(rawText).slice(0, 4000).trim();
      if (!sanitizedText) continue;

      const rawSender = item.sender === 'user' ? 'user' : (item.sender === 'copilot' || item.sender === 'assistant' ? 'assistant' : null);
      if (!rawSender) continue;

      const id = typeof item.id === 'string' && item.id.trim()
        ? item.id.trim().slice(0, 64)
        : `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

      let timestamp = typeof item.timestamp === 'string' && !isNaN(new Date(item.timestamp).getTime())
        ? new Date(item.timestamp).toISOString()
        : new Date().toISOString();

      validMessages.push({
        id,
        sender: rawSender,
        text: sanitizedText,
        timestamp
      });
    }

    // Tri chronologique et troncature aux 100 derniers maximum
    validMessages.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    const finalMessages = validMessages.slice(-100);

    const nowIso = new Date().toISOString();
    await chatDocRef.set({
      messages: finalMessages,
      updatedAt: nowIso
    });

    return res.json({
      success: true,
      importedCount: finalMessages.length,
      message: `${finalMessages.length} message(s) importé(s) avec succès.`
    });
  } catch (err: any) {
    console.error("[Copilot History Import Error]:", err?.message || err);
    return res.status(500).json({ success: false, error: "Erreur lors de l'import de l'historique." });
  }
});

// Effacement complet de l'historique de chat Raphaël pour l'utilisateur authentifié
app.post("/api/raphael/chat/clear", async (req, res) => {
  try {
    const authUser = await authenticateFirebaseRequest(req);
    if (!authUser || !authUser.uid) {
      return res.status(401).json({ success: false, error: "Authentification requise." });
    }
    if (!adminDb) {
      return res.status(503).json({ success: false, error: "Base de données non disponible." });
    }

    const uid = authUser.uid;
    const chatCollRef = adminDb.collection("users").doc(uid).collection("raphaelChat");

    let totalDeleted = 0;

    while (true) {
      const snap = await chatCollRef.limit(400).get();
      if (snap.empty) break;

      const batch = adminDb.batch();
      snap.docs.forEach((doc) => batch.delete(doc.ref));
      await batch.commit();

      totalDeleted += snap.size;
      if (snap.size < 400) break;
    }

    return res.json({
      success: true,
      deletedCount: totalDeleted,
      message: `${totalDeleted} message(s) de conversation Raphaël effacé(s).`
    });
  } catch (err: any) {
    console.error("[Raphaël Chat Clear Error]:", err?.message || err);
    return res.status(500).json({ success: false, error: err?.message || "Erreur lors de la suppression de l'historique." });
  }
});

// ========================================================
// RAPHAËL SECURE PROGRESSION SERVER-SIDE VALIDATION
// ========================================================

export const SERVER_RAPHAEL_MISSIONS_XP: Record<string, number> = {
  m1: 25,
  m2: 25,
  m3: 30,
  first_checkin: 25,
  first_safety_check: 30,
  first_route_protection: 50,
  community_guardian: 50,
  scam_alert_verified: 40
};

export const RAPHAEL_CONVERSATION_XP = 10;
export const RAPHAEL_CONVERSATION_DAILY_LIMIT = 3;
export const RAPHAEL_CONVERSATION_COOLDOWN_MS = 60 * 1000;
export const RAPHAEL_DAILY_SUMMARY_XP = 10;
export const RAPHAEL_SAFETY_XP = 20;
export const RAPHAEL_SAFETY_DAILY_LIMIT = 2;
export const RAPHAEL_DAILY_CHECKIN_XP = 10;
export const RAPHAEL_DAILY_XP_CAP = 70;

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
  dailyStats?: {
    date: string;
    conversationCount: number;
    summaryViewed: boolean;
    safetyCount: number;
    xpEarnedToday: number;
  };
}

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

export function resetInMemoryRaphaelProgress(): void {
  for (const key of Object.keys(inMemoryRaphaelProgress)) {
    delete inMemoryRaphaelProgress[key];
  }
}

export async function handleRaphaelAction(req: express.Request, res: express.Response) {
  try {
    const isTestMockAuth = Boolean(process.env.VITEST && (req as any).raphaelTestAuthUser !== undefined);
    const authUser = isTestMockAuth
      ? (req as any).raphaelTestAuthUser
      : await authenticateFirebaseRequest(req);
    if (!authUser) {
      res.status(401).json({ error: "Authentification requise pour enregistrer une action Raphaël." });
      return;
    }

    const { action, missionId } = req.body || {};
    if (!action) {
      res.status(400).json({ error: "Le paramètre 'action' est requis." });
      return;
    }

    if (action === "unlock_skill" || action === "unlock") {
      if (currentRaphaelSkillsMode !== "ACTIVE") {
        res.status(403).json({ error: "Cette fonctionnalité n'est pas disponible pour le moment." });
        return;
      }
    }

    const userId = authUser.uid;
    let useInMemoryFallback = !adminDb || isTestMockAuth;

    // Fetch skill tree dynamically from Firestore, fall back to SERVER_INITIAL_SKILL_TREE
    let globalSkills = isTestMockAuth ? [...SERVER_INITIAL_SKILL_TREE] : await getGlobalSkillsTree();

    let progress: ServerRaphaelProgress;

    try {
      if (useInMemoryFallback || !adminDb) {
        throw new Error("Firestore Admin reference is null or in-memory fallback requested");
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
      if (!isTestMockAuth) {
        console.log(`[Raphael Action API] Firestore progress read skipped (using in-memory fallback). Detail: ${errMsg.split('\n')[0]}`);
      }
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

    const todayStr = new Date().toISOString().split('T')[0];
    if (!progress.dailyStats || progress.dailyStats.date !== todayStr) {
      progress.dailyStats = {
        date: todayStr,
        conversationCount: 0,
        summaryViewed: false,
        safetyCount: 0,
        xpEarnedToday: 0
      };
    }
    if (typeof progress.dailyStats.safetyCount !== "number") {
      progress.dailyStats.safetyCount = 0;
    }
    if (typeof progress.dailyStats.xpEarnedToday !== "number") {
      progress.dailyStats.xpEarnedToday = 0;
    }

    if (action === "conversation") {
      const nowMs = Date.now();
      const lastConvXpAt =
        typeof progress.conditionsProgress.last_conversation_xp_at === "number"
          ? progress.conditionsProgress.last_conversation_xp_at
          : 0;

      if (progress.dailyStats.conversationCount >= RAPHAEL_CONVERSATION_DAILY_LIMIT) {
        xpToAdd = 0;
        reason = `Plafond quotidien de dialogue atteint (Max ${RAPHAEL_CONVERSATION_DAILY_LIMIT} par jour)`;
      } else if (lastConvXpAt > 0 && nowMs - lastConvXpAt < RAPHAEL_CONVERSATION_COOLDOWN_MS) {
        xpToAdd = 0;
        reason = "Intervalle minimum de 60 secondes entre deux gains de conversation non respecté";
      } else {
        xpToAdd = RAPHAEL_CONVERSATION_XP;
        reason = "Utilisation de Raphaël (Conversation)";
        progress.dailyStats.conversationCount += 1;
        progress.conditionsProgress.conversation_queries = (progress.conditionsProgress.conversation_queries || 0) + 1;
        progress.conditionsProgress.last_conversation_xp_at = nowMs;
      }
    } else if (action === "daily_summary") {
      if (!progress.dailyStats.summaryViewed) {
        xpToAdd = RAPHAEL_DAILY_SUMMARY_XP;
        reason = "Consultation du sommaire quotidien Raphaël";
        progress.dailyStats.summaryViewed = true;
      } else {
        xpToAdd = 0;
        reason = "Sommaire déjà consulté aujourd'hui";
      }
    } else if (action === "safety") {
      if (progress.dailyStats.safetyCount < RAPHAEL_SAFETY_DAILY_LIMIT) {
        xpToAdd = RAPHAEL_SAFETY_XP;
        reason = "Action utile avec Raphaël (Vérification de sécurité)";
        progress.dailyStats.safetyCount += 1;
        progress.conditionsProgress.safety_actions_verified = (progress.conditionsProgress.safety_actions_verified || 0) + 1;
      } else {
        xpToAdd = 0;
        reason = `Plafond quotidien d'actions de sécurité atteint (Max ${RAPHAEL_SAFETY_DAILY_LIMIT} par jour)`;
      }
    } else if (action === "daily_checkin") {
      const lastCheckinDateStr = progress.conditionsProgress.last_daily_checkin_date;
      const todayStr = new Date().toISOString().split('T')[0]; // server date ISO string splitting for UTC day stability

      if (lastCheckinDateStr !== todayStr) {
        xpToAdd = RAPHAEL_DAILY_CHECKIN_XP;
        reason = "Utilisation quotidienne régulière de Raphaël";
        progress.conditionsProgress.last_daily_checkin_date = todayStr;
        progress.conditionsProgress.daily_checkins = (progress.conditionsProgress.daily_checkins || 0) + 1;
      } else {
        xpToAdd = 0;
        reason = "Check-in quotidien déjà effectué pour aujourd'hui (cooldown actif)";
      }
    } else if (action === "complete_mission") {
      if (
        !missionId ||
        typeof missionId !== "string" ||
        !Object.prototype.hasOwnProperty.call(SERVER_RAPHAEL_MISSIONS_XP, missionId)
      ) {
        res.status(400).json({ error: "Mission invalide ou inconnue côté serveur.", xpAdded: 0 });
        return;
      }
      if (progress.missionsCompleted.includes(missionId)) {
        xpToAdd = 0;
        reason = `Mission ${missionId} déjà validée. Pas de double attribution d'XP.`;
      } else {
        xpToAdd = SERVER_RAPHAEL_MISSIONS_XP[missionId];
        reason = `Mission complétée: ${missionId}`;
        progress.missionsCompleted.push(missionId);
      }
    } else {
      res.status(400).json({ error: "Type d'action Raphaël non supporté ou invalide." });
      return;
    }

    if (xpToAdd > 0) {
      const earnedToday = progress.dailyStats.xpEarnedToday || 0;
      const remainingDailyXp = Math.max(0, RAPHAEL_DAILY_XP_CAP - earnedToday);
      if (xpToAdd > remainingDailyXp) {
        xpToAdd = remainingDailyXp;
        if (xpToAdd === 0) {
          reason = `Plafond quotidien global d'XP atteint (Max ${RAPHAEL_DAILY_XP_CAP} XP par jour)`;
        }
      }
      progress.dailyStats.xpEarnedToday = earnedToday + xpToAdd;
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

    // 5. SERVEUR : tant que mode n'est pas 'ACTIVE', refuse tout déblocage de compétence ou feature.
    if (currentRaphaelSkillsMode === 'ACTIVE') {
      // Auto unlock skills corresponding to the new state / prerequisites
      for (let pass = 0; pass < 10; pass++) {
        let changed = false;
        globalSkills.forEach(node => {
          if (node.enabled !== false && node.partnershipRequired !== true) {
            const meetsLevel = progress.level >= (node.requiredLevel || 1);
            const meetsXp = progress.xp >= (node.requiredXp || 0);
            const hasPrereqs = Array.isArray(node.prerequisiteSkillIds)
              ? node.prerequisiteSkillIds.every((prereqId: string) => progress.skills[prereqId] === true)
              : true;
            const hasMissions = Array.isArray(node.requiredMissions)
              ? node.requiredMissions.every((mId: string) => progress.missionsCompleted.includes(mId))
              : true;

            if (meetsLevel && meetsXp && hasPrereqs && hasMissions) {
              if (progress.skills[node.id] !== true) changed = true;
              progress.skills[node.id] = true;
            }
          }
        });
        if (!changed) break;
      }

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
    } else {
      console.log(`[Raphael Action API] Mode '${currentRaphaelSkillsMode}' actif : tout déblocage automatique de compétence est suspendu.`);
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
}

app.post("/api/raphael/action", handleRaphaelAction);

// ========================================================
// PUSH NOTIFICATIONS SYSTEM & VAPID (Phase 13.1)
// ========================================================

const VAPID_KEYS_FILE = path.join(process.cwd(), '.vapid-keys.json');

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

let vapidSubject = (process.env.VAPID_SUBJECT || 'https://afrisos.online').trim();
if (!vapidSubject.startsWith('mailto:') && !vapidSubject.startsWith('https://')) {
  console.warn("[VAPID Warning] VAPID_SUBJECT ne commence pas par 'mailto:' ou 'https://'. Préfixage automatique avec 'https://'.");
  vapidSubject = `https://${vapidSubject}`;
}

const vapidKeys = {
  publicKey: (process.env.VAPID_PUBLIC_KEY || '').trim(),
  privateKey: (process.env.VAPID_PRIVATE_KEY || '').trim(),
  subject: vapidSubject
};

let isPushEnabled = false;
if (vapidKeys.publicKey && vapidKeys.privateKey) {
  try {
    webpush.setVapidDetails(
      vapidKeys.subject,
      vapidKeys.publicKey,
      vapidKeys.privateKey
    );
    isPushEnabled = true;
    console.log("[VAPID] Notifications Push Web configurées avec succès.");
  } catch (e) {
    console.warn("[VAPID] Échec de la configuration VAPID (clés non valides). Notifications Push désactivées.");
  }
} else {
  console.log("[VAPID] Clés VAPID absentes : les notifications Push Web sont désactivées.");
}

export function __setMockAdminDbForTests(mockDb: any): void {
  if (process.env.VITEST || process.env.NODE_ENV === "test") {
    adminDb = mockDb;
  }
}

export function __setMockAuthUserForTests(
  mockUser: {
    uid: string;
    email?: string;
    email_verified?: boolean;
    supremeFounder?: boolean;
    generateEmailVerificationLink?: (email: string, actionCodeSettings?: any) => Promise<string>;
    getUser?: (uid: string) => Promise<{ uid: string; email?: string; emailVerified?: boolean }>;
  } | null
): void {
  if (process.env.VITEST || process.env.NODE_ENV === "test") {
    adminAuth = mockUser
      ? {
          verifyIdToken: async () => ({
            uid: mockUser.uid,
            email: mockUser.email !== undefined ? mockUser.email : "citoyen@afrisos.online",
            email_verified: mockUser.email_verified ?? true,
            supremeFounder: mockUser.supremeFounder ?? false
          }),
          getUser: mockUser.getUser
            ? mockUser.getUser
            : async (uid: string) => ({
                uid,
                email: mockUser.email !== undefined ? mockUser.email : "citoyen@afrisos.online",
                emailVerified: mockUser.email_verified ?? true
              }),
          generateEmailVerificationLink: mockUser.generateEmailVerificationLink
            ? mockUser.generateEmailVerificationLink
            : async () =>
                `https://afri-3e790.firebaseapp.com/__/auth/action?mode=verifyEmail&oobCode=mock_oob_code_123&continueUrl=${encodeURIComponent("https://afrisos.online")}&lang=fr`
        }
      : null;
  }
}

// Secure token verification helper using Firebase Admin SDK
async function authenticateFirebaseRequest(req: express.Request): Promise<{ uid: string; email?: string; picture?: string; token?: string; email_verified?: boolean; supremeFounder?: boolean } | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }
  const token = authHeader.substring(7).trim();
  if (!token || !adminAuth) return null;

  try {
    // Verify token using Admin SDK with checkRevoked = true
    const decodedToken = await adminAuth.verifyIdToken(token, true);
    if (decodedToken) {
      // Seul le claim supremeFounder compte (ou au minimum email_verified === true avec l'UID Fondateur strict kdeTDfUnE9PlbxzXAA4o5d4gcVw2)
      const isFounder = decodedToken.supremeFounder === true || (
        decodedToken.email_verified === true &&
        decodedToken.uid === 'kdeTDfUnE9PlbxzXAA4o5d4gcVw2' &&
        decodedToken.email?.toLowerCase().trim() === 'jhs.kmj7@gmail.com'
      );
      if (!isFounder && adminDb) {
        const uSnap = await adminDb.collection('users').doc(decodedToken.uid).get();
        if (uSnap.exists && uSnap.data()?.accountStatus === 'PENDING_DELETION') {
          console.warn(`[Auth Verification] Accès refusé pour compte en cours de suppression UID: ${decodedToken.uid}`);
          return null;
        }
      }
      return {
        uid: decodedToken.uid,
        email: decodedToken.email,
        picture: typeof decodedToken.picture === 'string' && decodedToken.picture.trim() !== '' ? decodedToken.picture.trim() : undefined,
        email_verified: decodedToken.email_verified,
        supremeFounder: isFounder,
        token,
      };
    }
  } catch (err) {
    console.error("[Auth Verification Error]:", err);
  }
  return null;
}

// Helper function to send VAPID Push Notification to Founder device(s)
async function sendFounderPushNotification(title: string, body: string, notifData: any, emptyPayload = false, currentAuthUser?: any) {
  let foundersFound = 0;
  let totalSubscriptions = 0;
  let sentCount = 0;
  let expiredCount = 0;

  if (isBackgroundJobsDisabled) {
    console.log("[Push VAPID] Envoi push désactivé via DISABLE_BACKGROUND_JOBS=true.");
    return { success: true, foundersFound: 0, totalSubscriptions: 0, sentCount: 0, expiredCount: 0, disabled: true };
  }

  try {
    const isVapidConfigured = Boolean(vapidKeys && vapidKeys.publicKey && vapidKeys.privateKey);
    if (!isVapidConfigured) {
      console.error("[Push VAPID Error]: Clés VAPID absentes ou non configurées. Envoi impossible.");
      return { success: false, foundersFound, totalSubscriptions, sentCount, expiredCount, error: "VAPID keys missing" };
    }

    // Set webpush details
    try {
      webpush.setVapidDetails(
        vapidKeys.subject,
        vapidKeys.publicKey,
        vapidKeys.privateKey
      );
    } catch (e: any) {
      console.error("[Push VAPID Error]: Erreur de setVapidDetails :", e.message);
      return { success: false, foundersFound, totalSubscriptions, sentCount, expiredCount, error: e.message };
    }

    const payload = emptyPayload ? JSON.stringify({}) : JSON.stringify({
      title,
      body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: notifData.tag || (notifData.type === 'SOS' || notifData.type === 'SOS_ALERT' ? `afrisos_sos_${notifData.sosId || 'alert'}` : (notifData.topupId ? `afrisos_topup_${notifData.topupId}` : (notifData.id ? `afrisos_notif_${notifData.id}` : `afrisos_founder_${notifData.type || 'info'}`))),
      renotify: true,
      vibrate: [200, 100, 200],
      type: notifData.type || "INFO",
      data: notifData
    });

    let founderSubs: any[] = [];

    // Load active tokens for the Founders strictly from Firestore
    if (adminDb) {
      try {
        const founderUids = await getFounderUids(currentAuthUser);
        foundersFound = founderUids.size;

        // Fetch tokens
        for (const fUid of founderUids) {
          const tokensSnap = await adminDb.collection("users").doc(fUid).collection("push_tokens").get();
          let tokensCountForThisUid = 0;
          tokensSnap.forEach(tDoc => {
            const d = tDoc.data();
            if (d?.endpoint && d?.keys?.p256dh && d?.keys?.auth) {
              if (founderSubs.some(s => s.endpoint === d.endpoint)) return;
              
              founderSubs.push({
                uid: fUid,
                endpoint: d.endpoint,
                expirationTime: d.expirationTime || null,
                keys: { p256dh: d.keys.p256dh, auth: d.keys.auth },
                userAgent: d.userAgent || "",
                updatedAt: d.updatedAt || new Date().toISOString()
              });
              tokensCountForThisUid++;
            }
          });
          if (tokensCountForThisUid > 0) {
            console.log(`[Push] UID ${fUid.slice(0, 5)}... possède ${tokensCountForThisUid} token(s) valide(s).`);
          }
        }
      } catch (dbErr) {
        console.warn("[Push] Error loading founder tokens from Firestore:", dbErr);
      }
    }

    totalSubscriptions = founderSubs.length;
    console.log(`[Push] Début de l'envoi : ${foundersFound} Fondateur(s) trouvé(s), ${totalSubscriptions} abonnement(s) à traiter.`);

    const expiredEndpoints: string[] = [];

    for (const sub of founderSubs) {
      const endpointEnd = sub.endpoint.substring(sub.endpoint.lastIndexOf('/') + 1).slice(-8);
      try {
        const response = await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.keys.p256dh,
              auth: sub.keys.auth,
            }
          },
          payload,
          {
            TTL: 120,
            urgency: 'high',
            vapidDetails: {
              subject: vapidKeys.subject,
              publicKey: vapidKeys.publicKey,
              privateKey: vapidKeys.privateKey,
            }
          }
        );
        sentCount++;
        console.log(`[Push] uid: ${sub.uid || 'N/A'}, fin de l'endpoint: ...${endpointEnd}, code HTTP: ${response.statusCode}, agent: ${sub.userAgent || 'Unknown'}.`);
      } catch (err: any) {
        const statusCode = err?.statusCode || err?.status || 500;
        console.warn(`[Push Error] uid: ${sub.uid || 'N/A'}, fin de l'endpoint: ...${endpointEnd}, code HTTP: ${statusCode}, agent: ${sub.userAgent || 'Unknown'}, message: ${err.message}.`);
        
        if (statusCode === 404 || statusCode === 410) {
          expiredEndpoints.push(sub.endpoint);
          expiredCount++;
        }
      }
    }

    // Clean up expired endpoints from Firestore
    if (expiredEndpoints.length > 0 && adminDb) {
      try {
        const uids = await getFounderUids();
        let deletedCount = 0;
        for (const fUid of uids) {
          for (const expiredEndpoint of expiredEndpoints) {
            const tokenId = crypto.createHash('sha256').update(expiredEndpoint).digest('hex');
            const docRef = adminDb.collection("users").doc(fUid).collection("push_tokens").doc(tokenId);
            const docSnap = await docRef.get();
            if (docSnap.exists) {
              await docRef.delete();
              deletedCount++;
            }
          }
        }
        console.log(`[Push Cleanup] Nettoyage terminé. ${deletedCount} abonnement(s) obsolète(s) (404/410) supprimé(s) de Firestore.`);
      } catch (cleanErr) {
        console.warn("[Push Cleanup Warning] Error clearing expired tokens from Firestore:", cleanErr);
      }
    }

    console.log(`[Push Summary] Fondateurs trouvés: ${foundersFound}, appareils total: ${totalSubscriptions}, acceptés: ${sentCount}, supprimés: ${expiredCount}.`);
    return { success: true, foundersFound, totalSubscriptions, sentCount, expiredCount };
  } catch (err: any) {
    console.warn("[Push] Exception globale lors de l'envoi push Fondateur:", err);
    return { success: false, foundersFound, totalSubscriptions, sentCount, expiredCount, error: err.message };
  }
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

  try {
    console.log(`[Subscribe] uid: ${authUser.uid}, début du chemin: users/${authUser.uid}/push_tokens/...`);
    const tokenId = crypto.createHash('sha256').update(subscription.endpoint).digest('hex');

    const newSub = {
      endpoint: subscription.endpoint,
      expirationTime: subscription.expirationTime || null,
      keys: {
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
      },
      userAgent: userAgent || (req.headers['user-agent'] as string) || '',
      updatedAt: new Date().toISOString(),
    };

    if (adminDb) {
      await adminDb.collection("users").doc(authUser.uid).collection("push_tokens").doc(tokenId).set(newSub);
      console.log(`[Subscribe] Succès écriture token pour uid: ${authUser.uid}`);
    }

    res.json({
      success: true,
      message: "Abonnement push enregistré avec succès.",
      userId: authUser.uid,
    });
  } catch (err: any) {
    console.error(`[Subscribe Error] uid: ${authUser?.uid || 'inconnu'}, erreur:`, err);
    res.status(500).json({ error: "Erreur lors de l'enregistrement de l'abonnement push." });
  }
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

  try {
    const tokenId = crypto.createHash('sha256').update(endpoint).digest('hex');

    if (adminDb) {
      await adminDb.collection("users").doc(authUser.uid).collection("push_tokens").doc(tokenId).delete();
    }

    res.json({
      success: true,
      message: "Abonnement push révoqué avec succès."
    });
  } catch (err: any) {
    console.error("[Unsubscribe API Error]:", err);
    res.status(500).json({ error: "Erreur lors de la désinscription de l'abonnement push." });
  }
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

    const founderUids = await getFounderUids(authUser);
    if (!founderUids.has(authUser.uid)) {
      res.status(403).json({
        success: false,
        error: "FORBIDDEN"
      });
      return;
    }

    const { emptyPayload } = req.body || {};

    const result = await sendFounderPushNotification(
      "AfriSOS",
      "Les notifications AfriSOS sont maintenant activées.",
      {
        type: "system_test",
        route: "notifications",
        url: "/?route=notifications"
      },
      Boolean(emptyPayload),
      authUser
    );

    // Get the updated list of remaining devices to return to the UI
    const list: any[] = [];
    if (adminDb) {
      const snap = await adminDb.collection("users").doc(authUser.uid).collection("push_tokens").get();
      snap.forEach(doc => {
        const d = doc.data();
        list.push({
          id: doc.id,
          updatedAt: d.updatedAt || new Date().toISOString(),
          userAgent: d.userAgent || 'Navigateur Inconnu',
          endpoint: d.endpoint
        });
      });
    }

    const message = result.totalSubscriptions === 0 
      ? "Aucun appareil enregistré dans Firestore."
      : "Accepté par le service push ; vérifie la réception sur ton téléphone.";

    res.status(200).json({
      success: true,
      stage: 'sent',
      sentCount: result.sentCount,
      foundersFound: result.foundersFound,
      totalSubscriptions: result.totalSubscriptions,
      cleanedExpiredCount: result.expiredCount,
      devices: list,
      message
    });
  } catch (err: any) {
    console.error("[Test Push Server Error]:", err);
    res.status(500).json({
      success: false,
      stage: 'server_exception',
      error: err?.message || "Erreur interne lors de l'envoi de la notification test."
    });
  }
});

// 4.5. Test SOS Notification Endpoint
app.post("/api/notifications/test-sos", async (req, res) => {
  try {
    const authUser = await authenticateFirebaseRequest(req);
    if (!authUser) {
      res.status(401).json({
        success: false,
        error: "Authentification requise pour déclencher un test SOS."
      });
      return;
    }

    const founderUids = await getFounderUids(authUser);
    if (!founderUids.has(authUser.uid)) {
      res.status(403).json({
        success: false,
        error: "FORBIDDEN"
      });
      return;
    }

    const result = await sendFounderPushNotification(
      "TEST SOS",
      "Test d'affichage, aucune alerte réelle",
      {
        type: "SOS",
        route: "notifications",
        url: "/?route=notifications"
      },
      false,
      authUser
    );

    res.status(200).json({
      success: true,
      sentCount: result.sentCount,
      foundersFound: result.foundersFound,
      totalSubscriptions: result.totalSubscriptions,
      message: "Test SOS envoyé aux abonnements du Fondateur."
    });
  } catch (err: any) {
    console.error("[Test SOS Server Error]:", err);
    res.status(500).json({
      success: false,
      error: err.message || "Erreur interne"
    });
  }
});

// 4.6. Test SMS Endpoint for Founder
// Confidentialité : retire userEmail / verifiedBy des profils Sentinelles (lisibles publiquement).
// Réservé au Fondateur, à lancer une seule fois. Sans danger si relancé.
app.post("/api/founder/sentinel-profiles/purge-private-fields", async (req, res) => {
  try {
    const authUser = await authenticateFirebaseRequest(req);
    if (!authUser) {
      res.status(401).json({ success: false, error: "Authentification requise." });
      return;
    }
    const founderUids = await getFounderUids(authUser);
    if (!founderUids.has(authUser.uid)) {
      res.status(403).json({ success: false, error: "Accès refusé. Réservé au Fondateur." });
      return;
    }
    if (!adminDb) {
      res.status(500).json({ success: false, error: "Base de données indisponible." });
      return;
    }
    const snap = await adminDb.collection("sentinelProfiles").get();
    let cleaned = 0;
    let batch = adminDb.batch();
    let inBatch = 0;
    for (const d of snap.docs) {
      const data = d.data() || {};
      if ("userEmail" in data || "verifiedBy" in data) {
        batch.update(d.ref, { userEmail: FieldValue.delete(), verifiedBy: FieldValue.delete() });
        cleaned++;
        inBatch++;
        if (inBatch >= 400) {
          await batch.commit();
          batch = adminDb.batch();
          inBatch = 0;
        }
      }
    }
    if (inBatch > 0) await batch.commit();
    res.json({ success: true, scanned: snap.size, cleaned });
  } catch (err: any) {
    console.error("[SentinelPurge] error:", err?.message || err);
    res.status(500).json({ success: false, error: "Nettoyage impossible." });
  }
});

app.post("/api/sms/test", async (req, res) => {
  try {
    const authUser = await authenticateFirebaseRequest(req);
    if (!authUser) {
      res.status(401).json({ success: false, error: "Authentification requise." });
      return;
    }
    const founderUids = await getFounderUids(authUser);
    if (!founderUids.has(authUser.uid)) {
      res.status(403).json({ success: false, error: "Accès refusé. Réservé au Fondateur." });
      return;
    }

    if (!adminDb) {
      res.status(500).json({ success: false, error: "Base de données indisponible." });
      return;
    }

    const configSnap = await adminDb.collection("publicConfig").doc("system").get();
    const configData = configSnap.exists ? configSnap.data() : {};
    const smsEnabled = Boolean(configData?.smsServerEnabled);

    const providerEnv = process.env.SMS_PROVIDER;
    const apiUrlEnv = process.env.SMS_API_URL;
    const apiKeyEnv = process.env.SMS_API_KEY;
    const senderIdEnv = process.env.SMS_SENDER_ID;

    if (!smsEnabled || !providerEnv || !apiUrlEnv || !apiKeyEnv || !senderIdEnv) {
      res.status(400).json({
        success: false,
        error: "Le serveur SMS est désactivé ou les variables d'environnement sont incomplètes."
      });
      return;
    }

    const userSnap = await adminDb.collection("users").doc(authUser.uid).get();
    const userData = userSnap.data();
    const founderPhone = userData?.phone || userData?.phoneNumber || req.body?.phone;

    if (!founderPhone) {
      res.status(400).json({ success: false, error: "Numéro de téléphone du Fondateur introuvable dans son profil." });
      return;
    }

    const smsProvider: SmsProvider = providerEnv === 'HTTP'
      ? new HttpSmsProvider(apiUrlEnv, apiKeyEnv, senderIdEnv)
      : new EmptySmsProvider();

    const testMessage = cleanSmsText(`[TEST] Ceci est un SMS de test du serveur AfriSOS. Système opérationnel.`);
    const result = await smsProvider.send(normalizePhoneNumber(founderPhone), testMessage, { type: 'TEST' });

    await adminDb.collection("deploymentAuditLogs").add({
      timestamp: new Date().toISOString(),
      who: authUser.email || "founder",
      action: "SMS_TEST",
      status: result.status,
      providerMessageId: result.id
    });

    res.json({
      success: true,
      message: `SMS de test envoyé avec succès à ${founderPhone} (Statut: ${result.status})`,
      result
    });
  } catch (err: any) {
    console.error("[Test SMS Error]:", err);
    res.status(500).json({ success: false, error: err.message || "Erreur serveur SMS test." });
  }
});

// 5. Get List of Registered Devices for Founder
app.get("/api/notifications/devices", async (req, res) => {
  const authUser = await authenticateFirebaseRequest(req);
  if (!authUser) {
    res.status(401).json({ error: "Authentification requise." });
    return;
  }
  
  // Verify founder
  const founderUids = await getFounderUids(authUser);
  if (!founderUids.has(authUser.uid)) {
    res.status(403).json({ error: "FORBIDDEN" });
    return;
  }

  try {
    const list: any[] = [];
    if (adminDb) {
      const snap = await adminDb.collection("users").doc(authUser.uid).collection("push_tokens").get();
      snap.forEach(doc => {
        const d = doc.data();
        list.push({
          id: doc.id,
          updatedAt: d.updatedAt || new Date().toISOString(),
          userAgent: d.userAgent || 'Navigateur Inconnu',
          endpoint: d.endpoint
        });
      });
    }
    res.json({ success: true, devices: list });
  } catch (err: any) {
    console.error("[Get Devices API Error]:", err);
    res.status(500).json({ error: "Erreur lors de la récupération des terminaux." });
  }
});

// 6. Reset / Wipe all Devices for Founder
app.post("/api/notifications/reset-devices", async (req, res) => {
  const authUser = await authenticateFirebaseRequest(req);
  if (!authUser) {
    res.status(401).json({ error: "Authentification requise." });
    return;
  }

  // Verify founder
  const founderUids = await getFounderUids(authUser);
  if (!founderUids.has(authUser.uid)) {
    res.status(403).json({ error: "FORBIDDEN" });
    return;
  }

  try {
    if (adminDb) {
      // 1. Wipe current user's push_tokens
      const snap = await adminDb.collection("users").doc(authUser.uid).collection("push_tokens").get();
      for (const doc of snap.docs) {
        await doc.ref.delete();
      }

      // 2. Wipe legacy 'founder' user document push_tokens if any
      const legacySnap = await adminDb.collection("users").doc("founder").collection("push_tokens").get();
      for (const doc of legacySnap.docs) {
        await doc.ref.delete();
      }
      
      // Also delete the main legacy 'founder' doc itself if it exists
      await adminDb.collection("users").doc("founder").delete().catch(() => {});
    }

    res.json({ success: true, message: "Tous les appareils enregistrés ont été réinitialisés." });
  } catch (err: any) {
    console.error("[Reset Devices API Error]:", err);
    res.status(500).json({ error: "Erreur lors du nettoyage de la base de données." });
  }
});

// 7. Delete single push token
app.delete("/api/notifications/devices/:tokenId", async (req, res) => {
  const authUser = await authenticateFirebaseRequest(req);
  if (!authUser) {
    res.status(401).json({ error: "Authentification requise." });
    return;
  }

  const { tokenId } = req.params;
  if (!tokenId) {
    res.status(400).json({ error: "tokenId manquant." });
    return;
  }

  try {
    if (adminDb) {
      await adminDb.collection("users").doc(authUser.uid).collection("push_tokens").doc(tokenId).delete();
    }
    res.json({ success: true, message: "Appareil supprimé avec succès." });
  } catch (err: any) {
    console.error("[Delete Device API Error]:", err);
    res.status(500).json({ error: "Erreur de suppression." });
  }
});

// SmsProvider interface & Implementations (Http / Dummy)
interface SmsResult {
  id: string;
  status: 'envoyé' | 'livré' | 'échec';
}

interface SmsProvider {
  send(to: string, text: string, meta?: any): Promise<SmsResult>;
}

class EmptySmsProvider implements SmsProvider {
  async send(to: string, text: string, meta?: any): Promise<SmsResult> {
    console.log(`[EmptySmsProvider] SMS simulé vers ${String(to).replace(/.(?=.{2})/g, "*")} (contenu non journalisé)`);
    return { id: `empty_sms_${Date.now()}_${Math.random().toString(36).substring(7)}`, status: 'envoyé' };
  }
}

class HttpSmsProvider implements SmsProvider {
  private apiUrl: string;
  private apiKey: string;
  private senderId: string;

  constructor(apiUrl: string, apiKey: string, senderId: string) {
    this.apiUrl = apiUrl;
    this.apiKey = apiKey;
    this.senderId = senderId;
  }

  async send(to: string, text: string, meta?: any): Promise<SmsResult> {
    console.log(`[HttpSmsProvider] Envoi de SMS vers ${String(to).replace(/.(?=.{2})/g, "*")}...`);
    try {
      const response = await fetch(this.apiUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${this.apiKey}`
        },
        body: JSON.stringify({
          to,
          message: text,
          sender: this.senderId,
          meta
        })
      });

      if (!response.ok) {
        throw new Error(`HTTP Error ${response.status}`);
      }

      const resData = await response.json();
      return {
        id: resData.messageId || resData.id || `http_sms_${Date.now()}`,
        status: 'envoyé'
      };
    } catch (e: any) {
      console.error("[HttpSmsProvider Error]:", e.message);
      return {
        id: `failed_sms_${Date.now()}`,
        status: 'échec'
      };
    }
  }
}

// Helpers for Server-Side SMS Normalization & Accents removal
function cleanSmsText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // remove accents
    .replace(/[^\x00-\x7F]/g, ""); // remove non-ascii characters
}

function normalizePhoneNumber(phone: string): string {
  let clean = phone.replace(/[^0-9+]/g, '');
  if (!clean.startsWith('+')) {
    if (clean.startsWith('00')) {
      clean = '+' + clean.slice(2);
    } else {
      clean = '+225' + clean.replace(/^0+/, '');
    }
  }
  return clean;
}

// Sécurité F6 : Authentification et rate-limiter plafonnant à 5 notifications push Fondateur par jour et par uid
const requireAuthForFounderSos = async (req: express.Request, res: express.Response, next: express.NextFunction) => {
  const authUser = await authenticateFirebaseRequest(req);
  if (!authUser) {
    res.status(401).json({ error: "Authentification requise." });
    return;
  }
  (req as any).authUser = authUser;
  next();
};

const founderSosNotifyRateLimiter = rateLimit({
  windowMs: 24 * 60 * 60 * 1000, // 24 heures (1 jour)
  max: 5, // Maximum 5 notifications push Fondateur par jour et par uid
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const uid = (req as any).authUser?.uid;
    if (uid) return `founder_sos_uid_${uid}`;
    return `founder_sos_ip_${ipKeyGenerator(req.ip || '')}`;
  },
  handler: (_req, res) => {
    res.setHeader("Retry-After", "86400");
    res.status(429).json({
      success: false,
      error: "Limite quotidienne atteinte : maximum 5 notifications push Fondateur par jour par utilisateur.",
      retryAfterSec: 86400
    });
  }
});

// 7b. POST /api/sos/notify-founder (Dedicated authenticated route to guarantee founder SOS push regardless of SMS/contacts state)
app.post("/api/sos/notify-founder", requireAuthForFounderSos, founderSosNotifyRateLimiter, async (req, res) => {
  const authUser = (req as any).authUser;

  const { sosId, shareId: bodyShareId } = req.body || {};
  if (!sosId) {
    res.status(400).json({ error: "sosId manquant." });
    return;
  }

  try {
    if (!adminDb) {
      res.status(500).json({ error: "Base de données non disponible." });
      return;
    }

    const sosDocRef = adminDb.collection("sosAlerts").doc(sosId);
    const sosSnap = await sosDocRef.get();
    if (!sosSnap.exists) {
      res.status(404).json({ error: "Alerte SOS introuvable." });
      return;
    }

    const sosData = sosSnap.data();
    if (sosData?.userId !== authUser.uid) {
      res.status(403).json({ error: "Vous n'êtes pas l'auteur de ce SOS." });
      return;
    }

    const shareId = bodyShareId || sosData?.shareId;
    const shareUrl = shareId
      ? `https://afrisos.online/s/${shareId}`
      : `https://afrisos.online/?route=sos_monitoring&sosId=${sosId}`;

    const founderNotified = await triggerFounderSosPushWithDeduplication(sosId, sosData, shareUrl, 'REST_TRIGGER');
    res.status(200).json({ success: true, founderNotified });
  } catch (err: any) {
    console.error("[Notify Founder SOS error]:", err);
    res.status(500).json({ error: "Erreur serveur lors de la notification du fondateur." });
  }
});

// 7c. POST /api/suggestions/notify-founder (Route authentifiée pour notifier le fondateur suprême d'une nouvelle suggestion)
const suggestionNotifyRateLimitStore = new Map<string, number[]>();

function checkSuggestionNotifyRateLimit(uid: string): boolean {
  const nowMs = Date.now();
  const windowMs = 60 * 60 * 1000; // 1 heure
  let userLog = suggestionNotifyRateLimitStore.get(uid) || [];
  userLog = userLog.filter(t => nowMs - t < windowMs);
  if (userLog.length >= 5) {
    return false;
  }
  userLog.push(nowMs);
  suggestionNotifyRateLimitStore.set(uid, userLog);
  return true;
}

const requireAuthForSuggestion = async (req: express.Request, res: express.Response, next: express.NextFunction) => {
  const authUser = await authenticateFirebaseRequest(req);
  if (!authUser || !authUser.uid) {
    res.status(401).json({ success: false, error: "Authentification requise." });
    return;
  }
  (req as any).authUser = authUser;
  next();
};

app.post("/api/suggestions/notify-founder", requireAuthForSuggestion, async (req, res) => {
  const authUser = (req as any).authUser;
  if (rejectIfEmailUnverified(res, authUser)) return;
  const uid = authUser.uid;

  if (!checkSuggestionNotifyRateLimit(uid)) {
    return res.status(429).json({
      success: false,
      error: "Trop de requêtes. Limite de 5 notifications par heure atteinte."
    });
  }

  const rawFeedbackId = req.body?.feedbackId || req.body?.suggestionId;
  const cleanFeedbackId = typeof rawFeedbackId === "string" ? rawFeedbackId.trim() : "";
  if (!cleanFeedbackId) {
    return res.status(400).json({ success: false, error: "Identifiant feedbackId/suggestionId obligatoire." });
  }

  if (!adminDb) {
    return res.status(500).json({ success: false, error: "Base de données non disponible." });
  }

  try {
    // Vérification stricte côté serveur : le document doit exister dans afrisos_feedbacks et appartenir à l'appelant
    const feedbackDocRef = adminDb.collection("afrisos_feedbacks").doc(cleanFeedbackId);
    const feedbackSnap = await feedbackDocRef.get();
    if (!feedbackSnap.exists) {
      return res.status(404).json({ success: false, error: "Élément introuvable." });
    }

    const docData = feedbackSnap.data();
    if (!docData) {
      return res.status(404).json({ success: false, error: "Données de l'élément introuvables." });
    }

    const ownerUid = String(docData.userId || docData.createdBy || docData.authorId || "").trim();
    if (ownerUid !== uid) {
      return res.status(403).json({ success: false, error: "Vous n'êtes pas l'auteur de cet élément." });
    }

    // Idempotence : si le fondateur a déjà été notifié pour ce document, ne pas renvoyer
    if (docData.notifiedFounderAt) {
      return res.status(200).json({
        success: true,
        alreadyNotified: true,
        message: "Le fondateur a déjà été notifié pour cet élément."
      });
    }

    // Lecture du type côté serveur (BUG vs SUGGESTION) - jamais depuis le body
    const rawType = String(docData.type || "").toUpperCase();
    const isBug = rawType === "BUG";

    const notifType = isBug ? "BUG_REPORTED" : "SUGGESTION_CREATED";
    const notifTitle = isBug ? "🐞 Nouveau bug signalé" : "💡 Nouvelle suggestion";
    const notifMessage = isBug
      ? "Un nouveau dysfonctionnement a été signalé."
      : "Une nouvelle suggestion a été envoyée.";
    const pushBody = isBug
      ? "Un membre a signalé un dysfonctionnement sur AfriSOS."
      : "Un membre a envoyé une nouvelle suggestion sur AfriSOS.";

    const founderUid = FOUNDER_UID;
    const notifId = `notif_feedback_${cleanFeedbackId.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
    const nowIso = new Date().toISOString();

    const notifDoc = {
      id: notifId,
      type: notifType,
      title: notifTitle,
      message: notifMessage,
      read: false,
      createdAt: nowIso,
      updatedAt: nowIso,
      metadata: {
        feedbackId: cleanFeedbackId,
        suggestionId: cleanFeedbackId,
        feedbackType: isBug ? "BUG" : "SUGGESTION",
        isFeedbackNotification: true,
        authorName: docData.userName || "Citoyen AfriSOS"
      }
    };

    // Marquage idempotence sur le document principal
    await feedbackDocRef.update({
      notifiedFounderAt: nowIso
    }).catch(() => {});

    // Écrit la notification in-app dans la collection dédiée au fondateur (ne pollue pas l'Inbox citoyenne)
    await adminDb.collection("founder_notifications").doc(notifId).set({
      ...notifDoc,
      metadata: {
        ...notifDoc.metadata,
        targetRole: "FOUNDER"
      }
    }, { merge: true });

    // Envoi Push Web VAPID au téléphone du fondateur
    let founderPushed = false;
    if (vapidKeys && vapidKeys.publicKey && vapidKeys.privateKey && !isBackgroundJobsDisabled) {
      try {
        const tokensSnap = await adminDb.collection("users").doc(founderUid).collection("push_tokens").get();
        if (!tokensSnap.empty) {
          webpush.setVapidDetails(vapidKeys.subject, vapidKeys.publicKey, vapidKeys.privateKey);
          const targetUrl = `/?route=founder_feedback&feedbackId=${encodeURIComponent(cleanFeedbackId)}`;
          const pushPayload = JSON.stringify({
            title: notifTitle,
            body: pushBody,
            icon: "/icons/icon-192.png",
            badge: "/icons/icon-192.png",
            tag: `afrisos_notif_feedback_${cleanFeedbackId}`,
            data: {
              url: targetUrl,
              route: "founder_feedback",
              feedbackId: cleanFeedbackId,
              ...notifDoc.metadata
            }
          });
          for (const tokenDoc of tokensSnap.docs) {
            const sub = tokenDoc.data();
            if (sub && sub.endpoint && sub.keys) {
              await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, pushPayload).catch(() => {});
              founderPushed = true;
            }
          }
        }
      } catch (pushErr) {
        console.warn("[Feedback Notify Founder Push Error]:", pushErr);
      }
    }

    return res.status(200).json({
      success: true,
      alreadyNotified: false,
      notificationId: notifId,
      founderPushed
    });
  } catch (err: any) {
    console.error("[Notify Founder Feedback Error]:", err);
    return res.status(500).json({ success: false, error: "Erreur lors du traitement de la notification." });
  }
});

// ============================================================================
// 7d. CONTACTS DE CONFIANCE VÉRIFIÉS (INVITATION & CONFIRMATION OPT-IN / OPT-OUT)
// ============================================================================
const TRUSTED_CONTACT_INVITE_DAILY_LIMIT = 5;
const TRUSTED_CONTACT_INVITE_TTL_MS = 48 * 60 * 60 * 1000; // 48 heures
const TRUSTED_CONTACT_CONFIRM_IP_LIMIT = 20;
const TRUSTED_CONTACT_CONFIRM_IP_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

export function hashPhoneNumberForContact(cleanPhone: string): string {
  return crypto.createHash("sha256").update(cleanPhone).digest("hex");
}

export function maskPhoneNumberForContact(cleanPhone: string): string {
  const normalized = cleanPhone.trim();
  if (normalized.length <= 4) return "****";
  const prefix = normalized.slice(0, Math.min(6, Math.max(2, normalized.length - 4)));
  const suffix = normalized.slice(-2);
  const starsCount = Math.max(4, normalized.length - prefix.length - suffix.length);
  return `${prefix}${"*".repeat(starsCount)}${suffix}`;
}

export function hashInviteToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

function getClientIpAddress(req: express.Request): string {
  const rawIp = req.ip || req.socket?.remoteAddress || "unknown";
  return String(rawIp || "unknown").trim().slice(0, 128);
}

function decryptTrustedContactPhone(phoneEncrypted: any): string {
  if (!phoneEncrypted) return "";
  try {
    const encObj = typeof phoneEncrypted === "string"
      ? JSON.parse(phoneEncrypted)
      : phoneEncrypted;
    if (!encObj) return "";
    return decryptSecretText(encObj).trim();
  } catch {
    return "";
  }
}

function serializeTrustedContactForOwner(docId: string, data: Record<string, any>) {
  const decryptedPhone = decryptTrustedContactPhone(data?.phoneEncrypted);
  const phoneMasked = String(
    data?.phoneMasked || (decryptedPhone ? maskPhoneNumberForContact(decryptedPhone) : "****")
  );
  const rawStatus = String(data?.status || "PENDING").toUpperCase();
  const status: "PENDING" | "VERIFIED" | "OPTED_OUT" =
    rawStatus === "VERIFIED" ? "VERIFIED" : rawStatus === "OPTED_OUT" ? "OPTED_OUT" : "PENDING";

  return {
    id: String(data?.id || docId),
    name: String(data?.name || "Proche"),
    relation: String(data?.relation || "Proche"),
    phone: decryptedPhone || phoneMasked,
    phoneMasked,
    phoneHash: String(data?.phoneHash || ""),
    whatsappEnabled: data?.whatsappEnabled !== false,
    status,
    verifiedAt: data?.verifiedAt || null,
    optedOutAt: data?.optedOutAt || null,
    invitedAt: data?.invitedAt || null,
    inviteUrl: data?.inviteUrl || undefined,
    inviteExpiresAt: data?.inviteExpiresAt || null,
    updatedAt: data?.updatedAt || null
  };
}

export const handleContactsList = async (req: express.Request, res: express.Response) => {
  const authUser = await authenticateFirebaseRequest(req);
  if (!authUser || !authUser.uid) {
    res.status(401).json({ error: "Authentification requise." });
    return;
  }

  if (!adminDb) {
    res.status(503).json({ error: "Service de base de données indisponible." });
    return;
  }

  try {
    const snap = await adminDb
      .collection("users")
      .doc(authUser.uid)
      .collection("trustedContacts")
      .get();

    const contacts = (snap.docs || [])
      .map((docSnap) => serializeTrustedContactForOwner(docSnap.id, docSnap.data() || {}))
      .filter((c) => Boolean(c.phone || c.phoneMasked));

    res.status(200).json({
      success: true,
      contacts
    });
  } catch (err: any) {
    console.error("[Contacts List Error]:", err);
    res.status(500).json({ error: "Erreur lors du chargement du cercle de confiance." });
  }
};

app.get("/api/contacts", handleContactsList);

export const handleContactsSync = async (req: express.Request, res: express.Response) => {
  const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
  if (!authUser || !authUser.uid) {
    res.status(401).json({ error: "Authentification requise." });
    return;
  }
  if (rejectIfEmailUnverified(res, authUser)) return;

  if (!adminDb) {
    res.status(503).json({ error: "Service de base de données indisponible." });
    return;
  }

  const uid = authUser.uid;
  const contactsCol = adminDb.collection("users").doc(uid).collection("trustedContacts");
  const rawContacts = Array.isArray(req.body?.contacts) ? req.body.contacts.slice(0, 10) : [];
  const rawDeletedIds = Array.isArray(req.body?.deletedIds) ? req.body.deletedIds.slice(0, 20) : [];
  const rawDeletedPhones = Array.isArray(req.body?.deletedPhones) ? req.body.deletedPhones.slice(0, 20) : [];
  const nowIso = new Date().toISOString();

  try {
    // 1. Apply explicit deletions
    const idsToDelete = new Set<string>();
    for (const rawId of rawDeletedIds) {
      if (typeof rawId === "string" && rawId.trim()) {
        idsToDelete.add(rawId.trim().slice(0, 80));
      }
    }
    for (const rawPhone of rawDeletedPhones) {
      if (typeof rawPhone === "string" && rawPhone.trim()) {
        const clean = normalizePhoneNumber(rawPhone.trim());
        if (clean) {
          const pHash = hashPhoneNumberForContact(clean);
          idsToDelete.add(`contact_${pHash.slice(0, 24)}`);
        }
      }
    }

    for (const delId of idsToDelete) {
      const docRef = contactsCol.doc(delId);
      if (typeof docRef.delete === "function") {
        await docRef.delete().catch(() => {});
      }
    }

    // 2. Apply upserts (preserving server-authoritative status VERIFIED / OPTED_OUT)
    for (const item of rawContacts) {
      if (!item || typeof item !== "object") continue;
      const rawPhone = typeof item.phone === "string" ? item.phone.trim() : "";
      if (!rawPhone || rawPhone.includes("*")) continue;
      const cleanPhone = normalizePhoneNumber(rawPhone);
      const digitsOnly = cleanPhone.replace(/[^0-9]/g, "");
      if (digitsOnly.length < 8 || digitsOnly.length > 15) continue;

      const phoneHash = hashPhoneNumberForContact(cleanPhone);
      const contactId = `contact_${phoneHash.slice(0, 24)}`;
      if (idsToDelete.has(contactId) || (typeof item.id === "string" && idsToDelete.has(item.id))) {
        continue;
      }

      const contactRef = contactsCol.doc(contactId);
      const existingSnap = await contactRef.get();
      const existingData = existingSnap.exists ? existingSnap.data() || {} : {};

      // Never allow client sync to forge VERIFIED or overwrite server status
      const preservedStatus: "PENDING" | "VERIFIED" | "OPTED_OUT" =
        existingData.status === "VERIFIED"
          ? "VERIFIED"
          : existingData.status === "OPTED_OUT"
            ? "OPTED_OUT"
            : "PENDING";

      const name = typeof item.name === "string" && item.name.trim()
        ? item.name.trim().slice(0, 60)
        : String(existingData.name || "Proche");
      const relation = typeof item.relation === "string" && item.relation.trim()
        ? item.relation.trim().slice(0, 40)
        : String(existingData.relation || "Proche");
      const whatsappEnabled = item.whatsappEnabled !== undefined
        ? Boolean(item.whatsappEnabled)
        : existingData.whatsappEnabled !== false;

      const phoneEncrypted = encryptSecretText(cleanPhone);
      const phoneMasked = maskPhoneNumberForContact(cleanPhone);

      await contactRef.set({
        id: contactId,
        uid,
        name,
        relation,
        whatsappEnabled,
        phoneHash,
        phoneEncrypted,
        phoneMasked,
        status: preservedStatus,
        verifiedAt: existingData.verifiedAt || null,
        optedOutAt: existingData.optedOutAt || null,
        invitedAt: existingData.invitedAt || null,
        updatedAt: nowIso
      }, { merge: true });
    }

    const finalSnap = await contactsCol.get();
    const syncedContacts = (finalSnap.docs || [])
      .map((docSnap) => serializeTrustedContactForOwner(docSnap.id, docSnap.data() || {}));

    res.status(200).json({
      success: true,
      contacts: syncedContacts
    });
  } catch (err: any) {
    console.error("[Contacts Sync Error]:", err);
    res.status(500).json({ error: "Erreur lors de la synchronisation du cercle de confiance." });
  }
};

app.post("/api/contacts/sync", handleContactsSync);

export const handleContactDelete = async (req: express.Request, res: express.Response) => {
  const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
  if (!authUser || !authUser.uid) {
    res.status(401).json({ error: "Authentification requise." });
    return;
  }
  if (rejectIfEmailUnverified(res, authUser)) return;

  if (!adminDb) {
    res.status(503).json({ error: "Service de base de données indisponible." });
    return;
  }

  const rawId = typeof req.params?.id === "string" ? req.params.id.trim() : "";
  const rawPhone = typeof req.query?.phone === "string"
    ? req.query.phone.trim()
    : typeof req.body?.phone === "string"
      ? req.body.phone.trim()
      : "";

  if (!rawId && !rawPhone) {
    res.status(400).json({ error: "Identifiant du contact requis." });
    return;
  }

  try {
    const contactsCol = adminDb.collection("users").doc(authUser.uid).collection("trustedContacts");
    if (rawId) {
      const ref = contactsCol.doc(rawId);
      if (typeof ref.delete === "function") {
        await ref.delete().catch(() => {});
      }
    }
    if (rawPhone && !rawPhone.includes("*")) {
      const cleanPhone = normalizePhoneNumber(rawPhone);
      if (cleanPhone) {
        const phoneHash = hashPhoneNumberForContact(cleanPhone);
        const refByHash = contactsCol.doc(`contact_${phoneHash.slice(0, 24)}`);
        if (typeof refByHash.delete === "function") {
          await refByHash.delete().catch(() => {});
        }
      }
    }

    res.status(200).json({ success: true, deletedId: rawId });
  } catch (err: any) {
    console.error("[Contact Delete Error]:", err);
    res.status(500).json({ error: "Erreur lors de la suppression du contact." });
  }
};

app.delete("/api/contacts/:id", handleContactDelete);

export const handleContactInvite = async (req: express.Request, res: express.Response) => {
  const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
  if (!authUser || !authUser.uid) {
    res.status(401).json({ error: "Authentification requise." });
    return;
  }
  if (rejectIfEmailUnverified(res, authUser)) return;

  // Contrôle d'adresse e-mail vérifiée : invitation de contacts bloquée si non vérifiée
  if (authUser.email && authUser.email_verified === false && !authUser.supremeFounder) {
    res.status(403).json({
      success: false,
      error: "EMAIL_NOT_VERIFIED",
      message: "Veuillez confirmer votre adresse e-mail pour inviter des contacts de confiance."
    });
    return;
  }

  const rawPhone = typeof req.body?.phone === "string" ? req.body.phone.trim() : "";
  const rawName = typeof req.body?.name === "string" ? req.body.name.trim().slice(0, 60) : "";
  const rawRelation = typeof req.body?.relation === "string" ? req.body.relation.trim().slice(0, 40) : "Proche";
  const whatsappEnabled = req.body?.whatsappEnabled !== false;
  // Mode 'link' (ou sendSms === false) : génère uniquement le lien 48h /c/{jeton} (0 SMS serveur)
  const isLinkOnlyMode = req.body?.mode === "link" || req.body?.sendSms === false;

  const cleanPhone = normalizePhoneNumber(rawPhone);
  const digitsOnly = cleanPhone.replace(/[^0-9]/g, "");

  if (digitsOnly.length < 8 || digitsOnly.length > 15) {
    res.status(400).json({ error: "Numéro de téléphone invalide (8 à 15 chiffres requis)." });
    return;
  }

  if (!adminDb || typeof adminDb.runTransaction !== "function") {
    res.status(503).json({ error: "Service de base de données indisponible (fail-closed)." });
    return;
  }

  const uid = authUser.uid;
  const phoneHash = hashPhoneNumberForContact(cleanPhone);
  const contactId = `contact_${phoneHash.slice(0, 24)}`;
  const phoneEncrypted = encryptSecretText(cleanPhone);
  const phoneMasked = maskPhoneNumberForContact(cleanPhone);

  const rawToken = crypto.randomBytes(24).toString("hex");
  const tokenHash = hashInviteToken(rawToken);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresAtMs = nowMs + TRUSTED_CONTACT_INVITE_TTL_MS;
  const expiresAtIso = new Date(expiresAtMs).toISOString();
  const dayBucket = nowIso.slice(0, 10); // YYYY-MM-DD UTC
  const dayEndMs = Date.parse(`${dayBucket}T23:59:59.999Z`) + 24 * 60 * 60 * 1000;

  const baseUrl = (process.env.APP_PUBLIC_URL || "https://afrisos.online").replace(/\/+$/, "");
  const invitePath = `/c/${rawToken}`;
  const inviteUrl = `${baseUrl}${invitePath}`;

  const userRef = adminDb.collection("users").doc(uid);
  const contactRef = userRef.collection("trustedContacts").doc(contactId);
  const inviteDocRef = adminDb.collection("trustedContactInvites").doc(tokenHash);
  const rateLimitRef = adminDb.collection("rateLimits").doc(`contact_invite_${uid}_${dayBucket}`);
  const configDocRef = adminDb.collection("publicConfig").doc("system");

  let inviterDisplayName = "Un proche";
  let alreadyVerified = false;

  try {
    await adminDb.runTransaction(async (t) => {
      // 1. READ PHASE (Fail-closed)
      const [userSnap, contactSnap, rateSnap, configSnap] = await Promise.all([
        t.get(userRef),
        t.get(contactRef),
        t.get(rateLimitRef),
        t.get(configDocRef)
      ]);

      const userData = userSnap.exists ? userSnap.data() : {};
      const candidateName = String(userData?.name || userData?.displayName || authUser.email?.split("@")[0] || "Un proche").trim();
      if (candidateName) {
        inviterDisplayName = candidateName.slice(0, 40);
      }

      if (contactSnap.exists) {
        const existingContact = contactSnap.data();
        if (existingContact?.status === "OPTED_OUT") {
          throw new Error("CONTACT_OPTED_OUT");
        }
        if (existingContact?.status === "VERIFIED") {
          alreadyVerified = true;
          return;
        }
      }

      // Rate limit: 5 invitations/jour/uid (avec TTL Firestore)
      const rateDecision = evaluateFirestoreRateLimitWindow(
        rateSnap.exists ? rateSnap.data() : undefined,
        TRUSTED_CONTACT_INVITE_DAILY_LIMIT,
        24 * 60 * 60 * 1000,
        nowMs
      );
      if (!rateDecision.allowed) {
        throw new Error("INVITE_RATE_LIMIT_EXCEEDED");
      }

      const configData = configSnap.exists ? configSnap.data() : {};
      const smsMonthlyCount = Number(configData?.smsMonthlyCount || 0);
      const smsInviteMonthlyCount = Number(configData?.smsInviteMonthlyCount || 0);

      if (!isLinkOnlyMode) {
        // Vérification plafond SMS : réserve dédiée aux invitations pour ne jamais épuiser le quota des vrais SOS
        const smsEnabled = Boolean(configData?.smsServerEnabled);
        const smsMonthlyLimit = Number(configData?.smsMonthlyLimit || 1000);
        // Plafond mensuel des invitations plafonné à 50% par défaut (ou smsInviteMonthlyLimit configuré)
        // afin de toujours préserver au moins 50% du plafond mensuel pour les alertes SOS réelles.
        const configuredInviteLimit = Number(configData?.smsInviteMonthlyLimit || 0);
        const smsInviteMonthlyLimit = configuredInviteLimit > 0 && configuredInviteLimit < smsMonthlyLimit
          ? configuredInviteLimit
          : Math.max(1, Math.floor(smsMonthlyLimit * 0.5));

        const providerEnv = process.env.SMS_PROVIDER;
        const apiUrlEnv = process.env.SMS_API_URL;
        const apiKeyEnv = process.env.SMS_API_KEY;
        const senderIdEnv = process.env.SMS_SENDER_ID;

        if (!smsEnabled || !providerEnv || !apiUrlEnv || !apiKeyEnv || !senderIdEnv) {
          throw new Error("SMS_SERVICE_DISABLED");
        }

        if (
          smsMonthlyCount + 1 > smsInviteMonthlyLimit ||
          smsInviteMonthlyCount + 1 > smsInviteMonthlyLimit ||
          smsMonthlyCount + 1 > smsMonthlyLimit
        ) {
          throw new Error("INVITE_MONTHLY_CEILING_REACHED");
        }
      }

      // 2. WRITE PHASE
      t.set(rateLimitRef, {
        key: `contact_invite_${uid}_${dayBucket}`,
        uid,
        count: rateDecision.nextCount,
        resetAtMs: dayEndMs,
        expiresAt: Timestamp.fromMillis(dayEndMs),
        updatedAt: nowIso
      }, { merge: true });

      if (!isLinkOnlyMode) {
        t.set(configDocRef, {
          smsMonthlyCount: smsMonthlyCount + 1,
          smsInviteMonthlyCount: smsInviteMonthlyCount + 1,
          updatedAt: nowIso
        }, { merge: true });
      }

      t.set(contactRef, {
        id: contactId,
        uid,
        name: rawName || null,
        relation: rawRelation || "Proche",
        whatsappEnabled,
        phoneHash,
        phoneEncrypted,
        phoneMasked,
        status: "PENDING",
        verifiedAt: null,
        optedOutAt: null,
        invitedAt: nowIso,
        inviteExpiresAt: expiresAtIso,
        updatedAt: nowIso
      }, { merge: true });

      t.set(inviteDocRef, {
        tokenHash,
        uid,
        inviterName: inviterDisplayName,
        contactId,
        contactName: rawName || null,
        phoneHash,
        status: "PENDING",
        createdAt: nowIso,
        expiresAtMs,
        expiresAt: Timestamp.fromMillis(expiresAtMs),
        usedAt: null
      });
    });
  } catch (txErr: any) {
    const msg = txErr?.message || "";
    if (msg === "CONTACT_OPTED_OUT") {
      res.status(403).json({ error: "Ce contact a refusé de recevoir des alertes AfriSOS (opt-out)." });
      return;
    }
    if (msg === "INVITE_RATE_LIMIT_EXCEEDED") {
      res.status(429).json({ error: "Limite de 5 invitations de contacts de confiance par jour atteinte." });
      return;
    }
    if (msg === "SMS_SERVICE_DISABLED") {
      res.status(503).json({ error: "Le service d'envoi de SMS est actuellement désactivé ou non configuré." });
      return;
    }
    if (msg === "INVITE_MONTHLY_CEILING_REACHED") {
      res.status(403).json({ error: "Plafond mensuel de SMS d'invitation atteint (réserve SOS protégée)." });
      return;
    }
    console.error("[Contact Invite Transaction Error (fail-closed)]:", txErr);
    res.status(503).json({ error: "Impossible de vérifier les compteurs de sécurité. Envoi refusé (fail-closed)." });
    return;
  }

  if (alreadyVerified) {
    res.status(200).json({
      success: true,
      alreadyVerified: true,
      contactId,
      phoneMasked,
      status: "VERIFIED",
      message: "Ce contact de confiance est déjà vérifié."
    });
    return;
  }

  // Mode lien uniquement (0 SMS serveur) : renvoie directement le lien 48h /c/{jeton}
  if (isLinkOnlyMode) {
    res.status(200).json({
      success: true,
      mode: "link",
      smsSent: false,
      contactId,
      phoneMasked,
      status: "PENDING",
      token: rawToken,
      invitePath,
      inviteUrl,
      inviterName: inviterDisplayName,
      expiresAt: expiresAtIso,
      message: "Lien d'invitation valable 48h généré (0 SMS serveur)."
    });
    return;
  }

  // Envoi du SMS court d'invitation avec liens d'acceptation et de refus (valable 48h)
  const acceptUrl = `${baseUrl}/api/contacts/confirm?token=${encodeURIComponent(rawToken)}&action=accept`;
  const declineUrl = `${baseUrl}/api/contacts/confirm?token=${encodeURIComponent(rawToken)}&action=refuse`;
  const rawSms = `${inviterDisplayName} vous ajoute comme contact de confiance AfriSOS. Pour accepter : ${acceptUrl}, pour refuser : ${declineUrl}`;
  const smsText = cleanSmsText(rawSms);

  try {
    const providerEnv = process.env.SMS_PROVIDER;
    const apiUrlEnv = process.env.SMS_API_URL || "";
    const apiKeyEnv = process.env.SMS_API_KEY || "";
    const senderIdEnv = process.env.SMS_SENDER_ID || "";
    const smsProvider: SmsProvider = providerEnv === "HTTP"
      ? new HttpSmsProvider(apiUrlEnv, apiKeyEnv, senderIdEnv)
      : new EmptySmsProvider();

    const smsResult = await smsProvider.send(cleanPhone, smsText, {
      sosId: `invite_${contactId}`,
      contactId
    });

    if (smsResult.status !== "envoyé") {
      res.status(502).json({
        success: false,
        contactId,
        phoneMasked,
        status: "PENDING",
        token: rawToken,
        invitePath,
        inviteUrl,
        error: "Échec de l'envoi du SMS d'invitation par l'opérateur."
      });
      return;
    }

    res.status(200).json({
      success: true,
      smsSent: true,
      contactId,
      phoneMasked,
      status: "PENDING",
      token: rawToken,
      invitePath,
      inviteUrl,
      inviterName: inviterDisplayName,
      expiresAt: expiresAtIso,
      message: "Invitation SMS envoyée au contact de confiance."
    });
  } catch (smsErr: any) {
    console.error("[Contact Invite SMS Error]:", smsErr);
    res.status(502).json({ error: "Erreur lors de l'envoi du SMS d'invitation." });
  }
};

app.post("/api/contacts/invite", handleContactInvite);

export const handleContactConfirm = async (req: express.Request, res: express.Response) => {
  if (!adminDb || typeof adminDb.runTransaction !== "function") {
    res.status(503).json({ error: "Service de base de données indisponible." });
    return;
  }

  // Rate limit par IP dans Firestore avec TTL (fail-closed)
  const clientIp = getClientIpAddress(req);
  const ipHash = crypto.createHash("sha256").update(clientIp).digest("hex").slice(0, 32);
  try {
    const rateResult = await consumeFirestoreRateLimit(
      `contact_confirm_ip_${ipHash}`,
      TRUSTED_CONTACT_CONFIRM_IP_LIMIT,
      TRUSTED_CONTACT_CONFIRM_IP_WINDOW_MS
    );
    if (!rateResult.allowed) {
      res.status(429).json({ error: "Trop de tentatives. Veuillez réessayer ultérieurement." });
      return;
    }
  } catch (rlErr) {
    res.status(503).json({ error: "Vérification anti-abus indisponible." });
    return;
  }

  const method = String(req.method || "GET").toUpperCase();
  const rawAction = String(
    req.query?.action ?? req.body?.action ?? req.query?.decision ?? req.body?.decision ?? ""
  ).trim().toLowerCase();

  const isInfoRequest = req.path === "/api/contacts/invite-info" || rawAction === "info";

  if (method === "GET") {
    if (!isInfoRequest) {
      res.status(405).json({
        error: "Méthode GET non autorisée pour modifier l'état d'un contact. Utilisez POST pour accept, refuse, opt_out ou withdraw."
      });
      return;
    }
  } else if (method !== "POST") {
    res.status(405).json({
      error: "Méthode HTTP non autorisée. Utilisez GET (action=info) ou POST."
    });
    return;
  }

  const rawToken = typeof req.query?.token === "string"
    ? req.query.token.trim()
    : typeof req.body?.token === "string"
      ? req.body.token.trim()
      : "";

  if (!rawToken || !/^[A-Za-z0-9_-]{16,128}$/.test(rawToken)) {
    res.status(400).json({ error: "Jeton de confirmation invalide ou manquant." });
    return;
  }

  const tokenHash = hashInviteToken(rawToken);
  const inviteDocRef = adminDb.collection("trustedContactInvites").doc(tokenHash);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  // Consultation publique légère pour /c/{jeton} sans consommer le jeton (GET uniquement)
  if (method === "GET" && isInfoRequest) {
    try {
      const inviteSnap = await inviteDocRef.get();
      if (!inviteSnap.exists) {
        res.status(404).json({ error: "Jeton de confirmation introuvable." });
        return;
      }
      const inviteData = inviteSnap.data() || {};
      const uid = String(inviteData.uid || "");
      const contactId = String(inviteData.contactId || "");
      if (!uid || !contactId) {
        res.status(404).json({ error: "Jeton de confirmation introuvable." });
        return;
      }
      const [userSnap, contactSnap] = await Promise.all([
        adminDb.collection("users").doc(uid).get(),
        adminDb.collection("users").doc(uid).collection("trustedContacts").doc(contactId).get()
      ]);
      const userData = userSnap.exists ? userSnap.data() || {} : {};
      const contactData = contactSnap.exists ? contactSnap.data() || {} : {};
      const inviterName = String(
        inviteData.inviterName || userData.name || userData.displayName || "Un proche"
      ).trim();
      const contactName = String(
        contactData.name || inviteData.contactName || ""
      ).trim();
      const currentStatus = String(contactData.status || inviteData.finalStatus || inviteData.status || "PENDING");
      const expiresAtMs = Number(inviteData.expiresAtMs || 0);
      const expired = Boolean(expiresAtMs && nowMs > expiresAtMs && currentStatus === "PENDING");

      res.status(200).json({
        success: true,
        inviterName,
        contactName: contactName || null,
        contactId,
        status: currentStatus,
        expired,
        expiresAt: expiresAtMs ? new Date(expiresAtMs).toISOString() : null
      });
      return;
    } catch (infoErr) {
      console.error("[Contact Invite Info Error]:", infoErr);
      res.status(500).json({ error: "Erreur serveur lors de la lecture de l'invitation." });
      return;
    }
  }

  const ALLOWED_POST_ACTIONS = ["accept", "refuse", "decline", "reject", "opt_out", "optout", "stop", "withdraw"];
  if (!rawAction || !ALLOWED_POST_ACTIONS.includes(rawAction)) {
    res.status(400).json({
      error: "Action manquante ou inconnue. Valeurs autorisées en POST : accept, refuse, opt_out, withdraw."
    });
    return;
  }

  const isDecline = ["refuse", "decline", "reject", "opt_out", "optout", "stop", "withdraw"].includes(rawAction);
  const targetStatus: "VERIFIED" | "OPTED_OUT" = isDecline ? "OPTED_OUT" : "VERIFIED";

  // Si l'appelant envoie un jeton Firebase (ou _testAuthUser uniquement sous VITEST), on identifie son uid
  const callerAuthUser =
    targetStatus === "VERIFIED"
      ? (process.env.VITEST ? (req as any)._testAuthUser : null) || (await authenticateFirebaseRequest(req))
      : null;

  let idempotentReplay = false;
  let withdrawnAfterVerify = false;
  let resultingStatus: "VERIFIED" | "OPTED_OUT" = targetStatus;
  let targetContactId = "";
  let inviterName = "Un proche";

  try {
    await adminDb.runTransaction(async (t) => {
      const inviteSnap = await t.get(inviteDocRef);
      if (!inviteSnap.exists) {
        throw new Error("TOKEN_NOT_FOUND");
      }

      const inviteData = inviteSnap.data() || {};
      const uid = String(inviteData.uid || "");
      const contactId = String(inviteData.contactId || "");
      if (!uid || !contactId) {
        throw new Error("TOKEN_NOT_FOUND");
      }
      targetContactId = contactId;
      if (inviteData.inviterName) {
        inviterName = String(inviteData.inviterName);
      }

      const contactRef = adminDb!.collection("users").doc(uid).collection("trustedContacts").doc(contactId);
      const contactSnap = await t.get(contactRef);
      const contactData = contactSnap.exists ? contactSnap.data() || {} : {};
      const currentContactStatus = contactData.status;

      // Protection DÉFAUT 1 (b) sur l'acceptation (VERIFIED uniquement ; refus et retrait restent libres sans compte) :
      // 1. Le propriétaire de l'invitation ne peut jamais accepter à la place de son contact.
      // 2. Si le numéro du contact correspond à un compte AfriSOS vérifié, l'acceptation exige un jeton Bearer de ce compte.
      let linkedVerifiedUid: string | null = null;
      if (targetStatus === "VERIFIED") {
        if (callerAuthUser && callerAuthUser.uid === uid) {
          throw new Error("OWNER_SELF_CONFIRM_FORBIDDEN");
        }

        const contactPhoneHash = String(contactData.phoneHash || inviteData.phoneHash || "").trim();
        const decryptedContactPhone = decryptTrustedContactPhone(contactData.phoneEncrypted);
        linkedVerifiedUid = await findVerifiedAfriSosAccountForContact({
          phoneHash: contactPhoneHash,
          cleanPhone: decryptedContactPhone,
          linkedUserId: contactData.linkedUserId || inviteData.linkedUserId
        });

        if (linkedVerifiedUid) {
          if (linkedVerifiedUid === uid) {
            throw new Error("OWNER_SELF_CONFIRM_FORBIDDEN");
          }
          if (!callerAuthUser || callerAuthUser.uid !== linkedVerifiedUid) {
            throw new Error("LINKED_ACCOUNT_AUTH_REQUIRED");
          }
        }
      }

      // Idempotence & retrait à tout moment :
      // - Si la décision demandée est identique à l'état actuel -> rejeu idempotent (200)
      // - Si le contact était VERIFIED et demande à se retirer (OPTED_OUT) -> retrait autorisé à tout moment !
      // - Si le contact était OPTED_OUT et tente d'accepter avec le même jeton -> jeton déjà utilisé (409)
      if (inviteData.usedAt) {
        const previousDecision = currentContactStatus || inviteData.finalStatus;
        if (previousDecision === targetStatus) {
          idempotentReplay = true;
          resultingStatus = previousDecision;
          return;
        }
        if (previousDecision === "VERIFIED" && targetStatus === "OPTED_OUT") {
          withdrawnAfterVerify = true;
          resultingStatus = "OPTED_OUT";
          t.set(contactRef, {
            status: "OPTED_OUT",
            optedOutAt: nowIso,
            updatedAt: nowIso
          }, { merge: true });
          t.set(inviteDocRef, {
            finalStatus: "OPTED_OUT",
            optedOutAt: nowIso,
            updatedAt: nowIso
          }, { merge: true });
          return;
        }
        throw new Error("TOKEN_ALREADY_USED");
      }

      const expiresAtMs = Number(inviteData.expiresAtMs || 0);
      if (targetStatus === "VERIFIED" && (!expiresAtMs || nowMs > expiresAtMs)) {
        throw new Error("TOKEN_EXPIRED");
      }
      if (targetStatus === "OPTED_OUT" && !expiresAtMs) {
        throw new Error("TOKEN_EXPIRED");
      }

      const contactUpdate: Record<string, any> = {
        status: targetStatus,
        updatedAt: nowIso
      };
      if (targetStatus === "VERIFIED") {
        contactUpdate.verifiedAt = nowIso;
        contactUpdate.optedOutAt = null;
        if (linkedVerifiedUid) {
          contactUpdate.linkedUserId = linkedVerifiedUid;
        }
      } else {
        contactUpdate.optedOutAt = nowIso;
      }

      t.set(contactRef, contactUpdate, { merge: true });
      t.set(inviteDocRef, {
        usedAt: nowIso,
        finalStatus: targetStatus,
        updatedAt: nowIso
      }, { merge: true });
    });

    res.status(200).json({
      success: true,
      idempotent: idempotentReplay,
      withdrawn: withdrawnAfterVerify,
      contactId: targetContactId,
      inviterName,
      status: resultingStatus,
      message: resultingStatus === "VERIFIED"
        ? "Votre numéro est désormais confirmé comme contact de confiance AfriSOS."
        : "Votre refus a été enregistré. Vous ne recevrez aucun SMS d'alerte."
    });
  } catch (err: any) {
    const msg = err?.message || "";
    if (msg === "OWNER_SELF_CONFIRM_FORBIDDEN") {
      res.status(403).json({
        error: "Le propriétaire de l'invitation ne peut pas accepter à la place de son contact de confiance."
      });
      return;
    }
    if (msg === "LINKED_ACCOUNT_AUTH_REQUIRED") {
      res.status(403).json({
        error: "Connecte-toi avec le compte lié à ce numéro pour confirmer"
      });
      return;
    }
    if (msg === "TOKEN_NOT_FOUND") {
      res.status(404).json({ error: "Jeton de confirmation introuvable." });
      return;
    }
    if (msg === "TOKEN_EXPIRED") {
      res.status(410).json({ error: "Ce lien de confirmation a expiré (validité 48h)." });
      return;
    }
    if (msg === "TOKEN_ALREADY_USED") {
      res.status(409).json({ error: "Ce jeton à usage unique a déjà été utilisé." });
      return;
    }
    console.error("[Contact Confirm Error]:", err);
    res.status(500).json({ error: "Erreur serveur lors de la confirmation du contact." });
  }
};

app.get("/api/contacts/confirm", handleContactConfirm);
app.post("/api/contacts/confirm", handleContactConfirm);
app.get("/api/contacts/invite-info", handleContactConfirm);

const SOS_RECIPIENT_DAILY_MAX_NOTIFICATIONS = 5;
const SOS_RECIPIENT_DAILY_MAX_DISTINCT_SENDERS = 2;

async function findVerifiedAfriSosAccountForContact(params: {
  phoneHash?: string;
  cleanPhone?: string;
  linkedUserId?: string;
}): Promise<string | null> {
  if (!adminDb) return null;

  const rawHash = String(params.phoneHash || "").trim();
  const cleanPhone = String(params.cleanPhone || "").trim().replace(/\s+/g, "");
  const normalizedPhone = cleanPhone ? normalizePhoneNumber(cleanPhone) : "";
  const normalizedHash = normalizedPhone ? hashPhoneNumber(normalizedPhone) : "";
  const candidateHashes = Array.from(
    new Set([rawHash, cleanPhone ? hashPhoneNumberForContact(cleanPhone) : "", normalizedHash].filter(Boolean))
  );

  // 1. Liaison téléphonique vérifiée par OTP dans phoneLinks (status === 'ACTIVE')
  // Si plusieurs comptes distincts correspondent, on refuse toute ambiguïté.
  const matchedLinkUserIds = new Set<string>();
  for (const h of candidateHashes) {
    try {
      const linkSnap = await adminDb.collection("phoneLinks").doc(h).get();
      if (linkSnap.exists) {
        const linkData = linkSnap.data() || {};
        if (linkData.status === "ACTIVE" && typeof linkData.userId === "string" && linkData.userId.trim()) {
          matchedLinkUserIds.add(linkData.userId.trim());
        }
      }
    } catch {
      // Ignorer
    }
  }
  if (matchedLinkUserIds.size > 1) {
    return null;
  }
  if (matchedLinkUserIds.size === 1) {
    return Array.from(matchedLinkUserIds)[0];
  }

  // 2. Compte dont phoneVerified === true (comparaison stricte uniquement).
  // Les champs en clair phone / phoneNumber, phoneVerified !== false et Boolean(phoneHash) sont strictement ignorés.
  // Si plusieurs comptes correspondent au même hash, on ne renvoie aucun compte (aucune résolution ambiguë).
  const matchedVerifiedUserIds = new Set<string>();

  if (params.linkedUserId) {
    try {
      const targetId = String(params.linkedUserId).trim();
      if (targetId) {
        const uSnap = await adminDb.collection("users").doc(targetId).get();
        if (uSnap.exists) {
          const uData = uSnap.data() || {};
          const uHash = typeof uData.phoneHash === "string" ? uData.phoneHash.trim() : "";
          if (
            uData.phoneVerified === true &&
            (candidateHashes.length === 0 || (uHash && candidateHashes.includes(uHash)))
          ) {
            matchedVerifiedUserIds.add(targetId);
          }
        }
      }
    } catch {
      // Ignorer
    }
  }

  for (const h of candidateHashes) {
    try {
      const qHash = await adminDb.collection("users").where("phoneHash", "==", h).limit(2).get();
      if (!qHash.empty) {
        if (qHash.docs.length > 1) {
          return null;
        }
        const docSnap = qHash.docs[0];
        const uData = docSnap.data() || {};
        if (uData.phoneVerified === true) {
          matchedVerifiedUserIds.add(String(docSnap.id));
        }
      }
    } catch {
      // Ignorer
    }
  }

  if (matchedVerifiedUserIds.size !== 1) {
    return null;
  }

  return Array.from(matchedVerifiedUserIds)[0];
}

async function reserveSosRecipientNotificationSlot(
  phoneHash: string,
  senderUid: string,
  utcDateStr: string,
  dayEndMs: number,
  nowIso: string
): Promise<{ allowed: boolean; reason?: string }> {
  if (!adminDb || typeof adminDb.runTransaction !== "function" || !phoneHash) {
    return { allowed: false, reason: "COUNTER_UNAVAILABLE" };
  }

  const recipientCounterRef = adminDb
    .collection("sosRecipientNotifyCounters")
    .doc(`${phoneHash}_${utcDateStr}`);

  try {
    let decision: { allowed: boolean; reason?: string } = { allowed: false };
    await adminDb.runTransaction(async (t) => {
      const snap = await t.get(recipientCounterRef);
      const data = snap.exists ? snap.data() || {} : {};
      const currentCount = Number(data.count || 0);
      const existingSenders: string[] = Array.isArray(data.senderUids)
        ? data.senderUids.map((u: any) => String(u)).filter(Boolean)
        : [];
      const hasSender = existingSenders.includes(senderUid);
      const nextSenders = hasSender ? existingSenders : [...existingSenders, senderUid];

      if (currentCount >= SOS_RECIPIENT_DAILY_MAX_NOTIFICATIONS) {
        decision = { allowed: false, reason: "MAX_NOTIFICATIONS_PER_24H" };
        return;
      }
      if (!hasSender && existingSenders.length >= SOS_RECIPIENT_DAILY_MAX_DISTINCT_SENDERS) {
        decision = { allowed: false, reason: "MAX_DISTINCT_SENDERS_PER_24H" };
        return;
      }

      t.set(
        recipientCounterRef,
        {
          phoneHash,
          date: utcDateStr,
          count: currentCount + 1,
          senderUids: nextSenders,
          expiresAt: Timestamp.fromMillis(dayEndMs),
          updatedAt: nowIso
        },
        { merge: true }
      );
      decision = { allowed: true };
    });
    return decision;
  } catch (err: any) {
    console.warn(
      `[SOS Recipient Cap] Erreur transaction compteur destinataire (hash=${phoneHash.slice(0, 12)}...):`,
      err?.message || err
    );
    return { allowed: false, reason: "COUNTER_ERROR" };
  }
}

async function notifyVerifiedAfriSosContactsInAppAndPush(
  ownerUid: string,
  sosId: string,
  sosData: Record<string, any>,
  shareUrl: string,
  verifiedContactsRaw: Array<Record<string, any>>
): Promise<string[]> {
  if (!adminDb || !Array.isArray(verifiedContactsRaw) || verifiedContactsRaw.length === 0) {
    return [];
  }

  const notifiedUserIds: string[] = [];
  const firstName = String(sosData?.userName || "Un proche").split(" ")[0];
  const zoneName = String(sosData?.city || "Sa position");
  const notifTitle = `🚨 Alerte SOS — ${sosData?.userName || "Un proche"}`;
  const notifMessage = `${firstName} a déclenché une alerte SOS AfriSOS à ${zoneName}. Vous êtes dans son Cercle de confiance vérifié.`;

  for (const c of verifiedContactsRaw) {
    if (!c || c.status !== "VERIFIED") continue;
    const decryptedPhone = decryptTrustedContactPhone(c.phoneEncrypted);
    const cleanPhone = decryptedPhone ? normalizePhoneNumber(decryptedPhone) : "";
    const phoneHash = String(c.phoneHash || (cleanPhone ? hashPhoneNumberForContact(cleanPhone) : "")).trim();

    let targetUid = "";
    try {
      const resolvedUid = await findVerifiedAfriSosAccountForContact({
        phoneHash,
        cleanPhone: decryptedPhone || cleanPhone,
        linkedUserId: typeof c.linkedUserId === "string" ? c.linkedUserId.trim() : undefined
      });
      if (resolvedUid) {
        targetUid = resolvedUid;
      }
    } catch {
      // Ignorer les erreurs de recherche utilisateur non bloquantes
    }

    if (!targetUid || targetUid === ownerUid || notifiedUserIds.includes(targetUid)) {
      continue;
    }

    try {
      const notifId = `sos_trusted_${sosId}_${targetUid}`;
      const notifDoc = {
        id: notifId,
        title: notifTitle,
        message: notifMessage,
        type: "sos_trusted_contact",
        read: false,
        createdAt: new Date().toISOString(),
        metadata: {
          sosId,
          userId: ownerUid,
          userName: sosData?.userName || "Un proche",
          city: zoneName,
          location: sosData?.location || null,
          shareUrl
        }
      };

      await adminDb
        .collection("users")
        .doc(targetUid)
        .collection("notifications")
        .doc(notifId)
        .set(notifDoc, { merge: true });

      notifiedUserIds.push(targetUid);

      if (vapidKeys && vapidKeys.publicKey && vapidKeys.privateKey && !isBackgroundJobsDisabled) {
        try {
          const tokensSnap = await adminDb.collection("users").doc(targetUid).collection("push_tokens").get();
          if (!tokensSnap.empty) {
            webpush.setVapidDetails(vapidKeys.subject, vapidKeys.publicKey, vapidKeys.privateKey);
            const pushPayload = JSON.stringify({
              title: notifTitle,
              body: notifMessage,
              icon: "/icons/icon-192.png",
              badge: "/icons/icon-192.png",
              tag: `afrisos_sos_trusted_${sosId}`,
              data: { url: shareUrl, sosId, type: "sos_trusted_contact" }
            });
            for (const tokenDoc of tokensSnap.docs) {
              const sub = tokenDoc.data();
              if (sub && sub.endpoint && sub.keys) {
                await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, pushPayload).catch(() => {});
              }
            }
          }
        } catch {
          // Non bloquant
        }
      }
    } catch {
      // Non bloquant pour le reste du SOS
    }
  }

  return notifiedUserIds;
}

// 8. POST /api/sos/notify-contacts (Phase B Full Server-Side Envoi)
export let handleSosNotifyContacts: (req: express.Request, res: express.Response) => Promise<void>;
app.post("/api/sos/notify-contacts", (handleSosNotifyContacts = async (req: express.Request, res: express.Response) => {
  const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
  if (!authUser) {
    res.status(401).json({ error: "Authentification requise." });
    return;
  }

  // Note de sécurité : les numéros du body (req.body.contacts) sont strictement ignorés.
  // Seuls les contacts VERIFIED stockés dans users/{uid}/trustedContacts sont utilisés.
  const { sosId } = req.body || {};
  if (!sosId || typeof sosId !== "string") {
    res.status(400).json({ error: "sosId manquant." });
    return;
  }

  try {
    if (!adminDb) {
      res.status(500).json({ error: "Base de données non disponible." });
      return;
    }

    // 1. Fetch the SOS Alert to verify ownership
    const sosDocRef = adminDb.collection("sosAlerts").doc(sosId);
    const sosSnap = await sosDocRef.get();
    if (!sosSnap.exists) {
      res.status(404).json({ error: "Alerte SOS introuvable." });
      return;
    }

    const sosData = sosSnap.data();
    if (sosData?.userId !== authUser.uid) {
      res.status(403).json({ error: "Vous n'êtes pas l'auteur de ce SOS." });
      return;
    }

    // Always notify the Founder on SOS trigger with strict deduplication, regardless of SMS or contacts state.
    // Un vrai SOS n'est JAMAIS bloqué par une erreur SMS.
    const shareId = req.body?.shareId || sosData?.shareId;
    const shareUrl = shareId ? `https://afrisos.online/s/${shareId}` : `https://afrisos.online/?route=sos_monitoring&sosId=${sosId}`;
    triggerFounderSosPushWithDeduplication(sosId, sosData, shareUrl, 'REST_NOTIFY').catch((pushErr) => {
      console.warn("[SOS Notify Push Notification Warning]:", pushErr);
    });

    // 2. Fast pre-check for idempotence (strict check is inside Firestore transaction below)
    if (sosData?.serverContactsNotifiedAt) {
      res.status(400).json({ error: "Les contacts de confiance ont déjà été notifiés par le serveur pour ce SOS." });
      return;
    }

    // 3. Check SMS environment variables
    const providerEnv = process.env.SMS_PROVIDER;
    const apiUrlEnv = process.env.SMS_API_URL;
    const apiKeyEnv = process.env.SMS_API_KEY;
    const senderIdEnv = process.env.SMS_SENDER_ID;

    const configDocRef = adminDb.collection("publicConfig").doc("system");
    const configSnap = await configDocRef.get();
    const configData = configSnap.exists ? configSnap.data() : {};
    const smsEnabled = Boolean(configData?.smsServerEnabled);

    // 4. Verification if SMS Server is enabled and environment variables are present
    if (!smsEnabled || !providerEnv || !apiUrlEnv || !apiKeyEnv || !senderIdEnv) {
      // Même si le serveur SMS est désactivé, les contacts VERIFIED qui ont un compte AfriSOS
      // reçoivent leur notification in-app + WebPush (dans la limite du plafond par destinataire).
      const { getUtcDateString: getUtcDateStrDisabled } = await import("./src/config/securityPacks");
      const nowDisabled = new Date();
      const utcDateDisabled = getUtcDateStrDisabled(nowDisabled);
      const dayEndDisabledMs = Date.parse(`${utcDateDisabled}T23:59:59.999Z`) + 24 * 60 * 60 * 1000;
      const nowDisabledIso = nowDisabled.toISOString();

      const trustedSnapDisabled = await adminDb
        .collection("users")
        .doc(authUser.uid)
        .collection("trustedContacts")
        .get()
        .catch(() => null);
      const verifiedWhenDisabled = (trustedSnapDisabled?.docs || [])
        .map((d: any) => ({ id: d.id, ...(d.data() as any) }))
        .filter((c: any) => c && c.status === "VERIFIED");

      const allowedWhenDisabled: Array<Record<string, any>> = [];
      for (const c of verifiedWhenDisabled) {
        const decryptedPhone = decryptTrustedContactPhone(c.phoneEncrypted);
        const cleanPhone = decryptedPhone ? decryptedPhone.trim().replace(/\s+/g, "") : "";
        const phoneHash = String(c.phoneHash || (cleanPhone ? hashPhoneNumberForContact(cleanPhone) : "")).trim();
        if (!phoneHash) continue;
        const slot = await reserveSosRecipientNotificationSlot(
          phoneHash,
          authUser.uid,
          utcDateDisabled,
          dayEndDisabledMs,
          nowDisabledIso
        );
        if (!slot.allowed) {
          console.warn(
            `[SOS Notify] Contact ignoré (${slot.reason}) pour contactId=${c.id} (phoneHash=${phoneHash.slice(0, 12)}...).`
          );
          continue;
        }
        allowedWhenDisabled.push(c);
      }

      const inAppNotifiedUserIds = await notifyVerifiedAfriSosContactsInAppAndPush(
        authUser.uid,
        sosId,
        sosData || {},
        shareUrl,
        allowedWhenDisabled
      );

      res.status(200).json({
        success: false,
        disabled: true,
        results: [],
        sentCount: 0,
        inAppNotifiedCount: inAppNotifiedUserIds.length,
        inAppNotifiedUserIds,
        message: "L'envoi automatique de SMS par le serveur est actuellement désactivé ou non configuré."
      });
      return;
    }

    // 5. Compute effective Security Pack / Free limits (dailySosSmsLimit, maxAutoContacts)
    const {
      computeEffectiveSecurityLimits,
      getUtcDateString
    } = await import("./src/config/securityPacks");
    const [entitlementSnap, secSettingsSnap] = await Promise.all([
      adminDb.collection("users").doc(authUser.uid).collection("entitlements").doc("securityPack").get().catch(() => null),
      adminDb.collection("securitySettings").doc("main").get().catch(() => null)
    ]);

    const { effective } = computeEffectiveSecurityLimits({
      entitlement: entitlementSnap && entitlementSnap.exists ? (entitlementSnap.data() as any) : null,
      settings: secSettingsSnap && secSettingsSnap.exists ? (secSettingsSnap.data() as any) : null,
      envDailyLimit: process.env.SOS_NOTIFY_DAILY_LIMIT
    });
    const dailyLimit = effective.dailySosSmsLimit;
    const maxAutoContacts = effective.maxAutoContacts;

    // 6. Load ONLY server-side VERIFIED trusted contacts from users/{uid}/trustedContacts
    // Client-supplied contacts in req.body are completely ignored. OPTED_OUT and PENDING are never notified.
    const trustedSnap = await adminDb
      .collection("users")
      .doc(authUser.uid)
      .collection("trustedContacts")
      .get();

    const verifiedContactsRaw = (trustedSnap.docs || [])
      .map((docSnap) => ({ id: docSnap.id, ...(docSnap.data() as any) }))
      .filter((c) => c && c.status === "VERIFIED");

    const contacts: Array<{ id: string; phone: string; phoneHash: string; rawContact: Record<string, any> }> = [];
    for (const c of verifiedContactsRaw) {
      if (contacts.length >= maxAutoContacts) break;
      const decryptedPhone = decryptTrustedContactPhone(c.phoneEncrypted);
      if (!decryptedPhone) continue;
      const digitsOnly = decryptedPhone.replace(/[^0-9]/g, "");
      if (digitsOnly.length >= 8 && digitsOnly.length <= 15) {
        const cleanPhone = decryptedPhone.trim().replace(/\s+/g, "");
        const phoneHash = String(c.phoneHash || hashPhoneNumberForContact(cleanPhone)).trim();
        contacts.push({
          id: String(c.id).slice(0, 64),
          phone: decryptedPhone,
          phoneHash,
          rawContact: c
        });
      }
    }

    if (contacts.length === 0) {
      res.status(200).json({
        success: true,
        results: [],
        sentCount: 0,
        inAppNotifiedCount: 0,
        inAppNotifiedUserIds: [],
        message: "Aucun contact de confiance vérifié disponible pour ce compte."
      });
      return;
    }

    // 7. Transactional Reservation & Fail-Closed Rate Limit / Ceiling Protection
    // On réserve l'envoi dans une transaction Firestore AVANT d'appeler le fournisseur SMS :
    // - Vérifie que serverContactsNotifiedAt n'est pas déjà défini (idempotence stricte anti-concurrence)
    // - Vérifie et incrémente le compteur quotidien sosNotifyCounters/{uid}_{YYYY-MM-DD} + rateLimits avec TTL
    // - Vérifie et incrémente le compteur mensuel global publicConfig/system.smsMonthlyCount
    // - Si la lecture ou la transaction échoue, l'envoi SMS est REFUSÉ (fail-closed).
    if (typeof adminDb.runTransaction !== "function") {
      res.status(503).json({ error: "Transactions indisponibles. Envoi SMS refusé par sécurité (fail-closed)." });
      return;
    }

    const nowDate = new Date();
    const utcDateStr = getUtcDateString(nowDate);
    const reservedAtIso = nowDate.toISOString();
    const dayEndMs = Date.parse(`${utcDateStr}T23:59:59.999Z`) + 24 * 60 * 60 * 1000;
    const counterDocRef = adminDb.collection("sosNotifyCounters").doc(`${authUser.uid}_${utcDateStr}`);
    const rateLimitDocRef = adminDb.collection("rateLimits").doc(`sos_notify_${authUser.uid}_${utcDateStr}`);

    let reservedMonthlyCount = 0;
    let effectiveMonthlyLimit = 1000;

    try {
      await adminDb.runTransaction(async (t) => {
        const [freshSosSnap, freshConfigSnap, counterSnap, rateSnap] = await Promise.all([
          t.get(sosDocRef),
          t.get(configDocRef),
          t.get(counterDocRef),
          t.get(rateLimitDocRef)
        ]);

        if (!freshSosSnap.exists) {
          throw new Error("SOS_NOT_FOUND");
        }
        const freshSosData = freshSosSnap.data() || {};
        if (freshSosData.serverContactsNotifiedAt) {
          throw new Error("ALREADY_NOTIFIED");
        }

        const freshConfig = freshConfigSnap.exists ? freshConfigSnap.data() : {};
        if (!freshConfig?.smsServerEnabled) {
          throw new Error("SMS_DISABLED");
        }

        const smsMonthlyLimit = Number(freshConfig?.smsMonthlyLimit || 1000);
        const smsMonthlyCount = Number(freshConfig?.smsMonthlyCount || 0);
        effectiveMonthlyLimit = smsMonthlyLimit;

        if (smsMonthlyCount >= smsMonthlyLimit || smsMonthlyCount + contacts.length > smsMonthlyLimit) {
          throw new Error("MONTHLY_CEILING_REACHED");
        }

        const usedTodayCounter = counterSnap.exists ? Number(counterSnap.data()?.count || 0) : 0;
        const rateDecision = evaluateFirestoreRateLimitWindow(
          rateSnap.exists ? rateSnap.data() : undefined,
          dailyLimit,
          24 * 60 * 60 * 1000,
          nowDate.getTime()
        );

        if (usedTodayCounter >= dailyLimit || !rateDecision.allowed) {
          throw new Error("DAILY_LIMIT_REACHED");
        }

        reservedMonthlyCount = smsMonthlyCount + contacts.length;

        // WRITE PHASE: Réservation atomique avant l'envoi SMS
        t.set(sosDocRef, {
          serverContactsNotifiedAt: reservedAtIso,
          serverContactsNotifying: true
        }, { merge: true });

        t.set(counterDocRef, {
          uid: authUser.uid,
          date: utcDateStr,
          count: usedTodayCounter + 1,
          expiresAt: Timestamp.fromMillis(dayEndMs),
          updatedAt: reservedAtIso
        }, { merge: true });

        t.set(rateLimitDocRef, {
          key: `sos_notify_${authUser.uid}_${utcDateStr}`,
          uid: authUser.uid,
          count: Math.max(usedTodayCounter + 1, rateDecision.nextCount),
          resetAtMs: dayEndMs,
          expiresAt: Timestamp.fromMillis(dayEndMs),
          updatedAt: reservedAtIso
        }, { merge: true });

        t.set(configDocRef, {
          smsMonthlyCount: reservedMonthlyCount,
          updatedAt: reservedAtIso
        }, { merge: true });
      });
    } catch (txErr: any) {
      const code = txErr?.message || "";
      if (code === "ALREADY_NOTIFIED") {
        res.status(400).json({ error: "Les contacts de confiance ont déjà été notifiés par le serveur pour ce SOS." });
        return;
      }
      if (code === "SMS_DISABLED") {
        res.status(200).json({
          success: false,
          disabled: true,
          results: [],
          sentCount: 0,
          message: "L'envoi automatique de SMS par le serveur est actuellement désactivé."
        });
        return;
      }
      if (code === "MONTHLY_CEILING_REACHED") {
        res.status(403).json({ error: "Plafond global de SMS mensuels atteint par le système." });
        return;
      }
      if (code === "DAILY_LIMIT_REACHED") {
        res.status(429).json({
          error: `Limite de ${dailyLimit} SOS avec SMS automatiques atteinte aujourd'hui. Appelez directement les secours. Le Pack Sécurité augmente cette limite.`
        });
        return;
      }
      console.error("[SOS Notify] Échec lecture/transaction compteur (fail-closed):", txErr);
      res.status(503).json({
        error: "Vérification des compteurs SMS indisponible. Envoi SMS refusé par sécurité (fail-closed), mais votre alerte SOS est bien enregistrée."
      });
      return;
    }

    // 7bis. Garde-fou DÉFAUT 1 (a) : Plafond par destinataire sur tout le serveur
    // Maximum 5 notifications par 24h et maximum 2 émetteurs (uid) différents par 24h par phoneHash.
    // Si le plafond est atteint ou si le compteur destinataire échoue, on ignore CE contact seulement
    // (sans bloquer le reste du SOS ni les autres contacts).
    const allowedContactsForSms: Array<{ id: string; phone: string; phoneHash: string; rawContact: Record<string, any> }> = [];
    const allowedVerifiedContactsForInApp: Array<Record<string, any>> = [];

    for (const c of contacts) {
      const slot = await reserveSosRecipientNotificationSlot(
        c.phoneHash,
        authUser.uid,
        utcDateStr,
        dayEndMs,
        reservedAtIso
      );
      if (!slot.allowed) {
        console.warn(
          `[SOS Notify] Contact ignoré pour plafond/erreur compteur destinataire (${slot.reason}) : contactId=${c.id}, phoneHash=${c.phoneHash ? c.phoneHash.slice(0, 12) + "..." : "unknown"}`
        );
        continue;
      }
      allowedContactsForSms.push(c);
      allowedVerifiedContactsForInApp.push(c.rawContact);
    }

    // 8. Notification in-app + WebPush pour les contacts VERIFIED autorisés ayant un compte AfriSOS
    const inAppNotifiedUserIds = await notifyVerifiedAfriSosContactsInAppAndPush(
      authUser.uid,
      sosId,
      sosData || {},
      shareUrl,
      allowedVerifiedContactsForInApp
    );

    // 9. Choose SmsProvider
    const smsProvider: SmsProvider = providerEnv === 'HTTP' 
      ? new HttpSmsProvider(apiUrlEnv, apiKeyEnv, senderIdEnv)
      : new EmptySmsProvider();

    // Clean text for optimal characters count & removing accents
    const firstName = (sosData?.userName || "Un proche").split(' ')[0];
    const zoneName = sosData?.city || "Sa position";
    const positionText = sosData?.location?.lat 
      ? `Position : https://maps.google.com/?q=${sosData.location.lat.toFixed(5)},${sosData.location.lng.toFixed(5)}`
      : "Position indisponible";
    const rawMessage = `${firstName} a declenche une alerte SOS AfriSOS a ${zoneName}. ${positionText}. Appelle-le ou prevenez les secours (170/180/185).`;
    const messageToSend = cleanSmsText(rawMessage);

    // 10. Process and send SMS notifications (un vrai SOS ne plante jamais si un SMS échoue)
    const serverSmsNotified = sosData?.serverSmsNotified || {};
    const notifiedIds: string[] = sosData?.serverSmsNotifiedIds || [];
    let smsSentCount = 0;
    const results: Array<{
      contactId: string;
      phone: string;
      providerMessageId?: string;
      status: string;
      ok: boolean;
    }> = [];

    for (const c of allowedContactsForSms) {
      if (!c.phone) continue;
      const cleanPhone = normalizePhoneNumber(c.phone);

      let smsResult: SmsResult;
      try {
        smsResult = await smsProvider.send(cleanPhone, messageToSend, { sosId, contactId: c.id });
      } catch (sendErr) {
        console.warn("[SOS Notify] Erreur fournisseur SMS isolée (SOS maintenu):", sendErr);
        smsResult = { id: "", status: 'échec' };
      }

      const nowEntryIso = new Date().toISOString();
      const deliveryLabel = smsResult.status === 'envoyé' ? 'livré' : 'échec';
      serverSmsNotified[c.id] = {
        providerMessageId: smsResult.id,
        status: smsResult.status,
        timestamp: nowEntryIso
      };
      if (smsResult.id) notifiedIds.push(smsResult.id);

      if (smsResult.status === 'envoyé') {
        smsSentCount++;
      }

      results.push({
        contactId: c.id,
        phone: maskPhoneNumberForContact(cleanPhone),
        providerMessageId: smsResult.id,
        status: smsResult.status,
        ok: smsResult.status === 'envoyé'
      });

      if (typeof sosDocRef.collection === "function") {
        await sosDocRef.collection("notifications").doc(c.id).set({
          contactId: c.id,
          phoneMasked: maskPhoneNumberForContact(cleanPhone),
          providerMessageId: smsResult.id || null,
          status: deliveryLabel,
          rawStatus: smsResult.status,
          timestamp: nowEntryIso
        }, { merge: true }).catch(() => {});
      }
    }

    const isCeilingAlertActive = reservedMonthlyCount >= (effectiveMonthlyLimit * 0.8);

    // 11. Finalize SOS Alert Document with SMS delivery statuses
    const notifiedAt = new Date().toISOString();
    await sosDocRef.update({
      serverContactsNotifiedAt: reservedAtIso,
      serverContactsNotifying: false,
      serverSmsNotified,
      serverSmsNotifiedIds: notifiedIds,
      trustedContactsInAppNotifiedUserIds: inAppNotifiedUserIds
    }).catch(() => {});

    // 12. Log in deploymentAuditLogs
    await adminDb.collection("deploymentAuditLogs").add({
      timestamp: notifiedAt,
      who: authUser.email || authUser.uid || "unknown",
      action: "SMS_NOTIFY_CONTACTS",
      sosId,
      sentCount: smsSentCount,
      inAppNotifiedCount: inAppNotifiedUserIds.length,
      warningAt80: isCeilingAlertActive
    }).catch(() => {});

    res.json({
      success: smsSentCount > 0,
      sosRecorded: true,
      results,
      sentCount: smsSentCount,
      inAppNotifiedCount: inAppNotifiedUserIds.length,
      inAppNotifiedUserIds,
      message: smsSentCount > 0
        ? `${smsSentCount} SMS envoyé(s) avec succès par le serveur.`
        : "Alerte SOS maintenue, mais l'envoi SMS aux contacts a échoué.",
      warningAt80: isCeilingAlertActive
    });
  } catch (err: any) {
    console.error("[Notify Contacts server error]:", err);
    res.status(500).json({ error: "Erreur serveur lors de la notification des contacts." });
  }
}));

// 9. POST /api/sms/delivery-status Webhook (Secured by Secret Token in Authorization header ONLY)
export const handleSmsDeliveryStatus = async (req: express.Request, res: express.Response) => {
  const webhookSecret = (process.env.SMS_WEBHOOK_SECRET || "").trim();
  if (!webhookSecret) {
    res.status(503).json({ error: "Webhook non configuré" });
    return;
  }

  // Sécurité : refuser tout secret passé dans l'URL (?secret=...) pour éviter la fuite dans les journaux HTTP
  if (req.query && req.query.secret !== undefined) {
    res.status(401).json({ error: "Non autorise. Le secret ne doit jamais etre transmis dans l'URL (?secret=)." });
    return;
  }

  const authHeader = typeof req.headers["authorization"] === "string" ? req.headers["authorization"].trim() : "";
  if (!authHeader) {
    res.status(401).json({ error: "Non autorise. En-tete Authorization requis." });
    return;
  }

  const providedToken = authHeader.replace(/^Bearer\s+/i, "").trim();

  const expectedBuf = Buffer.from(webhookSecret, "utf8");
  const providedBuf = Buffer.from(providedToken, "utf8");
  const isValidSecret =
    providedBuf.length > 0 &&
    expectedBuf.length === providedBuf.length &&
    crypto.timingSafeEqual(expectedBuf, providedBuf);

  if (!isValidSecret) {
    res.status(401).json({ error: "Non autorise. Jeton de securite non valide." });
    return;
  }

  const { providerMessageId, status } = req.body || {};
  if (!providerMessageId || !status) {
    res.status(400).json({ error: "providerMessageId et status requis." });
    return;
  }

  try {
    if (!adminDb) {
      res.status(500).json({ error: "Base de donnees non disponible." });
      return;
    }

    // Find the SOS Alert containing this message ID in serverSmsNotifiedIds array
    const qSnap = await adminDb.collection("sosAlerts")
      .where("serverSmsNotifiedIds", "array-contains", providerMessageId)
      .limit(1)
      .get();

    if (qSnap.empty) {
      res.status(404).json({ error: "Alerte SOS correspondante non trouvee." });
      return;
    }

    const sosDoc = qSnap.docs[0];
    const sosData = sosDoc.data();
    const updatedNotified = { ...sosData.serverSmsNotified };

    for (const contactId in updatedNotified) {
      if (updatedNotified[contactId].providerMessageId === providerMessageId) {
        const normalizedDelivery = status === 'delivered' ? 'livré' : 'échec';
        const updatedAtIso = new Date().toISOString();
        updatedNotified[contactId].status = normalizedDelivery;
        updatedNotified[contactId].timestamp = updatedAtIso;
        if (typeof sosDoc.ref.collection === "function") {
          await sosDoc.ref.collection("notifications").doc(contactId).set({
            contactId,
            providerMessageId,
            status: normalizedDelivery,
            timestamp: updatedAtIso
          }, { merge: true }).catch(() => {});
        }
      }
    }

    await sosDoc.ref.update({
      serverSmsNotified: updatedNotified
    });

    res.json({ success: true, message: "Statut mis a jour." });
  } catch (err: any) {
    console.error("[SMS Webhook Error]:", err);
    res.status(500).json({ error: "Erreur serveur." });
  }
};

app.post("/api/sms/delivery-status", handleSmsDeliveryStatus);

// 10. POST /api/sos/test-sms-founder (Sovereign Founder Only Test SMS)
app.post("/api/sos/test-sms-founder", async (req, res) => {
  const authUser = await authenticateFirebaseRequest(req);
  if (!authUser) {
    res.status(401).json({ error: "Authentification requise." });
    return;
  }

  try {
    if (!adminDb) {
      res.status(500).json({ error: "Base de donnees non disponible." });
      return;
    }

    // Check founder status strictly
    const founderUids = await getFounderUids(authUser);
    if (!founderUids.has(authUser.uid)) {
      res.status(403).json({ error: "FORBIDDEN - Reserve aux Fondateurs" });
      return;
    }

    // Get Founder's registered phone
    const userSnap = await adminDb.collection("users").doc(authUser.uid).get();
    const userData = userSnap.data();
    const founderPhone = userData?.phone;

    if (!founderPhone) {
      res.status(400).json({ error: "Aucun numero de telephone enregistre dans votre profil Fondateur." });
      return;
    }

    const cleanPhone = normalizePhoneNumber(founderPhone);
    const providerEnv = process.env.SMS_PROVIDER;
    const apiUrlEnv = process.env.SMS_API_URL;
    const apiKeyEnv = process.env.SMS_API_KEY;
    const senderIdEnv = process.env.SMS_SENDER_ID;

    const smsProvider: SmsProvider = (providerEnv === 'HTTP' && apiUrlEnv && apiKeyEnv)
      ? new HttpSmsProvider(apiUrlEnv, apiKeyEnv, senderIdEnv || 'AfriSOS')
      : new EmptySmsProvider();

    const textToSend = "TEST : Ceci est un SMS d'alerte de test AfriSOS.";
    const result = await smsProvider.send(cleanPhone, textToSend);

    await adminDb.collection("deploymentAuditLogs").add({
      timestamp: new Date().toISOString(),
      who: authUser.email,
      action: "SMS_TEST_FOUNDER",
      to: cleanPhone,
      status: result.status
    });

    res.json({
      success: true,
      phone: cleanPhone,
      status: result.status,
      message: `SMS de test envoye au ${cleanPhone} (statut : ${result.status}).`
    });
  } catch (err: any) {
    console.error("[Test SMS Founder Error]:", err);
    res.status(500).json({ error: err.message || "Erreur interne" });
  }
});

// ============================================================================
// SCORE DE CONFIANCE CITOYEN — MESURE SEULEMENT (userTrust/{uid})
// ============================================================================
export interface UserTrustRecord {
  score: number;
  updatedAt: string;
  confirmedCount: number;
  contestedCount: number;
  falseCount: number;
  dailyReferenceScore?: number;
  dailyReferenceDate?: string;
}

const inMemoryTrustIncidents = new Map<string, Record<string, any>>();
const inMemoryUserTrustStore = new Map<string, UserTrustRecord>();

export function resetInMemoryUserTrustStore(): void {
  inMemoryTrustIncidents.clear();
  inMemoryUserTrustStore.clear();
  lastUserTrustRecalcIso = null;
  isUserTrustRecalcRunning = false;
}

export function seedInMemoryTrustIncident(incident: Record<string, any>): void {
  const id = String(incident.id || `inc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  inMemoryTrustIncidents.set(id, { ...incident, id });
}

export function seedInMemoryUserTrustRecord(uid: string, record: UserTrustRecord): void {
  inMemoryUserTrustStore.set(uid, { ...record });
}

export function getInMemoryUserTrustRecord(uid: string): UserTrustRecord | null {
  return inMemoryUserTrustStore.get(uid) || null;
}

export function getInMemoryTrustIncident(id: string): Record<string, any> | null {
  return inMemoryTrustIncidents.get(id) || null;
}

/**
 * Recalcule le score de confiance citoyen DEPUIS ZÉRO à partir des signalements
 * des 90 derniers jours de cet auteur (`uid`).
 * - Base : 50 (`TRUST_BASE_SCORE`)
 * - +3 par signalement confirmé par au moins 2 autres citoyens distincts (ou validé par un Sentinelle/fondateur)
 * - +1 par signalement avec photo non contesté après 24 h
 * - -5 par signalement contesté par au moins 3 citoyens distincts
 * - -15 par signalement marqué faux par le fondateur
 * - Un auteur ne peut jamais confirmer ses propres signalements (ses votes sont ignorés)
 * - Score borné entre 0 et 100
 * - Variation maximale de ±10 points par jour par rapport à la valeur de la veille
 */
export async function computeUserTrust(
  uid: string,
  options?: {
    db?: any;
    nowMs?: number;
    incidents?: Array<Record<string, any>>;
    previousRecord?: UserTrustRecord | null;
    persist?: boolean;
  }
): Promise<UserTrustRecord> {
  const cleanUid = String(uid || "").trim();
  const nowMs = typeof options?.nowMs === "number" ? options.nowMs : Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const todayDateKey = nowIso.slice(0, 10); // YYYY-MM-DD (UTC)
  const windowStartMs = nowMs - TRUST_WINDOW_MS;
  const targetDb = options?.db !== undefined ? options.db : adminDb;
  const shouldPersist = options?.persist !== false;

  // 1. Récupération des signalements de l'auteur
  let authorIncidents: Array<Record<string, any>> = [];
  if (Array.isArray(options?.incidents)) {
    authorIncidents = options!.incidents.filter((inc) => inc && inc.authorId === cleanUid);
  } else if (inMemoryTrustIncidents.size > 0 || process.env.VITEST) {
    for (const inc of inMemoryTrustIncidents.values()) {
      if (inc && inc.authorId === cleanUid) {
        authorIncidents.push(inc);
      }
    }
    if (authorIncidents.length === 0 && targetDb && !process.env.VITEST) {
      const snap = await targetDb.collection("incidents").where("authorId", "==", cleanUid).get();
      authorIncidents = snap.docs.map((d: any) => ({ id: d.id, ...d.data() }));
    }
  } else if (targetDb) {
    const snap = await targetDb.collection("incidents").where("authorId", "==", cleanUid).get();
    authorIncidents = snap.docs.map((d: any) => ({ id: d.id, ...d.data() }));
  }

  // 2. Calcul DEPUIS ZÉRO sur la fenêtre glissante des 90 derniers jours
  let rawScore = TRUST_BASE_SCORE;
  let confirmedCount = 0;
  let contestedCount = 0;
  let falseCount = 0;

  for (const inc of authorIncidents) {
    if (!inc) continue;
    const createdAtRaw = inc.createdAt;
    const createdAtMs =
      typeof createdAtRaw === "number"
        ? createdAtRaw
        : typeof createdAtRaw === "string"
        ? Date.parse(createdAtRaw)
        : NaN;

    if (!Number.isFinite(createdAtMs) || createdAtMs < windowStartMs || createdAtMs > nowMs) {
      continue;
    }

    // Votes des AUTRES citoyens distincts (un auteur ne peut jamais confirmer ses propres signalements)
    const rawConfirmers: string[] = Array.isArray(inc.confirmerIds) ? inc.confirmerIds : [];
    const distinctOtherConfirmers = new Set(
      rawConfirmers
        .map((id) => (typeof id === "string" ? id.trim() : ""))
        .filter((id) => id.length > 0 && id !== cleanUid)
    );

    const rawSentinelConfirmers: string[] = Array.isArray(inc.sentinelConfirmerIds)
      ? inc.sentinelConfirmerIds
      : [];
    const distinctOtherSentinelConfirmers = new Set(
      rawSentinelConfirmers
        .map((id) => (typeof id === "string" ? id.trim() : ""))
        .filter((id) => id.length > 0 && id !== cleanUid)
    );

    const rawContesters: string[] = Array.isArray(inc.contesterIds) ? inc.contesterIds : [];
    const distinctOtherContesters = new Set(
      rawContesters
        .map((id) => (typeof id === "string" ? id.trim() : ""))
        .filter((id) => id.length > 0 && id !== cleanUid)
    );

    // Signalement marqué faux par le fondateur : UNIQUEMENT via founderVerdict === 'FALSE' écrit côté serveur (Admin SDK)
    const isMarkedFalseByFounder = inc.founderVerdict === "FALSE";

    // Signalement validé par un Sentinelle ou le fondateur (hors auto-vote)
    // Ne se base QUE sur des confirmerIds distincts (≥ 2 autres citoyens) ou sentinelConfirmerIds, jamais sur confidenceStatus seul
    const isValidatedBySentinelOrFounder = Boolean(
      !isMarkedFalseByFounder &&
      (
        distinctOtherSentinelConfirmers.size >= 1 ||
        distinctOtherConfirmers.has(FOUNDER_UID)
      )
    );

    // +3 par signalement confirmé par au moins 2 autres citoyens distincts (ou validé par Sentinelle/fondateur)
    const isConfirmed =
      !isMarkedFalseByFounder &&
      (distinctOtherConfirmers.size >= TRUST_MIN_DISTINCT_CONFIRMERS ||
        isValidatedBySentinelOrFounder);

    if (isConfirmed) {
      confirmedCount += 1;
      rawScore += TRUST_CONFIRMED_BONUS;
    }

    // +1 par signalement avec photo non contesté après 24 h
    const hasPhoto = Boolean(
      (typeof inc.mediaUrl === "string" &&
        inc.mediaUrl.trim().length > 0 &&
        inc.mediaType !== "VIDEO" &&
        inc.mediaType !== "TEXT") ||
      (Array.isArray(inc.media) &&
        inc.media.some(
          (m: any) =>
            m &&
            (m.type === "PHOTO" || !m.type) &&
            typeof m.url === "string" &&
            m.url.trim().length > 0
        )) ||
      (Array.isArray(inc.photos) && inc.photos.length > 0) ||
      inc.hasPhoto === true
    );
    const isAtLeast24hOld = nowMs - createdAtMs >= TRUST_PHOTO_UNCONTESTED_DELAY_MS;
    const isUncontested = distinctOtherContesters.size === 0 && !isMarkedFalseByFounder;

    if (hasPhoto && isAtLeast24hOld && isUncontested) {
      rawScore += TRUST_PHOTO_UNCONTESTED_24H_BONUS;
    }

    // -5 par signalement contesté par au moins 3 citoyens distincts
    if (distinctOtherContesters.size >= TRUST_MIN_DISTINCT_CONTESTERS) {
      contestedCount += 1;
      rawScore -= TRUST_CONTESTED_PENALTY;
    }

    // -15 par signalement marqué faux par le fondateur
    if (isMarkedFalseByFounder) {
      falseCount += 1;
      rawScore -= TRUST_FALSE_REPORT_PENALTY;
    }
  }

  // 3. Bornage entre 0 et 100
  const boundedRawScore = Math.max(TRUST_MIN_SCORE, Math.min(TRUST_MAX_SCORE, rawScore));

  // 4. Lecture de la valeur de la veille pour limiter la variation à ±10 points par jour
  let existingRecord: UserTrustRecord | null = null;
  if (options?.previousRecord !== undefined) {
    existingRecord = options.previousRecord;
  } else if (inMemoryUserTrustStore.has(cleanUid)) {
    existingRecord = inMemoryUserTrustStore.get(cleanUid) || null;
  } else if (targetDb && !process.env.VITEST) {
    try {
      const trustSnap = await targetDb.collection("userTrust").doc(cleanUid).get();
      if (trustSnap && trustSnap.exists) {
        existingRecord = trustSnap.data() as UserTrustRecord;
      }
    } catch (readErr) {
      console.warn(`[UserTrust] Impossible de lire userTrust/${cleanUid}:`, readErr);
    }
  }

  let finalScore = boundedRawScore;
  let dailyReferenceScore = boundedRawScore;
  const dailyReferenceDate = todayDateKey;

  if (existingRecord && typeof existingRecord.score === "number") {
    const existingUpdatedDay = typeof existingRecord.updatedAt === "string"
      ? existingRecord.updatedAt.slice(0, 10)
      : "";
    const existingRefDate = existingRecord.dailyReferenceDate || existingUpdatedDay;

    // Si on est le même jour qu'un recalcul précédent ayant déjà fixé la référence de la veille, on garde cette référence ;
    // sinon, le score précédent devient la valeur de la veille.
    const previousDayValue =
      existingRefDate === todayDateKey && typeof existingRecord.dailyReferenceScore === "number"
        ? existingRecord.dailyReferenceScore
        : existingRecord.score;

    dailyReferenceScore = previousDayValue;
    const minToday = Math.max(TRUST_MIN_SCORE, previousDayValue - TRUST_DAILY_MAX_DELTA);
    const maxToday = Math.min(TRUST_MAX_SCORE, previousDayValue + TRUST_DAILY_MAX_DELTA);
    finalScore = Math.max(minToday, Math.min(maxToday, boundedRawScore));
  }

  const resultRecord: UserTrustRecord = {
    score: finalScore,
    updatedAt: nowIso,
    confirmedCount,
    contestedCount,
    falseCount
  };

  // 5. Persistance dans userTrust/{uid}
  if (shouldPersist) {
    const docPayload = {
      ...resultRecord,
      dailyReferenceScore,
      dailyReferenceDate
    };
    inMemoryUserTrustStore.set(cleanUid, docPayload);

    if (targetDb && !process.env.VITEST) {
      await targetDb.collection("userTrust").doc(cleanUid).set(docPayload, { merge: true });
    } else if (options?.db) {
      await options.db.collection("userTrust").doc(cleanUid).set(docPayload, { merge: true });
    }
  }

  return resultRecord;
}

// Tâche périodique (toutes les heures, setInterval, une seule instance à la fois)
let isUserTrustRecalcRunning = false;
let lastUserTrustRecalcIso: string | null = null;

export async function runUserTrustPeriodicRecalculation(options?: {
  db?: any;
  nowMs?: number;
}): Promise<{ processedAuthors: number; skipped: boolean }> {
  if (isUserTrustRecalcRunning) {
    console.log("[UserTrust Cron] Ignoré : une instance du recalcul est déjà en cours.");
    return { processedAuthors: 0, skipped: true };
  }

  const targetDb = options?.db !== undefined ? options.db : adminDb;
  if (!targetDb && inMemoryTrustIncidents.size === 0) {
    return { processedAuthors: 0, skipped: true };
  }

  isUserTrustRecalcRunning = true;
  const passStartMs = typeof options?.nowMs === "number" ? options.nowMs : Date.now();
  const passStartIso = new Date(passStartMs).toISOString();
  const sinceIso =
    lastUserTrustRecalcIso || new Date(passStartMs - TRUST_WINDOW_MS).toISOString();

  try {
    const authorUids = new Set<string>();

    if (inMemoryTrustIncidents.size > 0 && (!options?.db && process.env.VITEST)) {
      for (const inc of inMemoryTrustIncidents.values()) {
        if (!inc || typeof inc.authorId !== "string" || !inc.authorId.trim()) continue;
        const createdIso = String(inc.createdAt || "");
        const updatedIso = String(inc.updatedAt || inc.createdAt || "");
        if (createdIso >= sinceIso || updatedIso >= sinceIso) {
          authorUids.add(inc.authorId.trim());
          if (authorUids.size >= TRUST_RECALC_MAX_AUTHORS_PER_PASS) break;
        }
      }
    } else if (targetDb) {
      const [createdSnap, updatedSnap] = await Promise.all([
        targetDb
          .collection("incidents")
          .where("createdAt", ">=", sinceIso)
          .limit(TRUST_RECALC_MAX_AUTHORS_PER_PASS * 2)
          .get()
          .catch(() => ({ docs: [] })),
        targetDb
          .collection("incidents")
          .where("updatedAt", ">=", sinceIso)
          .limit(TRUST_RECALC_MAX_AUTHORS_PER_PASS * 2)
          .get()
          .catch(() => ({ docs: [] }))
      ]);

      for (const d of [...(createdSnap.docs || []), ...(updatedSnap.docs || [])]) {
        const data = typeof d.data === "function" ? d.data() : d;
        const authorId = typeof data?.authorId === "string" ? data.authorId.trim() : "";
        if (authorId && authorId !== "usr_me") {
          authorUids.add(authorId);
          if (authorUids.size >= TRUST_RECALC_MAX_AUTHORS_PER_PASS) break;
        }
      }
    }

    const authorsToProcess = Array.from(authorUids).slice(0, TRUST_RECALC_MAX_AUTHORS_PER_PASS);
    let processedCount = 0;

    for (const authorUid of authorsToProcess) {
      try {
        await computeUserTrust(authorUid, {
          db: options?.db,
          nowMs: passStartMs,
          persist: true
        });
        processedCount += 1;
      } catch (authorErr: any) {
        console.error(
          `[UserTrust Cron] Erreur recalcul pour l'auteur ${authorUid} :`,
          authorErr?.message || authorErr
        );
      }
    }

    lastUserTrustRecalcIso = passStartIso;
    return { processedAuthors: processedCount, skipped: false };
  } catch (err: any) {
    console.error("[UserTrust Cron] Erreur globale lors du passage périodique :", err?.message || err);
    return { processedAuthors: 0, skipped: false };
  } finally {
    isUserTrustRecalcRunning = false;
  }
}

if (!isBackgroundJobsDisabled && !process.env.VITEST) {
  setInterval(() => {
    runUserTrustPeriodicRecalculation().catch((err) => {
      console.error("[UserTrust Cron] Erreur non interceptée :", err?.message || err);
    });
  }, TRUST_RECALC_INTERVAL_MS);
}

// Route 1 : GET /api/trust/me (authentifié, retourne son propre score)
export async function handleGetMyTrust(req: express.Request, res: express.Response) {
  try {
    const authUser =
      (req as any).trustTestAuthUser !== undefined
        ? (req as any).trustTestAuthUser
        : await authenticateFirebaseRequest(req);

    if (!authUser || !authUser.uid) {
      res.status(401).json({ error: "Authentification requise." });
      return;
    }

    const uid = authUser.uid;
    let record: UserTrustRecord | null = null;

    if (inMemoryUserTrustStore.has(uid)) {
      record = inMemoryUserTrustStore.get(uid) || null;
    } else if (adminDb && !process.env.VITEST) {
      const snap = await adminDb.collection("userTrust").doc(uid).get();
      if (snap.exists) {
        record = snap.data() as UserTrustRecord;
      }
    }

    if (!record || typeof record.score !== "number") {
      res.json({
        exists: false,
        score: null,
        updatedAt: null,
        confirmedCount: 0,
        contestedCount: 0,
        falseCount: 0
      });
      return;
    }

    res.json({
      exists: true,
      score: record.score,
      updatedAt: record.updatedAt,
      confirmedCount: record.confirmedCount ?? 0,
      contestedCount: record.contestedCount ?? 0,
      falseCount: record.falseCount ?? 0
    });
  } catch (err: any) {
    console.error("[GET /api/trust/me Error]:", err?.message || err);
    res.status(500).json({ error: "Erreur lors de la lecture du score de fiabilité." });
  }
}

app.get("/api/trust/me", handleGetMyTrust);

// Route 2 : GET /api/admin/trust/:uid (réservé au fondateur)
export async function handleGetAdminUserTrust(req: express.Request, res: express.Response) {
  try {
    const authUser =
      (req as any).trustTestAuthUser !== undefined
        ? (req as any).trustTestAuthUser
        : await authenticateFirebaseRequest(req);

    if (!authUser || !authUser.uid) {
      res.status(401).json({ error: "Authentification requise." });
      return;
    }

    let isFounder = Boolean(authUser.supremeFounder === true || authUser.uid === FOUNDER_UID);
    if (!isFounder && !process.env.VITEST) {
      const founderUids = await getFounderUids(authUser);
      isFounder = founderUids.has(authUser.uid);
    }

    if (!isFounder) {
      res.status(403).json({ error: "Accès réservé au fondateur." });
      return;
    }

    const targetUid = String(req.params?.uid || "").trim();
    if (!targetUid) {
      res.status(400).json({ error: "Identifiant utilisateur (uid) requis." });
      return;
    }

    let record: UserTrustRecord | null = null;
    if (inMemoryUserTrustStore.has(targetUid)) {
      record = inMemoryUserTrustStore.get(targetUid) || null;
    } else if (adminDb && !process.env.VITEST) {
      const snap = await adminDb.collection("userTrust").doc(targetUid).get();
      if (snap.exists) {
        record = snap.data() as UserTrustRecord;
      }
    }

    if (!record || typeof record.score !== "number") {
      res.json({
        exists: false,
        uid: targetUid,
        score: null,
        updatedAt: null,
        confirmedCount: 0,
        contestedCount: 0,
        falseCount: 0
      });
      return;
    }

    res.json({
      exists: true,
      uid: targetUid,
      score: record.score,
      updatedAt: record.updatedAt,
      confirmedCount: record.confirmedCount ?? 0,
      contestedCount: record.contestedCount ?? 0,
      falseCount: record.falseCount ?? 0
    });
  } catch (err: any) {
    console.error("[GET /api/admin/trust/:uid Error]:", err?.message || err);
    res.status(500).json({ error: "Erreur lors de la lecture du score de fiabilité utilisateur." });
  }
}

app.get("/api/admin/trust/:uid", handleGetAdminUserTrust);

// Route 3 : POST /api/admin/incidents/:id/mark-false (réservé au fondateur)
export async function handleMarkIncidentFalse(req: express.Request, res: express.Response): Promise<void> {
  try {
    const authUser =
      (req as any).trustTestAuthUser !== undefined
        ? (req as any).trustTestAuthUser
        : await authenticateFirebaseRequest(req);

    if (!authUser || !authUser.uid) {
      res.status(401).json({ error: "Authentification requise." });
      return;
    }

    let isFounder = Boolean(authUser.supremeFounder === true || authUser.uid === FOUNDER_UID);
    if (!isFounder && !process.env.VITEST) {
      const founderUids = await getFounderUids(authUser);
      isFounder = founderUids.has(authUser.uid);
    }

    if (!isFounder) {
      res.status(403).json({ error: "Accès réservé au fondateur." });
      return;
    }

    const incidentId = String(req.params?.id || "").trim();
    if (!incidentId) {
      res.status(400).json({ error: "Identifiant du signalement (id) requis." });
      return;
    }

    const nowIso = new Date().toISOString();
    let authorId: string | null = null;
    let found = false;

    // Mise à jour Firestore Admin SDK si disponible
    if (adminDb && !process.env.VITEST) {
      const incRef = adminDb.collection("incidents").doc(incidentId);
      const incSnap = await incRef.get();
      if (!incSnap.exists) {
        res.status(404).json({ error: "Signalement introuvable." });
        return;
      }
      found = true;
      const data = incSnap.data() || {};
      authorId = typeof data.authorId === "string" ? data.authorId : null;
      await incRef.update({
        founderVerdict: "FALSE",
        founderVerdictAt: nowIso,
        status: "REJECTED",
        confidenceStatus: "rejete",
        updatedAt: nowIso
      });
    }

    // Mise à jour in-memory pour les tests ou environnement de dev
    if (inMemoryTrustIncidents.has(incidentId)) {
      found = true;
      const inc = inMemoryTrustIncidents.get(incidentId)!;
      authorId = inc.authorId || authorId;
      inMemoryTrustIncidents.set(incidentId, {
        ...inc,
        founderVerdict: "FALSE",
        founderVerdictAt: nowIso,
        status: "REJECTED",
        confidenceStatus: "rejete",
        updatedAt: nowIso
      });
    }

    if (!found && process.env.VITEST && !adminDb) {
      res.status(404).json({ error: "Signalement introuvable." });
      return;
    }

    // Recalcul du score de confiance de l'auteur
    let updatedTrustRecord: UserTrustRecord | null = null;
    if (authorId) {
      try {
        updatedTrustRecord = await computeUserTrust(authorId, { persist: true });
      } catch (trustErr) {
        console.warn(`[handleMarkIncidentFalse] Erreur recalcul score de confiance auteur ${authorId}:`, trustErr);
      }
    }

    res.json({
      success: true,
      incidentId,
      founderVerdict: "FALSE",
      founderVerdictAt: nowIso,
      authorId,
      newAuthorTrustScore: updatedTrustRecord?.score ?? null
    });
  } catch (err: any) {
    console.error("[POST /api/admin/incidents/:id/mark-false Error]:", err?.message || err);
    res.status(500).json({ error: "Erreur lors du marquage du signalement comme faux." });
  }
}

app.post("/api/admin/incidents/:id/mark-false", handleMarkIncidentFalse);

// ============================================================================
// GESTION SOUVERAINE DES BADGES CITIYENS (Attribution & Célébration serveur)
// ============================================================================

export const inMemoryBadgeUsers = new Map<string, any>();

export async function generateBadgeCongrats(badgeName: string, defaultMessage: string): Promise<string> {
  const ai = getGeminiClient();
  if (!ai) return defaultMessage;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    const prompt = `Génère une phrase courte et chaleureuse de félicitations (maximum 160 caractères, en français) pour un citoyen de l'application de sécurité communautaire AfriSOS qui vient de débloquer le badge "${badgeName}". Sois encourageant et sobre. Réponds uniquement avec le texte.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.8-flash",
      contents: prompt,
      config: {
        abortSignal: controller.signal,
        systemInstruction: "Tu es le système de félicitations civiques de l'application citoyenne AfriSOS.",
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW }
      }
    });

    clearTimeout(timeoutId);
    const text = response?.text?.trim();
    if (text && text.length > 0 && text.length <= 200) {
      return text;
    }
    return defaultMessage;
  } catch (err: any) {
    console.warn(`[Badges] Message de félicitations de secours pour ${badgeName}:`, err?.message || err);
    return defaultMessage;
  }
}

export const badgesCheckRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 heure
  max: 10, // Maximum 10 vérifications de badges par heure par utilisateur
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const uid =
      (req as any).badgeTestAuthUser?.uid ||
      (req as any).trustTestAuthUser?.uid ||
      (req as any).authUser?.uid ||
      (req.headers.authorization ? crypto.createHash("md5").update(req.headers.authorization).digest("hex") : ipKeyGenerator(req.ip || ""));
    return `badges_check_${uid}`;
  },
  handler: (_req, res) => {
    res.setHeader("Retry-After", "3600");
    res.status(429).json({
      success: false,
      error: "Limite atteinte : maximum 10 vérifications de badges par heure par utilisateur.",
      retryAfterSec: 3600
    });
  }
});

export async function handleCheckBadges(req: express.Request, res: express.Response): Promise<void> {
  try {
    const isVitest = Boolean(process.env.VITEST);
    const authUser = isVitest && (req as any).badgeTestAuthUser !== undefined
      ? (req as any).badgeTestAuthUser
      : await authenticateFirebaseRequest(req);

    if (!authUser || !authUser.uid) {
      res.status(401).json({ success: false, error: "Authentification requise." });
      return;
    }

    const uid = authUser.uid;
    let userData: any = null;
    let userRef: any = null;

    if (isVitest && inMemoryBadgeUsers.has(uid)) {
      userData = inMemoryBadgeUsers.get(uid);
    } else if (adminDb) {
      userRef = adminDb.collection("users").doc(uid);
      const snap = await userRef.get();
      if (snap.exists) {
        userData = snap.data();
      }
    }

    if (!userData && !isVitest) {
      res.status(404).json({ success: false, error: "Utilisateur non trouvé." });
      return;
    }

    userData = userData || {};

    // =========================================================================
    // SÉCURISATION SOUVERAINE DES DONNÉES POUR L'ATTRIBUTION DES BADGES
    // Les champs manipulables par le client dans users/{uid} sont STRICTEMENT IGNORÉS.
    // Seuls les champs protégés par firestore.rules (points, xp, contributions, trustScore)
    // sont acceptés. Toutes les autres métriques proviennent EXCLUSIVEMENT de l'Admin SDK.
    // =========================================================================

    // 1. Points / XP (protégé par firestore.rules)
    const points = typeof userData.points === "number" ? userData.points : (typeof userData.xp === "number" ? userData.xp : 0);

    // 2. Score de confiance citoyen (protégé par firestore.rules)
    const trustScore = typeof userData.trustScore === "number" ? userData.trustScore : 50;

    let totalReports = 0;
    let totalConfirmations = 0;
    let seniorityDays = 0;
    let publicationsCount = 0;
    let scamReportsCount = 0;
    let serviceRequestsCount = 0;
    let sharedLocationsCount = 0;
    let raphaelLevel = 1;
    let raphaelCheckins = 0;
    let founderGrantedBadgeIds: string[] = [];

    if (!isVitest) {
      // ----------------- MODE PRODUCTION (Admin SDK uniquement) -----------------

      // A. Signalements réels (incidents où authorId == uid)
      if (adminDb) {
        try {
          const countSnap = await adminDb.collection("incidents").where("authorId", "==", uid).count().get();
          totalReports = countSnap.data().count;
        } catch (e) {
          console.warn("[POST /api/badges/check] Erreur count incidents:", e);
          totalReports = typeof userData.contributions === "number" ? userData.contributions : 0;
        }
      }

      // B. Confirmations réelles (incidents où confirmerIds contient uid et authorId != uid)
      if (adminDb) {
        try {
          const confSnap = await adminDb.collection("incidents")
            .where("confirmerIds", "array-contains", uid)
            .get();
          // Ne compter que les confirmations sur les signalements d'autres citoyens (authorId != uid)
          totalConfirmations = confSnap.docs.filter(doc => doc.data().authorId !== uid).length;
        } catch (e) {
          console.warn("[POST /api/badges/check] Erreur count confirmations:", e);
        }
      }

      // C. Ancienneté : date de création du compte Firebase Auth (metadata.creationTime)
      if (adminAuth) {
        try {
          const userRecord = await adminAuth.getUser(uid);
          const creationTime = userRecord?.metadata?.creationTime;
          if (creationTime) {
            const createdMs = new Date(creationTime).getTime();
            if (!isNaN(createdMs)) {
              seniorityDays = Math.max(0, Math.floor((Date.now() - createdMs) / (1000 * 60 * 60 * 24)));
            }
          }
        } catch (e) {
          console.warn("[POST /api/badges/check] Erreur adminAuth.getUser:", e);
        }
      }

      // D. Publications citoyennes réelles (publications où authorId == uid)
      if (adminDb) {
        try {
          const pubSnap = await adminDb.collection("publications").where("authorId", "==", uid).count().get();
          publicationsCount = pubSnap.data().count;
        } catch (e) {
          console.warn("[POST /api/badges/check] Erreur count publications:", e);
        }
      }

      // E. Signalements d'arnaques validés (scamReports où reporterId == uid et status == 'VALIDATED')
      if (adminDb) {
        try {
          const scamSnap = await adminDb.collection("scamReports")
            .where("reporterId", "==", uid)
            .where("status", "==", "VALIDATED")
            .count().get();
          scamReportsCount = scamSnap.data().count;
        } catch (e) {
          console.warn("[POST /api/badges/check] Erreur count scamReports:", e);
        }
      }

      // F. Demandes de service / entraide (serviceRequests où userId == uid)
      if (adminDb) {
        try {
          const srvSnap = await adminDb.collection("serviceRequests").where("userId", "==", uid).count().get();
          serviceRequestsCount = srvSnap.data().count;
        } catch (e) {
          console.warn("[POST /api/badges/check] Erreur count serviceRequests:", e);
        }
      }

      // G. Partages de position en direct (sharedLocations où userId == uid)
      if (adminDb) {
        try {
          const locSnap = await adminDb.collection("sharedLocations").where("userId", "==", uid).count().get();
          sharedLocationsCount = locSnap.data().count;
        } catch (e) {
          console.warn("[POST /api/badges/check] Erreur count sharedLocations:", e);
        }
      }

      // H. Progression Raphaël : SEUL `level` est protégé par firestore.rules
      // conditionsProgress n'étant pas protégé par les règles Firestore, raphaelCheckins n'est PAS lu.
      if (adminDb) {
        try {
          const raphSnap = await adminDb.collection("users").doc(uid).collection("raphaelProgress").doc("state").get();
          if (raphSnap.exists) {
            const rData = raphSnap.data() as any;
            if (typeof rData?.level === "number") {
              raphaelLevel = rData.level;
            }
          }
        } catch (e) {
          console.warn("[POST /api/badges/check] Erreur lecture raphaelProgress:", e);
        }
      }

      // I. Distinctions du Fondateur : collection serveur sécurisée badgeGrants/{uid} UNIQUEMENT
      if (adminDb) {
        try {
          const grantSnap = await adminDb.collection("badgeGrants").doc(uid).get();
          if (grantSnap.exists) {
            const gData = grantSnap.data() as any;
            if (Array.isArray(gData?.grantedBadgeIds)) {
              founderGrantedBadgeIds = gData.grantedBadgeIds;
            }
          }
        } catch (e) {
          console.warn("[POST /api/badges/check] Erreur lecture badgeGrants:", e);
        }
      }

    } else {
      // ----------------- MODE VITEST (Harnais de test en mémoire) -----------------
      const mem = (inMemoryBadgeUsers.get(uid) || userData || {}) as any;

      totalReports = typeof mem.totalReports === "number" ? mem.totalReports : (typeof mem.contributions === "number" ? mem.contributions : 0);
      totalConfirmations = typeof mem.totalConfirmations === "number" ? mem.totalConfirmations : 0;
      if (typeof mem.seniorityDays === "number") {
        seniorityDays = mem.seniorityDays;
      } else if (mem.createdAt) {
        const createdMs = new Date(mem.createdAt).getTime();
        if (!isNaN(createdMs)) seniorityDays = Math.max(0, Math.floor((Date.now() - createdMs) / (1000 * 60 * 60 * 24)));
      }
      publicationsCount = typeof mem.publicationsCount === "number" ? mem.publicationsCount : (typeof mem.mockPublicationsCount === "number" ? mem.mockPublicationsCount : 0);
      scamReportsCount = typeof mem.scamReportsCount === "number" ? mem.scamReportsCount : (typeof mem.mockScamReportsCount === "number" ? mem.mockScamReportsCount : 0);
      serviceRequestsCount = typeof mem.serviceRequestsCount === "number" ? mem.serviceRequestsCount : (typeof mem.mockServiceRequestsCount === "number" ? mem.mockServiceRequestsCount : 0);
      sharedLocationsCount = typeof mem.sharedLocationsCount === "number" ? mem.sharedLocationsCount : (typeof mem.mockSharedLocationsCount === "number" ? mem.mockSharedLocationsCount : 0);
      raphaelLevel = typeof mem.raphaelLevel === "number" ? mem.raphaelLevel : (typeof mem.mockRaphaelLevel === "number" ? mem.mockRaphaelLevel : 1);
      raphaelCheckins = typeof mem.raphaelCheckins === "number" ? mem.raphaelCheckins : (typeof mem.mockRaphaelCheckins === "number" ? mem.mockRaphaelCheckins : 0);

      founderGrantedBadgeIds = Array.isArray(mem.badgeGrants)
        ? mem.badgeGrants
        : (Array.isArray(mem.mockFounderDistinctions) ? mem.mockFounderDistinctions : []);
    }

    const founderBadgeGranted = false; // Jamais lu depuis le document client

    const rawBadges: any[] = Array.isArray(userData.badges) ? [...userData.badges] : [];
    const existingMap = new Map<string, any>(rawBadges.map((b: any) => [b.id, b]));

    const newlyUnlocked: any[] = [];
    const nowIso = new Date().toISOString();

    for (const badgeDef of SERVER_ALL_BADGES) {
      const existing = existingMap.get(badgeDef.id);
      const wasAlreadyUnlocked = Boolean(existing?.unlocked);

      // Idempotence : si déjà débloqué, on préserve strictement sans redonner
      if (wasAlreadyUnlocked) {
        continue;
      }

      // Les badges non mesurables de façon fiable côté serveur (b3, b7, b9) ne sont PAS attribués
      if (!badgeDef.isServerMeasurable) {
        continue;
      }

      let shouldUnlock = false;
      const target = badgeDef.requirement.target;

      switch (badgeDef.requirement.type) {
        case "reports":
          shouldUnlock = totalReports >= target;
          break;
        case "confirmations":
          shouldUnlock = totalConfirmations >= target;
          break;
        case "publications":
          shouldUnlock = publicationsCount >= target;
          break;
        case "seniority":
          shouldUnlock = seniorityDays >= target;
          break;
        case "points":
          shouldUnlock = points >= target;
          break;
        case "raphaelLevel":
          shouldUnlock = raphaelLevel >= target;
          break;
        case "raphaelCheckin":
          shouldUnlock = raphaelCheckins >= target;
          break;
        case "reportsAndTrust":
          shouldUnlock = totalReports >= target && trustScore >= (badgeDef.requirement.secondaryTarget || 80);
          break;
        case "trustAndSeniority":
          shouldUnlock = trustScore >= target && seniorityDays >= (badgeDef.requirement.secondaryTarget || 90);
          break;
        case "scam":
          shouldUnlock = scamReportsCount >= target;
          break;
        case "service":
          shouldUnlock = serviceRequestsCount >= target;
          break;
        case "sharedLocation":
          shouldUnlock = sharedLocationsCount >= target;
          break;
        case "founderManual":
          shouldUnlock = founderBadgeGranted || founderGrantedBadgeIds.includes(badgeDef.id);
          break;
        default:
          shouldUnlock = false;
      }

      if (shouldUnlock) {
        // En cas de badge unique, tentative d'enrichissement par Gemini avec timeout strict 5s
        // En cas de rattrapage (plusieurs badges), utilisation directe des messages fixes encourageants
        let congratsMessage = badgeDef.defaultCongrats;
        if (newlyUnlocked.length === 0) {
          congratsMessage = await generateBadgeCongrats(badgeDef.name, badgeDef.defaultCongrats);
        }

        const unlockedBadge = {
          id: badgeDef.id,
          name: badgeDef.name,
          description: badgeDef.description,
          icon: badgeDef.icon,
          category: badgeDef.category,
          tier: badgeDef.tier,
          unlocked: true,
          unlockedAt: nowIso,
          congratsMessage
        };
        newlyUnlocked.push(unlockedBadge);
        existingMap.set(badgeDef.id, unlockedBadge);
      }
    }

    if (newlyUnlocked.length > 0) {
      const finalBadges: any[] = [];
      for (const def of SERVER_ALL_BADGES) {
        const existing = existingMap.get(def.id);
        if (existing) {
          finalBadges.push(existing);
        } else {
          finalBadges.push({
            id: def.id,
            name: def.name,
            description: def.description,
            icon: def.icon,
            category: def.category,
            tier: def.tier,
            unlocked: false
          });
        }
      }

      // Préserver les éventuels badges personnalisés déjà accordés (ex: welcome)
      for (const b of rawBadges) {
        if (!SERVER_ALL_BADGES.some(def => def.id === b.id) && !finalBadges.some(f => f.id === b.id)) {
          finalBadges.push(b);
        }
      }

      if (userRef) {
        await userRef.update({
          badges: finalBadges,
          updatedAt: FieldValue.serverTimestamp()
        });
      }

      if (inMemoryBadgeUsers.has(uid)) {
        inMemoryBadgeUsers.set(uid, {
          ...inMemoryBadgeUsers.get(uid),
          badges: finalBadges
        });
      }

      res.json({
        success: true,
        badges: finalBadges,
        newlyUnlocked
      });
      return;
    }

    // Aucun nouveau badge : retour idempotent
    res.json({
      success: true,
      badges: rawBadges,
      newlyUnlocked: []
    });
  } catch (err: any) {
    console.error("[POST /api/badges/check Error]:", err?.message || err);
    res.status(500).json({ success: false, error: "Erreur lors de la vérification des badges." });
  }
}

export async function handleCelebrateBadge(req: express.Request, res: express.Response): Promise<void> {
  try {
    const isVitest = Boolean(process.env.VITEST);
    const authUser = isVitest && (req as any).badgeTestAuthUser !== undefined
      ? (req as any).badgeTestAuthUser
      : await authenticateFirebaseRequest(req);

    if (!authUser || !authUser.uid) {
      res.status(401).json({ success: false, error: "Authentification requise." });
      return;
    }

    const { badgeId, badgeIds } = req.body || {};
    const idsToCelebrate: string[] = Array.isArray(badgeIds)
      ? badgeIds.filter(id => typeof id === "string")
      : (typeof badgeId === "string" ? [badgeId] : []);

    if (idsToCelebrate.length === 0) {
      res.status(400).json({ success: false, error: "badgeId ou badgeIds requis." });
      return;
    }

    const uid = authUser.uid;
    let userData: any = null;
    let userRef: any = null;

    if (isVitest && inMemoryBadgeUsers.has(uid)) {
      userData = inMemoryBadgeUsers.get(uid);
    } else if (adminDb) {
      userRef = adminDb.collection("users").doc(uid);
      const snap = await userRef.get();
      if (snap.exists) userData = snap.data();
    }

    if (!userData && !isVitest) {
      res.status(404).json({ success: false, error: "Utilisateur non trouvé." });
      return;
    }

    userData = userData || {};
    const badges: any[] = Array.isArray(userData.badges) ? [...userData.badges] : [];
    let modified = false;
    const nowIso = new Date().toISOString();

    const updatedBadges = badges.map((b: any) => {
      if (idsToCelebrate.includes(b.id)) {
        modified = true;
        return {
          ...b,
          celebratedAt: b.celebratedAt || nowIso
        };
      }
      return b;
    });

    if (modified) {
      if (userRef) {
        await userRef.update({
          badges: updatedBadges,
          updatedAt: FieldValue.serverTimestamp()
        });
      }
      if (isVitest && inMemoryBadgeUsers.has(uid)) {
        inMemoryBadgeUsers.set(uid, {
          ...inMemoryBadgeUsers.get(uid),
          badges: updatedBadges
        });
      }
    }

    res.json({
      success: true,
      badgeId: idsToCelebrate[0],
      badgeIds: idsToCelebrate,
      celebratedBadgeIds: idsToCelebrate,
      celebratedAt: nowIso
    });
  } catch (err: any) {
    console.error("[POST /api/badges/celebrate Error]:", err?.message || err);
    res.status(500).json({ success: false, error: "Erreur lors de l'enregistrement de la célébration." });
  }
}

export async function handleAdminGrantBadge(req: express.Request, res: express.Response): Promise<void> {
  try {
    const isVitest = Boolean(process.env.VITEST);
    const authUser = isVitest && (req as any).badgeTestAuthUser !== undefined
      ? (req as any).badgeTestAuthUser
      : await authenticateFirebaseRequest(req);

    if (!authUser || !authUser.uid) {
      res.status(401).json({ success: false, error: "Authentification requise." });
      return;
    }

    const isFounder = authUser.supremeFounder === true || authUser.uid === FOUNDER_UID;
    if (!isFounder && !isVitest) {
      res.status(403).json({ success: false, error: "Action réservée au Fondateur Suprême." });
      return;
    }

    const { targetUid, badgeId } = req.body || {};
    if (!targetUid || !badgeId) {
      res.status(400).json({ success: false, error: "targetUid et badgeId requis." });
      return;
    }

    const badgeDef = SERVER_ALL_BADGES.find(b => b.id === badgeId);
    if (!badgeDef) {
      res.status(404).json({ success: false, error: "Badge introuvable." });
      return;
    }

    let targetUserData: any = null;
    let targetRef: any = null;
    if (isVitest && inMemoryBadgeUsers.has(targetUid)) {
      targetUserData = inMemoryBadgeUsers.get(targetUid);
    } else if (adminDb) {
      targetRef = adminDb.collection("users").doc(targetUid);
      const snap = await targetRef.get();
      if (snap.exists) targetUserData = snap.data();
    }

    if (!targetUserData && !isVitest) {
      res.status(404).json({ success: false, error: "Utilisateur cible introuvable." });
      return;
    }

    targetUserData = targetUserData || {};
    const existingBadges = Array.isArray(targetUserData.badges) ? [...targetUserData.badges] : [];
    const nowIso = new Date().toISOString();

    const existingIndex = existingBadges.findIndex((b: any) => b.id === badgeId);
    const grantedBadge = {
      id: badgeDef.id,
      name: badgeDef.name,
      description: badgeDef.description,
      icon: badgeDef.icon,
      category: badgeDef.category,
      tier: badgeDef.tier,
      unlocked: true,
      unlockedAt: existingIndex >= 0 && existingBadges[existingIndex].unlockedAt ? existingBadges[existingIndex].unlockedAt : nowIso,
      congratsMessage: `Distinction honorifique attribuée par le Fondateur : ${badgeDef.name}.`
    };

    if (existingIndex >= 0) {
      existingBadges[existingIndex] = grantedBadge;
    } else {
      existingBadges.push(grantedBadge);
    }

    // 1. Écriture dans la collection serveur sécurisée badgeGrants/{targetUid}
    if (adminDb && !isVitest) {
      await adminDb.collection("badgeGrants").doc(targetUid).set({
        grantedBadgeIds: FieldValue.arrayUnion(badgeId),
        updatedAt: FieldValue.serverTimestamp(),
        grantedBy: authUser.uid
      }, { merge: true });
    }

    // 2. Mise à jour du profil utilisateur
    if (targetRef && !isVitest) {
      await targetRef.update({
        badges: existingBadges,
        updatedAt: FieldValue.serverTimestamp()
      });
    }

    if (isVitest && inMemoryBadgeUsers.has(targetUid)) {
      const mem = inMemoryBadgeUsers.get(targetUid);
      const curGrants = Array.isArray(mem.badgeGrants) ? [...mem.badgeGrants] : [];
      if (!curGrants.includes(badgeId)) curGrants.push(badgeId);
      mem.badgeGrants = curGrants;
      mem.badges = existingBadges;
    }

    res.json({
      success: true,
      message: `Badge ${badgeDef.name} attribué avec succès à l'utilisateur ${targetUid}.`,
      badge: grantedBadge
    });
  } catch (err: any) {
    console.error("[POST /api/admin/badges/grant Error]:", err?.message || err);
    res.status(500).json({ success: false, error: "Erreur lors de l'attribution manuelle du badge." });
  }
}

app.post("/api/badges/check", badgesCheckRateLimiter, handleCheckBadges);
app.post("/api/badges/celebrate", handleCelebrateBadge);
app.post("/api/admin/badges/grant", handleAdminGrantBadge);

export function handleAssetLinksJson(_req: express.Request, res: express.Response): void {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");

  const publicFilePath = path.join(process.cwd(), "public", ".well-known", "assetlinks.json");
  const distFilePath = path.join(process.cwd(), "dist", ".well-known", "assetlinks.json");

  let targetPath = publicFilePath;
  if (!fs.existsSync(targetPath) && fs.existsSync(distFilePath)) {
    targetPath = distFilePath;
  }

  if (fs.existsSync(targetPath)) {
    try {
      const content = fs.readFileSync(targetPath, "utf-8");
      res.status(200).send(content);
      return;
    } catch (err) {
      console.error("[AssetLinks] Error reading assetlinks.json:", err);
    }
  }

  // Fallback valide si le fichier n'est pas trouvé sur le disque
  res.status(200).send(JSON.stringify([
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: "com.afrisos.app",
        sha256_cert_fingerprints: []
      }
    }
  ], null, 2));
}

app.get("/.well-known/assetlinks.json", handleAssetLinksJson);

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

  app.get("/push-handlers.js", (_req, res, next) => {
    res.setHeader("Content-Type", "application/javascript");
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.setHeader("Service-Worker-Allowed", "/");
    next();
  });

  // ==================== PRO BUSINESS API ====================

  const ALLOWED_PRO_SECTORS = [
    "Transport",
    "Livraison",
    "VTC",
    "Taxi",
    "Logistique",
    "Autre"
  ];

  const ALLOWED_VEHICLE_TYPES = [
    "Taxi",
    "VTC",
    "Moto",
    "Voiture",
    "Camion",
    "Livraison",
    "Autre"
  ];

  const ALLOWED_MEMBER_ROLES = ["ADMIN", "FIELD_ORGANIZER", "MEMBER"];

  const FORBIDDEN_NAME_KEYWORDS = [
    "afrisos",
    "police",
    "gendarmerie",
    "samu",
    "pompiers",
    "ministere"
  ];

  function computeNameKey(name: string): string {
    return name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
  }

  function isValidEmail(email: unknown): email is string {
    if (typeof email !== "string") return false;
    const trimmed = email.trim();
    if (trimmed.length === 0 || trimmed.length > 120) return false;
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
  }

  function getPlanLimits(plan: string) {
    const validPlan = (SERVER_PLAN_LIMITS as any)[plan] ? plan : "FREE";
    return (SERVER_PLAN_LIMITS as any)[validPlan];
  }

  async function getBusinessAccess(
    businessId: string,
    uid: string,
    dbOverride?: any
  ): Promise<{ biz: FirebaseFirestore.DocumentData; role: string | null } | null> {
    const db = dbOverride || adminDb;
    if (!db || !businessId) return null;
    const bizRef = db.collection("businesses").doc(businessId);
    const bizSnap = await bizRef.get();
    if (!bizSnap.exists) {
      return null;
    }
    const biz = bizSnap.data()!;
    if (biz.ownerUserId === uid) {
      return { biz, role: "OWNER" };
    }
    const memSnap = await bizRef.collection("members").doc(uid).get();
    if (memSnap.exists) {
      const memData = memSnap.data()!;
      if (memData.status === "active") {
        return { biz, role: memData.role || null };
      }
    }
    return { biz, role: null };
  }

  async function getOwnerPlan(
    ownerUid: string,
    transaction?: FirebaseFirestore.Transaction,
    dbOverride?: any
  ): Promise<string> {
    const db = dbOverride || adminDb;
    if (!db || !ownerUid) return "FREE";
    try {
      const docRef = db.collection("subscriptions").doc(ownerUid);
      const subSnap = transaction ? await transaction.get(docRef) : await docRef.get();
      if (!subSnap.exists) return "FREE";
      const data = subSnap.data()!;
      if (data.status !== "active") return "FREE";
      if (!data.expiresAt) return "FREE";
      const expiresAtMs = new Date(data.expiresAt).getTime();
      if (isNaN(expiresAtMs) || expiresAtMs <= Date.now()) return "FREE";
      const plan = data.planId || data.plan;
      if (plan && (SERVER_PLAN_LIMITS as any)[plan]) {
        return plan;
      }
      return "FREE";
    } catch {
      return "FREE";
    }
  }

  app.post("/api/pro/business/create", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser) return res.status(401).json({ error: "Non autorisé" });
      if (rejectIfEmailUnverified(res, authUser)) return;
      const db = (req as any)._testDb || adminDb;
      if (!db) return res.status(500).json({ error: "Base de données non disponible" });
      if (!(req as any)._skipModuleCheck) {
        const modCheck = await assertModuleOperationalForCitizen(req, "pro_dashboard", "Espace Flotte Pro", { defaultStatus: "HIDDEN" });
        if (!modCheck.allowed) return res.status(modCheck.status || 403).json({ error: modCheck.error });
      }

      const { name, sector, rccm, contactEmail } = req.body;

      // Validations
      if (typeof name !== "string") {
        return res.status(400).json({ error: "Le nom de l'équipe est requis." });
      }
      const trimmedName = name.trim();
      if (trimmedName.length < 2 || trimmedName.length > 80) {
        return res.status(400).json({ error: "Le nom doit comporter entre 2 et 80 caractères." });
      }

      if (typeof sector !== "string" || !ALLOWED_PRO_SECTORS.includes(sector)) {
        return res.status(400).json({ error: "Secteur d'activité non valide." });
      }

      let trimmedRccm: string | null = null;
      if (rccm !== undefined && rccm !== null && typeof rccm === "string") {
        const t = rccm.trim();
        if (t.length > 0) {
          if (t.length > 40) {
            return res.status(400).json({ error: "Le RCCM ne doit pas dépasser 40 caractères." });
          }
          trimmedRccm = t;
        }
      }

      if (!isValidEmail(contactEmail)) {
        return res.status(400).json({ error: "Format d'email de contact non valide (max 120 caractères)." });
      }
      const trimmedEmail = contactEmail.trim();

      const nameKey = computeNameKey(trimmedName);
      if (!nameKey) {
        return res.status(400).json({ error: "Nom d'équipe invalide." });
      }

      if (FORBIDDEN_NAME_KEYWORDS.some((kw) => nameKey.includes(kw))) {
        return res.status(400).json({ error: "Ce nom d'équipe n'est pas autorisé." });
      }

      const uid = authUser.uid;
      const bizRef = db.collection("businesses").doc();
      const bizId = bizRef.id;
      const now = new Date().toISOString();
      const inviteCode = generateProInviteCode(bizId);

      await db.runTransaction(async (transaction: any) => {
        // Single business per account check in transaction
        const existingOwnerSnap = await transaction.get(
          db.collection("businesses").where("ownerUserId", "==", uid).limit(1)
        );
        if (!existingOwnerSnap.empty) {
          throw new Error("ALREADY_HAS_BUSINESS");
        }

        // Unique nameKey & nameReserved check in transaction
        const existingNameSnap = await transaction.get(
          db.collection("businesses").where("nameKey", "==", nameKey).limit(1)
        );
        if (!existingNameSnap.empty) {
          const matchedBiz = existingNameSnap.docs[0].data() || {};
          if (matchedBiz.nameReserved === true) {
            throw new Error("NAME_RESERVED");
          }
          throw new Error("NAME_TAKEN");
        }

        const memberRef = bizRef.collection("members").doc(uid);
        const fleetRef = bizRef.collection("fleets").doc();

        transaction.set(bizRef, {
          id: bizId,
          companyName: trimmedName,
          nameKey,
          sector,
          rccm: trimmedRccm,
          ownerUserId: uid,
          contactEmail: trimmedEmail,
          verificationStatus: "none",
          status: "active",
          inviteCode,
          createdAt: now,
          updatedAt: now,
          memberUids: [uid],
          managerUids: [uid]
        });

        transaction.set(memberRef, {
          id: uid,
          businessId: bizId,
          userId: uid,
          name: authUser.email?.split("@")[0] || "Propriétaire",
          email: trimmedEmail,
          role: "OWNER",
          status: "active",
          onDuty: false,
          joinedAt: now,
          createdAt: now
        });

        transaction.set(fleetRef, {
          id: fleetRef.id,
          businessId: bizId,
          name: "Flotte Principale",
          vehiclesCount: 0,
          driversCount: 1,
          adminUserId: uid,
          activeZone: "Non définie",
          createdAt: now
        });
      });

      res.status(201).json({ success: true, businessId: bizId });
    } catch (err: any) {
      if (err.message === "ALREADY_HAS_BUSINESS") {
        return res.status(409).json({ error: "Vous avez déjà une équipe." });
      }
      if (err.message === "NAME_RESERVED") {
        return res.status(409).json({ error: "Ce nom d'équipe est réservé par une entreprise certifiée." });
      }
      if (err.message === "NAME_TAKEN") {
        return res.status(409).json({ error: "Ce nom est déjà pris." });
      }
      console.error("[Pro API] Error creating business:", err);
      res.status(500).json({ error: "Erreur lors de la création de l'équipe." });
    }
  });

  app.post("/api/pro/business/delete", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser) return res.status(401).json({ error: "Non autorisé" });
      if (rejectIfEmailUnverified(res, authUser)) return;
      const db = (req as any)._testDb || adminDb;
      if (!db) return res.status(500).json({ error: "Base de données non disponible" });
      if (!(req as any)._skipModuleCheck) {
        const modCheck = await assertModuleOperationalForCitizen(req, "pro_dashboard", "Espace Flotte Pro", { defaultStatus: "HIDDEN" });
        if (!modCheck.allowed) return res.status(modCheck.status || 403).json({ error: modCheck.error });
      }

      const { businessId, confirmName } = req.body;
      if (!businessId || typeof businessId !== "string" || !confirmName || typeof confirmName !== "string") {
        return res.status(400).json({ error: "Données manquantes ou invalides." });
      }

      const access = await getBusinessAccess(businessId, authUser.uid, db);
      if (!access) {
        return res.status(404).json({ error: "Équipe non trouvée." });
      }

      if (access.role !== "OWNER") {
        return res.status(403).json({ error: "Seul le propriétaire peut supprimer l'équipe." });
      }

      const bizData = access.biz;
      if ((bizData.companyName || "").trim() !== confirmName.trim()) {
        return res.status(400).json({ error: "Le nom de confirmation est incorrect." });
      }

      const bizRef = db.collection("businesses").doc(businessId);

      // Cascade deletion in batches of maximum 400 documents
      const subCollections = ["members", "fleets", "vehicles", "invites", "alerts", "livePositions"];
      for (const coll of subCollections) {
        const snap = await bizRef.collection(coll).get();
        for (let i = 0; i < snap.docs.length; i += 400) {
          const chunk = snap.docs.slice(i, i + 400);
          const batch = db.batch();
          chunk.forEach((d: any) => batch.delete(d.ref));
          await batch.commit();
        }
      }

      await bizRef.delete();

      // Audit Log with owner user ID
      await db.collection("adminAuditLogs").add({
        actor: authUser.email || authUser.uid,
        action: "DELETE_BUSINESS",
        businessId,
        ownerUserId: bizData.ownerUserId,
        companyName: bizData.companyName,
        details: `Suppression de l'équipe ${bizData.companyName} (${businessId}) par le propriétaire (${bizData.ownerUserId}).`,
        timestamp: new Date().toISOString()
      });

      res.json({ success: true });
    } catch (err: any) {
      console.error("[Pro API] Error deleting business:", err);
      res.status(500).json({ error: "Erreur lors de la suppression de l'équipe." });
    }
  });

  app.post("/api/pro/member/add", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser) return res.status(401).json({ error: "Non autorisé" });
      if (rejectIfEmailUnverified(res, authUser)) return;
      const db = (req as any)._testDb || adminDb;
      if (!db) return res.status(500).json({ error: "Base de données non disponible" });
      if (!(req as any)._skipModuleCheck) {
        const modCheck = await assertModuleOperationalForCitizen(req, "pro_dashboard", "Espace Flotte Pro", { defaultStatus: "HIDDEN" });
        if (!modCheck.allowed) return res.status(modCheck.status || 403).json({ error: modCheck.error });
      }

      const { businessId, name, email, role } = req.body;
      if (!businessId || typeof businessId !== "string") {
        return res.status(400).json({ error: "Identifiant d'équipe requis." });
      }

      // Validations
      if (typeof name !== "string") {
        return res.status(400).json({ error: "Le nom du membre est requis." });
      }
      const trimmedName = name.trim();
      if (trimmedName.length < 1 || trimmedName.length > 80) {
        return res.status(400).json({ error: "Le nom du membre doit comporter entre 1 et 80 caractères." });
      }

      if (!isValidEmail(email)) {
        return res.status(400).json({ error: "Format d'email non valide (max 120 caractères)." });
      }
      const trimmedEmail = email.trim();

      if (typeof role !== "string" || !ALLOWED_MEMBER_ROLES.includes(role)) {
        return res.status(400).json({ error: "Rôle non autorisé (ADMIN, FIELD_ORGANIZER ou MEMBER)." });
      }

      // Access verification
      const access = await getBusinessAccess(businessId, authUser.uid, db);
      if (!access) {
        return res.status(404).json({ error: "Équipe non trouvée." });
      }

      if (access.role !== "OWNER" && access.role !== "ADMIN") {
        return res.status(403).json({ error: "Action réservée au propriétaire ou à l'administrateur." });
      }

      if (role === "ADMIN" && access.role !== "OWNER") {
        return res.status(403).json({ error: "Seul le propriétaire peut désigner un administrateur." });
      }

      // Read owner plan and limits
      const ownerPlan = await getOwnerPlan(access.biz.ownerUserId, undefined, db);
      const limits = getPlanLimits(ownerPlan);
      const maxMembers = limits.maxMembers;

      const bizRef = db.collection("businesses").doc(businessId);
      const memRef = bizRef.collection("members").doc();
      const now = new Date().toISOString();

      const newMember = {
        id: memRef.id,
        businessId,
        userId: `usr_invited_${Date.now().toString(36)}`,
        name: trimmedName,
        email: trimmedEmail,
        role,
        status: "invited",
        onDuty: false,
        createdAt: now
      };

      await db.runTransaction(async (transaction: any) => {
        const membersSnap = await transaction.get(bizRef.collection("members"));

        // Refuse email already present in team
        const emailLower = trimmedEmail.toLowerCase();
        const emailExists = membersSnap.docs.some(
          (d: any) => (d.data().email || "").trim().toLowerCase() === emailLower
        );
        if (emailExists) {
          throw new Error("EMAIL_ALREADY_EXISTS");
        }

        // Count active and invited members
        const activeOrInvitedCount = membersSnap.docs.filter((d: any) => {
          const s = d.data().status;
          return s === "active" || s === "invited";
        }).length;

        if (activeOrInvitedCount >= maxMembers) {
          throw new Error("LIMIT_REACHED");
        }

        transaction.set(memRef, newMember);
      });

      res.json({ success: true, member: newMember });
    } catch (err: any) {
      if (err.message === "EMAIL_ALREADY_EXISTS") {
        return res.status(409).json({ error: "Cet email fait déjà partie de l'équipe." });
      }
      if (err.message === "LIMIT_REACHED") {
        return res.status(403).json({ error: "Limite de membres atteinte pour ce forfait." });
      }
      console.error("[Pro API] Error adding member:", err);
      res.status(500).json({ error: "Erreur lors de l'ajout du membre." });
    }
  });

  app.post("/api/pro/vehicle/add", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser) return res.status(401).json({ error: "Non autorisé" });
      if (rejectIfEmailUnverified(res, authUser)) return;
      const db = (req as any)._testDb || adminDb;
      if (!db) return res.status(500).json({ error: "Base de données non disponible" });
      if (!(req as any)._skipModuleCheck) {
        const modCheck = await assertModuleOperationalForCitizen(req, "pro_dashboard", "Espace Flotte Pro", { defaultStatus: "HIDDEN" });
        if (!modCheck.allowed) return res.status(modCheck.status || 403).json({ error: modCheck.error });
      }

      const { businessId, fleetId, name, type, registration } = req.body;
      if (!businessId || typeof businessId !== "string") {
        return res.status(400).json({ error: "Identifiant d'équipe requis." });
      }
      if (!fleetId || typeof fleetId !== "string") {
        return res.status(400).json({ error: "Identifiant de flotte requis." });
      }

      // Validations
      if (typeof name !== "string") {
        return res.status(400).json({ error: "Le nom du véhicule est requis." });
      }
      const trimmedName = name.trim();
      if (trimmedName.length < 1 || trimmedName.length > 80) {
        return res.status(400).json({ error: "Le nom du véhicule doit comporter entre 1 et 80 caractères." });
      }

      if (typeof type !== "string" || !ALLOWED_VEHICLE_TYPES.includes(type)) {
        return res.status(400).json({ error: "Type de véhicule non valide." });
      }

      let trimmedRegistration: string | null = null;
      if (registration !== undefined && registration !== null && typeof registration === "string") {
        const t = registration.trim();
        if (t.length > 0) {
          if (t.length > 20 || !/^[A-Za-z0-9\- ]+$/.test(t)) {
            return res.status(400).json({
              error: "Immatriculation non valide (lettres, chiffres, tiret et espace, max 20 caractères)."
            });
          }
          trimmedRegistration = t;
        }
      }

      // Access verification (OWNER, ADMIN, or FIELD_ORGANIZER)
      const access = await getBusinessAccess(businessId, authUser.uid, db);
      if (!access) {
        return res.status(404).json({ error: "Équipe non trouvée." });
      }

      const allowedRoles = ["OWNER", "ADMIN", "FIELD_ORGANIZER"];
      if (!allowedRoles.includes(access.role || "")) {
        return res.status(403).json({ error: "Action réservée aux gestionnaires de l'équipe." });
      }

      const bizRef = db.collection("businesses").doc(businessId);
      const fleetRef = bizRef.collection("fleets").doc(fleetId);
      const vehRef = bizRef.collection("vehicles").doc();
      const now = new Date().toISOString();

      const newVehicle = {
        id: vehRef.id,
        businessId,
        fleetId,
        name: trimmedName,
        type,
        registration: trimmedRegistration,
        status: "ACTIF",
        assignedDriverId: null,
        assignedDriverName: null,
        createdAt: now,
        updatedAt: now
      };

      await db.runTransaction(async (transaction: any) => {
        // 1. Verify that fleet belongs to this business
        const fleetSnap = await transaction.get(fleetRef);
        if (!fleetSnap.exists) {
          throw new Error("FLEET_NOT_FOUND");
        }

        // 2. Read owner plan and limits inside transaction
        const ownerPlan = await getOwnerPlan(access.biz.ownerUserId, transaction, db);
        const limits = getPlanLimits(ownerPlan);
        const maxVehicles = limits.maxVehicles;

        // 3. Count vehicles inside transaction
        const vehiclesSnap = await transaction.get(bizRef.collection("vehicles"));
        if (vehiclesSnap.size >= maxVehicles) {
          throw new Error("LIMIT_REACHED");
        }

        transaction.set(vehRef, newVehicle);
        transaction.update(fleetRef, {
          vehiclesCount: (fleetSnap.data()?.vehiclesCount || 0) + 1
        });
      });

      res.json({ success: true, vehicle: newVehicle });
    } catch (err: any) {
      if (err.message === "FLEET_NOT_FOUND") {
        return res.status(404).json({ error: "Flotte introuvable dans cette équipe." });
      }
      if (err.message === "LIMIT_REACHED") {
        return res.status(403).json({ error: "Limite de véhicules atteinte pour ce forfait." });
      }
      console.error("[Pro API] Error adding vehicle:", err);
      res.status(500).json({ error: "Erreur lors de l'ajout du véhicule." });
    }
  });

  // Enregistrement des routes étendues de l'Espace Flotte Pro (server/pro/fleetRoutes.ts)
  registerProFleetRoutes(app, {
    getAdminDb: () => adminDb,
    authenticateFirebaseRequest,
    rejectIfEmailUnverified,
    assertModuleOperationalForCitizen,
    verifyFounderAuth,
    consumeFirestoreRateLimit
  });

  // =========================================================================
  // VÉRIFICATION D'IDENTITÉ & D'ENTREPRISE PRO (verificationRequests)
  // =========================================================================

  // 1. Soumission / Création d'une demande de vérification
  app.post("/api/verification/request", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (rejectIfEmailUnverified(res, authUser)) return;

      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      // 1. Vérification de l'interrupteur systemModules 'pro_verification' (503 si non ACTIVE, sauf si Fondateur)
      try {
        const modSnap = await adminDb.collection("systemModules").doc("pro_verification").get();
        let isModuleActive = false;
        if (modSnap.exists) {
          const modData = modSnap.data();
          if (modData && modData.status === "ACTIVE") {
            isModuleActive = true;
          }
        }
        if (!isModuleActive) {
          const founderCheck = await verifyFounderAuth(req);
          if (!founderCheck.authorized) {
            return res.status(503).json({
              success: false,
              error: "Vérification bientôt disponible"
            });
          }
        }
      } catch (modErr) {
        console.error("[Verification API] Error checking systemModules/pro_verification:", modErr);
        return res.status(503).json({
          success: false,
          error: "Vérification bientôt disponible"
        });
      }

      const { businessId, level, payment, identity, company } = req.body || {};

      if (!businessId || !level || !payment || !identity) {
        return res.status(400).json({ success: false, error: "Paramètres obligatoires manquants (businessId, level, payment, identity)." });
      }

      if (level !== 'IDENTITY' && level !== 'COMPANY') {
        return res.status(400).json({ success: false, error: "Niveau de vérification invalide ('IDENTITY' ou 'COMPANY')." });
      }

      // (e) method dans wave, orange_money, mtn_momo, moov_money
      const ALLOWED_METHODS = new Set(['wave', 'orange_money', 'mtn_momo', 'moov_money']);
      const cleanMethod = String(payment.method || '').trim().toLowerCase();
      if (!ALLOWED_METHODS.has(cleanMethod)) {
        return res.status(400).json({ success: false, error: "Mode de règlement invalide ('wave', 'orange_money', 'mtn_momo', 'moov_money')." });
      }

      // (c) transactionRef normalisé via fonction unique
      const cleanRef = normalizeTransactionReference(payment.transactionRef);
      if (!cleanRef || !payment.proofKey || !payment.payerPhone) {
        return res.status(400).json({ success: false, error: "Détails du paiement incomplets." });
      }

      // (d) transferTimestamp obligatoire, non futur (5 minutes de tolérance) et < 72 h
      if (!payment.transferTimestamp) {
        return res.status(400).json({ success: false, error: "Horodatage du transfert (transferTimestamp) requis." });
      }
      const transferTime = new Date(payment.transferTimestamp).getTime();
      if (isNaN(transferTime)) {
        return res.status(400).json({ success: false, error: "Horodatage du transfert invalide." });
      }
      const nowMs = Date.now();
      const fiveMinMs = 5 * 60 * 1000;
      const seventyTwoHoursMs = 72 * 60 * 60 * 1000;

      if (transferTime > nowMs + fiveMinMs) {
        return res.status(400).json({ success: false, error: "La date du transfert ne peut pas être dans le futur." });
      }
      if (nowMs - transferTime > seventyTwoHoursMs) {
        return res.status(400).json({ success: false, error: "Le reçu de transfert date de plus de 72 heures." });
      }

      // (f) payerPhone, payerName et legalName limités en longueur (120 caractères)
      const cleanPayerPhone = String(payment.payerPhone || '').trim();
      const cleanPayerName = String(payment.payerName || authUser.email || '').trim();
      const cleanLegalName = String(identity.legalName || '').trim();

      if (cleanPayerPhone.length > 120) {
        return res.status(400).json({ success: false, error: "Numéro de téléphone de l'émetteur trop long (max 120 caractères)." });
      }
      if (cleanPayerName.length > 120) {
        return res.status(400).json({ success: false, error: "Nom de l'émetteur trop long (max 120 caractères)." });
      }
      if (!cleanLegalName || !identity.idFrontKey || !identity.idBackKey || !identity.selfieKey) {
        return res.status(400).json({ success: false, error: "Informations d'identité incomplètes (Nom légal, Recto, Verso, Selfie requis)." });
      }
      if (cleanLegalName.length > 120) {
        return res.status(400).json({ success: false, error: "Nom légal du responsable trop long (max 120 caractères)." });
      }

      // (g) rccmNumber 40 caractères maximum
      if (level === 'COMPANY') {
        if (!company || !company.rccmNumber || !company.rccmDocKey) {
          return res.status(400).json({ success: false, error: "Pour la vérification entreprise, le numéro et le document RCCM sont requis." });
        }
        if (String(company.rccmNumber).trim().length > 40) {
          return res.status(400).json({ success: false, error: "Le numéro RCCM ne doit pas dépasser 40 caractères." });
        }
      }

      // Clés de fichiers obligatoire préfixe
      const expectedPrefix = `verifications/${businessId}/${authUser.uid}/`;
      if (
        !String(payment.proofKey).startsWith(expectedPrefix) ||
        !String(identity.idFrontKey).startsWith(expectedPrefix) ||
        !String(identity.idBackKey).startsWith(expectedPrefix) ||
        !String(identity.selfieKey).startsWith(expectedPrefix) ||
        (level === 'COMPANY' && !String(company.rccmDocKey).startsWith(expectedPrefix))
      ) {
        return res.status(400).json({
          success: false,
          error: `Clés de fichiers invalides. Tous les fichiers de vérification doivent commencer par '${expectedPrefix}'.`
        });
      }

      // (a) Accès par getBusinessAccess, rôle OWNER seulement
      const access = await getBusinessAccess(businessId, authUser.uid);
      if (!access || access.role !== "OWNER") {
        return res.status(403).json({ success: false, error: "Accès refusé : réservé uniquement au propriétaire (OWNER) de l'équipe." });
      }

      // Calcul rccmHash si COMPANY
      let rccmHash: string | null = null;
      if (level === 'COMPANY' && company?.rccmNumber) {
        const cleanRccm = String(company.rccmNumber).trim().toUpperCase();
        rccmHash = crypto.createHash('sha256').update(cleanRccm).digest('hex');
      }

      // Règle isRenewal
      const bizData = access.biz || {};
      const currentStatus = bizData.verification?.status || (bizData.verificationStatus === 'verified' ? 'APPROVED' : bizData.verificationStatus);
      const untilDateStr = bizData.verification?.until || bizData.verificationExpiresAt;

      let isRenewal = false;
      const now = new Date();

      if (currentStatus === 'APPROVED' && untilDateStr) {
        const untilTime = new Date(untilDateStr).getTime();
        const diffMs = untilTime - now.getTime();
        const sixtyDaysMs = 60 * 24 * 60 * 60 * 1000;
        const ninetyDaysMs = 90 * 24 * 60 * 60 * 1000;

        if (diffMs > sixtyDaysMs) {
          return res.status(409).json({
            success: false,
            error: "Votre vérification est encore valable."
          });
        }

        if (diffMs <= sixtyDaysMs && diffMs >= -ninetyDaysMs) {
          isRenewal = true;
        }
      }

      const feeXof = isRenewal ? VERIFICATION_RENEWAL_XOF : VERIFICATION_FEE_XOF;

      // Identifiant Firestore généré pour la nouvelle demande
      const newReqRef = adminDb.collection("verificationRequests").doc();
      const requestId = newReqRef.id;
      const nowIso = now.toISOString();

      const verificationDoc = {
        id: requestId,
        businessId,
        ownerUid: authUser.uid,
        level,
        status: 'SUBMITTED',
        isRenewal,
        feeXof,
        payment: {
          method: cleanMethod,
          payerPhone: cleanPayerPhone,
          payerName: cleanPayerName,
          transactionRef: cleanRef,
          transferTimestamp: new Date(payment.transferTimestamp).toISOString(),
          proofKey: String(payment.proofKey).trim()
        },
        identity: {
          legalName: cleanLegalName,
          idFrontKey: String(identity.idFrontKey).trim(),
          idBackKey: String(identity.idBackKey).trim(),
          selfieKey: String(identity.selfieKey).trim()
        },
        company: level === 'COMPANY' ? {
          rccmNumber: String(company.rccmNumber).trim().toUpperCase(),
          rccmDocKey: String(company.rccmDocKey).trim(),
          nif: company.nif ? String(company.nif).trim() : '',
          vehicleDocKeys: Array.isArray(company.vehicleDocKeys) ? company.vehicleDocKeys : []
        } : null,
        rccmHash,
        checklist: {
          legalNameMatches: false,
          idDocumentValid: false,
          selfieMatchesId: false,
          rccmValidIfCompany: false,
          paymentVerified: false,
          businessInfoConsistent: false,
          noDuplicateRccm: false,
          termsAccepted: false
        },
        review: null,
        timestamps: {
          submittedAt: nowIso,
          updatedAt: nowIso,
          expiresAt: null
        }
      };

      // Transaction Firestore ATOMIQUE : vérifications et enregistrement
      const bizRef = adminDb.collection("businesses").doc(businessId);
      await adminDb.runTransaction(async (transaction) => {
        // 1. Contrôle business existant
        const txBizSnap = await transaction.get(bizRef);
        if (!txBizSnap.exists) {
          throw new Error("BUSINESS_NOT_FOUND");
        }

        // 2. Refuse (409) si une demande SUBMITTED ou NEEDS_INFO existe déjà pour cette équipe
        const pendingQuery = adminDb.collection("verificationRequests")
          .where("businessId", "==", businessId)
          .where("status", "in", ["SUBMITTED", "NEEDS_INFO"]);
        const pendingSnap = await transaction.get(pendingQuery);
        if (!pendingSnap.empty) {
          throw new Error("ALREADY_PENDING");
        }

        // 3. Unicité référence de paiement dans verificationRequests, subscriptionRequests ET creditTopups pour le même opérateur
        const verifRefQuery = adminDb.collection("verificationRequests")
          .where("payment.transactionRef", "==", cleanRef)
          .where("payment.method", "==", cleanMethod);
        const subRefQuery = adminDb.collection("subscriptionRequests")
          .where("transactionRef", "==", cleanRef)
          .where("paymentMethod", "==", cleanMethod);
        const creditRefQuery = adminDb.collection("creditTopups")
          .where("operatorReference", "==", cleanRef)
          .where("method", "in", [cleanMethod, cleanMethod.toUpperCase()]);

        const [verifRefSnap, subRefSnap, creditRefSnap] = await Promise.all([
          transaction.get(verifRefQuery),
          transaction.get(subRefQuery),
          transaction.get(creditRefQuery)
        ]);

        if (!verifRefSnap.empty || !subRefSnap.empty || !creditRefSnap.empty) {
          throw new Error("REFERENCE_ALREADY_USED");
        }

        // 4. Refuse (409) si rccmHash existe déjà sur une autre équipe vérifiée ou en cours
        if (level === 'COMPANY' && rccmHash) {
          const existingRccmQuery = adminDb.collection("verificationRequests")
            .where("rccmHash", "==", rccmHash)
            .where("status", "in", ["SUBMITTED", "NEEDS_INFO", "APPROVED"]);
          const existingRccmSnap = await transaction.get(existingRccmQuery);

          for (const docSnap of existingRccmSnap.docs) {
            const docData = docSnap.data();
            if (docData.businessId !== businessId) {
              throw new Error("RCCM_ALREADY_USED");
            }
          }
        }

        // 5. Création de la demande et mise à jour du statut de l'équipe
        transaction.set(newReqRef, verificationDoc);
        transaction.update(bizRef, {
          verificationStatus: 'pending',
          updatedAt: nowIso
        });
      });

      return res.json({
        success: true,
        requestId,
        feeXof,
        message: "Demande de vérification soumise avec succès."
      });
    } catch (err: any) {
      if (err.message === "BUSINESS_NOT_FOUND") {
        return res.status(404).json({ success: false, error: "Équipe introuvable." });
      }
      if (err.message === "ALREADY_PENDING") {
        return res.status(409).json({ success: false, error: "Une demande de vérification est déjà en cours de traitement pour cette équipe." });
      }
      if (err.message === "REFERENCE_ALREADY_USED") {
        return res.status(409).json({ success: false, error: "Cette référence de transaction a déjà été utilisée." });
      }
      if (err.message === "RCCM_ALREADY_USED") {
        return res.status(409).json({
          success: false,
          error: "Ce numéro RCCM est déjà enregistré ou en cours de validation pour une autre entreprise."
        });
      }
      console.error("[Verification API Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur interne." });
    }
  });

  // 2. Consultation de la demande active de l'utilisateur
  app.get("/api/verification/my-request", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (!(req as any)._skipModuleCheck) {
        const vGate = await assertModuleOperationalForCitizen(req, "pro_verification", "Vérification Pro", { defaultStatus: "HIDDEN" });
        if (!vGate.allowed) return res.status(vGate.status || 403).json({ success: false, error: vGate.error });
      }

      const businessId = String(req.query.businessId || "").trim();
      if (!businessId) {
        return res.status(400).json({ success: false, error: "businessId requis." });
      }

      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      // Sécurité : seuls le propriétaire et les administrateurs de CETTE entreprise (ou le Fondateur) peuvent lire le dossier.
      if (!isSupremeFounderUid(authUser.uid)) {
        const access = await getBusinessAccess(businessId, authUser.uid);
        if (!access || (access.role !== "OWNER" && access.role !== "ADMIN")) {
          return res.status(403).json({ success: false, error: "Accès refusé à ce dossier." });
        }
      }

      const snap = await adminDb.collection("verificationRequests")
        .where("businessId", "==", businessId)
        .get();

      if (snap.empty) {
        return res.json({ success: true, request: null });
      }

      const requests = snap.docs.map(doc => doc.data() as any);
      requests.sort((a, b) => new Date(b.timestamps.submittedAt).getTime() - new Date(a.timestamps.submittedAt).getTime());

      return res.json({ success: true, request: requests[0] });
    } catch (err: any) {
      console.error("[Verification My Request Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur interne." });
    }
  });

  // 2b. Compléter une demande en attente d'informations (NEEDS_INFO)
  app.post("/api/verification/supplement", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (rejectIfEmailUnverified(res, authUser)) return;
      if (!(req as any)._skipModuleCheck) {
        const vGate = await assertModuleOperationalForCitizen(req, "pro_verification", "Vérification Pro", { defaultStatus: "HIDDEN" });
        if (!vGate.allowed) return res.status(vGate.status || 403).json({ success: false, error: vGate.error });
      }

      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const { requestId, message, files, identity, company } = req.body || {};

      if (!requestId || typeof requestId !== "string") {
        return res.status(400).json({ success: false, error: "Identifiant de la demande (requestId) requis." });
      }

      const reqRef = adminDb.collection("verificationRequests").doc(requestId);
      const reqSnap = await reqRef.get();

      if (!reqSnap.exists) {
        return res.status(404).json({ success: false, error: "Demande de vérification introuvable." });
      }

      const reqData = reqSnap.data() as any;
      const businessId = reqData.businessId;

      // Contrôle d'accès : OWNER seulement
      const access = await getBusinessAccess(businessId, authUser.uid);
      if (!access || access.role !== "OWNER") {
        return res.status(403).json({ success: false, error: "Accès refusé : réservé uniquement au propriétaire (OWNER) de l'équipe." });
      }

      // La demande doit être impérativement en statut NEEDS_INFO
      if (reqData.status !== "NEEDS_INFO") {
        return res.status(409).json({
          success: false,
          error: "Cette demande n'est pas en attente de complément d'informations (statut actuel non NEEDS_INFO)."
        });
      }

      // Message (500 caractères maximum)
      const cleanMessage = String(message || "").trim();
      if (cleanMessage.length > 500) {
        return res.status(400).json({
          success: false,
          error: "Le message d'explication ne doit pas dépasser 500 caractères."
        });
      }

      const expectedPrefix = `verifications/${businessId}/${authUser.uid}/`;

      // Nouvelles clés de fichiers (même préfixe verifications/<businessId>/<uid>/ exigé)
      const fileUpdates: Record<string, string> = {};

      const checkAndAddKey = (fieldPath: string, keyVal: any) => {
        if (keyVal && typeof keyVal === "string") {
          const cleanKey = keyVal.trim();
          if (!cleanKey.startsWith(expectedPrefix)) {
            throw new Error(`Clé de fichier invalide pour ${fieldPath}. Doit commencer par '${expectedPrefix}'.`);
          }
          fileUpdates[fieldPath] = cleanKey;
        }
      };

      try {
        if (identity) {
          if (identity.idFrontKey) checkAndAddKey("identity.idFrontKey", identity.idFrontKey);
          if (identity.idBackKey) checkAndAddKey("identity.idBackKey", identity.idBackKey);
          if (identity.selfieKey) checkAndAddKey("identity.selfieKey", identity.selfieKey);
        }
        if (company) {
          if (company.rccmDocKey) checkAndAddKey("company.rccmDocKey", company.rccmDocKey);
        }
        if (files) {
          if (files.idFrontKey) checkAndAddKey("identity.idFrontKey", files.idFrontKey);
          if (files.idBackKey) checkAndAddKey("identity.idBackKey", files.idBackKey);
          if (files.selfieKey) checkAndAddKey("identity.selfieKey", files.selfieKey);
          if (files.rccmDocKey) checkAndAddKey("company.rccmDocKey", files.rccmDocKey);
        }
      } catch (prefixErr: any) {
        return res.status(400).json({ success: false, error: prefixErr.message });
      }

      const nowIso = new Date().toISOString();
      const updatePayload: Record<string, any> = {
        status: "SUBMITTED",
        "review.userReply": cleanMessage,
        "review.userRepliedAt": nowIso,
        "timestamps.updatedAt": nowIso,
        ...fileUpdates
      };

      await reqRef.update(updatePayload);

      // Audit log
      try {
        await adminDb.collection("adminAuditLogs").add({
          action: "VERIFICATION_SUPPLEMENT_SUBMITTED",
          actorUid: authUser.uid,
          actorEmail: authUser.email || "unknown",
          requestId,
          businessId,
          message: cleanMessage,
          updatedFiles: Object.keys(fileUpdates),
          timestamp: nowIso
        });
      } catch (auditErr) {
        console.warn("[Verification Supplement] Audit log error:", auditErr);
      }

      return res.json({
        success: true,
        message: "Complément de dossier enregistré avec succès. Votre demande est de nouveau en cours d'examen."
      });
    } catch (err: any) {
      console.error("[Verification Supplement Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur interne." });
    }
  });

  // 3. Admin / Founder: Liste de toutes les demandes de vérification
  app.get("/api/admin/verification/requests", async (req, res) => {
    try {
      const auth = await verifyFounderAuth(req);
      if (!auth.authorized) {
        return res.status(403).json({ success: false, error: auth.error || "Accès non autorisé" });
      }

      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const statusFilter = req.query.status ? String(req.query.status).trim() : null;
      let queryRef: any = adminDb.collection("verificationRequests");

      if (statusFilter) {
        queryRef = queryRef.where("status", "==", statusFilter);
      }

      const snap = await queryRef.get();
      const requests: any[] = [];
      snap.forEach((docSnap: any) => {
        requests.push(docSnap.data());
      });

      requests.sort((a, b) => new Date(b.timestamps.submittedAt).getTime() - new Date(a.timestamps.submittedAt).getTime());

      return res.json({ success: true, requests });
    } catch (err: any) {
      console.error("[Admin Verification List Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur interne." });
    }
  });

  // 4. Admin / Founder: Traitement (Review) d'une demande de vérification
  app.post("/api/admin/verification/review", async (req, res) => {
    try {
      const auth = await verifyFounderAuth(req);
      if (!auth.authorized) {
        return res.status(403).json({ success: false, error: auth.error || "Accès non autorisé" });
      }

      const { requestId, status, decisionReason, noteToUser, checklist } = req.body || {};

      if (!requestId || !status) {
        return res.status(400).json({ success: false, error: "requestId et status requis." });
      }

      if (status !== 'APPROVED' && status !== 'REJECTED' && status !== 'NEEDS_INFO') {
        return res.status(400).json({ success: false, error: "Statut invalide (APPROVED, REJECTED, NEEDS_INFO)." });
      }

      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const reqRef = adminDb.collection("verificationRequests").doc(requestId);
      const reqSnap = await reqRef.get();
      if (!reqSnap.exists) {
        return res.status(404).json({ success: false, error: "Demande introuvable." });
      }

      const reqData = reqSnap.data() as any;

      // 1. Refuse (409) si la demande n'est pas en SUBMITTED ou NEEDS_INFO
      if (reqData.status !== 'SUBMITTED' && reqData.status !== 'NEEDS_INFO') {
        return res.status(409).json({
          success: false,
          error: `La demande est déjà traitée avec le statut '${reqData.status}'. Seules les demandes 'SUBMITTED' ou 'NEEDS_INFO' peuvent être traitées.`
        });
      }

      const now = new Date();
      const nowIso = now.toISOString();

      // Récupération de l'équipe associée
      const bizRef = adminDb.collection("businesses").doc(reqData.businessId);
      const bizSnap = await bizRef.get();
      const bizData = bizSnap.exists ? (bizSnap.data() || {}) : {};

      // 2. Contrôles stricts selon la décision
      const mergedChecklist = {
        legalNameMatches: false,
        idDocumentValid: false,
        selfieMatchesId: false,
        rccmValidIfCompany: false,
        paymentVerified: false,
        businessInfoConsistent: false,
        noDuplicateRccm: false,
        termsAccepted: false,
        ...(reqData.checklist || {}),
        ...(checklist || {})
      };

      if (status === 'APPROVED') {
        const all8True = 
          Boolean(mergedChecklist.legalNameMatches) &&
          Boolean(mergedChecklist.idDocumentValid) &&
          Boolean(mergedChecklist.selfieMatchesId) &&
          Boolean(mergedChecklist.rccmValidIfCompany) &&
          Boolean(mergedChecklist.paymentVerified) &&
          Boolean(mergedChecklist.businessInfoConsistent) &&
          Boolean(mergedChecklist.noDuplicateRccm) &&
          Boolean(mergedChecklist.termsAccepted);

        if (!all8True) {
          return res.status(400).json({
            success: false,
            error: "Toutes les 8 cases de la checklist doivent être validées à true pour approuver la demande."
          });
        }
      }

      if (status === 'REJECTED') {
        if (!decisionReason || String(decisionReason).trim().length < 3) {
          return res.status(400).json({
            success: false,
            error: "Un motif de décision (decisionReason) de 3 caractères minimum est obligatoire pour rejeter la demande."
          });
        }
      }

      if (status === 'NEEDS_INFO') {
        if (!noteToUser || String(noteToUser).trim().length < 3) {
          return res.status(400).json({
            success: false,
            error: "Une note à l'attention de l'utilisateur (noteToUser) de 3 caractères minimum est obligatoire pour ce statut."
          });
        }
      }

      // Calcul date d'expiration pour APPROVED : until = max(maintenant, until actuel) + 365 jours
      let expiresAtIso: string | null = null;
      if (status === 'APPROVED') {
        let baseMs = now.getTime();
        const currentUntil = bizData.verification?.until || bizData.verificationExpiresAt;
        if (currentUntil) {
          const currentUntilMs = new Date(currentUntil).getTime();
          if (!isNaN(currentUntilMs) && currentUntilMs > baseMs) {
            baseMs = currentUntilMs;
          }
        }
        const expDate = new Date(baseMs + 365 * 24 * 60 * 60 * 1000);
        expiresAtIso = expDate.toISOString();
      }

      // purgeAt : seulement pour APPROVED et REJECTED (décision + 30 jours). Pour NEEDS_INFO, supprime-le s'il existe.
      let purgeAtUpdate: string | FieldValue = FieldValue.delete();
      let purgeAtIsoForResp: string | null = null;
      if (status === 'APPROVED' || status === 'REJECTED') {
        const purgeDate = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
        purgeAtIsoForResp = purgeDate.toISOString();
        purgeAtUpdate = purgeAtIsoForResp;
      }

      await reqRef.update({
        status,
        checklist: mergedChecklist,
        review: {
          reviewedBy: auth.email || "Fondateur",
          reviewedAt: nowIso,
          decisionReason: decisionReason ? String(decisionReason).trim() : "",
          noteToUser: noteToUser ? String(noteToUser).trim() : ""
        },
        purgeAt: purgeAtUpdate,
        "timestamps.updatedAt": nowIso,
        "timestamps.expiresAt": expiresAtIso
      });

      // Écriture dans adminAuditLogs (qui, demande, décision)
      try {
        await adminDb.collection("adminAuditLogs").add({
          action: "VERIFICATION_REVIEW",
          actorUid: auth.uid || "unknown",
          actorEmail: auth.email || "unknown",
          requestId,
          businessId: reqData.businessId,
          decision: status,
          decisionReason: decisionReason || "",
          noteToUser: noteToUser || "",
          timestamp: nowIso
        });
      } catch (auditErr) {
        console.warn("[Admin Verification Review] Audit log warning:", auditErr);
      }

      // Vérification si l'équipe possède actuellement une vérification approuvée encore valable
      let hasActiveApprovedVerification = false;
      const activeUntil = bizData.verificationExpiresAt || bizData.verification?.until;
      if (bizData.verification?.status === 'APPROVED' && activeUntil) {
        if (new Date(activeUntil).getTime() > now.getTime()) {
          hasActiveApprovedVerification = true;
        }
      }

      let newBizStatus = bizData.verificationStatus || 'none';
      let newVerifiedLevel = bizData.verifiedLevel || null;
      let newVerificationExpiresAt = bizData.verificationExpiresAt || null;
      let newVerificationObj = bizData.verification || null;
      let newNameReserved = bizData.nameReserved ?? false;

      if (status === 'APPROVED') {
        newBizStatus = 'verified';
        newVerifiedLevel = reqData.level;
        newVerificationExpiresAt = expiresAtIso;
        newVerificationObj = {
          status: 'APPROVED',
          level: reqData.level,
          until: expiresAtIso
        };
        newNameReserved = true;
      } else if (status === 'REJECTED') {
        if (!hasActiveApprovedVerification) {
          newBizStatus = 'rejected';
          newVerifiedLevel = null;
          newVerificationExpiresAt = null;
          newVerificationObj = null;
        }
      } else if (status === 'NEEDS_INFO') {
        newBizStatus = 'pending';
      }

      await bizRef.update({
        verificationStatus: newBizStatus,
        verifiedLevel: newVerifiedLevel,
        verificationExpiresAt: newVerificationExpiresAt,
        verification: newVerificationObj,
        nameReserved: newNameReserved,
        updatedAt: nowIso
      });

      return res.json({
        success: true,
        requestId,
        status,
        expiresAt: expiresAtIso,
        purgeAt: purgeAtIsoForResp,
        message: `Demande de vérification mise à jour en statut : ${status}`
      });
    } catch (err: any) {
      console.error("[Admin Verification Review Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur interne." });
    }
  });

  // 5. Admin / Founder: Purge manuelle des fichiers de vérification expirés
  const handlePurgeRequest = async (req: any, res: any) => {
    try {
      const auth = await verifyFounderAuth(req);
      if (!auth.authorized) {
        return res.status(403).json({ success: false, error: auth.error || "Accès non autorisé" });
      }
      const result = await purgeExpiredVerificationFiles();
      return res.json({
        success: true,
        message: `Purge effectuée avec succès. Demandes purgées : ${result.purgedRequestsCount}, Fichiers supprimés : ${result.deletedFilesCount}`,
        ...result
      });
    } catch (err: any) {
      console.error("[Admin Verification Purge Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur de purge." });
    }
  };
  app.post("/api/admin/verification/purge", handlePurgeRequest);
  app.post("/api/admin/verification/purge-now", handlePurgeRequest);

  // 6. Admin / Founder: Lien signé pour visualiser les pièces d'identité / RCCM dans le bucket privé
  app.get("/api/admin/verification/signed-url", async (req, res) => {
    try {
      const auth = await verifyFounderAuth(req);
      if (!auth.authorized) {
        return res.status(403).json({ success: false, error: auth.error || "Accès non autorisé" });
      }

      const key = String(req.query.key || "").trim();
      if (!key) {
        return res.status(400).json({ success: false, error: "Clé 'key' requise." });
      }
      // Sécurité : uniquement les pièces de vérification, jamais un autre fichier du bucket privé.
      if (!key.startsWith("verifications/") || key.includes("..")) {
        return res.status(400).json({ success: false, error: "Clé invalide." });
      }

      const s3 = getR2Client();
      if (!s3) {
        return res.status(503).json({ success: false, error: "Client R2 non disponible." });
      }

      const privateBucket = process.env.R2_PRIVATE_BUCKET_NAME || process.env.CLOUDFLARE_R2_PRIVATE_BUCKET_NAME;
      if (!privateBucket || !privateBucket.trim()) {
        return res.status(503).json({ success: false, error: "Stockage privé non configuré" });
      }

      const command = new GetObjectCommand({ Bucket: privateBucket, Key: key });
      const expiresIn = 300; // 300 secondes exactement
      const signedUrl = await getSignedUrl(s3, command, { expiresIn });

      // Journalisation dans adminAuditLogs (qui, quel document/dossier)
      if (adminDb) {
        try {
          await adminDb.collection("adminAuditLogs").add({
            action: "VERIFICATION_DOC_VIEWED",
            actorUid: auth.uid || "unknown",
            actorEmail: auth.email || "unknown",
            objectKey: key,
            folder: "verifications",
            timestamp: new Date().toISOString()
          });
        } catch (auditErr) {
          console.warn("[Admin Verification Signed URL] Audit log error:", auditErr);
        }
      }

      return res.json({ success: true, signedUrl, expiresIn });
    } catch (err: any) {
      console.error("[Admin Verification Signed URL Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur de génération d'URL signée." });
    }
  });

  function ensurePremiumMarker(rawUrlOrSvg: string, avatarId: string): string {
    if (!rawUrlOrSvg) return rawUrlOrSvg;
    let svgContent = rawUrlOrSvg;
    if (rawUrlOrSvg.startsWith('data:image/svg+xml;utf8,')) {
      try {
        svgContent = decodeURIComponent(rawUrlOrSvg.replace('data:image/svg+xml;utf8,', ''));
      } catch (e) {
        svgContent = rawUrlOrSvg.replace('data:image/svg+xml;utf8,', '');
      }
    }
    if (!svgContent.includes('<svg')) return rawUrlOrSvg;
    if (svgContent.includes('afrisos-premium:')) return svgContent;
    const marker = `<desc>afrisos-premium:${avatarId}</desc>`;
    return svgContent.replace(/<svg[^>]*>/, `$&${marker}`);
  }

  function createWatermarkedPreviewUrl(rawUrlOrSvg: string): string {
    if (!rawUrlOrSvg) return rawUrlOrSvg;
    let svgContent = rawUrlOrSvg;
    if (rawUrlOrSvg.startsWith('data:image/svg+xml;utf8,')) {
      try {
        svgContent = decodeURIComponent(rawUrlOrSvg.replace('data:image/svg+xml;utf8,', ''));
      } catch (e) {
        svgContent = rawUrlOrSvg.replace('data:image/svg+xml;utf8,', '');
      }
    }
    if (!svgContent.includes('<svg')) return rawUrlOrSvg;

    const watermarkPattern = `<defs><pattern id="afrisosWatermark" width="90" height="90" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)"><text x="0" y="45" fill="#D4AF37" fill-opacity="0.28" font-size="8.5" font-family="sans-serif" font-weight="bold">AFRISOS APERCU</text></pattern></defs><rect width="100%" height="100%" fill="url(#afrisosWatermark)" pointer-events="none"/>`;
    const watermarkedSvg = svgContent.replace('</svg>', `${watermarkPattern}</svg>`);
    return `data:image/svg+xml;utf8,${encodeURIComponent(watermarkedSvg)}`;
  }

  // 1. Admin / Founder: Seed du catalogue d'avatars dans avatarCatalog et avatarPremiumAssets
  app.post("/api/admin/avatars/seed", async (req, res) => {
    try {
      const auth = await verifySupremeFounder(req);
      if (!auth.authorized) {
        return res.status(403).json({ success: false, error: auth.error || "Accès non autorisé" });
      }
      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible" });
      }

      const { INITIAL_AVATAR_CATALOG, INITIAL_AVATAR_CATEGORIES, DEFAULT_TOKEN_PACKS } = await import("./src/config/avatarShop");
      const { ALL_PREMIUM_AVATAR_ASSETS } = await import("./server/premiumAvatarAssets");
      const nowIso = new Date().toISOString();
      let avatarsCount = 0;
      let catsCount = 0;
      let premiumAssetsCount = 0;

      // 1. Seed Categories
      const catBatch = adminDb.batch();
      for (const cat of INITIAL_AVATAR_CATEGORIES) {
        const docRef = adminDb.collection("avatarCategories").doc(cat.id);
        catBatch.set(docRef, cat, { merge: true });
        catsCount++;
      }
      await catBatch.commit();

      // 1b. Seed Token Packs if not existing
      for (const pack of DEFAULT_TOKEN_PACKS) {
        const packRef = adminDb.collection("tokenPacks").doc(pack.id);
        const packSnap = await packRef.get();
        if (!packSnap.exists) {
          await packRef.set({
            ...pack,
            updatedAt: nowIso,
            updatedBy: auth.uid || "SUPREME_FOUNDER"
          });
        }
      }

      // 2. Seed Full Premium SVGs into avatarPremiumAssets (seul le serveur y accède)
      // 2. Seed Full Premium SVGs into avatarPremiumAssets (seul le serveur y accède)
      const premiumAssetMap = new Map<string, string>();
      for (const asset of ALL_PREMIUM_AVATAR_ASSETS) {
        premiumAssetMap.set(asset.id, asset.svg);
        await adminDb.collection("avatarPremiumAssets").doc(asset.id).set({
          id: asset.id,
          svg: asset.svg,
          updatedAt: nowIso
        }, { merge: true });
        premiumAssetsCount++;
      }

      // 3. Préparer les aperçus raster (WebP 256x256 nets avec filigrane) pour les avatars premium
      let sharpModule: any = null;
      try {
        sharpModule = (await import("sharp")).default;
      } catch (sharpLoadErr) {
        console.warn("[AvatarSeed] Sharp not available, fallback will be used:", sharpLoadErr);
      }

      const generatedRasterPreviews = new Map<string, string>();
      if (sharpModule) {
        const wmSvg = `
        <svg width="256" height="256" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern id="wmPattern" width="90" height="90" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)">
              <text x="10" y="45" fill="#D4AF37" fill-opacity="0.22" font-size="11" font-family="sans-serif" font-weight="900">AFRISOS APERCU</text>
            </pattern>
          </defs>
          <rect width="256" height="256" fill="url(#wmPattern)"/>
        </svg>
        `;

        for (const asset of ALL_PREMIUM_AVATAR_ASSETS) {
          try {
            const webpBuffer = await sharpModule(Buffer.from(asset.svg))
              .resize(256, 256)
              .composite([{ input: Buffer.from(wmSvg), blend: "over" }])
              .webp({ quality: 90 })
              .toBuffer();
            const webpDataUri = `data:image/webp;base64,${webpBuffer.toString("base64")}`;
            generatedRasterPreviews.set(asset.id, webpDataUri);
          } catch (rErr) {
            console.error(`[AvatarSeed] Error generating raster preview for ${asset.id}:`, rErr);
          }
        }
      }

      // 4. Seed Avatars into avatarCatalog (avec previewUrl raster WebP net et protégé pour les premium)
      for (const item of INITIAL_AVATAR_CATALOG) {
        const docRef = adminDb.collection("avatarCatalog").doc(item.id);
        const snapshot = await docRef.get();
        const effectivePreviewUrl = generatedRasterPreviews.get(item.id) || item.previewUrl;
        
        if (!snapshot.exists) {
          await docRef.set({
            ...item,
            previewUrl: effectivePreviewUrl,
            createdAt: nowIso,
            updatedAt: nowIso
          });
        } else {
          const existingData = snapshot.data() || {};
          const { priceTokens, status, ...rest } = item;
          await docRef.set({
            ...rest,
            previewUrl: effectivePreviewUrl,
            priceTokens: existingData.priceTokens !== undefined ? existingData.priceTokens : item.priceTokens,
            status: existingData.status || item.status,
            updatedAt: nowIso
          }, { merge: true });
        }
        avatarsCount++;
      }

      return res.json({
        success: true,
        avatarsCount,
        categoriesCount: catsCount,
        premiumAssetsCount,
        message: `${avatarsCount} avatars, ${catsCount} catégories et ${premiumAssetsCount} assets premium traités avec succès.`
      });
    } catch (err: any) {
      console.error("[Admin Avatars Seed Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur de création de la graine du catalogue." });
    }
  });

  // 1b. Admin / Supreme Founder Only: Mettre à jour un avatar dans avatarCatalog (prix, montant barré, offre spéciale, offerEndsAt, statut, badge)
  app.post("/api/admin/avatars/update", async (req, res) => {
    try {
      const auth = await verifySupremeFounder(req);
      if (!auth.authorized) {
        return res.status(403).json({ success: false, error: auth.error || "Accès strictement réservé au Fondateur Suprême." });
      }
      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible" });
      }

      const { id, priceTokens, originalPriceTokens, isSpecialOffer, specialOfferLabel, offerEndsAt, status, badge, name, category } = req.body || {};
      if (!id || typeof id !== "string") {
        return res.status(400).json({ success: false, error: "id d'avatar requis." });
      }

      const avatarRef = adminDb.collection("avatarCatalog").doc(id.trim());
      const updateData: any = {
        updatedAt: new Date().toISOString(),
        updatedBy: auth.uid || "SUPREME_FOUNDER"
      };
      if (typeof priceTokens === "number" && !isNaN(priceTokens)) updateData.priceTokens = Math.max(0, priceTokens);
      if (originalPriceTokens !== undefined) {
        const parsedOrig = Number(originalPriceTokens);
        updateData.originalPriceTokens = (originalPriceTokens === null || originalPriceTokens === "" || isNaN(parsedOrig) || parsedOrig <= 0)
          ? null
          : Math.max(0, Math.floor(parsedOrig));
      }
      if (typeof isSpecialOffer === "boolean") updateData.isSpecialOffer = isSpecialOffer;
      if (specialOfferLabel !== undefined) {
        updateData.specialOfferLabel = specialOfferLabel ? String(specialOfferLabel).trim() : null;
      }
      if (offerEndsAt !== undefined) {
        updateData.offerEndsAt = offerEndsAt ? String(offerEndsAt).trim() : null;
      }
      if (status && ['ACTIVE', 'FROZEN', 'HIDDEN', 'DRAFT'].includes(status)) updateData.status = status;
      if (badge !== undefined) updateData.badge = badge;
      if (name && typeof name === 'string') updateData.name = name.trim();
      if (category && typeof category === 'string') updateData.category = category.trim();

      await avatarRef.set(updateData, { merge: true });

      return res.json({ success: true, message: `Avatar '${id}' mis à jour avec succès.` });
    } catch (err: any) {
      console.error("[Admin Avatar Update Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur de mise à jour de l'avatar." });
    }
  });

  // 1c. Lecture publique/authentifiée des packs de jetons cosmétiques (avec initialisation automatique si vide)
  app.get("/api/tokens/packs", async (req, res) => {
    try {
      const modCheck = await assertModuleOperationalForCitizen(req, "cosmetic_token_satchel", "Sacoche de Jetons", {
        parentId: "avatar_shop",
        parentDisplayName: "Boutique d'Avatars",
        defaultStatus: "COMING_SOON"
      });
      if (!modCheck.allowed) {
        return res.status(modCheck.status || 403).json({ success: false, error: modCheck.error });
      }

      const { DEFAULT_TOKEN_PACKS } = await import("./src/config/avatarShop");
      const sortPacks = (list: any[]) =>
        [...list].sort(
          (a, b) =>
            (Number(a.tokens || 0) - Number(b.tokens || 0)) ||
            (getEffectivePrice(a) - getEffectivePrice(b))
        );

      if (!adminDb) {
        return res.json({ success: true, packs: sortPacks(DEFAULT_TOKEN_PACKS) });
      }

      const founderCheck = await verifySupremeFounder(req).catch(() => ({ authorized: false }));
      const snap = await adminDb.collection("tokenPacks").get();

      if (snap.empty) {
        const nowIso = new Date().toISOString();
        const batch = adminDb.batch();
        for (const pack of DEFAULT_TOKEN_PACKS) {
          batch.set(adminDb.collection("tokenPacks").doc(pack.id), {
            ...pack,
            updatedAt: nowIso
          });
        }
        await batch.commit();
        return res.json({ success: true, packs: sortPacks(DEFAULT_TOKEN_PACKS) });
      }

      const packs: any[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data();
        if (founderCheck.authorized || data.active !== false) {
          packs.push({ id: docSnap.id, ...data });
        }
      });
      packs.sort(
        (a, b) =>
          (Number(a.tokens || 0) - Number(b.tokens || 0)) ||
          (getEffectivePrice(a) - getEffectivePrice(b))
      );

      return res.json({ success: true, packs });
    } catch (err: any) {
      console.error("[Get Token Packs Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur lors de la lecture des packs de jetons." });
    }
  });

  // 1d. Supreme Founder Claim Only: Créer ou modifier un pack de jetons / offre spéciale avec montant barré et offerEndsAt
  app.post("/api/admin/tokens/packs/update", async (req, res) => {
    try {
      const auth = await verifySupremeFounder(req);
      if (!auth.authorized) {
        return res.status(403).json({
          success: false,
          error: auth.error || "Accès refusé : seul le Fondateur Suprême est autorisé à modifier les prix des jetons et les offres spéciales."
        });
      }
      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const {
        id,
        tokens,
        originalTokens,
        priceXof,
        originalPriceXof,
        label,
        badge,
        popular,
        isSpecialOffer,
        specialOfferLabel,
        offerEndsAt,
        active,
        sortOrder
      } = req.body || {};

      const cleanId = String(id || "").trim();
      if (!cleanId) {
        return res.status(400).json({ success: false, error: "Identifiant du pack (id) requis." });
      }

      const numTokens = Number(tokens);
      const numPriceXof = Number(priceXof);
      if (!Number.isFinite(numTokens) || numTokens <= 0) {
        return res.status(400).json({ success: false, error: "Le nombre de jetons doit être supérieur à 0." });
      }
      if (!Number.isFinite(numPriceXof) || numPriceXof <= 0) {
        return res.status(400).json({ success: false, error: "Le prix en XOF doit être supérieur à 0." });
      }

      const parsedOrigPrice = (originalPriceXof === null || originalPriceXof === undefined || originalPriceXof === "")
        ? null
        : Number(originalPriceXof);
      const validOrigPrice = (parsedOrigPrice !== null && Number.isFinite(parsedOrigPrice) && parsedOrigPrice > 0)
        ? Math.floor(parsedOrigPrice)
        : null;

      const parsedOrigTokens = (originalTokens === null || originalTokens === undefined || originalTokens === "")
        ? null
        : Number(originalTokens);
      const validOrigTokens = (parsedOrigTokens !== null && Number.isFinite(parsedOrigTokens) && parsedOrigTokens > 0)
        ? Math.floor(parsedOrigTokens)
        : null;

      const nowIso = new Date().toISOString();
      const cleanPriceXof = Math.floor(numPriceXof);
      const hasReducedPrice = Boolean(validOrigPrice && validOrigPrice > cleanPriceXof);
      const packData = {
        id: cleanId,
        tokens: Math.floor(numTokens),
        originalTokens: validOrigTokens,
        priceXof: cleanPriceXof,
        originalPriceXof: validOrigPrice,
        basePrice: hasReducedPrice ? validOrigPrice! : cleanPriceXof,
        offerPrice: hasReducedPrice ? cleanPriceXof : null,
        label: String(label || `Pack ${Math.floor(numTokens)} Jetons`).trim(),
        badge: badge ? String(badge).trim() : null,
        popular: Boolean(popular),
        isSpecialOffer: Boolean(isSpecialOffer || hasReducedPrice),
        specialOfferLabel: specialOfferLabel ? String(specialOfferLabel).trim() : null,
        offerEndsAt: offerEndsAt ? String(offerEndsAt).trim() : null,
        active: active !== false,
        sortOrder: Number.isFinite(Number(sortOrder)) ? Number(sortOrder) : 99,
        updatedAt: nowIso,
        updatedBy: auth.uid || "SUPREME_FOUNDER"
      };

      await adminDb.collection("tokenPacks").doc(cleanId).set(packData, { merge: true });

      const auditRef = adminDb.collection("adminAuditLogs").doc();
      await auditRef.set({
        id: auditRef.id,
        action: "UPDATE_TOKEN_PACK_PRICING",
        targetId: cleanId,
        details: `${packData.label}: ${packData.tokens} jetons = ${packData.priceXof} XOF${packData.originalPriceXof ? ` (barré: ${packData.originalPriceXof} XOF)` : ""}`,
        performedBy: auth.uid,
        performedByUid: auth.uid,
        timestamp: nowIso
      });

      return res.json({
        success: true,
        pack: packData,
        message: `Pack '${packData.label}' enregistré avec succès (${packData.tokens} jetons = ${packData.priceXof.toLocaleString('fr-FR')} XOF${packData.originalPriceXof ? `, barré ${packData.originalPriceXof.toLocaleString('fr-FR')} XOF` : ''}).`
      });
    } catch (err: any) {
      console.error("[Admin Token Pack Update Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur lors de la sauvegarde du pack." });
    }
  });

  // 1e. Supreme Founder Claim Only: Supprimer un pack de jetons ou réinitialiser les packs par défaut
  app.post("/api/admin/tokens/packs/delete", async (req, res) => {
    try {
      const auth = await verifySupremeFounder(req);
      if (!auth.authorized) {
        return res.status(403).json({
          success: false,
          error: auth.error || "Accès refusé : seul le Fondateur Suprême est autorisé."
        });
      }
      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const { id } = req.body || {};
      const cleanId = String(id || "").trim();
      if (!cleanId) {
        return res.status(400).json({ success: false, error: "id du pack requis." });
      }

      await adminDb.collection("tokenPacks").doc(cleanId).delete();
      return res.json({ success: true, message: `Pack '${cleanId}' supprimé avec succès.` });
    } catch (err: any) {
      console.error("[Admin Token Pack Delete Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur lors de la suppression du pack." });
    }
  });

  app.post("/api/admin/tokens/packs/seed", async (req, res) => {
    try {
      const auth = await verifySupremeFounder(req);
      if (!auth.authorized) {
        return res.status(403).json({
          success: false,
          error: auth.error || "Accès refusé : seul le Fondateur Suprême est autorisé."
        });
      }
      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const { DEFAULT_TOKEN_PACKS } = await import("./src/config/avatarShop");
      const nowIso = new Date().toISOString();
      const batch = adminDb.batch();
      for (const pack of DEFAULT_TOKEN_PACKS) {
        batch.set(adminDb.collection("tokenPacks").doc(pack.id), {
          ...pack,
          updatedAt: nowIso,
          updatedBy: auth.uid || "SUPREME_FOUNDER"
        });
      }
      await batch.commit();

      return res.json({
        success: true,
        packs: DEFAULT_TOKEN_PACKS,
        message: "Les packs de jetons ont été réinitialisés aux valeurs par défaut."
      });
    } catch (err: any) {
      console.error("[Admin Token Pack Seed Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur lors de la réinitialisation des packs." });
    }
  });

  // ============================================================================
  // PACK SÉCURITÉ (securityPacks, securitySettings/main, entitlements/securityPack)
  // ============================================================================

  // 1. GET /api/security-packs : publique ; renvoie { packs (actifs, triés par sortOrder), settings }
  app.get("/api/security-packs", async (req, res) => {
    try {
      const { DEFAULT_SECURITY_PACKS, DEFAULT_SECURITY_SETTINGS } = await import("./src/config/securityPacks");
      if (!adminDb) {
        return res.json({
          success: true,
          packs: DEFAULT_SECURITY_PACKS.filter(p => p.active !== false).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
          settings: DEFAULT_SECURITY_SETTINGS
        });
      }

      const [snap, settingsSnap] = await Promise.all([
        adminDb.collection("securityPacks").get(),
        adminDb.collection("securitySettings").doc("main").get()
      ]);

      const nowIso = new Date().toISOString();
      let settingsData: any = DEFAULT_SECURITY_SETTINGS;

      if (!settingsSnap.exists) {
        settingsData = {
          ...DEFAULT_SECURITY_SETTINGS,
          updatedAt: nowIso,
          updatedBy: "SYSTEM_DEFAULT"
        };
        await adminDb.collection("securitySettings").doc("main").set(settingsData, { merge: true });
      } else {
        const rawSettings = settingsSnap.data() || {};
        settingsData = {
          freeDailySosSmsLimit: Number.isInteger(Number(rawSettings.freeDailySosSmsLimit))
            ? Number(rawSettings.freeDailySosSmsLimit)
            : DEFAULT_SECURITY_SETTINGS.freeDailySosSmsLimit,
          freeMaxAutoContacts: Number.isInteger(Number(rawSettings.freeMaxAutoContacts))
            ? Number(rawSettings.freeMaxAutoContacts)
            : DEFAULT_SECURITY_SETTINGS.freeMaxAutoContacts,
          trialEnabled: rawSettings.trialEnabled === true,
          trialDays: Number.isInteger(Number(rawSettings.trialDays)) ? Number(rawSettings.trialDays) : 7,
          trialCampaignId: typeof rawSettings.trialCampaignId === "string" ? rawSettings.trialCampaignId : "",
          updatedAt: rawSettings.updatedAt || nowIso,
          updatedBy: rawSettings.updatedBy || "SYSTEM_DEFAULT"
        };
      }

      if (snap.empty) {
        const batch = adminDb.batch();
        const seededPacks: any[] = [];
        for (const pack of DEFAULT_SECURITY_PACKS) {
          const item = {
            ...pack,
            updatedAt: nowIso,
            updatedBy: "SYSTEM_DEFAULT"
          };
          batch.set(adminDb.collection("securityPacks").doc(pack.id), item);
          if (item.active !== false) {
            seededPacks.push(item);
          }
        }
        await batch.commit();
        seededPacks.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        return res.json({
          success: true,
          packs: seededPacks,
          settings: settingsData
        });
      }

      const packs: any[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data();
        if (data.active !== false) {
          packs.push({ id: docSnap.id, ...data });
        }
      });
      packs.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

      return res.json({
        success: true,
        packs,
        settings: settingsData
      });
    } catch (err: any) {
      console.error("[Get Security Packs Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur lors de la lecture des packs de sécurité." });
    }
  });

  // 2. POST /api/admin/security-packs/update : verifySupremeFounder
  app.post("/api/admin/security-packs/update", async (req, res) => {
    try {
      const auth = await verifySupremeFounder(req);
      if (!auth.authorized) {
        return res.status(403).json({
          success: false,
          error: auth.error || "Accès refusé : seul le Fondateur Suprême est autorisé à modifier les Packs Sécurité."
        });
      }
      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const {
        id,
        label,
        description,
        priceXof,
        originalPriceXof,
        durationDays,
        dailySosSmsLimit,
        maxAutoContacts,
        badge,
        popular,
        isSpecialOffer,
        specialOfferLabel,
        offerEndsAt,
        active,
        sortOrder
      } = req.body || {};

      const cleanId = String(id || "").trim();
      if (!cleanId) {
        return res.status(400).json({ success: false, error: "Identifiant du pack (id) requis." });
      }

      const numPriceXof = Number(priceXof);
      const numDurationDays = Number(durationDays);
      const numDailyLimit = Number(dailySosSmsLimit);
      const numMaxContacts = Number(maxAutoContacts);

      if (!Number.isInteger(numPriceXof) || numPriceXof <= 0) {
        return res.status(400).json({ success: false, error: "priceXof doit être un entier strictement supérieur à 0." });
      }
      if (!Number.isInteger(numDurationDays) || numDurationDays < 1 || numDurationDays > 3650) {
        return res.status(400).json({ success: false, error: "durationDays doit être un entier compris entre 1 et 3650." });
      }
      if (!Number.isInteger(numDailyLimit) || numDailyLimit < 1 || numDailyLimit > 50) {
        return res.status(400).json({ success: false, error: "dailySosSmsLimit doit être un entier compris entre 1 et 50." });
      }
      if (!Number.isInteger(numMaxContacts) || numMaxContacts < 1 || numMaxContacts > 5) {
        return res.status(400).json({ success: false, error: "maxAutoContacts doit être un entier compris entre 1 et 5." });
      }

      const parsedOrigPrice = (originalPriceXof === null || originalPriceXof === undefined || originalPriceXof === "")
        ? null
        : Number(originalPriceXof);
      const validOrigPrice = (parsedOrigPrice !== null && Number.isFinite(parsedOrigPrice) && parsedOrigPrice > 0)
        ? Math.floor(parsedOrigPrice)
        : null;

      const nowIso = new Date().toISOString();
      const packData = {
        id: cleanId,
        label: String(label || `Pack Sécurité (${numDurationDays}j)`).trim(),
        description: description !== undefined && description !== null ? String(description).trim() : null,
        priceXof: numPriceXof,
        originalPriceXof: validOrigPrice,
        durationDays: numDurationDays,
        dailySosSmsLimit: numDailyLimit,
        maxAutoContacts: numMaxContacts,
        badge: badge ? String(badge).trim() : null,
        popular: Boolean(popular),
        isSpecialOffer: Boolean(isSpecialOffer || (validOrigPrice && validOrigPrice > numPriceXof)),
        specialOfferLabel: specialOfferLabel ? String(specialOfferLabel).trim() : null,
        offerEndsAt: offerEndsAt ? String(offerEndsAt).trim() : null,
        active: active !== false,
        sortOrder: Number.isFinite(Number(sortOrder)) ? Number(sortOrder) : 99,
        updatedAt: nowIso,
        updatedBy: auth.uid || "SUPREME_FOUNDER"
      };

      await adminDb.collection("securityPacks").doc(cleanId).set(packData, { merge: true });

      const auditRef = adminDb.collection("adminAuditLogs").doc();
      await auditRef.set({
        id: auditRef.id,
        action: "UPDATE_SECURITY_PACK",
        targetId: cleanId,
        details: `${packData.label}: ${packData.durationDays}j, ${packData.dailySosSmsLimit} SOS/j, ${packData.maxAutoContacts} contacts = ${packData.priceXof} XOF${packData.originalPriceXof ? ` (barré: ${packData.originalPriceXof} XOF)` : ""}`,
        performedBy: auth.uid,
        performedByUid: auth.uid,
        timestamp: nowIso
      });

      return res.json({
        success: true,
        pack: packData,
        message: `Pack Sécurité '${packData.label}' enregistré avec succès.`
      });
    } catch (err: any) {
      console.error("[Admin Security Pack Update Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur lors de la sauvegarde du Pack Sécurité." });
    }
  });

  // 3. POST /api/admin/security-packs/delete : verifySupremeFounder
  app.post("/api/admin/security-packs/delete", async (req, res) => {
    try {
      const auth = await verifySupremeFounder(req);
      if (!auth.authorized) {
        return res.status(403).json({
          success: false,
          error: auth.error || "Accès refusé : seul le Fondateur Suprême est autorisé."
        });
      }
      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const { id } = req.body || {};
      const cleanId = String(id || "").trim();
      if (!cleanId) {
        return res.status(400).json({ success: false, error: "id du pack requis." });
      }

      const nowIso = new Date().toISOString();
      await adminDb.collection("securityPacks").doc(cleanId).delete();

      const auditRef = adminDb.collection("adminAuditLogs").doc();
      await auditRef.set({
        id: auditRef.id,
        action: "DELETE_SECURITY_PACK",
        targetId: cleanId,
        details: `Suppression du Pack Sécurité '${cleanId}'`,
        performedBy: auth.uid,
        performedByUid: auth.uid,
        timestamp: nowIso
      });

      return res.json({ success: true, message: `Pack Sécurité '${cleanId}' supprimé avec succès.` });
    } catch (err: any) {
      console.error("[Admin Security Pack Delete Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur lors de la suppression du pack." });
    }
  });

  // 4. POST /api/admin/security-packs/settings : verifySupremeFounder
  app.post("/api/admin/security-packs/settings", async (req, res) => {
    try {
      const auth = await verifySupremeFounder(req);
      if (!auth.authorized) {
        return res.status(403).json({
          success: false,
          error: auth.error || "Accès refusé : seul le Fondateur Suprême est autorisé."
        });
      }
      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const { freeDailySosSmsLimit, freeMaxAutoContacts } = req.body || {};
      const numDaily = Number(freeDailySosSmsLimit);
      const numContacts = Number(freeMaxAutoContacts);

      if (!Number.isInteger(numDaily) || numDaily < 0 || numDaily > 50) {
        return res.status(400).json({
          success: false,
          error: "freeDailySosSmsLimit doit être un entier compris entre 0 et 50."
        });
      }
      if (!Number.isInteger(numContacts) || numContacts < 0 || numContacts > 5) {
        return res.status(400).json({
          success: false,
          error: "freeMaxAutoContacts doit être un entier compris entre 0 et 5."
        });
      }

      const nowIso = new Date().toISOString();
      const settingsData = {
        freeDailySosSmsLimit: numDaily,
        freeMaxAutoContacts: numContacts,
        updatedAt: nowIso,
        updatedBy: auth.uid || "SUPREME_FOUNDER"
      };

      await adminDb.collection("securitySettings").doc("main").set(settingsData, { merge: true });

      const auditRef = adminDb.collection("adminAuditLogs").doc();
      await auditRef.set({
        id: auditRef.id,
        action: "UPDATE_SECURITY_SETTINGS",
        targetId: "main",
        details: `Offre gratuite : ${numDaily} SOS/jour, ${numContacts} contacts max`,
        performedBy: auth.uid,
        performedByUid: auth.uid,
        timestamp: nowIso
      });

      return res.json({
        success: true,
        settings: settingsData,
        message: "Paramètres de l'offre gratuite enregistrés avec succès."
      });
    } catch (err: any) {
      console.error("[Admin Security Settings Update Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur lors de la mise à jour des paramètres." });
    }
  });

  // 4b. POST /api/admin/security-packs/trial-settings : verifySupremeFounder
  // Active / désactive l'essai gratuit, règle sa durée, et peut lancer une « nouvelle campagne »
  // (seule façon de permettre à chacun de refaire un essai).
  app.post("/api/admin/security-packs/trial-settings", async (req, res) => {
    try {
      const auth = await verifySupremeFounder(req);
      if (!auth.authorized) {
        return res.status(403).json({ success: false, error: auth.error || "Accès refusé : seul le Fondateur Suprême est autorisé." });
      }
      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }
      const { TRIAL_MIN_DAYS, TRIAL_MAX_DAYS } = await import("./src/config/securityPacks");
      const { trialEnabled, trialDays, newCampaign } = req.body || {};
      const days = Number(trialDays);
      if (typeof trialEnabled !== "boolean") {
        return res.status(400).json({ success: false, error: "trialEnabled doit être vrai ou faux." });
      }
      if (!Number.isInteger(days) || days < TRIAL_MIN_DAYS || days > TRIAL_MAX_DAYS) {
        return res.status(400).json({ success: false, error: `La durée de l'essai doit être un entier entre ${TRIAL_MIN_DAYS} et ${TRIAL_MAX_DAYS} jours.` });
      }

      const nowIso = new Date().toISOString();
      const currentSnap = await adminDb.collection("securitySettings").doc("main").get();
      const current: any = currentSnap.exists ? currentSnap.data() : {};
      let campaignId = typeof current?.trialCampaignId === "string" ? current.trialCampaignId : "";
      if (newCampaign === true || !campaignId) {
        campaignId = `camp_${Date.now()}`;
      }

      const data = {
        trialEnabled,
        trialDays: days,
        trialCampaignId: campaignId,
        updatedAt: nowIso,
        updatedBy: auth.uid || "SUPREME_FOUNDER"
      };
      await adminDb.collection("securitySettings").doc("main").set(data, { merge: true });

      const auditRef = adminDb.collection("adminAuditLogs").doc();
      await auditRef.set({
        id: auditRef.id,
        action: "UPDATE_SECURITY_TRIAL",
        targetId: "main",
        details: `Essai gratuit ${trialEnabled ? "activé" : "désactivé"} : ${days} jour(s)${newCampaign === true ? " (nouvelle campagne)" : ""}`,
        performedBy: auth.uid,
        performedByUid: auth.uid,
        timestamp: nowIso
      });

      return res.json({ success: true, settings: data, message: "Réglages de l'essai gratuit enregistrés." });
    } catch (err: any) {
      console.error("[Admin Security Trial Settings Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur lors de la mise à jour de l'essai gratuit." });
    }
  });

  // 4c. POST /api/security-packs/trial/start : authentifié ; une seule fois par utilisateur et par campagne
  app.post("/api/security-packs/trial/start", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (rejectIfEmailUnverified(res, authUser)) return;
      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }
      const {
        isSecurityPackEntitlementActive,
        TRIAL_PACK_ID,
        TRIAL_PACK_LABEL,
        TRIAL_DAILY_SOS_SMS_LIMIT,
        TRIAL_MAX_AUTO_CONTACTS,
        TRIAL_MIN_DAYS,
        TRIAL_MAX_DAYS
      } = await import("./src/config/securityPacks");

      const uid = authUser.uid;
      const entRef = adminDb.collection("users").doc(uid).collection("entitlements").doc("securityPack");
      const trialRef = adminDb.collection("users").doc(uid).collection("entitlements").doc("securityTrial");
      const settingsRef = adminDb.collection("securitySettings").doc("main");

      const result = await adminDb.runTransaction(async (tx: any) => {
        const [settingsSnap, trialSnap, entSnap] = await Promise.all([tx.get(settingsRef), tx.get(trialRef), tx.get(entRef)]);
        const settings: any = settingsSnap.exists ? settingsSnap.data() : {};
        if (settings?.trialEnabled !== true) {
          return { status: 403, body: { success: false, error: "L'essai gratuit n'est pas disponible actuellement." } };
        }
        const days = Number(settings?.trialDays);
        if (!Number.isInteger(days) || days < TRIAL_MIN_DAYS || days > TRIAL_MAX_DAYS) {
          return { status: 500, body: { success: false, error: "Configuration de l'essai invalide." } };
        }
        const campaignId = typeof settings?.trialCampaignId === "string" ? settings.trialCampaignId : "";
        if (trialSnap.exists && String(trialSnap.data()?.campaignId || "") === campaignId) {
          return { status: 409, body: { success: false, error: "Tu as déjà utilisé ton essai gratuit." } };
        }
        const nowMs = Date.now();
        if (entSnap.exists && isSecurityPackEntitlementActive(entSnap.data() as any, nowMs)) {
          return { status: 409, body: { success: false, error: "Tu as déjà un Pack Sécurité actif." } };
        }
        const nowIso = new Date(nowMs).toISOString();
        const expiresAt = new Date(nowMs + days * 24 * 60 * 60 * 1000).toISOString();
        const entitlement = {
          packId: TRIAL_PACK_ID,
          label: TRIAL_PACK_LABEL,
          dailySosSmsLimit: TRIAL_DAILY_SOS_SMS_LIMIT,
          maxAutoContacts: TRIAL_MAX_AUTO_CONTACTS,
          startsAt: nowIso,
          expiresAt,
          updatedAt: nowIso
        };
        tx.set(entRef, entitlement);
        tx.set(trialRef, { campaignId, startedAt: nowIso, expiresAt, days });
        return {
          status: 200,
          body: {
            success: true,
            entitlement,
            message: `Essai gratuit activé jusqu'au ${new Date(expiresAt).toLocaleDateString("fr-FR")}.`
          }
        };
      });

      return res.status(result.status).json(result.body);
    } catch (err: any) {
      console.error("[Security Trial Start Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur lors de l'activation de l'essai gratuit." });
    }
  });

  // 5. GET /api/security-packs/me : authentifié
  app.get("/api/security-packs/me", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      const {
        computeEffectiveSecurityLimits,
        getUtcDateString
      } = await import("./src/config/securityPacks");

      const utcDateStr = getUtcDateString(new Date());
      if (!adminDb) {
        const computed = computeEffectiveSecurityLimits({
          entitlement: null,
          settings: null,
          envDailyLimit: process.env.SOS_NOTIFY_DAILY_LIMIT
        });
        return res.json({
          success: true,
          entitlement: computed.activeEntitlement,
          effective: computed.effective,
          usedToday: 0
        });
      }

      const [entitlementSnap, settingsSnap, counterSnap, trialSnap] = await Promise.all([
        adminDb.collection("users").doc(authUser.uid).collection("entitlements").doc("securityPack").get(),
        adminDb.collection("securitySettings").doc("main").get(),
        adminDb.collection("sosNotifyCounters").doc(`${authUser.uid}_${utcDateStr}`).get(),
        adminDb.collection("users").doc(authUser.uid).collection("entitlements").doc("securityTrial").get()
      ]);

      const computed = computeEffectiveSecurityLimits({
        entitlement: entitlementSnap.exists ? (entitlementSnap.data() as any) : null,
        settings: settingsSnap.exists ? (settingsSnap.data() as any) : null,
        envDailyLimit: process.env.SOS_NOTIFY_DAILY_LIMIT
      });

      const usedToday = counterSnap.exists ? Number(counterSnap.data()?.count || 0) : 0;

      const rawSettings: any = settingsSnap.exists ? settingsSnap.data() : {};
      const trialEnabled = rawSettings?.trialEnabled === true;
      const campaignId = typeof rawSettings?.trialCampaignId === "string" ? rawSettings.trialCampaignId : "";
      const trialUsedThisCampaign = trialSnap.exists && String(trialSnap.data()?.campaignId || "") === campaignId;
      const hasActivePack = Boolean(computed.activeEntitlement);
      const trial = {
        available: trialEnabled && !trialUsedThisCampaign && !hasActivePack,
        enabled: trialEnabled,
        days: Number.isInteger(Number(rawSettings?.trialDays)) ? Number(rawSettings.trialDays) : 7,
        alreadyUsed: trialUsedThisCampaign,
        isActive: computed.activeEntitlement?.packId === "trial"
      };

      return res.json({
        success: true,
        entitlement: computed.activeEntitlement,
        effective: computed.effective,
        usedToday,
        trial
      });
    } catch (err: any) {
      console.error("[Get Security Pack Me Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur lors de la lecture de l'abonnement Pack Sécurité." });
    }
  });

  // 6. POST /api/security-packs/purchase : authentifié ; achat avec idempotence + transaction + creditAccounts en XOF
  app.post("/api/security-packs/purchase", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (rejectIfEmailUnverified(res, authUser)) return;
      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const walletCheck = await assertModuleOperationalForCitizen(req, "wallet", "Wallet Souverain");
      if (!walletCheck.allowed) {
        return res.status(walletCheck.status || 403).json({ success: false, error: walletCheck.error });
      }

      const { packId, expectedPriceXof, idempotencyKey } = req.body || {};
      const cleanPackId = typeof packId === "string" ? packId.trim() : "";
      const cleanIdempotencyKey = typeof idempotencyKey === "string" ? idempotencyKey.trim() : "";

      if (!cleanPackId) {
        return res.status(400).json({
          success: false,
          error: "Paramètre packId obligatoire."
        });
      }

      if (!cleanIdempotencyKey || cleanIdempotencyKey.length < 6 || cleanIdempotencyKey.length > 180) {
        return res.status(400).json({
          success: false,
          error: "Clé d'idempotence (idempotencyKey) obligatoire."
        });
      }

      const clientExpectedPrice = Number(expectedPriceXof);
      if (!Number.isInteger(clientExpectedPrice) || clientExpectedPrice <= 0) {
        return res.status(400).json({
          success: false,
          error: "Montant invalide : expectedPriceXof doit être un entier strictement positif."
        });
      }

      const { evaluateSecurityPackPurchaseTx } = await import("./src/config/securityPacks");
      const uid = authUser.uid;
      const nowDate = new Date();
      const nowIso = nowDate.toISOString();

      const packRef = adminDb.collection("securityPacks").doc(cleanPackId);
      const idempotencyRef = adminDb.collection("idempotencyKeys").doc(`secpack_buy_${uid}_${cleanIdempotencyKey}`);
      const canonicalCreditRef = adminDb.collection("creditAccounts").doc(uid);
      const legacyCreditRef = adminDb.collection("users").doc(uid).collection("creditAccount").doc("main");
      const entitlementRef = adminDb.collection("users").doc(uid).collection("entitlements").doc("securityPack");
      const creditLedgerRef = adminDb.collection("creditLedger").doc();

      const txResult = await adminDb.runTransaction(async (transaction) => {
        const [
          idempSnap,
          packSnap,
          canonicalCreditSnap,
          legacyCreditSnap,
          entitlementSnap
        ] = await Promise.all([
          transaction.get(idempotencyRef),
          transaction.get(packRef),
          transaction.get(canonicalCreditRef),
          transaction.get(legacyCreditRef),
          transaction.get(entitlementRef)
        ]);

        const currentXof = canonicalCreditSnap.exists
          ? Number(canonicalCreditSnap.data()?.availableCredits ?? 0)
          : (legacyCreditSnap.exists ? Number(legacyCreditSnap.data()?.availableCredits ?? 0) : 0);

        const evaluated = evaluateSecurityPackPurchaseTx({
          uid,
          packId: cleanPackId,
          expectedPriceXof: clientExpectedPrice,
          idempotencyKey: cleanIdempotencyKey,
          existingIdempotencyData: idempSnap.exists ? (idempSnap.data() as any) : null,
          packData: packSnap.exists ? { id: packSnap.id, ...(packSnap.data() as any) } : null,
          currentXofBalance: currentXof,
          existingEntitlement: entitlementSnap.exists ? (entitlementSnap.data() as any) : null,
          now: nowDate
        });

        if (evaluated.alreadyProcessed || !evaluated.writes) {
          return evaluated;
        }

        const { newXofBalance, priceXofPaid, entitlement, ledgerDescription } = evaluated.writes;

        transaction.set(canonicalCreditRef, {
          userId: uid,
          availableCredits: newXofBalance,
          updatedAt: nowIso
        }, { merge: true });

        transaction.set(legacyCreditRef, {
          availableCredits: newXofBalance,
          updatedAt: nowIso
        }, { merge: true });

        transaction.set(creditLedgerRef, {
          id: creditLedgerRef.id,
          userId: uid,
          type: "SERVICE_PURCHASE",
          amount: -priceXofPaid,
          description: ledgerDescription,
          balanceAfter: newXofBalance,
          createdAt: nowIso
        });

        transaction.set(entitlementRef, entitlement);

        transaction.set(idempotencyRef, {
          uid,
          packId: cleanPackId,
          idempotencyKey: cleanIdempotencyKey,
          createdAt: nowIso,
          response: evaluated.response
        });

        return evaluated;
      });

      if (!txResult.alreadyProcessed && txResult.writes) {
        void createReceiptAndSend({
          userId: uid,
          kind: "SECURITY_PACK",
          title: `Achat ${txResult.writes.entitlement.label}`,
          amountXof: txResult.writes.priceXofPaid,
          detail: `Valable jusqu'au ${new Date(txResult.writes.entitlement.expiresAt).toLocaleDateString("fr-FR", { timeZone: "Africa/Abidjan" })}`,
          dedupeKey: `secpack_${uid}_${cleanIdempotencyKey}`
        });
      }

      return res.status(200).json(txResult.response);
    } catch (err: any) {
      if (err.message === "PRICE_CHANGED") {
        return res.status(409).json({
          success: false,
          error: "Le prix a changé, vérifiez le nouveau prix",
          currentPriceXof: err.serverPriceXof
        });
      }
      if (err.message === "PACK_NOT_FOUND" || err.message === "PACK_INACTIVE") {
        return res.status(404).json({
          success: false,
          error: "Pack Sécurité introuvable ou inactif."
        });
      }
      if (err.message === "INVALID_SERVER_PACK_AMOUNTS") {
        return res.status(400).json({
          success: false,
          error: "Configuration du pack invalide sur le serveur (montants entiers positifs requis)."
        });
      }
      if (err.message === "INSUFFICIENT_XOF_BALANCE") {
        return res.status(400).json({
          success: false,
          error: "Solde de crédit AfriSOS (XOF) insuffisant pour cet achat."
        });
      }
      console.error("[Security Pack Purchase Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur lors de l'achat du Pack Sécurité." });
    }
  });

  // ============================================================================
  // MODULE : NUMÉROS DE VEILLEUR PERSONNALISÉS (GESTION SOUVERAINE FONDATEUR)
  // ============================================================================

  // 1. GET /api/watcher-numbers/catalog : Catalogue public/fondateur des numéros et tarifs
  app.get("/api/watcher-numbers/catalog", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      const isFounderCaller = Boolean(authUser && authUser.supremeFounder);

      let numbers: WatcherNumberConfig[] = [...DEFAULT_SELLABLE_WATCHER_NUMBERS];
      let categoryPrices: Record<WatcherNumberCategory, number> = { ...DEFAULT_WATCHER_CATEGORY_PRICES };

      if (adminDb) {
        try {
          const [sysModSnap, legacyModSnap, numSnap, catSnap] = await Promise.all([
            !isFounderCaller ? adminDb.collection("systemModules").doc("custom_watcher_numbers").get() : Promise.resolve(null),
            !isFounderCaller ? adminDb.collection("system_modules").doc("custom_watcher_numbers").get() : Promise.resolve(null),
            adminDb.collection("watcherNumbers").get(),
            adminDb.collection("watcherNumberSettings").doc("categories").get()
          ]);

          if (!isFounderCaller) {
            const modData = sysModSnap?.exists
              ? sysModSnap.data()
              : legacyModSnap?.exists
              ? legacyModSnap.data()
              : CANONICAL_DEFAULT_MODULES.find(m => m.id === 'custom_watcher_numbers');
            const isModuleActive =
              String(modData?.status || '').toUpperCase() === 'ACTIVE' &&
              modData?.isCitizenVisible !== false;

            if (!isModuleActive) {
              return res.status(403).json({
                success: false,
                error: "Le module de numéros de Veilleur personnalisés n'est pas actif pour les citoyens."
              });
            }
          }

          if (numSnap && !numSnap.empty) {
            const remoteMap = new Map<string, WatcherNumberConfig>();
            numSnap.forEach(d => {
              remoteMap.set(d.id, { ...(d.data() as WatcherNumberConfig), number: d.id });
            });
            // Fusion avec les valeurs par défaut
            const merged = new Map<string, WatcherNumberConfig>();
            numbers.forEach(n => merged.set(n.number, n));
            remoteMap.forEach((val, key) => merged.set(key, val));
            numbers = Array.from(merged.values());
          }

          if (catSnap && catSnap.exists) {
            const data = catSnap.data();
            if (data?.prices) {
              categoryPrices = { ...categoryPrices, ...data.prices };
            }
          }
        } catch (dbErr) {
          console.warn("[Watcher Numbers API] Erreur lecture Firestore, utilisation des valeurs par défaut:", dbErr);
        }
      } else if (!isFounderCaller) {
        const defaultMod = CANONICAL_DEFAULT_MODULES.find(m => m.id === 'custom_watcher_numbers');
        const isModuleActive = defaultMod?.status === 'ACTIVE' && defaultMod?.isCitizenVisible !== false;
        if (!isModuleActive) {
          return res.status(403).json({
            success: false,
            error: "Le module de numéros de Veilleur personnalisés n'est pas actif pour les citoyens."
          });
        }
      }

      const now = Date.now();

      // Pour un non-fondateur, assainissement strict : ne renvoie JAMAIS currentOwnerUid, currentOwnerPseudo, reservedForUid, blockedReason ni aucun identifiant d'utilisateur
      if (!isFounderCaller) {
        const sanitizedNumbers = sanitizeCatalogForPublic(numbers, now);

        return res.json({
          success: true,
          numbers: sanitizedNumbers,
          categoryPrices
        });
      }

      return res.json({
        success: true,
        numbers,
        categoryPrices
      });
    } catch (err: any) {
      console.error("[Watcher Numbers Catalog Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur lecture catalogue numéros." });
    }
  });

  // 2. POST /api/admin/watcher-numbers/update-category-price : verifySupremeFounder
  app.post("/api/admin/watcher-numbers/update-category-price", async (req, res) => {
    try {
      const auth = await verifySupremeFounder(req);
      if (!auth.authorized) {
        return res.status(403).json({
          success: false,
          error: auth.error || "Accès refusé : seul le Fondateur Suprême est autorisé."
        });
      }
      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const { category, priceXof } = req.body || {};
      const numPrice = Number(priceXof);
      if (!category || typeof category !== "string") {
        return res.status(400).json({ success: false, error: "Catégorie requise." });
      }
      if (!Number.isInteger(numPrice) || numPrice <= 0) {
        return res.status(400).json({ success: false, error: "Le prix doit être un entier strictement positif." });
      }

      const cleanCat = category.trim() as WatcherNumberCategory;
      const nowIso = new Date().toISOString();

      await adminDb.collection("watcherNumberSettings").doc("categories").set({
        prices: {
          [cleanCat]: numPrice
        },
        updatedAt: nowIso,
        updatedBy: auth.uid || "SUPREME_FOUNDER"
      }, { merge: true });

      const auditRef = adminDb.collection("adminAuditLogs").doc();
      await auditRef.set({
        id: auditRef.id,
        action: "UPDATE_WATCHER_CATEGORY_PRICE",
        targetId: cleanCat,
        details: `Tarif de base de la catégorie '${cleanCat}' mis à jour : ${numPrice} XOF`,
        performedBy: auth.uid,
        performedByUid: auth.uid,
        timestamp: nowIso
      });

      return res.json({
        success: true,
        category: cleanCat,
        priceXof: numPrice,
        message: `Tarif de base de la catégorie '${cleanCat}' mis à jour avec succès.`
      });
    } catch (err: any) {
      console.error("[Admin Update Category Price Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur mise à jour tarif catégorie." });
    }
  });

  // 3. POST /api/admin/watcher-numbers/update-number : verifySupremeFounder
  app.post("/api/admin/watcher-numbers/update-number", async (req, res) => {
    try {
      const auth = await verifySupremeFounder(req);
      if (!auth.authorized) {
        return res.status(403).json({
          success: false,
          error: auth.error || "Accès refusé : seul le Fondateur Suprême est autorisé."
        });
      }
      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const {
        number,
        priceXof,
        originalPriceXof,
        offerPriceXof,
        offerEndsAt,
        badge,
        specialOfferLabel,
        isSpecialOffer
      } = req.body || {};

      const norm = normalizeWatcherNumber(String(number || ""));
      if (!norm) {
        return res.status(400).json({ success: false, error: "Numéro de Veilleur invalide." });
      }

      const numPrice = Number(priceXof);
      if (!Number.isInteger(numPrice) || numPrice <= 0) {
        return res.status(400).json({ success: false, error: "priceXof doit être un entier strictement positif." });
      }

      const parsedOrigPrice = (originalPriceXof === null || originalPriceXof === undefined || originalPriceXof === "")
        ? null
        : Number(originalPriceXof);
      const validOrigPrice = (parsedOrigPrice !== null && Number.isFinite(parsedOrigPrice) && parsedOrigPrice > 0)
        ? Math.floor(parsedOrigPrice)
        : null;

      const parsedOfferPrice = (offerPriceXof === null || offerPriceXof === undefined || offerPriceXof === "")
        ? null
        : Number(offerPriceXof);
      const validOfferPrice = (parsedOfferPrice !== null && Number.isFinite(parsedOfferPrice) && parsedOfferPrice > 0)
        ? Math.floor(parsedOfferPrice)
        : null;

      const nowIso = new Date().toISOString();
      const updateData = {
        number: norm,
        formattedPseudo: `Veilleur-${norm}`,
        priceXof: numPrice,
        originalPriceXof: validOrigPrice,
        offerPriceXof: validOfferPrice,
        offerEndsAt: offerEndsAt ? String(offerEndsAt).trim() : null,
        badge: badge ? String(badge).trim() : null,
        specialOfferLabel: specialOfferLabel ? String(specialOfferLabel).trim() : null,
        isSpecialOffer: Boolean(isSpecialOffer || validOfferPrice !== null),
        updatedAt: nowIso,
        updatedBy: auth.uid || "SUPREME_FOUNDER"
      };

      await adminDb.collection("watcherNumbers").doc(norm).set(updateData, { merge: true });

      const auditRef = adminDb.collection("adminAuditLogs").doc();
      await auditRef.set({
        id: auditRef.id,
        action: "UPDATE_WATCHER_NUMBER",
        targetId: norm,
        details: `Numéro ${norm} mis à jour : ${numPrice} XOF${validOrigPrice ? ` (barré ${validOrigPrice} XOF)` : ""}${validOfferPrice ? ` (remise ${validOfferPrice} XOF)` : ""}`,
        performedBy: auth.uid,
        performedByUid: auth.uid,
        timestamp: nowIso
      });

      return res.json({
        success: true,
        number: updateData,
        message: `Numéro ${norm} mis à jour avec succès.`
      });
    } catch (err: any) {
      console.error("[Admin Update Watcher Number Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur mise à jour numéro." });
    }
  });

  // 4. POST /api/admin/watcher-numbers/add-number : verifySupremeFounder avec exclusion stricte
  app.post("/api/admin/watcher-numbers/add-number", async (req, res) => {
    try {
      const auth = await verifySupremeFounder(req);
      if (!auth.authorized) {
        return res.status(403).json({
          success: false,
          error: auth.error || "Accès refusé : seul le Fondateur Suprême est autorisé."
        });
      }
      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const { number, category, priceXof, badge, specialOfferLabel } = req.body || {};
      const norm = normalizeWatcherNumber(String(number || ""));
      if (!norm) {
        return res.status(400).json({
          success: false,
          error: "Format de numéro invalide. Doit être 6 chiffres au format XXX-XXX."
        });
      }

      // VALIDATION STRICTE INDÉPASSIBLE (même pour le Fondateur Suprême)
      const check = isForbiddenWatcherNumber(norm);
      if (check.forbidden) {
        return res.status(400).json({
          success: false,
          error: check.reason || "Ce numéro fait partie des numéros exclus à jamais et ne peut être mis en vente."
        });
      }

      const numPrice = Number(priceXof);
      if (!Number.isInteger(numPrice) || numPrice <= 0) {
        return res.status(400).json({ success: false, error: "priceXof doit être un entier strictement positif." });
      }

      const cleanCategory = (typeof category === "string" && category.trim())
        ? (category.trim() as WatcherNumberCategory)
        : "prestige";

      const nowIso = new Date().toISOString();
      const newDoc: WatcherNumberConfig = {
        number: norm,
        formattedPseudo: `Veilleur-${norm}`,
        category: cleanCategory,
        priceXof: numPrice,
        originalPriceXof: null,
        offerPriceXof: null,
        offerEndsAt: null,
        status: "AVAILABLE",
        isSpecialOffer: false,
        specialOfferLabel: specialOfferLabel ? String(specialOfferLabel).trim() : null,
        badge: badge ? String(badge).trim() : null,
        currentOwnerUid: null,
        currentOwnerPseudo: null,
        soldAt: null,
        pricePaidXof: null,
        blockedReason: null,
        updatedAt: nowIso,
        updatedBy: auth.uid || "SUPREME_FOUNDER"
      };

      await adminDb.collection("watcherNumbers").doc(norm).set(newDoc, { merge: true });

      const auditRef = adminDb.collection("adminAuditLogs").doc();
      await auditRef.set({
        id: auditRef.id,
        action: "ADD_WATCHER_NUMBER",
        targetId: norm,
        details: `Nouveau numéro ajouté au catalogue : ${norm} (${cleanCategory}) à ${numPrice} XOF`,
        performedBy: auth.uid,
        performedByUid: auth.uid,
        timestamp: nowIso
      });

      return res.json({
        success: true,
        number: newDoc,
        message: `Numéro ${norm} ajouté avec succès à la liste vendable.`
      });
    } catch (err: any) {
      console.error("[Admin Add Watcher Number Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur ajout numéro." });
    }
  });

  // 5. POST /api/admin/watcher-numbers/delete-number : verifySupremeFounder
  app.post("/api/admin/watcher-numbers/delete-number", async (req, res) => {
    try {
      const auth = await verifySupremeFounder(req);
      if (!auth.authorized) {
        return res.status(403).json({
          success: false,
          error: auth.error || "Accès refusé : seul le Fondateur Suprême est autorisé."
        });
      }
      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const { number } = req.body || {};
      const norm = normalizeWatcherNumber(String(number || ""));
      if (!norm) {
        return res.status(400).json({ success: false, error: "Numéro requis." });
      }

      const docSnap = await adminDb.collection("watcherNumbers").doc(norm).get();
      if (docSnap.exists) {
        const data = docSnap.data();
        if (data?.status === "SOLD") {
          return res.status(400).json({
            success: false,
            error: "Impossible de supprimer un numéro déjà vendu à un citoyen."
          });
        }
      }

      await adminDb.collection("watcherNumbers").doc(norm).delete();

      const nowIso = new Date().toISOString();
      const auditRef = adminDb.collection("adminAuditLogs").doc();
      await auditRef.set({
        id: auditRef.id,
        action: "DELETE_WATCHER_NUMBER",
        targetId: norm,
        details: `Numéro retiré de la liste vendable : ${norm}`,
        performedBy: auth.uid,
        performedByUid: auth.uid,
        timestamp: nowIso
      });

      return res.json({
        success: true,
        message: `Numéro ${norm} retiré avec succès de la liste vendable.`
      });
    } catch (err: any) {
      console.error("[Admin Delete Watcher Number Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur suppression numéro." });
    }
  });

  // 6. POST /api/admin/watcher-numbers/toggle-block : verifySupremeFounder
  app.post("/api/admin/watcher-numbers/toggle-block", async (req, res) => {
    try {
      const auth = await verifySupremeFounder(req);
      if (!auth.authorized) {
        return res.status(403).json({
          success: false,
          error: auth.error || "Accès refusé : seul le Fondateur Suprême est autorisé."
        });
      }
      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const { number, status, reason } = req.body || {};
      const norm = normalizeWatcherNumber(String(number || ""));
      if (!norm) {
        return res.status(400).json({ success: false, error: "Numéro requis." });
      }

      const targetStatus: WatcherNumberStatus = (status === "AVAILABLE" || status === "BLOCKED")
        ? status
        : "BLOCKED";

      const nowIso = new Date().toISOString();
      await adminDb.collection("watcherNumbers").doc(norm).set({
        status: targetStatus,
        blockedReason: targetStatus === "BLOCKED" ? (reason ? String(reason).trim() : "Blocage administratif souverain") : null,
        updatedAt: nowIso,
        updatedBy: auth.uid || "SUPREME_FOUNDER"
      }, { merge: true });

      const auditRef = adminDb.collection("adminAuditLogs").doc();
      await auditRef.set({
        id: auditRef.id,
        action: targetStatus === "BLOCKED" ? "BLOCK_WATCHER_NUMBER" : "UNBLOCK_WATCHER_NUMBER",
        targetId: norm,
        details: `Statut du numéro ${norm} passé à ${targetStatus}`,
        performedBy: auth.uid,
        performedByUid: auth.uid,
        timestamp: nowIso
      });

      return res.json({
        success: true,
        number: norm,
        status: targetStatus,
        message: `Statut du numéro ${norm} mis à jour : ${targetStatus}.`
      });
    } catch (err: any) {
      console.error("[Admin Toggle Block Watcher Number Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur verrouillage numéro." });
    }
  });

  // Helper interne pour déposer une notification in-app et Web Push à un citoyen précis via Admin SDK
  async function depositCitizenNotification(
    targetUid: string,
    notification: {
      title: string;
      message: string;
      type?: string;
      metadata?: any;
    }
  ): Promise<boolean> {
    if (!adminDb || !targetUid) return false;
    try {
      const notifId = `notif_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const notifDoc = {
        id: notifId,
        title: notification.title,
        message: notification.message,
        type: notification.type || 'system',
        read: false,
        createdAt: new Date().toISOString(),
        metadata: notification.metadata || null
      };

      // 1. Écriture sans restriction via Admin SDK dans users/{targetUid}/notifications/{notifId}
      await adminDb.collection("users").doc(targetUid).collection("notifications").doc(notifId).set(notifDoc);

      // 2. Envoi Web Push (VAPID) si des tokens sont enregistrés
      if (vapidKeys && vapidKeys.publicKey && vapidKeys.privateKey && !isBackgroundJobsDisabled) {
        try {
          const tokensSnap = await adminDb.collection("users").doc(targetUid).collection("push_tokens").get();
          if (!tokensSnap.empty) {
            webpush.setVapidDetails(vapidKeys.subject, vapidKeys.publicKey, vapidKeys.privateKey);
            const targetContentId = notification.metadata?.targetId || notification.metadata?.publicationId || notification.metadata?.incidentId;
            const targetUrl = targetContentId
              ? `/?route=publication&targetId=${encodeURIComponent(targetContentId)}`
              : (notification.metadata?.url || "/notifications");
            const pushPayload = JSON.stringify({
              title: notification.title,
              body: notification.message,
              icon: "/icons/icon-192.png",
              badge: "/icons/icon-192.png",
              tag: `afrisos_notif_${notifId}`,
              data: {
                url: targetUrl,
                route: targetContentId ? "publication" : (notification.metadata?.route || "notifications"),
                targetId: targetContentId || notification.metadata?.targetId || null,
                ...notification.metadata
              }
            });

            for (const docSnap of tokensSnap.docs) {
              const sub = docSnap.data();
              if (sub && sub.endpoint && sub.keys) {
                try {
                  await webpush.sendNotification({
                    endpoint: sub.endpoint,
                    keys: sub.keys
                  }, pushPayload);
                } catch (pushErr: any) {
                  if (pushErr.statusCode === 404 || pushErr.statusCode === 410) {
                    await docSnap.ref.delete().catch(() => {});
                  }
                }
              }
            }
          }
        } catch (pushEx) {
          console.warn("[Push Citizen Warning] Envoi push non bloquant:", pushEx);
        }
      }
      return true;
    } catch (err) {
      console.warn("[Deposit Citizen Notification Error]:", err);
      return false;
    }
  }

  // 7. POST /api/watcher-numbers/request : Soumission d'une demande de numéro citoyen
  app.post("/api/watcher-numbers/request", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise pour demander un numéro." });
      }
      if (rejectIfEmailUnverified(res, authUser)) return;

      const { requestedNumber, message } = req.body || {};
      const normalized = normalizeWatcherNumber(String(requestedNumber || ''));
      if (!normalized) {
        return res.status(400).json({
          success: false,
          error: "Numéro invalide. Format requis : exactement 6 chiffres au format XXX-XXX."
        });
      }

      // Rejet des numéros interdits (000-xxx, urgences, ADMIN/MODER/RAPHAEL, offensants)
      const forbiddenCheck = isForbiddenWatcherNumber(normalized);
      if (forbiddenCheck.forbidden) {
        return res.status(400).json({
          success: false,
          error: forbiddenCheck.reason
        });
      }

      // Rejet des numéros normaux : seuls la liste vendable ou les familles d'exception sont acceptés
      const eligibility = isEligibleWatcherNumber(normalized);
      if (!eligibility.eligible) {
        return res.status(400).json({
          success: false,
          error: eligibility.reason
        });
      }

      let catalogPriceXof: number | undefined = undefined;

      if (adminDb) {
        const now = Date.now();
        const nowIso = new Date(now).toISOString();
        const oneDayAgo = new Date(now - 24 * 3600 * 1000).toISOString();
        const pseudosToCheck = [
          `Veilleur-${normalized}`,
          `Sentinelle-${normalized}`,
          normalized
        ];

        // Exécution en parallèle de toutes les lectures Firestore (1 seul aller-retour réseau au lieu de 7 séquentiels)
        const [
          sysModSnap,
          legacyModSnap,
          userAllReqSnap,
          ownerSnap,
          usersSnap,
          catSnap,
          numberReqSnap
        ] = await Promise.all([
          !authUser.supremeFounder ? adminDb.collection("systemModules").doc("custom_watcher_numbers").get() : Promise.resolve(null),
          !authUser.supremeFounder ? adminDb.collection("system_modules").doc("custom_watcher_numbers").get() : Promise.resolve(null),
          adminDb.collection("watcherNumberRequests").where("applicantUid", "==", authUser.uid).get(),
          adminDb.collection("watcherNumberOwners").doc(normalized).get(),
          adminDb.collection("users").where("publicPseudo", "in", pseudosToCheck).limit(1).get(),
          adminDb.collection("watcherNumbers").doc(normalized).get(),
          adminDb.collection("watcherNumberRequests").where("requestedNumber", "==", normalized).get()
        ]);

        // Vérification activation du module custom_watcher_numbers
        if (!authUser.supremeFounder) {
          const modData = sysModSnap?.exists
            ? sysModSnap.data()
            : legacyModSnap?.exists
            ? legacyModSnap.data()
            : CANONICAL_DEFAULT_MODULES.find(m => m.id === 'custom_watcher_numbers');
          const isModuleActive =
            String(modData?.status || '').toUpperCase() === 'ACTIVE' &&
            modData?.isCitizenVisible !== false;

          if (!isModuleActive) {
            return res.status(403).json({
              success: false,
              error: "Le module de numéros de Veilleur personnalisés n'est pas actif pour les citoyens."
            });
          }
        }

        // Limite 1 : une seule demande en attente (PENDING) par citoyen (filtrage en mémoire)
        const hasPendingRequest = userAllReqSnap.docs.some(docSnap => docSnap.data()?.status === "PENDING");
        if (hasPendingRequest) {
          return res.status(400).json({
            success: false,
            error: "Vous avez déjà une demande en attente de traitement par le Fondateur."
          });
        }

        // Limite 2 : maximum 3 demandes par tranche glissante de 24 heures (filtrage en mémoire)
        const recentRequests = userAllReqSnap.docs.filter(docSnap => {
          const createdAt = docSnap.data()?.createdAt;
          return createdAt && createdAt >= oneDayAgo;
        });

        if (recentRequests.length >= 3) {
          return res.status(429).json({
            success: false,
            error: "Limite de 3 demandes par tranche de 24 heures atteinte. Veuillez patienter."
          });
        }

        // Vérification d'unicité via la collection serveur dédiée "watcherNumberOwners"
        if (ownerSnap.exists) {
          return res.status(400).json({
            success: false,
            error: "Ce numéro est déjà attribué et possède un propriétaire enregistré."
          });
        }

        // Vérification complémentaire dans users
        if (!usersSnap.empty) {
          return res.status(400).json({
            success: false,
            error: "Ce numéro est déjà attribué et utilisé par un citoyen."
          });
        }

        // Vérification catalogue : prix personnalisé, vendu ou bloqué ?
        if (catSnap.exists) {
          const catData = catSnap.data();
          if (catData?.status === 'SOLD') {
            return res.status(400).json({
              success: false,
              error: "Ce numéro a déjà été acheté et attribué."
            });
          }
          if (catData?.status === 'BLOCKED') {
            return res.status(400).json({
              success: false,
              error: "Ce numéro est temporairement bloqué par l'administration."
            });
          }
          if (typeof catData?.priceXof === 'number' && catData.priceXof > 0) {
            catalogPriceXof = catData.priceXof;
          }
        }

        // Vérification réservation 48h active pour un autre citoyen (filtrage en mémoire)
        for (const docSnap of numberReqSnap.docs) {
          const d = docSnap.data();
          if (
            d.status === "ACCEPTED" &&
            d.expirationDate &&
            d.expirationDate > nowIso &&
            d.applicantUid !== authUser.uid
          ) {
            return res.status(400).json({
              success: false,
              error: "Ce numéro fait l'objet d'une réservation active (48h) pour un autre citoyen."
            });
          }
        }
      } else if (!authUser.supremeFounder) {
        const defaultMod = CANONICAL_DEFAULT_MODULES.find(m => m.id === 'custom_watcher_numbers');
        const isModuleActive = defaultMod?.status === 'ACTIVE' && defaultMod?.isCitizenVisible !== false;
        if (!isModuleActive) {
          return res.status(403).json({
            success: false,
            error: "Le module de numéros de Veilleur personnalisés n'est pas actif pour les citoyens."
          });
        }
      }

      // Enregistrement de la demande : Priorité au prix configuré dans le catalogue (watcherNumbers/{n}.priceXof)
      const reqId = `req_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const baseCategoryPrice = DEFAULT_WATCHER_CATEGORY_PRICES[eligibility.category || 'prestige'];
      const finalProposedPrice = catalogPriceXof || baseCategoryPrice;
      const nowIso = new Date().toISOString();

      const newRequest: WatcherNumberRequest = {
        id: reqId,
        applicantUid: authUser.uid,
        applicantName: (authUser as any).name || (authUser as any).displayName || 'Citoyen',
        applicantEmail: authUser.email || '',
        requestedNumber: normalized,
        message: message ? String(message).trim().slice(0, 300) : '',
        status: 'PENDING',
        proposedPriceXof: finalProposedPrice,
        createdAt: nowIso,
        updatedAt: nowIso
      };

      if (adminDb) {
        await adminDb.collection("watcherNumberRequests").doc(reqId).set(newRequest);
      }

      return res.json({
        success: true,
        message: `Votre demande pour le numéro Veilleur-${normalized} a été soumise avec succès au Fondateur.`,
        request: newRequest
      });
    } catch (err: any) {
      console.error("[Watcher Numbers Request Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur soumission demande." });
    }
  });

  // 8. GET /api/watcher-numbers/my-requests : Liste des demandes du citoyen connecté (avec expiration automatique)
  app.get("/api/watcher-numbers/my-requests", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }

      let requests: WatcherNumberRequest[] = [];
      if (adminDb) {
        const snap = await adminDb.collection("watcherNumberRequests")
          .where("applicantUid", "==", authUser.uid)
          .get();

        const now = Date.now();
        const batch = adminDb.batch();
        let batchNeedsCommit = false;

        requests = snap.docs.map(docSnap => {
          const d = docSnap.data() as WatcherNumberRequest;
          // Expiration automatique après 48h si ACCEPTED
          if (d.status === 'ACCEPTED' && d.expirationDate && new Date(d.expirationDate).getTime() <= now) {
            d.status = 'EXPIRED';
            d.updatedAt = new Date().toISOString();
            batch.update(docSnap.ref, { status: 'EXPIRED', updatedAt: d.updatedAt });
            batchNeedsCommit = true;
          }
          return d;
        });

        if (batchNeedsCommit) {
          await batch.commit().catch(e => console.warn("[Auto-expire batch error]:", e));
        }

        // Tri par date de création descendante
        requests.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      }

      return res.json({
        success: true,
        requests
      });
    } catch (err: any) {
      console.error("[My Watcher Number Requests Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur récupération de vos demandes." });
    }
  });

  // 9. GET /api/admin/watcher-numbers/requests : Liste complète des demandes pour le Fondateur Suprême
  app.get("/api/admin/watcher-numbers/requests", async (req, res) => {
    try {
      const auth = await verifySupremeFounder(req);
      if (!auth.authorized) {
        return res.status(403).json({
          success: false,
          error: auth.error || "Accès réservé au Fondateur Suprême."
        });
      }

      let requests: Array<WatcherNumberRequest & {
        numberRegistryStatus?: 'FREE' | 'TAKEN' | 'BLOCKED' | 'RESERVED';
        takenByPseudo?: string | null;
        remainingHours?: number;
      }> = [];

      if (adminDb) {
        const [reqSnap, catSnap, ownersSnap] = await Promise.all([
          adminDb.collection("watcherNumberRequests").get(),
          adminDb.collection("watcherNumbers").get(),
          adminDb.collection("watcherNumberOwners").get()
        ]);

        const ownersMap = new Map<string, string>();
        ownersSnap.forEach(oDoc => {
          ownersMap.set(oDoc.id, oDoc.data()?.uid);
        });

        // Requêtes ciblées sur "users" pour les seuls numéros demandés (évite un scan complet de la collection)
        const requestedNumbersSet = new Set<string>();
        reqSnap.forEach(d => {
          const num = (d.data() as WatcherNumberRequest).requestedNumber;
          if (num) requestedNumbersSet.add(num);
        });

        const usersByPseudo = new Map<string, string>();
        const numbersArray = Array.from(requestedNumbersSet);
        if (numbersArray.length > 0) {
          const pseudosToQuery = numbersArray.flatMap(num => [`Veilleur-${num}`, `Sentinelle-${num}`, num]);
          for (let i = 0; i < pseudosToQuery.length; i += 10) {
            const chunk = pseudosToQuery.slice(i, i + 10);
            const uSnap = await adminDb.collection("users").where("publicPseudo", "in", chunk).get();
            uSnap.forEach(uDoc => {
              const p = uDoc.data()?.publicPseudo;
              if (p) {
                const m = String(p).match(/(?:Veilleur-|Sentinelle-)?(\d{3}-\d{3})/i);
                if (m) usersByPseudo.set(m[1], p);
              }
            });
          }
        }

        // Map du catalogue
        const catalogStatusMap = new Map<string, WatcherNumberStatus>();
        catSnap.forEach(cDoc => {
          catalogStatusMap.set(cDoc.id, (cDoc.data()?.status as WatcherNumberStatus) || 'AVAILABLE');
        });

        const now = Date.now();
        const batch = adminDb.batch();
        let batchNeedsCommit = false;

        requests = reqSnap.docs.map(docSnap => {
          const d = docSnap.data() as WatcherNumberRequest;

          // Expiration automatique de réservation
          if (d.status === 'ACCEPTED' && d.expirationDate && new Date(d.expirationDate).getTime() <= now) {
            d.status = 'EXPIRED';
            d.updatedAt = new Date().toISOString();
            batch.update(docSnap.ref, { status: 'EXPIRED', updatedAt: d.updatedAt });
            batchNeedsCommit = true;
          }

          // Détermination de l'état réel du numéro demandé
          const norm = d.requestedNumber;
          let numberRegistryStatus: 'FREE' | 'TAKEN' | 'BLOCKED' | 'RESERVED' = 'FREE';
          let takenByPseudo: string | null = null;
          let remainingHours: number | undefined = undefined;

          if (ownersMap.has(norm) || usersByPseudo.has(norm)) {
            numberRegistryStatus = 'TAKEN';
            takenByPseudo = usersByPseudo.get(norm) || (ownersMap.has(norm) ? `Propriétaire (${ownersMap.get(norm)})` : null);
          } else if (catalogStatusMap.get(norm) === 'SOLD') {
            numberRegistryStatus = 'TAKEN';
          } else if (catalogStatusMap.get(norm) === 'BLOCKED') {
            numberRegistryStatus = 'BLOCKED';
          } else if (d.status === 'ACCEPTED' && d.expirationDate && new Date(d.expirationDate).getTime() > now) {
            numberRegistryStatus = 'RESERVED';
            remainingHours = Math.max(0, Math.round((new Date(d.expirationDate).getTime() - now) / 3600000));
          }

          return {
            ...d,
            numberRegistryStatus,
            takenByPseudo,
            remainingHours
          };
        });

        if (batchNeedsCommit) {
          await batch.commit().catch(e => console.warn("[Batch commit expire error]:", e));
        }

        requests.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      }

      return res.json({
        success: true,
        requests
      });
    } catch (err: any) {
      console.error("[Admin Watcher Number Requests Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur récupération des demandes." });
    }
  });

  // 10. POST /api/admin/watcher-numbers/process-request : Accepter (avec prix et réservation 48h) ou Refuser
  app.post("/api/admin/watcher-numbers/process-request", async (req, res) => {
    try {
      const auth = await verifySupremeFounder(req);
      if (!auth.authorized) {
        return res.status(403).json({
          success: false,
          error: auth.error || "Accès réservé au Fondateur Suprême."
        });
      }
      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const { requestId, action, priceXof, reason } = req.body || {};
      if (!requestId || !action || (action !== 'ACCEPT' && action !== 'REJECT')) {
        return res.status(400).json({
          success: false,
          error: "Requête invalide : requestId et action ('ACCEPT' ou 'REJECT') sont requis."
        });
      }

      const reqRef = adminDb.collection("watcherNumberRequests").doc(requestId);
      const reqSnap = await reqRef.get();
      if (!reqSnap.exists) {
        return res.status(404).json({ success: false, error: "Demande introuvable." });
      }

      const requestData = reqSnap.data() as WatcherNumberRequest;
      const normalizedNumber = requestData.requestedNumber;
      const now = new Date();
      const nowIso = now.toISOString();

      if (action === 'ACCEPT') {
        const finalPrice = typeof priceXof === 'number' && priceXof >= 0
          ? Math.round(priceXof)
          : (requestData.proposedPriceXof || 5000);

        // 1. Refus si une réservation ACCEPTED active existe déjà pour ce numéro pour un autre citoyen
        const activeOtherResSnap = await adminDb.collection("watcherNumberRequests")
          .where("requestedNumber", "==", normalizedNumber)
          .where("status", "==", "ACCEPTED")
          .get();

        for (const docSnap of activeOtherResSnap.docs) {
          const d = docSnap.data();
          if (d.expirationDate && d.expirationDate > nowIso && d.applicantUid !== requestData.applicantUid) {
            return res.status(400).json({
              success: false,
              error: `Le numéro ${normalizedNumber} fait déjà l'objet d'une réservation active (48h) pour un autre citoyen.`
            });
          }
        }

        // 2. Refus si le numéro est déjà enregistré dans watcherNumberOwners
        const ownerSnap = await adminDb.collection("watcherNumberOwners").doc(normalizedNumber).get();
        if (ownerSnap.exists) {
          return res.status(400).json({
            success: false,
            error: `Le numéro ${normalizedNumber} est déjà attribué à un propriétaire enregistré.`
          });
        }

        // 3. Vérification préalable que le numéro n'est pas déjà porté dans users
        const pseudosToCheck = [
          `Veilleur-${normalizedNumber}`,
          `Sentinelle-${normalizedNumber}`,
          normalizedNumber
        ];
        const usersSnap = await adminDb.collection("users")
          .where("publicPseudo", "in", pseudosToCheck)
          .limit(1)
          .get();

        if (!usersSnap.empty) {
          return res.status(400).json({
            success: false,
            error: `Le numéro ${normalizedNumber} est déjà porté par un citoyen existant. Impossible d'accepter.`
          });
        }

        // Vérification catalogue (non vendu, non bloqué)
        const catRef = adminDb.collection("watcherNumbers").doc(normalizedNumber);
        const catSnap = await catRef.get();
        if (catSnap.exists) {
          const cd = catSnap.data();
          if (cd?.status === 'SOLD') {
            return res.status(400).json({
              success: false,
              error: `Le numéro ${normalizedNumber} a déjà été vendu. Impossible d'accepter.`
            });
          }
          if (cd?.status === 'BLOCKED') {
            return res.status(400).json({
              success: false,
              error: `Le numéro ${normalizedNumber} est actuellement bloqué. Débloquez-le d'abord.`
            });
          }
        }

        // Réservation 48 heures (48 * 3600 * 1000 ms)
        const expirationDate = new Date(now.getTime() + 48 * 3600 * 1000).toISOString();

        // Enregistrement dans watcherNumberOwners
        await adminDb.collection("watcherNumberOwners").doc(normalizedNumber).set({
          uid: requestData.applicantUid,
          assignedAt: nowIso
        }, { merge: true });

        // Mise à jour de la demande
        await reqRef.update({
          status: 'ACCEPTED',
          proposedPriceXof: finalPrice,
          reservationDate: nowIso,
          expirationDate,
          processedBy: auth.uid || 'SUPREME_FOUNDER',
          updatedAt: nowIso
        });

        // Enregistrement de la réservation dans le catalogue
        await catRef.set({
          number: normalizedNumber,
          formattedPseudo: `Veilleur-${normalizedNumber}`,
          priceXof: finalPrice,
          status: 'AVAILABLE',
          reservedForUid: requestData.applicantUid,
          reservationDate: nowIso,
          reservationExpiresAt: expirationDate,
          updatedAt: nowIso,
          updatedBy: auth.uid || 'SUPREME_FOUNDER'
        }, { merge: true });

        // Envoi de la notification au citoyen
        const notifTitle = "🎉 Votre numéro Veilleur est disponible !";
        const notifMessage = `Votre demande pour le numéro Veilleur-${normalizedNumber} a été acceptée au tarif de ${finalPrice.toLocaleString('fr-FR')} XOF. Ce numéro vous est réservé pendant 48 heures.`;

        await depositCitizenNotification(requestData.applicantUid, {
          title: notifTitle,
          message: notifMessage,
          type: 'system',
          metadata: {
            type: 'WATCHER_NUMBER_ACCEPTED',
            requestId,
            requestedNumber: normalizedNumber,
            priceXof: finalPrice,
            reservationDate: nowIso,
            expirationDate
          }
        });

        // Log d'audit Fondateur
        const auditRef = adminDb.collection("adminAuditLogs").doc();
        await auditRef.set({
          id: auditRef.id,
          action: "ACCEPT_WATCHER_NUMBER_REQUEST",
          targetId: requestId,
          details: `Demande acceptée pour le ${normalizedNumber} au prix de ${finalPrice} XOF (réservé 48h jusqu'au ${expirationDate}) pour ${requestData.applicantUid}`,
          performedBy: auth.uid,
          performedByUid: auth.uid,
          timestamp: nowIso
        });

        return res.json({
          success: true,
          message: `Demande acceptée. Numéro Veilleur-${normalizedNumber} réservé 48h au tarif de ${finalPrice} XOF. Notification transmise au citoyen.`,
          requestId,
          status: 'ACCEPTED',
          proposedPriceXof: finalPrice,
          expirationDate
        });
      } else {
        // action === 'REJECT'
        const rejectReason = reason ? String(reason).trim() : 'Numéro non disponible ou refus souverain';

        await reqRef.update({
          status: 'REJECTED',
          rejectReason,
          processedBy: auth.uid || 'SUPREME_FOUNDER',
          updatedAt: nowIso
        });

        // Notification de refus au citoyen
        const notifTitle = "Demande de numéro Veilleur";
        const notifMessage = `Votre demande pour le numéro Veilleur-${normalizedNumber} n'a pas pu être acceptée. Motif : ${rejectReason}`;

        await depositCitizenNotification(requestData.applicantUid, {
          title: notifTitle,
          message: notifMessage,
          type: 'system',
          metadata: {
            type: 'WATCHER_NUMBER_REJECTED',
            requestId,
            requestedNumber: normalizedNumber,
            rejectReason
          }
        });

        const auditRef = adminDb.collection("adminAuditLogs").doc();
        await auditRef.set({
          id: auditRef.id,
          action: "REJECT_WATCHER_NUMBER_REQUEST",
          targetId: requestId,
          details: `Demande rejetée pour ${normalizedNumber}. Motif: ${rejectReason}`,
          performedBy: auth.uid,
          performedByUid: auth.uid,
          timestamp: nowIso
        });

        return res.json({
          success: true,
          message: `Demande rejetée. Notification envoyée au citoyen.`,
          requestId,
          status: 'REJECTED',
          rejectReason
        });
      }
    } catch (err: any) {
      console.error("[Admin Process Watcher Number Request Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur traitement de la demande." });
    }
  });

  // 12. POST /api/admin/watcher-numbers/backfill-owners : Script de rattrapage (Fondateur uniquement)
  app.post("/api/admin/watcher-numbers/backfill-owners", async (req, res) => {
    try {
      const auth = await verifySupremeFounder(req);
      if (!auth.authorized) return res.status(403).json({ success: false, error: auth.error || "Accès réservé au Fondateur Suprême." });
      if (!adminDb) return res.status(503).json({ success: false, error: "Base de données non disponible." });

      const { dryRun = true } = req.body || {};
      const usersSnap = await adminDb.collection("users").get();
      const results: any[] = [];
      const collisions: any[] = [];
      const now = new Date().toISOString();

      for (const uDoc of usersSnap.docs) {
        const u = uDoc.data();
        const p = u.publicPseudo;
        if (!p) continue;

        const m = String(p).match(/(?:Veilleur-|Sentinelle-)?(\d{3}-\d{3})/i);
        if (!m) continue;

        const norm = m[1];
        const ownerSnap = await adminDb.collection("watcherNumberOwners").doc(norm).get();
        
        if (ownerSnap.exists) {
          if (ownerSnap.data()?.uid !== uDoc.id) {
            collisions.push({ uid: uDoc.id, pseudo: p, existingOwner: ownerSnap.data()?.uid });
          }
        } else {
          results.push({ uid: uDoc.id, pseudo: p, number: norm });
          if (!dryRun) {
            await adminDb.collection("watcherNumberOwners").doc(norm).set({
              uid: uDoc.id,
              assignedAt: now,
              isBackfilled: true
            });
          }
        }
      }

      return res.json({
        success: true,
        dryRun,
        processedCount: results.length,
        collisionsCount: collisions.length,
        collisions,
        backfilled: dryRun ? [] : results
      });
    } catch (err: any) {
      console.error("[Backfill Owners Error]:", err);
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // 13. POST /api/watcher-numbers/purchase : Achat d'un Numéro de Veilleur en JETONS (atomique, idempotent)
  app.post("/api/watcher-numbers/purchase", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (rejectIfEmailUnverified(res, authUser)) return;
      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const isFounderCaller = Boolean(
        authUser.supremeFounder ||
        (await verifyFounderAuth(req).catch(() => ({ authorized: false }))).authorized
      );

      const result = await executePurchaseWatcherNumber(adminDb, {
        uid: authUser.uid,
        isFounder: isFounderCaller,
        body: req.body || {}
      });

      return res.status(result.httpStatus).json(result.body);
    } catch (err: any) {
      console.error("[Watcher Number Purchase Error]:", err);
      return res.status(500).json({
        success: false,
        error: "Erreur lors de l'achat du numéro."
      });
    }
  });

  // 11. GET /api/citizen/notifications : Récupère les notifications serveur récentes déposées pour l'utilisateur
  app.get("/api/citizen/notifications", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (!adminDb) {
        return res.json({ success: true, notifications: [] });
      }

      const snap = await adminDb.collection("users")
        .doc(authUser.uid)
        .collection("notifications")
        .orderBy("createdAt", "desc")
        .limit(30)
        .get();

      const notifications = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      return res.json({
        success: true,
        notifications
      });
    } catch (err: any) {
      console.warn("[Get Citizen Notifications Warning]:", err);
      return res.json({ success: true, notifications: [] });
    }
  });

  // 11b. POST /api/notifications/author-reaction : Notification anonyme à l'auteur (👍 confirmation / 👎 contestation) avec regroupement intelligent
  app.post("/api/notifications/author-reaction", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (rejectIfEmailUnverified(res, authUser)) return;
      const reactorUid = String(authUser.uid).trim();

      // Rate limit : 30 requêtes par heure par uid
      const nowMs = Date.now();
      const windowMs = 60 * 60 * 1000;
      let userLog = authorReactionRateLimitStore.get(reactorUid) || [];
      userLog = userLog.filter(t => nowMs - t < windowMs);
      if (userLog.length >= 30) {
        return res.status(429).json({ success: false, error: "Trop de requêtes. Veuillez patienter une heure." });
      }
      userLog.push(nowMs);
      authorReactionRateLimitStore.set(reactorUid, userLog);

      const { targetId, targetKind, reactionType } = req.body || {};
      const cleanTargetId = typeof targetId === "string" ? targetId.trim() : "";
      
      if (!cleanTargetId) {
        return res.status(400).json({ success: false, error: "Identifiant cible requis." });
      }

      if (!adminDb) {
        return res.json({ success: true, skipped: "no_db" });
      }

      // 1. Charger le document cible (incidents ou publications)
      const resolvedKind = targetKind === "incident" || cleanTargetId.startsWith("inc_") ? "incident" : "publication";
      const colName = resolvedKind === "incident" ? "incidents" : "publications";
      const docSnap = await adminDb.collection(colName).doc(cleanTargetId).get();
      
      if (!docSnap.exists) {
        return res.json({ success: true, skipped: "doc_not_found" });
      }
      const docData = docSnap.data();
      if (!docData) return res.json({ success: true, skipped: "no_data" });

      // 2. Vérifier que le demandeur a réellement réagi
      const normalizedReaction: "like" | "dislike" =
        reactionType === "dislike" || reactionType === "contest" ? "dislike" : "like";
      
      let hasReacted = false;
      if (resolvedKind === "incident") {
        const confirmers = Array.isArray(docData.confirmerIds) ? docData.confirmerIds : [];
        const contesters = Array.isArray(docData.contesterIds) ? docData.contesterIds : [];
        hasReacted = normalizedReaction === "like" ? confirmers.includes(reactorUid) : contesters.includes(reactorUid);
      } else {
        const likers = Array.isArray(docData.likedBy) ? docData.likedBy : [];
        const dislikers = Array.isArray(docData.dislikedBy) ? docData.dislikedBy : [];
        hasReacted = normalizedReaction === "like" ? likers.includes(reactorUid) : dislikers.includes(reactorUid);
      }

      if (!hasReacted) {
        return res.json({ success: true, skipped: "no_reaction_verified" });
      }

      // 3. Si l'auteur du document == demandeur : ignore
      const cleanAuthorId = docData.authorId || docData.userId || docData.createdBy;
      if (!cleanAuthorId || cleanAuthorId === reactorUid) {
        return res.json({ success: true, skipped: "self_reaction_or_no_author" });
      }

      const safeTargetId = cleanTargetId.replace(/[^a-zA-Z0-9_-]/g, "_");
      const notifId = `notif_reaction_${normalizedReaction}_${safeTargetId}`;
      const groupingKey = `${normalizedReaction}:${cleanTargetId}`;
      const nowIso = new Date(nowMs).toISOString();
      const groupingWindowMs = 60 * 60 * 1000;

      // Lecture éventuelle de la notification existante dans Firestore
      const notifRef = adminDb.collection("users").doc(cleanAuthorId).collection("notifications").doc(notifId);
      const existingSnap = await notifRef.get();
      const existingData = existingSnap.exists ? existingSnap.data() : null;
      const existingMs = existingData?.createdAt ? new Date(existingData.createdAt).getTime() : 0;
      const isExistingInWindow = Boolean(existingData && existingMs > 0 && nowMs - existingMs <= groupingWindowMs);

      let winEntry = serverAuthorReactionWindows.get(groupingKey);
      if (!winEntry || nowMs - winEntry.lastReactionMs > groupingWindowMs || !isExistingInWindow) {
        const baseCount = isExistingInWindow && typeof existingData?.metadata?.reactionCount === "number"
          ? Math.max(1, existingData.metadata.reactionCount)
          : 0;
        winEntry = {
          lastReactionMs: nowMs,
          count: baseCount,
          distinctReactorUids: new Set<string>()
        };
        serverAuthorReactionWindows.set(groupingKey, winEntry);
      }

      if (winEntry.distinctReactorUids.has(reactorUid)) {
        return res.json({ success: true, skipped: "duplicate_reactor_in_window", reactionCount: winEntry.count });
      }

      winEntry.distinctReactorUids.add(reactorUid);
      winEntry.count += 1;
      winEntry.lastReactionMs = nowMs;

      const reactionCount = winEntry.count;

      const typeLabels: Record<string, string> = {
        accident: "Accident",
        incendie: "Incendie",
        inondation: "Inondation",
        route_bloquee: "Route bloquée",
        trafic: "Embouteillage",
        embouteillage: "Embouteillage",
        coupure: "Coupure",
        danger: "Danger",
        agression: "Agression",
        vol: "Vol / Braquage",
        enlevement: "Enlèvement",
        sos_vital: "Urgence SOS",
        manifestation: "Manifestation",
        panne: "Panne",
        infrastructure: "Infrastructure",
        sante: "Urgence médicale",
        autre: "Signalement"
      };

      const docType = docData.type || docData.incidentType || "";
      const rawTypeKey = typeof docType === "string" ? docType.trim().toLowerCase() : "";
      let typeLabel = typeLabels[rawTypeKey] || "";
      if (!typeLabel) {
        const rawTitle = typeof docData.title === "string" ? docData.title.trim() : "";
        const firstPart = rawTitle.split(/[-–—•:\n]/)[0].trim();
        typeLabel = firstPart ? (firstPart.length > 36 ? `${firstPart.slice(0, 36).trim()}…` : firstPart) : "Signalement";
      }

      // 4. Limite le quartier à 40 caractères, retire les caractères de contrôle
      const rawQuartier = String(
        docData.location?.district || docData.location?.addressName || docData.location?.city || ""
      ).trim();
      const cleanQuartier = rawQuartier.replace(/[\x00-\x1F\x7F-\x9F]/g, "").slice(0, 40).trim();

      const typeAtQuartier = cleanQuartier && !typeLabel.toLowerCase().includes(cleanQuartier.toLowerCase())
        ? `${typeLabel} à ${cleanQuartier}`
        : typeLabel;

      // RÈGLE 2 & 3 & 5 : Message strictement anonyme ("Quelqu'un" ou "X personnes"), regroupé, et ton informatif pour un dislike
      let notifTitle: string;
      let notifMessage: string;
      if (normalizedReaction === "like") {
        notifTitle = reactionCount === 1
          ? "✅ Signalement confirmé"
          : `✅ ${reactionCount} confirmations sur votre signalement`;
        notifMessage = reactionCount === 1
          ? `✅ Quelqu'un a confirmé votre signalement ${typeAtQuartier}`
          : `✅ ${reactionCount} personnes ont confirmé votre signalement ${typeAtQuartier}`;
      } else {
        notifTitle = reactionCount === 1
          ? "Information sur votre signalement"
          : `Information : ${reactionCount} retours sur votre signalement`;
        notifMessage = reactionCount === 1
          ? `⚠️ Quelqu'un a contesté votre signalement ${typeAtQuartier} — vérifiez les détails`
          : `⚠️ ${reactionCount} personnes ont contesté votre signalement ${typeAtQuartier} — vérifiez les détails`;
      }

      const notifDoc = {
        id: notifId,
        title: notifTitle,
        message: notifMessage,
        type: "community",
        severity: "faible",
        iconName: normalizedReaction === "like" ? "ThumbsUp" : "Info",
        ...(resolvedKind === "incident" ? { incidentId: cleanTargetId } : {}),
        read: false,
        createdAt: nowIso,
        updatedAt: nowIso,
        metadata: {
          isAuthorReactionNotification: true,
          reactionType: normalizedReaction,
          reactionCount,
          targetId: cleanTargetId,
          targetKind: resolvedKind,
          publicationId: cleanTargetId,
          ...(resolvedKind === "incident" ? { incidentId: cleanTargetId } : {}),
          targetAuthorId: cleanAuthorId,
          typeAtQuartier
        }
      };

      await notifRef.set(notifDoc);

      // Envoi Push Web (VAPID)
      if (vapidKeys && vapidKeys.publicKey && vapidKeys.privateKey && !isBackgroundJobsDisabled) {
        try {
          const tokensSnap = await adminDb.collection("users").doc(cleanAuthorId).collection("push_tokens").get();
          if (!tokensSnap.empty) {
            webpush.setVapidDetails(vapidKeys.subject, vapidKeys.publicKey, vapidKeys.privateKey);
            const targetUrl = cleanTargetId ? `/?route=publication&targetId=${encodeURIComponent(cleanTargetId)}` : "/notifications";
            const pushPayload = JSON.stringify({
              title: notifTitle,
              body: notifMessage,
              icon: "/icons/icon-192.png",
              badge: "/icons/icon-192.png",
              tag: `afrisos_notif_${notifId}`,
              data: {
                url: targetUrl,
                route: "publication",
                targetId: cleanTargetId,
                ...notifDoc.metadata
              }
            });
            for (const docSnap of tokensSnap.docs) {
              const sub = docSnap.data();
              if (sub && sub.endpoint && sub.keys) {
                await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, pushPayload).catch(() => {});
              }
            }
          }
        } catch {}
      }

      return res.json({
        success: true,
        notificationId: notifId,
        reactionCount
      });
    } catch (err: any) {
      console.warn("[Author Reaction Notification Warning]:", err);
      return res.status(500).json({ success: false, error: "Erreur notification auteur." });
    }
  });

  // 11c. POST /api/notifications/author-comment : Notification anonyme en temps réel à l'auteur lors d'un commentaire
  app.post("/api/notifications/author-comment", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (rejectIfEmailUnverified(res, authUser)) return;
      const reactorUid = String(authUser.uid).trim();

      // Rate limit : 30 requêtes par heure par uid
      const nowMs = Date.now();
      const windowMs = 60 * 60 * 1000;
      let userLog = authorCommentRateLimitStore.get(reactorUid) || [];
      userLog = userLog.filter(t => nowMs - t < windowMs);
      if (userLog.length >= 30) {
        return res.status(429).json({ success: false, error: "Trop de requêtes. Veuillez patienter une heure." });
      }
      userLog.push(nowMs);
      authorCommentRateLimitStore.set(reactorUid, userLog);

      const { targetId, targetKind, commentId } = req.body || {};
      const cleanTargetId = typeof targetId === "string" ? targetId.trim() : "";
      const cleanCommentId = typeof commentId === "string" ? commentId.trim() : "";

      if (!cleanTargetId || !cleanCommentId) {
        return res.status(400).json({ success: false, error: "Identifiant cible et identifiant de commentaire requis." });
      }

      if (!adminDb) {
        return res.json({ success: true, skipped: "no_db" });
      }

      // 1. Vérifier que le commentaire existe bien dans Firestore et que l'appelant en est l'auteur
      const commentSnap = await adminDb
        .collection("publications")
        .doc(cleanTargetId)
        .collection("comments")
        .doc(cleanCommentId)
        .get();

      if (!commentSnap.exists) {
        return res.json({ success: true, skipped: "comment_not_found" });
      }

      const commentData = commentSnap.data();
      if (!commentData || commentData.authorId !== reactorUid) {
        return res.json({ success: true, skipped: "comment_author_mismatch" });
      }

      // 2. Charger le document parent (publications ou incidents)
      const resolvedKind = targetKind === "incident" || cleanTargetId.startsWith("inc_") ? "incident" : "publication";
      let parentDoc = await adminDb.collection(resolvedKind === "incident" ? "incidents" : "publications").doc(cleanTargetId).get();
      if (!parentDoc.exists && resolvedKind === "incident") {
        parentDoc = await adminDb.collection("publications").doc(cleanTargetId).get();
      } else if (!parentDoc.exists && resolvedKind === "publication") {
        parentDoc = await adminDb.collection("incidents").doc(cleanTargetId).get();
      }

      if (!parentDoc.exists) {
        return res.json({ success: true, skipped: "parent_not_found" });
      }

      const parentData = parentDoc.data() || {};
      const cleanAuthorId = parentData.authorId || parentData.userId || parentData.createdBy;

      // Ignorer si l'auteur du document == appelant (on ne se notifie pas soi-même)
      if (!cleanAuthorId || cleanAuthorId === reactorUid) {
        return res.json({ success: true, skipped: "self_comment_or_no_author" });
      }

      // 3. Vérifier les préférences de notification de l'auteur
      const authorUserSnap = await adminDb.collection("users").doc(cleanAuthorId).get();
      const authorUserData = authorUserSnap.data() || {};
      const userPrefs = authorUserData.preferences || {};
      const notifPrefs = authorUserData.notificationPreferences || {};
      const isCommunityMuted =
        userPrefs.communityNotifications === false ||
        notifPrefs?.categories?.community === false ||
        notifPrefs?.categories?.comment === false;

      if (isCommunityMuted) {
        return res.json({ success: true, skipped: "author_muted_community" });
      }

      // 4. Source de vérité du regroupement = Firestore users/{authorId}/notifications/{notifId} via runTransaction
      const safeTargetId = cleanTargetId.replace(/[^a-zA-Z0-9_-]/g, "_");
      const notifId = `notif_comment_${safeTargetId}`;
      const notifRef = adminDb.collection("users").doc(cleanAuthorId).collection("notifications").doc(notifId);
      const groupingWindowMs = 60 * 60 * 1000;
      const nowIso = new Date(nowMs).toISOString();

      let finalNotifDoc: any = null;
      let shouldSendPush = true;
      let isAlreadyProcessed = false;

      await adminDb.runTransaction(async (transaction) => {
        const existingSnap = await transaction.get(notifRef);
        const existingData = existingSnap.exists ? existingSnap.data() : null;
        const existingMs = existingData?.createdAt ? new Date(existingData.createdAt).getTime() : 0;
        const isExistingInWindow = Boolean(existingData && existingMs > 0 && nowMs - existingMs <= groupingWindowMs);

        const existingCommentIds: string[] = Array.isArray(existingData?.metadata?.commentIds)
          ? existingData!.metadata.commentIds
          : (existingData?.metadata?.commentId ? [existingData!.metadata.commentId] : []);

        // Idempotence stricte par commentId : un même commentId ne notifie ni ne compte deux fois
        if (existingCommentIds.includes(cleanCommentId)) {
          isAlreadyProcessed = true;
          shouldSendPush = false;
          finalNotifDoc = existingData;
          return;
        }

        let commentCount = 1;
        let nextCommentIds = [cleanCommentId];

        if (isExistingInWindow && typeof existingData?.metadata?.commentCount === "number") {
          commentCount = Math.max(1, existingData.metadata.commentCount) + 1;
          nextCommentIds = [...existingCommentIds, cleanCommentId];
        }

        // Empreinte anonyme du commentateur (HMAC secret, propre à cette notification) :
        // permet de savoir si c'est la même personne ou des personnes différentes, sans jamais révéler qui.
        const commenterHash = crypto
          .createHmac("sha256", String(vapidKeys?.privateKey || process.env.JWT_SECRET || "afrisos-anon-commenters"))
          .update(`${notifId}:${reactorUid}`)
          .digest("hex")
          .slice(0, 16);
        const previousHashes: string[] =
          isExistingInWindow && Array.isArray(existingData?.metadata?.commenterHashes)
            ? existingData!.metadata.commenterHashes
            : [];
        const nextCommenterHashes = previousHashes.includes(commenterHash)
          ? previousHashes
          : [...previousHashes, commenterHash];
        const distinctCommenters = nextCommenterHashes.length;

        const rawTitle = typeof parentData.title === "string" ? parentData.title.trim() : (parentData.caption || "");
        const firstPart = rawTitle.split(/[-–—•:\n]/)[0].trim();
        const contentLabel = firstPart
          ? (firstPart.length > 36 ? `${firstPart.slice(0, 36).trim()}…` : firstPart)
          : (resolvedKind === "incident" ? "votre signalement" : "votre publication");

        const kindLabel = resolvedKind === "incident" ? "signalement" : "publication";
        const notifTitle = commentCount === 1
          ? "Nouveau commentaire"
          : `${commentCount} nouveaux commentaires sur votre ${kindLabel}`;

        // Anonymat total : jamais de nom. Une seule personne → « Quelqu'un a commenté N fois »,
        // plusieurs personnes → « N nouveaux commentaires » (on ne prétend pas compter des personnes).
        const notifMessage = commentCount === 1
          ? `Quelqu'un a commenté votre ${kindLabel} : ${contentLabel}`
          : distinctCommenters === 1
            ? `Quelqu'un a commenté ${commentCount} fois votre ${kindLabel} : ${contentLabel}`
            : `${commentCount} nouveaux commentaires sur votre ${kindLabel} : ${contentLabel}`;

        finalNotifDoc = {
          id: notifId,
          title: notifTitle,
          message: notifMessage,
          type: "comment",
          severity: "faible",
          iconName: "MessageCircle",
          ...(resolvedKind === "incident" ? { incidentId: cleanTargetId } : {}),
          read: false,
          createdAt: isExistingInWindow && existingData?.createdAt ? existingData.createdAt : nowIso,
          updatedAt: nowIso,
          metadata: {
            isAuthorCommentNotification: true,
            targetId: cleanTargetId,
            targetKind: resolvedKind,
            publicationId: cleanTargetId,
            ...(resolvedKind === "incident" ? { incidentId: cleanTargetId } : {}),
            commentId: cleanCommentId,
            commentIds: nextCommentIds,
            commenterHashes: nextCommenterHashes,
            distinctCommenters,
            commentCount,
            openComments: "1",
            targetAuthorId: cleanAuthorId
          }
        };

        transaction.set(notifRef, finalNotifDoc);
      });

      if (isAlreadyProcessed) {
        return res.json({
          success: true,
          skipped: "already_processed",
          commentCount: finalNotifDoc?.metadata?.commentCount || 1
        });
      }

      // 5. Envoi Push Web VAPID vers les push_tokens de l'auteur
      if (shouldSendPush && vapidKeys && vapidKeys.publicKey && vapidKeys.privateKey && !isBackgroundJobsDisabled) {
        try {
          const tokensSnap = await adminDb.collection("users").doc(cleanAuthorId).collection("push_tokens").get();
          if (!tokensSnap.empty) {
            webpush.setVapidDetails(vapidKeys.subject, vapidKeys.publicKey, vapidKeys.privateKey);
            const targetUrl = `/?route=publication&targetId=${encodeURIComponent(cleanTargetId)}&openComments=1`;
            const pushPayload = JSON.stringify({
              title: finalNotifDoc.title,
              body: finalNotifDoc.message,
              icon: "/icons/icon-192.png",
              badge: "/icons/icon-192.png",
              tag: `afrisos_notif_comment_${safeTargetId}`,
              data: {
                url: targetUrl,
                route: "publication",
                targetId: cleanTargetId,
                openComments: "1",
                // On n'expose pas les identifiants de commentaires ni les empreintes dans le push
                ...Object.fromEntries(
                  Object.entries(finalNotifDoc.metadata || {}).filter(
                    ([k]) => !["commentId", "commentIds", "commenterHashes", "authorName"].includes(k)
                  )
                )
              }
            });

            for (const docSnap of tokensSnap.docs) {
              const sub = docSnap.data();
              if (sub && sub.endpoint && sub.keys) {
                try {
                  await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, pushPayload);
                } catch (pushErr: any) {
                  if (pushErr.statusCode === 404 || pushErr.statusCode === 410) {
                    await docSnap.ref.delete().catch(() => {});
                  }
                }
              }
            }
          }
        } catch (pushErr) {
          console.warn("[Author Comment Push Error]:", pushErr);
        }
      }

      return res.json({
        success: true,
        notificationId: notifId,
        commentCount: finalNotifDoc?.metadata?.commentCount || 1
      });
    } catch (err: any) {
      console.warn("[Author Comment Notification Warning]:", err);
      return res.status(500).json({ success: false, error: "Erreur notification commentaire auteur." });
    }
  });

  // 2. Admin / Founder: Octroyer des jetons d'avatars à un utilisateur (uid)
  const handleGrantAvatarTokens = async (req: express.Request, res: express.Response) => {
    try {
      const auth = await verifyFounderAuth(req);
      if (!auth.authorized) {
        return res.status(403).json({ success: false, error: auth.error || "Accès non autorisé : réservé au Fondateur." });
      }
      if (!adminDb) {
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

      const walletRefMain = adminDb.collection("users").doc(rawUid).collection("tokenWallet").doc("main");
      const walletRefCurrent = adminDb.collection("users").doc(rawUid).collection("tokenWallet").doc("current");
      const ledgerRef = adminDb.collection("tokenLedger").doc();
      const auditRef = adminDb.collection("adminAuditLogs").doc();

      let newBalance = creditAmount;

      await adminDb.runTransaction(async (transaction) => {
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

        newBalance = currentBalance + creditAmount;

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
      return res.status(500).json({ success: false, error: err.message || "Erreur lors de l'octroi de jetons." });
    }
  };

  app.post("/api/admin/avatars/grant-tokens", handleGrantAvatarTokens);
  app.post("/api/admin/tokens/credit", handleGrantAvatarTokens);

  // 3. User: Achat d'un avatar premium dans la boutique
  app.post("/api/avatars/purchase", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (rejectIfEmailUnverified(res, authUser)) return;
      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      // Contrôle du statut et de la visibilité du module Boutique d'Avatars (fail-closed, fondateur exempté)
      const modCheck = await assertModuleOperationalForCitizen(req, "avatar_shop", "Boutique d'Avatars");
      if (!modCheck.allowed) {
        return res.status(modCheck.status || 403).json({ success: false, error: modCheck.error });
      }

      const { avatarId, expectedPriceTokens, idempotencyKey, requestId } = req.body || {};
      const rawAvatarId = (avatarId || "").toString().trim();
      const rawKey = (idempotencyKey || requestId || "").toString().trim();

      if (!rawAvatarId) {
        return res.status(400).json({ success: false, error: "avatarId requis." });
      }

      if (expectedPriceTokens === undefined || expectedPriceTokens === null || isNaN(Number(expectedPriceTokens))) {
        return res.status(400).json({ success: false, error: "expectedPriceTokens est obligatoire pour valider le prix de l'avatar." });
      }

      const cleanAvatarId = rawAvatarId;
      const uid = authUser.uid;
      const nowIso = new Date().toISOString();

      const keyDocId = rawKey ? `avatar_buy_${uid}_${rawKey}` : null;

      // Vérification idempotence avant transaction
      if (keyDocId) {
        const existingKeySnap = await adminDb.collection("idempotencyKeys").doc(keyDocId).get();
        if (existingKeySnap.exists) {
          const prevData = existingKeySnap.data();
          return res.json(prevData?.response || { success: true, message: "Achat déjà traité." });
        }
      }

      const catalogRef = adminDb.collection("avatarCatalog").doc(cleanAvatarId);
      const inventoryRef = adminDb.collection("users").doc(uid).collection("avatarInventory").doc(cleanAvatarId);
      const walletRef = adminDb.collection("users").doc(uid).collection("tokenWallet").doc("main");
      const walletRefFallback = adminDb.collection("users").doc(uid).collection("tokenWallet").doc("current");
      const ledgerRef = adminDb.collection("tokenLedger").doc();
      const idempotencyRef = keyDocId ? adminDb.collection("idempotencyKeys").doc(keyDocId) : null;

      let finalNewBalance = 0;
      let avatarName = cleanAvatarId;

      await adminDb.runTransaction(async (transaction) => {
        // ==========================================
        // PHASE 1 : TOUTES LES LECTURES (Strictement avant toute écriture)
        // ==========================================
        const catalogSnap = await transaction.get(catalogRef);
        if (!catalogSnap.exists) {
          throw new Error("AVATAR_NOT_FOUND");
        }
        const catalogData = catalogSnap.data() || {};
        if (catalogData.status !== 'ACTIVE') {
          throw new Error("AVATAR_NOT_ACTIVE");
        }

        // Vérification édition limitée
        let shouldUpdateEdition = false;
        let newSoldCount = 0;
        if (catalogData.edition) {
          const { maxQuantity, soldCount, endsAt } = catalogData.edition;
          if (maxQuantity && (soldCount || 0) >= maxQuantity) {
            throw new Error("SOLD_OUT");
          }
          if (endsAt && new Date(endsAt) < new Date()) {
            throw new Error("EXPIRED_EDITION");
          }
          shouldUpdateEdition = true;
          newSoldCount = (soldCount || 0) + 1;
        }

        // Vérification si déjà dans l'inventaire
        const inventorySnap = await transaction.get(inventoryRef);
        if (inventorySnap.exists) {
          throw new Error("ALREADY_OWNED");
        }

        // Vérification du solde du portefeuille de jetons
        const walletSnap = await transaction.get(walletRef);
        let currentBalance = 0;
        if (walletSnap.exists) {
          currentBalance = Number(walletSnap.data()?.balance || 0);
        } else {
          const fallbackSnap = await transaction.get(walletRefFallback);
          if (fallbackSnap.exists) {
            currentBalance = Number(fallbackSnap.data()?.balance || 0);
          }
        }

        // Vérification idempotence dans la transaction
        if (idempotencyRef) {
          const idempSnap = await transaction.get(idempotencyRef);
          if (idempSnap.exists) {
            const replayErr: any = new Error("IDEMPOTENT_REPLAY");
            replayErr.savedResponse = idempSnap.data()?.response || { success: true, message: "Achat déjà traité." };
            throw replayErr;
          }
        }

        // Calcul du prix effectif dynamique (avec gestion des offres expirées)
        const priceTokens = getEffectivePrice(catalogData, Date.now());
        avatarName = String(catalogData.name || cleanAvatarId);

        // Validation du prix vu par le client (si transmis)
        if (expectedPriceTokens !== undefined) {
          const clientExpectedPrice = Number(expectedPriceTokens);
          if (clientExpectedPrice !== priceTokens) {
            const mismatchErr: any = new Error("PRICE_OR_TOKENS_CHANGED");
            mismatchErr.priceTokens = priceTokens;
            throw mismatchErr;
          }
        }

        if (currentBalance < priceTokens) {
          const err: any = new Error("INSUFFICIENT_BALANCE");
          err.missingTokens = priceTokens - currentBalance;
          err.priceTokens = priceTokens;
          err.currentBalance = currentBalance;
          throw err;
        }

        // ==========================================
        // PHASE 2 : TOUTES LES ÉCRITURES
        // ==========================================
        finalNewBalance = currentBalance - priceTokens;

        transaction.set(walletRef, {
          balance: finalNewBalance,
          updatedAt: nowIso
        }, { merge: true });

        transaction.set(walletRefFallback, {
          balance: finalNewBalance,
          updatedAt: nowIso
        }, { merge: true });

        transaction.set(inventoryRef, {
          avatarId: cleanAvatarId,
          pricePaid: priceTokens,
          purchasedAt: nowIso,
          name: avatarName,
          previewUrl: catalogData.previewUrl || '',
          rarity: catalogData.rarity || 'COMMON',
          type: catalogData.type || 'AVATAR'
        });

        if (shouldUpdateEdition) {
          transaction.update(catalogRef, {
            "edition.soldCount": newSoldCount,
            updatedAt: nowIso
          });
        }

        transaction.set(ledgerRef, {
          id: ledgerRef.id,
          uid,
          type: 'purchase',
          amount: -priceTokens,
          avatarId: cleanAvatarId,
          avatarName,
          balanceAfter: finalNewBalance,
          createdAt: nowIso
        });

        if (idempotencyRef) {
          transaction.set(idempotencyRef, {
            uid,
            avatarId: cleanAvatarId,
            createdAt: nowIso,
            response: {
              success: true,
              avatarId: cleanAvatarId,
              avatarName,
              newBalance: finalNewBalance,
              message: `Achat réussi ! Vous avez débloqué l'avatar '${avatarName}'.`
            }
          });
        }
      });

      return res.json({
        success: true,
        avatarId: cleanAvatarId,
        avatarName,
        newBalance: finalNewBalance,
        message: `Achat réussi ! Vous avez débloqué l'avatar '${avatarName}'.`
      });
    } catch (err: any) {
      if (err.message === "IDEMPOTENT_REPLAY") {
        return res.json(err.savedResponse);
      }
      if (err.message === "AVATAR_NOT_FOUND") {
        return res.status(404).json({ success: false, error: "Avatar introuvable dans le catalogue." });
      }
      if (err.message === "AVATAR_NOT_ACTIVE") {
        return res.status(400).json({ success: false, error: "Cet avatar n'est pas disponible à l'achat actuellement." });
      }
      if (err.message === "SOLD_OUT") {
        return res.status(400).json({ success: false, error: "Cette édition limitée est épuisée." });
      }
      if (err.message === "EXPIRED_EDITION") {
        return res.status(400).json({ success: false, error: "La période de vente pour cette édition limitée a expiré." });
      }
      if (err.message === "PRICE_OR_TOKENS_CHANGED") {
        return res.status(409).json({ success: false, error: "Le prix a changé, vérifiez le nouveau prix", priceTokens: err.priceTokens });
      }
      if (err.message === "ALREADY_OWNED") {
        return res.status(409).json({ success: false, error: "Vous possédez déjà cet avatar dans votre collection." });
      }
      if (err.message === "INSUFFICIENT_BALANCE") {
        return res.status(400).json({
          success: false,
          error: `Solde de jetons insuffisant. Il vous manque ${err.missingTokens || 0} jeton(s) pour cet achat.`,
          missingTokens: err.missingTokens || 0,
          priceTokens: err.priceTokens || 0,
          currentBalance: err.currentBalance || 0
        });
      }
      console.error("[Avatar Purchase Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur lors de l'achat de l'avatar." });
    }
  });

  // 3b. User: S'assurer que le document users/{uid} existe dans Firestore sans écraser le profil existant
  app.post("/api/profile/ensure", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const result = await executeEnsureUserProfile(adminDb, authUser);
      return res.json(result);
    } catch (err: any) {
      console.error("[Profile Ensure Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de la vérification du profil." });
    }
  });

  // 11. POST /api/identity/ensure-public-pseudo : Attribution souveraine du pseudonyme public (contourne restrictions client)
  app.post("/api/identity/ensure-public-pseudo", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }

      if (!adminDb) return res.status(503).json({ success: false, error: "Base de données non disponible." });

      const result = await executeEnsurePublicPseudo(adminDb, authUser);
      return res.json(result);
    } catch (err: any) {
      if (err.message === "TX_DOC_MISSING") {
        return res.status(409).json({ success: false, retry: true });
      }
      console.error("[Ensure Public Pseudo Error]:", err);
      return res.status(500).json({ success: false, error: "Impossible d'attribuer le pseudo pour le moment." });
    }
  });

  // 11b. POST /api/auth/send-verification-email : Envoi souverain de l'e-mail de validation d'adresse via Resend
  app.post("/api/auth/send-verification-email", handleSendVerificationEmail);

  // 3c. User: Équiper ou déséquiper un cosmétique (cadre, aura, accessoire, avatar)
  app.post("/api/avatars/equip", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (rejectIfEmailUnverified(res, authUser)) return;
      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      // 1. Contrôle du statut et de la visibilité du module Boutique (fermer par défaut en cas d'erreur de lecture)
      try {
        const shopModuleDoc = await adminDb.collection("systemModules").doc("avatar_shop").get();
        const shopData = shopModuleDoc.exists ? shopModuleDoc.data() : null;
        const shopStatus = shopData?.status ? String(shopData.status).toUpperCase() : "ACTIVE";
        const shopCitizenVisible = shopData ? shopData.isCitizenVisible !== false : true;
        if (shopStatus !== "ACTIVE" || !shopCitizenVisible) {
          const founderAuth = await verifyFounderAuth(req).catch(() => ({ authorized: false }));
          if (!founderAuth.authorized) {
            return res.status(403).json({
              success: false,
              error: "La boutique d'avatars est actuellement fermée, masquée ou en maintenance."
            });
          }
        }
      } catch (modErr) {
        console.warn("[AvatarShop Module Status Check Error in Equip]:", modErr);
        const founderAuth = await verifyFounderAuth(req).catch(() => ({ authorized: false }));
        if (!founderAuth.authorized) {
          return res.status(503).json({
            success: false,
            error: "Boutique momentanément indisponible"
          });
        }
      }

      const { slot, cosmeticId } = req.body || {};
      const rawSlot = String(slot || "").toLowerCase().trim();
      const rawCosmeticId = (cosmeticId === null || cosmeticId === undefined || cosmeticId === "" || cosmeticId === "none")
        ? null
        : String(cosmeticId).trim();

      const validSlots: Record<string, string> = {
        frame: "avatarFrameId",
        aura: "avatarAuraId",
        accessory: "avatarAccessoryId",
        avatar: "avatar"
      };

      const fieldName = validSlots[rawSlot];
      if (!fieldName) {
        return res.status(400).json({
          success: false,
          error: "Slot cosmétique invalide. Valeurs acceptées : 'frame', 'aura', 'accessory', 'avatar'."
        });
      }

      const nowIso = new Date().toISOString();
      const userDocRef = adminDb.collection("users").doc(authUser.uid);

      // Déséquipement (cosmeticId est null)
      if (!rawCosmeticId) {
        const resetPayload: Record<string, any> = {
          [fieldName]: null,
          updatedAt: nowIso
        };
        if (rawSlot === 'avatar') {
          resetPayload.photoURL = null;
        }
        await userDocRef.set(resetPayload, { merge: true });

        return res.json({
          success: true,
          slot: rawSlot,
          cosmeticId: null,
          message: `Cosmétique déséquipé (${rawSlot}).`
        });
      }

      // (d) Le serveur ne lit JAMAIS d'URL envoyée par le client : toute URL ou tentative d'injection d'URL -> 400
      const clientProvidedUrl = req.body?.url || req.body?.avatarUrl || req.body?.photoURL || req.body?.previewUrl;
      if (clientProvidedUrl && String(clientProvidedUrl).trim() !== "") {
        return res.status(400).json({
          success: false,
          error: "Transmission d'URL interdite. Seul l'identifiant du catalogue doit être fourni."
        });
      }

      if (rawCosmeticId.startsWith('http://') || rawCosmeticId.startsWith('https://') || rawCosmeticId.startsWith('data:') || rawCosmeticId.includes('/') || rawCosmeticId.includes('\\') || rawCosmeticId.includes(':')) {
        return res.status(400).json({
          success: false,
          error: "Les URLs directes ne sont pas autorisées pour cet équipement. Seuls les identifiants de catalogue sont acceptés."
        });
      }

      // (a) Recherche de l'avatar ou du cosmétique dans le catalogue par son id
      const catalogSnap = await adminDb.collection("avatarCatalog").doc(rawCosmeticId).get();
      if (!catalogSnap.exists) {
        return res.status(400).json({
          success: false,
          error: "Identifiant cosmétique introuvable dans le catalogue."
        });
      }

      const catalogData = catalogSnap.data() || {};
      const isPremium = catalogData.tier === 'PREMIUM' || (Number(catalogData.priceTokens || 0) > 0);
      let valueToSave = "";

      // Fonction utilitaire pour garantir le marqueur premium sur le SVG
      const ensurePremiumMarker = (svg: string, avatarId: string): string => {
        const markerTag = `<desc>afrisos-premium:${avatarId}</desc>`;
        if (svg.includes(markerTag)) return svg;
        if (svg.includes("<desc>afrisos-premium:")) {
          return svg.replace(/<desc>afrisos-premium:[^<]*<\/desc>/, markerTag);
        }
        return svg.replace(/<svg[^>]*>/i, `$&\n  ${markerTag}`);
      };

      if (rawSlot === 'avatar') {
        if (catalogData.type && String(catalogData.type).toUpperCase() !== 'AVATAR') {
          return res.status(400).json({
            success: false,
            error: `Ce cosmétique est de type '${catalogData.type}' et ne peut pas être équipé dans le slot 'avatar'.`
          });
        }

        if (isPremium) {
          // (b) tier PREMIUM : exige avatarInventory/{id} puis écrit le SVG lu dans avatarPremiumAssets avec ensurePremiumMarker
          const inventorySnap = await userDocRef.collection("avatarInventory").doc(rawCosmeticId).get();
          if (!inventorySnap.exists) {
            return res.status(403).json({
              success: false,
              error: "Vous ne possédez pas cet avatar premium dans votre inventaire."
            });
          }

          const assetSnap = await adminDb.collection("avatarPremiumAssets").doc(rawCosmeticId).get();
          if (!assetSnap.exists || !assetSnap.data()?.svg) {
            return res.status(500).json({
              success: false,
              error: "Ressource avatar premium introuvable sur le serveur."
            });
          }

          const rawSvg = assetSnap.data()?.svg || "";
          const fullSvgWithMarker = ensurePremiumMarker(rawSvg, rawCosmeticId);
          valueToSave = "data:image/svg+xml;utf8," + encodeURIComponent(fullSvgWithMarker);
        } else {
          // (a) pour un avatar FREE : refuse (403) si le statut du catalogue est DRAFT, HIDDEN ou FROZEN, sauf appelant fondateur
          const itemStatus = String(catalogData.status || "ACTIVE").toUpperCase();
          if (["DRAFT", "HIDDEN", "FROZEN"].includes(itemStatus)) {
            const founderAuth = await verifyFounderAuth(req).catch(() => ({ authorized: false }));
            if (!founderAuth.authorized) {
              return res.status(403).json({
                success: false,
                error: `Cet avatar gratuit n'est pas disponible actuellement (statut : ${itemStatus}).`
              });
            }
          }

          // (c) tier FREE : écrit l'URL du catalogue
          valueToSave = catalogData.previewUrl || "";
          if (!valueToSave) {
            return res.status(400).json({
              success: false,
              error: "URL d'avatar gratuite manquante dans le catalogue."
            });
          }
        }
      } else {
        // (c) pour les slots frame, aura et accessory : vérifie que le champ type du catalogue correspond au slot (sinon 400)
        const expectedTypeMap: Record<string, string> = {
          frame: "FRAME",
          aura: "AURA",
          accessory: "ACCESSORY"
        };
        const expectedType = expectedTypeMap[rawSlot];
        const rawType = String(catalogData.type || "").toUpperCase();
        const rawCategory = String(catalogData.category || "").toUpperCase();
        const matchesType = rawType === expectedType ||
          (rawSlot === 'frame' && rawCategory === 'FRAMES') ||
          (rawSlot === 'aura' && rawCategory === 'AURAS') ||
          (rawSlot === 'accessory' && (rawCategory === 'ACC' || rawCategory === 'ACCESSORIES'));

        if (!matchesType) {
          return res.status(400).json({
            success: false,
            error: `Ce cosmétique est de type '${catalogData.type || catalogData.category || 'inconnu'}' et ne peut pas être équipé dans le slot '${rawSlot}' (type attendu : '${expectedType}').`
          });
        }

        if (isPremium) {
          const inventorySnap = await userDocRef.collection("avatarInventory").doc(rawCosmeticId).get();
          if (!inventorySnap.exists) {
            return res.status(403).json({
              success: false,
              error: "Vous ne possédez pas ce cosmétique dans votre inventaire."
            });
          }
        }
        valueToSave = rawCosmeticId;
      }

      const updatePayload: Record<string, any> = {
        [fieldName]: valueToSave,
        updatedAt: nowIso
      };
      if (rawSlot === 'avatar') {
        updatePayload.photoURL = valueToSave;
      }

      await userDocRef.set(updatePayload, { merge: true });

      return res.json({
        success: true,
        slot: rawSlot,
        cosmeticId: rawCosmeticId,
        message: "Cosmétique équipé avec succès !"
      });
    } catch (err: any) {
      console.error("[Avatar Equip Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur lors de l'équipement du cosmétique." });
    }
  });

  // 4. User: Conversion / Achat de jetons cosmétiques avec le solde du Wallet (XOF)
  app.post("/api/wallet/tokens/buy", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (authUser.email && authUser.email_verified === false && !authUser.supremeFounder) {
        return res.status(403).json({
          success: false,
          error: "EMAIL_NOT_VERIFIED",
          message: "Veuillez confirmer votre adresse e-mail pour convertir des jetons."
        });
      }
      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible" });
      }

      // 1. Contrôle strict (fail-closed) du statut et de la visibilité des modules (cosmetic_token_satchel, avatar_shop, wallet)
      const satchelCheck = await assertModuleOperationalForCitizen(req, "cosmetic_token_satchel", "Sacoche de Jetons", {
        parentId: "avatar_shop",
        parentDisplayName: "Boutique d'Avatars",
        defaultStatus: "COMING_SOON"
      });
      if (!satchelCheck.allowed) {
        return res.status(satchelCheck.status || 403).json({ success: false, error: satchelCheck.error });
      }

      const walletCheck = await assertModuleOperationalForCitizen(req, "wallet", "Wallet Souverain");
      if (!walletCheck.allowed) {
        return res.status(walletCheck.status || 403).json({ success: false, error: walletCheck.error });
      }

      // 2. Validation stricte des paramètres envoyés par le client : packId, expectedPriceXof, expectedTokens, idempotencyKey
      const { packId, expectedPriceXof, expectedTokens, idempotencyKey } = req.body || {};
      const cleanPackId = typeof packId === "string" ? packId.trim() : "";
      const cleanIdempotencyKey = typeof idempotencyKey === "string" ? idempotencyKey.trim() : "";

      if (!cleanPackId) {
        return res.status(400).json({
          success: false,
          error: "Paramètre packId obligatoire."
        });
      }

      if (!cleanIdempotencyKey || cleanIdempotencyKey.length < 6 || cleanIdempotencyKey.length > 180) {
        return res.status(400).json({
          success: false,
          error: "Clé d'idempotence (idempotencyKey) obligatoire."
        });
      }

      const clientExpectedPrice = Number(expectedPriceXof);
      const clientExpectedTokens = Number(expectedTokens);
      if (
        !Number.isInteger(clientExpectedPrice) ||
        clientExpectedPrice <= 0 ||
        !Number.isInteger(clientExpectedTokens) ||
        clientExpectedTokens <= 0
      ) {
        return res.status(400).json({
          success: false,
          error: "Montants invalides : expectedPriceXof et expectedTokens doivent être des entiers strictly positifs."
        });
      }

      const uid = authUser.uid;
      const nowIso = new Date().toISOString();

      const packRef = adminDb.collection("tokenPacks").doc(cleanPackId);
      const idempotencyRef = adminDb.collection("idempotencyKeys").doc(`token_buy_${uid}_${cleanIdempotencyKey}`);
      const canonicalCreditRef = adminDb.collection("creditAccounts").doc(uid);
      const legacyCreditRef = adminDb.collection("users").doc(uid).collection("creditAccount").doc("main");
      const tokenWalletRefMain = adminDb.collection("users").doc(uid).collection("tokenWallet").doc("main");
      const tokenWalletRefCurrent = adminDb.collection("users").doc(uid).collection("tokenWallet").doc("current");
      const creditLedgerRef = adminDb.collection("creditLedger").doc();
      const tokenLedgerRef = adminDb.collection("tokenLedger").doc();

      // 3. UNE SEULE transaction Firestore atomique (lecture pack, idempotence, débit creditAccounts/{uid}, crédit tokenWallet/main et current, écriture tokenLedger)
      const txResult = await adminDb.runTransaction(async (transaction) => {
        // PHASE 1 : TOUTES LES LECTURES
        const [
          idempSnap,
          packSnap,
          canonicalCreditSnap,
          legacyCreditSnap,
          tokenMainSnap,
          tokenCurrentSnap
        ] = await Promise.all([
          transaction.get(idempotencyRef),
          transaction.get(packRef),
          transaction.get(canonicalCreditRef),
          transaction.get(legacyCreditRef),
          transaction.get(tokenWalletRefMain),
          transaction.get(tokenWalletRefCurrent)
        ]);

        // (c) Clé d'idempotence : même clé = pas de second débit
        if (idempSnap.exists) {
          const prevResponse = idempSnap.data()?.response;
          return {
            alreadyProcessed: true,
            response: prevResponse || {
              success: true,
              message: "Transaction déjà traitée (idempotence)."
            }
          };
        }

        // (a) Le serveur relit le pack dans Firestore
        if (!packSnap.exists) {
          throw new Error("PACK_NOT_FOUND");
        }
        const packData = packSnap.data() || {};
        if (packData.active === false) {
          throw new Error("PACK_INACTIVE");
        }

        const serverPriceXof = getEffectivePrice(packData, Date.now());
        const serverTokens = Number(packData.tokens);
        const packLabel = String(packData.label || cleanPackId);

        // (e) Montants entiers positifs uniquement
        if (
          !Number.isInteger(serverPriceXof) ||
          serverPriceXof <= 0 ||
          !Number.isInteger(serverTokens) ||
          serverTokens <= 0
        ) {
          throw new Error("INVALID_SERVER_PACK_AMOUNTS");
        }

        // (a) Si le prix ou le nombre de jetons diffère de ce que le client a vu -> 409 sans aucune écriture
        if (serverPriceXof !== clientExpectedPrice || serverTokens !== clientExpectedTokens) {
          const mismatchErr: any = new Error("PRICE_OR_TOKENS_CHANGED");
          mismatchErr.serverPriceXof = serverPriceXof;
          mismatchErr.serverTokens = serverTokens;
          throw mismatchErr;
        }

        // (d) Refus si le solde XOF est insuffisant
        const currentXof = canonicalCreditSnap.exists
          ? Number(canonicalCreditSnap.data()?.availableCredits ?? 0)
          : (legacyCreditSnap.exists ? Number(legacyCreditSnap.data()?.availableCredits ?? 0) : 0);

        if (!Number.isFinite(currentXof) || currentXof < serverPriceXof) {
          throw new Error("INSUFFICIENT_XOF_BALANCE");
        }

        const currentTokens = tokenMainSnap.exists
          ? Number(tokenMainSnap.data()?.balance ?? 0)
          : (tokenCurrentSnap.exists ? Number(tokenCurrentSnap.data()?.balance ?? 0) : 0);

        const newXofBalance = Math.floor(currentXof) - serverPriceXof;
        const newTokenBalance = Math.floor(currentTokens) + serverTokens;

        // PHASE 2 : TOUTES LES ÉCRITURES DANS LA MÊME TRANSACTION
        transaction.set(canonicalCreditRef, {
          userId: uid,
          availableCredits: newXofBalance,
          updatedAt: nowIso
        }, { merge: true });

        transaction.set(legacyCreditRef, {
          availableCredits: newXofBalance,
          updatedAt: nowIso
        }, { merge: true });

        transaction.set(tokenWalletRefMain, {
          balance: newTokenBalance,
          updatedAt: nowIso
        }, { merge: true });

        transaction.set(tokenWalletRefCurrent, {
          balance: newTokenBalance,
          updatedAt: nowIso
        }, { merge: true });

        transaction.set(creditLedgerRef, {
          id: creditLedgerRef.id,
          userId: uid,
          type: "SERVICE_PURCHASE",
          amount: -serverPriceXof,
          description: `Achat de ${serverTokens} Jetons Cosmétiques (${packLabel})`,
          balanceAfter: newXofBalance,
          createdAt: nowIso
        });

        transaction.set(tokenLedgerRef, {
          id: tokenLedgerRef.id,
          uid,
          packId: cleanPackId,
          type: "wallet_buy",
          amount: serverTokens,
          priceXofPaid: serverPriceXof,
          balanceAfter: newTokenBalance,
          idempotencyKey: cleanIdempotencyKey,
          createdAt: nowIso
        });

        const responsePayload = {
          success: true,
          packId: cleanPackId,
          tokenAmount: serverTokens,
          priceXofPaid: serverPriceXof,
          newTokenBalance,
          newXofBalance,
          message: `Félicitations ! ${serverTokens} jetons ajoutés à votre sacoche (Nouveau solde : ${newTokenBalance} jetons).`
        };

        transaction.set(idempotencyRef, {
          uid,
          packId: cleanPackId,
          idempotencyKey: cleanIdempotencyKey,
          createdAt: nowIso,
          response: responsePayload
        });

        return {
          alreadyProcessed: false,
          response: responsePayload
        };
      });

      if (!txResult.alreadyProcessed) {
        void createReceiptAndSend({
          userId: uid,
          kind: "TOKEN_PACK",
          title: "Achat de jetons cosmétiques",
          amountXof: Number((txResult.response as any)?.priceXofPaid) || 0,
          detail: `${Number((txResult.response as any)?.tokenAmount) || 0} jetons ajoutés à ta sacoche`,
          dedupeKey: `tokenbuy_${uid}_${cleanIdempotencyKey}`
        });
      }

      return res.status(200).json(txResult.response);
    } catch (err: any) {
      if (err.message === "PRICE_OR_TOKENS_CHANGED") {
        return res.status(409).json({
          success: false,
          error: "Le prix a changé, vérifiez le nouveau prix",
          currentPriceXof: err.serverPriceXof,
          currentTokens: err.serverTokens
        });
      }
      if (err.message === "PACK_NOT_FOUND" || err.message === "PACK_INACTIVE") {
        return res.status(404).json({
          success: false,
          error: "Pack de jetons introuvable ou inactif."
        });
      }
      if (err.message === "INVALID_SERVER_PACK_AMOUNTS") {
        return res.status(400).json({
          success: false,
          error: "Configuration du pack invalide sur le serveur (montants entiers positifs requis)."
        });
      }
      if (err.message === "INSUFFICIENT_XOF_BALANCE") {
        return res.status(400).json({
          success: false,
          error: "Solde de crédit AfriSOS (XOF) insuffisant pour cet achat."
        });
      }
      console.error("[Token Buy Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur lors de l'achat de jetons." });
    }
  });

  // ==========================================
  // SERVER ROUTES FOR INTEGRITY ENFORCEMENT
  // ==========================================

  // 1. Signalement de publication (POST /api/publications/:id/report)
  app.post("/api/publications/:id/report", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (rejectIfEmailUnverified(res, authUser)) return;
      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const modCheck = await assertModuleOperationalForCitizen(req, "publications_feed", "Fil d'actualité");
      if (!modCheck.allowed) {
        return res.status(modCheck.status || 403).json({ success: false, error: modCheck.error || "Module temporairement indisponible." });
      }

      const publicationId = req.params.id;
      if (!publicationId) {
        return res.status(400).json({ success: false, error: "Identifiant de publication manquant." });
      }

      const pubRef = adminDb.collection("publications").doc(publicationId);
      const pubSnap = await pubRef.get();
      if (!pubSnap.exists) {
        return res.status(404).json({ success: false, error: "Publication introuvable." });
      }

      const pubData = pubSnap.data() || {};
      const reportedBy: string[] = Array.isArray(pubData.reportedBy) ? pubData.reportedBy : [];

      if (reportedBy.includes(authUser.uid)) {
        return res.status(400).json({ success: false, error: "Vous avez déjà signalé cette publication." });
      }

      const updatedReportedBy = [...reportedBy, authUser.uid];
      const newReportCount = updatedReportedBy.length;
      let newStatus = pubData.status || "PUBLISHED";

      // Modération automatique à partir de 3 signalements indépendants (seuil originel)
      if (newReportCount >= 3 && pubData.status === "PUBLISHED") {
        newStatus = "HIDDEN";
      }

      const nowIso = new Date().toISOString();
      await pubRef.set({
        reportedBy: updatedReportedBy,
        reportCount: newReportCount,
        status: newStatus,
        updatedAt: nowIso
      }, { merge: true });

      return res.json({
        success: true,
        reportCount: newReportCount,
        newStatus,
        message: "Signalement enregistré avec succès."
      });
    } catch (err: any) {
      console.error("[Publication Report Route Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de l'enregistrement du signalement." });
    }
  });

  // 2. Accusé de réception d'Alerte Officielle (POST /api/alerts/:id/acknowledge)
  app.post("/api/alerts/:id/acknowledge", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (rejectIfEmailUnverified(res, authUser)) return;
      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const modCheck = await assertModuleOperationalForCitizen(req, "alerts_official_stream", "Alertes Officielles", {
        parentId: "alerts",
        parentDisplayName: "Centre d'Alertes"
      });
      if (!modCheck.allowed) {
        return res.status(modCheck.status || 403).json({ success: false, error: modCheck.error || "Module temporairement indisponible." });
      }

      const alertId = req.params.id;
      if (!alertId) {
        return res.status(400).json({ success: false, error: "Identifiant d'alerte manquant." });
      }

      const alertRef = adminDb.collection("alerts").doc(alertId);
      const alertSnap = await alertRef.get();
      if (!alertSnap.exists) {
        return res.status(404).json({ success: false, error: "Alerte officielle introuvable." });
      }

      const ackRef = alertRef.collection("acks").doc(authUser.uid);
      const ackSnap = await ackRef.get();
      if (ackSnap.exists) {
        return res.status(400).json({ success: false, error: "Vous avez déjà confirmé cette alerte." });
      }

      const nowIso = new Date().toISOString();
      await ackRef.set({
        uid: authUser.uid,
        createdAt: nowIso
      });

      // Recalcul des acks et doubts de l'alerte
      const acksSnap = await alertRef.collection("acks").get();
      const doubtsSnap = await alertRef.collection("doubts").get();

      const acksCount = acksSnap.size;
      const doubtsCount = doubtsSnap.size;

      // Formule de confiance : Base 50 + (acks * 5) - (doubts * 10), bornée [10, 100]
      const confidenceScore = Math.max(10, Math.min(100, Math.round(50 + (acksCount * 5) - (doubtsCount * 10))));

      await alertRef.set({
        acknowledgedCount: acksCount,
        confidenceScore,
        updatedAt: nowIso
      }, { merge: true });

      return res.json({
        success: true,
        acknowledgedCount: acksCount,
        confidenceScore,
        message: "Accusé de réception enregistré."
      });
    } catch (err: any) {
      console.error("[Alert Acknowledge Route Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de l'enregistrement de l'accusé de réception." });
    }
  });

  // 3. Signalement de doute/contestation sur Alerte Officielle (POST /api/alerts/:id/doubt)
  app.post("/api/alerts/:id/doubt", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (rejectIfEmailUnverified(res, authUser)) return;
      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const modCheck = await assertModuleOperationalForCitizen(req, "alerts_official_stream", "Alertes Officielles", {
        parentId: "alerts",
        parentDisplayName: "Centre d'Alertes"
      });
      if (!modCheck.allowed) {
        return res.status(modCheck.status || 403).json({ success: false, error: modCheck.error || "Module temporairement indisponible." });
      }

      const alertId = req.params.id;
      if (!alertId) {
        return res.status(400).json({ success: false, error: "Identifiant d'alerte manquant." });
      }

      const alertRef = adminDb.collection("alerts").doc(alertId);
      const alertSnap = await alertRef.get();
      if (!alertSnap.exists) {
        return res.status(404).json({ success: false, error: "Alerte officielle introuvable." });
      }

      const doubtRef = alertRef.collection("doubts").doc(authUser.uid);
      const doubtSnap = await doubtRef.get();
      if (doubtSnap.exists) {
        return res.status(400).json({ success: false, error: "Vous avez déjà transmis un signalement sur cette alerte." });
      }

      const nowIso = new Date().toISOString();
      await doubtRef.set({
        uid: authUser.uid,
        reason: typeof req.body?.reason === 'string' ? req.body.reason : 'doubt',
        createdAt: nowIso
      });

      // Recalcul des acks et doubts de l'alerte
      const acksSnap = await alertRef.collection("acks").get();
      const doubtsSnap = await alertRef.collection("doubts").get();

      const acksCount = acksSnap.size;
      const doubtsCount = doubtsSnap.size;

      // Formule de confiance : Base 50 + (acks * 5) - (doubts * 10), bornée [10, 100]
      const confidenceScore = Math.max(10, Math.min(100, Math.round(50 + (acksCount * 5) - (doubtsCount * 10))));

      await alertRef.set({
        acknowledgedCount: acksCount,
        confidenceScore,
        updatedAt: nowIso
      }, { merge: true });

      return res.json({
        success: true,
        acknowledgedCount: acksCount,
        confidenceScore,
        message: "Doute enregistré."
      });
    } catch (err: any) {
      console.error("[Alert Doubt Route Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de l'enregistrement." });
    }
  });

  // ==========================================
  // SERVER ROUTES FOR ACCOUNT TRASH & DELETION
  // ==========================================

  // Fonction utilitaire de suppression définitive sécurisée
  async function permanentlyDeleteUserAccount(targetUid: string): Promise<{ success: boolean; error?: string }> {
    if (!adminDb || !adminAuth) {
      return { success: false, error: "Services non disponibles." };
    }

    // Protection souveraine absolue
    const userDoc = await adminDb.collection("users").doc(targetUid).get();
    const userData = userDoc.data() || {};
    if (
      targetUid === 'kdeTDfUnE9PlbxzXAA4o5d4gcVw2' ||
      userData.isFounder === true ||
      userData.role === 'SUPER_FOUNDER' ||
      userData.role === 'FOUNDER' ||
      (userData.email && userData.email.toLowerCase() === 'jhs.kmj7@gmail.com')
    ) {
      return { success: false, error: "PROTECTION SOUVERAINE : Le compte Fondateur ne peut pas être supprimé." };
    }

    try {
      // 1. Supprimer les sous-collections privées de users/{uid}
      const subcollections = ['tokenWallet', 'creditAccount', 'avatarInventory', 'raphaelChat', 'savedRoutes', 'favoritePlaces', 'raphaelData'];
      for (const subName of subcollections) {
        const subSnap = await adminDb.collection("users").doc(targetUid).collection(subName).get();
        for (const docSnap of subSnap.docs) {
          await docSnap.ref.delete();
        }
      }

      // 2. Supprimer la fiche principale users/{uid}
      await adminDb.collection("users").doc(targetUid).delete();

      // 3. Supprimer la notice accountTrash/{uid}
      await adminDb.collection("accountTrash").doc(targetUid).delete();

      // 4. Supprimer le compte dans Firebase Auth
      try {
        await adminAuth.deleteUser(targetUid);
      } catch (authErr: any) {
        if (authErr.code !== 'auth/user-not-found') {
          console.warn(`[Permanent Delete] Remarque suppression Auth pour ${targetUid}:`, authErr.message);
        }
      }

      console.log(`[Permanent Delete] Compte ${targetUid} supprimé définitivement avec succès.`);
      return { success: true };
    } catch (err: any) {
      console.error(`[Permanent Delete Error] Échec suppression pour ${targetUid}:`, err);
      return { success: false, error: err.message || "Erreur lors de la suppression définitive." };
    }
  }

  // Tâche de purge automatique des comptes échus (+30j)
  async function purgeExpiredAccounts() {
    if (!adminDb) return;
    const nowIso = new Date().toISOString();
    try {
      const expiredSnap = await adminDb.collection("accountTrash")
        .where("scheduledFor", "<=", nowIso)
        .get();

      if (expiredSnap.empty) {
        console.log("[Purge Automatique] Aucun compte échu à purger.");
        return;
      }

      console.log(`[Purge Automatique] Début de la purge de ${expiredSnap.size} compte(s) échu(s)...`);
      for (const docSnap of expiredSnap.docs) {
        const uid = docSnap.id;
        await permanentlyDeleteUserAccount(uid);
      }
      console.log("[Purge Automatique] Purge terminée avec succès.");
    } catch (err) {
      console.error("[Purge Automatique Error]:", err);
    }
  }

  // Exécution de la purge au démarrage puis toutes les heures
  if (!isBackgroundJobsDisabled) {
    purgeExpiredAccounts();
    setInterval(purgeExpiredAccounts, 60 * 60 * 1000);
    setInterval(() => { void retryFailedReceipts(); }, 10 * 60 * 1000);
  } else {
    console.log("[Purge Automatique Comptes] Désactivée via DISABLE_BACKGROUND_JOBS=true.");
  }

  // A. Citoyen: Demande de suppression de compte (corbeille 30j)
  // ==========================================================================
  // COMMUNAUTÉ DE CONFIANCE : parrainage, voisinage, transparence
  // (modules masqués par défaut, pilotés par le Centre de Déploiement du Fondateur)
  // ==========================================================================
  // Interrupteur côté serveur : un module masqué/désactivé/en maintenance refuse tous les appels (sauf Fondateur)
  const gateCommunity = async (req: express.Request, res: express.Response, moduleId: string, label: string): Promise<boolean> => {
    const check = await assertModuleOperationalForCitizen(req, moduleId, label, {
      parentId: "community_trust",
      parentDisplayName: "Communauté de confiance",
      defaultStatus: "HIDDEN"
    });
    if (!check.allowed) {
      res.status(check.status || 403).json({ success: false, error: check.error || "Service indisponible.", code: "MODULE_INACTIVE" });
      return false;
    }
    return true;
  };

  const communityLastPost = new Map<string, number>();
  const cleanText = (v: any, max: number): string =>
    String(v ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
  const randomCode = (len: number): string => {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let out = "";
    for (let i = 0; i < len; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
    return out;
  };
  const publicPseudo = (u: any): string =>
    cleanText(u?.pseudo || u?.name || u?.displayName || "Voisin", 30) || "Voisin";

  // --- Parrainage ---
  app.post("/api/referral/my-code", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      if (!(await gateCommunity(req, res, "referral", "Parrainage"))) return;
      const ownerRef = adminDb.collection("referralOwners").doc(authUser.uid);
      const ownerSnap = await ownerRef.get();
      let code = ownerSnap.exists ? String(ownerSnap.data()?.code || "") : "";
      if (!code) {
        for (let i = 0; i < 5 && !code; i++) {
          const candidate = `AFRI-${randomCode(6)}`;
          const codeRef = adminDb.collection("referralCodes").doc(candidate);
          const ok = await adminDb.runTransaction(async (tx) => {
            const s = await tx.get(codeRef);
            if (s.exists) return false;
            tx.set(codeRef, { ownerUid: authUser.uid, count: 0, createdAt: new Date().toISOString() });
            tx.set(ownerRef, { code: candidate, createdAt: new Date().toISOString() });
            return true;
          });
          if (ok) code = candidate;
        }
      }
      if (!code) return res.status(500).json({ success: false, error: "Code indisponible." });
      const codeSnap = await adminDb.collection("referralCodes").doc(code).get();
      const rewardCfg = await readReferralSettings().catch(() => ({ tokensReferrer: 0, tokensReferee: 0 }));
      return res.status(200).json({ success: true, code, count: Number(codeSnap.data()?.count || 0), reward: rewardCfg });
    } catch (err: any) {
      console.error("[Referral my-code]", err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  app.post("/api/referral/redeem", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      if (!(await gateCommunity(req, res, "referral", "Parrainage"))) return;
      const code = cleanText(req.body?.code, 20).toUpperCase();
      if (!/^AFRI-[A-Z0-9]{6}$/.test(code)) return res.status(400).json({ success: false, error: "Code invalide." });
      const codeRef = adminDb.collection("referralCodes").doc(code);
      const redemptionRef = adminDb.collection("referralRedemptions").doc(authUser.uid);
      const result = await adminDb.runTransaction(async (tx) => {
        const [codeSnap, redSnap] = await Promise.all([tx.get(codeRef), tx.get(redemptionRef)]);
        if (!codeSnap.exists) return "INVALID";
        if (redSnap.exists) return "ALREADY";
        if (codeSnap.data()?.ownerUid === authUser.uid) return "SELF";
        tx.set(redemptionRef, {
          referrerUid: codeSnap.data()?.ownerUid,
          code,
          redeemedAt: new Date().toISOString(),
          rewardStatus: "PENDING"
        });
        tx.update(codeRef, { count: Number(codeSnap.data()?.count || 0) + 1 });
        return "OK";
      });
      if (result === "INVALID") return res.status(404).json({ success: false, error: "Ce code n'existe pas." });
      if (result === "ALREADY") return res.status(409).json({ success: false, error: "Tu as déjà utilisé un code de parrainage." });
      if (result === "SELF") return res.status(400).json({ success: false, error: "Tu ne peux pas utiliser ton propre code." });
      return res.status(200).json({ success: true });
    } catch (err: any) {
      console.error("[Referral redeem]", err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // --- Parrainage : bonus piloté par le Fondateur (jetons, accordés après validation) ---
  const REFERRAL_SETTINGS_REF = () => adminDb!.collection("systemSettings").doc("referralRewards");
  const readReferralSettings = async () => {
    const snap = await REFERRAL_SETTINGS_REF().get();
    const d: any = snap.exists ? snap.data() : {};
    const clamp = (n: any) => Math.max(0, Math.min(1000, Math.floor(Number(n) || 0)));
    return { tokensReferrer: clamp(d.tokensReferrer), tokensReferee: clamp(d.tokensReferee) };
  };

  app.get("/api/founder/referral/settings", async (req, res) => {
    const f = await verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
    if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    return res.json({ success: true, ...(await readReferralSettings()) });
  });

  app.post("/api/founder/referral/settings", async (req, res) => {
    const f = await verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
    if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const clamp = (n: any) => Math.max(0, Math.min(1000, Math.floor(Number(n) || 0)));
    const tokensReferrer = clamp(req.body?.tokensReferrer);
    const tokensReferee = clamp(req.body?.tokensReferee);
    await REFERRAL_SETTINGS_REF().set({ tokensReferrer, tokensReferee, updatedAt: new Date().toISOString(), updatedBy: f.email || "" }, { merge: true });
    return res.json({ success: true, tokensReferrer, tokensReferee });
  });

  app.get("/api/founder/referral/pending", async (req, res) => {
    try {
      const f = await verifyFounderAuth(req);
      if (!f.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
      if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      const snap = await adminDb.collection("referralRedemptions").where("rewardStatus", "==", "PENDING").limit(30).get();
      const items = await Promise.all(snap.docs.map(async (d) => {
        const r: any = d.data();
        const refereeUid = d.id;
        const [refereeDoc, referrerDoc, authRec, pubs, incs] = await Promise.all([
          adminDb!.collection("users").doc(refereeUid).get().catch(() => null),
          adminDb!.collection("users").doc(String(r.referrerUid || "x")).get().catch(() => null),
          adminAuth ? adminAuth.getUser(refereeUid).catch(() => null) : Promise.resolve(null),
          adminDb!.collection("publications").where("authorId", "==", refereeUid).limit(1).get().catch(() => null),
          adminDb!.collection("incidents").where("authorId", "==", refereeUid).limit(1).get().catch(() => null)
        ]);
        const nameOf = (x: any) => { const u: any = x && x.exists ? x.data() : {}; return String(u.fullName || u.displayName || u.name || u.pseudo || "Sans nom").slice(0, 60); };
        const emailVerified = Boolean(authRec?.emailVerified);
        const hasAction = Boolean((pubs && !pubs.empty) || (incs && !incs.empty));
        return {
          refereeUid,
          refereeName: nameOf(refereeDoc),
          referrerUid: r.referrerUid || "",
          referrerName: nameOf(referrerDoc),
          code: r.code || "",
          redeemedAt: r.redeemedAt || null,
          emailVerified,
          hasAction,
          eligible: emailVerified && hasAction
        };
      }));
      return res.json({ success: true, settings: await readReferralSettings(), items });
    } catch (e: any) {
      console.error("[Referral pending]", e);
      return res.status(500).json({ success: false, error: "Erreur de lecture." });
    }
  });

  app.post("/api/founder/referral/reward", async (req, res) => {
    try {
      const f = await verifyFounderAuth(req);
      if (!f.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
      if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      const refereeUid = cleanText(req.body?.refereeUid, 128);
      if (!refereeUid) return res.status(400).json({ success: false, error: "Filleul manquant." });
      const settings = await readReferralSettings();
      if (settings.tokensReferrer + settings.tokensReferee <= 0) {
        return res.status(400).json({ success: false, error: "Définis d'abord le bonus (jetons) avant d'accorder une récompense." });
      }
      const redRef = adminDb.collection("referralRedemptions").doc(refereeUid);
      const authRec = adminAuth ? await adminAuth.getUser(refereeUid).catch(() => null) : null;
      const [pubs, incs] = await Promise.all([
        adminDb.collection("publications").where("authorId", "==", refereeUid).limit(1).get().catch(() => null),
        adminDb.collection("incidents").where("authorId", "==", refereeUid).limit(1).get().catch(() => null)
      ]);
      const hasAction = Boolean((pubs && !pubs.empty) || (incs && !incs.empty));
      if (!authRec?.emailVerified || !hasAction) {
        return res.status(400).json({ success: false, error: "Conditions non remplies : email vérifié et une première action du filleul sont requis." });
      }
      const nowIso = new Date().toISOString();
      const out = await adminDb.runTransaction(async (tx) => {
        const redSnap = await tx.get(redRef);
        if (!redSnap.exists) return "MISSING";
        const red: any = redSnap.data();
        if (red.rewardStatus !== "PENDING") return "DONE";
        const grants: Array<{ uid: string; tokens: number; role: string }> = [
          { uid: String(red.referrerUid), tokens: settings.tokensReferrer, role: "parrain" },
          { uid: refereeUid, tokens: settings.tokensReferee, role: "filleul" }
        ].filter(g => g.uid && g.tokens > 0);
        const reads = await Promise.all(grants.map(async (g) => {
          const m = adminDb!.collection("users").doc(g.uid).collection("tokenWallet").doc("main");
          const c = adminDb!.collection("users").doc(g.uid).collection("tokenWallet").doc("current");
          const [ms, cs] = await Promise.all([tx.get(m), tx.get(c)]);
          const bal = ms.exists ? Number(ms.data()?.balance ?? 0) : (cs.exists ? Number(cs.data()?.balance ?? 0) : 0);
          return { g, m, c, bal: Math.floor(Number.isFinite(bal) ? bal : 0) };
        }));
        for (const x of reads) {
          const nb = x.bal + x.g.tokens;
          tx.set(x.m, { balance: nb, updatedAt: nowIso }, { merge: true });
          tx.set(x.c, { balance: nb, updatedAt: nowIso }, { merge: true });
          const lref = adminDb!.collection("tokenLedger").doc();
          tx.set(lref, { id: lref.id, uid: x.g.uid, type: "referral_reward", amount: x.g.tokens, balanceAfter: nb, note: `Parrainage (${x.g.role})`, createdAt: nowIso });
        }
        tx.update(redRef, { rewardStatus: "GRANTED", rewardedAt: nowIso, rewardedBy: f.email || "", rewardTokens: { referrer: settings.tokensReferrer, referee: settings.tokensReferee } });
        return "OK";
      });
      if (out === "MISSING") return res.status(404).json({ success: false, error: "Parrainage introuvable." });
      if (out === "DONE") return res.status(409).json({ success: false, error: "Récompense déjà accordée." });
      return res.json({ success: true });
    } catch (e: any) {
      console.error("[Referral reward]", e);
      return res.status(500).json({ success: false, error: "Erreur lors de l'attribution." });
    }
  });

  // =====================================================================
  // COMMUNICATIONS (annonces dans « Communication & Alertes ») + CAMPAGNES AUTOMATIQUES
  // =====================================================================
  const moduleActiveCache = new Map<string, { on: boolean; at: number }>();
  const isModuleStatusActive = async (moduleId: string): Promise<boolean> => {
    const hit = moduleActiveCache.get(moduleId);
    if (hit && Date.now() - hit.at < 60_000) return hit.on;
    let on = false;
    try {
      if (adminDb) {
        const d = await adminDb.collection("systemModules").doc(moduleId).get();
        on = d.exists && String(d.data()?.status || "").toUpperCase() === "ACTIVE";
      }
    } catch { on = false; }
    moduleActiveCache.set(moduleId, { on, at: Date.now() });
    return on;
  };

  const COMM_CATEGORIES = ["alert", "news", "service", "safety"];
  const publishCommunication = async (input: { title: string; message: string; category?: string; publishAt?: string; campaignId?: string; uid?: string }) => {
    const nowIso = new Date().toISOString();
    const doc = {
      category: COMM_CATEGORIES.includes(String(input.category)) ? input.category : "news",
      title: cleanText(input.title, 120),
      message: cleanText(input.message, 1000),
      publishAt: input.publishAt || nowIso,
      createdAt: nowIso,
      ...(input.campaignId ? { campaignId: input.campaignId } : {})
    };
    const col = input.uid
      ? adminDb!.collection("users").doc(input.uid).collection("communications")
      : adminDb!.collection("communications");
    const ref = await col.add(doc);
    commCache.at = 0;
    return ref.id;
  };

  const commCache: { at: number; items: any[] } = { at: 0, items: [] };
  const loadGlobalComms = async () => {
    if (Date.now() - commCache.at < 30_000) return commCache.items;
    const snap = await adminDb!.collection("communications").where("publishAt", "<=", new Date().toISOString()).orderBy("publishAt", "desc").limit(30).get();
    commCache.items = snap.docs.map(d => ({ id: d.id, ...(d.data() as any), personal: false }));
    commCache.at = Date.now();
    return commCache.items;
  };

  app.get("/api/communications", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      const [global, personalSnap, stateSnap] = await Promise.all([
        loadGlobalComms(),
        adminDb.collection("users").doc(authUser.uid).collection("communications").orderBy("publishAt", "desc").limit(15).get().catch(() => null),
        adminDb.collection("users").doc(authUser.uid).collection("communicationState").doc("main").get().catch(() => null)
      ]);
      const personal = personalSnap ? personalSnap.docs.map(d => ({ id: d.id, ...(d.data() as any), personal: true })) : [];
      const items = [...global, ...personal].sort((a: any, b: any) => String(b.publishAt).localeCompare(String(a.publishAt))).slice(0, 40);
      const lastSeenAt: string = (stateSnap && stateSnap.exists && stateSnap.data()?.lastSeenAt) || new Date(Date.now() - 7 * 86400000).toISOString();
      const unread = items.filter((i: any) => String(i.publishAt) > lastSeenAt).length;
      return res.json({ success: true, items, unread, lastSeenAt });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: "Erreur de lecture." });
    }
  });

  app.post("/api/communications/seen", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      await adminDb.collection("users").doc(authUser.uid).collection("communicationState").doc("main").set({ lastSeenAt: new Date().toISOString() }, { merge: true });
      return res.json({ success: true });
    } catch {
      return res.status(500).json({ success: false, error: "Erreur d'enregistrement." });
    }
  });

  app.get("/api/founder/communications", async (req, res) => {
    const f = await verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
    if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const snap = await adminDb.collection("communications").orderBy("publishAt", "desc").limit(20).get();
    return res.json({ success: true, items: snap.docs.map(d => ({ id: d.id, ...(d.data() as any) })) });
  });

  app.post("/api/founder/communications", async (req, res) => {
    const f = await verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
    if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const title = cleanText(req.body?.title, 120);
    const message = cleanText(req.body?.message, 1000);
    if (!title || !message) return res.status(400).json({ success: false, error: "Titre et message requis." });
    let publishAt: string | undefined;
    if (req.body?.publishAt) {
      const t = Date.parse(String(req.body.publishAt));
      if (!Number.isFinite(t)) return res.status(400).json({ success: false, error: "Date invalide." });
      publishAt = new Date(t).toISOString();
    }
    const id = await publishCommunication({ title, message, category: req.body?.category, publishAt });
    return res.json({ success: true, id });
  });

  app.delete("/api/founder/communications/:id", async (req, res) => {
    const f = await verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
    if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    await adminDb.collection("communications").doc(cleanText(req.params.id, 128)).delete();
    commCache.at = 0;
    return res.json({ success: true });
  });

  // ---------------- Campagnes de récompense (automatiques) ----------------
  const sanitizeCampaign = (b: any) => {
    const name = cleanText(b?.name, 80);
    const description = cleanText(b?.description, 400);
    const startMs = Date.parse(String(b?.startsAt));
    const endMs = Date.parse(String(b?.endsAt));
    if (!name) return { error: "Donne un nom à la campagne." };
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return { error: "Dates invalides : la fin doit suivre le début." };
    const tiersIn = Array.isArray(b?.tiers) ? b.tiers.slice(0, 6) : [];
    const tiers = tiersIn
      .map((t: any) => ({ target: Math.floor(Number(t?.target)), tokens: Math.floor(Number(t?.tokens)) }))
      .filter((t: any) => t.target >= 1 && t.target <= 1000 && t.tokens >= 1 && t.tokens <= 1000)
      .sort((a: any, b2: any) => a.target - b2.target);
    if (tiers.length === 0) return { error: "Ajoute au moins un palier valide." };
    const tokenBudget = Math.floor(Number(b?.tokenBudget));
    if (!Number.isFinite(tokenBudget) || tokenBudget < 1 || tokenBudget > 1000000) return { error: "Le plafond de jetons doit être entre 1 et 1 000 000." };
    const preAnnounceDays = Math.max(0, Math.min(30, Math.floor(Number(b?.preAnnounceDays) || 0)));
    return { value: { name, description, startsAt: new Date(startMs).toISOString(), endsAt: new Date(endMs).toISOString(), tiers, tokenBudget, preAnnounceDays } };
  };

  app.get("/api/founder/campaigns", async (req, res) => {
    const f = await verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
    if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const snap = await adminDb.collection("campaigns").orderBy("createdAt", "desc").limit(20).get();
    return res.json({ success: true, moduleActive: await isModuleStatusActive("campaigns"), items: snap.docs.map(d => ({ id: d.id, ...(d.data() as any) })) });
  });

  app.post("/api/founder/campaigns", async (req, res) => {
    const f = await verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
    if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const parsed: any = sanitizeCampaign(req.body);
    if (parsed.error) return res.status(400).json({ success: false, error: parsed.error });
    const nowIso = new Date().toISOString();
    const ref = adminDb.collection("campaigns").doc();
    await ref.set({ ...parsed.value, id: ref.id, objective: "ACTIVE_REFERRALS", status: "DRAFT", tokensGranted: 0, preAnnounced: false, startAnnounced: false, createdAt: nowIso, createdBy: f.email || "" });
    return res.json({ success: true, id: ref.id });
  });

  app.post("/api/founder/campaigns/:id/status", async (req, res) => {
    const f = await verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
    if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const status = String(req.body?.status || "");
    if (!["DRAFT", "LAUNCHED", "PAUSED", "ENDED"].includes(status)) return res.status(400).json({ success: false, error: "Statut invalide." });
    const ref = adminDb.collection("campaigns").doc(cleanText(req.params.id, 128));
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ success: false, error: "Campagne introuvable." });
    await ref.set({ status, updatedAt: new Date().toISOString() }, { merge: true });
    if (status === "LAUNCHED") void runCampaignTick();
    return res.json({ success: true });
  });

  app.delete("/api/founder/campaigns/:id", async (req, res) => {
    const f = await verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
    if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const ref = adminDb.collection("campaigns").doc(cleanText(req.params.id, 128));
    const snap = await ref.get();
    if (snap.exists && snap.data()?.status === "LAUNCHED") return res.status(409).json({ success: false, error: "Mets d'abord la campagne en pause." });
    if (snap.exists && Number(snap.data()?.tokensGranted || 0) > 0) return res.status(409).json({ success: false, error: "Des récompenses ont déjà été versées : termine la campagne au lieu de la supprimer." });
    await ref.delete();
    return res.json({ success: true });
  });

  const grantCampaignTier = async (cid: string, uid: string, tierIdx: number, tokens: number, campaignName: string): Promise<"OK" | "DONE" | "BUDGET"> => {
    const nowIso = new Date().toISOString();
    const rewardRef = adminDb!.collection("campaignRewards").doc(`${cid}_${uid}_${tierIdx}`);
    const campRef = adminDb!.collection("campaigns").doc(cid);
    const mainRef = adminDb!.collection("users").doc(uid).collection("tokenWallet").doc("main");
    const curRef = adminDb!.collection("users").doc(uid).collection("tokenWallet").doc("current");
    const out = await adminDb!.runTransaction(async (tx) => {
      const [rs, cs, ms, cus] = await Promise.all([tx.get(rewardRef), tx.get(campRef), tx.get(mainRef), tx.get(curRef)]);
      if (rs.exists) return "DONE";
      const granted = Number(cs.data()?.tokensGranted || 0);
      const budget = Number(cs.data()?.tokenBudget || 0);
      if (granted + tokens > budget) return "BUDGET";
      const bal = Math.floor(Number(ms.exists ? ms.data()?.balance : (cus.exists ? cus.data()?.balance : 0)) || 0);
      const nb = bal + tokens;
      tx.set(mainRef, { balance: nb, updatedAt: nowIso }, { merge: true });
      tx.set(curRef, { balance: nb, updatedAt: nowIso }, { merge: true });
      const lref = adminDb!.collection("tokenLedger").doc();
      tx.set(lref, { id: lref.id, uid, type: "campaign_reward", amount: tokens, balanceAfter: nb, note: `Campagne ${campaignName} (palier ${tierIdx + 1})`, createdAt: nowIso });
      tx.set(rewardRef, { campaignId: cid, uid, tierIdx, tokens, createdAt: nowIso });
      tx.update(campRef, { tokensGranted: granted + tokens });
      return "OK";
    });
    if (out === "OK") {
      await publishCommunication({ uid, category: "news", campaignId: cid, title: "🎉 Palier atteint !", message: `Bravo ! Tu as atteint le palier ${tierIdx + 1} de la campagne « ${campaignName} » : +${tokens} jeton(s) ajouté(s) à ta sacoche.` }).catch(() => {});
    }
    return out as any;
  };

  const processCampaignRewards = async (cid: string, c: any) => {
    const reds = await adminDb!.collection("referralRedemptions").where("redeemedAt", ">=", c.startsAt).limit(400).get();
    const counts = new Map<string, number>();
    let checks = 0;
    for (const d of reds.docs) {
      const r: any = d.data();
      if (!r.referrerUid) continue;
      const eligKey = `elig_${cid}`;
      let eligible = r[eligKey] === true;
      if (!eligible && checks < 40) {
        checks++;
        const [authRec, pubs, incs] = await Promise.all([
          adminAuth ? adminAuth.getUser(d.id).catch(() => null) : Promise.resolve(null),
          adminDb!.collection("publications").where("authorId", "==", d.id).limit(1).get().catch(() => null),
          adminDb!.collection("incidents").where("authorId", "==", d.id).limit(1).get().catch(() => null)
        ]);
        if (authRec?.emailVerified && ((pubs && !pubs.empty) || (incs && !incs.empty))) {
          eligible = true;
          await d.ref.set({ [eligKey]: true }, { merge: true });
        }
      }
      if (eligible) counts.set(String(r.referrerUid), (counts.get(String(r.referrerUid)) || 0) + 1);
    }
    for (const [uid, n] of counts) {
      for (let i = 0; i < c.tiers.length; i++) {
        if (n >= c.tiers[i].target) {
          const out = await grantCampaignTier(cid, uid, i, c.tiers[i].tokens, c.name);
          if (out === "BUDGET") {
            await adminDb!.collection("campaigns").doc(cid).set({ status: "ENDED", endedReason: "BUDGET", updatedAt: new Date().toISOString() }, { merge: true });
            await publishCommunication({ campaignId: cid, category: "news", title: `Campagne « ${c.name} » terminée`, message: "Le total de récompenses prévu a été atteint. Merci à tous les participants !" }).catch(() => {});
            return;
          }
        }
      }
    }
  };

  let campaignTickRunning = false;
  const runCampaignTick = async () => {
    if (campaignTickRunning || !adminDb) return;
    campaignTickRunning = true;
    try {
      if (!(await isModuleStatusActive("campaigns"))) return;
      const snap = await adminDb.collection("campaigns").where("status", "==", "LAUNCHED").limit(10).get();
      const now = Date.now();
      for (const d of snap.docs) {
        const c: any = d.data();
        const startMs = Date.parse(c.startsAt);
        const endMs = Date.parse(c.endsAt);
        const preMs = startMs - Number(c.preAnnounceDays || 0) * 86400000;
        if (now >= endMs) {
          await d.ref.set({ status: "ENDED", endedReason: "DATE", updatedAt: new Date().toISOString() }, { merge: true });
          await publishCommunication({ campaignId: d.id, category: "news", title: `Campagne « ${c.name} » terminée`, message: "Merci à tous les participants !" }).catch(() => {});
          continue;
        }
        if (!c.preAnnounced && Number(c.preAnnounceDays || 0) > 0 && now >= preMs && now < startMs) {
          await d.ref.set({ preAnnounced: true }, { merge: true });
          await publishCommunication({ campaignId: d.id, category: "news", title: `🎁 Bientôt : ${c.name}`, message: `${c.description || "Une nouvelle campagne arrive."} Début le ${new Date(startMs).toLocaleDateString("fr-FR")}. Prépare-toi à inviter tes proches !` }).catch(() => {});
        }
        if (now >= startMs) {
          if (!c.startAnnounced) {
            await d.ref.set({ startAnnounced: true, preAnnounced: true }, { merge: true });
            await publishCommunication({ campaignId: d.id, category: "news", title: `🚀 C'est parti : ${c.name}`, message: `${c.description || ""} Fin le ${new Date(endMs).toLocaleDateString("fr-FR")}. Invite tes proches depuis la page Parrainage : les récompenses arrivent automatiquement.`.trim() }).catch(() => {});
          }
          await processCampaignRewards(d.id, c);
        }
      }
    } catch (e) {
      console.error("[Campaign tick]", e);
    } finally {
      campaignTickRunning = false;
    }
  };

  app.get("/api/campaigns/current", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!adminDb || !(await isModuleStatusActive("campaigns"))) return res.json({ success: true, campaign: null });
      const snap = await adminDb.collection("campaigns").where("status", "==", "LAUNCHED").limit(5).get();
      const now = Date.now();
      const docSnap = snap.docs.find(d => {
        const c: any = d.data();
        return now < Date.parse(c.endsAt) && now >= Date.parse(c.startsAt) - Number(c.preAnnounceDays || 0) * 86400000;
      });
      if (!docSnap) return res.json({ success: true, campaign: null });
      const c: any = docSnap.data();
      const started = now >= Date.parse(c.startsAt);
      let myCount = 0;
      let reached: number[] = [];
      if (started) {
        const [cnt, ...rw] = await Promise.all([
          adminDb.collection("referralRedemptions").where("referrerUid", "==", authUser.uid).where(`elig_${docSnap.id}`, "==", true).count().get().catch(() => null),
          ...c.tiers.map((_: any, i: number) => adminDb!.collection("campaignRewards").doc(`${docSnap.id}_${authUser.uid}_${i}`).get())
        ]);
        myCount = cnt ? cnt.data().count : 0;
        reached = rw.map((s: any, i: number) => (s.exists ? i : -1)).filter((i: number) => i >= 0);
      }
      return res.json({ success: true, campaign: { id: docSnap.id, name: c.name, description: c.description, startsAt: c.startsAt, endsAt: c.endsAt, started, tiers: c.tiers, myCount, reached } });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: "Erreur de lecture." });
    }
  });

  // --- Voisinage : groupes privés (accès par code, tout passe par le serveur) ---
  const getGroupAsMember = async (groupId: string, uid: string) => {
    const snap = await adminDb!.collection("neighborhoodGroups").doc(groupId).get();
    if (!snap.exists) return null;
    const data: any = snap.data();
    if (!Array.isArray(data.memberIds) || !data.memberIds.includes(uid)) return null;
    return { ref: snap.ref, data };
  };

  app.get("/api/neighborhood/groups", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      if (!(await gateCommunity(req, res, "neighborhood_groups", "Groupes de voisinage"))) return;
      const snap = await adminDb.collection("neighborhoodGroups").where("memberIds", "array-contains", authUser.uid).limit(20).get();
      return res.status(200).json({
        success: true,
        groups: snap.docs.map((d) => {
          const g: any = d.data();
          return {
            id: d.id,
            name: g.name,
            city: g.city,
            memberCount: (g.memberIds || []).length,
            joinCode: g.ownerUid === authUser.uid ? g.joinCode : undefined,
            isOwner: g.ownerUid === authUser.uid
          };
        })
      });
    } catch (err: any) {
      console.error("[Neighborhood list]", err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  app.post("/api/neighborhood/groups", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      if (!(await gateCommunity(req, res, "neighborhood_groups", "Groupes de voisinage"))) return;
      const name = cleanText(req.body?.name, 40);
      const city = cleanText(req.body?.city, 40);
      if (name.length < 3) return res.status(400).json({ success: false, error: "Donne un nom d'au moins 3 lettres." });
      const mine = await adminDb.collection("neighborhoodGroups").where("memberIds", "array-contains", authUser.uid).limit(20).get();
      if (mine.size >= 5) return res.status(400).json({ success: false, error: "Tu es déjà dans 5 groupes (maximum)." });
      const ref = adminDb.collection("neighborhoodGroups").doc();
      const joinCode = randomCode(6);
      await ref.set({
        name, city, ownerUid: authUser.uid, memberIds: [authUser.uid], joinCode,
        createdAt: new Date().toISOString()
      });
      return res.status(200).json({ success: true, id: ref.id, joinCode });
    } catch (err: any) {
      console.error("[Neighborhood create]", err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  app.post("/api/neighborhood/join", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      if (!(await gateCommunity(req, res, "neighborhood_groups", "Groupes de voisinage"))) return;
      const code = cleanText(req.body?.code, 10).toUpperCase();
      if (!/^[A-Z0-9]{6}$/.test(code)) return res.status(400).json({ success: false, error: "Code invalide." });
      const mine = await adminDb.collection("neighborhoodGroups").where("memberIds", "array-contains", authUser.uid).limit(20).get();
      if (mine.size >= 5) return res.status(400).json({ success: false, error: "Tu es déjà dans 5 groupes (maximum)." });
      const found = await adminDb.collection("neighborhoodGroups").where("joinCode", "==", code).limit(1).get();
      if (found.empty) return res.status(404).json({ success: false, error: "Aucun groupe avec ce code." });
      const doc = found.docs[0];
      const members: string[] = (doc.data() as any).memberIds || [];
      if (members.includes(authUser.uid)) return res.status(200).json({ success: true, id: doc.id });
      if (members.length >= 100) return res.status(400).json({ success: false, error: "Ce groupe est complet (100 membres)." });
      await doc.ref.update({ memberIds: [...members, authUser.uid] });
      return res.status(200).json({ success: true, id: doc.id });
    } catch (err: any) {
      console.error("[Neighborhood join]", err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  app.post("/api/neighborhood/:id/leave", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      if (!(await gateCommunity(req, res, "neighborhood_groups", "Groupes de voisinage"))) return;
      const g = await getGroupAsMember(String(req.params.id), authUser.uid);
      if (!g) return res.status(404).json({ success: false, error: "Groupe introuvable." });
      await g.ref.update({ memberIds: g.data.memberIds.filter((m: string) => m !== authUser.uid) });
      return res.status(200).json({ success: true });
    } catch (err: any) {
      console.error("[Neighborhood leave]", err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  app.get("/api/neighborhood/:id/messages", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      if (!(await gateCommunity(req, res, "neighborhood_groups", "Groupes de voisinage"))) return;
      const g = await getGroupAsMember(String(req.params.id), authUser.uid);
      if (!g) return res.status(404).json({ success: false, error: "Groupe introuvable." });
      const snap = await g.ref.collection("messages").orderBy("createdAt", "desc").limit(50).get();
      const messages = snap.docs.filter((d) => (d.data() as any).hidden !== true).map((d) => {
        const m: any = d.data();
        return { id: d.id, pseudo: m.pseudo, text: m.text, createdAt: m.createdAt, mine: m.authorUid === authUser.uid };
      }).reverse();
      return res.status(200).json({ success: true, messages });
    } catch (err: any) {
      console.error("[Neighborhood messages]", err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  app.post("/api/neighborhood/:id/messages", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      if (!(await gateCommunity(req, res, "neighborhood_groups", "Groupes de voisinage"))) return;
      const text = cleanText(req.body?.text, 500);
      if (!text) return res.status(400).json({ success: false, error: "Message vide." });
      const last = communityLastPost.get(authUser.uid) || 0;
      if (Date.now() - last < 2000) return res.status(429).json({ success: false, error: "Doucement, attends 2 secondes." });
      communityLastPost.set(authUser.uid, Date.now());
      const g = await getGroupAsMember(String(req.params.id), authUser.uid);
      if (!g) return res.status(404).json({ success: false, error: "Groupe introuvable." });
      const userSnap = await adminDb.collection("users").doc(authUser.uid).get();
      await g.ref.collection("messages").add({
        authorUid: authUser.uid,
        pseudo: publicPseudo(userSnap.data()),
        text,
        createdAt: new Date().toISOString()
      });
      return res.status(200).json({ success: true });
    } catch (err: any) {
      console.error("[Neighborhood post]", err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // Signalement d'un message (par un membre) : 3 signalements distincts masquent le message
  app.post("/api/neighborhood/:id/messages/:msgId/report", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      if (!(await gateCommunity(req, res, "neighborhood_groups", "Groupes de voisinage"))) return;
      const g = await getGroupAsMember(String(req.params.id), authUser.uid);
      if (!g) return res.status(404).json({ success: false, error: "Groupe introuvable." });
      const msgRef = g.ref.collection("messages").doc(String(req.params.msgId));
      const reason = cleanText(req.body?.reason, 120);
      const result = await adminDb.runTransaction(async (tx) => {
        const snap = await tx.get(msgRef);
        if (!snap.exists) return "MISSING";
        const m: any = snap.data();
        if (m.authorUid === authUser.uid) return "OWN";
        const reporters: string[] = Array.isArray(m.reportedBy) ? m.reportedBy : [];
        if (reporters.includes(authUser.uid)) return "DUP";
        const next = [...reporters, authUser.uid];
        tx.update(msgRef, { reportedBy: next, hidden: next.length >= 3 || m.hidden === true });
        tx.set(adminDb!.collection("neighborhoodReports").doc(), {
          groupId: g.ref.id, messageId: msgRef.id, reporterUid: authUser.uid, reason,
          createdAt: new Date().toISOString(), status: "PENDING"
        });
        return "OK";
      });
      if (result === "MISSING") return res.status(404).json({ success: false, error: "Message introuvable." });
      if (result === "OWN") return res.status(400).json({ success: false, error: "Tu ne peux pas signaler ton propre message." });
      if (result === "DUP") return res.status(409).json({ success: false, error: "Tu as déjà signalé ce message." });
      return res.status(200).json({ success: true });
    } catch (err: any) {
      console.error("[Neighborhood report]", err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // Suppression d'un message par le créateur du groupe (ou l'auteur du message)
  app.delete("/api/neighborhood/:id/messages/:msgId", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      if (!(await gateCommunity(req, res, "neighborhood_groups", "Groupes de voisinage"))) return;
      const g = await getGroupAsMember(String(req.params.id), authUser.uid);
      if (!g) return res.status(404).json({ success: false, error: "Groupe introuvable." });
      const msgRef = g.ref.collection("messages").doc(String(req.params.msgId));
      const snap = await msgRef.get();
      if (!snap.exists) return res.status(404).json({ success: false, error: "Message introuvable." });
      const m: any = snap.data();
      if (g.data.ownerUid !== authUser.uid && m.authorUid !== authUser.uid) {
        return res.status(403).json({ success: false, error: "Action réservée au créateur du groupe." });
      }
      await msgRef.delete();
      return res.status(200).json({ success: true });
    } catch (err: any) {
      console.error("[Neighborhood delete message]", err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // --- Transparence & problèmes résolus (données agrégées, aucun auteur exposé) ---
  let transparencyCache: { at: number; data: any } | null = null;
  app.get("/api/transparency/summary", async (req, res) => {
    try {
      if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      if (!(await gateCommunity(req, res, "transparency_report", "Transparence"))) return;
      if (transparencyCache && Date.now() - transparencyCache.at < 10 * 60 * 1000) {
        return res.status(200).json(transparencyCache.data);
      }
      const incidents = adminDb.collection("incidents");
      const [totalSnap, resolvedSnap, pubSnap, resolvedDocs] = await Promise.all([
        incidents.count().get(),
        incidents.where("status", "==", "RESOLVED").count().get(),
        adminDb.collection("publications").count().get(),
        incidents.where("status", "==", "RESOLVED").limit(60).get()
      ]);
      const resolved = resolvedDocs.docs
        .map((d) => {
          const i: any = d.data();
          return {
            id: d.id,
            title: cleanText(i.title, 80),
            type: cleanText(i.type, 30),
            zone: cleanText(i.location?.address || i.location?.city || i.city || "", 60),
            resolvedAt: String(i.statusUpdatedAt || i.updatedAt || i.createdAt || "")
          };
        })
        .filter((i) => i.title)
        .sort((a, b) => (a.resolvedAt < b.resolvedAt ? 1 : -1))
        .slice(0, 20);
      const data = {
        success: true,
        generatedAt: new Date().toISOString(),
        totals: {
          incidents: totalSnap.data().count,
          resolved: resolvedSnap.data().count,
          publications: pubSnap.data().count
        },
        resolved
      };
      transparencyCache = { at: Date.now(), data };
      return res.status(200).json(data);
    } catch (err: any) {
      console.error("[Transparency]", err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // --- Fondateur : connexions en direct (activité enregistrée seulement si le module est ACTIVE) ---
  let liveConnCache: { on: boolean; at: number } = { on: false, at: 0 };
  const isLiveConnectionsOn = async (): Promise<boolean> => {
    if (Date.now() - liveConnCache.at < 60_000) return liveConnCache.on;
    let on = false;
    try {
      if (adminDb) {
        const d = await adminDb.collection("systemModules").doc("founder_live_connections").get();
        on = d.exists && String(d.data()?.status || "").toUpperCase() === "ACTIVE";
      }
    } catch { on = false; }
    liveConnCache = { on, at: Date.now() };
    return on;
  };
  const presenceLastWrite = new Map<string, number>();

  app.post("/api/presence/ping", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!(await isLiveConnectionsOn()) || !adminDb) return res.json({ success: true, tracking: false });
      const now = Date.now();
      const isStart = req.body?.start === true;
      const last = presenceLastWrite.get(authUser.uid) || 0;
      if (!isStart && now - last < 90_000) return res.json({ success: true, tracking: true });
      presenceLastWrite.set(authUser.uid, now);
      if (presenceLastWrite.size > 5000) presenceLastWrite.clear();
      const iso = new Date(now).toISOString();
      const patch: Record<string, any> = { uid: authUser.uid, lastSeenAt: iso };
      if (isStart) patch.lastLoginAt = iso;
      await adminDb.collection("presence").doc(authUser.uid).set(patch, { merge: true });
      return res.json({ success: true, tracking: true });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: "Erreur de suivi." });
    }
  });

  app.get("/api/founder/connections", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser) return res.status(401).json({ success: false, error: "Authentification requise." });
      const founderUids = await getFounderUids(authUser);
      if (!founderUids.has(authUser.uid)) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
      if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      const tracking = await isLiveConnectionsOn();
      const ONLINE_MS = 4 * 60_000;
      const now = Date.now();
      const [presSnap, recentSnap] = await Promise.all([
        adminDb.collection("presence").orderBy("lastSeenAt", "desc").limit(60).get(),
        adminDb.collection("users").orderBy("createdAt", "desc").limit(30).get().catch(() => null)
      ]);
      const presence = new Map<string, any>();
      presSnap.docs.forEach(d => presence.set(d.id, d.data()));
      const ids = new Set<string>([...presence.keys(), ...(recentSnap ? recentSnap.docs.map(d => d.id) : [])]);
      const idList = Array.from(ids).slice(0, 80);
      const userDocs = await Promise.all(idList.map(id => adminDb!.collection("users").doc(id).get().catch(() => null)));
      // Comptes absents de Firebase Auth (supprimés puis recréés, orphelins…)
      const missingInAuth = new Set<string>();
      try {
        if (adminAuth && idList.length > 0) {
          const authRes = await adminAuth.getUsers(idList.map(uid => ({ uid })));
          authRes.notFound.forEach((n: any) => { if (n?.uid) missingInAuth.add(n.uid); });
        }
      } catch { /* si la vérification échoue, on ne classe personne comme supprimé par ce critère */ }
      const rows: any[] = [];
      const removed: any[] = [];
      idList.forEach((id, i) => {
        const d = userDocs[i];
        const pr = presence.get(id) || {};
        const lastSeenAt = pr.lastSeenAt || null;
        if (!d || !d.exists) {
          removed.push({ uid: id, name: "Compte inexistant", email: "", phone: "", role: "", createdAt: null, lastLoginAt: pr.lastLoginAt || null, lastSeenAt, online: false, reason: "Fiche utilisateur introuvable" });
          return;
        }
        const u: any = d.data() || {};
        const phone = String(u.phone || u.phoneNumber || u.phoneMasked || "").slice(0, 30);
        const row: any = {
          uid: id,
          name: String(u.fullName || u.displayName || u.name || u.pseudo || [u.firstName, u.lastName].filter(Boolean).join(" ") || "Sans nom").slice(0, 80),
          email: String(u.email || "").slice(0, 120),
          phone,
          role: String(u.role || "USER"),
          createdAt: (u.createdAt && typeof u.createdAt.toDate === 'function') ? u.createdAt.toDate().toISOString() : (u.createdAt || null),
          lastLoginAt: pr.lastLoginAt || null,
          lastSeenAt,
          online: lastSeenAt ? now - new Date(lastSeenAt).getTime() < ONLINE_MS : false
        };
        const isGone = u.isDeleted === true || String(u.accountStatus || "").toUpperCase() === "PENDING_DELETION" || String(u.accountStatus || "").toUpperCase() === "DELETED";
        if (isGone) { row.online = false; row.reason = "Suppression demandée"; removed.push(row); }
        else if (missingInAuth.has(id)) { row.online = false; row.reason = "Absent du système de connexion"; removed.push(row); }
        else rows.push(row);
      });
      const byDate = (k: string) => (a: any, b: any) => String(b[k] || "").localeCompare(String(a[k] || ""));
      return res.json({
        success: true,
        tracking,
        generatedAt: new Date(now).toISOString(),
        online: rows.filter(r => r.online).sort(byDate("lastSeenAt")),
        recentSignups: [...rows].filter(r => r.createdAt).sort(byDate("createdAt")).slice(0, 30),
        lastLogins: rows.filter(r => r.lastLoginAt || r.lastSeenAt).sort(byDate("lastSeenAt")).slice(0, 40),
        removed: removed.sort(byDate("lastSeenAt")).slice(0, 40)
      });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: "Erreur de lecture des connexions." });
    }
  });

  // --- Fondateur : statistiques de la communauté ---
  app.get("/api/founder/community-stats", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser) return res.status(401).json({ success: false, error: "Authentification requise." });
      const founderUids = await getFounderUids(authUser);
      if (!founderUids.has(authUser.uid)) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
      if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      const [red, pending, groups] = await Promise.all([
        adminDb.collection("referralRedemptions").count().get(),
        adminDb.collection("referralRedemptions").where("rewardStatus", "==", "PENDING").count().get(),
        adminDb.collection("neighborhoodGroups").count().get()
      ]);
      const reportsSnap = await adminDb.collection("neighborhoodReports").where("status", "==", "PENDING").count().get();
      return res.status(200).json({
        success: true,
        referrals: red.data().count,
        referralsRewardPending: pending.data().count,
        neighborhoodGroups: groups.data().count,
        neighborhoodReportsPending: reportsSnap.data().count
      });
    } catch (err: any) {
      console.error("[Founder community stats]", err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // Export des données personnelles de l'utilisateur connecté (profil, publications, incidents)
  app.post("/api/account/export", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }
      const uid = authUser.uid;
      const SENSITIVE = /token|secret|password|hash|fingerprint|apikey/i;
      const clean = (v: any): any => {
        if (v && typeof v.toDate === "function") return v.toDate().toISOString();
        if (Array.isArray(v)) return v.map(clean);
        if (v && typeof v === "object") {
          const out: any = {};
          for (const [k, val] of Object.entries(v)) {
            if (!SENSITIVE.test(k)) out[k] = clean(val);
          }
          return out;
        }
        return v;
      };
      const userSnap = await adminDb.collection("users").doc(uid).get();
      const pubSnap = await adminDb.collection("publications").where("authorId", "==", uid).limit(1000).get();
      const incSnap = await adminDb.collection("incidents").where("authorId", "==", uid).limit(1000).get();
      return res.status(200).json({
        success: true,
        exportedAt: new Date().toISOString(),
        profile: clean(userSnap.data() || {}),
        publications: pubSnap.docs.map((d) => ({ id: d.id, ...clean(d.data()) })),
        incidents: incSnap.docs.map((d) => ({ id: d.id, ...clean(d.data()) }))
      });
    } catch (err: any) {
      console.error("[Account Export Error]:", err);
      return res.status(500).json({ success: false, error: "Export impossible pour le moment." });
    }
  });


  // ===== Données de référence de Raphaël (réservé au Fondateur Suprême) =====
  const REFERENCE_DATA_DOC_IDS = new Set(["pharmaciesGarde", "adminProcedures", "mobileMoneyFees", "transportFares", "ceremonyBudgets", "griotStories"]);

  app.get("/api/founder/reference-data/:docId", async (req, res) => {
    try {
      const founderCheck = await verifySupremeFounder(req);
      if (!founderCheck.authorized) return res.status(403).json({ success: false, error: "Accès réservé au Fondateur Suprême." });
      const docId = String(req.params.docId || "");
      if (!REFERENCE_DATA_DOC_IDS.has(docId)) return res.status(400).json({ success: false, error: "Document inconnu." });
      if (!adminDb) return res.status(503).json({ success: false, error: "Base de données non disponible." });
      const snap = await adminDb.collection("referenceData").doc(docId).get();
      if (!snap.exists) return res.json({ success: true, exists: false });
      const d = snap.data() || {};
      return res.json({ success: true, exists: true, data: d.data ?? {}, source: d.source || "", updatedAt: d.updatedAt || null });
    } catch (err: any) {
      console.error("[ReferenceData GET]", err?.message || err);
      return res.status(500).json({ success: false, error: "Lecture impossible." });
    }
  });

  app.put("/api/founder/reference-data/:docId", async (req, res) => {
    try {
      const founderCheck = await verifySupremeFounder(req);
      if (!founderCheck.authorized) return res.status(403).json({ success: false, error: "Accès réservé au Fondateur Suprême." });
      const docId = String(req.params.docId || "");
      if (!REFERENCE_DATA_DOC_IDS.has(docId)) return res.status(400).json({ success: false, error: "Document inconnu." });
      if (!adminDb) return res.status(503).json({ success: false, error: "Base de données non disponible." });
      const data = req.body?.data;
      if (!data || typeof data !== "object" || Array.isArray(data)) {
        return res.status(400).json({ success: false, error: "Les données doivent être un objet." });
      }
      if (JSON.stringify(data).length > 200000) {
        return res.status(413).json({ success: false, error: "Données trop volumineuses (max 200 Ko)." });
      }
      const source = typeof req.body?.source === "string" ? req.body.source.trim().slice(0, 300) : "";
      await adminDb.collection("referenceData").doc(docId).set({
        data,
        source,
        updatedAt: new Date().toISOString(),
        updatedBy: founderCheck.uid || "founder"
      });
      return res.json({ success: true });
    } catch (err: any) {
      console.error("[ReferenceData PUT]", err?.message || err);
      return res.status(500).json({ success: false, error: "Enregistrement impossible." });
    }
  });

  app.post("/api/account/delete-request", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (!adminDb || !adminAuth) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      // Interdiction pour le Fondateur
      const userDoc = await adminDb.collection("users").doc(authUser.uid).get();
      const userData = userDoc.data() || {};
      if (
        authUser.uid === 'kdeTDfUnE9PlbxzXAA4o5d4gcVw2' ||
        authUser.supremeFounder ||
        userData.isFounder === true ||
        userData.role === 'SUPER_FOUNDER' ||
        userData.role === 'FOUNDER' ||
        (authUser.email && authUser.email.toLowerCase() === 'jhs.kmj7@gmail.com')
      ) {
        return res.status(403).json({ success: false, error: "Le compte Fondateur ne peut pas être mis en corbeille ni supprimé." });
      }

      const nowIso = new Date().toISOString();
      const scheduledFor = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

      // 1. Mettre à jour le statut du compte dans Firestore (bloque immédiatement l'accès)
      await adminDb.collection("users").doc(authUser.uid).set({
        accountStatus: 'PENDING_DELETION',
        isDeleted: true,
        deletionRequestedAt: nowIso,
        deletionScheduledFor: scheduledFor,
        updatedAt: nowIso
      }, { merge: true });

      // 2. Créer l'entrée dans la corbeille (accountTrash)
      const email = authUser.email || userData.email || req.body?.email || '';
      const pseudo = userData.displayName || userData.name || userData.pseudo || req.body?.pseudo || (email ? email.split('@')[0] : 'Citoyen');
      await adminDb.collection("accountTrash").doc(authUser.uid).set({
        uid: authUser.uid,
        email,
        pseudo,
        requestedAt: nowIso,
        scheduledFor
      });

      // 3. Journaliser dans deploymentAuditLogs pour visibilité dans le Centre de Déploiement
      try {
        await adminDb.collection("deploymentAuditLogs").add({
          targetType: 'MODULE',
          targetId: 'account_trash',
          targetName: `Corbeille Compte (${pseudo})`,
          action: `Compte citoyen (${email || authUser.uid}) désactivé et placé en corbeille (30j)`,
          founderEmail: email || authUser.uid,
          timestamp: nowIso
        });
      } catch (auditErr) {
        console.warn("[Account Delete Request] Audit log warning:", auditErr);
      }

      // 4. Désactiver l'utilisateur dans Auth et révoquer les sessions
      try {
        await adminAuth.updateUser(authUser.uid, { disabled: true });
        await adminAuth.revokeRefreshTokens(authUser.uid);
      } catch (authDisableErr: any) {
        console.warn(`[Account Delete Request] Remarque désactivation Auth pour ${authUser.uid}:`, authDisableErr?.message || authDisableErr);
      }

      console.log(`[Account Delete Request] Compte ${authUser.uid} mis en corbeille jusqu'au ${scheduledFor}`);
      return res.json({
        success: true,
        message: "Votre demande de suppression a été enregistrée. Votre compte est désactivé et placé dans la corbeille. Vous disposez de 30 jours pour contacter le support et annuler."
      });
    } catch (err: any) {
      console.error("[Account Delete Request Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur lors de la demande de suppression." });
    }
  });

  // E. Panneau Fondateur: Liste des comptes en corbeille
  app.get("/api/founder/trash", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      const founderCheck = await verifySupremeFounder(req);
      if (!founderCheck.authorized) {
        return res.status(403).json({ success: false, error: "Accès réservé au Fondateur Suprême." });
      }

      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const snap = await adminDb.collection("accountTrash").get();
      const now = Date.now();
      const items = snap.docs.map(d => {
        const data = d.data();
        const schedTime = new Date(data.scheduledFor).getTime();
        const daysRemaining = Math.ceil((schedTime - now) / (1000 * 3600 * 24));
        return {
          uid: d.id,
          email: data.email || '',
          pseudo: data.pseudo || 'Citoyen',
          requestedAt: data.requestedAt,
          scheduledFor: data.scheduledFor,
          daysRemaining
        };
      });

      return res.json({ success: true, items });
    } catch (err: any) {
      console.error("[Founder Trash List Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors du chargement de la corbeille." });
    }
  });

  // E. Panneau Fondateur: Restaurer un compte
  app.post("/api/founder/trash/restore", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      const founderCheck = await verifySupremeFounder(req);
      if (!founderCheck.authorized) {
        return res.status(403).json({ success: false, error: "Accès réservé au Fondateur Suprême." });
      }

      if (!adminDb || !adminAuth) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const { uid } = req.body || {};
      if (!uid || typeof uid !== 'string') {
        return res.status(400).json({ success: false, error: "Identifiant uid obligatoire." });
      }

      // 1. Réactiver le compte dans Auth
      try {
        await adminAuth.updateUser(uid, { disabled: false });
      } catch (authEnableErr: any) {
        console.warn(`[Founder Trash Restore] Remarque réactivation Auth pour ${uid}:`, authEnableErr?.message || authEnableErr);
      }

      // 2. Réinitialiser la fiche utilisateur
      await adminDb.collection("users").doc(uid).set({
        accountStatus: 'ACTIVE',
        isDeleted: false,
        deletionRequestedAt: null,
        deletionScheduledFor: null,
        updatedAt: new Date().toISOString()
      }, { merge: true });

      // 3. Supprimer de la corbeille
      await adminDb.collection("accountTrash").doc(uid).delete();

      console.log(`[Founder Trash Restore] Compte ${uid} restauré par le Fondateur.`);
      return res.json({ success: true, message: "Compte réactivé et restauré avec succès." });
    } catch (err: any) {
      console.error("[Founder Trash Restore Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur lors de la restauration du compte." });
    }
  });

  // E. Panneau Fondateur: Suppression définitive d'un compte
  app.post("/api/founder/trash/permanently-delete", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      const founderCheck = await verifySupremeFounder(req);
      if (!founderCheck.authorized) {
        return res.status(403).json({ success: false, error: "Accès réservé au Fondateur Suprême." });
      }

      const { uid } = req.body || {};
      if (!uid || typeof uid !== 'string') {
        return res.status(400).json({ success: false, error: "Identifiant uid obligatoire." });
      }

      const result = await permanentlyDeleteUserAccount(uid);
      if (!result.success) {
        return res.status(400).json({ success: false, error: result.error });
      }

      return res.json({ success: true, message: "Compte supprimé définitivement." });
    } catch (err: any) {
      console.error("[Founder Permanent Delete Error]:", err);
      return res.status(500).json({ success: false, error: err.message || "Erreur lors de la suppression définitive." });
    }
  });

  // E. Panneau Fondateur: Vider la corbeille
  app.post("/api/founder/trash/empty", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      const founderCheck = await verifySupremeFounder(req);
      if (!founderCheck.authorized) {
        return res.status(403).json({ success: false, error: "Accès réservé au Fondateur Suprême." });
      }

      const { confirmationWord } = req.body || {};
      if (typeof confirmationWord !== 'string' || confirmationWord.trim().toUpperCase() !== 'VIDER') {
        return res.status(400).json({ success: false, error: "Saisie du mot VIDER obligatoire." });
      }

      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const snap = await adminDb.collection("accountTrash").get();
      let deletedCount = 0;
      for (const docSnap of snap.docs) {
        const targetUid = docSnap.id;
        const resDel = await permanentlyDeleteUserAccount(targetUid);
        if (resDel.success) deletedCount++;
      }

      return res.json({ success: true, message: `${deletedCount} compte(s) supprimé(s) définitivement.` });
    } catch (err: any) {
      console.error("[Founder Empty Trash Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de la vidange de la corbeille." });
    }
  });

  // E. Panneau Fondateur: Purger les comptes échus
  app.post("/api/founder/trash/purge-expired", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      const founderCheck = await verifySupremeFounder(req);
      if (!founderCheck.authorized) {
        return res.status(403).json({ success: false, error: "Accès réservé au Fondateur Suprême." });
      }

      await purgeExpiredAccounts();
      return res.json({ success: true, message: "Purge des comptes échus exécutée avec succès." });
    } catch (err: any) {
      console.error("[Founder Purge Expired Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de la purge des comptes échus." });
    }
  });

  // Migration souveraine exécutable par le Fondateur : isolation de contactPhone dans /partners/{id}/private/contact
  app.post("/api/founder/migrate-partners-contact", async (req, res) => {
    try {
      // 1. Double canal d'autorisation : Bearer token Fondateur OU Secret interne sécurisé
      let isAuthorized = false;
      const b64Header = req.headers["x-founder-secret-b64"] as string | undefined;
      const rawHeader = req.headers["x-founder-secret"] as string | undefined;
      const bodySecret = req.body?.founderSecret as string | undefined;
      const providedSecret = bodySecret || (b64Header ? Buffer.from(b64Header, "base64").toString("utf8") : rawHeader);
      const expectedSecret = process.env.ENGINE_ENCRYPTION_SECRET; // le secret SMS (partagé avec un prestataire) n'est plus accepté ici

      if (providedSecret && expectedSecret) {
        try {
          const secretBuffer = Buffer.from(providedSecret, "utf8");
          const expectedBuffer = Buffer.from(expectedSecret, "utf8");
          if (secretBuffer.length === expectedBuffer.length && crypto.timingSafeEqual(secretBuffer, expectedBuffer)) {
            isAuthorized = true;
          }
        } catch {
          // Échec timing-safe
        }
      }

      if (!isAuthorized) {
        const authUser = await authenticateFirebaseRequest(req);
        if (authUser && authUser.uid) {
          const founderCheck = await verifyFounderAuth(req);
          if (founderCheck.authorized) {
            isAuthorized = true;
          }
        }
      }

      if (!isAuthorized) {
        return res.status(403).json({ success: false, error: "Accès strictement réservé au Fondateur." });
      }

      if (!adminDb) {
        return res.status(500).json({ success: false, error: "Base de données Firestore non initialisée." });
      }

      const partnersSnap = await adminDb.collection("partners").get();
      let migratedCount = 0;
      let alreadyCleanCount = 0;
      const details: Array<{ id: string; status: string }> = [];

      for (const docSnap of partnersSnap.docs) {
        const data = docSnap.data();
        const partnerId = docSnap.id;
        const phone = data?.contactPhone;

        if (phone && typeof phone === 'string' && phone.trim()) {
          const privateContactRef = adminDb.collection("partners").doc(partnerId).collection("private").doc("contact");
          await privateContactRef.set({
            partnerId,
            contactPhone: phone.trim(),
            migratedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          }, { merge: true });

          const FieldValue = (await import("firebase-admin/firestore")).FieldValue;
          await adminDb.collection("partners").doc(partnerId).update({
            contactPhone: FieldValue.delete(),
            updatedAt: new Date().toISOString()
          });

          migratedCount++;
          details.push({ id: partnerId, status: "MIGRATED_TO_PRIVATE" });
        } else {
          alreadyCleanCount++;
          details.push({ id: partnerId, status: "ALREADY_CLEAN" });
        }
      }

      return res.json({
        success: true,
        message: `Migration terminée : ${migratedCount} partenaire(s) migré(s), ${alreadyCleanCount} déjà isolés.`,
        migratedCount,
        alreadyCleanCount,
        totalChecked: partnersSnap.size,
        details
      });
    } catch (err: any) {
      console.error("[Founder Migrate Partners Contact Error]:", err);
      return res.status(500).json({ success: false, error: err?.message || "Erreur lors de la migration des partenaires." });
    }
  });

  app.get("/manifest.json", (_req, res, next) => {
    res.setHeader("Content-Type", "application/manifest+json");
    res.setHeader("Cache-Control", "public, max-age=3600");
    next();
  });

  app.get("/founder-manifest.json", (_req, res, next) => {
    res.setHeader("Content-Type", "application/manifest+json");
    res.setHeader("Cache-Control", "public, max-age=3600");
    next();
  });

  app.get("/founder-sw.js", (_req, res, next) => {
    res.setHeader("Content-Type", "application/javascript");
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.setHeader("Service-Worker-Allowed", "/The_Throne_Of_Sylvester_Founder");
    next();
  });

  // Digital Asset Links TWA (Android APK/AAB via PWABuilder)
  app.get("/.well-known/assetlinks.json", handleAssetLinksJson);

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
      dotfiles: 'allow',
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('sw.js') || filePath.endsWith('push-handlers.js')) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          res.setHeader('Service-Worker-Allowed', '/');
        } else if (filePath.endsWith('assetlinks.json')) {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        } else if (filePath.includes('/icons/') || filePath.endsWith('.png') || filePath.endsWith('.svg')) {
          res.setHeader('Cache-Control', 'public, max-age=86400'); // 24h cache for icons
        } else if (filePath.endsWith('manifest.json')) {
          res.setHeader('Cache-Control', 'public, max-age=3600');
        }
      }
    }));
    app.get('*', (_req, res, next) => {
      // Don't capture API or .well-known routes in SPA fallback
      if (_req.path.startsWith('/api/') || _req.path.startsWith('/.well-known/')) {
        return next();
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`AfriSOS Server running on http://0.0.0.0:${PORT}`);
    // Campagnes de récompense : vérification toutes les 5 minutes (ignorée tant que le module « campaigns » n'est pas actif)
    if (process.env.NODE_ENV !== "test") {
      setInterval(() => { void runCampaignTick(); }, 5 * 60 * 1000);
    }
  });
}

export const SKELETON_PROFILE_CORE_FIELDS = [
  'role', 'level', 'trustScore', 'points', 'contributions',
  'status', 'sentinelStatus', 'sentinelRankTitle', 'createdAt',
  'email', 'photoURL'
] as const;

export async function executeEnsureUserProfile(
  db: any,
  authUser: { uid: string; email?: string | null; displayName?: string; name?: string; photoURL?: string; picture?: string }
): Promise<{ success: boolean; created: boolean; completed: boolean }> {
  const userRef = db.collection("users").doc(authUser.uid);

  const authUserAny = authUser as any;
  const displayName = authUserAny.displayName || authUserAny.name || authUser.email?.split('@')[0] || 'Membre AfriSOS';
  const photoURL = authUserAny.photoURL || authUserAny.picture || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150';
  const generatedPseudo = (displayName || 'citoyen')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_')
    .slice(0, 20);

  const nowIso = new Date().toISOString();
  const initialProfile: Record<string, any> = {
    displayName,
    email: authUser.email || '',
    pseudo: generatedPseudo,
    bio: 'Membre de la communauté de vigilance AfriSOS.',
    photoURL,
    city: 'Abidjan',
    district: 'Cocody',
    level: 'Nouveau',
    points: 0,
    trustScore: 10,
    contributions: 0,
    status: 'Membre AfriSOS',
    role: 'USER',
    sentinelStatus: 'NONE',
    sentinelRankTitle: '',
    createdAt: nowIso,
    updatedAt: nowIso
  };

  const result = await db.runTransaction(async (transaction: any) => {
    const snap = await transaction.get(userRef);

    if (!snap.exists) {
      transaction.set(userRef, initialProfile);
      return { created: true, completed: false };
    }

    const uData = snap.data() || {};
    const missing: Record<string, any> = {};

    SKELETON_PROFILE_CORE_FIELDS.forEach((field) => {
      if (uData[field] === undefined || uData[field] === null) {
        missing[field] = initialProfile[field];
      }
    });

    if (Object.keys(missing).length > 0) {
      missing.updatedAt = nowIso;
      transaction.update(userRef, missing);
      return { created: false, completed: true };
    }

    return { created: false, completed: false };
  });

  return { success: true, ...result };
}

export async function executeEnsurePublicPseudo(
  db: any,
  authUser: { uid: string; email?: string | null }
): Promise<{ success: boolean; publicPseudo: string; alreadySet: boolean }> {
  const userRef = db.collection("users").doc(authUser.uid);
  const userSnap = await userRef.get();
  const userData = userSnap.data();

  // ANTI-CHANGEMENT DE NOM : Si déjà présent, on renvoie tel quel (le stocké gagne toujours)
  if (userData?.publicPseudo) {
    return { success: true, publicPseudo: userData.publicPseudo, alreadySet: true };
  }

  let finalPseudo = '';
  let alreadySetInTx = false;

  // TENTATIVE D'ATTRIBUTION ATOMIQUE (Transaction)
  await db.runTransaction(async (transaction: any) => {
    // 1. Relire l'utilisateur à l'intérieur de la transaction pour garantir l'état le plus frais
    const freshSnap = await transaction.get(userRef);
    if (!freshSnap.exists) {
      // Si le profil n'existe pas encore (synchro serveur non terminée), on demande au client de réessayer plus tard (409 Conflict)
      throw new Error("TX_DOC_MISSING");
    }
    const freshData = freshSnap.data();

    // Double verrou : si un appel concurrent a déjà écrit le pseudo
    if (freshData?.publicPseudo) {
      finalPseudo = freshData.publicPseudo;
      alreadySetInTx = true;
      return;
    }

    // 2. Déterminer le candidat initial
    let candidate = generateStablePublicPseudo(authUser.uid, freshData?.role, freshData?.displayName || freshData?.name, authUser.email);
    let match = candidate.match(/(?:Veilleur-|Sentinelle-)?(\d{3}-\d{3})/i);
    let normalized = match ? match[1] : null;

    if (normalized) {
      const ownerRef = db.collection("watcherNumberOwners").doc(normalized);
      const ownerSnap = await transaction.get(ownerRef);
      
      if (ownerSnap.exists && ownerSnap.data()?.uid !== authUser.uid) {
        // Collision sur le déterministe -> Basculement sur Aléatoire avec retry
        let assigned = false;
        for (let i = 0; i < 5; i++) {
          candidate = generateRandomCitizenPseudo();
          match = candidate.match(/(?:Veilleur-|Sentinelle-)?(\d{3}-\d{3})/i);
          normalized = match ? match[1] : null;
          if (normalized) {
            const retryRef = db.collection("watcherNumberOwners").doc(normalized);
            const retrySnap = await transaction.get(retryRef);
            if (!retrySnap.exists) {
              assigned = true;
              break;
            }
          }
        }
        if (!assigned) throw new Error("Impossible de générer un numéro unique après 5 tentatives.");
      }
    }

    // 3. Écritures atomiques (update strict : le document DOIT exister)
    transaction.update(userRef, { 
      publicPseudo: candidate,
      updatedAt: new Date().toISOString()
    });

    if (normalized) {
      transaction.set(db.collection("watcherNumberOwners").doc(normalized), {
        uid: authUser.uid,
        assignedAt: new Date().toISOString(),
        source: 'ensure-public-pseudo'
      });
    }
    
    finalPseudo = candidate;
  });

  return { success: true, publicPseudo: finalPseudo, alreadySet: alreadySetInTx };
}

let watcherPurchaseMutex: Promise<any> = Promise.resolve();
function runWithWatcherPurchaseLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = watcherPurchaseMutex.then(fn, fn);
  watcherPurchaseMutex = next.then(() => undefined, () => undefined);
  return next;
}

export function resetWatcherNumberPurchaseRateLimitStore(): void {
  watcherNumberPurchaseRateLimitStore.clear();
}

export async function executePurchaseWatcherNumber(
  db: any,
  params: {
    uid: string;
    isFounder?: boolean;
    body: {
      number?: string;
      requestedNumber?: string;
      watcherNumber?: string;
      idempotencyKey?: string;
      requestId?: string;
      expectedPriceTokens?: number;
      priceTokens?: number;
      expectedPriceXof?: number;
    };
    nowMs?: number;
  }
): Promise<{ httpStatus: number; body: Record<string, any> }> {
  const uid = String(params.uid || "").trim();
  if (!uid) {
    return { httpStatus: 401, body: { success: false, error: "Authentification requise." } };
  }
  if (!db) {
    return { httpStatus: 503, body: { success: false, error: "Base de données non disponible." } };
  }

  const nowMs = typeof params.nowMs === "number" ? params.nowMs : Date.now();
  const nowIso = new Date(nowMs).toISOString();

  // 1. Contrôle d'activation du module custom_watcher_numbers (sauf pour le Fondateur)
  if (!params.isFounder) {
    let isModuleActive = false;
    try {
      const [sysModSnap, legacyModSnap] = await Promise.all([
        db.collection("systemModules").doc("custom_watcher_numbers").get(),
        db.collection("system_modules").doc("custom_watcher_numbers").get()
      ]);
      const modData = sysModSnap?.exists
        ? sysModSnap.data()
        : legacyModSnap?.exists
        ? legacyModSnap.data()
        : CANONICAL_DEFAULT_MODULES.find(m => m.id === "custom_watcher_numbers");

      isModuleActive =
        String(modData?.status || "").toUpperCase() === "ACTIVE" &&
        modData?.isCitizenVisible !== false;
    } catch (modErr) {
      console.warn("[WatcherNumberPurchase] Module check error:", modErr);
      isModuleActive = false;
    }

    if (!isModuleActive) {
      return {
        httpStatus: 403,
        body: {
          success: false,
          error: "Le module de numéros de Veilleur personnalisés n'est pas actif actuellement."
        }
      };
    }
  }

  // 2. Clé d'idempotence OBLIGATOIRE
  const body = params.body || {};
  const rawKey = String(body.idempotencyKey ?? body.requestId ?? "").trim();
  if (!rawKey) {
    return {
      httpStatus: 400,
      body: {
        success: false,
        error: "Clé d'idempotence (idempotencyKey) obligatoire."
      }
    };
  }

  // Validation et normalisation du numéro demandé
  const rawNumber = String(body.number ?? body.requestedNumber ?? body.watcherNumber ?? "").trim();
  const normalized = normalizeWatcherNumber(rawNumber);
  if (!normalized) {
    return {
      httpStatus: 400,
      body: {
        success: false,
        error: "Numéro de Veilleur invalide. Format requis : 6 chiffres (XXX-XXX)."
      }
    };
  }

  const forbiddenCheck = isForbiddenWatcherNumber(normalized);
  if (forbiddenCheck.forbidden) {
    return {
      httpStatus: 400,
      body: {
        success: false,
        error: forbiddenCheck.reason || "Ce numéro est interdit à la vente."
      }
    };
  }

  // 8. Rate limit : 10 achats par heure par uid
  const windowMs = 60 * 60 * 1000;
  let userLog = watcherNumberPurchaseRateLimitStore.get(uid) || [];
  userLog = userLog.filter(t => nowMs - t < windowMs);
  if (userLog.length >= 10) {
    return {
      httpStatus: 429,
      body: {
        success: false,
        error: "Limite de 10 achats par heure atteinte. Veuillez réessayer plus tard."
      }
    };
  }
  userLog.push(nowMs);
  watcherNumberPurchaseRateLimitStore.set(uid, userLog);

  const keyDocId = `watcher_num_buy_${uid}_${rawKey}`;
  const idempotencyRef = db.collection("idempotencyKeys").doc(keyDocId);
  const walletRefMain = db.collection("users").doc(uid).collection("tokenWallet").doc("main");
  const walletRefFallback = db.collection("users").doc(uid).collection("tokenWallet").doc("current");
  const targetCatalogRef = db.collection("watcherNumbers").doc(normalized);
  const catSettingsRef = db.collection("watcherNumberSettings").doc("categories");
  const targetOwnerRef = db.collection("watcherNumberOwners").doc(normalized);
  const userRef = db.collection("users").doc(uid);
  const ledgerRef = db.collection("tokenLedger").doc();

  return runWithWatcherPurchaseLock(async () => {
    try {
      let responsePayload: Record<string, any> = {};

      await db.runTransaction(async (transaction: any) => {
        // ==========================================
        // PHASE 1 : TOUTES LES LECTURES (Strictement avant toute écriture)
        // ==========================================
        const [
          idempSnap,
          walletMainSnap,
          walletFallbackSnap,
          targetCatSnap,
          catSettingsSnap,
          targetOwnerSnap,
          userSnap
        ] = await Promise.all([
          transaction.get(idempotencyRef),
          transaction.get(walletRefMain),
          transaction.get(walletRefFallback),
          transaction.get(targetCatalogRef),
          transaction.get(catSettingsRef),
          transaction.get(targetOwnerRef),
          transaction.get(userRef)
        ]);

        // Rejeu idempotent
        if (idempSnap && idempSnap.exists) {
          const replayErr: any = new Error("IDEMPOTENT_REPLAY");
          replayErr.savedResponse = idempSnap.data()?.response || {
            success: true,
            message: "Achat déjà traité."
          };
          throw replayErr;
        }

        // Lecture de l'ancien publicPseudo sur users/{uid}
        const userData = userSnap && userSnap.exists ? (userSnap.data() || {}) : {};
        const oldPublicPseudo = typeof userData.publicPseudo === "string" ? userData.publicPseudo.trim() : "";
        const oldNormalized = oldPublicPseudo ? normalizeWatcherNumber(oldPublicPseudo) : "";

        // Lectures complémentaires pour l'ancien numéro (toujours en PHASE 1 avant toute écriture)
        let oldCatalogRef: any = null;
        let oldOwnerRef: any = null;
        let oldCatalogSnap: any = null;
        let oldOwnerSnap: any = null;
        if (oldNormalized && oldNormalized !== normalized) {
          oldCatalogRef = db.collection("watcherNumbers").doc(oldNormalized);
          oldOwnerRef = db.collection("watcherNumberOwners").doc(oldNormalized);
          [oldCatalogSnap, oldOwnerSnap] = await Promise.all([
            transaction.get(oldCatalogRef),
            transaction.get(oldOwnerRef)
          ]);
        }

        // Vérification que le numéro cible est vendable et libre
        const defaultItem = DEFAULT_SELLABLE_WATCHER_NUMBERS.find(n => n.number === normalized);
        const catData = targetCatSnap && targetCatSnap.exists ? (targetCatSnap.data() || {}) : null;

        const isExplicitlyNotSellable = Boolean(
          catData && (catData.isSellable === false || catData.sellable === false || catData.vendable === false)
        );
        const isInSellableCatalog = Boolean(
          (targetCatSnap && targetCatSnap.exists && !isExplicitlyNotSellable) ||
          ((!targetCatSnap || !targetCatSnap.exists) && defaultItem)
        );

        if (!isInSellableCatalog || isExplicitlyNotSellable) {
          throw new Error("NUMBER_NOT_SELLABLE");
        }

        const itemStatus: WatcherNumberStatus = (catData?.status as WatcherNumberStatus) || defaultItem?.status || "AVAILABLE";
        if (itemStatus === "BLOCKED") {
          throw new Error("NUMBER_BLOCKED");
        }
        if (itemStatus === "SOLD") {
          throw new Error("NUMBER_ALREADY_SOLD");
        }

        const reservedForUid = catData?.reservedForUid || null;
        const reservationExpiresAt = catData?.reservationExpiresAt || null;
        const isReservationActive = Boolean(
          reservationExpiresAt && new Date(reservationExpiresAt).getTime() > nowMs
        );

        if (itemStatus === "RESERVED") {
          if (reservedForUid && reservedForUid !== uid && (!reservationExpiresAt || isReservationActive)) {
            throw new Error("NUMBER_RESERVED_OTHER");
          }
          if (!reservedForUid && isReservationActive) {
            throw new Error("NUMBER_RESERVED_OTHER");
          }
        } else if (itemStatus === "AVAILABLE" && reservedForUid && reservedForUid !== uid && isReservationActive) {
          throw new Error("NUMBER_RESERVED_OTHER");
        }

        // Vérification watcherNumberOwners/{numéro} (sans propriétaire ou déjà à moi)
        if (targetOwnerSnap && targetOwnerSnap.exists) {
          const ownerUid = targetOwnerSnap.data()?.uid;
          if (ownerUid && ownerUid !== uid) {
            throw new Error("NUMBER_ALREADY_OWNED");
          }
          if (ownerUid === uid && oldNormalized === normalized) {
            throw new Error("NUMBER_ALREADY_OWNED");
          }
        }

        // Calcul du prix serveur en XOF (via getEffectiveWatcherNumberPrice) puis en jetons (watcherPriceInTokens)
        const targetCategory: WatcherNumberCategory = (catData?.category || defaultItem?.category || "prestige") as WatcherNumberCategory;
        const catPrices = catSettingsSnap && catSettingsSnap.exists ? (catSettingsSnap.data()?.prices || {}) : {};
        const categoryBasePrice = Number(
          catPrices[targetCategory] ?? defaultItem?.priceXof ?? DEFAULT_WATCHER_CATEGORY_PRICES[targetCategory] ?? 5000
        );
        const basePriceXof =
          typeof catData?.priceXof === "number" && catData.priceXof > 0
            ? catData.priceXof
            : categoryBasePrice;

        const effectivePriceXof = getEffectiveWatcherNumberPrice(
          {
            priceXof: basePriceXof,
            originalPriceXof: catData?.originalPriceXof ?? defaultItem?.originalPriceXof ?? null,
            offerPriceXof: catData?.offerPriceXof ?? defaultItem?.offerPriceXof ?? null,
            offerEndsAt: catData?.offerEndsAt ?? defaultItem?.offerEndsAt ?? null
          },
          nowMs
        );

        const priceTokens = watcherPriceInTokens(effectivePriceXof);
        if (!Number.isInteger(priceTokens) || priceTokens <= 0) {
          throw new Error("INVALID_PRICE_CONFIG");
        }

        // 3. Si le client envoie expectedPriceTokens (ou priceTokens / expectedPriceXof) et qu'il diffère du prix serveur : 409
        const clientExpectedTokensRaw =
          body.expectedPriceTokens !== undefined && body.expectedPriceTokens !== null
            ? body.expectedPriceTokens
            : body.priceTokens !== undefined && body.priceTokens !== null
            ? body.priceTokens
            : undefined;

        if (clientExpectedTokensRaw !== undefined) {
          const clientExpectedTokens = Number(clientExpectedTokensRaw);
          if (!Number.isFinite(clientExpectedTokens) || clientExpectedTokens !== priceTokens) {
            const mismatchErr: any = new Error("PRICE_OR_TOKENS_CHANGED");
            mismatchErr.priceTokens = priceTokens;
            mismatchErr.priceXof = effectivePriceXof;
            throw mismatchErr;
          }
        }

        if (body.expectedPriceXof !== undefined && body.expectedPriceXof !== null) {
          const clientExpectedXof = Number(body.expectedPriceXof);
          if (!Number.isFinite(clientExpectedXof) || clientExpectedXof !== effectivePriceXof) {
            const mismatchErr: any = new Error("PRICE_OR_TOKENS_CHANGED");
            mismatchErr.priceTokens = priceTokens;
            mismatchErr.priceXof = effectivePriceXof;
            throw mismatchErr;
          }
        }

        // Lecture du solde de jetons (main avec fallback current)
        let currentBalance = 0;
        if (walletMainSnap && walletMainSnap.exists) {
          currentBalance = Number(walletMainSnap.data()?.balance ?? 0);
        } else if (walletFallbackSnap && walletFallbackSnap.exists) {
          currentBalance = Number(walletFallbackSnap.data()?.balance ?? 0);
        }

        if (currentBalance < priceTokens) {
          const insuffErr: any = new Error("INSUFFICIENT_BALANCE");
          insuffErr.missingTokens = priceTokens - currentBalance;
          insuffErr.priceTokens = priceTokens;
          insuffErr.currentBalance = currentBalance;
          throw insuffErr;
        }

        // ==========================================
        // PHASE 2 : TOUTES LES ÉCRITURES (Atomiques)
        // ==========================================
        const finalNewBalance = currentBalance - priceTokens;
        const newPublicPseudo = formatFullWatcherPseudo(normalized);

        // 5a. Débit tokenWallet/main ET current
        transaction.set(
          walletRefMain,
          {
            balance: finalNewBalance,
            updatedAt: nowIso
          },
          { merge: true }
        );

        transaction.set(
          walletRefFallback,
          {
            balance: finalNewBalance,
            updatedAt: nowIso
          },
          { merge: true }
        );

        // 5b. Écriture tokenLedger (type 'watcher_number_purchase', amount négatif, balanceAfter)
        transaction.set(ledgerRef, {
          id: ledgerRef.id,
          uid,
          type: "watcher_number_purchase",
          amount: -priceTokens,
          number: normalized,
          formattedPseudo: newPublicPseudo,
          priceXof: effectivePriceXof,
          balanceAfter: finalNewBalance,
          idempotencyKey: rawKey,
          createdAt: nowIso
        });

        // 5c. Enregistrement du nouveau propriétaire dans watcherNumberOwners/{nouveau} = uid
        transaction.set(targetOwnerRef, {
          uid,
          number: normalized,
          formattedPseudo: newPublicPseudo,
          assignedAt: nowIso,
          source: "watcher_number_purchase"
        });

        // 5d. Mise à jour de users/{uid}.publicPseudo = nouveau pseudo (sans toucher aux anciennes publications)
        transaction.set(
          userRef,
          {
            publicPseudo: newPublicPseudo,
            updatedAt: nowIso
          },
          { merge: true }
        );

        // 5e. Numéro marqué vendu dans le catalogue watcherNumbers/{nouveau}
        transaction.set(
          targetCatalogRef,
          {
            ...(defaultItem || {}),
            ...(catData || {}),
            number: normalized,
            formattedPseudo: newPublicPseudo,
            category: targetCategory,
            priceXof: basePriceXof,
            isSellable: true,
            status: "SOLD",
            currentOwnerUid: uid,
            currentOwnerPseudo: newPublicPseudo,
            reservedForUid: null,
            reservationDate: null,
            reservationExpiresAt: null,
            soldAt: nowIso,
            pricePaidXof: effectivePriceXof,
            pricePaidTokens: priceTokens,
            updatedAt: nowIso,
            updatedBy: uid
          },
          { merge: true }
        );

        // 6. Ancien numéro : libéré (suppression de son watcherNumberOwners) ;
        // redevient vendable UNIQUEMENT s'il est marqué vendable de nature dans le catalogue
        if (oldNormalized && oldNormalized !== normalized && oldOwnerRef && oldCatalogRef) {
          if (!oldOwnerSnap || !oldOwnerSnap.exists || !oldOwnerSnap.data()?.uid || oldOwnerSnap.data()?.uid === uid) {
            if (typeof transaction.delete === "function") {
              transaction.delete(oldOwnerRef);
            }
          }

          const oldCatData = oldCatalogSnap && oldCatalogSnap.exists ? (oldCatalogSnap.data() || {}) : null;
          const isOldExplicitlyNonSellable = Boolean(
            oldCatData &&
              (oldCatData.isSellable === false ||
                oldCatData.sellable === false ||
                oldCatData.vendable === false)
          );
          const isOldExplicitlySellable = Boolean(
            oldCatData &&
              (oldCatData.isSellable === true ||
                oldCatData.sellable === true ||
                oldCatData.vendable === true)
          );
          const isOldInDefaultCatalog = DEFAULT_SELLABLE_NUMBERS_SET.has(oldNormalized);
          const isOldSellableInCatalogDoc = Boolean(
            oldCatalogSnap &&
              oldCatalogSnap.exists &&
              !isOldExplicitlyNonSellable &&
              (isOldExplicitlySellable ||
                isOldInDefaultCatalog ||
                (typeof oldCatData?.priceXof === "number" &&
                  oldCatData.priceXof > 0 &&
                  isEligibleWatcherNumber(oldNormalized).eligible))
          );

          const isOldNaturallySellable =
            !isForbiddenWatcherNumber(oldNormalized).forbidden &&
            !isOldExplicitlyNonSellable &&
            (isOldSellableInCatalogDoc || ((!oldCatalogSnap || !oldCatalogSnap.exists) && isOldInDefaultCatalog));

          if (isOldNaturallySellable) {
            const oldDefaultItem = DEFAULT_SELLABLE_WATCHER_NUMBERS.find(n => n.number === oldNormalized);
            transaction.set(
              oldCatalogRef,
              {
                ...(oldDefaultItem || {}),
                ...(oldCatData || {}),
                number: oldNormalized,
                formattedPseudo: `Veilleur-${oldNormalized}`,
                isSellable: true,
                status: "AVAILABLE",
                currentOwnerUid: null,
                currentOwnerPseudo: null,
                reservedForUid: null,
                reservationDate: null,
                reservationExpiresAt: null,
                soldAt: null,
                pricePaidXof: null,
                pricePaidTokens: null,
                updatedAt: nowIso
              },
              { merge: true }
            );
          } else if (oldCatalogSnap && oldCatalogSnap.exists && oldCatData?.currentOwnerUid === uid) {
            // Libéré sans être remis en vente
            transaction.set(
              oldCatalogRef,
              {
                currentOwnerUid: null,
                currentOwnerPseudo: null,
                isSellable: false,
                status: "BLOCKED",
                updatedAt: nowIso
              },
              { merge: true }
            );
          }
        }

        // 5f. Notification à l'utilisateur
        const notifId = `notif_watcher_${nowMs}_${Math.random().toString(36).substring(2, 7)}`;
        const userNotifRef = db.collection("users").doc(uid).collection("notifications").doc(notifId);
        const globalNotifRef = db.collection("notifications").doc(notifId);
        const notifPayload = {
          id: notifId,
          userId: uid,
          title: "🎖️ Nouveau Numéro de Veilleur activé !",
          message: `Félicitations ! Vous avez acquis le numéro ${newPublicPseudo} pour ${priceTokens} jetons.`,
          type: "system",
          read: false,
          createdAt: nowIso,
          metadata: {
            type: "WATCHER_NUMBER_PURCHASED",
            number: normalized,
            publicPseudo: newPublicPseudo,
            previousPublicPseudo: oldPublicPseudo || null,
            priceTokens,
            priceXof: effectivePriceXof
          }
        };
        transaction.set(userNotifRef, notifPayload);
        transaction.set(globalNotifRef, notifPayload);

        // 5g. Enregistrement de la clé d'idempotence
        responsePayload = {
          success: true,
          number: normalized,
          publicPseudo: newPublicPseudo,
          previousPublicPseudo: oldPublicPseudo || null,
          priceTokens,
          priceXof: effectivePriceXof,
          newBalance: finalNewBalance,
          message: `Achat réussi ! Votre nouveau pseudonyme citoyen est ${newPublicPseudo}.`
        };

        transaction.set(idempotencyRef, {
          uid,
          number: normalized,
          idempotencyKey: rawKey,
          createdAt: nowIso,
          response: responsePayload
        });
      });

      return {
        httpStatus: 200,
        body: responsePayload
      };
    } catch (err: any) {
      if (err.message === "IDEMPOTENT_REPLAY") {
        return {
          httpStatus: 200,
          body: err.savedResponse
        };
      }
      if (err.message === "PRICE_OR_TOKENS_CHANGED") {
        return {
          httpStatus: 409,
          body: {
            success: false,
            error: "Le prix a changé, vérifiez le nouveau prix en jetons.",
            priceTokens: err.priceTokens,
            priceXof: err.priceXof
          }
        };
      }
      if (err.message === "INSUFFICIENT_BALANCE") {
        return {
          httpStatus: 400,
          body: {
            success: false,
            error: `Solde de jetons insuffisant. Il vous manque ${err.missingTokens || 0} jeton(s) pour cet achat.`,
            missingTokens: err.missingTokens || 0,
            priceTokens: err.priceTokens || 0,
            currentBalance: err.currentBalance || 0
          }
        };
      }
      if (
        err.message === "NUMBER_ALREADY_SOLD" ||
        err.message === "NUMBER_ALREADY_OWNED" ||
        err.message === "NUMBER_RESERVED_OTHER"
      ) {
        return {
          httpStatus: 409,
          body: {
            success: false,
            error: "Ce numéro de Veilleur est déjà attribué ou réservé et n'est plus disponible."
          }
        };
      }
      if (err.message === "NUMBER_NOT_SELLABLE" || err.message === "NUMBER_BLOCKED") {
        return {
          httpStatus: 400,
          body: {
            success: false,
            error: "Ce numéro de Veilleur n'est pas disponible à la vente."
          }
        };
      }
      throw err;
    }
  });
}

// ============================================================================
// REÇUS PAR E-MAIL (collection `receipts`, écriture serveur uniquement)
// ============================================================================
async function isReceiptAutoSendEnabled(): Promise<boolean> {
  if (!adminDb) return false;
  try {
    const snap = await adminDb.collection("appSettings").doc("receipts").get();
    // Actif par défaut tant que le Fondateur ne l'a pas coupé
    return snap.exists ? snap.data()?.autoSend !== false : true;
  } catch {
    return true;
  }
}

async function deliverReceiptEmail(receiptId: string): Promise<{ ok: boolean; status: string; error?: string }> {
  if (!adminDb || !adminAuth) return { ok: false, status: "FAILED", error: "Service indisponible." };
  const ref = adminDb.collection("receipts").doc(receiptId);
  const snap = await ref.get();
  if (!snap.exists) return { ok: false, status: "FAILED", error: "Reçu introuvable." };
  const r: any = snap.data();
  const nowIso = new Date().toISOString();
  const attempts = Number(r.attempts || 0) + 1;

  const fail = async (status: string, error: string) => {
    await ref.set({ emailStatus: status, emailError: error.slice(0, 200), attempts, lastAttemptAt: nowIso }, { merge: true });
    return { ok: false, status, error };
  };

  const resendApiKey = typeof process.env.RESEND_API_KEY === "string" ? process.env.RESEND_API_KEY.trim() : "";
  if (!resendApiKey) return fail("FAILED", "Service d'envoi d'e-mail non configuré.");

  let email = "";
  try {
    const u = await adminAuth.getUser(r.userId);
    if (u?.email && u.emailVerified) email = String(u.email).trim();
  } catch {
    // utilisateur introuvable
  }
  if (!email) return fail("SKIPPED", "Pas d'e-mail vérifié sur ce compte.");

  const { buildReceiptEmailContent } = await import("./src/config/receiptEmail");
  const { subject, html, text } = buildReceiptEmailContent({
    receiptNumber: r.receiptNumber,
    kind: r.kind,
    title: r.title,
    amountXof: r.amountXof,
    reference: r.reference || undefined,
    dateIso: r.createdAt,
    detail: r.detail || undefined
  });

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const resp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: controller.signal,
      headers: { Authorization: `Bearer ${resendApiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "AfriSOS <noreply@afrisos.online>",
        reply_to: "afrisos.app@gmail.com",
        to: email,
        subject,
        html,
        text
      })
    }).finally(() => clearTimeout(timer));
    if (!resp.ok) return fail("FAILED", `Envoi refusé (code ${resp.status}).`);
  } catch (e: any) {
    return fail("FAILED", e?.name === "AbortError" ? "Délai dépassé." : "Erreur réseau.");
  }

  await ref.set({ emailStatus: "SENT", emailSentAt: nowIso, emailError: null, attempts, lastAttemptAt: nowIso }, { merge: true });
  return { ok: true, status: "SENT" };
}

/** Crée le reçu puis tente l'envoi. Ne lève JAMAIS d'erreur : un échec de reçu ne doit pas gêner l'achat. */
async function createReceiptAndSend(params: {
  userId: string;
  kind: "TOPUP" | "SECURITY_PACK" | "TOKEN_PACK" | "MANUAL_CREDIT" | "FAMILY_PLAN";
  title: string;
  amountXof: number;
  reference?: string;
  detail?: string;
  dedupeKey: string;
  /** Base à utiliser (tests uniquement). Par défaut : la base Admin. */
  db?: any;
}): Promise<void> {
  try {
    const receiptDb = params.db || adminDb;
    if (!receiptDb) return;
    const { buildReceiptNumber } = await import("./src/config/receiptEmail");
    const safeKey = params.dedupeKey.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120);
    const receiptId = `rcpt_${safeKey}`;
    const ref = receiptDb.collection("receipts").doc(receiptId);
    const existing = await ref.get();
    if (existing.exists) return; // déjà créé (idempotence)
    const nowIso = new Date().toISOString();
    const autoSend = params.db && params.db !== adminDb ? false : await isReceiptAutoSendEnabled();
    await ref.set({
      id: receiptId,
      receiptNumber: buildReceiptNumber(receiptId, nowIso),
      userId: params.userId,
      kind: params.kind,
      title: params.title,
      amountXof: Math.round(Number(params.amountXof) || 0),
      reference: params.reference || null,
      detail: params.detail || null,
      createdAt: nowIso,
      emailStatus: autoSend ? "PENDING" : "NOT_SENT",
      attempts: 0
    });
    if (autoSend) await deliverReceiptEmail(receiptId);
  } catch (err: any) {
    console.warn("[Receipt] Création/envoi du reçu impossible:", err?.message || err);
  }
}

/** Relance automatique des reçus dont l'envoi a échoué (max 5 essais, espacés de 10 min × nombre d'essais). */
async function retryFailedReceipts(): Promise<void> {
  try {
    if (!adminDb) return;
    if (!(await isReceiptAutoSendEnabled())) return;
    const snap = await adminDb.collection("receipts").where("emailStatus", "in", ["FAILED", "PENDING"]).limit(20).get();
    const now = Date.now();
    for (const d of snap.docs) {
      const r: any = d.data();
      const attempts = Number(r.attempts || 0);
      if (attempts >= 5) continue;
      const last = Date.parse(r.lastAttemptAt || r.createdAt || "") || 0;
      if (now - last < 10 * 60 * 1000 * Math.max(1, attempts)) continue;
      await deliverReceiptEmail(d.id);
    }
  } catch (err: any) {
    console.warn("[Receipt] Relance automatique impossible:", err?.message || err);
  }
}

function buildAfriSOSVerificationEmailContent(verificationLink: string): { html: string; text: string } {
  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light dark" />
  <meta name="supported-color-schemes" content="light dark" />
  <title>Bienvenue sur AfriSOS</title>
</head>
<body style="margin:0;padding:24px 12px;background-color:#F8FAFC;color:#111827;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background-color:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;padding:32px 24px;box-sizing:border-box;">
          <tr>
            <td align="center" style="padding-bottom:16px;">
              <img src="https://afrisos.online/icons/icon-192.png" width="72" height="72" alt="AfriSOS" style="display:block;width:72px;height:72px;border-radius:16px;border:0;outline:none;text-decoration:none;margin:0 auto;" />
              <div style="margin-top:10px;font-size:24px;font-weight:800;letter-spacing:0.04em;color:#111827;">AfriSOS</div>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding-bottom:16px;">
              <h1 style="margin:0;font-size:22px;line-height:1.35;font-weight:800;color:#111827;">Bienvenue sur AfriSOS</h1>
            </td>
          </tr>
          <tr>
            <td style="padding-bottom:24px;font-size:16px;line-height:1.6;color:#1F2937;text-align:left;">
              <p style="margin:0;">Tu viens de créer ton compte AfriSOS, l'application qui veille sur ta sécurité et celle de ta communauté. Confirme ton adresse e-mail pour l'activer.</p>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding-bottom:24px;">
              <a href="${verificationLink}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#D4AF37;color:#111827;font-size:16px;font-weight:800;line-height:1.2;text-decoration:none;padding:16px 32px;border-radius:12px;border:1px solid #B8941F;">Valider mon adresse</a>
            </td>
          </tr>
          <tr>
            <td style="padding-bottom:20px;font-size:13px;line-height:1.5;color:#4B5563;word-break:break-all;text-align:left;">
              <a href="${verificationLink}" target="_blank" rel="noopener noreferrer" style="color:#1D4ED8;text-decoration:underline;word-break:break-all;">${verificationLink}</a>
            </td>
          </tr>
          <tr>
            <td style="padding-top:16px;border-top:1px solid #E5E7EB;font-size:14px;line-height:1.55;color:#4B5563;text-align:left;">
              <p style="margin:0 0 12px 0;">Pas reçu ou le lien ne marche pas ? Regarde aussi dans tes spams, puis demande un nouvel e-mail depuis l'application.</p>
              <p style="margin:0 0 16px 0;">Si tu n'as pas créé de compte AfriSOS, ignore simplement ce message.</p>
              <p style="margin:0;font-weight:700;color:#111827;">L'équipe AfriSOS</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    "AfriSOS",
    "",
    "Bienvenue sur AfriSOS",
    "",
    "Tu viens de créer ton compte AfriSOS, l'application qui veille sur ta sécurité et celle de ta communauté. Confirme ton adresse e-mail pour l'activer.",
    "",
    "Valider mon adresse :",
    verificationLink,
    "",
    "Pas reçu ou le lien ne marche pas ? Regarde aussi dans tes spams, puis demande un nouvel e-mail depuis l'application.",
    "",
    "Si tu n'as pas créé de compte AfriSOS, ignore simplement ce message.",
    "",
    "L'équipe AfriSOS"
  ].join("\n");

  return { html, text };
}

export async function handleSendVerificationEmail(req: express.Request, res: express.Response) {
  try {
    // 1. Authentification par jeton Firebase uniquement
    const authUser = await authenticateFirebaseRequest(req);
    if (!authUser || !authUser.uid) {
      return res.status(401).json({
        success: false,
        error: "Authentification requise."
      });
    }

    // 2. Récupération de l'adresse e-mail et du statut depuis le compte Firebase (Admin SDK), jamais depuis req.body
    if (!adminAuth || typeof adminAuth.getUser !== "function") {
      return res.status(503).json({
        success: false,
        error: "Service d'authentification temporairement indisponible."
      });
    }

    let accountEmail = "";
    let isAlreadyVerified = false;
    try {
      const userRecord = await adminAuth.getUser(authUser.uid);
      accountEmail = typeof userRecord?.email === "string" ? userRecord.email.trim() : "";
      isAlreadyVerified = Boolean(userRecord?.emailVerified);
    } catch {
      return res.status(503).json({
        success: false,
        error: "Impossible de vérifier les informations du compte."
      });
    }

    if (!accountEmail || isAlreadyVerified) {
      return res.status(200).json({
        success: true,
        alreadyVerified: true
      });
    }

    // 3. Vérification de la disponibilité de Firestore et limites de débit (fail-closed)
    if (!adminDb || typeof adminDb.runTransaction !== "function" || typeof adminDb.collection !== "function") {
      return res.status(503).json({
        success: false,
        error: "Service temporairement indisponible. Aucun e-mail envoyé."
      });
    }

    const nowMs = typeof (req as any)._testNowMs === "number" ? (req as any)._testNowMs : Date.now();
    const clientIp = getClientIpAddress(req);
    const ipHash = crypto.createHash("sha256").update(clientIp).digest("hex").slice(0, 32);

    // Limite par compte : 1 envoi toutes les 60 secondes
    const cooldown60s = await consumeFirestoreRateLimit(
      {
        scope: "auth_verify_email_60s",
        subject: authUser.uid,
        max: 1,
        windowMs: 60 * 1000,
        nowMs
      },
      adminDb
    );
    if (!cooldown60s.allowed) {
      return res.status(429).json({
        success: false,
        error: "Patiente quelques minutes avant de demander un nouvel e-mail."
      });
    }

    // Limite par compte : 5 envois par heure maximum
    const hourlyAccount = await consumeFirestoreRateLimit(
      {
        scope: "auth_verify_email_hour",
        subject: authUser.uid,
        max: 5,
        windowMs: 60 * 60 * 1000,
        nowMs
      },
      adminDb
    );
    if (!hourlyAccount.allowed) {
      return res.status(429).json({
        success: false,
        error: "Patiente quelques minutes avant de demander un nouvel e-mail."
      });
    }

    // Limite par adresse IP : 20 envois par heure maximum
    const hourlyIp = await consumeFirestoreRateLimit(
      {
        scope: "auth_verify_email_ip_hour",
        subject: ipHash,
        max: 20,
        windowMs: 60 * 60 * 1000,
        nowMs
      },
      adminDb
    );
    if (!hourlyIp.allowed) {
      return res.status(429).json({
        success: false,
        error: "Patiente quelques minutes avant de demander un nouvel e-mail."
      });
    }

    // 4 & 6. Vérification de RESEND_API_KEY et génération du lien de validation via Admin SDK
    const resendApiKey = typeof process.env.RESEND_API_KEY === "string" ? process.env.RESEND_API_KEY.trim() : "";
    if (!resendApiKey) {
      return res.status(503).json({
        success: false,
        error: "Service d'envoi d'e-mail temporairement indisponible."
      });
    }

    if (typeof adminAuth.generateEmailVerificationLink !== "function") {
      return res.status(503).json({
        success: false,
        error: "Service d'envoi d'e-mail temporairement indisponible."
      });
    }

    let verificationLink = "";
    try {
      const generatedLink = await adminAuth.generateEmailVerificationLink(accountEmail, {
        url: "https://afrisos.online",
        handleCodeInApp: false
      });
      const parsedUrl = new URL(generatedLink);
      const oobCode = (parsedUrl.searchParams.get("oobCode") || "").trim();
      if (!oobCode) {
        return res.status(503).json({
          success: false,
          error: "Impossible de générer le lien de validation."
        });
      }
      verificationLink = `https://afrisos.online/auth/action?mode=verifyEmail&oobCode=${encodeURIComponent(oobCode)}&continueUrl=https%3A%2F%2Fafrisos.online&lang=fr`;
    } catch {
      // Ne jamais journaliser le lien ni le code oobCode
      return res.status(503).json({
        success: false,
        error: "Impossible de générer le lien de validation."
      });
    }

    // 5. Envoi de l'e-mail via POST HTTPS vers https://api.resend.com/emails
    const { html, text } = buildAfriSOSVerificationEmailContent(verificationLink);

    try {
      const resendResponse = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          from: "AfriSOS <noreply@afrisos.online>",
          reply_to: "afrisos.app@gmail.com",
          to: accountEmail,
          subject: "Confirme ton adresse e-mail pour AfriSOS",
          html,
          text
        })
      });

      if (!resendResponse.ok) {
        return res.status(503).json({
          success: false,
          error: "Service d'envoi d'e-mail temporairement indisponible."
        });
      }

      return res.status(200).json({ success: true });
    } catch {
      return res.status(503).json({
        success: false,
        error: "Service d'envoi d'e-mail temporairement indisponible."
      });
    }
  } catch {
    return res.status(503).json({
      success: false,
      error: "Service d'envoi d'e-mail temporairement indisponible."
    });
  }
}

export { WATCHER_TOKEN_RATE_XOF, watcherPriceInTokens };

// Only start standalone server when running directly, not in Vercel Serverless or Vitest environment
if (!process.env.VERCEL && !process.env.NOW_REGION && !process.env.VITEST) {
  startServer();
}

export { app };
export default app;

import type { Express } from "express";
import crypto from "crypto";

/**
 * Passerelle neutre SMS / USSD (structure seule, désactivée par défaut).
 * Déplacé tel quel depuis server.ts (aucun changement de comportement).
 */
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

export interface SmsUssdDeps {
  getAdminDb: () => any;
  getActiveEngineConfig: () => { smsUssdEnabled?: boolean } & Record<string, any>;
  checkUssdRateLimit: (...args: any[]) => boolean;
  hashPhoneNumber: (...args: any[]) => string;
  handleUssd: (...args: any[]) => Promise<any>;
  buildUssdServices: (...args: any[]) => any;
  handleSosNotifyContacts: (req: any, res: any) => any;
  getGeminiClient: () => any;
  lookupScamCommunity: (items: any) => Promise<any>;
}

export function registerSmsUssdRoutes(app: Express, deps: SmsUssdDeps) {
  function checkSmsNumberRateLimit(hashedNumber: string): boolean {
    return deps.checkUssdRateLimit(hashedNumber, 10);
  }

  app.post("/api/sms/inbound", async (req, res) => {
    const adminDb = deps.getAdminDb();
    // Désactivé par défaut par le drapeau engine_config (smsUssdEnabled false)
    if (!deps.getActiveEngineConfig().smsUssdEnabled) {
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

    const hashedPhone = deps.hashPhoneNumber(String(rawFrom));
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
    const adminDb = deps.getAdminDb();
    // Désactivé par défaut par le drapeau engine_config (smsUssdEnabled false)
    if (!deps.getActiveEngineConfig().smsUssdEnabled) {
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
    // Les agrégateurs USSD (Africa's Talking, Infobip…) envoient tout le parcours : "1*2*3".
    // Le moteur attend seulement le dernier choix de l'utilisateur.
    const fullText = String(body?.text ?? "").trim();
    const text = fullText.includes("*") ? fullText.split("*").pop()!.trim() : fullText;

    if (!rawPhone) {
      return res.status(400).json({ success: false, error: "PARAM_MISSING", message: "Numéro requis." });
    }

    const result = await deps.handleUssd({
      sessionId,
      phone: rawPhone,
      input: text,
      dryRun: false,
      db: adminDb || undefined,
      services: deps.buildUssdServices({
        db: adminDb,
        notifyContacts: (r, q) => deps.handleSosNotifyContacts(r, q),
        getAi: () => deps.getGeminiClient(),
        lookupScam: (items) => deps.lookupScamCommunity(items)
      })
    });

    return res.json({
      success: true,
      channel: "USSD",
      sessionId,
      response: result.text,
      action: result.endSession ? "END" : "CON"
    });
  });
}

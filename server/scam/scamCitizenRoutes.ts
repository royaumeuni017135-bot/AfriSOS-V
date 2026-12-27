import type { Express } from "express";
import { checkLinkIntel } from "./linkIntel";
import { analyzeScamInput, canonicalScamValue, levelFromScore, summaryFor } from "../../src/shared/scamEngine";

/**
 * Chasseur d'arnaques côté citoyen : « arnaque du moment », vérification d'un message/numéro/lien, signalement.
 * Déplacé tel quel depuis server.ts (aucun changement de comportement).
 */
export interface ScamCitizenDeps {
  getAdminDb: () => any;
  authenticateFirebaseRequest: (req: any) => Promise<any>;
  consumeFirestoreRateLimit: (...args: any[]) => Promise<any>;
  lookupScamCommunity: (items: Array<{ type: string; value: string }>) => Promise<any>;
  rejectIfEmailUnverified: (...args: any[]) => any;
  checkScamGlobalRateLimit: (uid: string) => boolean;
  hashScamValue: (val: string) => string;
  ALLOWED_SCAM_TYPES: Set<string>;
}

/** Arnaque du moment + vérification (2 routes). */
export function registerScamCheckRoutes(app: Express, deps: ScamCitizenDeps) {
  /** « Arnaque du moment » : catégories les plus signalées (validées par AfriSOS) ces 30 derniers jours. Chiffres réels uniquement. */
  let scamTrendingCache: { at: number; value: Array<{ category: string; count: number }> } | null = null;
  app.get("/api/scam/trending", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const authUser = (req as any)._testAuthUser || (await deps.authenticateFirebaseRequest(req));
    if (!authUser) return res.status(401).json({ success: false, error: "UNAUTHORIZED" });
    try {
      if (scamTrendingCache && Date.now() - scamTrendingCache.at < 10 * 60 * 1000) {
        return res.json({ success: true, trending: scamTrendingCache.value, days: 30 });
      }
      const counts = new Map<string, number>();
      if (adminDb) {
        const snap = await adminDb.collection("scamReports").where("status", "==", "VALIDATED").limit(500).get();
        const since = Date.now() - 30 * 86400000;
        snap.docs.forEach(d => {
          const data: any = d.data();
          const t = data.createdAt ? new Date(data.createdAt).getTime() : 0;
          if (!data.category || !(t >= since)) return;
          counts.set(String(data.category), (counts.get(String(data.category)) || 0) + 1);
        });
      }
      const value = Array.from(counts.entries()).map(([category, count]) => ({ category, count })).sort((a, b) => b.count - a.count).slice(0, 3);
      scamTrendingCache = { at: Date.now(), value };
      return res.json({ success: true, trending: value, days: 30 });
    } catch (err: any) {
      console.error("[scam/trending]", err?.message || err);
      return res.json({ success: true, trending: [], days: 30 });
    }
  });

  /** Vérifie un message, un numéro ou un lien : moteur de règles + signalements de la communauté. */
  app.post("/api/scam/check", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const authUser = (req as any)._testAuthUser || (await deps.authenticateFirebaseRequest(req));
    if (!authUser) {
      return res.status(401).json({ success: false, error: "UNAUTHORIZED", message: "Authentification requise." });
    }
    const input = String(req.body?.input ?? "").trim();
    if (!input) {
      return res.status(400).json({ success: false, error: "INVALID_REQUEST", message: "Collez un message, un numéro ou un lien à vérifier." });
    }
    if (input.length > 2000) {
      return res.status(400).json({ success: false, error: "INPUT_TOO_LONG", message: "Texte trop long (2000 caractères maximum)." });
    }
    try {
      const rl = await deps.consumeFirestoreRateLimit({ scope: "scam_check_user", subject: authUser.uid, max: 40, windowMs: 60 * 60 * 1000 } as any);
      if (!rl.allowed) {
        return res.status(429).json({ success: false, error: "RATE_LIMITED", message: "Trop de vérifications. Réessayez dans un moment." });
      }
    } catch {
      return res.status(503).json({ success: false, error: "RATE_LIMIT_UNAVAILABLE", message: "Vérification anti-abus indisponible." });
    }

    const analysis = analyzeScamInput(input);
    const items: Array<{ type: string; value: string }> = [
      ...analysis.phones.map(v => ({ type: "NUMERO", value: v })),
      ...analysis.urls.map(v => ({ type: "LIEN", value: v })),
    ];
    if (items.length === 0 && input.length <= 200) items.push({ type: "AUTRE", value: input });

    let community = { validated: 0, pending: 0, categories: [] as string[], firstDate: null as string | null, lastDate: null as string | null };
    try {
      community = await deps.lookupScamCommunity(items);
    } catch (err: any) {
      console.error("[scam/check] lookup", err?.message || err);
    }

    let score = analysis.score;
    const signals = [...analysis.signals];
    let intelSources: Array<{ name: string; status: string }> = [];
    try {
      const intel = await checkLinkIntel(analysis.urls);
      intelSources = intel.sources;
      for (const sg of intel.signals) {
        signals.push(sg);
        score = Math.min(100, score + sg.weight);
      }
    } catch (err: any) {
      console.error("[scam/check] intel", err?.message || err);
    }
    if (community.validated > 0) {
      signals.push({ id: "community_validated", label: `Signalé ${community.validated} fois par la communauté et validé par AfriSOS`, weight: 60 });
      score = Math.max(score, 85);
    } else if (community.pending > 0) {
      // Non vérifié : on l'affiche, mais cela ne change PAS le niveau (protège un numéro honnête contre de faux signalements)
      signals.push({ id: "community_pending", label: `Signalé par ${community.pending} personne(s), pas encore vérifié par AfriSOS (cela n'augmente pas le niveau)`, weight: 0 });
    }
    const level = levelFromScore(score);
    return res.json({
      success: true,
      level,
      score,
      signals,
      phones: analysis.phones,
      urls: analysis.urls,
      advice: analysis.advice,
      summary: summaryFor(level, signals),
      community,
      sources: intelSources,
      disclaimer: "Résultat indicatif : il décrit des signaux observables et ne désigne personne comme coupable. Le texte analysé n'est pas conservé.",
    });
  });
}

/** Signalement d'une arnaque (1 route). */
export function registerScamReportRoute(app: Express, deps: ScamCitizenDeps) {
  app.post("/api/scam/report", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const authUser = (req as any)._testAuthUser || (await deps.authenticateFirebaseRequest(req));
    if (!authUser) {
      return res.status(401).json({ success: false, error: "UNAUTHORIZED", message: "Authentification requise." });
    }
    if (deps.rejectIfEmailUnverified(res, authUser)) return;
    const { type, valeur, category, description } = req.body || {};
    if (!type || !valeur) {
      return res.status(400).json({ success: false, error: "INVALID_REQUEST", message: "Type et valeur requis." });
    }

    const normType = String(type).trim().toUpperCase();
    if (!deps.ALLOWED_SCAM_TYPES.has(normType)) {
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
    if (!deps.checkScamGlobalRateLimit(authUser.uid)) {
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

    const normVal = canonicalScamValue(normType, valStr);
    const hash = deps.hashScamValue(normVal);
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
}

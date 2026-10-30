import type { Request, Response } from 'express';

// Limiteur de débit en mémoire par UID : max 5 requêtes par minute
export const alertEvalRateLimits = new Map<string, { count: number; resetAt: number }>();

export function clearAlertEvalRateLimits(): void {
  alertEvalRateLimits.clear();
}

export interface EvaluateIncidentDeps {
  auth?: {
    verifyIdToken: (token: string, checkRevoked?: boolean) => Promise<{ uid: string; [key: string]: any }>;
  };
  db?: {
    collection: (name: string) => {
      doc: (id: string) => {
        get: () => Promise<{ exists: boolean; data: () => any }>;
        set: (data: any, options?: { merge: boolean }) => Promise<any>;
      };
    };
  };
}

/**
 * Traite l'évaluation sécurisée d'un incident et la génération de l'alerte correspondante côté serveur.
 * Exigences de sécurité AfriSOS :
 * (a) Exige un jeton Firebase valide (401 si absent ou invalide)
 * (b) N'accepte qu'un identifiant d'incident (incidentId), relit l'incident dans Firestore côté serveur,
 *     vérifie que l'auteur est bien l'utilisateur authentifié (403 si usurpation), recalcule l'alerte
 * (c) Refuse tout champ envoyé par le client qui n'est pas un incidentId (400 si objet alert forgé ou autres champs)
 * (d) Limite de débit par utilisateur (429 si > 5 req/min)
 * (e) Journalise les erreurs côté serveur (sans bloquer le client)
 */
export async function handleEvaluateIncidentRequest(
  req: Request | { headers?: Record<string, string | undefined>; body?: any },
  res: Response | { status: (code: number) => any; json: (data: any) => any },
  deps?: EvaluateIncidentDeps
): Promise<any> {
  try {
    const authService = deps?.auth;
    const dbService = deps?.db;

    // (a) Exige un jeton Firebase valide
    const authHeader = req.headers?.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, error: "Jeton d'authentification manquant." });
    }
    const token = authHeader.substring(7).trim();
    if (!token) {
      return res.status(401).json({ success: false, error: "Jeton d'authentification vide." });
    }

    let uid: string;
    try {
      if (!authService) {
        throw new Error('Service d\'authentification Firebase non disponible.');
      }
      const decoded = await authService.verifyIdToken(token);
      if (!decoded || !decoded.uid) {
        return res.status(401).json({ success: false, error: "Jeton d'authentification invalide." });
      }
      uid = decoded.uid;
    } catch (authErr: any) {
      console.warn('[POST /api/alerts/evaluate-incident] Échec vérification jeton:', authErr?.message || authErr);
      return res.status(401).json({ success: false, error: "Jeton d'authentification invalide ou expiré." });
    }

    // (d) Limite de débit par utilisateur : max 5 évaluations par minute
    const nowMs = Date.now();
    const userLimit = alertEvalRateLimits.get(uid);
    if (userLimit && userLimit.resetAt > nowMs) {
      if (userLimit.count >= 5) {
        console.warn(`[POST /api/alerts/evaluate-incident] Débit dépassé pour UID: ${uid}`);
        return res.status(429).json({
          success: false,
          error: "Trop de requêtes. Veuillez patienter avant de renouveler l'évaluation d'un incident."
        });
      }
      userLimit.count += 1;
    } else {
      alertEvalRateLimits.set(uid, { count: 1, resetAt: nowMs + 60000 });
    }

    // (c) Refuse tout champ envoyé par le client qui n'est pas un incidentId
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({ success: false, error: 'Corps de requête invalide : un objet JSON est attendu.' });
    }

    const bodyKeys = Object.keys(req.body);
    const disallowedKeys = bodyKeys.filter(k => k !== 'incidentId');
    if (disallowedKeys.length > 0) {
      console.warn(`[POST /api/alerts/evaluate-incident] Refus : champs non autorisés détectés : ${disallowedKeys.join(', ')}`);
      return res.status(400).json({
        success: false,
        error: `Champs non autorisés détectés : [${disallowedKeys.join(', ')}]. Seul 'incidentId' est accepté.`
      });
    }

    const { incidentId } = req.body;
    if (!incidentId || typeof incidentId !== 'string' || !incidentId.trim()) {
      return res.status(400).json({ success: false, error: "Le champ 'incidentId' est requis et doit être une chaîne non vide." });
    }

    // (b) Relit l'incident dans Firestore côté serveur (Admin SDK)
    if (!dbService) {
      console.error('[POST /api/alerts/evaluate-incident] Base Firestore non disponible.');
      return res.status(503).json({ success: false, error: 'Base de données non disponible.' });
    }

    const cleanIncidentId = incidentId.trim();
    const incidentSnap = await dbService.collection('incidents').doc(cleanIncidentId).get();
    if (!incidentSnap.exists) {
      console.warn(`[POST /api/alerts/evaluate-incident] Incident introuvable: ${cleanIncidentId}`);
      return res.status(404).json({ success: false, error: `Incident introuvable : ${cleanIncidentId}` });
    }

    const incidentData = incidentSnap.data() || {};

    // Vérifie que l'auteur est bien l'utilisateur authentifié
    if (incidentData.authorId !== uid) {
      console.warn(`[POST /api/alerts/evaluate-incident] Refus 403 : UID jeton '${uid}' != authorId incident '${incidentData.authorId}'`);
      return res.status(403).json({ success: false, error: "Accès refusé : vous n'êtes pas l'auteur de cet incident." });
    }

    // Recalcule l'alerte côté serveur
    const isCritical = incidentData.severity === 'critique';
    const isSevere = incidentData.severity === 'grave';
    const alertStatus = (isCritical || isSevere) ? 'ACTIVE' : 'PENDING_REVIEW';
    const riskScore = isCritical ? 90 : (isSevere ? 70 : 45);
    const confidenceScore = isCritical ? 75 : 50;
    const radius = isCritical ? 400 : 300;
    const generatedAlertId = `alert_${cleanIncidentId}`;

    const location = incidentData.location || {
      lat: 5.359952,
      lng: -4.008256,
      addressName: 'Abidjan',
      city: 'Abidjan'
    };

    const nowIso = new Date().toISOString();
    const alertPayload = {
      alertId: generatedAlertId,
      type: incidentData.type || 'autre',
      severity: isCritical ? 'critique' : (isSevere ? 'grave' : 'modere'),
      status: alertStatus,
      title: isCritical
        ? `🚨 ALERTE CRITIQUE : ${incidentData.title || 'Incident grave'}`
        : `⚠️ ALERTE AFRI-SOS : ${incidentData.title || 'Signalement communautaire'}`,
      description: incidentData.description || '',
      sourceEventIds: [cleanIncidentId],
      sourceClusterIds: [],
      riskScore,
      confidenceScore,
      radius,
      acknowledgedCount: 0,
      createdAt: incidentData.createdAt || nowIso,
      updatedAt: nowIso,
      expiresAt: new Date(Date.now() + 4 * 3600000).toISOString(),
      createdBy: uid,
      engineVersion: 'AFRISOS_INTELLIGENCE_2.2',
      simulation: false,
      location: {
        lat: location.lat ?? 5.359952,
        lng: location.lng ?? -4.008256,
        city: location.city || 'Abidjan',
        district: location.district || '',
        addressName: location.addressName || ''
      },
      latitude: location.lat ?? 5.359952,
      longitude: location.lng ?? -4.008256,
      city: location.city || 'Abidjan',
      district: location.district || '',
      addressName: location.addressName || ''
    };

    // Refuse d'écraser une alerte existante
    const existingAlertSnap = await dbService.collection('alerts').doc(generatedAlertId).get();
    if (existingAlertSnap.exists) {
      console.warn(`[POST /api/alerts/evaluate-incident] Alerte déjà existante pour ${cleanIncidentId} : écrasement refusé (409)`);
      return res.status(409).json({ success: false, error: "Une alerte existe déjà pour cet incident." });
    }

    await dbService.collection('alerts').doc(generatedAlertId).set(alertPayload, { merge: true });
    console.log(`[POST /api/alerts/evaluate-incident] Alerte ${generatedAlertId} créée avec succès pour incident ${cleanIncidentId} par UID ${uid}`);

    return res.json({
      success: true,
      alertId: generatedAlertId
    });
  } catch (err: any) {
    // (e) Journalise les erreurs côté serveur (sans bloquer le formulaire)
    console.error('[POST /api/alerts/evaluate-incident] Erreur serveur lors de l\'évaluation:', err?.message || err);
    return res.status(500).json({ success: false, error: "Erreur serveur lors de l'évaluation de l'incident." });
  }
}

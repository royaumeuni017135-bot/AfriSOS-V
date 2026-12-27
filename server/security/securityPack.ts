import type { Express } from "express";
import { publicErrorMessage } from "./publicError";

/**
 * Pack Sécurité : catalogue, réglages Fondateur, achat, essai, limites effectives, SMS personnalisés.
 * Déplacé tel quel depuis server.ts (aucun changement de comportement).
 */
export interface SecurityPackDeps {
  getAdminDb: () => any;
  authenticateFirebaseRequest: (req: any) => Promise<any>;
  rejectIfEmailUnverified: (res: any, authUser: any, customMessage?: string) => boolean;
  verifySupremeFounder: (req: any) => Promise<any>;
  assertModuleOperationalForCitizen: (...args: any[]) => Promise<any>;
  createReceiptAndSend: (...args: any[]) => any;
}

export function registerSecurityPackRoutes(app: Express, deps: SecurityPackDeps) {
  const authenticateFirebaseRequest = (...a: any[]): any => (deps.authenticateFirebaseRequest as any)(...a);
  const rejectIfEmailUnverified = (...a: any[]): any => (deps.rejectIfEmailUnverified as any)(...a);
  const verifySupremeFounder = (...a: any[]): any => (deps.verifySupremeFounder as any)(...a);
  const assertModuleOperationalForCitizen = (...a: any[]): any => (deps.assertModuleOperationalForCitizen as any)(...a);
  const createReceiptAndSend = (...a: any[]): any => (deps.createReceiptAndSend as any)(...a);

  // ============================================================================
  // PACK SÉCURITÉ (securityPacks, securitySettings/main, entitlements/securityPack)
  // ============================================================================

  // 1. GET /api/security-packs : publique ; renvoie { packs (actifs, triés par sortOrder), settings }
  app.get("/api/security-packs", async (req, res) => {
    try {
      const { DEFAULT_SECURITY_PACKS, DEFAULT_SECURITY_SETTINGS } = await import("../../src/config/securityPacks");
      if (!deps.getAdminDb()) {
        return res.json({
          success: true,
          packs: DEFAULT_SECURITY_PACKS.filter(p => p.active !== false).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
          settings: DEFAULT_SECURITY_SETTINGS
        });
      }

      const [snap, settingsSnap] = await Promise.all([
        deps.getAdminDb().collection("securityPacks").get(),
        deps.getAdminDb().collection("securitySettings").doc("main").get()
      ]);

      const nowIso = new Date().toISOString();
      let settingsData: any = DEFAULT_SECURITY_SETTINGS;

      if (!settingsSnap.exists) {
        settingsData = {
          ...DEFAULT_SECURITY_SETTINGS,
          updatedAt: nowIso,
          updatedBy: "SYSTEM_DEFAULT"
        };
        await deps.getAdminDb().collection("securitySettings").doc("main").set(settingsData, { merge: true });
      } else {
        const rawSettings = settingsSnap.data() || {};
        settingsData = {
          freeDailySosSmsLimit: Number.isInteger(Number(rawSettings.freeDailySosSmsLimit))
            ? Number(rawSettings.freeDailySosSmsLimit)
            : DEFAULT_SECURITY_SETTINGS.freeDailySosSmsLimit,
          freeMaxAutoContacts: Number.isInteger(Number(rawSettings.freeMaxAutoContacts))
            ? Number(rawSettings.freeMaxAutoContacts)
            : DEFAULT_SECURITY_SETTINGS.freeMaxAutoContacts,
          smsUnitPriceXof: Number(rawSettings.smsUnitPriceXof) > 0 ? Number(rawSettings.smsUnitPriceXof) : (DEFAULT_SECURITY_SETTINGS.smsUnitPriceXof || 15),
          trialEnabled: rawSettings.trialEnabled === true,
          trialDays: Number.isInteger(Number(rawSettings.trialDays)) ? Number(rawSettings.trialDays) : 7,
          trialCampaignId: typeof rawSettings.trialCampaignId === "string" ? rawSettings.trialCampaignId : "",
          updatedAt: rawSettings.updatedAt || nowIso,
          updatedBy: rawSettings.updatedBy || "SYSTEM_DEFAULT"
        };
      }

      if (snap.empty) {
        const batch = deps.getAdminDb().batch();
        const seededPacks: any[] = [];
        for (const pack of DEFAULT_SECURITY_PACKS) {
          const item = {
            ...pack,
            updatedAt: nowIso,
            updatedBy: "SYSTEM_DEFAULT"
          };
          batch.set(deps.getAdminDb().collection("securityPacks").doc(pack.id), item);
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

      // Mise à jour unique (V2) : limites par jour des packs par défaut (5 / 8 / 10 / 12), totaux de SMS calculés au prix du SMS, offre gratuite à 2 par jour.
      let freshSnap: any = null;
      try {
        const rawForMigration = settingsSnap.exists ? (settingsSnap.data() || {}) : {};
        if (rawForMigration.smsPricingV2 !== true) {
          const { PACK_DEFAULT_DAILY_LIMITS, smsTotalForPack } = await import("../../src/config/securityPacks");
          const unit = Number(settingsData.smsUnitPriceXof) > 0 ? Number(settingsData.smsUnitPriceXof) : 15;
          const migBatch = deps.getAdminDb().batch();
          snap.docs.forEach((d: any) => {
            if (PACK_DEFAULT_DAILY_LIMITS[d.id]) {
              migBatch.set(d.ref, {
                dailySosSmsLimit: PACK_DEFAULT_DAILY_LIMITS[d.id],
                totalSmsCap: smsTotalForPack(d.id, Number(d.data()?.priceXof) || 0, unit),
                updatedAt: nowIso,
                updatedBy: "SYSTEM_SMS_PRICING_V2"
              }, { merge: true });
            }
          });
          migBatch.set(deps.getAdminDb().collection("securitySettings").doc("main"), {
            smsPricingV2: true,
            smsUnitPriceXof: unit,
            freeDailySosSmsLimit: 2,
            updatedAt: nowIso
          }, { merge: true });
          await migBatch.commit();
          settingsData.freeDailySosSmsLimit = 2;
          freshSnap = await deps.getAdminDb().collection("securityPacks").get();
        }
      } catch (migErr) {
        console.warn("[Security Packs] Migration SMS V2 impossible :", migErr);
      }

      // Ajout unique du « Pack Essentiel » (500 F, inactif) dans une base déjà remplie.
      // Le marqueur évite de le recréer si le Fondateur le supprime plus tard.
      try {
        const alreadySeeded = (settingsSnap.exists ? (settingsSnap.data() || {}) : {}).starterPackSeeded === true;
        if (!alreadySeeded) {
          const hasStarter = snap.docs.some((d: any) => d.id === "sec_starter");
          if (!hasStarter) {
            const starter = DEFAULT_SECURITY_PACKS.find((p) => p.id === "sec_starter");
            if (starter) {
              await deps.getAdminDb().collection("securityPacks").doc("sec_starter").set({ ...starter, updatedAt: nowIso, updatedBy: "SYSTEM_DEFAULT" });
            }
          }
          await deps.getAdminDb().collection("securitySettings").doc("main").set({ starterPackSeeded: true }, { merge: true });
        }
      } catch (seedErr) {
        console.warn("[Security Packs] Ajout du pack Essentiel impossible :", seedErr);
      }

      const packs: any[] = [];
      (freshSnap || snap).forEach((docSnap: any) => {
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
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur lors de la lecture des packs de sécurité.") });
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
      if (!deps.getAdminDb()) {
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
        sortOrder,
        totalSmsCap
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

      // Plafond total de SMS serveur du pack (0 / vide = pas de plafond)
      const numTotalSmsCap = (totalSmsCap === undefined || totalSmsCap === null || totalSmsCap === "") ? 0 : Number(totalSmsCap);
      if (!Number.isInteger(numTotalSmsCap) || numTotalSmsCap < 0 || numTotalSmsCap > 100000) {
        return res.status(400).json({ success: false, error: "totalSmsCap doit être un entier compris entre 0 et 100000 (0 = sans plafond)." });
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
        totalSmsCap: numTotalSmsCap,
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

      await deps.getAdminDb().collection("securityPacks").doc(cleanId).set(packData, { merge: true });

      const auditRef = deps.getAdminDb().collection("adminAuditLogs").doc();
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
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur lors de la sauvegarde du Pack Sécurité.") });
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
      if (!deps.getAdminDb()) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const { id } = req.body || {};
      const cleanId = String(id || "").trim();
      if (!cleanId) {
        return res.status(400).json({ success: false, error: "id du pack requis." });
      }

      const nowIso = new Date().toISOString();
      await deps.getAdminDb().collection("securityPacks").doc(cleanId).delete();

      const auditRef = deps.getAdminDb().collection("adminAuditLogs").doc();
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
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur lors de la suppression du pack.") });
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
      if (!deps.getAdminDb()) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const { freeDailySosSmsLimit, freeMaxAutoContacts, smsUnitPriceXof } = req.body || {};
      const hasUnitPrice = smsUnitPriceXof !== undefined && smsUnitPriceXof !== null && smsUnitPriceXof !== "";
      const numUnitPrice = Number(smsUnitPriceXof);
      if (hasUnitPrice && (!Number.isInteger(numUnitPrice) || numUnitPrice < 5 || numUnitPrice > 200)) {
        return res.status(400).json({ success: false, error: "Le prix d'un SMS doit être un entier compris entre 5 et 200 F." });
      }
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
      const settingsData: Record<string, any> = {
        freeDailySosSmsLimit: numDaily,
        freeMaxAutoContacts: numContacts,
        updatedAt: nowIso,
        updatedBy: auth.uid || "SUPREME_FOUNDER"
      };
      let recalculatedPacks = 0;
      if (hasUnitPrice) {
        const prevSnap = await deps.getAdminDb().collection("securitySettings").doc("main").get();
        const prevUnit = Number(prevSnap.exists ? prevSnap.data()?.smsUnitPriceXof : 0) || 15;
        settingsData.smsUnitPriceXof = numUnitPrice;
        // Le prix du SMS change : les totaux de SMS de tous les packs sont recalculés (jamais au-dessus de ce qui a été payé).
        if (numUnitPrice !== prevUnit) {
          const { smsTotalForPack } = await import("../../src/config/securityPacks");
          const packsSnap = await deps.getAdminDb().collection("securityPacks").get();
          const recalcBatch = deps.getAdminDb().batch();
          packsSnap.docs.forEach((d: any) => {
            recalcBatch.set(d.ref, { totalSmsCap: smsTotalForPack(d.id, Number(d.data()?.priceXof) || 0, numUnitPrice), updatedAt: nowIso, updatedBy: auth.uid || "SUPREME_FOUNDER" }, { merge: true });
            recalculatedPacks += 1;
          });
          await recalcBatch.commit();
        }
      }

      await deps.getAdminDb().collection("securitySettings").doc("main").set(settingsData, { merge: true });

      const auditRef = deps.getAdminDb().collection("adminAuditLogs").doc();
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
        recalculatedPacks,
        message: recalculatedPacks > 0
          ? `Paramètres enregistrés. Les totaux de SMS de ${recalculatedPacks} pack(s) ont été recalculés au prix de ${numUnitPrice} F le SMS.`
          : "Paramètres de l'offre gratuite enregistrés avec succès."
      });
    } catch (err: any) {
      console.error("[Admin Security Settings Update Error]:", err);
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur lors de la mise à jour des paramètres.") });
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
      if (!deps.getAdminDb()) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }
      const { TRIAL_MIN_DAYS, TRIAL_MAX_DAYS } = await import("../../src/config/securityPacks");
      const { trialEnabled, trialDays, newCampaign } = req.body || {};
      const days = Number(trialDays);
      if (typeof trialEnabled !== "boolean") {
        return res.status(400).json({ success: false, error: "trialEnabled doit être vrai ou faux." });
      }
      if (!Number.isInteger(days) || days < TRIAL_MIN_DAYS || days > TRIAL_MAX_DAYS) {
        return res.status(400).json({ success: false, error: `La durée de l'essai doit être un entier entre ${TRIAL_MIN_DAYS} et ${TRIAL_MAX_DAYS} jours.` });
      }

      const nowIso = new Date().toISOString();
      const currentSnap = await deps.getAdminDb().collection("securitySettings").doc("main").get();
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
      await deps.getAdminDb().collection("securitySettings").doc("main").set(data, { merge: true });

      const auditRef = deps.getAdminDb().collection("adminAuditLogs").doc();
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
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur lors de la mise à jour de l'essai gratuit.") });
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
      if (!deps.getAdminDb()) {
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
      } = await import("../../src/config/securityPacks");

      const uid = authUser.uid;
      const entRef = deps.getAdminDb().collection("users").doc(uid).collection("entitlements").doc("securityPack");
      const trialRef = deps.getAdminDb().collection("users").doc(uid).collection("entitlements").doc("securityTrial");
      const settingsRef = deps.getAdminDb().collection("securitySettings").doc("main");

      const result = await deps.getAdminDb().runTransaction(async (tx: any) => {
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
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur lors de l'activation de l'essai gratuit.") });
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
      } = await import("../../src/config/securityPacks");

      const utcDateStr = getUtcDateString(new Date());
      if (!deps.getAdminDb()) {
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
        deps.getAdminDb().collection("users").doc(authUser.uid).collection("entitlements").doc("securityPack").get(),
        deps.getAdminDb().collection("securitySettings").doc("main").get(),
        deps.getAdminDb().collection("sosNotifyCounters").doc(`${authUser.uid}_${utcDateStr}`).get(),
        deps.getAdminDb().collection("users").doc(authUser.uid).collection("entitlements").doc("securityTrial").get()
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
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur lors de la lecture de l'abonnement Pack Sécurité.") });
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
      if (!deps.getAdminDb()) {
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

      const spCfg = await import("../../src/config/securityPacks");
      const { evaluateSecurityPackPurchaseTx } = spCfg;
      const uid = authUser.uid;
      const nowDate = new Date();
      const nowIso = nowDate.toISOString();

      // Pack SMS sur mesure : le prix est toujours recalculé côté serveur (jamais celui du client).
      let customPackData: any = null;
      if (cleanPackId === spCfg.CUSTOM_SMS_PACK_ID) {
        const smsCount = Math.floor(Number(req.body?.customSms?.smsCount));
        const days = Math.floor(Number(req.body?.customSms?.days));
        if (!Number.isInteger(smsCount) || smsCount < spCfg.CUSTOM_SMS_MIN || smsCount > spCfg.CUSTOM_SMS_MAX) {
          return res.status(400).json({ success: false, error: `Nombre de SMS : entre ${spCfg.CUSTOM_SMS_MIN} et ${spCfg.CUSTOM_SMS_MAX}.` });
        }
        if (!Number.isInteger(days) || days < spCfg.CUSTOM_SMS_MIN_DAYS || days > spCfg.CUSTOM_SMS_MAX_DAYS) {
          return res.status(400).json({ success: false, error: `Durée : entre ${spCfg.CUSTOM_SMS_MIN_DAYS} et ${spCfg.CUSTOM_SMS_MAX_DAYS} jours.` });
        }
        const unitSnap = await deps.getAdminDb().collection("securitySettings").doc("main").get().catch(() => null);
        const unitPrice = Number(unitSnap && unitSnap.exists ? unitSnap.data()?.smsUnitPriceXof : 0) || spCfg.SMS_REF_UNIT_PRICE_XOF;
        const quote = spCfg.quoteCustomSmsPack(smsCount, unitPrice, days);
        customPackData = {
          id: spCfg.CUSTOM_SMS_PACK_ID,
          label: `Pack SMS sur mesure (${smsCount} SMS)`,
          priceXof: quote.priceXof,
          durationDays: days,
          dailySosSmsLimit: spCfg.customSmsDailyLimit(smsCount, days),
          maxAutoContacts: 5,
          totalSmsCap: smsCount,
          active: true,
          sortOrder: 99
        };
      }

      const packRef = deps.getAdminDb().collection("securityPacks").doc(cleanPackId);
      const idempotencyRef = deps.getAdminDb().collection("idempotencyKeys").doc(`secpack_buy_${uid}_${cleanIdempotencyKey}`);
      const canonicalCreditRef = deps.getAdminDb().collection("creditAccounts").doc(uid);
      const legacyCreditRef = deps.getAdminDb().collection("users").doc(uid).collection("creditAccount").doc("main");
      const entitlementRef = deps.getAdminDb().collection("users").doc(uid).collection("entitlements").doc("securityPack");
      const creditLedgerRef = deps.getAdminDb().collection("creditLedger").doc();

      const txResult = await deps.getAdminDb().runTransaction(async (transaction) => {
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
          packData: customPackData || (packSnap.exists ? { id: packSnap.id, ...(packSnap.data() as any) } : null),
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
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur lors de l'achat du Pack Sécurité.") });
    }
  });
}

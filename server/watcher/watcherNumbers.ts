import type { Express } from "express";
import webpush from "web-push";
import { CANONICAL_DEFAULT_MODULES } from "../../src/config/defaultModules";
import {
  DEFAULT_SELLABLE_WATCHER_NUMBERS,
  DEFAULT_WATCHER_CATEGORY_PRICES,
  isForbiddenWatcherNumber,
  normalizeWatcherNumber,
  isEligibleWatcherNumber,
  sanitizeCatalogForPublic
} from "../../src/config/watcherNumbersConfig";
import type {
  WatcherNumberCategory,
  WatcherNumberConfig,
  WatcherNumberStatus,
  WatcherNumberRequest
} from "../../src/config/watcherNumbersConfig";
import { publicErrorMessage } from "../security/publicError";

/**
 * Numéros de Veilleur personnalisés : catalogue, demandes, achat en jetons, notifications citoyen.
 * Déplacé tel quel depuis server.ts (aucun changement de comportement).
 */
export interface WatcherNumberDeps {
  getAdminDb: () => any;
  getVapidKeys: () => any;
  isBackgroundJobsDisabled: boolean;
  authenticateFirebaseRequest: (req: any) => Promise<any>;
  rejectIfEmailUnverified: (res: any, authUser: any, customMessage?: string) => boolean;
  verifySupremeFounder: (req: any) => Promise<any>;
  verifyFounderAuth: (req: any) => Promise<any>;
  executePurchaseWatcherNumber: (...args: any[]) => Promise<any>;
}

export function registerWatcherNumberRoutes(app: Express, deps: WatcherNumberDeps) {
  const { isBackgroundJobsDisabled } = deps;
  const authenticateFirebaseRequest = (...a: any[]): any => (deps.authenticateFirebaseRequest as any)(...a);
  const rejectIfEmailUnverified = (...a: any[]): any => (deps.rejectIfEmailUnverified as any)(...a);
  const verifySupremeFounder = (...a: any[]): any => (deps.verifySupremeFounder as any)(...a);
  const verifyFounderAuth = (...a: any[]): any => (deps.verifyFounderAuth as any)(...a);
  const executePurchaseWatcherNumber = (...a: any[]): any => (deps.executePurchaseWatcherNumber as any)(...a);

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

      if (deps.getAdminDb()) {
        try {
          const [sysModSnap, legacyModSnap, numSnap, catSnap] = await Promise.all([
            !isFounderCaller ? deps.getAdminDb().collection("systemModules").doc("custom_watcher_numbers").get() : Promise.resolve(null),
            !isFounderCaller ? deps.getAdminDb().collection("system_modules").doc("custom_watcher_numbers").get() : Promise.resolve(null),
            deps.getAdminDb().collection("watcherNumbers").get(),
            deps.getAdminDb().collection("watcherNumberSettings").doc("categories").get()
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
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur lecture catalogue numéros.") });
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
      if (!deps.getAdminDb()) {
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

      await deps.getAdminDb().collection("watcherNumberSettings").doc("categories").set({
        prices: {
          [cleanCat]: numPrice
        },
        updatedAt: nowIso,
        updatedBy: auth.uid || "SUPREME_FOUNDER"
      }, { merge: true });

      const auditRef = deps.getAdminDb().collection("adminAuditLogs").doc();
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
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur mise à jour tarif catégorie.") });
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
      if (!deps.getAdminDb()) {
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

      await deps.getAdminDb().collection("watcherNumbers").doc(norm).set(updateData, { merge: true });

      const auditRef = deps.getAdminDb().collection("adminAuditLogs").doc();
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
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur mise à jour numéro.") });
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
      if (!deps.getAdminDb()) {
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

      await deps.getAdminDb().collection("watcherNumbers").doc(norm).set(newDoc, { merge: true });

      const auditRef = deps.getAdminDb().collection("adminAuditLogs").doc();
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
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur ajout numéro.") });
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
      if (!deps.getAdminDb()) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const { number } = req.body || {};
      const norm = normalizeWatcherNumber(String(number || ""));
      if (!norm) {
        return res.status(400).json({ success: false, error: "Numéro requis." });
      }

      const docSnap = await deps.getAdminDb().collection("watcherNumbers").doc(norm).get();
      if (docSnap.exists) {
        const data = docSnap.data();
        if (data?.status === "SOLD") {
          return res.status(400).json({
            success: false,
            error: "Impossible de supprimer un numéro déjà vendu à un citoyen."
          });
        }
      }

      await deps.getAdminDb().collection("watcherNumbers").doc(norm).delete();

      const nowIso = new Date().toISOString();
      const auditRef = deps.getAdminDb().collection("adminAuditLogs").doc();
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
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur suppression numéro.") });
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
      if (!deps.getAdminDb()) {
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
      await deps.getAdminDb().collection("watcherNumbers").doc(norm).set({
        status: targetStatus,
        blockedReason: targetStatus === "BLOCKED" ? (reason ? String(reason).trim() : "Blocage administratif souverain") : null,
        updatedAt: nowIso,
        updatedBy: auth.uid || "SUPREME_FOUNDER"
      }, { merge: true });

      const auditRef = deps.getAdminDb().collection("adminAuditLogs").doc();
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
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur verrouillage numéro.") });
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
    if (!deps.getAdminDb() || !targetUid) return false;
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
      await deps.getAdminDb().collection("users").doc(targetUid).collection("notifications").doc(notifId).set(notifDoc);

      // 2. Envoi Web Push (VAPID) si des tokens sont enregistrés
      if (deps.getVapidKeys() && deps.getVapidKeys().publicKey && deps.getVapidKeys().privateKey && !isBackgroundJobsDisabled) {
        try {
          const tokensSnap = await deps.getAdminDb().collection("users").doc(targetUid).collection("push_tokens").get();
          if (!tokensSnap.empty) {
            webpush.setVapidDetails(deps.getVapidKeys().subject, deps.getVapidKeys().publicKey, deps.getVapidKeys().privateKey);
            const targetContentId = notification.metadata?.targetId || notification.metadata?.publicationId || notification.metadata?.incidentId;
            const targetUrl = targetContentId
              ? `/?route=publication&targetId=${encodeURIComponent(targetContentId)}`
              : (notification.metadata?.url || "/?route=notifications");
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

      if (deps.getAdminDb()) {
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
          !authUser.supremeFounder ? deps.getAdminDb().collection("systemModules").doc("custom_watcher_numbers").get() : Promise.resolve(null),
          !authUser.supremeFounder ? deps.getAdminDb().collection("system_modules").doc("custom_watcher_numbers").get() : Promise.resolve(null),
          deps.getAdminDb().collection("watcherNumberRequests").where("applicantUid", "==", authUser.uid).get(),
          deps.getAdminDb().collection("watcherNumberOwners").doc(normalized).get(),
          deps.getAdminDb().collection("users").where("publicPseudo", "in", pseudosToCheck).limit(1).get(),
          deps.getAdminDb().collection("watcherNumbers").doc(normalized).get(),
          deps.getAdminDb().collection("watcherNumberRequests").where("requestedNumber", "==", normalized).get()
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

      if (deps.getAdminDb()) {
        await deps.getAdminDb().collection("watcherNumberRequests").doc(reqId).set(newRequest);
      }

      return res.json({
        success: true,
        message: `Votre demande pour le numéro Veilleur-${normalized} a été soumise avec succès au Fondateur.`,
        request: newRequest
      });
    } catch (err: any) {
      console.error("[Watcher Numbers Request Error]:", err);
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur soumission demande.") });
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
      if (deps.getAdminDb()) {
        const snap = await deps.getAdminDb().collection("watcherNumberRequests")
          .where("applicantUid", "==", authUser.uid)
          .get();

        const now = Date.now();
        const batch = deps.getAdminDb().batch();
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
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur récupération de vos demandes.") });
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

      if (deps.getAdminDb()) {
        const [reqSnap, catSnap, ownersSnap] = await Promise.all([
          deps.getAdminDb().collection("watcherNumberRequests").get(),
          deps.getAdminDb().collection("watcherNumbers").get(),
          deps.getAdminDb().collection("watcherNumberOwners").get()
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
            const uSnap = await deps.getAdminDb().collection("users").where("publicPseudo", "in", chunk).get();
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
        const batch = deps.getAdminDb().batch();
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
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur récupération des demandes.") });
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
      if (!deps.getAdminDb()) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const { requestId, action, priceXof, reason } = req.body || {};
      if (!requestId || !action || (action !== 'ACCEPT' && action !== 'REJECT')) {
        return res.status(400).json({
          success: false,
          error: "Requête invalide : requestId et action ('ACCEPT' ou 'REJECT') sont requis."
        });
      }

      const reqRef = deps.getAdminDb().collection("watcherNumberRequests").doc(requestId);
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
        const activeOtherResSnap = await deps.getAdminDb().collection("watcherNumberRequests")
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
        const ownerSnap = await deps.getAdminDb().collection("watcherNumberOwners").doc(normalizedNumber).get();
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
        const usersSnap = await deps.getAdminDb().collection("users")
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
        const catRef = deps.getAdminDb().collection("watcherNumbers").doc(normalizedNumber);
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
        await deps.getAdminDb().collection("watcherNumberOwners").doc(normalizedNumber).set({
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
        const auditRef = deps.getAdminDb().collection("adminAuditLogs").doc();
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

        const auditRef = deps.getAdminDb().collection("adminAuditLogs").doc();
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
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur traitement de la demande.") });
    }
  });

  // 12. POST /api/admin/watcher-numbers/backfill-owners : Script de rattrapage (Fondateur uniquement)
  app.post("/api/admin/watcher-numbers/backfill-owners", async (req, res) => {
    try {
      const auth = await verifySupremeFounder(req);
      if (!auth.authorized) return res.status(403).json({ success: false, error: auth.error || "Accès réservé au Fondateur Suprême." });
      if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données non disponible." });

      const { dryRun = true } = req.body || {};
      const usersSnap = await deps.getAdminDb().collection("users").get();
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
        const ownerSnap = await deps.getAdminDb().collection("watcherNumberOwners").doc(norm).get();
        
        if (ownerSnap.exists) {
          if (ownerSnap.data()?.uid !== uDoc.id) {
            collisions.push({ uid: uDoc.id, pseudo: p, existingOwner: ownerSnap.data()?.uid });
          }
        } else {
          results.push({ uid: uDoc.id, pseudo: p, number: norm });
          if (!dryRun) {
            await deps.getAdminDb().collection("watcherNumberOwners").doc(norm).set({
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
      return res.status(500).json({ success: false, error: publicErrorMessage(err) });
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
      if (!deps.getAdminDb()) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const isFounderCaller = Boolean(
        authUser.supremeFounder ||
        (await verifyFounderAuth(req).catch(() => ({ authorized: false }))).authorized
      );

      const result = await executePurchaseWatcherNumber(deps.getAdminDb(), {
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
}

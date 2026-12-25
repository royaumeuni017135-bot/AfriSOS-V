import type { Express } from "express";
import type express from "express";

export interface AvatarEquipRoutesDeps {
  getAdminDb: () => any;
  authenticateFirebaseRequest: (req: express.Request) => Promise<any>;
  rejectIfEmailUnverified: (res: express.Response, authUser: any) => boolean;
  verifyFounderAuth: (req: express.Request) => Promise<{ authorized: boolean; uid?: string; error?: string }>;
  publicErrorMessage: (err: any, fallback?: string) => string;
  assertModuleOperationalForCitizen: (
    req: express.Request,
    moduleId: string,
    moduleLabel?: string,
    options?: { parentId?: string; parentDisplayName?: string; defaultStatus?: "ACTIVE" | "COMING_SOON" | "MAINTENANCE" | "INACTIVE" | "HIDDEN" }
  ) => Promise<{ allowed: boolean; status?: number; error?: string }>;
}

export function registerAvatarEquipRoutes(app: Express, deps: AvatarEquipRoutesDeps) {
  const authenticateFirebaseRequest = (...a: any[]): any => (deps.authenticateFirebaseRequest as any)(...a);
  const rejectIfEmailUnverified = (...a: any[]): any => (deps.rejectIfEmailUnverified as any)(...a);
  const verifyFounderAuth = (...a: any[]): any => (deps.verifyFounderAuth as any)(...a);
  const publicErrorMessage = (...a: any[]): any => (deps.publicErrorMessage as any)(...a);
  const assertModuleOperationalForCitizen = (...a: any[]): any => (deps.assertModuleOperationalForCitizen as any)(...a);

  // 3c. User: Équiper ou déséquiper un cosmétique (cadre, aura, accessoire, avatar)
  app.post("/api/avatars/equip", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (rejectIfEmailUnverified(res, authUser)) return;
      if (!deps.getAdminDb()) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      // 1. Contrôle du statut et de la visibilité du module Boutique (fermer par défaut en cas d'erreur de lecture)
      try {
        const shopModuleDoc = await deps.getAdminDb().collection("systemModules").doc("avatar_shop").get();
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
      const userDocRef = deps.getAdminDb().collection("users").doc(authUser.uid);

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
      const catalogSnap = await deps.getAdminDb().collection("avatarCatalog").doc(rawCosmeticId).get();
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

          const assetSnap = await deps.getAdminDb().collection("avatarPremiumAssets").doc(rawCosmeticId).get();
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
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur lors de l'équipement du cosmétique.") });
    }
  });

}

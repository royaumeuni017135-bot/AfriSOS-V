import type { Express } from "express";
import type express from "express";
import { LAUNCH_OFFERS, launchRemaining } from "../../src/config/launchPricing";

export interface AvatarCatalogRoutesDeps {
  getAdminDb: () => any;
  verifySupremeFounder: (req: express.Request) => Promise<{ authorized: boolean; uid?: string; error?: string }>;
  assertModuleOperationalForCitizen: (
    req: express.Request,
    moduleId: string,
    moduleLabel?: string,
    options?: { defaultStatus?: "ACTIVE" | "COMING_SOON" | "MAINTENANCE" | "INACTIVE" | "HIDDEN" }
  ) => Promise<{ allowed: boolean; status?: number; error?: string }>;
  publicErrorMessage: (err: any, fallback?: string) => string;
  getEffectivePrice: (pack: any, nowMs: number) => any;
  readLaunchSold: (planId: string) => Promise<number>;
}

export function registerAvatarCatalogRoutes(app: Express, deps: AvatarCatalogRoutesDeps) {
  // fonctions hissées de server.ts : wrappers paresseux
  const verifySupremeFounder = (...a: any[]): any => (deps.verifySupremeFounder as any)(...a);
  const assertModuleOperationalForCitizen = (...a: any[]): any => (deps.assertModuleOperationalForCitizen as any)(...a);
  const publicErrorMessage = (...a: any[]): any => (deps.publicErrorMessage as any)(...a);
  const getEffectivePrice = (...a: any[]): any => (deps.getEffectivePrice as any)(...a);
  const readLaunchSold = (...a: any[]): any => (deps.readLaunchSold as any)(...a);

  // 1. Admin / Founder: Seed du catalogue d'avatars dans avatarCatalog et avatarPremiumAssets
  app.post("/api/admin/avatars/seed", async (req, res) => {
    try {
      const auth = await verifySupremeFounder(req);
      if (!auth.authorized) {
        return res.status(403).json({ success: false, error: auth.error || "Accès non autorisé" });
      }
      if (!deps.getAdminDb()) {
        return res.status(503).json({ success: false, error: "Base de données non disponible" });
      }

      const { INITIAL_AVATAR_CATALOG, INITIAL_AVATAR_CATEGORIES, DEFAULT_TOKEN_PACKS } = await import("../../src/config/avatarShop");
      const applyPriceGrid = req.body?.applyPriceGrid === true;
      const { ALL_PREMIUM_AVATAR_ASSETS } = await import("../premiumAvatarAssets");
      const nowIso = new Date().toISOString();
      let avatarsCount = 0;
      let catsCount = 0;
      let premiumAssetsCount = 0;

      // 1. Seed Categories
      const catBatch = deps.getAdminDb().batch();
      for (const cat of INITIAL_AVATAR_CATEGORIES) {
        const docRef = deps.getAdminDb().collection("avatarCategories").doc(cat.id);
        catBatch.set(docRef, cat, { merge: true });
        catsCount++;
      }
      await catBatch.commit();

      // 1b. Seed Token Packs if not existing
      for (const pack of DEFAULT_TOKEN_PACKS) {
        const packRef = deps.getAdminDb().collection("tokenPacks").doc(pack.id);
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
        await deps.getAdminDb().collection("avatarPremiumAssets").doc(asset.id).set({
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
        const docRef = deps.getAdminDb().collection("avatarCatalog").doc(item.id);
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
          // Grille de prix demandée par le Fondateur : remplace aussi les prix et offres des articles payants
          const gridPrices = applyPriceGrid && item.tier === "PREMIUM"
            ? { priceTokens: item.priceTokens, basePrice: item.priceTokens, offerPrice: null, originalPriceTokens: null, offerEndsAt: null }
            : null;
          await docRef.set({
            ...rest,
            previewUrl: effectivePreviewUrl,
            ...(gridPrices || {}),
            priceTokens: gridPrices ? gridPrices.priceTokens : (existingData.priceTokens !== undefined ? existingData.priceTokens : item.priceTokens),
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
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur de création de la graine du catalogue.") });
    }
  });

  // 1b. Admin / Supreme Founder Only: Mettre à jour un avatar dans avatarCatalog (prix, montant barré, offre spéciale, offerEndsAt, statut, badge)
  app.post("/api/admin/avatars/update", async (req, res) => {
    try {
      const auth = await verifySupremeFounder(req);
      if (!auth.authorized) {
        return res.status(403).json({ success: false, error: auth.error || "Accès strictement réservé au Fondateur Suprême." });
      }
      if (!deps.getAdminDb()) {
        return res.status(503).json({ success: false, error: "Base de données non disponible" });
      }

      const { id, priceTokens, originalPriceTokens, isSpecialOffer, specialOfferLabel, offerEndsAt, status, badge, name, category } = req.body || {};
      if (!id || typeof id !== "string") {
        return res.status(400).json({ success: false, error: "id d'avatar requis." });
      }

      const avatarRef = deps.getAdminDb().collection("avatarCatalog").doc(id.trim());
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
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur de mise à jour de l'avatar.") });
    }
  });

  // 1c. Lecture publique/authentifiée des packs de jetons cosmétiques (avec initialisation automatique si vide)
  // Prix de lancement des forfaits Pro : prix, places restantes (public, sans données personnelles)
  app.get("/api/pricing/launch", async (_req, res) => {
    try {
      const out: Record<string, any> = {};
      for (const planId of Object.keys(LAUNCH_OFFERS)) {
        const sold = await readLaunchSold(planId);
        const remaining = launchRemaining(planId, sold);
        out[planId] = {
          active: remaining > 0,
          remaining,
          limit: LAUNCH_OFFERS[planId].limit,
          monthlyXof: LAUNCH_OFFERS[planId].monthlyXof,
          yearlyXof: LAUNCH_OFFERS[planId].yearlyXof
        };
      }
      res.set("Cache-Control", "public, max-age=30");
      return res.json({ success: true, offers: out });
    } catch (e) {
      return res.status(500).json({ success: false, error: "Prix de lancement indisponible." });
    }
  });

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

      const { DEFAULT_TOKEN_PACKS } = await import("../../src/config/avatarShop");
      const sortPacks = (list: any[]) =>
        [...list].sort(
          (a, b) =>
            (Number(a.tokens || 0) - Number(b.tokens || 0)) ||
            (getEffectivePrice(a) - getEffectivePrice(b))
        );

      if (!deps.getAdminDb()) {
        return res.json({ success: true, packs: sortPacks(DEFAULT_TOKEN_PACKS) });
      }

      const founderCheck = await verifySupremeFounder(req).catch(() => ({ authorized: false }));
      let snap = await deps.getAdminDb().collection("tokenPacks").get();

      if (snap.empty) {
        const nowIso = new Date().toISOString();
        const batch = deps.getAdminDb().batch();
        for (const pack of DEFAULT_TOKEN_PACKS) {
          batch.set(deps.getAdminDb().collection("tokenPacks").doc(pack.id), {
            ...pack,
            updatedAt: nowIso
          });
        }
        await batch.commit();
        return res.json({ success: true, packs: sortPacks(DEFAULT_TOKEN_PACKS) });
      }

      // Une seule fois : packs normaux = prix barrés des promotions (5 F le jeton). Retire mes anciens essais.
      try {
        const markerRef = deps.getAdminDb().collection("appSettings").doc("tokenPacksNormalSeed3");
        const marker = await markerRef.get();
        if (!marker.exists) {
          const have = new Set<string>(snap.docs.map((d: any) => d.id));
          const nowIso = new Date().toISOString();
          const batch = deps.getAdminDb().batch();
          for (const oldId of ["normal_200", "normal_400"]) {
            if (have.has(oldId)) batch.delete(deps.getAdminDb().collection("tokenPacks").doc(oldId));
          }
          for (const pack of DEFAULT_TOKEN_PACKS) {
            if (String(pack.id).startsWith("normal_") && !have.has(pack.id)) {
              batch.set(deps.getAdminDb().collection("tokenPacks").doc(pack.id), { ...pack, updatedAt: nowIso });
            }
          }
          batch.set(markerRef, { seededAt: nowIso });
          await batch.commit();
          snap = await deps.getAdminDb().collection("tokenPacks").get();
        }
      } catch (seedErr) {
        console.warn("[Token Packs] ajout des packs normaux impossible:", (seedErr as any)?.message || seedErr);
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
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur lors de la lecture des packs de jetons.") });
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
      if (!deps.getAdminDb()) {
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
        bonusPercent,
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
        bonusPercent: (bonusPercent === null || bonusPercent === undefined || bonusPercent === "" || !Number.isFinite(Number(bonusPercent)) || Number(bonusPercent) < 0) ? null : Math.min(100, Math.round(Number(bonusPercent))),
        offerEndsAt: offerEndsAt ? String(offerEndsAt).trim() : null,
        active: active !== false,
        sortOrder: Number.isFinite(Number(sortOrder)) ? Number(sortOrder) : 99,
        updatedAt: nowIso,
        updatedBy: auth.uid || "SUPREME_FOUNDER"
      };

      await deps.getAdminDb().collection("tokenPacks").doc(cleanId).set(packData, { merge: true });

      const auditRef = deps.getAdminDb().collection("adminAuditLogs").doc();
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
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur lors de la sauvegarde du pack.") });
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
      if (!deps.getAdminDb()) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const { id } = req.body || {};
      const cleanId = String(id || "").trim();
      if (!cleanId) {
        return res.status(400).json({ success: false, error: "id du pack requis." });
      }

      await deps.getAdminDb().collection("tokenPacks").doc(cleanId).delete();
      return res.json({ success: true, message: `Pack '${cleanId}' supprimé avec succès.` });
    } catch (err: any) {
      console.error("[Admin Token Pack Delete Error]:", err);
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur lors de la suppression du pack.") });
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
      if (!deps.getAdminDb()) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const { DEFAULT_TOKEN_PACKS } = await import("../../src/config/avatarShop");
      const nowIso = new Date().toISOString();
      const batch = deps.getAdminDb().batch();
      for (const pack of DEFAULT_TOKEN_PACKS) {
        batch.set(deps.getAdminDb().collection("tokenPacks").doc(pack.id), {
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
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur lors de la réinitialisation des packs.") });
    }
  });
}

import type { Express } from "express";
import type express from "express";
import { capBalance } from "../wallet/balanceCap";

export interface AvatarEquipAndTokenBuyRoutesDeps {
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
  getEffectivePrice: (pack: any, nowMs: number) => any;
  createReceiptAndSend: (args: any) => any;
}

export function registerAvatarEquipAndTokenBuyRoutes(app: Express, deps: AvatarEquipAndTokenBuyRoutesDeps) {
  const authenticateFirebaseRequest = (...a: any[]): any => (deps.authenticateFirebaseRequest as any)(...a);
  const rejectIfEmailUnverified = (...a: any[]): any => (deps.rejectIfEmailUnverified as any)(...a);
  const verifyFounderAuth = (...a: any[]): any => (deps.verifyFounderAuth as any)(...a);
  const publicErrorMessage = (...a: any[]): any => (deps.publicErrorMessage as any)(...a);
  const assertModuleOperationalForCitizen = (...a: any[]): any => (deps.assertModuleOperationalForCitizen as any)(...a);
  const getEffectivePrice = (...a: any[]): any => (deps.getEffectivePrice as any)(...a);
  const createReceiptAndSend = (...a: any[]): any => (deps.createReceiptAndSend as any)(...a);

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
      if (!deps.getAdminDb()) {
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

      const packRef = deps.getAdminDb().collection("tokenPacks").doc(cleanPackId);
      const idempotencyRef = deps.getAdminDb().collection("idempotencyKeys").doc(`token_buy_${uid}_${cleanIdempotencyKey}`);
      const canonicalCreditRef = deps.getAdminDb().collection("creditAccounts").doc(uid);
      const legacyCreditRef = deps.getAdminDb().collection("users").doc(uid).collection("creditAccount").doc("main");
      const tokenWalletRefMain = deps.getAdminDb().collection("users").doc(uid).collection("tokenWallet").doc("main");
      const tokenWalletRefCurrent = deps.getAdminDb().collection("users").doc(uid).collection("tokenWallet").doc("current");
      const creditLedgerRef = deps.getAdminDb().collection("creditLedger").doc();
      const tokenLedgerRef = deps.getAdminDb().collection("tokenLedger").doc();

      // 3. UNE SEULE transaction Firestore atomique (lecture pack, idempotence, débit creditAccounts/{uid}, crédit tokenWallet/main et current, écriture tokenLedger)
      const promoUsedRef = deps.getAdminDb().collection("users").doc(uid).collection("promoPurchases").doc(cleanPackId);
      const { isPromoPack: isPromoPackShared } = await import("../../src/config/avatarShop");
      const txResult = await deps.getAdminDb().runTransaction(async (transaction: any) => {
        // PHASE 1 : TOUTES LES LECTURES
        const [
          idempSnap,
          packSnap,
          promoUsedSnap,
          canonicalCreditSnap,
          legacyCreditSnap,
          tokenMainSnap,
          tokenCurrentSnap
        ] = await Promise.all([
          transaction.get(idempotencyRef),
          transaction.get(packRef),
          transaction.get(promoUsedRef),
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

        // Offre promotionnelle : une seule fois par utilisateur (refus côté serveur, jamais seulement caché à l'écran)
        const isPromoPackOnce = isPromoPackShared(packData as any);
        if (isPromoPackOnce && promoUsedSnap.exists) {
          throw new Error("PROMO_ALREADY_USED");
        }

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
        const newTokenBalance = capBalance(Math.floor(currentTokens) + serverTokens);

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

        if (isPromoPackOnce) {
          transaction.set(promoUsedRef, { packId: cleanPackId, uid, usedAt: nowIso });
        }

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
      if (err.message === "PROMO_ALREADY_USED") {
        return res.status(409).json({ success: false, code: "PROMO_ALREADY_USED", error: "Cette offre promotionnelle a déjà été utilisée : elle n'est valable qu'une fois par personne." });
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
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur lors de l'achat de jetons.") });
    }
  });
}

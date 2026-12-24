import type { Express } from "express";
import { applyRaphaelShopGrid, RAPHAEL_REQUEST_PACKS } from "../../src/shared/raphaelShopGrid";
import { publicErrorMessage } from "../security/publicError";

/**
 * Achats d'avatars premium (boutique) et boutique de Raphaël (compétences, requêtes) payés en jetons.
 * Déplacé tel quel depuis server.ts (aucun changement de comportement).
 */
export interface AvatarPurchaseDeps {
  getAdminDb: () => any;
  getRaphaelShopActive: () => boolean;
  getRaphaelSkillsMode: () => any;
  SERVER_INITIAL_SKILL_TREE: any[];
  SERVER_PHYSICAL_SAFETY_SKILL_IDS: Set<string>;
  authenticateFirebaseRequest: (req: any) => Promise<any>;
  rejectIfEmailUnverified: (res: any, authUser: any, customMessage?: string) => boolean;
  verifyFounderAuth: (req: any) => Promise<any>;
  assertModuleOperationalForCitizen: (...args: any[]) => Promise<any>;
  getEffectivePrice: (...args: any[]) => any;
  isValidIdempotencyKey: (key: unknown) => boolean;
}

export function registerAvatarPurchaseRoutes(app: Express, deps: AvatarPurchaseDeps) {
  const { SERVER_INITIAL_SKILL_TREE, SERVER_PHYSICAL_SAFETY_SKILL_IDS } = deps;
  const authenticateFirebaseRequest = (...a: any[]): any => (deps.authenticateFirebaseRequest as any)(...a);
  const rejectIfEmailUnverified = (...a: any[]): any => (deps.rejectIfEmailUnverified as any)(...a);
  const verifyFounderAuth = (...a: any[]): any => (deps.verifyFounderAuth as any)(...a);
  const assertModuleOperationalForCitizen = (...a: any[]): any => (deps.assertModuleOperationalForCitizen as any)(...a);
  const getEffectivePrice = (...a: any[]): any => (deps.getEffectivePrice as any)(...a);
  const isValidIdempotencyKey = (...a: any[]): any => (deps.isValidIdempotencyKey as any)(...a);

  // 3. User: Achat d'un avatar premium dans la boutique
  // Boutique de Raphaël : compétences et requêtes en plus, payées en JETONS (sacoche). Interrupteur séparé raphael_shop.
  app.post("/api/raphael/shop/buy", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser || !authUser.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (rejectIfEmailUnverified(res, authUser)) return;
      if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données non disponible." });

      const { kind, itemId, idempotencyKey } = req.body || {};
      const rawItem = String(itemId || "").trim();
      const rawKey = String(idempotencyKey || "").trim();
      if ((kind !== "skill" && kind !== "requests") || !rawItem) return res.status(400).json({ success: false, error: "Demande invalide." });
      if (!isValidIdempotencyKey(rawKey)) return res.status(400).json({ success: false, error: "Clé de transaction invalide." });

      const uid = authUser.uid;
      const isFounder = Boolean((authUser as any).supremeFounder === true);
      if (!isFounder && !deps.getRaphaelShopActive()) {
        return res.status(403).json({ success: false, error: "La boutique de Raphaël n'est pas disponible pour le moment." });
      }
      if (kind === "skill" && !isFounder && deps.getRaphaelSkillsMode() !== "ACTIVE") {
        return res.status(403).json({ success: false, error: "Cette fonctionnalité n'est pas disponible pour le moment." });
      }

      const idempotencyRef = deps.getAdminDb().collection("idempotencyKeys").doc(`raphael_shop_${uid}_${rawKey}`);
      const walletRef = deps.getAdminDb().collection("users").doc(uid).collection("tokenWallet").doc("main");
      const walletRefFallback = deps.getAdminDb().collection("users").doc(uid).collection("tokenWallet").doc("current");
      const progressRef = deps.getAdminDb().collection("users").doc(uid).collection("raphaelProgress").doc("state");
      const quotaRef = deps.getAdminDb().collection("raphaelQuota").doc(uid);
      const skillDocRef = kind === "skill" ? deps.getAdminDb().collection("raphaelSkillTree").doc(rawItem) : null;
      const ledgerRef = deps.getAdminDb().collection("tokenLedger").doc();
      const nowIso = new Date().toISOString();

      let result: any = null;
      await deps.getAdminDb().runTransaction(async (tx: any) => {
        // --- LECTURES ---
        const idemSnap = await tx.get(idempotencyRef);
        if (idemSnap.exists) { result = idemSnap.data()?.response || { success: true }; return; }
        const walletSnap = await tx.get(walletRef);
        const fallbackSnap = walletSnap.exists ? null : await tx.get(walletRefFallback);
        const balance = walletSnap.exists ? Number(walletSnap.data()?.balance || 0) : (fallbackSnap && fallbackSnap.exists ? Number(fallbackSnap.data()?.balance || 0) : 0);
        const skillSnap = skillDocRef ? await tx.get(skillDocRef) : null;
        const progressSnap = kind === "skill" ? await tx.get(progressRef) : null;
        const quotaSnap = kind === "requests" ? await tx.get(quotaRef) : null;

        // --- RÈGLES ---
        let price = 0;
        let label = rawItem;
        let skillData: any = null;
        let pack: any = null;
        if (kind === "skill") {
          skillData = skillSnap && skillSnap.exists ? skillSnap.data() : SERVER_INITIAL_SKILL_TREE.find((s) => s.id === rawItem);
          if (!skillData) throw new Error("Compétence introuvable.");
          skillData = applyRaphaelShopGrid({ ...skillData, id: skillData.id || rawItem });
          const isSafety = Boolean(
            skillData.isPhysicalSafety === true || skillData.branch === 'safety' || skillData.impactType === 'physical_safety_feature' ||
            SERVER_PHYSICAL_SAFETY_SKILL_IDS.has(skillData.id) || SERVER_PHYSICAL_SAFETY_SKILL_IDS.has(rawItem)
          );
          if (isSafety) throw new Error("Cette compétence touche à la sécurité physique : elle n'est jamais vendue.");
          if (skillData.enabled === false) throw new Error("Cette compétence n'est pas encore disponible.");
          if (skillData.partnershipRequired === true) throw new Error("Cette compétence nécessite un partenariat et ne peut pas être achetée pour l'instant.");
          if (skillData.purchasable !== true) throw new Error("Cette compétence n'est pas en vente.");
          if (progressSnap && progressSnap.exists && progressSnap.data()?.skills?.[rawItem] === true) throw new Error("Tu possèdes déjà cette compétence. Aucun jeton n'a été débité.");
          if (!skillData.price || typeof skillData.price !== "number" || skillData.price <= 0) throw new Error("Le prix de cette compétence n'est pas configuré.");
          price = Math.round(skillData.price);
          label = String(skillData.name || rawItem);
        } else {
          pack = RAPHAEL_REQUEST_PACKS.find((p) => p.id === rawItem);
          if (!pack) throw new Error("Paquet de requêtes inconnu.");
          price = pack.priceTokens;
          label = pack.label;
        }
        if (balance < price) {
          const e: any = new Error("INSUFFICIENT_BALANCE");
          e.missing = price - balance;
          throw e;
        }

        // --- ÉCRITURES ---
        const newBalance = balance - price;
        tx.set(walletRef, { balance: newBalance, updatedAt: nowIso }, { merge: true });
        tx.set(walletRefFallback, { balance: newBalance, updatedAt: nowIso }, { merge: true });
        if (kind === "skill") {
          if (progressSnap && progressSnap.exists) {
            tx.update(progressRef, { [`skills.${rawItem}`]: true, updatedAt: nowIso });
          } else {
            tx.set(progressRef, {
              userId: uid, xp: 0, level: 1, evolution: "RAPHAEL_INITIE", skills: { [rawItem]: true },
              unlockedFeatures: ["basic_conversation"], missionsCompleted: [], conditionsProgress: {},
              createdAt: nowIso, updatedAt: nowIso
            });
          }
        } else {
          const prevBonus = quotaSnap && quotaSnap.exists ? Math.max(0, Number(quotaSnap.data()?.bonus) || 0) : 0;
          tx.set(quotaRef, { bonus: prevBonus + pack.requests, updatedAt: nowIso }, { merge: true });
        }
        tx.set(ledgerRef, { id: ledgerRef.id, uid, type: 'purchase', amount: -price, item: `raphael_${kind}:${rawItem}`, itemName: label, balanceAfter: newBalance, createdAt: nowIso });
        result = { success: true, kind, itemId: rawItem, itemName: label, newBalance, message: kind === "skill" ? `Compétence « ${label} » débloquée !` : `${label} ajoutées.` };
        tx.set(idempotencyRef, { uid, createdAt: nowIso, response: result });
      });

      return res.json(result);
    } catch (err: any) {
      if (err?.message === "INSUFFICIENT_BALANCE") {
        return res.status(400).json({ success: false, error: `Il te manque ${err.missing || 0} jeton(s). Tu peux en prendre dans la sacoche.` });
      }
      return res.status(400).json({ success: false, error: err?.message || "Achat impossible." });
    }
  });

  app.post("/api/avatars/purchase", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (rejectIfEmailUnverified(res, authUser)) return;
      if (!deps.getAdminDb()) {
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

      // Avatars « Réservé aux Sentinelles » : achat refusé aux autres citoyens (le Fondateur est exempté)
      try {
        const sentinelCatSnap = await deps.getAdminDb().collection("avatarCatalog").doc(cleanAvatarId).get();
        if (sentinelCatSnap.exists && sentinelCatSnap.data()?.sentinelOnly === true) {
          const founderOk = (await verifyFounderAuth(req).catch(() => ({ authorized: false }))).authorized;
          if (!founderOk) {
            const sp = await deps.getAdminDb().collection("sentinelProfiles").doc(uid).get();
            if (!sp.exists || String(sp.data()?.status || "") !== "ACTIVE") {
              return res.status(403).json({ success: false, error: "Cet avatar est réservé aux Sentinelles." });
            }
          }
        }
      } catch (e) {
        console.warn("[avatars/purchase] sentinelOnly check:", e);
      }

      const keyDocId = rawKey ? `avatar_buy_${uid}_${rawKey}` : null;

      // Vérification idempotence avant transaction
      if (keyDocId) {
        const existingKeySnap = await deps.getAdminDb().collection("idempotencyKeys").doc(keyDocId).get();
        if (existingKeySnap.exists) {
          const prevData = existingKeySnap.data();
          return res.json(prevData?.response || { success: true, message: "Achat déjà traité." });
        }
      }

      const catalogRef = deps.getAdminDb().collection("avatarCatalog").doc(cleanAvatarId);
      const inventoryRef = deps.getAdminDb().collection("users").doc(uid).collection("avatarInventory").doc(cleanAvatarId);
      const walletRef = deps.getAdminDb().collection("users").doc(uid).collection("tokenWallet").doc("main");
      const walletRefFallback = deps.getAdminDb().collection("users").doc(uid).collection("tokenWallet").doc("current");
      const ledgerRef = deps.getAdminDb().collection("tokenLedger").doc();
      const idempotencyRef = keyDocId ? deps.getAdminDb().collection("idempotencyKeys").doc(keyDocId) : null;
      const perkRef = deps.getAdminDb().collection("users").doc(uid).collection("shopPerks").doc("firstPurchases");
      const { perkPrice, perkRemaining } = await import("../../src/shared/firstPurchasePerk");

      let finalNewBalance = 0;
      let avatarName = cleanAvatarId;

      await deps.getAdminDb().runTransaction(async (transaction) => {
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

        // Compteur de la réduction de bienvenue (lecture avant toute écriture)
        const perkSnap = await transaction.get(perkRef);
        const perkUsed = Math.max(0, Math.floor(Number(perkSnap.exists ? perkSnap.data()?.used : 0) || 0));

        // Calcul du prix effectif dynamique (avec gestion des offres expirées)
        const priceTokens = getEffectivePrice(catalogData, Date.now());
        const paidTokens = perkPrice(priceTokens, perkUsed);
        const perkApplied = perkRemaining(perkUsed) > 0 && paidTokens < priceTokens;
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

        if (currentBalance < paidTokens) {
          const err: any = new Error("INSUFFICIENT_BALANCE");
          err.missingTokens = paidTokens - currentBalance;
          err.priceTokens = paidTokens;
          err.currentBalance = currentBalance;
          throw err;
        }

        // ==========================================
        // PHASE 2 : TOUTES LES ÉCRITURES
        // ==========================================
        finalNewBalance = currentBalance - paidTokens;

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
          pricePaid: paidTokens,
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
          amount: -paidTokens,
          avatarId: cleanAvatarId,
          ...(perkApplied ? { note: 'Réduction de bienvenue' } : {}),
          avatarName,
          balanceAfter: finalNewBalance,
          createdAt: nowIso
        });

        if (perkApplied) transaction.set(perkRef, { used: perkUsed + 1, updatedAt: nowIso }, { merge: true });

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
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur lors de l'achat de l'avatar.") });
    }
  });
}

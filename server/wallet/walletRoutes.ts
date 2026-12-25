import crypto from "crypto";
import type express from "express";
import { FieldValue } from "firebase-admin/firestore";
import { LAUNCH_DOC, LAUNCH_OFFERS, soldField, planNetXof } from "../../src/config/launchPricing";
import {
  BUSINESS_PLANS as SERVER_BUSINESS_PLANS,
  FAMILY_PLANS as SERVER_FAMILY_PLANS,
  SERVICES_CATALOG as SERVER_SHOP_SERVICES,
  SENTINEL_PASS_CONFIG as SERVER_SENTINEL_PASS,
} from "../../shared/pricing";
import { applyRaphaelShopGrid } from "../../src/shared/raphaelShopGrid";
import { capBalance } from "./balanceCap";
import { publicErrorMessage } from "../security/publicError";

export const TOPUP_RATE_LIMIT_MAX_PER_HOUR = 5;
export const TOPUP_RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 heure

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

function defaultSecureRandomCode(len: number): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

export interface WalletRoutesDeps {
  getAdminDb: () => any;
  authenticateFirebaseRequest: (req: any) => Promise<any>;
  verifyFounderAuth: (req: any) => Promise<{ authorized: boolean; email?: string; uid?: string; error?: string }>;
  assertModuleOperationalForCitizen: (
    req: any,
    moduleId: string,
    displayName: string,
    options?: { parentId?: string; parentDisplayName?: string; defaultStatus?: string }
  ) => Promise<{ allowed: boolean; status?: number; error?: string }>;
  isValidIdempotencyKey: (key: unknown) => key is string;
  normalizeBillingPeriod: (period: unknown) => "monthly" | "yearly";
  isValidUserProofMediaUrl: (proofMediaUrl: unknown, uid: string, folderPrefix?: string) => boolean;
  evaluateFirestoreRateLimitWindow: (existingData: any, optionsOrMax: any, windowMsArg?: number, nowMsArg?: number) => any;
  getFounderUids: (currentAuthUser?: any) => Promise<Set<string>>;
  sendFounderPushNotification: (title: string, body: string, data?: Record<string, string>) => Promise<any>;
  createReceiptAndSend: (args: any) => Promise<any>;
  getEffectivePrice: (item: any, now?: number | string | Date) => number;
  getCurrentRaphaelSkillsMode: () => string;
  getCurrentRaphaelShopActive: () => boolean;
  getServerInitialSkillTree: () => any[];
  getServerPhysicalSafetySkillIds: () => Set<string>;
  resolveFamilyPlan: (
    planKey: keyof typeof SERVER_FAMILY_PLANS,
    config: any
  ) => { id: string; name: string; priceMonthlyXof: number; priceYearlyXof: number; maxMembers: number };
  secureRandomCode?: (len: number) => string;
}

export function registerWalletRoutes(app: express.Express, deps: WalletRoutesDeps) {
  const {
    getAdminDb,
    authenticateFirebaseRequest,
    verifyFounderAuth,
    assertModuleOperationalForCitizen,
    isValidIdempotencyKey,
    normalizeBillingPeriod,
    isValidUserProofMediaUrl,
    evaluateFirestoreRateLimitWindow,
    getFounderUids,
    sendFounderPushNotification,
    createReceiptAndSend,
    getEffectivePrice,
    getCurrentRaphaelSkillsMode,
    getCurrentRaphaelShopActive,
    getServerInitialSkillTree,
    getServerPhysicalSafetySkillIds,
    resolveFamilyPlan,
    secureRandomCode = defaultSecureRandomCode,
  } = deps;

  async function handleWalletSpend(req: express.Request, res: express.Response) {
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

    const db = (req as any)._testDb || getAdminDb();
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

    if (type === "RAPHAEL_SKILL" || type === "RAPHAEL_REQUESTS") {
      return res.status(400).json({
        success: false,
        error: "Les compétences et les requêtes de Raphaël s'achètent avec des jetons (sacoche), pas avec le portefeuille."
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
      let effectiveFamilyTargetId = (targetId && typeof targetId === "string" && targetId.trim()) ? targetId.trim() : "";
      let autoCreateFamilyCircle = false;
      if (type === "FAMILY_PLAN" && !effectiveFamilyTargetId) {
        const ownedSnap = await db.collection("familyCircles").where("ownerId", "==", uid).limit(1).get();
        if (!ownedSnap.empty) {
          effectiveFamilyTargetId = ownedSnap.docs[0].id;
        } else {
          const memberSnap = await db.collection("familyCircles").where("memberIds", "array-contains", uid).limit(1).get();
          if (!memberSnap.empty && memberSnap.docs[0].data()?.ownerId !== uid) {
            return res.status(400).json({
              success: false,
              error: "Seul le propriétaire du cercle peut acheter ou modifier l'abonnement familial."
            });
          }
          effectiveFamilyTargetId = `circle_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          autoCreateFamilyCircle = true;
        }
      }

      const result = await db.runTransaction(async (transaction: any) => {
        // Clé liée au compte : personne ne peut « réserver » la clé d'un autre.
        const idempotencyRef = db.collection("idempotencyKeys").doc(`wallet_${uid}_${idempotencyKey}`);
        const moduleRef = db.collection("systemModules").doc("monetization_sentinel_pass");
        const skillDocRef = (itemId && typeof itemId === "string") ? db.collection("raphaelSkillTree").doc(itemId) : null;
        const promoRef = cleanPromoCode ? db.collection("promoCodes").doc(cleanPromoCode) : null;
        const promoRedemptionRef = cleanPromoCode ? db.collection("promoRedemptions").doc(`${cleanPromoCode}_${uid}`) : null;
        const accountRef = db.collection("creditAccounts").doc(uid);
        const circleRef = effectiveFamilyTargetId ? db.collection("familyCircles").doc(effectiveFamilyTargetId) : null;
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

        let launchSoldInTx = 0;
        let launchApplied = false;
        const launchRef = db.collection(LAUNCH_DOC.collection).doc(LAUNCH_DOC.id);
        if ((type === "PLAN_SUBSCRIPTION" || type === "SUBSCRIPTION") && LAUNCH_OFFERS[String(itemId)]) {
          const launchSnap = await transaction.get(launchRef);
          const v = launchSnap.exists ? Number(launchSnap.data()?.[soldField(String(itemId))]) : 0;
          launchSoldInTx = Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
        }

        let skillDocSnap = null;
        if (type === "RAPHAEL_SKILL") {
          if (getCurrentRaphaelSkillsMode() !== "ACTIVE") {
            throw new Error("Cette fonctionnalité n'est pas disponible pour le moment.");
          }
          if (!(req as any)._skipModuleCheck && !getCurrentRaphaelShopActive()) {
            throw new Error("La boutique de Raphaël n'est pas disponible pour le moment.");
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
        let familyOwnerSnap: any = null;
        let familyPricingSnap: any = null;
        let familyMaxMembers: number | null = null;
        let familyPlanName = "";
        if (type === "FAMILY_PLAN") {
          if (!effectiveFamilyTargetId || !circleRef) throw new Error("ID du cercle familial manquant.");
          circleSnap = await transaction.get(circleRef);
          if (autoCreateFamilyCircle && (!circleSnap || !circleSnap.exists)) {
            familyOwnerSnap = await transaction.get(db.collection("users").doc(uid));
          }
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
          const launchPlan = planNetXof(String(planKey), billingPeriod === "yearly" ? "yearly" : "monthly", planInfo.priceMonthlyXof, planInfo.priceYearlyXof, subSnap?.exists && subSnap.data()?.planId === planKey ? 1_000_000 : launchSoldInTx);
          price = launchPlan.netXof;
          launchApplied = launchPlan.launch;
          description = `Abonnement ${planKey} (${billingPeriod})`;
        } else if (type === "RAPHAEL_SKILL") {
          let skillData: any = null;
          if (skillDocSnap && skillDocSnap.exists) {
            skillData = skillDocSnap.data();
          } else if (itemId) {
            skillData = getServerInitialSkillTree().find(s => s.id === itemId);
          }
          if (skillData) {
            skillData = applyRaphaelShopGrid({ ...skillData, id: skillData.id || itemId });
          }

          if (!skillData) {
            throw new Error("Compétence introuvable dans le référentiel.");
          }

          const isSafety = Boolean(
            skillData.isPhysicalSafety === true ||
            skillData.branch === 'safety' ||
            skillData.impactType === 'physical_safety_feature' ||
            getServerPhysicalSafetySkillIds().has(skillData.id) ||
            getServerPhysicalSafetySkillIds().has(itemId)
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
        // Garde : un identifiant comme « constructor » donnerait un prix NaN (achat sans crédit).
        if (!Number.isFinite(price) || price < 0) throw new Error("Prix invalide.");
        // Paiement direct Mobile Money : le prix payé (frais inclus) est fixé par le serveur, jamais par le client.
        const priceOverride = Number((req as any)._priceOverrideXof);
        if (Number.isInteger(priceOverride) && priceOverride > 0) price = priceOverride;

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
          if (circleSnap && circleSnap.exists) {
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
          } else if (!autoCreateFamilyCircle) {
            throw new Error("Cercle familial introuvable.");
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
          relatedEntityId: effectiveFamilyTargetId || targetId || itemId,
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
          if (circleSnap && circleSnap.exists) {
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
          } else {
            const ownerData: any = familyOwnerSnap && familyOwnerSnap.exists ? familyOwnerSnap.data() : {};
            const ownerName = String(ownerData?.displayName || ownerData?.name || authUser?.name || "Responsable de Famille").slice(0, 80);
            const ownerEmail = String(ownerData?.email || authUser?.email || "");
            const ownerPhone = String(ownerData?.phone || ownerData?.phoneNumber || "");
            const nowIso = now.toISOString();
            transaction.set(circleRef!, {
              id: effectiveFamilyTargetId,
              code: `AFS-FAM-${secureRandomCode(10)}`,
              ownerId: uid,
              name: "Ma Famille",
              description: "",
              plan: itemId,
              maxMembers: familyMaxMembers,
              active: true,
              isTrial: false,
              startDate: familyStartDate,
              expiryDate,
              billingPeriod,
              transactionId: ledgerId,
              status: "ACTIVE",
              createdAt: nowIso,
              updatedAt: nowIso,
              members: [
                {
                  id: `mem_${Date.now()}_owner`,
                  userId: uid,
                  circleId: effectiveFamilyTargetId,
                  name: ownerName,
                  email: ownerEmail,
                  phone: ownerPhone,
                  role: "OWNER",
                  status: "ACTIVE",
                  permissions: {
                    locationOnSos: true,
                    locationOnActiveRoute: true,
                    emergencyAlerts: true,
                    routeAlerts: true
                  },
                  joinedAt: nowIso
                }
              ],
              invitations: [],
              memberIds: [uid],
              activityLog: [
                {
                  id: `act_init_${Date.now()}`,
                  type: "system",
                  text: `Cercle familial créé avec l'abonnement ${familyPlanName || `Family ${itemId}`}.`,
                  createdAt: nowIso,
                  actorId: uid,
                  actorName: ownerName
                }
              ]
            });
          }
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
          if (launchApplied) {
            // Un achat de plus au prix de lancement (compteur tenu par le serveur)
            transaction.set(launchRef, { [soldField(String(itemId))]: FieldValue.increment(1), updatedAt: now.toISOString() }, { merge: true });
          }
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
          ...(type === "FAMILY_PLAN" ? { maxMembers: familyMaxMembers, familyPlanName, circleId: effectiveFamilyTargetId } : {})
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

  app.get("/api/wallet/balance", async (req, res) => {
    const authUser = await authenticateFirebaseRequest(req);
    if (!authUser) {
      return res.status(401).json({
        success: false,
        error: "UNAUTHORIZED",
        message: "Authentification requise."
      });
    }

    const adminDb = getAdminDb();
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

  async function handleWalletTopupRequest(req: express.Request, res: express.Response) {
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

    const adminDb = getAdminDb();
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
        error: "Preuve de paiement invalide : clé de reçu non autorisée. La preuve de transfert doit être une clé de stockage valide de votre compte ou une URL https vers le domaine de stockage officiel (data: et URL externes refusés)."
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

    const adminDb = getAdminDb();
    try {
      const result = await adminDb.runTransaction(async (transaction: any) => {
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
    const adminDb = getAdminDb();

    try {
      const result = await adminDb.runTransaction(async (transaction: any) => {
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

    const adminDb = getAdminDb();
    try {
      const updatedConfig: any = {
        minTopupAmount: minAmt,
        maxTopupAmount: maxAmt,
        quickTopupAmounts: quickAmts,
        currency: "XOF",
        updatedAt: new Date().toISOString(),
        updatedBy: "Fondateur" // lisible par tous les connectés : jamais l'adresse e-mail du Fondateur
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
      const adminDb = getAdminDb();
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
      const promoUsedRef = adminDb.collection("users").doc(uid).collection("promoPurchases").doc(cleanPackId);
      const { isPromoPack: isPromoPackShared } = await import("../../src/config/avatarShop");
      const txResult = await adminDb.runTransaction(async (transaction: any) => {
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

  return {
    handleWalletSpend,
    handleWalletTopupRequest,
  };
}

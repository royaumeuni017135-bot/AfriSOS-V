import express from "express";

/**
 * Moteur transactionnel du Wallet.
 * La logique métier est conservée à l'identique; les dépendances serveur sont injectées
 * afin de préserver l'authentification, les contrôles de modules, l'idempotence et Firestore.
 */
export function createWalletSpendHandler(deps: any) {
  const {
    authenticateFirebaseRequest,
    adminDb,
    assertModuleOperationalForCitizen,
    isValidIdempotencyKey,
    normalizeBillingPeriod,
    SERVER_FAMILY_PLANS,
    SERVER_BUSINESS_PLANS,
    SERVER_SHOP_SERVICES,
    SERVER_SENTINEL_PASS,
    SERVER_INITIAL_SKILL_TREE,
    SERVER_PHYSICAL_SAFETY_SKILL_IDS,
    getCurrentRaphaelSkillsMode,
    getCurrentRaphaelShopActive,
    applyRaphaelShopGrid,
    LAUNCH_DOC,
    LAUNCH_OFFERS,
    soldField,
    planNetXof,
    resolveFamilyPlan,
    secureRandomCode,
    FieldValue,
    createReceiptAndSend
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
  
    const db = (req as any)._testDb || adminDb;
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
            skillData = SERVER_INITIAL_SKILL_TREE.find(s => s.id === itemId);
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
            SERVER_PHYSICAL_SAFETY_SKILL_IDS.has(skillData.id) ||
            SERVER_PHYSICAL_SAFETY_SKILL_IDS.has(itemId)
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
  return handleWalletSpend;
}

export function registerWalletSpendRoute(app: express.Application, deps: any) {
  app.post("/api/wallet/spend", createWalletSpendHandler(deps));
}

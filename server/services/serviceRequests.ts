import type { Express } from "express";
import { SERVICES_CATALOG as SERVER_SHOP_SERVICES } from "../../shared/pricing";
import { applyChoiceAndCreate, notifyNearbyPartners as notifyNearbyPartnersShared } from "../partner/partnerChoice";

/**
 * Catalogue de services (amorçage Firestore) et création sécurisée des demandes de service citoyennes.
 * Déplacé tel quel depuis server.ts (aucun changement de comportement).
 */
export interface ServiceRequestDeps {
  getAdminDb: () => any;
  authenticateFirebaseRequest: (req: any) => Promise<any>;
  verifyFounderAuth: (req: any) => Promise<any>;
  assertModuleOperationalForCitizen: (...args: any[]) => Promise<any>;
  rejectIfEmailUnverified: (...args: any[]) => boolean;
}

export function registerServiceRequestRoutes(app: Express, deps: ServiceRequestDeps) {
  const { authenticateFirebaseRequest, verifyFounderAuth, assertModuleOperationalForCitizen, rejectIfEmailUnverified } = deps;

  const SERVER_SERVICES_SEEDS = [
    { id: 's_auto', nom: 'Assistance Auto', description: 'Dépannage automobile, batterie & carburant', category: 'AUTO_ASSISTANCE', price: 3000, currency: 'XOF', status: 'COMING_SOON', commissionRate: 10, order: 1, icon: 'Car' },
    { id: 's_towing', nom: 'Remorquage & Dépannage', description: 'Remorquage plateau & treuil', category: 'TOWING', price: 10000, currency: 'XOF', status: 'COMING_SOON', commissionRate: 12, order: 2, icon: 'Truck' },
    { id: 's_mechanic', nom: 'Mécanicien à Domicile', description: 'Diagnostic & réparation mécanique sur place', category: 'MECHANIC', price: 5000, currency: 'XOF', status: 'COMING_SOON', commissionRate: 10, order: 3, icon: 'Wrench' },
    { id: 's_tire', nom: 'Service Pneus & Crevaison', description: 'Réparation de pneu, gonflage & changement de roue', category: 'TIRE_SERVICE', price: 2500, currency: 'XOF', status: 'COMING_SOON', commissionRate: 8, order: 4, icon: 'Disc' },
    { id: 's_battery', nom: 'Remplacement Batterie', description: 'Test de charge, booster 12V/24V & remplacement', category: 'BATTERY', price: 4000, currency: 'XOF', status: 'COMING_SOON', commissionRate: 10, order: 5, icon: 'Zap' },
    { id: 's_locksmith', nom: 'Serrurerie & Ouverture', description: 'Ouverture de portière de véhicule ou domicile bloqué', category: 'LOCKSMITH', price: 4000, currency: 'XOF', status: 'COMING_SOON', commissionRate: 10, order: 6, icon: 'Key' },
    { id: 's_moto', nom: 'Assistance Deux-Roues', description: 'Dépannage & remorquage adapté aux motos et scooters', category: 'MOTO_ASSISTANCE', price: 2000, currency: 'XOF', status: 'COMING_SOON', commissionRate: 8, order: 7, icon: 'Bike' },
    { id: 's_fuel', nom: 'Livraison Carburant', description: "Livraison d'urgence d'essence ou gazole sur route", category: 'FUEL', price: 2000, currency: 'XOF', status: 'COMING_SOON', commissionRate: 8, order: 8, icon: 'Fuel' },
    { id: 's_pharmacy', nom: 'Pharmacie de Garde', description: 'Livraison de médicaments sur ordonnance & urgence', category: 'PHARMACY', price: 1500, currency: 'XOF', status: 'COMING_SOON', commissionRate: 5, order: 9, icon: 'Cross' },
    { id: 's_medical', nom: 'Assistance Médicale / Secours', description: "Orientation médicale & assistance d'urgence", category: 'MEDICAL', price: 5000, currency: 'XOF', status: 'HIDDEN', commissionRate: 5, order: 10, icon: 'Stethoscope' },
    { id: 's_security', nom: 'Sécurité & Escorte', description: 'Intervention de surveillance & accompagnement', category: 'SECURITY', price: 15000, currency: 'XOF', status: 'HIDDEN', commissionRate: 15, order: 11, icon: 'Shield' },
    { id: 's_driver', nom: 'Chauffeur Privé Sobriété', description: 'Remplacement de chauffeur sur véhicule client', category: 'DRIVER', price: 8000, currency: 'XOF', status: 'COMING_SOON', commissionRate: 12, order: 12, icon: 'UserCheck' },
    { id: 's_vtc', nom: 'VTC & Transport', description: 'Véhicule avec chauffeur pour transport urbain', category: 'VTC', price: 3500, currency: 'XOF', status: 'COMING_SOON', commissionRate: 10, order: 13, icon: 'Navigation' },
    { id: 's_electrician', nom: 'Électricien Urgence', description: "Dépannage électrique d'urgence", category: 'ELECTRICIAN', price: 5000, currency: 'XOF', status: 'COMING_SOON', commissionRate: 10, order: 14, icon: 'Zap' },
    { id: 's_plumber', nom: 'Plomberie Urgence', description: "Intervention fuite d'eau & débouchage", category: 'PLUMBER', price: 5000, currency: 'XOF', status: 'COMING_SOON', commissionRate: 10, order: 15, icon: 'Droplet' }
  ];

  async function seedServerServiceCatalog() {
    const adminDb = deps.getAdminDb();
    if (!adminDb) return;
    try {
      const colRef = adminDb.collection("serviceCatalog");
      const snap = await colRef.limit(1).get();
      if (snap.empty) {
        console.log("[Service Catalog] Initialisation de la collection /serviceCatalog dans Firestore...");
        const batch = adminDb.batch();
        for (const item of SERVER_SERVICES_SEEDS) {
          const docRef = colRef.doc(item.id);
          batch.set(docRef, {
            id: item.id,
            serviceId: item.id,
            name: item.nom,
            nom: item.nom,
            description: item.description,
            category: item.category,
            catégorie: item.category,
            estimatedPrice: item.price,
            price: item.price,
            prix: item.price,
            currency: item.currency,
            devise: item.currency,
            status: item.status,
            statut: item.status,
            commissionRate: item.commissionRate,
            order: item.order,
            ordre: item.order,
            icon: item.icon,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          });
        }
        await batch.commit();
        console.log("[Service Catalog] 15 services initialisés avec succès (Sécurité & Médical en HIDDEN, autres en COMING_SOON).");
      }
    } catch (err: any) {
      console.warn("[Service Catalog Seeder Warning]:", err?.message || err);
    }
  }

  setTimeout(() => {
    seedServerServiceCatalog().catch(() => {});
  }, 3000);

  // Endpoint de création sécurisée des demandes de service par les citoyens
  // In-memory rate limiter pour les demandes de services (5 demandes par heure par UID)
  const serviceRequestRateLimitMap = new Map<string, number[]>();
  function checkServiceRequestRateLimit(uid: string): boolean {
    const now = Date.now();
    const windowMs = 60 * 60 * 1000;
    const maxRequests = 5;
    const timestamps = (serviceRequestRateLimitMap.get(uid) || []).filter(t => now - t < windowMs);
    if (timestamps.length >= maxRequests) return false;
    timestamps.push(now);
    serviceRequestRateLimitMap.set(uid, timestamps);
    return true;
  }

  const ALLOWED_SERVICE_CATEGORIES = new Set([
    'AUTO_ASSISTANCE', 'MOTO_ASSISTANCE', 'TOWING', 'MECHANIC', 'TIRE_SERVICE',
    'BATTERY', 'LOCKSMITH', 'FUEL', 'PHARMACY', 'MEDICAL', 'SECURITY',
    'DRIVER', 'VTC', 'ELECTRICIAN', 'PLUMBER', 'PREMIUM_CHAUFFEUR', 'PRO',
    'ENTERPRISE', 'SERVICE_ADVANCED_ANALYSIS', 'SERVICE_ALERT_SMS', 'SERVICE_EMERGENCY_ASSIST', 'AUTRE'
  ]);

  const ALLOWED_URGENCIES = new Set(['LOW', 'NORMAL', 'HIGH', 'CRITICAL']);

  // Endpoint de création sécurisée des demandes de service par les citoyens
  app.post("/api/services/request", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
    if (!authUser) {
      return res.status(401).json({ 
        success: false, 
        error: "UNAUTHORIZED", 
        message: "Authentification requise pour commander un service." 
      });
    }
    if (rejectIfEmailUnverified(res, authUser)) return;

    const modCheck = await assertModuleOperationalForCitizen(req, "services", "Services Citoyens");
    if (!modCheck.allowed) {
      return res.status(modCheck.status || 403).json({ success: false, error: modCheck.error });
    }

    // Rate Limiting : max 5 demandes par heure par UID
    if (!checkServiceRequestRateLimit(authUser.uid)) {
      return res.status(429).json({
        success: false,
        error: "RATE_LIMITED",
        message: "Limite de fréquence atteinte : maximum 5 demandes de service par heure."
      });
    }

    const { serviceId, category, urgency, location, description, contactPhone, chosenPartnerId, acceptChoiceRules } = req.body || {};

    if (!serviceId || typeof serviceId !== "string" || !category || typeof category !== "string") {
      return res.status(400).json({
        success: false,
        error: "INVALID_REQUEST",
        message: "Paramètres 'serviceId' et 'category' obligatoires."
      });
    }

    const cleanServiceId = serviceId.trim();
    if (!cleanServiceId || cleanServiceId.length > 80 || !/^[a-zA-Z0-9_-]+$/.test(cleanServiceId)) {
      return res.status(400).json({
        success: false,
        error: "INVALID_SERVICE_ID",
        message: "Identifiant de service invalide."
      });
    }

    // Validation stricte du serviceId dans le catalogue serveur (SERVER_SHOP_SERVICES, SERVER_SERVICES_SEEDS ou collection Firestore serviceCatalog gérée par le Fondateur)
    const shopItem = SERVER_SHOP_SERVICES[cleanServiceId as keyof typeof SERVER_SHOP_SERVICES];
    const seedItem = SERVER_SERVICES_SEEDS.find(s => s.id === cleanServiceId);
    let firestoreCatalogItem: { price?: number; estimatedPrice?: number; prix?: number; status?: string; statut?: string } | null = null;

    if (adminDb) {
      try {
        const catDoc = await adminDb.collection("serviceCatalog").doc(cleanServiceId).get();
        if (catDoc && catDoc.exists) {
          firestoreCatalogItem = catDoc.data() || null;
        }
      } catch {
        // Fallback sur le catalogue statique en cas d'indisponibilité de lecture
      }
    }

    const catalogItem = firestoreCatalogItem || shopItem || seedItem;

    if (!catalogItem) {
      return res.status(400).json({
        success: false,
        error: "INVALID_SERVICE_ID",
        message: "Le service demandé est absent du catalogue officiel."
      });
    }

    // Validation liste blanche category
    const normCat = String(category).trim().toUpperCase();
    if (!ALLOWED_SERVICE_CATEGORIES.has(normCat)) {
      return res.status(400).json({
        success: false,
        error: "INVALID_CATEGORY",
        message: "Catégorie de service invalide."
      });
    }

    // Validation liste blanche urgency (exactement LOW, NORMAL, HIGH, CRITICAL après passage en majuscules)
    const normUrgency = String(urgency ?? 'NORMAL').trim().toUpperCase();
    if (!ALLOWED_URGENCIES.has(normUrgency)) {
      return res.status(400).json({
        success: false,
        error: "INVALID_URGENCY",
        message: "Niveau d'urgence invalide (attendu : LOW, NORMAL, HIGH, CRITICAL)."
      });
    }

    // Validation longueur description (max 500 caractères)
    const descStr = description ? String(description).trim() : "";
    if (descStr.length > 500) {
      return res.status(400).json({
        success: false,
        error: "DESCRIPTION_TOO_LONG",
        message: "La description ne doit pas dépasser 500 caractères."
      });
    }

    // Règle de clôture : pas de nouvelle demande tant qu'une intervention terminée n'a pas été confirmée par le client.
    if (adminDb) {
      try {
        const prev = await adminDb.collection("serviceRequests").where("userId", "==", authUser.uid).limit(50).get();
        const unconfirmed = prev.docs.some((d: any) => {
          const r = d.data();
          return r.status === "COMPLETED" && r.partnerCommission?.status === "PENDING_CONFIRMATION";
        });
        if (unconfirmed) {
          return res.status(409).json({
            success: false,
            error: "Confirmez d'abord votre intervention précédente (travail fait ? accord ?) avant de faire une nouvelle demande.",
            message: "Confirmez d'abord votre intervention précédente (travail fait ? accord ?) avant de faire une nouvelle demande."
          });
        }
      } catch (e) {
        console.warn("[services/request] contrôle de clôture indisponible:", (e as any)?.message || e);
      }
    }

    // Validation location
    const lat = location?.lat;
    const lng = location?.lng;
    const addressStr = location?.address ? String(location.address).trim() : "Abidjan, Côte d'Ivoire";

    if (addressStr.length > 200) {
      return res.status(400).json({
        success: false,
        error: "ADDRESS_TOO_LONG",
        message: "L'adresse de localisation ne doit pas dépasser 200 caractères."
      });
    }

    if (lat !== undefined && (typeof lat !== "number" || isNaN(lat) || lat < -90 || lat > 90)) {
      return res.status(400).json({
        success: false,
        error: "INVALID_LOCATION",
        message: "Latitude invalide."
      });
    }

    if (lng !== undefined && (typeof lng !== "number" || isNaN(lng) || lng < -180 || lng > 180)) {
      return res.status(400).json({
        success: false,
        error: "INVALID_LOCATION",
        message: "Longitude invalide."
      });
    }

    try {
      const rawFirestorePrice = firestoreCatalogItem
        ? (firestoreCatalogItem.estimatedPrice ?? firestoreCatalogItem.price ?? firestoreCatalogItem.prix)
        : undefined;
      const estimatedPrice =
        typeof rawFirestorePrice === "number" && rawFirestorePrice > 0
          ? rawFirestorePrice
          : shopItem
          ? shopItem.price
          : seedItem
          ? seedItem.price
          : 0;

      const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const nowIso = new Date().toISOString();

      const newRequest = {
        requestId,
        userId: authUser.uid,
        userEmail: authUser.email || "",
        serviceId: cleanServiceId,
        category: normCat,
        urgency: normUrgency,
        estimatedPrice,
        currency: "XOF",
        location: {
          lat: typeof lat === "number" ? lat : 5.30966,
          lng: typeof lng === "number" ? lng : -4.01266,
          address: addressStr,
          locationAvailable: Boolean(location?.locationAvailable)
        },
        description: descStr,
        needsQuote: req.body?.needsQuote === true,
        status: "SEARCHING",
        createdAt: nowIso,
        updatedAt: nowIso
      } as any;

      // Numéro du client : gardé sur la demande, montré au prestataire seulement après acceptation.
      let clientPhone = typeof contactPhone === "string" ? contactPhone.replace(/[^0-9+ ]/g, "").trim().slice(0, 20) : "";
      if (!clientPhone) {
        try {
          const u = await adminDb.collection("users").doc(authUser.uid).get();
          const ud: any = u.exists ? u.data() : {};
          clientPhone = String(ud?.phone || ud?.phoneNumber || "").replace(/[^0-9+ ]/g, "").trim().slice(0, 20);
        } catch { /* sans numéro */ }
      }
      if (clientPhone) newRequest.clientPhone = clientPhone;

      const wantsChoice = typeof chosenPartnerId === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(chosenPartnerId);
      if (wantsChoice) {
        // Option payante : prestataire choisi (jetons débités et demande écrite dans la même transaction).
        let founderOk = false;
        try { founderOk = (await verifyFounderAuth(req)).authorized === true; } catch { /* citoyen */ }
        const outcome = await applyChoiceAndCreate({
          db: adminDb, uid: authUser.uid, request: newRequest, requestId,
          chosenPartnerId, rulesAccepted: acceptChoiceRules === true, isFounder: founderOk,
        });
        if (!outcome.ok) return res.status((outcome as any).status).json({ success: false, error: (outcome as any).error, code: (outcome as any).code });
        return res.status(200).json({ success: true, request: outcome.request });
      }

      await adminDb.collection("serviceRequests").doc(requestId).set(newRequest);

      // Notification en temps réel, à la manière d'un VTC : tous les prestataires proches et actifs la reçoivent ; le premier qui accepte la prend.
      void notifyNearbyPartnersShared(adminDb, newRequest, requestId);

      return res.status(200).json({
        success: true,
        request: newRequest
      });
    } catch (err: any) {
      console.error("[Service Request Error]:", err);
      return res.status(400).json({
        success: false,
        error: "REQUEST_CREATION_ERROR",
        message: "Erreur lors de la création de la demande de service."
      });
    }
  });
}

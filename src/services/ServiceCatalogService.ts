import { db, auth } from '../config/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { 
  collection, 
  doc, 
  getDocs, 
  setDoc, 
  updateDoc, 
  query, 
  orderBy, 
  where,
  onSnapshot,
  Unsubscribe 
} from 'firebase/firestore';
import { ServiceModel, ServiceCategory, ServiceCatalogStatus } from '../types';
import { AuditLogRepository } from '../repositories/AuditLogRepository';
import { PartnerService } from './PartnerService';
import { FounderSandboxService } from '../utils/founderSandbox';

export const INITIAL_SERVICE_CATALOG_SEEDS: ServiceModel[] = [
  { 
    serviceId: 's_auto', 
    id: 's_auto',
    category: 'AUTO_ASSISTANCE', 
    catégorie: 'AUTO_ASSISTANCE',
    name: 'Assistance Auto', 
    nom: 'Assistance Auto',
    description: 'Dépannage automobile, batterie & carburant', 
    icon: 'Car', 
    status: 'COMING_SOON', 
    statut: 'COMING_SOON',
    estimatedPrice: 3000,
    price: 3000,
    prix: 3000,
    currency: 'XOF',
    devise: 'XOF',
    commissionRate: 10,
    order: 1,
    ordre: 1,
    createdAt: '2026-10-02T00:00:00.000Z',
    updatedAt: '2026-10-02T00:00:00.000Z'
  },
  { 
    serviceId: 's_towing', 
    id: 's_towing',
    category: 'TOWING', 
    catégorie: 'TOWING',
    name: 'Remorquage & Dépannage', 
    nom: 'Remorquage & Dépannage',
    description: 'Remorquage plateau & treuil', 
    icon: 'Truck', 
    status: 'COMING_SOON', 
    statut: 'COMING_SOON',
    estimatedPrice: 10000,
    price: 10000,
    prix: 10000,
    currency: 'XOF',
    devise: 'XOF',
    commissionRate: 12,
    order: 2,
    ordre: 2,
    createdAt: '2026-10-02T00:00:00.000Z',
    updatedAt: '2026-10-02T00:00:00.000Z'
  },
  { 
    serviceId: 's_mechanic', 
    id: 's_mechanic',
    category: 'MECHANIC', 
    catégorie: 'MECHANIC',
    name: 'Mécanicien à Domicile', 
    nom: 'Mécanicien à Domicile',
    description: 'Diagnostic & réparation mécanique sur place', 
    icon: 'Wrench', 
    status: 'COMING_SOON', 
    statut: 'COMING_SOON',
    estimatedPrice: 5000,
    price: 5000,
    prix: 5000,
    currency: 'XOF',
    devise: 'XOF',
    commissionRate: 10,
    order: 3,
    ordre: 3,
    createdAt: '2026-10-02T00:00:00.000Z',
    updatedAt: '2026-10-02T00:00:00.000Z'
  },
  { 
    serviceId: 's_tire', 
    id: 's_tire',
    category: 'TIRE_SERVICE', 
    catégorie: 'TIRE_SERVICE',
    name: 'Service Pneus & Crevaison', 
    nom: 'Service Pneus & Crevaison',
    description: 'Réparation de pneu, gonflage & changement de roue', 
    icon: 'Disc', 
    status: 'COMING_SOON', 
    statut: 'COMING_SOON',
    estimatedPrice: 2500,
    price: 2500,
    prix: 2500,
    currency: 'XOF',
    devise: 'XOF',
    commissionRate: 8,
    order: 4,
    ordre: 4,
    createdAt: '2026-10-02T00:00:00.000Z',
    updatedAt: '2026-10-02T00:00:00.000Z'
  },
  { 
    serviceId: 's_battery', 
    id: 's_battery',
    category: 'BATTERY', 
    catégorie: 'BATTERY',
    name: 'Remplacement Batterie', 
    nom: 'Remplacement Batterie',
    description: 'Test de charge, booster 12V/24V & remplacement', 
    icon: 'Zap', 
    status: 'COMING_SOON', 
    statut: 'COMING_SOON',
    estimatedPrice: 4000,
    price: 4000,
    prix: 4000,
    currency: 'XOF',
    devise: 'XOF',
    commissionRate: 10,
    order: 5,
    ordre: 5,
    createdAt: '2026-10-02T00:00:00.000Z',
    updatedAt: '2026-10-02T00:00:00.000Z'
  },
  { 
    serviceId: 's_locksmith', 
    id: 's_locksmith',
    category: 'LOCKSMITH', 
    catégorie: 'LOCKSMITH',
    name: 'Serrurerie & Ouverture', 
    nom: 'Serrurerie & Ouverture',
    description: 'Ouverture de portière de véhicule ou domicile bloqué', 
    icon: 'Key', 
    status: 'COMING_SOON', 
    statut: 'COMING_SOON',
    estimatedPrice: 4000,
    price: 4000,
    prix: 4000,
    currency: 'XOF',
    devise: 'XOF',
    commissionRate: 10,
    order: 6,
    ordre: 6,
    createdAt: '2026-10-02T00:00:00.000Z',
    updatedAt: '2026-10-02T00:00:00.000Z'
  },
  { 
    serviceId: 's_moto', 
    id: 's_moto',
    category: 'MOTO_ASSISTANCE', 
    catégorie: 'MOTO_ASSISTANCE',
    name: 'Assistance Deux-Roues', 
    nom: 'Assistance Deux-Roues',
    description: 'Dépannage & remorquage adapté aux motos et scooters', 
    icon: 'Bike', 
    status: 'COMING_SOON', 
    statut: 'COMING_SOON',
    estimatedPrice: 2000,
    price: 2000,
    prix: 2000,
    currency: 'XOF',
    devise: 'XOF',
    commissionRate: 8,
    order: 7,
    ordre: 7,
    createdAt: '2026-10-02T00:00:00.000Z',
    updatedAt: '2026-10-02T00:00:00.000Z'
  },
  { 
    serviceId: 's_fuel', 
    id: 's_fuel',
    category: 'FUEL', 
    catégorie: 'FUEL',
    name: 'Livraison Carburant', 
    nom: 'Livraison Carburant',
    description: 'Livraison d\'urgence d\'essence ou gazole sur route', 
    icon: 'Fuel', 
    status: 'COMING_SOON', 
    statut: 'COMING_SOON',
    estimatedPrice: 2000,
    price: 2000,
    prix: 2000,
    currency: 'XOF',
    devise: 'XOF',
    commissionRate: 8,
    order: 8,
    ordre: 8,
    createdAt: '2026-10-02T00:00:00.000Z',
    updatedAt: '2026-10-02T00:00:00.000Z'
  },
  { 
    serviceId: 's_pharmacy', 
    id: 's_pharmacy',
    category: 'PHARMACY', 
    catégorie: 'PHARMACY',
    name: 'Pharmacie de Garde', 
    nom: 'Pharmacie de Garde',
    description: 'Livraison de médicaments sur ordonnance & urgence', 
    icon: 'Cross', 
    status: 'COMING_SOON', 
    statut: 'COMING_SOON',
    estimatedPrice: 1500,
    price: 1500,
    prix: 1500,
    currency: 'XOF',
    devise: 'XOF',
    commissionRate: 5,
    order: 9,
    ordre: 9,
    createdAt: '2026-10-02T00:00:00.000Z',
    updatedAt: '2026-10-02T00:00:00.000Z'
  },
  { 
    serviceId: 's_medical', 
    id: 's_medical',
    category: 'MEDICAL', 
    catégorie: 'MEDICAL',
    name: 'Assistance Médicale / Secours', 
    nom: 'Assistance Médicale / Secours',
    description: 'Orientation médicale & assistance d\'urgence', 
    icon: 'Stethoscope', 
    status: 'HIDDEN', // Masqué selon consigne souveraine
    statut: 'HIDDEN',
    estimatedPrice: 5000,
    price: 5000,
    prix: 5000,
    currency: 'XOF',
    devise: 'XOF',
    commissionRate: 5,
    order: 10,
    ordre: 10,
    createdAt: '2026-10-02T00:00:00.000Z',
    updatedAt: '2026-10-02T00:00:00.000Z'
  },
  { 
    serviceId: 's_security', 
    id: 's_security',
    category: 'SECURITY', 
    catégorie: 'SECURITY',
    name: 'Sécurité & Escorte', 
    nom: 'Sécurité & Escorte',
    description: 'Intervention de surveillance & accompagnement', 
    icon: 'Shield', 
    status: 'HIDDEN', // Masqué selon consigne souveraine
    statut: 'HIDDEN',
    estimatedPrice: 15000,
    price: 15000,
    prix: 15000,
    currency: 'XOF',
    devise: 'XOF',
    commissionRate: 15,
    order: 11,
    ordre: 11,
    createdAt: '2026-10-02T00:00:00.000Z',
    updatedAt: '2026-10-02T00:00:00.000Z'
  },
  { 
    serviceId: 's_driver', 
    id: 's_driver',
    category: 'DRIVER', 
    catégorie: 'DRIVER',
    name: 'Chauffeur Privé Sobriété', 
    nom: 'Chauffeur Privé Sobriété',
    description: 'Remplacement de chauffeur sur véhicule client', 
    icon: 'UserCheck', 
    status: 'COMING_SOON', 
    statut: 'COMING_SOON',
    estimatedPrice: 8000,
    price: 8000,
    prix: 8000,
    currency: 'XOF',
    devise: 'XOF',
    commissionRate: 12,
    order: 12,
    ordre: 12,
    createdAt: '2026-10-02T00:00:00.000Z',
    updatedAt: '2026-10-02T00:00:00.000Z'
  },
  { 
    serviceId: 's_vtc', 
    id: 's_vtc',
    category: 'VTC', 
    catégorie: 'VTC',
    name: 'VTC & Transport', 
    nom: 'VTC & Transport',
    description: 'Véhicule avec chauffeur pour transport urbain', 
    icon: 'Navigation', 
    status: 'COMING_SOON', 
    statut: 'COMING_SOON',
    estimatedPrice: 3500,
    price: 3500,
    prix: 3500,
    currency: 'XOF',
    devise: 'XOF',
    commissionRate: 10,
    order: 13,
    ordre: 13,
    createdAt: '2026-10-02T00:00:00.000Z',
    updatedAt: '2026-10-02T00:00:00.000Z'
  },
  { 
    serviceId: 's_electrician', 
    id: 's_electrician',
    category: 'ELECTRICIAN', 
    catégorie: 'ELECTRICIAN',
    name: 'Électricien Urgence', 
    nom: 'Électricien Urgence',
    description: 'Dépannage électrique d\'urgence', 
    icon: 'Zap', 
    status: 'COMING_SOON', 
    statut: 'COMING_SOON',
    estimatedPrice: 5000,
    price: 5000,
    prix: 5000,
    currency: 'XOF',
    devise: 'XOF',
    commissionRate: 10,
    order: 14,
    ordre: 14,
    createdAt: '2026-10-02T00:00:00.000Z',
    updatedAt: '2026-10-02T00:00:00.000Z'
  },
  { 
    serviceId: 's_plumber', 
    id: 's_plumber',
    category: 'PLUMBER', 
    catégorie: 'PLUMBER',
    name: 'Plomberie Urgence', 
    nom: 'Plomberie Urgence',
    description: 'Intervention fuite d\'eau & débouchage', 
    icon: 'Droplet', 
    status: 'COMING_SOON', 
    statut: 'COMING_SOON',
    estimatedPrice: 5000,
    price: 5000,
    prix: 5000,
    currency: 'XOF',
    devise: 'XOF',
    commissionRate: 10,
    order: 15,
    ordre: 15,
    createdAt: '2026-10-02T00:00:00.000Z',
    updatedAt: '2026-10-02T00:00:00.000Z'
  }
];

const COLLECTION_NAME = 'serviceCatalog';

export class ServiceCatalogService {
  /**
   * Initializes serviceCatalog collection in Firestore if empty (Founder only for auto-seed)
   */
  static async initServiceCatalogIfEmpty(): Promise<ServiceModel[]> {
    const isFounder = FounderSandboxService.isFounder(undefined, auth?.currentUser);
    if (!db) {
      return isFounder
        ? INITIAL_SERVICE_CATALOG_SEEDS
        : INITIAL_SERVICE_CATALOG_SEEDS.filter(s => s.status !== 'HIDDEN');
    }

    try {
      const colRef = collection(db, COLLECTION_NAME);
      const q = isFounder
        ? query(colRef)
        : query(colRef, where('status', '!=', 'HIDDEN'));
      const snapshot = await getDocs(q);

      if (snapshot.empty) {
        if (!isFounder) {
          return INITIAL_SERVICE_CATALOG_SEEDS.filter(s => s.status !== 'HIDDEN');
        }
        console.log('[ServiceCatalogService] Initialisation des 15 services dans Firestore /serviceCatalog...');
        for (const s of INITIAL_SERVICE_CATALOG_SEEDS) {
          const docRef = doc(db, COLLECTION_NAME, s.serviceId);
          await setDoc(docRef, s, { merge: true });
        }
        return INITIAL_SERVICE_CATALOG_SEEDS;
      }

      const existingDocs = snapshot.docs.map(d => ({
        ...d.data(),
        serviceId: d.id,
        id: d.id
      })) as ServiceModel[];

      // Auto-seed missing services only for Founder
      if (isFounder) {
        const existingIds = new Set(existingDocs.map(d => d.serviceId));
        for (const s of INITIAL_SERVICE_CATALOG_SEEDS) {
          if (!existingIds.has(s.serviceId)) {
            const docRef = doc(db, COLLECTION_NAME, s.serviceId);
            await setDoc(docRef, s);
            existingDocs.push(s);
          }
        }
      }

      existingDocs.sort((a, b) => (a.order || 99) - (b.order || 99));
      return existingDocs;
    } catch (err) {
      console.warn('[ServiceCatalogService] Error accessing serviceCatalog in Firestore, using seeds:', err);
      return isFounder
        ? INITIAL_SERVICE_CATALOG_SEEDS
        : INITIAL_SERVICE_CATALOG_SEEDS.filter(s => s.status !== 'HIDDEN');
    }
  }

  static async initializeCatalogInFirestore(): Promise<ServiceModel[]> {
    return this.initServiceCatalogIfEmpty();
  }

  /**
   * Fetches all services for Founder (includes HIDDEN, COMING_SOON, ACTIVE)
   */
  static async getAllServices(): Promise<ServiceModel[]> {
    return this.initServiceCatalogIfEmpty();
  }

  static subscribeServices(callback: (services: ServiceModel[]) => void): () => void {
    return this.subscribeToCatalog(callback);
  }

  /**
   * Subscribes to real-time service catalog changes from Firestore
   */
  static subscribeToCatalog(callback: (services: ServiceModel[]) => void): () => void {
    if (!db) {
      callback(INITIAL_SERVICE_CATALOG_SEEDS.filter(s => s.status !== 'HIDDEN'));
      return () => {};
    }

    let currentUnsub: Unsubscribe | null = null;

    const runQuery = (user: any) => {
      if (currentUnsub) {
        currentUnsub();
        currentUnsub = null;
      }

      try {
        const isFounder = FounderSandboxService.isFounder(undefined, user);
        const colRef = collection(db, COLLECTION_NAME);
        const q = isFounder
          ? query(colRef)
          : query(colRef, where('status', '!=', 'HIDDEN'));

        currentUnsub = onSnapshot(q, (snapshot) => {
          if (snapshot.empty) {
            if (isFounder) {
              this.initServiceCatalogIfEmpty().then(callback);
            } else {
              callback(INITIAL_SERVICE_CATALOG_SEEDS.filter(s => s.status !== 'HIDDEN'));
            }
          } else {
            const services = snapshot.docs.map(doc => {
              const data = doc.data();
              return {
                ...data,
                serviceId: doc.id,
                id: doc.id,
                name: data.name || data.nom,
                nom: data.nom || data.name,
                status: data.status || data.statut || 'COMING_SOON',
                statut: data.statut || data.status || 'COMING_SOON',
                estimatedPrice: data.estimatedPrice ?? data.price ?? data.prix ?? 3000,
                price: data.price ?? data.estimatedPrice ?? data.prix ?? 3000,
                prix: data.prix ?? data.estimatedPrice ?? data.price ?? 3000,
                currency: data.currency || data.devise || 'XOF',
                devise: data.devise || data.currency || 'XOF',
                commissionRate: data.commissionRate ?? 10,
                order: data.order ?? data.ordre ?? 99,
                ordre: data.ordre ?? data.order ?? 99,
              } as ServiceModel;
            });
            services.sort((a, b) => (a.order || 99) - (b.order || 99));
            callback(services);
          }
        }, () => {
          // En cas d'erreur de permission, retourner les seeds visibles sans lever d'alerte
          callback(INITIAL_SERVICE_CATALOG_SEEDS.filter(s => s.status !== 'HIDDEN'));
        });
      } catch {
        callback(INITIAL_SERVICE_CATALOG_SEEDS.filter(s => s.status !== 'HIDDEN'));
      }
    };

    if (auth) {
      const authUnsub = onAuthStateChanged(auth, (user) => {
        runQuery(user);
      });
      return () => {
        if (currentUnsub) currentUnsub();
        authUnsub();
      };
    } else {
      runQuery(null);
      return () => {
        if (currentUnsub) currentUnsub();
      };
    }
  }

  /**
   * Returns services ready for Citizen display:
   * - HIDDEN services are excluded completely
   * - COMING_SOON services appear grayed out
   * - Services without any ACTIVE real partner (no demo) appear as COMING_SOON
   */
  static async getCitizenServices(): Promise<{ service: ServiceModel; isComingSoon: boolean; hasActivePartner: boolean }[]> {
    const catalog = await this.getAllServices();
    const realPartners = await PartnerService.getAllPartners(false); // exclude demo

    return catalog
      .filter(s => s.status !== 'HIDDEN' && s.statut !== 'HIDDEN')
      .map(service => {
        const cat = (service.category || '').toUpperCase();
        const activePartnerCount = realPartners.filter(p => 
          p.status === 'ACTIVE' && 
          p.availability === 'AVAILABLE' &&
          p.serviceCategories?.some(c => c.toUpperCase() === cat)
        ).length;

        const hasActivePartner = activePartnerCount > 0;
        const isComingSoon = service.status === 'COMING_SOON' || !hasActivePartner;

        return {
          service,
          isComingSoon,
          hasActivePartner
        };
      });
  }

  /**
   * Legacy simple active services method for backwards compatibility
   */
  static async getActiveServices(): Promise<ServiceModel[]> {
    const list = await this.getCitizenServices();
    return list.filter(item => !item.isComingSoon).map(item => item.service);
  }

  /**
   * Updates a service in the catalog (Founder Trône only) and writes to deploymentAuditLogs
   */
  static async updateService(
    serviceId: string, 
    updates: Partial<ServiceModel>, 
    founderEmail: string,
    previousSnapshot?: ServiceModel
  ): Promise<boolean> {
    if (!db) return false;

    try {
      const docRef = doc(db, COLLECTION_NAME, serviceId);
      const now = new Date().toISOString();

      const payload: Record<string, any> = {
        ...updates,
        updatedAt: now
      };

      if (updates.name) payload.nom = updates.name;
      if (updates.status) payload.statut = updates.status;
      if (updates.estimatedPrice !== undefined) {
        payload.price = updates.estimatedPrice;
        payload.prix = updates.estimatedPrice;
      }
      if (updates.order !== undefined) payload.ordre = updates.order;
      if (updates.category) payload.catégorie = updates.category;

      await updateDoc(docRef, payload);

      // Audit Log write
      await AuditLogRepository.logDeploymentAction({
        targetType: 'SERVICE',
        targetId: serviceId,
        targetName: updates.name || previousSnapshot?.name || serviceId,
        action: `Modification service catalogue (${serviceId})`,
        previousValue: previousSnapshot ? {
          status: previousSnapshot.status,
          price: previousSnapshot.estimatedPrice,
          commission: previousSnapshot.commissionRate,
          order: previousSnapshot.order
        } : {},
        newValue: {
          status: updates.status,
          price: updates.estimatedPrice,
          commission: updates.commissionRate,
          order: updates.order
        },
        founderEmail: founderEmail || 'founder',
        details: `Mise à jour Souveraine : Statut=${updates.status || 'inchangé'}, Prix=${updates.estimatedPrice ?? 'inchangé'} XOF, Commission=${updates.commissionRate ?? 'inchangé'}%`
      });

      return true;
    } catch (err) {
      console.error('[ServiceCatalogService] Error updating service:', err);
      return false;
    }
  }
}

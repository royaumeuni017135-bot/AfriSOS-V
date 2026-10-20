import { db } from '../config/firebase';
import { collection, doc, getDoc, getDocs, query, where, updateDoc, setDoc, deleteField } from 'firebase/firestore';
import { Partner, PartnerStatus, VerificationStatus, AvailabilityStatus } from '../types';

const PARTNERS_COLLECTION = 'partners';

export const INITIAL_PARTNER_SEEDS: Partner[] = [
  {
    partnerId: 'part_001',
    userId: 'user_p001',
    businessName: 'Kouassi Dépannage',
    displayName: 'Kouassi Remorquage & Dépannage',
    serviceCategories: ['TOWING', 'AUTO_ASSISTANCE', 'TIRE_SERVICE'],
    status: 'ACTIVE',
    verificationStatus: 'VERIFIED',
    trustScore: 92,
    rating: 4.8,
    reviewCount: 124,
    acceptanceRate: 98,
    avgResponseTimeMins: 4,
    completedJobsCount: 450,
    cancellationRate: 1,
    location: {
      lat: 5.31200,
      lng: -4.01000,
      zone: 'Zone 4',
      city: 'Abidjan'
    },
    availability: 'AVAILABLE',
    commissionRate: 10,
    contactPhone: '+225 07 07 01 02 03',
    isDemo: true,
    createdAt: '2025-01-10T08:00:00.000Z',
    updatedAt: new Date().toISOString()
  },
  {
    partnerId: 'part_002',
    userId: 'user_p002',
    businessName: 'Abidjan Auto Dépannage',
    displayName: 'Abidjan Auto Assistance',
    serviceCategories: ['AUTO_ASSISTANCE', 'MECHANIC', 'BATTERY', 'TOWING'],
    status: 'ACTIVE',
    verificationStatus: 'VERIFIED',
    trustScore: 88,
    rating: 4.6,
    reviewCount: 89,
    acceptanceRate: 92,
    avgResponseTimeMins: 7,
    completedJobsCount: 310,
    cancellationRate: 3,
    location: {
      lat: 5.33500,
      lng: -4.01800,
      zone: 'Cocody',
      city: 'Abidjan'
    },
    availability: 'AVAILABLE',
    commissionRate: 10,
    contactPhone: '+225 05 05 11 22 33',
    isDemo: true,
    createdAt: '2025-01-12T10:00:00.000Z',
    updatedAt: new Date().toISOString()
  },
  {
    partnerId: 'part_003',
    userId: 'user_p003',
    businessName: 'Moto Secours',
    displayName: 'Moto Secours & Crevaison',
    serviceCategories: ['MOTO_ASSISTANCE', 'TIRE_SERVICE', 'FUEL'],
    status: 'ACTIVE',
    verificationStatus: 'VERIFIED',
    trustScore: 85,
    rating: 4.9,
    reviewCount: 65,
    acceptanceRate: 95,
    avgResponseTimeMins: 3,
    completedJobsCount: 210,
    cancellationRate: 2,
    location: {
      lat: 5.31500,
      lng: -4.02000,
      zone: 'Marcory',
      city: 'Abidjan'
    },
    availability: 'AVAILABLE',
    commissionRate: 8,
    contactPhone: '+225 01 01 44 55 66',
    isDemo: true,
    createdAt: '2025-02-01T09:00:00.000Z',
    updatedAt: new Date().toISOString()
  },
  {
    partnerId: 'part_004',
    userId: 'user_p004',
    businessName: 'Pharmacie de la République',
    displayName: 'Pharmacie de la République (Garde)',
    serviceCategories: ['PHARMACY', 'MEDICAL'],
    status: 'ACTIVE',
    verificationStatus: 'VERIFIED',
    trustScore: 96,
    rating: 4.9,
    reviewCount: 340,
    acceptanceRate: 100,
    avgResponseTimeMins: 2,
    completedJobsCount: 1200,
    cancellationRate: 0,
    location: {
      lat: 5.32000,
      lng: -4.01500,
      zone: 'Plateau',
      city: 'Abidjan'
    },
    availability: 'AVAILABLE',
    commissionRate: 5,
    contactPhone: '+225 27 20 21 22 23',
    isDemo: true,
    createdAt: '2025-01-01T08:00:00.000Z',
    updatedAt: new Date().toISOString()
  },
  {
    partnerId: 'part_005',
    userId: 'user_p005',
    businessName: 'Garage Yopougon',
    displayName: 'Mécanique Yopougon',
    serviceCategories: ['MECHANIC', 'BATTERY', 'ELECTRICIAN'],
    status: 'ACTIVE',
    verificationStatus: 'PENDING',
    trustScore: 65,
    rating: 4.2,
    reviewCount: 18,
    acceptanceRate: 80,
    avgResponseTimeMins: 12,
    completedJobsCount: 45,
    cancellationRate: 8,
    location: {
      lat: 5.35000,
      lng: -4.08000,
      zone: 'Yopougon',
      city: 'Abidjan'
    },
    availability: 'AVAILABLE',
    commissionRate: 10,
    contactPhone: '+225 07 44 33 22 11',
    isDemo: true,
    createdAt: '2025-03-01T11:00:00.000Z',
    updatedAt: new Date().toISOString()
  },
  {
    partnerId: 'part_006',
    userId: 'user_p006',
    businessName: 'Assistance Médicale Plateau',
    displayName: 'Dr. Touré Assistance Médicale',
    serviceCategories: ['MEDICAL', 'EMERGENCY_ASSISTANCE'],
    status: 'ACTIVE',
    verificationStatus: 'VERIFIED',
    trustScore: 94,
    rating: 4.8,
    reviewCount: 95,
    acceptanceRate: 97,
    avgResponseTimeMins: 5,
    completedJobsCount: 280,
    cancellationRate: 1,
    location: {
      lat: 5.32500,
      lng: -4.01200,
      zone: 'Plateau',
      city: 'Abidjan'
    },
    availability: 'BUSY',
    commissionRate: 5,
    contactPhone: '+225 07 08 09 10 11',
    isDemo: true,
    createdAt: '2025-01-15T08:00:00.000Z',
    updatedAt: new Date().toISOString()
  },
  {
    partnerId: 'part_007',
    userId: 'user_p007',
    businessName: 'Afrilock Serrurerie & Sécurité',
    displayName: 'Serrurerie & Ouverture',
    serviceCategories: ['LOCKSMITH', 'SECURITY', 'AUTO_ASSISTANCE'],
    status: 'ACTIVE',
    verificationStatus: 'VERIFIED',
    trustScore: 82,
    rating: 4.5,
    reviewCount: 42,
    acceptanceRate: 90,
    avgResponseTimeMins: 8,
    completedJobsCount: 110,
    cancellationRate: 4,
    location: {
      lat: 5.30800,
      lng: -4.00500,
      zone: 'Zone 3',
      city: 'Abidjan'
    },
    availability: 'AVAILABLE',
    commissionRate: 10,
    contactPhone: '+225 05 66 77 88 99',
    isDemo: true,
    createdAt: '2025-02-10T14:00:00.000Z',
    updatedAt: new Date().toISOString()
  },
  {
    partnerId: 'part_008_suspended',
    userId: 'user_p008',
    businessName: 'Partenaire Suspendu Test',
    displayName: 'Services Auto Bloqué',
    serviceCategories: ['AUTO_ASSISTANCE', 'TOWING'],
    status: 'SUSPENDED',
    verificationStatus: 'VERIFIED',
    trustScore: 20,
    rating: 2.1,
    reviewCount: 12,
    location: {
      lat: 5.30900,
      lng: -4.01100,
      zone: 'Zone 4',
      city: 'Abidjan'
    },
    availability: 'AVAILABLE',
    isDemo: true,
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: new Date().toISOString()
  },
  {
    partnerId: 'part_009_offline',
    userId: 'user_p009',
    businessName: 'Partenaire Inactif Soir',
    displayName: 'Dépannage Nuit Hors-Ligne',
    serviceCategories: ['AUTO_ASSISTANCE', 'MOTO_ASSISTANCE'],
    status: 'ACTIVE',
    verificationStatus: 'VERIFIED',
    trustScore: 88,
    rating: 4.7,
    reviewCount: 50,
    location: {
      lat: 5.31000,
      lng: -4.01200,
      zone: 'Zone 4',
      city: 'Abidjan'
    },
    availability: 'OFFLINE',
    isDemo: true,
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: new Date().toISOString()
  }
];

export class PartnerService {
  /**
   * Fetch all partner candidates from Firestore with initial fallback
   * includeDemo: false in production citizen matching and display
   */
  static async getAllPartners(includeDemo: boolean = false): Promise<Partner[]> {
    let pool: Partner[] = INITIAL_PARTNER_SEEDS;
    if (db) {
      try {
        const q = query(collection(db, PARTNERS_COLLECTION));
        const querySnapshot = await getDocs(q);
        const docs = querySnapshot.docs.map(doc => doc.data() as Partner);
        
        if (docs.length > 0) {
          const existingIds = new Set(docs.map(d => d.partnerId));
          const missingSeeds = INITIAL_PARTNER_SEEDS.filter(s => !existingIds.has(s.partnerId));
          pool = [...docs, ...missingSeeds];
        }
      } catch (error) {
        console.warn('[PartnerService] Firestore query error, using initial seeds:', error);
      }
    }

    if (!includeDemo) {
      return pool
        .filter(p => p.isDemo !== true)
        .map(({ contactPhone, ...publicProfile }) => publicProfile as Partner);
    }
    return pool;
  }

  /**
   * Fetch partner by ID
   */
  static async getPartner(partnerId: string): Promise<Partner | null> {
    const all = await this.getAllPartners(true);
    return all.find(p => p.partnerId === partnerId) || null;
  }

  /**
   * Gets active partners by categories
   */
  static async getActivePartnersByCategories(categories: string[], includeDemo: boolean = false): Promise<Partner[]> {
    const all = await this.getAllPartners(includeDemo);
    return all.filter(p => 
      p.status === 'ACTIVE' && 
      p.serviceCategories.some(cat => categories.map(c => c.toUpperCase()).includes(cat.toUpperCase()))
    );
  }

  /**
   * Update partner availability
   */
  static async updateAvailability(partnerId: string, availability: AvailabilityStatus): Promise<boolean> {
    if (!db) return false;
    try {
      const docRef = doc(db, PARTNERS_COLLECTION, partnerId);
      await updateDoc(docRef, { 
        availability,
        updatedAt: new Date().toISOString()
      });
      return true;
    } catch (error) {
      console.error('[PartnerService] Error updating availability:', error);
      return false;
    }
  }

  /**
   * Create or update a partner profile (contactPhone isolated in private subcollection)
   */
  static async savePartner(partner: Partner): Promise<boolean> {
    if (!db) return false;
    try {
      const { contactPhone, ...publicPartnerData } = partner;
      const docRef = doc(db, PARTNERS_COLLECTION, partner.partnerId);
      await setDoc(
        docRef,
        {
          ...publicPartnerData,
          contactPhone: deleteField()
        },
        { merge: true }
      );
      if (contactPhone) {
        const privateContactRef = doc(db, PARTNERS_COLLECTION, partner.partnerId, 'private', 'contact');
        await setDoc(
          privateContactRef,
          {
            partnerId: partner.partnerId,
            contactPhone,
            updatedAt: new Date().toISOString()
          },
          { merge: true }
        );
      }
      return true;
    } catch (error) {
      console.error('[PartnerService] Error saving partner:', error);
      return false;
    }
  }

  /**
   * Retrieves isolated private contactPhone from /partners/{partnerId}/private/contact
   */
  static async getPartnerContactPhone(partnerId: string): Promise<string | null> {
    if (!db) return null;
    try {
      const contactDocRef = doc(db, PARTNERS_COLLECTION, partnerId, 'private', 'contact');
      const contactSnap = await getDoc(contactDocRef);
      if (contactSnap.exists()) {
        return contactSnap.data()?.contactPhone || null;
      }
    } catch (error) {
      console.warn(`[PartnerService] Private contact read note for ${partnerId}:`, error);
    }
    return null;
  }
}

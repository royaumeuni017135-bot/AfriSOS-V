import { 
  SentinelProfile, 
  SentinelApplication, 
  SentinelAction, 
  SentinelMission, 
  SentinelAppeal,
  SentinelRankTitle,
  SentinelRole,
  SentinelStatus,
  SentinelleUser,
  Badge
} from '../types';
import { db, auth, isFirestore } from '../config/firebase';
import { getSafePublicAvatar } from '../utils/publicIdentity';
import { 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  setDoc, 
  updateDoc, 
  addDoc, 
  query, 
  where, 
  orderBy, 
  limit, 
  serverTimestamp, deleteField } from 'firebase/firestore';
import { FOUNDER_EMAIL, isSupremeFounder } from '../config/founder';
export { FOUNDER_EMAIL, isSupremeFounder };

// XP Thresholds and Rank Mapping
export const SENTINEL_RANK_THRESHOLDS: { rank: SentinelRankTitle; minXp: number; role: SentinelRole }[] = [
  { rank: '🌱 SENTINELLE INITIÉE', minXp: 0, role: 'SENTINEL' },
  { rank: '🛡 SENTINELLE ACTIVE', minXp: 500, role: 'SENTINEL' },
  { rank: '⭐ SENTINELLE EXPERTE', minXp: 1500, role: 'SENTINEL' },
  { rank: '🏅 SENTINELLE SENIOR', minXp: 3500, role: 'SENIOR_SENTINEL' },
  { rank: '👑 SENTINELLE LEAD', minXp: 7000, role: 'LEAD_SENTINEL' },
];

export function getSentinelRankForXp(xp: number): { rank: SentinelRankTitle; role: SentinelRole } {
  let matched = SENTINEL_RANK_THRESHOLDS[0];
  for (const item of SENTINEL_RANK_THRESHOLDS) {
    if (xp >= item.minXp) {
      matched = item;
    } else {
      break;
    }
  }
  return { rank: matched.rank, role: matched.role };
}

export function getNextSentinelRankInfo(xp: number): { nextRank: SentinelRankTitle | null; xpNeeded: number } {
  for (const item of SENTINEL_RANK_THRESHOLDS) {
    if (xp < item.minXp) {
      return { nextRank: item.rank, xpNeeded: item.minXp - xp };
    }
  }
  return { nextRank: null, xpNeeded: 0 };
}

// Local Storage Keys for Offline / Demo Mode Sync
const STORAGE_KEYS = {
  APPLICATIONS: 'afrisos_sentinel_applications_v1',
  PROFILES: 'afrisos_sentinel_profiles_v1',
  ACTIONS: 'afrisos_sentinel_actions_v1',
  MISSIONS: 'afrisos_sentinel_missions_v1',
  APPEALS: 'afrisos_sentinel_appeals_v1',
  AUDIT_LOGS: 'afrisos_sentinel_audit_v1'
};

// Initial Sample Missions for AfriSOS Network
export const INITIAL_MISSIONS: SentinelMission[] = [
  {
    id: 'm1',
    title: 'Vérification Inondation Boulevard Latrille',
    description: 'Inspecter la praticabilité de la voie après les pluies torrentielles à Cocody.',
    zone: 'Abidjan - Cocody',
    priority: 'HAUTE',
    status: 'AVAILABLE',
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 86400000 * 2).toISOString(),
    xpReward: 25
  },
  {
    id: 'm2',
    title: 'Surveillance Trafic Carrefour Akwaba',
    description: 'Confirmer la reprise fluide de la circulation suite au ralentissement signalé.',
    zone: 'Abidjan - Port-Bouët',
    priority: 'MOYENNE',
    status: 'AVAILABLE',
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 86400000).toISOString(),
    xpReward: 25
  },
  {
    id: 'm3',
    title: 'Alerte Coupure d\'Électricité Plateau',
    description: 'Confirmer la panne de secteur dans les immeubles administratifs du Plateau.',
    zone: 'Abidjan - Plateau',
    priority: 'URGENTE',
    status: 'AVAILABLE',
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 86400000 * 3).toISOString(),
    xpReward: 30
  }
];

export const OFFICIAL_SENTINEL_BADGES: Badge[] = [
  {
    id: 'sb_1',
    name: '🛡️ Première Veille',
    description: 'Première contribution officielle validée sur le réseau AfriSOS.',
    icon: '🛡️',
    unlocked: true,
    unlockedAt: 'Aujourd\'hui',
    category: 'guardian'
  },
  {
    id: 'sb_2',
    name: '🔎 Observateur',
    description: '10 confirmations d\'incidents pertinentes et indépendantes.',
    icon: '🔎',
    unlocked: false,
    category: 'community'
  },
  {
    id: 'sb_3',
    name: '🌍 Sentinelle Locale',
    description: '50 contributions fiables enregistrées dans sa zone principale.',
    icon: '🌍',
    unlocked: false,
    category: 'reporter'
  },
  {
    id: 'sb_4',
    name: '⚡ Réactivité',
    description: 'Validation en moins de 15 minutes d\'un incident critique.',
    icon: '⚡',
    unlocked: false,
    category: 'special'
  },
  {
    id: 'sb_5',
    name: '🏆 Fiabilité Élite',
    description: 'Maintien d\'un score de confiance supérieur à 90% sur 30 jours.',
    icon: '🏆',
    unlocked: false,
    category: 'guardian'
  },
  {
    id: 'sb_6',
    name: '👑 Médaille d\'Or du Fondateur',
    description: 'Décerne uniquement par décision officielle du Fondateur d\'AfriSOS.',
    icon: '👑',
    unlocked: false,
    category: 'founder'
  }
];

export interface SentinelEligibilityConfig {
  minReports: number;
  minConfirmed: number;
  minTrustScore: number;
  minAccountAgeDays: number;
  betaSentinelsThreshold: number;
  forceStrictRule: boolean;
  disableStrictRule: boolean;
  minValidationThreshold: number;
}

export const DEFAULT_SENTINEL_CONFIG: SentinelEligibilityConfig = {
  minReports: 20,
  minConfirmed: 15,
  minTrustScore: 70,
  minAccountAgeDays: 15,
  betaSentinelsThreshold: 5,
  forceStrictRule: false,
  disableStrictRule: false,
  minValidationThreshold: 15
};

export class SentinelService {

  // --- CONFIGURATION DE SEUILS ET REGLES (FIRESTORE) ---
  
  static getCachedConfig(): SentinelEligibilityConfig {
    try {
      const raw = localStorage.getItem('afrisos_sentinel_config_v1');
      if (raw) {
        return JSON.parse(raw);
      }
    } catch (e) {
      console.warn('[SentinelService] Error reading cached config:', e);
    }
    return { ...DEFAULT_SENTINEL_CONFIG };
  }

  static async fetchConfig(): Promise<SentinelEligibilityConfig> {
    const fallback = this.getCachedConfig();
    if (!isFirestore(db)) {
      return fallback;
    }
    try {
      const docRef = doc(db, 'config', 'sentinelEligibility');
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const data = snap.data();
        const config: SentinelEligibilityConfig = {
          minReports: typeof data.minReports === 'number' ? data.minReports : fallback.minReports,
          minConfirmed: typeof data.minConfirmed === 'number' ? data.minConfirmed : fallback.minConfirmed,
          minTrustScore: typeof data.minTrustScore === 'number' ? data.minTrustScore : fallback.minTrustScore,
          minAccountAgeDays: typeof data.minAccountAgeDays === 'number' ? data.minAccountAgeDays : fallback.minAccountAgeDays,
          betaSentinelsThreshold: typeof data.betaSentinelsThreshold === 'number' ? data.betaSentinelsThreshold : fallback.betaSentinelsThreshold,
          forceStrictRule: typeof data.forceStrictRule === 'boolean' ? data.forceStrictRule : fallback.forceStrictRule,
          disableStrictRule: typeof data.disableStrictRule === 'boolean' ? data.disableStrictRule : fallback.disableStrictRule,
          minValidationThreshold: typeof data.minValidationThreshold === 'number' ? data.minValidationThreshold : fallback.minValidationThreshold
        };
        localStorage.setItem('afrisos_sentinel_config_v1', JSON.stringify(config));
        return config;
      }
    } catch (err) {
      console.warn('[SentinelService] Failed to fetch eligibility config from Firestore:', err);
    }
    return fallback;
  }

  static async saveConfig(config: SentinelEligibilityConfig): Promise<boolean> {
    try {
      localStorage.setItem('afrisos_sentinel_config_v1', JSON.stringify(config));
      if (isFirestore(db)) {
        const docRef = doc(db, 'config', 'sentinelEligibility');
        await setDoc(docRef, config, { merge: true });
        return true;
      }
    } catch (err) {
      console.error('[SentinelService] Failed to save config to Firestore:', err);
    }
    return false;
  }

  // --- 1. APPLICATIONS ---

  static async submitApplication(appData: {
    userId: string;
    userName: string;
    userEmail: string;
    userAvatar?: string;
    motivation: string;
    zone: string;
    language: string;
    experience: string;
    fullName?: string;
    phone?: string;
    idCardUrl?: string;
    idCardFrontUrl?: string;
    idCardBackUrl?: string;
    birthDate?: string;
    residentialAddress?: string;
    profession?: string;
    emergencyContactName?: string;
    emergencyContactPhone?: string;
    weeklyAvailability?: string;
    consentAccepted?: boolean;
  }): Promise<SentinelApplication> {
    const newApp: SentinelApplication = {
      id: `app_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      userId: appData.userId,
      userName: appData.userName,
      userEmail: appData.userEmail,
      userAvatar: getSafePublicAvatar(appData.userAvatar),
      createdAt: new Date().toISOString(),
      status: 'PENDING',
      motivation: appData.motivation,
      zone: appData.zone,
      language: appData.language,
      experience: appData.experience,
      fullName: appData.fullName,
      phone: appData.phone,
      idCardUrl: appData.idCardUrl,
      idCardFrontUrl: appData.idCardFrontUrl,
      idCardBackUrl: appData.idCardBackUrl,
      birthDate: appData.birthDate,
      residentialAddress: appData.residentialAddress,
      profession: appData.profession,
      emergencyContactName: appData.emergencyContactName,
      emergencyContactPhone: appData.emergencyContactPhone,
      weeklyAvailability: appData.weeklyAvailability,
      consentAccepted: appData.consentAccepted
    };

    // Save locally
    const existing = this.getStoredApplications();
    // Prevent duplicate pending
    const existingIndex = existing.findIndex(a => a.userId === appData.userId && a.status === 'PENDING');
    if (existingIndex >= 0) {
      existing[existingIndex] = newApp;
    } else {
      existing.unshift(newApp);
    }
    localStorage.setItem(STORAGE_KEYS.APPLICATIONS, JSON.stringify(existing));

    // Save to Firestore /sentinelApplications if db configured
    if (isFirestore(db)) {
      try {
        const appRef = doc(db, 'sentinelApplications', newApp.id);
        await setDoc(appRef, newApp);
      } catch (err) {
        console.warn('[SentinelService] Firestore submitApplication error:', err);
      }
    }

    return newApp;
  }

  static getStoredApplications(): SentinelApplication[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.APPLICATIONS);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  static async getApplications(userId?: string): Promise<SentinelApplication[]> {
    return this.fetchApplicationsForFounder(userId);
  }

  static async fetchApplicationsForFounder(userId?: string): Promise<SentinelApplication[]> {
    const isFounderUser = isSupremeFounder();
    const effectiveUid = userId || auth?.currentUser?.uid;
    const localAll = this.getStoredApplications();
    const local = isFounderUser
      ? localAll
      : effectiveUid
        ? localAll.filter(a => a.userId === effectiveUid)
        : [];

    if (!isFirestore(db)) return local;

    try {
      const colRef = collection(db, 'sentinelApplications');
      const q = isFounderUser
        ? colRef
        : effectiveUid
          ? query(colRef, where('userId', '==', effectiveUid))
          : null;
      if (!q) return local;

      const snap = await getDocs(q);
      const remoteApps: SentinelApplication[] = [];
      snap.forEach(d => {
        remoteApps.push({ id: d.id, ...d.data() } as SentinelApplication);
      });
      // Merge
      const map = new Map<string, SentinelApplication>();
      local.forEach(a => map.set(a.id, a));
      remoteApps.forEach(a => map.set(a.id, a));
      return Array.from(map.values()).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } catch {
      return local;
    }
  }

  static async reviewApplication(
    appId: string, 
    status: 'APPROVED' | 'REJECTED', 
    reviewerEmail: string,
    note?: string
  ): Promise<void> {
    const apps = this.getStoredApplications();
    const target = apps.find(a => a.id === appId);
    if (target) {
      target.status = status;
      target.reviewedAt = new Date().toISOString();
      target.reviewedBy = reviewerEmail;
      target.reviewNote = note;
      localStorage.setItem(STORAGE_KEYS.APPLICATIONS, JSON.stringify(apps));

      // If approved, create or update sentinel profile
      if (status === 'APPROVED') {
        await this.createOrPromoteSentinelProfile(target.userId, target.userName, target.userEmail, target.userAvatar, target.zone);
      }
    }

    if (isFirestore(db)) {
      try {
        const ref = doc(db, 'sentinelApplications', appId);
        await updateDoc(ref, {
          status,
          reviewedAt: new Date().toISOString(),
          reviewedBy: reviewerEmail,
          reviewNote: note || ''
        });
      } catch (err) {
        console.warn('[SentinelService] Firestore reviewApplication error:', err);
      }
    }

    this.recordAuditLog(reviewerEmail, `Reviewed application ${appId}: ${status}`, target?.userId);
  }

  // --- RBAC & PERMISSIONS ENGINE ---
  static ROLE_PERMISSIONS: Record<SentinelRole, string[]> = {
    'FOUNDER': [
      'VIEW_SENTINELS', 'CREATE_SENTINEL', 'ASSIGN_ZONE', 
      'PAUSE_SENTINEL', 'SUSPEND_SENTINEL', 'REVOKE_SENTINEL', 
      'VIEW_REPORTS', 'VERIFY_REPORTS'
    ],
    'COFOUNDER': [
      'VIEW_SENTINELS', 'CREATE_SENTINEL', 'ASSIGN_ZONE', 
      'PAUSE_SENTINEL', 'SUSPEND_SENTINEL', 'REVOKE_SENTINEL', 
      'VIEW_REPORTS', 'VERIFY_REPORTS'
    ],
    'ADMIN': [
      'VIEW_SENTINELS', 'CREATE_SENTINEL', 'ASSIGN_ZONE', 
      'PAUSE_SENTINEL', 'SUSPEND_SENTINEL', 'REVOKE_SENTINEL', 
      'VIEW_REPORTS', 'VERIFY_REPORTS'
    ],
    'LEAD_SENTINEL': [
      'VIEW_SENTINELS', 'ASSIGN_ZONE', 'PAUSE_SENTINEL', 
      'VIEW_REPORTS', 'VERIFY_REPORTS'
    ],
    'SENIOR_SENTINEL': [
      'VIEW_SENTINELS', 'VIEW_REPORTS', 'VERIFY_REPORTS'
    ],
    'SENTINEL': [
      'VIEW_REPORTS', 'VERIFY_REPORTS'
    ],
    'USER': []
  };

  static hasPermission(role: SentinelRole, permission: string): boolean {
    const perms = this.ROLE_PERMISSIONS[role] || [];
    return perms.includes(permission);
  }

  static checkPermission(role: SentinelRole, permission: string): void {
    if (!this.hasPermission(role, permission)) {
      throw new Error(`Accès refusé : permission ${permission} manquante pour le rôle ${role}`);
    }
  }

  // --- 2. SENTINEL PROFILES ---

  static async createOrPromoteSentinelProfile(
    userId: string, 
    userName: string, 
    userEmail?: string, 
    avatar?: string, 
    zone?: string,
    actorEmail: string = 'SUPREME_FOUNDER',
    actorRole: SentinelRole = 'FOUNDER'
  ): Promise<SentinelProfile> {
    this.checkPermission(actorRole, 'CREATE_SENTINEL');

    const profiles = this.getStoredProfiles();
    let profile = profiles.find(p => p.userId === userId);

    if (!profile) {
      profile = {
        userId,
        sentinelId: `S-${userId.substring(0, 4).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`,
        userName,
        userEmail,
        avatar: getSafePublicAvatar(avatar, 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'),
        role: 'SENTINEL',
        rankTitle: '🛡 SENTINELLE ACTIVE',
        xp: 500,
        trustScore: 85,
        totalReports: 1,
        confirmedReports: 1,
        reliabilityRate: 100,
        completedMissions: 0,
        primaryZone: zone || 'Abidjan - Cocody',
        assignedZones: zone ? [zone] : ['Abidjan - Cocody'],
        priority: 'NORMAL',
        status: 'ACTIVE',
        founderBadgeGranted: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        verifiedAt: new Date().toISOString(),
        verifiedBy: actorEmail,
        lastActivityAt: new Date().toISOString(),
        assignmentHistory: []
      };
      profiles.unshift(profile);
    } else {
      profile.role = 'SENTINEL';
      profile.status = 'ACTIVE';
      profile.verifiedAt = new Date().toISOString();
      profile.verifiedBy = actorEmail;
      profile.updatedAt = new Date().toISOString();
    }

    localStorage.setItem(STORAGE_KEYS.PROFILES, JSON.stringify(profiles));

    if (isFirestore(db)) {
      try {
        const ref = doc(db, 'sentinelProfiles', userId);
        // Confidentialité : le profil Sentinelle est lisible publiquement.
        // On n'y écrit JAMAIS l'e-mail de la personne ni l'e-mail de celui qui l'a validée,
        // et on retire ceux qui auraient été enregistrés avant.
        const { userEmail: _privateEmail, verifiedBy: _privateVerifier, ...publicProfile } = profile as any;
        // Même règle pour le nom : jamais le vrai nom (nom Google, début d'e-mail).
        // Modèle des Veilleurs : « Veilleur-225-123 » devient « Sentinelle-225-123 ».
        let realPseudo = '';
        try {
          const uSnap = await getDoc(doc(db, 'users', userId));
          realPseudo = String((uSnap.exists() ? uSnap.data()?.publicPseudo : '') || '').trim();
        } catch { /* pas de pseudo lisible : repli ci-dessous */ }
        const publicName = /^Veilleur[\s-]/i.test(realPseudo)
          ? realPseudo.replace(/^Veilleur/i, 'Sentinelle')
          : `Sentinelle ${String(publicProfile.sentinelId || '').trim()}`.trim();
        await setDoc(ref, { ...publicProfile, userName: publicName, userEmail: deleteField(), verifiedBy: deleteField() }, { merge: true });
        // Update user role document in /users/{uid} as well
        const userRef = doc(db, 'users', userId);
        await updateDoc(userRef, {
          role: 'SENTINEL',
          isOfficialNeighborhoodSentinelle: true,
          status: '🛡 Sentinelle Officielle'
        });
      } catch (err) {
        console.warn('[SentinelService] Firestore profile promotion error:', err);
      }
    }

    this.recordAuditLog(actorEmail, `Création/Promotion de la sentinelle ${userName} (${userId})`, userId);

    return profile;
  }

  static getStoredProfiles(): SentinelProfile[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.PROFILES);
      const list: any[] = raw ? JSON.parse(raw) : [];
      
      // Inject fallback mock sentinels if localstorage is empty to have pre-populated real data
      if (list.length === 0) {
        const mockProfiles: SentinelProfile[] = [
          {
            userId: 'usr-1',
            sentinelId: 'S-DIOP-4820',
            userName: 'Moussa Diop',
            userEmail: 'moussa_at_afrisos.org',
            avatar: 'https://images.unsplash.com/photo-1522529599102-193c0d76b5b6?w=150',
            role: 'SENTINEL',
            rankTitle: '🛡 SENTINELLE ACTIVE',
            xp: 4200,
            trustScore: 92,
            totalReports: 12,
            confirmedReports: 11,
            reliabilityRate: 91,
            completedMissions: 8,
            primaryZone: 'Abidjan - Yopougon',
            assignedZones: ['Abidjan - Yopougon', 'Abidjan - Attécoubé'],
            priority: 'HIGH',
            status: 'ACTIVE',
            founderBadgeGranted: true,
            createdAt: new Date(Date.now() - 30 * 86400000).toISOString(),
            updatedAt: new Date().toISOString(),
            verifiedAt: new Date(Date.now() - 29 * 86400000).toISOString(),
            verifiedBy: 'SUPREME_FOUNDER',
            lastActivityAt: new Date(Date.now() - 3600000).toISOString(),
            assignmentHistory: [
              { zone: 'Abidjan - Yopougon', assignedAt: new Date(Date.now() - 29 * 86400000).toISOString(), action: 'ASSIGN', by: 'SUPREME_FOUNDER' },
              { zone: 'Abidjan - Attécoubé', assignedAt: new Date(Date.now() - 15 * 86400000).toISOString(), action: 'ASSIGN', by: 'SUPREME_FOUNDER' }
            ]
          },
          {
            userId: 'usr-2',
            sentinelId: 'S-KONE-9051',
            userName: 'Awa Koné',
            userEmail: 'awa.kone_at_afrisos.org',
            avatar: 'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=150',
            role: 'LEAD_SENTINEL',
            rankTitle: '👑 SENTINELLE LEAD',
            xp: 7200,
            trustScore: 98,
            totalReports: 28,
            confirmedReports: 28,
            reliabilityRate: 100,
            completedMissions: 15,
            primaryZone: 'Abidjan - Cocody',
            assignedZones: ['Abidjan - Cocody', 'Abidjan - Plateau'],
            priority: 'CRITICAL',
            status: 'ACTIVE',
            founderBadgeGranted: true,
            createdAt: new Date(Date.now() - 45 * 86400000).toISOString(),
            updatedAt: new Date().toISOString(),
            verifiedAt: new Date(Date.now() - 44 * 86400000).toISOString(),
            verifiedBy: 'SUPREME_FOUNDER',
            lastActivityAt: new Date(Date.now() - 1200000).toISOString(),
            assignmentHistory: [
              { zone: 'Abidjan - Cocody', assignedAt: new Date(Date.now() - 44 * 86400000).toISOString(), action: 'ASSIGN', by: 'SUPREME_FOUNDER' },
              { zone: 'Abidjan - Plateau', assignedAt: new Date(Date.now() - 10 * 86400000).toISOString(), action: 'ASSIGN', by: 'SUPREME_FOUNDER' }
            ]
          },
          {
            userId: 'usr-3',
            sentinelId: 'S-MENS-1229',
            userName: 'Koffi Mensah',
            userEmail: 'koffi_at_afrisos.org',
            avatar: 'https://images.unsplash.com/photo-1506277886164-e25aa3f4ef7f?w=150',
            role: 'SENTINEL',
            rankTitle: '⭐ SENTINELLE EXPERTE',
            xp: 2900,
            trustScore: 88,
            totalReports: 8,
            confirmedReports: 7,
            reliabilityRate: 87,
            completedMissions: 4,
            primaryZone: 'Abidjan - Marcory',
            assignedZones: ['Abidjan - Marcory'],
            priority: 'NORMAL',
            status: 'PAUSED',
            founderBadgeGranted: false,
            createdAt: new Date(Date.now() - 12 * 86400000).toISOString(),
            updatedAt: new Date().toISOString(),
            verifiedAt: new Date(Date.now() - 11 * 86400000).toISOString(),
            verifiedBy: 'SUPREME_FOUNDER',
            lastActivityAt: new Date(Date.now() - 86400000).toISOString(),
            assignmentHistory: [
              { zone: 'Abidjan - Marcory', assignedAt: new Date(Date.now() - 11 * 86400000).toISOString(), action: 'ASSIGN', by: 'SUPREME_FOUNDER' }
            ]
          },
          {
            userId: 'usr-4',
            sentinelId: 'S-BAMB-3341',
            userName: 'Fatou Bamba',
            userEmail: 'fatou_at_afrisos.org',
            avatar: 'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?w=150',
            role: 'SENIOR_SENTINEL',
            rankTitle: '🏅 SENTINELLE SENIOR',
            xp: 5100,
            trustScore: 95,
            totalReports: 19,
            confirmedReports: 18,
            reliabilityRate: 94,
            completedMissions: 11,
            primaryZone: 'Abidjan - Abobo',
            assignedZones: ['Abidjan - Abobo'],
            priority: 'HIGH',
            status: 'ACTIVE',
            founderBadgeGranted: true,
            createdAt: new Date(Date.now() - 25 * 86400000).toISOString(),
            updatedAt: new Date().toISOString(),
            verifiedAt: new Date(Date.now() - 24 * 86400000).toISOString(),
            verifiedBy: 'SUPREME_FOUNDER',
            lastActivityAt: new Date(Date.now() - 15 * 60000).toISOString(),
            assignmentHistory: [
              { zone: 'Abidjan - Abobo', assignedAt: new Date(Date.now() - 24 * 86400000).toISOString(), action: 'ASSIGN', by: 'SUPREME_FOUNDER' }
            ]
          },
          {
            userId: 'usr-5',
            sentinelId: 'S-YEBO-8812',
            userName: 'Samuel Yeboah',
            userEmail: 'samuel_at_afrisos.org',
            avatar: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150',
            role: 'SENTINEL',
            rankTitle: '🌱 SENTINELLE INITIÉE',
            xp: 150,
            trustScore: 45,
            totalReports: 5,
            confirmedReports: 2,
            reliabilityRate: 40,
            completedMissions: 0,
            primaryZone: 'Abidjan - Treichville',
            assignedZones: ['Abidjan - Treichville'],
            priority: 'LOW',
            status: 'SUSPENDED',
            founderBadgeGranted: false,
            createdAt: new Date(Date.now() - 5 * 86400000).toISOString(),
            updatedAt: new Date().toISOString(),
            verifiedAt: new Date(Date.now() - 4 * 86400000).toISOString(),
            verifiedBy: 'SUPREME_FOUNDER',
            lastActivityAt: new Date(Date.now() - 2 * 86400000).toISOString(),
            assignmentHistory: [
              { zone: 'Douala - Akwa', assignedAt: new Date(Date.now() - 4 * 86400000).toISOString(), action: 'ASSIGN', by: 'SUPREME_FOUNDER' }
            ]
          }
        ];
        localStorage.setItem(STORAGE_KEYS.PROFILES, JSON.stringify(mockProfiles));
        return mockProfiles;
      }

      return list.map(p => ({
        ...p,
        sentinelId: p.sentinelId || `S-${p.userId.substring(0, 4).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`,
        assignedZones: p.assignedZones || [p.primaryZone || 'Abidjan - Cocody'],
        priority: p.priority || 'NORMAL',
        status: p.status || 'ACTIVE',
        lastActivityAt: p.lastActivityAt || p.updatedAt || new Date().toISOString(),
        assignmentHistory: p.assignmentHistory || []
      }));
    } catch {
      return [];
    }
  }

  static async getActiveSentinels(): Promise<SentinelProfile[]> {
    if (!isFirestore(db)) return [];
    try {
      const colRef = collection(db, 'sentinelProfiles');
      const q = query(colRef, where('status', '==', 'ACTIVE'));
      const snap = await getDocs(q);
      const list: SentinelProfile[] = [];
      snap.forEach(d => {
        const data = d.data();
        list.push({
          userId: d.id,
          ...data,
          avatar: getSafePublicAvatar(data as any, data.avatar),
          sentinelId: data.sentinelId || `S-${d.id.substring(0, 4).toUpperCase()}`,
          assignedZones: data.assignedZones || [data.primaryZone || 'Abidjan'],
          priority: data.priority || 'NORMAL',
          status: data.status || 'ACTIVE'
        } as SentinelProfile);
      });
      return list;
    } catch (err) {
      console.warn('[SentinelService] Erreur chargement des sentinelles actives:', err);
      return [];
    }
  }

  static async getSentinelProfile(userId: string): Promise<SentinelProfile | null> {
    const local = this.getStoredProfiles().find(p => p.userId === userId);

    if (!isFirestore(db)) return local || null;

    try {
      const ref = doc(db, 'sentinelProfiles', userId);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const d = snap.data();
        return { 
          userId: snap.id, 
          ...d,
          avatar: getSafePublicAvatar(d as any, d.avatar),
          sentinelId: d.sentinelId || `S-${snap.id.substring(0, 4).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`,
          assignedZones: d.assignedZones || [d.primaryZone || 'Abidjan - Cocody'],
          priority: d.priority || 'NORMAL',
          status: d.status || 'ACTIVE',
          assignmentHistory: d.assignmentHistory || []
        } as SentinelProfile;
      }
    } catch (err) {
      console.warn('[SentinelService] Get remote profile error:', err);
    }

    return local || null;
  }

  static async setSentinelStatus(
    userId: string, 
    status: SentinelStatus, 
    actorEmail: string,
    bypassProcedure = false,
    actorRole: SentinelRole = 'FOUNDER'
  ): Promise<boolean> {
    const requiredPermission = 
      status === 'PAUSED' ? 'PAUSE_SENTINEL' :
      status === 'SUSPENDED' ? 'SUSPEND_SENTINEL' :
      status === 'REVOKED' ? 'REVOKE_SENTINEL' : 'CREATE_SENTINEL';

    this.checkPermission(actorRole, requiredPermission);

    const profiles = this.getStoredProfiles();
    const p = profiles.find(pr => pr.userId === userId);
    if (p) {
      // Rule: No REVOKED -> ACTIVE transitions without formal procedure
      if (p.status === 'REVOKED' && status === 'ACTIVE' && !bypassProcedure) {
        console.warn('[SentinelService] Transition directe interdite de REVOKED à ACTIVE.');
        return false;
      }

      p.status = status;
      if (status === 'ACTIVE' && !p.verifiedAt) {
        p.verifiedAt = new Date().toISOString();
        p.verifiedBy = actorEmail;
      }
      p.updatedAt = new Date().toISOString();
      localStorage.setItem(STORAGE_KEYS.PROFILES, JSON.stringify(profiles));
    }

    if (isFirestore(db)) {
      try {
        const ref = doc(db, 'sentinelProfiles', userId);
        await updateDoc(ref, { status, updatedAt: new Date().toISOString() });
      } catch (err) {
        console.warn('[SentinelService] Firestore setSentinelStatus error:', err);
      }
    }

    this.recordAuditLog(actorEmail, `Changement statut sentinelle ${userId} vers ${status}`, userId);
    return true;
  }

  static async restoreRevokedSentinel(
    userId: string, 
    actorEmail: string, 
    explanation: string,
    actorRole: SentinelRole = 'FOUNDER'
  ): Promise<boolean> {
    this.checkPermission(actorRole, 'CREATE_SENTINEL');
    this.recordAuditLog(actorEmail, `PROCÉDURE FORMELLE DE RÉTABLISSEMENT : Réactivation sentinelle révoquée ${userId}. Motif : ${explanation}`, userId);
    return await this.setSentinelStatus(userId, 'ACTIVE', actorEmail, true, actorRole);
  }

  static async assignZoneToSentinel(
    userId: string, 
    zone: string, 
    action: 'ASSIGN' | 'UNASSIGN', 
    actorEmail: string,
    actorRole: SentinelRole = 'FOUNDER'
  ): Promise<SentinelProfile | null> {
    this.checkPermission(actorRole, 'ASSIGN_ZONE');
    
    const profiles = this.getStoredProfiles();
    const p = profiles.find(pr => pr.userId === userId);
    if (p) {
      if (!p.assignedZones) p.assignedZones = [];
      if (!p.assignmentHistory) p.assignmentHistory = [];

      if (action === 'ASSIGN') {
        if (!p.assignedZones.includes(zone)) {
          p.assignedZones.push(zone);
        }
      } else if (action === 'UNASSIGN') {
        p.assignedZones = p.assignedZones.filter(z => z !== zone);
      }

      p.assignmentHistory.unshift({
        zone,
        assignedAt: new Date().toISOString(),
        action,
        by: actorEmail
      });
      p.updatedAt = new Date().toISOString();

      localStorage.setItem(STORAGE_KEYS.PROFILES, JSON.stringify(profiles));

      if (isFirestore(db)) {
        try {
          const ref = doc(db, 'sentinelProfiles', userId);
          await updateDoc(ref, {
            assignedZones: p.assignedZones,
            assignmentHistory: p.assignmentHistory,
            updatedAt: new Date().toISOString()
          });
        } catch (err) {
          console.warn('[SentinelService] Firestore assignZone error:', err);
        }
      }

      this.recordAuditLog(actorEmail, `${action === 'ASSIGN' ? 'Assignation' : 'Désassignation'} zone "${zone}" pour la sentinelle ${userId}`, userId);
      return p;
    }
    return null;
  }

  static async reassignZoneForSentinel(
    userId: string,
    oldZone: string,
    newZone: string,
    actorEmail: string,
    actorRole: SentinelRole = 'FOUNDER'
  ): Promise<SentinelProfile | null> {
    await this.assignZoneToSentinel(userId, oldZone, 'UNASSIGN', actorEmail, actorRole);
    return await this.assignZoneToSentinel(userId, newZone, 'ASSIGN', actorEmail, actorRole);
  }

  static async updateSentinelPriority(
    userId: string,
    priority: 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL',
    actorEmail: string,
    actorRole: SentinelRole = 'FOUNDER'
  ): Promise<SentinelProfile | null> {
    this.checkPermission(actorRole, 'ASSIGN_ZONE');
    
    const profiles = this.getStoredProfiles();
    const p = profiles.find(pr => pr.userId === userId);
    if (p) {
      p.priority = priority;
      p.updatedAt = new Date().toISOString();
      localStorage.setItem(STORAGE_KEYS.PROFILES, JSON.stringify(profiles));

      if (isFirestore(db)) {
        try {
          const ref = doc(db, 'sentinelProfiles', userId);
          await updateDoc(ref, { priority, updatedAt: new Date().toISOString() });
        } catch (err) {
          console.warn('[SentinelService] Firestore update priority error:', err);
        }
      }

      this.recordAuditLog(actorEmail, `Mise à jour priorité à ${priority} pour la sentinelle ${userId}`, userId);
      return p;
    }
    return null;
  }

  // --- 3. ACTIONS & XP SYSTEM ---

  static async recordAction(
    userId: string, 
    type: SentinelAction['type'], 
    incidentId?: string, 
    details?: string
  ): Promise<{ xpAwarded: number; newXp: number; newRank: SentinelRankTitle }> {
    
    // Calculate XP
    let xpAwarded = 0;
    switch (type) {
      case 'report': xpAwarded = 10; break;
      case 'confirm': xpAwarded = 5; break;
      case 'add_info': xpAwarded = 5; break;
      case 'mission_complete': xpAwarded = 25; break;
      case 'invalid_report': xpAwarded = -15; break;
      case 'penalty': xpAwarded = -50; break;
    }

    const action: SentinelAction = {
      id: `act_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      userId,
      type,
      incidentId,
      createdAt: new Date().toISOString(),
      result: 'valid',
      xpAwarded,
      details
    };

    // Store action
    const actions = this.getStoredActions();
    actions.unshift(action);
    localStorage.setItem(STORAGE_KEYS.ACTIONS, JSON.stringify(actions));

    // Update Sentinel Profile XP & Rank
    const profiles = this.getStoredProfiles();
    let profile = profiles.find(p => p.userId === userId);
    
    let newXp = xpAwarded;
    let newRankTitle: SentinelRankTitle = '🌱 SENTINELLE INITIÉE';

    if (profile) {
      profile.xp = Math.max(0, profile.xp + xpAwarded);
      profile.lastActivityAt = new Date().toISOString();
      if (type === 'confirm') profile.confirmedReports += 1;
      if (type === 'report') profile.totalReports += 1;
      
      const rankInfo = getSentinelRankForXp(profile.xp);
      profile.rankTitle = rankInfo.rank;
      profile.role = rankInfo.role;
      profile.updatedAt = new Date().toISOString();

      newXp = profile.xp;
      newRankTitle = profile.rankTitle;
      
      localStorage.setItem(STORAGE_KEYS.PROFILES, JSON.stringify(profiles));

      if (isFirestore(db)) {
        try {
          const pRef = doc(db, 'sentinelProfiles', userId);
          await updateDoc(pRef, {
            xp: profile.xp,
            rankTitle: profile.rankTitle,
            role: profile.role,
            confirmedReports: profile.confirmedReports,
            totalReports: profile.totalReports,
            lastActivityAt: profile.lastActivityAt,
            updatedAt: new Date().toISOString()
          });
        } catch (err) {
          console.warn('[SentinelService] Firestore update profile action error:', err);
        }
      }
    }

    if (isFirestore(db)) {
      try {
        const actRef = doc(db, 'sentinelActions', action.id);
        await setDoc(actRef, action);
      } catch (err) {
        console.warn('[SentinelService] Firestore save action error:', err);
      }
    }

    return { xpAwarded, newXp, newRank: newRankTitle };
  }

  static getStoredActions(): SentinelAction[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.ACTIONS);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  // --- 4. MISSIONS ---

  static getStoredMissions(): SentinelMission[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.MISSIONS);
      if (!raw) {
        localStorage.setItem(STORAGE_KEYS.MISSIONS, JSON.stringify(INITIAL_MISSIONS));
        return INITIAL_MISSIONS;
      }
      return JSON.parse(raw);
    } catch {
      return INITIAL_MISSIONS;
    }
  }

  static async completeMission(missionId: string, userId: string): Promise<void> {
    const missions = this.getStoredMissions();
    const m = missions.find(mi => mi.id === missionId);
    if (m) {
      m.status = 'COMPLETED';
      m.assignedTo = userId;
      localStorage.setItem(STORAGE_KEYS.MISSIONS, JSON.stringify(missions));

      // Award XP
      await this.recordAction(userId, 'mission_complete', m.incidentId, `Mission accomplie : ${m.title}`);
    }

    if (isFirestore(db)) {
      try {
        const mRef = doc(db, 'sentinelMissions', missionId);
        await updateDoc(mRef, { status: 'COMPLETED', assignedTo: userId });
      } catch (err) {
        console.warn('[SentinelService] Firestore complete mission error:', err);
      }
    }
  }

  // --- 5. APPEALS (Réexamen suspension) ---

  static async submitAppeal(appealData: {
    userId: string;
    userName: string;
    userEmail: string;
    reason: string;
  }): Promise<SentinelAppeal> {
    const appeal: SentinelAppeal = {
      id: `app_${Date.now()}`,
      userId: appealData.userId,
      userName: appealData.userName,
      userEmail: appealData.userEmail,
      reason: appealData.reason,
      createdAt: new Date().toISOString(),
      status: 'PENDING'
    };

    const appeals = this.getStoredAppeals();
    appeals.unshift(appeal);
    localStorage.setItem(STORAGE_KEYS.APPEALS, JSON.stringify(appeals));

    if (isFirestore(db)) {
      try {
        const aRef = doc(db, 'sentinelAppeals', appeal.id);
        await setDoc(aRef, appeal);
      } catch (err) {
        console.warn('[SentinelService] Firestore appeal submit error:', err);
      }
    }

    return appeal;
  }

  static getStoredAppeals(): SentinelAppeal[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.APPEALS);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  // --- 6. AUDIT LOG ---

  static recordAuditLog(actorUidOrEmail: string, action: string, targetUid?: string): void {
    const logs = this.getAuditLogs();
    logs.unshift({
      id: `log_${Date.now()}`,
      actorUidOrEmail,
      action,
      targetUid,
      timestamp: new Date().toISOString()
    });
    localStorage.setItem(STORAGE_KEYS.AUDIT_LOGS, JSON.stringify(logs.slice(0, 100)));
  }

  static getAuditLogs(): any[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.AUDIT_LOGS);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }
}

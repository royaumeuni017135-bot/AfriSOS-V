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
import { db } from '../config/firebase';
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
  serverTimestamp 
} from 'firebase/firestore';

export const FOUNDER_EMAIL = 'jhs.kmj7@gmail.com';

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
    xpReward: 25,
    incidentId: 'inc_latrille_1'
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

export class SentinelService {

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
  }): Promise<SentinelApplication> {
    const newApp: SentinelApplication = {
      id: `app_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      userId: appData.userId,
      userName: appData.userName,
      userEmail: appData.userEmail,
      userAvatar: appData.userAvatar,
      createdAt: new Date().toISOString(),
      status: 'PENDING',
      motivation: appData.motivation,
      zone: appData.zone,
      language: appData.language,
      experience: appData.experience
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
    if (db) {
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

  static async fetchApplicationsForFounder(): Promise<SentinelApplication[]> {
    const local = this.getStoredApplications();
    if (!db) return local;

    try {
      const snap = await getDocs(collection(db, 'sentinelApplications'));
      const remoteApps: SentinelApplication[] = [];
      snap.forEach(d => {
        remoteApps.push({ id: d.id, ...d.data() } as SentinelApplication);
      });
      // Merge
      const map = new Map<string, SentinelApplication>();
      local.forEach(a => map.set(a.id, a));
      remoteApps.forEach(a => map.set(a.id, a));
      return Array.from(map.values()).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } catch (err) {
      console.warn('[SentinelService] Fetch remote applications error:', err);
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

    if (db) {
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

  // --- 2. SENTINEL PROFILES ---

  static async createOrPromoteSentinelProfile(
    userId: string, 
    userName: string, 
    userEmail?: string, 
    avatar?: string, 
    zone?: string
  ): Promise<SentinelProfile> {
    const profiles = this.getStoredProfiles();
    let profile = profiles.find(p => p.userId === userId);

    if (!profile) {
      profile = {
        userId,
        userName,
        userEmail,
        avatar: avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
        role: 'SENTINEL',
        rankTitle: '🛡 SENTINELLE ACTIVE',
        xp: 500,
        trustScore: 85,
        totalReports: 1,
        confirmedReports: 1,
        reliabilityRate: 100,
        completedMissions: 0,
        primaryZone: zone || 'Abidjan - Cocody',
        status: 'ACTIVE',
        founderBadgeGranted: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      profiles.unshift(profile);
    } else {
      profile.role = 'SENTINEL';
      profile.status = 'ACTIVE';
      profile.updatedAt = new Date().toISOString();
    }

    localStorage.setItem(STORAGE_KEYS.PROFILES, JSON.stringify(profiles));

    if (db) {
      try {
        const ref = doc(db, 'sentinelProfiles', userId);
        await setDoc(ref, profile, { merge: true });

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

    return profile;
  }

  static getStoredProfiles(): SentinelProfile[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.PROFILES);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  static async getSentinelProfile(userId: string): Promise<SentinelProfile | null> {
    const local = this.getStoredProfiles().find(p => p.userId === userId);

    if (!db) return local || null;

    try {
      const ref = doc(db, 'sentinelProfiles', userId);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        return { userId: snap.id, ...snap.data() } as SentinelProfile;
      }
    } catch (err) {
      console.warn('[SentinelService] Get remote profile error:', err);
    }

    return local || null;
  }

  static async setSentinelStatus(userId: string, status: SentinelStatus, actorEmail: string): Promise<void> {
    const profiles = this.getStoredProfiles();
    const p = profiles.find(pr => pr.userId === userId);
    if (p) {
      p.status = status;
      p.updatedAt = new Date().toISOString();
      localStorage.setItem(STORAGE_KEYS.PROFILES, JSON.stringify(profiles));
    }

    if (db) {
      try {
        const ref = doc(db, 'sentinelProfiles', userId);
        await updateDoc(ref, { status, updatedAt: new Date().toISOString() });
      } catch (err) {
        console.warn('[SentinelService] Firestore setSentinelStatus error:', err);
      }
    }

    this.recordAuditLog(actorEmail, `Set sentinel status for ${userId} to ${status}`, userId);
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
      if (type === 'confirm') profile.confirmedReports += 1;
      if (type === 'report') profile.totalReports += 1;
      
      const rankInfo = getSentinelRankForXp(profile.xp);
      profile.rankTitle = rankInfo.rank;
      profile.role = rankInfo.role;
      profile.updatedAt = new Date().toISOString();

      newXp = profile.xp;
      newRankTitle = profile.rankTitle;
      
      localStorage.setItem(STORAGE_KEYS.PROFILES, JSON.stringify(profiles));

      if (db) {
        try {
          const pRef = doc(db, 'sentinelProfiles', userId);
          await updateDoc(pRef, {
            xp: profile.xp,
            rankTitle: profile.rankTitle,
            role: profile.role,
            confirmedReports: profile.confirmedReports,
            totalReports: profile.totalReports,
            updatedAt: new Date().toISOString()
          });
        } catch (err) {
          console.warn('[SentinelService] Firestore update profile action error:', err);
        }
      }
    }

    if (db) {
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

    if (db) {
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

    if (db) {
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

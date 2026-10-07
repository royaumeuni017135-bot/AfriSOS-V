import React, { createContext, useContext, useState, useEffect } from 'react';
import { 
  signInWithPopup, 
  signInWithRedirect,
  getRedirectResult,
  signOut as firebaseSignOut, 
  onAuthStateChanged, 
  User as FirebaseUser 
} from 'firebase/auth';
import { doc, setDoc, getDoc, deleteDoc, collection, query, where, getDocs, onSnapshot } from 'firebase/firestore';
import { auth, db, googleProvider, appleProvider, isFirebaseConfigured, isFirestore, getFirebaseConfigStatus } from '../config/firebase';
import { SentinelleUser } from '../types';
import { UserRepository } from '../repositories/UserRepository';
import { generateStablePublicPseudo, generateRandomCitizenPseudo, FOUNDER_FIXED_CITIZEN_PSEUDO } from '../utils/publicIdentity';
import { PublicationService } from '../services/PublicationService';
import { FOUNDER_EMAIL, isSupremeFounder } from '../config/founder';

const AUTH_MODE_KEY = 'afrisos_auth_mode_v1';
const GUEST_USER_ID = 'guest_user_id';

export interface SystemConfig {
  googleLoginEnabled: boolean;
  appleLoginEnabled: boolean;
  signupEnabled: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  topupEnabled: boolean;
  sovereignSignalEnabled: boolean;
  globalBanner: {
    text: string;
    active: boolean;
  };
  updatedAt?: string;
  updatedBy?: string;
}

export interface RaphaelConfig {
  voiceSelectorEnabled: boolean;
  autoPlaybackEnabled: boolean;
  photoAnalysisEnabled: boolean;
  playbackSpeedControlEnabled: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_SYSTEM_CONFIG: SystemConfig = {
  googleLoginEnabled: true,
  appleLoginEnabled: true,
  signupEnabled: true,
  maintenanceMode: false,
  maintenanceMessage: "Le système AfriSOS est actuellement en maintenance souveraine programmée. Le bouton SOS reste accessible à tout moment.",
  topupEnabled: true,
  sovereignSignalEnabled: true,
  globalBanner: {
    text: "Bienvenue sur AfriSOS, l'écosystème de vigilance citoyenne.",
    active: false
  }
};

export const DEFAULT_RAPHAEL_CONFIG: RaphaelConfig = {
  voiceSelectorEnabled: true,
  autoPlaybackEnabled: true,
  photoAnalysisEnabled: true,
  playbackSpeedControlEnabled: true,
};

export const AFRICAN_DEFAULT_AVATAR = 'https://images.unsplash.com/photo-1522529599102-193c0d76b5b6?w=200';

export const GUEST_USER: SentinelleUser = {
  id: GUEST_USER_ID,
  name: 'Invité AfriSOS',
  publicPseudo: 'Citoyen-Invité',
  avatar: AFRICAN_DEFAULT_AVATAR,
  city: 'Abidjan',
  district: 'Plateau',
  level: 'Nouveau',
  badgeTitle: 'Invité',
  points: 0,
  trustScore: 10,
  totalReports: 0,
  totalConfirmations: 0,
  usefulIncidentsCount: 0,
  isOfficialNeighborhoodSentinelle: false,
  badges: []
};

export interface AuthContextType {
  user: SentinelleUser;
  firebaseUser: FirebaseUser | null;
  loading: boolean;
  isAuthenticated: boolean;
  isGuest: boolean;
  systemConfig: SystemConfig;
  raphaelConfig: RaphaelConfig;
  signInWithGoogle: () => Promise<void>;
  signInWithApple: () => Promise<void>;
  continueAsGuest: () => void;
  signOutUser: (onConfirmedCallback?: () => void) => void;
  requestSignOut: (onConfirmedCallback?: () => void) => void;
  confirmSignOut: () => Promise<void>;
  cancelSignOut: () => void;
  executeSignOut: () => Promise<void>;
  showSignOutModal: boolean;
  showAuthModal: boolean;
  authModalReason: string | null;
  triggerAuthRequiredModal: (reason?: string) => void;
  closeAuthRequiredModal: () => void;
  showOnboarding: boolean;
  closeOnboarding: () => void;
  authError: string | null;
  setAuthError: (err: string | null) => void;
  updateUserProfile: (updatedData: Partial<SentinelleUser>) => Promise<void>;
  updateSystemConfig: (updatedData: Partial<SystemConfig>) => Promise<void>;
  updateRaphaelConfig: (updatedData: Partial<RaphaelConfig>) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [user, setUser] = useState<SentinelleUser>(GUEST_USER);
  const [isGuest, setIsGuest] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
  const [systemConfig, setSystemConfig] = useState<SystemConfig>(DEFAULT_SYSTEM_CONFIG);
  const [raphaelConfig, setRaphaelConfig] = useState<RaphaelConfig>(DEFAULT_RAPHAEL_CONFIG);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(false);
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [authModalReason, setAuthModalReason] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showSignOutModal, setShowSignOutModal] = useState<boolean>(false);
  const [pendingSignOutCallback, setPendingSignOutCallback] = useState<(() => void) | null>(null);

  const updateSystemConfig = async (updatedData: Partial<SystemConfig>) => {
    const isAuthorized = isFounderEmail(firebaseUser?.email) || 
      user?.role === 'FOUNDER' || 
      (user as any)?.displayRole === 'COFOUNDER' || 
      (user as any)?.isCoFounder === true || 
      (user as any)?.isFounder === true ||
      PublicationService.isFounder(firebaseUser?.email || user?.email, user);
    if (!isAuthorized) {
      console.warn('[AuthContext] Only Founder or Cofounder can update system config.');
      return;
    }
    if (isFirestore(db)) {
      const systemRef = doc(db, 'publicConfig', 'system');
      await setDoc(systemRef, {
        ...updatedData,
        updatedAt: new Date().toISOString(),
        updatedBy: firebaseUser?.email || user?.email || 'Founder'
      }, { merge: true });
    }
  };

  const updateRaphaelConfig = async (updatedData: Partial<RaphaelConfig>) => {
    const isAuthorized = isFounderEmail(firebaseUser?.email) || 
      user?.role === 'FOUNDER' || 
      (user as any)?.displayRole === 'COFOUNDER' || 
      (user as any)?.isCoFounder === true || 
      (user as any)?.isFounder === true ||
      PublicationService.isFounder(firebaseUser?.email || user?.email, user);
    if (!isAuthorized) {
      console.warn('[AuthContext] Only Founder or Cofounder can update Raphael config.');
      return;
    }
    if (isFirestore(db)) {
      const raphaelRef = doc(db, 'publicConfig', 'raphael');
      await setDoc(raphaelRef, {
        ...updatedData,
        updatedAt: new Date().toISOString(),
        updatedBy: firebaseUser?.email || user?.email || 'Founder'
      }, { merge: true });
    }
  };

  // Helper to construct/load user profile from Firebase User & sync to Firestore
  const createOrLoadMemberProfile = (fUser: FirebaseUser): SentinelleUser => {
    const existing = UserRepository.get();
    let memberProfile: SentinelleUser;

    const emailLower = (fUser.email || '').toLowerCase().trim();
    const isFounderUser = isSupremeFounder(emailLower);
    const isTargetFounderPseudo = isSupremeFounder(emailLower);
    const founderFixedPseudo = FOUNDER_FIXED_CITIZEN_PSEUDO; // "Veilleur-000-001"

    if (existing && existing.id === fUser.uid) {
      const googlePhoto = fUser.photoURL;
      const shouldUseGooglePhoto = Boolean(googlePhoto) && !existing.avatar;
      const finalPseudo = isTargetFounderPseudo 
        ? founderFixedPseudo 
        : (existing.publicPseudo || generateStablePublicPseudo(fUser.uid, undefined, fUser.displayName, fUser.email));

      memberProfile = UserRepository.sanitizeUser({
        ...existing,
        publicPseudo: finalPseudo,
        email: fUser.email || existing.email,
        name: (existing.name && existing.name !== 'Citoyen AfriSOS' && existing.name !== 'Membre AfriSOS') ? existing.name : (fUser.displayName || existing.name || 'Membre AfriSOS'),
        avatar: existing.avatar || (shouldUseGooglePhoto ? googlePhoto : undefined) || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'
      });
      UserRepository.save(memberProfile);
    } else {
      const generatedPseudo = (fUser.displayName || fUser.email?.split('@')[0] || 'citoyen')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '_')
        .slice(0, 20);

      const finalPseudo = isTargetFounderPseudo 
        ? founderFixedPseudo 
        : generateStablePublicPseudo(fUser.uid, undefined, fUser.displayName, fUser.email);

      memberProfile = UserRepository.sanitizeUser({
        id: fUser.uid,
        name: fUser.displayName || fUser.email?.split('@')[0] || 'Membre AfriSOS',
        pseudo: generatedPseudo,
        publicPseudo: finalPseudo,
        bio: 'Membre de la communauté de vigilance AfriSOS.',
        email: fUser.email || undefined,
        avatar: fUser.photoURL || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
        city: 'Abidjan',
        district: 'Cocody',
        level: 'Nouveau',
        badgeTitle: 'Membre AfriSOS',
        points: 0,
        trustScore: 10,
        totalReports: 0,
        totalConfirmations: 0,
        usefulIncidentsCount: 0,
        isOfficialNeighborhoodSentinelle: false,
        badges: [
          {
            id: 'welcome',
            name: 'Bienvenue AfriSOS',
            description: 'Compte Google vérifié et actif',
            icon: '🛡️',
            unlocked: true,
            unlockedAt: new Date().toLocaleDateString('fr-FR'),
            category: 'special'
          }
        ]
      });
      UserRepository.save(memberProfile);
    }

    // Sync profile document to Firestore users/{uid} safely in background
    if (isFirestore(db)) {
      const userRef = doc(db, 'users', fUser.uid);
      setDoc(userRef, {
        displayName: memberProfile.name,
        email: fUser.email || '',
        pseudo: memberProfile.pseudo || '',
        publicPseudo: memberProfile.publicPseudo || '',
        bio: memberProfile.bio || '',
        photoURL: memberProfile.avatar,
        city: memberProfile.city,
        district: memberProfile.district,
        level: memberProfile.level,
        points: memberProfile.points,
        trustScore: memberProfile.trustScore,
        contributions: memberProfile.totalReports,
        status: memberProfile.badgeTitle,
        createdAt: new Date().toISOString()
      }, { merge: true }).catch((err) => {
        console.warn('[Firestore] Profile sync warning (non-blocking):', err);
      });
    }

    return memberProfile;
  };

  const isFounderEmail = (email?: string | null): boolean => {
    return isSupremeFounder(email);
  };

  // Real-time system configuration subscription (Œil de Dieu)
  useEffect(() => {
    if (isFirestore(db)) {
      const systemRef = doc(db, 'publicConfig', 'system');
      const unsubSystem = onSnapshot(systemRef, (snap) => {
        if (snap.exists()) {
          setSystemConfig({ ...DEFAULT_SYSTEM_CONFIG, ...snap.data() });
        } else {
          setSystemConfig(DEFAULT_SYSTEM_CONFIG);
        }
      }, (err) => {
        console.warn('[AuthContext] System config subscription error:', err);
      });

      const raphaelRef = doc(db, 'publicConfig', 'raphael');
      const unsubRaphael = onSnapshot(raphaelRef, (snap) => {
        if (snap.exists()) {
          setRaphaelConfig({ ...DEFAULT_RAPHAEL_CONFIG, ...snap.data() });
        } else {
          setRaphaelConfig(DEFAULT_RAPHAEL_CONFIG);
        }
      }, (err) => {
        console.warn('[AuthContext] Raphael config subscription error:', err);
      });

      return () => {
        unsubSystem();
        unsubRaphael();
      };
    }
  }, []);

  // Reactive Security Guard for disabled providers or blocked signups (real-time eviction)
  useEffect(() => {
    if (firebaseUser && systemConfig) {
      const isFounder = isFounderEmail(firebaseUser.email);
      if (!isFounder) {
        const providerId = firebaseUser.providerData[0]?.providerId || '';
        const isGoogle = providerId.includes('google');
        const isApple = providerId.includes('apple');

        let block = false;
        let msg = "";

        if (isGoogle && !systemConfig.googleLoginEnabled) {
          block = true;
          msg = "La connexion Google est temporairement désactivée par le Fondateur.";
        } else if (isApple && !systemConfig.appleLoginEnabled) {
          block = true;
          msg = "La connexion Apple est temporairement désactivée par le Fondateur.";
        }

        if (block) {
          setAuthError(msg);
          executeSignOut();
        }
      }
    }
  }, [systemConfig, firebaseUser]);

  useEffect(() => {
    const handleUserUpdate = (e: any) => {
      if (e.detail) {
        setUser(e.detail);
      }
    };
    window.addEventListener('afrisos_user_updated', handleUserUpdate as EventListener);
    return () => {
      window.removeEventListener('afrisos_user_updated', handleUserUpdate as EventListener);
    };
  }, []);

  useEffect(() => {
    if (isFirebaseConfigured && auth) {
      const unsubscribe = onAuthStateChanged(auth, async (fUser) => {
        if (fUser) {
          // Verification of signup enabled for new users
          const isFounder = isFounderEmail(fUser.email);
          if (!isFounder && !systemConfig.signupEnabled && isFirestore(db)) {
            try {
              const userRef = doc(db, 'users', fUser.uid);
              const userSnap = await getDoc(userRef);
              if (!userSnap.exists()) {
                setAuthError("Les nouvelles inscriptions sont temporairement suspendues.");
                await executeSignOut();
                setFirebaseUser(null);
                setUser(GUEST_USER);
                setIsGuest(true);
                setLoading(false);
                return;
              }
            } catch (err) {
              console.warn('[Auth] Check existing user failed during signup lock:', err);
            }
          }

          setFirebaseUser(fUser);
          const memberProfile = createOrLoadMemberProfile(fUser);
          setUser(memberProfile);
          setIsGuest(false);
          setShowOnboarding(false);
          localStorage.setItem(AUTH_MODE_KEY, 'google');

          // Restauration réactive en temps réel du rôle, privilèges et historique de vote depuis Firestore
          if (isFirestore(db)) {
            const userRef = doc(db, 'users', fUser.uid);
            const adminPermRef = doc(db, 'adminPermissions', fUser.uid);

            // Écoute temps réel continue du document utilisateur pour révocation instantanée
            const unsubProfile = onSnapshot(userRef, (uSnap) => {
              const uData = uSnap.exists() ? uSnap.data() : null;
              const isSupreme = isFounderEmail(fUser.email);
              const isCofounder = !isSupreme && (
                uData?.displayRole === 'COFOUNDER' || 
                uData?.role === 'FOUNDER' || 
                uData?.isCoFounder === true
              );
              const isAdmin = !isSupreme && !isCofounder && (
                uData?.role === 'ADMIN' || 
                uData?.displayRole === 'ADMIN'
              );

              if (isSupreme) {
                PublicationService.registerCofounderEmail(fUser.email);
                const currentSaved = UserRepository.get() || memberProfile;
                const mergedProfile: SentinelleUser = {
                  ...memberProfile,
                  ...currentSaved,
                  name: uData?.displayName || currentSaved.name || memberProfile.name,
                  pseudo: uData?.pseudo || currentSaved.pseudo || memberProfile.pseudo,
                  publicPseudo: uData?.publicPseudo || currentSaved.publicPseudo || memberProfile.publicPseudo,
                  bio: uData?.bio !== undefined ? uData.bio : (currentSaved.bio || memberProfile.bio || ''),
                  avatar: uData?.photoURL || currentSaved.avatar || memberProfile.avatar,
                  city: uData?.city || currentSaved.city || memberProfile.city || 'Abidjan',
                  district: uData?.district || currentSaved.district || memberProfile.district || 'Cocody',
                  level: uData?.level || currentSaved.level || memberProfile.level || 'Nouveau',
                  points: typeof uData?.points === 'number' ? uData.points : (currentSaved.points || 0),
                  trustScore: typeof uData?.trustScore === 'number' ? uData.trustScore : (currentSaved.trustScore || 10),
                  totalReports: typeof uData?.contributions === 'number' ? uData.contributions : (currentSaved.totalReports || 0),
                  sentinelStatus: uData?.sentinelStatus || currentSaved.sentinelStatus || 'NONE',
                  sentinelRankTitle: uData?.sentinelRankTitle || currentSaved.sentinelRankTitle || ''
                };
                const updatedProfile: SentinelleUser = {
                  ...mergedProfile,
                  role: 'FOUNDER',
                  displayRole: 'FOUNDER',
                  badgeTitle: '👑 Fondateur Suprême',
                  isOfficialNeighborhoodSentinelle: true
                };
                (updatedProfile as any).isFounder = true;
                (updatedProfile as any).isCoFounder = true;
                UserRepository.save(updatedProfile);
                setUser(updatedProfile);
              } else if (isCofounder) {
                PublicationService.registerCofounderEmail(fUser.email);
                const currentSaved = UserRepository.get() || memberProfile;
                const mergedProfile: SentinelleUser = {
                  ...memberProfile,
                  ...currentSaved,
                  name: uData?.displayName || currentSaved.name || memberProfile.name,
                  pseudo: uData?.pseudo || currentSaved.pseudo || memberProfile.pseudo,
                  publicPseudo: uData?.publicPseudo || currentSaved.publicPseudo || memberProfile.publicPseudo,
                  bio: uData?.bio !== undefined ? uData.bio : (currentSaved.bio || memberProfile.bio || ''),
                  avatar: uData?.photoURL || currentSaved.avatar || memberProfile.avatar,
                  city: uData?.city || currentSaved.city || memberProfile.city || 'Abidjan',
                  district: uData?.district || currentSaved.district || memberProfile.district || 'Cocody',
                  level: uData?.level || currentSaved.level || memberProfile.level || 'Nouveau',
                  points: typeof uData?.points === 'number' ? uData.points : (currentSaved.points || 0),
                  trustScore: typeof uData?.trustScore === 'number' ? uData.trustScore : (currentSaved.trustScore || 10),
                  totalReports: typeof uData?.contributions === 'number' ? uData.contributions : (currentSaved.totalReports || 0),
                  sentinelStatus: uData?.sentinelStatus || currentSaved.sentinelStatus || 'NONE',
                  sentinelRankTitle: uData?.sentinelRankTitle || currentSaved.sentinelRankTitle || ''
                };
                const updatedProfile: SentinelleUser = {
                  ...mergedProfile,
                  role: 'FOUNDER',
                  displayRole: 'COFOUNDER',
                  badgeTitle: '👑 Cofondateur',
                  isOfficialNeighborhoodSentinelle: true
                };
                (updatedProfile as any).isFounder = true;
                (updatedProfile as any).isCoFounder = true;
                UserRepository.save(updatedProfile);
                setUser(updatedProfile);
              } else if (isAdmin) {
                PublicationService.removeCofounderEmail(fUser.email);
                const currentSaved = UserRepository.get() || memberProfile;
                const mergedProfile: SentinelleUser = {
                  ...memberProfile,
                  ...currentSaved,
                  name: uData?.displayName || currentSaved.name || memberProfile.name,
                  pseudo: uData?.pseudo || currentSaved.pseudo || memberProfile.pseudo,
                  publicPseudo: uData?.publicPseudo || currentSaved.publicPseudo || memberProfile.publicPseudo,
                  bio: uData?.bio !== undefined ? uData.bio : (currentSaved.bio || memberProfile.bio || ''),
                  avatar: uData?.photoURL || currentSaved.avatar || memberProfile.avatar,
                  city: uData?.city || currentSaved.city || memberProfile.city || 'Abidjan',
                  district: uData?.district || currentSaved.district || memberProfile.district || 'Cocody',
                  level: uData?.level || currentSaved.level || memberProfile.level || 'Nouveau',
                  points: typeof uData?.points === 'number' ? uData.points : (currentSaved.points || 0),
                  trustScore: typeof uData?.trustScore === 'number' ? uData.trustScore : (currentSaved.trustScore || 10),
                  totalReports: typeof uData?.contributions === 'number' ? uData.contributions : (currentSaved.totalReports || 0),
                  sentinelStatus: uData?.sentinelStatus || currentSaved.sentinelStatus || 'NONE',
                  sentinelRankTitle: uData?.sentinelRankTitle || currentSaved.sentinelRankTitle || ''
                };
                const updatedProfile: SentinelleUser = {
                  ...mergedProfile,
                  role: 'ADMIN',
                  displayRole: 'ADMIN',
                  badgeTitle: '🛡️ Administrateur'
                };
                (updatedProfile as any).isFounder = false;
                (updatedProfile as any).isCoFounder = false;
                UserRepository.save(updatedProfile);
                setUser(updatedProfile);
              } else {
                // Statut citoyen standard (ou après révocation immédiate par le Fondateur)
                PublicationService.removeCofounderEmail(fUser.email);
                const currentSaved = UserRepository.get() || memberProfile;
                const mergedProfile: SentinelleUser = {
                  ...memberProfile,
                  ...currentSaved,
                  name: uData?.displayName || currentSaved.name || memberProfile.name,
                  pseudo: uData?.pseudo || currentSaved.pseudo || memberProfile.pseudo,
                  publicPseudo: uData?.publicPseudo || currentSaved.publicPseudo || memberProfile.publicPseudo,
                  bio: uData?.bio !== undefined ? uData.bio : (currentSaved.bio || memberProfile.bio || ''),
                  avatar: uData?.photoURL || currentSaved.avatar || memberProfile.avatar,
                  city: uData?.city || currentSaved.city || memberProfile.city || 'Abidjan',
                  district: uData?.district || currentSaved.district || memberProfile.district || 'Cocody',
                  level: uData?.level || currentSaved.level || memberProfile.level || 'Nouveau',
                  points: typeof uData?.points === 'number' ? uData.points : (currentSaved.points || 0),
                  trustScore: typeof uData?.trustScore === 'number' ? uData.trustScore : (currentSaved.trustScore || 10),
                  totalReports: typeof uData?.contributions === 'number' ? uData.contributions : (currentSaved.totalReports || 0),
                  sentinelStatus: uData?.sentinelStatus || currentSaved.sentinelStatus || 'NONE',
                  sentinelRankTitle: uData?.sentinelRankTitle || currentSaved.sentinelRankTitle || ''
                };
                const updatedProfile: SentinelleUser = {
                  ...mergedProfile,
                  role: (uData?.role || 'USER') as any,
                  displayRole: undefined,
                  badgeTitle: uData?.badgeTitle || uData?.status || currentSaved.badgeTitle || 'Membre AfriSOS'
                };
                (updatedProfile as any).isFounder = false;
                (updatedProfile as any).isCoFounder = false;
                UserRepository.save(updatedProfile);
                setUser(updatedProfile);

                if (uData?.revokedAt) {
                  window.dispatchEvent(new CustomEvent('afrisos_rights_revoked', { 
                    detail: { reason: 'Vos privilèges ont été révoqués par le Fondateur Suprême.' } 
                  }));
                }
              }

              if (uData && uData.votedIncidents) {
                let localVotes: Record<string, 'confirm' | 'contest'> = {};
                try {
                  const raw = localStorage.getItem(`afrisos_user_votes_${fUser.uid}`);
                  localVotes = raw ? JSON.parse(raw) : {};
                } catch {}

                const mergedVotes = { ...uData.votedIncidents, ...localVotes };
                localStorage.setItem(`afrisos_user_votes_${fUser.uid}`, JSON.stringify(mergedVotes));
                window.dispatchEvent(new CustomEvent('afrisos_votes_restored'));
              }
            }, (err) => {
              console.warn('[AuthContext] Erreur écoute profil utilisateur Firestore:', err);
            });
          }
        } else {
          // No active Firebase User -> Strict Guest Mode. Never invent or spoof an authenticated user.
          setFirebaseUser(null);
          setUser(GUEST_USER);
          setIsGuest(true);
          setShowOnboarding(false);
          localStorage.setItem(AUTH_MODE_KEY, 'guest');
        }
        setLoading(false);
      }, (error) => {
        console.warn('[Auth] Auth state observer error:', error);
        setFirebaseUser(null);
        setUser(GUEST_USER);
        setIsGuest(true);
        setLoading(false);
      });

      return () => unsubscribe();
    } else {
      setFirebaseUser(null);
      setUser(GUEST_USER);
      setIsGuest(true);
      setLoading(false);
    }

    // Handle redirect result if any
    if (auth) {
      getRedirectResult(auth).then((res) => {
        if (res && res.user) {
          console.log('[Auth] Redirect result user found:', res.user.email);
          setFirebaseUser(res.user);
          const memberProfile = createOrLoadMemberProfile(res.user);
          setUser(memberProfile);
          setIsGuest(false);
          setShowOnboarding(false);
          setShowAuthModal(false);
          // Auto-detect provider
          const providerId = res.user.providerData[0]?.providerId;
          if (providerId?.includes('google')) localStorage.setItem(AUTH_MODE_KEY, 'google');
          else if (providerId?.includes('apple')) localStorage.setItem(AUTH_MODE_KEY, 'apple');
        }
      }).catch((err: any) => {
        console.error('[Auth] Redirect result error:', err);
        setAuthError(`Erreur après redirection: ${err.message} (${err.code || 'unknown'})`);
      });
    }
  }, []);

  const signInWithGoogle = async () => {
    setAuthError(null);
    const configStatus = getFirebaseConfigStatus();
    console.log('[Firebase Auth] Configuration au moment de la connexion (Google) :', configStatus);

    if (!isFirebaseConfigured || !auth) {
      console.error('[Firebase Auth] Erreur critique : Configuration Firebase non disponible.', configStatus);
      setAuthError('Configuration Firebase non disponible.');
      return;
    }

    try {
      let res;
      try {
        console.log('[Auth] Attempting Google Popup...');
        res = await signInWithPopup(auth, googleProvider);
      } catch (popupErr: any) {
        const msg = (popupErr?.message || '').toLowerCase();
        const code = popupErr?.code || '';
        
        // If popup blocked or cancelled by browser environment (common in iframes)
        if (code === 'auth/popup-blocked' || code === 'auth/cancelled-popup-request' || msg.includes('popup')) {
          console.warn('[Auth] Popup failed/blocked, switching to Redirect mode...', code);
          await signInWithRedirect(auth, googleProvider);
          return;
        }

        // If browser iframe or popup caused IndexedDB closing/hidden exception
        if (msg.includes('database') || msg.includes('closing') || msg.includes('hidden') || msg.includes('indexeddb')) {
          console.warn('[Auth] IndexedDB retry with session persistence...');
          const { setPersistence, browserSessionPersistence } = await import('firebase/auth');
          await setPersistence(auth, browserSessionPersistence).catch(() => {});
          res = await signInWithPopup(auth, googleProvider);
        } else {
          throw popupErr;
        }
      }

      if (res && res.user) {
        setFirebaseUser(res.user);
        const memberProfile = createOrLoadMemberProfile(res.user);
        setUser(memberProfile);
        setIsGuest(false);
        setShowOnboarding(false);
        setShowAuthModal(false);
        localStorage.setItem(AUTH_MODE_KEY, 'google');
      }
    } catch (err: any) {
      console.error('[Auth] Google sign in error:', err);
      if (err.code === 'auth/popup-closed-by-user' || err.code === 'auth/cancelled-popup-request') {
        return;
      }
      setAuthError(`Impossible de se connecter avec Google : ${err.message} (${err.code || 'unknown'})`);
    }
  };

  const signInWithApple = async () => {
    setAuthError(null);
    if (!isFirebaseConfigured || !auth) {
      console.log('[Auth] Firebase config not set yet. Logging in with demo Apple user.');
      const mockMember: SentinelleUser = {
        id: `apple_${Date.now()}`,
        name: 'Membre Apple',
        avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150',
        city: 'Abidjan',
        district: 'Plateau',
        level: 'Nouveau',
        badgeTitle: 'Membre AfriSOS',
        points: 0,
        trustScore: 10,
        totalReports: 0,
        totalConfirmations: 0,
        usefulIncidentsCount: 0,
        isOfficialNeighborhoodSentinelle: false,
        badges: [
          {
            id: 'welcome_apple',
            name: 'Bienvenue AfriSOS Apple',
            description: 'Compte Apple vérifié et sécurisé',
            icon: '🍏',
            unlocked: true,
            unlockedAt: new Date().toLocaleDateString('fr-FR'),
            category: 'special'
          }
        ]
      };
      UserRepository.save(mockMember);
      setUser(mockMember);
      setIsGuest(false);
      setShowOnboarding(false);
      setShowAuthModal(false);
      localStorage.setItem(AUTH_MODE_KEY, 'apple');
      return;
    }

    try {
      if (auth) {
        let res;
        try {
          console.log('[Auth] Attempting Apple Popup...');
          res = await signInWithPopup(auth, appleProvider);
        } catch (popupErr: any) {
          const msg = (popupErr?.message || '').toLowerCase();
          const code = popupErr?.code || '';

          if (code === 'auth/popup-blocked' || code === 'auth/cancelled-popup-request' || msg.includes('popup')) {
            console.warn('[Auth] Apple Popup blocked, switching to Redirect mode...');
            await signInWithRedirect(auth, appleProvider);
            return;
          }

          if (msg.includes('database') || msg.includes('closing') || msg.includes('hidden') || msg.includes('indexeddb')) {
            const { setPersistence, browserSessionPersistence } = await import('firebase/auth');
            await setPersistence(auth, browserSessionPersistence).catch(() => {});
            res = await signInWithPopup(auth, appleProvider);
          } else {
            throw popupErr;
          }
        }

        if (res && res.user) {
          setFirebaseUser(res.user);
          const memberProfile = createOrLoadMemberProfile(res.user);
          setUser(memberProfile);
          setIsGuest(false);
          setShowOnboarding(false);
          setShowAuthModal(false);
          localStorage.setItem(AUTH_MODE_KEY, 'apple');
        }
        return;
      }
    } catch (err: any) {
      console.error('[Auth] Apple sign in error:', err);
      if (err.code === 'auth/popup-closed-by-user' || err.code === 'auth/cancelled-popup-request') {
        return;
      }
      setAuthError(`Impossible de se connecter avec Apple : ${err.message} (${err.code || 'unknown'})`);
      return;
    }
  };

  const continueAsGuest = () => {
    setIsGuest(true);
    setUser(GUEST_USER);
    setShowOnboarding(false);
    setShowAuthModal(false);
    localStorage.setItem(AUTH_MODE_KEY, 'guest');
  };

  const executeSignOut = async () => {
    if (isFirebaseConfigured && auth) {
      try {
        await firebaseSignOut(auth);
      } catch (err) {
        console.warn('[Auth] Error signing out from Firebase:', err);
      }
    }
    setFirebaseUser(null);
    setIsGuest(true);
    setUser(GUEST_USER);
    UserRepository.clear();
    localStorage.setItem(AUTH_MODE_KEY, 'guest');
  };

  const requestSignOut = (onConfirmedCallback?: () => void) => {
    if (onConfirmedCallback) {
      setPendingSignOutCallback(() => onConfirmedCallback);
    } else {
      setPendingSignOutCallback(null);
    }
    setShowSignOutModal(true);
  };

  const cancelSignOut = () => {
    setShowSignOutModal(false);
    setPendingSignOutCallback(null);
  };

  const confirmSignOut = async () => {
    setShowSignOutModal(false);
    await executeSignOut();
    if (pendingSignOutCallback) {
      try {
        pendingSignOutCallback();
      } catch (e) {
        console.warn('[Auth] Error in pending signOut callback:', e);
      }
      setPendingSignOutCallback(null);
    }
  };

  const signOutUser = (onConfirmedCallback?: () => void) => {
    requestSignOut(onConfirmedCallback);
  };

  const triggerAuthRequiredModal = (reason?: string) => {
    setAuthModalReason(reason || 'Cette fonctionnalité nécessite un compte AfriSOS.');
    setShowAuthModal(true);
  };

  const closeAuthRequiredModal = () => {
    setShowAuthModal(false);
    setAuthModalReason(null);
  };

  const closeOnboarding = () => {
    setShowOnboarding(false);
  };

  const updateUserProfile = async (updatedData: Partial<SentinelleUser>) => {
    try {
      // Clean up undefined values from updatedData to prevent overwriting existing valid properties
      const cleanedData: Partial<SentinelleUser> = {};
      Object.entries(updatedData).forEach(([key, val]) => {
        if (val !== undefined) {
          (cleanedData as any)[key] = val;
        }
      });

      setUser((prev) => {
        const safePrev: SentinelleUser = {
          ...prev,
          badges: Array.isArray(prev?.badges) ? prev.badges : [],
          emergencyContacts: Array.isArray(prev?.emergencyContacts) ? prev.emergencyContacts : [],
          points: typeof prev?.points === 'number' ? prev.points : 0,
          trustScore: typeof prev?.trustScore === 'number' ? prev.trustScore : 50,
          totalReports: typeof prev?.totalReports === 'number' ? prev.totalReports : 0,
          totalConfirmations: typeof prev?.totalConfirmations === 'number' ? prev.totalConfirmations : 0,
          usefulIncidentsCount: typeof prev?.usefulIncidentsCount === 'number' ? prev.usefulIncidentsCount : 0
        };

        const updated: SentinelleUser = {
          ...safePrev,
          ...cleanedData,
          badges: safePrev.badges,
          emergencyContacts: safePrev.emergencyContacts
        };

        try {
          UserRepository.save(updated);
        } catch (saveErr) {
          console.warn('[AuthContext] UserRepository.save warning:', saveErr);
        }
        
        // Sync to Firestore users/{uid} safely in background if authenticated
        if (firebaseUser && isFirestore(db)) {
          const userRef = doc(db, 'users', firebaseUser.uid);
          setDoc(userRef, {
            displayName: updated.name || 'Citoyen AfriSOS',
            pseudo: updated.pseudo || '',
            bio: updated.bio || '',
            photoURL: updated.avatar || '',
            level: updated.level || 'Nouveau',
            points: updated.points || 0,
            trustScore: updated.trustScore || 50,
            contributions: updated.totalReports || 0,
            status: updated.badgeTitle || 'Membre AfriSOS',
            city: updated.city || 'Abidjan',
            district: updated.district || 'Cocody',
            sentinelStatus: updated.sentinelStatus || 'NONE',
            role: updated.role || 'CITIZEN',
            sentinelRankTitle: updated.sentinelRankTitle || '',
            updatedAt: new Date().toISOString()
          }, { merge: true }).catch((err) => {
            console.warn('[Firestore] Profile update sync warning (non-blocking):', err);
          });
        }

        return updated;
      });
    } catch (err) {
      console.error('[AuthContext] Error updating user profile:', err);
      throw err;
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        firebaseUser,
        loading,
        isAuthenticated: !isGuest && user.id !== GUEST_USER_ID,
        isGuest,
        systemConfig,
        raphaelConfig,
        signInWithGoogle,
        signInWithApple,
        continueAsGuest,
        signOutUser,
        requestSignOut,
        confirmSignOut,
        cancelSignOut,
        executeSignOut,
        showSignOutModal,
        showAuthModal,
        authModalReason,
        triggerAuthRequiredModal,
        closeAuthRequiredModal,
        showOnboarding,
        closeOnboarding,
        authError,
        setAuthError,
        updateUserProfile,
        updateSystemConfig,
        updateRaphaelConfig
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

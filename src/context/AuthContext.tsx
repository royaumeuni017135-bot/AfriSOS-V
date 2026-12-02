import { readMaintenanceCache, writeMaintenanceCache } from '../utils/maintenance';
import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { setCachedPublicId } from '../services/PublicIdService';
import { 
  signInWithPopup, 
  signInWithRedirect,
  getRedirectResult,
  signOut as firebaseSignOut, 
  onAuthStateChanged, 
  User as FirebaseUser,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  fetchSignInMethodsForEmail,
  signInWithPhoneNumber,
  signInWithCustomToken,
  RecaptchaVerifier,
  ConfirmationResult
} from 'firebase/auth';
import { doc, setDoc, getDoc, getDocFromServer, deleteDoc, collection, query, where, getDocs, onSnapshot } from 'firebase/firestore';
import { PasswordChallengeModal } from '../components/modals/PasswordChallengeModal';
import { fetchPasswordPrefs, getAccountPasswordInfo, PW_STEP_OK_KEY } from '../services/AccountPasswordService';
import { auth, db, googleProvider, appleProvider, isFirebaseConfigured, isFirestore, getFirebaseConfigStatus } from '../config/firebase';
import { SentinelleUser } from '../types';
import { UserRepository } from '../repositories/UserRepository';
import {
  generateStablePublicPseudo,
  generateRandomCitizenPseudo,
  FOUNDER_FIXED_CITIZEN_PSEUDO,
  DEFAULT_NEUTRAL_PUBLIC_AVATAR,
  getSafePublicAvatar,
  isSimplePublicAvatarUrl,
  isFounderOrCofounder,
  isCitizenPublicPseudo,
} from '../utils/publicIdentity';
import { PublicationService } from '../services/PublicationService';
import { PublicationRepository } from '../repositories/PublicationRepository';
import { NotificationService } from '../services/NotificationService';
import { FOUNDER_EMAIL, isSupremeFounder, isBlacklistedFounderEmail } from '../config/founder';
import { restoreOrInitCloudSettings, setCloudSettingsReady, flushCloudSettingsSync } from '../utils/storage';

const AUTH_MODE_KEY = 'afrisos_auth_mode_v1';
const GUEST_USER_ID = 'guest_user_id';

export interface SystemConfig {
  googleLoginEnabled: boolean;
  appleLoginEnabled: boolean;
  emailLoginEnabled?: boolean;
  phoneLoginEnabled?: boolean;
  phoneLinkEnabled?: boolean;
  signupEnabled: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  /** Maintenance programmée (dates ISO) : réellement active entre les deux. */
  maintenanceStartAt?: string | null;
  maintenanceEndAt?: string | null;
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
  emailLoginEnabled: true,
  phoneLoginEnabled: false,
  phoneLinkEnabled: false,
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
export const MAX_PRIVATE_AVATAR_BYTES = 150 * 1024; // 150 Ko (153 600 octets)
const SERVER_DEFAULT_UNSPLASH_PHOTO = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150';

export function isAutoAssignedDefaultAvatar(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;

  return (
    trimmed === DEFAULT_NEUTRAL_PUBLIC_AVATAR ||
    trimmed === SERVER_DEFAULT_UNSPLASH_PHOTO ||
    trimmed === AFRICAN_DEFAULT_AVATAR
  );
}

/** Copie de sécurité de la photo choisie (reste dans le navigateur même après déconnexion) */
const avatarBackupKey = (uid: string) => `afrisos_avatar_choice_${uid}`;
export function saveAvatarBackup(uid: string, url: string): void {
  try { if (uid && url) localStorage.setItem(avatarBackupKey(uid), url); } catch { /* sans gravité */ }
}
export function loadAvatarBackup(uid: string): string | undefined {
  try { const v = localStorage.getItem(avatarBackupKey(uid)); return v && v.trim() ? v : undefined; } catch { return undefined; }
}

/** Pour avatarPrivate : la photo « Homme Africain » de la galerie est un vrai choix possible, on ne l'efface pas. */
export function isAutoAssignedPrivateDefault(url?: string | null): boolean {
  return isAutoAssignedDefaultAvatar(url) && (url || '').trim() !== AFRICAN_DEFAULT_AVATAR;
}

export function isRobotOrPlaceholderAvatar(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();

  return (
    lower.includes('dicebear') ||
    trimmed === DEFAULT_NEUTRAL_PUBLIC_AVATAR ||
    trimmed === SERVER_DEFAULT_UNSPLASH_PHOTO ||
    trimmed === AFRICAN_DEFAULT_AVATAR
  );
}

/**
 * Résout l'avatar privé de l'utilisateur selon l'ordre de priorité strict :
 * 1. Valeur privée enregistrée par l'utilisateur (avatarPrivate dans Firestore ou local, hors défauts attribués automatiquement)
 * 2. Photo réelle locale choisie par l'utilisateur (si non robot / non placeholder par défaut)
 * 3. Photo Google (fUser.photoURL / providerData / uData.photoURL)
 * 4. Défaut neutre (DEFAULT_NEUTRAL_PUBLIC_AVATAR)
 */
export function resolvePrivateAvatarPriority(params: {
  firestoreAvatarPrivate?: string | null;
  localAvatarPrivate?: string | null;
  localAvatar?: string | null;
  googlePhotoUrl?: string | null;
  firestorePhotoUrl?: string | null;
  defaultAvatar?: string;
}): string {
  const fallbackDefault = params.defaultAvatar !== undefined ? params.defaultAvatar : DEFAULT_NEUTRAL_PUBLIC_AVATAR;

  // 1. Photo privée explicitement choisie par l'utilisateur (avatarPrivate)
  const fsPrivate = typeof params.firestoreAvatarPrivate === 'string' ? params.firestoreAvatarPrivate.trim() : '';
  const locPrivate = typeof params.localAvatarPrivate === 'string' ? params.localAvatarPrivate.trim() : '';

  if (
    fsPrivate &&
    !isAutoAssignedPrivateDefault(fsPrivate)
  ) {
    return fsPrivate;
  }

  if (locPrivate && !isAutoAssignedPrivateDefault(locPrivate)) {
    return locPrivate;
  }

  // 2. Photo Google
  const googlePhoto = typeof params.googlePhotoUrl === 'string' ? params.googlePhotoUrl.trim() : '';
  const fsPhoto = typeof params.firestorePhotoUrl === 'string' ? params.firestorePhotoUrl.trim() : '';
  const validGooglePhoto = googlePhoto || (fsPhoto && !isAutoAssignedDefaultAvatar(fsPhoto) ? fsPhoto : '');

  // Le champ « avatar » seul ne doit JAMAIS l'emporter sur la photo Google s'il contient un avatar robot/illustré/prédéfini/par défaut.
  // Il n'est gardé que s'il s'agit d'une vraie photo choisie par l'utilisateur.
  const locAvatar = typeof params.localAvatar === 'string' ? params.localAvatar.trim() : '';
  const isLocAvatarRealPhoto =
    Boolean(locAvatar) &&
    locAvatar !== fallbackDefault &&
    !isRobotOrPlaceholderAvatar(locAvatar);

  if (isLocAvatarRealPhoto) {
    return locAvatar;
  }

  if (validGooglePhoto) {
    return validGooglePhoto;
  }

  if (locAvatar && locAvatar !== fallbackDefault && !isRobotOrPlaceholderAvatar(locAvatar)) {
    return locAvatar;
  }

  if (fsPhoto && !isAutoAssignedDefaultAvatar(fsPhoto)) {
    return fsPhoto;
  }

  return fallbackDefault;
}

export const GUEST_USER: SentinelleUser = {
  id: GUEST_USER_ID,
  name: 'Invité AfriSOS',
  publicPseudo: 'Citoyen-Invité',
  avatar: AFRICAN_DEFAULT_AVATAR,
  city: '',
  district: '',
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
  /** Vrai dès que l'état réel de l'application (maintenance…) est connu du serveur. */
  systemConfigLoaded: boolean;
  raphaelConfig: RaphaelConfig;
  accountNotice: { kind: 'SUSPENDED' | 'TRASHED'; message: string } | null;
  dismissAccountNotice: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithApple: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<FirebaseUser>;
  signUpWithEmail: (email: string, password: string) => Promise<FirebaseUser>;
  signInOrSignUpWithEmail: (email: string, password: string) => Promise<{ isNewUser: boolean; user: FirebaseUser }>;
  sendPasswordReset: (email: string) => Promise<{ success: boolean; message: string }>;
  resendVerificationEmail: () => Promise<{ success: boolean; message: string }>;
  refreshEmailVerification: () => Promise<boolean>;
  sendPhoneOtp: (phoneNumber: string, recaptchaContainerId: string) => Promise<ConfirmationResult>;
  confirmPhoneOtp: (confirmationResult: ConfirmationResult, verificationCode: string) => Promise<FirebaseUser>;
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
  refreshUserProfile: () => Promise<void>;
}

/** Identifiant aléatoire de cet appareil (sert seulement à limiter les envois de SMS ; aucune donnée personnelle). */
function getOrCreateDeviceId(): string {
  try {
    let id = localStorage.getItem('afrisos_device_id') || '';
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(id)) {
      const bytes = new Uint8Array(18);
      crypto.getRandomValues(bytes);
      id = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem('afrisos_device_id', id);
    }
    return id;
  } catch {
    return '';
  }
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [user, setUser] = useState<SentinelleUser>(GUEST_USER);
  const [isGuest, setIsGuest] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
  // Démarre avec le dernier état connu de la maintenance : l'écran s'affiche tout de suite, sans attendre le réseau.
  const [systemConfig, setSystemConfig] = useState<SystemConfig>(() => ({ ...DEFAULT_SYSTEM_CONFIG, ...(readMaintenanceCache() || {}) } as SystemConfig));
  const [systemConfigLoaded, setSystemConfigLoaded] = useState(false);
  const [raphaelConfig, setRaphaelConfig] = useState<RaphaelConfig>(DEFAULT_RAPHAEL_CONFIG);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(false);
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [authModalReason, setAuthModalReason] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [accountNotice, setAccountNotice] = useState<{ kind: 'SUSPENDED' | 'TRASHED'; message: string } | null>(null);
  const dismissAccountNotice = useCallback(() => setAccountNotice(null), []);
  const [showSignOutModal, setShowSignOutModal] = useState<boolean>(false);
  const [pendingSignOutCallback, setPendingSignOutCallback] = useState<(() => void) | null>(null);
  // Étape « mot de passe » après une connexion Google, pour les comptes qui ont ajouté un mot de passe de protection.
  // Active tant que « Connexion Google » est activée par le Fondateur. Mémorisée par session Google (uid + auth_time).
  const [pendingPasswordChallenge, setPendingPasswordChallenge] = useState<boolean>(false);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (!firebaseUser) {
          if (!cancelled) setPendingPasswordChallenge(false);
          return;
        }
        const r = await firebaseUser.getIdTokenResult();
        if (r.signInProvider === 'custom') {
          // Connexion par numéro : le SERVEUR dit si le mot de passe est demandé (choix de la personne, désactivé par défaut).
          let pending = false;
          try { pending = (await fetchPasswordPrefs()).pending; } catch { pending = false; }
          if (!cancelled) setPendingPasswordChallenge(pending);
          return;
        }
        if (systemConfig.googleLoginEnabled === false) {
          if (!cancelled) setPendingPasswordChallenge(false);
          return;
        }
        const info = getAccountPasswordInfo(firebaseUser);
        if (!info.hasPassword || info.createdWithPassword) {
          if (!cancelled) setPendingPasswordChallenge(false);
          return;
        }
        if (r.signInProvider !== 'google.com') {
          if (!cancelled) setPendingPasswordChallenge(false);
          return;
        }
        const ok0 = localStorage.getItem(PW_STEP_OK_KEY) === `${firebaseUser.uid}:${r.claims?.auth_time}`;
        // Choix de la personne : mot de passe après Google désactivé dans les Réglages ?
        let googleAsked = true;
        if (!ok0) { try { googleAsked = (await fetchPasswordPrefs()).google; } catch { googleAsked = true; } }
        const ok = ok0 || !googleAsked;
        if (!cancelled) setPendingPasswordChallenge(!ok);
      } catch {
        if (!cancelled) setPendingPasswordChallenge(false);
      }
    })();
    return () => { cancelled = true; };
  }, [firebaseUser, systemConfig.googleLoginEnabled]);

  // Ref to track if ensurePublicPseudo has been called in the current session to avoid loops
  const ensurePseudoCalledInSession = useRef<string | null>(null);
  const ensurePublicIdCalledInSession = useRef<string | null>(null);

  const updateSystemConfig = async (updatedData: Partial<SystemConfig>) => {
    const isBlacklisted = isBlacklistedFounderEmail(firebaseUser?.email || user?.email);
    const isSovereignFounder = !isBlacklisted && (isSupremeFounder(firebaseUser) || isSupremeFounder(user));
    if ('sovereignSignalEnabled' in updatedData && !isSovereignFounder) {
      console.warn('[AuthContext] Only the verified Supreme Founder can update sovereignSignalEnabled.');
      return;
    }
    const isAuthorized = !isBlacklisted && (
      isSovereignFounder || 
      user?.role === 'FOUNDER' || 
      (user as any)?.displayRole === 'COFOUNDER' || 
      (user as any)?.isCoFounder === true || 
      (user as any)?.isFounder === true ||
      PublicationService.isFounder(firebaseUser?.email || user?.email, user)
    );
    if (!isAuthorized) {
      console.warn('[AuthContext] Only Founder or Cofounder can update system config.');
      return;
    }
    setSystemConfig((prev) => ({ ...prev, ...updatedData }));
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
    const isBlacklisted = isBlacklistedFounderEmail(firebaseUser?.email || user?.email);
    const isAuthorized = !isBlacklisted && (
      isSupremeFounder(firebaseUser) || 
      isSupremeFounder(user) || 
      user?.role === 'FOUNDER' || 
      (user as any)?.displayRole === 'COFOUNDER' || 
      (user as any)?.isCoFounder === true || 
      (user as any)?.isFounder === true ||
      PublicationService.isFounder(firebaseUser?.email || user?.email, user)
    );
    if (!isAuthorized) {
      console.warn('[AuthContext] Only Founder or Cofounder can update Raphael config.');
      return;
    }
    setRaphaelConfig((prev) => ({ ...prev, ...updatedData }));
    if (isFirestore(db)) {
      const raphaelRef = doc(db, 'publicConfig', 'raphael');
      await setDoc(raphaelRef, {
        ...updatedData,
        updatedAt: new Date().toISOString(),
        updatedBy: firebaseUser?.email || user?.email || 'Founder'
      }, { merge: true });
    }
  };

  const ensureServerProfile = async (fUser: FirebaseUser) => {
    try {
      const idToken = await fUser.getIdToken();
      if (!idToken) return;
      await fetch('/api/profile/ensure', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`
        }
      });
    } catch (err) {
      console.warn('[AuthContext] Profile ensure warning:', err);
    }
  };

  const ensurePublicPseudo = async (fUser: FirebaseUser, retryCount = 0) => {
    try {
      const idToken = await fUser.getIdToken();
      if (!idToken) return;
      const res = await fetch('/api/identity/ensure-public-pseudo', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`
        }
      });

      if (res.status === 409 && retryCount < 3) {
        // Le profil n'est pas encore prêt côté serveur (synchro en cours) : on réessaie après un délai
        await new Promise(r => setTimeout(r, 1500));
        return ensurePublicPseudo(fUser, retryCount + 1);
      }

      if (res.ok) {
        const data = await res.json();
        if (data && data.publicId) setCachedPublicId(fUser.uid, data.publicId);
        if (data && data.success && data.publicPseudo) {
          const current = UserRepository.get();
          if (current && current.publicPseudo !== data.publicPseudo) {
            // Mise à jour locale du pseudo si différent (Souveraineté Serveur)
            const updated = { ...current, publicPseudo: data.publicPseudo };
            UserRepository.save(updated);
            setUser(updated);
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('afrisos_user_updated', { detail: updated }));
            }
          }
        }
      }
    } catch (err) {
      console.warn('[AuthContext] Identity pseudo ensure warning:', err);
    }
  };

  // Helper to construct/load user profile from Firebase User & sync to Firestore
  const createOrLoadMemberProfile = (fUser: FirebaseUser): SentinelleUser => {
    const existing = UserRepository.get();
    let memberProfile: SentinelleUser;

    const emailLower = (fUser.email || '').toLowerCase().trim();
    const isBlacklisted = isBlacklistedFounderEmail(emailLower);
    const isFounderUser = !isBlacklisted && (fUser.uid === 'kdeTDfUnE9PlbxzXAA4o5d4gcVw2' || (fUser as any).claims?.supremeFounder === true);
    const isTargetFounderPseudo = isFounderUser;
    const founderFixedPseudo = FOUNDER_FIXED_CITIZEN_PSEUDO; // "Veilleur-000-001"

    const fUserGooglePhoto = fUser.photoURL || fUser.providerData?.find((p) => p?.photoURL)?.photoURL;

    if (existing && existing.id === fUser.uid) {
      const finalPseudo = isTargetFounderPseudo 
        ? founderFixedPseudo 
        : (existing.publicPseudo || generateStablePublicPseudo(fUser.uid, undefined, fUser.displayName, fUser.email));

      const cleanExistingPrivate = isFounderUser
        ? existing.avatarPrivate
        : (existing.avatarPrivate && !isAutoAssignedPrivateDefault(existing.avatarPrivate) ? existing.avatarPrivate : undefined);

      const effectiveAvatar = resolvePrivateAvatarPriority({
        localAvatarPrivate: cleanExistingPrivate || loadAvatarBackup(fUser.uid),
        localAvatar: existing.avatar,
        googlePhotoUrl: fUserGooglePhoto,
        defaultAvatar: ''
      });

      memberProfile = UserRepository.sanitizeUser({
        ...existing,
        role: isFounderUser ? 'FOUNDER' : (existing.role === 'FOUNDER' ? 'USER' : existing.role),
        displayRole: isFounderUser ? 'FOUNDER' : undefined,
        publicPseudo: finalPseudo,
        email: fUser.email || existing.email,
        name: (existing.name && existing.name !== 'Citoyen AfriSOS' && existing.name !== 'Membre AfriSOS') ? existing.name : (fUser.displayName || existing.name || 'Membre AfriSOS'),
        avatar: effectiveAvatar,
        avatarPrivate: cleanExistingPrivate || undefined,
        publicAvatar: isFounderUser
          ? (existing.publicAvatar || (!effectiveAvatar.startsWith('data:') ? effectiveAvatar : DEFAULT_NEUTRAL_PUBLIC_AVATAR))
          : getSafePublicAvatar(existing, existing.publicAvatar)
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

      const initialAvatar = loadAvatarBackup(fUser.uid) || fUserGooglePhoto || '';

      memberProfile = UserRepository.sanitizeUser({
        id: fUser.uid,
        role: isFounderUser ? 'FOUNDER' : 'USER',
        displayRole: isFounderUser ? 'FOUNDER' : undefined,
        name: fUser.displayName || fUser.email?.split('@')[0] || 'Membre AfriSOS',
        pseudo: generatedPseudo,
        publicPseudo: finalPseudo,
        bio: 'Membre de la communauté de vigilance AfriSOS.',
        email: fUser.email || undefined,
        avatar: initialAvatar,
        publicAvatar: isFounderUser ? initialAvatar : DEFAULT_NEUTRAL_PUBLIC_AVATAR,
        createdAt: fUser.metadata?.creationTime ? new Date(fUser.metadata.creationTime).toISOString() : new Date().toISOString(),
        city: '',
        district: '',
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

    if (!isFounderUser) {
      memberProfile = {
        ...memberProfile,
        role: memberProfile.role === 'FOUNDER' ? 'USER' : memberProfile.role,
        displayRole: (memberProfile as any).displayRole === 'COFOUNDER' ? undefined : (memberProfile as any).displayRole,
        isOfficialNeighborhoodSentinelle: (memberProfile.role === 'SENTINEL' || memberProfile.role === 'SENIOR_SENTINEL' || memberProfile.role === 'LEAD_SENTINEL') ? memberProfile.isOfficialNeighborhoodSentinelle : false
      };
      delete (memberProfile as any).isFounder;
      delete (memberProfile as any).isCoFounder;
      UserRepository.save(memberProfile);
    }

    if (isFirestore(db)) {
      const userRef = doc(db, 'users', fUser.uid);
      getDoc(userRef).then(
        (snap) => {
          if (snap.exists()) {
            const uData = snap.data();
            if (!isFounderUser && uData.status === 'SUSPENDED') {
              setAccountNotice({ kind: 'SUSPENDED', message: "Votre compte a été suspendu. Pour le réactiver, contactez le service client." });
              setAuthError("Votre compte a été suspendu. Pour le réactiver, contactez le service client.");
              firebaseSignOut(auth).catch(() => {});
              setFirebaseUser(null);
              setUser(GUEST_USER);
              setIsGuest(true);
              UserRepository.clear();
              localStorage.setItem(AUTH_MODE_KEY, 'guest');
              return;
            }
            if (!isFounderUser && (uData.accountStatus === 'PENDING_DELETION' || uData.isDeleted === true)) {
              setAccountNotice({ kind: 'TRASHED', message: "Ce compte est désactivé et placé dans la corbeille de suppression. Son accès est bloqué. Contactez le service client." });
              setAuthError("Ce compte est désactivé et placé dans la corbeille de suppression (30 jours). Son accès est bloqué. Contactez le support dans les 30 jours pour le restaurer.");
              firebaseSignOut(auth).catch(() => {});
              setFirebaseUser(null);
              setUser(GUEST_USER);
              setIsGuest(true);
              UserRepository.clear();
              localStorage.setItem(AUTH_MODE_KEY, 'guest');
              return;
            }
            if (uData.preferences) {
              restoreOrInitCloudSettings(fUser.uid, uData.preferences);
            }
            const hasExplicitLocation = Boolean(uData.locationExplicitlySet);
            const hasAutoAssignedFsPrivate = !isFounderUser && Boolean(uData.avatarPrivate) && isAutoAssignedPrivateDefault(uData.avatarPrivate);
            const cleanFsPrivate = isFounderUser
              ? uData.avatarPrivate
              : (uData.avatarPrivate && !isAutoAssignedPrivateDefault(uData.avatarPrivate) ? uData.avatarPrivate : undefined);
            const cleanLocalPrivate = isFounderUser
              ? memberProfile.avatarPrivate
              : (memberProfile.avatarPrivate && !isAutoAssignedPrivateDefault(memberProfile.avatarPrivate) ? memberProfile.avatarPrivate : undefined);
            const resolvedAvatar = resolvePrivateAvatarPriority({
              firestoreAvatarPrivate: cleanFsPrivate,
              localAvatarPrivate: cleanLocalPrivate || loadAvatarBackup(fUser.uid),
              localAvatar: memberProfile.avatar,
              googlePhotoUrl: fUserGooglePhoto,
              firestorePhotoUrl: uData.photoURL,
              defaultAvatar: ''
            });
            if (hasAutoAssignedFsPrivate) {
              setDoc(userRef, { avatarPrivate: null }, { merge: true }).catch(() => {});
            }
            // Le serveur n'a plus la photo choisie mais le navigateur l'a gardée : on la remet
            if (!cleanFsPrivate && resolvedAvatar && resolvedAvatar === loadAvatarBackup(fUser.uid)) {
              setDoc(userRef, { avatarPrivate: resolvedAvatar }, { merge: true }).catch(() => {});
            }
            memberProfile = UserRepository.sanitizeUser({
              ...memberProfile,
              name: uData.displayName || memberProfile.name,
              pseudo: uData.pseudo || memberProfile.pseudo,
              publicPseudo: isTargetFounderPseudo ? founderFixedPseudo : (uData.publicPseudo || memberProfile.publicPseudo),
              bio: uData.bio !== undefined ? uData.bio : memberProfile.bio,
              styleNameColor: uData.styleNameColor ?? null,
              styleBanner: uData.styleBanner ?? null,
              styleTitle: uData.styleTitle ?? null,
              styleVoice: uData.styleVoice ?? null,
              styleAmbiance: uData.styleAmbiance ?? null,
              styleWallpaper: uData.styleWallpaper ?? null,
              avatar: resolvedAvatar,
              anonymousAvatar: uData.anonymousAvatar || (memberProfile as any).anonymousAvatar || undefined,
              sentinelAvatar: uData.sentinelAvatar || undefined,
              avatarDisplayMode: uData.avatarDisplayMode || undefined,
              avatarPrivate: cleanFsPrivate || cleanLocalPrivate || undefined,
              publicAvatar: getSafePublicAvatar(uData, uData.publicAvatar || memberProfile.publicAvatar),
              city: hasExplicitLocation ? (uData.city || '') : '',
              district: hasExplicitLocation ? (uData.district || '') : ''
            });
            (memberProfile as any).locationExplicitlySet = hasExplicitLocation;
            UserRepository.save(memberProfile);
            setUser(memberProfile);

            // SOUVERAINETÉ : Si le pseudo public manque, on demande l'attribution
            if (!uData.publicPseudo) {
              ensureServerProfile(fUser).then(() => ensurePublicPseudo(fUser));
            }
          } else {
            restoreOrInitCloudSettings(fUser.uid, null);
            ensureServerProfile(fUser).then(() => {
              setDoc(userRef, {
                displayName: memberProfile.name,
                email: fUser.email || '',
                pseudo: memberProfile.pseudo,
                publicAvatar: DEFAULT_NEUTRAL_PUBLIC_AVATAR,
                bio: memberProfile.bio || '',
                city: memberProfile.city || '',
                district: memberProfile.district || '',
                createdAt: fUser.metadata?.creationTime ? new Date(fUser.metadata.creationTime).toISOString() : new Date().toISOString(),
                updatedAt: new Date().toISOString()
              }, { merge: true }).then(() => {
                ensurePublicPseudo(fUser);
              }).catch((err) => {
                console.warn('[Firestore] Profile sync warning (non-blocking):', err);
                ensurePublicPseudo(fUser);
              });
            });
          }
        },
        (err) => {
          console.warn('[Firestore] Profile read warning (non-blocking):', err);
          ensureServerProfile(fUser).then(() => ensurePublicPseudo(fUser));
        }
      );
    } else {
      ensureServerProfile(fUser).then(() => ensurePublicPseudo(fUser));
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
        const next = snap.exists() ? { ...DEFAULT_SYSTEM_CONFIG, ...snap.data() } : DEFAULT_SYSTEM_CONFIG;
        setSystemConfig(next as SystemConfig);
        writeMaintenanceCache(next as any);
        // « Chargé » = réponse réelle du serveur (une copie ancienne gardée dans le téléphone ne compte pas).
        if (!snap.metadata.fromCache) setSystemConfigLoaded(true);
      }, (err) => {
        console.warn('[AuthContext] System config subscription error:', err);
        setSystemConfigLoaded(true);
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
    setSystemConfigLoaded(true);
  }, []);

  // Reactive Security Guard for disabled providers or blocked signups (real-time eviction)
  useEffect(() => {
    if (firebaseUser && systemConfig) {
      const isFounder = isSupremeFounder(firebaseUser);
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
          const isFounder = isSupremeFounder(fUser);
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
            let cloudPrefsChecked = false;
            setCloudSettingsReady(false);

            // Restauration immédiate depuis le cache local lié à l'UID en attendant le snapshot Firestore
            restoreOrInitCloudSettings(fUser.uid, null);

            // Écoute temps réel continue du document utilisateur pour révocation instantanée
            const unsubProfile = onSnapshot(userRef, (uSnap) => {
              const uData = uSnap.exists() ? uSnap.data() : null;
              if (uSnap.exists() && (!cloudPrefsChecked || uData?.preferences)) {
                if (!cloudPrefsChecked) {
                  cloudPrefsChecked = true;
                  restoreOrInitCloudSettings(fUser.uid, uData?.preferences);
                }
              }
              const isBlacklisted = isBlacklistedFounderEmail(fUser.email || uData?.email);
              const isSupreme = !isBlacklisted && isSupremeFounder(fUser);
              const isCofounder = !isBlacklisted && !isSupreme && (
                uData?.displayRole === 'COFOUNDER' || 
                uData?.isCoFounder === true
              );
              
              const isAdmin = !isSupreme && !isCofounder && (
                uData?.role === 'ADMIN' || 
                uData?.displayRole === 'ADMIN' ||
                (!isBlacklisted && uData?.role === 'FOUNDER') // Traiter les anciens rôles 'FOUNDER' non-suprêmes comme ADMIN par défaut pour la sécurité
              );

              const currentSaved = UserRepository.get() || memberProfile;
              const hasExplicitLoc = Boolean(uData?.locationExplicitlySet || (currentSaved as any)?.locationExplicitlySet);
              const fUserSnapshotGooglePhoto = fUser.photoURL || fUser.providerData?.find((p) => p?.photoURL)?.photoURL;
              const hasAutoAssignedSnapshotPrivate = !isSupreme && Boolean(uData?.avatarPrivate) && isAutoAssignedPrivateDefault(uData?.avatarPrivate);
              const cleanSnapshotFsPrivate = isSupreme
                ? uData?.avatarPrivate
                : (uData?.avatarPrivate && !isAutoAssignedPrivateDefault(uData.avatarPrivate) ? uData.avatarPrivate : undefined);
              const rawSnapshotLocalPrivate = currentSaved.avatarPrivate || memberProfile.avatarPrivate;
              const cleanSnapshotLocalPrivate = isSupreme
                ? rawSnapshotLocalPrivate
                : (rawSnapshotLocalPrivate && !isAutoAssignedPrivateDefault(rawSnapshotLocalPrivate) ? rawSnapshotLocalPrivate : undefined);
              const resolvedSnapshotAvatar = resolvePrivateAvatarPriority({
                firestoreAvatarPrivate: cleanSnapshotFsPrivate,
                localAvatarPrivate: cleanSnapshotLocalPrivate || loadAvatarBackup(fUser.uid),
                localAvatar: currentSaved.avatar || memberProfile.avatar,
                googlePhotoUrl: fUserSnapshotGooglePhoto,
                firestorePhotoUrl: uData?.photoURL,
                defaultAvatar: ''
              });
              if (hasAutoAssignedSnapshotPrivate) {
                setDoc(userRef, { avatarPrivate: null }, { merge: true }).catch(() => {});
              }
              if (!cleanSnapshotFsPrivate && resolvedSnapshotAvatar && resolvedSnapshotAvatar === loadAvatarBackup(fUser.uid)) {
                setDoc(userRef, { avatarPrivate: resolvedSnapshotAvatar }, { merge: true }).catch(() => {});
              }
              const mergedProfile: SentinelleUser = {
                ...memberProfile,
                ...currentSaved,
                name: uData?.displayName || currentSaved.name || memberProfile.name,
                pseudo: uData?.pseudo || currentSaved.pseudo || memberProfile.pseudo,
                publicPseudo: uData?.publicPseudo || currentSaved.publicPseudo || memberProfile.publicPseudo,
                bio: uData?.bio !== undefined ? uData.bio : (currentSaved.bio || memberProfile.bio || ''),
                styleNameColor: uData?.styleNameColor ?? null,
                styleBanner: uData?.styleBanner ?? null,
                styleTitle: uData?.styleTitle ?? null,
                styleVoice: uData?.styleVoice ?? null,
                styleAmbiance: uData?.styleAmbiance ?? null,
                styleWallpaper: uData?.styleWallpaper ?? null,
                avatar: resolvedSnapshotAvatar,
                anonymousAvatar: uData?.anonymousAvatar || (currentSaved as any).anonymousAvatar || undefined,
                sentinelAvatar: uData?.sentinelAvatar || undefined,
                avatarDisplayMode: uData?.avatarDisplayMode || undefined,
                avatarPrivate: cleanSnapshotFsPrivate || cleanSnapshotLocalPrivate || undefined,
                publicAvatar: getSafePublicAvatar(uData, uData?.publicAvatar || currentSaved.publicAvatar || memberProfile.publicAvatar),
                city: hasExplicitLoc ? (uData?.city || currentSaved.city || '') : '',
                district: hasExplicitLoc ? (uData?.district || currentSaved.district || '') : '',
                createdAt: uData?.createdAt || currentSaved.createdAt || memberProfile.createdAt || (fUser.metadata?.creationTime ? new Date(fUser.metadata.creationTime).toISOString() : undefined),
                level: uData?.level || currentSaved.level || memberProfile.level || 'Nouveau',
                points: typeof uData?.points === 'number' ? uData.points : (currentSaved.points || 0),
                trustScore: isSupreme ? 99 : (typeof uData?.trustScore === 'number' ? uData.trustScore : (currentSaved.trustScore || 10)),
                totalReports: typeof uData?.contributions === 'number' ? uData.contributions : (currentSaved.totalReports || 0),
                sentinelStatus: uData?.sentinelStatus || currentSaved.sentinelStatus || 'NONE',
                sentinelRankTitle: uData?.sentinelRankTitle || currentSaved.sentinelRankTitle || '',
                badges: Array.isArray(uData?.badges) ? uData.badges : (currentSaved.badges || memberProfile.badges || []),
                totalConfirmations: typeof uData?.totalConfirmations === 'number' ? uData.totalConfirmations : (currentSaved.totalConfirmations || 0),
                privacyVersion: typeof uData?.privacyVersion === 'number' ? uData.privacyVersion : currentSaved.privacyVersion,
                termsVersion: typeof uData?.termsVersion === 'number' ? uData.termsVersion : currentSaved.termsVersion,
                acceptedAt: uData?.acceptedAt || currentSaved.acceptedAt
              };
              (mergedProfile as any).locationExplicitlySet = hasExplicitLoc;

              // Identifiant public aléatoire : mémorisé pour signer les nouveaux contenus ; demandé au serveur s'il manque
              if (uSnap.exists() && uData?.publicId) {
                setCachedPublicId(fUser.uid, uData.publicId);
              } else if (uSnap.exists() && uData?.publicPseudo && ensurePublicIdCalledInSession.current !== fUser.uid) {
                ensurePublicIdCalledInSession.current = fUser.uid;
                ensurePublicPseudo(fUser);
              }

              // SOUVERAINETÉ : Si le pseudo public manque, on demande l'attribution (UNE SEULE FOIS par session pour ce document)
              if (uSnap.exists() && !uData?.publicPseudo && ensurePseudoCalledInSession.current !== fUser.uid) {
                ensurePseudoCalledInSession.current = fUser.uid;
                ensureServerProfile(fUser).then(() => ensurePublicPseudo(fUser));
              }

              // SUSPENSION EN TEMPS RÉEL : dès que le Fondateur suspend le compte, la personne est déconnectée et voit le message
              if (!isSupreme && uData?.status === 'SUSPENDED') {
                const kickSuspended = () => {
                  setAccountNotice({ kind: 'SUSPENDED', message: "Votre compte a été suspendu. Pour le réactiver, contactez le service client." });
                  setAuthError("Votre compte a été suspendu. Pour le réactiver, contactez le service client.");
                  firebaseSignOut(auth).catch(() => {});
                  setFirebaseUser(null);
                  setUser(GUEST_USER);
                  setIsGuest(true);
                  UserRepository.clear();
                  localStorage.setItem(AUTH_MODE_KEY, 'guest');
                  setLoading(false);
                };
                if (uSnap.metadata?.fromCache) {
                  getDocFromServer(userRef).then((fresh) => {
                    const fd: any = fresh.exists() ? fresh.data() : null;
                    if (fd && fd.status === 'SUSPENDED') kickSuspended();
                  }).catch(() => { /* hors ligne : le serveur refusera de toute façon les actions */ });
                } else {
                  kickSuspended();
                }
                return;
              }

              const looksDeleted = uData?.accountStatus === 'PENDING_DELETION' || uData?.isDeleted === true;
              // Copie gardée dans le téléphone (cache) : elle peut être périmée, par exemple après une restauration
              // du compte par le Fondateur. On ne déconnecte qu'après avoir relu la vraie valeur sur le serveur.
              if (!isSupreme && looksDeleted && uSnap.metadata?.fromCache) {
                getDocFromServer(userRef).then((fresh) => {
                  const fd: any = fresh.exists() ? fresh.data() : null;
                  if (fd && (fd.accountStatus === 'PENDING_DELETION' || fd.isDeleted === true)) {
                    setAccountNotice({ kind: 'TRASHED', message: "Ce compte est désactivé et placé dans la corbeille de suppression. Son accès est bloqué. Contactez le service client." });
                    setAuthError("Ce compte est désactivé et placé dans la corbeille de suppression (30 jours). Son accès est bloqué. Contactez le support.");
                    firebaseSignOut(auth).catch(() => {});
                    setFirebaseUser(null);
                    setUser(GUEST_USER);
                    setIsGuest(true);
                    UserRepository.clear();
                    localStorage.setItem(AUTH_MODE_KEY, 'guest');
                  }
                }).catch(() => { /* hors ligne : le serveur refusera de toute façon les actions */ });
                return;
              }
              if (!isSupreme && looksDeleted) {
                console.warn('[AuthContext] Compte en cours de suppression. Déconnexion immédiate.');
                setAccountNotice({ kind: 'TRASHED', message: "Ce compte est désactivé et placé dans la corbeille de suppression. Son accès est bloqué. Contactez le service client." });
                setAuthError("Ce compte est désactivé et placé dans la corbeille de suppression (30 jours). Son accès est bloqué. Contactez le support dans les 30 jours pour le restaurer.");
                firebaseSignOut(auth).catch(() => {});
                setFirebaseUser(null);
                setUser(GUEST_USER);
                setIsGuest(true);
                UserRepository.clear();
                localStorage.setItem(AUTH_MODE_KEY, 'guest');
                setLoading(false);
                return;
              }

              if (isSupreme) {
                PublicationService.registerCofounderEmail(fUser.email);
                const updatedProfile: SentinelleUser = {
                  ...mergedProfile,
                  role: 'FOUNDER',
                  displayRole: 'FOUNDER',
                  badgeTitle: '👑 Fondateur Suprême',
                  trustScore: 99,
                  isOfficialNeighborhoodSentinelle: true
                };
                (updatedProfile as any).isFounder = true;
                (updatedProfile as any).isCoFounder = false;
                UserRepository.save(updatedProfile);
                setUser(updatedProfile);
                try { window.dispatchEvent(new CustomEvent('afrisos_user_updated', { detail: updatedProfile })); } catch { /* sans gravité */ }

                // Synchroniser le portfolio public du Fondateur dans publicConfig/founderProfile (lisible par tous)
                if (isFirestore(db)) {
                  const founderPublicRef = doc(db, 'publicConfig', 'founderProfile');
                  setDoc(founderPublicRef, {
                    uid: fUser.uid,
                    displayName: updatedProfile.name || 'Fondateur AfriSOS',
                    pseudo: updatedProfile.pseudo || '',
                    publicPseudo: updatedProfile.publicPseudo || updatedProfile.pseudo || '',
                    bio: updatedProfile.bio || '',
                    city: updatedProfile.city || 'Abidjan',
                    district: updatedProfile.district || 'Cocody',
                    publicAvatar: (updatedProfile.avatar && !updatedProfile.avatar.includes('dicebear') ? updatedProfile.avatar : '') || updatedProfile.publicAvatar || '',
                    trustScore: 99,
                    createdAt: updatedProfile.createdAt || '',
                    updatedAt: new Date().toISOString()
                  }, { merge: true }).catch(() => {});
                }
              } else if (isCofounder) {
                PublicationService.registerCofounderEmail(fUser.email);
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
                PublicationService.removeCofounderEmail(fUser.email);
                const rawBadge = uData?.badgeTitle || uData?.status || mergedProfile.badgeTitle || 'Membre AfriSOS';
                const safeBadge = (rawBadge.includes('Fondateur') || rawBadge.includes('👑')) ? 'Membre AfriSOS' : rawBadge;
                const updatedProfile: SentinelleUser = {
                  ...mergedProfile,
                  role: ((uData?.role === 'FOUNDER' || uData?.role === 'COFOUNDER') ? 'USER' : (uData?.role || 'USER')) as any,
                  displayRole: undefined,
                  badgeTitle: safeBadge,
                  isOfficialNeighborhoodSentinelle: uData?.isOfficialNeighborhoodSentinelle === true,
                  sentinelStatus: (uData?.sentinelStatus || 'NONE') as any,
                  sentinelRankTitle: uData?.sentinelRankTitle || ''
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
          setCloudSettingsReady(false);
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
  }, []);

  // Synchronisation périodique (60s) des notifications citoyennes serveur tant que l'application est visible
  useEffect(() => {
    if (!firebaseUser) return;

    NotificationService.syncCitizenNotifications();

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        NotificationService.syncCitizenNotifications();
      }
    }, 60000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        NotificationService.syncCitizenNotifications();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [firebaseUser]);

  // Handle redirect result if any
  useEffect(() => {
    if (auth) {
      getRedirectResult(auth).then(async (res) => {
        if (res && res.user) {
          console.log('[Auth] Redirect result user found:', res.user.email);
          if ((res.providerId || '').includes('google') && (await rejectGoogleForPasswordAccount(res.user))) {
            return;
          }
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

  // Un compte créé avec e-mail + mot de passe ne doit pas pouvoir entrer avec le bouton Google :
  // on referme aussitôt la session Google et on renvoie vers l'e-mail et le mot de passe.
  const GOOGLE_BLOCKED_FOR_PASSWORD_MESSAGE = "Ce compte a été créé avec une adresse e-mail et un mot de passe. Connecte-toi avec ton e-mail et ton mot de passe, pas avec Google.";
  const rejectGoogleForPasswordAccount = async (u: FirebaseUser | null | undefined): Promise<boolean> => {
    try {
      const info = getAccountPasswordInfo(u);
      if (!info.hasPassword) return false;
      if (!info.createdWithPassword) {
        // Compte d'origine Google qui a ajouté un mot de passe : connexion permise, mais le mot de passe est demandé avant d'ouvrir l'app.
        return false;
      }
      try { if (auth) await firebaseSignOut(auth); } catch { /* sans gravité */ }
      setFirebaseUser(null);
      setAuthError(GOOGLE_BLOCKED_FOR_PASSWORD_MESSAGE);
      return true;
    } catch {
      return false;
    }
  };

  const signInWithGoogle = async () => {
    setAuthError(null);
    const configStatus = getFirebaseConfigStatus();
    console.log('[Firebase Auth] Configuration au moment de la connexion (Google) :', configStatus);

    if (!isFirebaseConfigured || !auth) {
      console.error('[Firebase Auth] Erreur critique : Configuration Firebase non disponible.', configStatus);
      setAuthError('Configuration de connexion non disponible.');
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

      if (res && res.user && (await rejectGoogleForPasswordAccount(res.user))) {
        return;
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
      if (err.code === 'auth/user-disabled' || (err.message || '').includes('user-disabled')) {
        setAuthError("Ce compte est suspendu ou en cours de suppression. Contactez le service client.");
        return;
      }
      setAuthError(`Impossible de se connecter avec Google : ${err.message} (${err.code || 'unknown'})`);
    }
  };

  const signInWithApple = async () => {
    setAuthError(null);
    if (systemConfig && systemConfig.appleLoginEnabled === false) {
      console.warn('[Auth] Apple login is currently disabled by the founder.');
      return;
    }
    if (!isFirebaseConfigured || !auth) {
      console.log('[Auth] Firebase config not set yet. Logging in with demo Apple user.');
      const mockMember: SentinelleUser = {
        id: `apple_${Date.now()}`,
        name: 'Membre Apple',
        avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150',
        city: '',
        district: '',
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

  const validateEmailFormat = (rawEmail: string): string => {
    const trimmed = (rawEmail || '').trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!trimmed || !emailRegex.test(trimmed)) {
      throw new Error("Format d'adresse e-mail invalide.");
    }
    return trimmed;
  };

  const validatePasswordFormat = (password: string): void => {
    if (!password || password.length < 8) {
      throw new Error("Le mot de passe doit comporter au moins 8 caractères.");
    }
  };

  const translateAuthError = (err: any): string => {
    const code = err?.code || '';
    const msg = (err?.message || '').toLowerCase();
    if (code === 'auth/invalid-email' || msg.includes('invalid-email')) {
      return "Format d'adresse e-mail invalide.";
    }
    if (code === 'auth/weak-password' || msg.includes('weak-password')) {
      return "Le mot de passe doit comporter au moins 8 caractères.";
    }
    if (code === 'auth/wrong-password') {
      return "Mot de passe incorrect. Vérifiez votre saisie ou utilisez « Mot de passe oublié ».";
    }
    if (code === 'auth/user-not-found') {
      return "Aucun compte trouvé avec cette adresse e-mail. Vous pouvez créer votre compte.";
    }
    if (code === 'auth/invalid-credential') {
      return "E-mail ou mot de passe incorrect. Si ton compte a été créé avec Google, utilise le bouton Google. Sinon, touche « Mot de passe oublié ».";
    }
    if (code === 'auth/email-already-in-use') {
      return "Cette adresse e-mail est déjà utilisée. Connectez-vous avec votre mot de passe ou utilisez « Mot de passe oublié ».";
    }
    if (code === 'auth/account-exists-with-different-credential') {
      return "Cette adresse e-mail est déjà associée à un compte Google. Veuillez vous connecter avec Google.";
    }
    if (code === 'auth/too-many-requests' || msg.includes('too-many-requests')) {
      return "Trop de tentatives infructueuses. Veuillez patienter quelques minutes avant de réessayer.";
    }
    if (code === 'auth/network-request-failed' || msg.includes('network')) {
      return "Connexion réseau indisponible. Vérifiez votre connexion internet.";
    }
    if (code === 'auth/operation-not-allowed') {
      return "La connexion par e-mail/mot de passe n'est pas encore activée sur le projet.";
    }
    return err?.message || "Une erreur est survenue lors de l'authentification.";
  };

  const signInWithEmail = async (rawEmail: string, rawPassword: string): Promise<FirebaseUser> => {
    setAuthError(null);
    if (systemConfig && systemConfig.emailLoginEnabled === false) {
      const isFounder = (rawEmail && isSupremeFounder({ email: rawEmail })) || isSupremeFounder(auth?.currentUser) || isSupremeFounder(user);
      if (!isFounder) {
        const err = "La connexion par e-mail/mot de passe est actuellement désactivée par le fondateur.";
        setAuthError(err);
        throw new Error(err);
      }
    }
    const email = validateEmailFormat(rawEmail);
    validatePasswordFormat(rawPassword);

    if (!isFirebaseConfigured || !auth) {
      throw new Error("Configuration de connexion non disponible.");
    }

    try {
      const cred = await signInWithEmailAndPassword(auth, email, rawPassword);
      setFirebaseUser(cred.user);
      const memberProfile = createOrLoadMemberProfile(cred.user);
      setUser(memberProfile);
      setIsGuest(false);
      setShowOnboarding(false);
      setShowAuthModal(false);
      localStorage.setItem(AUTH_MODE_KEY, 'email');
      return cred.user;
    } catch (err: any) {
      const translated = translateAuthError(err);
      setAuthError(translated);
      throw new Error(translated);
    }
  };

  const signUpWithEmail = async (rawEmail: string, rawPassword: string): Promise<FirebaseUser> => {
    setAuthError(null);
    if (systemConfig && systemConfig.emailLoginEnabled === false) {
      const isFounder = (rawEmail && isSupremeFounder({ email: rawEmail })) || isSupremeFounder(auth?.currentUser) || isSupremeFounder(user);
      if (!isFounder) {
        const err = "La connexion par e-mail/mot de passe est actuellement désactivée par le fondateur.";
        setAuthError(err);
        throw new Error(err);
      }
    }
    if (systemConfig && systemConfig.signupEnabled === false) {
      const err = "Les nouvelles inscriptions sont temporairement suspendues par le fondateur.";
      setAuthError(err);
      throw new Error(err);
    }
    const email = validateEmailFormat(rawEmail);
    validatePasswordFormat(rawPassword);

    if (!isFirebaseConfigured || !auth) {
      throw new Error("Configuration de connexion non disponible.");
    }

    try {
      const cred = await createUserWithEmailAndPassword(auth, email, rawPassword);
      
      // Envoi automatique de l'e-mail de confirmation en français (via serveur Resend puis repli Firebase)
      try {
        const verificationResult = await requestVerificationEmailViaServerOrFallback(cred.user);
        if (verificationResult.rateLimited) {
          setAuthError("Patiente quelques minutes avant de demander un nouvel e-mail.");
        }
      } catch (verificationErr) {
        console.warn('[Auth] Envoi e-mail de confirmation non bloquant:', verificationErr);
      }

      setFirebaseUser(cred.user);
      const memberProfile = createOrLoadMemberProfile(cred.user);
      setUser(memberProfile);
      setIsGuest(false);
      setShowOnboarding(false);
      setShowAuthModal(false);
      localStorage.setItem(AUTH_MODE_KEY, 'email');
      return cred.user;
    } catch (err: any) {
      const translated = translateAuthError(err);
      setAuthError(translated);
      throw new Error(translated);
    }
  };

  const signInOrSignUpWithEmail = async (rawEmail: string, rawPassword: string): Promise<{ isNewUser: boolean; user: FirebaseUser }> => {
    setAuthError(null);
    const email = validateEmailFormat(rawEmail);
    validatePasswordFormat(rawPassword);

    if (!isFirebaseConfigured || !auth) {
      throw new Error("Configuration de connexion non disponible.");
    }

    // Essayer de vérifier les méthodes d'abord si supporté
    try {
      const methods = await fetchSignInMethodsForEmail(auth, email);
      if (methods && methods.length > 0) {
        if (methods.includes('google.com') && !methods.includes('password')) {
          const err = "Cette adresse e-mail est déjà associée à un compte Google. Veuillez vous connecter avec Google.";
          setAuthError(err);
          throw new Error(err);
        }
        const user = await signInWithEmail(email, rawPassword);
        return { isNewUser: false, user };
      } else if (methods && methods.length === 0) {
        const user = await signUpWithEmail(email, rawPassword);
        return { isNewUser: true, user };
      }
    } catch (fetchErr: any) {
      // Si fetchSignInMethodsForEmail est désactivé par la protection d'énumération Firebase
      // ou échoue, on tente la connexion directe
    }

    try {
      const user = await signInWithEmail(email, rawPassword);
      return { isNewUser: false, user };
    } catch (signInErr: any) {
      const msg = signInErr?.message || '';
      // Si l'utilisateur n'existe pas de façon avérée, on tente l'inscription
      if (msg.includes("Aucun compte trouvé")) {
        const user = await signUpWithEmail(email, rawPassword);
        return { isNewUser: true, user };
      }
      throw signInErr;
    }
  };

  const sendPasswordReset = async (rawEmail: string): Promise<{ success: boolean; message: string }> => {
    const email = validateEmailFormat(rawEmail);
    if (!isFirebaseConfigured || !auth) {
      throw new Error("Configuration de connexion non disponible.");
    }

    // Chemin 1 : e-mail envoyé par AfriSOS (expéditeur « AfriSOS »). Secours : e-mail Firebase.
    const neutralMessage = "Si ce compte existe, un e-mail vient d'être envoyé avec les instructions pour réinitialiser le mot de passe.";
    try {
      const resp = await fetch('/api/auth/password-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      if (resp.ok) {
        return { success: true, message: neutralMessage };
      }
      if (resp.status === 429) {
        return { success: true, message: "Une demande vient d'être faite. Patiente quelques minutes avant de recommencer, et regarde aussi dans tes spams." };
      }
    } catch {
      // serveur inaccessible : on utilise l'e-mail Firebase ci-dessous
    }

    try {
      auth.languageCode = 'fr';
      await sendPasswordResetEmail(auth, email, {
        url: 'https://afrisos.online',
        handleCodeInApp: false
      });
    } catch (err: any) {
      // Réponse strictement neutre pour éviter toute énumération d'adresses e-mail
      console.warn('[Auth] Demande de réinitialisation de mot de passe traitée en mode confidentiel');
    }

    return {
      success: true,
      message: "Si ce compte existe, un e-mail vient d'être envoyé avec les instructions pour réinitialiser le mot de passe."
    };
  };

  const requestVerificationEmailViaServerOrFallback = async (
    targetUser: FirebaseUser
  ): Promise<{ rateLimited: boolean }> => {
    let shouldFallbackToFirebase = false;
    try {
      const idToken = typeof targetUser.getIdToken === 'function' ? await targetUser.getIdToken() : '';
      const response = await fetch('/api/auth/send-verification-email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {})
        }
      });

      if (response.status === 429) {
        return { rateLimited: true };
      }

      if (!response.ok) {
        shouldFallbackToFirebase = true;
      } else {
        const payload = await response.json().catch(() => null);
        if (payload && payload.success === false) {
          shouldFallbackToFirebase = true;
        }
      }
    } catch {
      shouldFallbackToFirebase = true;
    }

    if (shouldFallbackToFirebase && auth) {
      auth.languageCode = 'fr';
      await sendEmailVerification(targetUser, {
        url: 'https://afrisos.online',
        handleCodeInApp: false
      });
    }

    return { rateLimited: false };
  };

  const resendVerificationEmail = async (): Promise<{ success: boolean; message: string }> => {
    if (!auth?.currentUser) {
      throw new Error("Aucun utilisateur connecté.");
    }
    if (auth.currentUser.emailVerified) {
      return { success: true, message: "Votre adresse e-mail est déjà vérifiée." };
    }
    const RATE_LIMIT_MSG = "Patiente quelques minutes avant de demander un nouvel e-mail.";
    try {
      const verificationResult = await requestVerificationEmailViaServerOrFallback(auth.currentUser);
      if (verificationResult.rateLimited) {
        setAuthError(RATE_LIMIT_MSG);
        throw new Error(RATE_LIMIT_MSG);
      }
      return {
        success: true,
        message: "Un e-mail de confirmation vient de vous être envoyé. Vérifiez votre boîte de réception et vos spams."
      };
    } catch (err: any) {
      if (err?.message === RATE_LIMIT_MSG) {
        throw err;
      }
      const translated = translateAuthError(err);
      throw new Error(translated);
    }
  };

  const cloneFirebaseUserReference = (u: FirebaseUser): FirebaseUser => {
    const proto = Object.getPrototypeOf(u);
    const cloned = Object.assign(proto ? Object.create(proto) : {}, u, {
      uid: u.uid,
      email: u.email,
      emailVerified: Boolean(u.emailVerified),
      displayName: u.displayName,
      photoURL: u.photoURL,
      phoneNumber: u.phoneNumber,
      isAnonymous: u.isAnonymous,
      providerData: u.providerData,
    });
    return cloned as FirebaseUser;
  };

  const refreshEmailVerification = async (): Promise<boolean> => {
    if (!auth?.currentUser) return false;
    try {
      if (typeof auth.currentUser.getIdToken === 'function') {
        await auth.currentUser.getIdToken(true);
      }
      if (typeof auth.currentUser.reload === 'function') {
        await auth.currentUser.reload();
      }
      const updatedUser = auth.currentUser;
      setFirebaseUser(cloneFirebaseUserReference(updatedUser));
      return Boolean(updatedUser.emailVerified);
    } catch (err) {
      console.warn('[Auth] Impossible de rafraîchir le statut de vérification e-mail:', err);
      return Boolean(auth.currentUser?.emailVerified);
    }
  };

  useEffect(() => {
    const onEmailVerified = () => {
      if (auth?.currentUser) {
        setFirebaseUser(cloneFirebaseUserReference(auth.currentUser));
      }
    };
    window.addEventListener('afrisos:email-verified', onEmailVerified);
    return () => window.removeEventListener('afrisos:email-verified', onEmailVerified);
  }, []);

  // Authentification Téléphone (SMS OTP) — Désactivée par défaut
  const normalizeIvorianPhoneNumber = (rawPhone: string): string => {
    const clean = (rawPhone || '').replace(/[\s\-\.\(\)]/g, '');
    let normalized = clean;
    if (normalized.startsWith('00225')) {
      normalized = '+' + normalized.slice(2);
    } else if (normalized.startsWith('225')) {
      normalized = '+' + normalized;
    } else if (/^\d{10}$/.test(normalized)) {
      normalized = '+225' + normalized;
    }

    if (!normalized.startsWith('+225') || normalized.length !== 14) {
      throw new Error("Seuls les numéros ivoiriens (+225) sont autorisés (ex: +225 07 12 34 56 78).");
    }
    return normalized;
  };

  const sendPhoneOtp = async (phoneNumber: string, recaptchaContainerId: string): Promise<ConfirmationResult> => {
    if (systemConfig && systemConfig.phoneLoginEnabled !== true) {
      throw new Error("La connexion par téléphone est actuellement désactivée par le fondateur.");
    }
    if (!isFirebaseConfigured || !auth) {
      throw new Error("Configuration de connexion non disponible.");
    }

    const normalized = normalizeIvorianPhoneNumber(phoneNumber);

    // Rate-limiting anti-spam côté client : 1 envoi / minute / numéro
    const lastSentKey = `phone_otp_last_sent_${normalized}`;
    const lastSent = localStorage.getItem(lastSentKey);
    if (lastSent && Date.now() - Number(lastSent) < 60000) {
      const waitSeconds = Math.ceil((60000 - (Date.now() - Number(lastSent))) / 1000);
      throw new Error(`Veuillez patienter ${waitSeconds}s avant de redemander un code SMS.`);
    }

    // Rate-limiting anti-spam appareil : 5 envois / jour
    const dailyKey = `phone_otp_daily_${new Date().toISOString().slice(0, 10)}`;
    const dailyCount = Number(localStorage.getItem(dailyKey) || '0');
    if (dailyCount >= 5) {
      throw new Error("Limite journalière d'envois de SMS atteinte pour cet appareil (5/jour max).");
    }

    // Chemin 1 : code envoyé par notre serveur via Orange (commandé par l'interrupteur « Connexion Téléphone »).
    // Si le serveur SMS n'est pas disponible, on retombe sur l'ancien chemin Firebase ci-dessous.
    let serverRefusal: string | null = null;
    try {
      const resp = await fetch('/api/auth/phone/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: normalized, deviceId: getOrCreateDeviceId() })
      });
      const data: any = await resp.json().catch(() => ({}));
      if (resp.ok && data?.success) {
        localStorage.setItem(lastSentKey, String(Date.now()));
        localStorage.setItem(dailyKey, String(dailyCount + 1));
        const orangeConfirmation = {
          verificationId: 'server-otp',
          confirm: async (code: string) => {
            const r = await fetch('/api/auth/phone/verify', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ phone: normalized, code })
            });
            const d: any = await r.json().catch(() => ({}));
            if (!r.ok || !d?.success || !d?.customToken) {
              throw new Error(d?.message || 'Code incorrect. Vérifiez et réessayez.');
            }
            return await signInWithCustomToken(auth!, d.customToken);
          }
        } as unknown as ConfirmationResult;
        return orangeConfirmation;
      }
      // Limites ou refus explicites : on les affiche tels quels (pas de bascule).
      if (resp.status === 429 || resp.status === 400) {
        serverRefusal = data?.message || 'Demande refusée. Réessayez plus tard.';
      }
      // SMS_UNAVAILABLE, 403, 5xx… : on bascule sur Firebase.
    } catch {
      // serveur inaccessible : on continue vers Firebase
    }
    if (serverRefusal) {
      setAuthError(serverRefusal);
      throw new Error(serverRefusal);
    }

    try {
      auth.languageCode = 'fr';
      const appVerifier = new RecaptchaVerifier(auth, recaptchaContainerId, {
        size: 'invisible'
      });
      const confirmationResult = await signInWithPhoneNumber(auth, normalized, appVerifier);
      
      localStorage.setItem(lastSentKey, String(Date.now()));
      localStorage.setItem(dailyKey, String(dailyCount + 1));

      return confirmationResult;
    } catch (err: any) {
      const translated = translateAuthError(err);
      setAuthError(translated);
      throw new Error(translated);
    }
  };

  const confirmPhoneOtp = async (confirmationResult: ConfirmationResult, verificationCode: string): Promise<FirebaseUser> => {
    try {
      const cred = await confirmationResult.confirm(verificationCode);
      setFirebaseUser(cred.user);
      const memberProfile = createOrLoadMemberProfile(cred.user);
      setUser(memberProfile);
      setIsGuest(false);
      setShowOnboarding(false);
      setShowAuthModal(false);
      localStorage.setItem(AUTH_MODE_KEY, 'phone');
      return cred.user;
    } catch (err: any) {
      const translated = translateAuthError(err);
      setAuthError(translated);
      throw new Error(translated);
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
    const signingOutUid = auth?.currentUser?.uid || firebaseUser?.uid || (user?.id !== GUEST_USER_ID ? user?.id : undefined);
    if (signingOutUid) {
      await flushCloudSettingsSync(signingOutUid).catch(() => {});
    }
    setCloudSettingsReady(false);
    if (isFirebaseConfigured && auth) {
      try {
        await firebaseSignOut(auth);
      } catch (err) {
        console.warn('[Auth] Error signing out from Firebase:', err);
      }
    }
    PublicationService.clearCofounderEmails();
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

      const requestedAnonAvatar = typeof (cleanedData as any).publicAvatar === 'string' ? ((cleanedData as any).publicAvatar as string).trim() : '';
      const baseUser = user || UserRepository.get() || GUEST_USER;
      const isSupremeUser = isSupremeFounder(firebaseUser || baseUser);
      const safePrev: SentinelleUser = {
        ...baseUser,
        badges: Array.isArray(baseUser?.badges) ? baseUser.badges : [],
        emergencyContacts: Array.isArray(baseUser?.emergencyContacts) ? baseUser.emergencyContacts : [],
        points: typeof baseUser?.points === 'number' ? baseUser.points : 0,
        trustScore: isSupremeUser ? 99 : (typeof baseUser?.trustScore === 'number' ? baseUser.trustScore : 50),
        totalReports: typeof baseUser?.totalReports === 'number' ? baseUser.totalReports : 0,
        totalConfirmations: typeof baseUser?.totalConfirmations === 'number' ? baseUser.totalConfirmations : 0,
        usefulIncidentsCount: typeof baseUser?.usefulIncidentsCount === 'number' ? baseUser.usefulIncidentsCount : 0
      };

      const updatedProfile: SentinelleUser = {
        ...safePrev,
        ...cleanedData,
        trustScore: isSupremeUser ? 99 : (cleanedData.trustScore ?? safePrev.trustScore),
        badges: safePrev.badges,
        emergencyContacts: safePrev.emergencyContacts
      };

      const rawNewAvatar = ((cleanedData as any).avatarPrivate ?? cleanedData.avatar ?? '').trim();
      const hasAvatarInput = 'avatar' in cleanedData || 'avatarPrivate' in cleanedData;
      const prevPrivateAvatar = (safePrev.avatarPrivate || safePrev.avatar || '').trim();
      const didPrivateAvatarChange =
        hasAvatarInput &&
        Boolean(rawNewAvatar) &&
        (rawNewAvatar !== prevPrivateAvatar || rawNewAvatar !== (safePrev.avatarPrivate || '').trim());

      if (hasAvatarInput && rawNewAvatar) {
        if (rawNewAvatar.startsWith('data:')) {
          if (!rawNewAvatar.startsWith('data:image/')) {
            throw new Error('Format de photo de profil invalide (image requise).');
          }
          const byteLen = typeof Blob !== 'undefined' ? new Blob([rawNewAvatar]).size : rawNewAvatar.length;
          if (byteLen > MAX_PRIVATE_AVATAR_BYTES) {
            throw new Error('La photo de profil dépasse la taille maximale autorisée (150 Ko).');
          }
        }
        updatedProfile.avatar = rawNewAvatar;
        updatedProfile.avatarPrivate = rawNewAvatar;
        if (firebaseUser?.uid) saveAvatarBackup(firebaseUser.uid, rawNewAvatar);
      }

      const candidateAvatar = rawNewAvatar;
      const isOfficialUser = isFounderOrCofounder(updatedProfile) || isSupremeUser;
      const previousPublicAvatar = getSafePublicAvatar(safePrev, safePrev.publicAvatar);
      const newAnonAvatar =
        isOfficialUser && requestedAnonAvatar && !requestedAnonAvatar.startsWith('data:') && isSimplePublicAvatarUrl(requestedAnonAvatar)
          ? requestedAnonAvatar
          : '';
      if (newAnonAvatar) (updatedProfile as any).anonymousAvatar = newAnonAvatar;

      if (isOfficialUser) {
        if (candidateAvatar && !candidateAvatar.startsWith('data:')) {
          cleanedData.publicAvatar = candidateAvatar;
          updatedProfile.publicAvatar = candidateAvatar;
        }
      } else {
        // Citoyen : le nom anonyme public est non modifiable
        const stablePublicPseudo =
          (safePrev.publicPseudo && isCitizenPublicPseudo(safePrev.publicPseudo.trim()))
            ? safePrev.publicPseudo.trim()
            : generateStablePublicPseudo(updatedProfile.id, updatedProfile.role, updatedProfile.name, updatedProfile.email);
        updatedProfile.publicPseudo = stablePublicPseudo;

        if ('publicAvatar' in cleanedData) {
          const requestedPublic = (cleanedData.publicAvatar || '').trim();
          updatedProfile.publicAvatar =
            !requestedPublic.startsWith('data:') && isSimplePublicAvatarUrl(requestedPublic)
              ? requestedPublic
              : DEFAULT_NEUTRAL_PUBLIC_AVATAR;
        } else {
          updatedProfile.publicAvatar = isSimplePublicAvatarUrl(safePrev.publicAvatar)
            ? safePrev.publicAvatar!.trim()
            : DEFAULT_NEUTRAL_PUBLIC_AVATAR;
        }
      }

      const safePublicAvatar = getSafePublicAvatar(updatedProfile, updatedProfile.publicAvatar);
      const didPublicAvatarChange =
        'publicAvatar' in cleanedData &&
        Boolean(safePublicAvatar) &&
        !safePublicAvatar.startsWith('data:') &&
        (isOfficialUser || safePublicAvatar !== updatedProfile.avatarPrivate) &&
        safePublicAvatar !== previousPublicAvatar;

      // Sync to Firestore users/{uid} safely if authenticated BEFORE committing local state
      if (firebaseUser && isFirestore(db)) {
        const userRef = doc(db, 'users', firebaseUser.uid);
        const candidateName = updatedProfile.name || (updatedProfile as any).displayName;
        const profileToSync: Record<string, any> = {
          displayName: (candidateName && candidateName.trim() !== '') ? candidateName.trim() : 'Citoyen AfriSOS',
          pseudo: updatedProfile.pseudo || '',
          // SOUVERAINETÉ : Le client ne peut plus écrire publicPseudo (protégé par firestore.rules et géré par /api/identity/ensure-public-pseudo)
          bio: updatedProfile.bio !== undefined ? updatedProfile.bio : '',
          city: updatedProfile.city || '',
          district: updatedProfile.district || '',
          locationExplicitlySet: Boolean((updatedProfile as any).locationExplicitlySet),
          ...(isSupremeUser ? { trustScore: 99 } : {}),
          updatedAt: new Date().toISOString()
        };

        if (didPrivateAvatarChange && candidateAvatar) {
          profileToSync.avatarPrivate = candidateAvatar;
        }

        if (didPublicAvatarChange) {
          profileToSync.publicAvatar = safePublicAvatar;
        }
        if (newAnonAvatar) {
          profileToSync.anonymousAvatar = newAnonAvatar;
        }

        const forbiddenMarker = ['afrisos', 'premium'].join('-');
        if (isOfficialUser && candidateAvatar && !candidateAvatar.includes(forbiddenMarker) && !candidateAvatar.startsWith('data:')) {
          profileToSync.photoURL = candidateAvatar;
        }

        await setDoc(userRef, profileToSync, { merge: true });

        if (isSupremeUser) {
          const founderPublicRef = doc(db, 'publicConfig', 'founderProfile');
          try {
            // La photo choisie par le Fondateur (même venue de la galerie) est la photo publique de ses publications
            const safeFounderPublicAvatar =
              (updatedProfile.avatar && !updatedProfile.avatar.includes('dicebear') ? updatedProfile.avatar : '') ||
              (safePublicAvatar && !safePublicAvatar.startsWith('data:') ? safePublicAvatar : '') ||
              DEFAULT_NEUTRAL_PUBLIC_AVATAR;
            await setDoc(founderPublicRef, {
              uid: firebaseUser.uid,
              displayName: profileToSync.displayName || 'Citoyen AfriSOS',
              pseudo: profileToSync.pseudo || '',
              publicPseudo: updatedProfile.publicPseudo || FOUNDER_FIXED_CITIZEN_PSEUDO,
              bio: profileToSync.bio || '',
              city: profileToSync.city || '',
              district: profileToSync.district || '',
              publicAvatar: safeFounderPublicAvatar,
              trustScore: 99,
              createdAt: updatedProfile.createdAt || new Date().toISOString(),
              updatedAt: profileToSync.updatedAt || new Date().toISOString()
            }, { merge: true });
          } catch (founderSyncErr: any) {
            console.error('[AuthContext] Échec enregistrement publicConfig/founderProfile:', founderSyncErr);
            const code = founderSyncErr?.code || '';
            const isPermDenied = code.includes('permission-denied') || String(founderSyncErr?.message || '').toLowerCase().includes('permission');
            throw new Error(
              isPermDenied
                ? "Échec de l'enregistrement de la bio publique du Fondateur (publicConfig/founderProfile) : permission refusée."
                : `Échec de l'enregistrement du profil public Fondateur (publicConfig/founderProfile) : ${founderSyncErr?.message || 'erreur inconnue'}`
            );
          }
        }

        if (candidateAvatar && isOfficialUser && !candidateAvatar.startsWith('data:')) {
          PublicationRepository.syncAuthorAvatarAcrossPublications(firebaseUser.uid, candidateAvatar).catch(() => {});
        }
      }

      try {
        UserRepository.save(updatedProfile);
      } catch (saveErr) {
        console.warn('[AuthContext] UserRepository.save warning:', saveErr);
      }

      setUser(updatedProfile);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('afrisos_user_updated', { detail: updatedProfile }));
      }
    } catch (err) {
      console.error('[AuthContext] Error updating user profile:', err);
      throw err;
    }
  };

  const refreshUserProfile = async () => {
    if (!firebaseUser || !isFirestore(db)) return;
    try {
      const userRef = doc(db, 'users', firebaseUser.uid);
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        const uData = snap.data();
        setUser((prev) => {
          const updated: SentinelleUser = {
            ...prev,
            privacyVersion: typeof uData.privacyVersion === 'number' ? uData.privacyVersion : prev.privacyVersion,
            termsVersion: typeof uData.termsVersion === 'number' ? uData.termsVersion : prev.termsVersion,
            acceptedAt: uData.acceptedAt || prev.acceptedAt
          };
          UserRepository.save(updated);
          return updated;
        });
      }
    } catch (e) {
      console.warn('[AuthContext] refreshUserProfile error:', e);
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
        systemConfigLoaded,
        raphaelConfig,
        signInWithGoogle,
        signInWithApple,
        signInWithEmail,
        signUpWithEmail,
        signInOrSignUpWithEmail,
        sendPasswordReset,
        resendVerificationEmail,
        refreshEmailVerification,
        sendPhoneOtp,
        confirmPhoneOtp,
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
        accountNotice,
        dismissAccountNotice,
        updateUserProfile,
        updateSystemConfig,
        updateRaphaelConfig,
        refreshUserProfile
      }}
    >
      {children}
      {pendingPasswordChallenge && firebaseUser && (
        <PasswordChallengeModal
          email={firebaseUser.email || ''}
          onSuccess={() => {
            setPendingPasswordChallenge(false);
            // Les écrans qui ont reçu « Authentification requise » avant cette étape se rechargent
            try { window.dispatchEvent(new Event('afrisos:password-step-ok')); } catch { /* ignore */ }
          }}
          onCancel={() => {
            setPendingPasswordChallenge(false);
            executeSignOut().catch(() => {});
          }}
        />
      )}
    </AuthContext.Provider>
  );
};

/** Comme useAuth, mais sans erreur hors fournisseur (composants d'affichage réutilisables). */
export const useOptionalAuth = () => useContext(AuthContext);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

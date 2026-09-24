import React, { createContext, useContext, useState, useEffect } from 'react';
import { 
  signInWithPopup, 
  signOut as firebaseSignOut, 
  onAuthStateChanged, 
  User as FirebaseUser 
} from 'firebase/auth';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { auth, db, googleProvider, appleProvider, isFirebaseConfigured, isFirestore } from '../config/firebase';
import { SentinelleUser } from '../types';
import { UserRepository } from '../repositories/UserRepository';

const AUTH_MODE_KEY = 'afrisos_auth_mode_v1';
const GUEST_USER_ID = 'guest_user_id';

export const AFRICAN_DEFAULT_AVATAR = 'https://images.unsplash.com/photo-1522529599102-193c0d76b5b6?w=200';

export const GUEST_USER: SentinelleUser = {
  id: GUEST_USER_ID,
  name: 'Invité AfriSOS',
  avatar: AFRICAN_DEFAULT_AVATAR,
  city: 'Abidjan',
  district: 'Plateau',
  level: 'Nouveau',
  badgeTitle: 'Invité',
  points: 0,
  trustScore: 50,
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
  signInWithGoogle: () => Promise<void>;
  signInWithApple: () => Promise<void>;
  continueAsGuest: () => void;
  signOutUser: () => Promise<void>;
  showAuthModal: boolean;
  authModalReason: string | null;
  triggerAuthRequiredModal: (reason?: string) => void;
  closeAuthRequiredModal: () => void;
  showOnboarding: boolean;
  closeOnboarding: () => void;
  authError: string | null;
  updateUserProfile: (updatedData: Partial<SentinelleUser>) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [user, setUser] = useState<SentinelleUser>(GUEST_USER);
  const [isGuest, setIsGuest] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(false);
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [authModalReason, setAuthModalReason] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  // Helper to construct/load user profile from Firebase User & sync to Firestore
  const createOrLoadMemberProfile = (fUser: FirebaseUser): SentinelleUser => {
    const existing = UserRepository.get();
    let memberProfile: SentinelleUser;

    if (existing && existing.id === fUser.uid) {
      const googlePhoto = fUser.photoURL;
      const shouldUseGooglePhoto = googlePhoto && (!existing.avatar || existing.avatar.includes('unsplash.com'));
      memberProfile = {
        ...existing,
        email: fUser.email || existing.email,
        name: (existing.name && existing.name !== 'Citoyen AfriSOS' && existing.name !== 'Membre AfriSOS') ? existing.name : (fUser.displayName || existing.name || 'Membre AfriSOS'),
        avatar: shouldUseGooglePhoto ? googlePhoto : (existing.avatar || googlePhoto || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150')
      };
      UserRepository.save(memberProfile);
    } else {
      const generatedPseudo = (fUser.displayName || fUser.email?.split('@')[0] || 'citoyen')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '_')
        .slice(0, 20);

      memberProfile = {
        id: fUser.uid,
        name: fUser.displayName || fUser.email?.split('@')[0] || 'Membre AfriSOS',
        pseudo: generatedPseudo,
        bio: 'Membre de la communauté de vigilance AfriSOS.',
        email: fUser.email || undefined,
        avatar: fUser.photoURL || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
        city: 'Abidjan',
        district: 'Cocody',
        level: 'Nouveau',
        badgeTitle: 'Membre AfriSOS',
        points: 0,
        trustScore: 50,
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
      };
      UserRepository.save(memberProfile);
    }

    // Sync profile document to Firestore users/{uid} safely in background
    if (isFirestore(db)) {
      const userRef = doc(db, 'users', fUser.uid);
      setDoc(userRef, {
        displayName: memberProfile.name,
        pseudo: memberProfile.pseudo || '',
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

  useEffect(() => {
    const savedAuthMode = localStorage.getItem(AUTH_MODE_KEY);

    if (isFirebaseConfigured && auth) {
      const unsubscribe = onAuthStateChanged(auth, (fUser) => {
        if (fUser) {
          setFirebaseUser(fUser);
          const memberUser = createOrLoadMemberProfile(fUser);
          setUser(memberUser);
          setIsGuest(false);
          setShowOnboarding(false);
          localStorage.setItem(AUTH_MODE_KEY, 'google');
        } else {
          setFirebaseUser(null);
          // Check if a saved member user profile exists in UserRepository localStorage
          const storedUser = UserRepository.get();
          if (storedUser && storedUser.id && storedUser.id !== GUEST_USER_ID && savedAuthMode !== 'guest') {
            setUser(storedUser);
            setIsGuest(false);
            setShowOnboarding(false);
          } else if (savedAuthMode === 'guest') {
            setIsGuest(true);
            setUser(GUEST_USER);
            setShowOnboarding(false);
          } else {
            // First time opening app or no choice saved yet
            setIsGuest(true);
            setUser(GUEST_USER);
            setShowOnboarding(true);
          }
        }
        setLoading(false);
      }, (error) => {
        console.warn('[Auth] Auth state observer error:', error);
        const storedUser = UserRepository.get();
        if (storedUser && storedUser.id && storedUser.id !== GUEST_USER_ID && savedAuthMode !== 'guest') {
          setUser(storedUser);
          setIsGuest(false);
          setShowOnboarding(false);
        } else {
          setIsGuest(true);
          setUser(GUEST_USER);
        }
        setLoading(false);
      });

      return () => unsubscribe();
    } else {
      // Firebase not configured or missing keys -> default guest or restore stored user cleanly
      const storedUser = UserRepository.get();
      if (storedUser && storedUser.id && storedUser.id !== GUEST_USER_ID && savedAuthMode !== 'guest') {
        setUser(storedUser);
        setIsGuest(false);
        setShowOnboarding(false);
      } else if (savedAuthMode === 'google' || savedAuthMode === 'member') {
        // Fallback demo Google/Member user if explicitly previously logged in
        const mockMember: SentinelleUser = storedUser && storedUser.id !== GUEST_USER_ID ? storedUser : {
          id: 'demo_member_id',
          name: 'Membre AfriSOS',
          avatar: AFRICAN_DEFAULT_AVATAR,
          city: 'Abidjan',
          district: 'Cocody',
          level: 'Nouveau',
          badgeTitle: 'Membre AfriSOS',
          points: 0,
          trustScore: 50,
          totalReports: 0,
          totalConfirmations: 0,
          usefulIncidentsCount: 0,
          isOfficialNeighborhoodSentinelle: false,
          badges: []
        };
        setUser(mockMember);
        setIsGuest(false);
        setShowOnboarding(false);
      } else if (savedAuthMode === 'guest') {
        setIsGuest(true);
        setUser(GUEST_USER);
        setShowOnboarding(false);
      } else {
        setIsGuest(true);
        setUser(GUEST_USER);
        setShowOnboarding(true);
      }
      setLoading(false);
    }
  }, []);

  const signInWithGoogle = async () => {
    setAuthError(null);
    if (!isFirebaseConfigured || !auth) {
      // In preview or when Firebase config isn't populated yet, provide a clean demo session
      console.log('[Auth] Firebase config not set yet. Logging in with demo Google user.');
      const mockMember: SentinelleUser = {
        id: `google_${Date.now()}`,
        name: 'Membre AfriSOS',
        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
        city: 'Abidjan',
        district: 'Cocody',
        level: 'Nouveau',
        badgeTitle: 'Membre AfriSOS',
        points: 0,
        trustScore: 50,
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
      };
      UserRepository.save(mockMember);
      setUser(mockMember);
      setIsGuest(false);
      setShowOnboarding(false);
      setShowAuthModal(false);
      localStorage.setItem(AUTH_MODE_KEY, 'google');
      return;
    }

    try {
      if (auth) {
        let res;
        try {
          res = await signInWithPopup(auth, googleProvider);
        } catch (popupErr: any) {
          const msg = (popupErr?.message || '').toLowerCase();
          // If browser iframe or popup caused IndexedDB closing/hidden exception
          if (msg.includes('database') || msg.includes('closing') || msg.includes('hidden') || msg.includes('indexeddb')) {
            console.warn('[Auth] IndexedDB connection closed in popup/iframe. Retrying with session persistence...');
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
        return;
      }
    } catch (err: any) {
      console.error('[Auth] Google sign in error:', err);
      if (err.code === 'auth/popup-closed-by-user' || err.code === 'auth/cancelled-popup-request') {
        // User closed popup, don't show error banner
        return;
      }
      setAuthError(err.message || 'Impossible de se connecter avec Google pour le moment.');
      return;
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
        trustScore: 50,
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
          res = await signInWithPopup(auth, appleProvider);
        } catch (popupErr: any) {
          const msg = (popupErr?.message || '').toLowerCase();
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
      setAuthError(err.message || 'Impossible de se connecter avec Apple (vérifiez que le fournisseur Apple est activé dans Firebase Auth).');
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

  const signOutUser = async () => {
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
    localStorage.setItem(AUTH_MODE_KEY, 'guest');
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
        signInWithGoogle,
        signInWithApple: async () => {
          triggerAuthRequiredModal("Connexion avec Apple disponible prochainement. Veuillez utiliser Google.");
        },
        continueAsGuest,
        signOutUser,
        showAuthModal,
        authModalReason,
        triggerAuthRequiredModal,
        closeAuthRequiredModal,
        showOnboarding,
        closeOnboarding,
        authError,
        updateUserProfile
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

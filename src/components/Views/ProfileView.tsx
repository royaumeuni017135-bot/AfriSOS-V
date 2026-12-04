import { findForbiddenProfileWord } from '../../utils/profileTextPolicy';
import React, { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback } from 'react';
import { MissionsPanel } from '../shared/MissionsPanel';
import { InfoBubble } from '../ui/InfoBubble';
import { resetViewScrollPosition } from '../Navigation/ViewScrollContainer';
import { doc, getFirestore, onSnapshot, collection, updateDoc } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import { AccountPasswordSection } from '../shared/AccountPasswordSection';
import { getAccountPasswordInfo, linkGoogleToCurrentAccount, translatePasswordError } from '../../services/AccountPasswordService';
import { 
  Bookmark, 
  ShieldCheck, 
  Award, 
  Trophy, 
  Star, 
  CheckCircle2, 
  MapPin, 
  Users, 
  ChevronRight, 
  ShieldAlert, 
  Flame, 
  Sparkles,
  Info,
  Heart,
  Plus,
  Trash2,
  RotateCcw,
  AlertTriangle,
  LogOut,
  X,
  LogIn,
  Crown,
  Clock,
  Building2,
  Wallet as WalletIcon,
  Camera,
  Check,
  Bell,
  Globe,
  Mail,
  Phone,
  Shield as ShieldIcon,
  UserCheck,
  Edit3,
  Lock,
  Coins,
  ShoppingBag,
  Eye,
  AlertCircle,
  Upload,
  Image as ImageIcon
} from 'lucide-react';
import { SentinelleUser, Badge, BadgeCategory, BadgeTier, Incident, FavoritePlace, SentinelStatus, SentinelRole, SentinelRankTitle } from '../../types';
import { PageHeader } from '../Navigation/PageHeader';
import { SentinelService } from '../../services/SentinelService';
import { getStoredIncidents, formatTimeAgo, resetAllDemoData } from '../../utils/storage';
import { BadgeService, ALL_BADGES, computeBadgeProgress, BADGE_CATEGORY_LABELS } from '../../services/BadgeService';
import { APP_VERSION } from '../../config/appVersion';
import { useAppVersion } from '../../hooks/useAppVersion';
import { FavoriteRepository, isValidCoord } from '../../repositories/FavoriteRepository';
import { GeographicSearchService } from '../../services/GeographicSearchService';
import { AfriSOSLogo } from '../branding/AfriSOSLogo';
import { useAuth, resolvePrivateAvatarPriority } from '../../context/AuthContext';
import { PublicationService } from '../../services/PublicationService';
import { PublicationRepository } from '../../repositories/PublicationRepository';
import { LanguageConfigService, LanguageItem, CANONICAL_LANGUAGES } from '../../services/LanguageConfigService';
import { SubscriptionPlansModal } from '../SubscriptionPlansModal';
import { getStoredUserPlan } from '../../services/businessService';
import { BUSINESS_PLANS } from '../../config/businessPlans';
import { useModuleRegistry, useSubFeature } from '../../context/ModuleRegistryContext';
import { getUserStatusLabel } from '../../utils/userStatus';
import { CITY_PRESETS } from '../../data/locations';
import { useSentinelPass } from '../../hooks/useSentinelPass';
import { SENTINEL_PASS_CONFIG } from '../../config/sentinelPass';
import { useHeaderSync } from '../../hooks/useHeaderSync';

import { AvatarShopModal } from '../profile/AvatarShopModal';
import { GrandeBoutiqueModal } from '../profile/GrandeBoutiqueModal';
import { StyleShopModal } from '../profile/StyleShopModal';
import { WheelModal } from '../profile/WheelModal';
import { ReferralCard } from '../profile/ReferralCard';
import { getStyleItem } from '../../shared/styleShop';
import { AvatarShopItem, INITIAL_AVATAR_CATALOG } from '../../config/avatarShop';
import { UserAvatar } from '../shared/UserAvatar';
import {
  isReservedPseudo,
  isReservedTextTitle,
  generateStablePublicPseudo,
  getPublicAuthorName,
  getSafePublicAvatar,
  DEFAULT_NEUTRAL_PUBLIC_AVATAR,
  PUBLIC_ROBOT_AVATARS,
  isSimplePublicAvatarUrl,
  isCitizenPublicPseudo,
} from '../../utils/publicIdentity';
import { isSupremeFounder } from '../../config/founder';
import { CustomWatcherNumberModal } from '../CustomWatcherNumberModal';
import { SentinelSpaceCard } from '../sentinel/SentinelSpaceCard';
import { FlagWaveBanner } from '../profile/FlagWaveBanner';
import { PublicAvatarPicker } from '../sentinel/PublicAvatarPicker';
import { EmergencyContactsCard } from '../profile/EmergencyContactsCard';
import { AvatarDisplayChoice } from '../sentinel/AvatarDisplayChoice';
import { FounderModuleGear } from '../founder/FounderModuleGear';

const ABIDJAN_COMMUNES = CITY_PRESETS[0]?.districts || [
  'Cocody', 'Yopougon', 'Abobo', 'Marcory', 'Plateau', 'Treichville', 
  'Adjamé', 'Koumassi', 'Port-Bouët', 'Attécoubé', 'Bingerville', 'Anyama', 'Songon'
];

const getQuartiersForCommune = (communeName: string): string[] => {
  if (!communeName) return ['Riviera 1-2-3-4', 'Deux Plateaux', 'Angré', 'Palmeraie'];
  const found = CITY_PRESETS.find(p => p.name.toLowerCase() === communeName.trim().toLowerCase());
  if (found && Array.isArray(found.districts) && found.districts.length > 0) {
    return found.districts;
  }
  return ['Centre', 'Zone Résidentielle', 'Secteur 1', 'Secteur 2', 'Quartier Administratif'];
};

interface ProfileViewProps {
  user: SentinelleUser;
  onUserDataChanged?: () => void;
  onOpenFounderDashboard?: () => void;
  onOpenSentinelHub?: () => void;
  onOpenProDashboard?: () => void;
  onOpenWallet?: () => void;
  onOpenFamily?: () => void;
  onOpenMyPublications?: () => void;
  onOpenCommunityTrust?: () => void;
  onBack?: () => void;
  openEditMode?: boolean;
  onEditModeHandled?: () => void;
}

export interface PresetAvatarItem {
  id: string;
  url: string;
  name: string;
  category: '3d' | 'real';
  badge?: string;
}

export const AVATARS_3D: PresetAvatarItem[] = [
  {
    id: '3d-kofi',
    url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Kofi&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf',
    name: 'Kofi 3D',
    category: '3d',
    badge: '3D'
  },
  {
    id: '3d-amina',
    url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Amina&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf',
    name: 'Amina 3D',
    category: '3d',
    badge: '3D'
  },
  {
    id: '3d-bakary',
    url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Bakary&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf',
    name: 'Bakary 3D',
    category: '3d',
    badge: '3D'
  },
  {
    id: '3d-fatou',
    url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Fatou&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf',
    name: 'Fatou 3D',
    category: '3d',
    badge: '3D'
  },
  {
    id: '3d-yao',
    url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Yao&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf',
    name: 'Yao 3D',
    category: '3d',
    badge: '3D'
  },
  {
    id: '3d-aya',
    url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Aya&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf',
    name: 'Aya 3D',
    category: '3d',
    badge: '3D'
  },
  {
    id: '3d-sekou',
    url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Sekou&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf',
    name: 'Sékou 3D',
    category: '3d',
    badge: '3D'
  },
  {
    id: '3d-mariam',
    url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Mariam&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf',
    name: 'Mariam 3D',
    category: '3d',
    badge: '3D'
  },
  {
    id: '3d-alpha-bot',
    url: 'https://api.dicebear.com/7.x/bottts/svg?seed=AlphaSentinel&backgroundColor=111827,0f172a,1e1b4b',
    name: 'Sentinelle Alpha',
    category: '3d',
    badge: 'Cyber'
  },
  {
    id: '3d-raphael-bot',
    url: 'https://api.dicebear.com/7.x/bottts/svg?seed=RaphaelGuardian&backgroundColor=111827,0f172a,1e1b4b',
    name: 'Garde Raphaël',
    category: '3d',
    badge: 'Cyber'
  },
  {
    id: '3d-shield-bot',
    url: 'https://api.dicebear.com/7.x/bottts/svg?seed=ShieldProtector&backgroundColor=111827,0f172a,1e1b4b',
    name: 'Bouclier V1',
    category: '3d',
    badge: 'Cyber'
  },
  {
    id: '3d-lorelei-ibrahim',
    url: 'https://api.dicebear.com/7.x/lorelei/svg?seed=Ibrahim&backgroundColor=ffd5dc,ffdfbf,d1d4f9',
    name: 'Ibrahim 3D',
    category: '3d',
    badge: '3D'
  },
  {
    id: '3d-lorelei-salimata',
    url: 'https://api.dicebear.com/7.x/lorelei/svg?seed=Salimata&backgroundColor=ffd5dc,ffdfbf,d1d4f9',
    name: 'Salimata 3D',
    category: '3d',
    badge: '3D'
  },
  {
    id: '3d-persona-mamadou',
    url: 'https://api.dicebear.com/7.x/personas/svg?seed=Mamadou&backgroundColor=ffd5dc,ffdfbf,d1d4f9',
    name: 'Mamadou 3D',
    category: '3d',
    badge: '3D'
  }
];

export const AVATARS_REAL: PresetAvatarItem[] = [
  { id: 'real-1', url: 'https://images.unsplash.com/photo-1522529599102-193c0d76b5b6?w=200', name: 'Homme Africain', category: 'real' },
  { id: 'real-2', url: 'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=200', name: 'Femme Africaine', category: 'real' },
  { id: 'real-3', url: 'https://images.unsplash.com/photo-1506277886164-e25aa3f4ef7f?w=200', name: 'Sentinelle Terrain', category: 'real' },
  { id: 'real-4', url: 'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?w=200', name: 'Citoyenne Engagée', category: 'real' },
  { id: 'real-5', url: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=200', name: 'Cadre & Pro', category: 'real' },
  { id: 'real-6', url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200', name: 'Sentinelle Officielle', category: 'real' },
  { id: 'real-7', url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200', name: 'Opérateur Radar', category: 'real' },
  { id: 'real-8', url: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200', name: 'Experte Sécurité', category: 'real' }
];

const PRESET_AVATARS = [
  ...AVATARS_3D.map(a => a.url),
  ...AVATARS_REAL.map(a => a.url)
];

export const MAX_GALLERY_AVATAR_BYTES = 150 * 1024; // 150 Ko

export function compressImageElementToMaxBytes(
  img: HTMLImageElement,
  maxBytes: number = MAX_GALLERY_AVATAR_BYTES,
  fallbackDataUrl?: string
): string {
  const canvas = document.createElement('canvas');
  let maxSize = 300;
  const qualities = [0.82, 0.72, 0.62, 0.52, 0.42, 0.32, 0.22];

  for (let pass = 0; pass < 3; pass++) {
    let width = img.width || 300;
    let height = img.height || 300;

    if (width > height) {
      if (width > maxSize) {
        height = Math.max(1, Math.round((height * maxSize) / width));
        width = maxSize;
      }
    } else {
      if (height > maxSize) {
        width = Math.max(1, Math.round((width * maxSize) / height));
        height = maxSize;
      }
    }

    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      if (fallbackDataUrl && fallbackDataUrl.startsWith('data:image/') && fallbackDataUrl.length <= maxBytes) {
        return fallbackDataUrl;
      }
      break;
    }

    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    for (const q of qualities) {
      const dataUrl = canvas.toDataURL('image/jpeg', q);
      if (dataUrl && dataUrl.startsWith('data:image/jpeg') && dataUrl.length <= maxBytes) {
        return dataUrl;
      }
    }

    maxSize = Math.max(96, Math.round(maxSize * 0.72));
  }

  if (fallbackDataUrl && fallbackDataUrl.startsWith('data:image/') && fallbackDataUrl.length <= maxBytes) {
    return fallbackDataUrl;
  }

  throw new Error('La photo sélectionnée dépasse la taille maximale autorisée (150 Ko) après compression.');
}

export const ProfileView: React.FC<ProfileViewProps> = ({ 
  user, 
  onUserDataChanged, 
  onOpenFounderDashboard, 
  onOpenSentinelHub, 
  onOpenProDashboard, 
  onOpenWallet, 
  onOpenFamily,
  onOpenMyPublications,
  onOpenCommunityTrust,
  onBack,
  openEditMode,
  onEditModeHandled
}) => {
  const appVersionState = useAppVersion();
  const { user: authContextUser, isGuest, isAuthenticated, firebaseUser, signInWithGoogle, signInWithApple, signOutUser, executeSignOut, authError, setAuthError, triggerAuthRequiredModal, updateUserProfile, systemConfig } = useAuth();
  const isAppleDisabled = systemConfig && systemConfig.appleLoginEnabled === false;
  const isEmailDisabled = systemConfig && systemConfig.emailLoginEnabled === false;
  const registry = useModuleRegistry();
  const checkVisible = (id: string) =>
    typeof registry.isModuleVisible === 'function'
      ? registry.isModuleVisible(id)
      : registry.isModuleOperationalForCitizen(id);

  // Gouvernance souveraine via la fonction commune unique (isModuleVisible)
  const showAvatarShop = checkVisible('avatar_shop');
  const showWallet = checkVisible('wallet');
  const showFamily = checkVisible('family');
  const showSentinel = typeof registry.isModuleOperationalForCitizen === 'function'
    ? registry.isModuleOperationalForCitizen('sentinel')
    : checkVisible('sentinel');
  const showMonetization = checkVisible('monetization');
  const showProgression = checkVisible('profile_progression');
  const showMyPublications = checkVisible('profile_my_publications') && checkVisible('publications');
  // Le parrainage fonctionne seul (module referral_share) ou via la Communauté de confiance
  const showReferralShortcut = !isGuest && Boolean(firebaseUser) && (checkVisible('referral_share') || (checkVisible('community_trust') && checkVisible('referral')));
  const showStyleShopShortcut = checkVisible('style_shop');
  const showMainShop = !isGuest && checkVisible('main_shop');
  const showWheelShortcut = checkVisible('wheel_fortune');
  const equippedNameColor = getStyleItem((user as any)?.styleNameColor)?.value;
  const equippedBanner = getStyleItem((user as any)?.styleBanner)?.value;
  const equippedTitle = getStyleItem((user as any)?.styleTitle)?.value;
  const equippedAmbiance = getStyleItem((user as any)?.styleAmbiance);
  const showFavorites = checkVisible('profile_favorites');
  const showAccountSettings = checkVisible('profile_account_settings');
  const showCustomWatcherNumbers = checkVisible('custom_watcher_numbers');

  const [isWatcherNumberModalOpen, setIsWatcherNumberModalOpen] = useState(false);

  const isAvatarShopDeactivatedOrHidden = !showAvatarShop;
  const isAvatarShopActiveAndVisible = showAvatarShop;

  const sentinelPass = useSentinelPass();
  const headerSync = useHeaderSync();
  
  const isSentinelModuleActive = showSentinel;
  const userStatusLabel = getUserStatusLabel(user, {
    isSentinelModuleActive,
    authCreationTime: firebaseUser?.metadata?.creationTime
  });

  // Résolution honnête de la localisation du profil :
  // - En mode invité : toujours "Indisponible"
  // - Connecté : position GPS réelle si disponible, sinon territoire explicitement choisi par l'utilisateur, sinon "Indisponible" (sans jamais inventer Cocody, Plateau ou Korhogo)
  const resolvedProfileLocation = useMemo(() => {
    if (isGuest || !user || user.id === 'guest_user_id') {
      return 'Indisponible';
    }
    if (headerSync.locationStatus === 'AVAILABLE' && headerSync.detectedCommune) {
      const comm = headerSync.detectedCommune.trim();
      const metro = headerSync.detectedMetropole?.trim();
      if (metro && metro.toLowerCase() !== comm.toLowerCase()) {
        return `${comm}, ${metro}`;
      }
      return comm;
    }
    if ((user as any).locationExplicitlySet === true) {
      const parts = [user.district?.trim(), user.city?.trim()].filter(Boolean);
      if (parts.length > 0) {
        return parts.join(', ');
      }
    }
    return 'Indisponible';
  }, [isGuest, user, headerSync.locationStatus, headerSync.detectedCommune, headerSync.detectedMetropole]);
  
  const [isInitializing, setIsInitializing] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setIsInitializing(false), 120);
    return () => clearTimeout(timer);
  }, []);

  // App navigation state
  const [activeTab, setActiveTab] = useState<'overview' | 'badges' | 'favorites' | 'leaderboard' | 'sentinel_space' | 'official'>('overview');
  const [selectedBadgeId, setSelectedBadgeId] = useState<string | null>(null);
  // Publications enregistrées (bouton « Enregistrer dans les favoris » du fil)
  const [savedPubsTick, setSavedPubsTick] = useState(0);
  const savedPubs = useMemo(() => {
    if (!user?.id || user.id === 'guest_user_id') return [];
    try {
      const ids = PublicationService.getSavedPublicationIds(user.id);
      if (!ids.length) return [];
      const visible = PublicationService.getPublicationsForUser(user.id, user.email);
      const byId = new Map(visible.map(p => [p.id, p]));
      return ids.map(id => byId.get(id)).filter(Boolean) as any[];
    } catch { return []; }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.email, savedPubsTick, activeTab]);
  const [leaderTimeframe, setLeaderTimeframe] = useState<'today' | 'week' | 'month' | 'global'>('today');
  const [realLeaderboard, setRealLeaderboard] = useState<any[]>([]);

  useEffect(() => {
    SentinelService.getActiveSentinels().then(list => {
      setRealLeaderboard(list);
    }).catch(() => {
      setRealLeaderboard([]);
    });
  }, []);

  // Score de confiance citoyen (mesure uniquement — userTrust/{uid})
  const [citizenReliabilityScore, setCitizenReliabilityScore] = useState<number | null>(null);
  const [citizenTrustCounts, setCitizenTrustCounts] = useState<{ confirmed: number; contested: number; reports: number | null } | null>(null);
  const communityPctOwn: number | null = citizenTrustCounts && citizenTrustCounts.reports ? Math.max(0, Math.min(100, Math.round((citizenTrustCounts.confirmed / citizenTrustCounts.reports) * 100))) : null;

  useEffect(() => {
    if (isGuest) {
      setCitizenReliabilityScore(null);
      return;
    }
    let cancelled = false;
    const fetchReliabilityScore = async () => {
      try {
        const authInstance = getAuth();
        const currentUser = authInstance.currentUser;
        const token = currentUser ? await currentUser.getIdToken() : null;
        if (token) {
          const res = await fetch('/api/trust/me', {
            headers: { Authorization: `Bearer ${token}` }
          });
          if (res.ok) {
            const data = await res.json();
            if (!cancelled) {
              setCitizenReliabilityScore(
                typeof data?.score === 'number' ? data.score : null
              );
              setCitizenTrustCounts(
                typeof data?.score === 'number'
                  ? { confirmed: Number(data.confirmedCount) || 0, contested: Number(data.contestedCount) || 0, reports: typeof data.reportsCount === 'number' ? data.reportsCount : null }
                  : null
              );
              return;
            }
          }
        }
      } catch {
        // Fallback silencieux
      }
      if (!cancelled) {
        setCitizenReliabilityScore(null);
      }
    };
    fetchReliabilityScore();
    return () => {
      cancelled = true;
    };
  }, [isGuest, firebaseUser?.uid, user?.id]);

  // Vérification et synchronisation souveraine des badges (/api/badges/check)
  const [isRefreshingBadges, setIsRefreshingBadges] = useState(false);
  useEffect(() => {
    if (!isGuest && (firebaseUser?.uid || user?.id)) {
      BadgeService.checkServerBadges().catch(() => {});
    }
  }, [isGuest, firebaseUser?.uid, user?.id]);
  
  // Conteneur « Identité Publique » (Veilleur) : plié par défaut
  const [identityOpen, setIdentityOpen] = useState(false);
  // Modals & sub-pages
  const [viewingEditProfile, setViewingEditProfile] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [showSubModal, setShowSubModal] = useState(false);
  const [showAddFavModal, setShowAddFavModal] = useState(false);
  
  // Account Deletion State
  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [exportMsg, setExportMsg] = useState<string | null>(null);

  const handleRequestAccountDeletion = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== 'SUPPRIMER') return;
    if (founderAccountProtected) {
      setDeleteError('Le compte Fondateur est protégé : suppression impossible.');
      return;
    }
    setIsDeletingAccount(true);
    setDeleteError(null);

    try {
      const auth = getAuth();
      const idToken = await auth.currentUser?.getIdToken(true);
      const res = await fetch('/api/account/delete-request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {})
        },
        body: JSON.stringify({
          uid: firebaseUser?.uid || user.id,
          email: firebaseUser?.email || user.email || '',
          pseudo: user.name || user.pseudo || 'Citoyen'
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setShowDeleteAccountModal(false);
        setDeleteConfirmText('');
        await executeSignOut();
        setAuthError(
          data.message ||
            "Votre compte a été désactivé et placé dans la corbeille (suppression définitive sous 30 jours). Son accès est désormais bloqué."
        );
      } else {
        setDeleteError(data.error || 'Erreur lors de la demande de suppression.');
      }
    } catch (err: any) {
      setDeleteError('Impossible de contacter le serveur.');
    } finally {
      setIsDeletingAccount(false);
    }
  };
  
  // Favorites Form State
  const [favLabel, setFavLabel] = useState<'Maison' | 'Travail' | 'École' | 'Famille' | 'Autre'>('Maison');
  const [favCustomName, setFavCustomName] = useState('');
  const [favAddress, setFavAddress] = useState('');
  const [favorites, setFavorites] = useState<FavoritePlace[]>(FavoriteRepository.getAll());

  // Favoris synchronisés entre téléphones (compte connecté) : fusion en ligne au chargement, sans bloquer l'écran
  useEffect(() => {
    if (isGuest || !firebaseUser?.uid) return;
    let alive = true;
    FavoriteRepository.syncFromRemote().then((list) => { if (alive) setFavorites(list); }).catch(() => {});
    return () => { alive = false; };
  }, [isGuest, firebaseUser?.uid]);

  // Edit Profile Form State
  const [editName, setEditName] = useState(user.name || '');
  const [editPseudo, setEditPseudo] = useState(user.pseudo || '');
  const [editBio, setEditBio] = useState(user.bio || '');
  const [editPhone, setEditPhone] = useState(user.emergencyContacts?.[0]?.phone || '');
  const [editDistrict, setEditDistrict] = useState((user as any).locationExplicitlySet ? (user.district || '') : '');
  const [editCity, setEditCity] = useState((user as any).locationExplicitlySet ? (user.city || '') : '');
  const [savedPrivateAvatar, setSavedPrivateAvatar] = useState<string | null>(null);
  const effectivePrivateAvatar =
    savedPrivateAvatar ||
    resolvePrivateAvatarPriority({
      firestoreAvatarPrivate: user.avatarPrivate,
      localAvatarPrivate: authContextUser?.id === user.id ? authContextUser.avatarPrivate : user.avatarPrivate,
      localAvatar: authContextUser?.id === user.id ? authContextUser.avatar : user.avatar,
      googlePhotoUrl:
        firebaseUser?.photoURL ||
        firebaseUser?.providerData?.find((p) => p?.photoURL)?.photoURL ||
        (authContextUser as any)?.googlePhotoUrl ||
        (user as any)?.photoURL,
      defaultAvatar: ''
    });
  const [editAvatar, setEditAvatar] = useState(effectivePrivateAvatar || '');
  const [avatarChangedInForm, setAvatarChangedInForm] = useState(false);
  const [editPublicAvatar, setEditPublicAvatar] = useState<string>(() =>
    isSimplePublicAvatarUrl((user as any).anonymousAvatar || user.publicAvatar) && ((user as any).anonymousAvatar || user.publicAvatar) !== DEFAULT_NEUTRAL_PUBLIC_AVATAR
      ? ((user as any).anonymousAvatar || user.publicAvatar)!
      : ''
  );
  const [publicAvatarChangedInForm, setPublicAvatarChangedInForm] = useState(false);
  const [savedPublicAvatar, setSavedPublicAvatar] = useState<string | null>(null);
  const effectivePublicAvatar = savedPublicAvatar || (user as any).anonymousAvatar || user.publicAvatar;
  const [purchasedPublicPseudo, setPurchasedPublicPseudo] = useState<string | null>(null);
  const stablePublicAnonymousName = useMemo(() => {
    const candidate = (purchasedPublicPseudo || user.publicPseudo || '').trim();
    return candidate && isCitizenPublicPseudo(candidate)
      ? candidate
      : generateStablePublicPseudo(user.id, user.role, user.name, user.email);
  }, [purchasedPublicPseudo, user.id, user.publicPseudo, user.role, user.name, user.email]);
  const [avatarTab, setAvatarTab] = useState<'3d' | 'real'>('3d');
  const [showAvatarShopModal, setShowAvatarShopModal] = useState<boolean>(false);
  const [showStyleShopModal, setShowStyleShopModal] = useState<boolean>(false);
  const [showMainShopModal, setShowMainShopModal] = useState<boolean>(false);
  const [showWheelModal, setShowWheelModal] = useState<boolean>(false);
  const [failedImageUrls, setFailedImageUrls] = useState<Set<string>>(new Set());
  
  // Real-time Firestore catalog for FREE avatars
  const [firestoreFreeAvatars, setFirestoreFreeAvatars] = useState<PresetAvatarItem[]>([]);
  const [firestoreRealAvatars, setFirestoreRealAvatars] = useState<PresetAvatarItem[]>([]);

  useEffect(() => {
    const db = getFirestore();
    const q = collection(db, 'avatarCatalog');
    const unsub = onSnapshot(q, (snap) => {
      if (!snap.empty) {
        const items = snap.docs.map(d => d.data() as AvatarShopItem)
          .filter(it => it.tier === 'FREE' && it.status === 'ACTIVE');
        
        const free3d = items.filter(it => it.category === '3d' || it.style === '3D')
          .map(it => ({ id: it.id, name: it.name, url: it.previewUrl, category: '3d' as const }));
        
        const real = items.filter(it => it.category === 'real')
          .map(it => ({ id: it.id, name: it.name, url: it.previewUrl, category: 'real' as const }));

        if (free3d.length > 0) setFirestoreFreeAvatars(free3d);
        if (real.length > 0) setFirestoreRealAvatars(real);
      }
    }, (err) => console.warn('ProfileView: Failed to fetch firestore avatars', err));
    return () => unsub();
  }, []);

  // Fusionner les avatars par défaut (AVATARS_3D / AVATARS_REAL) avec les avatars distants
  const display3dAvatars = useMemo(() => {
    const map = new Map<string, PresetAvatarItem>();
    AVATARS_3D.forEach(a => map.set(a.id, a));
    firestoreFreeAvatars.forEach(a => map.set(a.id, a));
    return Array.from(map.values());
  }, [firestoreFreeAvatars]);

  const displayRealAvatars = useMemo(() => {
    const map = new Map<string, PresetAvatarItem>();
    AVATARS_REAL.forEach(a => map.set(a.id, a));
    firestoreRealAvatars.forEach(a => map.set(a.id, a));
    return Array.from(map.values());
  }, [firestoreRealAvatars]);
  const [editLanguage, setEditLanguage] = useState('Français');
  const [activeLanguages, setActiveLanguages] = useState<LanguageItem[]>(() => LanguageConfigService.getActiveLanguagesLocal());
  const [editPushNotif, setEditPushNotif] = useState(true);
  const [editSmsNotif, setEditSmsNotif] = useState(true);
  const [myPubsCount, setMyPubsCount] = useState<number>(0);

  useEffect(() => {
    const unsub = LanguageConfigService.subscribeLanguages((list) => {
      const active = list.filter(l => l.status === 'ACTIVE');
      setActiveLanguages(active.length > 0 ? active : [CANONICAL_LANGUAGES[0]]);
    });
    return () => unsub();
  }, []);

  const resolvedUserLang = useMemo(() => {
    return LanguageConfigService.resolveUserLanguage(editLanguage || (user as any).language, activeLanguages);
  }, [editLanguage, (user as any).language, activeLanguages]);

  // Phone Link USSD state
  const [smsUssdEnabled, setSmsUssdEnabled] = useState(false);
  const founderAccountProtected = user.role === 'FOUNDER' || (user as any).role === 'SUPER_FOUNDER' || (user as any).isFounder === true || (user as any).displayRole === 'FOUNDER';
  const isFounder = user.role === 'FOUNDER' || (user as any).isCoFounder === true || (user as any).displayRole === 'COFOUNDER';
  const [linkPhone, setLinkPhone] = useState('');
  const [linkOtp, setLinkOtp] = useState('');
  const [linkedInfo, setLinkedInfo] = useState<{ linked: boolean; phoneLast3?: string } | null>(null);
  const [linkMessage, setLinkMessage] = useState<string | null>(null);
  // Déliage sécurisé : 0 = bouton, 1 = « Oui, délier ? », 2 = numéro + code SMS
  const [unlinkStep, setUnlinkStep] = useState<0 | 1 | 2>(0);
  const [unlinkPhone, setUnlinkPhone] = useState('');
  const [unlinkCode, setUnlinkCode] = useState('');
  const [unlinkCodeSent, setUnlinkCodeSent] = useState(false);

  // Charge l'état réel de la liaison du téléphone (sinon l'info disparaît au rechargement)
  useEffect(() => {
    if (!firebaseUser) return;
    let cancelled = false;
    (async () => {
      try {
        const token = await firebaseUser.getIdToken();
        const res = await fetch('/api/phone/link/status', { headers: { Authorization: `Bearer ${token}` } });
        const data = await res.json();
        if (!cancelled && data?.success) setLinkedInfo({ linked: Boolean(data.linked), phoneLast3: data.phoneLast3 });
      } catch {}
    })();
    return () => { cancelled = true; };
  }, [firebaseUser?.uid]);

  useEffect(() => {
    fetch('/api/admin/engine/config')
      .then(res => res.json())
      .then(d => {
        if (d && d.success && d.config) {
          setSmsUssdEnabled(Boolean(d.config.smsUssdEnabled));
        }
      })
      .catch(() => {});
  }, []);

  const handleLinkRequest = async () => {
    if (!firebaseUser) {
      setLinkMessage("Veuillez vous connecter pour lier un numéro.");
      return;
    }
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/phone/link/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ phone: linkPhone })
      });
      const data = await res.json();
      setLinkMessage(data.message || data.error);
      if (data.testOtp) {
        setLinkMessage(`[Test Founder] Code OTP: ${data.testOtp}`);
      }
    } catch (e: any) {
      setLinkMessage(e.message);
    }
  };

  const handleLinkVerify = async () => {
    if (!firebaseUser) {
      setLinkMessage("Veuillez vous connecter.");
      return;
    }
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/phone/link/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ phone: linkPhone, code: linkOtp })
      });
      const data = await res.json();
      setLinkMessage(data.message || data.error);
      if (data.success) {
        setLinkedInfo({ linked: true, phoneLast3: data.phoneLast3 });
      }
    } catch (e: any) {
      setLinkMessage(e.message);
    }
  };

  const handleUnlinkSendCode = async () => {
    if (!firebaseUser) return;
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/phone/link/unlink-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ phone: unlinkPhone })
      });
      const data = await res.json();
      setLinkMessage(data.testOtp ? `[Test Founder] Code : ${data.testOtp}` : (data.message || data.error));
      if (data.success) setUnlinkCodeSent(true);
    } catch (e: any) {
      setLinkMessage(e.message);
    }
  };

  const handleLinkUnlink = async () => {
    if (!firebaseUser) return;
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/phone/link/unlink', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ phone: unlinkPhone, code: unlinkCode })
      });
      const data = await res.json();
      setLinkMessage(data.message || data.error);
      if (data.success) {
        setLinkedInfo({ linked: false });
        setLinkPhone('');
        setLinkOtp('');
        setUnlinkStep(0);
        setUnlinkPhone('');
        setUnlinkCode('');
        setUnlinkCodeSent(false);
      }
    } catch (e: any) {
      setLinkMessage(e.message);
    }
  };

  // Synchronisation du nombre réel de publications/signalements de l'utilisateur
  useEffect(() => {
    const uid = firebaseUser?.uid || user.id;
    const updateCount = () => {
      const pubs = PublicationService.getMyPublications(user.id);
      const incs = getStoredIncidents().filter(i =>
        (i.authorId && (i.authorId === uid || i.authorId === user.id)) ||
        (!i.authorId && i.authorName === user.name)
      );
      const uniqueIds = new Set<string>();
      pubs.forEach(p => {
        const cid = String((p as any).incidentId || (p as any).emergencyEventId || p.id || '').replace(/^inc_/, '');
        if (cid) uniqueIds.add(cid);
      });
      incs.forEach(inc => {
        const cid = String(inc.id || '').replace(/^inc_/, '');
        if (cid) uniqueIds.add(cid);
      });
      setMyPubsCount(uniqueIds.size);
    };
    updateCount();
    const unsub = PublicationRepository.subscribe(updateCount);
    window.addEventListener('afrisos_incidents_updated', updateCount);
    return () => {
      unsub();
      window.removeEventListener('afrisos_incidents_updated', updateCount);
    };
  }, [user.id, user.name, firebaseUser?.uid]);

  // Sync user prop changes to edit state when not editing
  React.useEffect(() => {
    if (!viewingEditProfile) {
      setEditName(user.name || '');
      setEditPseudo(user.pseudo || (user.name ? user.name.toLowerCase().replace(/\s+/g, '_') : ''));
      setEditBio(user.bio || '');
      setEditCity((user as any).locationExplicitlySet ? (user.city || '') : '');
      setEditDistrict((user as any).locationExplicitlySet ? (user.district || '') : '');
      setEditAvatar(effectivePrivateAvatar || '');
      setAvatarChangedInForm(false);
      setEditPublicAvatar(
        isSimplePublicAvatarUrl(effectivePublicAvatar) && effectivePublicAvatar !== DEFAULT_NEUTRAL_PUBLIC_AVATAR
          ? effectivePublicAvatar!
          : ''
      );
      setPublicAvatarChangedInForm(false);
    } else {
      if (!avatarChangedInForm) {
        setEditAvatar(effectivePrivateAvatar || '');
      }
      if (!publicAvatarChangedInForm) {
        setEditPublicAvatar(
          isSimplePublicAvatarUrl(effectivePublicAvatar) && effectivePublicAvatar !== DEFAULT_NEUTRAL_PUBLIC_AVATAR
            ? effectivePublicAvatar!
            : ''
        );
      }
    }
  }, [user, viewingEditProfile, avatarChangedInForm, publicAvatarChangedInForm, effectivePublicAvatar, effectivePrivateAvatar]);

  // Handle external request to open profile edit screen
  const openEditHandledRef = useRef(false);
  React.useEffect(() => {
    if (openEditMode && !openEditHandledRef.current) {
      openEditHandledRef.current = true;
      setEditName(user.name || '');
      setEditPseudo(user.pseudo || (user.name ? user.name.toLowerCase().replace(/\s+/g, '_') : ''));
      setEditBio(user.bio || '');
      setEditCity((user as any).locationExplicitlySet ? (user.city || '') : '');
      setEditDistrict((user as any).locationExplicitlySet ? (user.district || '') : '');
      setEditAvatar(effectivePrivateAvatar || '');
      setAvatarChangedInForm(false);
      setEditPublicAvatar(
        isSimplePublicAvatarUrl(effectivePublicAvatar) && effectivePublicAvatar !== DEFAULT_NEUTRAL_PUBLIC_AVATAR
          ? effectivePublicAvatar!
          : ''
      );
      setPublicAvatarChangedInForm(false);
      setValidationErrors({});
      setSaveErrorMessage(null);
      setViewingEditProfile(true);
      if (onEditModeHandled) {
        onEditModeHandled();
      }
    } else if (!openEditMode) {
      openEditHandledRef.current = false;
    }
  }, [openEditMode, user, onEditModeHandled, effectivePrivateAvatar, effectivePublicAvatar]);
  
  // Validation and saving states
  const [isSaving, setIsSaving] = useState(false);
  const [validationErrors, setValidationErrors] = useState<{ [key: string]: string }>({});
  const [showEditSuccess, setShowEditSuccess] = useState(false);
  const [saveErrorMessage, setSaveErrorMessage] = useState<string | null>(null);

  // File Upload Ref & Handler
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleImageFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setSaveErrorMessage('Veuillez sélectionner un fichier image valide.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const rawDataUrl = (event.target?.result as string) || '';
      const img = new Image();
      let settled = false;

      const applyCompression = () => {
        if (settled) return;
        settled = true;
        try {
          const compressedDataUrl = compressImageElementToMaxBytes(img, MAX_GALLERY_AVATAR_BYTES, rawDataUrl);
          setEditAvatar(compressedDataUrl);
          setAvatarChangedInForm(true);
          setSaveErrorMessage(null);
        } catch (compErr: any) {
          setSaveErrorMessage(compErr?.message || 'Erreur lors de la compression de l\'image (max 150 Ko).');
        }
      };

      img.onload = applyCompression;
      img.onerror = () => {
        if (settled) return;
        settled = true;
        setSaveErrorMessage('Erreur lors du traitement de l\'image.');
      };
      img.src = rawDataUrl;

      // En environnement de test JSDOM où img.onload ne se déclenche pas toujours tout seul
      if (typeof window !== 'undefined' && (window as any).happyDOM === undefined && navigator.userAgent?.includes('jsdom')) {
        applyCompression();
      }
    };
    reader.readAsDataURL(file);
  };


  const [currentPlan, setCurrentPlan] = useState(getStoredUserPlan());
  const currentUid = firebaseUser?.uid || user.id;
  const [userTokenBalance, setUserTokenBalance] = useState<number>(0);

  // Firestore live sync for Profile Token Balance
  useEffect(() => {
    if (!firebaseUser?.uid || !currentUid || currentUid === 'guest_user_id') return;
    try {
      const db = getFirestore();
      const walletRef = doc(db, 'users', currentUid, 'tokenWallet', 'main');
      const unsub = onSnapshot(walletRef, (snap) => {
        if (snap.exists()) {
          setUserTokenBalance(snap.data()?.balance ?? 0);
        }
      }, (err) => {
        console.warn('[ProfileView] Token wallet listener notice:', err?.message || err);
      });
      return () => unsub();
    } catch (e) {
      console.warn('[ProfileView] Error setting up token wallet listener:', e);
    }
  }, [firebaseUser?.uid, currentUid]);

  const myIncidents = getStoredIncidents().filter(i => 
    (i.authorId && (i.authorId === currentUid || i.authorId === user.id)) ||
    (!i.authorId && i.authorName === user.name)
  );

  // Reset scroll to top on transition between Profile view and Edit Profile form
  const prevViewingEditProfileRef = useRef<boolean>(viewingEditProfile);
  useLayoutEffect(() => {
    if (prevViewingEditProfileRef.current !== viewingEditProfile) {
      prevViewingEditProfileRef.current = viewingEditProfile;
      const resetScroll = () => {
        resetViewScrollPosition('profile');
        if (typeof document !== 'undefined') {
          if (document.documentElement) document.documentElement.scrollTop = 0;
          if (document.body) document.body.scrollTop = 0;
        }
      };
      resetScroll();
      const rafId = requestAnimationFrame(resetScroll);
      const timerId = setTimeout(resetScroll, 50);
      return () => {
        cancelAnimationFrame(rafId);
        clearTimeout(timerId);
      };
    }
  }, [viewingEditProfile]);

  // Check if profile has minimal info
  const isProfileIncomplete = isAuthenticated && (!user.bio || !user.pseudo);

  if (isInitializing) {
    return (
      <div className="w-full max-w-2xl mx-auto py-24 flex flex-col items-center justify-center space-y-4 animate-in fade-in duration-150">
        <div className="w-12 h-12 rounded-2xl bg-[#D4AF37]/20 border border-[#D4AF37]/50 flex items-center justify-center text-[#D4AF37] animate-spin">
          <Sparkles className="w-6 h-6" />
        </div>
        <p className="text-xs font-mono text-gray-400 font-bold tracking-wider uppercase">Chargement du profil citoyen...</p>
      </div>
    );
  }

  const [favError, setFavError] = useState<string | null>(null);
  const [favSaving, setFavSaving] = useState(false);

  const handleAddFavorite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest) {
      triggerAuthRequiredModal('Connectez-vous pour enregistrer des lieux favoris synchronisés.');
      return;
    }
    if (!favAddress.trim() || favSaving) return;
    setFavError(null);
    setFavSaving(true);
    try {
      // Vraies coordonnées : on localise l'adresse (plus de position inventée près d'Abidjan).
      const cityPreset = CITY_PRESETS.find(p => p.name.toLowerCase() === String(user.city || '').toLowerCase()) || CITY_PRESETS[0];
      let found: any = null;
      try {
        const results = await GeographicSearchService.searchPlacesAsync(favAddress.trim(), cityPreset, GeographicSearchService.getLastKnownGps());
        found = results.find(r => isValidCoord(r.lat, r.lng)) || null;
      } catch { found = null; }
      const candidate = {
        label: favLabel,
        customName: favCustomName.trim() || undefined,
        address: favAddress.trim(),
        lat: found?.lat as number,
        lng: found?.lng as number,
        city: found?.city || user.city || 'Abidjan',
        alertRadiusKm: 2,
        active: true
      };
      const refusal = FavoriteRepository.addRefusal(candidate as any);
      if (refusal) { setFavError(refusal); return; }
      const updated = FavoriteRepository.add(candidate as any);
      setFavorites(updated);
      setShowAddFavModal(false);
      setFavAddress('');
      setFavCustomName('');
    } finally {
      setFavSaving(false);
    }
  };

  const handleDeleteFavorite = (id: string) => {
    const updated = FavoriteRepository.delete(id);
    setFavorites(updated);
  };

  const handleResetData = () => {
    resetAllDemoData();
    setShowResetModal(false);
    if (onUserDataChanged) onUserDataChanged();
    window.location.reload();
  };

  // Open edit screen with clean user data
  const handleOpenEditProfile = () => {
    setEditName(user.name || '');
    setEditPseudo(user.pseudo || (user.name ? user.name.toLowerCase().replace(/\s+/g, '_') : ''));
    setEditBio(user.bio || '');
    setEditCity((user as any).locationExplicitlySet ? (user.city || '') : '');
    setEditDistrict((user as any).locationExplicitlySet ? (user.district || '') : '');
    setEditAvatar(effectivePrivateAvatar || '');
    setAvatarChangedInForm(false);
    setEditPublicAvatar(
      isSimplePublicAvatarUrl(effectivePublicAvatar) && effectivePublicAvatar !== DEFAULT_NEUTRAL_PUBLIC_AVATAR
        ? effectivePublicAvatar!
        : ''
    );
    setPublicAvatarChangedInForm(false);
    setValidationErrors({});
    setSaveErrorMessage(null);
    setViewingEditProfile(true);
  };

  // Field validation
  const validateForm = (): boolean => {
    const errors: { [key: string]: string } = {};

    const trimmedName = editName.trim();
    if (!trimmedName) {
      errors.name = 'Le nom affiché est obligatoire.';
    } else if (trimmedName.length < 2) {
      errors.name = 'Le nom doit contenir au moins 2 caractères.';
    } else if (trimmedName.length > 50) {
      errors.name = 'Le nom ne peut pas dépasser 50 caractères.';
    } else if (!isSupremeFounder(user) && isReservedTextTitle(trimmedName)) {
      errors.name = 'Ce nom ou titre est strictement réservé à l\'administration officielle AfriSOS.';
    }

    const trimmedPseudo = editPseudo.trim();
    if (trimmedPseudo && trimmedPseudo.length < 2) {
      errors.pseudo = 'Le pseudonyme doit comporter au moins 2 caractères.';
    } else if (trimmedPseudo && trimmedPseudo.length > 30) {
      errors.pseudo = 'Le pseudonyme ne peut pas dépasser 30 caractères.';
    } else if (trimmedPseudo && !isSupremeFounder(user) && isReservedPseudo(trimmedPseudo)) {
      errors.pseudo = 'Ce pseudonyme ou titre est strictement réservé à l\'administration officielle AfriSOS.';
    }

    const trimmedCity = editCity.trim();
    if (trimmedCity.length > 50) {
      errors.city = 'La ville est trop longue (max 50 caractères).';
    }

    const trimmedDistrict = editDistrict.trim();
    if (trimmedDistrict.length > 50) {
      errors.district = 'Le quartier est trop long (max 50 caractères).';
    }

    const trimmedBio = editBio.trim();
    if (trimmedBio && trimmedBio.length > 160) {
      errors.bio = 'La bio ne doit pas dépasser 160 caractères.';
    }
    if (!errors.bio && trimmedBio && !isSupremeFounder(user) && !isFounder) {
      const forbiddenWord = findForbiddenProfileWord(trimmedBio);
      if (forbiddenWord) {
        errors.bio = `Le mot « ${forbiddenWord} » est réservé à l'équipe AfriSOS. Merci de le retirer de ta bio.`;
      }
    }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Submit profile edit
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    setIsSaving(true);
    setSaveErrorMessage(null);
    setShowEditSuccess(false);

    try {
      const hasChosenLocation = Boolean(editCity.trim() || editDistrict.trim());
      const currentPublicAvatar = isSimplePublicAvatarUrl(effectivePublicAvatar)
        ? effectivePublicAvatar!.trim()
        : DEFAULT_NEUTRAL_PUBLIC_AVATAR;
      const targetPublicAvatar = editPublicAvatar ? editPublicAvatar : DEFAULT_NEUTRAL_PUBLIC_AVATAR;
      const didPublicAvatarChange = publicAvatarChangedInForm && targetPublicAvatar !== currentPublicAvatar;

      const candidatePrivateAvatar = editAvatar || '';
      const didAvatarChange = avatarChangedInForm && Boolean(candidatePrivateAvatar);

      await updateUserProfile({
        name: editName.trim(),
        pseudo: editPseudo.trim().replace(/^@/, '') || '',
        bio: editBio.trim() || '',
        city: hasChosenLocation ? editCity.trim() : '',
        district: hasChosenLocation ? editDistrict.trim() : '',
        locationExplicitlySet: hasChosenLocation,
        ...(didPublicAvatarChange ? { publicAvatar: targetPublicAvatar } : {}),
        ...(didAvatarChange ? { avatar: candidatePrivateAvatar, avatarPrivate: candidatePrivateAvatar } : {})
      } as any);

      if (didPublicAvatarChange) {
        setSavedPublicAvatar(targetPublicAvatar);
        setPublicAvatarChangedInForm(false);
      }
      if (didAvatarChange) {
        setSavedPrivateAvatar(candidatePrivateAvatar);
        setAvatarChangedInForm(false);
      }
      
      setShowEditSuccess(true);
      setTimeout(() => {
        setShowEditSuccess(false);
        setViewingEditProfile(false);
      }, 1200);

      if (onUserDataChanged) {
        try {
          onUserDataChanged();
        } catch (err) {
          console.warn('[Profile] non-fatal onUserDataChanged warning:', err);
        }
      }
    } catch (err: any) {
      console.error('[Profile] Error saving profile:', err);
      setShowEditSuccess(false);
      const specificMsg = typeof err?.message === 'string' && err.message.trim().length > 0
        ? err.message.trim()
        : 'Erreur lors de l’enregistrement de l’avatar ou du profil dans la base de données. Veuillez vérifier votre connexion et réessayer.';
      setSaveErrorMessage(specificMsg);
    } finally {
      setIsSaving(false);
    }
  };


  // Is current user a sentinel?
  const isSentinelActive = user.role === 'SENTINEL' || user.role === 'SENIOR_SENTINEL' || user.role === 'LEAD_SENTINEL' || user.role === 'FOUNDER' || (user as any).role === 'SUPER_FOUNDER' || (user as any).isFounder === true || (user as any).isSentinel === true;

  // Le Fondateur voit l'espace Sentinelle tout de suite, sans attendre le chargement des modules
  const founderLike = user.role === 'FOUNDER' || (user as any).role === 'SUPER_FOUNDER' || (user as any).isFounder === true;

  // EDIT PROFILE SCREEN (C7.5 Android-First Form)
  if (viewingEditProfile) {
    return (
      <div className="w-full pb-[calc(var(--afrisos-bottom-nav-h,0px)+env(safe-area-inset-bottom,0px)+24px)] space-y-5 animate-in slide-in-from-right duration-200 afrisos-keyboard-scroll-pad">
        
        {/* Sticky Sub-Header */}
        <PageHeader
          title="Modifier mon Profil"
          subtitle="Informations publiques & contact"
          icon={Edit3}
          onBack={() => setViewingEditProfile(false)}
        />

        {showEditSuccess && (
          <div className="p-3 bg-emerald-500/10 border border-emerald-500/40 rounded-2xl text-center text-xs text-emerald-600 dark:text-emerald-400 font-bold animate-bounce">
            ✓ Profil mis à jour avec succès !
          </div>
        )}

        {saveErrorMessage && (
          <div className="p-3 bg-red-500/10 border border-red-500/40 rounded-2xl text-center text-xs text-red-600 dark:text-red-400 font-bold flex items-center justify-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{saveErrorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSaveProfile} className="space-y-4 text-xs">
          
          {/* 1. Avatar Selector */}
          <div className="p-4 sm:p-5 rounded-3xl bg-[#FBF9F4] dark:bg-[#0A0A0A] border border-gray-200 dark:border-[#D4AF37]/25 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-gray-900 dark:text-[#D4AF37] uppercase tracking-wider flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>Photo de Profil (Privée)</span>
              </h3>
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">Visible uniquement par vous</span>
            </div>
            
            <div className="flex flex-col items-center gap-3">
              <div className="relative group">
                <UserAvatar 
                  user={user}
                  src={editAvatar} 
                  name={user.name}
                  frameId={user.avatarFrameId} 
                  auraId={user.avatarAuraId}
                  accessoryId={user.avatarAccessoryId}
                  size={96}
                />
                {editAvatar?.includes('dicebear') && (
                  <span className="absolute -top-1 -right-1 px-1.5 py-0.5 rounded-full bg-gradient-to-r from-amber-500 to-[#D4AF37] text-black text-[8px] font-black tracking-wider shadow z-30">
                    3D
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute bottom-0 right-0 p-1.5 bg-[#D4AF37] text-black rounded-full shadow hover:scale-110 active:scale-95 transition-all cursor-pointer"
                  title="Changer la photo depuis le téléphone"
                >
                  <Camera className="w-3.5 h-3.5 stroke-[2.5]" />
                </button>
              </div>

              {/* Hidden File Input */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleImageFileSelected}
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-2.5 px-4 rounded-xl bg-[#D4AF37]/15 dark:bg-[#D4AF37]/20 hover:bg-[#D4AF37]/25 border border-[#D4AF37]/40 text-gray-900 dark:text-white font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition-all min-h-[44px] cursor-pointer"
              >
                <Upload className="w-4 h-4 text-[#D4AF37]" />
                <span>Choisir une photo depuis le téléphone</span>
              </button>

              {/* Equipped Cosmetics Section */}
              {(user.avatarFrameId || user.avatarAuraId) && !isAvatarShopDeactivatedOrHidden && (
                <div className="w-full grid grid-cols-2 gap-2 pt-1">
                  {user.avatarFrameId && (
                    <div className="flex flex-col gap-1.5 p-2 rounded-xl bg-blue-50/50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-900/30">
                      <div className="flex items-center justify-between">
                        <span className="text-[9px] font-black text-blue-600 uppercase tracking-widest">Cadre</span>
                        <button 
                          type="button"
                          onClick={async () => {
                            try {
                              const idToken = await getAuth().currentUser?.getIdToken();
                              if (idToken) {
                                await fetch('/api/avatars/equip', {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
                                  body: JSON.stringify({ slot: 'frame', cosmeticId: null })
                                });
                              }
                            } catch (e) {
                              console.warn('[ProfileView] Erreur retrait cadre:', e);
                            }
                          }}
                          className="p-1 rounded-lg hover:bg-rose-100 text-rose-500 transition-colors"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                      <span className="text-[10px] font-bold truncate text-gray-700 dark:text-gray-300">
                        {INITIAL_AVATAR_CATALOG.find(it => it.id === user.avatarFrameId)?.name || 'Équipé'}
                      </span>
                    </div>
                  )}
                  {user.avatarAuraId && (
                    <div className="flex flex-col gap-1.5 p-2 rounded-xl bg-purple-50/50 dark:bg-purple-900/10 border border-purple-100 dark:border-purple-900/30">
                      <div className="flex items-center justify-between">
                        <span className="text-[9px] font-black text-purple-600 uppercase tracking-widest">Aura</span>
                        <button 
                          type="button"
                          onClick={async () => {
                            try {
                              const idToken = await getAuth().currentUser?.getIdToken();
                              if (idToken) {
                                await fetch('/api/avatars/equip', {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
                                  body: JSON.stringify({ slot: 'aura', cosmeticId: null })
                                });
                              }
                            } catch (e) {
                              console.warn('[ProfileView] Erreur retrait aura:', e);
                            }
                          }}
                          className="p-1 rounded-lg hover:bg-rose-100 text-rose-500 transition-colors"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                      <span className="text-[10px] font-bold truncate text-gray-700 dark:text-gray-300">
                        {INITIAL_AVATAR_CATALOG.find(it => it.id === user.avatarAuraId)?.name || 'Équipée'}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Sélection d'Avatar Officiel & Boutique */}
              {(() => {
                // La boutique d'avatars 3D n'est plus dans le profil normal (personne ne le voit) : elle est dans l'anonymat et l'espace Sentinelle.
                const canUseShopAnd3D = false;

                return (
                  <div className="w-full pt-1 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                          <span>Avatars Officiels</span>
                        </span>
                        {/* Bouton '+' boutique réservé si avatar_shop est actif et visible */}
                        {canUseShopAnd3D && (
                          <button
                            type="button"
                            onClick={() => setShowAvatarShopModal(true)}
                            aria-label="Plus d'avatars"
                            className="w-8 h-8 rounded-full bg-gradient-to-r from-amber-500 to-[#D4AF37] text-black flex items-center justify-center shadow-xs hover:scale-110 active:scale-95 transition-all cursor-pointer border border-amber-300/50 min-h-[32px] min-w-[32px]"
                            title="Plus d'avatars (Boutique)"
                          >
                            <Plus className="w-4 h-4 stroke-[3]" />
                          </button>
                        )}
                      </div>

                      {/* Switcher 3D vs Photos : affiché uniquement si la boutique 3D est disponible */}
                      {canUseShopAnd3D && (
                        <div className="flex items-center p-0.5 rounded-xl bg-gray-200/80 dark:bg-black/60 border border-gray-300 dark:border-gray-800 text-[10px] font-bold">
                          <button
                            type="button"
                            onClick={() => setAvatarTab('3d')}
                            className={`px-2.5 py-1 rounded-lg transition-all flex items-center gap-1 cursor-pointer ${
                              avatarTab === '3d'
                                ? 'bg-[#D4AF37] text-black font-black shadow-xs'
                                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                            }`}
                          >
                            <span>✨ Avatars 3D</span>
                            <span className="text-[8px] px-1 py-0.2 rounded-full bg-black/20 text-black font-black">Nouveau</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setAvatarTab('real')}
                            className={`px-2.5 py-1 rounded-lg transition-all flex items-center gap-1 cursor-pointer ${
                              avatarTab === 'real'
                                ? 'bg-[#D4AF37] text-black font-black shadow-xs'
                                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                            }`}
                          >
                            <span>📸 Photos</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Contenu : 3D si boutique active ET onglet 3D sélectionné, sinon grille des photos simples toujours accessible */}
                    {canUseShopAnd3D && avatarTab === '3d' ? (
                      <div className="space-y-1.5">
                        {display3dAvatars.length === 0 ? (
                          <div className="p-4 text-center text-xs text-amber-600 dark:text-amber-400 font-bold bg-amber-500/10 rounded-2xl border border-amber-500/30">
                            Avatars indisponibles, réessaie plus tard
                          </div>
                        ) : (
                          <div className="grid grid-cols-4 sm:grid-cols-7 gap-2 max-h-52 overflow-y-auto no-scrollbar p-1">
                            {display3dAvatars.map((item) => {
                              const isSelected = editAvatar === item.url;
                              const hasError = failedImageUrls.has(item.url);
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => { setEditAvatar(item.url); setAvatarChangedInForm(true); }}
                                  className={`group relative flex flex-col items-center gap-1 p-1.5 rounded-2xl border transition-all cursor-pointer ${
                                    isSelected
                                      ? 'bg-[#D4AF37]/20 border-[#D4AF37] ring-2 ring-[#D4AF37]/50 scale-105 shadow-md'
                                      : 'bg-gray-100 dark:bg-black/40 border-gray-200 dark:border-gray-800/80 hover:border-[#D4AF37]/50 hover:bg-[#D4AF37]/5'
                                  }`}
                                  title={item.name}
                                >
                                  <div className="relative w-11 h-11 rounded-full overflow-hidden bg-gradient-to-br from-[#1E1807] to-black border border-[#D4AF37]/40 flex items-center justify-center">
                                    {hasError ? (
                                      <span className="text-sm font-black text-[#D4AF37] uppercase">
                                        {(item.name || 'A').charAt(0)}
                                      </span>
                                    ) : (
                                      <img 
                                        src={item.url} 
                                        alt={item.name} 
                                        className="w-full h-full object-cover" 
                                        referrerPolicy="no-referrer"
                                        onError={() => setFailedImageUrls(prev => new Set(prev).add(item.url))}
                                      />
                                    )}
                                    {isSelected && (
                                      <span className="absolute inset-0 bg-[#D4AF37]/30 flex items-center justify-center">
                                        <Check className="w-4 h-4 text-[#D4AF37] stroke-[3]" />
                                      </span>
                                    )}
                                    <span className="absolute bottom-0 right-0 px-1 py-0.2 rounded-full bg-[#D4AF37] text-black text-[7px] font-black leading-tight shadow">
                                      3D
                                    </span>
                                  </div>
                                  <span className="text-[9px] font-bold text-gray-700 dark:text-gray-300 truncate w-full text-center">
                                    {item.name}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div>
                        {displayRealAvatars.length === 0 ? (
                          <div className="p-4 text-center text-xs text-amber-600 dark:text-amber-400 font-bold bg-amber-500/10 rounded-2xl border border-amber-500/30">
                            Avatars indisponibles, réessaie plus tard
                          </div>
                        ) : (
                          <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar py-1">
                            {displayRealAvatars.map((item) => {
                              const isSelected = editAvatar === item.url;
                              const hasError = failedImageUrls.has(item.url);
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => { setEditAvatar(item.url); setAvatarChangedInForm(true); }}
                                  className={`relative w-12 h-12 rounded-full overflow-hidden border-2 transition-all min-h-[44px] min-w-[44px] shrink-0 cursor-pointer bg-gradient-to-br from-amber-600 to-black flex items-center justify-center ${
                                    isSelected 
                                      ? 'border-[#D4AF37] scale-110 shadow-md ring-2 ring-[#D4AF37]/30' 
                                      : 'border-transparent opacity-60 hover:opacity-100'
                                  }`}
                                  title={item.name}
                                >
                                  {hasError ? (
                                    <span className="text-xs font-black text-[#D4AF37] uppercase">
                                      {(item.name || 'P').charAt(0)}
                                    </span>
                                  ) : (
                                    <img 
                                      src={item.url} 
                                      alt={item.name} 
                                      className="w-full h-full object-cover" 
                                      referrerPolicy="no-referrer" 
                                      onError={() => setFailedImageUrls(prev => new Set(prev).add(item.url))}
                                    />
                                  )}
                                  {isSelected && (
                                    <span className="absolute inset-0 bg-black/30 flex items-center justify-center">
                                      <Check className="w-3.5 h-3.5 text-[#D4AF37]" />
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Espace Sentinelle : entre le profil et l'identité publique (lié au module Sentinelle ; Fondateur le voit toujours) */}
          {(showSentinel || founderLike) && isSentinelActive && <SentinelSpaceCard collapsible />}

          {/* 2. Public Identity (Nom anonyme lecture seule + Avatar public robot/icône) */}
          <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-[#D4AF37]/25 shadow-sm space-y-4">
            <button type="button" onClick={() => setIdentityOpen(v => !v)} aria-expanded={identityOpen}
              className="w-full min-h-[36px] flex items-center justify-between text-left">
              <span className="flex items-center gap-2.5 min-w-0">
                <img src={effectivePublicAvatar || DEFAULT_NEUTRAL_PUBLIC_AVATAR} alt="" className="w-9 h-9 rounded-full object-cover border border-[#D4AF37]/50 bg-gray-900 shrink-0" />
                <span className="min-w-0">
                  <h3 className="text-xs font-bold text-gray-900 dark:text-[#D4AF37] uppercase tracking-wider flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>Identité Publique</span>
                  </h3>
                  <span className="block text-[11px] font-bold text-gray-700 dark:text-gray-300 truncate">{stablePublicAnonymousName}</span>
                </span>
              </span>
              <span className="flex items-center gap-1 text-[10px] text-gray-400 dark:text-gray-300">
                Visible par la communauté
                <svg className={`w-4 h-4 transition-transform ${identityOpen ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
              </span>
            </button>
            {identityOpen && (<>

            {/* Nom anonyme public en lecture seule */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-gray-700 dark:text-gray-300 block">
                  Nom anonyme public
                </label>
                {showCustomWatcherNumbers && (
                  <button
                    type="button"
                    onClick={() => setIsWatcherNumberModalOpen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 border border-[#D4AF37]/35 text-[#D4AF37] font-bold text-[11px] transition-all hover:scale-[1.02] shadow-sm"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Changer mon numéro</span>
                  </button>
                )}
              </div>
              <div className="relative flex items-center">
                <input
                  type="text"
                  readOnly
                  disabled
                  data-testid="public-anonymous-name-input"
                  value={stablePublicAnonymousName}
                  className="w-full p-3 pr-10 rounded-xl bg-gray-100 dark:bg-black/70 border border-gray-300 dark:border-[#D4AF37]/40 text-gray-900 dark:text-[#D4AF37] font-mono font-bold text-xs cursor-not-allowed select-all outline-none"
                />
                <Lock className="w-4 h-4 text-[#D4AF37] absolute right-3 pointer-events-none" />
              </div>
              <p data-testid="public-anonymous-name-caption" className="text-[11px] text-gray-600 dark:text-gray-300 font-medium">
                Ce nom est visible par les autres.
              </p>
            </div>

            {/* Choix d'Avatar public (robots / icônes + option Aucun) */}
            <div className="space-y-2 pt-1 border-t border-gray-100 dark:border-gray-800/80">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                  <ShieldIcon className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Avatar public</span>
                </label>
                <span className="text-[10px] text-gray-400 dark:text-gray-400">
                  Robots &amp; icônes (sans photo réelle)
                </span>
              </div>

              <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-9 gap-1.5" data-testid="public-avatar-gallery">
                {/* Option "Aucun" -> utilise l'avatar par défaut */}
                {(() => {
                  const isNoneSelected = !editPublicAvatar || editPublicAvatar === DEFAULT_NEUTRAL_PUBLIC_AVATAR;
                  return (
                    <button
                      type="button"
                      data-testid="public-avatar-option-none"
                      onClick={() => {
                        setEditPublicAvatar('');
                        setPublicAvatarChangedInForm(true);
                        setSaveErrorMessage(null);
                      }}
                      className={`flex flex-col items-center gap-0.5 p-1.5 rounded-xl border transition-all cursor-pointer ${
                        isNoneSelected
                          ? 'bg-[#D4AF37]/20 border-[#D4AF37] ring-1 ring-[#D4AF37]/50 shadow-xs'
                          : 'bg-gray-50 dark:bg-black/40 border-gray-200 dark:border-gray-800 hover:border-[#D4AF37]/50'
                      }`}
                      title="Aucun (Avatar par défaut)"
                    >
                      <div className="relative w-8 h-8 rounded-full overflow-hidden bg-gray-900 border border-[#D4AF37]/40 flex items-center justify-center shrink-0">
                        <img
                          src={DEFAULT_NEUTRAL_PUBLIC_AVATAR}
                          alt="Aucun"
                          className="w-full h-full object-cover"
                        />
                        {isNoneSelected && (
                          <span className="absolute inset-0 bg-[#D4AF37]/35 flex items-center justify-center">
                            <Check className="w-3.5 h-3.5 text-[#D4AF37] stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <span className="text-[9px] font-bold text-gray-800 dark:text-gray-200 text-center leading-tight">
                        Aucun
                      </span>
                    </button>
                  );
                })()}

                {/* Avatars 3D déjà achetés + boutique commune (visibles par les autres, donc ici et non dans le profil normal) */}
                <div className="col-span-full"><PublicAvatarPicker scope="anonymity" showRobots={false} isFounder={isFounder} /></div>

                {/* Galerie d'avatars simples de style robot/icône */}
                {PUBLIC_ROBOT_AVATARS.map((item) => {
                  const isSelected = editPublicAvatar === item.url;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`public-avatar-option-${item.id}`}
                      onClick={() => {
                        setEditPublicAvatar(item.url);
                        setPublicAvatarChangedInForm(true);
                        setSaveErrorMessage(null);
                      }}
                      className={`flex flex-col items-center gap-0.5 p-1.5 rounded-xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#D4AF37]/20 border-[#D4AF37] ring-1 ring-[#D4AF37]/50 shadow-xs'
                          : 'bg-gray-50 dark:bg-black/40 border-gray-200 dark:border-gray-800 hover:border-[#D4AF37]/50'
                      }`}
                      title={item.label}
                    >
                      <div className="relative w-8 h-8 rounded-full overflow-hidden bg-gray-900 border border-[#D4AF37]/40 flex items-center justify-center shrink-0">
                        <img
                          src={item.url}
                          alt={item.label}
                          className="w-full h-full object-cover"
                        />
                        {isSelected && (
                          <span className="absolute inset-0 bg-[#D4AF37]/35 flex items-center justify-center">
                            <Check className="w-3.5 h-3.5 text-[#D4AF37] stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <span className="text-[9px] font-bold text-gray-800 dark:text-gray-200 truncate w-full text-center leading-tight">
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {saveErrorMessage && (
                <div data-testid="public-avatar-error-banner" className="p-2.5 bg-red-500/10 border border-red-500/40 rounded-xl text-xs text-red-600 dark:text-red-400 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-500" />
                  <span>{saveErrorMessage}</span>
                </div>
              )}
            </div>

            </>)}
          </div>

          {/* Informations personnelles (privé) : toujours visibles, séparées du conteneur pliable des Veilleurs */}
          <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-[#D4AF37]/25 shadow-sm space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  Informations Personnelles (Privé)
                </span>
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                  Visible uniquement dans votre profil
                </span>
              </div>

              {/* Display Name */}
              <div>
                <label className="text-[11px] font-bold text-gray-700 dark:text-gray-300 block mb-1">
                  Nom Complet Affiché (Privé) *
                </label>
                <input
                  type="text"
                  required
                  maxLength={50}
                  placeholder="Ex: Koffi Diallo"
                  value={editName}
                  onChange={(e) => {
                    setEditName(e.target.value);
                    if (validationErrors.name) setValidationErrors(prev => ({ ...prev, name: '' }));
                  }}
                  className={`w-full p-3 rounded-xl bg-gray-50 dark:bg-black/50 border ${
                    validationErrors.name ? 'border-red-500' : 'border-gray-200 dark:border-gray-800'
                  } text-gray-900 dark:text-white focus:border-[#D4AF37] outline-none`}
                />
                {validationErrors.name && (
                  <span className="text-[10px] text-red-500 font-semibold block mt-1">{validationErrors.name}</span>
                )}
              </div>

              {/* Pseudo / First Name */}
              <div>
                <label className="text-[11px] font-bold text-gray-700 dark:text-gray-300 block mb-1">
                  Pseudonyme ou Prénom (Optionnel)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-3 text-gray-400 font-mono">@</span>
                  <input
                    type="text"
                    maxLength={30}
                    placeholder="koffi_protecteur"
                    value={editPseudo.replace(/^@/, '')}
                    onChange={(e) => {
                      setEditPseudo(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''));
                      if (validationErrors.pseudo) setValidationErrors(prev => ({ ...prev, pseudo: '' }));
                    }}
                    className={`w-full p-3 pl-8 rounded-xl bg-gray-50 dark:bg-black/50 border ${
                      validationErrors.pseudo ? 'border-red-500' : 'border-gray-200 dark:border-gray-800'
                    } text-gray-900 dark:text-white focus:border-[#D4AF37] outline-none font-mono text-xs`}
                  />
                </div>
                {validationErrors.pseudo && (
                  <span className="text-[10px] text-red-500 font-semibold block mt-1">{validationErrors.pseudo}</span>
                )}
              </div>

              {/* District & City Selectors (Grand Abidjan) */}
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-gray-700 dark:text-gray-300 block mb-1">
                      Commune (Optionnel)
                    </label>
                    <select
                      value={editCity}
                      onChange={(e) => {
                        const newCommune = e.target.value;
                        setEditCity(newCommune);
                        if (!newCommune) {
                          setEditDistrict('');
                        } else {
                          const avail = getQuartiersForCommune(newCommune);
                          if (avail.length > 0) {
                            setEditDistrict(avail[0]);
                          }
                        }
                        if (validationErrors.city) setValidationErrors(prev => ({ ...prev, city: '' }));
                        if (validationErrors.district) setValidationErrors(prev => ({ ...prev, district: '' }));
                      }}
                      className="w-full p-3 rounded-xl bg-gray-50 dark:bg-black/50 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white font-medium outline-none focus:border-[#D4AF37] min-h-[44px] cursor-pointer"
                    >
                      <option value="" className="bg-white dark:bg-gray-900 text-gray-900 dark:text-white">
                        Non renseigné (Position GPS réelle)
                      </option>
                      {ABIDJAN_COMMUNES.map((commune) => (
                        <option key={commune} value={commune} className="bg-white dark:bg-gray-900 text-gray-900 dark:text-white">
                          {commune}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-gray-700 dark:text-gray-300 block mb-1">
                      Quartier / Secteur (Optionnel)
                    </label>
                    <select
                      value={editDistrict}
                      disabled={!editCity}
                      onChange={(e) => {
                        setEditDistrict(e.target.value);
                        if (validationErrors.district) setValidationErrors(prev => ({ ...prev, district: '' }));
                      }}
                      className="w-full p-3 rounded-xl bg-gray-50 dark:bg-black/50 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white font-medium outline-none focus:border-[#D4AF37] min-h-[44px] cursor-pointer disabled:opacity-50"
                    >
                      <option value="" className="bg-white dark:bg-gray-900 text-gray-900 dark:text-white">
                        Non renseigné
                      </option>
                      {editCity && getQuartiersForCommune(editCity).map((q) => (
                        <option key={q} value={q} className="bg-white dark:bg-gray-900 text-gray-900 dark:text-white">
                          {q}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-gray-100 dark:bg-black/40 border border-gray-200 dark:border-gray-800 text-[11px] flex items-center justify-between">
                  <span className="text-gray-500 dark:text-gray-400 font-semibold">Territoire sélectionné :</span>
                  <span className="font-bold text-[#D4AF37]">
                    {editDistrict || editCity
                      ? [editDistrict, editCity].filter(Boolean).join(', ')
                      : resolvedProfileLocation}
                  </span>
                </div>
              </div>

              {/* Bio */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-gray-700 dark:text-gray-300">
                    Courte Présentation / Bio
                  </label>
                  <span className={`text-[10px] font-mono ${editBio.length > 150 ? 'text-amber-500 font-bold' : 'text-gray-400'}`}>
                    {editBio.length}/160
                  </span>
                </div>
                <textarea
                  rows={3}
                  maxLength={160}
                  placeholder="Ex: Citoyen engagé pour la vigilance et la sécurité de mon quartier..."
                  value={editBio}
                  onChange={(e) => {
                    setEditBio(e.target.value);
                    if (validationErrors.bio) setValidationErrors(prev => ({ ...prev, bio: '' }));
                  }}
                  className={`w-full p-3 rounded-xl bg-gray-50 dark:bg-black/50 border ${
                    validationErrors.bio ? 'border-red-500' : 'border-gray-200 dark:border-gray-800'
                  } text-gray-900 dark:text-white focus:border-[#D4AF37] outline-none resize-none leading-relaxed`}
                />
                {validationErrors.bio && (
                  <span className="text-[10px] text-red-500 font-semibold block mt-1">{validationErrors.bio}</span>
                )}
              </div>

            </div>
          </div>

          <EmergencyContactsCard />

          {/* 3. Private Contact & Notifications */}
          <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-[#D4AF37]/25 shadow-sm space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-gray-900 dark:text-[#D4AF37] uppercase tracking-wider flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>Données Privées & Sécurité</span>
              </h3>
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" />
                Confidentiel
              </span>
            </div>

            <div className="space-y-3">
              <div className="hidden">
                <label className="text-[11px] font-bold text-gray-700 dark:text-gray-300 block mb-1">
                  Téléphone d'Urgence (Privé)
                </label>
                <input
                  type="tel"
                  placeholder="+225 07 00 00 00 00"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full p-3 rounded-xl bg-gray-50 dark:bg-black/50 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white placeholder-gray-400 focus:border-[#D4AF37] outline-none"
                />
                <span className="text-[10px] text-gray-400 block mt-1">
                  Utilisé exclusivement pour le relai d'urgence SOS et non exposé publiquement.
                </span>
              </div>

              {activeLanguages.length > 1 && (
                <div>
                  <label className="text-[11px] font-bold text-gray-700 dark:text-gray-300 block mb-1">
                    Langue de l'Application
                  </label>
                  <select
                    value={resolvedUserLang}
                    onChange={(e) => setEditLanguage(e.target.value)}
                    className="w-full p-3 rounded-xl bg-gray-50 dark:bg-black/50 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white font-medium outline-none cursor-pointer"
                  >
                    {activeLanguages.map((lang) => (
                      <option key={lang.code} value={lang.code}>
                        {lang.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* 4. Protected Fields (Read-only sovereign metrics) */}
          <div className="p-4 sm:p-5 rounded-3xl bg-amber-500/5 dark:bg-[#15120A] border border-amber-500/20 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-amber-700 dark:text-[#D4AF37] uppercase tracking-wider flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>Champs Protégés (Sécurité Souveraine)</span>
              </h3>
              <span className="text-[10px] text-amber-600 dark:text-amber-400 font-mono flex items-center gap-1">
                <Lock className="w-3 h-3" /> Verrouillé
              </span>
            </div>
            <p className="text-[11px] text-gray-600 dark:text-gray-400 leading-relaxed">
              Le rôle, le score de confiance et les privilèges administrateur / fondateur ne peuvent pas être modifiés manuellement pour garantir l'intégrité de la plateforme.
            </p>
            <div className="grid grid-cols-2 gap-2 text-xs pt-1">
              <div className="p-2.5 rounded-xl bg-white/60 dark:bg-black/30 border border-gray-200 dark:border-gray-800">
                <span className="text-[10px] text-gray-400 block">Rôle / Titre</span>
                <span className="font-bold text-gray-800 dark:text-gray-200">
                  {userStatusLabel}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-white/60 dark:bg-black/30 border border-gray-200 dark:border-gray-800">
                <span className="text-[10px] text-gray-400 block">Score de Confiance</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">{isFounder ? `${user.trustScore ?? 99} / 100` : (citizenReliabilityScore !== null ? `${citizenReliabilityScore} / 100` : 'En calcul')}</span>
              </div>
            </div>
          </div>

          <AvatarDisplayChoice />

          {/* Error Banner above Action Buttons */}
          {saveErrorMessage && (
            <div data-testid="profile-save-error-footer" className="p-3 bg-red-500/10 border border-red-500/40 rounded-xl text-xs text-red-600 dark:text-red-400 font-bold flex items-center justify-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-500" />
              <span>{saveErrorMessage}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => setViewingEditProfile(false)}
              className="flex-1 py-3.5 rounded-2xl bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 font-bold transition-all min-h-[44px]"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="flex-1 py-3.5 rounded-2xl bg-[#D4AF37] hover:bg-[#E6C65A] text-black font-black shadow-lg active:scale-98 transition-all flex items-center justify-center gap-2 min-h-[44px] disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                  <span>Enregistrement...</span>
                </>
              ) : (
                <span>Enregistrer</span>
              )}
            </button>
          </div>

        </form>

        {/* Boutique d'avatars Modal */}
      <AvatarShopModal
          isOpen={showAvatarShopModal && !isAvatarShopDeactivatedOrHidden}
          onClose={() => setShowAvatarShopModal(false)}
          currentUserId={user.id}
          isFounder={isFounder}
          userAvatarUrl={editAvatar || user.avatar}
          currentFrameId={user.avatarFrameId}
          currentAuraId={user.avatarAuraId}
          currentAccessoryId={user.avatarAccessoryId}
        />

        {/* Modal Numéros de Veilleur d'Exception (prioritaire directement sur la page Modifier mon Profil) */}
        {showCustomWatcherNumbers && (
          <CustomWatcherNumberModal
            isOpen={isWatcherNumberModalOpen}
            onClose={() => setIsWatcherNumberModalOpen(false)}
            currentUser={user}
            onPublicPseudoUpdated={(newPseudo) => {
              setPurchasedPublicPseudo(newPseudo);
              if (onUserDataChanged) onUserDataChanged();
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="w-full pb-[calc(var(--afrisos-bottom-nav-h,0px)+env(safe-area-inset-bottom,0px)+24px)] space-y-4 animate-in fade-in duration-200">
      
      {/* Top Header with Android-First Back Button */}
      {onBack && (
        <PageHeader
          title="Mon Profil"
          subtitle="Identité citoyenne, rôles & sécurisation"
          icon={UserCheck}
          onBack={onBack}
        />
      )}

      {/* 0. Progressive Profile Completion Banner (if bio or pseudo is empty) */}
      {isProfileIncomplete && (
        <div className="p-3.5 sm:p-4 rounded-2xl bg-amber-500/10 dark:bg-amber-500/15 border border-amber-500/30 flex items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 shrink-0">
              <Edit3 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h4 className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-wider">
                Complétez votre profil citoyen
              </h4>
              <p className="text-[10px] text-gray-600 dark:text-gray-300 truncate">
                Ajoutez un pseudonyme et une bio pour personnaliser votre identité.
              </p>
            </div>
          </div>
          <button
            onClick={handleOpenEditProfile}
            className="px-3 py-1.5 rounded-xl bg-[#D4AF37] text-black font-black text-xs shrink-0 hover:bg-[#E6C65A] shadow-sm transition-all"
          >
            Compléter
          </button>
        </div>
      )}

      {/* 1. Main Profile Banner Card (QUI JE SUIS, BIO & MON SCORE DE CONFIANCE) */}
      <div
        className="p-5 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-[#D4AF37]/35 shadow-xl space-y-4 relative overflow-hidden"
        style={equippedAmbiance?.value ? { borderColor: equippedAmbiance.value, borderWidth: 2 } : undefined}
      >
        {equippedBanner && <FlagWaveBanner testId="equipped-banner" background={equippedBanner} height={56} className="-mx-5 -mt-5" />}
        {equippedAmbiance?.emoji && <span aria-hidden className="afri-ambiance-float absolute right-3 top-4 text-2xl opacity-80 pointer-events-none">{equippedAmbiance.emoji}</span>}
        
        {/* Background Decorative Shield */}
        <ShieldCheck className="absolute -right-6 -bottom-6 w-32 h-32 text-[#D4AF37]/5 pointer-events-none" />

        {/* Identity Row */}
        <div className="flex items-start gap-4">
          <div className="relative shrink-0">
            <UserAvatar 
              user={user}
              src={effectivePrivateAvatar} 
              name={user.name}
              frameId={user.avatarFrameId} 
              auraId={user.avatarAuraId}
              accessoryId={user.avatarAccessoryId}
              size={72}
            />
            <span className="absolute bottom-0 right-0 bg-[#D4AF37] text-black text-[9px] font-black px-1.5 py-0.5 rounded-full border border-black shadow z-30">
              {user.displayRole === 'FOUNDER' || (user as any).isFounder
                ? 'Fondateur'
                : user.displayRole === 'COFOUNDER'
                ? 'Cofondateur'
                : userStatusLabel}
            </span>
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h1 className="text-base font-black text-gray-900 dark:text-white font-serif truncate" style={equippedNameColor ? { color: equippedNameColor } : undefined}>
                {user.name}
              </h1>
              {sentinelPass.active && (
                <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-500 to-yellow-400 text-black text-[8px] font-black uppercase shadow-sm flex items-center gap-1">
                  <ShieldCheck className="w-2.5 h-2.5" /> Pass Sentinelle
                </span>
              )}
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/25 shrink-0">
                {isGuest ? 'Mode Invité' : `${user.points} XP`}
              </span>
            </div>

            {equippedTitle && (
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#8A6A12] dark:text-[#D4AF37] mt-0.5">{equippedTitle}</p>
            )}

            {/* Pseudonym */}
            {user.pseudo && (
              <p className="text-[11px] font-mono font-bold text-gray-500 dark:text-gray-400 mt-0.5">
                @{user.pseudo}
              </p>
            )}

            {/* Status / Level */}
            <p className="text-xs text-[#D4AF37] font-bold mt-0.5 flex items-center gap-1">
              <ShieldIcon className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span className="truncate">
                {isGuest 
                  ? 'Utilisateur non connecté' 
                  : user.displayRole === 'FOUNDER' || (user as any).isFounder
                  ? '👑 Fondateur Suprême'
                  : user.displayRole === 'COFOUNDER' 
                  ? '👑 Cofondateur' 
                  : userStatusLabel}
              </span>
            </p>

            {/* Location */}
            <p className="text-[11px] text-gray-500 dark:text-gray-400 flex items-center gap-1 mt-0.5">
              <MapPin className="w-3.5 h-3.5 text-gray-400 dark:text-[#8C867E] shrink-0" />
              <span data-testid="profile-location-text" className="truncate">{resolvedProfileLocation}</span>
            </p>

            {/* Live Synced Avatar Tokens Badge - Disparaît complètement si avatar_shop ou wallet est non actif/visible */}
            {!isGuest && isAvatarShopActiveAndVisible && showWallet && (
              <div className="flex items-center gap-2 mt-1.5 pt-1.5 border-t border-gray-100 dark:border-gray-800">
                <button
                  type="button"
                  onClick={onOpenWallet}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 border border-[#D4AF37]/35 text-[#8A6A12] dark:text-[#FFE58F] font-mono font-bold text-[10.5px] transition-all cursor-pointer shadow-2xs active:scale-95"
                  title="Voir le solde de la sacoche dans le Wallet"
                >
                  <Coins className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>🪙 {userTokenBalance.toLocaleString('fr-FR')} Jetons Avatars</span>
                </button>
              </div>
            )}
            {/* Solde visible même si le Wallet est éteint : consultable, mais pas utilisable */}
            {!isGuest && !(isAvatarShopActiveAndVisible && showWallet) && userTokenBalance > 0 && (
              <div className="flex items-center gap-2 mt-1.5 pt-1.5 border-t border-gray-100 dark:border-gray-800">
                <div
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 text-[#8A6A12] dark:text-[#FFE58F] font-mono font-bold text-[10.5px]"
                  title="Tes jetons sont gardés. Ils seront utilisables à l'ouverture du Wallet."
                  data-testid="profile-token-balance-locked"
                >
                  <Coins className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>🪙 {userTokenBalance.toLocaleString('fr-FR')} jetons · bientôt utilisables</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bio Quotation */}
        {user.bio ? (
          <div className="p-3 rounded-2xl bg-[#F7F4EC] dark:bg-[#0E0E0E] border border-gray-200 dark:border-gray-850">
            <p className="text-xs text-gray-700 dark:text-gray-300 italic leading-relaxed">
              « {user.bio} »
            </p>
          </div>
        ) : !isGuest && (
          <div className="p-2.5 rounded-2xl bg-gray-50 dark:bg-black/40 border border-dashed border-gray-300 dark:border-gray-800 text-center">
            <p className="text-[11px] text-gray-400">
              Aucune bio renseignée.{' '}
              <button onClick={handleOpenEditProfile} className="text-[#D4AF37] font-bold hover:underline">
                Ajouter une bio
              </button>
            </p>
          </div>
        )}

        {/* Trust Score & Reputational Gauge */}
        {isGuest ? (
          <div className="p-4 rounded-2xl bg-gray-50 dark:bg-[#0E0E0E] border border-[#D4AF37]/25 space-y-3">
            {authError && (
              <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-700 dark:text-red-300 text-xs font-bold flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
                <span>{authError}</span>
              </div>
            )}
            <p className="text-xs text-gray-700 dark:text-gray-300 leading-relaxed">
              Connectez-vous avec votre compte Google ou Apple pour enregistrer vos signalements d'incidents, cumuler des points de fidélité et débloquer vos distinctions de sécurité.
            </p>
            <div className="space-y-2">
              <button
                onClick={signInWithGoogle}
                className="w-full py-3 px-4 rounded-xl bg-white hover:bg-gray-50 text-gray-900 font-extrabold text-xs flex items-center justify-center gap-2 shadow-md transition-all active:scale-98 min-h-[44px] border border-gray-200 cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
                <span>Se connecter avec Google</span>
              </button>

              <button
                type="button"
                onClick={isAppleDisabled ? undefined : signInWithApple}
                disabled={isAppleDisabled}
                className={`btn-apple w-full py-3 px-4 rounded-xl font-extrabold text-xs flex items-center justify-center gap-2 shadow-md transition-all active:scale-98 min-h-[44px] ${
                  isAppleDisabled 
                    ? 'opacity-60 cursor-not-allowed bg-gray-200 dark:bg-gray-800 text-gray-500 shadow-none' 
                    : 'cursor-pointer'
                }`}
              >
                <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24">
                  <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.82 5.08c.67-.82 1.12-1.96.99-3.1-.97.04-2.16.65-2.85 1.47-.62.72-1.16 1.88-1 3.01 1.09.08 2.19-.56 2.86-1.38z"/>
                </svg>
                <span>{isAppleDisabled ? 'Apple (Bientôt disponible)' : 'Se connecter avec Apple'}</span>
              </button>

              <button
                type="button"
                disabled={isEmailDisabled}
                onClick={isEmailDisabled ? undefined : () => triggerAuthRequiredModal("Connexion avec e-mail et mot de passe")}
                className={`w-full py-3 px-4 rounded-xl font-extrabold text-xs flex items-center justify-center gap-2 shadow-sm transition-all active:scale-98 min-h-[44px] ${
                  isEmailDisabled
                    ? 'opacity-60 cursor-not-allowed bg-gray-200 dark:bg-gray-800 text-gray-500 shadow-none'
                    : 'bg-[#F4EFE6] dark:bg-stone-800/80 hover:bg-[#EBE4D8] dark:hover:bg-stone-700/80 text-gray-900 dark:text-white border border-[#D4AF37]/50 cursor-pointer'
                }`}
              >
                <Mail className={`w-4 h-4 ${isEmailDisabled ? 'opacity-30' : 'text-[#A98720] dark:text-[#D4AF37]'}`} />
                <span>{isEmailDisabled ? 'E-mail (Indisponible)' : 'Se connecter avec e-mail et mot de passe'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="p-4 rounded-2xl bg-gray-50 dark:bg-black/50 border border-gray-200 dark:border-gray-800 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-gray-800 dark:text-gray-200 flex items-center gap-1">
                Score de Confiance Communautaire
                <InfoBubble variant="icon" title="Deux notes différentes" long>
                  <p><b>Confiance communautaire (en %)</b> : la part de tes signalements que d'autres citoyens ont confirmés. 7 confirmés sur 10 = 70 %.</p>
                  <p><b>Indice de fiabilité (sur 100)</b> : une note qui part de 50 et monte quand tes signalements sont confirmés par des citoyens présents sur place, et baisse quand ils sont contestés ou jugés faux. Calculée sur les 90 derniers jours, elle ne bouge pas de plus de 10 points par jour.</p>
                  <p>Les votes faits de chez soi, sans être sur place, ne comptent pas dans ces deux notes.</p>
                </InfoBubble>
              </span>
              <span className="font-black text-emerald-600 dark:text-emerald-400 font-mono text-sm">
                {isFounder ? '99 %' : (communityPctOwn !== null ? `${communityPctOwn} %` : 'Pas encore calculé')}
              </span>
            </div>

            {/* Progress bar */}
            <div className="w-full h-2.5 rounded-full bg-gray-200 dark:bg-gray-800 overflow-hidden p-0.5 border border-gray-300 dark:border-gray-700/50">
              <div 
                className="h-full rounded-full bg-gradient-to-r from-[#A98720] via-[#D4AF37] to-emerald-400 transition-all duration-500"
                style={{ width: `${isFounder ? 99 : Math.max(0, Math.min(100, communityPctOwn ?? 0))}%` }}
              />
            </div>

            <p className="text-[10px] text-gray-500 dark:text-gray-400 flex items-center gap-1.5 pt-0.5 leading-normal">
              <Info className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
              <span>{isFounder ? 'Compte Fondateur.' : (citizenTrustCounts && citizenTrustCounts.reports ? `${citizenTrustCounts.confirmed} signalement(s) confirmé(s) par d'autres citoyens sur ${citizenTrustCounts.reports}.` : 'Part de vos signalements confirmés par d\'autres citoyens.')}</span>
            </p>

            <p
              data-testid="profile-reliability-index"
              className="text-[11px] text-gray-500 dark:text-gray-400 font-mono pt-1 border-t border-gray-200/60 dark:border-gray-800/60"
            >
              Indice de fiabilité : {isFounder ? '99/100' : (citizenReliabilityScore !== null ? `${citizenReliabilityScore}/100` : 'Pas encore calculé')}
            </p>
          </div>
        )}

        {/* Edit Profile Trigger Button */}
        {!isGuest && (
          <button
            type="button"
            onClick={handleOpenEditProfile}
            className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-[#D4AF37] hover:brightness-110 text-black font-extrabold text-xs transition-all flex items-center justify-center gap-2 min-h-[44px] shadow-md cursor-pointer"
          >
            <Camera className="w-4 h-4 stroke-[2.5]" />
            <span>Modifier mes informations de profil</span>
          </button>
        )}

      </div>

        {/* Digital Sentinel Card (Pass Sentinelle Advantage) */}
        {sentinelPass.active && (
          <div className="p-4 rounded-3xl bg-gradient-to-br from-[#1A160A] via-[#0E0E0E] to-[#121008] border border-[#D4AF37]/50 shadow-2xl relative overflow-hidden group">
            <div className="absolute top-0 right-0 w-32 h-32 bg-[#D4AF37]/10 rounded-full blur-3xl pointer-events-none group-hover:scale-150 transition-transform duration-700" />
            
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-[#D4AF37]/20 text-[#D4AF37]">
                  <Crown className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-xs font-black text-[#D4AF37] uppercase tracking-wider font-mono">Carte Sentinelle Numérique</h3>
                  <p className="text-[9px] text-gray-400 uppercase font-bold tracking-widest">ID Certifié AfriSOS</p>
                </div>
              </div>
              <div className="w-12 h-12 bg-white p-1 rounded-lg shadow-inner">
                <img 
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(window.location.origin + '/verify-pass?uid=' + user.id)}`} 
                  alt="QR Code de vérification" 
                  className="w-full h-full"
                />
              </div>
            </div>

            <div className="space-y-3 relative z-10">
              <div className="flex justify-between items-end border-b border-white/10 pb-2">
                <div>
                  <span className="text-[8px] text-gray-500 dark:text-gray-400 uppercase font-black block">Titulaire du Pass</span>
                  <span className="text-sm font-serif font-black text-white">{user.name}</span>
                </div>
                <div className="text-right">
                  <span className="text-[8px] text-gray-500 dark:text-gray-400 uppercase font-black block">Statut</span>
                  <span className="text-[10px] font-black text-emerald-400 uppercase">Vérifié & Actif</span>
                </div>
              </div>

              <div className="flex justify-between items-center text-[10px]">
                <div className="flex items-center gap-1.5 text-gray-400">
                  <Clock className="w-3 h-3" />
                  <span>Expire le : {sentinelPass.expiresAt ? new Date(sentinelPass.expiresAt).toLocaleDateString('fr-FR') : 'N/A'}</span>
                </div>
                <div className="px-2 py-0.5 rounded bg-[#D4AF37]/20 text-[#D4AF37] font-mono font-bold">
                  S-PASS-{user.id.slice(-6).toUpperCase()}
                </div>
              </div>
            </div>
            
            <div className="mt-4 pt-3 border-t border-white/5 flex items-center gap-2">
              <div className="flex -space-x-1.5">
                {[1,2,3].map(i => (
                  <div key={i} className="w-4 h-4 rounded-full bg-[#D4AF37]/30 border border-[#D4AF37]/50 flex items-center justify-center">
                    <Check className="w-2.5 h-2.5 text-[#D4AF37]" />
                  </div>
                ))}
              </div>
              <span className="text-[9px] text-gray-500 dark:text-gray-400 font-bold uppercase tracking-wider">Avantages de zone activés</span>
            </div>
          </div>
        )}

      {/* 2. SÉCURITÉ DU COMPTE : INFORMATIONS PUBLIQUES VS PRIVÉES */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-gray-800/85 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-850 pb-3">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#D4AF37]" />
            <h2 className="text-xs font-black uppercase text-gray-900 dark:text-white tracking-wider font-serif">
              Sécurité & Confidentialité Du Compte
            </h2>
          </div>
          <span className="text-[10px] font-mono text-emerald-500 font-bold bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
            PROTECTION ACTIVE
          </span>
        </div>

        {/* Family Circle Quick Access Button */}
        {showFamily && onOpenFamily && (
          <button
            type="button"
            onClick={onOpenFamily}
            className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-amber-500/15 via-[#D4AF37]/10 to-amber-500/5 border border-[#D4AF37]/40 text-[#D4AF37] font-extrabold text-xs flex items-center justify-between shadow-md hover:bg-[#D4AF37]/20 transition-all group min-h-[44px]"
          >
            <div className="flex items-center gap-2.5">
              <Users className="w-4 h-4 text-[#D4AF37]" />
              <div className="text-left">
                <span className="block font-black font-serif text-gray-900 dark:text-white">AfriSOS Family &amp; Sécurité Proche</span>
                <span className="text-[10px] font-normal text-gray-500 dark:text-gray-400">Gérer votre cercle de confiance et géolocalisation</span>
              </div>
            </div>
            <span className="text-[11px] font-mono font-bold px-2.5 py-1 rounded-xl bg-[#D4AF37] text-black shrink-0">
              Ouvrir &gt;
            </span>
          </button>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          
          {/* Public Info Box */}
          <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-gray-800/80 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono font-bold text-[#D4AF37] uppercase flex items-center gap-1">
                <Eye className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>INFORMATIONS PUBLIQUES</span>
              </span>
              <span className="text-[9px] text-gray-400 font-mono">Visibles par la communauté</span>
            </div>

            <div className="space-y-1.5 pt-1 text-[11px]">
              <div className="flex justify-between items-center">
                <span className="text-gray-500 dark:text-gray-400">Pseudonyme :</span>
                <span className="font-mono font-bold text-gray-900 dark:text-white">@{user.pseudo || 'citoyen'}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-500 dark:text-gray-400">Territoire :</span>
                <span data-testid="profile-public-territory" className="font-bold text-gray-900 dark:text-white">{resolvedProfileLocation}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-500 dark:text-gray-400">Statut Réseau :</span>
                <span className="font-bold text-emerald-500">{(user.sentinelStatus as string) === 'APPROVED' ? 'Sentinelle Officielle' : 'Citoyen Vigile'}</span>
              </div>
            </div>
          </div>

          {/* Private Info Box */}
          {showAccountSettings && (
            <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-gray-800/80 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono font-bold text-emerald-500 uppercase flex items-center gap-1">
                <Lock className="w-3.5 h-3.5 text-emerald-500" />
                <span>INFORMATIONS PRIVÉES</span>
              </span>
              <span className="text-[9px] text-emerald-500/80 font-mono">Strictement confidentiel</span>
            </div>

            <div className="space-y-1.5 pt-1 text-[11px]">
              <div className="flex justify-between items-center">
                <span className="text-gray-500 dark:text-gray-400 flex items-center gap-1">
                  <Mail className="w-3 h-3 text-gray-400" />
                  <span>Email :</span>
                </span>
                <span className="font-mono text-gray-900 dark:text-white truncate max-w-[150px]">{user.email || 'Protéger (Google Auth)'}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-500 dark:text-gray-400 flex items-center gap-1">
                  <Phone className="w-3 h-3 text-gray-400" />
                  <span>Téléphone :</span>
                </span>
                <span className="font-mono text-gray-900 dark:text-white">{linkedInfo?.linked ? `Vérifié ••• ${linkedInfo.phoneLast3 || ''}` : ((user as any).phone || 'Non vérifié')}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-500 dark:text-gray-400 flex items-center gap-1">
                  <UserCheck className="w-3 h-3 text-emerald-500" />
                  <span>Vérification :</span>
                </span>
                <span className="font-bold text-emerald-500">Compte Sécurisé</span>
              </div>
            </div>
          </div>
          )}

          {/* Minimal Phone Link Block */}
          {(smsUssdEnabled || isFounder || (systemConfig as any)?.phoneLinkEnabled === true) && (
            <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-[#D4AF37]/30 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-900 dark:text-[#D4AF37] uppercase tracking-wider flex items-center gap-1.5">
                  <Phone className="w-4 h-4 text-[#D4AF37]" />
                  <span>Liaison Téléphone / USSD</span>
                </span>
                {linkedInfo?.linked ? (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-500 font-bold">
                    lié ••• {linkedInfo.phoneLast3 || '123'}
                  </span>
                ) : (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-gray-500/10 text-gray-400 font-bold">
                    Non lié
                  </span>
                )}
              </div>

              {linkedInfo?.linked ? (
                <div className="space-y-2">
                  <p className="text-xs text-gray-600 dark:text-gray-300">
                    Votre compte est lié au numéro se terminant par <strong className="text-emerald-500">••• {linkedInfo.phoneLast3 || '123'}</strong>.
                  </p>
                  {unlinkStep === 0 && (
                    <button
                      type="button"
                      onClick={() => setUnlinkStep(1)}
                      className="w-full py-2.5 rounded-xl bg-red-700 hover:bg-red-800 !text-white font-bold text-xs transition-all min-h-[44px] cursor-pointer"
                    >
                      Délier le numéro
                    </button>
                  )}
                  {unlinkStep === 1 && (
                    <div className="space-y-2">
                      <p className="text-xs text-gray-600 dark:text-gray-300">Veux-tu vraiment délier ce numéro ? Il ne pourra plus jamais être utilisé sur un autre compte.</p>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => setUnlinkStep(2)} className="flex-1 py-2.5 rounded-xl bg-red-700 hover:bg-red-800 !text-white font-bold text-xs min-h-[44px] cursor-pointer">Oui, délier</button>
                        <button type="button" onClick={() => setUnlinkStep(0)} className="flex-1 py-2.5 rounded-xl bg-gray-200 dark:bg-gray-800 text-gray-800 dark:text-gray-100 font-bold text-xs min-h-[44px] cursor-pointer">Annuler</button>
                      </div>
                    </div>
                  )}
                  {unlinkStep === 2 && (
                    <div className="space-y-2">
                      <p className="text-xs text-gray-600 dark:text-gray-300">Par sécurité, retape ton numéro : nous t'envoyons un code par SMS.</p>
                      <input
                        type="tel"
                        value={unlinkPhone}
                        onChange={(e) => setUnlinkPhone(e.target.value)}
                        placeholder="Ton numéro (ex: 07 00 00 00 00)"
                        className="w-full p-3 rounded-xl bg-gray-50 dark:bg-black/50 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white outline-none focus:border-[#D4AF37] text-xs"
                      />
                      {!unlinkCodeSent ? (
                        <button type="button" onClick={handleUnlinkSendCode} disabled={!unlinkPhone.trim()} className="w-full py-2.5 rounded-xl bg-[#D4AF37] text-black font-bold text-xs min-h-[44px] cursor-pointer disabled:opacity-50">Envoyer le code par SMS</button>
                      ) : (
                        <>
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            value={unlinkCode}
                            onChange={(e) => setUnlinkCode(e.target.value.replace(/\D/g, ''))}
                            placeholder="Code à 6 chiffres"
                            className="w-full p-3 rounded-xl bg-gray-50 dark:bg-black/50 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white outline-none focus:border-[#D4AF37] text-xs tracking-widest"
                          />
                          <button type="button" onClick={handleLinkUnlink} disabled={unlinkCode.length !== 6} className="w-full py-2.5 rounded-xl bg-red-700 hover:bg-red-800 !text-white font-bold text-xs min-h-[44px] cursor-pointer disabled:opacity-50">Confirmer le déliage</button>
                        </>
                      )}
                      <button type="button" onClick={() => { setUnlinkStep(0); setUnlinkCodeSent(false); setUnlinkCode(''); }} className="w-full py-2 text-[11px] text-gray-500 underline cursor-pointer">Annuler</button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5 text-xs">
                  <input
                    type="text"
                    placeholder="Numéro avec +225 (ex : +2250701020304)"
                    value={linkPhone}
                    onChange={(e) => setLinkPhone(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleLinkRequest}
                    className="w-full py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E6C65A] text-black font-black text-xs transition-all min-h-[44px] cursor-pointer"
                  >
                    Demander le code de liaison
                  </button>

                  <input
                    type="text"
                    placeholder="Code OTP (6 chiffres)"
                    value={linkOtp}
                    onChange={(e) => setLinkOtp(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleLinkVerify}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-all min-h-[44px] cursor-pointer"
                  >
                    Vérifier & Lier
                  </button>
                </div>
              )}

              {linkMessage && (
                <p className="text-xs text-amber-800 dark:text-amber-300 font-bold mt-1">{linkMessage}</p>
              )}
            </div>
          )}

          {/* Compte créé avec un numéro : proposer de lier un e-mail / Gmail (autres portes d'entrée) */}
          {(isFounder || (systemConfig as any)?.phoneLinkEnabled === true) && firebaseUser && !firebaseUser.email && !getAccountPasswordInfo(firebaseUser).hasGoogle && (
            <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-[#D4AF37]/30 space-y-3">
              <span className="text-xs font-bold text-gray-900 dark:text-[#D4AF37] uppercase tracking-wider">Lier mon e-mail / Gmail</span>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">Ton compte a été créé avec ton numéro. Ajoute un e-mail ou ton Gmail pour avoir plusieurs portes d'entrée.</p>
              <button
                type="button"
                onClick={async () => {
                  try { await linkGoogleToCurrentAccount(); setLinkMessage('Gmail lié à ton compte.'); }
                  catch (e: any) { setLinkMessage(translatePasswordError(e)); }
                }}
                className="w-full py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E6C65A] text-black font-black text-xs min-h-[44px] cursor-pointer"
              >
                Lier mon Gmail
              </button>
              <AccountPasswordSection />
            </div>
          )}

        </div>

        {/* Logout & Account Actions */}
        {!isGuest && (
          <div className="pt-2 border-t border-gray-100 dark:border-gray-800 space-y-2">
            <button
              type="button"
              onClick={() => signOutUser()}
              className="w-full py-3 px-4 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs flex items-center justify-center gap-2 transition-all min-h-[44px] shadow-sm cursor-pointer"
            >
              <LogOut className="w-4 h-4 text-white" />
              <span>Se déconnecter de la session</span>
            </button>

            <button
              type="button"
              data-testid="profile-export-data-btn"
              onClick={async () => {
                setExportMsg('Préparation…');
                try {
                  const { downloadMyData } = await import('../../services/accountExportService');
                  await downloadMyData();
                  setExportMsg('Fichier téléchargé.');
                } catch (e: any) {
                  setExportMsg(e?.message || 'Export impossible pour le moment.');
                }
              }}
              className="w-full py-3 px-4 rounded-2xl bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 border border-[#D4AF37]/40 text-[#8A6A12] dark:text-[#D4AF37] font-extrabold text-xs flex items-center justify-center gap-2 min-h-[44px] cursor-pointer"
            >
              <span>Exporter mes données</span>
            </button>
            {exportMsg && <p className="text-[11px] text-center text-gray-600 dark:text-gray-300">{exportMsg}</p>}

            {founderAccountProtected ? (
              <p data-testid="founder-delete-blocked" className="w-full py-3 px-4 rounded-2xl border border-[#D4AF37]/40 text-[11px] text-center text-[#D4AF37] font-bold">
                🔒 Le compte Fondateur est protégé : il ne peut jamais être supprimé.
              </p>
            ) : (
            <button
              type="button"
              onClick={() => {
                setDeleteError(null);
                setDeleteConfirmText('');
                setShowDeleteAccountModal(true);
              }}
              className="btn-delete-account w-full py-3 px-4 rounded-2xl bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-900/60 border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300 font-extrabold text-xs flex items-center justify-center gap-2 transition-all min-h-[44px] shadow-xs cursor-pointer"
            >
              <Trash2 className="w-4 h-4 shrink-0 text-red-700 dark:text-red-300" />
              <span className="text-red-700 dark:text-red-300 font-extrabold">Supprimer mon compte</span>
            </button>
            )}
          </div>
        )}
      </div>

      {/* 3. Navigation Tabs */}
      <div className="flex p-1 rounded-2xl bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-gray-800 text-xs overflow-x-auto no-scrollbar shadow-sm">
        {[
          { id: 'overview', label: 'Aperçu', visible: true },
          { id: 'badges', label: 'Badges', visible: showProgression },
          { id: 'favorites', label: 'Favoris', visible: showFavorites },
          { id: 'leaderboard', label: 'Classement', visible: showProgression },
          { id: 'sentinel_space', label: 'Sentinelle', visible: showSentinel && isSentinelActive },
          { id: 'official', label: 'Officiel', visible: showSentinel }
        ].filter(tab => tab.visible).map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`flex-1 min-w-[70px] py-2.5 rounded-xl font-black transition-all text-center whitespace-nowrap text-[11px] min-h-[44px] ${
              activeTab === tab.id 
                ? 'bg-[#D4AF37] text-black shadow-md' 
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Overview */}
      {activeTab === 'overview' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          
          {/* Stats Grid */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-gray-800 text-center shadow-sm">
              <span className="text-xl font-black text-gray-900 dark:text-white font-mono block leading-none mb-1">{Math.max(user.totalReports || 0, myPubsCount)}</span>
              <span className="text-[10px] text-gray-500 dark:text-gray-400 uppercase tracking-wider font-semibold block">Signalements</span>
            </div>

            <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-gray-800 text-center shadow-sm">
              <span className="text-xl font-black text-[#D4AF37] font-mono block leading-none mb-1">{user.totalConfirmations || 0}</span>
              <span className="text-[10px] text-gray-500 dark:text-gray-400 uppercase tracking-wider font-semibold block">Confirmations</span>
            </div>

            <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-gray-800 text-center shadow-sm">
              <span className="text-xl font-black text-emerald-600 dark:text-emerald-400 font-mono block leading-none mb-1">{user.usefulIncidentsCount || 0}</span>
              <span className="text-[10px] text-gray-500 dark:text-gray-400 uppercase tracking-wider font-semibold block">Utiles</span>
            </div>
          </div>

          {/* Roue à jetons : visible seulement si le Fondateur l'a activée */}
          {showWheelShortcut && (
            <button
              type="button"
              onClick={() => setShowWheelModal(true)}
              className="w-full p-4 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-[#D4AF37]/30 hover:border-[#D4AF37] shadow-sm flex items-center justify-between gap-3 transition-all active:scale-98 min-h-[48px]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center text-lg shrink-0">🎡</div>
                <div className="text-left min-w-0">
                  <span className="text-xs font-bold text-gray-900 dark:text-white truncate block">Roue à jetons</span>
                  <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate mt-0.5">Ton bonus en jetons (CGU)</p>
                </div>
              </div>
              <span className="text-gray-400 text-sm shrink-0">›</span>
            </button>
          )}

          {/* Grande boutique : une seule porte vers Avatars / Style / Raphaël (visible seulement si le Fondateur l'a activée) */}
          {showMainShop && (
            <button
              type="button"
              data-testid="open-grande-boutique"
              onClick={() => setShowMainShopModal(true)}
              className="w-full p-4 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-[#D4AF37]/50 hover:border-[#D4AF37] shadow-sm flex items-center justify-between gap-3 cursor-pointer min-h-[44px]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center text-lg shrink-0">🛍️</div>
                <div className="text-left min-w-0">
                  <span className="text-xs font-bold text-gray-900 dark:text-white truncate block">Boutique</span>
                  <p className="text-[10px] text-[#57524D] dark:text-[#CBD5E1] truncate mt-0.5">Avatars, style, Raphaël : tout au même endroit</p>
                </div>
              </div>
              <span className="text-gray-500 text-sm shrink-0">›</span>
            </button>
          )}

          {/* Boutique de style (jetons) : visible seulement si le Fondateur l'a activée */}
          {showStyleShopShortcut && (
            <button
              type="button"
              onClick={() => setShowStyleShopModal(true)}
              className="w-full p-4 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-[#D4AF37]/30 hover:border-[#D4AF37] shadow-sm flex items-center justify-between gap-3 transition-all active:scale-98 min-h-[48px]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center text-lg shrink-0">🎨</div>
                <div className="text-left min-w-0">
                  <span className="text-xs font-bold text-gray-900 dark:text-white truncate block">Boutique de style</span>
                  <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate mt-0.5">Couleurs, bannières, titres, voix de Raphaël</p>
                </div>
              </div>
              <span className="text-gray-400 text-sm shrink-0">›</span>
            </button>
          )}

          {/* Parrainage : carte directe (code + partage), visible seulement si le Fondateur l'a activée */}
          {showReferralShortcut && <ReferralCard onOpenMore={onOpenCommunityTrust} />}

          {/* Point d'accès direct vers Mes Publications */}
          {showMyPublications && onOpenMyPublications && (
            <button
              type="button"
              onClick={onOpenMyPublications}
              className="w-full p-4 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-[#D4AF37]/30 hover:border-[#D4AF37] shadow-sm flex items-center justify-between gap-3 transition-all active:scale-98 min-h-[48px]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center text-lg shrink-0">
                  📰
                </div>
                <div className="text-left min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-gray-900 dark:text-white truncate">
                      Mes publications
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#D4AF37]/20 text-amber-900 dark:text-[#D4AF37]">
                      {myPubsCount}
                    </span>
                  </div>
                  <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate mt-0.5">
                    Gérer et consulter vos photos et vidéos partagées
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#D4AF37] shrink-0" />
            </button>
          )}



        </div>
      )}

      {/* TAB 2: Badges Gallery */}
      {activeTab === 'badges' && showProgression && (() => {
        const userBadgesMap = new Map((user.badges || []).map(b => [b.id, b]));
        const userCreatedMs = user.createdAt ? new Date(user.createdAt).getTime() : 0;
        const seniorityDays = userCreatedMs > 0 ? Math.max(0, Math.floor((Date.now() - userCreatedMs) / (1000 * 60 * 60 * 24))) : 0;

        const userStats = {
          totalReports: user.totalReports,
          totalConfirmations: user.totalConfirmations,
          publicationsCount: myPubsCount,
          seniorityDays,
          points: user.points,
          trustScore: citizenReliabilityScore ?? user.trustScore,
          founderGrantedBadgeIds: (user as any).founderDistinctions || [],
          founderBadgeGranted: Boolean(user.role === 'FOUNDER' || (user as any).isFounder || (user as any).isSentinel)
        };

        // Badges canoniques
        const canonicalItems = ALL_BADGES.map(badgeDef => {
          const userBadge = userBadgesMap.get(badgeDef.id);
          const isUnlocked = Boolean(userBadge?.unlocked);
          const progress = computeBadgeProgress(badgeDef, {
            ...userStats,
            unlocked: isUnlocked,
            unlockedAt: userBadge?.unlockedAt
          });
          return {
            badgeDef,
            userBadge,
            progress,
            isUnlocked
          };
        });

        // Badges personnalisés supplémentaires déjà présents sur l'utilisateur (ex: welcome)
        const extraBadges = (user.badges || []).filter(b => !ALL_BADGES.some(def => def.id === b.id));

        const totalUnlocked = canonicalItems.filter(i => i.isUnlocked).length + extraBadges.filter(b => b.unlocked).length;
        const totalBadges = canonicalItems.length + extraBadges.length;

        const CATEGORY_ORDER: { key: BadgeCategory; title: string; icon: string }[] = [
          { key: 'reporter', title: 'Signalements & Alertes', icon: '🚩' },
          { key: 'community', title: 'Confirmations & Vérité', icon: '👁️' },
          { key: 'publications', title: 'Publications Citoyennes', icon: '📢' },
          { key: 'seniority', title: 'Ancienneté & Fidélité', icon: '⏳' },
          { key: 'xp', title: 'Expérience & Engagement', icon: '⭐' },
          { key: 'raphael', title: 'Intelligence Raphaël', icon: '🤖' },
          { key: 'trust', title: 'Fiabilité & Confiance', icon: '🛡️' },
          { key: 'solidarity', title: 'Entraide & Services', icon: '🤝' },
          { key: 'founder', title: 'Ordres du Fondateur', icon: '👑' },
          { key: 'guardian', title: 'Gardiens & Fiabilité', icon: '🛡️' },
          { key: 'special', title: 'Distinctions Spéciales', icon: '✨' }
        ];

        const TIER_STYLES: Record<BadgeTier, { label: string; textClass: string; bgClass: string; borderClass: string }> = {
          bronze: {
            label: 'Bronze',
            textClass: 'text-amber-800 dark:text-amber-400',
            bgClass: 'bg-amber-700/10 dark:bg-amber-700/20',
            borderClass: 'border-amber-700/30 dark:border-amber-700/40'
          },
          silver: {
            label: 'Argent',
            textClass: 'text-slate-600 dark:text-slate-300',
            bgClass: 'bg-slate-400/15 dark:bg-slate-500/20',
            borderClass: 'border-slate-400/30 dark:border-slate-400/40'
          },
          gold: {
            label: 'Or',
            textClass: 'text-[#D4AF37]',
            bgClass: 'bg-[#D4AF37]/15 dark:bg-[#D4AF37]/20',
            borderClass: 'border-[#D4AF37]/40 dark:border-[#D4AF37]/50'
          }
        };

        return (
          <div className="space-y-6 animate-in fade-in duration-150">
            {/* En-tête global des badges */}
            <div className="flex items-center justify-between px-1">
              <div>
                <h2 className="text-sm font-black text-gray-900 dark:text-white font-serif">Badges & Distinctions</h2>
                <p className="text-[11px] text-gray-500 dark:text-gray-400">Attribués automatiquement selon vos contributions fiables</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={async () => {
                    setIsRefreshingBadges(true);
                    await BadgeService.checkServerBadges(true);
                    setIsRefreshingBadges(false);
                  }}
                  disabled={isRefreshingBadges}
                  title="Vérifier et actualiser mes badges"
                  className="p-1.5 rounded-xl border border-gray-200 dark:border-gray-800 hover:bg-gray-100 dark:hover:bg-gray-850 text-gray-600 dark:text-gray-300 transition-colors flex items-center gap-1 text-[11px] font-bold"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${isRefreshingBadges ? 'animate-spin text-[#D4AF37]' : ''}`} />
                  <span className="hidden sm:inline">Actualiser</span>
                </button>
                <span className="text-xs text-[#D4AF37] font-mono font-bold bg-[#D4AF37]/10 px-2.5 py-1 rounded-full border border-[#D4AF37]/30">
                  {totalUnlocked} / {totalBadges} Débloqués
                </span>
              </div>
            </div>

            <MissionsPanel />

            {/* Sections par catégorie */}
            {CATEGORY_ORDER.map(({ key: catKey, title, icon }) => {
              const categoryItems = canonicalItems.filter(item => item.badgeDef.category === catKey);
              if (categoryItems.length === 0) return null;

              const unlockedInCat = categoryItems.filter(i => i.isUnlocked);
              const lockedInCat = categoryItems.filter(i => !i.isUnlocked);
              // Tri des verrouillés : les plus proches d'être débloqués en premier (percent décroissant)
              lockedInCat.sort((a, b) => b.progress.percent - a.progress.percent);
              const sortedItems = [...unlockedInCat, ...lockedInCat];

              return (
                <div key={catKey} className="space-y-3">
                  {/* En-tête de catégorie avec compteur X / N */}
                  <div className="flex items-center justify-between px-1 border-b border-gray-100 dark:border-gray-800/60 pb-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-base select-none">{icon}</span>
                      <h3 className="text-xs font-black text-gray-800 dark:text-gray-200 uppercase tracking-wider">
                        {title}
                      </h3>
                    </div>
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700/60">
                      {unlockedInCat.length} / {categoryItems.length} débloqués
                    </span>
                  </div>

                  {/* Grille compacte : une petite tuile par badge, le détail s'ouvre au clic (fenêtre au milieu) */}
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {sortedItems.map(({ badgeDef, isUnlocked }) => {
                      const tierStyle = badgeDef.tier ? TIER_STYLES[badgeDef.tier] : TIER_STYLES.bronze;
                      return (
                        <button
                          key={badgeDef.id}
                          type="button"
                          onClick={() => setSelectedBadgeId(badgeDef.id)}
                          aria-label={`Détails du badge ${badgeDef.name}`}
                          className={`relative flex flex-col items-center justify-start gap-1.5 p-2.5 rounded-2xl border text-center transition-all active:scale-95 cursor-pointer min-h-[96px] ${
                            isUnlocked
                              ? 'bg-white dark:bg-gradient-to-b dark:from-[#171717] dark:to-[#0C0C0C] border-[#D4AF37]/40 shadow-sm'
                              : 'bg-gray-50 dark:bg-[#0A0A0A] border-gray-200 dark:border-gray-800'
                          }`}
                        >
                          <span className={`text-2xl leading-none ${isUnlocked ? '' : 'grayscale opacity-50'}`}>{badgeDef.icon}</span>
                          <span className={`text-[10px] font-bold leading-tight line-clamp-2 ${isUnlocked ? 'text-gray-900 dark:text-white' : 'text-gray-500 dark:text-gray-400'}`}>
                            {badgeDef.name}
                          </span>
                          {badgeDef.tier && (
                            <span className={`text-[8px] font-bold px-1.5 rounded-md border ${tierStyle.bgClass} ${tierStyle.textClass} ${tierStyle.borderClass}`}>
                              {tierStyle.label}
                            </span>
                          )}
                          <span className={`absolute top-1 right-1.5 text-[9px] font-black ${isUnlocked ? 'text-emerald-500' : 'text-gray-400'}`}>
                            {isUnlocked ? '✓' : '🔒'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {/* Détail d'un badge : petite fenêtre au milieu de l'écran */}
            {(() => {
              const sel = canonicalItems.find(i => i.badgeDef.id === selectedBadgeId);
              if (!sel) return null;
              const { badgeDef, userBadge, progress, isUnlocked } = sel;
              const tierStyle = badgeDef.tier ? TIER_STYLES[badgeDef.tier] : TIER_STYLES.bronze;
              return (
                <div
                  className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 backdrop-blur-sm p-5 animate-in fade-in"
                  onClick={() => setSelectedBadgeId(null)}
                  role="dialog"
                  aria-modal="true"
                >
                  <div
                    className="w-full max-w-xs rounded-3xl bg-white dark:bg-[#0E0E0E] border border-[#D4AF37]/40 shadow-2xl p-6 text-center space-y-3"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className={`text-5xl ${isUnlocked ? '' : 'grayscale opacity-60'}`}>{badgeDef.icon}</div>
                    <h3 className="text-base font-black font-serif text-gray-900 dark:text-white">{badgeDef.name}</h3>
                    <div className="flex items-center justify-center gap-2 flex-wrap">
                      {badgeDef.tier && (
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${tierStyle.bgClass} ${tierStyle.textClass} ${tierStyle.borderClass}`}>{tierStyle.label}</span>
                      )}
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${isUnlocked ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/25' : 'bg-gray-200 dark:bg-gray-800 text-gray-500 border-gray-300 dark:border-gray-700'}`}>
                        {isUnlocked ? '✓ Débloqué' : '🔒 Verrouillé'}
                      </span>
                    </div>
                    <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">{badgeDef.description}</p>
                    {isUnlocked ? (
                      <p className="text-[11px] text-gray-500 dark:text-gray-400">
                        Attribué le {userBadge?.unlockedAt ? (userBadge.unlockedAt.includes('T') ? new Date(userBadge.unlockedAt).toLocaleDateString('fr-FR') : userBadge.unlockedAt) : 'jour de son obtention'}
                      </p>
                    ) : progress.isServerMeasurable ? (
                      <div className="space-y-1.5 text-left">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-gray-500 dark:text-gray-400">Progression</span>
                          <span className="font-mono font-bold text-[#D4AF37]">{progress.progressLabel} ({progress.percent}%)</span>
                        </div>
                        <div className="w-full bg-gray-200 dark:bg-gray-800 rounded-full h-2 overflow-hidden">
                          <div className="bg-gradient-to-r from-amber-500 to-[#D4AF37] h-2 rounded-full" style={{ width: `${progress.percent}%` }} />
                        </div>
                        <p className="text-[11px] text-gray-600 dark:text-gray-300 italic">À faire : {progress.actionText}</p>
                      </div>
                    ) : (
                      <p className="text-[11px] text-amber-700 dark:text-amber-300">{progress.unsupportedReason || "Critère en cours d'intégration"}</p>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedBadgeId(null)}
                      className="w-full py-2.5 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs cursor-pointer min-h-[44px]"
                    >
                      Fermer
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* Badges personnalisés supplémentaires (ex: welcome) */}
            {extraBadges.length > 0 && (
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between px-1 border-b border-gray-100 dark:border-gray-800/60 pb-1.5">
                  <div className="flex items-center gap-2">
                    <span className="text-base select-none">✨</span>
                    <h3 className="text-xs font-black text-gray-800 dark:text-gray-200 uppercase tracking-wider">
                      Distinctions Spéciales
                    </h3>
                  </div>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700/60">
                    {extraBadges.filter(b => b.unlocked).length} / {extraBadges.length} débloqués
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {extraBadges.map((badge) => (
                    <div
                      key={badge.id}
                      className="p-4 rounded-3xl border bg-white dark:bg-gradient-to-b dark:from-[#171717] dark:to-[#0C0C0C] border-[#D4AF37]/40 shadow-sm flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start gap-3">
                        <span className="text-3xl p-3 rounded-2xl border shrink-0 bg-gradient-to-b from-amber-50 to-white dark:from-black/60 dark:to-black/30 border-[#D4AF37]/40 shadow-sm">
                          {badge.icon}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <h4 className="text-xs font-black truncate text-gray-900 dark:text-white">
                              {badge.name}
                            </h4>
                            <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 shrink-0">
                              ✓ Débloqué
                            </span>
                          </div>
                          <p className="text-[10px] text-gray-500 dark:text-gray-400 line-clamp-2 mt-1 leading-relaxed">
                            {badge.description}
                          </p>
                        </div>
                      </div>
                      <div className="pt-2 border-t border-gray-100 dark:border-gray-850/60 flex items-center justify-between text-[10px] text-gray-400">
                        <span>Badge spécial</span>
                        <span className="font-mono">{badge.unlockedAt || 'Actif'}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* TAB 3: Favorites Management */}
      {activeTab === 'favorites' && showFavorites && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-black text-gray-900 dark:text-white font-serif">Lieux Favoris & Alertes</h2>
            <button
              onClick={() => {
                if (isGuest) {
                  triggerAuthRequiredModal('Connectez-vous pour enregistrer des lieux favoris.');
                } else {
                  setShowAddFavModal(true);
                }
              }}
              className="text-xs font-black px-3 py-1.5 rounded-xl bg-[#D4AF37] text-black flex items-center gap-1 hover:bg-[#E6C65A] shadow-sm active:scale-95 transition-all min-h-[44px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {favorites.length === 0 ? (
              <div className="p-8 text-center bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-gray-850 rounded-3xl text-xs text-gray-500 dark:text-gray-400">
                Aucun lieu favori enregistré. Ajoutez votre Maison ou Travail !
              </div>
            ) : (
              favorites.map((fav) => (
                <div key={fav.id} className="p-4 rounded-2xl bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-gray-800/80 flex items-center justify-between shadow-sm">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/25 text-[#D4AF37] shrink-0">
                      <Heart className="w-4 h-4 fill-current" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-xs font-black text-gray-900 dark:text-white truncate">
                        {fav.customName || fav.label}
                      </h3>
                      <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate leading-normal mt-0.5">{fav.address} • Rayon {fav.alertRadiusKm || 2} km</p>
                    </div>
                  </div>

                  <button
                    onClick={() => handleDeleteFavorite(fav.id)}
                    className="p-2.5 rounded-lg text-red-500 hover:bg-red-500/10 shrink-0 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
                    title="Supprimer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="flex items-center justify-between px-1 pt-2">
            <h2 className="text-sm font-black text-gray-900 dark:text-white font-serif">Publications enregistrées</h2>
            <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400">{savedPubs.length}</span>
          </div>
          <div className="space-y-2.5">
            {savedPubs.length === 0 ? (
              <div className="p-6 text-center bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-gray-850 rounded-3xl text-xs text-gray-500 dark:text-gray-400">
                Aucune publication enregistrée. Touchez « Enregistrer dans les favoris » sur une publication pour la retrouver ici.
              </div>
            ) : (
              savedPubs.map((pub: any) => (
                <div key={pub.id} className="p-4 rounded-2xl bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-gray-800/80 flex items-start justify-between gap-3 shadow-sm">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="p-2 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/25 text-[#D4AF37] shrink-0">
                      <Bookmark className="w-4 h-4 fill-current" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-xs font-black text-gray-900 dark:text-white truncate">{pub.title || pub.caption || 'Publication'}</h3>
                      <p className="text-[10px] text-gray-500 dark:text-gray-400 line-clamp-2 leading-normal mt-0.5">{pub.details || pub.caption}</p>
                      <p className="text-[10px] text-gray-400 mt-1 truncate">
                        {pub.authorName || 'Citoyen'}{pub.createdAt ? ` • ${new Date(pub.createdAt).toLocaleDateString('fr-FR')}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => { PublicationService.toggleSavePublication(pub.id, user.id); setSavedPubsTick(n => n + 1); }}
                    className="p-2.5 rounded-lg text-red-500 hover:bg-red-500/10 shrink-0 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
                    title="Retirer des favoris"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Leaderboard — bientôt disponible */}
      {activeTab === 'leaderboard' && showProgression && (
        <div className="p-8 text-center bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-gray-850 rounded-3xl space-y-2 animate-in fade-in duration-150">
          <Trophy className="w-8 h-8 mx-auto text-[#D4AF37]" />
          <h2 className="text-sm font-black text-gray-900 dark:text-white font-serif">Classement</h2>
          <p className="text-xs text-gray-500 dark:text-gray-400">Pas encore disponible. Bientôt disponible !</p>
        </div>
      )}

      {/* Ancien classement (gardé, désactivé tant que le classement n'est pas prêt) */}
      {false && activeTab === 'leaderboard' && showProgression && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-black text-gray-900 dark:text-white font-serif">Classement National</h2>
            
            <div className="flex gap-1 bg-gray-100 dark:bg-[#0A0A0A] p-1 rounded-xl border border-gray-200 dark:border-gray-800 text-[9px] font-bold">
              {(['today', 'week', 'month', 'global'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setLeaderTimeframe(t)}
                  className={`px-2 py-1 rounded-lg capitalize transition-all ${
                    leaderTimeframe === t ? 'bg-[#D4AF37] text-black font-black' : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                  }`}
                >
                  {t === 'today' ? 'Jour' : t === 'week' ? 'Semaine' : t === 'month' ? 'Mois' : 'Global'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            {realLeaderboard.length === 0 ? (
              <div className="p-6 text-center text-xs text-gray-500 dark:text-gray-400 bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-gray-850 rounded-3xl">
                Aucune sentinelle au classement pour le moment.
              </div>
            ) : (
              realLeaderboard.map((sent, index) => (
                <div
                  key={sent.userId || sent.id}
                  className={`p-3.5 rounded-3xl border flex items-center justify-between transition-all ${
                    sent.userId === user.id
                      ? 'bg-[#D4AF37]/10 border-[#D4AF37] ring-1 ring-[#D4AF37]/30'
                      : 'bg-white dark:bg-[#0A0A0A] border-gray-200 dark:border-gray-850 shadow-sm'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black font-mono ${
                      index === 0 ? 'bg-amber-400 text-black' : index === 1 ? 'bg-slate-300 text-black' : index === 2 ? 'bg-amber-700 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-500'
                    }`}>
                      #{index + 1}
                    </span>

                    <div className="w-10 h-10 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37] overflow-hidden flex items-center justify-center font-bold text-xs text-[#D4AF37]">
                      <img
                        src={getSafePublicAvatar(sent.userId === user.id ? user : sent, sent.publicAvatar || sent.avatar)}
                        alt={getPublicAuthorName(sent.userId === user.id ? user : sent)}
                        className="w-full h-full object-cover"
                      />
                    </div>

                    <div>
                      <h3 className="text-xs font-bold text-gray-950 dark:text-white flex items-center gap-1">
                        {getPublicAuthorName(sent.userId === user.id ? user : sent)} {sent.userId === user.id && <span className="text-[9px] text-[#D4AF37] font-black">(Vous)</span>}
                      </h3>
                      <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-none mt-0.5">{sent.rankTitle || 'Sentinelle Active'} • {sent.primaryZone || 'Abidjan'}</p>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="text-xs font-black text-[#D4AF37] font-mono block">{sent.xp || 0} XP</span>
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-extrabold leading-none block mt-0.5">{sent.trustScore || 100}/100</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Espace Sentinelle (lié au module « sentinel » : s'ouvre dès que la page Sentinelle est activée) */}
      {activeTab === 'sentinel_space' && showSentinel && isSentinelActive && (
        <div className="space-y-4 animate-in fade-in duration-150"><SentinelSpaceCard /></div>
      )}

      {/* TAB 5: Official Neighborhood Sentinelle (CAREER USER PATH) */}
      {activeTab === 'official' && showSentinel && (
        <div className="space-y-4 animate-in fade-in duration-150">
          
          {/* Approved Sentinel Active Profile view */}
          {isSentinelActive ? (
            <div className="p-5 rounded-3xl bg-white dark:bg-gradient-to-br dark:from-[#0A0A0A] dark:via-[#0E0E0E] dark:to-[#050505] border border-[#D4AF37]/40 shadow-xl space-y-4 relative overflow-hidden text-xs">
              
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[#D4AF37]">
                  <ShieldAlert className="w-5 h-5" />
                  <h3 className="text-xs font-black uppercase tracking-wider font-serif">
                    Profil Sentinelle Officielle
                  </h3>
                </div>
                <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/35">
                  Accréditation Active
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-gray-800 space-y-3">
                <div className="flex items-center gap-3">
                  <UserAvatar
                    user={user}
                    src={user.avatar}
                    name={user.name}
                    frameId={user.avatarFrameId}
                    auraId={user.avatarAuraId}
                    accessoryId={user.avatarAccessoryId}
                    size={48}
                  />
                  <div>
                    <span className="text-xs font-black text-gray-900 dark:text-white">{user.name}</span>
                    <span className="block text-[10px] text-gray-500 dark:text-gray-400 font-mono">ID Sentinelle : S-{(user.id || 'AFRI').substring(0, 5).toUpperCase()}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[10px] border-t border-gray-200 dark:border-gray-850 pt-2.5">
                  <div>
                    <span className="text-gray-500 dark:text-gray-400 block">Secteur de garde :</span>
                    <span className="font-bold text-[#D4AF37]">{resolvedProfileLocation}</span>
                  </div>
                  <div>
                    <span className="text-gray-500 dark:text-gray-400 block">Accréditation :</span>
                    <span className="font-bold text-[#D4AF37]">Fondateur AfriSOS</span>
                  </div>
                </div>
              </div>

              {showSentinel && onOpenSentinelHub && (
                <button
                  onClick={onOpenSentinelHub}
                  className="w-full py-3 rounded-2xl bg-[#D4AF37] hover:bg-[#E6C65A] text-black font-black text-xs shadow-lg active:scale-98 transition-all flex items-center justify-center gap-2 min-h-[44px]"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Ouvrir le Hub Officiel des Sentinelles</span>
                </button>
              )}

              <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-relaxed text-center italic">
                En tant que gardien officiel, vous disposez d'un canal de transmission prioritaire vers le Founder Center et les services d'urgence locaux.
              </p>
            </div>
          ) : isGuest ? null : (
            
            // NON-SENTINEL / PENDING USER CARD
            <div className="p-5 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-[#D4AF37]/25 shadow-xl space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[#D4AF37]">
                  <ShieldAlert className="w-5 h-5" />
                  <h3 className="text-xs font-black uppercase tracking-wider font-serif text-gray-950 dark:text-white">
                    {user.sentinelStatus === 'PENDING' ? "Candidature en cours d'examen" : "Devenir Sentinelle"}
                  </h3>
                </div>
                {user.sentinelStatus === 'PENDING' && (
                  <span className="text-[9px] font-black uppercase px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-500 border border-amber-500/30 animate-pulse">
                    En cours
                  </span>
                )}
              </div>

              <p className="text-gray-600 dark:text-gray-300 leading-relaxed text-[11px]">
                {user.sentinelStatus === 'PENDING'
                  ? "Votre candidature pour le statut de Sentinelle Officielle a été transmise. Suivez son avancement sur la page dédiée."
                  : "Devenez le garant de la vigilance et de la coordination de crise dans votre quartier. Consultez les détails et formulez votre demande d'accréditation sur la page Sentinelles."}
              </p>

              {showSentinel && onOpenSentinelHub && (
                <button
                  type="button"
                  onClick={onOpenSentinelHub}
                  className="w-full py-3.5 rounded-2xl bg-[#D4AF37] hover:bg-[#E6C65A] text-black font-black text-xs shadow-lg active:scale-98 transition-all flex items-center justify-center gap-2 min-h-[44px]"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Voir la page Sentinelles</span>
                </button>
              )}
            </div>
          )}

        </div>
      )}

      {/* Modal Add Favorite */}
      {showAddFavModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-sm bg-white dark:bg-[#0A0A0A] border border-gray-300 dark:border-[#D4AF37]/50 rounded-3xl p-5 space-y-4 text-gray-900 dark:text-white">
            <h2 className="text-sm font-black font-serif uppercase tracking-wider text-center">Ajouter un Lieu Favori</h2>

            <form onSubmit={handleAddFavorite} className="space-y-3.5 text-xs">
              <div>
                <label className="text-[10px] text-gray-500 dark:text-gray-400 block mb-1">Type de lieu</label>
                <select
                  value={favLabel}
                  onChange={(e) => setFavLabel(e.target.value as any)}
                  className="w-full p-2.5 rounded-xl bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white font-bold outline-none"
                >
                  <option value="Maison">🏠 Maison</option>
                  <option value="Travail">💼 Travail</option>
                  <option value="École">🎓 École</option>
                  <option value="Famille">❤️ Famille</option>
                  <option value="Autre">📍 Autre</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] text-gray-500 dark:text-gray-400 block mb-1">Nom personnalisé (Optionnel)</label>
                <input
                  type="text"
                  placeholder="Ex: Bureau Plateau"
                  value={favCustomName}
                  onChange={(e) => setFavCustomName(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white placeholder-gray-400 outline-none"
                />
              </div>

              <div>
                <label className="text-[10px] text-gray-500 dark:text-gray-400 block mb-1">Adresse ou Quartier *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Boulevard Latrille, Cocody"
                  value={favAddress}
                  onChange={(e) => setFavAddress(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white placeholder-gray-400 outline-none"
                />
              </div>

              {favError && <p className="text-[11px] font-bold text-red-600 dark:text-red-400" data-testid="fav-error">{favError}</p>}
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => { setShowAddFavModal(false); setFavError(null); }}
                  className="flex-1 py-3 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-300 font-bold min-h-[44px]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={favSaving}
                  className="flex-1 py-3 rounded-xl bg-[#D4AF37] hover:bg-[#E6C65A] text-black font-black min-h-[44px] disabled:opacity-60"
                >
                  {favSaving ? 'Localisation…' : 'Enregistrer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Confirmation Modal */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-sm bg-white dark:bg-[#0A0A0A] border border-red-500/40 rounded-3xl p-5 space-y-4 text-center text-gray-900 dark:text-white">
            <AlertTriangle className="w-10 h-10 text-red-500 mx-auto animate-bounce" />
            <h2 className="text-sm font-black font-serif uppercase tracking-wider">Réinitialiser les Données ?</h2>
            <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
              Cette action rétablira l'ensemble des signalements, favoris et décrets de démonstration à leur état initial.
            </p>

            <div className="flex gap-2 pt-1">
              <button
                onClick={() => setShowResetModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 text-gray-800 dark:text-gray-300 font-bold text-xs min-h-[44px]"
              >
                Annuler
              </button>
              <button
                onClick={handleResetData}
                className="flex-1 py-2.5 rounded-xl bg-red-600 text-white font-black text-xs hover:bg-red-700 transition-colors min-h-[44px]"
              >
                Réinitialiser Tout
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AfriSOS Brand Identity Footer Card */}
      <div className="p-6 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-[#D4AF37]/20 shadow-sm flex flex-col items-center text-center space-y-3 relative overflow-hidden text-gray-900 dark:text-white">
        
        {/* Subtle Map of Africa decorative background */}
        <div className="absolute inset-0 opacity-[0.03] dark:opacity-[0.05] pointer-events-none flex items-center justify-center">
          <svg viewBox="0 0 100 100" className="w-48 h-48 fill-current text-[#D4AF37]">
            <path d="M48,15 C45,15 42,18 41,20 C40,22 39,23 37,25 C35,27 34,28 34,31 C34,34 36,36 37,38 C38,40 37,42 37,44 C37,46 38,48 39,49 C40,50 41,51 41,52 C41,53 40,55 40,56 C40,57 42,59 43,59 C44,59 45,61 46,63 C47,65 48,67 48,69 C48,71 47,73 47,75 C47,77 48,79 49,80 C50,81 52,82 53,81 C54,80 55,78 55,76 C55,74 56,72 57,71 C58,70 60,69 61,67 C62,65 62,63 61,61 C60,59 59,57 59,55 C59,53 60,51 61,50 C62,49 63,48 64,47 C65,46 65,44 64,42 C63,40 62,38 62,36 C62,34 64,33 65,31 C66,29 67,28 66,26 C65,24 62,23 60,22 C58,21 55,19 53,17 C51,15 50,15 48,15 Z" />
          </svg>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#3A3A3A] border border-white/10 shadow-md flex flex-col items-center justify-center gap-2">
          <AfriSOSLogo variant="symbol" theme="dark" size="md" animated={false} />
          <div className="flex items-center justify-center font-black tracking-widest mt-1 leading-none">
            <span className="text-[#D4AF37] font-black font-serif text-xs">
              AFRI
            </span>
            <span className="text-[#EF4444] font-black font-serif text-xs">
              SOS
            </span>
          </div>
          <span className="text-[8px] font-mono font-bold tracking-[0.22em] uppercase text-[#D4AF37]/90 mt-0.5">
            VEILLE • ALERTE • PROTÈGE
          </span>
        </div>
        <p className="text-[11px] text-gray-800 dark:text-gray-200 max-w-xs leading-relaxed font-semibold">
          Plateforme communautaire africaine d'alerte précoce, de sécurité collaborative et d'intelligence territoriale.
        </p>
        <div className="flex items-center gap-2 pt-1 text-[10px] font-mono text-gray-700 dark:text-gray-300 z-10 font-bold">
          <span>AfriSOS {appVersionState.displayVersion}</span>
          <span>•</span>
          <span>PWA Certified</span>
          <span>•</span>
          <span className="text-[#D4AF37] font-black">Afrique Unie</span>
        </div>
      </div>

      {/* Subscription Plans Modal */}
      <SubscriptionPlansModal 
        isOpen={showSubModal && showMonetization} 
        onClose={() => setShowSubModal(false)} 
        onPlanChanged={() => setCurrentPlan(getStoredUserPlan())}
      />

      {/* Roue Fondateur : activer / masquer la Boutique de style depuis le profil */}
      <FounderModuleGear ids={['referral_share', 'main_shop', 'style_shop', 'wheel_fortune', 'outage_radar_card', 'report_scam_hint', 'scam_photo_check', 'partner_reputation', 'partner_choice']} note="Parrainage (carte 🎁), Boutique de style (bouton 🎨), Roue à jetons (bouton 🎡), Radar des coupures (accueil), Alerte anti-arnaque (signalement), Vérification de capture (10 jetons) et Réputation des prestataires : tant qu'ils sont Masqués, les citoyens ne les voient pas. Pour les afficher, choisis Actif." positionClass="bottom-40 desktop:bottom-24" />

      {/* Grande boutique (onglets Avatars / Style / Raphaël) */}
      <GrandeBoutiqueModal
        isOpen={showMainShopModal && showMainShop}
        onClose={() => setShowMainShopModal(false)}
        userId={user.id}
        isFounder={isFounder}
        showAvatars={showAvatarShop}
        showStyle={showStyleShopShortcut}
        avatarProps={{ userAvatarUrl: user.avatar || editAvatar, currentFrameId: user.avatarFrameId, currentAuraId: user.avatarAuraId, currentAccessoryId: user.avatarAccessoryId }}
        onChanged={() => { if (onUserDataChanged) onUserDataChanged(); }}
      />

      {/* Boutique de style Modal */}
      <StyleShopModal isOpen={showStyleShopModal && showStyleShopShortcut} onClose={() => setShowStyleShopModal(false)} onChanged={() => { if (onUserDataChanged) onUserDataChanged(); }} />
      <WheelModal isOpen={showWheelModal && showWheelShortcut} onClose={() => setShowWheelModal(false)} />

      {/* Boutique d'avatars Modal */}
      <AvatarShopModal
        isOpen={showAvatarShopModal && !isAvatarShopDeactivatedOrHidden}
        onClose={() => setShowAvatarShopModal(false)}
        currentUserId={user.id}
        isFounder={isFounder}
        userAvatarUrl={user.avatar || editAvatar}
        currentFrameId={user.avatarFrameId}
        currentAuraId={user.avatarAuraId}
        currentAccessoryId={user.avatarAccessoryId}
      />

      {/* Delete Account Warning Modal */}
      {showDeleteAccountModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#121212] border border-red-500/40 rounded-3xl max-w-md w-full p-6 text-gray-900 dark:text-white space-y-4 shadow-2xl animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-3">
              <div className="flex items-center gap-2.5 text-red-500">
                <ShieldAlert className="w-6 h-6" />
                <h3 className="text-base font-extrabold">Suppression de compte</h3>
              </div>
              <button 
                onClick={() => { setShowDeleteAccountModal(false); setDeleteConfirmText(''); setDeleteError(null); }}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-semibold leading-relaxed space-y-2">
              <p className="font-extrabold uppercase tracking-wide">Avertissement important :</p>
              <ul className="list-disc pl-4 space-y-1">
                <li>Votre compte sera <strong>désactivé immédiatement</strong> et vous serez déconnecté.</li>
                <li>Votre compte et vos données privées seront <strong>définitivement supprimés sous 30 jours</strong>.</li>
                <li>Vos jetons, avantages et soldes conservés seront <strong>définitivement perdus</strong>.</li>
                <li>Vous disposez de <strong>30 jours</strong> pour contacter le support AfriSOS si vous souhaitez annuler cette demande.</li>
              </ul>
            </div>

            {deleteError && (
              <div className="p-3 rounded-xl bg-red-500/20 border border-red-500/40 text-red-500 dark:text-red-300 text-xs font-bold">
                {deleteError}
              </div>
            )}

            <div className="space-y-2">
              <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block">
                Pour confirmer la désactivation et la suppression sous 30j, tapez <span className="text-red-500 font-mono font-black">SUPPRIMER</span> :
              </label>
              <input
                type="text"
                value={deleteConfirmText}
                onChange={e => setDeleteConfirmText(e.target.value)}
                placeholder="Tapez SUPPRIMER"
                className="w-full px-4 py-2.5 rounded-xl border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-[#1A1A1A] font-mono text-sm font-bold text-gray-900 dark:text-white focus:outline-none focus:border-red-500"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => { setShowDeleteAccountModal(false); setDeleteConfirmText(''); setDeleteError(null); }}
                disabled={isDeletingAccount}
                className="px-4 py-2.5 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-xs font-extrabold text-gray-700 dark:text-gray-300 min-h-[40px]"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleRequestAccountDeletion}
                disabled={isDeletingAccount || deleteConfirmText.trim().toUpperCase() !== 'SUPPRIMER'}
                className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-xs font-extrabold text-white disabled:opacity-40 min-h-[40px] shadow-md shadow-red-900/30"
              >
                {isDeletingAccount ? 'Traitement...' : 'Confirmer la suppression'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

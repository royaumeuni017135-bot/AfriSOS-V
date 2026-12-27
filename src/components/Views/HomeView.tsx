import { NotificationService } from '../../services/NotificationService';
import { usePullToRefresh, RefreshRoundButton } from '../../hooks/usePullToRefresh';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { QUICK_PAGE_OPTIONS } from '../../config/quickPages';
import { useSentinelAccess } from '../../hooks/useSentinelAccess';
import { useFounderModeActive } from '../../hooks/useFounderMode';
import { OutageRadarCard } from '../shared/OutageRadarCard';
import { reuseUnchangedPublications } from '../../utils/stablePublications';
import { useUnifiedFeed, VigilanceFeedItem } from '../../hooks/useUnifiedFeed';
import { 
  AlertTriangle, 
  MapPin, 
  ShieldCheck, 
  ThumbsUp, 
  ThumbsDown, 
  Share2, 
  Flame, 
  Droplets, 
  Car, 
  Zap, 
  PlusCircle, 
  Compass, 
  ChevronRight,
  ChevronDown,
  Sparkles,
  Camera,
  Video,
  Send,
  Heart,
  X,
  Check,
  CheckCircle2,
  Maximize2,
  Eye,
  Radio,
  SlidersHorizontal,
  Sliders,
  Briefcase,
  Bot,
  Users,
  Clock,
  ShieldAlert,
  Newspaper,
  Image as ImageIcon,
  MessageSquare,
  MessageCircle,
  Bookmark,
  Navigation,
  User,
  TrendingUp,
  Play,
  Volume2,
  Map as MapIcon,
  Brain,
  PhoneCall,
  Pin
} from 'lucide-react';
import { isFounderAuthor } from '../../config/founder';
import { MediaJobQueue } from '../../services/MediaJobQueue';
import { 
  Incident, 
  SentinelleUser, 
  CityPreset, 
  IncidentType, 
  Alert, 
  CitizenPublication, 
  CitizenPublicationMediaType,
  CitizenPublicationStatus,
  CitizenPublicationLocation
} from '../../types';
import { isPublicationExpired, isIncidentExpired } from '../../services/IncidentExpirationService';
import { generateStablePublicPseudo, getSafePublicAvatar } from '../../utils/publicIdentity';
import { calculateGeneralRisk, formatTimeAgo } from '../../utils/storage';
import { 
  filterIncidentsForCity, 
  filterAlertsForCity,
  calculateDistanceKm
} from '../../data/locations';
import { PublicationRepository } from '../../repositories/PublicationRepository';
import { PublicationService } from '../../services/PublicationService';
import { TrendsService, DEFAULT_TRENDS_CONFIG } from '../../services/TrendsService';
import { assertEmailVerifiedForAction } from '../../utils/emailVerificationGuard';
import { FounderAnnouncementService } from '../../services/FounderAnnouncementService';
import { TrendsConfig, FounderAnnouncement } from '../../types';
import {
  HomeStudioService,
  DEFAULT_HOME_STUDIO_CONFIG,
  HomeStudioConfig,
  HomeSectionId
} from '../../services/HomeStudioService';
import { AlertRepository } from '../../repositories/AlertRepository';
import { IncidentRepository, isMockIncident } from '../../repositories/IncidentRepository';
import { CommentsBottomSheet } from '../publications/CommentsBottomSheet';
import { CommentButton } from '../publications/CommentButton';
import { FeedCard, parseCardText } from '../shared/FeedCard';
import MediaZoomViewer from '../shared/MediaZoomViewer';
import { getVoteErrorMessage } from '../VoteButtons';
import { MediaUploadService } from '../../services/MediaUploadService';
import { useModuleRegistry, useSubFeature, useFeatureBlocked } from '../../context/ModuleRegistryContext';
import { useAuth } from '../../context/AuthContext';
import { waitForAuthenticatedUser } from '../../services/AuthService';
import { auth } from '../../config/firebase';
import { formatAlertTerritory, hasValidCoordinates } from '../../utils/territoryFormatters';
import { CopilotService } from '../../services/CopilotService';
import { RaphaelProgressService } from '../../services/RaphaelProgressService';
import { getStoredPreferences } from '../../utils/storage';
import { PREVIEW_POSTERLESS_VIDEOS } from '../../config/mediaPreview';

interface HomeViewProps {
  user: SentinelleUser;
  incidents: Incident[];
  selectedCity: CityPreset;
  onCityChange?: (city: CityPreset) => void;
  onNavigateTab: (tab: 'map' | 'report' | 'alerts' | 'profile', initialMediaFiles?: File[]) => void;
  onOpenSOS: () => void;
  onOpenCopilot: (query?: string) => void;
  onOpenExplore: () => void;
  onOpenTripProtection: () => void;
  onOpenServices?: () => void;
  /** Ouvre une page choisie par la personne dans les Actions rapides (cible : 'tab:xxx', 'offers' ou vue secondaire) */
  onOpenPage?: (target: string) => void;
  onOpenSentinelHub?: () => void;
  onOpenIntelligence?: () => void;
  onOpenInbox?: () => void;
  onOpenFounderDashboard?: () => void;
  onOpenFamily?: () => void;
  onOpenPublications?: () => void;
  onOpenProDashboard?: () => void;
  onOpenExpiredView?: () => void;
  onSelectAnnouncement?: (announcementId: string) => void;
  onOpenUpdates?: () => void;
  initialFilter?: FeedFilter;
  onVoteIncident: (id: string, voteType: 'confirm' | 'contest') => void;
  onShareIncident: (incident: Incident) => void;
  onOpenMap?: (location: CitizenPublicationLocation, publicationId?: string) => void;
}

export type FeedFilter = 'ALL' | 'PUBLICATIONS' | 'EMERGENCIES' | 'NEARBY' | 'SAVED';

interface TrendCardItem {
  id: string;
  type: 'CRITICAL_ALERT' | 'CRITICAL_INCIDENT' | 'TOP_PUBLICATION' | 'RAPHAEL' | 'EDITORIAL' | 'CALM';
  badgeLabel: string;
  badgeType: 'critical' | 'gold' | 'emerald' | 'info';
  title: string;
  description: string;
  timeAgo?: string;
  locationName?: string;
  authorName?: string;
  mediaUrl?: string;
  posterUrl?: string;
  mediaType?: 'PHOTO' | 'VIDEO';
  onClick: () => void;
  ctaText?: string;
}

export const HomeView: React.FC<HomeViewProps> = ({
  user,
  incidents,
  selectedCity,
  onCityChange,
  onNavigateTab,
  onOpenSOS,
  onOpenCopilot,
  onOpenExplore,
  onOpenTripProtection,
  onOpenServices,
  onOpenPage,
  onOpenProDashboard,
  onOpenSentinelHub,
  onOpenIntelligence,
  onOpenInbox,
  onOpenFounderDashboard,
  onOpenFamily,
  onOpenPublications,
  onOpenExpiredView,
  onSelectAnnouncement,
  onOpenUpdates,
  initialFilter = 'ALL',
  onVoteIncident,
  onShareIncident,
  onOpenMap
}) => {
  const { isModuleOperationalForCitizen, isModuleVisible, getModuleStatus, isModuleCitizenVisible, getModule, getParentModule, isSuperFounder: registryIsSuperFounder } = useModuleRegistry();
  const sentinelAccessHome = useSentinelAccess();
  const { isGuest, firebaseUser, triggerAuthRequiredModal, systemConfig } = useAuth();
  const showRiskBanner = isModuleOperationalForCitizen('home_risk_banner');
  const showVigilanceFeed = isModuleOperationalForCitizen('home_vigilance_feed');
  const showMap = isModuleOperationalForCitizen('map');
  const showIntelligence = isModuleOperationalForCitizen('intelligence');
  const showCopilot = isModuleOperationalForCitizen('copilot');
  const tripMod = getModule('trip_protection');
  const tripStatus = getModuleStatus('trip_protection');
  const showTripProtection =
    isModuleVisible('drawer_security_vigilance', 'drawer') &&
    isModuleVisible('trip_protection', 'drawer') &&
    tripStatus !== 'HIDDEN' &&
    tripStatus !== 'INACTIVE' &&
    tripMod?.isCitizenVisible !== false;
  const familyMod = getModule('family');
  const familyStatus = getModuleStatus('family');
  const showFamily =
    isModuleVisible('drawer_security_vigilance', 'drawer') &&
    isModuleVisible('family', 'drawer') &&
    familyStatus !== 'HIDDEN' &&
    familyStatus !== 'INACTIVE' &&
    familyMod?.isCitizenVisible !== false;
  const showPublications = isModuleVisible('publications');
  const servicesMod = getModule('services');
  const servicesStatus = getModuleStatus('services');
  const showServicesShortcut =
    isModuleVisible('drawer_discovery_services', 'drawer') &&
    isModuleVisible('services', 'drawer') &&
    servicesStatus !== 'HIDDEN' &&
    servicesStatus !== 'INACTIVE' &&
    servicesMod?.isCitizenVisible !== false;
  const copilotMod = getModule('copilot');
  const copilotStatus = getModuleStatus('copilot');
  const showCopilotQuickAction =
    isModuleVisible('drawer_security_vigilance', 'drawer') &&
    isModuleVisible('copilot', 'drawer') &&
    copilotStatus !== 'HIDDEN' &&
    copilotStatus !== 'INACTIVE' &&
    copilotMod?.isCitizenVisible !== false;
  const quickReportSub = useSubFeature('quick_report');
  const activeAlertsOff = useFeatureBlocked('home_active_alerts');

  const [appPrefs, setAppPrefs] = useState(() => getStoredPreferences());
  useEffect(() => {
    const syncPrefs = () => setAppPrefs(getStoredPreferences());
    window.addEventListener('afrisos_preferences_updated', syncPrefs);
    window.addEventListener('afrisos_cloud_settings_restored', syncPrefs);
    return () => {
      window.removeEventListener('afrisos_preferences_updated', syncPrefs);
      window.removeEventListener('afrisos_cloud_settings_restored', syncPrefs);
    };
  }, []);

  // États du fil et des données réelles
  const [publications, setPublications] = useState<CitizenPublication[]>([]);
  const [isLoadingMoreFeed, setIsLoadingMoreFeed] = useState(false);
  // Nombre de cartes dessinées d'abord sur l'accueil (les autres arrivent avec « Voir plus ») : démarrage plus rapide
  const HOME_FEED_FIRST_COUNT = 12;
  const [homeFeedVisibleCount, setHomeFeedVisibleCount] = useState(HOME_FEED_FIRST_COUNT);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [activeFilter, setActiveFilter] = useState<FeedFilter>(initialFilter);

  // Synchronisation avec initialFilter si passé par les props
  useEffect(() => {
    if (initialFilter) {
      setActiveFilter(initialFilter);
    }
  }, [initialFilter]);

  // Formulaire de Publication Rapide (Strictement PHOTO ou VIDÉO)
  const [isPublishModalOpen, setIsPublishModalOpen] = useState(false);
  const [quickCaption, setQuickCaption] = useState('');
  const [quickMediaType, setQuickMediaType] = useState<'PHOTO' | 'VIDEO'>('PHOTO');
  const [quickMediaPreview, setQuickMediaPreview] = useState<string | null>(null);
  const [quickMediaFile, setQuickMediaFile] = useState<File | null>(null);
  const [quickDistrict, setQuickDistrict] = useState('');
  const [quickAllowLikes, setQuickAllowLikes] = useState(true);
  const [quickAllowComments, setQuickAllowComments] = useState(true);
  const [isSubmittingQuick, setIsSubmittingQuick] = useState(false);
  const [quickError, setQuickError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Modale de signalement citoyen
  const [reportingPubId, setReportingPubId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('Contenu trompeur ou fausse information');

  // Modale de zoom image / vidéo
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [zoomMediaType, setZoomMediaType] = useState<'PHOTO' | 'VIDEO'>('PHOTO');
  const [zoomResume, setZoomResume] = useState<{ startTime?: number; autoPlay?: boolean } | null>(null);

  // État du Sommaire du jour Raphaël
  const [showRaphaelSummary, setShowRaphaelSummary] = useState(false);
  const [raphaelSummaryText, setRaphaelSummaryText] = useState('');

  // BottomSheet de commentaires en direct
  const [selectedCommentPub, setSelectedCommentPub] = useState<CitizenPublication | null>(null);

  // Configuration dynamique du module Tendances (publicConfig/trends) et du Studio de l'Accueil (publicConfig/homeStudio)
  const [trendsConfig, setTrendsConfig] = useState<TrendsConfig>(DEFAULT_TRENDS_CONFIG);
  const [homeStudioConfig, setHomeStudioConfig] = useState<HomeStudioConfig>(DEFAULT_HOME_STUDIO_CONFIG);
  const [publishedAnnouncements, setPublishedAnnouncements] = useState<FounderAnnouncement[]>([]);
  const [isPcViewport, setIsPcViewport] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth >= 900 && window.innerHeight >= 600;
  });

  useEffect(() => {
    const handleResize = () => {
      setIsPcViewport(window.innerWidth >= 900 && window.innerHeight >= 600);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const unsubConfig = TrendsService.subscribeConfig((cfg) => {
      setTrendsConfig(cfg);
    });

    const unsubStudio = HomeStudioService.subscribeConfig((cfg) => {
      setHomeStudioConfig(cfg);
    });

    const unsubAnnouncements = FounderAnnouncementService.subscribeAnnouncements((items) => {
      setPublishedAnnouncements(items);
    }, false); // false = seulement les annonces publiées et actives pour citoyens

    return () => {
      unsubConfig();
      unsubStudio();
      unsubAnnouncements();
    };
  }, []);

  const founderModeActive = useFounderModeActive();
  const isFounderUser = founderModeActive && PublicationService.isFounder(user?.email || firebaseUser?.email);
  // Index actif du carrousel de tendances
  const [activeTrendIndex, setActiveTrendIndex] = useState(0);
  const [isUserInteractingTrends, setIsUserInteractingTrends] = useState(false);
  const trendsScrollRef = useRef<HTMLDivElement>(null);
  const feedScrollRef = useRef<HTMLDivElement>(null);
  const resumeTimerRef = useRef<NodeJS.Timeout | null>(null);

  const openIncidentCommentModal = (inc: Incident) => {
    const pubRepresentation: CitizenPublication = {
      id: inc.id,
      authorId: inc.authorId || user.id,
      authorName: inc.authorName || 'Citoyen AfriSOS',
      authorAvatar: getSafePublicAvatar(inc as any, inc.authorAvatar),
      authorLevel: inc.authorLevel,
      caption: `${inc.title}${inc.description ? ' - ' + inc.description : ''}`,
      mediaType: (inc.mediaUrl?.includes('/videos/') || inc.mediaUrl?.endsWith('.mp4')) ? 'VIDEO' : 'PHOTO',
      mediaUrl: inc.mediaUrl,
      createdAt: inc.createdAt,
      location: inc.location ? {
        city: inc.location.city,
        district: inc.location.district,
        zone: inc.location.city,
        addressName: inc.location.addressName,
        lat: inc.location.lat,
        lng: inc.location.lng,
        latitude: inc.location.lat,
        longitude: inc.location.lng,
        isGpsConfirmed: true
      } : undefined,
      status: 'PUBLISHED',
      deliveryStatus: 'sent',
      visibility: 'PUBLIC',
      reportCount: 0,
      reportedBy: [],
      likesCount: 0,
      likedBy: [],
      commentsCount: 0,
      comments: [],
      emergencyEventId: inc.id,
      emergencyTitle: inc.title
    };
    setSelectedCommentPub(pubRepresentation);
  };

  // File input refs
  const photoInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  // État local des publications enregistrées
  const [savedPubIds, setSavedPubIds] = useState<string[]>(() => {
    return PublicationService.getSavedPublicationIds(user.id);
  });
  const [pendingVoteIds, setPendingVoteIds] = useState<Set<string>>(new Set());
  const pendingVotesRef = useRef<Set<string>>(new Set());

  const isSuperFounder = useMemo(() => {
    return founderModeActive && PublicationService.isFounder(user.email);
  }, [user.email, founderModeActive]);

  const handleDeletePublication = async (pubId: string) => {
    if (!assertEmailVerifiedForAction({ user: user || firebaseUser })) {
      return;
    }
    const res = await PublicationService.deletePublication(pubId, user.id, user.email);
    if (res.success) {
      showToast('Publication supprimée');
      setPublications(prev => prev.filter(p => p.id !== pubId));
    } else {
      showToast(res.error || 'Suppression refusée');
    }
  };

  const handleFounderStatusChange = (pubId: string, status: CitizenPublicationStatus) => {
    PublicationService.setPublicationStatus(pubId, status, user.email);
    showToast(`Statut mis à jour : ${status}`);
  };

  const handleTogglePinPub = async (pubId: string) => {
    const actor = {
      userId: user.id,
      firebaseUid: firebaseUser?.uid,
      email: user.email || firebaseUser?.email || ''
    };
    const res = await PublicationRepository.togglePinPublication(pubId, actor);
    if (res.success) {
      showToast(res.isPinned ? "📌 Publication épinglée comme Annonce officielle." : "Annonce officielle désépinglée.");
    } else {
      showToast(res.error || "Action impossible.");
    }
  };

  const handleToggleSavePublication = (pubId: string) => {
    if (isGuest || !user || user.id === 'guest_user_id') {
      triggerAuthRequiredModal("Pour enregistrer cette publication dans vos favoris, vous devez vous connecter.");
      return;
    }
    if (!assertEmailVerifiedForAction({ user: user || firebaseUser })) {
      return;
    }
    const isSaved = PublicationService.toggleSavePublication(pubId, user.id);
    setSavedPubIds(PublicationService.getSavedPublicationIds(user.id));
    showToast(isSaved ? '🔖 Publication enregistrée dans vos favoris' : 'Publication retirée des favoris');
  };

  // Affichage des toasts brefs
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3200);
  };

  // 1. Souscription au dépôt de publications citoyennes
  useEffect(() => {
    let isMounted = true;
    const loadPubs = () => {
      try {
        const allowed = PublicationService.getUnifiedPublications(user, firebaseUser, incidents);
        if (isMounted) {
          setPublications(prev => {
            const mergedPubs = allowed.map(newPub => {
              if (pendingVotesRef.current.has(newPub.id)) {
                const existing = prev.find(p => p.id === newPub.id);
                if (existing) {
                  return {
                    ...newPub,
                    likedBy: existing.likedBy,
                    likesCount: existing.likesCount,
                    dislikedBy: existing.dislikedBy,
                    dislikesCount: existing.dislikesCount
                  };
                }
              }
              return newPub;
            });
            return reuseUnchangedPublications(prev, mergedPubs);
          });
          setSelectedCommentPub(prev => {
            if (!prev) return null;
            return allowed.find(p => p.id === prev.id) || prev;
          });
        }
      } catch (err) {
        console.error('Erreur chargement publications:', err);
      }
    };
    loadPubs();

    const unsubscribe = PublicationRepository.subscribe(() => {
      loadPubs();
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [user.id, user.email, incidents, firebaseUser?.uid]);

  // 2. Souscription aux alertes en temps réel
  useEffect(() => {
    let isMounted = true;
    const loadAlerts = () => {
      try {
        const list = AlertRepository.getAll();
        if (isMounted) setAlerts(list);
      } catch (err) {
        console.error('Erreur chargement alertes:', err);
      }
    };
    loadAlerts();

    const unsubscribe = AlertRepository.subscribeToAlerts((updated) => {
      if (isMounted) setAlerts(updated);
    });

    return () => {
      isMounted = false;
      if (unsubscribe) {
        unsubscribe();
      }
    };
  }, []);

  // Synchronisation du quartier par défaut lors du changement de métropole
  useEffect(() => {
    setQuickDistrict('');
  }, [selectedCity]);

  // 3. Calcul territorial pour la ville sélectionnée
  const cityIncidents = useMemo(() => {
    const raw = filterIncidentsForCity(incidents, selectedCity);
    return IncidentRepository.isDemoMode() ? raw : raw.filter(inc => !isMockIncident(inc));
  }, [incidents, selectedCity]);

  const cityAlerts = useMemo(() => {
    return filterAlertsForCity(alerts, selectedCity);
  }, [alerts, selectedCity]);

  // Calcul du sommaire Raphaël (moteur local sans appel IA externe)
  useEffect(() => {
    try {
      const text = CopilotService.getDailySummaryLocal(selectedCity, cityIncidents, cityAlerts);
      setRaphaelSummaryText(text);
    } catch (e) {
      console.warn('[HomeView] Erreur génération sommaire Raphaël local:', e);
    }
  }, [selectedCity, cityIncidents, cityAlerts]);

  // 4. Flux unifié (utilisant le hook partagé - Source unique de données)
  const currentUid = firebaseUser?.uid || user.id;
  const isOfficialAnnouncementEnabled =
    trendsConfig.enabled !== false &&
    isModuleOperationalForCitizen('trends');

  const { feedItems: unifiedFeedItems, criticalIncidents } = useUnifiedFeed(
    alerts, 
    cityIncidents, 
    publications, 
    selectedCity, 
    currentUid, 
    { excludeMine: false, isOfficialAnnouncementEnabled }
  );

  const criticalCityAlertsCount = useMemo(() => {
    const nowMs = Date.now();
    return (cityAlerts || []).filter(a => {
      if (a.simulation) return false;
      if (a.status === 'RESOLVED' || a.status === 'EXPIRED' || a.status === 'CANCELLED') return false;
      if (a.expiresAt) {
        const expMs = new Date(a.expiresAt).getTime();
        if (!isNaN(expMs) && expMs <= nowMs) return false;
      }
      return (a.status === 'ACTIVE' || a.status === 'PENDING_REVIEW') && (a.severity === 'critique' || a.severity === 'eleve');
    }).length;
  }, [cityAlerts]);

  // Publications officielles « Signal Souverain » actives et géo-localisées sur la ville
  const activeSovereignSignals = useMemo(() => {
    return (publications || []).filter(pub => {
      if (!pub.isOfficial) return false;
      if (isPublicationExpired(pub, incidents)) return false;
      
      const pubCity = pub.location?.city || '';
      return pubCity.toLowerCase().trim() === selectedCity.name.toLowerCase().trim();
    });
  }, [publications, incidents, selectedCity]);

  // Incidents réellement ACTIFS (non expirés et non résolus)
  const activeCityIncidents = useMemo(() => {
    return cityIncidents.filter(inc => !isIncidentExpired(inc));
  }, [cityIncidents]);

  const getPubType = (pub: CitizenPublication) => {
    if ((pub as any).type) return (pub as any).type;
    const linkedId = pub.incidentId || pub.emergencyEventId;
    if (linkedId) {
      const matched = incidents.find(i => i.id === linkedId);
      if (matched) return matched.type;
    }
    return '';
  };

  const getPubSeverity = (pub: CitizenPublication) => {
    if ((pub as any).severity) return (pub as any).severity;
    const linkedId = pub.incidentId || pub.emergencyEventId;
    if (linkedId) {
      const matched = incidents.find(i => i.id === linkedId);
      if (matched) return matched.severity;
    }
    return 'faible';
  };

  const activeCityPerturbationsCount = useMemo(() => {
    const incPerturbations = activeCityIncidents.filter(i => 
      i.type === 'route_bloquee' || i.type === 'inondation' || i.type === 'accident'
    ).length;

    const sovPerturbations = activeSovereignSignals.filter(pub => {
      const t = getPubType(pub);
      return t === 'route_bloquee' || t === 'inondation' || t === 'accident';
    }).length;

    return incPerturbations + sovPerturbations;
  }, [activeCityIncidents, activeSovereignSignals, incidents]);

  const totalCriticalCount = useMemo(() => {
    const coveredIncidentIds = new Set<string>();
    (cityAlerts || []).forEach(a => {
      if (a.status !== 'RESOLVED' && a.status !== 'EXPIRED' && a.status !== 'CANCELLED') {
        if (Array.isArray(a.sourceEventIds)) {
          a.sourceEventIds.forEach(id => coveredIncidentIds.add(id));
        }
      }
    });

    const uniqueCriticalIncidents = criticalIncidents.filter(inc => !coveredIncidentIds.has(inc.id));

    // Signaux souverains actifs classés comme critiques
    const sovCriticals = activeSovereignSignals.filter(pub => {
      const sev = getPubSeverity(pub);
      const t = getPubType(pub);
      return sev === 'critique' || sev === 'eleve' || t === 'incendie';
    }).length;

    return uniqueCriticalIncidents.length + criticalCityAlertsCount + sovCriticals;
  }, [criticalIncidents, cityAlerts, criticalCityAlertsCount, activeSovereignSignals, incidents]);

  const generalRisk = useMemo(() => {
    return calculateGeneralRisk(cityIncidents);
  }, [cityIncidents]);

  const hasInsufficientData = cityIncidents.length === 0;

  // Icône par catégorie d'incident
  const getCategoryIcon = (type: IncidentType) => {
    switch (type) {
      case 'accident': return <Car className="w-4 h-4 text-amber-500 shrink-0" />;
      case 'inondation': return <Droplets className="w-4 h-4 text-blue-500 shrink-0" />;
      case 'incendie': return <Flame className="w-4 h-4 text-red-500 shrink-0" />;
      case 'coupure': return <Zap className="w-4 h-4 text-[var(--gold)] shrink-0" />;
      default: return <AlertTriangle className="w-4 h-4 text-orange-500 shrink-0" />;
    }
  };

  // Compteurs réels pour les filtres et modules
  const counts = useMemo(() => {
    return {
      all: unifiedFeedItems.length,
      publications: unifiedFeedItems.filter(i => i.itemType === 'PUBLICATION' || (i.itemType === 'INCIDENT' && Boolean(i.incidentData?.mediaUrl))).length,
      emergencies: unifiedFeedItems.filter(i => i.itemType === 'ALERT' || i.itemType === 'INCIDENT' || i.isCritical).length,
      nearby: unifiedFeedItems.filter(i => i.isNearby).length,
      saved: unifiedFeedItems.filter(i => i.itemType === 'PUBLICATION' && i.publicationData && savedPubIds.includes(i.publicationData.id)).length
    };
  }, [unifiedFeedItems, savedPubIds]);

  // -------------------------------------------------------------
  // CONSTRUCTION DU CARROUSEL DE TENDANCES (publicConfig/trends)
  // Source unique, pas de cartes de remplissage
  // -------------------------------------------------------------
  const prevTrendCardsRef = useRef<TrendCardItem[]>([]);
  const trendCards: TrendCardItem[] = useMemo(() => {
    const cards: TrendCardItem[] = [];
    const now = Date.now();
    const hiddenSet = new Set(trendsConfig.hidden || []);
    const maxCards = trendsConfig.maxCards || 5;

    // 0. Annonces du Fondateur Prioritaires (Badge "À LA UNE", plafonnées à 2 max)
    const priorityAnnouncements = (publishedAnnouncements || [])
      .filter(a => a.priority === true)
      .slice(0, 2);

    priorityAnnouncements.forEach(ann => {
      if (cards.length < maxCards) {
        cards.push({
          id: `trend-announcement-priority-${ann.id}`,
          type: 'EDITORIAL',
          badgeLabel: '🚨 À LA UNE • ANNONCE',
          badgeType: 'critical',
          title: ann.title,
          description: ann.summary,
          timeAgo: formatTimeAgo(ann.startAt || ann.createdAt),
          mediaUrl: ann.mediaUrl || undefined,
          posterUrl: (ann as any).posterUrl,
          mediaType: (ann.mediaUrl?.includes('/videos/') || ann.mediaUrl?.endsWith('.mp4')) ? 'VIDEO' : 'PHOTO',
          ctaText: 'Lire l\'annonce',
          onClick: () => {
            if (onSelectAnnouncement) {
              onSelectAnnouncement(ann.id);
            } else {
              window.history.pushState({}, '', `/?route=announcement&id=${ann.id}`);
              window.dispatchEvent(new Event('popstate'));
            }
          }
        });
      }
    });

    // 1. Alertes critiques officielles directes (toujours prioritaires si actives)
    const activeCriticalAlert = (cityAlerts || []).find(a => 
      (a.status === 'ACTIVE' || a.status === 'PENDING_REVIEW') && 
      (a.severity === 'critique' || a.severity === 'eleve')
    );
    const mostRecentCriticalIncident = criticalIncidents[0];

    if (activeCriticalAlert) {
      const alertId = activeCriticalAlert.alertId || (activeCriticalAlert as any).id || 'alert-critical';
      const alertLocation = formatAlertTerritory(activeCriticalAlert) || activeCriticalAlert.location?.addressName || selectedCity.name;
      cards.push({
        id: `trend-alert-${alertId}`,
        type: 'CRITICAL_ALERT',
        badgeLabel: '🔴 ALERTE OFFICIELLE',
        badgeType: 'critical',
        title: activeCriticalAlert.title,
        description: activeCriticalAlert.description,
        timeAgo: formatTimeAgo(activeCriticalAlert.createdAt),
        locationName: alertLocation,
        ctaText: 'Voir sur la carte',
        onClick: () => onNavigateTab('map')
      });
    } else if (mostRecentCriticalIncident) {
      cards.push({
        id: `trend-crit-${mostRecentCriticalIncident.id}`,
        type: 'CRITICAL_INCIDENT',
        badgeLabel: '🔴 INCIDENT CRITIQUE',
        badgeType: 'critical',
        title: mostRecentCriticalIncident.title,
        description: mostRecentCriticalIncident.description || 'Intervention recommandée dans la zone.',
        timeAgo: formatTimeAgo(mostRecentCriticalIncident.createdAt),
        locationName: `${mostRecentCriticalIncident.location.addressName} (${mostRecentCriticalIncident.location.district || mostRecentCriticalIncident.location.city})`,
        mediaUrl: mostRecentCriticalIncident.mediaUrl,
        posterUrl: mostRecentCriticalIncident.posterUrl,
        mediaType: (mostRecentCriticalIncident.mediaUrl?.includes('/videos/') || mostRecentCriticalIncident.mediaUrl?.endsWith('.mp4')) ? 'VIDEO' : 'PHOTO',
        ctaText: 'Voir sur la carte',
        onClick: () => onNavigateTab('map')
      });
    }

    // 2. Épinglées valides (non expirées, ordonnées)
    const validPinned = (trendsConfig.pinned || [])
      .filter(p => !p.expiresAt || new Date(p.expiresAt).getTime() > now)
      .sort((a, b) => a.order - b.order);

    const pinnedAddedIds = new Set<string>();

    validPinned.forEach(pinned => {
      const item = unifiedFeedItems.find(f => 
        f.id === pinned.pubId || 
        f.publicationData?.id === pinned.pubId || 
        f.incidentData?.id === pinned.pubId
      );
      if (item && cards.length < maxCards) {
        pinnedAddedIds.add(item.id);
        if (item.publicationData) pinnedAddedIds.add(item.publicationData.id);

        const humanConfs = TrendsService.getHumanConfirmationsCount(item);
        cards.push({
          id: `trend-pinned-${item.id}`,
          type: 'TOP_PUBLICATION',
          badgeLabel: `📌 ÉPINGLÉE • ${humanConfs} SOUTIENS`,
          badgeType: 'gold',
          title: item.title,
          description: item.publicationData?.details || item.incidentData?.description || `${item.authorName} • ${item.locationName}`,
          timeAgo: item.timeAgo,
          locationName: item.locationName,
          authorName: item.authorName,
          mediaUrl: item.mediaUrl,
          posterUrl: item.posterUrl,
          mediaType: item.mediaType === 'VIDEO' ? 'VIDEO' : 'PHOTO',
          ctaText: 'Voir le détail',
          onClick: () => {
            if (item.mediaUrl) {
              setZoomImageUrl(item.mediaUrl);
              setZoomMediaType(item.mediaType === 'VIDEO' ? 'VIDEO' : 'PHOTO');
            } else if (item.publicationData) {
              setSelectedCommentPub(item.publicationData);
            }
          }
        });
      }
    });

    // 2.5. Annonces du Fondateur Standards (non prioritaires)
    const standardAnnouncements = (publishedAnnouncements || [])
      .filter(a => !a.priority);

    standardAnnouncements.forEach(ann => {
      if (cards.length < maxCards) {
        cards.push({
          id: `trend-announcement-${ann.id}`,
          type: 'EDITORIAL',
          badgeLabel: ann.type === 'NOUVEAUTE' ? '✨ NOUVEAUTÉ' : ann.type === 'MISE_A_JOUR_A_VENIR' ? '🚀 À VENIR' : '📢 ANNONCE FONDATEUR',
          badgeType: 'info',
          title: ann.title,
          description: ann.summary,
          timeAgo: formatTimeAgo(ann.startAt || ann.createdAt),
          mediaUrl: ann.mediaUrl || undefined,
          mediaType: (ann.mediaUrl?.includes('/videos/') || ann.mediaUrl?.endsWith('.mp4')) ? 'VIDEO' : 'PHOTO',
          ctaText: 'Consulter',
          onClick: () => {
            if (onSelectAnnouncement) {
              onSelectAnnouncement(ann.id);
            } else {
              window.history.pushState({}, '', `/?route=announcement&id=${ann.id}`);
              window.dispatchEvent(new Event('popstate'));
            }
          }
        });
      }
    });

    // 3. Automatiques si autoEnabled !== false
    if (trendsConfig.autoEnabled !== false && cards.length < maxCards) {
      const autoCandidates: { item: VigilanceFeedItem; score: number; humanConfs: number }[] = [];

      unifiedFeedItems.forEach(item => {
        const targetId = item.publicationData?.id || item.incidentData?.id || item.id;
        if (pinnedAddedIds.has(targetId) || hiddenSet.has(targetId)) return;
        if (item.status === 'RESOLVED') return;

        const humanConfs = TrendsService.getHumanConfirmationsCount(item);
        const minConfs = trendsConfig.autoMinConfirmations || 5;
        const windowHours = trendsConfig.autoWindowHours || 24;

        if (humanConfs >= minConfs) {
          const score = TrendsService.calculateTrendScore(humanConfs, item.timestamp, windowHours);
          if (score > 0) {
            autoCandidates.push({ item, score, humanConfs });
          }
        }
      });

      autoCandidates.sort((a, b) => b.score - a.score);

      for (const { item, humanConfs } of autoCandidates) {
        if (cards.length >= maxCards) break;
        cards.push({
          id: `trend-auto-${item.id}`,
          type: 'TOP_PUBLICATION',
          badgeLabel: `⭐ TENDANCE CITOYENNE • ${humanConfs} SOUTIENS`,
          badgeType: 'gold',
          title: item.title,
          description: item.publicationData?.details || item.incidentData?.description || `${item.authorName} • ${item.locationName}`,
          timeAgo: item.timeAgo,
          locationName: item.locationName,
          authorName: item.authorName,
          mediaUrl: item.mediaUrl,
          posterUrl: item.posterUrl,
          mediaType: item.mediaType === 'VIDEO' ? 'VIDEO' : 'PHOTO',
          ctaText: 'Voir le détail',
          onClick: () => {
            if (item.mediaUrl) {
              setZoomImageUrl(item.mediaUrl);
              setZoomMediaType(item.mediaType === 'VIDEO' ? 'VIDEO' : 'PHOTO');
            } else if (item.publicationData) {
              setSelectedCommentPub(item.publicationData);
            }
          }
        });
      }
    }

    // 4. Sommaire Raphaël si activé dans publicConfig/trends ET dans les préférences utilisateur ET module copilot visible
    const userPrefs = getStoredPreferences();
    if (showCopilot && trendsConfig.includeRaphaelSummary && userPrefs.raphaelSummary !== false && cards.length < maxCards) {
      const summaryRaw = raphaelSummaryText || `Bonjour ! Voici votre point de situation pour ${selectedCity.name}. La vigilance reste optimale sur les axes majeurs.`;
      const summaryCleanExcerpt = summaryRaw.replace(/\*\*/g, '').slice(0, 130).trim() + '...';
      cards.push({
        id: `trend-raphael-${selectedCity.id}`,
        type: 'RAPHAEL',
        badgeLabel: '🤖 RAPHAËL AI • SOMMAIRE DU JOUR',
        badgeType: 'gold',
        title: `Point de vigilance • ${selectedCity.name}`,
        description: summaryCleanExcerpt,
        ctaText: 'Parler à Raphaël',
        onClick: () => onOpenCopilot(summaryRaw)
      });
    }

    // 5. Message éditorial souverain si activé dans publicConfig/trends
    if (trendsConfig.includeEditorial && systemConfig?.globalBanner?.text && cards.length < maxCards) {
      cards.push({
        id: 'trend-editorial-system',
        type: 'EDITORIAL',
        badgeLabel: '📢 MESSAGE SOUVERAIN',
        badgeType: 'info',
        title: 'Information & Consignes Générales',
        description: systemConfig.globalBanner.text,
        ctaText: 'Lire les consignes',
        onClick: () => showToast(systemConfig.globalBanner.text)
      });
    }

    // S'il n'y a AUCUNE carte créée :
    // Afficher UNE SEULE carte "Situation calme & conseil du jour" (jamais de carte filler)
    if (cards.length === 0) {
      cards.push({
        id: `trend-calm-${selectedCity.id}`,
        type: 'CALM',
        badgeLabel: '🟢 SITUATION CALME',
        badgeType: 'emerald',
        title: `Sérénité territoriale • ${selectedCity.name}`,
        description: hasInsufficientData 
          ? "Trafic et conditions sécuritaires fluides. Signalez tout fait inhabituel pour renseigner la communauté."
          : generalRisk.advice,
        locationName: selectedCity.name,
        ctaText: showMap ? 'Consulter la carte' : 'Vigilance active',
        onClick: () => {
          if (showMap) onNavigateTab('map');
        }
      });
    }

    const sliced = cards.slice(0, maxCards);
    const prev = prevTrendCardsRef.current;
    if (
      prev.length === sliced.length &&
      prev.every((c, idx) =>
        c.id === sliced[idx].id &&
        c.title === sliced[idx].title &&
        c.description === sliced[idx].description &&
        c.badgeLabel === sliced[idx].badgeLabel &&
        c.mediaUrl === sliced[idx].mediaUrl &&
        c.posterUrl === sliced[idx].posterUrl
      )
    ) {
      return prev;
    }
    prevTrendCardsRef.current = sliced;
    return sliced;
  }, [
    trendsConfig, 
    cityAlerts, 
    criticalIncidents, 
    unifiedFeedItems, 
    selectedCity, 
    raphaelSummaryText, 
    systemConfig, 
    hasInsufficientData, 
    generalRisk,
    onNavigateTab,
    onOpenCopilot,
    publishedAnnouncements,
    onSelectAnnouncement,
    showCopilot,
    showMap
  ]);

  // -------------------------------------------------------------
  // DÉFILEMENT AUTOMATIQUE HORIZONTAL DES TENDANCES (Autoplay)
  // Défile seul toutes les 4.5 secondes + interaction manuelle au toucher
  // -------------------------------------------------------------
  useEffect(() => {
    if (isUserInteractingTrends || trendCards.length <= 1) return;

    const interval = setInterval(() => {
      setActiveTrendIndex((prevIndex) => {
        const nextIndex = (prevIndex + 1) % trendCards.length;
        if (trendsScrollRef.current) {
          const container = trendsScrollRef.current;
          const cardElement = container.children[nextIndex] as HTMLElement | undefined;
          if (cardElement) {
            container.scrollTo({
              left: cardElement.offsetLeft - container.offsetLeft,
              behavior: 'smooth'
            });
          } else {
            const cardWidth = container.clientWidth * 0.86;
            container.scrollTo({
              left: nextIndex * (cardWidth + 12),
              behavior: 'smooth'
            });
          }
        }
        return nextIndex;
      });
    }, 4500);

    return () => clearInterval(interval);
  }, [isUserInteractingTrends, trendCards.length]);

  // Pause pendant l'interaction utilisateur (toucher, swipe, souris)
  const handleUserInteractionStart = () => {
    setIsUserInteractingTrends(true);
    if (resumeTimerRef.current) {
      clearTimeout(resumeTimerRef.current);
    }
  };

  const handleUserInteractionEnd = () => {
    if (resumeTimerRef.current) {
      clearTimeout(resumeTimerRef.current);
    }
    // Reprise du défilement automatique après 4 secondes d'inactivité
    resumeTimerRef.current = setTimeout(() => {
      setIsUserInteractingTrends(false);
    }, 4000);
  };

  // Gestion du défilement manuel du carrousel de tendances
  const handleTrendsScroll = () => {
    if (!trendsScrollRef.current) return;
    const { scrollLeft, clientWidth } = trendsScrollRef.current;
    const cardWidth = clientWidth * 0.86;
    const newIndex = Math.min(
      trendCards.length - 1,
      Math.max(0, Math.round(scrollLeft / (cardWidth + 12)))
    );
    setActiveTrendIndex(newIndex);
  };

  const scrollToTrendIndex = (index: number) => {
    handleUserInteractionStart();
    if (trendsScrollRef.current) {
      const container = trendsScrollRef.current;
      const cardElement = container.children[index] as HTMLElement | undefined;
      if (cardElement) {
        container.scrollTo({
          left: cardElement.offsetLeft - container.offsetLeft,
          behavior: 'smooth'
        });
      } else {
        const cardWidth = container.clientWidth * 0.86;
        container.scrollTo({
          left: index * (cardWidth + 12),
          behavior: 'smooth'
        });
      }
    }
    setActiveTrendIndex(index);
    handleUserInteractionEnd();
  };

  // -------------------------------------------------------------
  // FIL COMMUNAUTAIRE EN CARROUSEL (Max 8 cartes + Carte Voir Tout)
  // -------------------------------------------------------------
  const carouselFeedItems = useMemo(() => {
    return unifiedFeedItems.slice(0, 8);
  }, [unifiedFeedItems]);

  // Gestion des fichiers photo/vidéo redirigeant directement vers le formulaire de signalement unique (source de vérité)
  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onNavigateTab('report', [file]);
    }
    e.target.value = '';
  };

  const handleVideoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 150 * 1024 * 1024) {
        setQuickError('La vidéo est trop volumineuse (maximum 150 Mo).');
        e.target.value = '';
        return;
      }
      onNavigateTab('report', [file]);
    }
    e.target.value = '';
  };

  const handlePublishSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingQuick) return;

    if (isGuest || !firebaseUser) {
      setIsPublishModalOpen(false);
      triggerAuthRequiredModal("Pour publier une observation citoyenne, vous devez vous connecter avec votre compte Google.");
      return;
    }

    if (!assertEmailVerifiedForAction({ user: user || firebaseUser })) {
      return;
    }

    if (!quickMediaPreview && !quickMediaFile) {
      setQuickError('Une photo ou une vidéo est obligatoire pour publier. Le texte seul est interdit.');
      return;
    }

    if (!quickDistrict || quickDistrict.trim() === '') {
      setQuickError("Veuillez renseigner explicitement votre quartier ou position avant de publier.");
      return;
    }

    setIsSubmittingQuick(true);
    setQuickError(null);

    try {
      if (quickMediaFile) {
        // Vidéo ET photo passent par la file d'envoi : la fenêtre se ferme tout de suite, le petit cercle sous l'en-tête affiche la progression
        const isQuickVideo = quickMediaType === 'VIDEO';
        const authorId = firebaseUser?.uid || auth?.currentUser?.uid || user.id;
        const authorPseudo = user.publicPseudo || generateStablePublicPseudo(authorId, user.role, user.name, user.email);
        const effectiveAvatar = getSafePublicAvatar(user, user.publicAvatar);
        const storageKey = `${isQuickVideo ? 'vid' : 'photo'}_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
        const filesMap = new Map<string, File>();
        filesMap.set(storageKey, quickMediaFile);

        try {
          const enqueuePromise = MediaJobQueue.enqueue({
            sourceForm: 'HOME_QUICK',
            caption: quickCaption.trim(),
            title: quickCaption.trim(),
            authorId,
            authorName: user.name,
            authorPseudo,
            authorAvatar: effectiveAvatar,
            authorLevel: user.level,
            city: selectedCity.name,
            district: quickDistrict || selectedCity.districts?.[0] || selectedCity.name,
            location: {
              city: selectedCity.name,
              district: quickDistrict || selectedCity.districts?.[0] || selectedCity.name,
              zone: selectedCity.name,
              addressName: quickDistrict ? `${quickDistrict}, ${selectedCity.name}` : selectedCity.name,
              lat: selectedCity.lat,
              lng: selectedCity.lng,
              latitude: selectedCity.lat,
              longitude: selectedCity.lng,
              isGpsConfirmed: false
            },
            allowLikes: quickAllowLikes,
            allowComments: quickAllowComments,
            likesDisabled: !quickAllowLikes,
            commentsDisabled: !quickAllowComments,
            videos: isQuickVideo ? [{
              id: `vid_${Date.now()}`,
              storageKey,
              name: quickMediaFile.name,
              size: quickMediaFile.size
            }] : [],
            ...(isQuickVideo ? {} : {
              photosToUpload: [{
                id: `photo_${Date.now()}`,
                storageKey,
                name: quickMediaFile.name,
                size: quickMediaFile.size
              }]
            })
          }, filesMap);

          let enqueueTimer: any;
          const timeoutPromise = new Promise<never>((_, reject) => {
            enqueueTimer = setTimeout(() => {
              reject(new Error("Délai de préparation de la vidéo dépassé (15s)"));
            }, 15000);
          });

          await Promise.race([enqueuePromise, timeoutPromise]).finally(() => {
            clearTimeout(enqueueTimer);
          });

          setQuickCaption('');
          setQuickMediaPreview(null);
          setQuickMediaFile(null);
          setQuickMediaType('PHOTO');
          setQuickAllowLikes(true);
          setQuickAllowComments(true);
          setIsPublishModalOpen(false);
          showToast('Ta publication est en cours d\'envoi');
          return;
        } catch (enqueueErr: any) {
          console.error('[HomeView] Erreur MediaJobQueue.enqueue:', enqueueErr);
          setQuickError(isQuickVideo ? "La vidéo n'a pas pu être préparée pour l'envoi. Essaie une vidéo plus courte ou réessaie." : "La photo n'a pas pu être préparée pour l'envoi. Réessaie.");
          // NE ferme PAS le formulaire, garde les médias choisis
          return;
        }
      }

      const authUser = await waitForAuthenticatedUser(12000);
      const token = await authUser.getIdToken(true);

      if (!quickMediaFile) {
        throw new Error("Aucun média sélectionné.");
      }

      const folder = quickMediaType === 'VIDEO' ? 'publications/videos' : 'publications/images';
      const uploadRes = await MediaUploadService.uploadFile(quickMediaFile, folder);
      
      if (!uploadRes.success || !uploadRes.mediaUrl) {
        throw new Error(uploadRes.error || "Échec du transfert média vers le stockage.");
      }

      const finalMediaUrl = uploadRes.mediaUrl;

      const authorId = firebaseUser?.uid || auth?.currentUser?.uid || user.id;
      const authorPseudo = user.publicPseudo || generateStablePublicPseudo(authorId, user.role, user.name, user.email);
      const effectiveAvatar = getSafePublicAvatar(user, user.publicAvatar);

      const result = await PublicationService.createPublication({
        authorId,
        authorName: user.name,
        authorPseudo,
        ...(effectiveAvatar ? { authorAvatar: effectiveAvatar } : {}),
        authorLevel: user.level,
        caption: quickCaption.trim(),
        mediaType: quickMediaType,
        mediaUrl: finalMediaUrl,
        ...(uploadRes.posterUrl ? { posterUrl: uploadRes.posterUrl } : {}),
        location: {
          city: selectedCity.name,
          district: quickDistrict || selectedCity.districts?.[0] || selectedCity.name,
          zone: selectedCity.name,
          addressName: quickDistrict ? `${quickDistrict}, ${selectedCity.name}` : selectedCity.name,
          lat: selectedCity.lat,
          lng: selectedCity.lng,
          latitude: selectedCity.lat,
          longitude: selectedCity.lng,
          isGpsConfirmed: false
        },
        visibility: 'PUBLIC',
        allowLikes: quickAllowLikes,
        allowComments: quickAllowComments,
        likesDisabled: !quickAllowLikes,
        commentsDisabled: !quickAllowComments
      });

      if (result.success) {
        setQuickCaption('');
        setQuickMediaPreview(null);
        setQuickMediaFile(null);
        setQuickMediaType('PHOTO');
        setQuickAllowLikes(true);
        setQuickAllowComments(true);
        setIsPublishModalOpen(false);
        showToast('✅ Publication citoyenne partagée.');
      } else {
        throw new Error(result.error || 'Erreur lors de la création.');
      }
    } catch (err: any) {
      console.error("[HomeView] handlePublishSubmit failed:", err);
      setQuickError(err.message || "Impossible de publier pour le moment.");
    } finally {
      setIsSubmittingQuick(false);
    }
  };

  // Action Soutenir / Like d'une publication (persistant Firestore)
  const handleToggleLike = async (pubId: string) => {
    if (isGuest || !firebaseUser) {
      triggerAuthRequiredModal("Pour aimer et soutenir une publication citoyenne, vous devez vous connecter avec votre compte Google.");
      return;
    }

    if (!assertEmailVerifiedForAction({ user: user || firebaseUser })) {
      return;
    }

    if (pendingVotesRef.current.has(pubId)) {
      return; // Ignore les clics rapides répétés
    }

    const pubToLike = publications.find(p => p.id === pubId);
    if (pubToLike?.isDerivedFromIncident || pubId.startsWith('inc_') || incidents.some(i => i.id === pubId)) {
      const targetIncId = pubToLike?.incidentId || pubToLike?.emergencyEventId || pubId;
      return await onVoteIncident(targetIncId, 'confirm');
    }
    if (!pubToLike) return;

    const originalPublications = [...publications];

    // Verrouiller la publication via ref sans provoquer un re-rendu supplémentaire
    pendingVotesRef.current.add(pubId);

    const currentLikedBy = Array.isArray(pubToLike.likedBy) ? [...pubToLike.likedBy] : [];
    const currentDislikedBy = Array.isArray(pubToLike.dislikedBy) ? [...pubToLike.dislikedBy] : [];
    const isAlreadyLiked = currentLikedBy.includes(firebaseUser.uid);
    
    let updatedLikedBy: string[];
    let updatedDislikedBy = [...currentDislikedBy];

    if (isAlreadyLiked) {
      updatedLikedBy = currentLikedBy.filter(id => id !== firebaseUser.uid);
    } else {
      updatedLikedBy = [...currentLikedBy.filter(id => id !== firebaseUser.uid), firebaseUser.uid];
      // Retrait automatique du dislike si présent
      updatedDislikedBy = updatedDislikedBy.filter(id => id !== firebaseUser.uid);
    }

    // MISE À JOUR OPTIMISTE LOCALE UNIQUE
    setPublications(prev => prev.map(p => p.id === pubId ? { 
      ...p, 
      likedBy: updatedLikedBy, 
      likesCount: updatedLikedBy.length,
      dislikedBy: updatedDislikedBy,
      dislikesCount: updatedDislikedBy.length
    } : p));

    try {
      const res = await PublicationService.toggleLike(pubId, firebaseUser.uid, user.id, !isAlreadyLiked);
      if (res && res.success) {
        const finalLikesCount = typeof res.likesCount === 'number' ? res.likesCount : updatedLikedBy.length;
        const finalDislikesCount = typeof res.dislikesCount === 'number' ? res.dislikesCount : updatedDislikedBy.length;
        if (finalLikesCount !== updatedLikedBy.length || finalDislikesCount !== updatedDislikedBy.length) {
          setPublications(prev => prev.map(p => p.id === pubId ? {
            ...p,
            likedBy: res.likedBy || updatedLikedBy,
            likesCount: finalLikesCount,
            dislikedBy: res.dislikedBy || updatedDislikedBy,
            dislikesCount: finalDislikesCount
          } : p));
        }
      } else {
        setPublications(originalPublications);
      }
      return res;
    } catch (err: any) {
      // Annulation unique en cas d'erreur
      setPublications(originalPublications);
      showToast(getVoteErrorMessage(err));
    } finally {
      pendingVotesRef.current.delete(pubId);
    }
  };

  // Action Contester / Dislike d'une publication
  const handleToggleDislike = async (pubId: string) => {
    if (isGuest || !firebaseUser) {
      triggerAuthRequiredModal("Pour contester ou voter sur une publication citoyenne, vous devez vous connecter avec votre compte Google.");
      return;
    }

    if (!assertEmailVerifiedForAction({ user: user || firebaseUser })) {
      return;
    }

    if (pendingVotesRef.current.has(pubId)) {
      return; // Ignore les clics rapides répétés
    }

    const pubToDislike = publications.find(p => p.id === pubId);
    if (pubToDislike?.isDerivedFromIncident || pubId.startsWith('inc_') || incidents.some(i => i.id === pubId)) {
      const targetIncId = pubToDislike?.incidentId || pubToDislike?.emergencyEventId || pubId;
      return await onVoteIncident(targetIncId, 'contest');
    }
    if (!pubToDislike) return;

    const originalPublications = [...publications];

    // Verrouiller la publication via ref sans provoquer un re-rendu supplémentaire
    pendingVotesRef.current.add(pubId);

    const currentDislikedBy = Array.isArray(pubToDislike.dislikedBy) ? [...pubToDislike.dislikedBy] : [];
    const currentLikedBy = Array.isArray(pubToDislike.likedBy) ? [...pubToDislike.likedBy] : [];
    const isAlreadyDisliked = currentDislikedBy.includes(firebaseUser.uid);
    
    let updatedDislikedBy: string[];
    let updatedLikedBy = [...currentLikedBy];

    if (isAlreadyDisliked) {
      updatedDislikedBy = currentDislikedBy.filter(id => id !== firebaseUser.uid);
    } else {
      updatedDislikedBy = [...currentDislikedBy.filter(id => id !== firebaseUser.uid), firebaseUser.uid];
      // Retrait automatique du like si présent
      updatedLikedBy = updatedLikedBy.filter(id => id !== firebaseUser.uid);
    }

    // MISE À JOUR OPTIMISTE LOCALE UNIQUE
    setPublications(prev => prev.map(p => p.id === pubId ? { 
      ...p, 
      dislikedBy: updatedDislikedBy, 
      dislikesCount: updatedDislikedBy.length,
      likedBy: updatedLikedBy,
      likesCount: updatedLikedBy.length
    } : p));

    try {
      const res = await PublicationService.toggleDislike(pubId, firebaseUser.uid, user.id, !isAlreadyDisliked);
      if (res && res.success) {
        const finalDislikesCount = typeof res.dislikesCount === 'number' ? res.dislikesCount : updatedDislikedBy.length;
        const finalLikesCount = typeof res.likesCount === 'number' ? res.likesCount : updatedLikedBy.length;
        if (finalDislikesCount !== updatedDislikedBy.length || finalLikesCount !== updatedLikedBy.length) {
          setPublications(prev => prev.map(p => p.id === pubId ? {
            ...p,
            dislikedBy: res.dislikedBy || updatedDislikedBy,
            dislikesCount: finalDislikesCount,
            likedBy: res.likedBy || updatedLikedBy,
            likesCount: finalLikesCount
          } : p));
        }
      } else {
        setPublications(originalPublications);
      }
      return res;
    } catch (err: any) {
      // Annulation unique en cas d'erreur
      setPublications(originalPublications);
      showToast(getVoteErrorMessage(err));
    } finally {
      pendingVotesRef.current.delete(pubId);
    }
  };

  // Action Partage d'une publication
  const handleSharePublication = async (pub: CitizenPublication) => {
    const shareText = `[AfriSOS] Témoignage de ${pub.authorName} à ${pub.location?.city || selectedCity.name} : "${pub.caption}"`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'AfriSOS Vigilance',
          text: shareText,
          url: window.location.href
        });
        showToast('Lien partagé.');
      } catch (err) {
        // Annulé par l'utilisateur
      }
    } else {
      try {
        await navigator.clipboard.writeText(shareText);
        showToast('Texte copié dans le presse-papier.');
      } catch {
        showToast('Partage indisponible sur cet appareil.');
      }
    }
  };

  // Action Signalement d'une publication
  const handleConfirmReport = async () => {
    if (!reportingPubId) return;
    if (isGuest || !firebaseUser) {
      setReportingPubId(null);
      triggerAuthRequiredModal("Pour signaler du contenu ou un abus, vous devez vous connecter.");
      return;
    }
    if (!assertEmailVerifiedForAction({ user: user || firebaseUser })) {
      setReportingPubId(null);
      return;
    }
    const res = await PublicationService.reportPublication(reportingPubId, user.id, reportReason);
    setReportingPubId(null);
    if (res.success) {
      showToast('Merci, publication signalée pour modération.');
    } else {
      showToast(res.error || 'Impossible de signaler cette publication.');
    }
  };

  // Modale Détail de la vigilance & lecture manuelle des vidéos du fil
  const [isVigilanceDetailOpen, setIsVigilanceDetailOpen] = useState(false);
  const [playingVideoIds, setPlayingVideoIds] = useState<Record<string, boolean>>({});

  // Alertes officielles actives datant de moins de 48 h pour le haut de l'accueil
  // (Les plus anciennes ou terminées restent dans Alertes › Terminées)
  const recentOfficialAlerts = useMemo(() => {
    const nowMs = Date.now();
    const maxAgeMs = 48 * 3600 * 1000;

    const isAlertOfficial = (alert: Alert) => {
      const creator = (alert.createdBy || '').toLowerCase();
      return (
        creator.includes('official') ||
        creator.includes('municipal') ||
        creator.includes('admin') ||
        creator.includes('pref') ||
        creator.includes('government') ||
        creator.includes('founder') ||
        Boolean((alert as any).isOfficial)
      );
    };

    const fromAlerts = (cityAlerts || []).filter((a) => {
      if (a.simulation) return false;
      if (a.status === 'RESOLVED' || a.status === 'EXPIRED' || a.status === 'CANCELLED') return false;
      if (!isAlertOfficial(a)) return false;
      const createdMs = new Date(a.createdAt).getTime();
      if (!Number.isFinite(createdMs) || nowMs - createdMs >= maxAgeMs) return false;
      if (a.expiresAt) {
        const expMs = new Date(a.expiresAt).getTime();
        if (Number.isFinite(expMs) && expMs <= nowMs) return false;
      }
      return a.status === 'ACTIVE' || a.status === 'ACKNOWLEDGED' || a.status === 'UPDATED';
    });

    return fromAlerts.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [cityAlerts]);


  // 0. Section En-tête & Informations de zone (zone_header)
  const renderZoneHeaderSection = () => (
    <section
      key="section-zone-header"
      className="p-3 sm:p-3.5 rounded-3xl bg-[var(--afrisos-surface)] border border-gray-800/85 light:border-[#E5E0D5] shadow-sm flex flex-wrap items-center justify-between gap-2.5"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-9 h-9 rounded-2xl bg-[var(--afrisos-gold)]/15 border border-[var(--afrisos-gold)]/35 flex items-center justify-center text-[var(--afrisos-gold)] shrink-0">
          <MapPin className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs font-black text-[#171513] dark:text-white truncate">
              {selectedCity.name}
            </span>
            <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-black uppercase bg-emerald-500/15 text-emerald-400 light:text-emerald-700 border border-emerald-500/30">
              {hasInsufficientData ? 'Calme' : generalRisk.label}
            </span>
          </div>
          <p className="text-[10px] text-gray-400 light:text-[#6B6661] truncate">
            {activeCityIncidents.length} incident(s) • {counts.publications} publication(s) terrain
          </p>
        </div>
      </div>
    </section>
  );

  // 3. ACTIONS RAPIDES (même composant, MÊMES dimensions, même forme de pastilles, même défilement sur mobile et PC)
  const renderQuickActionsSection = () => {
    if (!appPrefs.quickActionsEnabled) return null;

    const qaCfg = homeStudioConfig.quickActions || DEFAULT_HOME_STUDIO_CONFIG.quickActions;
    const isCompact = qaCfg.density !== 'comfortable';

    const isTripComingSoon = tripStatus === 'COMING_SOON';
    const isFamilyComingSoon = familyStatus === 'COMING_SOON';
    const isServicesComingSoon = servicesStatus === 'COMING_SOON';
    const isCopilotComingSoon = copilotStatus === 'COMING_SOON';

    const quickActionPills: {
      id: string;
      target?: string;
      label: string;
      subtitle: string;
      visible: boolean;
      isComingSoon?: boolean;
    }[] = [
      {
        id: 'trip_protection',
        label: 'Mon trajet',
        subtitle: 'Protection itinéraire',
        visible: showTripProtection,
        isComingSoon: isTripComingSoon
      },
      {
        id: 'family',
        label: 'Cercle familial',
        subtitle: 'Suivi & sécurité proches',
        visible: showFamily,
        isComingSoon: isFamilyComingSoon
      },
      {
        id: 'services',
        label: 'Services & Dépannage',
        subtitle: "Numéros d'urgence & secours 24/7",
        visible: showServicesShortcut,
        isComingSoon: isServicesComingSoon
      },
      {
        id: 'raphael_ia',
        label: 'Raphaël IA',
        subtitle: 'Copilote de sécurité',
        visible: showCopilotQuickAction,
        isComingSoon: isCopilotComingSoon
      }
    ];

    // Pages ajoutées par la personne : chacune remplace l'un des 4 raccourcis de départ
    const replaceMap = appPrefs.quickActionsReplace || {};
    const pillsWithReplacements = quickActionPills.map((pill) => {
      const pageId = replaceMap[pill.id];
      const page = pageId ? QUICK_PAGE_OPTIONS.find((p) => p.id === pageId) : undefined;
      if (!page || !onOpenPage) return pill;
      return {
        id: `page_${page.id}`,
        target: page.target,
        label: page.label,
        subtitle: page.subtitle,
        visible: isModuleVisible(page.moduleId) && (page.id !== 'sentinel' || sentinelAccessHome),
        isComingSoon: getModuleStatus(page.moduleId) === 'COMING_SOON',
        orderKey: pill.id
      } as (typeof quickActionPills)[number] & { orderKey?: string };
    });

    const orderMap = new Map(
      (appPrefs.quickActionsOrder || []).map((id, idx) => [id, idx])
    );

    const enabledItems = pillsWithReplacements
      .filter((item) => item.visible)
      .sort((a, b) => (orderMap.get(((a as any).orderKey ?? a.id) as any) ?? 99) - (orderMap.get(((b as any).orderKey ?? b.id) as any) ?? 99));
    if (enabledItems.length === 0) return null;

    const triggerAction = (item: (typeof quickActionPills)[number]) => {
      if (item.target && onOpenPage) { onOpenPage(item.target); return; }
      switch (item.id) {
        case 'trip_protection':
          onOpenTripProtection();
          break;
        case 'family':
          onOpenFamily?.();
          break;
        case 'services':
          onOpenServices?.();
          break;
        case 'raphael_ia':
          onOpenCopilot();
          break;
      }
    };

    const getActionVisual = (id: string) => {
      switch (id) {
        case 'trip_protection':
          return {
            icon: <Navigation className="w-4 h-4 text-emerald-400 shrink-0" />,
            accent: 'border-emerald-500/25 hover:border-emerald-500/60'
          };
        case 'family':
          return {
            icon: <Users className="w-4 h-4 text-indigo-400 shrink-0" />,
            accent: 'border-indigo-500/25 hover:border-indigo-500/60'
          };
        case 'services':
          return {
            icon: <PhoneCall className="w-4 h-4 text-orange-400 shrink-0" />,
            accent: 'border-orange-500/25 hover:border-orange-500/60'
          };
        case 'raphael_ia':
        default:
          return {
            icon: <Bot className="w-4 h-4 text-[var(--afrisos-gold)] shrink-0" />,
            accent: 'border-[var(--afrisos-gold)]/30 hover:border-[var(--afrisos-gold)]'
          };
      }
    };

    return (
      <section key="section-quick-actions" data-testid="home-quick-actions" className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-400 light:text-[#8C867E]">
            ACTIONS RAPIDES
          </span>
        </div>

        <div data-testid="home-quick-actions-row" className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
          {enabledItems.map((item) => {
            const vis = getActionVisual(item.id);
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`home-quick-action-${item.id}`}
                onClick={() => triggerAction(item)}
                className={`shrink-0 ${
                  isCompact ? 'py-2 px-3 rounded-2xl' : 'py-2.5 px-3.5 rounded-2xl'
                } bg-[var(--afrisos-surface)] light:bg-[#FFFFFF] border ${vis.accent} shadow-xs flex items-center gap-2 cursor-pointer active:scale-95 transition-all`}
              >
                {vis.icon}
                <div className="text-left min-w-0 flex items-center gap-1.5">
                  <div>
                    <span className="text-xs font-bold block whitespace-nowrap leading-tight text-[#171513] dark:text-white">
                      {item.label}
                    </span>
                    {!isCompact && (
                      <span className="text-[9px] block whitespace-nowrap leading-tight text-gray-400 light:text-[#6B6661]">
                        {item.subtitle}
                      </span>
                    )}
                  </div>
                  {item.isComingSoon && (
                    <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-500 border border-amber-500/30 shrink-0">
                      Bientôt
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>
    );
  };

  // 1. Section Tendances (trends)
  const renderTrendsSection = () =>
    !trendsConfig.enabled && !isFounderUser ? null : (
      <section key="section-trends" className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-base">🔥</span>
              <h2 className="text-xs font-mono font-black uppercase tracking-wider text-gray-300 light:text-[#4A453F]">
                TENDANCES • {selectedCity.name.toUpperCase()}
              </h2>
              {!trendsConfig.enabled && isFounderUser && (
                <span className="text-[9px] font-mono font-black uppercase px-2 py-0.5 rounded-full bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/30">
                  ⚠️ Désactivée (visible par vous seul)
                </span>
              )}
            </div>
            <span className="text-[10px] font-mono font-bold text-[var(--afrisos-gold)]">
              {activeTrendIndex + 1}/{trendCards.length}
            </span>
          </div>

        {/* Carrousel horizontal avec scroll-snap, défilement automatique et balayage manuel fluide */}
        <div 
          ref={trendsScrollRef}
          onScroll={handleTrendsScroll}
          onTouchStart={handleUserInteractionStart}
          onTouchEnd={handleUserInteractionEnd}
          onTouchCancel={handleUserInteractionEnd}
          onMouseDown={handleUserInteractionStart}
          onMouseUp={handleUserInteractionEnd}
          onMouseEnter={handleUserInteractionStart}
          onMouseLeave={handleUserInteractionEnd}
          className="flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-2 -mx-4 px-4 scroll-px-4 sm:mx-0 sm:px-0 sm:scroll-px-0 cursor-grab active:cursor-grabbing"
          style={{ touchAction: 'pan-x pan-y' }}
        >
          {trendCards.map((card) => {
            const isSingleTrendCard = trendCards.length === 1;
            const trendCardWidthClass = isSingleTrendCard ? 'w-full' : 'w-[calc(100%-24px)] sm:w-[390px]';
            return (
              <div
                key={card.id}
                onClick={card.onClick}
                className={`${trendCardWidthClass} h-[215px] min-h-[215px] max-h-[215px] shrink-0 snap-start p-4 sm:p-5 rounded-3xl bg-[var(--afrisos-surface)] border border-gray-800/80 light:border-[#E5E0D5] hover:border-[var(--afrisos-gold)]/60 shadow-md relative overflow-hidden flex flex-col justify-between cursor-pointer group active:scale-[0.99] transition-all`}
              >
                {/* Arrière-plan subtil ou miniature média si présente */}
                {card.mediaUrl ? (
                  <div className="absolute inset-0 z-0 bg-black" style={{ backgroundColor: '#09090b' }}>
                    {card.mediaType === 'VIDEO' ? (
                      card.posterUrl ? (
                        <img 
                          src={card.posterUrl} 
                          alt="" 
                          draggable={false}
                          onContextMenu={(e) => e.preventDefault()}
                          style={{ WebkitTouchCallout: 'none', userSelect: 'none' }}
                          className="w-full h-full object-cover select-none" 
                        />
                      ) : !PREVIEW_POSTERLESS_VIDEOS ? (
                        <div className="w-full h-full bg-black" style={{ backgroundColor: '#09090b' }} />
                      ) : (
                        <video 
                          src={card.mediaUrl?.includes('#') ? card.mediaUrl : `${card.mediaUrl}#t=0.1`} 
                          poster={card.posterUrl}
                          preload="metadata"
                          muted 
                          playsInline 
                          controlsList="nodownload noremoteplayback"
                          disablePictureInPicture
                          onContextMenu={(e) => e.preventDefault()}
                          onLoadedMetadata={(e) => {
                            try { e.currentTarget.currentTime = 0.5; } catch {}
                          }}
                          className="w-full h-full object-cover bg-black" 
                          style={{ backgroundColor: '#09090b' }}
                        />
                      )
                    ) : (
                      <img 
                        src={card.mediaUrl} 
                        alt="" 
                        loading="lazy" 
                        draggable={false}
                        onContextMenu={(e) => e.preventDefault()}
                        style={{ WebkitTouchCallout: 'none', userSelect: 'none' }}
                        className="w-full h-full object-cover select-none" 
                      />
                    )}
                     {/* Dégradé sombre de bas en haut (style inline pour garantir le noir en thème clair) */}
                     <div 
                       className="absolute inset-x-0 bottom-0 h-2/3 pointer-events-none" 
                       style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.55) 60%, rgba(0,0,0,0) 100%)' }}
                     />
                  </div>
                ) : (
                  <div className="absolute top-0 right-0 w-36 h-36 bg-[var(--afrisos-gold)]/10 rounded-full blur-2xl pointer-events-none" />
                )}

                {/* En-tête de la carte : Badge + Localisation / Heure */}
                <div className="relative z-10 flex items-center justify-between gap-2">
                  <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-mono font-black uppercase tracking-wider ${
                    card.badgeType === 'critical'
                      ? 'bg-red-600 text-white animate-pulse'
                      : card.badgeType === 'gold'
                      ? 'bg-[var(--afrisos-gold)]/20 text-[var(--afrisos-gold)] border border-[var(--afrisos-gold)]/40'
                      : card.badgeType === 'emerald'
                      ? 'bg-emerald-500/20 text-emerald-400 light:text-emerald-700 border border-emerald-500/30'
                      : 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                  }`}>
                    {card.badgeLabel}
                  </span>

                  {card.timeAgo && (
                    <span 
                      className={`text-[10px] font-mono font-bold flex items-center gap-1 ${
                        card.mediaUrl ? 'text-gray-200' : 'text-gray-400'
                      }`}
                      style={card.mediaUrl ? { color: '#e4e4e7', textShadow: '0 1px 2px rgba(0,0,0,0.8)' } : undefined}
                    >
                      <Clock className="w-3 h-3" />
                      <span>{card.timeAgo}</span>
                    </span>
                  )}
                </div>

                {/* Corps de la carte : Titre & Extrait */}
                <div className="relative z-10 space-y-1 my-auto">
                  <h3 
                    className={`text-[13px] font-black line-clamp-3 leading-snug group-hover:text-[var(--afrisos-gold)] transition-colors ${
                      card.mediaUrl ? 'text-white' : 'text-[#171513] dark:text-white'
                    }`}
                    style={card.mediaUrl ? { color: '#ffffff', textShadow: '0 1px 2px rgba(0,0,0,0.9)', fontWeight: 800 } : undefined}
                  >
                    {card.title}
                  </h3>
                  <p 
                    className={`text-[11px] line-clamp-2 leading-relaxed font-medium ${
                      card.mediaUrl ? 'text-gray-200' : 'text-gray-300 dark:text-gray-300 light:text-[#4A453F]'
                    }`}
                    style={card.mediaUrl ? { color: '#f4f4f5', textShadow: '0 1px 2px rgba(0,0,0,0.8)' } : undefined}
                  >
                    {card.description}
                  </p>
                </div>

                {/* Pied de la carte : Localisation / Auteur + CTA */}
                <div 
                  className={`relative z-10 flex items-center justify-between gap-2 pt-1 border-t text-[11px] ${
                    card.mediaUrl ? 'border-white/10' : 'border-white/5 light:border-black/5'
                  }`}
                >
                  <div className="flex items-center gap-1 font-bold truncate">
                    {card.locationName && (
                      <>
                        <MapPin className="w-3 h-3 text-[var(--afrisos-gold)] shrink-0" />
                        <span 
                          className={`truncate text-[10px] ${card.mediaUrl ? 'text-gray-200' : 'text-gray-400 light:text-[#6B6661]'}`}
                          style={card.mediaUrl ? { color: '#e4e4e7', textShadow: '0 1px 2px rgba(0,0,0,0.8)' } : undefined}
                        >
                          {card.locationName}
                        </span>
                      </>
                    )}
                  </div>

                  <span className="text-[10px] font-bold text-[var(--afrisos-gold)] flex items-center gap-0.5 shrink-0 group-hover:translate-x-0.5 transition-transform">
                    <span>{card.ctaText || 'Détails'}</span>
                    <ChevronRight className="w-3 h-3" />
                  </span>
                </div>
              </div>
            );
          })}
          {trendCards.length > 1 && <div className="w-4 shrink-0 h-1" />}
        </div>

        {/* Indicateurs de position (Dots) */}
        {trendCards.length > 1 && (
          <div className="flex items-center justify-center gap-1.5 pt-0.5">
            {trendCards.map((_, idx) => (
              <button
                key={idx}
                onClick={() => scrollToTrendIndex(idx)}
                className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                  idx === activeTrendIndex 
                    ? 'w-5 bg-[var(--afrisos-gold)]' 
                    : 'w-1.5 bg-gray-600/40 light:bg-gray-400/50 hover:bg-gray-500'
                }`}
                aria-label={`Carte tendance ${idx + 1}`}
              />
            ))}
          </div>
        )}
      </section>
    );

  // 4. ALERTE OFFICIELLE EN HAUT DE L'ACCUEIL (uniquement si elle date de moins de 48 h)
  const renderRecentOfficialAlertSection = () => {
    if (activeAlertsOff || recentOfficialAlerts.length === 0) return null;
    const topAlert = recentOfficialAlerts[0];
    const alertLoc =
      formatAlertTerritory(topAlert) || topAlert.location?.addressName || selectedCity.name;

    return (
      <section
        key="section-official-alert-48h"
        data-testid="home-official-alert-banner"
        className="p-3.5 rounded-3xl bg-red-950/35 light:bg-red-50 border border-red-500/50 light:border-red-300 shadow-sm space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="px-2.5 py-0.5 rounded-full text-[9px] font-mono font-black uppercase tracking-wider bg-red-600 text-white flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping shrink-0" />
            <span>ALERTE OFFICIELLE (&lt; 48H)</span>
          </span>
          <span className="text-[10px] font-mono font-bold text-red-300 light:text-red-700">
            {formatTimeAgo(topAlert.createdAt)}
          </span>
        </div>

        <div className="space-y-1">
          <h3 className="text-xs font-black text-white light:text-red-950 leading-snug">
            {topAlert.title}
          </h3>
          <p className="text-[11px] text-red-100/90 light:text-red-900 line-clamp-2 leading-relaxed">
            {topAlert.description}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-[10px] font-bold text-red-200 light:text-red-800 flex items-center gap-1 truncate">
            <MapPin className="w-3 h-3 shrink-0" />
            <span className="truncate">{alertLoc}</span>
          </span>
          <button
            type="button"
            onClick={() => onNavigateTab('alerts')}
            className="px-2.5 py-1 rounded-xl bg-red-600 hover:bg-red-700 text-white text-[10px] font-black uppercase tracking-wider shrink-0 cursor-pointer"
          >
            Voir l&apos;alerte
          </button>
        </div>
      </section>
    );
  };

  // 5. LIGNE D'ÉTAT UNIQUE « ● Situation calme » (un clic ouvre le détail de la vigilance avec les 3 compteurs)
  const renderVigilanceStatusLineSection = () => {
    if (!showRiskBanner) return null;
    const isCalm =
      hasInsufficientData ||
      generalRisk.label.toLowerCase() === 'normal' ||
      generalRisk.label.toLowerCase() === 'calme';
    const statusText = isCalm ? '● Situation calme' : `● ${generalRisk.label}`;

    return (
      <section key="section-vigilance-line" className="w-full">
        <button
          type="button"
          data-testid="vigilance-status-line"
          onClick={() => setIsVigilanceDetailOpen(true)}
          className="w-full py-2.5 px-3.5 rounded-2xl bg-[var(--afrisos-surface)] light:bg-[#FFFFFF] border border-gray-800/85 light:border-[#E5E0D5] hover:border-[var(--afrisos-gold)]/50 shadow-xs flex items-center justify-between gap-2 transition-all active:scale-[0.99] cursor-pointer text-left"
        >
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">
            <span
              className={`text-[11.5px] sm:text-xs font-black tracking-wide ${
                isCalm ? 'text-emerald-400 light:text-emerald-700' : 'text-amber-400 light:text-amber-700'
              }`}
              style={!isCalm && generalRisk.color ? { color: generalRisk.color } : undefined}
            >
              {statusText}
            </span>
            <span className="text-[10.5px] sm:text-[11px] text-gray-400 light:text-[#5A5248]">
              • {selectedCity.name}
            </span>
          </div>
          <div className="flex items-center gap-1 text-[10px] font-mono font-bold text-gray-400 light:text-[#5A5248] shrink-0 ml-auto">
            <span>Détail vigilance</span>
            <ChevronRight className="w-3.5 h-3.5 text-[var(--afrisos-gold)]" />
          </div>
        </button>
      </section>
    );
  };

  // 6. LE FIL « Dans ton quartier » : une seule colonne verticale (comme Instagram),
  //    l'annonce « Le lancement » épinglée en premier, vidéos sans lecture automatique.
  const renderCommunityFeedSection = () =>
    !showVigilanceFeed ? null : (
      <section
        key="section-community-feed"
        className="space-y-3 pt-1"
        id="community-feed-section"
        data-testid="neighborhood-vertical-feed"
      >
        {/* En-tête du fil */}
        <div className="flex items-center justify-between px-1 gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <Radio className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <h2
              className="text-xs font-black uppercase text-gray-200 light:text-[#171513] tracking-wider truncate"
              title="Dans ton quartier"
            >
              Dans ton quartier
            </h2>
          </div>

          {showPublications && onOpenPublications && (
            <button
              type="button"
              onClick={onOpenPublications}
              className="text-xs font-bold text-[var(--afrisos-gold)] hover:underline flex items-center gap-0.5 cursor-pointer shrink-0"
            >
              <span>Voir tout</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Colonne verticale unique (style Instagram) */}
        <div className="flex flex-col space-y-4">
          {/* Publications et signalements du quartier en colonne verticale (l'annonce officielle épinglée est toujours en tête si active) */}
          {unifiedFeedItems.slice(0, homeFeedVisibleCount).map((item) => {
            const inc = item.incidentData;
            const pubToRender: CitizenPublication = item.publicationData
              ? (Boolean(item.publicationData.isPinned) === Boolean(item.isPinned)
                  ? item.publicationData
                  : {
                      ...item.publicationData,
                      isPinned: Boolean(item.isPinned) || Boolean(item.publicationData.isPinned)
                    })
              : {
              id: inc?.id || item.id,
              authorId: inc?.authorId || user.id,
              authorName: inc?.authorName || 'Citoyen AfriSOS',
              authorPseudo: inc?.authorPseudo || 'Citoyen',
              authorAvatar: inc ? getSafePublicAvatar(inc as any, inc.authorAvatar) : undefined,
              authorLevel: inc?.authorLevel,
              caption: item.content || inc?.title || 'Signalement terrain',
              title: inc?.title || item.title,
              details: inc?.details,
              mediaType: item.mediaType === 'VIDEO' ? 'VIDEO' : 'PHOTO',
              mediaUrl: item.mediaUrl,
              posterUrl: inc?.posterUrl || item.posterUrl,
              media: inc?.media,
              createdAt: inc?.createdAt || item.timestamp,
              location: inc?.location ? {
                city: inc.location.city || '',
                district: inc.location.district || '',
                zone: (inc.location as any).zone || inc.location.city || '',
                addressName: inc.location.addressName || item.locationName || '',
                lat: inc.location.lat,
                lng: inc.location.lng,
                latitude: inc.location.lat,
                longitude: inc.location.lng,
                isGpsConfirmed: true
              } : undefined,
              status: 'PUBLISHED',
              deliveryStatus: 'sent',
              visibility: 'PUBLIC',
              reportCount: 0,
              reportedBy: [],
              likesCount: inc?.confirmationsCount ?? item.likesCount ?? 0,
              likedBy: inc?.confirmerIds || [],
              dislikesCount: inc?.contestationsCount ?? 0,
              dislikedBy: inc?.contesterIds || [],
              confirmationsCount: inc?.confirmationsCount ?? item.likesCount ?? 0,
              contestationsCount: inc?.contestationsCount ?? 0,
              commentsCount: item.commentsCount || 0,
              comments: [],
              incidentId: inc?.id || item.id,
              isDerivedFromIncident: true,
              isPinned: Boolean(item.isPinned),
              emergencyEventId: inc?.id || item.id,
              emergencyTitle: inc?.title || item.title
            };

            return (
              <FeedCard
                key={item.id}
                publication={pubToRender}
                currentUser={user}
                firebaseUser={firebaseUser}
                isGuest={isGuest}
                isSaved={savedPubIds.includes(pubToRender.id)}
                isSuperFounder={isSuperFounder}
                isVotePending={pendingVoteIds.has(pubToRender.id)}
                density="home"
                onToggleLike={handleToggleLike}
                onToggleDislike={handleToggleDislike}
                triggerAuthRequiredModal={triggerAuthRequiredModal}
                onOpenComments={(p) => setSelectedCommentPub(p)}
                onShare={handleSharePublication}
                onToggleSave={handleToggleSavePublication}
                onOpenMap={onOpenMap}
                onOpenReport={(pubId) => {
                  if (isGuest || !firebaseUser) {
                    triggerAuthRequiredModal("Pour signaler du contenu ou un abus, vous devez vous connecter.");
                    return;
                  }
                  if (!assertEmailVerifiedForAction({ user: user || firebaseUser })) {
                    return;
                  }
                  setReportingPubId(pubId);
                }}
                onDelete={handleDeletePublication}
                onFounderStatusChange={handleFounderStatusChange}
                onZoomMedia={(url, type, opts) => {
                  setZoomImageUrl(url);
                  setZoomMediaType(type);
                  setZoomResume(opts || null);
                }}
                hideShare={false}
              />
            );
          })}

          {/* « Voir plus » : charge 50 publications et signalements plus anciens */}
          {(unifiedFeedItems.length > homeFeedVisibleCount || PublicationRepository.canLoadMoreFeed?.() || IncidentRepository.canLoadMoreFeed?.()) && (
            <button
              type="button"
              data-testid="feed-load-more"
              disabled={isLoadingMoreFeed}
              onClick={() => {
                if (unifiedFeedItems.length > homeFeedVisibleCount) {
                  // D'abord, afficher les cartes déjà chargées ; on ne va chercher plus loin qu'ensuite
                  setHomeFeedVisibleCount((n) => n + HOME_FEED_FIRST_COUNT);
                  return;
                }
                setIsLoadingMoreFeed(true);
                PublicationRepository.loadMoreFeed?.();
                IncidentRepository.loadMoreFeed?.();
                window.setTimeout(() => setIsLoadingMoreFeed(false), 2500);
              }}
              className="w-full py-3 rounded-2xl border border-[var(--afrisos-gold)] text-[var(--afrisos-gold)] text-xs font-black uppercase tracking-wider disabled:opacity-50 cursor-pointer"
            >
              {isLoadingMoreFeed ? 'Chargement…' : 'Voir plus'}
            </button>
          )}
        </div>
      </section>
    );

  const { ref: pullRef, indicator: pullIndicator } = usePullToRefresh(async () => { await NotificationService.syncCitizenNotifications(); });

  return (
    <div ref={pullRef} className="w-full pb-[calc(var(--afrisos-bottom-nav-h,0px)+env(safe-area-inset-bottom,0px)+24px)] space-y-4">
      {pullIndicator}
      {/* TOAST FLOTTANT */}
      {toastMessage && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-2xl bg-[var(--afrisos-surface)] border border-[var(--afrisos-gold)]/60 text-[#171513] dark:text-white text-xs font-bold shadow-2xl flex items-center gap-2 animate-in fade-in slide-in-from-top-3">
          <span>{toastMessage}</span>
        </div>
      )}

      {/* INPUTS FICHIERS CACHÉS POUR PHOTO ET VIDÉO */}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handlePhotoSelect}
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={handleVideoSelect}
      />

      {/* NOUVEL ORDRE DE L'ACCUEIL (MOBILE ET PC) :
          3. Actions rapides
          4. Alerte officielle (< 48 h uniquement)
          5. Ligne d'état unique « ● Situation calme » (clic -> détail de la vigilance)
          6. Fil vertical « Dans ton quartier » (annonce « Le lancement » épinglée en premier) */}
      {renderQuickActionsSection()}
      {renderRecentOfficialAlertSection()}
      {isModuleVisible('outage_radar_card') && <OutageRadarCard />}
      {renderVigilanceStatusLineSection()}
      {renderCommunityFeedSection()}

      {/* MODALE / ÉCRAN DÉTAIL DE LA VIGILANCE (ouvert au clic sur « ● Situation calme ») */}
      {isVigilanceDetailOpen && (
        <div
          data-desktop-overlay="true"
          data-testid="vigilance-detail-modal"
          onClick={() => setIsVigilanceDetailOpen(false)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[var(--afrisos-surface)] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] rounded-3xl p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-gray-800 light:border-[#E5E0D5] pb-3">
              <div>
                <span className="text-[10px] font-mono font-black uppercase tracking-wider text-[var(--afrisos-gold)] block">
                  DÉTAIL DE LA VIGILANCE
                </span>
                <h3 className="text-sm font-black text-[#171513] dark:text-white">
                  {selectedCity.name} • {hasInsufficientData ? 'Situation calme' : generalRisk.label}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Fermer le détail de la vigilance"
                onClick={() => setIsVigilanceDetailOpen(false)}
                className="p-1.5 rounded-xl bg-white/5 light:bg-[#FAF7F0] text-gray-400 light:text-[#6B6661] hover:text-white light:hover:text-[#171513] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Grille des 3 compteurs : Incidents / Perturbations / Critiques */}
            <div className="grid grid-cols-3 gap-2.5 w-full">
              <div className="p-3 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] flex flex-col items-center justify-center text-center">
                <span className="text-base font-black font-mono text-[#171513] dark:text-white leading-none">
                  {activeCityIncidents.length + activeSovereignSignals.length}
                </span>
                <span className="text-[10px] font-bold text-gray-400 light:text-[#6B6661] mt-1">
                  Incidents
                </span>
              </div>

              <div className="p-3 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] flex flex-col items-center justify-center text-center">
                <span className="text-base font-black font-mono text-[#171513] dark:text-white leading-none">
                  {activeCityPerturbationsCount}
                </span>
                <span className="text-[10px] font-bold text-gray-400 light:text-[#6B6661] mt-1">
                  Perturbations
                </span>
              </div>

              <div className="p-3 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] flex flex-col items-center justify-center text-center">
                <span className="text-base font-black font-mono text-[#171513] dark:text-white leading-none">
                  {totalCriticalCount}
                </span>
                <span className="text-[10px] font-bold text-gray-400 light:text-[#6B6661] mt-1">
                  Critiques
                </span>
              </div>
            </div>

            <p className="text-xs text-gray-300 light:text-[#4A453F] leading-relaxed">
              💡 <strong className="text-[#171513] dark:text-white">{selectedCity.name} :</strong>{' '}
              {hasInsufficientData
                ? 'Trafic et conditions sécuritaires fluides. Signalez tout fait inhabituel pour renseigner le réseau.'
                : generalRisk.advice}
            </p>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-800 light:border-[#E5E0D5]">
              <div className="flex items-center gap-2">
                {showMap && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsVigilanceDetailOpen(false);
                      onNavigateTab('map');
                    }}
                    className="px-3 py-2 rounded-xl bg-white/5 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] text-xs font-bold text-[#171513] dark:text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    <MapIcon className="w-3.5 h-3.5 text-[var(--afrisos-gold)]" />
                    <span>Carte</span>
                  </button>
                )}
                {showIntelligence && onOpenIntelligence && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsVigilanceDetailOpen(false);
                      onOpenIntelligence();
                    }}
                    className="px-3 py-2 rounded-xl bg-white/5 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] text-xs font-bold text-[#171513] dark:text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    <Brain className="w-3.5 h-3.5 text-[var(--afrisos-gold)]" />
                    <span>Synthèse IA</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setIsVigilanceDetailOpen(false);
                  onNavigateTab('alerts');
                }}
                className="px-3 py-2 rounded-xl bg-[var(--afrisos-gold)]/15 border border-[var(--afrisos-gold)]/40 text-xs font-bold text-[var(--afrisos-gold)] light:text-[#8C6D14] cursor-pointer"
              >
                Alertes &amp; Terminées
              </button>
            </div>
          </div>
        </div>
      )}




      {/* ================================================== */}
      {/* 6. MODALE DE SIGNALEMENT CITOYEN                   */}
      {/* ================================================== */}
      {reportingPubId && (
        <div data-desktop-overlay="true" className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-sm bg-[var(--afrisos-surface)] light:bg-[#FFFFFF] border border-red-500/40 rounded-3xl p-5 space-y-4 shadow-2xl animate-bottom-sheet">
            <div className="flex items-center justify-between pb-1 border-b border-gray-800 light:border-[#E5E0D5]">
              <span className="text-xs font-black uppercase text-red-500 tracking-wider">
                Signaler cette publication
              </span>
              <button
                onClick={() => setReportingPubId(null)}
                className="p-1 text-gray-400 light:text-[#6B6661] hover:text-white light:hover:text-[#171513] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-gray-300 light:text-[#4A453F] leading-relaxed">
              La modération communautaire protège le fil communautaire en direct. Les publications recevant 3 signalements indépendants sont automatiquement suspendues.
            </p>

            <div className="space-y-1.5">
              {[
                'Contenu trompeur ou fausse information',
                'Fausses alertes ou panique injustifiée',
                'Propos haineux, diffamatoires ou agressifs',
                'Contenu publicitaire ou hors-sujet'
              ].map(reason => (
                <button
                  key={reason}
                  onClick={() => setReportReason(reason)}
                  className={`w-full p-2.5 rounded-xl text-left text-xs border transition-all cursor-pointer ${
                    reportReason === reason
                      ? 'bg-red-500/20 border-red-500 text-[#171513] dark:text-white font-bold'
                      : 'bg-black/30 light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5] text-gray-400 light:text-[#6B6661]'
                  }`}
                >
                  {reason}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                onClick={() => setReportingPubId(null)}
                className="py-2.5 rounded-xl bg-white/5 light:bg-[#FAF7F0] text-xs font-bold text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513] border border-transparent light:border-[#E5E0D5] cursor-pointer"
              >
                Annuler
              </button>
              <button
                onClick={handleConfirmReport}
                className="py-2.5 rounded-xl bg-red-600 text-xs font-bold text-white shadow-md hover:bg-red-700 active:scale-95 transition-all cursor-pointer"
              >
                Confirmer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================== */}
      {/* 7. MODALE DE ZOOM D'IMAGE ET DE VIDÉO (LECTEUR RÉDUIT) */}
      {/* ================================================== */}
      {zoomImageUrl && <MediaZoomViewer url={zoomImageUrl} type={zoomMediaType} startTime={zoomResume?.startTime} autoPlay={zoomResume?.autoPlay} onClose={() => { setZoomImageUrl(null); setZoomResume(null); }} />}

      {/* ================================================== */}
      {/* 8. BOTTOM-SHEET COMMENTAIRES TEMPS RÉEL            */}
      {/* ================================================== */}
      <CommentsBottomSheet
        isOpen={Boolean(selectedCommentPub)}
        publication={selectedCommentPub}
        onClose={() => setSelectedCommentPub(null)}
        onLikeToggle={handleToggleLike}
      />

      {/* ================================================== */}
      {/* 9. BOUTON SOS ROND FLOTTANT (Toujours rond et flottant sur le fil central) */}
      {/* ================================================== */}
      {onOpenSOS && (
        <div
          className="fixed bottom-0 pointer-events-none z-30"
          style={{ left: 'var(--afrisos-sidebar-w, 0px)', right: 'var(--afrisos-right-panel-w, 0px)' }}
        >
          <div className="w-full max-w-full md:max-w-2xl desktop:max-w-[820px] mx-auto relative h-0">
            <div 
              data-testid="floating-sos-container"
              className="absolute pointer-events-auto animate-in fade-in zoom-in duration-300 bottom-[calc(var(--afrisos-bottom-nav-h,0px)+env(safe-area-inset-bottom,0px)+16px-var(--afrisos-sos-shift,0px))] right-4 desktop:bottom-6 desktop:right-6"
            >
              <button
                data-testid="floating-sos-button"
                onClick={onOpenSOS}
                className="relative flex flex-col items-center justify-center w-12 h-12 rounded-full bg-gradient-to-tr from-red-700 via-red-600 to-amber-600 text-white shadow-2xl shadow-red-950/60 border-2 border-red-400/50 hover:scale-105 active:scale-95 transition-all group focus:outline-none cursor-pointer"
                title="Déclencher SOS Urgence Vitale"
                aria-label="Déclencher SOS Urgence Vitale"
              >
                <span className="absolute -inset-1 rounded-full bg-red-600/30 animate-ping pointer-events-none" />
                <ShieldAlert className="w-5 h-5 text-white drop-shadow group-hover:scale-110 transition-transform" />
                <span className="absolute -bottom-1 px-1.5 py-0.5 rounded-full bg-black/95 border border-red-500/60 text-[8px] font-black tracking-wider text-red-400 uppercase shadow-md">
                  SOS
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

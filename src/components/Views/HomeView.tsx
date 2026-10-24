import React, { useState, useEffect, useMemo, useRef } from 'react';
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
  Brain
} from 'lucide-react';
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
import { MediaUploadService } from '../../services/MediaUploadService';
import { useModuleRegistry, useSubFeature } from '../../context/ModuleRegistryContext';
import { useAuth } from '../../context/AuthContext';
import { waitForAuthenticatedUser } from '../../services/AuthService';
import { auth } from '../../config/firebase';
import { formatAlertTerritory, hasValidCoordinates } from '../../utils/territoryFormatters';
import { CopilotService } from '../../services/CopilotService';
import { RaphaelProgressService } from '../../services/RaphaelProgressService';
import { getStoredPreferences } from '../../utils/storage';

interface HomeViewProps {
  user: SentinelleUser;
  incidents: Incident[];
  selectedCity: CityPreset;
  onCityChange?: (city: CityPreset) => void;
  onNavigateTab: (tab: 'map' | 'report' | 'alerts' | 'profile') => void;
  onOpenSOS: () => void;
  onOpenCopilot: (query?: string) => void;
  onOpenExplore: () => void;
  onOpenTripProtection: () => void;
  onOpenServices?: () => void;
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
  const { isModuleOperationalForCitizen, isModuleVisible, getModuleStatus, isModuleCitizenVisible, getModule, getParentModule } = useModuleRegistry();
  const { isGuest, firebaseUser, triggerAuthRequiredModal, systemConfig } = useAuth();
  const showRiskBanner = isModuleOperationalForCitizen('home_risk_banner');
  const showVigilanceFeed = isModuleOperationalForCitizen('home_vigilance_feed');
  const showMap = isModuleOperationalForCitizen('map');
  const showIntelligence = isModuleOperationalForCitizen('intelligence');
  const showCopilot = isModuleOperationalForCitizen('copilot');
  const showTripProtection = isModuleVisible('trip_protection');
  const showPublications = isModuleVisible('publications');
  const showServicesShortcut = isModuleVisible('services');
  const quickReportSub = useSubFeature('quick_report');

  // États du fil et des données réelles
  const [publications, setPublications] = useState<CitizenPublication[]>([]);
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

  const isFounderUser = PublicationService.isFounder(user?.email || firebaseUser?.email);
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
      authorName: inc.authorName || 'Citoyen Sentinelle',
      authorAvatar: getSafePublicAvatar(inc as any, inc.authorAvatar),
      authorLevel: inc.authorLevel || 'Sentinelle Citoyenne',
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
    return PublicationService.isFounder(user.email);
  }, [user.email]);

  const handleDeletePublication = (pubId: string) => {
    if (!window.confirm('Voulez-vous supprimer définitivement cette publication ?')) {
      return;
    }
    const res = PublicationService.deletePublication(pubId, user.id, user.email);
    if (res.success) {
      showToast('Publication supprimée.');
      setPublications(prev => prev.filter(p => p.id !== pubId));
    } else {
      showToast(res.error || 'Suppression impossible.');
    }
  };

  const handleFounderStatusChange = (pubId: string, status: CitizenPublicationStatus) => {
    PublicationService.setPublicationStatus(pubId, status, user.email);
    showToast(`Statut mis à jour : ${status}`);
  };

  const handleToggleSavePublication = (pubId: string) => {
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
            return allowed.map(newPub => {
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
  const { feedItems: unifiedFeedItems, criticalIncidents } = useUnifiedFeed(
    alerts, 
    cityIncidents, 
    publications, 
    selectedCity, 
    currentUid, 
    { excludeMine: false }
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

    return cards.slice(0, maxCards);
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

  // Gestion des fichiers photo/vidéo pour la publication rapide
  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setQuickMediaFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setQuickMediaPreview(reader.result as string);
        setQuickMediaType('PHOTO');
        setIsPublishModalOpen(true);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleVideoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 150 * 1024 * 1024) {
        setQuickError('La vidéo est trop volumineuse (maximum 150 Mo).');
        e.target.value = '';
        return;
      }

      // Validation de la durée max 60,5 secondes
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.onloadedmetadata = () => {
        window.URL.revokeObjectURL(video.src);
        if (video.duration > 60.5) {
          setQuickError("Cette vidéo dépasse 1 minute. Choisis-en une plus courte.");
          e.target.value = '';
          return;
        }

        setQuickError(null);
        setQuickMediaType('VIDEO');
        setIsPublishModalOpen(true);
        const objUrl = URL.createObjectURL(file);
        setQuickMediaPreview(objUrl);
        setQuickMediaFile(file);
      };
      video.src = URL.createObjectURL(file);
    }
    e.target.value = '';
  };

  const handlePublishSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingQuick) return;
    if (!quickMediaPreview && !quickMediaFile) {
      setQuickError('Une photo ou une vidéo est obligatoire pour publier. Le texte seul est interdit.');
      return;
    }

    if (!quickDistrict || quickDistrict.trim() === '') {
      setQuickError("Veuillez renseigner explicitement votre quartier ou position avant de publier.");
      return;
    }

    if (isGuest || !firebaseUser) {
      triggerAuthRequiredModal("Pour publier une observation citoyenne, vous devez vous connecter avec votre compte Google.");
      return;
    }

    setIsSubmittingQuick(true);
    setQuickError(null);

    try {
      if (quickMediaType === 'VIDEO' && quickMediaFile) {
        const authorId = firebaseUser?.uid || auth?.currentUser?.uid || user.id;
        const authorPseudo = user.publicPseudo || generateStablePublicPseudo(authorId, user.role, user.name, user.email);
        const effectiveAvatar = getSafePublicAvatar(user, user.avatar);
        const storageKey = `vid_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
        const filesMap = new Map<string, File>();
        filesMap.set(storageKey, quickMediaFile);

        await MediaJobQueue.enqueue({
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
          videos: [{
            id: `vid_${Date.now()}`,
            storageKey,
            name: quickMediaFile.name,
            size: quickMediaFile.size
          }]
        }, filesMap);

        setQuickCaption('');
        setQuickMediaPreview(null);
        setQuickMediaFile(null);
        setQuickMediaType('PHOTO');
        setQuickAllowLikes(true);
        setQuickAllowComments(true);
        setIsPublishModalOpen(false);
        showToast('Ta publication est en cours d\'envoi');
        return;
      }

      const authUser = await waitForAuthenticatedUser(12000);
      const token = await authUser.getIdToken(true);

      if (!quickMediaFile) {
        throw new Error("Aucun média sélectionné.");
      }

      const folder = quickMediaType === 'VIDEO' ? 'publications/videos' : 'publications/images';
      const uploadRes = await MediaUploadService.uploadFile(quickMediaFile, folder);
      
      if (!uploadRes.success || !uploadRes.mediaUrl) {
        throw new Error(uploadRes.error || "Échec du transfert média vers R2.");
      }

      const finalMediaUrl = uploadRes.mediaUrl;

      const authorId = firebaseUser?.uid || auth?.currentUser?.uid || user.id;
      const authorPseudo = user.publicPseudo || generateStablePublicPseudo(authorId, user.role, user.name, user.email);
      const effectiveAvatar = getSafePublicAvatar(user, user.avatar);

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
        throw new Error(result.error || 'Erreur lors de la création Firestore.');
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

    if (pendingVotesRef.current.has(pubId)) {
      return; // Ignore les clics rapides répétés
    }

    const pubToLike = publications.find(p => p.id === pubId);
    if (!pubToLike) return;
    if (pubToLike.isDerivedFromIncident || pubId.startsWith('inc_')) {
      return; // Désactivé sur dérivés d'incidents
    }

    const originalPublications = [...publications];

    // Verrouiller la publication
    setPendingVoteIds(prev => new Set(prev).add(pubId));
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
      const res = await PublicationService.toggleLike(pubId, firebaseUser.uid, user.id);
      if (res && res.success) {
        setPublications(prev => prev.map(p => p.id === pubId ? {
          ...p,
          likedBy: res.likedBy || updatedLikedBy,
          likesCount: typeof res.likesCount === 'number' ? res.likesCount : updatedLikedBy.length,
          dislikedBy: res.dislikedBy || updatedDislikedBy,
          dislikesCount: typeof res.dislikesCount === 'number' ? res.dislikesCount : updatedDislikedBy.length
        } : p));
      }
    } catch (err: any) {
      // Annulation unique en cas d'erreur
      setPublications(originalPublications);
      showToast("Le vote n'a pas pu être enregistré, réessayez.");
    } finally {
      setPendingVoteIds(prev => {
        const next = new Set(prev);
        next.delete(pubId);
        return next;
      });
      pendingVotesRef.current.delete(pubId);
    }
  };

  // Action Contester / Dislike d'une publication
  const handleToggleDislike = async (pubId: string) => {
    if (isGuest || !firebaseUser) {
      triggerAuthRequiredModal("Pour contester ou voter sur une publication citoyenne, vous devez vous connecter avec votre compte Google.");
      return;
    }

    if (pendingVotesRef.current.has(pubId)) {
      return; // Ignore les clics rapides répétés
    }

    const pubToDislike = publications.find(p => p.id === pubId);
    if (!pubToDislike) return;
    if (pubToDislike.isDerivedFromIncident || pubId.startsWith('inc_')) {
      return; // Désactivé sur dérivés d'incidents
    }

    const originalPublications = [...publications];

    // Verrouiller la publication
    setPendingVoteIds(prev => new Set(prev).add(pubId));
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
      const res = await PublicationService.toggleDislike(pubId, firebaseUser.uid, user.id);
      if (res && res.success) {
        setPublications(prev => prev.map(p => p.id === pubId ? {
          ...p,
          dislikedBy: res.dislikedBy || updatedDislikedBy,
          dislikesCount: typeof res.dislikesCount === 'number' ? res.dislikesCount : updatedDislikedBy.length,
          likedBy: res.likedBy || updatedLikedBy,
          likesCount: typeof res.likesCount === 'number' ? res.likesCount : updatedLikedBy.length
        } : p));
      }
    } catch (err: any) {
      // Annulation unique en cas d'erreur
      setPublications(originalPublications);
      showToast("Le vote n'a pas pu être enregistré, réessayez.");
    } finally {
      setPendingVoteIds(prev => {
        const next = new Set(prev);
        next.delete(pubId);
        return next;
      });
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
    const res = await PublicationService.reportPublication(reportingPubId, user.id, reportReason);
    setReportingPubId(null);
    if (res.success) {
      showToast('Merci, publication signalée pour modération.');
    } else {
      showToast(res.error || 'Impossible de signaler cette publication.');
    }
  };

  // Détermination des sections actives selon le format (Android vs PC)
  const activeSectionsList = useMemo(() => {
    const rawList =
      isPcViewport && !homeStudioConfig.syncAndroidAndPc
        ? homeStudioConfig.pcSections
        : homeStudioConfig.androidSections;
    return [...(rawList || DEFAULT_HOME_STUDIO_CONFIG.androidSections)]
      .filter((sec) => {
        if (!sec.enabled) return false;
        // Le module d'action rapide n'est pas visible en mode PC
        if (isPcViewport && sec.id === 'quick_actions') return false;
        return true;
      })
      .sort((a, b) => a.order - b.order);
  }, [isPcViewport, homeStudioConfig]);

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

      {quickReportSub.active && (
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setQuickMediaType('PHOTO');
              photoInputRef.current?.click();
            }}
            className="px-2.5 py-1.5 rounded-xl bg-white/5 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] hover:border-[var(--afrisos-gold)]/50 text-[11px] font-bold text-gray-200 light:text-[#171513] flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all"
          >
            <Camera className="w-3.5 h-3.5 text-emerald-400" />
            <span>Photo</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setQuickMediaType('VIDEO');
              videoInputRef.current?.click();
            }}
            className="px-2.5 py-1.5 rounded-xl bg-white/5 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] hover:border-[var(--afrisos-gold)]/50 text-[11px] font-bold text-gray-200 light:text-[#171513] flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all"
          >
            <Video className="w-3.5 h-3.5 text-cyan-400" />
            <span>Vidéo</span>
          </button>
        </div>
      )}
    </section>
  );

  // Section Actions Rapides (quick_actions) — Horizontale compacte ou Grille configurable (masquée en mode PC)
  const renderQuickActionsSection = () => {
    // Masquage strict en mode PC : le mode PC dispose déjà du panneau latéral et des raccourcis
    if (isPcViewport) {
      return null;
    }

    const qaCfg = homeStudioConfig.quickActions || DEFAULT_HOME_STUDIO_CONFIG.quickActions;
    const enabledItems = [...(qaCfg.items || [])]
      .filter((item) => {
        if (!item.enabled) return false;
        if ((item.id === 'publish_photo' || item.id === 'publish_video') && !quickReportSub.active) return false;
        if (item.id === 'live_map' && !showMap) return false;
        if (item.id === 'raphael_ia' && !showCopilot) return false;
        return true;
      })
      .sort((a, b) => a.order - b.order);

    if (enabledItems.length === 0) return null;

    const isCompact = qaCfg.density !== 'comfortable';
    const isHorizontal = qaCfg.layout === 'horizontal';
    const gridColsClass =
      qaCfg.columns === 4
        ? 'grid-cols-2 sm:grid-cols-4'
        : qaCfg.columns === 2
        ? 'grid-cols-2'
        : 'grid-cols-3';

    const triggerAction = (id: string) => {
      switch (id) {
        case 'publish_photo':
          setQuickMediaType('PHOTO');
          photoInputRef.current?.click();
          break;
        case 'publish_video':
          setQuickMediaType('VIDEO');
          videoInputRef.current?.click();
          break;
        case 'report_incident':
          onNavigateTab('report');
          break;
        case 'live_map':
          onNavigateTab('map');
          break;
        case 'raphael_ia':
          onOpenCopilot();
          break;
        case 'explore_zone':
          onOpenExplore();
          break;
      }
    };

    const getActionVisual = (id: string) => {
      switch (id) {
        case 'publish_photo':
          return { icon: <Camera className="w-4 h-4 text-emerald-400 shrink-0" />, accent: 'border-emerald-500/25 hover:border-emerald-500/60' };
        case 'publish_video':
          return { icon: <Video className="w-4 h-4 text-cyan-400 shrink-0" />, accent: 'border-cyan-500/25 hover:border-cyan-500/60' };
        case 'report_incident':
          return { icon: <PlusCircle className="w-4 h-4 text-[var(--afrisos-gold)] shrink-0" />, accent: 'border-[var(--afrisos-gold)]/30 hover:border-[var(--afrisos-gold)]' };
        case 'live_map':
          return { icon: <MapIcon className="w-4 h-4 text-amber-400 shrink-0" />, accent: 'border-amber-500/25 hover:border-amber-500/60' };
        case 'raphael_ia':
          return { icon: <Sparkles className="w-4 h-4 text-[var(--afrisos-gold)] shrink-0" />, accent: 'border-[var(--afrisos-gold)]/30 hover:border-[var(--afrisos-gold)]' };
        case 'explore_zone':
        default:
          return { icon: <Compass className="w-4 h-4 text-blue-400 shrink-0" />, accent: 'border-blue-500/25 hover:border-blue-500/60' };
      }
    };

    return (
      <section key="section-quick-actions" className="desktop:hidden space-y-2">
        <div className="flex items-center justify-between px-1">
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-400 light:text-[#8C867E]">
            ACTIONS RAPIDES
          </span>
        </div>

        {isHorizontal ? (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
            {enabledItems.map((item) => {
              const vis = getActionVisual(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => triggerAction(item.id)}
                  className={`shrink-0 ${
                    isCompact ? 'py-2 px-3 rounded-2xl' : 'py-2.5 px-3.5 rounded-2xl'
                  } bg-[var(--afrisos-surface)] light:bg-[#FFFFFF] border ${vis.accent} shadow-xs flex items-center gap-2 cursor-pointer active:scale-95 transition-all`}
                >
                  {vis.icon}
                  <div className="text-left min-w-0">
                    <span className="text-xs font-bold text-[#171513] dark:text-white block whitespace-nowrap leading-tight">
                      {item.label}
                    </span>
                    {!isCompact && (
                      <span className="text-[9px] text-gray-400 light:text-[#6B6661] block whitespace-nowrap leading-tight">
                        {item.subtitle}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className={`grid ${gridColsClass} gap-2`}>
            {enabledItems.map((item) => {
              const vis = getActionVisual(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => triggerAction(item.id)}
                  className={`${
                    isCompact ? 'p-2.5 rounded-2xl' : 'p-3 rounded-2xl'
                  } bg-[var(--afrisos-surface)] light:bg-[#FFFFFF] border ${vis.accent} shadow-xs flex items-center gap-2.5 text-left cursor-pointer active:scale-98 transition-all min-w-0`}
                >
                  <div className="w-8 h-8 rounded-xl bg-white/5 light:bg-[#FAF7F0] flex items-center justify-center shrink-0">
                    {vis.icon}
                  </div>
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-[#171513] dark:text-white block truncate leading-tight">
                      {item.label}
                    </span>
                    <span className="text-[9px] text-gray-400 light:text-[#6B6661] block truncate leading-tight mt-0.5">
                      {item.subtitle}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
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
                      ) : (
                        <video 
                          src={card.mediaUrl} 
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

  // 2. Section Situation Vigilance (vigilance)
  const renderVigilanceSection = () =>
    !showRiskBanner ? null : (
      <section key="section-vigilance" className="p-3.5 sm:p-4 rounded-3xl bg-[var(--afrisos-surface)] border border-gray-800/85 light:border-[#E5E0D5] shadow-sm space-y-2.5">
        {/* Ligne En-tête : Titre & Liens Carte / Synthèse IA */}
          <div className="flex items-center justify-between gap-2 min-w-0">
            <span className="text-[10px] font-mono font-black uppercase tracking-wider text-gray-400 light:text-[#8C867E] truncate min-w-0" title={`Vigilance • ${selectedCity.name}`}>
              Vigilance • {selectedCity.name}
            </span>

            <div className="flex items-center gap-1 shrink-0">
              {showMap && (
                <button
                  onClick={() => onNavigateTab('map')}
                  className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/10 text-[var(--afrisos-gold)] border border-white/5 active:scale-95 transition-all cursor-pointer"
                  title="Carte"
                  aria-label="Carte"
                >
                  <MapIcon className="w-4 h-4" />
                </button>
              )}

              {showIntelligence && onOpenIntelligence && (
                <button
                  onClick={onOpenIntelligence}
                  className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/10 text-gray-400 light:text-[#6B6661] hover:text-[var(--afrisos-gold)] border border-white/5 active:scale-95 transition-all cursor-pointer"
                  title="Synthèse IA"
                  aria-label="Synthèse IA"
                >
                  <Brain className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Ligne Statut */}
          <div className="flex justify-start">
            {hasInsufficientData ? (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 light:text-emerald-700 font-black text-[10px]">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                <span>SITUATION CALME</span>
              </div>
            ) : (
              <div 
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-black text-[10px]"
                style={{ 
                  backgroundColor: `${generalRisk.color}18`, 
                  borderColor: `${generalRisk.color}40`, 
                  color: generalRisk.color 
                }}
              >
                <span className="w-1.5 h-1.5 rounded-full animate-pulse shrink-0" style={{ backgroundColor: generalRisk.color }} />
                <span>{generalRisk.label.toUpperCase()}</span>
              </div>
            )}
          </div>

          {/* Grille de 3 compteurs sur 3 colonnes égales, pleine largeur */}
          <div className="grid grid-cols-3 gap-2 w-full">
            <div className="p-2.5 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] flex flex-col items-center justify-center text-center">
              <span className="text-sm font-black font-mono text-[#171513] dark:text-white leading-none">
                {activeCityIncidents.length + activeSovereignSignals.length}
              </span>
              <span className="text-[9px] font-bold text-gray-400 light:text-[#6B6661] truncate w-full mt-1">
                Incidents
              </span>
            </div>

            <div className="p-2.5 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] flex flex-col items-center justify-center text-center">
              <span className="text-sm font-black font-mono text-[#171513] dark:text-white leading-none">
                {activeCityPerturbationsCount}
              </span>
              <span className="text-[9px] font-bold text-gray-400 light:text-[#6B6661] truncate w-full mt-1">
                Perturbations
              </span>
            </div>

            <div className="p-2.5 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] flex flex-col items-center justify-center text-center">
              <span className="text-sm font-black font-mono text-[#171513] dark:text-white leading-none">
                {totalCriticalCount}
              </span>
              <span className="text-[9px] font-bold text-gray-400 light:text-[#6B6661] truncate w-full mt-1">
                Critiques
              </span>
            </div>
          </div>

          {/* Phrase d'explication réduite à une seule ligne avec ellipsis */}
          <p className="text-[11px] text-gray-400 light:text-[#6B6661] leading-tight truncate pt-0.5" title={`${selectedCity.name} : ${hasInsufficientData ? "Trafic et conditions sécuritaires fluides." : generalRisk.advice}`}>
            💡 <strong className="text-gray-200 light:text-[#171513]">{selectedCity.name} :</strong>{' '}
            {hasInsufficientData
              ? "Trafic et conditions sécuritaires fluides. Signalez tout fait inhabituel pour renseigner le réseau."
              : generalRisk.advice
            }
          </p>
      </section>
    );

  // 3. Section Fil Communautaire en Direct (community_feed)
  const renderCommunityFeedSection = () =>
    !showVigilanceFeed ? null : (
      <section key="section-community-feed" className="space-y-2.5 pt-1" id="community-feed-section">
        {/* En-tête du fil et bouton Voir tout */}
          <div className="flex items-center justify-between px-1 gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <Radio className="w-3.5 h-3.5 text-emerald-400 animate-pulse shrink-0" />
              <h2 className="text-xs font-black uppercase text-gray-200 light:text-[#171513] tracking-wider truncate" title="Fil communautaire en direct">
                Fil communautaire en direct
              </h2>
            </div>
            
            {showPublications && onOpenPublications && (
              <button
                onClick={onOpenPublications}
                className="text-xs font-bold text-[var(--afrisos-gold)] hover:underline flex items-center gap-0.5 cursor-pointer shrink-0"
              >
                <span>Voir tout ({unifiedFeedItems.length})</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Carrousel horizontal du fil communautaire */}
          {unifiedFeedItems.length === 0 ? (
            <div className="w-[85%] sm:w-[360px] p-6 rounded-3xl bg-[var(--afrisos-surface)] border border-gray-800/85 light:border-[#E5E0D5] text-center space-y-2 shadow-sm">
              <span className="text-2xl block">🟢</span>
              <h4 className="text-xs font-black text-[#171513] dark:text-white">
                Aucun événement signalé en ce moment
              </h4>
              <p className="text-[11px] text-gray-400 light:text-[#6B6661]">
                La situation est calme sur {selectedCity.name}. Utilisez le bouton de signalement pour partager toute observation.
              </p>
            </div>
          ) : (
            <div 
              ref={feedScrollRef}
              className="flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-2 -mx-4 px-4 scroll-px-4 sm:mx-0 sm:px-0 sm:scroll-px-0 cursor-grab active:cursor-grabbing"
              style={{ touchAction: 'pan-x pan-y' }}
            >
              {carouselFeedItems.map((item) => {
                const isAlert = item.itemType === 'ALERT';
                const isIncident = item.itemType === 'INCIDENT';
                const isPub = item.itemType === 'PUBLICATION';
                const isResolved = item.status === 'RESOLVED';
                const mediaUrl = item.mediaUrl;
                const isVideo = item.mediaType === 'VIDEO';

                const isSingleFeedCard = (carouselFeedItems.length === 1) && !onOpenPublications;
                const feedCardWidthClass = isSingleFeedCard ? 'w-full' : 'w-[calc(100%-48px)] sm:w-[360px]';

                return (
                  <div
                    key={item.id}
                    className={`${feedCardWidthClass} shrink-0 snap-start p-3.5 rounded-3xl bg-[var(--afrisos-surface)] border border-gray-800/85 light:border-[#E5E0D5] hover:border-[var(--afrisos-gold)]/40 shadow-sm space-y-2.5 flex flex-col justify-between transition-all`}
                  >
                    {/* 1. Média au ratio fixe 16/9 (object-fit: cover, aucune bande vide) */}
                    {mediaUrl ? (
                      <div 
                        onClick={() => {
                          setZoomImageUrl(mediaUrl);
                          setZoomMediaType(isVideo ? 'VIDEO' : 'PHOTO');
                        }}
                        className="aspect-video w-full rounded-2xl overflow-hidden bg-black relative border border-gray-800/60 light:border-[#E5E0D5] cursor-pointer group shrink-0"
                        style={{ backgroundColor: '#09090b' }}
                      >
                        {isVideo ? (
                          <div className="relative w-full h-full flex items-center justify-center bg-zinc-950" style={{ backgroundColor: '#09090b' }}>
                            {item.posterUrl ? (
                              <img 
                                src={item.posterUrl} 
                                alt={item.title} 
                                draggable={false}
                                onContextMenu={(e) => e.preventDefault()}
                                style={{ WebkitTouchCallout: 'none', userSelect: 'none' }}
                                className="w-full h-full object-cover select-none group-hover:scale-105 transition-transform duration-300" 
                              />
                            ) : (
                              <video 
                                src={mediaUrl} 
                                preload="metadata"
                                muted 
                                playsInline 
                                controlsList="nodownload noremoteplayback"
                                disablePictureInPicture
                                onContextMenu={(e) => e.preventDefault()}
                                onLoadedMetadata={(e) => {
                                  try { e.currentTarget.currentTime = 0.5; } catch {}
                                }}
                                className="w-full h-full object-cover bg-zinc-950 group-hover:scale-105 transition-transform duration-300"
                                style={{ backgroundColor: '#09090b' }}
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                  const parent = e.currentTarget.parentElement;
                                  if (parent) {
                                    const placeholder = document.createElement('div');
                                    placeholder.className = "flex flex-col items-center justify-center gap-2 text-gray-400 bg-[#09090b] w-full h-full";
                                    placeholder.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-[var(--afrisos-gold)]"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg><span class="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Vidéo citoyenne</span>';
                                    parent.appendChild(placeholder);
                                  }
                                }}
                              />
                            )}
                            <div className="absolute inset-0 flex items-center justify-center group-hover:bg-black/15 transition-colors" style={{ backgroundColor: 'rgba(0, 0, 0, 0.25)' }}>
                              <div className="w-10 h-10 rounded-full bg-black/75 border border-white/30 text-white flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                                <Play className="w-5 h-5 ml-0.5 fill-white text-white" />
                              </div>
                            </div>
                          </div>
                        ) : (
                          <img 
                            src={mediaUrl} 
                            alt={item.title}
                            loading="lazy"
                            draggable={false}
                            onContextMenu={(e) => e.preventDefault()}
                            style={{ WebkitTouchCallout: 'none', userSelect: 'none' }}
                            className="w-full h-full object-cover select-none group-hover:scale-105 transition-transform duration-300"
                          />
                        )}
                        <div className="absolute top-2 right-2 p-1 rounded-lg bg-black/70 text-white backdrop-blur-sm opacity-90 group-hover:opacity-100 transition-opacity">
                          <Maximize2 className="w-3 h-3" />
                        </div>
                      </div>
                    ) : (
                      <div className="aspect-video w-full rounded-2xl overflow-hidden bg-gradient-to-br from-black/40 to-white/5 light:from-[#FAF7F0] light:to-[#E5E0D5] border border-gray-800/40 light:border-[#E5E0D5] flex items-center justify-center relative shrink-0">
                        <div className="text-center space-y-1">
                          <span className="text-2xl block">
                            {isAlert ? '🚨' : isIncident ? '⚠️' : '📸'}
                          </span>
                          <span className="text-[10px] font-mono font-bold text-gray-400 light:text-[#6B6661] uppercase tracking-wider block">
                            {item.badgeLabel}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* 2. Badges & Heure */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 truncate">
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-black uppercase tracking-wider truncate ${
                          item.isCritical && !isResolved
                            ? 'bg-red-600 text-white animate-pulse'
                            : item.badgeType === 'critical'
                            ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                            : item.badgeType === 'warning'
                            ? 'bg-amber-500/20 text-amber-400 light:text-amber-900 border border-amber-500/30'
                            : 'bg-white/10 light:bg-[#F5F5F0] text-gray-300 light:text-[#171513] border border-white/5 light:border-[#D5CEBF]'
                        }`}>
                          {item.badgeLabel}
                        </span>

                        {isResolved && (
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-emerald-500/20 text-emerald-400 light:text-emerald-900 shrink-0">
                            RÉSOLU
                          </span>
                        )}

                        {/* Indicateur Fondateur sur sa propre publication */}
                        {isPub && item.publicationData && isFounderUser && (item.publicationData.authorId === firebaseUser?.uid || item.publicationData.isOfficial) && (item.publicationData.likesDisabled || item.publicationData.commentsDisabled) && (
                          <span 
                            className="px-1.5 py-0.5 rounded-md text-[9px] font-mono font-bold bg-zinc-800 text-zinc-300 border border-zinc-700 flex items-center gap-1 shrink-0"
                            title={`Réglages publication : ${item.publicationData.likesDisabled ? "J'aime désactivés" : ""} ${item.publicationData.likesDisabled && item.publicationData.commentsDisabled ? "• " : ""}${item.publicationData.commentsDisabled ? "Commentaires désactivés" : ""}`}
                          >
                            <Sliders className="w-2.5 h-2.5 text-[#D4AF37]" />
                            <span>
                              {item.publicationData.likesDisabled && item.publicationData.commentsDisabled
                                ? 'Votes & Comm. off'
                                : item.publicationData.likesDisabled
                                ? 'Votes off'
                                : 'Comm. off'}
                            </span>
                          </span>
                        )}
                      </div>

                      <span className="text-[10px] font-mono text-gray-400 font-bold flex items-center gap-1 shrink-0">
                        <Clock className="w-3 h-3 text-gray-400" />
                        <span>{item.timeAgo}</span>
                      </span>
                    </div>

                    {/* 3. Titre propre & Pastilles */}
                    {(() => {
                      const parsed = parseCardText(item.title, item.content);
                      const displayTitle = parsed.cleanTitle || item.title || 'Signalement';
                      const hasDuplicateCaption = item.content && (item.content.trim() === displayTitle.trim() || displayTitle.includes(item.content.trim()) || item.content.startsWith('📋 Précisions'));
                      return (
                        <div className="space-y-1.5">
                          <h3 className="text-xs font-black text-[#171513] dark:text-white line-clamp-2 leading-snug">
                            {displayTitle}
                          </h3>
                          {parsed.pastilles.length > 0 && (
                            <div className="flex flex-wrap gap-1 items-center pt-0.5">
                              {parsed.pastilles.slice(0, 3).map((p, idx) => (
                                <span key={idx} className="px-2 py-0.5 rounded-lg bg-black/30 light:bg-[#F0ECE1] border border-white/10 light:border-[#E5E0D5] text-[10px] font-semibold text-gray-300 light:text-gray-700">
                                  {p}
                                </span>
                              ))}
                              {parsed.pastilles.length > 3 && (
                                <span className="px-1.5 py-0.5 rounded-lg bg-[var(--afrisos-gold)]/15 text-[var(--afrisos-gold)] text-[10px] font-black">
                                  +{parsed.pastilles.length - 3}
                                </span>
                              )}
                            </div>
                          )}
                          {item.content && !hasDuplicateCaption && (
                            <p className="text-[11px] text-gray-300 dark:text-gray-300 light:text-[#4A453F] line-clamp-2 leading-tight">
                              {item.content}
                            </p>
                          )}
                        </div>
                      );
                    })()}

                    {/* 4. Localisation */}
                    <div className="flex items-center gap-1 text-[11px] text-gray-400 light:text-[#171513] font-bold truncate">
                      <MapPin className="w-3.5 h-3.5 text-[var(--afrisos-gold)] shrink-0" />
                      <span className="truncate">{item.locationName}</span>
                    </div>

                    {/* 5. Barre d'actions */}
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-800/60 light:border-[#E5E0D5]">
                      {isIncident && item.incidentData && (
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => onVoteIncident(item.incidentData!.id, 'confirm')}
                            className={`px-2.5 py-1 rounded-xl border text-[11px] font-bold flex items-center gap-1 transition-all active:scale-95 cursor-pointer ${
                              item.incidentData.userVoted === 'confirm'
                                ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400 light:text-emerald-800'
                                : 'bg-white/5 light:bg-[#F5F5F0] border-white/10 light:border-[#D5CEBF] text-gray-300 light:text-[#171513] hover:border-emerald-500/50'
                            }`}
                          >
                            <ThumbsUp className="w-3 h-3" />
                            <span>{item.incidentData.confirmationsCount || 0}</span>
                          </button>

                          <button
                            onClick={() => onVoteIncident(item.incidentData!.id, 'contest')}
                            className={`px-2 py-1 rounded-xl border text-[11px] font-bold flex items-center gap-1 transition-all active:scale-95 cursor-pointer ${
                              item.incidentData.userVoted === 'contest'
                                ? 'bg-red-500/20 border-red-500 text-red-400 light:text-red-800'
                                : 'bg-white/5 light:bg-[#F5F5F0] border-white/10 light:border-[#D5CEBF] text-gray-400 light:text-[#171513] hover:border-red-500/50'
                            }`}
                          >
                            <ThumbsDown className="w-3 h-3" />
                            <span>{item.incidentData.contestationsCount || 0}</span>
                          </button>

                          <CommentButton
                            pubId={item.incidentData.id}
                            onClick={() => openIncidentCommentModal(item.incidentData!)}
                            initialCount={0}
                            id={`inc-comment-btn-${item.incidentData.id}`}
                          />

                          <button
                            onClick={() => onShareIncident(item.incidentData!)}
                            className="p-1.5 rounded-xl bg-white/5 light:bg-[#F5F5F0] border border-white/10 light:border-[#D5CEBF] text-gray-300 light:text-[#171513] hover:text-[var(--afrisos-gold)] transition-all active:scale-95 cursor-pointer"
                            title="Partager"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}

                      {isPub && item.publicationData && (() => {
                        const isDerived = Boolean(item.publicationData.isDerivedFromIncident || item.publicationData.id.startsWith('inc_'));
                        const isPending = pendingVoteIds.has(item.publicationData.id);
                        const isDisabled = isDerived || isPending;
                        return (
                        <div className="flex items-center gap-1.5">
                          {/* 1. 👍 et 2. 👎 — Masqués si likesDisabled */}
                          {!item.publicationData.likesDisabled && (
                            <>
                              <button
                                type="button"
                                disabled={isDisabled}
                                onClick={() => handleToggleLike(item.publicationData!.id)}
                                className={`px-2.5 py-1 rounded-xl border text-[11px] font-bold flex items-center gap-1 transition-all ${
                                  isDerived
                                    ? 'bg-white/[0.02] border-white/5 text-gray-500 opacity-60 cursor-not-allowed'
                                    : item.publicationData.likedBy?.includes(firebaseUser?.uid || '')
                                    ? 'bg-[var(--afrisos-gold)]/20 border-[var(--afrisos-gold)] text-[var(--afrisos-gold)] active:scale-95 cursor-pointer'
                                    : 'bg-white/5 light:bg-[#F5F5F0] border-white/10 light:border-[#D5CEBF] text-gray-300 light:text-[#171513] active:scale-95 cursor-pointer'
                                }`}
                                title={isDerived ? "Signalement issu d'un incident de terrain (vote non applicable)" : "Soutenir avec un pouce 👍"}
                              >
                                <ThumbsUp className="w-3 h-3" />
                                <span>{item.publicationData.likesCount || item.publicationData.likedBy?.length || 0}</span>
                              </button>

                              <button
                                type="button"
                                disabled={isDisabled}
                                onClick={() => handleToggleDislike(item.publicationData!.id)}
                                className={`px-2 py-1 rounded-xl border text-[11px] font-bold flex items-center gap-1 transition-all ${
                                  isDerived
                                    ? 'bg-white/[0.02] border-white/5 text-gray-500 opacity-60 cursor-not-allowed'
                                    : item.publicationData.dislikedBy?.includes(firebaseUser?.uid || '')
                                    ? 'bg-red-500/20 border-red-500 text-red-400 active:scale-95 cursor-pointer'
                                    : 'bg-white/5 light:bg-[#F5F5F0] border-white/10 light:border-[#D5CEBF] text-gray-400 light:text-[#171513] active:scale-95 cursor-pointer'
                                }`}
                                title={isDerived ? "Signalement issu d'un incident de terrain (vote non applicable)" : "Contester avec un pouce bas 👎"}
                              >
                                <ThumbsDown className="w-3 h-3" />
                                <span>{item.publicationData.dislikesCount || item.publicationData.dislikedBy?.length || 0}</span>
                              </button>
                            </>
                          )}

                          {/* 3. 💬 Commentaire — Grisé si commentsDisabled */}
                          {item.publicationData.commentsDisabled ? (
                            <div
                              className="px-2 py-1 rounded-xl border border-white/5 light:border-[#D5CEBF] bg-white/[0.02] light:bg-[#F5F5F0]/60 text-gray-400 light:text-gray-500 text-[10px] font-semibold flex items-center gap-1 cursor-not-allowed select-none"
                              title="Commentaires désactivés sur cette publication"
                            >
                              <MessageCircle className="w-3 h-3 opacity-40" />
                              <span>Commentaires désactivés</span>
                            </div>
                          ) : (
                            <CommentButton
                              pubId={item.publicationData.id}
                              onClick={() => setSelectedCommentPub(item.publicationData!)}
                              initialCount={item.publicationData.commentsCount || item.publicationData.comments?.length || 0}
                              id={`pub-comment-btn-${item.publicationData.id}`}
                            />
                          )}

                          <button
                            onClick={() => handleSharePublication(item.publicationData!)}
                            className="p-1.5 rounded-xl bg-white/5 light:bg-[#F5F5F0] border border-white/10 light:border-[#D5CEBF] text-gray-300 light:text-[#171513] hover:text-[var(--afrisos-gold)] transition-all active:scale-95 cursor-pointer"
                            title="Partager"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        );
                      })()}

                      {showMap && (() => {
                        const pub = item.publicationData;
                        const inc = item.incidentData;
                        
                        const isPubExpired = pub 
                          ? (pub.isIndefinite ? false : (isPublicationExpired(pub, incidents) || pub.currentStatus === 'termine' || pub.status === 'REMOVED')) 
                          : false;
                        const isIncExpired = inc 
                          ? (isIncidentExpired(inc) || inc.currentStatus === 'termine' || inc.intelligenceStatus === 'EXPIRED') 
                          : false;
                        const isExpiredOrDone = isPub ? isPubExpired : (isIncident ? isIncExpired : false);

                        const targetLat = pub ? (pub.location?.lat ?? pub.location?.latitude) : (inc ? inc.location?.lat : undefined);
                        const targetLng = pub ? (pub.location?.lng ?? pub.location?.longitude) : (inc ? inc.location?.lng : undefined);
                        const hasValidCoords = typeof targetLat === 'number' && typeof targetLng === 'number' && !isNaN(targetLat) && !isNaN(targetLng) && (targetLat !== 0 || targetLng !== 0);

                        const isMapDisabled = isExpiredOrDone || !hasValidCoords;

                        const handleCarouselMapClick = (e: React.MouseEvent) => {
                          e.stopPropagation();
                          if (isMapDisabled) return;
                          if (onOpenMap && (pub || inc)) {
                            const loc: CitizenPublicationLocation = {
                              lat: targetLat || 0,
                              lng: targetLng || 0,
                              latitude: targetLat || 0,
                              longitude: targetLng || 0,
                              addressName: (pub ? (pub.location?.addressName || pub.location?.district || pub.location?.city) : (inc ? (inc.location?.addressName || item.locationName) : '')) || 'Localisation',
                              city: (pub ? pub.location?.city : inc?.location?.city) || '',
                              district: (pub ? pub.location?.district : '') || ''
                            };
                            onOpenMap(loc, pub?.id || inc?.id);
                          } else {
                            onNavigateTab('map');
                          }
                        };

                        return (
                          <button
                            type="button"
                            disabled={isMapDisabled}
                            onClick={handleCarouselMapClick}
                            className={`px-2.5 py-1 rounded-xl border text-[11px] font-black flex items-center gap-0.5 transition-all ${
                              isMapDisabled
                                ? 'bg-gray-100 dark:bg-white/5 border-gray-200 dark:border-white/5 text-gray-400 dark:text-gray-600 opacity-50 cursor-not-allowed pointer-events-none'
                                : 'bg-[var(--afrisos-gold)]/10 hover:bg-[var(--afrisos-gold)]/20 text-[var(--afrisos-gold)] light:text-[#171513] border border-[var(--afrisos-gold)]/30 cursor-pointer active:scale-95'
                            }`}
                            title={isMapDisabled ? (isExpiredOrDone ? 'Événement expiré ou terminé' : 'Position GPS non disponible') : 'Voir sur la carte'}
                          >
                            <span>Carte</span>
                            <ChevronRight className="w-3 h-3" />
                          </button>
                        );
                      })()}
                    </div>
                  </div>
                );
              })}

              {/* Dernière carte du carrousel : "Voir tout" */}
              {showPublications && onOpenPublications && (
                <div
                  onClick={onOpenPublications}
                  className="w-[calc(100%-48px)] sm:w-[360px] shrink-0 snap-start p-6 rounded-3xl bg-gradient-to-br from-[var(--afrisos-surface)] to-[var(--afrisos-surface-secondary)] border border-[var(--afrisos-gold)]/40 hover:border-[var(--afrisos-gold)] shadow-md flex flex-col items-center justify-center text-center space-y-3 cursor-pointer group active:scale-[0.99] transition-all"
                >
                  <div className="w-12 h-12 rounded-2xl bg-[var(--afrisos-gold)]/10 flex items-center justify-center border border-[var(--afrisos-gold)]/30 group-hover:scale-110 transition-transform">
                    <Newspaper className="w-6 h-6 text-[var(--afrisos-gold)]" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-[#171513] dark:text-white">
                      Voir tout le fil en direct
                    </h3>
                    <p className="text-[11px] text-gray-400 light:text-[#6B6661] mt-1">
                      {unifiedFeedItems.length} publications et alertes sur {selectedCity.name}
                    </p>
                  </div>
                  <button className="px-4 py-2 rounded-xl bg-[var(--afrisos-gold)] text-black text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-md group-hover:bg-[var(--afrisos-gold-light)] transition-colors">
                    <span>Explorer le fil</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              {(carouselFeedItems.length > 0 || (showPublications && onOpenPublications)) && <div className="w-4 shrink-0 h-1" />}
            </div>
          )}
      </section>
    );

  // 4. Section Modules Complémentaires (complementary_modules)
  const renderComplementaryModulesSection = () => {
    if (!showTripProtection && !showPublications && !showServicesShortcut && !onOpenExpiredView) {
      return null;
    }

    const cmCfg = homeStudioConfig.complementaryModules || DEFAULT_HOME_STUDIO_CONFIG.complementaryModules;
    const isCompact = cmCfg.density !== 'comfortable';
    const gridColsClass =
      cmCfg.columns === 1
        ? 'grid-cols-1'
        : cmCfg.columns === 3
        ? 'grid-cols-2 sm:grid-cols-3'
        : 'grid-cols-2';

    const orderedItems = [...(cmCfg.items || DEFAULT_HOME_STUDIO_CONFIG.complementaryModules.items)]
      .filter((item) => item.enabled)
      .sort((a, b) => a.order - b.order);

    const renderedCards = orderedItems
      .map((item) => {
        if (item.id === 'trip_protection' && showTripProtection) {
          const status = getModuleStatus('trip_protection');
          const isComingSoon = status === 'COMING_SOON' || status === 'MAINTENANCE';
          return (
            <button
              key="cm-trip"
              onClick={() => onOpenTripProtection()}
              className={`${
                isCompact ? 'p-2.5 sm:p-3' : 'p-3.5 sm:p-4'
              } rounded-2xl bg-[var(--afrisos-surface)] light:bg-[#FFFFFF] border ${
                isComingSoon
                  ? 'border-amber-500/40 opacity-75'
                  : 'border-gray-800/85 light:border-[#E5E0D5] hover:border-[var(--afrisos-gold)]/50'
              } text-left transition-all active:scale-98 flex items-center justify-between cursor-pointer min-w-0`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-lg shrink-0">🧭</span>
                <div className="min-w-0">
                  <span className="text-xs font-bold text-[#171513] dark:text-white block truncate">
                    {item.label || 'Mon Trajet'}
                  </span>
                  <span className="text-[9px] text-gray-400 light:text-[#6B6661] block truncate">
                    {isComingSoon ? '⏳ Bientôt disponible' : item.subtitle || 'Protection itinéraire'}
                  </span>
                </div>
              </div>
              {isComingSoon && (
                <span className="text-[8px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 shrink-0">
                  Bientôt
                </span>
              )}
            </button>
          );
        }

        if (item.id === 'publications' && showPublications) {
          const status = getModuleStatus('publications');
          const isComingSoon = status === 'COMING_SOON' || status === 'MAINTENANCE';
          return (
            <button
              key="cm-publications"
              onClick={() => {
                if (onOpenPublications) {
                  onOpenPublications();
                } else {
                  setActiveFilter('PUBLICATIONS');
                  document.getElementById('community-feed-section')?.scrollIntoView({ behavior: 'smooth' });
                }
              }}
              className={`${
                isCompact ? 'p-2.5 sm:p-3' : 'p-3.5 sm:p-4'
              } rounded-2xl bg-[var(--afrisos-surface)] light:bg-[#FFFFFF] border ${
                isComingSoon
                  ? 'border-amber-500/40 opacity-75'
                  : 'border-gray-800/85 light:border-[#E5E0D5] hover:border-[var(--afrisos-gold)]/50'
              } text-left transition-all active:scale-98 flex items-center justify-between cursor-pointer min-w-0`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-lg shrink-0">📰</span>
                <div className="min-w-0">
                  <span className="text-xs font-bold text-[#171513] dark:text-white block truncate">
                    {item.label || 'Publications'}
                  </span>
                  <span className="text-[9px] text-gray-400 light:text-[#6B6661] block truncate">
                    {isComingSoon ? '⏳ Bientôt disponible' : `Photos & vidéos (${counts.publications})`}
                  </span>
                </div>
              </div>
              {isComingSoon && (
                <span className="text-[8px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 shrink-0">
                  Bientôt
                </span>
              )}
            </button>
          );
        }

        if (item.id === 'services' && showServicesShortcut) {
          const status = getModuleStatus('services');
          const parentMod = getParentModule('services');
          const parentStatus = parentMod ? parentMod.status : 'ACTIVE';
          const isComingSoon =
            status === 'COMING_SOON' ||
            status === 'MAINTENANCE' ||
            parentStatus === 'COMING_SOON' ||
            parentStatus === 'MAINTENANCE';
          return (
            <button
              key="cm-services"
              onClick={() => {
                if (onOpenServices) {
                  onOpenServices();
                } else {
                  window.history.pushState({}, '', '/?route=services');
                  window.dispatchEvent(new Event('popstate'));
                }
              }}
              className={`${
                isCompact ? 'p-2.5 sm:p-3' : 'p-3.5 sm:p-4'
              } rounded-2xl bg-[var(--afrisos-surface)] light:bg-[#FFFFFF] border ${
                isComingSoon
                  ? 'border-amber-500/40 opacity-75'
                  : 'border-gray-800/85 light:border-[#E5E0D5] hover:border-[var(--afrisos-gold)]/50'
              } text-left transition-all active:scale-98 flex items-center justify-between cursor-pointer min-w-0`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-lg shrink-0">💼</span>
                <div className="min-w-0">
                  <span className="text-xs font-bold text-[#171513] dark:text-white block truncate">
                    {item.label || 'Services Pro'}
                  </span>
                  <span className="text-[9px] text-gray-400 light:text-[#6B6661] block truncate">
                    {isComingSoon ? '⏳ Bientôt disponible' : item.subtitle || 'Dépannage & Sécurité'}
                  </span>
                </div>
              </div>
              {isComingSoon && (
                <span className="text-[8px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 shrink-0">
                  Bientôt
                </span>
              )}
            </button>
          );
        }

        if (item.id === 'expired' && onOpenExpiredView) {
          return (
            <button
              key="cm-expired"
              onClick={onOpenExpiredView}
              className={`${
                isCompact ? 'p-2.5 sm:p-3' : 'p-3.5 sm:p-4'
              } rounded-2xl bg-[var(--afrisos-surface)] light:bg-[#FFFFFF] border border-gray-800/85 light:border-[#E5E0D5] hover:border-[var(--afrisos-gold)]/50 text-left transition-all active:scale-98 flex items-center gap-2.5 cursor-pointer min-w-0`}
            >
              <span className="text-lg shrink-0">🕒</span>
              <div className="min-w-0">
                <span className="text-xs font-bold text-[#171513] dark:text-white block truncate">
                  {item.label || 'Expirés'}
                </span>
                <span className="text-[9px] text-gray-400 light:text-[#6B6661] block truncate">
                  {item.subtitle || 'Alertes terminées'}
                </span>
              </div>
            </button>
          );
        }

        return null;
      })
      .filter(Boolean);

    if (renderedCards.length === 0) return null;

    return (
      <section key="section-complementary-modules" className="pt-3 border-t border-gray-800/80 light:border-[#E5E0D5] space-y-2">
        <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-400 light:text-[#8C867E] px-1 block">
          MODULES COMPLÉMENTAIRES
        </span>
        <div className={`grid ${gridColsClass} gap-2`}>
          {renderedCards}
        </div>
      </section>
    );
  };

  const renderSectionById = (sectionId: HomeSectionId) => {
    switch (sectionId) {
      case 'zone_header':
        return renderZoneHeaderSection();
      case 'quick_actions':
        return renderQuickActionsSection();
      case 'trends':
        return renderTrendsSection();
      case 'vigilance':
        return renderVigilanceSection();
      case 'community_feed':
        return renderCommunityFeedSection();
      case 'complementary_modules':
        return renderComplementaryModulesSection();
      default:
        return null;
    }
  };

  return (
    <div className="w-full pb-[calc(var(--bottom-nav-total,72px)+36px)] space-y-5 animate-in fade-in duration-200">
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

      {/* RENDU DYNAMIQUE DES SECTIONS SELON LA CONFIGURATION DU STUDIO DE L'ACCUEIL */}
      {activeSectionsList.map((sec) => renderSectionById(sec.id))}


      {/* ================================================== */}
      {/* 5. MODALE DE PUBLICATION CITOYENNE RAPIDE          */}
      {/* ================================================== */}
      {isPublishModalOpen && (
        <div data-desktop-overlay="true" className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-lg bg-[var(--afrisos-surface)] light:bg-[#FFFFFF] border border-[var(--afrisos-gold)]/40 rounded-t-3xl sm:rounded-3xl p-5 space-y-4 max-h-[90vh] overflow-y-auto animate-bottom-sheet">
            <div className="flex items-center justify-between pb-2 border-b border-gray-800 light:border-[#E5E0D5]">
              <div className="flex items-center gap-2">
                <span className="text-base">📝</span>
                <h3 className="text-sm font-serif font-black uppercase text-[#171513] dark:text-white tracking-wide">
                  Nouvelle Publication Citoyenne
                </h3>
              </div>
              <button
                onClick={() => {
                  setIsPublishModalOpen(false);
                  setQuickCaption('');
                  setQuickMediaPreview(null);
                  setQuickMediaType('PHOTO');
                  setQuickError(null);
                }}
                className="p-1 rounded-xl text-gray-400 light:text-[#6B6661] hover:text-white light:hover:text-[#171513] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Avertissement sécurité & civisme */}
            <div className="p-3 rounded-2xl bg-[var(--afrisos-gold)]/10 border border-[var(--afrisos-gold)]/30 text-[11px] text-[var(--afrisos-gold)] leading-relaxed">
              ℹ️ Les publications partagent les informations du terrain avec votre quartier. Pour une urgence vitale immédiate, utilisez le bouton SOS rouge en bas d'écran.
            </div>

            {quickError && (
              <div className="p-3 rounded-xl bg-red-500/20 border border-red-500/40 text-red-400 text-xs font-bold">
                {quickError}
              </div>
            )}

            <form onSubmit={handlePublishSubmit} className="space-y-3.5">
              {/* Aperçu Média si sélectionné */}
              {quickMediaPreview ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--afrisos-gold)]">
                      {quickMediaType === 'PHOTO' ? '📷 Aperçu Photo' : '🎥 Aperçu Vidéo'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickMediaPreview(null);
                        setQuickMediaFile(null);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-red-600/20 text-red-400 hover:bg-red-600 hover:text-white border border-red-500/30 text-[10px] font-bold cursor-pointer"
                    >
                      Retirer le média
                    </button>
                  </div>
                  <div className="relative rounded-2xl overflow-hidden border border-gray-800 light:border-[#E5E0D5] bg-gray-100/40 dark:bg-white/5 max-h-56 flex items-center justify-center">
                    {quickMediaType === 'PHOTO' ? (
                      <img 
                        src={quickMediaPreview} 
                        alt="Aperçu du média" 
                        draggable={false}
                        onContextMenu={(e) => e.preventDefault()}
                        style={{ WebkitTouchCallout: 'none', userSelect: 'none' }}
                        className="w-full max-h-52 object-contain mx-auto select-none"
                      />
                    ) : (
                      <video 
                        src={quickMediaPreview} 
                        controls 
                        controlsList="nodownload noremoteplayback"
                        disablePictureInPicture
                        onContextMenu={(e) => e.preventDefault()}
                        className="w-full max-h-52 object-contain mx-auto"
                      />
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <span className="text-[11px] font-bold text-gray-300 light:text-[#171513] block">
                    Sélectionner un média obligatoire :
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setQuickMediaType('PHOTO');
                        photoInputRef.current?.click();
                      }}
                      className="py-3 px-3 rounded-2xl bg-white/5 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] hover:border-[var(--afrisos-gold)]/50 text-xs font-bold text-gray-200 light:text-[#171513] flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Camera className="w-4 h-4 text-emerald-400" />
                      <span>📷 Photo</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setQuickMediaType('VIDEO');
                        videoInputRef.current?.click();
                      }}
                      className="py-3 px-3 rounded-2xl bg-white/5 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] hover:border-[var(--afrisos-gold)]/50 text-xs font-bold text-gray-200 light:text-[#171513] flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Video className="w-4 h-4 text-cyan-400" />
                      <span>🎥 Vidéo</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Zone de texte facultative */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-mono font-bold uppercase text-gray-400 light:text-[#6B6661]">
                    Description (facultative)
                  </label>
                  <span className="text-[10px] text-gray-500 font-mono">
                    {quickCaption.length}/600
                  </span>
                </div>
                <textarea
                  value={quickCaption}
                  onChange={(e) => setQuickCaption(e.target.value)}
                  placeholder="Écrire une description... (facultatif)"
                  rows={3}
                  maxLength={600}
                  className="w-full p-3 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-xs text-[#171513] dark:text-white focus:border-[var(--afrisos-gold)] outline-none resize-none leading-relaxed"
                />
              </div>

              {/* Sélection du quartier/secteur */}
              {selectedCity.districts && selectedCity.districts.length > 0 && (
                <div className="space-y-1">
                  <label className="text-[10px] font-mono font-bold uppercase text-gray-400 light:text-[#6B6661]">
                    Secteur / Quartier ({selectedCity.name})
                  </label>
                  <select
                    value={quickDistrict}
                    onChange={(e) => setQuickDistrict(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-xs text-[#171513] dark:text-white focus:border-[var(--afrisos-gold)] outline-none"
                  >
                    {selectedCity.districts.map(d => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Section Paramètres avancés */}
              <div className="pt-2 border-t border-gray-800 light:border-[#E5E0D5] space-y-2">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-400 light:text-[#6B6661] block">
                  Paramètres avancés
                </span>
                <div className="space-y-2.5 bg-black/20 light:bg-[#FAF7F0] p-3 rounded-2xl border border-gray-800 light:border-[#E5E0D5]">
                  {/* Interrupteur 1: Autoriser les likes */}
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#171513] dark:text-white">
                      Autoriser les likes
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuickAllowLikes(!quickAllowLikes)}
                      className={`w-11 h-6 rounded-full transition-all relative cursor-pointer ${
                        quickAllowLikes ? 'bg-emerald-500' : 'bg-gray-400 dark:bg-gray-700'
                      }`}
                    >
                      <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all ${
                        quickAllowLikes ? 'left-6' : 'left-1'
                      }`} />
                    </button>
                  </div>

                  {/* Interrupteur 2: Autoriser les commentaires */}
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#171513] dark:text-white">
                      Autoriser les commentaires
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuickAllowComments(!quickAllowComments)}
                      className={`w-11 h-6 rounded-full transition-all relative cursor-pointer ${
                        quickAllowComments ? 'bg-emerald-500' : 'bg-gray-400 dark:bg-gray-700'
                      }`}
                    >
                      <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all ${
                        quickAllowComments ? 'left-6' : 'left-1'
                      }`} />
                    </button>
                  </div>
                </div>
              </div>

              {/* Boutons d'action */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsPublishModalOpen(false);
                    setQuickCaption('');
                    setQuickMediaPreview(null);
                    setQuickError(null);
                  }}
                  disabled={isSubmittingQuick}
                  className="py-3 px-4 rounded-2xl bg-white/5 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] text-gray-300 light:text-[#171513] font-bold text-xs flex items-center justify-center min-h-[44px] cursor-pointer disabled:opacity-40"
                >
                  Annuler
                </button>

                <button
                  type="submit"
                  disabled={!quickReportSub.active || !quickMediaPreview || isSubmittingQuick}
                  className="py-3 px-4 rounded-2xl bg-[var(--afrisos-gold)] hover:bg-[var(--afrisos-gold-light)] text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg disabled:opacity-40 disabled:pointer-events-none active:scale-98 transition-all min-h-[44px] cursor-pointer"
                  title={!quickReportSub.active ? 'Publication rapide désactivée par le Fondateur' : undefined}
                >
                  {isSubmittingQuick ? (
                    <span className="flex items-center justify-center gap-2 whitespace-nowrap">
                      <span className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin shrink-0"></span>
                      <span>Envoi en cours…</span>
                    </span>
                  ) : (
                    <span className="flex items-center justify-center gap-2 whitespace-nowrap">
                      <Send className="w-4 h-4 shrink-0" />
                      <span>{!quickReportSub.active ? 'Désactivé' : 'Publier'}</span>
                    </span>
                  )}
                </button>
              </div>
              {isSubmittingQuick && (
                <p className="text-center text-xs text-neutral-400 light:text-neutral-500 font-medium pt-1">
                  Ne ferme pas l'application
                </p>
              )}
            </form>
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
      {zoomImageUrl && (
        <div 
          data-desktop-overlay="true"
          onClick={() => setZoomImageUrl(null)}
          className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
        >
          <div 
            className="relative w-[92%] max-w-lg bg-[var(--afrisos-surface)] rounded-3xl border border-white/10 shadow-2xl overflow-hidden flex flex-col" 
            onClick={(e) => e.stopPropagation()}
            style={{ maxHeight: '55vh' }}
          >
            {/* Titre et Bouton Fermer discrets et visibles */}
            <div className="absolute top-3 right-3 z-10">
              <button
                onClick={() => setZoomImageUrl(null)}
                className="p-1.5 rounded-full bg-black/50 hover:bg-black/70 text-white backdrop-blur-sm transition-colors border border-white/10"
                title="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="w-full h-full bg-black flex items-center justify-center overflow-hidden">
              {zoomMediaType === 'VIDEO' ? (
                <video 
                  src={zoomImageUrl} 
                  controls 
                  playsInline
                  controlsList="nodownload noremoteplayback"
                  disablePictureInPicture
                  onContextMenu={(e) => e.preventDefault()}
                  onLoadedMetadata={(e) => {
                    try {
                      e.currentTarget.muted = false;
                      e.currentTarget.volume = 1;
                    } catch {}
                  }}
                  className="w-full h-full max-h-[55vh] object-contain mx-auto"
                />
              ) : (
                <img 
                  src={zoomImageUrl} 
                  alt="Agrandissement" 
                  draggable={false}
                  onContextMenu={(e) => e.preventDefault()}
                  style={{ WebkitTouchCallout: 'none', userSelect: 'none' }}
                  className="w-full h-full max-h-[55vh] object-contain mx-auto select-none"
                />
              )}
            </div>
          </div>
        </div>
      )}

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
              className="absolute pointer-events-auto animate-in fade-in zoom-in duration-300 bottom-[calc(var(--sos-bottom)+8px)] desktop:bottom-6 right-6"
            >
              <button
                onClick={onOpenSOS}
                className="relative flex flex-col items-center justify-center w-14 h-14 rounded-full bg-gradient-to-tr from-red-700 via-red-600 to-amber-600 text-white shadow-2xl shadow-red-950/60 border-2 border-red-400/50 hover:scale-105 active:scale-95 transition-all group focus:outline-none cursor-pointer"
                title="Déclencher SOS Urgence Vitale"
                aria-label="Déclencher SOS Urgence Vitale"
              >
                <span className="absolute -inset-1 rounded-full bg-red-600/30 animate-ping pointer-events-none" />
                <ShieldAlert className="w-6 h-6 text-white drop-shadow group-hover:scale-110 transition-transform" />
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

import React, { useState, useEffect, useMemo, useRef } from 'react';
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
  Briefcase,
  Bot,
  Users,
  Clock,
  ShieldAlert,
  Newspaper,
  Image as ImageIcon,
  MessageSquare,
  Bookmark,
  Navigation,
  User
} from 'lucide-react';
import { 
  Incident, 
  SentinelleUser, 
  CityPreset, 
  IncidentType, 
  Alert, 
  CitizenPublication,
  CitizenPublicationMediaType
} from '../../types';
import { calculateGeneralRisk, formatTimeAgo } from '../../utils/storage';
import { 
  filterIncidentsForCity, 
  filterAlertsForCity,
  calculateDistanceKm
} from '../../data/locations';
import { PublicationRepository } from '../../repositories/PublicationRepository';
import { PublicationService } from '../../services/PublicationService';
import { AlertRepository } from '../../repositories/AlertRepository';
import { CommentsBottomSheet } from '../publications/CommentsBottomSheet';
import { CommentButton } from '../publications/CommentButton';
import { MediaUploadService } from '../../services/MediaUploadService';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { useAuth } from '../../context/AuthContext';
import { waitForAuthenticatedUser } from '../../services/AuthService';
import { auth } from '../../config/firebase';
import { formatAlertTerritory, hasValidCoordinates } from '../../utils/territoryFormatters';

interface HomeViewProps {
  user: SentinelleUser;
  incidents: Incident[];
  selectedCity: CityPreset;
  onCityChange?: (city: CityPreset) => void;
  onNavigateTab: (tab: 'map' | 'report' | 'alerts' | 'profile') => void;
  onOpenSOS: () => void;
  onOpenCopilot: () => void;
  onOpenExplore: () => void;
  onOpenTripProtection: () => void;
  onOpenServices?: () => void;
  onOpenSentinelHub?: () => void;
  onOpenIntelligence?: () => void;
  onOpenInbox?: () => void;
  onOpenFounderDashboard?: () => void;
  onOpenFamily?: () => void;
  onOpenPublications?: () => void;
  initialFilter?: FeedFilter;
  onVoteIncident: (id: string, voteType: 'confirm' | 'contest') => void;
  onShareIncident: (incident: Incident) => void;
}

export type FeedFilter = 'ALL' | 'PUBLICATIONS' | 'EMERGENCIES' | 'NEARBY' | 'SAVED' | 'MINE';

type VigilanceItemType = 'ALERT' | 'INCIDENT' | 'PUBLICATION';

interface VigilanceFeedItem {
  id: string;
  itemType: VigilanceItemType;
  timestamp: string; // ISO String
  timeAgo: string;
  title?: string;
  content: string;
  badgeLabel: string;
  badgeType: 'critical' | 'warning' | 'community' | 'info';
  status: 'ACTIVE' | 'RECENT' | 'RESOLVED';
  isCritical: boolean;
  isNearby: boolean;
  locationName: string;
  // Payload for specific renderer
  alertData?: Alert;
  incidentData?: Incident;
  publicationData?: CitizenPublication;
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
  onOpenSentinelHub,
  onOpenIntelligence,
  onOpenInbox,
  onOpenFounderDashboard,
  onOpenFamily,
  onOpenPublications,
  initialFilter = 'ALL',
  onVoteIncident,
  onShareIncident
}) => {
  const { isModuleCitizenVisible } = useModuleRegistry();
  const { isGuest, firebaseUser, triggerAuthRequiredModal } = useAuth();
  const showMap = isModuleCitizenVisible('map');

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
  const [isSubmittingQuick, setIsSubmittingQuick] = useState(false);
  const [quickError, setQuickError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Modale de signalement citoyen
  const [reportingPubId, setReportingPubId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('Contenu trompeur ou fausse information');

  // Modale de zoom image
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [zoomMediaType, setZoomMediaType] = useState<'PHOTO' | 'VIDEO'>('PHOTO');

  // Modale / BottomSheet de commentaires en direct
  const [selectedCommentPub, setSelectedCommentPub] = useState<CitizenPublication | null>(null);

  const openIncidentCommentModal = (inc: Incident) => {
    const pubRepresentation: CitizenPublication = {
      id: inc.id,
      authorId: inc.authorId || user.id,
      authorName: inc.authorName || 'Citoyen Sentinelle',
      authorAvatar: inc.authorAvatar,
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
        const allowed = PublicationService.getPublicationsForUser(user.id, user.email);
        if (isMounted) {
          setPublications(allowed);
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
  }, [user.id, user.email]);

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
    return filterIncidentsForCity(incidents, selectedCity);
  }, [incidents, selectedCity]);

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
      case 'coupure': return <Zap className="w-4 h-4 text-[#D4AF37] shrink-0" />;
      default: return <AlertTriangle className="w-4 h-4 text-orange-500 shrink-0" />;
    }
  };

  // 4. Construction du flux unifié de vigilance territoriale
  const unifiedFeedItems = useMemo(() => {
    const items: VigilanceFeedItem[] = [];

    const cityAlerts = filterAlertsForCity(alerts, selectedCity);
    const validCityIncidents = filterIncidentsForCity(incidents, selectedCity);

    // A. ALERTES ACTIVES OU RÉCENTES DE LA ZONE
    cityAlerts.forEach((alt) => {
      const isResolved = alt.status === 'RESOLVED';
      const isCritical = alt.severity === 'critique' || alt.severity === 'eleve';
      const timestamp = alt.updatedAt || alt.createdAt;

      items.push({
        id: `alert_${alt.alertId}`,
        itemType: 'ALERT',
        timestamp,
        timeAgo: formatTimeAgo(timestamp),
        title: alt.title,
        content: alt.description,
        badgeLabel: isCritical ? '🚨 ALERTE CRITIQUE' : '⚠️ ALERTE ACTIVE',
        badgeType: isCritical ? 'critical' : 'warning',
        status: isResolved ? 'RESOLVED' : 'ACTIVE',
        isCritical,
        isNearby: true,
        locationName: formatAlertTerritory(alt),
        alertData: alt
      });
    });

    // B. ÉVÉNEMENTS & INCIDENTS DE SÉCURITÉ DU TERRAIN DE LA ZONE
    validCityIncidents.forEach((inc) => {
      const isResolved = inc.confidenceStatus === 'resolu';
      const isConfirmed = inc.confidenceStatus === 'confirme';
      const isCritical = inc.type === 'incendie' || inc.type === 'accident' || (inc.confirmationsCount || 0) >= 3;

      let badgeLabel = '🟡 SIGNALEMENT EN COURS';
      let badgeType: 'critical' | 'warning' | 'info' = 'warning';
      if (isConfirmed) {
        badgeLabel = '🔴 INCIDENT CONFIRMÉ';
        badgeType = 'critical';
      } else if (inc.confidenceStatus === 'peu_fiable') {
        badgeLabel = '🟢 PEU FIABLE / CONTESTÉ';
        badgeType = 'info';
      }

      items.push({
        id: `inc_${inc.id}`,
        itemType: 'INCIDENT',
        timestamp: inc.createdAt,
        timeAgo: formatTimeAgo(inc.createdAt),
        title: inc.title,
        content: inc.description || 'Incident signalé par un citoyen sentinelle.',
        badgeLabel,
        badgeType,
        status: isResolved ? 'RESOLVED' : 'ACTIVE',
        isCritical,
        isNearby: true,
        locationName: `${inc.location.addressName} (${inc.location.district || inc.location.city})`,
        incidentData: inc
      });
    });

    // C. PUBLICATIONS CITOYENNES DU TERRAIN (Photos & Vidéos)
    publications.forEach((pub) => {
      const timestamp = pub.createdAt;
      const isCritical = Boolean(pub.emergencyEventId || pub.incidentId);

      items.push({
        id: `pub_${pub.id}`,
        itemType: 'PUBLICATION',
        timestamp,
        timeAgo: formatTimeAgo(timestamp),
        title: pub.caption || (pub.mediaType === 'PHOTO' ? 'Photo citoyenne' : 'Vidéo citoyenne'),
        content: pub.caption || '',
        badgeLabel: pub.mediaType === 'PHOTO' ? '📷 PHOTO CITOYENNE' : '🎥 VIDÉO CITOYENNE',
        badgeType: 'info',
        status: 'ACTIVE',
        isCritical,
        isNearby: true,
        locationName: pub.location?.addressName || pub.location?.district || selectedCity.name,
        publicationData: pub
      });
    });

    // Tri temporel & priorités réelles :
    // 1. Les événements résolus vont naturellement en bas
    // 2. Les événements actifs et critiques restent prioritaires
    // 3. Ordonnancement chronologique strict par récence (newest first)
    return items.sort((a, b) => {
      const isTermA = a.status === 'RESOLVED';
      const isTermB = b.status === 'RESOLVED';
      if (isTermA && !isTermB) return 1;
      if (!isTermA && isTermB) return -1;

      // Alerte critique très récente (moins de 24h) priorisée en tête
      if (a.isCritical && !b.isCritical) {
        const ageA = Date.now() - new Date(a.timestamp).getTime();
        if (ageA < 24 * 3600 * 1000) return -1;
      }
      if (b.isCritical && !a.isCritical) {
        const ageB = Date.now() - new Date(b.timestamp).getTime();
        if (ageB < 24 * 3600 * 1000) return 1;
      }

      const timeA = new Date(a.timestamp).getTime() || 0;
      const timeB = new Date(b.timestamp).getTime() || 0;
      return timeB - timeA;
    });
  }, [alerts, incidents, publications, selectedCity]);

  // 5. Filtrage actif du fil communautaire en direct
  const filteredFeedItems = useMemo(() => {
    switch (activeFilter) {
      case 'EMERGENCIES':
        return unifiedFeedItems.filter(item => item.itemType === 'ALERT' || item.itemType === 'INCIDENT' || item.isCritical);
      case 'NEARBY':
        return unifiedFeedItems.filter(item => item.isNearby);
      case 'PUBLICATIONS':
        return unifiedFeedItems.filter(item => item.itemType === 'PUBLICATION' || (item.itemType === 'INCIDENT' && Boolean(item.incidentData?.mediaUrl)));
      case 'SAVED':
        return unifiedFeedItems.filter(item => item.itemType === 'PUBLICATION' && item.publicationData && savedPubIds.includes(item.publicationData.id));
      case 'MINE':
        return unifiedFeedItems.filter(item => {
          if (item.itemType === 'PUBLICATION' && item.publicationData) {
            return Boolean(firebaseUser && item.publicationData.authorId === firebaseUser.uid) || item.publicationData.authorId === user.id;
          }
          if (item.itemType === 'INCIDENT' && item.incidentData) {
            return Boolean(firebaseUser && item.incidentData.authorId === firebaseUser.uid) || item.incidentData.authorId === user.id;
          }
          return false;
        });
      case 'ALL':
      default:
        return unifiedFeedItems;
    }
  }, [unifiedFeedItems, activeFilter, savedPubIds, firebaseUser, user.id]);

  // Compteurs réels pour les filtres
  const counts = useMemo(() => {
    return {
      all: unifiedFeedItems.length,
      publications: unifiedFeedItems.filter(i => i.itemType === 'PUBLICATION' || (i.itemType === 'INCIDENT' && Boolean(i.incidentData?.mediaUrl))).length,
      emergencies: unifiedFeedItems.filter(i => i.itemType === 'ALERT' || i.itemType === 'INCIDENT' || i.isCritical).length,
      nearby: unifiedFeedItems.filter(i => i.isNearby).length,
      saved: unifiedFeedItems.filter(i => i.itemType === 'PUBLICATION' && i.publicationData && savedPubIds.includes(i.publicationData.id)).length,
      mine: unifiedFeedItems.filter(i => {
        if (i.itemType === 'PUBLICATION' && i.publicationData) {
          return Boolean(firebaseUser && i.publicationData.authorId === firebaseUser.uid) || i.publicationData.authorId === user.id;
        }
        if (i.itemType === 'INCIDENT' && i.incidentData) {
          return Boolean(firebaseUser && i.incidentData.authorId === firebaseUser.uid) || i.incidentData.authorId === user.id;
        }
        return false;
      }).length
    };
  }, [unifiedFeedItems, savedPubIds, firebaseUser, user.id]);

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
      setQuickMediaFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setQuickMediaPreview(reader.result as string);
        setQuickMediaType('VIDEO');
        setIsPublishModalOpen(true);
      };
      reader.readAsDataURL(file);
    }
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
    console.log("[DIAGNOSTIC] [STEP 1] QUICK_PUBLISH_START");

    try {
      console.log("[DIAGNOSTIC] [STEP 2] AUTH_CHECK");
      const authUser = await waitForAuthenticatedUser(12000);

      console.log("[DIAGNOSTIC] [STEP 3] TOKEN_GET_START");
      const token = await authUser.getIdToken(true);
      console.log("[DIAGNOSTIC] [STEP 4] TOKEN_GET_END", token ? "PRESENT" : "MISSING");

      if (!quickMediaFile) {
        throw new Error("Aucun média sélectionné.");
      }

      console.log(`[DIAGNOSTIC] [STEP 5] UPLOAD_START: ${quickMediaFile.name} (${quickMediaFile.size} bytes)`);
      const folder = quickMediaType === 'VIDEO' ? 'publications/videos' : 'publications/images';
      const uploadRes = await MediaUploadService.uploadFile(quickMediaFile, folder);
      console.log("[DIAGNOSTIC] [STEP 6] UPLOAD_RESULT_RECEIVED", {
        success: uploadRes.success,
        mediaUrl: uploadRes.mediaUrl ? 'PRESENT' : 'MISSING',
        error: uploadRes.error
      });
      
      if (!uploadRes.success || !uploadRes.mediaUrl) {
        throw new Error(uploadRes.error || "Échec du transfert média vers R2.");
      }

      const finalMediaUrl = uploadRes.mediaUrl;
      if (quickMediaType === 'VIDEO') {
        console.log('[VIDEO] FIRESTORE_SAVE');
      }
      console.log(`[DIAGNOSTIC] [STEP 7] FIRESTORE_CREATE_START. URL: ${finalMediaUrl}`);

      const result = await PublicationService.createPublication({
        authorId: firebaseUser?.uid || auth?.currentUser?.uid || user.id,
        authorName: user.name,
        authorAvatar: user.avatar,
        authorLevel: user.level,
        caption: quickCaption.trim(),
        mediaType: quickMediaType,
        mediaUrl: finalMediaUrl,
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
        visibility: 'PUBLIC'
      });

      if (result.success) {
        if (quickMediaType === 'VIDEO') {
          console.log('[VIDEO] COMPLETE');
        }
        console.log("[DIAGNOSTIC] [STEP 8] PUBLISH_COMPLETE. ID:", result.publication?.id);
        setQuickCaption('');
        setQuickMediaPreview(null);
        setQuickMediaFile(null);
        setQuickMediaType('PHOTO');
        setIsPublishModalOpen(false);
        showToast('✅ Publication citoyenne partagée.');
      } else {
        throw new Error(result.error || 'Erreur lors de la création Firestore.');
      }
    } catch (err: any) {
      console.error("[DIAGNOSTIC] [ERROR] handlePublishSubmit failed:", err);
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

    // MISE À JOUR OPTIMISTE LOCALE ET IMMUABLE (sans clignotement)
    const originalPublications = [...publications];
    const pubToLike = publications.find(p => p.id === pubId);
    if (!pubToLike) return;

    const currentLikedBy = Array.isArray(pubToLike.likedBy) ? [...pubToLike.likedBy] : [];
    const isAlreadyLiked = currentLikedBy.includes(firebaseUser.uid);
    let updatedLikedBy: string[];
    if (isAlreadyLiked) {
      updatedLikedBy = currentLikedBy.filter(id => id !== firebaseUser.uid);
    } else {
      updatedLikedBy = [...currentLikedBy.filter(id => id !== firebaseUser.uid), firebaseUser.uid];
    }

    setPublications(prev => prev.map(p => p.id === pubId ? { ...p, likedBy: updatedLikedBy, likesCount: updatedLikedBy.length } : p));

    try {
      await PublicationService.toggleLike(pubId, firebaseUser.uid, user.id);
    } catch (err: any) {
      // Annulation en cas d'erreur de base de données
      setPublications(originalPublications);
      showToast("Le vote n'a pas pu être enregistré, réessayez.");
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
        // Ignorer l'annulation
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
  const handleConfirmReport = () => {
    if (!reportingPubId) return;
    const res = PublicationService.reportPublication(reportingPubId, user.id, reportReason);
    setReportingPubId(null);
    if (res.success) {
      showToast('Merci, publication signalée pour modération.');
    } else {
      showToast(res.error || 'Impossible de signaler cette publication.');
    }
  };

  return (
    <div className="w-full pb-28 space-y-4 animate-in fade-in duration-200">
      
      {/* TOAST FLOTTANT */}
      {toastMessage && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#D4AF37]/60 text-[#171513] dark:text-white text-xs font-bold shadow-2xl flex items-center gap-2 animate-in fade-in slide-in-from-top-3">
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

      {/* -------------------------------------------------- */}
      {/* 1. CARTE COMPACTE DE SITUATION ACTUELLE            */}
      {/* -------------------------------------------------- */}
      <div className="p-4 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/85 light:border-[#E5E0D5] shadow-sm space-y-3">
        {/* Entête & Statut de Risque */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-mono font-black uppercase tracking-wider text-gray-400 light:text-[#8C867E]">
            SITUATION VIGILANCE • {selectedCity.name.toUpperCase()}
          </span>

          {showMap && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => onNavigateTab('map')}
                className="text-[11px] font-bold text-[#D4AF37] light:text-[#A98720] hover:underline flex items-center gap-0.5"
              >
                <span>Carte</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Badge d'état synthétique */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          {hasInsufficientData ? (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 light:text-emerald-700 font-black text-xs">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
              <span>SITUATION CALME & FLUIDE</span>
            </div>
          ) : (
            <div 
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full font-black text-xs"
              style={{ 
                backgroundColor: `${generalRisk.color}18`, 
                borderColor: `${generalRisk.color}40`, 
                color: generalRisk.color 
              }}
            >
              <span className="w-2.5 h-2.5 rounded-full animate-pulse shrink-0" style={{ backgroundColor: generalRisk.color }} />
              <span>{generalRisk.label.toUpperCase()}</span>
            </div>
          )}

          {isModuleCitizenVisible('intelligence') && onOpenIntelligence && (
            <button
              onClick={onOpenIntelligence}
              className="text-[10px] font-mono font-bold text-gray-400 light:text-[#6B6661] hover:text-[#D4AF37] flex items-center gap-1"
            >
              <span>🧠 Synthèse IA</span>
              <ChevronRight className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* 3 Métriques compactes */}
        <div className="grid grid-cols-3 gap-2 pt-1">
          <div className="p-2.5 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] text-center">
            <span className="text-base font-black font-mono text-[#171513] dark:text-white block leading-none">
              {cityIncidents.length}
            </span>
            <span className="text-[9px] font-bold text-gray-400 light:text-[#6B6661] leading-tight block mt-1">
              Incidents
            </span>
          </div>

          <div className="p-2.5 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] text-center">
            <span className="text-base font-black font-mono text-[#171513] dark:text-white block leading-none">
              {generalRisk.interruptedRoutes}
            </span>
            <span className="text-[9px] font-bold text-gray-400 light:text-[#6B6661] leading-tight block mt-1">
              Perturbations
            </span>
          </div>

          <div className="p-2.5 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] text-center">
            <span className="text-base font-black font-mono text-[#171513] dark:text-white block leading-none">
              {generalRisk.criticalCount}
            </span>
            <span className="text-[9px] font-bold text-gray-400 light:text-[#6B6661] leading-tight block mt-1">
              Critiques
            </span>
          </div>
        </div>

        {/* Conseil concis pour la zone */}
        <p className="text-[11px] text-gray-400 light:text-[#6B6661] leading-relaxed pt-0.5">
          💡 <strong className="text-gray-200 light:text-[#171513]">{selectedCity.name} :</strong>{' '}
          {hasInsufficientData
            ? "Trafic et conditions sécuritaires fluides. Signalez tout fait inhabituel pour renseigner le réseau."
            : generalRisk.advice
          }
        </p>
      </div>

      {/* -------------------------------------------------- */}
      {/* 2. ACTION DE PUBLICATION CITOYENNE (PHOTO / VIDÉO) */}
      {/* -------------------------------------------------- */}
      {isModuleCitizenVisible('publications') && (
        <div className="p-3.5 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#D4AF37]/35 light:border-[#D4AF37]/40 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <div className="flex items-center gap-2">
            <span className="text-base">📸</span>
            <span className="text-xs font-black uppercase text-[#171513] dark:text-white tracking-wide">
              Créer une publication
            </span>
          </div>
          <span className="text-[10px] text-gray-400 light:text-[#6B6661] font-medium">
            Photo ou Vidéo requise
          </span>
        </div>

        {/* Sélecteur Android-First : Uniquement Photo et Vidéo */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            id="home-btn-create-photo"
            onClick={() => {
              setQuickMediaType('PHOTO');
              photoInputRef.current?.click();
            }}
            className="py-3 px-3 rounded-2xl bg-white/5 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 text-xs font-bold text-gray-200 light:text-[#171513] flex items-center justify-center gap-2 active:scale-95 transition-all min-h-[48px]"
          >
            <Camera className="w-5 h-5 text-emerald-400 shrink-0" />
            <span>📷 Photo</span>
          </button>

          <button
            type="button"
            id="home-btn-create-video"
            onClick={() => {
              setQuickMediaType('VIDEO');
              videoInputRef.current?.click();
            }}
            className="py-3 px-3 rounded-2xl bg-white/5 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 text-xs font-bold text-gray-200 light:text-[#171513] flex items-center justify-center gap-2 active:scale-95 transition-all min-h-[48px]"
          >
            <Video className="w-5 h-5 text-cyan-400 shrink-0" />
            <span>🎥 Vidéo</span>
          </button>
        </div>
      </div>
      )}

      {/* -------------------------------------------------- */}
      {/* 3. FILTRES DU FIL COMMUNAUTAIRE EN DIRECT          */}
      {/* -------------------------------------------------- */}
      <div className="flex items-center gap-2 overflow-x-auto py-1 scrollbar-none">
        <button
          onClick={() => setActiveFilter('ALL')}
          className={`px-3.5 py-2 rounded-xl text-xs font-black whitespace-nowrap transition-all flex items-center gap-1.5 shrink-0 min-h-[40px] ${
            activeFilter === 'ALL'
              ? 'bg-[#D4AF37] text-black shadow-md'
              : 'bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] text-gray-300 light:text-[#4A453F]'
          }`}
        >
          <span>Tout</span>
          <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
            activeFilter === 'ALL' ? 'bg-black/20 text-black' : 'bg-white/10 light:bg-[#E5E0D5] text-gray-400 light:text-[#6B6661]'
          }`}>
            {counts.all}
          </span>
        </button>

        <button
          onClick={() => setActiveFilter('PUBLICATIONS')}
          className={`px-3.5 py-2 rounded-xl text-xs font-black whitespace-nowrap transition-all flex items-center gap-1.5 shrink-0 min-h-[40px] ${
            activeFilter === 'PUBLICATIONS'
              ? 'bg-[#D4AF37] text-black shadow-md'
              : 'bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] text-gray-300 light:text-[#4A453F]'
          }`}
        >
          <span>📰 Publications</span>
          <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
            activeFilter === 'PUBLICATIONS' ? 'bg-black/20 text-black' : 'bg-white/10 light:bg-[#E5E0D5] text-gray-400 light:text-[#6B6661]'
          }`}>
            {counts.publications}
          </span>
        </button>

        <button
          onClick={() => setActiveFilter('EMERGENCIES')}
          className={`px-3.5 py-2 rounded-xl text-xs font-black whitespace-nowrap transition-all flex items-center gap-1.5 shrink-0 min-h-[40px] ${
            activeFilter === 'EMERGENCIES'
              ? 'bg-red-600 text-white shadow-md shadow-red-500/20'
              : 'bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] text-gray-300 light:text-[#4A453F]'
          }`}
        >
          <span>🚨 Urgences</span>
          <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
            activeFilter === 'EMERGENCIES' ? 'bg-black/20 text-white' : 'bg-white/10 light:bg-[#E5E0D5] text-gray-400 light:text-[#6B6661]'
          }`}>
            {counts.emergencies}
          </span>
        </button>

        <button
          onClick={() => setActiveFilter('NEARBY')}
          className={`px-3.5 py-2 rounded-xl text-xs font-black whitespace-nowrap transition-all flex items-center gap-1.5 shrink-0 min-h-[40px] ${
            activeFilter === 'NEARBY'
              ? 'bg-emerald-600 text-white shadow-md'
              : 'bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] text-gray-300 light:text-[#4A453F]'
          }`}
        >
          <span>📍 À proximité</span>
          <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
            activeFilter === 'NEARBY' ? 'bg-black/20 text-white' : 'bg-white/10 light:bg-[#E5E0D5] text-gray-400 light:text-[#6B6661]'
          }`}>
            {counts.nearby}
          </span>
        </button>

        <button
          onClick={() => setActiveFilter('SAVED')}
          className={`px-3.5 py-2 rounded-xl text-xs font-black whitespace-nowrap transition-all flex items-center gap-1.5 shrink-0 min-h-[40px] ${
            activeFilter === 'SAVED'
              ? 'bg-[#D4AF37] text-black shadow-md'
              : 'bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] text-gray-300 light:text-[#4A453F]'
          }`}
        >
          <Bookmark className="w-3.5 h-3.5" />
          <span>Favoris</span>
          {counts.saved > 0 && (
            <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
              activeFilter === 'SAVED' ? 'bg-black/20 text-black' : 'bg-white/10 light:bg-[#E5E0D5] text-gray-400 light:text-[#6B6661]'
            }`}>
              {counts.saved}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveFilter('MINE')}
          className={`px-3.5 py-2 rounded-xl text-xs font-black whitespace-nowrap transition-all flex items-center gap-1.5 shrink-0 min-h-[40px] ${
            activeFilter === 'MINE'
              ? 'bg-[#D4AF37] text-black shadow-md'
              : 'bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] text-gray-300 light:text-[#4A453F]'
          }`}
        >
          <User className="w-3.5 h-3.5" />
          <span>Mes publications</span>
          {counts.mine > 0 && (
            <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
              activeFilter === 'MINE' ? 'bg-black/20 text-black' : 'bg-white/10 light:bg-[#E5E0D5] text-gray-400 light:text-[#6B6661]'
            }`}>
              {counts.mine}
            </span>
          )}
        </button>
      </div>

      {/* -------------------------------------------------- */}
      {/* 4. FIL COMMUNAUTAIRE EN DIRECT EN TEMPS RÉEL        */}
      {/* -------------------------------------------------- */}
      <div className="space-y-3 pt-1" id="community-feed-section">
        {/* Titre du flux */}
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
            <span className="text-xs font-black uppercase text-gray-200 light:text-[#171513] tracking-wider">
              Fil communautaire en direct ({filteredFeedItems.length})
            </span>
          </div>
          
          <span className="text-[10px] font-mono font-bold text-gray-400 light:text-[#8C867E]">
            Mise à jour instantanée
          </span>
        </div>

        {/* ZÉRO ESPACE VIDE : Si aucun élément dans le filtre */}
        {filteredFeedItems.length === 0 ? (
          activeFilter === 'PUBLICATIONS' ? (
            <div className="p-3.5 rounded-2xl bg-white/5 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] flex items-center justify-between gap-3">
              <span className="text-xs text-gray-400 light:text-[#6B6661]">
                Aucune publication récente pour {selectedCity.name}
              </span>
              {onOpenPublications && (
                <button
                  onClick={onOpenPublications}
                  className="text-xs font-bold text-[#D4AF37] light:text-[#A98720] hover:underline shrink-0 min-h-[36px]"
                >
                  Ouvrir le fil
                </button>
              )}
            </div>
          ) : (
            <div className="p-6 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/85 light:border-[#E5E0D5] text-center space-y-2">
              <span className="text-2xl block">🟢</span>
              <h4 className="text-xs font-black text-[#171513] dark:text-white">
                Aucun événement dans cette sélection
              </h4>
              <p className="text-[11px] text-gray-400 light:text-[#6B6661] max-w-sm mx-auto">
                {activeFilter === 'EMERGENCIES' 
                  ? "Aucune urgence critique signalée en ce moment. Tout est sous contrôle."
                  : `Aucun événement recensé pour ce filtre. Soyez le premier à partager une observation.`
                }
              </p>
              <button
                onClick={() => {
                  setQuickMediaType('PHOTO');
                  setIsPublishModalOpen(true);
                }}
                className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D4AF37]/20 text-[#D4AF37] light:text-[#A98720] border border-[#D4AF37]/40 text-xs font-bold hover:bg-[#D4AF37]/30 transition-all active:scale-95"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Publier une observation pour {selectedCity.name}</span>
              </button>
            </div>
          )
        ) : (
          filteredFeedItems.map((item) => {
            // ==========================================
            // ITEM TYPE A : ALERTE IMPORTANTE / CRITIQUE
            // ==========================================
            if (item.itemType === 'ALERT' && item.alertData) {
              const alt = item.alertData;
              const isResolved = item.status === 'RESOLVED';
              return (
                <div
                  key={item.id}
                  className={`p-4 rounded-3xl border shadow-md space-y-3 transition-all ${
                    item.isCritical && !isResolved
                      ? 'bg-red-950/20 light:bg-red-50/90 border-red-500/60 light:border-red-400'
                      : 'bg-[#0A0A0A] light:bg-[#FFFFFF] border-gray-800/85 light:border-[#E5E0D5]'
                  }`}
                >
                  {/* Badge & Timestamp */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase font-mono tracking-wider ${
                        item.isCritical && !isResolved
                          ? 'bg-red-600 text-white animate-pulse'
                          : 'bg-amber-500/20 text-amber-400 light:text-amber-900 border border-amber-500/30'
                      }`}>
                        {item.badgeLabel}
                      </span>
                      {isResolved && (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-emerald-500/20 text-emerald-400 light:text-emerald-900">
                          RÉSOLU
                        </span>
                      )}
                    </div>

                    <span className="text-[10px] font-mono text-gray-400 light:text-[#171513] font-bold flex items-center gap-1">
                      <Clock className="w-3 h-3 text-gray-400 light:text-[#171513]" />
                      <span>{item.timeAgo}</span>
                    </span>
                  </div>

                  {/* Titre & Description */}
                  <div className="space-y-1">
                    <h3 className="text-xs font-black text-[#171513] dark:text-white leading-snug">
                      {item.title}
                    </h3>
                    <p className="text-xs text-gray-300 light:text-[#171513] font-medium leading-relaxed">
                      {item.content}
                    </p>
                  </div>

                  {/* Localisation & Actions */}
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-gray-800/60 light:border-[#E5E0D5] text-[11px]">
                    <div className="flex items-center gap-1 text-gray-400 light:text-[#171513] font-bold truncate">
                      <MapPin className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#8C6D14] shrink-0" />
                      <span className="truncate">{item.locationName}</span>
                    </div>

                    {showMap && hasValidCoordinates(alt) && (
                      <button
                        onClick={() => onNavigateTab('map')}
                        className="px-3 py-1.5 rounded-xl bg-white/5 light:bg-[#F5F5F0] border border-white/10 light:border-[#D5CEBF] hover:border-[#D4AF37]/50 text-[#D4AF37] light:text-[#171513] font-extrabold text-[11px] flex items-center gap-1 shrink-0 active:scale-95 transition-all"
                      >
                        <span>Voir carte</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            }

            // ==========================================
            // ITEM TYPE B : ÉVÉNEMENT / INCIDENT SIGNALÉ
            // ==========================================
            if (item.itemType === 'INCIDENT' && item.incidentData) {
              const inc = item.incidentData;
              const isResolved = item.status === 'RESOLVED';
              return (
                <div
                  key={item.id}
                  className="p-4 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/85 light:border-[#E5E0D5] shadow-sm space-y-3 hover:border-[#D4AF37]/40 transition-all"
                >
                  {/* Entête de l'incident */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 rounded-lg bg-white/5 light:bg-[#F5F5F0] border border-transparent light:border-[#E5E0D5]">
                        {getCategoryIcon(inc.type)}
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-black uppercase tracking-wider bg-white/10 light:bg-[#F5F5F0] text-gray-300 light:text-[#171513] border border-white/5 light:border-[#D5CEBF]">
                        {item.badgeLabel}
                      </span>
                      {isResolved && (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-emerald-500/20 text-emerald-400 light:text-emerald-900">
                          TERMINÉ
                        </span>
                      )}
                    </div>

                    <span className="text-[10px] font-mono text-gray-400 light:text-[#171513] font-bold flex items-center gap-1">
                      <Clock className="w-3 h-3 text-gray-400 light:text-[#171513]" />
                      <span>{item.timeAgo}</span>
                    </span>
                  </div>

                  {/* Titre & Description */}
                  <div className="space-y-1">
                    <h3 className="text-xs font-black text-[#171513] dark:text-white leading-snug">
                      {inc.title}
                    </h3>
                    {inc.description && (
                      <p className="text-xs text-gray-300 light:text-[#171513] font-medium leading-relaxed">
                        {inc.description}
                      </p>
                    )}
                  </div>

                  {/* Média associé au signalement : Photo ou Vidéo R2/local */}
                  {inc.mediaUrl && (
                    <div className="rounded-2xl overflow-hidden border border-gray-800 light:border-[#E5E0D5] bg-gray-100/40 dark:bg-white/5">
                      {inc.mediaUrl.includes('/videos/') || inc.mediaUrl.endsWith('.mp4') || inc.mediaUrl.endsWith('.webm') || inc.mediaUrl.endsWith('.mov') ? (
                        <div 
                          onClick={() => {
                            setZoomImageUrl(inc.mediaUrl!);
                            setZoomMediaType('VIDEO');
                          }}
                          className="relative max-h-72 cursor-pointer group"
                        >
                          <video 
                            src={inc.mediaUrl} 
                            preload="metadata"
                            playsInline
                            muted
                            className="w-full h-auto object-cover max-h-72 pointer-events-none group-hover:scale-[1.01] transition-transform duration-200"
                          />
                          <div className="absolute top-2 right-2 p-1.5 rounded-xl bg-black/60 text-white backdrop-blur-sm opacity-80 group-hover:opacity-100 transition-opacity">
                            <Maximize2 className="w-3.5 h-3.5" />
                          </div>
                        </div>
                      ) : (
                        <div 
                          onClick={() => {
                            setZoomImageUrl(inc.mediaUrl!);
                            setZoomMediaType('PHOTO');
                          }}
                          className="relative max-h-72 cursor-pointer group"
                        >
                          <img 
                            src={inc.mediaUrl} 
                            alt={inc.title}
                            loading="lazy"
                            className="w-full h-auto object-cover max-h-72 group-hover:scale-[1.01] transition-transform duration-200"
                          />
                          <div className="absolute top-2 right-2 p-1.5 rounded-xl bg-black/60 text-white backdrop-blur-sm opacity-80 group-hover:opacity-100 transition-opacity">
                            <Maximize2 className="w-3.5 h-3.5" />
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Localisation */}
                  <div className="flex items-center gap-1 text-[11px] text-gray-400 light:text-[#171513] font-bold">
                    <MapPin className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#8C6D14] shrink-0" />
                    <span className="truncate">{item.locationName}</span>
                  </div>

                  {/* Actions réelles : Confirmer, Contester, Commenter, Partager, Voir sur carte */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-800/60 light:border-[#E5E0D5]">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => onVoteIncident(inc.id, 'confirm')}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 ${
                          inc.userVoted === 'confirm'
                            ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400 light:text-emerald-800 font-extrabold'
                            : 'bg-white/5 light:bg-[#F5F5F0] border-white/10 light:border-[#D5CEBF] text-gray-300 light:text-[#171513] font-extrabold hover:border-emerald-500/50'
                        }`}
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                        <span>{inc.confirmationsCount || 0}</span>
                      </button>

                      <button
                        onClick={() => onVoteIncident(inc.id, 'contest')}
                        className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 ${
                          inc.userVoted === 'contest'
                            ? 'bg-red-500/20 border-red-500 text-red-400 light:text-red-800 font-extrabold'
                            : 'bg-white/5 light:bg-[#F5F5F0] border-white/10 light:border-[#D5CEBF] text-gray-400 light:text-[#171513] font-extrabold hover:border-red-500/50'
                        }`}
                      >
                        <ThumbsDown className="w-3.5 h-3.5" />
                        <span>{inc.contestationsCount || 0}</span>
                      </button>

                      {/* 💬 Commenter l'incident */}
                      <CommentButton
                        pubId={inc.id}
                        onClick={() => openIncidentCommentModal(inc)}
                        initialCount={0}
                        id={`inc-comment-btn-${inc.id}`}
                      />

                      <button
                        onClick={() => onShareIncident(inc)}
                        className="p-2 rounded-xl bg-white/5 light:bg-[#F5F5F0] border border-white/10 light:border-[#D5CEBF] text-gray-300 light:text-[#171513] hover:text-[#D4AF37] transition-all active:scale-95"
                        title="Partager cet incident"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {showMap && (
                      <button
                        onClick={() => onNavigateTab('map')}
                        className="px-3 py-1.5 rounded-xl bg-[#D4AF37]/10 hover:bg-[#D4AF37]/20 text-[#D4AF37] light:text-[#171513] border border-[#D4AF37]/30 light:border-[#D4AF37]/60 text-xs font-black flex items-center gap-1 active:scale-95 transition-all"
                      >
                        <span>Carte</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            }

            // ==========================================
            // ITEM TYPE C : PUBLICATION CITOYENNE
            // ==========================================
            if (item.itemType === 'PUBLICATION' && item.publicationData) {
              const pub = item.publicationData;
              const isLiked = Boolean(
                pub.likedBy && Array.isArray(pub.likedBy) && firebaseUser?.uid && pub.likedBy.includes(firebaseUser.uid)
              );

              return (
                <div
                  key={item.id}
                  className="p-4 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/85 light:border-[#E5E0D5] shadow-sm space-y-3 hover:border-[#D4AF37]/40 transition-all"
                >
                  {/* Entête Auteur Citoyen */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {pub.authorAvatar ? (
                        <img 
                          src={pub.authorAvatar} 
                          alt={pub.authorName} 
                          className="w-9 h-9 rounded-full object-cover border border-[#D4AF37]/60 shrink-0" 
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37] flex items-center justify-center text-xs font-black text-[#D4AF37] shrink-0">
                          {pub.authorName.charAt(0)}
                        </div>
                      )}

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 truncate">
                          <span className="text-xs font-black text-[#171513] dark:text-white truncate">
                            {pub.authorName}
                          </span>
                          <span className="text-[9px] font-mono font-bold text-[#D4AF37] light:text-[#A98720] shrink-0">
                            {pub.authorLevel}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-gray-400 light:text-[#8C867E] block">
                          {item.timeAgo}
                        </span>
                      </div>
                    </div>

                    <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-extrabold uppercase tracking-wider bg-[#D4AF37]/10 text-[#D4AF37] light:text-[#A98720] border border-[#D4AF37]/20 shrink-0">
                      {item.badgeLabel}
                    </span>
                  </div>

                  {/* Contenu textuel */}
                  {pub.caption && (
                    <p className="text-xs text-gray-200 light:text-[#171513] leading-relaxed whitespace-pre-line">
                      {pub.caption}
                    </p>
                  )}

                  {/* Média : Photo avec chargement progressif */}
                  {pub.mediaType === 'PHOTO' && pub.mediaUrl && (
                    <div 
                      onClick={() => {
                        setZoomImageUrl(pub.mediaUrl!);
                        setZoomMediaType('PHOTO');
                      }}
                      className="relative rounded-2xl overflow-hidden border border-gray-800 light:border-[#E5E0D5] bg-gray-100/40 dark:bg-white/5 max-h-72 cursor-pointer group"
                    >
                      <img 
                        src={pub.mediaUrl} 
                        alt="Photo citoyenne" 
                        className="w-full h-auto object-cover max-h-72 group-hover:scale-[1.01] transition-transform duration-200"
                        onError={(e) => {
                          console.warn('Home image loading error:', pub.mediaUrl);
                          e.currentTarget.onerror = null;
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                      <div className="absolute top-2 right-2 p-1.5 rounded-xl bg-black/60 text-white backdrop-blur-sm opacity-80 group-hover:opacity-100 transition-opacity">
                        <Maximize2 className="w-3.5 h-3.5" />
                      </div>
                    </div>
                  )}

                  {/* Média : Vidéo avec preload metadata */}
                  {pub.mediaType === 'VIDEO' && pub.mediaUrl && (
                    <div 
                      onClick={() => {
                        setZoomImageUrl(pub.mediaUrl!);
                        setZoomMediaType('VIDEO');
                      }}
                      className="relative rounded-2xl overflow-hidden border border-gray-800 light:border-[#E5E0D5] bg-gray-100/40 dark:bg-white/5 max-h-80 cursor-pointer group"
                    >
                      <video 
                        src={pub.mediaUrl} 
                        preload="metadata"
                        playsInline
                        muted
                        onError={(e) => console.warn('[VIDEO] Error loading video stream:', pub.mediaUrl, e)}
                        onLoadedMetadata={() => console.log('[VIDEO] Metadata loaded:', pub.mediaUrl)}
                        className="w-full max-h-80 object-cover pointer-events-none group-hover:scale-[1.01] transition-transform duration-200"
                      />
                      <div className="absolute top-2 right-2 p-1.5 rounded-xl bg-black/60 text-white backdrop-blur-sm opacity-80 group-hover:opacity-100 transition-opacity">
                        <Maximize2 className="w-3.5 h-3.5" />
                      </div>
                    </div>
                  )}

                  {/* Localisation */}
                  <div className="flex items-center gap-1 text-[11px] text-gray-400 light:text-[#6B6661]">
                    <MapPin className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                    <span className="truncate">{item.locationName}</span>
                  </div>

                  {/* Actions réelles de publication : 💬 Commenter, ↗️ Partager, 🔖 Enregistrer, ⚠️ Signaler + 📍 Carte */}
                  {(() => {
                    const isSaved = savedPubIds.includes(pub.id);
                    const commentsCount = pub.comments?.length || 0;
                    const hasLocation = Boolean(pub.location?.addressName || (pub.location?.lat && pub.location?.lng));

                    return (
                      <div className="flex items-center justify-between gap-1 pt-2 border-t border-gray-800/60 light:border-[#E5E0D5] flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {/* 👍 Soutien par pouce */}
                          <button
                            onClick={() => handleToggleLike(pub.id)}
                            className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 min-h-[44px] ${
                              isLiked
                                ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400 light:text-emerald-800 font-extrabold'
                                : 'bg-white/5 light:bg-[#FAF7F0] border-white/10 light:border-[#E5E0D5] text-gray-300 light:text-[#4A453F] hover:border-emerald-500/50'
                            }`}
                            title={isLiked ? "Retirer mon soutien" : "Soutenir avec un pouce"}
                          >
                            <ThumbsUp className={`w-3.5 h-3.5 ${isLiked ? 'fill-current text-emerald-500' : ''}`} />
                            <span>{pub.likesCount || 0}</span>
                          </button>

                          {/* 💬 Commenter -> Ouvre la BottomSheet en temps réel */}
                          <CommentButton 
                            pubId={pub.id}
                            onClick={() => setSelectedCommentPub(pub)}
                            initialCount={commentsCount}
                            id={`home-pub-comment-btn-${pub.id}`}
                          />

                          {/* ↗️ Partager */}
                          <button
                            onClick={() => handleSharePublication(pub)}
                            className="p-2.5 rounded-xl bg-white/5 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] text-gray-300 light:text-[#4A453F] hover:text-[#D4AF37] transition-all active:scale-95 min-h-[44px] min-w-[44px] flex items-center justify-center"
                            title="Partager"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                          </button>

                          {/* 🔖 Enregistrer */}
                          <button
                            onClick={() => handleToggleSavePublication(pub.id)}
                            className={`p-2.5 rounded-xl border transition-all active:scale-95 min-h-[44px] min-w-[44px] flex items-center justify-center ${
                              isSaved
                                ? 'bg-[#D4AF37]/20 border-[#D4AF37]/40 text-[#D4AF37] light:text-[#A98720]'
                                : 'bg-white/5 light:bg-[#FAF7F0] border-white/10 light:border-[#E5E0D5] text-gray-300 light:text-[#4A453F] hover:text-white'
                            }`}
                            title={isSaved ? 'Enregistré' : 'Enregistrer'}
                          >
                            <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current text-[#D4AF37]' : ''}`} />
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {/* 📍 Voir sur la carte */}
                          {hasLocation && (
                            <button
                              onClick={() => onNavigateTab('map')}
                              className="px-2.5 py-1.5 rounded-xl bg-white/5 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] text-[#D4AF37] light:text-[#A98720] text-xs font-bold flex items-center gap-1 active:scale-95 transition-all min-h-[44px]"
                              title="Localiser sur la carte"
                            >
                              <Navigation className="w-3 h-3" />
                              <span>Carte</span>
                            </button>
                          )}

                          {/* ⚠️ Signaler */}
                          <button
                            onClick={() => {
                              if (isGuest || !user || user.id === 'guest_user_id') {
                                triggerAuthRequiredModal("Pour signaler un contenu ou un abus, vous devez vous connecter.");
                                return;
                              }
                              setReportingPubId(pub.id);
                            }}
                            className="text-[10px] text-gray-500 light:text-[#8C867E] hover:text-red-400 font-bold transition-colors px-2 py-1 min-h-[44px] flex items-center cursor-pointer"
                          >
                            Signaler
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              );
            }

            return null;
          })
        )}

        {/* Action compacte : Afficher le filtre Publications ou ouvrir la vue dédiée */}
        <div className="pt-1">
          <button
            onClick={() => {
              if (onOpenPublications) {
                onOpenPublications();
              } else {
                setActiveFilter('PUBLICATIONS');
                document.getElementById('community-feed-section')?.scrollIntoView({ behavior: 'smooth' });
              }
            }}
            className="w-full py-3 px-4 rounded-2xl bg-[#D4AF37]/10 hover:bg-[#D4AF37]/20 border border-[#D4AF37]/30 text-[#D4AF37] light:text-[#A98720] text-xs font-black flex items-center justify-center gap-2 transition-all active:scale-98 min-h-[44px]"
          >
            <Newspaper className="w-4 h-4" />
            <span>Consulter le Fil Communautaire en Direct ({counts.publications})</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* -------------------------------------------------- */}
      {/* 6. RACCOURCIS COMPACTS AUX MODULES TERRITORIAUX    */}
      {/* -------------------------------------------------- */}
      <div className="pt-3 border-t border-gray-800/80 light:border-[#E5E0D5] space-y-2">
        <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-400 light:text-[#8C867E] px-1 block">
          MODULES COMPLÉMENTAIRES
        </span>

        <div className="grid grid-cols-2 gap-2">
          {/* Mon Trajet */}
          <button
            onClick={onOpenTripProtection}
            className="p-3 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/85 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 text-left transition-all active:scale-98 flex items-center gap-2.5"
          >
            <span className="text-lg">🧭</span>
            <div className="min-w-0">
              <span className="text-xs font-bold text-[#171513] dark:text-white block truncate">
                Mon Trajet
              </span>
              <span className="text-[9px] text-gray-400 light:text-[#6B6661] block truncate">
                Protection itinéraire
              </span>
            </div>
          </button>

          {/* Publications Citoyennes (Ouvre le Fil Communautaire) */}
          <button
            onClick={() => {
              if (onOpenPublications) {
                onOpenPublications();
              } else {
                setActiveFilter('PUBLICATIONS');
                document.getElementById('community-feed-section')?.scrollIntoView({ behavior: 'smooth' });
              }
            }}
            className="p-3 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/85 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 text-left transition-all active:scale-98 flex items-center gap-2.5"
          >
            <span className="text-lg">📰</span>
            <div className="min-w-0">
              <span className="text-xs font-bold text-[#171513] dark:text-white block truncate">
                Publications
              </span>
              <span className="text-[9px] text-gray-400 light:text-[#6B6661] block truncate">
                Photos & vidéos ({counts.publications})
              </span>
            </div>
          </button>

          {/* Services Pro */}
          {onOpenServices && (
            <button
              onClick={onOpenServices}
              className="p-3 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/85 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 text-left transition-all active:scale-98 flex items-center gap-2.5"
            >
              <span className="text-lg">💼</span>
              <div className="min-w-0">
                <span className="text-xs font-bold text-[#171513] dark:text-white block truncate">
                  Services Pro
                </span>
                <span className="text-[9px] text-gray-400 light:text-[#6B6661] block truncate">
                  Dépannage & Sécurité
                </span>
              </div>
            </button>
          )}

          {/* Sentinelles Hub */}
          {onOpenSentinelHub && (
            <button
              onClick={onOpenSentinelHub}
              className="p-3 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/85 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 text-left transition-all active:scale-98 flex items-center gap-2.5"
            >
              <span className="text-lg">🛰️</span>
              <div className="min-w-0">
                <span className="text-xs font-bold text-[#171513] dark:text-white block truncate">
                  Sentinelles
                </span>
                <span className="text-[9px] text-gray-400 light:text-[#6B6661] block truncate">
                  Réseau communautaire
                </span>
              </div>
            </button>
          )}
        </div>
      </div>

      {/* -------------------------------------------------- */}
      {/* 7. MODALE DE PUBLICATION CITOYENNE RAPIDE          */}
      {/* -------------------------------------------------- */}
      {isPublishModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-lg bg-[#0F0F0F] light:bg-[#FFFFFF] border border-[#D4AF37]/40 rounded-t-3xl sm:rounded-3xl p-5 space-y-4 max-h-[90vh] overflow-y-auto animate-bottom-sheet">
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
                className="p-1 rounded-xl text-gray-400 light:text-[#6B6661] hover:text-white light:hover:text-[#171513]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Avertissement sécurité & civisme */}
            <div className="p-3 rounded-2xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 text-[11px] text-[#D4AF37] light:text-[#A98720] leading-relaxed">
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
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#D4AF37] light:text-[#A98720]">
                      {quickMediaType === 'PHOTO' ? '📷 Aperçu Photo' : '🎥 Aperçu Vidéo'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickMediaPreview(null);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-red-600/20 text-red-400 hover:bg-red-600 hover:text-white border border-red-500/30 text-[10px] font-bold"
                    >
                      Retirer le média
                    </button>
                  </div>
                  <div className="relative rounded-2xl overflow-hidden border border-gray-800 light:border-[#E5E0D5] bg-gray-100/40 dark:bg-white/5 max-h-56 flex items-center justify-center">
                    {quickMediaType === 'PHOTO' ? (
                      <img 
                        src={quickMediaPreview} 
                        alt="Aperçu du média" 
                        className="w-full max-h-52 object-contain mx-auto"
                      />
                    ) : (
                      <video 
                        src={quickMediaPreview} 
                        controls 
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
                      className="py-3 px-3 rounded-2xl bg-white/5 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 text-xs font-bold text-gray-200 light:text-[#171513] flex items-center justify-center gap-2"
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
                      className="py-3 px-3 rounded-2xl bg-white/5 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 text-xs font-bold text-gray-200 light:text-[#171513] flex items-center justify-center gap-2"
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
                  className="w-full p-3 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-xs text-[#171513] dark:text-white focus:border-[#D4AF37] outline-none resize-none leading-relaxed"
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
                    className="w-full p-2.5 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-xs text-[#171513] dark:text-white focus:border-[#D4AF37] outline-none"
                  >
                    {selectedCity.districts.map(d => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Boutons d'action : [ Annuler ] [ Publier ] */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsPublishModalOpen(false);
                    setQuickCaption('');
                    setQuickMediaPreview(null);
                    setQuickError(null);
                  }}
                  className="py-3 px-4 rounded-2xl bg-white/5 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] text-gray-300 light:text-[#171513] font-bold text-xs flex items-center justify-center min-h-[44px]"
                >
                  Annuler
                </button>

                <button
                  type="submit"
                  disabled={!quickMediaPreview || isSubmittingQuick}
                  className="py-3 px-4 rounded-2xl bg-[#D4AF37] hover:bg-[#b5952f] text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg disabled:opacity-40 disabled:pointer-events-none active:scale-98 transition-all min-h-[44px]"
                >
                  {isSubmittingQuick ? (
                    <span className="flex items-center gap-2">
                      <span className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin"></span>
                      <span>Envoi en cours...</span>
                    </span>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Publier</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* -------------------------------------------------- */}
      {/* 8. MODALE DE SIGNALEMENT CITOYEN                   */}
      {/* -------------------------------------------------- */}
      {reportingPubId && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-sm bg-[#0F0F0F] light:bg-[#FFFFFF] border border-red-500/40 rounded-3xl p-5 space-y-4 shadow-2xl animate-bottom-sheet">
            <div className="flex items-center justify-between pb-1 border-b border-gray-800 light:border-[#E5E0D5]">
              <span className="text-xs font-black uppercase text-red-500 tracking-wider">
                Signaler cette publication
              </span>
              <button
                onClick={() => setReportingPubId(null)}
                className="p-1 text-gray-400 light:text-[#6B6661] hover:text-white light:hover:text-[#171513]"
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
                  className={`w-full p-2.5 rounded-xl text-left text-xs border transition-all ${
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
                className="py-2.5 rounded-xl bg-white/5 light:bg-[#FAF7F0] text-xs font-bold text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513] border border-transparent light:border-[#E5E0D5]"
              >
                Annuler
              </button>
              <button
                onClick={handleConfirmReport}
                className="py-2.5 rounded-xl bg-red-600 text-xs font-bold text-white shadow-md hover:bg-red-700 active:scale-95 transition-all"
              >
                Confirmer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* -------------------------------------------------- */}
      {/* 9. MODALE DE ZOOM D'IMAGE ET DE VIDÉO              */}
      {/* -------------------------------------------------- */}
      {zoomImageUrl && (
        <div 
          onClick={() => setZoomImageUrl(null)}
          className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-4 animate-in fade-in duration-200 cursor-zoom-out"
        >
          <div className="relative max-w-2xl max-h-[90vh]" onClick={(e) => e.stopPropagation()}>
            {zoomMediaType === 'VIDEO' ? (
              <video 
                src={zoomImageUrl} 
                controls 
                autoPlay
                playsInline
                className="max-w-full max-h-[85vh] object-contain rounded-2xl mx-auto"
              />
            ) : (
              <img 
                src={zoomImageUrl} 
                alt="Plein écran" 
                className="max-w-full max-h-[85vh] object-contain rounded-2xl mx-auto"
              />
            )}
            <button
              onClick={() => setZoomImageUrl(null)}
              className="absolute top-2 right-2 p-2 rounded-full bg-black/70 text-white hover:bg-black"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* -------------------------------------------------- */}
      {/* 10. BOTTOM-SHEET COMMENTAIRES TEMPS RÉEL            */}
      {/* -------------------------------------------------- */}
      <CommentsBottomSheet
        isOpen={Boolean(selectedCommentPub)}
        publication={selectedCommentPub}
        onClose={() => setSelectedCommentPub(null)}
        onLikeToggle={handleToggleLike}
      />

      {/* -------------------------------------------------- */}
      {/* 11. BOUTON SOS FLOTTANT ANDROID (Exclusif Accueil)  */}
      {/* -------------------------------------------------- */}
      <div className="fixed bottom-20 right-4 z-40 animate-in fade-in zoom-in duration-300">
        <button
          onClick={onOpenSOS}
          className="relative flex flex-col items-center justify-center w-14 h-14 rounded-full bg-gradient-to-tr from-red-700 via-red-600 to-amber-600 text-white shadow-xl shadow-red-950/60 border-2 border-red-400/50 hover:scale-105 active:scale-95 transition-all group focus:outline-none"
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
  );
};

import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useFounderModeActive } from '../../hooks/useFounderMode';
import { createPortal } from 'react-dom';
import { 
  MapPin, 
  Forward, 
  Bookmark, 
  Clock, 
  Maximize2, 
  Eye, 
  EyeOff, 
  Navigation, 
  AlertTriangle, 
  RefreshCw, 
  Trash2,
  MoreHorizontal,
  Edit3,
  Flag,
  Copy,
  Check,
  X,
  MessageCircle,
  AlertCircle,
  Play,
  Camera,
  Video,
  Sliders,
  ShieldCheck,
  Pin,
  ThumbsUp,
  ThumbsDown,
  ChevronDown
} from 'lucide-react';
import { isPublicationExpired } from '../../services/IncidentExpirationService';
import { isOfficialPinnedPublication } from '../../config/founder';
import { 
  CitizenPublication, 
  CitizenPublicationLocation, 
  CitizenPublicationStatus, 
  SentinelleUser,
  Incident 
} from '../../types';
import { formatTimeAgo, updateIncidentSituationStatus, voteIncident } from '../../utils/storage';
import { VoteButtons } from '../VoteButtons';
import { PublicationService } from '../../services/PublicationService';
import { PublicationRepository } from '../../repositories/PublicationRepository';
import { getPublicAuthorName, isFounderAuthor } from '../../utils/publicIdentity';
import { PublicProfileModal } from '../PublicProfileModal';
import { useLiveAvatar } from '../../hooks/useLiveAvatar';
import { PublicBadgeService, PublicBadge } from '../../services/PublicBadgeService';
import { UserAvatar } from './UserAvatar';
import { FounderNameBadge } from './FounderNameBadge';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { useCommentCount } from '../../hooks/useCommentCount';
import { assertEmailVerifiedForAction } from '../../utils/emailVerificationGuard';
import { PREVIEW_POSTERLESS_VIDEOS } from '../../config/mediaPreview';
import { VideoWarmup } from './VideoWarmup';
import { useDataSaver } from '../../hooks/useDataSaver';

// Cache en mémoire des ratios médias déjà connus pour éviter tout décalage de mise en page (CLS) dans le Flux
const KNOWN_MEDIA_RATIOS = new Map<string, number>();
// Cache borné d'affiches vidéo capturées (1ère image) pour éviter le clignotement noir lors du scroll
const CAPTURED_VIDEO_POSTERS = new Map<string, string>();
function cacheCapturedVideoPoster(src: string, dataUrl: string) {
  if (!src || !dataUrl) return;
  if (CAPTURED_VIDEO_POSTERS.size >= 40) {
    const oldestKey = CAPTURED_VIDEO_POSTERS.keys().next().value;
    if (oldestKey) CAPTURED_VIDEO_POSTERS.delete(oldestKey);
  }
  CAPTURED_VIDEO_POSTERS.set(src, dataUrl);
}

function resolveKnownMediaAspectRatio(firstMedia: any, pub: CitizenPublication): number | null {
  if (!firstMedia) return null;
  const url = firstMedia.url;
  if (url && KNOWN_MEDIA_RATIOS.has(url)) {
    return KNOWN_MEDIA_RATIOS.get(url) || null;
  }
  if (typeof firstMedia.aspectRatio === 'number' && Number.isFinite(firstMedia.aspectRatio) && firstMedia.aspectRatio > 0) {
    if (url) KNOWN_MEDIA_RATIOS.set(url, firstMedia.aspectRatio);
    return firstMedia.aspectRatio;
  }
  if (typeof firstMedia.width === 'number' && typeof firstMedia.height === 'number' && firstMedia.width > 0 && firstMedia.height > 0) {
    const r = firstMedia.width / firstMedia.height;
    if (url) KNOWN_MEDIA_RATIOS.set(url, r);
    return r;
  }
  const pubAny = pub as any;
  if (typeof pubAny?.mediaAspectRatio === 'number' && Number.isFinite(pubAny.mediaAspectRatio) && pubAny.mediaAspectRatio > 0) {
    if (url) KNOWN_MEDIA_RATIOS.set(url, pubAny.mediaAspectRatio);
    return pubAny.mediaAspectRatio;
  }
  if (typeof pubAny?.mediaWidth === 'number' && typeof pubAny?.mediaHeight === 'number' && pubAny.mediaWidth > 0 && pubAny.mediaHeight > 0) {
    const r = pubAny.mediaWidth / pubAny.mediaHeight;
    if (url) KNOWN_MEDIA_RATIOS.set(url, r);
    return r;
  }
  return null;
}

function formatFeedAdaptiveAspectRatio(ratio: number | null): string {
  if (ratio === null || !Number.isFinite(ratio) || ratio <= 0) {
    return '16/9';
  }
  if (ratio > 1.5) return '16/9';
  if (ratio < 0.8) return '4/5';
  return `${ratio}`;
}

/**
 * Nettoie le titre et extrait les pastilles de précision.
 * Gère les anciens formats concaténés et les nouveaux champs séparés.
 */
export function parseCardText(rawTitle?: string, rawCaption?: string, rawDetails?: string) {
  let cleanTitle = (rawTitle || '').trim();
  let pastilles: string[] = [];

  // 1. Découpage pour les anciens titres concaténés
  // Motif : "Titre - 📋 Précisions : ..." ou "Titre · Précisions : ..."
  const splitMotifs = [' - 📋 Précisions', '📋 Précisions', 'Précisions :'];
  
  for (const motif of splitMotifs) {
    if (cleanTitle.includes(motif)) {
      const parts = cleanTitle.split(motif);
      const potentialDetails = parts[1]?.replace(/^[:\s·]+/, '').trim();
      cleanTitle = parts[0].replace(/[:\s·]+$/, '').trim();
      
      // Si on a extrait des détails du titre, on les ajoute aux pastilles
      if (potentialDetails) {
        const extracted = potentialDetails.split(/[•·]+/).map(s => s.trim()).filter(Boolean);
        pastilles.push(...extracted);
      }
      break;
    }
  }

  // Découpage supplémentaire si un tiret sépare titre et description (ex: "Titre - Description")
  let extractedCaption = (rawCaption || '').trim();

  // Cas 1 : Titre renseigné contenant un tiret avec la description
  if ((!extractedCaption || extractedCaption === cleanTitle) && (cleanTitle.includes(' - ') || cleanTitle.includes(' — '))) {
    const dash = cleanTitle.includes(' - ') ? ' - ' : ' — ';
    const parts = cleanTitle.split(dash);
    if (parts[0] && parts[1]) {
      cleanTitle = parts[0].trim();
      extractedCaption = parts.slice(1).join(dash).trim();
    }
  }

  // Cas 2 : Titre non renseigné ou par défaut, mais la légende contient un tiret séparateur
  if (!cleanTitle && (extractedCaption.includes(' - ') || extractedCaption.includes(' — '))) {
    const dash = extractedCaption.includes(' - ') ? ' - ' : ' — ';
    const parts = extractedCaption.split(dash);
    if (parts[0] && parts[1]) {
      cleanTitle = parts[0].trim();
      extractedCaption = parts.slice(1).join(dash).trim();
    }
  }

  // Nettoyage de la légende si elle répète le titre avec un tiret ou deux-points
  if (extractedCaption && cleanTitle && extractedCaption.toLowerCase().startsWith(cleanTitle.toLowerCase())) {
    const remainder = extractedCaption.slice(cleanTitle.length).replace(/^[:\s\-—·]+/, '').trim();
    if (remainder) {
      extractedCaption = remainder;
    }
  }

  // 2. Intégration des détails du champ dédié (nouveau format)
  if (rawDetails) {
    const detailsPastilles = rawDetails.split(/[•·]+/).map(s => s.trim()).filter(Boolean);
    pastilles.push(...detailsPastilles);
  }

  // 3. Déduplication des pastilles
  pastilles = Array.from(new Set(pastilles));

  return {
    cleanTitle: cleanTitle || 'Signalement citoyen',
    cleanCaption: extractedCaption,
    pastilles
  };
}

export function getIncidentTypeBadge(type?: string): string | null {
  if (!type) return null;
  const t = type.toLowerCase().trim();
  switch (t) {
    case 'incendie': return '🔥 Incendie';
    case 'accident': return '🚗 Accident';
    case 'inondation': return '🌊 Inondation';
    case 'agression': return '🚨 Agression';
    case 'vol': return '⚠️ Vol';
    case 'eboulement': return '🪨 Éboulement';
    case 'panne': return '⚡ Panne';
    case 'bouchon': return '🚦 Bouchon';
    case 'securite': return '🛡️ Sécurité';
    case 'sante': return '🏥 Secours / Santé';
    case 'meteo': return '⛈️ Météo';
    default: return type.length > 2 ? `📢 ${type}` : null;
  }
}

export function getSeverityBadge(severity?: string): { label: string; className: string } | null {
  if (!severity) return null;
  const s = severity.toLowerCase().trim();
  switch (s) {
    case 'critique':
    case 'critical':
      return { label: '🔴 Critique', className: 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30' };
    case 'grave':
    case 'severe':
      return { label: '🟠 Grave', className: 'bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30' };
    case 'eleve':
    case 'élevé':
    case 'high':
      return { label: '🟠 Élevé', className: 'bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30' };
    case 'modere':
    case 'modéré':
    case 'medium':
      return { label: '🟡 Modéré', className: 'bg-yellow-500/15 text-yellow-600 dark:text-yellow-400 border-yellow-500/30' };
    case 'faible':
    case 'low':
      return { label: '🔵 Faible', className: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30' };
    default:
      return null;
  }
}

export function getSituationBadge(pub: CitizenPublication): { label: string; className: string } | null {
  const currentSt = pub.currentStatus || (pub as any).situationStatus;
  if (currentSt === 'termine' || currentSt === 'resolved' || currentSt === 'completed') {
    return { label: '🟢 Terminé / Résolu', className: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' };
  }
  if (currentSt === 'en_amelioration' || currentSt === 'improving') {
    return { label: '🟡 En amélioration', className: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30' };
  }
  if (currentSt === 'en_cours' || currentSt === 'in_progress') {
    return { label: '🔴 En cours', className: 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30' };
  }
  const conf = (pub as any).confidenceStatus;
  if (conf === 'confirme' || conf === 'CONFIRMED') {
    return { label: '✅ Confirmé', className: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' };
  }
  if (conf === 'en_verification' || conf === 'PENDING') {
    return { label: '🔍 En vérification', className: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30' };
  }
  if (conf === 'conteste' || conf === 'CONTESTED') {
    return { label: '⚠️ Contesté', className: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30' };
  }
  return null;
}



export interface FeedCardProps {
  publication: CitizenPublication;
  currentUser: SentinelleUser;
  firebaseUser?: any;
  isGuest?: boolean;
  isSaved: boolean;
  isSuperFounder?: boolean;
  isRetrying?: boolean;
  isVotePending?: boolean;
  onToggleLike?: (pubId: string) => void;
  onToggleDislike?: (pubId: string) => void;
  onVoteChange?: (pubId: string, likesCount: number, likedBy: string[], dislikesCount?: number, dislikedBy?: string[]) => void;
  onOpenComments: (pub: CitizenPublication) => void;
  onShare: (pub: CitizenPublication) => void;
  onToggleSave: (pubId: string) => void;
  onOpenMap?: (location: CitizenPublicationLocation, publicationId?: string) => void;
  onOpenReport?: (pubId: string, reason?: string) => void;
  onDelete?: (pubId: string) => void | Promise<void>;
  onEdit?: (pub: CitizenPublication) => void;
  onFounderStatusChange?: (pubId: string, status: CitizenPublicationStatus) => void;
  /** opts : reprise de la lecture en cours (position et lecture/pause) pour l'agrandissement d'une vidéo */
  onZoomMedia?: (url: string, type: 'PHOTO' | 'VIDEO', opts?: { startTime?: number; autoPlay?: boolean }) => void;
  onRetryPublish?: (pubId: string) => void;
  triggerAuthRequiredModal?: (msg?: string) => void;
  hideShare?: boolean;
  density?: 'home' | 'feed';
}

const FeedCardBody: React.FC<FeedCardProps> = ({
  publication: pub,
  currentUser,
  firebaseUser,
  isGuest = false,
  isSaved,
  isSuperFounder = false,
  isRetrying = false,
  isVotePending = false,
  density = 'feed',
  onToggleLike,
  onToggleDislike,
  onVoteChange,
  onOpenComments,
  onShare,
  onToggleSave,
  onOpenMap,
  onOpenReport,
  onDelete,
  onEdit,
  onFounderStatusChange,
  onZoomMedia,
  onRetryPublish,
  triggerAuthRequiredModal,
  hideShare = false
}) => {
  const { isModuleVisible, getModuleStatus } = useModuleRegistry();
  const showMap = isModuleVisible('map');
  const isSentinelModuleActive = getModuleStatus('sentinel') === 'ACTIVE';
  const liveAvatarData = useLiveAvatar(pub.authorId, pub.authorAvatar, pub.authorAvatarFrameId, pub.authorAvatarAuraId, pub.authorAvatarAccessoryId);

  // Garde-fou strict : une carte sans texte et sans média valide ne doit JAMAIS s'afficher comme carte vide dans le fil
  const hasCardText = Boolean((pub.caption && pub.caption.trim()) || ((pub as any).title && (pub as any).title.trim()));
  const hasCardMedia = Boolean(
    (pub.mediaUrl && pub.mediaUrl.trim()) ||
    (Array.isArray(pub.media) && pub.media.length > 0 && pub.media.some(m => m && (m.url || typeof m === 'string'))) ||
    (Array.isArray(pub.photos) && pub.photos.length > 0 && pub.photos.some(p => p && (p.url || typeof p === 'string')))
  );

  // (la carte vide est écartée par FeedCardComponent AVANT de monter ce composant : aucun hook après un return)

  // Menu Plus d'options ⋯
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Boîte de dialogue Signalement
  const [isReportDialogOpen, setIsReportDialogOpen] = useState(false);
  const [reportReason, setReportReason] = useState<string>('Contenu inapproprié');
  const [reportCustomNote, setReportCustomNote] = useState<string>('');
  const [isReporting, setIsReporting] = useState(false);
  const [reportSuccessMsg, setReportSuccessMsg] = useState<string | null>(null);

  // Boîte de dialogue Modification (pour l'auteur)
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [editCaption, setEditCaption] = useState<string>(pub.caption || '');
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Boîte de dialogue Confirmation de suppression
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // État pour "Voir plus" sur le texte de précision
  const [isExpanded, setIsExpanded] = useState(false);
  const MAX_CAPTION_LINES = 3;

  // Notification Copier le lien
  const [isCopied, setIsCopied] = useState(false);

  // Modal mini-profil public
  const [isPublicProfileOpen, setIsPublicProfileOpen] = useState(false);
  const [authorBadge, setAuthorBadge] = useState<PublicBadge | null>(null);

  useEffect(() => {
    const authorUid = pub.authorId || (pub as any).userId || (pub as any).createdBy;
    if (!authorUid) return;
    const unsub = PublicBadgeService.subscribeBadge(authorUid, (b) => {
      setAuthorBadge(b);
    });
    return () => unsub();
  }, [pub.authorId, (pub as any).userId, (pub as any).createdBy]);


  // Lecture vidéo locale et ratio adaptatif sans décalage (mémorisé avant le chargement si disponible)
  const [isPlayingVideo, setIsPlayingVideo] = useState(false);
  const feedVideoRef = useRef<HTMLVideoElement | null>(null);

  // Agrandir : on reprend la MÊME lecture (position + lecture/pause) et on met la vidéo du fil en pause,
  // pour ne jamais avoir deux lectures en même temps ni repartir du début.
  const openZoomMedia = (url: string, isVideoMedia: boolean) => {
    if (!onZoomMedia) return;
    const el = isVideoMedia ? feedVideoRef.current : null;
    if (el) {
      const startTime = Number.isFinite(el.currentTime) ? el.currentTime : 0;
      const autoPlay = !el.paused && !el.ended;
      try { el.pause(); } catch { /* lecteur indisponible */ }
      zoomedFromHereRef.current = url;
      onZoomMedia(url, 'VIDEO', { startTime, autoPlay });
      return;
    }
    onZoomMedia(url, isVideoMedia ? 'VIDEO' : 'PHOTO');
  };
  // Retour de l'agrandissement : on reprend la lecture du fil là où elle s'est arrêtée dans l'agrandissement.
  const zoomedFromHereRef = useRef<string | null>(null);
  useEffect(() => {
    const onZoomClosed = (e: Event) => {
      const d = (e as CustomEvent).detail as { url?: string; time?: number; playing?: boolean } | undefined;
      const el = feedVideoRef.current;
      if (!d || !el || zoomedFromHereRef.current !== d.url) return;
      zoomedFromHereRef.current = null;
      try {
        if (Number.isFinite(d.time) && (d.time as number) > 0) el.currentTime = d.time as number;
        if (d.playing) {
          const p = el.play();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        }
      } catch { /* lecteur indisponible */ }
    };
    window.addEventListener('afrisos:zoom-closed', onZoomClosed);
    return () => window.removeEventListener('afrisos:zoom-closed', onZoomClosed);
  }, []);
  const [imageLoadError, setImageLoadError] = useState(false);

  const mediaContainerRef = useRef<HTMLDivElement | null>(null);
  const initialFirstMedia = (pub.media && pub.media[0]) || (pub.mediaUrl ? { type: pub.mediaType, url: pub.mediaUrl, posterUrl: pub.posterUrl } : null);

  useEffect(() => {
    setImageLoadError(false);
  }, [pub.id, pub.mediaUrl, pub.posterUrl]);

  const [mediaAspectRatio] = useState<number | null>(() => resolveKnownMediaAspectRatio(initialFirstMedia, pub));

  // Garantir qu'une seule vidéo joue à la fois dans tout le fil et relâcher le décodeur matériel hors écran
  useEffect(() => {
    if (!isPlayingVideo) return;

    const handleOtherVideoPlay = (e: Event) => {
      const custom = e as CustomEvent<{ pubId?: string }>;
      if (custom.detail?.pubId && custom.detail.pubId !== pub.id) {
        setIsPlayingVideo(false);
      }
    };
    window.addEventListener('afrisos:feed-video-play', handleOtherVideoPlay);

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined' && mediaContainerRef.current) {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (entry && !entry.isIntersecting) {
            setIsPlayingVideo(false);
          }
        },
        { threshold: 0.15 }
      );
      observer.observe(mediaContainerRef.current);
    }

    return () => {
      window.removeEventListener('afrisos:feed-video-play', handleOtherVideoPlay);
      if (observer) observer.disconnect();
    };
  }, [isPlayingVideo, pub.id]);

  // Identifiants et permissions
  const currentUid = firebaseUser?.uid || currentUser?.id || '';
  const isAuthor = Boolean(
    (firebaseUser?.uid && pub.authorId === firebaseUser.uid) || 
    (currentUser?.id && pub.authorId === currentUser.id)
  );
  const founderModeActive = useFounderModeActive();
  const isFounder = Boolean(
    founderModeActive && (
    isSuperFounder || 
    currentUser?.role === 'FOUNDER' || 
    PublicationService.isFounder(currentUser?.email || firebaseUser?.email))
  );
  const canDelete = Boolean(onDelete && (isAuthor || isFounder));
  const canEdit = Boolean(isAuthor || isFounder);
  
  const isSentinelOrFounder = Boolean(
    isSuperFounder || 
    currentUser?.role === 'SENTINEL' || 
    currentUser?.role === 'FOUNDER' || 
    currentUser?.isOfficialNeighborhoodSentinelle || 
    (currentUser as any)?.isSentinel
  );
  const canUpdateSituation = isAuthor || isSentinelOrFounder;

  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [isSituationPanelOpen, setIsSituationPanelOpen] = useState(false);

  const handleUpdateSituation = async (newStatus: 'en_cours' | 'en_amelioration' | 'termine') => {
    if (!assertEmailVerifiedForAction()) {
      return;
    }
    setIsUpdatingStatus(true);
    try {
      const nowIso = new Date().toISOString();
      const updatedBy = getPublicAuthorName({ authorName: currentUser?.name || 'Citoyen', authorPseudo: (currentUser as any)?.publicPseudo });
      
      const updatedPub: CitizenPublication = {
        ...pub,
        currentStatus: newStatus,
        statusUpdatedAt: nowIso,
        statusUpdatedBy: updatedBy,
        expiresAt: newStatus === 'termine' ? nowIso : pub.expiresAt,
        updatedAt: nowIso
      };
      
      if (onEdit) {
        onEdit(updatedPub);
      }
      setIsSituationPanelOpen(false);

      // Persistance asynchrone (PublicationRepository & Incident)
      try {
        PublicationRepository.update(updatedPub);
        const targetId = pub.incidentId || pub.emergencyEventId || pub.id;
        if (targetId) {
          await updateIncidentSituationStatus(targetId, newStatus, updatedBy);
        }
      } catch (persistErr) {
        console.warn('Erreur persistance situation:', persistErr);
      }
    } catch (err) {
      console.error('Erreur mise à jour situation:', err);
    } finally {
      setIsUpdatingStatus(false);
    }
  };
  const hasReported = Boolean(
    pub.reportedBy && Array.isArray(pub.reportedBy) && (
      (currentUid && pub.reportedBy.includes(currentUid)) || 
      (currentUser?.id && pub.reportedBy.includes(currentUser.id))
    )
  );

  const isDerivedFromIncident = Boolean(pub.isDerivedFromIncident || pub.incidentId || (pub.id && pub.id.startsWith('inc_')));
  const parsed = parseCardText(pub.title, pub.caption, pub.details);

  // Nombre de commentaires en temps réel (sous-collection), repli sur la valeur reçue avec la publication
  const commentsCount = useCommentCount(pub.id, pub.comments?.length || pub.commentsCount || 0);
  const likesCount = isDerivedFromIncident && typeof pub.confirmationsCount === 'number'
    ? pub.confirmationsCount
    : typeof pub.likesCount === 'number'
      ? pub.likesCount
      : (typeof pub.confirmationsCount === 'number' ? pub.confirmationsCount : (pub.likedBy?.length || 0));
  const likedBy = isDerivedFromIncident && Array.isArray((pub as any).confirmerIds)
    ? (pub as any).confirmerIds
    : (pub.likedBy || []);
  const dislikesCount = isDerivedFromIncident && typeof pub.contestationsCount === 'number'
    ? pub.contestationsCount
    : typeof pub.dislikesCount === 'number'
      ? pub.dislikesCount
      : (typeof pub.contestationsCount === 'number' ? pub.contestationsCount : (pub.dislikedBy?.length || 0));
  const dislikedBy = isDerivedFromIncident && Array.isArray((pub as any).contesterIds)
    ? (pub as any).contesterIds
    : (pub.dislikedBy || []);

  const pubLat = pub.location?.lat ?? pub.location?.latitude;
  const pubLng = pub.location?.lng ?? pub.location?.longitude;
  const hasValidCoords = typeof pubLat === 'number' && typeof pubLng === 'number' && !isNaN(pubLat) && !isNaN(pubLng) && (pubLat !== 0 || pubLng !== 0);
  const isExpiredOrDone = pub.isIndefinite 
    ? false 
    : (isPublicationExpired(pub) || pub.currentStatus === 'termine' || pub.status === 'REMOVED');
  const isMapDisabled = isExpiredOrDone || !hasValidCoords;

  const hasLocation = Boolean(hasValidCoords || pub.location?.addressName || pub.location?.city);

  // Fermer le menu lors d'un clic extérieur
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    if (isMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isMenuOpen]);

  // Gestion du clic carte
  const handleMapClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!onOpenMap || isMapDisabled) return;
    const loc: CitizenPublicationLocation = {
      lat: pubLat || 0,
      lng: pubLng || 0,
      latitude: pubLat || 0,
      longitude: pubLng || 0,
      addressName: pub.location?.addressName || pub.location?.district || pub.location?.city || 'Localisation Publication',
      city: pub.location?.city || '',
      district: pub.location?.district || ''
    };
    onOpenMap(loc, pub.id);
  };

  // Actions de Vote unifiées (Publications & Reconnaissance des incidents)
  const handleServiceToggleLike = async (itemId: string, uid: string) => {
    if (pub.allowLikes === false || pub.likesDisabled) return { success: false };
    if (onToggleLike) {
      return await onToggleLike(itemId);
    }
    if (isDerivedFromIncident) {
      const targetIncidentId = pub.incidentId || pub.emergencyEventId || itemId;
      return await voteIncident(targetIncidentId, 'confirm', uid);
    }
    return await PublicationService.toggleLike(itemId, uid, currentUser.id);
  };

  const handleServiceToggleDislike = async (itemId: string, uid: string) => {
    if (pub.allowLikes === false || pub.likesDisabled) return { success: false };
    if (onToggleDislike) {
      return await onToggleDislike(itemId);
    }
    if (isDerivedFromIncident) {
      const targetIncidentId = pub.incidentId || pub.emergencyEventId || itemId;
      return await voteIncident(targetIncidentId, 'contest', uid);
    }
    return await PublicationService.toggleDislike(itemId, uid, currentUser.id);
  };

  const handleVoteChange = (
    newLikesCount: number,
    newLikedBy: string[],
    newDislikesCount?: number,
    newDislikedBy?: string[]
  ) => {
    if (onVoteChange) {
      onVoteChange(pub.id, newLikesCount, newLikedBy, newDislikesCount, newDislikedBy);
    }
  };

  // Copier le lien
  const handleCopyLink = async () => {
    try {
      const shareUrl = `${window.location.origin}${window.location.pathname}#pub-${pub.id}`;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const tempInput = document.createElement('input');
        tempInput.value = shareUrl;
        document.body.appendChild(tempInput);
        tempInput.select();
        document.execCommand('copy');
        document.body.removeChild(tempInput);
      }
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2500);
    } catch (e) {
      console.warn('Impossible de copier le lien:', e);
    }
    setIsMenuOpen(false);
  };

  // Ouvrir le modal de signalement
  const handleOpenReportDialog = () => {
    setIsMenuOpen(false);
    if (isGuest || !currentUid || currentUid === 'guest_user_id') {
      if (triggerAuthRequiredModal) {
        triggerAuthRequiredModal("Pour signaler un contenu ou un abus, vous devez vous connecter.");
      }
      return;
    }
    if (!assertEmailVerifiedForAction()) {
      return;
    }
    if (onOpenReport) {
      onOpenReport(pub.id);
    }
    setIsReportDialogOpen(true);
  };

  // Confirmer l'envoi du signalement
  const handleSubmitReport = async () => {
    if (!assertEmailVerifiedForAction()) {
      return;
    }
    setIsReporting(true);
    try {
      const finalReason = reportCustomNote.trim() 
        ? `${reportReason} : ${reportCustomNote.trim()}`
        : reportReason;
      
      const res = await PublicationService.reportPublication(pub.id, currentUid, finalReason);
      if (res.success) {
        setReportSuccessMsg("Signalement pris en compte. Merci pour votre vigilance citoyenne.");
        setTimeout(() => {
          setIsReportDialogOpen(false);
          setReportSuccessMsg(null);
          setReportCustomNote('');
        }, 1500);
      } else {
        setReportSuccessMsg(res.error || "Impossible d'enregistrer le signalement.");
        setTimeout(() => {
          setReportSuccessMsg(null);
        }, 2000);
      }
    } catch (err) {
      console.error('Erreur signalement:', err);
      setIsReportDialogOpen(false);
    } finally {
      setIsReporting(false);
    }
  };

  // Ouvrir la boîte d'édition
  const handleOpenEditDialog = () => {
    setIsMenuOpen(false);
    setEditCaption(pub.caption || '');
    setIsEditDialogOpen(true);
  };

  // Sauvegarder la modification
  const handleSaveEdit = async () => {
    setIsSavingEdit(true);
    try {
      const updatedPub: CitizenPublication = {
        ...pub,
        caption: editCaption.trim(),
        updatedAt: new Date().toISOString()
      };
      PublicationRepository.update(updatedPub);
      if (onEdit) {
        onEdit(updatedPub);
      }
      setIsEditDialogOpen(false);
    } catch (err) {
      console.error('Erreur édition publication:', err);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const isPinned = isOfficialPinnedPublication(pub);

  return (
    <article
      id={`feed-card-${pub.id}`}
      data-testid={isPinned ? "pinned-official-announcement" : `feed-card-${pub.id}`}
      className={`relative w-full max-w-full min-w-0 p-4 rounded-3xl bg-white dark:bg-[#0A0A0A] border shadow-sm space-y-3 mb-3.5 last:mb-24 ${
        isPinned
          ? 'border-[var(--afrisos-gold)]/70 shadow-md ring-1 ring-[var(--afrisos-gold)]/30'
          : pub.deliveryStatus === 'failed'
          ? 'border-red-400 dark:border-red-800/80 bg-red-500/[0.03]'
          : 'border-gray-200 dark:border-gray-800/85'
      } ${pub.deliveryStatus === 'sending' ? 'opacity-85' : ''}`}
    >
      {/* 1. Statut d'envoi Firestore / Réseau */}
      {pub.deliveryStatus === 'sending' && (
        <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-900 dark:text-amber-300 text-xs font-bold shadow-xs">
          <Clock className="w-4 h-4 animate-spin text-amber-600 dark:text-[#D4AF37] shrink-0" />
          <span>📶 En attente d'envoi (Hors-ligne) — Sera expédié automatiquement à la reconnexion</span>
        </div>
      )}

      {pub.deliveryStatus === 'failed' && (
        <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-400 text-xs">
          <div className="flex items-center gap-2 font-bold min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0 text-red-500" />
            <span className="truncate">Échec de l'envoi — Réessayer</span>
          </div>
          {onRetryPublish && (
            <button
              type="button"
              disabled={isRetrying}
              onClick={() => onRetryPublish(pub.id)}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 active:scale-95 text-white font-black text-xs transition-all flex items-center gap-1.5 shrink-0 shadow-sm disabled:opacity-50 cursor-pointer"
              title="Relancer l'écriture sans ré-uploader le média"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRetrying ? 'animate-spin' : ''}`} />
              <span>{isRetrying ? 'Envoi…' : 'Réessayer'}</span>
            </button>
          )}
        </div>
      )}

      {/* 2. En-tête de la publication : Auteur, Niveau, Heure, Badge Média, Menu ⋯ */}
      <div className="flex items-start justify-between gap-2.5">
          <div 
          onClick={() => setIsPublicProfileOpen(true)}
          className="flex items-center gap-2.5 min-w-0 cursor-pointer"
          title="Voir le profil public"
        >
          <UserAvatar 
            src={liveAvatarData.avatar || ''} 
            frameId={liveAvatarData.frameId} 
            auraId={liveAvatarData.auraId}
            accessoryId={liveAvatarData.accessoryId}
            size={40}
          />

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              {isFounderAuthor(pub) ? (
                <FounderNameBadge />
              ) : (
                <span className="text-xs font-black truncate text-gray-900 dark:text-white">
                  {getPublicAuthorName(pub)}
                </span>
              )}
              {isOfficialPinnedPublication(pub) && (
                <span className="text-[9px] px-2 py-0.5 rounded-full bg-[var(--afrisos-gold)] text-black font-black uppercase tracking-wider flex items-center gap-1 shadow-xs border border-[var(--afrisos-gold)]">
                  <Pin className="w-2.5 h-2.5 fill-current" />
                  <span>Annonce officielle</span>
                </span>
              )}
              {authorBadge && authorBadge.verified && !isFounderAuthor(pub) && (
                <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-[#D4AF37]/20 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/40 font-black flex items-center gap-1 shadow-xs" title="Entreprise Pro Vérifiée RCCM">
                  <ShieldCheck className="w-3 h-3 text-[#D4AF37]" />
                  <span>VÉRIFIÉ PRO</span>
                </span>
              )}

              {isAuthor && (
                <span className="text-[9px] px-1.5 py-0.2 rounded-md bg-[#D4AF37]/20 text-amber-900 dark:text-[#D4AF37] font-bold">
                  Vous
                </span>
              )}
              {/* Indicateur Fondateur sur sa propre publication */}
              {isFounder && (isAuthor || pub.isOfficial) && (pub.likesDisabled || pub.commentsDisabled) && (
                <span 
                  className="text-[9px] px-1.5 py-0.2 rounded-md bg-zinc-800 text-zinc-300 border border-zinc-700 font-mono font-bold flex items-center gap-1 shrink-0"
                  title={`Réglages publication : ${pub.likesDisabled ? "J'aime désactivés" : ""} ${pub.likesDisabled && pub.commentsDisabled ? "• " : ""}${pub.commentsDisabled ? "Commentaires désactivés" : ""}`}
                >
                  <Sliders className="w-2.5 h-2.5 text-[#D4AF37]" />
                  <span>
                    {pub.likesDisabled && pub.commentsDisabled
                      ? "Votes & Comm. off"
                      : pub.likesDisabled
                      ? "Votes off"
                      : "Comm. off"}
                  </span>
                </span>
              )}
              {pub.authorLevel && !isFounderAuthor(pub) && isSentinelModuleActive && (
                <span className="text-[9px] px-1.5 py-0.2 rounded-md bg-gray-100 dark:bg-white/5 text-gray-700 dark:text-[#D4AF37] font-bold truncate">
                  {pub.authorLevel}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] text-gray-600 dark:text-gray-400 mt-0.5 min-w-0">
              {/* Publications officielles du Fondateur sans date de fin : aucune ancienneté affichée */}
              {!(pub.isOfficial && !pub.validUntil) && (
                <span className="flex items-center gap-1 whitespace-nowrap shrink-0">
                  <Clock className="w-3 h-3 shrink-0" />
                  <span>{pub.createdAt ? formatTimeAgo(pub.createdAt) : "À l'instant"}</span>
                </span>
              )}
              {(() => {
                const zoneText = pub.location?.district
                  ? (pub.location.city ? `${pub.location.district}, ${pub.location.city}` : pub.location.district)
                  : (pub.location?.city || pub.location?.zone || '');
                const addr = pub.location?.addressName || '';
                const fullAddress = addr && zoneText && !addr.includes(zoneText) && !zoneText.includes(addr)
                  ? `${addr}, ${zoneText}`
                  : (addr || zoneText);
                if (!fullAddress) return null;
                return (
                  <>
                    <span className="shrink-0">•</span>
                    <span className="break-words min-w-0">{fullAddress}</span>
                  </>
                );
              })()}
            </div>
          </div>
        </div>

        {/* Menu ⋯ et actions Fondateur */}
        <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">

          {isFounder && onFounderStatusChange && (
            <div className="flex items-center gap-1">
              {pub.status !== 'HIDDEN' ? (
                <button
                  type="button"
                  onClick={() => onFounderStatusChange(pub.id, 'HIDDEN')}
                  className="p-1 rounded bg-yellow-500/10 text-yellow-600 dark:text-yellow-400 text-[10px] cursor-pointer"
                  title="Masquer (Fondateur)"
                >
                  <EyeOff className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onFounderStatusChange(pub.id, 'PUBLISHED')}
                  className="p-1 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] cursor-pointer"
                  title="Publier (Fondateur)"
                >
                  <Eye className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Menu « ⋯ » déplacé dans l'en-tête (en haut à droite) */}
          <div className={`relative shrink-0 ${isMenuOpen ? 'z-30' : 'z-[1]'}`} ref={menuRef} onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              id={`feed-more-btn-${pub.id}`}
              data-testid={`feed-more-btn-${pub.id}`}
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                setIsMenuOpen(prev => !prev);
              }}
              className={`p-1.5 rounded-xl border transition-colors inline-flex items-center justify-center cursor-pointer min-w-[36px] min-h-[36px] relative before:absolute before:-inset-1 before:content-[''] ${
                isMenuOpen
                  ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-amber-900 dark:text-[#D4AF37]'
                  : 'bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-300'
              }`}
              title="Plus d'options"
              aria-label="Plus d'options"
              aria-expanded={isMenuOpen}
            >
              <MoreHorizontal className="w-4 h-4 shrink-0" />
            </button>

            {/* Menu Pop-up contextuel aligné en haut à droite, s'ouvre vers le bas */}
            {isMenuOpen && (
              <div 
                className="absolute right-0 top-full mt-1.5 w-56 max-w-[calc(100vw-2.5rem)] p-1.5 rounded-2xl bg-white dark:bg-[#1A1A1A] border border-gray-200 dark:border-gray-800 shadow-2xl z-[100] animate-in fade-in zoom-in-95 duration-100 space-y-1"
                role="menu"
                onClick={(e) => e.stopPropagation()}
              >
                {/* 🔖 Enregistrer / Retirer des favoris */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    setIsMenuOpen(false);
                    if (onToggleSave) {
                      try { onToggleSave(pub.id); } catch (err) { console.warn('Save error:', err); }
                    }
                  }}
                  className="w-full px-3 py-2 text-xs font-semibold text-gray-800 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/10 rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer text-left"
                  role="menuitem"
                >
                  <Bookmark className={`w-4 h-4 ${isSaved ? 'text-[#D4AF37] fill-current' : 'text-amber-500'}`} />
                  <span>{isSaved ? 'Retirer des favoris' : 'Enregistrer dans les favoris'}</span>
                </button>

                {/* 🔗 Copier le lien */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    handleCopyLink();
                  }}
                  className="w-full px-3 py-2 text-xs font-semibold text-gray-800 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/10 rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer text-left"
                  role="menuitem"
                >
                  {isCopied ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-500" />
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">Lien copié !</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 text-gray-500" />
                      <span>Copier le lien</span>
                    </>
                  )}
                </button>

                <div className="h-px bg-gray-200 dark:bg-gray-800 my-1" />

                {/* Options Auteur / Fondateur : Modifier & Supprimer */}
                {canEdit && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      handleOpenEditDialog();
                    }}
                    className="w-full px-3 py-2 text-xs font-semibold text-gray-800 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/10 rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer text-left"
                    role="menuitem"
                  >
                    <Edit3 className="w-4 h-4 text-amber-500" />
                    <span>Modifier</span>
                  </button>
                )}

                {canDelete && onDelete && (
                  <button
                    type="button"
                    data-testid={`menu-delete-pub-${pub.id}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      setIsMenuOpen(false);
                      setIsDeleteDialogOpen(true);
                    }}
                    className="w-full px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10 rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer text-left"
                    role="menuitem"
                  >
                    <Trash2 className="w-4 h-4 text-red-500" />
                    <span>Supprimer</span>
                  </button>
                )}

                {/* 📌 Action Fondateur : Épingler / Désépingler comme Annonce Officielle */}
                {isFounder && isFounderAuthor(pub.authorId) && (
                  <button
                    type="button"
                    onClick={async (e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      setIsMenuOpen(false);
                      try {
                        const actor = {
                          userId: currentUser?.id || '',
                          firebaseUid: firebaseUser?.uid,
                          email: currentUser?.email || firebaseUser?.email || ''
                        };
                        const res = await PublicationRepository.togglePinPublication(pub.id, actor);
                        if (!res.success && res.error) {
                          alert(res.error);
                        }
                      } catch (err) {
                        console.warn('Error togglePinPublication:', err);
                      }
                    }}
                    className="w-full px-3 py-2 text-xs font-semibold text-gray-800 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/10 rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer text-left"
                    role="menuitem"
                  >
                    <Pin className={`w-4 h-4 ${isOfficialPinnedPublication(pub) ? 'text-[var(--afrisos-gold)] fill-current' : 'text-amber-500'}`} />
                    <span>{isOfficialPinnedPublication(pub) ? "Désépingler l'annonce officielle" : "Épingler comme annonce officielle"}</span>
                  </button>
                )}

                {/* Option Non-Auteur : Signaler ce contenu */}
                {!isAuthor && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      handleOpenReportDialog();
                    }}
                    disabled={hasReported}
                    className={`w-full px-3 py-2 text-xs font-semibold rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer text-left ${
                      hasReported
                        ? 'text-gray-400 dark:text-gray-500 cursor-not-allowed'
                        : 'text-amber-700 dark:text-amber-400 hover:bg-amber-500/10'
                    }`}
                    role="menuitem"
                  >
                    <Flag className="w-4 h-4 text-amber-600" />
                    <span>{hasReported ? 'Contenu déjà signalé' : 'Signaler ce contenu'}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2. Ligne de badges de type/statut (type d'incident, gravité, statut) — groupés ensemble, visuellement distincts du texte */}
      {(() => {
        const incidentTypeLabel = getIncidentTypeBadge((pub as any).type || (pub as any).incidentType);
        const severityBadge = getSeverityBadge((pub as any).severity);
        const situationBadge = getSituationBadge(pub);
        const hasBadges = Boolean(incidentTypeLabel || severityBadge || situationBadge || parsed.pastilles.length > 0 || pub.statusUpdatedAt);

        if (!hasBadges && !canUpdateSituation) return null;

        return (
          <div className="space-y-2 pt-0.5">
            {hasBadges && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {/* Pastilles sur une ligne : type (coloré), puis vigilance (colorée) */}
                  {/* Type d'incident (ex: 🔥 Incendie, 🚗 Accident...) coloré selon gravité */}
                  {incidentTypeLabel && (
                    <span className={`px-2.5 py-0.5 rounded-full text-[9.5px] font-bold border shrink-0 ${severityBadge?.className || 'bg-gray-100 dark:bg-white/10 text-gray-800 dark:text-gray-200 border-gray-200 dark:border-white/10'}`}>
                      {incidentTypeLabel}
                    </span>
                  )}

                  {/* Pastille Vigilance (🚨 Lié à la vigilance) colorée selon gravité */}
                  {pub.emergencyEventId && (
                    <span className={`px-2.5 py-0.5 rounded-full text-[9.5px] font-bold border flex items-center gap-1 shrink-0 ${severityBadge?.className || 'bg-amber-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30'}`}>
                      <span>🚨 Lié à la vigilance</span>
                    </span>
                  )}

                  {/* Statut de situation / confiance (ex: 🟢 Terminé / Résolu, 🟡 En amélioration, 🔴 En cours...) */}
                  {situationBadge && (
                    <span className={`px-2.5 py-0.5 rounded-full text-[9.5px] font-bold border flex items-center gap-1 shrink-0 ${situationBadge.className}`}>
                      {situationBadge.label}
                    </span>
                  )}

                  {/* Pastilles de précisions extraites (sauf direction gérée plus bas) */}
                  {parsed.pastilles
                    .filter(p => !p.includes('←') && !p.includes('↑') && !p.includes('→') && !p.includes('↓') && !p.toLowerCase().startsWith('partout'))
                    .slice(0, 3).map((p, idx) => (
                    <span key={idx} className="px-2 py-0.5 rounded-lg bg-gray-100 dark:bg-white/5 border border-gray-200 dark:border-white/10 text-[9.5px] font-semibold text-gray-700 dark:text-gray-300 shrink-0">
                      {p}
                    </span>
                  ))}

                  {pub.statusUpdatedAt && !(pub.isOfficial && !pub.validUntil) && (
                    <span className="text-gray-500 dark:text-gray-400 text-[9.5px] font-mono ml-auto">
                      Mis à jour {formatTimeAgo(pub.statusUpdatedAt)} {pub.statusUpdatedBy ? `par ${pub.statusUpdatedBy}` : ''}
                    </span>
                  )}
                </div>
            )}

            {/* Panneau repliable Mettre à jour la situation (Point 2 - Auteur / Sentinelle uniquement) */}
            {canUpdateSituation && (
              <div className="rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200 dark:border-white/10 overflow-hidden transition-all">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsSituationPanelOpen(prev => !prev);
                  }}
                  className="w-full flex items-center justify-between p-2.5 text-[11px] font-bold text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/5 transition-colors cursor-pointer select-none"
                  aria-expanded={isSituationPanelOpen}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-amber-600 dark:text-[#D4AF37]">⚙️</span>
                    <span className="truncate">Mettre à jour la situation</span>
                    <span className="text-[9.5px] text-gray-500 font-normal hidden sm:inline">(Auteur)</span>
                  </div>
                  <ChevronDown className={`w-4 h-4 text-gray-500 shrink-0 transition-transform duration-200 ${isSituationPanelOpen ? 'rotate-180 text-[#D4AF37]' : ''}`} />
                </button>

                {isSituationPanelOpen && (
                  <div className="p-2.5 pt-1 border-t border-gray-200 dark:border-white/5 space-y-2">
                    <span className="text-[10px] text-gray-500 font-semibold block">
                      Sélectionnez le nouvel état de la situation :
                    </span>
                    <div className="flex gap-1.5 flex-wrap">
                      {[
                        { id: 'en_cours', label: '🔴 En cours' },
                        { id: 'en_amelioration', label: '🟡 En amélioration' },
                        { id: 'termine', label: '🟢 Terminé / Résolu' }
                      ].map((st) => (
                        <button
                          type="button"
                          key={st.id}
                          disabled={isUpdatingStatus || pub.currentStatus === st.id || (!pub.currentStatus && st.id === 'en_cours')}
                          onClick={() => handleUpdateSituation(st.id as any)}
                          className={`px-3 py-1.5 rounded-xl text-[10.5px] font-bold transition-all cursor-pointer ${
                            pub.currentStatus === st.id || (!pub.currentStatus && st.id === 'en_cours')
                              ? 'bg-[#D4AF37] text-black font-extrabold shadow-sm'
                              : 'bg-white hover:bg-gray-100 dark:bg-black/40 dark:hover:bg-black/60 text-gray-700 dark:text-gray-300 border border-gray-300 dark:border-gray-800'
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })()}

            {/* 3. Description uniquement en texte normal (plus de titre type/zone répétitif) */}
            {(() => {
              const displayCaption = parsed.cleanCaption || pub.caption || '';
              // On cherche la direction dans les pastilles
              const directionPastille = parsed.pastilles.find(p => p.includes('←') || p.includes('↑') || p.includes('→') || p.includes('↓') || p.toLowerCase().startsWith('partout'));
              
              if (!displayCaption && !directionPastille) return null;
              
              return (
                <div className="space-y-2 min-w-0 break-words">
                  {displayCaption && (
                    <p className={`text-xs text-gray-700 dark:text-gray-300 leading-relaxed font-normal whitespace-pre-line ${!isExpanded ? 'line-clamp-3' : ''}`}>
                      {displayCaption}
                    </p>
                  )}
                  
                  {directionPastille && (
                    <div className="flex">
                      <span className="px-2 py-0.5 rounded-lg bg-gray-100 dark:bg-white/5 border border-gray-200 dark:border-white/10 text-[9.5px] font-semibold text-gray-600 dark:text-gray-400 shrink-0">
                        {directionPastille}
                      </span>
                    </div>
                  )}

                  {displayCaption && (displayCaption.split('\n').length > MAX_CAPTION_LINES || displayCaption.length > 180) && (
                    <button 
                      type="button"
                      onClick={() => setIsExpanded(!isExpanded)}
                      className="text-[10.5px] font-bold text-[#D4AF37] hover:underline transition-all cursor-pointer inline-block"
                    >
                      {isExpanded ? 'Voir moins' : 'Voir plus'}
                    </button>
                  )}
                </div>
              );
            })()}

      {/* 4. Média associé (Photo ou Vidéo avec agrandissement et ratio adaptatif style plein écran, mémorisé pour éviter tout clignotement au vote) */}
      {useMemo(() => {
        const rawMedia = pub.media;
        const rawPhotos = pub.photos;
        const mediaList = (Array.isArray(rawMedia) && rawMedia.length > 0)
          ? rawMedia
          : (Array.isArray(rawPhotos) && rawPhotos.length > 0)
            ? rawPhotos.map((p: any) => typeof p === 'string' ? { type: 'PHOTO' as const, url: p } : { type: (p.type || 'PHOTO') as any, url: p.url || p.src, posterUrl: p.posterUrl })
            : (pub.mediaUrl ? [{ type: (pub.mediaType || 'PHOTO') as any, url: pub.mediaUrl, posterUrl: pub.posterUrl }] : []);

        const hasMultipleMedia = mediaList.length > 1;
        const firstMedia = mediaList[0];
        
        if (!firstMedia || !firstMedia.url) return null;

        const urlLower = (firstMedia.url || '').toLowerCase();
        const isVideoUrl = urlLower.includes('/videos/') || urlLower.endsWith('.mp4') || urlLower.endsWith('.webm') || urlLower.endsWith('.mov');
        const isImageUrl = urlLower.includes('/images/') || urlLower.endsWith('.jpg') || urlLower.endsWith('.jpeg') || urlLower.endsWith('.png') || urlLower.endsWith('.webp') || urlLower.startsWith('data:image/');
        const isVideo = (firstMedia.type === 'VIDEO' || pub.mediaType === 'VIDEO' || isVideoUrl) && !isImageUrl;

        const knownRatio = mediaAspectRatio ?? resolveKnownMediaAspectRatio(firstMedia, pub);
        const computedAspectRatio = density === 'home'
          ? '16/9'
          : formatFeedAdaptiveAspectRatio(knownRatio);

        return (
          <div 
            ref={mediaContainerRef}
            onClick={() => openZoomMedia(firstMedia.url!, isVideo)}
            className={`relative rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-zinc-950 cursor-pointer w-full flex items-center justify-center mx-auto ${
              density === 'home' ? 'min-h-[190px]' : 'min-h-[220px]'
            }`}
            style={{
              backgroundColor: '#09090b',
              aspectRatio: computedAspectRatio,
              maxHeight: density === 'home' ? undefined : '450px',
              transform: 'translateZ(0)',
              backfaceVisibility: 'hidden',
              contain: 'layout paint',
            }}
          >
            {isVideo && !isPlayingVideo && <VideoWarmup url={firstMedia.url} />}
            {isVideo ? (
              isPlayingVideo ? (
                <video
                  ref={feedVideoRef}
                  src={firstMedia.url}
                  autoPlay
                  controls
                  playsInline
                  controlsList="nodownload noremoteplayback"
                  disablePictureInPicture
                  onLoadedMetadata={(e) => {
                    const v = e.currentTarget;
                    if (v.videoWidth > 0 && v.videoHeight > 0 && firstMedia.url) {
                      KNOWN_MEDIA_RATIOS.set(firstMedia.url, v.videoWidth / v.videoHeight);
                    }
                  }}
                  className="w-full max-w-full h-full object-cover bg-zinc-950"
                  style={{ backgroundColor: '#09090b' }}
                />
              ) : (
                <>
                  {firstMedia.posterUrl ? (
                    <img 
                      src={firstMedia.posterUrl} 
                      alt="Aperçu vidéo" 
                      loading={density === 'home' ? 'eager' : 'lazy'}
                      decoding="async"
                      draggable={false}
                      onContextMenu={(e) => e.preventDefault()}
                      onLoad={(e) => {
                        const img = e.currentTarget;
                        if (img.naturalWidth > 0 && img.naturalHeight > 0 && firstMedia.url) {
                          KNOWN_MEDIA_RATIOS.set(firstMedia.url, img.naturalWidth / img.naturalHeight);
                        }
                      }}
                      style={{ WebkitTouchCallout: 'none', userSelect: 'none', transform: 'translateZ(0)', backfaceVisibility: 'hidden' }}
                      className="w-full max-w-full h-full object-cover select-none" 
                    />
                  ) : (
                    <VisibleOnlyVideoThumb
                      src={firstMedia.url?.includes('#') ? firstMedia.url! : `${firstMedia.url}#t=0.1`}
                      onRatio={(ratio) => { if (firstMedia.url) KNOWN_MEDIA_RATIOS.set(firstMedia.url, ratio); }}
                    />
                  )}

                  {/* Bouton de déclenchement de la lecture plein cadre */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (typeof window !== 'undefined') {
                        window.dispatchEvent(new CustomEvent('afrisos:feed-video-play', { detail: { pubId: pub.id } }));
                      }
                      setIsPlayingVideo(true);
                    }}
                    className="absolute inset-0 flex items-center justify-center bg-black/35 hover:bg-black/45 transition-colors cursor-pointer z-10"
                    aria-label="Lire la vidéo"
                  >
                    <div className="w-14 h-14 rounded-full bg-[#09090b] border-2 border-[#D4AF37] text-white flex items-center justify-center shadow-2xl hover:scale-105 active:scale-95 transition-transform">
                      <Play className="w-7 h-7 ml-1 fill-[#D4AF37] text-[#D4AF37]" />
                    </div>
                  </button>
                </>
              )
            ) : imageLoadError ? (
              <div
                data-testid={`feed-photo-unavailable-${pub.id}`}
                className="w-full h-full flex flex-col items-center justify-center gap-2 p-4 bg-zinc-900 text-zinc-400 text-xs font-bold select-none"
              >
                <Camera className="w-6 h-6 text-zinc-500" />
                <span>Photo indisponible</span>
              </div>
            ) : (
              <img
                src={firstMedia.url}
                alt="Illustration citoyenne"
                loading={density === 'home' ? 'eager' : 'lazy'}
                decoding="async"
                draggable={false}
                onContextMenu={(e) => e.preventDefault()}
                onLoad={(e) => {
                  const img = e.currentTarget;
                  if (img.naturalWidth > 0 && img.naturalHeight > 0 && firstMedia.url) {
                    KNOWN_MEDIA_RATIOS.set(firstMedia.url, img.naturalWidth / img.naturalHeight);
                  }
                }}
                style={{ WebkitTouchCallout: 'none', userSelect: 'none', transform: 'translateZ(0)', backfaceVisibility: 'hidden' }}
                className="w-full max-w-full h-full object-cover select-none"
                onError={(e) => {
                  console.warn('Image loading error:', firstMedia.url);
                  e.currentTarget.onerror = null;
                  setImageLoadError(true);
                }}
              />
            )}

            {/* Bouton Agrandir en haut à gauche (sans backdrop-blur sur surface vidéo pour éviter les artefacts GPU au défilement en thème sombre) */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (firstMedia.url) {
                  openZoomMedia(firstMedia.url, isVideo);
                }
              }}
              className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-white light:bg-white dark:bg-[#0A0A0A] hover:bg-gray-100 dark:hover:bg-black text-gray-900 dark:text-white text-[10px] font-mono font-bold border border-gray-300 dark:border-white/30 flex items-center gap-1.5 shadow-xl z-20 active:scale-95 cursor-pointer"
              title="Agrandir en plein écran"
            >
              <Maximize2 className="w-3 h-3 text-[#D4AF37]" />
              <span>Agrandir</span>
            </button>

            {/* Badge +N */}
            {hasMultipleMedia && (
              <div className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-black/85 text-white text-[11px] font-black border border-white/20 flex items-center gap-1.5 shadow-lg z-10">
                <Camera className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>+{mediaList.length - 1}</span>
              </div>
            )}
          </div>
        );
      }, [pub.id, pub.mediaUrl, pub.posterUrl, pub.mediaType, pub.media?.length, pub.photos?.length, isPlayingVideo, density, mediaAspectRatio, imageLoadError])}

      {/* 5. Plus de bandeau orange ni d'adresse redondante (géré par les pastilles et l'en-tête) */}

      {/* ------------------------------------------------------------------ */}
      {/* 7. RANGÉE D'ACTIONS DE LA CARTE (density="home" ET Flux)           */}
      {/* Gauche : 👍 (+ compteur), 💬 (+ compteur), Partager (36px visuel)   */}
      {/* Droite : « Voir sur la carte » complet aligné à droite (36px visuel) */}
      {/* ------------------------------------------------------------------ */}
      <div
        data-testid={`feed-actions-row-${pub.id}`}
        className="pt-2 border-t border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-1.5 overflow-visible"
      >
        <div
          data-testid={`feed-actions-icons-${pub.id}`}
          className="flex flex-wrap items-center gap-1.5 min-w-0 shrink-0"
        >
          {/* 1. 👍 Pouce unique : appui court = J'aime/Confirmer, appui long / menu = Je n'aime pas/Contester */}
          {pub.allowLikes === false || pub.likesDisabled ? (
            <div
              data-testid={`feed-likes-disabled-${pub.id}`}
              className="px-2.5 rounded-xl bg-gray-100/60 dark:bg-white/5 border border-gray-200 dark:border-white/5 text-gray-400 text-[10px] font-bold select-none h-9 min-h-[36px] inline-flex items-center shrink-0 whitespace-nowrap"
              title="Votes désactivés sur cette publication"
            >
              <span>Votes désactivés</span>
            </div>
          ) : (
            <VoteButtons
              itemId={pub.id}
              itemType="publication"
              likesCount={likesCount}
              likedBy={likedBy}
              dislikesCount={dislikesCount}
              dislikedBy={dislikedBy}
              firebaseUser={firebaseUser}
              currentUserId={currentUid}
              isGuest={isGuest}
              isDerivedFromIncident={isDerivedFromIncident}
              isVotePending={isVotePending || PublicationRepository.isVotePending(pub.id)}
              triggerAuthRequiredModal={triggerAuthRequiredModal || (() => {})}
              onVoteChange={handleVoteChange}
              serviceToggleLike={handleServiceToggleLike}
              serviceToggleDislike={handleServiceToggleDislike}
            />
          )}

          {/* 2. 💬 Commenter (icône + compteur, sans texte « Commenter ») */}
          {(pub.allowComments === false || pub.commentsDisabled) ? (
            <div
              data-testid={`feed-comments-disabled-${pub.id}`}
              className="h-9 min-h-[36px] min-w-[36px] px-2.5 shrink-0 inline-flex items-center justify-center rounded-xl border border-gray-200 dark:border-white/5 bg-gray-100/70 dark:bg-white/5 text-gray-500 dark:text-gray-400 text-[10px] font-semibold gap-1 cursor-not-allowed select-none whitespace-nowrap"
              title="Commentaires désactivés sur cette publication"
              aria-label="Commentaires désactivés"
            >
              <MessageCircle className="w-4 h-4 opacity-40 shrink-0" />
              <span>Off</span>
            </div>
          ) : (
            <button
              type="button"
              id={`feed-comment-btn-${pub.id}`}
              onClick={(e) => {
                e.stopPropagation();
                onOpenComments(pub);
              }}
              className="h-9 min-h-[36px] min-w-[48px] px-2 rounded-xl border border-gray-200 dark:border-white/10 bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors shrink-0 active:scale-95 cursor-pointer relative touch-manipulation select-none before:absolute before:-inset-1 before:content-['']"
              title="Commenter cette publication"
              aria-label="Commenter"
            >
              <MessageCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-[#D4AF37]" />
              <span className="text-[11px] font-mono tabular-nums min-w-[1.25rem] text-center inline-block">{commentsCount}</span>
            </button>
          )}

          {/* 3. Partager (icône flèche courbe Forward, 36px visuel) */}
          {!hideShare && (
            <button
              type="button"
              id={`feed-share-btn-${pub.id}`}
              onClick={(e) => {
                e.stopPropagation();
                if (onShare) onShare(pub);
              }}
              className="w-9 h-9 min-w-[36px] min-h-[36px] rounded-xl border border-gray-200 dark:border-white/10 bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 text-gray-700 dark:text-gray-300 text-xs font-bold inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer active:scale-95 relative touch-manipulation select-none before:absolute before:-inset-1 before:content-['']"
              title="Partager"
              aria-label="Partager"
            >
              <Forward className="w-4 h-4 shrink-0 text-blue-500" />
            </button>
          )}
        </div>

        {/* 4. Un seul bouton « Voir sur la carte » avec icône de repère, texte complet, aligné à droite (36px visuel) */}
        {onOpenMap && showMap && (
          <button
            type="button"
            id={`feed-map-btn-${pub.id}`}
            disabled={isMapDisabled}
            onClick={handleMapClick}
            className={`ml-auto px-3 rounded-xl border text-[11px] font-bold inline-flex items-center justify-center gap-1.5 h-9 min-h-[36px] shrink-0 whitespace-nowrap transition-colors relative before:absolute before:-inset-1 before:content-[''] ${
              isMapDisabled
                ? 'bg-gray-100 dark:bg-white/5 border-gray-200 dark:border-white/5 text-gray-400 dark:text-gray-600 opacity-50 cursor-not-allowed pointer-events-none'
                : 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-900 dark:text-[#D4AF37] border-amber-500/30 cursor-pointer active:scale-95'
            }`}
            title={isMapDisabled ? (isExpiredOrDone ? 'Publication expirée ou terminée' : 'Position GPS non disponible') : 'Voir sur la carte'}
          >
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span>Voir sur la carte</span>
          </button>
        )}
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* BOÎTE DE DIALOGUE : SIGNALER CE CONTENU                            */}
      {/* ------------------------------------------------------------------ */}
      {isReportDialogOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#161616] border border-gray-200 dark:border-gray-800 p-5 space-y-4 shadow-2xl animate-in zoom-in-95">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-black text-sm">
                <Flag className="w-4 h-4" />
                <span>Signaler ce contenu</span>
              </div>
              <button
                type="button"
                onClick={() => setIsReportDialogOpen(false)}
                className="p-1.5 rounded-full hover:bg-gray-100 dark:hover:bg-white/10 text-gray-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {reportSuccessMsg ? (
              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-xs font-bold text-center space-y-2">
                <Check className="w-6 h-6 mx-auto text-emerald-500" />
                <p>{reportSuccessMsg}</p>
              </div>
            ) : (
              <>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  Aidez-nous à préserver la sécurité et la fiabilité d'Afri SOS en précisant le motif de votre signalement :
                </p>

                <div className="space-y-2 text-xs font-semibold text-gray-800 dark:text-gray-200">
                  {[
                    'Contenu inapproprié ou violent',
                    'Information fausse ou intox',
                    'Spam ou publicité abusive',
                    'Autre motif'
                  ].map((reason) => (
                    <label 
                      key={reason}
                      className={`flex items-center gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                        reportReason === reason
                          ? 'border-[#D4AF37] bg-[#D4AF37]/10 font-bold text-amber-900 dark:text-[#D4AF37]'
                          : 'border-gray-200 dark:border-white/10 hover:bg-gray-50 dark:hover:bg-white/5'
                      }`}
                    >
                      <input
                        type="radio"
                        name="reportReason"
                        value={reason}
                        checked={reportReason === reason}
                        onChange={(e) => setReportReason(e.target.value)}
                        className="accent-[#D4AF37]"
                      />
                      <span>{reason}</span>
                    </label>
                  ))}
                </div>

                <textarea
                  value={reportCustomNote}
                  onChange={(e) => setReportCustomNote(e.target.value)}
                  placeholder="Précision supplémentaire (facultatif)…"
                  rows={2}
                  maxLength={200}
                  className="w-full p-2.5 rounded-xl bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-gray-800 text-xs text-gray-900 dark:text-white placeholder-gray-500 focus:border-[#D4AF37] outline-none resize-none"
                />

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsReportDialogOpen(false)}
                    className="flex-1 py-2.5 rounded-xl border border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-300 text-xs font-bold hover:bg-gray-100 dark:hover:bg-white/5 cursor-pointer min-h-[40px]"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    disabled={isReporting}
                    onClick={handleSubmitReport}
                    className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-black shadow-sm flex items-center justify-center gap-1.5 cursor-pointer min-h-[40px] disabled:opacity-50"
                  >
                    {isReporting ? 'Envoi…' : 'Signaler'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* BOÎTE DE DIALOGUE : MODIFIER LE TEXTE DE LA PUBLICATION             */}
      {/* ------------------------------------------------------------------ */}
      {isEditDialogOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#161616] border border-gray-200 dark:border-gray-800 p-5 space-y-4 shadow-2xl animate-in zoom-in-95">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-amber-600 dark:text-[#D4AF37] font-black text-sm">
                <Edit3 className="w-4 h-4" />
                <span>Modifier la publication</span>
              </div>
              <button
                type="button"
                onClick={() => setIsEditDialogOpen(false)}
                className="p-1.5 rounded-full hover:bg-gray-100 dark:hover:bg-white/10 text-gray-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-mono font-bold uppercase text-gray-600 dark:text-gray-400">
                Description / Témoignage
              </label>
              <textarea
                value={editCaption}
                onChange={(e) => setEditCaption(e.target.value)}
                rows={3}
                maxLength={600}
                placeholder="Modifiez la description…"
                className="w-full p-3 rounded-2xl bg-gray-50 dark:bg-black/40 border border-gray-300 dark:border-gray-800 text-xs text-gray-900 dark:text-white placeholder-gray-500 focus:border-[#D4AF37] outline-none resize-none leading-relaxed"
              />
              <div className="text-right text-[10px] text-gray-500 font-mono">
                {editCaption.length}/600
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsEditDialogOpen(false)}
                className="flex-1 py-2.5 rounded-xl border border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-300 text-xs font-bold hover:bg-gray-100 dark:hover:bg-white/5 cursor-pointer min-h-[40px]"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={isSavingEdit}
                onClick={handleSaveEdit}
                className="flex-1 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#C29F30] text-black text-xs font-black shadow-sm flex items-center justify-center gap-1.5 cursor-pointer min-h-[40px] disabled:opacity-50"
              >
                {isSavingEdit ? 'Enregistrement…' : 'Enregistrer'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* BOÎTE DE DIALOGUE PORTAIL : CONFIRMATION DE SUPPRESSION             */}
      {/* ------------------------------------------------------------------ */}
      {isDeleteDialogOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-testid={`delete-confirm-modal-${pub.id}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby={`delete-confirm-title-${pub.id}`}
            onClick={(e) => {
              e.stopPropagation();
              if (!isDeleting) setIsDeleteDialogOpen(false);
            }}
            className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#161616] border border-gray-200 dark:border-gray-800 p-5 space-y-4 shadow-2xl text-gray-900 dark:text-white animate-in zoom-in-95"
            >
              <div className="flex items-center justify-between">
                <div
                  id={`delete-confirm-title-${pub.id}`}
                  className="flex items-center gap-2 text-red-600 dark:text-red-400 font-black text-sm"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Supprimer la publication ?</span>
                </div>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setIsDeleteDialogOpen(false)}
                  aria-label="Fermer"
                  className="p-1.5 rounded-full hover:bg-gray-100 dark:hover:bg-white/10 text-gray-700 dark:text-gray-400 cursor-pointer disabled:opacity-50"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-gray-700 dark:text-gray-300 leading-relaxed">
                Voulez-vous supprimer définitivement cette publication ? Cette action est irréversible.
              </p>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  data-testid={`cancel-delete-pub-${pub.id}`}
                  disabled={isDeleting}
                  onClick={() => setIsDeleteDialogOpen(false)}
                  className="flex-1 py-2.5 rounded-xl border border-gray-300 dark:border-white/15 bg-gray-100 dark:bg-white/5 text-gray-900 dark:text-gray-200 text-xs font-bold hover:bg-gray-200 dark:hover:bg-white/10 cursor-pointer min-h-[40px] disabled:opacity-50"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  data-testid={`confirm-delete-pub-${pub.id}`}
                  disabled={isDeleting}
                  onClick={async () => {
                    if (!onDelete || isDeleting) return;
                    setIsDeleting(true);
                    try {
                      await Promise.resolve(onDelete(pub.id));
                    } catch (err) {
                      console.warn('Delete error:', err);
                    } finally {
                      setIsDeleting(false);
                      setIsDeleteDialogOpen(false);
                    }
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-black shadow-sm flex items-center justify-center gap-1.5 cursor-pointer min-h-[40px] disabled:opacity-50"
                >
                  {isDeleting ? 'Suppression…' : 'Supprimer'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Public Profile Modal */}
      <PublicProfileModal
        isOpen={isPublicProfileOpen}
        onClose={() => setIsPublicProfileOpen(false)}
        author={{
          authorId: pub.authorId,
          authorName: pub.authorName,
          authorPseudo: pub.authorPseudo,
          authorEmail: (pub as any).authorEmail || (pub as any).userEmail,
          authorAvatar: liveAvatarData.avatar || pub.authorAvatar,
          authorAvatarFrameId: liveAvatarData.frameId || pub.authorAvatarFrameId,
          authorAvatarAuraId: liveAvatarData.auraId || pub.authorAvatarAuraId,
          authorAvatarAccessoryId: liveAvatarData.accessoryId || pub.authorAvatarAccessoryId,
          authorLevel: pub.authorLevel,
          city: pub.location?.city,
          district: pub.location?.district,
          createdAt: pub.createdAt
        }}
      />
    </article>
  );
};

function areFeedCardPropsEqual(prev: FeedCardProps, next: FeedCardProps): boolean {
  if (
    prev.isSaved !== next.isSaved ||
    prev.isRetrying !== next.isRetrying ||
    prev.density !== next.density ||
    prev.isGuest !== next.isGuest ||
    prev.isSuperFounder !== next.isSuperFounder ||
    prev.hideShare !== next.hideShare ||
    prev.firebaseUser?.uid !== next.firebaseUser?.uid ||
    prev.currentUser?.id !== next.currentUser?.id
  ) {
    return false;
  }

  const p1 = prev.publication;
  const p2 = next.publication;
  if (p1 === p2) return true;
  if (!p1 || !p2) return false;

  const uid = next.firebaseUser?.uid || next.currentUser?.id || '';

  const p1LikesCount = p1.likesCount ?? p1.confirmationsCount ?? (p1.likedBy?.length || 0);
  const p2LikesCount = p2.likesCount ?? p2.confirmationsCount ?? (p2.likedBy?.length || 0);
  const p1DislikesCount = p1.dislikesCount ?? p1.contestationsCount ?? (p1.dislikedBy?.length || 0);
  const p2DislikesCount = p2.dislikesCount ?? p2.contestationsCount ?? (p2.dislikedBy?.length || 0);

  const p1CommentsCount = p1.comments?.length || p1.commentsCount || 0;
  const p2CommentsCount = p2.comments?.length || p2.commentsCount || 0;

  const p1LikedByUid = Boolean(
    uid && (
      (Array.isArray(p1.likedBy) && p1.likedBy.includes(uid)) ||
      (Array.isArray((p1 as any).confirmerIds) && (p1 as any).confirmerIds.includes(uid))
    )
  );
  const p2LikedByUid = Boolean(
    uid && (
      (Array.isArray(p2.likedBy) && p2.likedBy.includes(uid)) ||
      (Array.isArray((p2 as any).confirmerIds) && (p2 as any).confirmerIds.includes(uid))
    )
  );

  const p1DislikedByUid = Boolean(
    uid && (
      (Array.isArray(p1.dislikedBy) && p1.dislikedBy.includes(uid)) ||
      (Array.isArray((p1 as any).contesterIds) && (p1 as any).contesterIds.includes(uid))
    )
  );
  const p2DislikedByUid = Boolean(
    uid && (
      (Array.isArray(p2.dislikedBy) && p2.dislikedBy.includes(uid)) ||
      (Array.isArray((p2 as any).contesterIds) && (p2 as any).contesterIds.includes(uid))
    )
  );

  return (
    p1.id === p2.id &&
    p1LikesCount === p2LikesCount &&
    p1DislikesCount === p2DislikesCount &&
    p1CommentsCount === p2CommentsCount &&
    p1LikedByUid === p2LikedByUid &&
    p1DislikedByUid === p2DislikedByUid &&
    p1.caption === p2.caption &&
    p1.title === p2.title &&
    p1.details === p2.details &&
    p1.mediaUrl === p2.mediaUrl &&
    p1.posterUrl === p2.posterUrl &&
    p1.status === p2.status &&
    p1.currentStatus === p2.currentStatus &&
    p1.deliveryStatus === p2.deliveryStatus &&
    p1.isPinned === p2.isPinned &&
    (p1 as any).pinnedOrder === (p2 as any).pinnedOrder &&
    p1.authorName === p2.authorName &&
    p1.authorPseudo === p2.authorPseudo &&
    p1.authorAvatar === p2.authorAvatar &&
    p1.authorLevel === p2.authorLevel &&
    p1.allowLikes === p2.allowLikes &&
    p1.likesDisabled === p2.likesDisabled &&
    p1.allowComments === p2.allowComments &&
    p1.commentsDisabled === p2.commentsDisabled
  );
}

/**
 * Aperçu vidéo sans affiche : la balise <video> n'existe que lorsque la carte est à l'écran.
 * Évite d'empiler des dizaines de décodeurs vidéo dans une longue liste (artefacts graphiques sur Android).
 */
const VisibleOnlyVideoThumb: React.FC<{ src: string; onRatio: (ratio: number) => void }> = ({ src, onRatio }) => {
  const holder = React.useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = React.useState(false);
  const [capturedPoster, setCapturedPoster] = React.useState<string | null>(() => CAPTURED_VIDEO_POSTERS.get(src) || null);
  // Économie de données : on ne télécharge pas la vidéo (parfois plusieurs Mo) juste pour son aperçu
  const dataSaver = useDataSaver();

  React.useEffect(() => {
    setCapturedPoster(CAPTURED_VIDEO_POSTERS.get(src) || null);
  }, [src]);

  React.useEffect(() => {
    if (capturedPoster) return;
    const el = holder.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setVisible(true); return; }
    let hideTimer: number | null = null;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          if (hideTimer !== null) {
            window.clearTimeout(hideTimer);
            hideTimer = null;
          }
          setVisible(true);
        } else if (hideTimer === null) {
          // Hystérésis : évite de démonter/remonter le décodeur <video> sur un léger aller-retour de scroll
          hideTimer = window.setTimeout(() => {
            hideTimer = null;
            setVisible(false);
          }, 1500);
        }
      }
    }, { rootMargin: '600px 0px' });
    io.observe(el);
    return () => {
      if (hideTimer !== null) window.clearTimeout(hideTimer);
      io.disconnect();
    };
  }, [capturedPoster]);

  const tryCaptureFrame = React.useCallback((v: HTMLVideoElement) => {
    if (CAPTURED_VIDEO_POSTERS.has(src)) return;
    if (!v.videoWidth || !v.videoHeight) return;
    try {
      const targetW = Math.min(480, v.videoWidth);
      const targetH = Math.max(1, Math.round((targetW / v.videoWidth) * v.videoHeight));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(v, 0, 0, targetW, targetH);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
      if (dataUrl && dataUrl.startsWith('data:image/')) {
        cacheCapturedVideoPoster(src, dataUrl);
        setCapturedPoster(dataUrl);
      }
    } catch {
      // Cross-origin sans CORS : on conserve la balise <video> stabilisée par hystérésis
    }
  }, [src]);

  return (
    <div
      ref={holder}
      className="w-full h-full"
      style={{ backgroundColor: '#09090b', transform: 'translateZ(0)', backfaceVisibility: 'hidden' }}
    >
      {capturedPoster ? (
        <img
          src={capturedPoster}
          alt="Aperçu vidéo"
          decoding="async"
          draggable={false}
          className="w-full max-w-full h-full object-cover pointer-events-none select-none"
          style={{ backgroundColor: '#09090b', transform: 'translateZ(0)', backfaceVisibility: 'hidden' }}
        />
      ) : (
        visible && PREVIEW_POSTERLESS_VIDEOS && !dataSaver && (
          <video
            src={src}
            preload="metadata"
            playsInline
            muted
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              if (v.videoWidth > 0 && v.videoHeight > 0) onRatio(v.videoWidth / v.videoHeight);
            }}
            onLoadedData={(e) => tryCaptureFrame(e.currentTarget)}
            onSeeked={(e) => tryCaptureFrame(e.currentTarget)}
            className="w-full max-w-full h-full object-cover pointer-events-none"
            style={{ backgroundColor: '#09090b', transform: 'translateZ(0)', backfaceVisibility: 'hidden' }}
          />
        )
      )}
    </div>
  );
};

/**
 * Carte vide = on ne monte rien. Cette vérification est faite ICI, avant le composant qui contient
 * les hooks, pour que le nombre de hooks ne change jamais entre deux rendus (erreur React #310).
 */
const FeedCardComponent: React.FC<FeedCardProps> = (props) => {
  const pub: any = props.publication;
  if (!pub || typeof pub !== 'object') return null; // publication absente : rien à afficher, jamais de plantage
  const hasText = Boolean((pub.caption && pub.caption.trim()) || (pub.title && pub.title.trim()));
  const hasMedia = Boolean(
    (pub.mediaUrl && pub.mediaUrl.trim()) ||
    (Array.isArray(pub.media) && pub.media.length > 0 && pub.media.some((m: any) => m && (m.url || typeof m === 'string'))) ||
    (Array.isArray(pub.photos) && pub.photos.length > 0 && pub.photos.some((p: any) => p && (p.url || typeof p === 'string')))
  );
  if (!hasText && !hasMedia) return null;
  return <FeedCardBody {...props} />;
};

export const FeedCard = React.memo(FeedCardComponent, areFeedCardPropsEqual);

FeedCard.displayName = 'FeedCard';

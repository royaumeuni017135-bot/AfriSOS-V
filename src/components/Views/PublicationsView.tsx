import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useFounderModeActive } from '../../hooks/useFounderMode';
import { reuseUnchangedPublications } from '../../utils/stablePublications';
import { useUnifiedFeed, sortFeedItems } from '../../hooks/useUnifiedFeed';
import { 
  MapPin, 
  Bookmark,
  ShieldAlert, 
  X, 
  Clock, 
  Newspaper,
  EyeOff,
  Eye,
} from 'lucide-react';
import { 
  Alert,
  CitizenPublication, 
  CitizenPublicationLocation, 
  CitizenPublicationStatus, 
  CityPreset, 
  Incident, 
  SentinelleUser 
} from '../../types';
import { filterIncidentsForCity } from '../../data/locations';
import { isIncidentExpired, isPublicationExpired } from '../../services/IncidentExpirationService';
import { IncidentRepository, isMockIncident } from '../../repositories/IncidentRepository';
import { PublicationRepository } from '../../repositories/PublicationRepository';
import { PublicationService } from '../../services/PublicationService';
import { AndroidBackButton } from '../Navigation/AndroidBackButton';
import { PageHeader } from '../Navigation/PageHeader';
import { CommentsBottomSheet } from '../publications/CommentsBottomSheet';
import { FeedCard } from '../shared/FeedCard';
import MediaZoomViewer from '../shared/MediaZoomViewer';
import { useAuth } from '../../context/AuthContext';
import { useModuleRegistry, useSubFeature, useFeatureBlocked } from '../../context/ModuleRegistryContext';
import { auth } from '../../config/firebase';
import { VigilanceFeedItem } from '../../hooks/useUnifiedFeed';
import { formatDateToKey, formatKeyToHuman } from '../shared/DatePickerCalendar';
import { getSafePublicAvatar, getPublicAuthorName } from '../../utils/publicIdentity';
import { voteIncident } from '../../utils/storage';
import { getVoteErrorMessage } from '../VoteButtons';
import { assertEmailVerifiedForAction } from '../../utils/emailVerificationGuard';

export type FeedFilter = 'ONGOING' | 'ALL' | 'PHOTOS' | 'VIDEOS' | 'SAVED' | 'EMERGENCIES' | 'EXPIRED' | 'HIDDEN';

export interface FeedItemGroup {
  id: string;
  label: string;
  dayTimestamp: number;
  items: VigilanceFeedItem[];
}

export function groupFeedItemsByDate(
  items: VigilanceFeedItem[], 
  referenceDate: Date = new Date()
): FeedItemGroup[] {
  const today = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const todayTime = today.getTime();

  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayTime = yesterday.getTime();

  const dayBeforeYesterday = new Date(today);
  dayBeforeYesterday.setDate(dayBeforeYesterday.getDate() - 2);
  const dayBeforeYesterdayTime = dayBeforeYesterday.getTime();

  const groupsMap = new Map<string, FeedItemGroup>();

  for (const item of items) {
    const itemDate = item.timestamp ? new Date(item.timestamp) : new Date();
    const validDate = isNaN(itemDate.getTime()) ? new Date() : itemDate;
    const itemDay = new Date(validDate.getFullYear(), validDate.getMonth(), validDate.getDate());
    const dayTime = itemDay.getTime();

    let id: string;
    let label: string;
    let groupTimestamp: number;

    if (dayTime >= todayTime) {
      id = 'today';
      label = "Aujourd'hui";
      groupTimestamp = todayTime;
    } else if (dayTime === yesterdayTime) {
      id = 'yesterday';
      label = "Hier";
      groupTimestamp = yesterdayTime;
    } else if (dayTime === dayBeforeYesterdayTime) {
      id = 'day_before_yesterday';
      label = "Avant-hier";
      groupTimestamp = dayBeforeYesterdayTime;
    } else {
      id = `date_${dayTime}`;
      const isSameYear = validDate.getFullYear() === today.getFullYear();
      const formatted = validDate.toLocaleDateString('fr-FR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: isSameYear ? undefined : 'numeric'
      });
      label = formatted.charAt(0).toUpperCase() + formatted.slice(1);
      groupTimestamp = dayTime;
    }

    if (!groupsMap.has(id)) {
      groupsMap.set(id, {
        id,
        label,
        dayTimestamp: groupTimestamp,
        items: []
      });
    }

    groupsMap.get(id)!.items.push(item);
  }

  const sortedGroups = Array.from(groupsMap.values()).sort((a, b) => b.dayTimestamp - a.dayTimestamp);

  for (const group of sortedGroups) {
    group.items.sort(sortFeedItems);
  }

  return sortedGroups;
}

interface PublicationsViewProps {
  user: SentinelleUser;
  selectedCity: CityPreset;
  incidents: Incident[];
  alerts: Alert[];
  focusedPublicationId?: string | null;
  autoOpenComments?: boolean;
  onClearFocusedPublicationId?: () => void;
  initialFilter?: FeedFilter;
  onBack: () => void;
  onOpenSOS?: () => void;
  onOpenMap?: (location?: CitizenPublicationLocation, publicationId?: string) => void;
}

export const PublicationsView: React.FC<PublicationsViewProps> = ({
  user,
  selectedCity,
  incidents,
  alerts,
  focusedPublicationId,
  autoOpenComments,
  onClearFocusedPublicationId,
  initialFilter = 'ALL',
  onBack,
  onOpenSOS,
  onOpenMap
}) => {
  const { isGuest, firebaseUser, triggerAuthRequiredModal } = useAuth();
  const { isModuleVisible } = useModuleRegistry();
  const showFeed = isModuleVisible('publications_feed');
  const photoFeedOff = useFeatureBlocked('publications_photo');
  const videoFeedOff = useFeatureBlocked('publications_video');

  const founderModeActive = useFounderModeActive();
  const isSuperFounder = useMemo(() => {
    return founderModeActive && PublicationService.isFounder(user.email);
  }, [user.email, founderModeActive]);
  
  // États locaux
  const [publications, setPublications] = useState<CitizenPublication[]>([]);
  // Le fil n'est montré qu'après la réponse du serveur (sinon une publication supprimée peut clignoter) ; repli après 3 s ou hors ligne.
  const [feedReady, setFeedReady] = useState<boolean>(() => !PublicationRepository.isAwaitingServerConfirmation?.() || (typeof navigator !== 'undefined' && navigator.onLine === false));
  useEffect(() => {
    if (feedReady) return;
    const t = setTimeout(() => setFeedReady(true), 3000);
    return () => clearTimeout(t);
  }, [feedReady]);
  const [isLoadingMoreFeed, setIsLoadingMoreFeed] = useState(false);
  const [filter, setFilter] = useState<FeedFilter>(initialFilter === 'ALL' ? 'ONGOING' : initialFilter); // « En cours » est le filtre par défaut
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'RESOLVED'>('ALL');
  const [savedIds, setSavedIds] = useState<string[]>(() => PublicationService.getSavedPublicationIds(user.id));
  const [calendarSelectedDate, setCalendarSelectedDate] = useState<string | null>(null);

  // 1. Filtrage territorial strict des incidents pour la ville sélectionnée
  const cityIncidents = useMemo(() => {
    const raw = filterIncidentsForCity(incidents, selectedCity);
    return IncidentRepository.isDemoMode() ? raw : raw.filter(inc => !isMockIncident(inc));
  }, [incidents, selectedCity]);

  // 2. Flux unifié (même hook que HomeView.tsx). Dans le fil communautaire, les publications expirées restent visibles (marquées « terminé ») ; l'accueil, lui, ne montre que l'actif.
  const currentUid = firebaseUser?.uid || user.id;
  const { feedItems: allFeedItems } = useUnifiedFeed(
    alerts, 
    cityIncidents, 
    publications, 
    selectedCity, 
    currentUid, 
    { excludeMine: false, includeHidden: isSuperFounder, includeExpired: true }
  );

  // État de la Bottom-Sheet dédiée aux commentaires (Android First)
  const [commentModalPub, setCommentModalPub] = useState<CitizenPublication | null>(null);
  const [newCommentText, setNewCommentText] = useState('');
  const [isPostingComment, setIsPostingComment] = useState(false);

  // Modale de signalement
  const [reportingPubId, setReportingPubId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('Contenu trompeur ou fausse information');
  const [reportSuccessMsg, setReportSuccessMsg] = useState<string | null>(null);

  // Modale d'agrandissement d'image
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [zoomMediaType, setZoomMediaType] = useState<'PHOTO' | 'VIDEO'>('PHOTO');
  const [zoomResume, setZoomResume] = useState<{ startTime?: number; autoPlay?: boolean } | null>(null);

  // Notification Toast éphémère
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [retryingPubId, setRetryingPubId] = useState<string | null>(null);
  const [pendingVoteIds, setPendingVoteIds] = useState<Set<string>>(new Set());
  const pendingVotesRef = useRef<Set<string>>(new Set());

  const commentsEndRef = useRef<HTMLDivElement>(null);

  const [isMapPickerOpen, setIsMapPickerOpen] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState<CitizenPublicationLocation>({
    city: selectedCity.name,
    district: '',
    zone: selectedCity.name,
    addressName: '',
    lat: selectedCity.lat,
    lng: selectedCity.lng,
    latitude: selectedCity.lat,
    longitude: selectedCity.lng,
    isGpsConfirmed: false
  });

  // Souscription aux publications
  useEffect(() => {
    const loadPublications = () => {
      const currentUid = firebaseUser?.uid || user.id;
      const merged = PublicationService.getUnifiedPublications(user, firebaseUser, incidents);

      setPublications(prev => {
        const mergedPubs = merged.map(newPub => {
          // Si un vote est en cours sur cette publication, préserver ses compteurs locaux optimistes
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
      if (!PublicationRepository.isAwaitingServerConfirmation?.()) setFeedReady(true);
      console.log('[PUB_LIFECYCLE] FEED_STATE', { count: merged.length, ids: merged.map(p => p.id) });

      // Audit logs requested by the user
      console.log(`[PUB_AUDIT] MY_PUBS_START uid=${currentUid}`);
      const myCount = merged.filter(p => p.authorId === currentUid || (firebaseUser && p.authorId === firebaseUser.uid)).length;
      console.log(`[PUB_AUDIT] MY_PUBS_SNAPSHOT_COUNT=${myCount}`);

      // Si une modale de commentaires est ouverte, synchroniser ses données fraîches
      if (commentModalPub) {
        const fresh = merged.find(p => p.id === commentModalPub.id);
        if (fresh) {
          setCommentModalPub(fresh);
        }
      }
    };

    loadPublications();

    const unsubscribe = PublicationRepository.subscribe(() => {
      loadPublications();
    });

    const handleQueueUpdate = () => {
      loadPublications();
    };
    window.addEventListener('afrisos_offline_queue_updated', handleQueueUpdate);
    window.addEventListener('afrisos_incidents_updated', handleQueueUpdate);
    window.addEventListener('afrisos_media_job_queue_updated', handleQueueUpdate);

    return () => {
      unsubscribe();
      window.removeEventListener('afrisos_offline_queue_updated', handleQueueUpdate);
      window.removeEventListener('afrisos_incidents_updated', handleQueueUpdate);
      window.removeEventListener('afrisos_media_job_queue_updated', handleQueueUpdate);
    };
  }, [user.id, user.email, commentModalPub?.id, incidents, firebaseUser?.uid]);

  // Mise à jour de la localisation par défaut lors d'un changement de métropole
  useEffect(() => {
    setSelectedLocation({
      city: selectedCity.name,
      district: '',
      zone: selectedCity.name,
      addressName: '',
      lat: selectedCity.lat,
      lng: selectedCity.lng,
      latitude: selectedCity.lat,
      longitude: selectedCity.lng,
      isGpsConfirmed: false
    });
  }, [selectedCity]);

  // Scroll automatique, réinitialisation des filtres et mise en évidence si ouvert depuis un clic carte ou notification
  useEffect(() => {
    if (!focusedPublicationId) return;

    // Réinitialiser les filtres pour s'assurer que la carte ne soit pas masquée
    setFilter('ALL');
    setStatusFilter('ALL');
    setCalendarSelectedDate(null);

    let attempts = 0;
    const maxAttempts = 17; // ~5 secondes (17 * 300ms)

    const attemptScrollAndHighlight = (): boolean => {
      attempts++;
      const targetId = focusedPublicationId;
      const el =
        document.getElementById(`pub-card-${targetId}`) ||
        document.querySelector(`[data-pub-id="${targetId}"]`) ||
        document.querySelector(`[data-incident-id="${targetId}"]`);

      if (el) {
        if (typeof el.scrollIntoView === 'function') {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        el.classList.add('ring-4', 'ring-[#D4AF37]', 'ring-offset-2', 'shadow-2xl', 'transition-all', 'duration-500');
        if (autoOpenComments) {
          const matchPub =
            publications.find(p => p.id === targetId || p.incidentId === targetId || p.emergencyEventId === targetId) ||
            PublicationRepository.getAll().find(p => p.id === targetId || p.incidentId === targetId || p.emergencyEventId === targetId);
          if (matchPub) {
            setCommentModalPub(matchPub);
          }
        }
        setTimeout(() => {
          el.classList.remove('ring-4', 'ring-[#D4AF37]', 'ring-offset-2', 'shadow-2xl');
          if (onClearFocusedPublicationId) {
            onClearFocusedPublicationId();
          }
        }, 3500);
        return true;
      }

      if (attempts >= maxAttempts) {
        showToast("Ce contenu n'existe plus ou n'est plus visible");
        if (onClearFocusedPublicationId) {
          onClearFocusedPublicationId();
        }
        return false;
      }

      return false;
    };

    const immediate = attemptScrollAndHighlight();
    if (immediate) return;

    const interval = setInterval(() => {
      const done = attemptScrollAndHighlight();
      if (done || attempts >= maxAttempts) {
        clearInterval(interval);
      }
    }, 300);

    return () => {
      clearInterval(interval);
    };
  }, [focusedPublicationId, autoOpenComments, onClearFocusedPublicationId]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 2800);
  };

  // Gestion des réessais pour les publications en échec
  const handleRetryPublish = async (pubId: string) => {
    setRetryingPubId(pubId);
    try {
      const res = await PublicationService.retryPublication(pubId);
      if (res.success) {
        setToastMessage('✅ Publication synchronisée avec succès !');
      } else {
        setToastMessage(res.error || "Échec de l'envoi.");
      }
    } catch (e: any) {
      setToastMessage(e?.message || "Erreur lors de la nouvelle tentative.");
    } finally {
      setRetryingPubId(null);
    }
  };

  // Action Like citoyen persistant et synchronisé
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
    if (!pubToLike) return;
    if (pubToLike.isDerivedFromIncident || pubId.startsWith('inc_')) {
      const targetIncId = pubToLike.incidentId || pubToLike.emergencyEventId || pubId;
      const res = await voteIncident(targetIncId, 'confirm', firebaseUser.uid);
      return res;
    }

    const originalPublications = [...publications];

    // Verrouiller la publication contre tout écrasement sans re-rendu supplémentaire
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

  // Action Contester / Dislike citoyen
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
    if (!pubToDislike) return;
    if (pubToDislike.isDerivedFromIncident || pubId.startsWith('inc_')) {
      const targetIncId = pubToDislike.incidentId || pubToDislike.emergencyEventId || pubId;
      const res = await voteIncident(targetIncId, 'contest', firebaseUser.uid);
      return res;
    }

    const originalPublications = [...publications];

    // Verrouiller la publication contre tout écrasement sans re-rendu supplémentaire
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

  // Soumission d'un commentaire dans la modale
  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest || !firebaseUser) {
      triggerAuthRequiredModal("Pour commenter et participer aux échanges citoyens, connectez-vous avec votre compte Google.");
      return;
    }
    if (!assertEmailVerifiedForAction({ user: user || firebaseUser })) {
      return;
    }
    if (!commentModalPub) return;

    const trimmed = newCommentText.trim();
    if (!trimmed) return;

    setIsPostingComment(true);
    const res = await PublicationService.addComment(
      commentModalPub.id,
      {
        id: firebaseUser?.uid || auth?.currentUser?.uid || user.id,
        name: getPublicAuthorName(user),
        publicPseudo: user.publicPseudo,
        avatar: getSafePublicAvatar(user, user.publicAvatar),
        level: user.level
      },
      trimmed
    );

    setIsPostingComment(false);

    if (res.success && res.comment) {
      setNewCommentText('');
      setCommentModalPub(prev => {
        if (!prev) return null;
        return {
          ...prev,
          comments: [...(prev.comments || []), res.comment!]
        };
      });
      // Scroll to bottom of comments
      setTimeout(() => {
        commentsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
      showToast('Commentaire publié.');
    } else {
      showToast(res.error || 'Erreur lors de l\'envoi du commentaire.');
    }
  };

  // Partager la publication
  const handleShare = async (pub: CitizenPublication) => {
    const shareText = `[AfriSOS - Témoignage Citoyen de ${pub.authorName}] : ${pub.caption || 'Observation terrain'}`;
    const shareUrl = window.location.href;

    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Publication Citoyenne AfriSOS',
          text: shareText,
          url: shareUrl
        });
        showToast('Publication partagée.');
      } catch {
        // Ignorer l'annulation
      }
    } else {
      try {
        await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
        showToast('Lien de la publication copié dans le presse-papier.');
      } catch {
        showToast('Partage indisponible sur cet appareil.');
      }
    }
  };

  // Enregistrer dans les favoris locaux
  const handleToggleSave = (pubId: string) => {
    if (isGuest || !user || user.id === 'guest_user_id') {
      triggerAuthRequiredModal("Pour enregistrer cette publication dans vos favoris, vous devez vous connecter.");
      return;
    }
    if (!assertEmailVerifiedForAction({ user: user || firebaseUser })) {
      return;
    }
    const isNowSaved = PublicationService.toggleSavePublication(pubId, user.id);
    const updated = PublicationService.getSavedPublicationIds(user.id);
    setSavedIds(updated);

    if (isNowSaved) {
      showToast('Publication enregistrée dans vos favoris.');
    } else {
      showToast('Publication retirée de vos favoris.');
    }
  };

  // Signaler un abus
  const handleOpenReportModal = (pubId: string) => {
    if (isGuest || !user || user.id === 'guest_user_id') {
      triggerAuthRequiredModal("Pour signaler du contenu ou un abus, vous devez vous connecter.");
      return;
    }
    if (!assertEmailVerifiedForAction({ user: user || firebaseUser })) {
      return;
    }
    setReportingPubId(pubId);
    setReportReason('Contenu trompeur ou fausse information');
    setReportSuccessMsg(null);
  };

  const handleConfirmReport = async () => {
    if (!reportingPubId) return;

    const res = await PublicationService.reportPublication(reportingPubId, user.id, reportReason);
    if (res.success) {
      setReportSuccessMsg('Votre signalement a été enregistré. Merci pour votre vigilance citoyenne.');
      setTimeout(() => {
        setReportingPubId(null);
        setReportSuccessMsg(null);
      }, 1500);
    } else {
      showToast(res.error || 'Erreur lors du signalement.');
      setReportingPubId(null);
    }
  };

  // Suppression autorisée STRICTEMENT pour l'auteur ou le Fondateur
  const handleDelete = async (pubId: string) => {
    if (!assertEmailVerifiedForAction({ user: user || firebaseUser })) {
      return;
    }
    const res = await PublicationService.deletePublication(pubId, user.id, user.email);
    if (res.success) {
      showToast('Publication supprimée');
      if (commentModalPub?.id === pubId) {
        setCommentModalPub(null);
      }
    } else {
      showToast(res.error || 'Suppression refusée');
    }
  };

  // Modération Fondateur
  const handleFounderStatusChange = (pubId: string, status: CitizenPublicationStatus) => {
    PublicationService.setPublicationStatus(pubId, status, user.email);
    showToast(`Statut mis à jour : ${status}`);
  };

  // Filtering feed items according to active filter tab
  // « En cours » = tout ce qui est encore actif (ni expiré, ni terminé/résolu)
  const isOngoingItem = (i: VigilanceFeedItem): boolean => {
    if (i.itemType === 'INCIDENT' && i.incidentData) {
      return !isIncidentExpired(i.incidentData) && i.incidentData.intelligenceStatus !== 'EXPIRED' && i.status !== 'RESOLVED';
    }
    if (i.itemType === 'PUBLICATION' && i.publicationData) {
      return !isPublicationExpired(i.publicationData, incidents) && i.publicationData.currentStatus !== 'termine';
    }
    return i.status !== 'RESOLVED';
  };

  const filteredFeedItems = useMemo(() => {
    let items: VigilanceFeedItem[] = [];
    switch (filter) {
      case 'ONGOING':
        items = allFeedItems.filter(isOngoingItem);
        break;
      case 'PHOTOS':
        items = allFeedItems.filter(i => i.itemType === 'PUBLICATION' && i.publicationData?.mediaType === 'PHOTO');
        break;
      case 'VIDEOS':
        items = allFeedItems.filter(i => i.itemType === 'PUBLICATION' && i.publicationData?.mediaType === 'VIDEO');
        break;
      case 'SAVED':
        items = allFeedItems.filter(i => i.itemType === 'PUBLICATION' && i.publicationData && savedIds.includes(i.publicationData.id));
        break;
      case 'EMERGENCIES':
        items = allFeedItems.filter(i => i.itemType === 'ALERT' || i.itemType === 'INCIDENT' || i.isCritical);
        break;
      case 'EXPIRED':
        items = allFeedItems.filter(i => {
          if (i.itemType === 'INCIDENT' && i.incidentData) {
            return isIncidentExpired(i.incidentData) || i.incidentData.intelligenceStatus === 'EXPIRED';
          }
          if (i.itemType === 'PUBLICATION' && i.publicationData) {
            return isPublicationExpired(i.publicationData, incidents);
          }
          return i.status === 'RESOLVED';
        });
        break;
      case 'HIDDEN':
        items = allFeedItems.filter(i => i.itemType === 'PUBLICATION' && i.publicationData?.status === 'HIDDEN');
        break;
      case 'ALL':
      default:
        items = allFeedItems;
        break;
    }

    // Appliquer le filtre de statut (ACTIVE, RESOLVED)
    if (statusFilter === 'ACTIVE') {
      items = items.filter(i => {
        if (i.itemType === 'INCIDENT' && i.incidentData) {
          return !isIncidentExpired(i.incidentData) && i.status !== 'RESOLVED';
        }
        if (i.itemType === 'PUBLICATION' && i.publicationData) {
          return !isPublicationExpired(i.publicationData, incidents) && i.publicationData.currentStatus !== 'termine';
        }
        return i.status !== 'RESOLVED';
      });
    } else if (statusFilter === 'RESOLVED') {
      items = items.filter(i => {
        if (i.itemType === 'INCIDENT' && i.incidentData) {
          return isIncidentExpired(i.incidentData) || i.status === 'RESOLVED';
        }
        if (i.itemType === 'PUBLICATION' && i.publicationData) {
          return isPublicationExpired(i.publicationData, incidents) || i.publicationData.currentStatus === 'termine';
        }
        return i.status === 'RESOLVED';
      });
    }

    return items;
  }, [allFeedItems, filter, statusFilter, savedIds, firebaseUser?.uid, user.id, incidents, calendarSelectedDate]);

  // Date de référence pour le regroupement par périodes calendaires (Aujourd'hui, Hier, Avant-hier, ...)
  const [referenceDate, setReferenceDate] = useState<Date>(() => new Date());

  // Recalcul au changement de jour ou retour au premier plan de l'application
  useEffect(() => {
    const handleUpdateRef = () => {
      setReferenceDate(new Date());
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        handleUpdateRef();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleUpdateRef);

    // Vérification périodique toutes les 15 minutes au cas où l'application reste ouverte
    const timer = setInterval(handleUpdateRef, 15 * 60 * 1000);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleUpdateRef);
      clearInterval(timer);
    };
  }, []);

  // Regroupement visuel du fil unifié sous des en-têtes de section ("Aujourd'hui", "Hier", "Avant-hier", etc.)
  const groupedFeedItems = useMemo(() => {
    return groupFeedItemsByDate(filteredFeedItems, referenceDate);
  }, [filteredFeedItems, referenceDate]);

  // Compteurs réels exacts
  const counts = useMemo(() => {
    return {
      ongoing: allFeedItems.filter(isOngoingItem).length,
      all: allFeedItems.length,
      photos: allFeedItems.filter(i => i.itemType === 'PUBLICATION' && i.publicationData?.mediaType === 'PHOTO').length,
      videos: allFeedItems.filter(i => i.itemType === 'PUBLICATION' && i.publicationData?.mediaType === 'VIDEO').length,
      saved: allFeedItems.filter(i => i.itemType === 'PUBLICATION' && i.publicationData && savedIds.includes(i.publicationData.id)).length,
      emergencies: allFeedItems.filter(i => i.itemType === 'ALERT' || i.itemType === 'INCIDENT' || i.isCritical).length,
      mine: allFeedItems.filter(i => {
        const authorId = i.publicationData?.authorId || i.incidentData?.authorId;
        return authorId === firebaseUser?.uid || authorId === user.id;
      }).length,
      expired: allFeedItems.filter(i => {
        if (i.itemType === 'INCIDENT' && i.incidentData) return isIncidentExpired(i.incidentData) || i.incidentData.intelligenceStatus === 'EXPIRED';
        if (i.itemType === 'PUBLICATION' && i.publicationData) return isPublicationExpired(i.publicationData, incidents);
        return i.status === 'RESOLVED';
      }).length,
      hidden: allFeedItems.filter(i => i.itemType === 'PUBLICATION' && i.publicationData?.status === 'HIDDEN').length
    };
  }, [allFeedItems, savedIds, firebaseUser?.uid, user.id, incidents]);

  // Répartition des dates des publications de l'utilisateur pour le calendrier
  const myPublicationsDates = useMemo<Record<string, number>>(() => {
    const countsMap: Record<string, number> = {};
    allFeedItems.forEach(i => {
      const authorId = i.publicationData?.authorId || i.incidentData?.authorId;
      if (authorId === firebaseUser?.uid || authorId === user.id) {
        const d = new Date(i.timestamp);
        if (!isNaN(d.getTime())) {
          const key = formatDateToKey(d);
          countsMap[key] = (countsMap[key] || 0) + 1;
        }
      }
    });
    return countsMap;
  }, [allFeedItems, firebaseUser?.uid, user.id]);

  return (
    <div className="w-full max-w-full min-w-0 overflow-x-clip overscroll-x-none touch-pan-y pb-28 space-y-4 animate-in fade-in duration-150" id="publications-view-root" style={{ marginLeft: 'calc(-1 * var(--page-pad, 0px))', marginRight: 'calc(-1 * var(--page-pad, 0px))', paddingLeft: 'var(--page-pad, 0px)', paddingRight: 'var(--page-pad, 0px)', width: 'auto', maxWidth: 'none' }}>
      
      {/* Toast de confirmation temporaire */}
      {toastMessage && (
        <div 
          id="publications-toast"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-2xl bg-[#D4AF37] text-black font-black text-xs shadow-2xl border border-black/20 flex items-center gap-2 animate-in fade-in slide-in-from-top-2"
        >
          <span>ℹ️</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* -------------------------------------------------- */}
      {/* 1. HEADER PARTAGÉ                                  */}
      {/* -------------------------------------------------- */}
      <PageHeader
        title="Flux Communautaire"
        subtitle={`Fil d'actualité en direct • ${selectedCity.name}`}
        icon={Newspaper}
        onBack={onBack}
        rightAction={
          onOpenSOS ? (
            <button
              type="button"
              onClick={onOpenSOS}
              className="relative before:absolute before:-inset-[7px] before:content-[''] h-[30px] px-[10px] py-[4px] rounded-[10px] bg-red-600 hover:bg-red-700 text-white font-black text-[11px] leading-[14px] uppercase tracking-wider flex items-center gap-[4px] shadow-md active:scale-95 transition-all shrink-0 whitespace-nowrap cursor-pointer"
              title="Déclencher une alerte vitale"
            >
              <ShieldAlert className="w-[14px] h-[14px] shrink-0" />
              <span>SOS</span>
            </button>
          ) : undefined
        }
      />

      {/* 2. FILTRES DE CONTENU (Android First - Horizontaux) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar text-xs" id="publications-filters">
        <button
          type="button"
          data-testid="filter-ongoing"
          onClick={() => setFilter('ONGOING')}
          className={`px-3 py-2 rounded-2xl font-bold whitespace-nowrap transition-all flex items-center gap-1.5 min-h-[40px] ${
            filter === 'ONGOING'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'bg-gray-100 dark:bg-white/5 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-800'
          }`}
        >
          <span>🟢 En cours</span>
          {counts.ongoing > 0 && (
            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-black/20 text-white">
              {counts.ongoing}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setFilter('ALL')}
          className={`px-3 py-2 rounded-2xl font-bold whitespace-nowrap transition-all flex items-center gap-1.5 min-h-[40px] ${
            filter === 'ALL'
              ? 'bg-[#D4AF37] text-black shadow-sm'
              : 'bg-gray-100 dark:bg-white/5 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-800'
          }`}
        >
          <span>Tous</span>
          {counts.all > 0 && (
            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-black/10 dark:bg-white/10">
              {counts.all}
            </span>
          )}
        </button>

        {!photoFeedOff && (
        <button
          type="button"
          onClick={() => setFilter('PHOTOS')}
          className={`px-3 py-2 rounded-2xl font-bold whitespace-nowrap transition-all flex items-center gap-1.5 min-h-[40px] ${
            filter === 'PHOTOS'
              ? 'bg-[#D4AF37] text-black shadow-sm'
              : 'bg-gray-100 dark:bg-white/5 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-800'
          }`}
        >
          <span>📷 Photos</span>
          {counts.photos > 0 && (counts.videos > 0 || counts.photos < counts.all) && (
            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-black/10 dark:bg-white/10">
              {counts.photos}
            </span>
          )}
        </button>
        )}

        {!videoFeedOff && (
        <button
          type="button"
          onClick={() => setFilter('VIDEOS')}
          className={`px-3 py-2 rounded-2xl font-bold whitespace-nowrap transition-all flex items-center gap-1.5 min-h-[40px] ${
            filter === 'VIDEOS'
              ? 'bg-[#D4AF37] text-black shadow-sm'
              : 'bg-gray-100 dark:bg-white/5 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-800'
          }`}
        >
          <span>🎥 Vidéos</span>
          {counts.videos > 0 && (
            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-black/10 dark:bg-white/10">
              {counts.videos}
            </span>
          )}
        </button>
        )}

        <button
          type="button"
          onClick={() => setFilter('EMERGENCIES')}
          className={`px-3 py-2 rounded-2xl font-bold whitespace-nowrap transition-all flex items-center gap-1.5 min-h-[40px] ${
            filter === 'EMERGENCIES'
              ? 'bg-red-600 text-white shadow-sm'
              : 'bg-gray-100 dark:bg-white/5 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-800'
          }`}
        >
          <span>🚨 Urgences</span>
          {counts.emergencies > 0 && (
            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-black/20 text-white">
              {counts.emergencies}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setFilter('SAVED')}
          className={`px-3 py-2 rounded-2xl font-bold whitespace-nowrap transition-all flex items-center gap-1.5 min-h-[40px] ${
            filter === 'SAVED'
              ? 'bg-[#D4AF37] text-black shadow-sm'
              : 'bg-gray-100 dark:bg-white/5 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-800'
          }`}
        >
          <Bookmark className="w-3.5 h-3.5" />
          <span>Favoris</span>
          {counts.saved > 0 && (
            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-black/10 dark:bg-white/10">
              {counts.saved}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setFilter('EXPIRED')}
          className={`px-3 py-2 rounded-2xl font-bold whitespace-nowrap transition-all flex items-center gap-1.5 min-h-[40px] ${
            filter === 'EXPIRED'
              ? 'bg-amber-600 text-white shadow-sm'
              : 'bg-gray-100 dark:bg-white/5 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-800'
          }`}
        >
          <span>⏳ Expiré</span>
          {counts.expired > 0 && (
            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-black/20 text-white">
              {counts.expired}
            </span>
          )}
        </button>

        {isSuperFounder && (
          <button
            type="button"
            onClick={() => setFilter('HIDDEN')}
            className={`px-3 py-2 rounded-2xl font-bold whitespace-nowrap transition-all flex items-center gap-1.5 min-h-[40px] ${
              filter === 'HIDDEN'
                ? 'bg-yellow-600 text-white shadow-sm'
                : 'bg-yellow-500/10 text-yellow-600 dark:text-yellow-400 border border-yellow-500/20'
            }`}
          >
            <EyeOff className="w-3.5 h-3.5 shrink-0" />
            <span>Masquées</span>
            {counts.hidden > 0 && (
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-yellow-500/20 text-yellow-800 dark:text-yellow-200">
                {counts.hidden}
              </span>
            )}
          </button>
        )}
      </div>

      {/* Sous-filtre de statut : En cours / Terminées */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 pt-1 no-scrollbar text-[10px] font-mono select-none" id="publications-status-filters">
        <span className="text-gray-500 uppercase tracking-wider pl-1 font-bold">Statut :</span>
        <button
          type="button"
          onClick={() => setStatusFilter('ALL')}
          className={`px-2.5 py-1 rounded-full font-bold border transition-all ${
            statusFilter === 'ALL'
              ? 'bg-gray-800 text-[#D4AF37] border-[#D4AF37] dark:bg-white/10 dark:text-[var(--afrisos-gold)] dark:border-[var(--afrisos-gold)]'
              : 'bg-transparent text-gray-500 border-gray-200 dark:border-gray-800 hover:text-white'
          }`}
        >
          Toutes
        </button>
        <button
          type="button"
          onClick={() => setStatusFilter('ACTIVE')}
          className={`px-2.5 py-1 rounded-full font-bold border transition-all ${
            statusFilter === 'ACTIVE'
              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
              : 'bg-transparent text-gray-500 border-gray-200 dark:border-gray-800 hover:text-white'
          }`}
        >
          En cours
        </button>
        <button
          type="button"
          onClick={() => setStatusFilter('RESOLVED')}
          className={`px-2.5 py-1 rounded-full font-bold border transition-all ${
            statusFilter === 'RESOLVED'
              ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30'
              : 'bg-transparent text-gray-500 border-gray-200 dark:border-gray-800 hover:text-white'
          }`}
        >
          Terminées
        </button>
      </div>

      {/* -------------------------------------------------- */}
      {/* 5. FLUX PRINCIPAL DES PUBLICATIONS                 */}
      {/* -------------------------------------------------- */}
      {!showFeed && !isSuperFounder ? null : (
        <div className="space-y-4" id="publications-list">

        {!feedReady ? (
          <div className="p-8 text-center rounded-3xl bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-gray-800/80" data-testid="publications-loading">
            <span className="text-sm font-bold text-gray-600 dark:text-gray-400 animate-pulse">Chargement du fil…</span>
          </div>
        ) : filteredFeedItems.length === 0 ? (
          <div className="p-8 text-center rounded-3xl bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-gray-800/80 space-y-3">
            <span className="text-3xl block">📡</span>
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">
              {filter === 'SAVED'
                ? 'Aucune publication enregistrée dans vos favoris.'
                : filter === 'EXPIRED'
                ? 'Aucun élément expiré enregistré.'
                : 'Aucune publication citoyenne pour le moment.'}
            </h3>
            <p className="text-xs text-gray-600 dark:text-gray-400 max-w-sm mx-auto leading-relaxed">
              {filter === 'EXPIRED'
                ? 'Les alertes et incidents résolus ou ayant dépassé leur durée de vie apparaissent ici.'
                : 'Partagez la première photo ou vidéo pour tenir votre quartier informé des conditions réelles.'}
            </p>
            {filter === 'EXPIRED' && (
              <p data-testid="expired-diagnostic" className="text-[10px] font-mono text-gray-500 dark:text-gray-500">
                Diagnostic : {publications.length} publication(s) chargée(s), {publications.filter(p => p.isIndefinite).length} sans durée, {allFeedItems.length} élément(s) dans le fil, {counts.expired} expiré(s).
              </p>
            )}
          </div>
        ) : (
          groupedFeedItems.map((group) => (
            <section 
              key={group.id} 
              className="space-y-3" 
              aria-label={`Publications de ${group.label}`}
            >
              {/* En-tête de période visuellement discret mais net */}
              <div className="pt-3 pb-1 flex items-center gap-3 select-none">
                <div className="h-px flex-1 bg-gray-200 dark:bg-white/10" />
                <span className="text-[10px] font-black uppercase tracking-wider text-gray-500 dark:text-gray-400 px-3 py-1 rounded-full bg-gray-100 dark:bg-white/5 border border-gray-200/90 dark:border-white/10 shadow-xs">
                  {group.label}
                </span>
                <div className="h-px flex-1 bg-gray-200 dark:bg-white/10" />
              </div>

              {/* Éléments de cette période */}
              <div className="space-y-3">
                {group.items.map((item) => {
                  if (item.itemType === 'PUBLICATION' && item.publicationData) {
                    const pub = item.publicationData;
                    const isSaved = savedIds.includes(pub.id);

                    return (
                      <div key={pub.id} id={`pub-card-${pub.id}`} data-pub-id={pub.id}>
                        <FeedCard
                          publication={pub}
                          currentUser={user}
                          firebaseUser={firebaseUser}
                          isGuest={isGuest}
                          isSaved={isSaved}
                          isSuperFounder={isSuperFounder}
                          isRetrying={retryingPubId === pub.id}
                          isVotePending={pendingVoteIds.has(pub.id)}
                          onToggleLike={handleToggleLike}
                          onToggleDislike={handleToggleDislike}
                          triggerAuthRequiredModal={triggerAuthRequiredModal}
                          onOpenComments={(p) => setCommentModalPub(p)}
                          onShare={handleShare}
                          onToggleSave={handleToggleSave}
                          onOpenMap={onOpenMap}
                          onOpenReport={handleOpenReportModal}
                          onDelete={handleDelete}
                          onFounderStatusChange={handleFounderStatusChange}
                          onZoomMedia={(url, type, opts) => {
                            setZoomImageUrl(url);
                            setZoomMediaType(type);
                            setZoomResume(opts || null);
                          }}
                          onRetryPublish={handleRetryPublish}
                        />
                      </div>
                    );
                  }

                  if (item.itemType === 'INCIDENT' && item.incidentData) {
                    const inc = item.incidentData;
                    const isExpired = isIncidentExpired(inc) || inc.intelligenceStatus === 'EXPIRED';
                    const isResolved = inc.confidenceStatus === 'resolu' || item.status === 'RESOLVED';

                    return (
                      <div
                        key={inc.id}
                        id={`pub-card-${inc.id}`}
                        className="p-4 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-gray-800/85 shadow-sm space-y-3 hover:border-[#D4AF37]/40 transition-all"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-full text-[9px] font-mono font-black uppercase tracking-wider bg-gray-100 dark:bg-white/10 text-gray-800 dark:text-gray-200 border border-gray-200 dark:border-white/5">
                              {item.badgeLabel}
                            </span>
                            {isExpired && (
                              <span className="px-2.5 py-0.5 rounded-full text-[9px] font-mono font-bold bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30">
                                ⏳ EXPIRÉ
                              </span>
                            )}
                            {isResolved && !isExpired && (
                              <span className="px-2.5 py-0.5 rounded-full text-[9px] font-mono font-bold bg-emerald-500/20 text-emerald-700 dark:text-emerald-400">
                                TERMINÉ
                              </span>
                            )}
                          </div>

                          <span className="text-[10px] font-mono text-gray-500 dark:text-gray-400 font-bold flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            <span>{item.timeAgo}</span>
                          </span>
                        </div>

                        <div className="space-y-1">
                          <h3 className="text-xs font-black text-gray-900 dark:text-white leading-snug">
                            {inc.title}
                          </h3>
                          {inc.description && (
                            <p className="text-xs text-gray-700 dark:text-gray-300 font-medium leading-relaxed">
                              {inc.description}
                            </p>
                          )}
                        </div>

                        {inc.mediaUrl && (
                          <div className="rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-black" style={{ backgroundColor: '#09090b' }}>
                            {inc.mediaUrl.includes('/videos/') || inc.mediaUrl.endsWith('.mp4') ? (
                              <video 
                                src={inc.mediaUrl.includes('#') ? inc.mediaUrl : `${inc.mediaUrl}#t=0.1`} 
                                poster={inc.posterUrl}
                                preload="metadata"
                                playsInline
                                controls 
                                controlsList="nodownload noremoteplayback"
                                disablePictureInPicture
                                onContextMenu={(e) => e.preventDefault()}
                                className="w-full max-w-full h-auto max-h-[75vh]" 
                              />
                            ) : (
                              <img 
                                src={inc.mediaUrl} 
                                alt={inc.title} 
                                draggable={false}
                                onContextMenu={(e) => e.preventDefault()}
                                style={{ WebkitTouchCallout: 'none', userSelect: 'none' }}
                                className="w-full max-w-full h-auto max-h-[75vh] object-contain select-none" 
                              />
                            )}
                          </div>
                        )}

                        <div className="flex items-center gap-1 text-[11px] text-gray-600 dark:text-gray-400 font-bold">
                          <MapPin className="w-3.5 h-3.5 text-amber-700 dark:text-[#D4AF37] shrink-0" />
                          <span className="truncate">{item.locationName}</span>
                        </div>
                      </div>
                    );
                  }

                  return null;
                })}
              </div>
            </section>
          ))
        )}

        {/* « Voir plus » : charge 50 publications et signalements plus anciens (même réglage que l'accueil) */}
        {(PublicationRepository.canLoadMoreFeed?.() || IncidentRepository.canLoadMoreFeed?.()) && (
          <button
            type="button"
            data-testid="publications-load-more"
            disabled={isLoadingMoreFeed}
            onClick={() => {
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
      )}

      {/* 6. BOTTOM-SHEET COMMENTAIRES TEMPS RÉEL (Android & Web) */}
      <CommentsBottomSheet
        isOpen={Boolean(commentModalPub)}
        publication={commentModalPub}
        onClose={() => setCommentModalPub(null)}
        onLikeToggle={handleToggleLike}
      />
      {reportingPubId && (
        <div data-desktop-overlay="true" className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
          <div className="w-full max-w-sm bg-white dark:bg-[#0A0A0A] border border-gray-300 dark:border-gray-800 rounded-3xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-gray-200 dark:border-gray-800">
              <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
                <ShieldAlert className="w-5 h-5" />
                <h3 className="text-xs font-black uppercase tracking-wider text-gray-900 dark:text-white">
                  Signaler un abus
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReportingPubId(null)}
                className="p-1 text-gray-500 hover:text-gray-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {reportSuccessMsg ? (
              <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-700 dark:text-emerald-400 text-xs font-bold text-center">
                {reportSuccessMsg}
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-[#57524D] dark:text-gray-300">
                  Pourquoi signalez-vous cette publication ?
                </p>

                <div className="space-y-1.5">
                  {[
                    'Contenu trompeur ou fausse information',
                    'Diffamation ou incitation à la haine',
                    'Fausse alerte ou panique injustifiée',
                    'Spam commercial ou hors-sujet'
                  ].map((reason, idx) => (
                    <label 
                      key={idx} 
                      className="flex items-center gap-2 p-2.5 rounded-xl border border-gray-200 dark:border-gray-800 hover:border-[#D4AF37]/50 cursor-pointer text-xs text-[#171513] dark:text-gray-200"
                    >
                      <input
                        type="radio"
                        name="reportReason"
                        checked={reportReason === reason}
                        onChange={() => setReportReason(reason)}
                        className="accent-[#D4AF37]"
                      />
                      <span>{reason}</span>
                    </label>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setReportingPubId(null)}
                    className="py-2.5 px-3 rounded-xl bg-gray-100 dark:bg-white/5 border border-gray-300 dark:border-white/10 text-xs font-bold text-[#171513] dark:text-gray-200 cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmReport}
                    className="py-2.5 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black uppercase tracking-wider shadow-sm active:scale-95"
                  >
                    Confirmer
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* -------------------------------------------------- */}
      {/* 9. MODALE DE ZOOM SUR IMAGE OU VIDÉO PLEIN ÉCRAN    */}
      {/* -------------------------------------------------- */}
      {zoomImageUrl && <MediaZoomViewer url={zoomImageUrl} type={zoomMediaType} startTime={zoomResume?.startTime} autoPlay={zoomResume?.autoPlay} onClose={() => { setZoomImageUrl(null); setZoomResume(null); }} />}

    </div>
  );
};

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useUnifiedFeed } from '../../hooks/useUnifiedFeed';
import { 
  Camera, 
  Video, 
  Send, 
  MapPin, 
  Share2, 
  Bookmark,
  ShieldAlert, 
  Trash2, 
  X, 
  Check, 
  Clock, 
  MessageSquare, 
  Maximize2, 
  AlertCircle, 
  Eye, 
  EyeOff, 
  Navigation, 
  ThumbsUp,
  User,
  Sparkles,
  AlertTriangle,
  RefreshCw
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
import { formatTimeAgo } from '../../utils/storage';
import { LocationMapPickerModal } from '../Publications/LocationMapPickerModal';
import { CommentsBottomSheet } from '../publications/CommentsBottomSheet';
import { CommentButton } from '../publications/CommentButton';
import { FeedCard } from '../shared/FeedCard';
import { MediaUploadService } from '../../services/MediaUploadService';
import { OfflineReportQueue } from '../../services/OfflineReportQueue';
import { useAuth } from '../../context/AuthContext';
import { useSubFeature } from '../../context/ModuleRegistryContext';
import { waitForAuthenticatedUser } from '../../services/AuthService';
import { auth } from '../../config/firebase';
import { VigilanceFeedItem } from '../../hooks/useUnifiedFeed';
import { DatePickerCalendar, formatDateToKey, formatKeyToHuman } from '../shared/DatePickerCalendar';

export type FeedFilter = 'ALL' | 'PHOTOS' | 'VIDEOS' | 'SAVED' | 'EMERGENCIES' | 'MINE' | 'EXPIRED';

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
    group.items.sort((a, b) => {
      const isTermA = a.status === 'RESOLVED';
      const isTermB = b.status === 'RESOLVED';
      if (isTermA && !isTermB) return 1;
      if (!isTermA && isTermB) return -1;

      const timeA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
      const timeB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
      return timeB - timeA;
    });
  }

  return sortedGroups;
}

interface PublicationsViewProps {
  user: SentinelleUser;
  selectedCity: CityPreset;
  incidents: Incident[];
  alerts: Alert[];
  focusedPublicationId?: string | null;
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
  initialFilter = 'ALL',
  onBack,
  onOpenSOS,
  onOpenMap
}) => {
  const { isGuest, firebaseUser, triggerAuthRequiredModal } = useAuth();
  const feedSub = useSubFeature('publications_feed');
  const photoSub = useSubFeature('publications_photo');
  const videoSub = useSubFeature('publications_video');
  
  // États locaux
  const [publications, setPublications] = useState<CitizenPublication[]>([]);
  const [filter, setFilter] = useState<FeedFilter>(initialFilter);
  const [savedIds, setSavedIds] = useState<string[]>(() => PublicationService.getSavedPublicationIds(user.id));
  const [calendarSelectedDate, setCalendarSelectedDate] = useState<string | null>(null);

  // 1. Filtrage territorial strict des incidents pour la ville sélectionnée
  const cityIncidents = useMemo(() => {
    const raw = filterIncidentsForCity(incidents, selectedCity);
    return IncidentRepository.isDemoMode() ? raw : raw.filter(inc => !isMockIncident(inc));
  }, [incidents, selectedCity]);

  // 2. Flux unifié (exactement le même hook que HomeView.tsx)
  const { feedItems: allFeedItems } = useUnifiedFeed(alerts, cityIncidents, publications, selectedCity);

  // Gestion du compositeur compact Android-first (PHOTO ou VIDÉO uniquement)
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [composerMediaType, setComposerMediaType] = useState<'PHOTO' | 'VIDEO'>('PHOTO');
  const [caption, setCaption] = useState('');
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);

  // Localisation de la publication
  const [isLocating, setIsLocating] = useState(false);
  const [gpsErrorMsg, setGpsErrorMsg] = useState<string | null>(null);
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

  const [selectedEmergencyId, setSelectedEmergencyId] = useState<string>('');
  const [selectedMediaFile, setSelectedMediaFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState(false);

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
  const [composerMediaAspectRatio, setComposerMediaAspectRatio] = useState<number | null>(null);

  // Notification Toast éphémère
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Références d'input fichier pour photo et vidéo (Galerie et Caméra)
  const photoGalleryInputRef = useRef<HTMLInputElement>(null);
  const photoCameraInputRef = useRef<HTMLInputElement>(null);
  const videoGalleryInputRef = useRef<HTMLInputElement>(null);
  const videoCameraInputRef = useRef<HTMLInputElement>(null);
  const commentsEndRef = useRef<HTMLDivElement>(null);

  const isSuperFounder = useMemo(() => {
    return PublicationService.isFounder(user.email);
  }, [user.email]);

  // Souscription aux publications
  useEffect(() => {
    const loadPublications = () => {
      const allowed = PublicationService.getPublicationsForUser(user.id, user.email);

      // Récupération des publications locales en attente d'envoi hors-ligne pour l'utilisateur actuel
      const currentUid = firebaseUser?.uid || user.id;
      const offlineQueued = OfflineReportQueue.getQueuedReports();
      const pendingOfflinePubs: CitizenPublication[] = offlineQueued
        .filter(q => q.itemType === 'PUBLICATION' && (q.authorId === user.id || (firebaseUser?.uid && q.authorId === firebaseUser.uid)))
        .map(q => ({
          id: q.reportKey,
          authorId: q.authorId || user.id,
          authorName: q.authorName || user.name,
          authorAvatar: q.authorAvatar || user.avatar,
          authorLevel: q.authorLevel || user.level,
          caption: q.description,
          mediaType: q.mediaType || 'PHOTO',
          mediaUrl: q.mediaUrl || '',
          createdAt: q.queuedAt,
          location: {
            city: q.location.city,
            district: q.location.district || q.location.city,
            zone: q.location.city,
            addressName: q.location.addressName,
            lat: q.location.lat,
            lng: q.location.lng,
            latitude: q.location.lat,
            longitude: q.location.lng,
            isGpsConfirmed: true
          },
          status: 'PUBLISHED',
          deliveryStatus: 'sending',
          visibility: 'PUBLIC',
          reportCount: 0,
          reportedBy: [],
          likesCount: 0,
          likedBy: [],
          commentsCount: 0,
          comments: [],
          emergencyEventId: q.emergencyEventId,
          emergencyTitle: q.emergencyTitle
        }));

      // Intégrer également les signalements terrain avec photo/vidéo (ex: route bloquée) pour un fil 100% complet
      const incidentPubs: CitizenPublication[] = (incidents || [])
        .filter(inc => inc.mediaUrl && !allowed.some(p => p.id === inc.id))
        .map(inc => ({
          id: inc.id,
          authorId: inc.authorId || user.id,
          authorName: inc.authorName || 'Citoyen AfriSOS',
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
        }));

      const merged = [...pendingOfflinePubs, ...allowed, ...incidentPubs].sort((a, b) => {
        const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return timeB - timeA;
      });

      setPublications(merged);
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

    return () => {
      unsubscribe();
      window.removeEventListener('afrisos_offline_queue_updated', handleQueueUpdate);
    };
  }, [user.id, user.email, commentModalPub?.id]);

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

  // Scroll automatique et mise en évidence si ouvert depuis un clic carte
  useEffect(() => {
    if (focusedPublicationId) {
      const timer = setTimeout(() => {
        const el = document.getElementById(`pub-card-${focusedPublicationId}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.classList.add('ring-2', 'ring-[#D4AF37]', 'shadow-2xl');
          setTimeout(() => {
            el.classList.remove('ring-2', 'ring-[#D4AF37]');
          }, 3500);
        }
      }, 250);
      return () => clearTimeout(timer);
    }
  }, [focusedPublicationId, publications]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 2800);
  };

  // Déclencheur du compositeur (Strictement PHOTO ou VIDÉO)
  const handleOpenComposer = (type: 'PHOTO' | 'VIDEO', source: 'DIRECT' | 'CAMERA' | 'GALLERY' = 'DIRECT') => {
    if (isGuest || !firebaseUser) {
      triggerAuthRequiredModal("Pour publier une photo ou vidéo sur le fil citoyen, vous devez vous connecter avec votre compte Google.");
      return;
    }

    setComposerMediaType(type);
    setIsComposerOpen(true);
    setSubmitError(null);
    setSubmitSuccess(false);

    if (type === 'PHOTO') {
      if (source === 'CAMERA') {
        photoCameraInputRef.current?.click();
      } else {
        photoGalleryInputRef.current?.click();
      }
    } else if (type === 'VIDEO') {
      if (source === 'CAMERA') {
        videoCameraInputRef.current?.click();
      } else {
        videoGalleryInputRef.current?.click();
      }
    }
  };

  // Nettoyage de l'Object URL à la fermeture / annulation
  useEffect(() => {
    return () => {
      if (mediaPreview && composerMediaType === 'VIDEO' && mediaPreview.startsWith('blob:')) {
        URL.revokeObjectURL(mediaPreview);
      }
    };
  }, [mediaPreview, composerMediaType]);

  // Sélection d'une photo depuis l'appareil
  const handlePhotoFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (mediaPreview && composerMediaType === 'VIDEO' && mediaPreview.startsWith('blob:')) {
        URL.revokeObjectURL(mediaPreview);
      }
      setComposerMediaAspectRatio(null);
      setSelectedMediaFile(file);
      setComposerMediaType('PHOTO');
      const reader = new FileReader();
      reader.onloadend = () => {
        setMediaPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  // Sélection d'une vidéo depuis l'appareil
  const handleVideoFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (mediaPreview && composerMediaType === 'VIDEO' && mediaPreview.startsWith('blob:')) {
        URL.revokeObjectURL(mediaPreview);
      }
      setComposerMediaAspectRatio(null);
      setSelectedMediaFile(file);
      setComposerMediaType('VIDEO');
      const videoBlobUrl = URL.createObjectURL(file);
      setMediaPreview(videoBlobUrl);
    }
  };

  const handleCancelComposer = () => {
    if (mediaPreview && composerMediaType === 'VIDEO' && mediaPreview.startsWith('blob:')) {
      URL.revokeObjectURL(mediaPreview);
    }
    setIsComposerOpen(false);
    setCaption('');
    setMediaPreview(null);
    setComposerMediaAspectRatio(null);
    setSelectedMediaFile(null);
    setSelectedEmergencyId('');
    setSubmitError(null);
    setSubmitSuccess(false);
    setGpsErrorMsg(null);
  };

  // Localisation GPS réelle pour la publication
  const handleGeolocate = () => {
    if (!navigator.geolocation) {
      setGpsErrorMsg('La géolocalisation n\'est pas supportée par cet appareil.');
      return;
    }

    setIsLocating(true);
    setGpsErrorMsg(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setSelectedLocation(prev => ({
          ...prev,
          lat: latitude,
          lng: longitude,
          latitude,
          longitude,
          addressName: `Position GPS (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`,
          isGpsConfirmed: true
        }));
        setIsLocating(false);
        showToast('Localisation GPS détectée avec succès.');
      },
      (err) => {
        setIsLocating(false);
        setGpsErrorMsg('Impossible de déterminer la position. Activez le GPS ou choisissez sur la carte.');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  };

  const handleSubmitPublication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!mediaPreview && !selectedMediaFile) {
      setSubmitError('Une photo ou une vidéo est obligatoire. Sélectionnez un média pour publier.');
      return;
    }

    if (!selectedLocation.isGpsConfirmed || !selectedLocation.district || selectedLocation.district.trim() === '') {
      setSubmitError("Veuillez localiser explicitement votre publication sur le terrain (en activant le GPS, en recherchant un lieu, ou en choisissant un point sur la carte) avant de publier.");
      return;
    }

    if (isGuest || !firebaseUser) {
      triggerAuthRequiredModal("Pour partager un témoignage citoyen, vous devez vous connecter avec votre compte Google.");
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    const linkedIncident = incidents.find(i => i.id === selectedEmergencyId);

    // GESTION MODE HORS-LIGNE
    if (!navigator.onLine) {
      const pubReportKey = `pub_off_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await OfflineReportQueue.enqueueReport({
        reportKey: pubReportKey,
        itemType: 'PUBLICATION',
        type: 'autre',
        title: `Témoignage ${composerMediaType}`,
        description: caption.trim() || `Témoignage citoyen ${composerMediaType} à ${selectedLocation.district || selectedCity.name}`,
        location: {
          lat: selectedLocation.lat,
          lng: selectedLocation.lng,
          addressName: selectedLocation.addressName || selectedCity.name,
          city: selectedLocation.city || selectedCity.name,
          district: selectedLocation.district || selectedCity.name
        },
        severity: 'faible',
        mediaType: composerMediaType,
        authorId: firebaseUser?.uid || user.id,
        authorName: user.name,
        authorAvatar: user.avatar,
        authorLevel: user.level,
        emergencyEventId: linkedIncident?.id,
        emergencyTitle: linkedIncident?.title,
        queuedAt: new Date().toISOString()
      }, selectedMediaFile);

      setSubmitSuccess(true);
      showToast('📶 Publication enregistrée hors-ligne ! Elle sera envoyée dès le retour du réseau.');
      setTimeout(() => handleCancelComposer(), 1200);
      setIsSubmitting(false);
      return;
    }

    try {
      const authUser = await waitForAuthenticatedUser(12000);
      await authUser.getIdToken(true);

      if (!selectedMediaFile) {
        throw new Error("Aucun média sélectionné.");
      }

      console.log(`[PUBLICATIONS_VIEW] UPLOAD_START: ${selectedMediaFile.name} (${selectedMediaFile.size} bytes)`);
      const folder = composerMediaType === 'VIDEO' ? 'publications/videos' : 'publications/images';
      
      const uploadResult = await MediaUploadService.uploadFile(
        selectedMediaFile, 
        folder,
        (statusText) => {
          setSubmitError(null);
          // Réutilisation de l'affichage de statut utilisateur
          console.log('[PUBLICATIONS_UPLOAD_PROGRESS]', statusText);
        }
      );

      if (!uploadResult.success || !uploadResult.mediaUrl) {
        throw new Error(uploadResult.error || "Échec du transfert média vers R2.");
      }

      const finalMediaUrl = uploadResult.mediaUrl;
      if (composerMediaType === 'VIDEO') {
        console.log('[VIDEO] FIRESTORE_SAVE');
      } else {
        console.log('[MEDIA] FIRESTORE_SAVE');
      }

      const res = await PublicationService.createPublication({
        authorId: firebaseUser?.uid || authUser?.uid || auth?.currentUser?.uid || user.id,
        authorName: user.name,
        authorAvatar: user.avatar,
        authorLevel: user.level,
        caption: caption.trim(),
        mediaType: composerMediaType,
        mediaUrl: finalMediaUrl,
        location: {
          city: selectedLocation.city || selectedCity.name,
          district: selectedLocation.district || selectedCity.districts?.[0] || selectedCity.name,
          zone: selectedLocation.zone || selectedCity.name,
          addressName: selectedLocation.addressName || selectedCity.name,
          lat: selectedLocation.lat,
          lng: selectedLocation.lng,
          latitude: selectedLocation.lat,
          longitude: selectedLocation.lng,
          isGpsConfirmed: Boolean(selectedLocation.isGpsConfirmed)
        },
        emergencyEventId: linkedIncident?.id,
        emergencyTitle: linkedIncident?.title
      });

      if (!res.success) {
        throw new Error(res.error || "Erreur lors de l'enregistrement de la publication.");
      }

      if (composerMediaType === 'VIDEO') {
        console.log('[VIDEO] COMPLETE');
      } else {
        console.log('[MEDIA] COMPLETE');
      }
      setSubmitSuccess(true);
      showToast('Publication citoyenne partagée et synchronisée !');

      setTimeout(() => {
        handleCancelComposer();
      }, 700);

    } catch (err: any) {
      console.error("[DIAGNOSTIC] [ERROR] handleSubmitPublication failed:", err);
      setSubmitError(err.message || 'Une erreur inattendue est survenue.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Gestion des réessais pour les publications en échec
  const [retryingPubId, setRetryingPubId] = useState<string | null>(null);

  const handleRetryPublish = async (pubId: string) => {
    setRetryingPubId(pubId);
    try {
      const res = await PublicationService.retryPublication(pubId);
      if (res.success) {
        showToast('✅ Publication synchronisée avec succès !');
      } else {
        showToast(res.error || "Échec de l'envoi.");
      }
    } catch (e: any) {
      showToast(e?.message || "Erreur lors de la nouvelle tentative.");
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

  // Action Contester / Dislike citoyen
  const handleToggleDislike = async (pubId: string) => {
    if (isGuest || !firebaseUser) {
      triggerAuthRequiredModal("Pour contester ou voter sur une publication citoyenne, vous devez vous connecter avec votre compte Google.");
      return;
    }

    const originalPublications = [...publications];
    const pubToDislike = publications.find(p => p.id === pubId);
    if (!pubToDislike) return;

    const currentDislikedBy = Array.isArray(pubToDislike.dislikedBy) ? [...pubToDislike.dislikedBy] : [];
    const isAlreadyDisliked = currentDislikedBy.includes(firebaseUser.uid);
    let updatedDislikedBy: string[];
    if (isAlreadyDisliked) {
      updatedDislikedBy = currentDislikedBy.filter(id => id !== firebaseUser.uid);
    } else {
      updatedDislikedBy = [...currentDislikedBy.filter(id => id !== firebaseUser.uid), firebaseUser.uid];
    }

    setPublications(prev => prev.map(p => p.id === pubId ? { ...p, dislikedBy: updatedDislikedBy, dislikesCount: updatedDislikedBy.length } : p));

    try {
      await PublicationService.toggleDislike(pubId, firebaseUser.uid, user.id);
    } catch (err: any) {
      setPublications(originalPublications);
      showToast("Le vote n'a pas pu être enregistré, réessayez.");
    }
  };

  // Soumission d'un commentaire dans la modale
  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentModalPub) return;

    const trimmed = newCommentText.trim();
    if (!trimmed) return;

    setIsPostingComment(true);
    const res = await PublicationService.addComment(
      commentModalPub.id,
      {
        id: firebaseUser?.uid || auth?.currentUser?.uid || user.id,
        name: user.name,
        avatar: user.avatar,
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
    setReportingPubId(pubId);
    setReportReason('Contenu trompeur ou fausse information');
    setReportSuccessMsg(null);
  };

  const handleConfirmReport = () => {
    if (!reportingPubId) return;

    const res = PublicationService.reportPublication(reportingPubId, user.id, reportReason);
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
  const handleDelete = (pubId: string) => {
    if (!window.confirm('Voulez-vous supprimer définitivement cette publication ?')) {
      return;
    }

    const res = PublicationService.deletePublication(pubId, user.id, user.email);
    if (res.success) {
      showToast('Publication supprimée.');
      if (commentModalPub?.id === pubId) {
        setCommentModalPub(null);
      }
    } else {
      showToast(res.error || 'Suppression impossible.');
    }
  };

  // Modération Fondateur
  const handleFounderStatusChange = (pubId: string, status: CitizenPublicationStatus) => {
    PublicationService.setPublicationStatus(pubId, status, user.email);
    showToast(`Statut mis à jour : ${status}`);
  };

  // Filtering feed items according to active filter tab
  const filteredFeedItems = useMemo(() => {
    switch (filter) {
      case 'PHOTOS':
        return allFeedItems.filter(i => i.itemType === 'PUBLICATION' && i.publicationData?.mediaType === 'PHOTO');
      case 'VIDEOS':
        return allFeedItems.filter(i => i.itemType === 'PUBLICATION' && i.publicationData?.mediaType === 'VIDEO');
      case 'SAVED':
        return allFeedItems.filter(i => i.itemType === 'PUBLICATION' && i.publicationData && savedIds.includes(i.publicationData.id));
      case 'MINE': {
        const mine = allFeedItems.filter(i => {
          const authorId = i.publicationData?.authorId || i.incidentData?.authorId;
          return authorId === firebaseUser?.uid || authorId === user.id;
        });
        if (calendarSelectedDate) {
          return mine.filter(i => {
            const d = new Date(i.timestamp);
            if (isNaN(d.getTime())) return false;
            return formatDateToKey(d) === calendarSelectedDate;
          });
        }
        return mine;
      }
      case 'EMERGENCIES':
        return allFeedItems.filter(i => i.itemType === 'ALERT' || i.itemType === 'INCIDENT' || i.isCritical);
      case 'EXPIRED':
        return allFeedItems.filter(i => {
          if (i.itemType === 'INCIDENT' && i.incidentData) {
            return isIncidentExpired(i.incidentData) || i.incidentData.intelligenceStatus === 'EXPIRED';
          }
          if (i.itemType === 'PUBLICATION' && i.publicationData) {
            return isPublicationExpired(i.publicationData, incidents);
          }
          return i.status === 'RESOLVED';
        });
      case 'ALL':
      default:
        return allFeedItems.filter(i => {
          if (i.itemType === 'INCIDENT' && i.incidentData) {
            return !isIncidentExpired(i.incidentData);
          }
          if (i.itemType === 'PUBLICATION' && i.publicationData) {
            return !isPublicationExpired(i.publicationData, incidents);
          }
          return true;
        });
    }
  }, [allFeedItems, filter, savedIds, firebaseUser?.uid, user.id, incidents, calendarSelectedDate]);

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
    const activeItems = allFeedItems.filter(i => {
      if (i.itemType === 'INCIDENT' && i.incidentData) return !isIncidentExpired(i.incidentData);
      if (i.itemType === 'PUBLICATION' && i.publicationData) return !isPublicationExpired(i.publicationData, incidents);
      return true;
    });

    const expiredItems = allFeedItems.filter(i => {
      if (i.itemType === 'INCIDENT' && i.incidentData) return isIncidentExpired(i.incidentData) || i.incidentData.intelligenceStatus === 'EXPIRED';
      if (i.itemType === 'PUBLICATION' && i.publicationData) return isPublicationExpired(i.publicationData, incidents);
      return i.status === 'RESOLVED';
    });

    return {
      all: activeItems.length,
      photos: activeItems.filter(i => i.itemType === 'PUBLICATION' && i.publicationData?.mediaType === 'PHOTO').length,
      videos: activeItems.filter(i => i.itemType === 'PUBLICATION' && i.publicationData?.mediaType === 'VIDEO').length,
      saved: activeItems.filter(i => i.itemType === 'PUBLICATION' && i.publicationData && savedIds.includes(i.publicationData.id)).length,
      emergencies: activeItems.filter(i => i.itemType === 'ALERT' || i.itemType === 'INCIDENT' || i.isCritical).length,
      mine: activeItems.filter(i => {
        const authorId = i.publicationData?.authorId || i.incidentData?.authorId;
        return authorId === firebaseUser?.uid || authorId === user.id;
      }).length,
      expired: expiredItems.length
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
    <div className="w-full pb-28 space-y-4 animate-in fade-in duration-150" id="publications-view-root">
      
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
      {/* 1. HEADER MOBILE                                   */}
      {/* -------------------------------------------------- */}
      <header className="flex items-center justify-between gap-3 border-b border-gray-200 dark:border-gray-800/80 pb-3" id="publications-header">
        <div className="flex items-center gap-2.5 min-w-0">
          <AndroidBackButton onClick={onBack} label="Retour" />
          <div className="min-w-0">
            <h1 className="text-base font-black font-serif text-gray-900 dark:text-white uppercase tracking-wider truncate">
              Publications Citoyennes
            </h1>
            <p className="text-[10px] text-gray-600 dark:text-gray-400 truncate">
              Fil communautaire en direct • {selectedCity.name}
            </p>
          </div>
        </div>

        {/* Bouton d'urgence SOS */}
        {onOpenSOS && (
          <button
            type="button"
            onClick={onOpenSOS}
            className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-md active:scale-95 transition-all shrink-0 min-h-[44px]"
            title="Déclencher une alerte vitale"
          >
            <ShieldAlert className="w-4 h-4" />
            <span>SOS</span>
          </button>
        )}
      </header>

      {/* -------------------------------------------------- */}
      {/* 2. BANNIÈRE PÉDAGOGIQUE                            */}
      {/* -------------------------------------------------- */}
      <div 
        id="publications-info-banner"
        className="p-3 rounded-2xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 text-xs flex items-start gap-2.5"
      >
        <AlertCircle className="w-4 h-4 text-amber-700 dark:text-[#D4AF37] shrink-0 mt-0.5" />
        <div className="text-[11px] text-[#171513] dark:text-gray-200 leading-relaxed">
          <span className="font-bold text-amber-800 dark:text-[#D4AF37]">Information & Témoignage : </span>
          Ce fil sert à partager observations, conditions routières et événements locaux. Une publication citoyenne <strong className="text-[#171513] dark:text-white">n'est pas un SOS</strong>. En cas de détresse vitale immédiate, utilisez le bouton 🚨 SOS.
        </div>
      </div>

      {/* -------------------------------------------------- */}
      {/* 3. COMPOSITEUR COMPACT ANDROID-FIRST               */}
      {/* -------------------------------------------------- */}
      <div 
        id="publications-composer-card"
        className="p-3.5 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-gray-800/90 shadow-sm space-y-3"
      >
        {/* Entête du compositeur */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-base">📸</span>
            <span className="text-xs font-bold font-serif text-gray-900 dark:text-white uppercase tracking-wider">
              Partager un Témoignage
            </span>
          </div>
          <span className="text-[10px] text-gray-600 dark:text-gray-400 font-medium">
            Photo ou Vidéo obligatoire
          </span>
        </div>

        {/* Inputs cachés pour Photo & Vidéo */}
        <input 
          type="file" 
          ref={photoGalleryInputRef} 
          accept="image/*" 
          className="hidden" 
          onChange={handlePhotoFileSelected} 
        />
        <input 
          type="file" 
          ref={photoCameraInputRef} 
          accept="image/*" 
          capture="environment" 
          className="hidden" 
          onChange={handlePhotoFileSelected} 
        />
        <input 
          type="file" 
          ref={videoGalleryInputRef} 
          accept="video/*" 
          className="hidden" 
          onChange={handleVideoFileSelected} 
        />
        <input 
          type="file" 
          ref={videoCameraInputRef} 
          accept="video/*" 
          capture="environment" 
          className="hidden" 
          onChange={handleVideoFileSelected} 
        />

        {/* Deux boutons d'action d'ouverture : Photo et Vidéo */}
        {(photoSub.visible || videoSub.visible) && (
          <div className="flex gap-2">
            {photoSub.visible && (
              <button
                type="button"
                id="composer-photo-btn"
                disabled={!photoSub.active}
                onClick={() => photoSub.active && handleOpenComposer('PHOTO', 'GALLERY')}
                className={`flex-1 py-3 px-3 rounded-2xl border text-xs font-bold flex items-center justify-center gap-2 transition-all min-h-[48px] ${
                  !photoSub.active
                    ? 'bg-gray-100 dark:bg-white/5 border-gray-200 dark:border-white/10 text-gray-400 opacity-50 cursor-not-allowed'
                    : composerMediaType === 'PHOTO' && isComposerOpen
                    ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-gray-900 dark:text-white shadow-sm active:scale-95'
                    : 'bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 border-gray-200 dark:border-white/10 text-gray-800 dark:text-gray-200 active:scale-95'
                }`}
                title={!photoSub.active ? 'Publication de photo désactivée par le Fondateur' : undefined}
              >
                <Camera className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span className="truncate">{!photoSub.active ? '📷 Photo Désactivée' : '📷 Ajouter Photo'}</span>
              </button>
            )}

            {videoSub.visible && (
              <button
                type="button"
                id="composer-video-btn"
                disabled={!videoSub.active}
                onClick={() => videoSub.active && handleOpenComposer('VIDEO', 'GALLERY')}
                className={`flex-1 py-3 px-3 rounded-2xl border text-xs font-bold flex items-center justify-center gap-2 transition-all min-h-[48px] ${
                  !videoSub.active
                    ? 'bg-gray-100 dark:bg-white/5 border-gray-200 dark:border-white/10 text-gray-400 opacity-50 cursor-not-allowed'
                    : composerMediaType === 'VIDEO' && isComposerOpen
                    ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-gray-900 dark:text-white shadow-sm active:scale-95'
                    : 'bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 border-gray-200 dark:border-white/10 text-gray-800 dark:text-gray-200 active:scale-95'
                }`}
                title={!videoSub.active ? 'Publication de vidéo désactivée par le Fondateur' : undefined}
              >
                <Video className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                <span className="truncate">{!videoSub.active ? '🎥 Vidéo Désactivée' : '🎥 Ajouter Vidéo'}</span>
              </button>
            )}
          </div>
        )}

        {/* Formulaire complet développé si un média est sélectionné ou en cours d'édition */}
        {isComposerOpen && (
          <form onSubmit={handleSubmitPublication} className="space-y-3 pt-2 border-t border-gray-200 dark:border-gray-800">
            
            {/* Options Source : Caméra directe ou Galerie */}
            {!mediaPreview && (
              <div className="p-3 rounded-2xl bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-gray-800/80 space-y-2 animate-in fade-in duration-150">
                <span className="text-[11px] font-bold text-gray-800 dark:text-gray-200">
                  Choisir la source pour {composerMediaType === 'PHOTO' ? 'la Photo' : 'la Vidéo'} :
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (composerMediaType === 'PHOTO') photoCameraInputRef.current?.click();
                      else videoCameraInputRef.current?.click();
                    }}
                    className="py-2.5 px-2 rounded-xl bg-white dark:bg-black/40 border border-gray-300 dark:border-gray-800 text-[11px] font-bold text-gray-900 dark:text-white flex items-center justify-center gap-1.5 min-h-[44px] active:scale-95 shadow-xs"
                  >
                    <span>📸</span>
                    <span>Prendre en direct</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (composerMediaType === 'PHOTO') photoGalleryInputRef.current?.click();
                      else videoGalleryInputRef.current?.click();
                    }}
                    className="py-2.5 px-2 rounded-xl bg-white dark:bg-black/40 border border-gray-300 dark:border-gray-800 text-[11px] font-bold text-gray-900 dark:text-white flex items-center justify-center gap-1.5 min-h-[44px] active:scale-95 shadow-xs"
                  >
                    <span>🖼️</span>
                    <span>Choisir galerie</span>
                  </button>
                </div>
              </div>
            )}

            {/* Aperçu du Média sélectionné */}
            {mediaPreview && (
              <div className="space-y-2">
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-[#D4AF37] flex items-center gap-1">
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    <span>{composerMediaType === 'PHOTO' ? 'Photo sélectionnée' : 'Vidéo sélectionnée'}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setMediaPreview(null);
                      setSelectedMediaFile(null);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-white/10 dark:hover:bg-white/20 border border-gray-300 dark:border-white/10 text-[10px] font-bold text-gray-800 dark:text-gray-200 flex items-center gap-1 min-h-[36px]"
                  >
                    <X className="w-3 h-3" />
                    <span>Changer</span>
                  </button>
                </div>

                <div 
                  className="relative rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-black flex items-center justify-center w-full transition-all mx-auto min-h-[220px]"
                  style={{
                    aspectRatio: composerMediaAspectRatio ? `${composerMediaAspectRatio}` : undefined,
                    minHeight: composerMediaAspectRatio ? undefined : '220px',
                    maxHeight: '80vh',
                  }}
                >
                  {composerMediaType === 'PHOTO' ? (
                    <img 
                      src={mediaPreview} 
                      alt="Aperçu publication" 
                      onLoad={(e) => {
                        const img = e.currentTarget;
                        if (img.naturalWidth && img.naturalHeight) {
                          setComposerMediaAspectRatio(img.naturalWidth / img.naturalHeight);
                        }
                      }}
                      className="w-full max-h-[80vh] object-contain mx-auto" 
                    />
                  ) : (
                    <video 
                      src={mediaPreview} 
                      controls 
                      playsInline
                      muted
                      preload="auto"
                      controlsList="nodownload"
                      onLoadedMetadata={(e) => {
                        const vid = e.currentTarget;
                        if (vid.videoWidth && vid.videoHeight) {
                          setComposerMediaAspectRatio(vid.videoWidth / vid.videoHeight);
                        }
                      }}
                      className="w-full max-h-[80vh] object-contain mx-auto bg-black my-auto" 
                    >
                      <source src={mediaPreview} type={selectedMediaFile?.type || 'video/mp4'} />
                      Votre navigateur ne supporte pas la lecture de cette vidéo.
                    </video>
                  )}
                </div>
              </div>
            )}

            {/* Description (facultative) */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-mono font-bold uppercase text-gray-600 dark:text-gray-400">
                  Description / Témoignage (facultatif)
                </label>
                <span className="text-[10px] text-gray-500 font-mono">
                  {caption.length}/600
                </span>
              </div>
              <textarea
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Décrivez ce que vous observez (ex: route inondée, circulation bloquée, feu maîtrisé...)"
                rows={2}
                maxLength={600}
                className="w-full p-3 rounded-2xl bg-gray-50 dark:bg-black/40 border border-gray-300 dark:border-gray-800 text-xs text-gray-900 dark:text-white placeholder-gray-500 focus:border-[#D4AF37] outline-none resize-none leading-relaxed transition-all"
              />
            </div>

            {/* Localisation précise */}
            <div className="space-y-2 pt-2 border-t border-gray-200 dark:border-gray-800">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-gray-700 dark:text-gray-300 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-amber-700 dark:text-[#D4AF37]" />
                  <span>Localisation de l'événement</span>
                </span>
                {selectedLocation.isGpsConfirmed && (
                  <span className="text-[9px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 font-bold">
                    ✓ GPS vérifié
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleGeolocate}
                  disabled={isLocating}
                  className="py-2.5 px-3 rounded-2xl bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 border border-gray-300 dark:border-white/10 text-xs font-bold text-gray-800 dark:text-gray-200 flex items-center justify-center gap-1.5 transition-all active:scale-95 min-h-[44px]"
                >
                  <Navigation className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{isLocating ? 'Détection...' : 'Ma position GPS'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsMapPickerOpen(true)}
                  className="py-2.5 px-3 rounded-2xl bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 border border-gray-300 dark:border-white/10 text-xs font-bold text-gray-800 dark:text-gray-200 flex items-center justify-center gap-1.5 transition-all active:scale-95 min-h-[44px]"
                >
                  <MapPin className="w-3.5 h-3.5 text-amber-600 dark:text-[#D4AF37]" />
                  <span>Choisir sur carte</span>
                </button>
              </div>

              {gpsErrorMsg && (
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-[11px] flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{gpsErrorMsg}</span>
                </div>
              )}

              {/* Adresse retenue */}
              <div className="p-2.5 rounded-xl bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-gray-800 text-[11px] space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-gray-900 dark:text-white truncate">
                    {selectedLocation.addressName || selectedLocation.district || selectedCity.name}
                  </span>
                  <span className="font-mono text-[10px] text-amber-700 dark:text-[#D4AF37] shrink-0">
                    {selectedLocation.city || selectedCity.name}
                  </span>
                </div>
              </div>
            </div>

            {/* Rattachement optionnel à un incident ou alerte active */}
            {incidents && incidents.length > 0 && (
              <div className="space-y-1 pt-1">
                <label className="text-[10px] font-mono font-bold uppercase text-gray-600 dark:text-gray-400">
                  Rattacher à une alerte en cours (optionnel)
                </label>
                <select
                  value={selectedEmergencyId}
                  onChange={(e) => setSelectedEmergencyId(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-gray-50 dark:bg-black/40 border border-gray-300 dark:border-gray-800 text-xs text-gray-900 dark:text-white focus:border-[#D4AF37] outline-none min-h-[44px]"
                >
                  <option value="">Aucune urgence liée (Publication générale)</option>
                  {incidents.filter(i => IncidentRepository.isDemoMode() || !isMockIncident(i)).slice(0, 10).map((inc) => (
                    <option key={inc.id} value={inc.id}>
                      🚨 {inc.title} ({inc.location.district || inc.location.city})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {submitError && (
              <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-600 dark:text-red-400 text-xs font-bold">
                ⚠️ {submitError}
              </div>
            )}

            {/* Actions : [ Annuler ] [ Publier ] */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={handleCancelComposer}
                className="py-3 px-4 rounded-2xl bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 border border-gray-300 dark:border-white/10 text-gray-800 dark:text-gray-200 font-bold text-xs flex items-center justify-center min-h-[46px]"
              >
                Annuler
              </button>

              <button
                type="submit"
                disabled={isSubmitting || (!mediaPreview && !selectedMediaFile)}
                className="py-3 px-4 rounded-2xl bg-[#D4AF37] hover:bg-[#b5952f] text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg disabled:opacity-40 disabled:pointer-events-none active:scale-98 transition-all min-h-[46px]"
              >
                {isSubmitting ? (
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin"></span>
                    <span>Envoi et sécurisation...</span>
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
        )}
      </div>

      {/* -------------------------------------------------- */}
      {/* 4. BARRE DE FILTRES THÉMATIQUES                    */}
      {/* -------------------------------------------------- */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar text-xs">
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

        <button
          type="button"
          onClick={() => setFilter('MINE')}
          className={`px-3 py-2 rounded-2xl font-bold whitespace-nowrap transition-all flex items-center gap-1.5 min-h-[40px] ${
            filter === 'MINE'
              ? 'bg-[#D4AF37] text-black shadow-sm'
              : 'bg-gray-100 dark:bg-white/5 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-800'
          }`}
        >
          <User className="w-3.5 h-3.5" />
          <span>Mes publications</span>
          {counts.mine > 0 && counts.mine < counts.all && (
            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-black/10 dark:bg-white/10">
              {counts.mine}
            </span>
          )}
        </button>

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
      </div>

      {/* -------------------------------------------------- */}
      {/* 5. FLUX PRINCIPAL DES PUBLICATIONS                 */}
      {/* -------------------------------------------------- */}
      {!feedSub.visible ? (
        <div className="p-8 text-center rounded-3xl bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-gray-800/80 space-y-2">
          <span className="text-3xl block">🚫</span>
          <h3 className="text-sm font-bold text-gray-900 dark:text-white">Fil de publications désactivé</h3>
          <p className="text-xs text-gray-500">Cette fonctionnalité est masquée par le Fondateur.</p>
        </div>
      ) : (
        <div className={`space-y-4 ${!feedSub.active ? 'opacity-85' : ''}`} id="publications-list">
          {!feedSub.active && (
            <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-500 text-xs font-bold text-center">
              ⚠️ Le fil des publications est actuellement désactivé.
            </div>
          )}

          {/* Navigation Calendrier : affichée en haut quand le filtre "Mes publications" est actif */}
          {filter === 'MINE' && (
            <DatePickerCalendar
              selectedDate={calendarSelectedDate}
              onSelectDate={setCalendarSelectedDate}
              highlightedDates={myPublicationsDates}
              title="Calendrier de mes publications"
              subtitle={
                calendarSelectedDate
                  ? `Filtre actif : ${formatKeyToHuman(calendarSelectedDate)}`
                  : "Sélectionnez un jour pour filtrer vos publications"
              }
            />
          )}

        {filteredFeedItems.length === 0 ? (
          <div className="p-8 text-center rounded-3xl bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-gray-800/80 space-y-3">
            <span className="text-3xl block">📡</span>
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">
              {filter === 'MINE' 
                ? calendarSelectedDate
                  ? `Aucune publication le ${formatKeyToHuman(calendarSelectedDate)}`
                  : 'Vous n\'avez encore partagé aucune publication.' 
                : filter === 'SAVED'
                ? 'Aucune publication enregistrée dans vos favoris.'
                : filter === 'EXPIRED'
                ? 'Aucun élément expiré enregistré.'
                : 'Aucune publication citoyenne pour le moment.'}
            </h3>
            <p className="text-xs text-gray-600 dark:text-gray-400 max-w-sm mx-auto leading-relaxed">
              {filter === 'MINE'
                ? calendarSelectedDate
                  ? 'Aucune de vos publications n\'a été enregistrée à cette date dans les archives.'
                  : 'Prenez une photo ou vidéo sur le terrain pour alerter et informer votre communauté.'
                : filter === 'EXPIRED'
                ? 'Les alertes et incidents résolus ou ayant dépassé leur durée de vie apparaissent ici.'
                : 'Partagez la première photo ou vidéo pour tenir votre quartier informé des conditions réelles.'}
            </p>
            {filter === 'MINE' && calendarSelectedDate && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setCalendarSelectedDate(null)}
                  className="px-4 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#C29F30] text-black font-black text-xs transition-all active:scale-95 cursor-pointer min-h-[40px]"
                >
                  Voir toutes mes publications
                </button>
              </div>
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
                      <FeedCard
                        key={pub.id}
                        publication={pub}
                        currentUser={user}
                        firebaseUser={firebaseUser}
                        isGuest={isGuest}
                        isSaved={isSaved}
                        isSuperFounder={isSuperFounder}
                        isRetrying={retryingPubId === pub.id}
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
                        onZoomMedia={(url, type) => {
                          setZoomImageUrl(url);
                          setZoomMediaType(type);
                        }}
                        onRetryPublish={handleRetryPublish}
                      />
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
                          <div className="rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-black">
                            {inc.mediaUrl.includes('/videos/') || inc.mediaUrl.endsWith('.mp4') ? (
                              <video src={inc.mediaUrl} controls className="w-full h-auto max-h-[75vh]" />
                            ) : (
                              <img src={inc.mediaUrl} alt={inc.title} className="w-full h-auto max-h-[75vh] object-contain" />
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
      </div>
      )}

      {/* -------------------------------------------------- */}
      {/* 6. BOTTOM-SHEET COMMENTAIRES TEMPS RÉEL (Android & Web) */}
      {/* -------------------------------------------------- */}
      <CommentsBottomSheet
        isOpen={Boolean(commentModalPub)}
        publication={commentModalPub}
        onClose={() => setCommentModalPub(null)}
        onLikeToggle={handleToggleLike}
      />

      {/* -------------------------------------------------- */}
      {/* 7. MODALE DE CHOIX DE LOCALISATION SUR CARTE       */}
      {/* -------------------------------------------------- */}
      <LocationMapPickerModal
        isOpen={isMapPickerOpen}
        selectedCity={selectedCity}
        initialLocation={selectedLocation}
        onClose={() => setIsMapPickerOpen(false)}
        onConfirm={(loc) => {
          setSelectedLocation(loc);
          setIsMapPickerOpen(false);
          showToast(`Position définie : ${loc.addressName}`);
        }}
      />

      {/* -------------------------------------------------- */}
      {/* 8. MODALE DE SIGNALEMENT CITOYEN                   */}
      {/* -------------------------------------------------- */}
      {reportingPubId && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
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
      {zoomImageUrl && (
        <div 
          className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex items-center justify-center p-2 animate-in fade-in cursor-zoom-out"
          onClick={() => setZoomImageUrl(null)}
        >
          <button
            type="button"
            onClick={() => setZoomImageUrl(null)}
            className="absolute top-4 right-4 p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white min-h-[44px] min-w-[44px] flex items-center justify-center z-10"
            title="Fermer"
          >
            <X className="w-6 h-6" />
          </button>
          <div className="relative max-w-full max-h-[90vh]" onClick={(e) => e.stopPropagation()}>
            {zoomMediaType === 'VIDEO' ? (
              <video
                src={zoomImageUrl}
                controls
                autoPlay
                playsInline
                className="max-w-full max-h-[90vh] object-contain rounded-xl shadow-2xl mx-auto"
              />
            ) : (
              <img
                src={zoomImageUrl}
                alt="Média agrandi"
                className="max-w-full max-h-[90vh] object-contain rounded-xl shadow-2xl mx-auto"
              />
            )}
          </div>
        </div>
      )}

    </div>
  );
};

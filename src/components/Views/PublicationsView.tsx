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
import { PublicationRepository } from '../../repositories/PublicationRepository';
import { PublicationService } from '../../services/PublicationService';
import { AndroidBackButton } from '../Navigation/AndroidBackButton';
import { formatTimeAgo } from '../../utils/storage';
import { LocationMapPickerModal } from '../Publications/LocationMapPickerModal';
import { CommentsBottomSheet } from '../publications/CommentsBottomSheet';
import { CommentButton } from '../publications/CommentButton';
import { MediaUploadService } from '../../services/MediaUploadService';
import { useAuth } from '../../context/AuthContext';
import { waitForAuthenticatedUser } from '../../services/AuthService';
import { auth } from '../../config/firebase';

export type FeedFilter = 'ALL' | 'PHOTOS' | 'VIDEOS' | 'SAVED' | 'EMERGENCIES' | 'MINE';

export interface PublicationGroup {
  id: string;
  label: string;
  dayTimestamp: number;
  publications: CitizenPublication[];
}

/**
 * Regroupe les publications par période calendaire dans le fuseau horaire local :
 * - "Aujourd'hui"
 * - "Hier"
 * - "Avant-hier"
 * - Dates antérieures au format lisible (ex. "Lundi 22 septembre")
 * Conserve un tri chronologique décroissant (plus récent en haut) au sein de chaque groupe.
 */
export function groupPublicationsByDate(
  pubs: CitizenPublication[], 
  referenceDate: Date = new Date()
): PublicationGroup[] {
  const today = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const todayTime = today.getTime();

  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayTime = yesterday.getTime();

  const dayBeforeYesterday = new Date(today);
  dayBeforeYesterday.setDate(dayBeforeYesterday.getDate() - 2);
  const dayBeforeYesterdayTime = dayBeforeYesterday.getTime();

  const groupsMap = new Map<string, PublicationGroup>();

  for (const pub of pubs) {
    const pubDate = pub.createdAt ? new Date(pub.createdAt) : new Date();
    const validDate = isNaN(pubDate.getTime()) ? new Date() : pubDate;
    const pubDay = new Date(validDate.getFullYear(), validDate.getMonth(), validDate.getDate());
    const dayTime = pubDay.getTime();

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
        publications: []
      });
    }

    groupsMap.get(id)!.publications.push(pub);
  }

  // Trier les groupes par date décroissante (Aujourd'hui d'abord, puis Hier, puis Avant-hier, puis jours précédents)
  const sortedGroups = Array.from(groupsMap.values()).sort((a, b) => b.dayTimestamp - a.dayTimestamp);

  // À l'intérieur de chaque groupe, trier chronologiquement décroissant (les plus récents en haut)
  for (const group of sortedGroups) {
    group.publications.sort((a, b) => {
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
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
  
  // États locaux
  const [publications, setPublications] = useState<CitizenPublication[]>([]);
  const [filter, setFilter] = useState<FeedFilter>(initialFilter);
  const [savedIds, setSavedIds] = useState<string[]>(() => PublicationService.getSavedPublicationIds(user.id));

  // Flux unifié
  const { feedItems: allFeedItems } = useUnifiedFeed(alerts, incidents, publications, selectedCity);
  
  // Use allFeedItems for display
  const filteredAndSorted = useMemo(() => {
    let filtered = allFeedItems;
    if (filter === 'PHOTOS') filtered = allFeedItems.filter(i => i.itemType === 'PUBLICATION' && i.publicationData?.mediaType === 'PHOTO');
    if (filter === 'VIDEOS') filtered = allFeedItems.filter(i => i.itemType === 'PUBLICATION' && i.publicationData?.mediaType === 'VIDEO');
    if (filter === 'SAVED') filtered = allFeedItems.filter(i => i.itemType === 'PUBLICATION' && i.publicationData && savedIds.includes(i.publicationData.id));
    if (filter === 'MINE') filtered = allFeedItems.filter(i => {
       const authorId = i.publicationData?.authorId || i.incidentData?.authorId;
       return authorId === firebaseUser?.uid || authorId === user.id;
    });
    return filtered;
  }, [allFeedItems, filter, savedIds, firebaseUser?.uid, user.id]);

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

      const merged = [...allowed, ...incidentPubs].sort((a, b) => {
        const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return timeB - timeA;
      });

      setPublications(merged);
      console.log('[PUB_LIFECYCLE] FEED_STATE', { count: merged.length, ids: merged.map(p => p.id) });

      // Audit logs requested by the user
      const currentUid = firebaseUser?.uid || user.id;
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

    return () => unsubscribe();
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

  // Sélection d'une photo depuis l'appareil
  const handlePhotoFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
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
      setSelectedMediaFile(file);
      setComposerMediaType('VIDEO');
      const reader = new FileReader();
      reader.onloadend = () => {
        setMediaPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCancelComposer = () => {
    setIsComposerOpen(false);
    setCaption('');
    setMediaPreview(null);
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

    try {
      const authUser = await waitForAuthenticatedUser(12000);
      await authUser.getIdToken(true);

      if (!selectedMediaFile) {
        throw new Error("Aucun média sélectionné.");
      }

      console.log(`[PUBLICATIONS_VIEW] UPLOAD_START: ${selectedMediaFile.name} (${selectedMediaFile.size} bytes)`);
      const folder = composerMediaType === 'VIDEO' ? 'publications/videos' : 'publications/images';
      const uploadResult = await MediaUploadService.uploadFile(selectedMediaFile, folder);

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

  // Flux communautaire commun classé intelligemment (proximité puis récence)
  const isMinePublication = (p: CitizenPublication) => {
    return Boolean(firebaseUser && p.authorId === firebaseUser.uid) || p.authorId === user.id;
  };

  const filteredAndSortedPublications = useMemo(() => {
    // 1. Filtrage thématique actif
    const filtered = publications.filter(p => {
      if (filter === 'PHOTOS') return p.mediaType === 'PHOTO';
      if (filter === 'VIDEOS') return p.mediaType === 'VIDEO';
      if (filter === 'SAVED') return savedIds.includes(p.id);
      if (filter === 'EMERGENCIES') return Boolean(p.emergencyEventId || p.incidentId);
      if (filter === 'MINE') return isMinePublication(p);
      return true;
    });

    // 2. Classement de pertinence géographique (proximité) + urgences + récence chronologique
    return PublicationService.rankPublicationsForViewer(filtered, {
      lat: selectedCity.lat,
      lng: selectedCity.lng
    });
  }, [publications, filter, savedIds, selectedCity, user.id, firebaseUser?.uid]);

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

  // Regroupement visuel du fil sous des en-têtes de section ("Aujourd'hui", "Hier", "Avant-hier", etc.)
  const groupedPublications = useMemo(() => {
    return groupPublicationsByDate(filteredAndSortedPublications, referenceDate);
  }, [filteredAndSortedPublications, referenceDate]);

  // Compteurs réels exacts
  const counts = useMemo(() => {
    return {
      all: publications.length,
      photos: publications.filter(p => p.mediaType === 'PHOTO').length,
      videos: publications.filter(p => p.mediaType === 'VIDEO').length,
      saved: publications.filter(p => savedIds.includes(p.id)).length,
      emergencies: publications.filter(p => Boolean(p.emergencyEventId || p.incidentId)).length,
      mine: publications.filter(isMinePublication).length
    };
  }, [publications, savedIds, user.id, firebaseUser?.uid]);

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
        <div className="text-[11px] text-gray-800 dark:text-gray-200 leading-relaxed">
          <span className="font-bold text-amber-800 dark:text-[#D4AF37]">Information & Témoignage : </span>
          Ce fil sert à partager observations, conditions routières et événements locaux. Une publication citoyenne <strong className="text-gray-900 dark:text-white">n'est pas un SOS</strong>. En cas de détresse vitale immédiate, utilisez le bouton 🚨 SOS.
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
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            id="composer-photo-btn"
            onClick={() => handleOpenComposer('PHOTO', 'GALLERY')}
            className={`py-3 px-3 rounded-2xl border text-xs font-bold flex items-center justify-center gap-2 transition-all active:scale-95 min-h-[48px] ${
              composerMediaType === 'PHOTO' && isComposerOpen
                ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-gray-900 dark:text-white shadow-sm'
                : 'bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 border-gray-200 dark:border-white/10 text-gray-800 dark:text-gray-200'
            }`}
          >
            <Camera className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>📷 Ajouter Photo</span>
          </button>

          <button
            type="button"
            id="composer-video-btn"
            onClick={() => handleOpenComposer('VIDEO', 'GALLERY')}
            className={`py-3 px-3 rounded-2xl border text-xs font-bold flex items-center justify-center gap-2 transition-all active:scale-95 min-h-[48px] ${
              composerMediaType === 'VIDEO' && isComposerOpen
                ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-gray-900 dark:text-white shadow-sm'
                : 'bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 border-gray-200 dark:border-white/10 text-gray-800 dark:text-gray-200'
            }`}
          >
            <Video className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
            <span>🎥 Ajouter Vidéo</span>
          </button>
        </div>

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

                <div className="relative rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-black max-h-64 flex items-center justify-center">
                  {composerMediaType === 'PHOTO' ? (
                    <img 
                      src={mediaPreview} 
                      alt="Aperçu publication" 
                      className="w-full max-h-60 object-contain mx-auto" 
                    />
                  ) : (
                    <video 
                      src={mediaPreview} 
                      controls 
                      className="w-full max-h-60 object-contain mx-auto bg-black" 
                    />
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
                  {incidents.slice(0, 10).map((inc) => (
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
          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-black/10 dark:bg-white/10">
            {counts.all}
          </span>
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
          {counts.mine > 0 && (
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
          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-black/10 dark:bg-white/10">
            {counts.photos}
          </span>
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
          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-black/10 dark:bg-white/10">
            {counts.videos}
          </span>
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
      </div>

      {/* -------------------------------------------------- */}
      {/* 5. FLUX PRINCIPAL DES PUBLICATIONS                 */}
      {/* -------------------------------------------------- */}
      <div className="space-y-4" id="publications-list">
        {filteredAndSortedPublications.length === 0 ? (
          <div className="p-8 text-center rounded-3xl bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-gray-800/80 space-y-3">
            <span className="text-3xl block">📡</span>
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">
              {filter === 'MINE' 
                ? 'Vous n\'avez encore partagé aucune publication.' 
                : filter === 'SAVED'
                ? 'Aucune publication enregistrée dans vos favoris.'
                : 'Aucune publication citoyenne pour le moment.'}
            </h3>
            <p className="text-xs text-gray-600 dark:text-gray-400 max-w-sm mx-auto leading-relaxed">
              {filter === 'MINE'
                ? 'Prenez une photo ou vidéo sur le terrain pour alerter et informer votre communauté.'
                : 'Partagez la première photo ou vidéo pour tenir votre quartier informé des conditions réelles.'}
            </p>
            <button
              type="button"
              onClick={() => handleOpenComposer('PHOTO', 'GALLERY')}
              className="py-2.5 px-4 rounded-xl bg-[#D4AF37] text-black text-xs font-black uppercase tracking-wider inline-flex items-center gap-2 active:scale-95 transition-all shadow-sm"
            >
              <Camera className="w-4 h-4" />
              <span>Publier une photo</span>
            </button>
          </div>
        ) : (
          groupedPublications.map((group) => (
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

              {/* Publications de cette période */}
              <div className="space-y-3">
                {group.publications.map((pub) => {
            console.log('[PUB_LIFECYCLE] RENDER', {
              id: pub.id,
              authorId: pub.authorId,
              createdAt: pub.createdAt,
              status: pub.status,
              mediaType: pub.mediaType,
              mediaUrl: pub.mediaUrl,
              imageUrl: pub.mediaType === 'PHOTO' ? pub.mediaUrl : undefined,
              videoUrl: pub.mediaType === 'VIDEO' ? pub.mediaUrl : undefined,
              coordinates: pub.location
            });
            const isLiked = Boolean(
              pub.likedBy && Array.isArray(pub.likedBy) && firebaseUser?.uid && pub.likedBy.includes(firebaseUser.uid)
            );
            const isSaved = savedIds.includes(pub.id);
            const isAuthor = Boolean(firebaseUser && pub.authorId === firebaseUser.uid);
            const canDelete = isAuthor || isSuperFounder;
            const commentsCount = pub.comments?.length || 0;
            const pubLat = pub.location?.lat ?? pub.location?.latitude;
            const pubLng = pub.location?.lng ?? pub.location?.longitude;
            const hasLocation = typeof pubLat === 'number' && typeof pubLng === 'number';
            const hasReported = (pub.reportedBy || []).includes(user.id);

            return (
              <article
                key={pub.id}
                id={`pub-card-${pub.id}`}
                className={`p-4 rounded-3xl bg-white dark:bg-[#0A0A0A] border shadow-sm space-y-3 transition-all ${
                  pub.deliveryStatus === 'failed'
                    ? 'border-red-400 dark:border-red-800/80 bg-red-500/[0.03]'
                    : 'border-gray-200 dark:border-gray-800/85 hover:border-[#D4AF37]/40'
                } ${pub.deliveryStatus === 'sending' ? 'opacity-85' : ''}`}
              >
                {/* Indicateur de statut de distribution : Envoi en cours */}
                {pub.deliveryStatus === 'sending' && (
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-semibold">
                    <Clock className="w-3.5 h-3.5 animate-spin text-[#D4AF37]" />
                    <span>Envoi en cours…</span>
                  </div>
                )}

                {/* Indicateur de statut de distribution : Échec avec bouton de réessai */}
                {pub.deliveryStatus === 'failed' && (
                  <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-400 text-xs">
                    <div className="flex items-center gap-2 font-bold min-w-0">
                      <AlertTriangle className="w-4 h-4 shrink-0 text-red-500" />
                      <span className="truncate">Échec de l'envoi — Réessayer</span>
                    </div>
                    <button
                      type="button"
                      disabled={retryingPubId === pub.id}
                      onClick={() => handleRetryPublish(pub.id)}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 active:scale-95 text-white font-black text-xs transition-all flex items-center gap-1.5 shrink-0 shadow-sm disabled:opacity-50"
                      title="Relancer l'écriture Firestore sans ré-uploader le média"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${retryingPubId === pub.id ? 'animate-spin' : ''}`} />
                      <span>{retryingPubId === pub.id ? 'Envoi…' : 'Réessayer'}</span>
                    </button>
                  </div>
                )}

                {/* Entête Auteur & Badge */}
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {pub.authorAvatar ? (
                      <img
                        src={pub.authorAvatar}
                        alt={pub.authorName}
                        className="w-10 h-10 rounded-full object-cover border border-[#D4AF37]/60 shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/50 flex items-center justify-center font-bold text-xs shrink-0">
                        {pub.authorName ? pub.authorName.slice(0, 2).toUpperCase() : 'CI'}
                      </div>
                    )}

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-black text-gray-900 dark:text-white truncate">
                          {pub.authorName}
                        </span>
                        {isAuthor && (
                          <span className="text-[9px] px-1.5 py-0.2 rounded-md bg-[#D4AF37]/20 text-amber-900 dark:text-[#D4AF37] font-bold">
                            Vous
                          </span>
                        )}
                        {pub.authorLevel && (
                          <span className="text-[9px] px-1.5 py-0.2 rounded-md bg-gray-100 dark:bg-white/5 text-gray-700 dark:text-[#D4AF37] font-bold truncate">
                            {pub.authorLevel}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 text-[10px] text-gray-600 dark:text-gray-400 mt-0.5">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>{formatTimeAgo(pub.createdAt)}</span>
                        </span>
                        {pub.location?.city && (
                          <>
                            <span>•</span>
                            <span className="truncate">{pub.location.city}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Badge Média & Modération */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase tracking-wider bg-gray-100 dark:bg-white/5 text-gray-800 dark:text-gray-200 border border-gray-200 dark:border-white/10">
                      {pub.mediaType === 'PHOTO' ? '📷 Photo' : '🎥 Vidéo'}
                    </span>

                    {/* Statut si modéré ou Fondateur */}
                    {(isSuperFounder || pub.status !== 'PUBLISHED') && (
                      <span className={`text-[9px] font-mono font-black px-1.5 py-0.2 rounded border ${
                        pub.status === 'PUBLISHED'
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                          : pub.status === 'PENDING'
                          ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30'
                          : 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/30'
                      }`}>
                        {pub.status}
                      </span>
                    )}

                    {isSuperFounder && (
                      <div className="flex items-center gap-1">
                        {pub.status !== 'HIDDEN' ? (
                          <button
                            onClick={() => handleFounderStatusChange(pub.id, 'HIDDEN')}
                            className="p-1 rounded bg-yellow-500/10 text-yellow-600 dark:text-yellow-400 text-[10px]"
                            title="Masquer (Fondateur)"
                          >
                            <EyeOff className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button
                            onClick={() => handleFounderStatusChange(pub.id, 'PUBLISHED')}
                            className="p-1 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px]"
                            title="Publier (Fondateur)"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Contenu textuel */}
                {pub.caption && (
                  <p className="text-xs text-gray-800 dark:text-gray-200 leading-relaxed whitespace-pre-line font-normal">
                    {pub.caption}
                  </p>
                )}

                {/* Média : Photo avec loading lazy et zoom */}
                {pub.mediaUrl && pub.mediaType === 'PHOTO' && (
                  <div 
                    onClick={() => {
                      setZoomImageUrl(pub.mediaUrl!);
                      setZoomMediaType('PHOTO');
                    }}
                    className="relative rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-black/40 cursor-pointer group"
                  >
                    <img
                      src={pub.mediaUrl}
                      alt="Illustration citoyenne"
                      className="w-full max-h-72 object-cover group-hover:scale-[1.01] transition-transform duration-200"
                      onError={(e) => {
                        console.warn('Image loading error:', pub.mediaUrl);
                        e.currentTarget.onerror = null;
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                    <div className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-black/70 text-white text-[10px] flex items-center gap-1">
                      <Maximize2 className="w-3 h-3" />
                      <span>Agrandir</span>
                    </div>
                  </div>
                )}

                {/* Média : Vidéo avec adaptation identique aux photos */}
                {pub.mediaUrl && pub.mediaType === 'VIDEO' && (
                  <div 
                    onClick={() => {
                      setZoomImageUrl(pub.mediaUrl!);
                      setZoomMediaType('VIDEO');
                    }}
                    className="relative rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-black/40 cursor-pointer group"
                  >
                    <video
                      src={pub.mediaUrl}
                      preload="metadata"
                      playsInline
                      muted
                      onError={(e) => console.warn('[VIDEO] Error loading video stream:', pub.mediaUrl, e)}
                      onLoadedMetadata={() => console.log('[VIDEO] Metadata loaded:', pub.mediaUrl)}
                      className="w-full max-h-72 object-cover pointer-events-none group-hover:scale-[1.01] transition-transform duration-200 bg-black"
                    />
                    <div className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-black/70 text-white text-[10px] flex items-center gap-1">
                      <Maximize2 className="w-3 h-3" />
                      <span>Agrandir</span>
                    </div>
                  </div>
                )}

                {/* Badge d'urgence liée */}
                {pub.emergencyEventId && (
                  <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-[11px] flex items-center gap-2">
                    <span className="text-base">🚨</span>
                    <span className="font-bold truncate">
                      Lié à la vigilance : {pub.emergencyTitle || 'Alerte active'}
                    </span>
                  </div>
                )}

                {/* Localisation */}
                {hasLocation && pub.location?.addressName && (
                  <div className="flex items-center gap-1.5 text-[11px] text-gray-600 dark:text-gray-400">
                    <MapPin className="w-3.5 h-3.5 text-amber-700 dark:text-[#D4AF37] shrink-0" />
                    <span className="truncate">{pub.location.addressName}</span>
                  </div>
                )}

                {/* -------------------------------------------------- */}
                {/* BARRE D'ACTIONS COMPLÈTE                           */}
                {/* ❤️ J'aime • 💬 Commenter • ↗️ Partager • 🔖 Favoris */}
                {/* + 📍 Carte • 🗑️ Supprimer                          */}
                {/* -------------------------------------------------- */}
                <div className="pt-2 border-t border-gray-200 dark:border-gray-800 flex items-center justify-between gap-1 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {/* 👍 Soutien par pouce */}
                    <button
                      type="button"
                      id={`pub-like-btn-${pub.id}`}
                      onClick={() => handleToggleLike(pub.id)}
                      className={`flex items-center gap-1.5 text-xs font-bold px-2.5 py-1.5 rounded-xl transition-all min-h-[44px] ${
                        isLiked
                          ? 'bg-emerald-500/20 border border-emerald-500 text-emerald-400 dark:text-emerald-300 font-extrabold'
                          : 'bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 border border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-300 hover:border-emerald-500/50'
                      }`}
                      title={isLiked ? "Retirer mon soutien" : "Soutenir avec un pouce"}
                    >
                      <ThumbsUp className={`w-4 h-4 ${isLiked ? 'fill-current text-emerald-500' : ''}`} />
                      <span>{pub.likesCount || 0}</span>
                    </button>

                    {/* 💬 COMMENTER (Ouvre la bottom-sheet dédiée) — compteur live via sous-collection Firestore */}
                    <CommentButton
                      pubId={pub.id}
                      onClick={() => setCommentModalPub(pub)}
                      initialCount={commentsCount}
                      id={`pub-comment-btn-${pub.id}`}
                    />

                    {/* ↗️ PARTAGER */}
                    <button
                      type="button"
                      id={`pub-share-btn-${pub.id}`}
                      onClick={() => handleShare(pub)}
                      className="p-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 border border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-300 hover:text-[#D4AF37] transition-all min-h-[44px] min-w-[44px] flex items-center justify-center"
                      title="Partager cette publication"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>

                    {/* 🔖 ENREGISTRER (FAVORIS) */}
                    <button
                      type="button"
                      id={`pub-save-btn-${pub.id}`}
                      onClick={() => handleToggleSave(pub.id)}
                      className={`p-2.5 rounded-xl border transition-all min-h-[44px] min-w-[44px] flex items-center justify-center ${
                        isSaved
                          ? 'bg-[#D4AF37]/20 border-[#D4AF37]/40 text-amber-800 dark:text-[#D4AF37]'
                          : 'bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
                      }`}
                      title={isSaved ? 'Retirer des favoris' : 'Enregistrer'}
                    >
                      <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current text-[#D4AF37]' : ''}`} />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {/* 📍 VOIR SUR LA CARTE */}
                    {hasLocation && onOpenMap && (
                      <button
                        type="button"
                        id={`pub-map-btn-${pub.id}`}
                        onClick={() => {
                          onOpenMap({
                            lat: pubLat!,
                            lng: pubLng!,
                            latitude: pubLat!,
                            longitude: pubLng!,
                            addressName: pub.location?.addressName || 'Localisation Publication',
                            city: pub.location?.city || selectedCity.name,
                            district: pub.location?.district || selectedCity.name
                          }, pub.id);
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 border border-gray-200 dark:border-white/10 text-amber-800 dark:text-[#D4AF37] text-xs font-bold flex items-center gap-1 min-h-[44px] active:scale-95 transition-all"
                        title="Localiser sur la carte"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        <span>Carte</span>
                      </button>
                    )}

                    {/* ⚠️ SIGNALER */}
                    <button
                      type="button"
                      id={`pub-report-btn-${pub.id}`}
                      onClick={() => handleOpenReportModal(pub.id)}
                      disabled={hasReported}
                      className={`text-[10px] font-bold px-2 py-1.5 rounded-xl transition-all min-h-[44px] flex items-center ${
                        hasReported
                          ? 'text-gray-400 cursor-not-allowed'
                          : 'text-gray-500 hover:text-amber-600 dark:text-gray-400 dark:hover:text-amber-400'
                      }`}
                      title="Signaler ce contenu"
                    >
                      {hasReported ? 'Signalé' : 'Signaler'}
                    </button>

                    {/* 🗑️ SUPPRIMER (Strictement auteur ou Fondateur) */}
                    {canDelete && (
                      <button
                        type="button"
                        id={`pub-delete-btn-${pub.id}`}
                        onClick={() => handleDelete(pub.id)}
                        className="p-2.5 rounded-xl text-red-500 hover:bg-red-500/10 transition-all min-h-[44px] min-w-[44px] flex items-center justify-center"
                        title="Supprimer la publication"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    ))
  )}
</div>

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
                <p className="text-xs text-gray-600 dark:text-gray-300">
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
                      className="flex items-center gap-2 p-2.5 rounded-xl border border-gray-200 dark:border-gray-800 hover:border-[#D4AF37]/50 cursor-pointer text-xs text-gray-800 dark:text-gray-200"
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
                    className="py-2.5 px-3 rounded-xl bg-gray-100 dark:bg-white/5 border border-gray-300 dark:border-white/10 text-xs font-bold text-gray-800 dark:text-gray-200"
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

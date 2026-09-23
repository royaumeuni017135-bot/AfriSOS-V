import React, { useState, useEffect, useRef, useMemo } from 'react';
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
  FileText,
  Compass
} from 'lucide-react';
import { 
  CitizenPublication, 
  CitizenPublicationLocation,
  CitizenPublicationMediaType, 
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
import { filterPublicationsForCity } from '../../data/locations';
import { MediaUploadService } from '../../services/MediaUploadService';

interface PublicationsViewProps {
  user: SentinelleUser;
  selectedCity: CityPreset;
  incidents?: Incident[];
  focusedPublicationId?: string | null;
  onBack: () => void;
  onOpenSOS?: () => void;
  onOpenMap?: (location?: CitizenPublicationLocation, publicationId?: string) => void;
}

type FeedFilter = 'ALL' | 'PHOTOS' | 'VIDEOS' | 'SAVED' | 'EMERGENCIES';

export const PublicationsView: React.FC<PublicationsViewProps> = ({
  user,
  selectedCity,
  incidents = [],
  focusedPublicationId,
  onBack,
  onOpenSOS,
  onOpenMap
}) => {
  // Publications en temps réel
  const [publications, setPublications] = useState<CitizenPublication[]>([]);
  const [filter, setFilter] = useState<FeedFilter>('ALL');

  // Identifiants des publications sauvegardées en local
  const [savedIds, setSavedIds] = useState<string[]>(() => {
    return PublicationService.getSavedPublicationIds(user.id);
  });

  // Gestion du compositeur compact Android-first (PHOTO ou VIDÉO uniquement)
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [composerMediaType, setComposerMediaType] = useState<'PHOTO' | 'VIDEO'>('PHOTO');
  const [caption, setCaption] = useState('');
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [mediaSourcePicker, setMediaSourcePicker] = useState<'PHOTO' | 'VIDEO' | null>(null);

  // Localisation de la publication
  const [isLocating, setIsLocating] = useState(false);
  const [gpsErrorMsg, setGpsErrorMsg] = useState<string | null>(null);
  const [isMapPickerOpen, setIsMapPickerOpen] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState<CitizenPublicationLocation>({
    city: selectedCity.name,
    district: selectedCity.districts?.[0] || selectedCity.name,
    zone: selectedCity.name,
    addressName: selectedCity.districts?.[0] ? `${selectedCity.districts[0]}, ${selectedCity.name}` : selectedCity.name,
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

  // État des commentaires ouverts par publication (pubId -> boolean)
  const [openCommentsPubId, setOpenCommentsPubId] = useState<string | null>(null);
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [isPostingComment, setIsPostingComment] = useState(false);

  // Modale de signalement
  const [reportingPubId, setReportingPubId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('Contenu trompeur ou fausse information');
  const [reportSuccessMsg, setReportSuccessMsg] = useState<string | null>(null);

  // Modale d'agrandissement d'image
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);

  // Notification Toast éphémère
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Références d'input fichier pour photo et vidéo (Galerie et Caméra)
  const photoGalleryInputRef = useRef<HTMLInputElement>(null);
  const photoCameraInputRef = useRef<HTMLInputElement>(null);
  const videoGalleryInputRef = useRef<HTMLInputElement>(null);
  const videoCameraInputRef = useRef<HTMLInputElement>(null);
  const videoBlobUrlRef = useRef<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const isSuperFounder = useMemo(() => {
    return PublicationService.isFounder(user.email);
  }, [user.email]);

  // Souscription aux publications
  useEffect(() => {
    const loadPublications = () => {
      const allowed = PublicationService.getPublicationsForUser(user.id, user.email);
      setPublications(allowed);
    };

    loadPublications();

    const unsubscribe = PublicationRepository.subscribe(() => {
      loadPublications();
    });

    return () => unsubscribe();
  }, [user.id, user.email]);

  // Mise à jour de la localisation par défaut lors d'un changement de métropole
  useEffect(() => {
    setSelectedLocation({
      city: selectedCity.name,
      district: selectedCity.districts?.[0] || selectedCity.name,
      zone: selectedCity.name,
      addressName: selectedCity.districts?.[0] ? `${selectedCity.districts[0]}, ${selectedCity.name}` : selectedCity.name,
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

  // Sélection de photo (galerie ou caméra)
  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 15 * 1024 * 1024) {
      setSubmitError('La photo dépasse la limite autorisée de 15 Mo.');
      return;
    }

    setSubmitError(null);
    setComposerMediaType('PHOTO');
    setSelectedMediaFile(file);
    setIsComposerOpen(true);

    // Nettoyer l'ancienne vidéo éventuelle
    if (videoBlobUrlRef.current) {
      URL.revokeObjectURL(videoBlobUrlRef.current);
      videoBlobUrlRef.current = null;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setMediaPreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  // Sélection de vidéo (galerie ou caméra)
  const handleVideoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 50 * 1024 * 1024) {
      setSubmitError('La vidéo dépasse la limite autorisée de 50 Mo.');
      return;
    }

    setSubmitError(null);
    setComposerMediaType('VIDEO');
    setSelectedMediaFile(file);
    setIsComposerOpen(true);

    // Nettoyer l'ancienne vidéo éventuelle
    if (videoBlobUrlRef.current) {
      URL.revokeObjectURL(videoBlobUrlRef.current);
    }

    const videoUrl = URL.createObjectURL(file);
    videoBlobUrlRef.current = videoUrl;
    setMediaPreview(videoUrl);
  };

  // Retirer le média actuellement sélectionné
  const removeMedia = () => {
    if (videoBlobUrlRef.current) {
      URL.revokeObjectURL(videoBlobUrlRef.current);
      videoBlobUrlRef.current = null;
    }
    setMediaPreview(null);
    setSelectedMediaFile(null);
    if (photoGalleryInputRef.current) photoGalleryInputRef.current.value = '';
    if (photoCameraInputRef.current) photoCameraInputRef.current.value = '';
    if (videoGalleryInputRef.current) videoGalleryInputRef.current.value = '';
    if (videoCameraInputRef.current) videoCameraInputRef.current.value = '';
  };

  // Annuler et fermer le compositeur
  const handleCancelComposer = () => {
    removeMedia();
    setCaption('');
    setIsComposerOpen(false);
    setSubmitError(null);
    setSubmitSuccess(false);
    setSelectedEmergencyId('');
    setSelectedMediaFile(null);
    setMediaSourcePicker(null);
    setGpsErrorMsg(null);
  };

  // 1. « Utiliser ma position » : Géolocalisation réelle du navigateur / appareil
  const handleUseDeviceLocation = () => {
    if (!navigator.geolocation) {
      setGpsErrorMsg('La géolocalisation n\'est pas supportée par cet appareil.');
      showToast('Géolocalisation indisponible.');
      return;
    }

    setIsLocating(true);
    setGpsErrorMsg(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setSelectedLocation({
          city: selectedCity.name,
          district: selectedCity.districts?.[0] || selectedCity.name,
          zone: selectedCity.name,
          addressName: `Position GPS (${lat.toFixed(4)}, ${lng.toFixed(4)}) • ${selectedCity.name}`,
          lat,
          lng,
          latitude: lat,
          longitude: lng,
          isGpsConfirmed: true
        });
        showToast('📍 Position GPS réelle verrouillée.');
      },
      (err) => {
        setIsLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsErrorMsg('Accès GPS refusé. Vous pouvez choisir manuellement sur la carte ci-dessous.');
          showToast('GPS refusé. Utilisez « Choisir sur la carte ».');
        } else {
          setGpsErrorMsg('Position GPS introuvable. Vous pouvez choisir sur la carte.');
          showToast('Position GPS inaccessible.');
        }
      },
      { timeout: 8000, enableHighAccuracy: true }
    );
  };

  // 2. « Choisir sur la carte » : confirmation depuis le modal Leaflet
  const handleConfirmMapLocation = (loc: CitizenPublicationLocation) => {
    setSelectedLocation(loc);
    setGpsErrorMsg(null);
    showToast(`📍 Position enregistrée : ${loc.addressName}`);
  };

  // Soumission de publication citoyenne (PHOTO ou VIDÉO obligatoire, texte facultatif)
  const handleSubmitPublication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    // VALIDATION STRICTE : PHOTO ou VIDÉO obligatoire, texte seul strictement interdit
    if (!mediaPreview && !selectedMediaFile) {
      setSubmitError('Une photo ou une vidéo est obligatoire. Sélectionnez un média pour publier.');
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    const linkedIncident = incidents.find(i => i.id === selectedEmergencyId);

    try {
      let finalMediaUrl = mediaPreview || '';

      // Real direct upload to Cloudflare R2 if file is selected
      if (selectedMediaFile) {
        const folder = composerMediaType === 'VIDEO' ? 'publications/videos' : 'publications/images';
        const uploadResult = await MediaUploadService.uploadFile(selectedMediaFile, folder);

        if (!uploadResult.success || !uploadResult.mediaUrl) {
          setIsSubmitting(false);
          setSubmitError(uploadResult.error || 'Erreur lors du transfert sécurisé vers Cloudflare R2.');
          return;
        }

        finalMediaUrl = uploadResult.mediaUrl;
      }

      const res = PublicationService.createPublication({
        authorId: user.id,
        authorName: user.name,
        authorAvatar: user.avatar,
        authorLevel: user.level,
        caption: caption.trim(), // Facultatif !
        mediaType: composerMediaType,
        mediaUrl: finalMediaUrl,
        location: {
          city: selectedLocation.city || selectedCity.name,
          district: selectedLocation.district || selectedCity.districts?.[0] || selectedCity.name,
          zone: selectedLocation.zone || selectedCity.name,
          addressName: selectedLocation.addressName || selectedCity.name,
          lat: selectedLocation.lat ?? selectedLocation.latitude,
          lng: selectedLocation.lng ?? selectedLocation.longitude,
          latitude: selectedLocation.latitude ?? selectedLocation.lat,
          longitude: selectedLocation.longitude ?? selectedLocation.lng,
          isGpsConfirmed: selectedLocation.isGpsConfirmed
        },
        emergencyEventId: linkedIncident?.id,
        emergencyTitle: linkedIncident?.title
      });

      if (!res.success) {
        setIsSubmitting(false);
        setSubmitError(res.error || 'Erreur lors de la publication.');
        return;
      }

      setIsSubmitting(false);
      setSubmitSuccess(true);
      showToast('Publication partagée avec succès !');

      // Réinitialisation complète du compositeur
      setTimeout(() => {
        handleCancelComposer();
      }, 900);

    } catch (err: any) {
      setIsSubmitting(false);
      setSubmitError(err.message || 'Une erreur inattendue est survenue.');
    }
  };

  // 1. Commenter : bascule de la section de commentaires
  const toggleComments = (pubId: string) => {
    setOpenCommentsPubId(prev => (prev === pubId ? null : pubId));
  };

  // 2. Ajout de commentaire réel
  const handleAddComment = (pubId: string) => {
    const text = (commentInputs[pubId] || '').trim();
    if (!text || isPostingComment) return;

    setIsPostingComment(true);
    const res = PublicationService.addComment(
      pubId,
      {
        id: user.id,
        name: user.name,
        avatar: user.avatar,
        level: user.level
      },
      text
    );

    setIsPostingComment(false);

    if (res.success) {
      setCommentInputs(prev => ({ ...prev, [pubId]: '' }));
      showToast('Commentaire publié.');
    } else {
      showToast(res.error || 'Erreur lors de l\'envoi du commentaire.');
    }
  };

  // 3. Partager avec le partage natif ou copie clipboard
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
        // Ignorer l'annulation de la boîte de dialogue native
      }
    } else {
      try {
        await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
        showToast('Lien de la publication copié dans le presse-papier.');
      } catch {
        showToast('Partage indisponible sur ce navigateur.');
      }
    }
  };

  // 4. Enregistrer : persistance locale réelle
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

  // 5. Signaler
  const handleOpenReportModal = (pubId: string) => {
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
      }, 1600);
    } else {
      showToast(res.error || 'Erreur lors du signalement.');
      setReportingPubId(null);
    }
  };

  // 6. Supprimer (auteur ou Fondateur)
  const handleDelete = (pubId: string) => {
    if (!window.confirm('Voulez-vous supprimer définitivement cette publication ?')) {
      return;
    }

    const res = PublicationService.deletePublication(pubId, user.id, user.email);
    if (res.success) {
      showToast('Publication supprimée.');
    } else {
      showToast(res.error || 'Suppression impossible.');
    }
  };

  // 7. Modération Fondateur
  const handleFounderStatusChange = (pubId: string, status: CitizenPublicationStatus) => {
    PublicationService.setPublicationStatus(pubId, status, user.email);
    showToast(`Statut mis à jour : ${status}`);
  };

  // Synchronisation de la localisation par défaut avec le territoire sélectionné
  useEffect(() => {
    setSelectedLocation({
      city: selectedCity.name,
      district: selectedCity.districts?.[0] || selectedCity.name,
      zone: selectedCity.name,
      addressName: selectedCity.districts?.[0] ? `${selectedCity.districts[0]}, ${selectedCity.name}` : selectedCity.name,
      lat: selectedCity.lat,
      lng: selectedCity.lng,
      latitude: selectedCity.lat,
      longitude: selectedCity.lng,
      isGpsConfirmed: false
    });
  }, [selectedCity]);

  // 8. Filtrage territorial et ordonnancement chronologique strict
  const filteredAndSortedPublications = useMemo(() => {
    // Les publications enregistrées (favoris) sont personnelles, les autres sont filtrées par territoire
    const scopedPubs = filter === 'SAVED' 
      ? publications 
      : filterPublicationsForCity(publications, selectedCity);

    const filtered = scopedPubs.filter(p => {
      if (filter === 'PHOTOS') return p.mediaType === 'PHOTO';
      if (filter === 'VIDEOS') return p.mediaType === 'VIDEO';
      if (filter === 'SAVED') return savedIds.includes(p.id);
      if (filter === 'EMERGENCIES') return Boolean(p.emergencyEventId);
      return true;
    });

    // Tri par priorité temporelle réelle (1. récente, 2. active/urgente, 3. plus ancienne)
    return filtered.sort((a, b) => {
      const isEmA = Boolean(a.emergencyEventId);
      const isEmB = Boolean(b.emergencyEventId);
      const timeA = new Date(a.createdAt).getTime() || 0;
      const timeB = new Date(b.createdAt).getTime() || 0;
      const now = Date.now();

      // Urgences actives récentes (< 24h) en tête
      if (isEmA && !isEmB && (now - timeA) < 24 * 3600 * 1000) return -1;
      if (isEmB && !isEmA && (now - timeB) < 24 * 3600 * 1000) return 1;

      // Décroissant strict par timestamp
      return timeB - timeA;
    });
  }, [publications, filter, savedIds, selectedCity]);

  // Compteurs réels exacts sans chiffres artificiels pour le territoire actif
  const counts = useMemo(() => {
    const cityPubs = filterPublicationsForCity(publications, selectedCity);
    return {
      all: cityPubs.length,
      photos: cityPubs.filter(p => p.mediaType === 'PHOTO').length,
      videos: cityPubs.filter(p => p.mediaType === 'VIDEO').length,
      saved: publications.filter(p => savedIds.includes(p.id)).length,
      emergencies: cityPubs.filter(p => Boolean(p.emergencyEventId)).length
    };
  }, [publications, savedIds, selectedCity]);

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
      <header className="flex items-center justify-between gap-3 border-b border-gray-800/80 light:border-[#E5E0D5] pb-3" id="publications-header">
        <div className="flex items-center gap-2.5 min-w-0">
          <AndroidBackButton onClick={onBack} label="Retour" />
          <div className="min-w-0">
            <h1 className="text-sm font-black text-[#171513] dark:text-white font-serif truncate">
              Publications citoyennes
            </h1>
            <p className="text-[10px] text-gray-400 light:text-[#6B6661] truncate">
              Fil d'information & témoignages • {selectedCity.name}
            </p>
          </div>
        </div>

        {/* Bouton SOS d'urgence distinct */}
        {onOpenSOS && (
          <button
            id="publications-sos-button"
            onClick={onOpenSOS}
            className="px-3 py-1.5 rounded-xl bg-red-600 text-white font-serif font-black text-[11px] shadow-sm hover:bg-red-700 active:scale-95 transition-all shrink-0 min-h-[44px] flex items-center gap-1.5"
            title="SOS d'Urgence Immédiate"
          >
            <span>🚨</span>
            <span>SOS</span>
          </button>
        )}
      </header>

      {/* -------------------------------------------------- */}
      {/* DISTINCTION EXPLICITE PUBLICATION VS SOS          */}
      {/* -------------------------------------------------- */}
      <section 
        id="publications-distinction-banner"
        className="p-3 rounded-2xl bg-[#D4AF37]/10 light:bg-[#D4AF37]/15 border border-[#D4AF37]/30 text-xs flex items-start gap-2.5"
      >
        <AlertCircle className="w-4 h-4 text-[#D4AF37] light:text-[#A98720] shrink-0 mt-0.5" />
        <div className="text-[11px] text-gray-300 light:text-[#171513] leading-relaxed">
          <span className="font-bold text-[#D4AF37] light:text-[#A98720]">Information & Témoignage : </span>
          Ce fil sert à partager observations, conditions routières et événements locaux. Une publication citoyenne <strong className="text-white light:text-black">n'est pas un SOS</strong>. En cas de détresse vitale immédiate, utilisez le bouton 🚨 SOS.
        </div>
      </section>

      {/* -------------------------------------------------- */}
      {/* 2. ZONE COMPACTE DE CRÉATION CITOYENNE (PHOTO/VIDÉO)*/}
      {/* -------------------------------------------------- */}
      <section 
        id="publications-creator-card"
        className="p-3.5 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/90 light:border-[#E5E0D5] shadow-sm space-y-3"
      >
        {/* Titre explicite */}
        <div className="flex items-center justify-between px-0.5">
          <div className="flex items-center gap-2">
            <span className="text-base">📸</span>
            <h2 className="text-xs font-black uppercase text-[#171513] dark:text-white tracking-wide">
              Créer une publication
            </h2>
          </div>
          <span className="text-[10px] text-gray-400 light:text-[#6B6661] font-medium">
            Photo ou Vidéo obligatoire
          </span>
        </div>

        {/* Inputs de fichiers cachés (Galerie & Caméra native) */}
        <input
          type="file"
          ref={photoGalleryInputRef}
          onChange={handlePhotoSelect}
          accept="image/*"
          className="hidden"
          id="photo-gallery-input"
        />
        <input
          type="file"
          ref={photoCameraInputRef}
          onChange={handlePhotoSelect}
          accept="image/*"
          capture="environment"
          className="hidden"
          id="photo-camera-input"
        />
        <input
          type="file"
          ref={videoGalleryInputRef}
          onChange={handleVideoSelect}
          accept="video/*"
          className="hidden"
          id="video-gallery-input"
        />
        <input
          type="file"
          ref={videoCameraInputRef}
          onChange={handleVideoSelect}
          accept="video/*"
          capture="environment"
          className="hidden"
          id="video-camera-input"
        />

        {/* SÉLECTEUR ANDROID-FIRST : UNIQUEMENT DEUX CHOIX (PHOTO / VIDÉO) */}
        <div className="grid grid-cols-2 gap-2">
          {/* 1. CHOIX PHOTO */}
          <button
            type="button"
            id="publications-btn-choice-photo"
            onClick={() => handleOpenComposer('PHOTO', 'DIRECT')}
            className={`py-3 px-3 rounded-2xl border text-xs font-black flex items-center justify-center gap-2 transition-all min-h-[48px] active:scale-95 ${
              composerMediaType === 'PHOTO' && isComposerOpen
                ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-white light:text-black shadow-sm'
                : 'bg-white/5 light:bg-[#FAF7F0] border-white/10 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 text-gray-200 light:text-[#171513]'
            }`}
          >
            <Camera className="w-5 h-5 text-emerald-400 shrink-0" />
            <span className="text-xs font-bold">📷 Photo</span>
          </button>

          {/* 2. CHOIX VIDÉO */}
          <button
            type="button"
            id="publications-btn-choice-video"
            onClick={() => handleOpenComposer('VIDEO', 'DIRECT')}
            className={`py-3 px-3 rounded-2xl border text-xs font-black flex items-center justify-center gap-2 transition-all min-h-[48px] active:scale-95 ${
              composerMediaType === 'VIDEO' && isComposerOpen
                ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-white light:text-black shadow-sm'
                : 'bg-white/5 light:bg-[#FAF7F0] border-white/10 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 text-gray-200 light:text-[#171513]'
            }`}
          >
            <Video className="w-5 h-5 text-cyan-400 shrink-0" />
            <span className="text-xs font-bold">🎥 Vidéo</span>
          </button>
        </div>

        {/* Accès direct Caméra / Galerie rapide si le compositeur est ouvert mais sans média */}
        {isComposerOpen && !mediaPreview && (
          <div className="p-3 rounded-2xl bg-white/5 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] space-y-2 animate-in fade-in duration-150">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-gray-300 light:text-[#171513]">
                Sélection {composerMediaType === 'PHOTO' ? 'Photo' : 'Vidéo'} :
              </span>
              <button
                type="button"
                onClick={handleCancelComposer}
                className="text-[10px] text-gray-400 hover:text-white"
              >
                Annuler
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleOpenComposer(composerMediaType, 'CAMERA')}
                className="py-2.5 px-2 rounded-xl bg-black/40 light:bg-white border border-gray-800 light:border-[#E5E0D5] text-[11px] font-bold text-white light:text-black flex items-center justify-center gap-1.5 min-h-[44px] active:scale-95"
              >
                <span>{composerMediaType === 'PHOTO' ? '📸' : '📹'}</span>
                <span>Prendre {composerMediaType === 'PHOTO' ? 'Photo' : 'Vidéo'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenComposer(composerMediaType, 'GALLERY')}
                className="py-2.5 px-2 rounded-xl bg-black/40 light:bg-white border border-gray-800 light:border-[#E5E0D5] text-[11px] font-bold text-white light:text-black flex items-center justify-center gap-1.5 min-h-[44px] active:scale-95"
              >
                <span>{composerMediaType === 'PHOTO' ? '🖼️' : '🎞️'}</span>
                <span>Ouvrir Galerie</span>
              </button>
            </div>
          </div>
        )}

        {/* COMPOSITEUR COMPLET LORSQU'UN MÉDIA EST SÉLECTIONNÉ (ZÉRO ESPACE VIDE) */}
        {mediaPreview && (
          <form 
            onSubmit={handleSubmitPublication} 
            id="publications-composer-form"
            className="pt-2 space-y-3 animate-in fade-in duration-150"
          >
            {/* 1. APERÇU RÉEL DU MÉDIA AVEC COMMANDES */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-0.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] flex items-center gap-1">
                  {composerMediaType === 'PHOTO' ? '📷 Aperçu Photo' : '🎥 Aperçu Vidéo'}
                </span>
                
                {/* Actions sur le média : Remplacer / Retirer */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleOpenComposer(composerMediaType, 'DIRECT')}
                    className="px-2.5 py-1 rounded-lg bg-white/10 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] text-[10px] font-bold text-gray-200 light:text-black hover:text-white flex items-center gap-1 min-h-[36px]"
                    title="Remplacer le média"
                  >
                    <span>🔄</span>
                    <span>Remplacer</span>
                  </button>

                  <button
                    type="button"
                    onClick={removeMedia}
                    className="px-2.5 py-1 rounded-lg bg-red-600/20 text-red-400 hover:bg-red-600 hover:text-white border border-red-500/30 text-[10px] font-bold flex items-center gap-1 min-h-[36px] transition-colors"
                    title="Retirer ce média"
                  >
                    <span>🗑️</span>
                    <span>Retirer</span>
                  </button>
                </div>
              </div>

              {/* Conteneur d'aperçu réel */}
              <div className="relative rounded-2xl overflow-hidden border border-gray-800 light:border-[#E5E0D5] bg-black max-h-64 flex items-center justify-center">
                {composerMediaType === 'PHOTO' ? (
                  <img
                    src={mediaPreview}
                    alt="Aperçu du média"
                    className="w-full max-h-60 object-contain mx-auto"
                  />
                ) : (
                  <video
                    src={mediaPreview}
                    controls
                    playsInline
                    preload="metadata"
                    className="w-full max-h-60 mx-auto bg-black"
                  />
                )}
              </div>
            </div>

            {/* 2. CHAMP DE TEXTE FACULTATIF SOUS LE MÉDIA */}
            <div className="space-y-1">
              <div className="flex items-center justify-between px-0.5">
                <label 
                  htmlFor="publications-composer-textarea"
                  className="text-[10px] font-mono font-bold uppercase text-gray-400 light:text-[#6B6661]"
                >
                  Description (facultative)
                </label>
                <span className="text-[10px] text-gray-500 font-mono">
                  {caption.length}/600
                </span>
              </div>
              <textarea
                ref={textareaRef}
                id="publications-composer-textarea"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Écrire une description... (facultatif)"
                rows={3}
                maxLength={600}
                className="w-full p-3 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-xs text-[#171513] dark:text-white placeholder-gray-500 focus:border-[#D4AF37] outline-none resize-none leading-relaxed transition-all"
              />
            </div>

            {/* 3. LOCALISATION (EXACTEMENT 2 CHOIX : « Utiliser ma position » & « Choisir sur la carte ») */}
            <div className="space-y-2 pt-2 border-t border-gray-800/80 light:border-[#E5E0D5]">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-gray-300 light:text-[#171513] flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Localisation territoriale</span>
                </span>
                <span className="text-[10px] text-gray-400 font-mono">
                  {selectedLocation.isGpsConfirmed ? '🟢 GPS Verrouillé' : '📍 Point défini'}
                </span>
              </div>

              {/* Les 2 boutons stricts de sélection de position */}
              <div className="grid grid-cols-2 gap-2">
                {/* 1. Utiliser ma position (GPS natif) */}
                <button
                  type="button"
                  id="publications-btn-use-gps"
                  onClick={handleUseDeviceLocation}
                  disabled={isLocating}
                  className="py-2.5 px-3 rounded-2xl bg-white/5 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] hover:border-[#D4AF37]/60 text-xs font-bold text-gray-200 light:text-[#171513] flex items-center justify-center gap-1.5 transition-all active:scale-95 min-h-[44px]"
                  title="Utiliser la géolocalisation native du navigateur"
                >
                  <Navigation className={`w-3.5 h-3.5 text-emerald-400 ${isLocating ? 'animate-spin' : ''}`} />
                  <span className="text-[11px] font-bold">{isLocating ? 'Recherche GPS...' : 'Utiliser ma position'}</span>
                </button>

                {/* 2. Choisir sur la carte (Modal Leaflet interactif) */}
                <button
                  type="button"
                  id="publications-btn-pick-map"
                  onClick={() => setIsMapPickerOpen(true)}
                  className="py-2.5 px-3 rounded-2xl bg-white/5 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] hover:border-[#D4AF37]/60 text-xs font-bold text-gray-200 light:text-[#171513] flex items-center justify-center gap-1.5 transition-all active:scale-95 min-h-[44px]"
                  title="Ouvrir la carte pour pointer manuellement la position"
                >
                  <Compass className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span className="text-[11px] font-bold">Choisir sur la carte</span>
                </button>
              </div>

              {/* Message d'explication si le GPS est refusé */}
              {gpsErrorMsg && (
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 light:text-amber-800 text-[11px] flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
                  <span>{gpsErrorMsg}</span>
                </div>
              )}

              {/* Récapitulatif du lieu sélectionné avec latitude/longitude */}
              <div className="p-2.5 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-[11px] space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white light:text-black truncate">
                    {selectedLocation.addressName || selectedLocation.city}
                  </span>
                  <span className="font-mono text-[10px] text-[#D4AF37] light:text-[#A98720] shrink-0">
                    {typeof selectedLocation.lat === 'number' ? `${selectedLocation.lat.toFixed(4)}, ${selectedLocation.lng.toFixed(4)}` : ''}
                  </span>
                </div>
              </div>
            </div>

            {/* Association facultative à un incident */}
            {incidents.length > 0 && (
              <div className="space-y-1 pt-1 border-t border-gray-800/80 light:border-[#E5E0D5]">
                <span className="text-[10px] font-bold text-gray-300 light:text-[#171513] block">
                  Lier à un incident en cours (facultatif)
                </span>
                <select
                  value={selectedEmergencyId}
                  onChange={(e) => setSelectedEmergencyId(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-xs text-[#171513] dark:text-white outline-none focus:border-[#D4AF37]"
                >
                  <option value="">-- Aucun incident associé --</option>
                  {incidents.map(inc => (
                    <option key={inc.id} value={inc.id}>
                      {inc.title} ({inc.location.addressName})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Message d'erreur */}
            {submitError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            {/* Message de succès */}
            {submitSuccess && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs flex items-center gap-2">
                <Check className="w-4 h-4 shrink-0" />
                <span>Publication enregistrée dans le fil communautaire !</span>
              </div>
            )}

            {/* 4. BOUTONS D'ACTION : [ Annuler ]   [ Publier ] */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                id="publications-composer-cancel-btn"
                onClick={handleCancelComposer}
                className="py-3 px-4 rounded-2xl bg-white/5 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] hover:bg-white/10 text-gray-300 light:text-[#171513] font-bold text-xs transition-all active:scale-[0.98] min-h-[44px] flex items-center justify-center gap-1.5"
              >
                <X className="w-4 h-4" />
                <span>Annuler</span>
              </button>

              <button
                type="submit"
                id="publications-composer-submit-btn"
                disabled={!mediaPreview || isSubmitting || submitSuccess}
                className="py-3 px-4 rounded-2xl bg-[#D4AF37] hover:bg-[#E6C65A] text-black font-black text-xs shadow-md transition-all active:scale-[0.98] disabled:opacity-40 disabled:pointer-events-none flex items-center justify-center gap-2 min-h-[44px]"
              >
                {isSubmitting ? (
                  <>
                    <span className="animate-spin text-sm">⏳</span>
                    <span>Publication...</span>
                  </>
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
      </section>

      {/* -------------------------------------------------- */}
      {/* 3. FILTRES COMPACTS ANDROID-FIRST                  */}
      {/* -------------------------------------------------- */}
      <section className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1" id="publications-filters">
        <button
          onClick={() => setFilter('ALL')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all min-h-[44px] flex items-center gap-1.5 ${
            filter === 'ALL'
              ? 'bg-[#D4AF37] text-black shadow-sm'
              : 'bg-[#0A0A0A] light:bg-[#FAF7F0] text-gray-300 light:text-[#6B6661] border border-gray-800 light:border-[#E5E0D5]'
          }`}
        >
          <span>Tout ({counts.all})</span>
        </button>

        <button
          onClick={() => setFilter('PHOTOS')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all min-h-[44px] flex items-center gap-1.5 ${
            filter === 'PHOTOS'
              ? 'bg-[#D4AF37] text-black shadow-sm'
              : 'bg-[#0A0A0A] light:bg-[#FAF7F0] text-gray-300 light:text-[#6B6661] border border-gray-800 light:border-[#E5E0D5]'
          }`}
        >
          <Camera className="w-3.5 h-3.5" />
          <span>Photos ({counts.photos})</span>
        </button>

        <button
          onClick={() => setFilter('VIDEOS')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all min-h-[44px] flex items-center gap-1.5 ${
            filter === 'VIDEOS'
              ? 'bg-[#D4AF37] text-black shadow-sm'
              : 'bg-[#0A0A0A] light:bg-[#FAF7F0] text-gray-300 light:text-[#6B6661] border border-gray-800 light:border-[#E5E0D5]'
          }`}
        >
          <Video className="w-3.5 h-3.5" />
          <span>Vidéos ({counts.videos})</span>
        </button>

        <button
          onClick={() => setFilter('SAVED')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all min-h-[44px] flex items-center gap-1.5 ${
            filter === 'SAVED'
              ? 'bg-[#D4AF37] text-black shadow-sm'
              : 'bg-[#0A0A0A] light:bg-[#FAF7F0] text-gray-300 light:text-[#6B6661] border border-gray-800 light:border-[#E5E0D5]'
          }`}
        >
          <Bookmark className="w-3.5 h-3.5" />
          <span>Enregistrés ({counts.saved})</span>
        </button>

        {counts.emergencies > 0 && (
          <button
            onClick={() => setFilter('EMERGENCIES')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all min-h-[44px] flex items-center gap-1.5 ${
              filter === 'EMERGENCIES'
                ? 'bg-[#D4AF37] text-black shadow-sm'
                : 'bg-[#0A0A0A] light:bg-[#FAF7F0] text-gray-300 light:text-[#6B6661] border border-gray-800 light:border-[#E5E0D5]'
            }`}
          >
            <span>🚨 Liées à une alerte ({counts.emergencies})</span>
          </button>
        )}
      </section>

      {/* -------------------------------------------------- */}
      {/* 4. FIL DES PUBLICATIONS (CARTES DE FIL SOCIAL)     */}
      {/* -------------------------------------------------- */}
      <section className="space-y-4" id="publications-feed-container">
        {filteredAndSortedPublications.length === 0 ? (
          <div className="p-6 rounded-3xl bg-[#0A0A0A] light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] text-center space-y-2">
            <span className="text-2xl block">📰</span>
            <h3 className="text-xs font-black text-[#171513] dark:text-white">
              {filter === 'SAVED' 
                ? 'Aucune publication enregistrée' 
                : 'Aucune publication disponible dans ce filtre'}
            </h3>
            <p className="text-[11px] text-gray-400 light:text-[#6B6661] max-w-xs mx-auto">
              {filter === 'SAVED'
                ? 'Utilisez l\'action Enregistrer (🔖) sous une publication pour la retrouver ici.'
                : `Partagez une information ou observation pour le secteur de ${selectedCity.name}.`
              }
            </p>
            {filter !== 'SAVED' && (
              <button
                type="button"
                onClick={() => handleOpenComposer('PHOTO')}
                className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D4AF37] text-black font-black text-xs min-h-[44px]"
              >
                <span>Créer une publication</span>
              </button>
            )}
          </div>
        ) : (
          filteredAndSortedPublications.map((pub) => {
            const isAuthor = pub.authorId === user.id;
            const canDelete = isAuthor || isSuperFounder;
            const isSaved = savedIds.includes(pub.id);
            const hasReported = (pub.reportedBy || []).includes(user.id);
            const commentsCount = pub.comments?.length || 0;
            const areCommentsOpen = openCommentsPubId === pub.id;
            
            const pubLat = Number(pub.location?.lat ?? pub.location?.latitude);
            const pubLng = Number(pub.location?.lng ?? pub.location?.longitude);
            const hasLocation = Boolean(
              pub.location && 
              !isNaN(pubLat) && 
              !isNaN(pubLng) && 
              pubLat !== 0 && 
              pubLng !== 0
            );

            return (
              <article
                key={pub.id}
                id={`pub-card-${pub.id}`}
                className="p-4 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/85 light:border-[#E5E0D5] shadow-sm space-y-3 transition-all"
              >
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
                        {pub.authorName.slice(0, 2).toUpperCase()}
                      </div>
                    )}

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-black text-[#171513] dark:text-white truncate">
                          {pub.authorName}
                        </span>
                        {pub.authorLevel && (
                          <span className="text-[9px] px-1.5 py-0.2 rounded-md bg-[#D4AF37]/10 text-[#D4AF37] light:text-[#A98720] font-bold truncate">
                            {pub.authorLevel}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 text-[10px] text-gray-400 light:text-[#6B6661] mt-0.5">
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

                  {/* Badge citoyen & outils modérateur */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase tracking-wider bg-white/5 light:bg-[#FAF7F0] text-gray-300 light:text-[#171513] border border-white/10 light:border-[#E5E0D5]">
                      {pub.mediaType === 'PHOTO' ? '📷 Photo' : pub.mediaType === 'VIDEO' ? '🎥 Vidéo' : '📢 Témoignage'}
                    </span>

                    {/* Statut spécial ou Fondateur */}
                    {(isSuperFounder || pub.status !== 'PUBLISHED') && (
                      <span className={`text-[9px] font-mono font-black px-1.5 py-0.2 rounded border ${
                        pub.status === 'PUBLISHED'
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                          : pub.status === 'PENDING'
                          ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                          : 'bg-red-500/10 text-red-400 border-red-500/30'
                      }`}>
                        {pub.status}
                      </span>
                    )}

                    {isSuperFounder && (
                      <div className="flex items-center gap-1">
                        {pub.status !== 'HIDDEN' ? (
                          <button
                            onClick={() => handleFounderStatusChange(pub.id, 'HIDDEN')}
                            className="p-1 rounded bg-yellow-500/10 text-yellow-400 hover:bg-yellow-500/20 text-[10px]"
                            title="Masquer (Fondateur)"
                          >
                            <EyeOff className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button
                            onClick={() => handleFounderStatusChange(pub.id, 'PUBLISHED')}
                            className="p-1 rounded bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 text-[10px]"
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
                  <p className="text-xs text-gray-200 light:text-[#171513] leading-relaxed whitespace-pre-line">
                    {pub.caption}
                  </p>
                )}

                {/* Média : Photo avec loading="lazy" et zoom */}
                {pub.mediaUrl && pub.mediaType === 'PHOTO' && (
                  <div 
                    onClick={() => setZoomImageUrl(pub.mediaUrl!)}
                    className="relative rounded-2xl overflow-hidden border border-gray-800/80 light:border-[#E5E0D5] bg-black/40 cursor-pointer group"
                  >
                    <img
                      src={pub.mediaUrl}
                      alt="Illustration citoyenne"
                      loading="lazy"
                      className="w-full max-h-72 object-cover group-hover:scale-[1.01] transition-transform duration-200"
                    />
                    <div className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-black/70 text-white text-[10px] flex items-center gap-1">
                      <Maximize2 className="w-3 h-3" />
                      <span>Agrandir</span>
                    </div>
                  </div>
                )}

                {/* Média : Vidéo avec preload="metadata" sans autoplay abusif */}
                {pub.mediaUrl && pub.mediaType === 'VIDEO' && (
                  <div className="rounded-2xl overflow-hidden border border-gray-800/80 light:border-[#E5E0D5] bg-black">
                    <video
                      src={pub.mediaUrl}
                      controls
                      playsInline
                      preload="metadata"
                      className="w-full max-h-72 rounded-2xl bg-black"
                    />
                  </div>
                )}

                {/* Badge d'urgence liée (si rattachée à un événement de sécurité ou signalement d'incident) */}
                {pub.incidentId ? (
                  <div className="p-3 rounded-2xl bg-red-500/10 light:bg-red-500/15 border border-red-500/30 text-red-500 light:text-red-800 text-[11px] flex flex-col gap-1 shadow-2xs">
                    <div className="flex items-center gap-1.5 font-black">
                      <ShieldAlert className="w-4 h-4 text-red-500" />
                      <span>⚠️ SIGNALEMENT D'INCIDENT CITOYEN</span>
                    </div>
                    <div className="text-[10px] text-gray-700 dark:text-gray-300 font-medium">
                      Type d'événement : <strong className="text-gray-900 dark:text-white font-extrabold uppercase">{pub.emergencyTitle || 'Incident'}</strong>
                    </div>
                  </div>
                ) : pub.emergencyEventId ? (
                  <div className="p-2 rounded-xl bg-amber-500/10 light:bg-amber-500/15 border border-amber-500/30 text-amber-400 light:text-amber-800 text-[11px] flex items-center gap-2">
                    <span>🚨</span>
                    <span className="font-bold truncate">
                      Lié à la vigilance : {pub.emergencyTitle || 'Alerte active'}
                    </span>
                  </div>
                ) : null}

                {/* Localisation précise */}
                {hasLocation && pub.location?.addressName ? (
                  <div className="flex items-center gap-1.5 text-[11px] text-gray-400 light:text-[#6B6661]">
                    <MapPin className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                    <span className="truncate">{pub.location.addressName}</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 text-[11px] text-red-500/80 light:text-red-700 font-mono italic">
                    <MapPin className="w-3.5 h-3.5 text-red-500/50 shrink-0" />
                    <span>⚠️ Localisation territoriale non disponible</span>
                  </div>
                )}

                {/* -------------------------------------------------- */}
                {/* 5. BARRE D'ACTIONS COMPLÈTE & RÉELLE               */}
                {/* 💬 Commenter • ↗️ Partager • 🔖 Enregistrer • ⚠️ Signaler */}
                {/* + 📍 Voir sur la carte (uniquement si localisé)    */}
                {/* -------------------------------------------------- */}
                <div className="pt-2 border-t border-gray-800/70 light:border-[#E5E0D5] flex items-center justify-between gap-1 flex-wrap">
                  <div className="flex items-center gap-1 flex-wrap">
                    {/* 💬 Commenter (affiche le compte réel uniquement si > 0) */}
                    <button
                      type="button"
                      id={`pub-comment-btn-${pub.id}`}
                      onClick={() => toggleComments(pub.id)}
                      className={`flex items-center gap-1.5 text-xs font-bold px-2.5 py-1.5 rounded-xl transition-all min-h-[44px] ${
                        areCommentsOpen
                          ? 'bg-[#D4AF37]/20 text-[#D4AF37] light:text-[#A98720] border border-[#D4AF37]/40'
                          : 'text-gray-300 light:text-[#4A453F] hover:bg-white/5 light:hover:bg-[#FAF7F0]'
                      }`}
                      title="Ouvrir les commentaires"
                    >
                      <MessageSquare className="w-4 h-4" />
                      <span>Commenter</span>
                      {commentsCount > 0 && (
                        <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-white/10 light:bg-[#E5E0D5]">
                          {commentsCount}
                        </span>
                      )}
                    </button>

                    {/* ↗️ Partager (sans faux compteur) */}
                    <button
                      type="button"
                      id={`pub-share-btn-${pub.id}`}
                      onClick={() => handleShare(pub)}
                      className="flex items-center gap-1.5 text-xs font-bold text-gray-300 light:text-[#4A453F] hover:text-[#D4AF37] px-2.5 py-1.5 rounded-xl hover:bg-white/5 light:hover:bg-[#FAF7F0] transition-all min-h-[44px]"
                      title="Partager cette publication"
                    >
                      <Share2 className="w-4 h-4" />
                      <span>Partager</span>
                    </button>

                    {/* 🔖 Enregistrer (stockage local pérenne réel) */}
                    <button
                      type="button"
                      id={`pub-save-btn-${pub.id}`}
                      onClick={() => handleToggleSave(pub.id)}
                      className={`flex items-center gap-1.5 text-xs font-bold px-2.5 py-1.5 rounded-xl transition-all min-h-[44px] ${
                        isSaved
                          ? 'text-[#D4AF37] light:text-[#A98720] bg-[#D4AF37]/15'
                          : 'text-gray-300 light:text-[#4A453F] hover:text-white light:hover:text-black hover:bg-white/5 light:hover:bg-[#FAF7F0]'
                      }`}
                      title={isSaved ? 'Retirer des enregistrés' : 'Enregistrer la publication'}
                    >
                      <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current text-[#D4AF37]' : ''}`} />
                      <span>{isSaved ? 'Enregistré' : 'Enregistrer'}</span>
                    </button>

                    {/* ⚠️ Signaler (modération réelle) */}
                    <button
                      type="button"
                      id={`pub-report-btn-${pub.id}`}
                      onClick={() => handleOpenReportModal(pub.id)}
                      disabled={hasReported}
                      className={`flex items-center gap-1 text-xs font-bold px-2 py-1.5 rounded-xl transition-all min-h-[44px] ${
                        hasReported
                          ? 'text-gray-500 cursor-not-allowed opacity-60'
                          : 'text-gray-400 light:text-[#6B6661] hover:text-amber-400 hover:bg-amber-500/10'
                      }`}
                      title="Signaler ce contenu"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>{hasReported ? 'Signalé' : 'Signaler'}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    {/* 📍 Voir sur la carte (uniquement si une localisation réelle existe) */}
                    {hasLocation && onOpenMap && (
                      <button
                        type="button"
                        id={`pub-map-btn-${pub.id}`}
                        onClick={() => {
                          onOpenMap({
                            lat: pubLat,
                            lng: pubLng,
                            latitude: pubLat,
                            longitude: pubLng,
                            addressName: pub.location?.addressName || 'Localisation Publication',
                            city: pub.location?.city || 'Abidjan',
                            district: pub.location?.district || 'Cocody'
                          }, pub.id);
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-white/5 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 text-[#D4AF37] light:text-[#A98720] text-xs font-bold flex items-center gap-1 min-h-[44px] active:scale-95 transition-all cursor-pointer"
                        title="Localiser sur la carte"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        <span>Carte</span>
                      </button>
                    )}

                    {/* Supprimer (auteur ou Fondateur) */}
                    {canDelete && (
                      <button
                        type="button"
                        id={`pub-delete-btn-${pub.id}`}
                        onClick={() => handleDelete(pub.id)}
                        className="p-2 rounded-xl text-red-400/80 hover:text-red-500 hover:bg-red-500/10 transition-all min-h-[44px] min-w-[44px] flex items-center justify-center"
                        title="Supprimer la publication"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* -------------------------------------------------- */}
                {/* SECTION DE COMMENTAIRES RÉELS DÉVELOPPÉE           */}
                {/* -------------------------------------------------- */}
                {areCommentsOpen && (
                  <div 
                    id={`pub-comments-section-${pub.id}`}
                    className="pt-3 border-t border-gray-800/80 light:border-[#E5E0D5] space-y-3 animate-in fade-in duration-150"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black text-[#171513] dark:text-white uppercase tracking-wider">
                        Commentaires ({commentsCount})
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleComments(pub.id)}
                        className="text-[10px] text-gray-400 hover:text-white"
                      >
                        Fermer
                      </button>
                    </div>

                    {/* Liste des commentaires */}
                    {commentsCount === 0 ? (
                      <p className="text-[11px] text-gray-500 light:text-[#8C867E] italic py-1">
                        Aucun commentaire pour l'instant. Soyez le premier citoyen à répondre.
                      </p>
                    ) : (
                      <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                        {pub.comments?.map((comment) => (
                          <div 
                            key={comment.id}
                            className="p-2.5 rounded-2xl bg-white/5 light:bg-[#FAF7F0] border border-white/5 light:border-[#E5E0D5] space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                {comment.authorAvatar ? (
                                  <img
                                    src={comment.authorAvatar}
                                    alt={comment.authorName}
                                    className="w-5 h-5 rounded-full object-cover shrink-0"
                                  />
                                ) : (
                                  <div className="w-5 h-5 rounded-full bg-[#D4AF37]/20 text-[#D4AF37] text-[9px] font-bold flex items-center justify-center shrink-0">
                                    {comment.authorName.charAt(0)}
                                  </div>
                                )}
                                <span className="text-[11px] font-bold text-[#171513] dark:text-white truncate">
                                  {comment.authorName}
                                </span>
                                {comment.authorLevel && (
                                  <span className="text-[8px] px-1 py-0.2 rounded bg-[#D4AF37]/10 text-[#D4AF37] font-bold truncate">
                                    {comment.authorLevel}
                                  </span>
                                )}
                              </div>
                              <span className="text-[9px] font-mono text-gray-400 light:text-[#8C867E] shrink-0">
                                {formatTimeAgo(comment.createdAt)}
                              </span>
                            </div>

                            <p className="text-xs text-gray-300 light:text-[#4A453F] leading-relaxed pl-6">
                              {comment.content}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Champ d'ajout de commentaire */}
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={commentInputs[pub.id] || ''}
                        onChange={(e) => setCommentInputs(prev => ({ ...prev, [pub.id]: e.target.value }))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddComment(pub.id);
                          }
                        }}
                        placeholder="Écrire une précision ou remarque..."
                        className="flex-1 p-2.5 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-xs text-[#171513] dark:text-white placeholder-gray-500 focus:border-[#D4AF37] outline-none min-h-[44px]"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddComment(pub.id)}
                        disabled={isPostingComment || !(commentInputs[pub.id] || '').trim()}
                        className="px-3.5 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E6C65A] text-black font-black text-xs disabled:opacity-40 min-h-[44px] flex items-center justify-center shrink-0 transition-all active:scale-95"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

              </article>
            );
          })
        )}
      </section>

      {/* -------------------------------------------------- */}
      {/* MODALE : SIGNALEMENT / MODÉRATION                  */}
      {/* -------------------------------------------------- */}
      {reportingPubId && (
        <div 
          id="publications-report-modal"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in"
        >
          <div className="w-full max-w-sm rounded-3xl bg-[#0F0F0F] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] p-5 space-y-4 shadow-2xl text-left">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-amber-400">
                <ShieldAlert className="w-5 h-5" />
                <h3 className="text-xs font-black text-[#171513] dark:text-white">
                  Signaler une publication
                </h3>
              </div>
              <button
                onClick={() => setReportingPubId(null)}
                className="p-1 rounded-full text-gray-400 light:text-[#6B6661] hover:text-white light:hover:text-[#171513]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {reportSuccessMsg ? (
              <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs flex items-center gap-2">
                <Check className="w-4 h-4 shrink-0" />
                <span>{reportSuccessMsg}</span>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-[11px] text-gray-400 light:text-[#6B6661]">
                  Sélectionnez le motif de votre signalement citoyen :
                </p>

                <div className="space-y-2">
                  {[
                    'Contenu trompeur ou fausse information',
                    'Propos diffamatoires ou agressifs',
                    'Fausse urgence ou provocation de panique',
                    'Spam ou contenu commercial inapproprié'
                  ].map((reasonOption) => (
                    <label
                      key={reasonOption}
                      className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white/5 light:bg-[#FAF7F0] border border-gray-800/60 light:border-[#E5E0D5] text-xs text-gray-300 light:text-[#171513] cursor-pointer hover:border-[#D4AF37]/50"
                    >
                      <input
                        type="radio"
                        name="reportReason"
                        checked={reportReason === reasonOption}
                        onChange={() => setReportReason(reasonOption)}
                        className="text-[#D4AF37] focus:ring-[#D4AF37]"
                      />
                      <span className="text-[11px] leading-tight">{reasonOption}</span>
                    </label>
                  ))}
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setReportingPubId(null)}
                    className="px-3.5 py-2 rounded-xl text-xs font-bold text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513] min-h-[44px]"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmReport}
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-black font-black text-xs min-h-[44px]"
                  >
                    Confirmer le signalement
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* -------------------------------------------------- */}
      {/* MODALE : ZOOM PHOTO PLEIN ÉCRAN                    */}
      {/* -------------------------------------------------- */}
      {zoomImageUrl && (
        <div 
          id="publications-zoom-modal"
          className="fixed inset-0 z-50 bg-black/95 backdrop-blur-sm flex flex-col items-center justify-center p-2 animate-in fade-in"
          onClick={() => setZoomImageUrl(null)}
        >
          <button
            onClick={() => setZoomImageUrl(null)}
            className="absolute top-4 right-4 p-3 rounded-full bg-white/10 text-white hover:bg-white/20 min-h-[44px] min-w-[44px] flex items-center justify-center z-10"
            title="Fermer le plein écran"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={zoomImageUrl}
            alt="Image agrandie"
            className="max-w-full max-h-[85vh] object-contain rounded-2xl"
          />
        </div>
      )}

      {/* -------------------------------------------------- */}
      {/* MODALE : SÉLECTEUR DE POSITION SUR CARTE LEAFLET    */}
      {/* -------------------------------------------------- */}
      <LocationMapPickerModal
        isOpen={isMapPickerOpen}
        selectedCity={selectedCity}
        initialLocation={selectedLocation}
        onClose={() => setIsMapPickerOpen(false)}
        onConfirm={handleConfirmMapLocation}
      />

    </div>
  );
};

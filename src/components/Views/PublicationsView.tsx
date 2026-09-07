import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Camera, 
  Video, 
  Send, 
  MapPin, 
  Heart, 
  Share2, 
  AlertTriangle, 
  Trash2, 
  ShieldAlert, 
  ShieldCheck, 
  Sparkles, 
  X, 
  Check, 
  Filter, 
  Clock, 
  MessageSquare, 
  Maximize2,
  AlertCircle,
  PlusCircle,
  Eye,
  EyeOff
} from 'lucide-react';
import { 
  CitizenPublication, 
  CitizenPublicationMediaType, 
  CitizenPublicationStatus, 
  CityPreset, 
  Incident, 
  SentinelleUser 
} from '../../types';
import { PublicationRepository } from '../../repositories/PublicationRepository';
import { PublicationService, SUPER_FOUNDER_EMAIL } from '../../services/PublicationService';
import { AndroidBackButton } from '../Navigation/AndroidBackButton';
import { formatTimeAgo } from '../../utils/storage';

interface PublicationsViewProps {
  user: SentinelleUser;
  selectedCity: CityPreset;
  incidents?: Incident[];
  onBack: () => void;
  onOpenSOS?: () => void;
}

type FeedFilter = 'ALL' | 'PHOTOS' | 'VIDEOS' | 'EMERGENCIES';

export const PublicationsView: React.FC<PublicationsViewProps> = ({
  user,
  selectedCity,
  incidents = [],
  onBack,
  onOpenSOS
}) => {
  // Navigation interne de la vue (Fil vs Création)
  const [activeSubTab, setActiveSubTab] = useState<'feed' | 'create'>('feed');

  // Publications locales
  const [publications, setPublications] = useState<CitizenPublication[]>([]);
  const [filter, setFilter] = useState<FeedFilter>('ALL');

  // Formulaire de création
  const [caption, setCaption] = useState('');
  const [mediaType, setMediaType] = useState<CitizenPublicationMediaType>('TEXT');
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [locationName, setLocationName] = useState(`${selectedCity.districts[0] || 'Centre'}, ${selectedCity.name}`);
  const [selectedEmergencyId, setSelectedEmergencyId] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState(false);

  // Modale de signalement
  const [reportingPubId, setReportingPubId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('Contenu trompeur ou fausse information');
  const [reportSuccessMsg, setReportSuccessMsg] = useState<string | null>(null);

  // Modale d'agrandissement d'image
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);

  // Notification temporaire (Partage, etc.)
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Références d'input fichier
  const photoInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  const isSuperFounder = useMemo(() => {
    return PublicationService.isFounder(user.email);
  }, [user.email]);

  // Souscription au dépôt de publications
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

  // Réinitialisation de la localisation au changement de ville
  useEffect(() => {
    if (selectedCity && selectedCity.districts && selectedCity.districts.length > 0) {
      setLocationName(`${selectedCity.districts[0]}, ${selectedCity.name}`);
    }
  }, [selectedCity]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 2600);
  };

  // Gestion du choix de photo
  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 15 * 1024 * 1024) {
      setSubmitError('La photo dépasse la taille maximale autorisée (15 Mo).');
      return;
    }

    setSubmitError(null);
    setMediaFile(file);
    setMediaType('PHOTO');

    const reader = new FileReader();
    reader.onload = () => {
      setMediaPreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  // Gestion du choix de vidéo (avec streaming ObjectURL léger)
  const handleVideoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 50 * 1024 * 1024) {
      setSubmitError('La vidéo dépasse la taille maximale autorisée (50 Mo).');
      return;
    }

    setSubmitError(null);
    setMediaFile(file);
    setMediaType('VIDEO');

    // Utilisation d'un ObjectURL évitant l'empreinte mémoire d'un Base64 lourd
    const videoUrl = URL.createObjectURL(file);
    setMediaPreview(videoUrl);
  };

  const removeMedia = () => {
    setMediaFile(null);
    setMediaPreview(null);
    setMediaType('TEXT');
    if (photoInputRef.current) photoInputRef.current.value = '';
    if (videoInputRef.current) videoInputRef.current.value = '';
  };

  // Géolocalisation réelle
  const handleGetLocation = () => {
    if (!navigator.geolocation) {
      showToast('Géolocalisation non supportée sur ce terminal.');
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        setLocationName(`Position GPS (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}) • ${selectedCity.name}`);
        showToast('Position GPS capturée.');
      },
      (err) => {
        setIsLocating(false);
        console.warn('Erreur GPS:', err);
        showToast('Impossible d\'obtenir la position GPS précise.');
      },
      { timeout: 8000, enableHighAccuracy: true }
    );
  };

  // Soumission de la publication
  const handleSubmitPublication = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!caption.trim() && !mediaPreview) {
      setSubmitError('Veuillez saisir un texte explicatif ou joindre un média.');
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    // Retrouver l'incident associé si sélectionné
    const linkedIncident = incidents.find(i => i.id === selectedEmergencyId);

    try {
      const res = PublicationService.createPublication({
        authorId: user.id,
        authorName: user.name,
        authorAvatar: user.avatar,
        authorLevel: user.level,
        caption: caption.trim(),
        mediaType,
        mediaUrl: mediaPreview || undefined,
        location: {
          city: selectedCity.name,
          addressName: locationName,
          district: selectedCity.districts[0] || 'Secteur communal'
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
      
      // Réinitialiser le formulaire
      setCaption('');
      removeMedia();
      setSelectedEmergencyId('');

      setTimeout(() => {
        setSubmitSuccess(false);
        setActiveSubTab('feed');
      }, 1200);

    } catch (err: any) {
      setIsSubmitting(false);
      setSubmitError(err.message || 'Une erreur inattendue est survenue.');
    }
  };

  // Aimer / Soutenir
  const handleToggleLike = (pubId: string) => {
    PublicationService.toggleLike(pubId, user.id);
  };

  // Partager
  const handleShare = async (pub: CitizenPublication) => {
    const textToShare = `AfriSOS - Publication Citoyenne (${pub.authorName}) : ${pub.caption}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Publication Citoyenne AfriSOS',
          text: textToShare,
          url: window.location.href
        });
        showToast('Publication partagée.');
      } catch {
        // Ignorer l'annulation de partage
      }
    } else {
      try {
        await navigator.clipboard.writeText(`${textToShare}\n${window.location.href}`);
        showToast('Lien de la publication copié dans le presse-papier.');
      } catch {
        showToast('Partage indisponible sur ce navigateur.');
      }
    }
  };

  // Signaler une publication
  const handleOpenReportModal = (pubId: string) => {
    setReportingPubId(pubId);
    setReportReason('Contenu trompeur ou fausse information');
    setReportSuccessMsg(null);
  };

  const handleConfirmReport = () => {
    if (!reportingPubId) return;

    const res = PublicationService.reportPublication(reportingPubId, user.id, reportReason);
    if (res.success) {
      setReportSuccessMsg('Votre signalement a été transmis avec succès. Merci pour votre vigilance citoyenne.');
      setTimeout(() => {
        setReportingPubId(null);
        setReportSuccessMsg(null);
      }, 1800);
    } else {
      showToast(res.error || 'Erreur lors du signalement.');
      setReportingPubId(null);
    }
  };

  // Supprimer une publication
  const handleDelete = (pubId: string) => {
    if (!window.confirm('Voulez-vous vraiment supprimer cette publication ? Cette action est irréversible.')) {
      return;
    }

    const res = PublicationService.deletePublication(pubId, user.id, user.email);
    if (res.success) {
      showToast('Publication supprimée.');
    } else {
      showToast(res.error || 'Suppression impossible.');
    }
  };

  // Arbitrage Fondateur
  const handleFounderStatusChange = (pubId: string, status: CitizenPublicationStatus) => {
    PublicationService.setPublicationStatus(pubId, status, user.email);
    showToast(`Statut mis à jour : ${status}`);
  };

  // Filtrage du flux
  const filteredPublications = useMemo(() => {
    return publications.filter(p => {
      if (filter === 'PHOTOS') return p.mediaType === 'PHOTO';
      if (filter === 'VIDEOS') return p.mediaType === 'VIDEO';
      if (filter === 'EMERGENCIES') return Boolean(p.emergencyEventId);
      return true;
    });
  }, [publications, filter]);

  return (
    <div className="w-full pb-24 space-y-4 animate-in fade-in duration-200" id="publications-view-root">
      
      {/* Toast de confirmation */}
      {toastMessage && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-2xl bg-[#D4AF37] text-black font-black text-xs shadow-xl border border-black/20 flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
          <span>ℹ️</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header Mobile Fixé dans le conteneur */}
      <div className="flex items-center justify-between gap-3 border-b border-gray-800/80 light:border-[#E5E0D5] pb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <AndroidBackButton onClick={onBack} label="Retour" />
          <div className="min-w-0">
            <h1 className="text-sm font-black text-white light:text-[#171513] font-serif truncate">
              Publications Citoyennes
            </h1>
            <p className="text-[10px] text-gray-400 light:text-[#6B6661] truncate">
              Fil communautaire de {selectedCity.name}
            </p>
          </div>
        </div>

        {/* Bouton SOS rapide si présent */}
        {onOpenSOS && (
          <button
            onClick={onOpenSOS}
            className="px-3 py-1.5 rounded-xl bg-red-600/90 text-white font-serif font-black text-[11px] shadow-sm hover:bg-red-700 active:scale-95 transition-all shrink-0 min-h-[44px] flex items-center gap-1.5"
            title="SOS d'Urgence Immédiate"
          >
            <span>🚨</span>
            <span>SOS</span>
          </button>
        )}
      </div>

      {/* Avertissement distinction Publication vs SOS */}
      <div className="p-3 rounded-2xl bg-[#D4AF37]/10 light:bg-[#D4AF37]/15 border border-[#D4AF37]/30 text-xs flex items-start gap-2.5">
        <AlertCircle className="w-4 h-4 text-[#D4AF37] light:text-[#A98720] shrink-0 mt-0.5" />
        <div className="text-[11px] text-gray-300 light:text-[#171513] leading-relaxed">
          <span className="font-bold text-[#D4AF37] light:text-[#A98720]">Information Communautaire : </span>
          Ce centre est dédié aux actualités, états de routes et événements partagés. En cas d'urgence vitale immédiate, utilisez le bouton SOS.
        </div>
      </div>

      {/* Sélecteur de sous-onglets (Fil vs Créer) */}
      <div className="grid grid-cols-2 p-1 rounded-2xl bg-[#0A0A0A] light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5]">
        <button
          onClick={() => setActiveSubTab('feed')}
          className={`py-2.5 px-3 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2 min-h-[44px] ${
            activeSubTab === 'feed'
              ? 'bg-[#D4AF37] text-black shadow-md'
              : 'text-gray-400 light:text-[#6B6661] hover:text-white light:hover:text-black'
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          <span>Fil d'actualité ({publications.length})</span>
        </button>

        <button
          onClick={() => setActiveSubTab('create')}
          className={`py-2.5 px-3 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2 min-h-[44px] ${
            activeSubTab === 'create'
              ? 'bg-[#D4AF37] text-black shadow-md'
              : 'text-gray-400 light:text-[#6B6661] hover:text-white light:hover:text-black'
          }`}
        >
          <PlusCircle className="w-4 h-4" />
          <span>Publier</span>
        </button>
      </div>

      {/* ========================================================= */}
      {/* VUE : CRÉATION D'UNE PUBLICATION                          */}
      {/* ========================================================= */}
      {activeSubTab === 'create' && (
        <form onSubmit={handleSubmitPublication} className="space-y-4 animate-in fade-in duration-150">
          <div className="p-4 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/90 light:border-[#E5E0D5] shadow-sm space-y-4">
            
            {/* Profil de l'auteur */}
            <div className="flex items-center gap-3">
              <img
                src={user.avatar}
                alt={user.name}
                className="w-10 h-10 rounded-full object-cover border-2 border-[#D4AF37] shrink-0"
              />
              <div className="min-w-0">
                <span className="text-xs font-black text-white light:text-[#171513] block truncate">
                  {user.name}
                </span>
                <span className="text-[10px] text-[#D4AF37] light:text-[#A98720] font-bold block">
                  {user.level}
                </span>
              </div>
            </div>

            {/* Zone de texte */}
            <div className="space-y-1">
              <textarea
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder={`Que se passe-t-il à ${selectedCity.name} ? Décrivez la situation, le trafic ou l'événement pour la communauté...`}
                rows={4}
                maxLength={600}
                className="w-full p-3.5 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] placeholder-gray-500 light:placeholder-[#8C867E] focus:border-[#D4AF37] outline-none resize-none leading-relaxed transition-all"
              />
              <div className="flex justify-end text-[10px] text-gray-500 font-mono">
                {caption.length}/600 caractères
              </div>
            </div>

            {/* Prévisualisation du média si présent */}
            {mediaPreview && (
              <div className="relative rounded-2xl overflow-hidden border border-gray-800 light:border-[#E5E0D5] bg-black">
                {mediaType === 'PHOTO' ? (
                  <img
                    src={mediaPreview}
                    alt="Aperçu photo"
                    className="w-full max-h-64 object-contain mx-auto"
                  />
                ) : (
                  <video
                    src={mediaPreview}
                    controls
                    playsInline
                    preload="metadata"
                    className="w-full max-h-64 mx-auto bg-black"
                  />
                )}

                <button
                  type="button"
                  onClick={removeMedia}
                  className="absolute top-2 right-2 p-2 rounded-full bg-black/80 text-white hover:bg-red-600 transition-colors shadow-lg min-h-[44px] min-w-[44px] flex items-center justify-center"
                  title="Supprimer ce média"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Sélection de Médias */}
            <div className="space-y-2">
              <span className="text-[11px] font-bold text-gray-300 light:text-[#171513] block">
                Ajouter une photo ou vidéo (optionnel)
              </span>

              <div className="grid grid-cols-2 gap-2">
                {/* Bouton Photo */}
                <input
                  type="file"
                  ref={photoInputRef}
                  onChange={handlePhotoSelect}
                  accept="image/*"
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="py-3 px-3 rounded-2xl bg-white/5 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] hover:border-[#D4AF37]/60 text-gray-300 light:text-[#171513] text-xs font-bold flex items-center justify-center gap-2 transition-all min-h-[44px]"
                >
                  <Camera className="w-4 h-4 text-[#D4AF37]" />
                  <span>Photo</span>
                </button>

                {/* Bouton Vidéo */}
                <input
                  type="file"
                  ref={videoInputRef}
                  onChange={handleVideoSelect}
                  accept="video/*"
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => videoInputRef.current?.click()}
                  className="py-3 px-3 rounded-2xl bg-white/5 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] hover:border-[#D4AF37]/60 text-gray-300 light:text-[#171513] text-xs font-bold flex items-center justify-center gap-2 transition-all min-h-[44px]"
                >
                  <Video className="w-4 h-4 text-cyan-400" />
                  <span>Vidéo</span>
                </button>
              </div>
            </div>

            {/* Localisation */}
            <div className="space-y-1.5 pt-1 border-t border-gray-800/80 light:border-[#E5E0D5]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-gray-300 light:text-[#171513]">
                  Lieu de l'événement
                </span>
                <button
                  type="button"
                  onClick={handleGetLocation}
                  disabled={isLocating}
                  className="text-[10px] font-bold text-[#D4AF37] light:text-[#A98720] hover:underline flex items-center gap-1 min-h-[36px]"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>{isLocating ? 'Détection GPS...' : 'Ma position GPS'}</span>
                </button>
              </div>

              <input
                type="text"
                value={locationName}
                onChange={(e) => setLocationName(e.target.value)}
                placeholder="Ex: Carrefour Duncan, Cocody"
                className="w-full p-3 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] placeholder-gray-500 focus:border-[#D4AF37] outline-none"
              />
            </div>

            {/* Association facultative à un incident existant */}
            {incidents.length > 0 && (
              <div className="space-y-1.5 pt-1 border-t border-gray-800/80 light:border-[#E5E0D5]">
                <span className="text-[11px] font-bold text-gray-300 light:text-[#171513] block">
                  Lier à un incident en cours à {selectedCity.name} (facultatif)
                </span>
                <select
                  value={selectedEmergencyId}
                  onChange={(e) => setSelectedEmergencyId(e.target.value)}
                  className="w-full p-3 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] outline-none focus:border-[#D4AF37]"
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
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center gap-2 animate-in fade-in">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            {/* Message de succès */}
            {submitSuccess && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs flex items-center gap-2 animate-in fade-in">
                <Check className="w-4 h-4 shrink-0" />
                <span>Publication enregistrée et partagée avec la communauté !</span>
              </div>
            )}

            {/* Bouton de soumission */}
            <button
              type="submit"
              disabled={isSubmitting || submitSuccess}
              className="w-full py-3.5 px-4 rounded-2xl bg-[#D4AF37] hover:bg-[#E6C65A] text-black font-black text-xs shadow-lg transition-all active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-2 min-h-[48px]"
            >
              {isSubmitting ? (
                <>
                  <span className="animate-spin text-sm">⏳</span>
                  <span>Publication en cours...</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>Publier dans le fil communautaire</span>
                </>
              )}
            </button>

          </div>
        </form>
      )}

      {/* ========================================================= */}
      {/* VUE : FIL DES PUBLICATIONS                                */}
      {/* ========================================================= */}
      {activeSubTab === 'feed' && (
        <div className="space-y-3">
          
          {/* Barre de filtres */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
            <button
              onClick={() => setFilter('ALL')}
              className={`px-3 py-2 rounded-xl text-[11px] font-bold whitespace-nowrap transition-all min-h-[44px] flex items-center gap-1 ${
                filter === 'ALL'
                  ? 'bg-[#D4AF37] text-black shadow-sm'
                  : 'bg-white/5 light:bg-[#FAF7F0] text-gray-300 light:text-[#6B6661] border border-gray-800 light:border-[#E5E0D5]'
              }`}
            >
              <span>Tous ({publications.length})</span>
            </button>

            <button
              onClick={() => setFilter('PHOTOS')}
              className={`px-3 py-2 rounded-xl text-[11px] font-bold whitespace-nowrap transition-all min-h-[44px] flex items-center gap-1 ${
                filter === 'PHOTOS'
                  ? 'bg-[#D4AF37] text-black shadow-sm'
                  : 'bg-white/5 light:bg-[#FAF7F0] text-gray-300 light:text-[#6B6661] border border-gray-800 light:border-[#E5E0D5]'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Photos</span>
            </button>

            <button
              onClick={() => setFilter('VIDEOS')}
              className={`px-3 py-2 rounded-xl text-[11px] font-bold whitespace-nowrap transition-all min-h-[44px] flex items-center gap-1 ${
                filter === 'VIDEOS'
                  ? 'bg-[#D4AF37] text-black shadow-sm'
                  : 'bg-white/5 light:bg-[#FAF7F0] text-gray-300 light:text-[#6B6661] border border-gray-800 light:border-[#E5E0D5]'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
              <span>Vidéos</span>
            </button>

            <button
              onClick={() => setFilter('EMERGENCIES')}
              className={`px-3 py-2 rounded-xl text-[11px] font-bold whitespace-nowrap transition-all min-h-[44px] flex items-center gap-1 ${
                filter === 'EMERGENCIES'
                  ? 'bg-[#D4AF37] text-black shadow-sm'
                  : 'bg-white/5 light:bg-[#FAF7F0] text-gray-300 light:text-[#6B6661] border border-gray-800 light:border-[#E5E0D5]'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
              <span>Urgences liées</span>
            </button>
          </div>

          {/* Liste des publications */}
          {filteredPublications.length === 0 ? (
            <div className="p-8 rounded-3xl bg-[#0A0A0A] light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-[#D4AF37]/15 text-[#D4AF37] flex items-center justify-center mx-auto text-xl">
                📰
              </div>
              <h3 className="text-xs font-black text-white light:text-[#171513]">
                Aucune publication dans cette catégorie
              </h3>
              <p className="text-[11px] text-gray-400 light:text-[#6B6661] max-w-xs mx-auto">
                Partagez le premier événement, photo ou vidéo pour informer les sentinelles de {selectedCity.name}.
              </p>
              <button
                onClick={() => setActiveSubTab('create')}
                className="mt-2 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#D4AF37] text-black font-black text-xs shadow-md min-h-[44px]"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Créer une publication</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredPublications.map(pub => {
                const isAuthor = pub.authorId === user.id;
                const canDelete = isAuthor || isSuperFounder;
                const isLiked = (pub.likedBy || []).includes(user.id);
                const hasReported = (pub.reportedBy || []).includes(user.id);

                return (
                  <article
                    key={pub.id}
                    className="p-4 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/85 light:border-[#E5E0D5] shadow-sm space-y-3 transition-all"
                  >
                    
                    {/* Header de la publication */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {pub.authorAvatar ? (
                          <img
                            src={pub.authorAvatar}
                            alt={pub.authorName}
                            className="w-10 h-10 rounded-full object-cover border border-[#D4AF37]/50 shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-[#D4AF37]/20 text-[#D4AF37] flex items-center justify-center font-bold text-xs shrink-0">
                            {pub.authorName.slice(0, 2).toUpperCase()}
                          </div>
                        )}

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-black text-white light:text-[#171513] truncate">
                              {pub.authorName}
                            </span>
                            {pub.authorLevel && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-[#D4AF37]/10 text-[#D4AF37] light:text-[#A98720] font-bold">
                                {pub.authorLevel}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2 text-[10px] text-gray-400 light:text-[#6B6661] mt-0.5">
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

                      {/* Statuts & Modération Fondateur */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        {/* Statut si Fondateur ou statut spécial */}
                        {(isSuperFounder || pub.status !== 'PUBLISHED') && (
                          <span className={`text-[9px] font-black px-2 py-0.5 rounded-full border ${
                            pub.status === 'PUBLISHED'
                              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                              : pub.status === 'PENDING'
                              ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                              : 'bg-red-500/10 text-red-400 border-red-500/30'
                          }`}>
                            {pub.status}
                          </span>
                        )}

                        {/* Menu d'arbitrage Fondateur */}
                        {isSuperFounder && (
                          <div className="flex items-center gap-1">
                            {pub.status !== 'HIDDEN' ? (
                              <button
                                onClick={() => handleFounderStatusChange(pub.id, 'HIDDEN')}
                                className="p-1.5 rounded-lg bg-yellow-500/10 text-yellow-400 hover:bg-yellow-500/20 text-[10px] font-bold"
                                title="Masquer (Fondateur)"
                              >
                                <EyeOff className="w-3.5 h-3.5" />
                              </button>
                            ) : (
                              <button
                                onClick={() => handleFounderStatusChange(pub.id, 'PUBLISHED')}
                                className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 text-[10px] font-bold"
                                title="Publier (Fondateur)"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Texte de la publication */}
                    {pub.caption && (
                      <p className="text-xs text-gray-200 light:text-[#171513] leading-relaxed whitespace-pre-line">
                        {pub.caption}
                      </p>
                    )}

                    {/* Média (Photo ou Vidéo) */}
                    {pub.mediaUrl && pub.mediaType === 'PHOTO' && (
                      <div 
                        onClick={() => setZoomImageUrl(pub.mediaUrl!)}
                        className="relative rounded-2xl overflow-hidden border border-gray-800/70 light:border-[#E5E0D5] bg-black/40 cursor-pointer group"
                      >
                        <img
                          src={pub.mediaUrl}
                          alt="Photo citoyenne"
                          loading="lazy"
                          className="w-full max-h-80 object-cover rounded-2xl group-hover:scale-[1.01] transition-transform duration-200"
                        />
                        <div className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-black/70 text-white text-[10px] flex items-center gap-1">
                          <Maximize2 className="w-3 h-3" />
                          <span>Agrandir</span>
                        </div>
                      </div>
                    )}

                    {pub.mediaUrl && pub.mediaType === 'VIDEO' && (
                      <div className="rounded-2xl overflow-hidden border border-gray-800/70 light:border-[#E5E0D5] bg-black">
                        <video
                          src={pub.mediaUrl}
                          controls
                          playsInline
                          preload="metadata"
                          className="w-full max-h-80 rounded-2xl bg-black"
                        />
                      </div>
                    )}

                    {/* Badge d'incident associé (si présent) */}
                    {pub.emergencyEventId && (
                      <div className="p-2.5 rounded-2xl bg-amber-500/10 light:bg-amber-500/15 border border-amber-500/30 text-amber-400 light:text-amber-700 text-xs flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span className="font-bold text-[11px] truncate">
                          Lié à l'alerte : {pub.emergencyTitle || 'Incident de sécurité'}
                        </span>
                      </div>
                    )}

                    {/* Localisation précise */}
                    {pub.location?.addressName && (
                      <div className="flex items-center gap-1.5 text-[10px] text-gray-400 light:text-[#6B6661] font-mono">
                        <MapPin className="w-3 h-3 text-[#D4AF37] shrink-0" />
                        <span className="truncate">{pub.location.addressName}</span>
                      </div>
                    )}

                    {/* Pied d'actions de la publication */}
                    <div className="flex items-center justify-between pt-2 border-t border-gray-800/60 light:border-[#E5E0D5]">
                      
                      {/* Soutien (Like) */}
                      <button
                        onClick={() => handleToggleLike(pub.id)}
                        className={`flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl transition-all min-h-[44px] ${
                          isLiked
                            ? 'text-rose-500 bg-rose-500/10'
                            : 'text-gray-400 light:text-[#6B6661] hover:text-white light:hover:text-black hover:bg-white/5'
                        }`}
                        title="Soutenir cette information"
                      >
                        <Heart className={`w-4 h-4 ${isLiked ? 'fill-rose-500 text-rose-500' : ''}`} />
                        <span>{pub.likesCount || 0}</span>
                      </button>

                      {/* Partager */}
                      <button
                        onClick={() => handleShare(pub)}
                        className="flex items-center gap-1.5 text-xs font-bold text-gray-400 light:text-[#6B6661] hover:text-white light:hover:text-black px-3 py-1.5 rounded-xl hover:bg-white/5 transition-all min-h-[44px]"
                        title="Partager cette publication"
                      >
                        <Share2 className="w-4 h-4" />
                        <span>Partager</span>
                      </button>

                      {/* Signaler (ou indicateur de signalement) */}
                      <button
                        onClick={() => handleOpenReportModal(pub.id)}
                        disabled={hasReported}
                        className={`flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl transition-all min-h-[44px] ${
                          hasReported
                            ? 'text-amber-500/60 cursor-not-allowed'
                            : 'text-gray-400 light:text-[#6B6661] hover:text-amber-400 hover:bg-amber-500/10'
                        }`}
                        title="Signaler ce contenu"
                      >
                        <ShieldAlert className="w-4 h-4" />
                        <span>{hasReported ? 'Signalé' : 'Signaler'}</span>
                      </button>

                      {/* Supprimer (si auteur ou Fondateur) */}
                      {canDelete && (
                        <button
                          onClick={() => handleDelete(pub.id)}
                          className="flex items-center gap-1.5 text-xs font-bold text-red-400/80 hover:text-red-500 hover:bg-red-500/10 px-2.5 py-1.5 rounded-xl transition-all min-h-[44px]"
                          title="Supprimer la publication"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}

                    </div>

                  </article>
                );
              })}
            </div>
          )}

        </div>
      )}

      {/* ========================================================= */}
      {/* MODALE : SIGNALEMENT D'UNE PUBLICATION                    */}
      {/* ========================================================= */}
      {reportingPubId && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="w-full max-w-sm rounded-3xl bg-[#0F0F0F] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] p-5 space-y-4 shadow-2xl text-left">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-amber-400">
                <ShieldAlert className="w-5 h-5" />
                <h3 className="text-xs font-black text-white light:text-[#171513]">
                  Signaler une publication
                </h3>
              </div>
              <button
                onClick={() => setReportingPubId(null)}
                className="p-1 rounded-full text-gray-400 hover:text-white"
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
                  Pour quelle raison souhaitez-vous signaler cette publication ?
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
                    className="px-3.5 py-2 rounded-xl text-xs font-bold text-gray-400 hover:text-white min-h-[44px]"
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

      {/* ========================================================= */}
      {/* MODALE : ZOOM PHOTO                                       */}
      {/* ========================================================= */}
      {zoomImageUrl && (
        <div 
          className="fixed inset-0 z-50 bg-black/95 backdrop-blur-sm flex flex-col items-center justify-center p-2 animate-in fade-in"
          onClick={() => setZoomImageUrl(null)}
        >
          <button
            onClick={() => setZoomImageUrl(null)}
            className="absolute top-4 right-4 p-3 rounded-full bg-white/10 text-white hover:bg-white/20 min-h-[44px] min-w-[44px] flex items-center justify-center z-10"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={zoomImageUrl}
            alt="Image grand format"
            className="max-w-full max-h-[85vh] object-contain rounded-2xl"
          />
        </div>
      )}

    </div>
  );
};

import React, { useState, useRef } from 'react';
import { 
  ShieldCheck, 
  ChevronDown, 
  X, 
  Calendar, 
  Clock, 
  Infinity, 
  Camera, 
  Video, 
  Send, 
  RefreshCw, 
  Check, 
  AlertCircle,
  MapPin,
  Search,
  Layers,
  FileText,
  Sliders
} from 'lucide-react';
import { 
  IncidentType, 
  CityPreset, 
  MediaItem, 
  GeographicPoint,
  CitizenPublicationLocation,
  CreatePublicationInput
} from '../../types';
import { useAuth } from '../../context/AuthContext';
import { MediaUploadService } from '../../services/MediaUploadService';
import { MediaJobQueue } from '../../services/MediaJobQueue';
import { TerritoryRegistryRepository } from '../../repositories/TerritoryRegistryRepository';
import { PublicationService } from '../../services/PublicationService';
import { LocationMapPickerModal } from '../Publications/LocationMapPickerModal';
import { LocationSearchModal } from '../Publications/LocationSearchModal';
import { getSafePublicAvatar } from '../../utils/publicIdentity';

interface SovereignReportViewProps {
  selectedCity: CityPreset;
  onSuccess: () => void;
  onClose: () => void;
}

interface SelectedMedia {
  id: string;
  file: File;
  preview: string;
  type: 'PHOTO' | 'VIDEO';
  status: 'PENDING' | 'COMPRESSING' | 'UPLOADING' | 'SUCCESS' | 'ERROR';
  progress: number;
  statusText?: string;
  error?: string;
  url?: string;
  posterUrl?: string;
}

const INCIDENT_TYPES: { type: IncidentType; label: string; icon: string }[] = [
  { type: 'accident', label: 'Accident', icon: '🚗' },
  { type: 'inondation', label: 'Inondation', icon: '🌧️' },
  { type: 'incendie', label: 'Incendie', icon: '🔥' },
  { type: 'route_bloquee', label: 'Route bloquée', icon: '🚧' },
  { type: 'trafic', label: 'Gros Trafic', icon: '🚦' },
  { type: 'coupure', label: 'Coupure d\'eau/courant', icon: '⚡' },
  { type: 'danger', label: 'Danger / Agression', icon: '🚨' },
  { type: 'autre', label: 'Autre Incident', icon: '📍' }
];

export const SovereignReportView: React.FC<SovereignReportViewProps> = ({ selectedCity, onSuccess, onClose }) => {
  const { firebaseUser, user } = useAuth();
  
  // States
  const [type, setType] = useState<IncidentType>('autre');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState<'faible' | 'modere' | 'eleve' | 'critique'>('modere');
  const [district, setDistrict] = useState('');
  const [addressName, setAddressName] = useState('');
  const [selectedCoordinates, setSelectedCoordinates] = useState<{ lat: number; lng: number } | null>(null);
  
  const [selectedMedia, setSelectedMedia] = useState<SelectedMedia[]>([]);
  const [isIndefinite, setIsIndefinite] = useState(true);
  const [validFrom, setValidFrom] = useState('');
  const [validUntil, setValidUntil] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadStatusText, setUploadStatusText] = useState('');
  
  const [likesDisabled, setLikesDisabled] = useState(false);
  const [commentsDisabled, setCommentsDisabled] = useState(false);
  
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    essential: true,
    details: false,
    media: false,
    programming: false,
    settings: false
  });

  // Modal controls
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);

  const isDirty = title || description || selectedMedia.length > 0 || selectedCoordinates;

  const handleClose = () => {
    if (isDirty) {
      if (window.confirm('Voulez-vous vraiment fermer ? Les modifications non publiées seront perdues.')) {
        onClose();
      }
    } else {
      onClose();
    }
  };

  const toggleSection = (key: string) => {
    setOpenSections(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files) {
      Array.from(files).forEach(file => {
        const id = `media_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
        const reader = new FileReader();
        reader.onloadend = () => {
          setSelectedMedia(prev => [...prev, {
            id,
            file,
            preview: reader.result as string,
            type: 'PHOTO',
            status: 'PENDING',
            progress: 0
          }]);
        };
        reader.readAsDataURL(file);
      });
    }
    e.target.value = '';
  };

  const handleVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files) {
      const currentVideos = selectedMedia.filter(m => m.type === 'VIDEO');
      const remainingSlots = 2 - currentVideos.length;
      
      if (remainingSlots <= 0) {
        alert('Vous avez déjà atteint la limite de 2 vidéos.');
        e.target.value = '';
        return;
      }

      const filesToAdd = Array.from(files).slice(0, remainingSlots);

      filesToAdd.forEach(file => {
        if (file.size > 150 * 1024 * 1024) {
          alert(`La vidéo ${file.name} est trop volumineuse (maximum 150 Mo).`);
          return;
        }
        
        const video = document.createElement('video');
        video.preload = 'metadata';
        video.onloadedmetadata = () => {
          window.URL.revokeObjectURL(video.src);
          if (video.duration > 60.5) { 
            alert("Cette vidéo dépasse 1 minute. Choisis-en une plus courte.");
            return;
          }
          
          const id = `media_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
          const videoObjectUrl = URL.createObjectURL(file);
          setSelectedMedia(prev => [...prev, {
            id,
            file,
            preview: videoObjectUrl,
            type: 'VIDEO',
            status: 'PENDING',
            progress: 0
          }]);
        };
        video.src = URL.createObjectURL(file);
      });
    }
    e.target.value = '';
  };

  const handleRemoveMedia = (id: string) => {
    setSelectedMedia(prev => prev.filter(m => m.id !== id));
  };

  const executeFinalSubmit = async () => {
    if (!selectedCoordinates || !title || !description) {
      alert('Veuillez remplir le titre, la description et la position.');
      return;
    }

    const videoItems = selectedMedia.filter(m => m.type === 'VIDEO');
    if (videoItems.length > 0) {
      const loc: CitizenPublicationLocation = {
        lat: selectedCoordinates.lat,
        lng: selectedCoordinates.lng,
        latitude: selectedCoordinates.lat,
        longitude: selectedCoordinates.lng,
        addressName: addressName || district || selectedCity.name,
        city: selectedCity.name,
        district: district || selectedCity.name,
        zone: selectedCity.name,
        isGpsConfirmed: true
      };

      const filesMap = new Map<string, File>();
      const videosForJob = videoItems.map((v) => {
        const storageKey = `vid_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
        filesMap.set(storageKey, v.file);
        return {
          id: v.id,
          storageKey,
          name: v.file.name,
          size: v.file.size
        };
      });

      const photoItems = selectedMedia.filter(m => m.type === 'PHOTO');
      const photosUploaded: { type: 'PHOTO'; url: string; posterUrl?: string }[] = [];
      for (const p of photoItems) {
        if (p.url) {
          photosUploaded.push({ type: 'PHOTO', url: p.url, posterUrl: p.posterUrl });
        }
      }

      await MediaJobQueue.enqueue({
        sourceForm: 'SOVEREIGN_REPORT',
        title,
        description,
        caption: title ? (description ? `${title} — ${description}` : title) : description,
        location: loc,
        isOfficial: true,
        isIndefinite,
        validFrom,
        validUntil,
        likesDisabled,
        commentsDisabled,
        authorId: firebaseUser?.uid || 'founder',
        authorAvatar: getSafePublicAvatar(user, user?.avatar),
        photos: photosUploaded,
        videos: videosForJob
      }, filesMap);

      alert('Ta publication est en cours d\'envoi');
      onSuccess();
      return;
    }

    setIsSubmitting(true);
    setUploadStatusText('Envoi en cours… 0 %');

    try {
      const finalMedia: MediaItem[] = [];
      
      // Sequential upload for simplicity in sovereign view (or parallel if desired)
      for (const mediaItem of selectedMedia) {
        if (mediaItem.status === 'SUCCESS' && mediaItem.url) {
          finalMedia.push({ type: mediaItem.type, url: mediaItem.url, posterUrl: mediaItem.posterUrl });
          continue;
        }

        setSelectedMedia(prev => prev.map(m => m.id === mediaItem.id ? { ...m, status: 'UPLOADING', progress: 0 } : m));
        
        const result = await MediaUploadService.uploadFile(
          mediaItem.file,
          mediaItem.type === 'VIDEO' ? 'reports/videos' : 'reports/images',
          (status, percent) => {
            setSelectedMedia(prev => prev.map(m => m.id === mediaItem.id ? { ...m, progress: percent, statusText: status } : m));
            setUploadStatusText(`Envoi en cours… ${percent} %`);
          }
        );

        if (result.success && result.mediaUrl) {
          finalMedia.push({
            type: mediaItem.type,
            url: result.mediaUrl,
            posterUrl: result.posterUrl
          });
          setSelectedMedia(prev => prev.map(m => m.id === mediaItem.id ? { ...m, status: 'SUCCESS', url: result.mediaUrl, progress: 100 } : m));
        } else {
          throw new Error(result.error || 'Échec de l\'upload');
        }
      }

      setUploadStatusText('Publication officielle en cours...');

      const captionText = title ? (description ? `${title} — ${description}` : title) : description;

      const loc: CitizenPublicationLocation = {
        lat: selectedCoordinates.lat,
        lng: selectedCoordinates.lng,
        latitude: selectedCoordinates.lat,
        longitude: selectedCoordinates.lng,
        addressName: addressName || district || selectedCity.name,
        city: selectedCity.name,
        district: district || selectedCity.name,
        zone: selectedCity.name,
        isGpsConfirmed: true
      };

      // Assurer qu'aucun champ d'élément média ne vaut undefined
      const cleanMediaList = finalMedia.map(m => {
        const item: any = { type: m.type, url: m.url };
        if (m.posterUrl) item.posterUrl = m.posterUrl;
        return item;
      });

      const effectiveAvatar = getSafePublicAvatar(user, user?.avatar);

      const publicationPayload: CreatePublicationInput = {
        authorId: firebaseUser?.uid || 'founder',
        authorName: 'AfriSOS officiel',
        authorLevel: 'Fondateur Suprême',
        caption: captionText,
        title: `👑 [OFFICIEL] ${title}`,
        ...(description ? { description } : {}),
        ...(effectiveAvatar ? { authorAvatar: effectiveAvatar } : {}),
        mediaType: cleanMediaList[0]?.type || (cleanMediaList.length > 0 ? 'PHOTO' : 'TEXT'),
        ...(cleanMediaList[0]?.url ? { mediaUrl: cleanMediaList[0].url } : {}),
        ...(cleanMediaList[0]?.posterUrl ? { posterUrl: cleanMediaList[0].posterUrl } : {}),
        ...(cleanMediaList.length > 0 ? { media: cleanMediaList } : {}),
        location: loc,
        visibility: 'PUBLIC',
        isOfficial: true,
        isIndefinite: isIndefinite,
        ...(!isIndefinite && validFrom ? { validFrom } : {}),
        ...(!isIndefinite && validUntil ? { validUntil } : {}),
        ...(likesDisabled ? { likesDisabled: true } : {}),
        ...(commentsDisabled ? { commentsDisabled: true } : {})
      };

      const result = await PublicationService.createPublication(publicationPayload);
      if (result.success) {
        onSuccess();
      } else {
        throw new Error(result.error || 'Erreur lors de la publication souveraine.');
      }
    } catch (err: any) {
      alert('Erreur lors de la publication : ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#FAF7F0] dark:bg-[#050505] text-[#171513] dark:text-white">
      {/* Header with Close Button */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#E5E0D5] dark:border-gray-800 shrink-0 bg-white dark:bg-[#0C101A] z-20">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30">
            <ShieldCheck className="w-5 h-5 text-[#8A6A12] dark:text-[#D4AF37]" />
          </div>
          <h2 className="font-black font-serif uppercase tracking-tight text-sm">Signal Souverain</h2>
        </div>
        <button 
          onClick={handleClose}
          className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
        >
          <X className="w-5 h-5 text-gray-500" />
        </button>
      </div>

      {/* Form Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 pb-24">
        
        <div className="p-3 rounded-2xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 text-[11px] font-bold text-[#8A6A12] dark:text-[#D4AF37] flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <p>Publication officielle. Ce signalement apparaîtra avec un badge "Officiel" et sera considéré comme vérifié par le système.</p>
        </div>

        {/* 1. ESSENTIEL */}
        <div className="rounded-2xl border border-[#E5E0D5] dark:border-gray-800 bg-white dark:bg-[#0A0A0A] overflow-hidden">
          <button 
            onClick={() => toggleSection('essential')}
            className="w-full p-4 flex items-center justify-between hover:bg-black/[0.02] transition-colors"
          >
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#D4AF37]" />
              <span className="text-xs font-black uppercase tracking-wider">Essentiel</span>
            </div>
            <ChevronDown className={`w-4 h-4 transition-transform ${openSections.essential ? 'rotate-180' : ''}`} />
          </button>
          
          {openSections.essential && (
            <div className="p-4 pt-0 space-y-4 animate-in fade-in">
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase text-gray-500">Titre du signalement</label>
                <input 
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder="Ex: Alerte Sanitaire - Zone Nord"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E5E0D5] dark:border-gray-800 bg-transparent text-sm focus:border-[#D4AF37] outline-none transition-all"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase text-gray-500">Description détaillée</label>
                <textarea 
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  placeholder="Expliquez la situation avec précision..."
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E5E0D5] dark:border-gray-800 bg-transparent text-sm focus:border-[#D4AF37] outline-none transition-all min-h-[100px] resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase text-gray-500">Type</label>
                  <select 
                    value={type}
                    onChange={e => setType(e.target.value as any)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E5E0D5] dark:border-gray-800 bg-transparent text-sm focus:border-[#D4AF37] outline-none appearance-none"
                  >
                    {INCIDENT_TYPES.map(t => (
                      <option key={t.type} value={t.type}>{t.icon} {t.label}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase text-gray-500">Sévérité</label>
                  <select 
                    value={severity}
                    onChange={e => setSeverity(e.target.value as any)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E5E0D5] dark:border-gray-800 bg-transparent text-sm focus:border-[#D4AF37] outline-none appearance-none"
                  >
                    <option value="faible">🟢 Faible</option>
                    <option value="modere">🟡 Modéré</option>
                    <option value="eleve">🟠 Élevé</option>
                    <option value="critique">🔴 Critique</option>
                  </select>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 2. DÉTAILS & POSITION */}
        <div className="rounded-2xl border border-[#E5E0D5] dark:border-gray-800 bg-white dark:bg-[#0A0A0A] overflow-hidden">
          <button 
            onClick={() => toggleSection('details')}
            className="w-full p-4 flex items-center justify-between hover:bg-black/[0.02] transition-colors"
          >
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#D4AF37]" />
              <span className="text-xs font-black uppercase tracking-wider">Localisation</span>
            </div>
            <ChevronDown className={`w-4 h-4 transition-transform ${openSections.details ? 'rotate-180' : ''}`} />
          </button>

          {openSections.details && (
            <div className="p-4 pt-0 space-y-4 animate-in fade-in">
              <div className="flex flex-wrap gap-2">
                <button 
                  onClick={() => setShowSearchModal(true)}
                  className="flex-1 px-3 py-2.5 rounded-xl border border-[#E5E0D5] dark:border-gray-800 bg-[#FAF7F0] dark:bg-black/40 flex items-center justify-center gap-2 text-[11px] font-bold"
                >
                  <Search className="w-3.5 h-3.5" /> Rechercher un lieu
                </button>
                <button 
                  onClick={() => setShowMapPicker(true)}
                  className="flex-1 px-3 py-2.5 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/5 text-[#8A6A12] dark:text-[#D4AF37] flex items-center justify-center gap-2 text-[11px] font-bold"
                >
                  <MapPin className="w-3.5 h-3.5" /> Pointer sur la carte
                </button>
              </div>

              {selectedCoordinates && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-[10px] text-emerald-600 dark:text-emerald-400 font-mono">
                  📍 {addressName || district || 'Position sélectionnée'} ({selectedCoordinates.lat.toFixed(4)}, {selectedCoordinates.lng.toFixed(4)})
                </div>
              )}
            </div>
          )}
        </div>

        {/* 3. MÉDIAS */}
        <div className="rounded-2xl border border-[#E5E0D5] dark:border-gray-800 bg-white dark:bg-[#0A0A0A] overflow-hidden">
          <button 
            onClick={() => toggleSection('media')}
            className="w-full p-4 flex items-center justify-between hover:bg-black/[0.02] transition-colors"
          >
            <div className="flex items-center gap-2">
              <Camera className="w-4 h-4 text-[#D4AF37]" />
              <span className="text-xs font-black uppercase tracking-wider">Médias</span>
            </div>
            <ChevronDown className={`w-4 h-4 transition-transform ${openSections.media ? 'rotate-180' : ''}`} />
          </button>

          {openSections.media && (
            <div className="p-4 pt-0 space-y-4 animate-in fade-in">
              <div className="flex gap-2">
                <label className="flex-1 p-3 rounded-xl border border-[#E5E0D5] dark:border-gray-800 bg-[#FAF7F0] dark:bg-black/40 flex flex-col items-center justify-center gap-1 cursor-pointer">
                  <Camera className="w-5 h-5 text-[#D4AF37]" />
                  <span className="text-[10px] font-bold">Photos ({selectedMedia.filter(m => m.type === 'PHOTO').length}/6)</span>
                  <input type="file" accept="image/*" multiple onChange={handlePhotoUpload} className="hidden" />
                </label>
                <label className="flex-1 p-3 rounded-xl border border-[#E5E0D5] dark:border-gray-800 bg-[#FAF7F0] dark:bg-black/40 flex flex-col items-center justify-center gap-1 cursor-pointer">
                  <Video className="w-5 h-5 text-purple-500" />
                  <span className="text-[10px] font-bold">Vidéos ({selectedMedia.filter(m => m.type === 'VIDEO').length}/2)</span>
                  <input type="file" accept="video/*" multiple onChange={handleVideoUpload} className="hidden" />
                </label>
              </div>

              {selectedMedia.length > 0 && (
                <div className="grid grid-cols-4 gap-2">
                  {selectedMedia.map(m => (
                    <div key={m.id} className="relative aspect-square rounded-lg overflow-hidden border border-gray-200 dark:border-gray-800 bg-black" style={{ backgroundColor: '#09090b' }}>
                      {m.type === 'PHOTO' ? (
                        <img 
                          src={m.preview} 
                          className="w-full h-full object-cover select-none" 
                          draggable={false}
                          onContextMenu={(e) => e.preventDefault()}
                          style={{ WebkitTouchCallout: 'none', userSelect: 'none' }}
                        />
                      ) : (
                        <video 
                          src={m.preview} 
                          className="w-full h-full object-cover" 
                          muted 
                          controlsList="nodownload noremoteplayback"
                          disablePictureInPicture
                          onContextMenu={(e) => e.preventDefault()}
                        />
                      )}
                      <button 
                        onClick={() => handleRemoveMedia(m.id)}
                        className="absolute top-0.5 right-0.5 p-1 rounded-full bg-black/60 text-white z-20"
                      >
                        <X className="w-2 h-2" />
                      </button>

                      {(m.status === 'COMPRESSING' || m.status === 'UPLOADING') && (
                        <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center z-10 p-1">
                          <RefreshCw className="w-3.5 h-3.5 text-white animate-spin mb-1" />
                          <span className="text-[8px] font-black text-white text-center leading-tight">
                            {m.statusText || `${m.progress}%`}
                          </span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 4. PROGRAMMATION */}
        <div className="rounded-2xl border border-[#E5E0D5] dark:border-gray-800 bg-white dark:bg-[#0A0A0A] overflow-hidden">
          <button 
            onClick={() => toggleSection('programming')}
            className="w-full p-4 flex items-center justify-between hover:bg-black/[0.02] transition-colors"
          >
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#D4AF37]" />
              <span className="text-xs font-black uppercase tracking-wider">Programmation</span>
            </div>
            <ChevronDown className={`w-4 h-4 transition-transform ${openSections.programming ? 'rotate-180' : ''}`} />
          </button>

          {openSections.programming && (
            <div className="p-4 pt-0 space-y-4 animate-in fade-in">
              <div className="flex gap-2">
                <button 
                  onClick={() => setIsIndefinite(true)}
                  className={`flex-1 p-3 rounded-xl border flex flex-col items-center gap-1 transition-all ${isIndefinite ? 'bg-[#D4AF37]/10 border-[#D4AF37] text-[#8A6A12] dark:text-[#D4AF37]' : 'border-[#E5E0D5] dark:border-gray-800'}`}
                >
                  <Infinity className="w-5 h-5" />
                  <span className="text-[10px] font-black uppercase">Sans durée</span>
                </button>
                <button 
                  onClick={() => setIsIndefinite(false)}
                  className={`flex-1 p-3 rounded-xl border flex flex-col items-center gap-1 transition-all ${!isIndefinite ? 'bg-[#D4AF37]/10 border-[#D4AF37] text-[#8A6A12] dark:text-[#D4AF37]' : 'border-[#E5E0D5] dark:border-gray-800'}`}
                >
                  <Calendar className="w-5 h-5" />
                  <span className="text-[10px] font-black uppercase">Calendrier</span>
                </button>
              </div>

              {!isIndefinite && (
                <div className="space-y-3 p-3 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 animate-in slide-in-from-top-2">
                  <div className="space-y-1">
                    <label className="text-[9px] font-black uppercase text-gray-500">Date de début</label>
                    <input 
                      type="datetime-local"
                      value={validFrom}
                      onChange={e => setValidFrom(e.target.value)}
                      className="w-full bg-transparent text-xs outline-none"
                    />
                  </div>
                  <div className="h-px bg-gray-200 dark:bg-gray-800" />
                  <div className="space-y-1">
                    <label className="text-[9px] font-black uppercase text-gray-500">Date de fin</label>
                    <input 
                      type="datetime-local"
                      value={validUntil}
                      onChange={e => setValidUntil(e.target.value)}
                      className="w-full bg-transparent text-xs outline-none"
                    />
                  </div>
                  <p className="text-[9px] text-[#6B6661] italic">Note : Fuseau horaire Africa/Abidjan (GMT+0)</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 5. RÉGLAGES DE LA PUBLICATION */}
        <div className="rounded-2xl border border-[#E5E0D5] dark:border-gray-800 bg-white dark:bg-[#0A0A0A] overflow-hidden">
          <button 
            type="button"
            onClick={() => toggleSection('settings')}
            className="w-full p-4 flex items-center justify-between hover:bg-black/[0.02] transition-colors"
          >
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#D4AF37]" />
              <span className="text-xs font-black uppercase tracking-wider">Réglages de la publication</span>
            </div>
            <ChevronDown className={`w-4 h-4 transition-transform ${openSections.settings ? 'rotate-180' : ''}`} />
          </button>

          {openSections.settings && (
            <div className="p-4 pt-0 space-y-4 animate-in fade-in">
              <div className="flex items-center justify-between p-3 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800">
                <div className="space-y-0.5">
                  <span className="text-[11px] font-bold block">Désactiver les J'aime</span>
                  <span className="text-[9px] text-gray-500">Masque les boutons de vote pour cette publication</span>
                </div>
                <button
                  type="button"
                  onClick={() => setLikesDisabled(!likesDisabled)}
                  className={`w-10 h-5 rounded-full transition-all relative ${likesDisabled ? 'bg-[#D4AF37]' : 'bg-gray-300 dark:bg-gray-700'}`}
                >
                  <div className={`absolute top-1 w-3 h-3 rounded-full bg-white transition-all ${likesDisabled ? 'right-1' : 'left-1'}`} />
                </button>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800">
                <div className="space-y-0.5">
                  <span className="text-[11px] font-bold block">Désactiver les commentaires</span>
                  <span className="text-[9px] text-gray-500">Empêche les réponses citoyennes sur ce signalement</span>
                </div>
                <button
                  type="button"
                  onClick={() => setCommentsDisabled(!commentsDisabled)}
                  className={`w-10 h-5 rounded-full transition-all relative ${commentsDisabled ? 'bg-[#D4AF37]' : 'bg-gray-300 dark:bg-gray-700'}`}
                >
                  <div className={`absolute top-1 w-3 h-3 rounded-full bg-white transition-all ${commentsDisabled ? 'right-1' : 'left-1'}`} />
                </button>
              </div>
            </div>
          )}
        </div>

      </div>

      {/* Footer Submit Button */}
      <div className="fixed bottom-0 left-0 right-0 p-4 bg-white/80 dark:bg-black/80 backdrop-blur-md border-t border-[#E5E0D5] dark:border-gray-800 z-30">
        <button 
          onClick={executeFinalSubmit}
          disabled={isSubmitting}
          className="w-full h-14 py-4 rounded-2xl bg-gradient-to-r from-[#D4AF37] to-[#B8860B] text-black font-black text-sm uppercase tracking-widest shadow-xl flex items-center justify-center gap-2 active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isSubmitting ? (
            <span className="flex items-center justify-center gap-2 text-black font-black text-sm uppercase tracking-widest whitespace-nowrap">
              <RefreshCw className="w-5 h-5 animate-spin shrink-0 text-black" />
              <span>Envoi en cours…</span>
            </span>
          ) : (
            <span className="flex items-center justify-center gap-2 text-black font-black text-sm uppercase tracking-widest whitespace-nowrap">
              <Send className="w-5 h-5 shrink-0" />
              <span>Publier le Signal Souverain</span>
            </span>
          )}
        </button>
        {isSubmitting && (
          <p className="text-center text-xs text-neutral-400 dark:text-neutral-500 font-medium mt-1.5">
            Ne ferme pas l'application
          </p>
        )}
      </div>

      {/* MODALS */}
      {showSearchModal && (
        <LocationSearchModal
          isOpen={showSearchModal}
          selectedCity={selectedCity}
          onClose={() => setShowSearchModal(false)}
          onSelect={(point: GeographicPoint) => {
            setSelectedCoordinates({ lat: point.lat, lng: point.lng });
            setAddressName(point.name);
            setShowSearchModal(false);
          }}
        />
      )}

      {showMapPicker && (
        <LocationMapPickerModal
          isOpen={showMapPicker}
          selectedCity={selectedCity}
          initialLocation={null}
          onClose={() => setShowMapPicker(false)}
          onConfirm={(loc: CitizenPublicationLocation) => {
            const lat = loc.latitude ?? loc.lat ?? selectedCity.lat;
            const lng = loc.longitude ?? loc.lng ?? selectedCity.lng;
            setSelectedCoordinates({ lat, lng });
            if (loc.district) setDistrict(loc.district);
            if (loc.addressName) setAddressName(loc.addressName);
            setShowMapPicker(false);
          }}
        />
      )}
    </div>
  );
};

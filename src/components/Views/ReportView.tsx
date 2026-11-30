import { consumeVoiceReport } from '../../utils/voiceReportFlag';
import React, { useState, useRef, useEffect } from 'react';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { analyzeScamInput } from '../../shared/scamEngine';
import { 
  AlertTriangle, 
  MapPin, 
  Search, 
  Camera, 
  Video, 
  Send, 
  Sparkles, 
  Navigation, 
  CheckCircle2, 
  Award, 
  Mic, 
  WifiOff, 
  Check, 
  Edit3, 
  ShieldCheck, 
  Clock, 
  RefreshCw, 
  XCircle, 
  FileText, 
  ChevronDown, 
  Layers, 
  X, 
  AlertCircle, 
  Info, 
  Settings,
  Loader2,
  Aperture
} from 'lucide-react';
import { IncidentType, CityPreset, CitizenPublicationLocation, GeographicPoint, MediaItem } from '../../types';
import { getExpirationDurationHours } from '../../config/expirationConfig';
import { addIncident, AddIncidentResult } from '../../utils/storage';
import { MediaJobQueue } from '../../services/MediaJobQueue';
import { VideoTrimModal } from '../shared/VideoTrimModal';
import { trimVideoFile } from '../../utils/videoCompression';
import { useAuth } from '../../context/AuthContext';
import { useSubFeature } from '../../context/ModuleRegistryContext';
import { waitForAuthenticatedUser } from '../../services/AuthService';
import { LocationService } from '../../services/LocationService';
import { NotificationService } from '../../services/NotificationService';
import { MediaUploadService } from '../../services/MediaUploadService';
import { useSentinelPass } from '../../hooks/useSentinelPass';
import { TerritoryRegistryRepository } from '../../repositories/TerritoryRegistryRepository';
import { OfflineReportQueue, QueuedReportPayload } from '../../services/OfflineReportQueue';
import { LocationMapPickerModal } from '../Publications/LocationMapPickerModal';
import { LocationSearchModal } from '../Publications/LocationSearchModal';
import { isFounderOrCofounder, getPublicAuthorName, getSafePublicAvatar } from '../../utils/publicIdentity';
import { IncidentRepository } from '../../repositories/IncidentRepository';
import { UserAvatar } from '../shared/UserAvatar';
import { assertEmailVerifiedForAction, UNVERIFIED_EMAIL_ACTION_MESSAGE } from '../../utils/emailVerificationGuard';

import { PrefillReportDraftParams } from '../../services/copilotActions';

interface ReportViewProps {
  selectedCity: CityPreset;
  onReportSuccess: () => void;
  onBack?: () => void;
  onClose?: () => void;
  initialDescription?: string;
  initialMediaFiles?: File[];
  initialDraft?: PrefillReportDraftParams;
}

export type SubmissionState = 'DRAFT' | 'SUBMITTING' | 'SUBMITTED' | 'QUEUED_OFFLINE' | 'FAILED';

const INCIDENT_TYPES: { type: IncidentType; label: string; icon: string; bg: string; border: string }[] = [
  { type: 'accident', label: 'Accident', icon: '🚗', bg: 'bg-amber-500/10', border: 'border-amber-500/40' },
  { type: 'inondation', label: 'Inondation', icon: '🌧️', bg: 'bg-blue-500/10', border: 'border-blue-500/40' },
  { type: 'incendie', label: 'Incendie', icon: '🔥', bg: 'bg-red-500/10', border: 'border-red-500/40' },
  { type: 'route_bloquee', label: 'Route bloquée', icon: '🚧', bg: 'bg-orange-500/10', border: 'border-orange-500/40' },
  { type: 'trafic', label: 'Gros Trafic', icon: '🚦', bg: 'bg-yellow-500/10', border: 'border-yellow-500/40' },
  { type: 'coupure', label: 'Coupure d\'eau/courant', icon: '⚡', bg: 'bg-[#D4AF37]/10', border: 'border-[#D4AF37]/40' },
  { type: 'danger', label: 'Danger / Agression', icon: '🚨', bg: 'bg-rose-500/10', border: 'border-rose-500/40' },
  { type: 'autre', label: 'Autre Incident', icon: '📍', bg: 'bg-gray-500/10', border: 'border-gray-500/40' }
];

const SUBTYPES_BY_INCIDENT_TYPE: Record<string, string[]> = {
  accident: ['Voiture', 'Moto', 'Piéton', 'Camion', 'Transport en commun'],
  inondation: ['Rue inondée', 'Maison touchée', 'Pont coupé', 'Caniveau débordé'],
  incendie: ['Habitation', 'Marché', 'Végétation / Brousse', 'Véhicule'],
  route_bloquee: ['Arbre tombé', 'Travaux', 'Véhicule en panne', 'Manifestation'],
  trafic: ['Ralentissement', 'Embouteillage dense', 'Feux hors service'],
  coupure: ['Eau coupée', 'Électricité coupée', 'Réseau / Fibre'],
  danger: ['Agression', 'Vol / Cambriolage', 'Individu suspect', 'Animal dangereux'],
  autre: ['Voirie', 'Éclairage public', 'Déchets']
};

const PRESET_TAGS = [
  'Circulation bloquée',
  'Passage dangereux',
  'Feux tricolores hors service',
  'Chaussée inondée',
  'Coupure d\'électricité générale',
  'Véhicules accidentés'
];

interface SelectedMedia {
  id: string;
  file: File;
  preview: string;
  type: 'PHOTO' | 'VIDEO';
  status: 'PENDING' | 'COMPRESSING' | 'UPLOADING' | 'SUCCESS' | 'ERROR';
  progress: number;
  statusText?: string;
  error?: string;
  technicalDetail?: string;
  url?: string;
  posterUrl?: string;
}

/** Précisions facultatives du bloc « Plus de détails » (affichées en pastilles sur la carte). */
const PEOPLE_COUNT_OPTIONS = [
  { value: '1', label: '1 personne' },
  { value: '2-5', label: '2 à 5 personnes' },
  { value: '6-10', label: '6 à 10 personnes' },
  { value: '10+', label: 'Plus de 10 personnes' }
];
const WITNESS_OPTIONS = [
  { value: 'direct', label: '👁️ Vu directement', pastille: 'Vu directement' },
  { value: 'rapporte', label: '🗣️ Rapporté par autrui', pastille: 'Rapporté par autrui' }
];
const INCIDENT_TIME_OPTIONS = [
  { value: 'maintenant', label: 'Maintenant', pastille: '' },
  { value: '15min', label: 'Il y a 15 min', pastille: 'Il y a 15 min' },
  { value: '1h', label: 'Il y a 1 h', pastille: 'Il y a 1 h' },
  { value: 'plusieurs_heures', label: 'Il y a plusieurs heures', pastille: 'Il y a plusieurs heures' }
];

export const ReportView: React.FC<ReportViewProps> = ({ selectedCity, onReportSuccess, onBack, onClose, initialDescription, initialMediaFiles, initialDraft }) => {
  const { isGuest, firebaseUser, user, triggerAuthRequiredModal } = useAuth();
  const isFounder = isFounderOrCofounder(user || firebaseUser);
  const descSub = useSubFeature('report_desc');
  const photoSub = useSubFeature('report_photo');
  const videoSub = useSubFeature('report_video');
  const audioSub = useSubFeature('report_audio');

  // Réglages d'interaction (J'aime & Commentaires)
  const [allowLikes, setAllowLikes] = useState(true);
  const [allowComments, setAllowComments] = useState(true);
  const [showInteractionSettings, setShowInteractionSettings] = useState(false);

  // Sub-features pour les détails
  const peopleCountSub = useSubFeature('report_field_people_count');
  const accessibilitySub = useSubFeature('report_field_accessibility');
  const witnessTypeSub = useSubFeature('report_field_witness_type');
  const incidentTimeSub = useSubFeature('report_field_incident_time');
  const proximityHelpSub = useSubFeature('report_field_proximity_help');

  const sentinelPass = useSentinelPass();

  const [type, setType] = useState<IncidentType>(initialDraft?.type || 'accident');
  const [district, setDistrict] = useState(initialDraft?.district || '');
  const [addressName, setAddressName] = useState(initialDraft?.addressName || '');
  const [description, setDescription] = useState(initialDraft?.description || initialDescription || '');
  const { isModuleVisible: reportRegistryVisible } = useModuleRegistry();
  // Alerte anti-arnaque (module « report_scam_hint ») : analyse locale, rien n'est envoyé.
  const scamHint = React.useMemo(() => {
    if (!reportRegistryVisible('report_scam_hint') || description.trim().length < 15) return null;
    const a = analyzeScamInput(description);
    return a.level === 'PEU_DE_SIGNAUX' ? null : { level: a.level, signals: (a.signals || []).map((x: any) => String(x.label || x)) };
  }, [description, reportRegistryVisible]);
  const [severity, setSeverity] = useState<'faible' | 'modere' | 'eleve' | 'critique'>(
    (initialDraft?.severity as any) || 'modere'
  );

  useEffect(() => {
    if (initialDraft) {
      if (initialDraft.type) setType(initialDraft.type);
      if (initialDraft.severity) setSeverity(initialDraft.severity as any);
      if (initialDraft.district) setDistrict(initialDraft.district);
      if (initialDraft.addressName) setAddressName(initialDraft.addressName);
      if (initialDraft.description) setDescription(initialDraft.description);
      const draftLat = (initialDraft as any).latitude ?? (initialDraft as any).lat;
      const draftLng = (initialDraft as any).longitude ?? (initialDraft as any).lng;
      if (typeof draftLat === 'number' && typeof draftLng === 'number') {
        setGpsLocation({ lat: draftLat, lng: draftLng });
        setSelectedCoordinates({ lat: draftLat, lng: draftLng });
      }
    }
  }, [initialDraft]);

  // Brouillon local (texte, type, gravité, quartier) : reste sur le téléphone, sans photo ni vidéo
  const draftKey = `afrisos_report_draft_v1_${firebaseUser?.uid || 'anon'}`;
  const [savedDraft, setSavedDraft] = useState<any>(null);
  const [draftNotice, setDraftNotice] = useState('');
  useEffect(() => {
    try {
      const raw = localStorage.getItem(draftKey);
      setSavedDraft(raw ? JSON.parse(raw) : null);
    } catch {
      setSavedDraft(null);
    }
  }, [draftKey]);
  const saveDraft = () => {
    try {
      const d = { type, severity, district, addressName, description, savedAt: new Date().toISOString() };
      localStorage.setItem(draftKey, JSON.stringify(d));
      setSavedDraft(d);
      setDraftNotice('✅ Brouillon enregistré. Tu pourras le reprendre ici.');
    } catch {
      setDraftNotice("Impossible d'enregistrer le brouillon sur ce téléphone.");
    }
    setTimeout(() => setDraftNotice(''), 3500);
  };
  const resumeDraft = () => {
    if (!savedDraft) return;
    if (savedDraft.type) setType(savedDraft.type);
    if (savedDraft.severity) setSeverity(savedDraft.severity);
    if (savedDraft.district) setDistrict(savedDraft.district);
    if (savedDraft.addressName) setAddressName(savedDraft.addressName);
    if (savedDraft.description) setDescription(savedDraft.description);
  };
  const discardDraft = () => {
    try { localStorage.removeItem(draftKey); } catch {}
    setSavedDraft(null);
  };

  const [selectedMedia, setSelectedMedia] = useState<SelectedMedia[]>([]);
  // Découpe de vidéo (fenêtre « choisissez la partie à garder »)
  const [trimTarget, setTrimTarget] = useState<{ file: File; duration: number; mediaId?: string } | null>(null);
  const [trimBusy, setTrimBusy] = useState(false);
  const [trimProgress, setTrimProgress] = useState(0);
  const [trimError, setTrimError] = useState<string | null>(null);
  const [mediaAspectRatio, setMediaAspectRatio] = useState<number | null>(null);

  const initialDraftLat = (initialDraft as any)?.latitude ?? (initialDraft as any)?.lat;
  const initialDraftLng = (initialDraft as any)?.longitude ?? (initialDraft as any)?.lng;
  const hasInitialCoords = typeof initialDraftLat === 'number' && typeof initialDraftLng === 'number';

  const [gpsLocation, setGpsLocation] = useState<{ lat: number; lng: number } | null>(
    hasInitialCoords ? { lat: initialDraftLat, lng: initialDraftLng } : null
  );
  const [selectedCoordinates, setSelectedCoordinates] = useState<{ lat: number; lng: number } | null>(
    hasInitialCoords ? { lat: initialDraftLat, lng: initialDraftLng } : null
  );
  const [locationSource, setLocationSource] = useState<'GPS' | 'SEARCH' | 'MAP' | 'DEFAULT'>('DEFAULT');

  const [gpsStatus, setGpsStatus] = useState<'AUTHORIZED' | 'DENIED' | 'UNAVAILABLE' | 'TIMEOUT' | 'NOT_REQUESTED'>('NOT_REQUESTED');
  const [gpsErrorMessage, setGpsErrorMessage] = useState<string | null>(null);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);

  const [showMapPicker, setShowMapPicker] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [isLocating, setIsLocating] = useState(false);

  const [submissionState, setSubmissionState] = useState<SubmissionState>('DRAFT');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadStatusText, setUploadStatusText] = useState('Traitement & Transmission...');
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [lastReportResult, setLastReportResult] = useState<AddIncidentResult | null>(null);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  const [showConfirmationModal, setShowConfirmationModal] = useState(false);

  const [isListening, setIsListening] = useState(false);
  const [transcriptDraft, setTranscriptDraft] = useState('');
  const [showTranscriptReview, setShowTranscriptReview] = useState(false);

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);

  const [aiAnalysis, setAiAnalysis] = useState<{
    summary?: string;
    suggestedType?: IncidentType;
    suggestedSeverity?: 'faible' | 'modere' | 'eleve' | 'critique';
    detectedLocation?: string;
    confidenceScore?: number;
  } | null>(null);
  const [isAnalyzingAi, setIsAnalyzingAi] = useState(false);

  const [subtype, setSubtype] = useState<string>('');
  const [currentStatus] = useState<'en_cours' | 'en_amelioration' | 'termine'>('en_cours');
  const [hasCasualties, setHasCasualties] = useState<'oui' | 'non' | 'inconnu' | ''>('');
  const [servicesNeeded, setServicesNeeded] = useState<string[]>([]);
  const [ongoingDanger, setOngoingDanger] = useState<'oui' | 'non' | ''>('');

  const [peopleCount, setPeopleCount] = useState<string>('');
  const [accessibility, setAccessibility] = useState<string>('');
  const [witnessType, setWitnessType] = useState<string>('');
  const [incidentTime, setIncidentTime] = useState<string>('maintenant');
  const [proximityHelp, setProximityHelp] = useState<boolean>(false);

  const [showVideoInfo, setShowVideoInfo] = useState(false);
  const [showInfoPopup, setShowInfoPopup] = useState(false);

  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  const [showMoreDetails, setShowMoreDetails] = useState(false);

  const submissionLockRef = useRef(false);
  const mediaRecorderRef = useRef<any>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerIntervalRef = useRef<any>(null);
  const recognitionRef = useRef<any>(null);

  // Online / Offline monitor
  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Initial media files process
  useEffect(() => {
    if (initialMediaFiles && initialMediaFiles.length > 0) {
      processFiles(initialMediaFiles);
    }
  }, []);

  // Nettoyage des URLs d'aperçu à la fermeture du composant
  useEffect(() => {
    return () => {
      selectedMedia.forEach(m => {
        if (m.preview && m.preview.startsWith('blob:')) {
          try { URL.revokeObjectURL(m.preview); } catch (_) {}
        }
      });
    };
  }, [selectedMedia]);

  const handleRequestGpsLocation = async () => {
    setIsLocating(true);
    setGpsStatus('NOT_REQUESTED');
    setGpsErrorMessage(null);
    try {
      const pos = await LocationService.getCurrentPosition();
      setGpsLocation({ lat: pos.lat, lng: pos.lng });
      setSelectedCoordinates({ lat: pos.lat, lng: pos.lng });
      setLocationSource('GPS');
      setGpsStatus('AUTHORIZED');
      setGpsAccuracy(pos.accuracy || 15);
      if (pos.addressName) {
        setDistrict(pos.addressName);
        setAddressName(pos.addressName);
      }
    } catch (err: any) {
      setGpsStatus('UNAVAILABLE');
      setGpsErrorMessage(err?.message || 'Erreur de géolocalisation');
    } finally {
      setIsLocating(false);
    }
  };

  const handleSelectSearchPoint = (point: GeographicPoint) => {
    setSelectedCoordinates({ lat: point.lat, lng: point.lng });
    setGpsLocation({ lat: point.lat, lng: point.lng });
    setLocationSource('SEARCH');
    setGpsStatus('AUTHORIZED');
    if (point.district) setDistrict(point.district);
    if (point.name) setAddressName(point.name);
    setShowSearchModal(false);
  };

  // Durée d'une vidéo (0 si illisible : on ne bloque jamais l'utilisateur pour cela).
  const safeVideoDuration = async (file: File): Promise<number> => {
    try {
      return await MediaUploadService.readVideoDuration(file);
    } catch {
      return 0;
    }
  };

  const processFiles = async (files: File[]) => {
    for (const file of files) {
      const isVideo = file.type.startsWith('video/');
      const isImage = file.type.startsWith('image/');
      if (!isImage && !isVideo) continue;

      const mediaType = isVideo ? 'VIDEO' : 'PHOTO';
      const existingCount = selectedMedia.filter(m => m.type === mediaType).length;
      const maxCount = isVideo ? 1 : 6;
      if (existingCount >= maxCount) {
        alert(isVideo ? 'Une seule vidéo par signalement (60 secondes maximum).' : `Maximum ${maxCount} photos autorisées.`);
        continue;
      }
      if (isVideo) {
        const seconds = await safeVideoDuration(file);
        if (seconds > 60.5) {
          // Trop longue : on propose de choisir la partie à garder (60 secondes maximum).
          setTrimError(null);
          setTrimProgress(0);
          setTrimTarget({ file, duration: seconds });
          continue;
        }
      }

      const id = `media_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
      const preview = URL.createObjectURL(file);

      const newItem: SelectedMedia = {
        id,
        file,
        preview,
        type: mediaType,
        status: 'PENDING',
        progress: 0
      };

      setSelectedMedia(prev => [...prev, newItem]);

      if (isImage) {
        try {
          setSelectedMedia(prev => prev.map(m => m.id === id ? { ...m, status: 'COMPRESSING', progress: 30 } : m));
          const compressedFile = await MediaUploadService.compressImage(file);
          const compressedPreview = URL.createObjectURL(compressedFile);
          setSelectedMedia(prev => prev.map(m => m.id === id ? {
            ...m,
            file: compressedFile,
            preview: compressedPreview,
            status: 'PENDING',
            progress: 100
          } : m));
        } catch {
          setSelectedMedia(prev => prev.map(m => m.id === id ? { ...m, status: 'PENDING', progress: 100 } : m));
        }
      }
    }
  };

  const handleTrimConfirm = async (startSec: number, endSec: number) => {
    const target = trimTarget;
    if (!target || trimBusy) return;
    setTrimBusy(true);
    setTrimError(null);
    setTrimProgress(0);
    try {
      const trimmed = await trimVideoFile(target.file, startSec, endSec, (p) => setTrimProgress(p));
      setTrimTarget(null);
      if (target.mediaId) {
        // Modification d'une vidéo déjà choisie : on remplace le fichier et l'aperçu.
        const newPreview = URL.createObjectURL(trimmed);
        setSelectedMedia(prev => prev.map(m => m.id === target.mediaId ? { ...m, file: trimmed, preview: newPreview, status: 'PENDING', progress: 100 } : m));
      } else {
        // Nouvelle vidéo trop longue : la partie gardée suit le chemin normal d'ajout.
        await processFiles([trimmed]);
      }
    } catch (err: any) {
      console.warn('[ReportView] Découpe vidéo échouée :', err);
      setTrimError(err?.message || 'La découpe a échoué. Réessayez dans un instant.');
    } finally {
      setTrimBusy(false);
    }
  };

  const handleEditVideo = async (media: SelectedMedia) => {
    const seconds = await safeVideoDuration(media.file);
    if (!(seconds > 0)) {
      alert('Impossible de lire cette vidéo pour la modifier. Supprimez-la et choisissez-en une autre.');
      return;
    }
    setTrimError(null);
    setTrimProgress(0);
    setTrimTarget({ file: media.file, duration: seconds, mediaId: media.id });
  };

  const [showCameraMenu, setShowCameraMenu] = useState(false);

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processFiles(Array.from(e.target.files));
      e.target.value = '';
    }
  };

  const handleVideoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processFiles(Array.from(e.target.files));
      e.target.value = '';
    }
  };

  const handleToggleAudioRecording = async () => {
    if (isRecording) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      setIsRecording(false);
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    } else {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioChunksRef.current = [];
        const recorder = new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) audioChunksRef.current.push(e.data);
        };

        recorder.onstop = () => {
          const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
          const url = URL.createObjectURL(audioBlob);
          setAudioUrl(url);
          stream.getTracks().forEach(t => t.stop());
        };

        recorder.start();
        setIsRecording(true);
        setRecordingSeconds(0);
        timerIntervalRef.current = setInterval(() => {
          setRecordingSeconds(prev => prev + 1);
        }, 1000);
      } catch {
        alert("Impossible d'accéder au microphone.");
      }
    }
  };

  const handleAnalyzeWithAi = async () => {
    if (!description.trim()) {
      setAiAnalysis({
        summary: "Écrivez d'abord la description de l'incident (quelques mots suffisent), puis relancez l'analyse.",
        suggestedType: type,
        suggestedSeverity: severity,
        confidenceScore: 0
      });
      return;
    }
    setIsAnalyzingAi(true);
    try {
      // 1) Analyse par l'IA du serveur (comprend le sens de la phrase)
      try {
        const token = await (firebaseUser as any)?.getIdToken?.();
        if (token) {
          // Si le serveur tarde (plus de 9 s), on bascule sur l'analyse locale au lieu de rester bloqué.
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 9000);
          let r: Response;
          try {
            r = await fetch('/api/report/analyze', {
              method: 'POST',
              headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
              body: JSON.stringify({ description }),
              signal: ctrl.signal
            });
          } finally {
            clearTimeout(timer);
          }
          const j = await r.json().catch(() => ({}));
          if (r.ok && j.success && j.type && j.severity) {
            setType(j.type as IncidentType);
            setSeverity(j.severity);
            setSubtype('');
            setAiAnalysis({
              summary: `AfriSOS Intelligence : ${INCIDENT_TYPES.find(t => t.type === j.type)?.label || j.type} · gravité ${String(j.severity).toUpperCase()}${j.reason ? ' — ' + j.reason : ''}`,
              suggestedType: j.type,
              suggestedSeverity: j.severity,
              confidenceScore: 0.9
            });
            return;
          }
        }
      } catch {
        // on bascule sur l'analyse locale ci-dessous
      }
      // 2) Repli : analyse locale par mots-clés
      const lower = description.toLowerCase();
      let suggestedType: IncidentType = 'autre';
      if (lower.includes('accident') || lower.includes('choc') || lower.includes('collision')) suggestedType = 'accident';
      else if (lower.includes('feu') || lower.includes('incendie') || lower.includes('fumée')) suggestedType = 'incendie';
      else if (lower.includes('eau') || lower.includes('inondation') || lower.includes('pluie')) suggestedType = 'inondation';
      else if (lower.includes('route') || lower.includes('barrage') || lower.includes('travaux')) suggestedType = 'route_bloquee';
      else if (lower.includes('embouteillage') || lower.includes('bouchon') || lower.includes('trafic')) suggestedType = 'trafic';
      else if (lower.includes('courant') || lower.includes('électricité') || lower.includes('coupure')) suggestedType = 'coupure';
      else if (lower.includes('agression') || lower.includes('danger') || lower.includes('vol')) suggestedType = 'danger';

      let suggestedSeverity: 'faible' | 'modere' | 'eleve' | 'critique' = 'modere';
      if (lower.includes('mort') || lower.includes('grave') || lower.includes('sang') || lower.includes('urgent')) suggestedSeverity = 'critique';
      else if (lower.includes('important') || lower.includes('blessé') || lower.includes('bloqué')) suggestedSeverity = 'eleve';
      else if (lower.includes('petit') || lower.includes('mineur')) suggestedSeverity = 'faible';

      setType(suggestedType);
      setSeverity(suggestedSeverity);
      setAiAnalysis({
        summary: `Analyse complétée : Type recommandé [${suggestedType.toUpperCase()}], Gravité [${suggestedSeverity.toUpperCase()}].`,
        suggestedType,
        suggestedSeverity,
        confidenceScore: 0.92
      });
    } catch {
      // Ignorer les erreurs
    } finally {
      setIsAnalyzingAi(false);
    }
  };

  // Texte venu du micro de la carte : on devine le type et la gravité une seule fois (rien n'est envoyé).
  useEffect(() => {
    if (initialDescription && initialDescription.trim() && consumeVoiceReport()) {
      handleAnalyzeWithAi();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDescription]);

  // Validation Formulaire
  const isLocationValid = Boolean(district.trim() !== '' && (selectedCoordinates !== null || gpsLocation !== null));
  const isDescriptionValid = description.trim().length >= 10;
  const isCategoryValid = Boolean(type);
  const isFormValid = isLocationValid && isDescriptionValid && isCategoryValid && !isSubmitting;

  const handlePreSubmitCheck = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isGuest || !firebaseUser) {
      triggerAuthRequiredModal("Pour publier un signalement d'incident, vous devez vous connecter avec votre compte Google.");
      return;
    }
    if (!assertEmailVerifiedForAction(user || firebaseUser)) {
      setSubmissionError(UNVERIFIED_EMAIL_ACTION_MESSAGE);
      return;
    }
    if (!isFormValid) {
      if (!isCategoryValid) alert('Veuillez sélectionner une catégorie d\'incident.');
      else if (!isDescriptionValid) alert('Veuillez fournir une description d\'au moins 10 caractères.');
      else if (!isLocationValid) alert('Veuillez choisir votre position sur le terrain (GPS, recherche ou carte).');
      return;
    }

    const lat = selectedCoordinates?.lat ?? gpsLocation?.lat ?? selectedCity.lat;
    const lng = selectedCoordinates?.lng ?? gpsLocation?.lng ?? selectedCity.lng;
    const territory = TerritoryRegistryRepository.getTerritoryForCoordinates(lat, lng);

    if (territory && !TerritoryRegistryRepository.isTerritoryOpen(territory.id)) {
      alert('Merci de ta confiance 💛 AfriSOS n\'est pas encore disponible dans cette zone, mais nous y travaillons. Tu peux déjà utiliser AfriSOS à Abidjan.');
      return;
    }

    setShowConfirmationModal(true);
  };

  const executeFinalSubmit = async () => {
    if (submissionLockRef.current) return;
    if (isGuest || !firebaseUser) {
      setShowConfirmationModal(false);
      triggerAuthRequiredModal("Pour publier un signalement d'incident, vous devez vous connecter avec votre compte Google.");
      return;
    }
    if (!assertEmailVerifiedForAction(user || firebaseUser)) {
      setShowConfirmationModal(false);
      setSubmissionError(UNVERIFIED_EMAIL_ACTION_MESSAGE);
      return;
    }

    submissionLockRef.current = true;
    setIsSubmitting(true);
    // Le suivi de l'envoi (pourcentage) est assuré par l'indicateur sous l'en-tête : on ferme la fenêtre du milieu tout de suite.
    setShowConfirmationModal(false);

    const title = `${INCIDENT_TYPES.find(t => t.type === type)?.label || "Incident"} · ${district}`;
    const lat = selectedCoordinates?.lat ?? gpsLocation?.lat ?? selectedCity.lat;
    const lng = selectedCoordinates?.lng ?? gpsLocation?.lng ?? selectedCity.lng;

    const enrichedDetails = [
      subtype || null,
      hasCasualties === "oui" ? "Blessés" : hasCasualties === "non" ? "Aucun blessé" : null,
      servicesNeeded.length > 0 ? servicesNeeded.join(", ") : null,
      ongoingDanger === "oui" ? "Danger présent" : null,
      peopleCountSub.active ? (PEOPLE_COUNT_OPTIONS.find(o => o.value === peopleCount)?.label || null) : null,
      witnessTypeSub.active ? (WITNESS_OPTIONS.find(o => o.value === witnessType)?.pastille || null) : null,
      incidentTimeSub.active ? (INCIDENT_TIME_OPTIONS.find(o => o.value === incidentTime)?.pastille || null) : null,
    ].filter(Boolean).join(" • ");

    // Préparer les médias pour la file d'attente persistante
    const filesMap = new Map<string, File>();
    const photosToUpload: { id: string; storageKey: string; name: string; size: number; finalUrl?: string; finalPosterUrl?: string }[] = [];
    const videosToUpload: { id: string; storageKey: string; name: string; size: number; duration?: number; finalUrl?: string; finalPosterUrl?: string }[] = [];
    const alreadyUploaded: { type: "PHOTO"; url: string; posterUrl?: string }[] = [];

    for (const m of selectedMedia) {
      if (m.url) {
        alreadyUploaded.push({ type: "PHOTO", url: m.url, posterUrl: m.posterUrl });
      } else if (m.file) {
        if (m.type === "VIDEO") {
          const storageKey = `offline_video_${Date.now()}_${m.id}`;
          filesMap.set(storageKey, m.file);
          videosToUpload.push({
            id: m.id,
            storageKey,
            name: m.file.name,
            size: m.file.size
          });
        } else {
          const storageKey = `offline_photo_${Date.now()}_${m.id}`;
          filesMap.set(storageKey, m.file);
          photosToUpload.push({
            id: m.id,
            storageKey,
            name: m.file.name,
            size: m.file.size
          });
        }
      }
    }

    const jobPayload = {
      sourceForm: 'REPORT' as const,
      title,
      type,
      subtype,
      details: enrichedDetails || undefined,
      description: description.trim(),
      location: {
        lat,
        lng,
        addressName: addressName || `${district}, ${selectedCity.name}`,
        city: selectedCity.name,
        district
      },
      city: selectedCity.name,
      district,
      severity,
      authorHasPass: sentinelPass.active,
      allowLikes,
      allowComments,
      photos: alreadyUploaded,
      photosToUpload: photosToUpload.length > 0 ? photosToUpload : undefined,
      videos: videosToUpload
    };

    // Enrôler dans la file MediaJobQueue avec délai maximum de 15 secondes
    try {
      const enqueuePromise = MediaJobQueue.enqueue(jobPayload, filesMap);
      let enqueueTimer: any;
      const timeoutPromise = new Promise<never>((_, reject) => {
        enqueueTimer = setTimeout(() => {
          reject(new Error("Délai de préparation du signalement dépassé (15s)"));
        }, 15000);
      });

      await Promise.race([enqueuePromise, timeoutPromise]).finally(() => {
        clearTimeout(enqueueTimer);
      });

      // Fermeture immédiate du résumé et du formulaire pour retour direct au fil SEULEMENT en cas de succès
      setShowConfirmationModal(false);
      try { localStorage.removeItem(draftKey); } catch {}
      onReportSuccess();
      if (onClose) onClose();
      else if (onBack) onBack();
    } catch (err: any) {
      console.error('[ReportView] Erreur MediaJobQueue.enqueue:', err);
      setShowConfirmationModal(false);
      setSubmissionError("La vidéo n'a pas pu être préparée pour l'envoi. Essaie une vidéo plus courte ou réessaie.");
    } finally {
      submissionLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleCloseForm = () => {
    if (onClose) onClose();
    else if (onBack) onBack();
  };

  return (
    <div className="w-full h-full flex flex-col bg-[#050505] light:bg-[#FBF9F4] text-white light:text-[#171513] font-sans overflow-hidden max-w-2xl mx-auto rounded-3xl border border-gray-800/80 light:border-[#E5E0D5] shadow-2xl">
      {/* 1. BARRE HAUTE (STICKY HEADER) */}
      <div className={`px-4 py-3 ${!onClose ? 'afrisos-safe-header' : ''} border-b border-gray-800 light:border-[#E5E0D5] bg-[#0E0E0E] light:bg-[#FFFFFF] flex items-center justify-between shrink-0 z-20`}>
        {(!onClose || onBack) && !onClose && (
          <button
            type="button"
            onClick={handleCloseForm}
            className="p-2 rounded-xl text-gray-400 light:text-[#6B6661] hover:text-white hover:bg-white/10 light:hover:bg-black/5 transition-all cursor-pointer w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center"
            aria-label="Fermer"
            title="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
        {onClose && <div className="w-9" />}


        <div className="text-center">
          <h1 className="text-sm font-black font-serif text-white light:text-[#171513] tracking-tight">
            Remplissez le formulaire
          </h1>
          {isOffline && (
            <span className="text-[10px] font-mono text-amber-400 font-bold block">
              📶 Mode Hors-ligne actif
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handlePreSubmitCheck}
          disabled={!isFormValid}
          className={`px-4 py-1.5 rounded-xl font-extrabold text-xs transition-all flex items-center gap-1.5 min-h-[36px] shadow-md cursor-pointer ${
            isFormValid
              ? 'bg-[#D4AF37] hover:bg-[#F3C649] text-black active:scale-95'
              : 'bg-gray-800 light:bg-gray-200 text-gray-500 light:text-gray-400 opacity-50 cursor-not-allowed'
          }`}
        >
          <Send className="w-3.5 h-3.5" />
          <span>Publier</span>
        </button>
      </div>

      {/* ZONE CONTENU DÉFILANT */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden p-4 space-y-4 afrisos-keyboard-scroll-pad">
        {/* Brouillon : reprendre / enregistrer (ajout discret, sans changer le formulaire) */}
        {savedDraft && !description.trim() && (
          <div data-testid="report-draft-banner" className="p-3 rounded-2xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 flex items-center gap-2 text-xs">
            <span className="flex-1 min-w-0 text-[#D4AF37] light:text-[#8a6d12] font-bold">
              📝 Tu as un brouillon{savedDraft.savedAt ? ` (${new Date(savedDraft.savedAt).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })})` : ''}
            </span>
            <button type="button" onClick={resumeDraft} className="px-3 min-h-[40px] rounded-xl bg-[#D4AF37] text-black font-extrabold cursor-pointer active:scale-95">Reprendre</button>
            <button type="button" onClick={discardDraft} className="px-3 min-h-[40px] rounded-xl border border-gray-500/50 text-gray-300 light:text-gray-700 font-bold cursor-pointer">Supprimer</button>
          </div>
        )}
        {description.trim().length > 0 && (
          <div className="flex items-center justify-end gap-3">
            {draftNotice && <span className="text-[11px] font-bold text-emerald-400 light:text-emerald-700">{draftNotice}</span>}
            <button
              type="button"
              data-testid="report-save-draft"
              onClick={saveDraft}
              className="px-3 min-h-[40px] rounded-xl border border-[#D4AF37]/50 text-[#D4AF37] light:text-[#8a6d12] text-xs font-bold cursor-pointer active:scale-95"
            >
              📝 Enregistrer en brouillon
            </button>
          </div>
        )}

        {/* BANNIÈRE D'ERREUR PRÉPARATION / ENVOI */}
        {submissionError && (
          <div
            data-testid="report-submission-error"
            className="p-3 bg-red-950/80 border border-red-500/80 rounded-2xl text-red-200 text-xs flex items-start gap-2 shadow-lg"
          >
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-bold">{submissionError}</p>
            </div>
            <button
              type="button"
              onClick={() => setSubmissionError(null)}
              className="text-red-400 hover:text-white p-1 cursor-pointer"
              aria-label="Fermer le message"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* 2. IDENTITÉ DU SIGNALEUR & PASTILLES (CATÉGORIE, LIEU, GRAVITÉ) */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-3">
            <UserAvatar
              src={getSafePublicAvatar(user, user?.publicAvatar)}
              name={getPublicAuthorName(user)}
              frameId={user?.avatarFrameId}
              auraId={user?.avatarAuraId}
              accessoryId={user?.avatarAccessoryId}
              size={40}
            />
            <div className="min-w-0">
              <span className="text-xs font-black text-white light:text-[#171513] block truncate">
                {getPublicAuthorName(user)}
              </span>
              <span className="text-[10px] text-gray-400 light:text-[#6B6661] block flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-emerald-500 shrink-0" />
                <span>Publication citoyenne • Les autres ne voient jamais ton vrai nom</span>
              </span>
            </div>
          </div>

          {/* 3 PASTILLES CLIQUABLES : CATÉGORIE, LIEU, GRAVITÉ */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {/* Pastille 1 : Catégorie */}
            <button
              type="button"
              onClick={() => setShowCategoryPicker(!showCategoryPicker)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 border cursor-pointer ${
                type
                  ? 'bg-[#D4AF37]/15 text-[#D4AF37] light:text-[#8C6D1F] border-[#D4AF37]/50'
                  : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
              }`}
            >
              <span>{INCIDENT_TYPES.find(t => t.type === type)?.icon || '🏷️'}</span>
              <span>{INCIDENT_TYPES.find(t => t.type === type)?.label || 'Choisir Catégorie *'}</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showCategoryPicker ? 'rotate-180' : ''}`} />
            </button>

            {/* Pastille 2 : Lieu */}
            <button
              type="button"
              onClick={() => setShowMapPicker(true)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 border cursor-pointer ${
                district
                  ? 'bg-blue-500/15 text-blue-400 light:text-blue-700 border-blue-500/40'
                  : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
              }`}
            >
              <MapPin className="w-3.5 h-3.5 text-blue-400" />
              <span className="truncate max-w-[160px]">
                {district ? `${district}, ${selectedCity.name}` : 'Choisir un lieu *'}
              </span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>

            {/* Pastille 3 : Gravité */}
            <button
              type="button"
              onClick={() => {
                const severities: ('faible' | 'modere' | 'eleve' | 'critique')[] = ['faible', 'modere', 'eleve', 'critique'];
                const nextIdx = (severities.indexOf(severity) + 1) % severities.length;
                setSeverity(severities[nextIdx]);
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 border cursor-pointer ${
                severity === 'critique'
                  ? 'bg-red-500/20 text-red-400 border-red-500/50'
                  : severity === 'eleve'
                  ? 'bg-orange-500/20 text-orange-400 border-orange-500/50'
                  : severity === 'modere'
                  ? 'bg-amber-500/20 text-amber-400 border-amber-500/50'
                  : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/50'
              }`}
              title="Cliquer pour changer le niveau de gravité"
            >
              <span>
                {severity === 'critique' ? '🔴 Critique' : severity === 'eleve' ? '🟠 Élevé' : severity === 'modere' ? '🟡 Modéré' : '🟢 Faible'}
              </span>
            </button>
          </div>
        </div>

        {/* PANNEAU SÉLECTION DE CATÉGORIE (si déplié) */}
        {showCategoryPicker && (
          <div className="p-3.5 rounded-2xl bg-[#111114] light:bg-[#FFFFFF] border border-[#D4AF37]/40 space-y-3 animate-in fade-in duration-150">
            <div className="flex items-center justify-between pb-1.5 border-b border-gray-800 light:border-[#E5E0D5]">
              <span className="text-xs font-black text-[#D4AF37] light:text-[#8C6D1F] uppercase font-mono">
                Sélectionnez la catégorie d'incident
              </span>
              <button
                type="button"
                onClick={() => setShowCategoryPicker(false)}
                className="text-gray-400 hover:text-white text-xs px-2 py-0.5"
              >
                Fermer
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {INCIDENT_TYPES.map((t) => (
                <button
                  type="button"
                  key={t.type}
                  onClick={() => {
                    setType(t.type);
                    setSubtype('');
                    setShowCategoryPicker(false);
                  }}
                  className={`p-2.5 rounded-xl border text-xs text-left transition-all flex items-center gap-2 cursor-pointer ${
                    type === t.type
                      ? 'bg-[#D4AF37]/25 border-[#D4AF37] font-black text-[#D4AF37] light:text-[#8C6D1F] shadow-sm ring-1 ring-[#D4AF37]/40'
                      : 'bg-zinc-900/90 light:bg-black/5 border-gray-700 light:border-[#E5E0D5] text-white light:text-[#171513] hover:border-[#D4AF37]/60 hover:text-[#D4AF37]'
                  }`}
                >
                  <span className="text-base shrink-0">{t.icon}</span>
                  <span className="truncate font-bold">{t.label}</span>
                </button>
              ))}
            </div>

            {/* Sous-types */}
            {SUBTYPES_BY_INCIDENT_TYPE[type] && (
              <div className="pt-2 border-t border-gray-800 light:border-[#E5E0D5]">
                <span className="text-[10px] font-bold text-gray-200 light:text-[#6B6661] uppercase tracking-wider block mb-1.5">
                  Précisez le type ({INCIDENT_TYPES.find(t => t.type === type)?.label}) :
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {SUBTYPES_BY_INCIDENT_TYPE[type].map((sub) => (
                    <button
                      type="button"
                      key={sub}
                      onClick={() => setSubtype(subtype === sub ? '' : sub)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold transition-all cursor-pointer ${
                        subtype === sub
                          ? 'bg-[#D4AF37] text-black shadow-md ring-2 ring-[#D4AF37]/50'
                          : 'bg-zinc-900 light:bg-black/5 text-white light:text-[#171513] border border-gray-700 light:border-[#E5E0D5] hover:border-[#D4AF37]'
                      }`}
                    >
                      {sub}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 3. GRAND CHAMP DE TEXTE PRINCIPAL */}
        <div className="relative space-y-1">
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={!descSub.active}
            placeholder="Que se passe-t-il ? Décrivez précisément la situation (minimum 10 caractères)..."
            rows={4}
            className="w-full p-3.5 rounded-2xl bg-[#0E0E10] light:bg-[#FFFFFF] border border-gray-700 light:border-[#E5E0D5] focus:border-[#D4AF37] text-sm text-white light:text-[#171513] placeholder-gray-400 light:placeholder-[#8C867E] focus:outline-none transition-all resize-none font-sans"
          />
          {scamHint && (
            <div data-testid="report-scam-hint" className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/40 text-[11px] text-amber-300 light:text-amber-800">
              ⚠️ <b>Ce texte ressemble à une arnaque.</b> {scamHint.signals[0] ? `(${scamHint.signals[0]}) ` : ''}
              Si c'est une arnaque, utilisez plutôt « Signaler une arnaque » dans l'application. Ne partagez aucun code ni numéro de carte.
            </div>
          )}
          <div className="flex items-center justify-between text-[10px] px-1">
            <span className={description.trim().length >= 10 ? 'text-emerald-400 font-bold' : 'text-gray-300'}>
              {description.trim().length >= 10 ? '✓ Description valide (≥ 10 caractères)' : `${description.trim().length} / 10 min. caractères`}
            </span>
            {isListening && (
              <span className="text-amber-400 font-mono font-bold animate-pulse flex items-center gap-1">
                <Mic className="w-3 h-3 text-amber-400" /> Écoute en cours...
              </span>
            )}
          </div>
        </div>

        {/* 4. VIGNETTES MÉDIAS & PROGRESSION */}
        {selectedMedia.length > 0 && (
          <div className="space-y-2">
            <span className="text-[10px] font-mono font-bold text-gray-300 light:text-[#6B6661] uppercase tracking-wider block">
              Médias joints ({selectedMedia.length})
            </span>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {selectedMedia.map((media) => (
                <div key={media.id} className="relative rounded-xl overflow-hidden border border-gray-700 light:border-[#E5E0D5] bg-[#1c1917] aspect-square group">
                  {media.type === 'PHOTO' ? (
                    <img src={media.preview} alt="Aperçu" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full relative bg-[#1c1917] flex items-center justify-center overflow-hidden">
                      <video
                        src={media.preview}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover bg-[#1c1917]"
                      />
                      <div className="absolute top-1 left-1 p-1 rounded-md bg-black/60 backdrop-blur-xs flex items-center justify-center pointer-events-none z-10 border border-white/10">
                        <Video className="w-3 h-3 text-[#D4AF37]" />
                      </div>
                    </div>
                  )}
                  {media.type === 'VIDEO' && (
                    <button
                      type="button"
                      onClick={() => handleEditVideo(media)}
                      className="absolute bottom-1 left-1 px-2 py-1 rounded-lg bg-black/75 text-[#D4AF37] text-[10px] font-extrabold hover:bg-[#D4AF37] hover:text-black transition-colors cursor-pointer z-10"
                      title="Choisir la partie de la vidéo à garder"
                    >
                      ✂ Modifier
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (media.preview && media.preview.startsWith('blob:')) {
                        try { URL.revokeObjectURL(media.preview); } catch (_) {}
                      }
                      setSelectedMedia(prev => prev.filter(m => m.id !== media.id));
                    }}
                    className="absolute top-1 right-1 p-1 rounded-full bg-black/75 text-white hover:bg-red-600 transition-colors cursor-pointer z-10"
                    title="Supprimer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                  {media.status === 'COMPRESSING' && (
                    <div className="absolute inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center text-[10px] text-amber-300 font-bold p-1 text-center">
                      Compression...
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {trimTarget && (
          <VideoTrimModal
            file={trimTarget.file}
            duration={trimTarget.duration}
            maxSeconds={60}
            busy={trimBusy}
            progress={trimProgress}
            error={trimError}
            onCancel={() => { if (!trimBusy) { setTrimTarget(null); setTrimError(null); } }}
            onConfirm={handleTrimConfirm}
          />
        )}

        {/* 5. SUGGESTIONS RAPIDES & AFRISOS INTELLIGENCE */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono font-bold text-gray-300 light:text-[#6B6661] uppercase tracking-wider flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-[#D4AF37]" />
              <span>Suggestions rapides</span>
            </span>
            <button
              type="button"
              onClick={handleAnalyzeWithAi}
              disabled={!descSub.active || isAnalyzingAi}
              className="px-2.5 py-1 rounded-xl bg-[#D4AF37]/15 text-[#D4AF37] light:text-[#8C6D1F] border border-[#D4AF37]/40 text-[10px] font-extrabold hover:bg-[#D4AF37] hover:text-black transition-all cursor-pointer flex items-center gap-1 active:scale-95 disabled:opacity-50"
            >
              <Sparkles className="w-3 h-3" />
              <span>{isAnalyzingAi ? 'Analyse...' : '✨ Analyser avec AfriSOS Intelligence'}</span>
            </button>
          </div>

          {aiAnalysis && (
            <div className="p-2.5 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/40 text-[11px] text-[#D4AF37] light:text-[#8C6D1F] font-bold flex items-start gap-1.5">
              <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{aiAnalysis.summary} <span className="font-normal opacity-80">(modifiable ci-dessus)</span></span>
            </div>
          )}

          <div className="flex flex-wrap gap-1.5">
            {PRESET_TAGS.map((tag) => (
              <button
                type="button"
                key={tag}
                onClick={() => {
                  if (!description.includes(tag)) {
                    setDescription(prev => prev ? `${prev} • ${tag}` : tag);
                  }
                }}
                className="px-2.5 py-1.5 rounded-lg bg-zinc-900 light:bg-black/5 hover:bg-[#D4AF37]/20 hover:text-[#D4AF37] border border-gray-700 light:border-[#E5E0D5] text-[11px] font-extrabold text-white light:text-[#171513] transition-all cursor-pointer"
              >
                + {tag}
              </button>
            ))}
          </div>
        </div>

        {/* 6. SECTION REPLIÉE "PLUS DE DÉTAILS" */}
        <div className="pt-2 border-t border-gray-800/60 light:border-[#E5E0D5]/80">
          <button
            type="button"
            onClick={() => setShowMoreDetails(!showMoreDetails)}
            className="w-full p-3 rounded-2xl bg-zinc-900 light:bg-black/5 hover:bg-zinc-800 light:hover:bg-black/10 border border-gray-700 light:border-[#E5E0D5] flex items-center justify-between text-xs font-black text-white light:text-[#171513] transition-all cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#D4AF37]" />
              <span>Plus de détails (Victimes, Danger, Options...)</span>
            </span>
            <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${showMoreDetails ? 'rotate-180 text-[#D4AF37]' : ''}`} />
          </button>

          {showMoreDetails && (
            <div className="mt-3 p-3.5 rounded-2xl bg-[#0A0A0C] light:bg-[#FAF7F0] border border-gray-700 light:border-[#E5E0D5] space-y-4 animate-in fade-in duration-150">
              {/* Victimes / Blessés */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-extrabold text-white light:text-[#171513] block">Y a-t-il des blessés ou victimes ?</span>
                <div className="flex gap-2">
                  {['oui', 'non', 'inconnu'].map((val) => (
                    <button
                      type="button"
                      key={val}
                      onClick={() => setHasCasualties((hasCasualties === val ? '' : val) as any)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer capitalize ${
                        hasCasualties === val
                          ? val === 'oui' ? 'bg-red-500 text-white shadow-md' : 'bg-[#D4AF37] text-black shadow-md'
                          : 'bg-zinc-900 light:bg-black/5 border border-gray-700 light:border-[#E5E0D5] text-white light:text-[#171513]'
                      }`}
                    >
                      {val === 'oui' ? '🔴 Oui' : val === 'non' ? '🟢 Non' : '⚪ Ne sait pas'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Danger présent */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-extrabold text-white light:text-[#171513] block">Le danger est-il encore présent ?</span>
                <div className="flex gap-2">
                  {['oui', 'non'].map((val) => (
                    <button
                      type="button"
                      key={val}
                      onClick={() => setOngoingDanger((ongoingDanger === val ? '' : val) as any)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer capitalize ${
                        ongoingDanger === val
                          ? val === 'oui' ? 'bg-rose-600 text-white shadow-md' : 'bg-emerald-600 text-white shadow-md'
                          : 'bg-zinc-900 light:bg-black/5 border border-gray-700 light:border-[#E5E0D5] text-white light:text-[#171513]'
                      }`}
                    >
                      {val === 'oui' ? '🚨 Oui (En cours)' : '✅ Non (Terminé)'}
                    </button>
                  ))}
                </div>
              </div>

              {peopleCountSub.active && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-extrabold text-white light:text-[#171513] block">Combien de personnes sont concernées ?</span>
                  <div className="flex flex-wrap gap-2">
                    {PEOPLE_COUNT_OPTIONS.map((o) => (
                      <button
                        type="button"
                        key={o.value}
                        onClick={() => setPeopleCount(peopleCount === o.value ? '' : o.value)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                          peopleCount === o.value
                            ? 'bg-[#D4AF37] text-black shadow-md'
                            : 'bg-zinc-900 light:bg-black/5 border border-gray-700 light:border-[#E5E0D5] text-white light:text-[#171513]'
                        }`}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {witnessTypeSub.active && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-extrabold text-white light:text-[#171513] block">Comment as-tu eu l'information ?</span>
                  <div className="flex flex-wrap gap-2">
                    {WITNESS_OPTIONS.map((o) => (
                      <button
                        type="button"
                        key={o.value}
                        onClick={() => setWitnessType(witnessType === o.value ? '' : o.value)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                          witnessType === o.value
                            ? 'bg-[#D4AF37] text-black shadow-md'
                            : 'bg-zinc-900 light:bg-black/5 border border-gray-700 light:border-[#E5E0D5] text-white light:text-[#171513]'
                        }`}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {incidentTimeSub.active && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-extrabold text-white light:text-[#171513] block">Quand les faits ont-ils eu lieu ?</span>
                  <div className="flex flex-wrap gap-2">
                    {INCIDENT_TIME_OPTIONS.map((o) => (
                      <button
                        type="button"
                        key={o.value}
                        onClick={() => setIncidentTime(incidentTime === o.value ? '' : o.value)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                          incidentTime === o.value
                            ? 'bg-[#D4AF37] text-black shadow-md'
                            : 'bg-zinc-900 light:bg-black/5 border border-gray-700 light:border-[#E5E0D5] text-white light:text-[#171513]'
                        }`}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Réglages d'interaction */}
              <div className="pt-2 border-t border-gray-800 light:border-[#E5E0D5] space-y-2">
                <span className="text-[11px] font-bold text-[#D4AF37] uppercase font-mono block">Options de publication</span>
                <div className="flex items-center justify-between text-xs">
                  <span>Autoriser les votes & J'aime</span>
                  <button
                    type="button"
                    onClick={() => setAllowLikes(!allowLikes)}
                    className={`w-10 h-5 rounded-full transition-all relative cursor-pointer ${allowLikes ? 'bg-emerald-500' : 'bg-gray-700'}`}
                  >
                    <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${allowLikes ? 'right-0.5' : 'left-0.5'}`} />
                  </button>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span>Autoriser les commentaires</span>
                  <button
                    type="button"
                    onClick={() => setAllowComments(!allowComments)}
                    className={`w-10 h-5 rounded-full transition-all relative cursor-pointer ${allowComments ? 'bg-emerald-500' : 'bg-gray-700'}`}
                  >
                    <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${allowComments ? 'right-0.5' : 'left-0.5'}`} />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 7. BARRE COLLÉE EN BAS ("AJOUTER À VOTRE SIGNALEMENT") */}
      <div className="p-3 bg-[#0E0E10] light:bg-[#FFFFFF] border-t border-gray-800 light:border-[#E5E0D5] shrink-0 z-20 safe-pb afrisos-composer">
        <div className="relative p-2.5 rounded-2xl bg-white/5 light:bg-black/5 border border-gray-800/80 light:border-[#E5E0D5] flex flex-col items-stretch gap-2">
          <span className="text-xs font-bold text-gray-300 light:text-[#171513] truncate px-1">
            Ajouter à votre signalement :
          </span>
          {showCameraMenu && (
            <div className="absolute bottom-full left-2 mb-2 flex items-center gap-1.5 p-1.5 rounded-2xl bg-[#17171B] light:bg-[#FFFFFF] border border-[#D4AF37]/40 shadow-xl z-30" data-testid="report-camera-menu">
              <label
                className={`px-3 py-2 rounded-xl border flex items-center gap-1.5 text-[11px] font-bold cursor-pointer min-h-[36px] ${photoSub.active ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' : 'opacity-40 bg-gray-800 text-gray-500 border-transparent'}`}
                title="Prendre une photo"
              >
                <Camera className="w-4 h-4" />
                <span>Photo</span>
                <input type="file" accept="image/*" capture="environment" disabled={!photoSub.active} onChange={(e) => { handlePhotoSelect(e); setShowCameraMenu(false); }} className="hidden" />
              </label>
              <label
                className={`px-3 py-2 rounded-xl border flex items-center gap-1.5 text-[11px] font-bold cursor-pointer min-h-[36px] ${videoSub.active ? 'bg-purple-500/10 text-purple-400 border-purple-500/30' : 'opacity-40 bg-gray-800 text-gray-500 border-transparent'}`}
                title="Filmer une vidéo"
              >
                <Video className="w-4 h-4" />
                <span>Vidéo</span>
                <input type="file" accept="video/*" capture="environment" disabled={!videoSub.active} onChange={(e) => { handleVideoSelect(e); setShowCameraMenu(false); }} className="hidden" />
              </label>
              <button type="button" onClick={() => setShowCameraMenu(false)} className="p-2 rounded-xl text-gray-400 cursor-pointer" aria-label="Fermer"><X className="w-4 h-4" /></button>
            </div>
          )}

          <div className="flex items-center gap-1 w-full min-w-0 justify-start overflow-x-auto overscroll-x-contain no-scrollbar touch-pan-x [&>*]:shrink-0" data-testid="report-media-buttons">
            {/* Caméra : un seul bouton, au choix photo ou vidéo en direct */}
            <button
              type="button"
              onClick={() => setShowCameraMenu(v => !v)}
              disabled={!photoSub.active && !videoSub.active}
              className={`p-2 rounded-xl border transition-all cursor-pointer flex items-center justify-center min-w-[36px] min-h-[36px] ${
                photoSub.active || videoSub.active
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500 hover:text-black'
                  : 'opacity-40 cursor-not-allowed bg-gray-800 text-gray-500'
              }`}
              title="Caméra : prendre une photo ou filmer"
              aria-label="Caméra : prendre une photo ou filmer"
              data-testid="report-camera-btn"
            >
              <Aperture className="w-4 h-4" />
            </button>

            {/* Photo input */}
            <label
              className={`p-2 rounded-xl border transition-all cursor-pointer flex items-center justify-center min-w-[36px] min-h-[36px] ${
                photoSub.active
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500 hover:text-black'
                  : 'opacity-40 cursor-not-allowed bg-gray-800 text-gray-500'
              }`}
              title="Ajouter une photo (max 6)"
            >
              <Camera className="w-4 h-4" />
              <input
                type="file"
                accept="image/*"
                multiple
                disabled={!photoSub.active}
                onChange={handlePhotoSelect}
                className="hidden"
              />
            </label>

            {/* Video input */}
            <label
              className={`p-2 rounded-xl border transition-all cursor-pointer flex items-center justify-center min-w-[36px] min-h-[36px] ${
                videoSub.active
                  ? 'bg-purple-500/10 text-purple-400 border-purple-500/30 hover:bg-purple-500 hover:text-white'
                  : 'opacity-40 cursor-not-allowed bg-gray-800 text-gray-500'
              }`}
              title="Ajouter une vidéo (max 2)"
            >
              <Video className="w-4 h-4" />
              <input
                type="file"
                accept="video/*"
                multiple
                disabled={!videoSub.active}
                onChange={handleVideoSelect}
                className="hidden"
              />
            </label>

            {/* Position */}
            <button
              type="button"
              onClick={() => setShowMapPicker(true)}
              className="p-2 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/30 hover:bg-blue-500 hover:text-white transition-all cursor-pointer min-w-[36px] min-h-[36px] flex items-center justify-center"
              title="Changer la position"
            >
              <MapPin className="w-4 h-4" />
            </button>

            {/* Gravité */}
            <button
              type="button"
              onClick={() => {
                const severities: ('faible' | 'modere' | 'eleve' | 'critique')[] = ['faible', 'modere', 'eleve', 'critique'];
                const nextIdx = (severities.indexOf(severity) + 1) % severities.length;
                setSeverity(severities[nextIdx]);
              }}
              className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/30 hover:bg-amber-500 hover:text-black transition-all cursor-pointer min-w-[36px] min-h-[36px] flex items-center justify-center"
              title="Changer la gravité"
            >
              <AlertTriangle className="w-4 h-4" />
            </button>

            {/* Catégorie */}
            <button
              type="button"
              onClick={() => setShowCategoryPicker(!showCategoryPicker)}
              className="p-2 rounded-xl bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30 hover:bg-[#D4AF37] hover:text-black transition-all cursor-pointer min-w-[36px] min-h-[36px] flex items-center justify-center"
              title="Changer la catégorie"
            >
              <Layers className="w-4 h-4" />
            </button>

            {/* Audio */}
            <button
              type="button"
              disabled={!audioSub.active}
              onClick={handleToggleAudioRecording}
              className={`p-2 rounded-xl border transition-all flex items-center justify-center min-w-[36px] min-h-[36px] ${
                !audioSub.active
                  ? 'opacity-40 bg-gray-800 text-gray-500 border-gray-700 cursor-not-allowed'
                  : isRecording
                  ? 'bg-red-600 text-white border-red-500 animate-pulse'
                  : 'bg-rose-500/10 text-rose-400 border-rose-500/30 hover:bg-rose-500 hover:text-white cursor-pointer'
              }`}
              title={!audioSub.active ? 'Audio désactivé' : 'Enregistrer une note vocale'}
            >
              <Mic className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* MODALS EN OVERLAY */}
      {/* Confirmation Modal */}
      {showConfirmationModal && (
        <div data-desktop-overlay="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in">
          <div className="w-full max-w-sm afrisos-modal-container p-6 space-y-4 shadow-2xl">
            <h2 className="text-base font-extrabold text-white font-serif text-center">
              Confirmer l'envoi du signalement
            </h2>
            <div className="text-xs space-y-2 text-gray-300">
              <p>📍 <strong>Localisation :</strong> {district}, {selectedCity.name}</p>
              <p>🏷️ <strong>Type :</strong> {INCIDENT_TYPES.find(t => t.type === type)?.label}</p>
              <p>🚨 <strong>Gravité :</strong> {severity.toUpperCase()}</p>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmationModal(false)}
                disabled={isSubmitting}
                className="py-2.5 px-3 rounded-xl bg-gray-800 text-gray-300 font-bold text-xs hover:bg-gray-700 border border-gray-700 min-h-[44px] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={executeFinalSubmit}
                disabled={isSubmitting}
                className="py-2.5 px-3 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs hover:bg-[#F3C649] shadow-lg min-h-[44px] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Envoi en cours…</span>
                  </>
                ) : (
                  <span>Confirmer & Envoyer</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Success Modal */}
      {lastReportResult && (
        <div data-desktop-overlay="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in">
          <div className="w-full max-w-sm afrisos-modal-container p-8 text-center space-y-4 shadow-2xl">
            <div className="w-16 h-16 mx-auto rounded-full bg-[#D4AF37]/20 border border-[#D4AF37] flex items-center justify-center text-[#D4AF37] text-3xl animate-bounce">
              🎉
            </div>
            <div>
              <h2 className="text-lg font-black text-white font-serif">Signalement Transmis !</h2>
              <p className="text-xs text-gray-400 mt-1">
                🟡 En attente de vérification par la communauté.
              </p>
            </div>
            <button
              onClick={() => {
                setLastReportResult(null);
                setSubmissionState('DRAFT');
                onReportSuccess();
                if (onClose) onClose();
              }}
              className="w-full py-3 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs hover:bg-[#F3C649] min-h-[44px] cursor-pointer"
            >
              Fermer & Continuer
            </button>
          </div>
        </div>
      )}

      {/* Location Search Modal */}
      {showSearchModal && (
        <LocationSearchModal
          isOpen={showSearchModal}
          selectedCity={selectedCity}
          onClose={() => setShowSearchModal(false)}
          onSelect={handleSelectSearchPoint}
        />
      )}

      {/* Map Picker Modal */}
      {showMapPicker && (
        <LocationMapPickerModal
          isOpen={showMapPicker}
          selectedCity={selectedCity}
          initialLocation={
            selectedCoordinates
              ? {
                  lat: selectedCoordinates.lat,
                  lng: selectedCoordinates.lng,
                  latitude: selectedCoordinates.lat,
                  longitude: selectedCoordinates.lng,
                  city: selectedCity.name,
                  district: district,
                  addressName: addressName,
                  isGpsConfirmed: locationSource === 'GPS'
                }
              : null
          }
          onClose={() => setShowMapPicker(false)}
          onConfirm={(loc: CitizenPublicationLocation) => {
            const lat = loc.latitude ?? loc.lat ?? selectedCity.lat;
            const lng = loc.longitude ?? loc.lng ?? selectedCity.lng;
            setSelectedCoordinates({ lat, lng });
            setGpsLocation({ lat, lng });
            setLocationSource(loc.isGpsConfirmed ? 'GPS' : 'MAP');
            setGpsStatus(loc.isGpsConfirmed ? 'AUTHORIZED' : 'NOT_REQUESTED');
            if (loc.district) setDistrict(loc.district);
            if (loc.addressName) setAddressName(loc.addressName);
            setShowMapPicker(false);
          }}
        />
      )}
    </div>
  );
};

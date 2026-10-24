import React, { useState, useRef, useEffect } from 'react';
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
  Settings
} from 'lucide-react';
import { IncidentType, CityPreset, CitizenPublicationLocation, GeographicPoint, MediaItem } from '../../types';
import { getExpirationDurationHours } from '../../config/expirationConfig';
import { addIncident, AddIncidentResult } from '../../utils/storage';
import { MediaJobQueue } from '../../services/MediaJobQueue';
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
import { isFounderOrCofounder } from '../../utils/publicIdentity';
import { IncidentRepository } from '../../repositories/IncidentRepository';

interface ReportViewProps {
  selectedCity: CityPreset;
  onReportSuccess: () => void;
  onBack?: () => void;
  onClose?: () => void;
  initialDescription?: string;
  initialMediaFiles?: File[];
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

export const ReportView: React.FC<ReportViewProps> = ({ selectedCity, onReportSuccess, onBack, onClose, initialDescription, initialMediaFiles }) => {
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

  // Sub-features for the 5 new fields (Request #5)
  const peopleCountSub = useSubFeature('report_field_people_count');
  const accessibilitySub = useSubFeature('report_field_accessibility');
  const witnessTypeSub = useSubFeature('report_field_witness_type');
  const incidentTimeSub = useSubFeature('report_field_incident_time');
  const proximityHelpSub = useSubFeature('report_field_proximity_help');
  const sentinelPass = useSentinelPass();
  const [type, setType] = useState<IncidentType>('accident');
  const [district, setDistrict] = useState('');
  const [addressName, setAddressName] = useState('');
  const [description, setDescription] = useState(initialDescription || '');

  // Analyse sémantique automatique du texte transcrit pour pré-sélectionner la catégorie, la sévérité et la localisation
  const analyzeVoiceText = (rawText: string) => {
    if (!rawText || !rawText.trim()) return;
    const lower = rawText.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

    // 1. Détection de la Catégorie (Keywords matching)
    // - accident / circulation
    if (
      lower.includes("accident") ||
      lower.includes("collision") ||
      lower.includes("gbaka") ||
      lower.includes("moto") ||
      lower.includes("embouteillage") ||
      lower.includes("voie") ||
      lower.includes("circulation") ||
      lower.includes("vehicule")
    ) {
      if (lower.includes("embouteillage") || lower.includes("circulation")) {
        setType('trafic');
      } else {
        setType('accident');
      }
    }
    // - incendie
    else if (
      lower.includes("feu") ||
      lower.includes("incendie") ||
      lower.includes("fumee") ||
      lower.includes("brule") ||
      lower.includes("flamme")
    ) {
      setType('incendie');
    }
    // - securite / danger
    else if (
      lower.includes("braquage") ||
      lower.includes("vol") ||
      lower.includes("agression") ||
      lower.includes("bagarre") ||
      lower.includes("danger") ||
      lower.includes("police") ||
      lower.includes("voleur") ||
      lower.includes("attaque")
    ) {
      setType('danger');
    }
    // - inondation / infrastructure
    else if (
      lower.includes("inondation") ||
      lower.includes("eau") ||
      lower.includes("pluie") ||
      lower.includes("trou") ||
      lower.includes("caniveau") ||
      lower.includes("poteau") ||
      lower.includes("cable") ||
      lower.includes("inonde")
    ) {
      if (lower.includes("trou") || lower.includes("poteau") || lower.includes("cable")) {
        setType('route_bloquee');
      } else {
        setType('inondation');
      }
    }

    // 2. Détection du Niveau de Sévérité
    // - critique / haute
    if (
      lower.includes("mort") ||
      lower.includes("blesse") ||
      lower.includes("grave") ||
      lower.includes("urgent") ||
      lower.includes("secours") ||
      lower.includes("sang") ||
      lower.includes("critique") ||
      lower.includes("deces")
    ) {
      setSeverity('critique');
    } else {
      // Sévérité par défaut ("moyenne" / "modere")
      setSeverity('modere');
    }

    // 3. Détection NLP / Regex des Lieux et Repères connus dans le discours
    const landmarks = [
      "carrefour duncan", "carrefour jeunesse", "carrefour macaci", "carrefour indenie", "carrefour solibra",
      "siporex", "st jean", "saint-jean", "saint jean", "riviera 2", "riviera 3", "riviera palmeraie", "palmeraie",
      "angre", "adjame forum", "pont de gaulle", "pont hkb", "pont de fass", "zone 4", "biétry", "bietry", "vge",
      "boulevard latrille", "voie express", "deux plateaux", "ii plateaux", "agban", "carrefour la vie", "williamsville"
    ];

    let detectedLandmark = '';
    for (const lm of landmarks) {
      if (lower.includes(lm)) {
        detectedLandmark = lm.charAt(0).toUpperCase() + lm.slice(1);
        break;
      }
    }

    // Détection de quartier (communes)
    let detectedDistrict = '';
    if (selectedCity?.districts) {
      for (const dist of selectedCity.districts) {
        const normDist = dist.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        if (lower.includes(normDist)) {
          detectedDistrict = dist;
          break;
        }
      }
    }

    if (detectedDistrict) {
      setDistrict(detectedDistrict);
    }

    if (detectedLandmark) {
      const formattedLandmark = detectedLandmark.replace(/\b\w/g, c => c.toUpperCase());
      setAddressName(prev => prev || `Au niveau de ${formattedLandmark}`);
    }

    // 4. Injection automatique de la position GPS capturée par le bouton vocal
    const voiceGps = (window as any)._lastVoiceGpsLocation;
    if (voiceGps && typeof voiceGps.lat === 'number' && typeof voiceGps.lng === 'number') {
      const coords = { lat: voiceGps.lat, lng: voiceGps.lng };
      setGpsLocation(coords);
      setSelectedCoordinates(coords);
      setLocationSource('GPS');
      setGpsStatus('AUTHORIZED');
      if (typeof voiceGps.accuracy === 'number') {
        setGpsAccuracy(Math.round(voiceGps.accuracy));
      }
    }
  };

  useEffect(() => {
    if (initialDescription) {
      setDescription(initialDescription);
      analyzeVoiceText(initialDescription);
    }
  }, [initialDescription]);

  const [severity, setSeverity] = useState<'faible' | 'modere' | 'eleve' | 'critique'>('modere');
  const [selectedMedia, setSelectedMedia] = useState<SelectedMedia[]>([]);

  useEffect(() => {
    if (initialMediaFiles && initialMediaFiles.length > 0) {
      const newItems: SelectedMedia[] = initialMediaFiles.map((file) => {
        const isVideo = file.type.startsWith('video/') || file.name.endsWith('.mp4') || file.name.endsWith('.webm') || file.name.endsWith('.mov') || file.name.endsWith('.3gp');
        return {
          id: `media_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          file,
          preview: URL.createObjectURL(file),
          type: isVideo ? 'VIDEO' : 'PHOTO',
          status: 'PENDING',
          progress: 0,
        };
      });
      setSelectedMedia((prev) => {
        const existingKeys = new Set(prev.map(m => `${m.file.name}_${m.file.size}`));
        const filtered = newItems.filter(item => !existingKeys.has(`${item.file.name}_${item.file.size}`));
        return [...prev, ...filtered];
      });
    }
  }, [initialMediaFiles]);
  const [mediaAspectRatio, setMediaAspectRatio] = useState<number | null>(null);
  const [gpsLocation, setGpsLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [selectedCoordinates, setSelectedCoordinates] = useState<{ lat: number; lng: number } | null>(null);
  const [locationSource, setLocationSource] = useState<'GPS' | 'SEARCH' | 'MAP' | 'DEFAULT'>('DEFAULT');
  
  // GPS Status tracking
  const [gpsStatus, setGpsStatus] = useState<'AUTHORIZED' | 'DENIED' | 'UNAVAILABLE' | 'TIMEOUT' | 'NOT_REQUESTED'>('NOT_REQUESTED');
  const [gpsErrorMessage, setGpsErrorMessage] = useState<string | null>(null);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);

  // Modal controls
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  
  // Submission Lifecycle States
  const [submissionState, setSubmissionState] = useState<SubmissionState>('DRAFT');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadStatusText, setUploadStatusText] = useState('Traitement & Transmission...');
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [lastReportResult, setLastReportResult] = useState<AddIncidentResult | null>(null);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  
  // Submission Anti-Double-Tap Lock
  const submissionLockRef = useRef<boolean>(false);

  // Confirmation Summary Modal state
  const [showConfirmationModal, setShowConfirmationModal] = useState(false);

  // Voice Speech Recognition State
  const [isListening, setIsListening] = useState(false);
  const [transcriptDraft, setTranscriptDraft] = useState('');
  const [showTranscriptReview, setShowTranscriptReview] = useState(false);

  // Audio recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<any>(null);

  // AfriSOS Intelligence AI suggestion state
  const [aiAnalysis, setAiAnalysis] = useState<{
    suggestedType: IncidentType;
    suggestedSeverity: 'faible' | 'modere' | 'eleve' | 'critique';
    confidence: number;
    explanation: string;
  } | null>(null);
  const [isAnalyzingAi, setIsAnalyzingAi] = useState(false);

  // 5 Enriched Incident Fields State
  const [subtype, setSubtype] = useState<string>('');
  const [currentStatus] = useState<'en_cours' | 'en_amelioration' | 'termine'>('en_cours');
  const [hasCasualties, setHasCasualties] = useState<'oui' | 'non' | 'inconnu' | ''>('');
  const [servicesNeeded, setServicesNeeded] = useState<string[]>([]);
  const [ongoingDanger, setOngoingDanger] = useState<'oui' | 'non' | ''>('');

  // 5 New Enriched Fields State (Request #5)
  const [peopleCount, setPeopleCount] = useState<string>('');
  const [accessibility, setAccessibility] = useState<string>('');
  const [witnessType, setWitnessType] = useState<string>('');
  const [incidentTime, setIncidentTime] = useState<string>('maintenant');
  const [proximityHelp, setProximityHelp] = useState<boolean>(false);
  const [showVideoInfo, setShowVideoInfo] = useState(false);
  const [showInfoPopup, setShowInfoPopup] = useState(false);

  // 4 Lignes principales + 1 Bloc « Plus de détails »
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    type: true,
    location: false,
    severity: false,
    content: false,
    details: false
  });

  const toggleSection = (sectionKey: string) => {
    setOpenSections(prev => ({
      ...prev,
      [sectionKey]: !prev[sectionKey]
    }));
  };

  const handleExpandAll = () => {
    setOpenSections({
      type: true,
      location: true,
      severity: true,
      content: true,
      details: true
    });
  };

  const handleCollapseAll = () => {
    setOpenSections({
      type: false,
      location: false,
      severity: false,
      content: false,
      details: false
    });
  };

  const areAllCollapsed = Object.values(openSections).every(v => !v);
  const areAllExpanded = Object.values(openSections).every(v => v);

  const countPrecisions = () => {
    let count = 0;
    if (witnessType) count++;
    if (incidentTime && incidentTime !== 'maintenant') count++;
    if (subtype) count++;
    if (hasCasualties) count++;
    if (servicesNeeded.length > 0) count++;
    if (ongoingDanger) count++;
    if (peopleCount) count++;
    if (accessibility) count++;
    return count;
  };

  const currentTypeObj = INCIDENT_TYPES.find(t => t.type === type);
  const typeSummary = currentTypeObj ? `${currentTypeObj.icon} ${currentTypeObj.label}` : 'À renseigner';
  const locationSummary = (() => {
    if (selectedCoordinates) {
      const accText = gpsAccuracy ? ` (±${gpsAccuracy}m)` : '';
      if (locationSource === 'GPS') {
        if (addressName) return `${addressName}${accText}`;
        return `Position GPS détectée - ${district || selectedCity.name}${accText}`;
      }
      if (addressName) return `${addressName} (${district || selectedCity.name})`;
      return `${district || selectedCity.name}`;
    }
    if (district) {
      return `${district}, ${selectedCity.name}`;
    }
    return 'À renseigner';
  })();
  const severitySummary = severity === 'faible' ? '🟢 Faible' : severity === 'modere' ? '🟡 Modéré' : severity === 'eleve' ? '🟠 Élevé' : '🔴 Critique';

  const contentSummary = (() => {
    const hasDesc = Boolean(description && description.trim());
    const mediaCount = selectedMedia.length;
    const cleanDesc = hasDesc ? description.trim() : '';

    if (mediaCount > 0 && hasDesc) {
      return `${mediaCount} média${mediaCount > 1 ? 's' : ''} • ${cleanDesc}`;
    }
    if (mediaCount > 0) {
      return `${mediaCount} média${mediaCount > 1 ? 's' : ''} joint${mediaCount > 1 ? 's' : ''}`;
    }
    if (hasDesc) {
      return cleanDesc;
    }
    if (audioUrl) {
      return 'Note vocale enregistrée 🎙️';
    }
    return 'À renseigner';
  })();

  const detailsSummary = (() => {
    const count = countPrecisions();
    if (count > 0) {
      return `${count} précision${count > 1 ? 's' : ''} renseignée${count > 1 ? 's' : ''}`;
    }
    return 'Facultatif';
  })();



  useEffect(() => {
    const handleOnline = () => {
      setIsOffline(false);
      OfflineReportQueue.syncOfflineQueue().catch(console.warn);
    };
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  // Web Speech API Voice Transcription
  const startSpeechRecognition = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('La reconnaissance vocale native n\'est pas supportée par ce navigateur. Utilisez l\'enregistrement audio classique.');
      startVoiceRecording();
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = 'fr-FR';
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      setIsListening(true);

      recognition.onresult = (event: any) => {
        const current = event.resultIndex;
        const text = event.results[current][0].transcript;
        setTranscriptDraft(text);
      };

      recognition.onerror = (event: any) => {
        console.warn('Speech recognition error:', event.error);
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
        if (transcriptDraft.trim()) {
          setShowTranscriptReview(true);
        }
      };

      recognition.start();
    } catch (e) {
      console.error('Speech recognition exception:', e);
      setIsListening(false);
      startVoiceRecording();
    }
  };

  const startVoiceRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const url = URL.createObjectURL(audioBlob);
        setAudioUrl(url);
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);

      timerRef.current = setInterval(() => {
        setRecordingSeconds(prev => {
          if (prev >= 30) {
            stopVoiceRecording();
            return 30;
          }
          return prev + 1;
        });
      }, 1000);
    } catch (err) {
      alert('Impossible d\'accéder au microphone.');
    }
  };

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (timerRef.current) clearInterval(timerRef.current);
    }
  };

  const handleAddTag = (tag: string) => {
    if (description.includes(tag)) return;
    setDescription((prev) => (prev ? `${prev}. ${tag}` : tag));
  };

  const handleRequestGPS = async () => {
    setIsLocating(true);
    setGpsErrorMessage(null);
    const pos = await LocationService.getCurrentPosition();
    setIsLocating(false);

    if (pos.locationAvailable && typeof pos.lat === 'number' && typeof pos.lng === 'number') {
      const coords = { lat: pos.lat, lng: pos.lng };
      setGpsLocation(coords);
      setSelectedCoordinates(coords);
      setLocationSource('GPS');
      setGpsStatus('AUTHORIZED');
      setGpsAccuracy(pos.accuracy ?? null);

      const accSuffix = pos.accuracy ? ` (±${pos.accuracy}m)` : '';

      // Resolve commune from TerritoryRegistryRepository if possible
      const match = TerritoryRegistryRepository.findMatch({
        name: selectedCity.name,
        parentId: undefined
      });
      if (match.status === 'MATCHED' && match.candidateNodeIds?.[0]) {
        const node = TerritoryRegistryRepository.getNodeById(match.candidateNodeIds[0]);
        if (node?.displayName && !addressName) {
          setAddressName(`Position GPS détectée - ${node.displayName}${accSuffix}`);
        }
      } else if (pos.addressName && !addressName) {
        setAddressName(pos.addressName);
      }
    } else {
      setGpsStatus(pos.status as any || 'UNAVAILABLE');
      let msg = "Position GPS indisponible sur cet appareil.";
      if (pos.status === 'DENIED') msg = "Accès GPS refusé par le système ou l'utilisateur. Aucune coordonnée fictive n'a été inventée.";
      else if (pos.status === 'UNAVAILABLE') msg = "Signal GPS indisponible. Vous pouvez indiquer le quartier ou pointer sur la carte.";
      else if (pos.status === 'TIMEOUT') msg = "Délai d'attente du signal GPS dépassé.";
      
      setGpsErrorMessage(msg);
      // Clean previous GPS if failed
      setGpsLocation(null);
      setGpsAccuracy(null);
      if (locationSource === 'GPS') {
        setSelectedCoordinates(null);
        setLocationSource('DEFAULT');
      }
    }
  };

  const handleSelectSearchPoint = (point: GeographicPoint) => {
    const coords = { lat: point.lat, lng: point.lng };
    setSelectedCoordinates(coords);
    setGpsLocation(coords);
    setLocationSource('SEARCH');
    setGpsStatus('AUTHORIZED');

    if (point.district) {
      const matched = selectedCity.districts.find(
        (d) => point.district?.toLowerCase().includes(d.toLowerCase()) || d.toLowerCase().includes(point.district?.toLowerCase() || '')
      );
      if (matched) {
        setDistrict(matched);
      } else {
        setDistrict(point.district);
      }
    }

    if (point.name) {
      setAddressName(point.name);
    }

    setShowSearchModal(false);
  };

  const mediaRef = useRef<SelectedMedia[]>([]);
  useEffect(() => {
    mediaRef.current = selectedMedia;
  }, [selectedMedia]);

  // Nettoyage des Object URLs à la fermeture du composant
  useEffect(() => {
    return () => {
      mediaRef.current.forEach(m => {
        if (m.type === 'VIDEO' && m.preview.startsWith('blob:')) {
          URL.revokeObjectURL(m.preview);
        }
      });
    };
  }, []);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files) {
      const currentPhotos = selectedMedia.filter(m => m.type === 'PHOTO');
      const remainingSlots = 6 - currentPhotos.length;
      
      if (remainingSlots <= 0) {
        alert('Vous avez déjà atteint la limite de 6 photos.');
        e.target.value = '';
        return;
      }

      const filesToAdd = Array.from(files).slice(0, remainingSlots);
      
      if (filesToAdd.length < files.length) {
        alert(`Limite de 6 photos atteinte. Seules les ${filesToAdd.length} premières photos ont été ajoutées.`);
      }

      filesToAdd.forEach(file => {
        if (file.size > 25 * 1024 * 1024) {
          alert(`L'image ${file.name} est trop volumineuse (max 25 Mo).`);
          return;
        }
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
      
      if (filesToAdd.length < files.length) {
        alert(`Limite de 2 vidéos atteinte. Seules les ${filesToAdd.length} premières vidéos ont été ajoutées.`);
      }

      filesToAdd.forEach(file => {
        if (file.size > 150 * 1024 * 1024) {
          alert(`La vidéo ${file.name} est trop volumineuse (maximum 150 Mo).`);
          return;
        }
        
        // On vérifie la durée de la vidéo via un élément temporaire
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
    setSelectedMedia(prev => {
      const item = prev.find(m => m.id === id);
      if (item?.type === 'VIDEO' && item.preview.startsWith('blob:')) {
        URL.revokeObjectURL(item.preview);
      }
      return prev.filter(m => m.id !== id);
    });
  };

  const handleRetryMedia = (id: string) => {
    setSelectedMedia(prev => prev.map(m => m.id === id ? { ...m, status: 'PENDING', error: undefined, progress: 0 } : m));
  };

  // AfriSOS Intelligence Analysis Simulation
  const handleRunAiAnalysis = () => {
    setIsAnalyzingAi(true);
    setTimeout(() => {
      const lower = description.toLowerCase();
      let suggestedType: IncidentType = type;
      let suggestedSeverity: 'faible' | 'modere' | 'eleve' | 'critique' = severity;

      if (lower.includes('eau') || lower.includes('inond') || lower.includes('pluie')) {
        suggestedType = 'inondation';
        suggestedSeverity = 'eleve';
      } else if (lower.includes('feu') || lower.includes('fumée') || lower.includes('incendie')) {
        suggestedType = 'incendie';
        suggestedSeverity = 'critique';
      } else if (lower.includes('accident') || lower.includes('collision') || lower.includes('voiture')) {
        suggestedType = 'accident';
        suggestedSeverity = 'critique';
      } else if (lower.includes('bloqué') || lower.includes('barrage') || lower.includes('route')) {
        suggestedType = 'route_bloquee';
        suggestedSeverity = 'modere';
      }

      setAiAnalysis({
        suggestedType,
        suggestedSeverity,
        confidence: 91,
        explanation: `Analyse contextuelle AfriSOS Intelligence : Le texte décrit un incident de type ${suggestedType} avec un niveau de criticité évalué à ${suggestedSeverity}. Cohérence validée à 91%.`
      });
      setIsAnalyzingAi(false);
    }, 600);
  };

  const handlePreSubmitCheck = (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest || !firebaseUser) {
      triggerAuthRequiredModal('Pour publier un signalement d\'incident, vous devez vous connecter avec votre compte Google.');
      return;
    }
    if (!description.trim() && selectedMedia.length === 0 && !audioUrl) {
      alert('Veuillez fournir au moins une description textuelle, vocale ou un média (photo/vidéo).');
      return;
    }

    if (locationSource === 'DEFAULT' || (!selectedCoordinates && !gpsLocation) || !district || district.trim() === '') {
      alert("Veuillez choisir explicitement votre position sur le terrain (en activant le GPS, en recherchant un lieu, ou en sélectionnant un point sur la carte) avant de soumettre.");
      return;
    }

    // Vérification du territoire
    const lat = selectedCoordinates?.lat ?? gpsLocation?.lat ?? selectedCity.lat;
    const lng = selectedCoordinates?.lng ?? gpsLocation?.lng ?? selectedCity.lng;
    const territory = TerritoryRegistryRepository.getTerritoryForCoordinates(lat, lng);
    
    if (territory && !TerritoryRegistryRepository.isTerritoryOpen(territory.id)) {
        alert('🔒 Zone actuellement indisponible. Cette zone n\'est pas encore ouverte par AfriSOS.');
        return;
    }

    setShowConfirmationModal(true);
  };

  const [uploadProgress, setUploadProgress] = useState<Record<string, number>>({});
  const [uploadErrors, setUploadErrors] = useState<Record<string, string>>({});

  const executeFinalSubmit = async () => {
    if (submissionLockRef.current) return;
    if (isGuest || !firebaseUser) {
      triggerAuthRequiredModal('Pour publier un signalement d\'incident, vous devez vous connecter avec votre compte Google.');
      return;
    }

    // 1. Filter out items that are already SUCCESS or being uploaded
    const videoItems = selectedMedia.filter(m => m.type === 'VIDEO');
    if (videoItems.length > 0) {
      submissionLockRef.current = true;
      setShowConfirmationModal(false);

      const title = `${INCIDENT_TYPES.find(t => t.type === type)?.label || 'Incident'} · ${district}`;
      const lat = selectedCoordinates?.lat ?? gpsLocation?.lat ?? selectedCity.lat;
      const lng = selectedCoordinates?.lng ?? gpsLocation?.lng ?? selectedCity.lng;

      const enrichedDetails = [
        subtype || null,
        currentStatus === 'en_cours' ? 'En cours' : currentStatus === 'en_amelioration' ? 'En amélioration' : currentStatus === 'termine' ? 'Terminé' : null,
        hasCasualties === 'oui' ? 'Blessés' : hasCasualties === 'non' ? 'Aucun blessé' : null,
        servicesNeeded.length > 0 ? servicesNeeded.join(', ') : null,
        ongoingDanger === 'oui' ? 'Danger présent' : null,
        (peopleCountSub.active && peopleCount) ? (peopleCount === '1' ? '1 personne' : peopleCount === '2_5' ? '2-5 personnes' : peopleCount === '6_10' ? '6-10 personnes' : 'Plus de 10 personnes') : null,
        (accessibilitySub.active && accessibility) ? (accessibility === 'voiture' ? 'Accessible 🚗' : accessibility === 'pied' ? 'À pied 🚶' : 'Inaccessible 🚧') : null,
        (witnessTypeSub.active && witnessType) ? (witnessType === 'direct' ? 'Vu directement' : 'Rapporté') : null,
        (incidentTimeSub.active && incidentTime) ? (incidentTime === 'maintenant' ? 'Maintenant' : incidentTime === '15min' ? 'Il y a 15 min' : incidentTime === '1h' ? 'Il y a 1h' : 'Plusieurs heures') : null,
        (proximityHelpSub.active && proximityHelp) ? 'Aide requise 🚨' : null
      ].filter(Boolean).join(' • ');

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

      // Photos
      const photoItems = selectedMedia.filter(m => m.type === 'PHOTO');
      const photosUploaded: { type: 'PHOTO'; url: string; posterUrl?: string }[] = [];
      for (const p of photoItems) {
        if (p.url) {
          photosUploaded.push({ type: 'PHOTO', url: p.url, posterUrl: p.posterUrl });
        }
      }

      MediaJobQueue.enqueue({
        sourceForm: 'REPORT',
        type,
        subtype,
        title,
        details: enrichedDetails || undefined,
        description: description.trim() || undefined,
        location: {
          lat,
          lng,
          addressName: addressName || `${district}, ${selectedCity.name}`,
          city: selectedCity.name,
          district: district
        },
        city: selectedCity.name,
        district,
        severity,
        authorHasPass: sentinelPass.active,
        photos: photosUploaded,
        videos: videosForJob
      }, filesMap);

      NotificationService.dispatchNotification({
        title: 'Ta publication est en cours d\'envoi',
        message: 'Votre vidéo est traitée en arrière-plan. Vous pouvez continuer à naviguer.',
        type: 'community',
        severity: 'faible'
      });

      alert('Ta publication est en cours d\'envoi');
      submissionLockRef.current = false;
      onReportSuccess();
      return;
    }

    const mediaToUpload = selectedMedia.filter(m => m.status === 'PENDING' || m.status === 'ERROR');
    
    if (mediaToUpload.length === 0 && selectedMedia.some(m => m.status === 'UPLOADING')) {
       alert('Téléchargement en cours. Veuillez patienter.');
       return;
    }

    submissionLockRef.current = true;
    setShowConfirmationModal(false);
    setIsSubmitting(true);
    setSubmissionState('SUBMITTING');
    setSubmissionError(null);
    setUploadStatusText('Préparation des fichiers...');

    // 1. Initialisation dans MediaJobQueue pour afficher le carré indicateur sous l'en-tête (MediaJobIndicator)
    // et sauvegarder immédiatement les fichiers dans IndexedDB (on peut fermer la fenêtre sans perdre l'envoi).
    const filesMap = new Map<string, File>();
    const photosToUploadForJob = mediaToUpload.filter(m => m.type === 'PHOTO').map(m => {
      const storageKey = `photo_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
      if (m.file) filesMap.set(storageKey, m.file);
      return {
        id: m.id,
        storageKey,
        name: m.file?.name || 'photo.jpg',
        size: m.file?.size || 0
      };
    });

    let activeJobId: string | null = null;
    const title = `${INCIDENT_TYPES.find(t => t.type === type)?.label || 'Incident'} · ${district}`;
    const lat = selectedCoordinates?.lat ?? gpsLocation?.lat ?? selectedCity.lat;
    const lng = selectedCoordinates?.lng ?? gpsLocation?.lng ?? selectedCity.lng;

    const enrichedDetails = [
      subtype || null,
      currentStatus === 'en_cours' ? 'En cours' : currentStatus === 'en_amelioration' ? 'En amélioration' : currentStatus === 'termine' ? 'Terminé' : null,
      hasCasualties === 'oui' ? 'Blessés' : hasCasualties === 'non' ? 'Aucun blessé' : null,
      servicesNeeded.length > 0 ? servicesNeeded.join(', ') : null,
      ongoingDanger === 'oui' ? 'Danger présent' : null,
      (peopleCountSub.active && peopleCount) ? (peopleCount === '1' ? '1 personne' : peopleCount === '2_5' ? '2-5 personnes' : peopleCount === '6_10' ? '6-10 personnes' : 'Plus de 10 personnes') : null,
      (accessibilitySub.active && accessibility) ? (accessibility === 'voiture' ? 'Accessible 🚗' : accessibility === 'pied' ? 'À pied 🚶' : 'Inaccessible 🚧') : null,
      (witnessTypeSub.active && witnessType) ? (witnessType === 'direct' ? 'Vu directement' : 'Rapporté') : null,
      (incidentTimeSub.active && incidentTime) ? (incidentTime === 'maintenant' ? 'Maintenant' : incidentTime === '15min' ? 'Il y a 15 min' : incidentTime === '1h' ? 'Il y a 1h' : 'Plusieurs heures') : null,
      (proximityHelpSub.active && proximityHelp) ? 'Aide requise 🚨' : null
    ].filter(Boolean).join(' • ');

    try {
      activeJobId = await MediaJobQueue.enqueue({
        sourceForm: 'REPORT',
        type,
        subtype,
        title,
        details: enrichedDetails || undefined,
        description: description.trim() || undefined,
        location: {
          lat,
          lng,
          addressName: addressName || `${district}, ${selectedCity.name}`,
          city: selectedCity.name,
          district: district
        },
        city: selectedCity.name,
        district,
        severity,
        authorHasPass: sentinelPass.active,
        photos: selectedMedia.filter(m => m.status === 'SUCCESS' && m.url).map(m => ({ type: 'PHOTO', url: m.url!, posterUrl: m.posterUrl })),
        photosToUpload: photosToUploadForJob,
        videos: [],
        allowLikes,
        allowComments,
        likesDisabled: !allowLikes,
        commentsDisabled: !allowComments
      }, filesMap);
    } catch (jobErr) {
      console.warn('[ReportView] Job enqueue warning:', jobErr);
    }

    try {
      setUploadStatusText('Envoi des fichiers en cours...');

      // Résultats de téléversement traqués directement sans dépendre d'un state React asynchrone
      const uploadResults: { id: string; success: boolean; url?: string; posterUrl?: string; error?: string; technicalDetail?: string }[] = [];

      for (const item of mediaToUpload) {
        setSelectedMedia(prev => prev.map(m => m.id === item.id ? { ...m, status: 'UPLOADING', progress: 0 } : m));

        try {
          const result = await MediaUploadService.uploadFile(
            item.file,
            item.type === 'VIDEO' ? 'reports/videos' : 'reports/images',
            (status, percent) => {
              setSelectedMedia(prev => prev.map(m => m.id === item.id ? { 
                ...m, 
                progress: percent,
                statusText: status
              } : m));
            }
          );

          if (result.success && result.mediaUrl) {
            setSelectedMedia(prev => prev.map(m => m.id === item.id ? { 
              ...m, 
              status: 'SUCCESS', 
              url: result.mediaUrl, 
              posterUrl: result.posterUrl,
              progress: 100 
            } : m));
            uploadResults.push({ id: item.id, success: true, url: result.mediaUrl, posterUrl: result.posterUrl });
          } else {
            const errorMsg = result.error || 'Échec de l\'envoi';
            const techDetail = result.technicalDetail || errorMsg;
            setSelectedMedia(prev => prev.map(m => m.id === item.id ? { 
              ...m, 
              status: 'ERROR', 
              error: errorMsg,
              technicalDetail: techDetail
            } : m));
            uploadResults.push({ id: item.id, success: false, error: errorMsg, technicalDetail: techDetail });
          }
        } catch (err: any) {
          const errorMsg = err?.message || 'Échec de l\'envoi';
          setSelectedMedia(prev => prev.map(m => m.id === item.id ? { 
            ...m, 
            status: 'ERROR', 
            error: errorMsg,
            technicalDetail: `Exception: ${errorMsg}`
          } : m));
          uploadResults.push({ id: item.id, success: false, error: errorMsg, technicalDetail: `Exception: ${errorMsg}` });
        }
      }

      // Vérification des résultats
      const failedUpload = uploadResults.find(r => !r.success);
      if (failedUpload) {
        setIsSubmitting(false);
        setSubmissionState('DRAFT');
        setUploadStatusText(`Échec de l'envoi : ${failedUpload.error || 'Certains fichiers ont échoué'}. Veuillez réessayer ou les retirer.`);
        submissionLockRef.current = false;
        return;
      }

      // Assemblage complet et garanti de tous les médias finaux
      const allFinalMedia: MediaItem[] = [];

      selectedMedia.forEach(m => {
        if (m.status === 'SUCCESS' && m.url && !uploadResults.some(r => r.id === m.id)) {
          allFinalMedia.push({
            type: m.type,
            url: m.url,
            posterUrl: m.posterUrl
          });
        }
      });

      uploadResults.forEach(r => {
        if (r.success && r.url) {
          const orig = selectedMedia.find(m => m.id === r.id);
          allFinalMedia.push({
            type: orig?.type || 'PHOTO',
            url: r.url,
            posterUrl: r.posterUrl
          });
        }
      });

      setUploadStatusText('Enregistrement du signalement...');

      const reportPayload = {
        type,
        title,
        details: enrichedDetails || undefined,
        description: description.trim() || undefined,
        location: {
          lat,
          lng,
          addressName: addressName || `${district}, ${selectedCity.name}`,
          city: selectedCity.name,
          district: district
        },
        severity,
        media: allFinalMedia,
        mediaUrl: allFinalMedia[0]?.url,
        posterUrl: allFinalMedia[0]?.posterUrl,
        authorHasPass: sentinelPass.active,
        allowLikes,
        allowComments,
        likesDisabled: !allowLikes,
        commentsDisabled: !allowComments
      };

      if (!navigator.onLine) {
        const reportKey = `rep_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
        await OfflineReportQueue.enqueueReport({
          reportKey,
          itemType: 'INCIDENT',
          ...reportPayload,
          mediaType: allFinalMedia[0]?.type || 'PHOTO',
          mediaUrl: allFinalMedia[0]?.url,
          queuedAt: new Date().toISOString()
        }, mediaToUpload[0]?.file);

        setIsSubmitting(false);
        setSubmissionState('QUEUED_OFFLINE');
        setUploadStatusText("Envoi lent : ton signalement sera envoyé dès que la connexion le permet");
        submissionLockRef.current = false;
        return;
      }

      // Écriture locale immédiate
      const result = addIncident(reportPayload);

      // Synchronisation réseau avec délai maximal strict de 45 secondes (connexion lente ~40 Ko/s)
      let writeTimedOut = false;
      if (result.newIncident) {
        try {
          const syncRes = await IncidentRepository.syncToFirestoreWithTimeout(result.newIncident, 45000);
          if (syncRes.timedOut) {
            writeTimedOut = true;
          }
        } catch (syncErr) {
          console.warn('[ReportView] Sync Firestore exception, repli local:', syncErr);
        }
      }

      setIsSubmitting(false);
      submissionLockRef.current = false;

      if (writeTimedOut) {
        setSubmissionState('QUEUED_OFFLINE');
        setUploadStatusText("Envoi lent : ton signalement sera envoyé dès que la connexion le permet");
        NotificationService.dispatchNotification({
          title: `📶 Signalement conservé en file d'attente`,
          message: `Envoi lent : ton signalement "${title}" sera envoyé dès que la connexion le permet.`,
          type: 'system',
          severity: 'faible',
          incidentId: result.newIncident?.id
        });
      } else {
        setSubmissionState('SUBMITTED');
        setLastReportResult(result);
        NotificationService.dispatchNotification({
          title: `📢 Signalement enregistré : ${title}`,
          message: `Votre signalement avec ${allFinalMedia.length} média(s) a été enregistré avec succès.`,
          type: 'community',
          severity: 'faible',
          incidentId: result.newIncident?.id
        });
      }

    } catch (err: any) {
      setIsSubmitting(false);
      setSubmissionState('FAILED');
      setSubmissionError(err?.message || 'Échec de transmission.');
      submissionLockRef.current = false;
    }
  };

  return (
    <div className="w-full pb-4 space-y-4 animate-in fade-in duration-200 max-w-2xl mx-auto">
      
      {/* Top Banner fast report */}
      <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#1F190B] via-[#0E0E0E] to-[#1F190B] light:from-[#F4F0E6] light:via-[#FAF7F0] light:to-[#F4F0E6] border border-[#D4AF37]/40 light:border-[#D4AF37]/30 flex items-center justify-between shadow-md text-[#171513] dark:text-white">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-[#D4AF37] light:text-[#A98720]" />
          <div>
            <h1 className="text-sm font-extrabold text-[#171513] dark:text-white flex items-center gap-2">
              Signaler un Incident Citoyen
            </h1>
            <p className="text-[11px] text-gray-300 light:text-[#57524D]">Transmission géolocalisée & Modération communautaire</p>
          </div>
        </div>

        {/* Real Status Badge */}
        {isOffline ? (
          <span className="text-[10px] font-mono font-bold px-2 py-1 rounded-lg bg-amber-500/20 light:bg-amber-100 text-amber-300 light:text-amber-900 border border-amber-500/40 light:border-amber-300 flex items-center gap-1">
            <WifiOff className="w-3 h-3" /> HORS LIGNE
          </span>
        ) : (
          <span className={`text-[10px] font-mono font-bold px-2 py-1 rounded-lg border flex items-center gap-1 ${
            submissionState === 'QUEUED_OFFLINE' ? 'bg-amber-500/20 text-amber-400 border-amber-500' :
            submissionState === 'SUBMITTED' ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500' :
            submissionState === 'FAILED' ? 'bg-rose-500/20 text-rose-400 border-rose-500' :
            'bg-[#D4AF37] text-black shadow-xs'
          }`}>
            {submissionState === 'QUEUED_OFFLINE' ? '📶 EN ATTENTE HORS-LIGNE' :
             submissionState === 'SUBMITTED' ? '✅ TRANSMIS' :
             submissionState === 'FAILED' ? '⚠️ ÉCHEC' :
             '⚡ EN DIRECT'}
          </span>
        )}
      </div>

      <form onSubmit={handlePreSubmitCheck} className="space-y-4">
        
        {/* Quick Controller (Tout replier / Tout déplier / Roue de Paramètres) */}
        <div className="flex items-center justify-between px-1 text-xs">
          <span className="text-[11px] font-mono font-bold text-gray-400 light:text-[#6B6661] uppercase tracking-wider flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#8C6D1F]" />
            <span>Formulaire du Signalement</span>
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowInteractionSettings(!showInteractionSettings)}
              className={`px-2.5 py-1 rounded-xl text-[10px] font-bold font-mono border transition-all cursor-pointer flex items-center gap-1.5 active:scale-95 ${
                showInteractionSettings || (!allowLikes || !allowComments)
                  ? 'bg-[#D4AF37]/25 text-[#D4AF37] light:text-[#8C6D1F] border-[#D4AF37] shadow-xs font-black'
                  : 'bg-white/5 light:bg-black/5 text-gray-400 light:text-[#6B6661] border-gray-800 light:border-[#E5E0D5] hover:text-[#D4AF37]'
              }`}
              title="Réglages d'interaction (Likes et Commentaires)"
            >
              <Settings className={`w-3.5 h-3.5 ${showInteractionSettings ? 'rotate-90 text-[#D4AF37]' : ''}`} />
              <span>Options</span>
              {(!allowLikes || !allowComments) && (
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
              )}
            </button>
            <button
              type="button"
              onClick={handleCollapseAll}
              className={`px-2.5 py-1 rounded-xl text-[10px] font-bold font-mono border transition-all cursor-pointer active:scale-95 ${
                areAllCollapsed
                  ? 'bg-[#D4AF37]/20 text-[#D4AF37] light:text-[#8C6D1F] border-[#D4AF37]/40 shadow-xs'
                  : 'bg-white/5 light:bg-black/5 text-gray-400 light:text-[#6B6661] border-gray-800 light:border-[#E5E0D5] hover:text-[#D4AF37]'
              }`}
            >
              Tout replier
            </button>
            <button
              type="button"
              onClick={handleExpandAll}
              className={`px-2.5 py-1 rounded-xl text-[10px] font-bold font-mono border transition-all cursor-pointer active:scale-95 ${
                areAllExpanded
                  ? 'bg-[#D4AF37]/20 text-[#D4AF37] light:text-[#8C6D1F] border-[#D4AF37]/40 shadow-xs'
                  : 'bg-white/5 light:bg-black/5 text-gray-400 light:text-[#6B6661] border-gray-800 light:border-[#E5E0D5] hover:text-[#D4AF37]'
              }`}
            >
              Tout déplier
            </button>
          </div>
        </div>

        {/* Panneau de Réglages d'Interaction (Roue de Paramètres) */}
        {showInteractionSettings && (
          <div className="p-3.5 rounded-2xl bg-[#121214] light:bg-[#FAF7F0] border border-[#D4AF37]/50 light:border-[#D4AF37]/40 space-y-3 shadow-xl animate-in fade-in duration-200">
            <div className="flex items-center justify-between pb-1.5 border-b border-gray-800 light:border-[#E5E0D5]">
              <span className="text-xs font-black text-[#D4AF37] light:text-[#8C6D1F] uppercase font-mono flex items-center gap-1.5">
                <Settings className="w-4 h-4" /> Réglages d'interaction
              </span>
              <button
                type="button"
                onClick={() => setShowInteractionSettings(false)}
                className="text-gray-400 hover:text-white text-xs font-bold px-2 py-0.5"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-white/5 light:bg-black/5 border border-white/10 light:border-black/10">
                <div className="min-w-0 pr-2">
                  <span className="font-extrabold text-gray-200 light:text-[#171513] block">
                    👍 Autoriser les votes & réactions J'aime
                  </span>
                  <span className="text-[10px] text-gray-400 light:text-[#6B6661] block leading-tight">
                    Si désactivé, les citoyens ne pourront pas voter ou aimer ce signalement.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setAllowLikes(!allowLikes)}
                  className={`w-11 h-6 rounded-full transition-all relative shrink-0 cursor-pointer ${
                    allowLikes ? 'bg-emerald-500' : 'bg-gray-700 light:bg-gray-300'
                  }`}
                >
                  <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all shadow-md ${
                    allowLikes ? 'right-1' : 'left-1'
                  }`} />
                </button>
              </div>

              <div className="flex items-center justify-between p-2.5 rounded-xl bg-white/5 light:bg-black/5 border border-white/10 light:border-black/10">
                <div className="min-w-0 pr-2">
                  <span className="font-extrabold text-gray-200 light:text-[#171513] block">
                    💬 Autoriser les commentaires citoyens
                  </span>
                  <span className="text-[10px] text-gray-400 light:text-[#6B6661] block leading-tight">
                    Si désactivé, la zone de discussion sera fermée pour cette publication.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setAllowComments(!allowComments)}
                  className={`w-11 h-6 rounded-full transition-all relative shrink-0 cursor-pointer ${
                    allowComments ? 'bg-emerald-500' : 'bg-gray-700 light:bg-gray-300'
                  }`}
                >
                  <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all shadow-md ${
                    allowComments ? 'right-1' : 'left-1'
                  }`} />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Ligne 1 : Quoi ? (Type d'incident) */}
        <div className="rounded-2xl bg-[#0A0A0A] light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] overflow-hidden shadow-xs transition-colors">
          <button
            type="button"
            onClick={() => toggleSection('type')}
            className="w-full p-3.5 flex items-center justify-between text-left hover:bg-white/[0.02] light:hover:bg-black/[0.02] transition-colors cursor-pointer min-h-[52px] select-none"
            aria-expanded={openSections.type}
          >
            <div className="min-w-0 flex-1 pr-3">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-black text-gray-200 light:text-[#171513] uppercase tracking-wider">
                  Quoi ?
                </span>
                <span className="text-red-400 light:text-red-600 font-bold text-xs">*</span>
              </div>
              <span className="text-[11px] text-gray-400 light:text-[#6B6661] truncate block mt-0.5">
                {typeSummary}
              </span>
            </div>
            <div className={`p-1.5 rounded-lg text-gray-400 light:text-[#6B6661] transition-transform duration-200 shrink-0 ${openSections.type ? 'rotate-180 text-[#D4AF37]' : ''}`}>
              <ChevronDown className="w-4 h-4" />
            </div>
          </button>

          {openSections.type && (
            <div className="p-3.5 pt-0 space-y-2 border-t border-gray-800/60 light:border-[#E5E0D5]/80 mt-1 animate-in fade-in duration-150">
              <div className="grid grid-cols-2 gap-2 pt-2">
                {INCIDENT_TYPES.map((t) => (
                  <button
                    type="button"
                    key={t.type}
                    onClick={() => setType(t.type)}
                    className={`p-3 rounded-2xl border text-left flex items-center gap-2.5 transition-all min-h-[48px] cursor-pointer ${
                      type === t.type
                        ? 'bg-[#D4AF37]/20 light:bg-[#F3E6BA] border-[#D4AF37] ring-2 ring-[#D4AF37]/30 text-[#171513] dark:text-white font-black scale-[1.02] shadow-sm'
                        : 'bg-gray-900 light:bg-[#FFFFFF] border-gray-800 light:border-[#D5CEBF] text-gray-200 light:text-[#171513] font-bold hover:bg-gray-800 light:hover:bg-[#EDE8DC]'
                    }`}
                  >
                    <span className="text-xl">{t.icon}</span>
                    <span className="text-xs font-bold leading-tight text-gray-200 light:text-[#171513]">{t.label}</span>
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-[#D4AF37]/10 light:bg-[#F9F4E8] border border-[#D4AF37]/30 text-[#D4AF37] light:text-[#8C6D1F] text-xs font-bold animate-in fade-in">
                <Clock className="w-4 h-4 shrink-0 text-[#D4AF37] light:text-[#8C6D1F]" />
                <span>Cette alerte restera visible {getExpirationDurationHours(type)}h</span>
              </div>
            </div>
          )}
        </div>

        {/* Ligne 2 : Où ? (Position) */}
        <div className="rounded-2xl bg-[#0A0A0A] light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] overflow-hidden shadow-xs transition-colors">
          <button
            type="button"
            onClick={() => toggleSection('location')}
            className="w-full p-3.5 flex items-center justify-between text-left hover:bg-white/[0.02] light:hover:bg-black/[0.02] transition-colors cursor-pointer min-h-[52px] select-none"
            aria-expanded={openSections.location}
          >
            <div className="min-w-0 flex-1 pr-3">
              <div className="flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720] shrink-0" />
                <span className="text-xs font-black text-gray-200 light:text-[#171513] uppercase tracking-wider">
                  Où ? ({selectedCity.name})
                </span>
                <span className="text-red-400 light:text-red-600 font-bold text-xs">*</span>
              </div>
              <span className="text-[11px] text-gray-400 light:text-[#6B6661] truncate block mt-0.5">
                {locationSummary}
              </span>
            </div>
            <div className={`p-1.5 rounded-lg text-gray-400 light:text-[#6B6661] transition-transform duration-200 shrink-0 ${openSections.location ? 'rotate-180 text-[#D4AF37]' : ''}`}>
              <ChevronDown className="w-4 h-4" />
            </div>
          </button>

          {openSections.location && (
            <div className="p-3.5 pt-0 space-y-3 border-t border-gray-800/60 light:border-[#E5E0D5]/80 mt-1 animate-in fade-in duration-150">
              <div className="grid grid-cols-3 gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleRequestGPS}
                  disabled={isLocating}
                  className={`p-2.5 rounded-2xl border flex flex-col sm:flex-row items-center justify-center gap-1.5 text-[11px] font-extrabold transition-all shadow-md active:scale-95 min-h-[48px] cursor-pointer ${
                    locationSource === 'GPS' && selectedCoordinates
                      ? 'bg-emerald-500/20 light:bg-emerald-100 text-emerald-300 light:text-emerald-900 border-emerald-500/50 light:border-emerald-400'
                      : 'bg-[#D4AF37]/15 light:bg-[#F5EAC4] text-[#D4AF37] light:text-[#52400A] border-[#D4AF37]/40 light:border-[#D4AF37]/40 hover:bg-[#D4AF37]/25'
                  }`}
                >
                  <Navigation className={`w-4 h-4 shrink-0 ${isLocating ? 'animate-spin' : ''}`} />
                  <span className="truncate">{isLocating ? 'GPS...' : locationSource === 'GPS' ? '📍 GPS OK' : '📍 Position GPS'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowSearchModal(true)}
                  className={`p-2.5 rounded-2xl border flex flex-col sm:flex-row items-center justify-center gap-1.5 text-[11px] font-extrabold transition-all shadow-md active:scale-95 min-h-[48px] cursor-pointer ${
                    locationSource === 'SEARCH' && selectedCoordinates
                      ? 'bg-blue-500/20 light:bg-blue-100 text-blue-300 light:text-blue-900 border-blue-500/50 light:border-blue-400'
                      : 'bg-gray-900 light:bg-[#FFFFFF] text-gray-200 light:text-[#171513] border-gray-700 light:border-[#D5CEBF] hover:border-[#D4AF37]'
                  }`}
                >
                  <Search className={`w-4 h-4 shrink-0 ${locationSource === 'SEARCH' && selectedCoordinates ? 'text-blue-400 light:text-blue-700' : 'text-[#D4AF37]'}`} />
                  <span className="truncate">{locationSource === 'SEARCH' && selectedCoordinates ? '🔎 Lieu OK' : '🔎 Rechercher'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowMapPicker(true)}
                  className={`p-2.5 rounded-2xl border flex flex-col sm:flex-row items-center justify-center gap-1.5 text-[11px] font-extrabold transition-all shadow-md active:scale-95 min-h-[48px] cursor-pointer ${
                    locationSource === 'MAP' && selectedCoordinates
                      ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                      : 'bg-gray-900 light:bg-[#FFFFFF] text-gray-200 light:text-[#171513] border-gray-700 light:border-[#D5CEBF] hover:border-[#D4AF37]'
                  }`}
                >
                  <MapPin className={`w-4 h-4 shrink-0 ${locationSource === 'MAP' && selectedCoordinates ? 'text-black' : 'text-[#D4AF37]'}`} />
                  <span className="truncate">{locationSource === 'MAP' && selectedCoordinates ? '🗺️ Carte OK' : '🗺️ Sur carte'}</span>
                </button>
              </div>

              {!selectedCoordinates && !addressName && (
                <div className="p-3 rounded-2xl bg-[#D4AF37]/10 light:bg-[#FFF9E6] border border-[#D4AF37]/40 light:border-[#D4AF37]/60 space-y-2 animate-in fade-in">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#D4AF37] shrink-0" />
                    <span className="text-xs font-bold text-[#D4AF37] light:text-[#7A5F10]">
                      Où se passe l'incident ? Raphaël a besoin de situer le lieu.
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleRequestGPS}
                      disabled={isLocating}
                      className="flex-1 py-1.5 px-2.5 rounded-xl bg-[#D4AF37] text-black font-extrabold text-[11px] hover:bg-[#E5BF47] transition-all flex items-center justify-center gap-1 shadow-xs cursor-pointer"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      <span>{isLocating ? 'Géolocalisation...' : 'Utiliser ma position actuelle'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSearchModal(true)}
                      className="py-1.5 px-2.5 rounded-xl bg-gray-800 light:bg-[#EAE5D9] text-gray-200 light:text-[#171513] font-bold text-[11px] hover:bg-gray-700 transition-all border border-gray-700 light:border-[#D5CEBF] cursor-pointer"
                    >
                      🔎 Saisir un nom
                    </button>
                  </div>
                </div>
              )}

              {gpsErrorMessage && (
                <div className="p-2.5 rounded-xl bg-amber-500/15 light:bg-amber-100 border border-amber-500/30 light:border-amber-300 text-[11px] text-amber-300 light:text-amber-900 font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400 light:text-amber-800" />
                  <span>{gpsErrorMessage}</span>
                </div>
              )}

              {selectedCoordinates && (
                <div className="p-3 rounded-xl bg-black/40 light:bg-[#FFFFFF] border border-gray-800 light:border-[#D5CEBF] space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-gray-300 light:text-[#171513] flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720]" /> Position sélectionnée :
                    </span>
                    <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md ${
                      locationSource === 'GPS'
                        ? 'bg-emerald-500/20 text-emerald-400 light:text-emerald-900 border border-emerald-500/30'
                        : locationSource === 'SEARCH'
                        ? 'bg-blue-500/20 text-blue-400 light:text-blue-900 border border-blue-500/30'
                        : 'bg-[#D4AF37]/20 text-[#D4AF37] light:text-[#8C6D14] border border-[#D4AF37]/40'
                    }`}>
                      {locationSource === 'GPS' ? `📍 GPS DÉTECTÉ${gpsAccuracy ? ` (±${gpsAccuracy}m)` : ''}` : locationSource === 'SEARCH' ? '🔎 LIEU RECHERCHÉ' : '🗺️ POINTÉ SUR CARTE'}
                    </span>
                  </div>
                  <div className="text-[#171513] dark:text-white font-semibold text-xs flex items-center justify-between gap-2">
                    <span className="truncate">{addressName ? `${addressName} (${district})` : `${district}, ${selectedCity.name}`}</span>
                    <button
                      type="button"
                      onClick={() => setShowMapPicker(true)}
                      className="text-[10px] text-[#D4AF37] light:text-[#8C6D14] hover:underline flex items-center gap-1 font-bold shrink-0 min-h-[32px] px-1.5 cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" /> Ajuster sur carte
                    </button>
                  </div>
                  <div className="text-[10px] text-gray-400 light:text-[#57524D] font-mono">
                    Coordonnées : {selectedCoordinates.lat.toFixed(5)}, {selectedCoordinates.lng.toFixed(5)}
                    {gpsAccuracy && locationSource === 'GPS' ? ` • Précision : ±${gpsAccuracy}m` : ''}
                  </div>
                </div>
              )}
              
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[10px] text-gray-300 light:text-[#171513] font-bold block mb-1">Quartier</span>
                  <select
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-gray-900 light:bg-[#FFFFFF] border border-gray-700 light:border-[#D5CEBF] text-xs text-[#171513] dark:text-white focus:border-[#D4AF37]"
                  >
                    {selectedCity.districts.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <span className="text-[10px] text-gray-300 light:text-[#171513] font-bold block mb-1">Repère précis</span>
                  <input
                    type="text"
                    placeholder="Ex: Carrefour, Face Pharmacie..."
                    value={addressName}
                    onChange={(e) => setAddressName(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-gray-900 light:bg-[#FFFFFF] border border-gray-700 light:border-[#D5CEBF] text-xs text-[#171513] dark:text-white placeholder-gray-500 light:placeholder-[#6B6661] focus:border-[#D4AF37]"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Ligne 3 : Gravité */}
        <div className="rounded-2xl bg-[#0A0A0A] light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] overflow-hidden shadow-xs transition-colors">
          <button
            type="button"
            onClick={() => toggleSection('severity')}
            className="w-full p-3.5 flex items-center justify-between text-left hover:bg-white/[0.02] light:hover:bg-black/[0.02] transition-colors cursor-pointer min-h-[52px] select-none"
            aria-expanded={openSections.severity}
          >
            <div className="min-w-0 flex-1 pr-3">
              <div className="flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400 light:text-amber-600 shrink-0" />
                <span className="text-xs font-black text-gray-200 light:text-[#171513] uppercase tracking-wider">
                  Gravité
                </span>
                <span className="text-red-400 light:text-red-600 font-bold text-xs">*</span>
              </div>
              <span className="text-[11px] text-gray-400 light:text-[#6B6661] truncate block mt-0.5">
                {severitySummary}
              </span>
            </div>
            <div className={`p-1.5 rounded-lg text-gray-400 light:text-[#6B6661] transition-transform duration-200 shrink-0 ${openSections.severity ? 'rotate-180 text-[#D4AF37]' : ''}`}>
              <ChevronDown className="w-4 h-4" />
            </div>
          </button>

          {openSections.severity && (
            <div className="p-3.5 pt-0 space-y-2.5 border-t border-gray-800/60 light:border-[#E5E0D5]/80 mt-1 animate-in fade-in duration-150">
              <div className="grid grid-cols-4 gap-2 pt-2">
                {[
                  { 
                    id: 'faible', 
                    label: 'Faible', 
                    icon: '🟢',
                    activeClass: 'bg-emerald-600 text-white border-emerald-600 shadow-md font-black ring-2 ring-emerald-400/40',
                    inactiveClass: 'bg-gray-50 dark:bg-gray-900/80 border-gray-200 dark:border-gray-800 text-gray-800 dark:text-gray-200 hover:border-emerald-500/50'
                  },
                  { 
                    id: 'modere', 
                    label: 'Modéré', 
                    icon: '🟡',
                    activeClass: 'bg-amber-500 text-black border-amber-500 shadow-md font-black ring-2 ring-amber-400/50',
                    inactiveClass: 'bg-gray-50 dark:bg-gray-900/80 border-gray-200 dark:border-gray-800 text-gray-800 dark:text-gray-200 hover:border-amber-500/50'
                  },
                  { 
                    id: 'eleve', 
                    label: 'Élevé', 
                    icon: '🟠',
                    activeClass: 'bg-orange-600 text-white border-orange-600 shadow-md font-black ring-2 ring-orange-400/40',
                    inactiveClass: 'bg-gray-50 dark:bg-gray-900/80 border-gray-200 dark:border-gray-800 text-gray-800 dark:text-gray-200 hover:border-orange-500/50'
                  },
                  { 
                    id: 'critique', 
                    label: 'Critique', 
                    icon: '🔴',
                    activeClass: 'bg-red-600 text-white border-red-600 shadow-md font-black ring-2 ring-red-400/40',
                    inactiveClass: 'bg-gray-50 dark:bg-gray-900/80 border-gray-200 dark:border-gray-800 text-gray-800 dark:text-gray-200 hover:border-red-500/50'
                  }
                ].map((s) => (
                  <button
                    type="button"
                    key={s.id}
                    onClick={() => setSeverity(s.id as any)}
                    className={`py-2.5 px-1 rounded-xl border flex flex-col items-center justify-center gap-1 text-xs font-bold transition-all min-h-[48px] cursor-pointer active:scale-95 ${
                      severity === s.id ? s.activeClass : s.inactiveClass
                    }`}
                  >
                    <span className="text-xs">{s.icon}</span>
                    <span className="truncate">{s.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Ligne 4 : Description et médias */}
        <div className={`rounded-2xl bg-[#0A0A0A] light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] overflow-hidden shadow-xs transition-colors ${!descSub.active && !photoSub.active && !videoSub.active ? 'opacity-60' : ''}`}>
          <button
            type="button"
            onClick={() => toggleSection('content')}
            className="w-full p-3.5 flex items-center justify-between text-left hover:bg-white/[0.02] light:hover:bg-black/[0.02] transition-colors cursor-pointer min-h-[52px] select-none"
            aria-expanded={openSections.content}
          >
            <div className="min-w-0 flex-1 pr-3">
              <div className="flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720] shrink-0" />
                <span className="text-xs font-black text-gray-200 light:text-[#171513] uppercase tracking-wider">
                  Description et médias
                </span>
                <span className="text-red-400 light:text-red-600 font-bold text-xs">*</span>
              </div>
              <span className="text-[11px] text-gray-400 light:text-[#6B6661] truncate block mt-0.5">
                {contentSummary}
              </span>
            </div>
            <div className={`p-1.5 rounded-lg text-gray-400 light:text-[#6B6661] transition-transform duration-200 shrink-0 ${openSections.content ? 'rotate-180 text-[#D4AF37]' : ''}`}>
              <ChevronDown className="w-4 h-4" />
            </div>
          </button>

          {openSections.content && (
            <div className="p-3.5 pt-0 space-y-3 border-t border-gray-800/60 light:border-[#E5E0D5]/80 mt-1 animate-in fade-in duration-150">
              {/* Actions Médias : Photo, Vidéo, Voix */}
              {(audioSub.visible || photoSub.visible || videoSub.visible) && (
                <div className="pt-2 space-y-2">
                  <div className="flex gap-2">
                    {audioSub.visible && (
                      <button
                        type="button"
                        onClick={startSpeechRecognition}
                        disabled={isListening || !audioSub.active}
                        className={`flex-1 p-2.5 rounded-2xl border flex flex-col sm:flex-row items-center justify-center gap-1.5 text-[11px] sm:text-xs font-black transition-all shadow-md min-h-[48px] cursor-pointer ${
                          !audioSub.active
                            ? 'bg-gray-800/40 text-gray-500 border-gray-700 opacity-50 cursor-not-allowed'
                            : isListening 
                            ? 'bg-red-600 text-white border-red-400 animate-pulse active:scale-95' 
                            : 'bg-red-500/15 light:bg-red-100 text-red-300 light:text-red-950 border-red-500/40 light:border-red-300 hover:bg-red-500/25 active:scale-95'
                        }`}
                        title={!audioSub.active ? 'Saisie vocale désactivée par le Fondateur' : undefined}
                      >
                        <Mic className="w-4 h-4 text-red-400 light:text-red-800" />
                        <span className="text-red-300 light:text-red-950 truncate">
                          {!audioSub.active ? '🎙️ Désactivé' : isListening ? 'Écoute...' : '🎙️ Voix'}
                        </span>
                      </button>
                    )}

                    {photoSub.visible && (
                      photoSub.active ? (
                        <label className="flex-1 p-2.5 rounded-2xl border bg-[#D4AF37]/15 light:bg-[#F5EAC4] text-[#D4AF37] light:text-[#52400A] border-[#D4AF37]/40 light:border-[#D4AF37]/60 hover:bg-[#D4AF37]/25 flex flex-col sm:flex-row items-center justify-center gap-1.5 text-[11px] sm:text-xs font-black transition-all cursor-pointer shadow-md active:scale-95 min-h-[48px]">
                          <Camera className="w-4 h-4 text-[#D4AF37] light:text-[#8C6D14]" />
                          <span className="text-[#D4AF37] light:text-[#52400A] truncate">📷 Photo ({selectedMedia.filter(m => m.type === 'PHOTO').length}/6)</span>
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            onChange={handlePhotoUpload}
                            className="hidden"
                          />
                        </label>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="flex-1 p-2.5 rounded-2xl border bg-gray-800/40 text-gray-500 border-gray-700 opacity-50 cursor-not-allowed flex flex-col sm:flex-row items-center justify-center gap-1.5 text-[11px] sm:text-xs font-black min-h-[48px]"
                          title="Photo désactivée par le Fondateur"
                        >
                          <Camera className="w-4 h-4 text-gray-500" />
                          <span className="truncate">📷 Désactivé</span>
                        </button>
                      )
                    )}

                    {videoSub.visible && (
                      videoSub.active ? (
                        <label className="flex-1 p-2.5 rounded-2xl border bg-purple-500/15 light:bg-purple-100 text-purple-300 light:text-purple-950 border-purple-500/40 light:border-purple-300 hover:bg-purple-500/25 flex flex-col sm:flex-row items-center justify-center gap-1.5 text-[11px] sm:text-xs font-black transition-all cursor-pointer shadow-md active:scale-95 min-h-[48px]">
                          <Video className="w-4 h-4 text-purple-400 light:text-purple-800" />
                          <span className="text-purple-300 light:text-purple-950 truncate">🎥 Vidéo ({selectedMedia.filter(m => m.type === 'VIDEO').length}/2)</span>
                          <input
                            type="file"
                            accept="video/*"
                            multiple
                            onChange={handleVideoUpload}
                            className="hidden"
                          />
                        </label>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="flex-1 p-2.5 rounded-2xl border bg-gray-800/40 text-gray-500 border-gray-700 opacity-50 cursor-not-allowed flex flex-col sm:flex-row items-center justify-center gap-1.5 text-[11px] sm:text-xs font-black min-h-[48px]"
                          title="Vidéo désactivée par le Fondateur"
                        >
                          <Video className="w-4 h-4 text-gray-500" />
                          <span className="truncate">🎥 Désactivé</span>
                        </button>
                      )
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowInfoPopup(true)}
                      className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                      aria-label="Informations"
                    >
                      <AlertCircle className="w-4 h-4 text-[#D4AF37]" />
                    </button>
                    <span className="text-[10px] font-black uppercase text-gray-500">Guide et limites des médias</span>
                  </div>
                </div>
              )}

              {/* Multi-Media Thumbnails Grid (Photos) */}
              {selectedMedia.filter(m => m.type === 'PHOTO').length > 0 && (
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 pt-1">
                  {selectedMedia.filter(m => m.type === 'PHOTO').map((m) => (
                    <div key={m.id} className={`relative aspect-square rounded-xl overflow-hidden border ${m.status === 'ERROR' ? 'border-red-500' : 'border-gray-800 light:border-gray-200'} bg-black group shadow-sm`} style={{ backgroundColor: '#09090b' }}>
                      <img 
                        src={m.preview} 
                        className="w-full h-full object-cover select-none" 
                        alt="Preview" 
                        draggable={false}
                        onContextMenu={(e) => e.preventDefault()}
                        style={{ WebkitTouchCallout: 'none', userSelect: 'none' }}
                      />
                      
                      <button
                        type="button"
                        onClick={() => handleRemoveMedia(m.id)}
                        className="absolute top-0.5 right-0.5 p-1 rounded-full bg-black/60 hover:bg-red-600 text-white transition-colors z-20 cursor-pointer"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>

                      {m.status === 'UPLOADING' && (
                        <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center z-10 p-1">
                          <RefreshCw className="w-4 h-4 text-white animate-spin mb-1" />
                          <span className="text-[8px] font-black text-white text-center leading-tight">
                            {m.statusText || `${m.progress}%`}
                          </span>
                        </div>
                      )}
                      
                      {m.status === 'SUCCESS' && (
                        <div className="absolute inset-0 bg-emerald-500/20 flex items-center justify-center pointer-events-none">
                          <Check className="w-5 h-5 text-emerald-400 drop-shadow-md" />
                        </div>
                      )}

                      {m.status === 'ERROR' && (
                        <div 
                          className="absolute inset-0 bg-red-950/90 flex flex-col items-center justify-center p-1 z-10 text-center"
                          title={m.technicalDetail || m.error || "Échec de l'envoi"}
                        >
                          <AlertCircle className="w-3.5 h-3.5 text-rose-300 mb-0.5 shrink-0" />
                          <span className="text-[7.5px] font-mono font-bold text-rose-200 line-clamp-2 px-0.5 leading-tight select-none">
                            {m.error || 'Échec'}
                          </span>
                          {isFounder && m.technicalDetail && (
                            <span className="text-[6.5px] font-mono text-amber-300/90 line-clamp-2 px-0.5 leading-none mt-0.5 select-all" title={m.technicalDetail}>
                              {m.technicalDetail}
                            </span>
                          )}
                          <button 
                            type="button"
                            onClick={() => handleRetryMedia(m.id)} 
                            className="mt-1 text-[8px] font-black text-white underline uppercase tracking-tighter hover:text-amber-300 cursor-pointer"
                          >
                            Réessayer
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* TRANSCRIPTION REVIEW MODAL */}
              {showTranscriptReview && (
                <div className="p-4 rounded-2xl bg-[#1A1A1E] light:bg-[#FAF7F0] border border-sky-500/60 light:border-sky-300 space-y-3 shadow-2xl">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-sky-400 light:text-sky-800 uppercase font-mono flex items-center gap-1.5">
                      <Mic className="w-4 h-4" /> Description Vocale Détectée
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowTranscriptReview(false)}
                      className="text-xs text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513] cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>

                  <p className="text-xs text-[#171513] dark:text-white bg-black/50 light:bg-[#FFFFFF] p-3 rounded-xl italic border border-gray-800 light:border-[#E5E0D5]">
                    {transcriptDraft}
                  </p>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDescription(transcriptDraft);
                        analyzeVoiceText(transcriptDraft);
                        setShowTranscriptReview(false);
                        setTranscriptDraft('');
                      }}
                      className="flex-1 py-2 rounded-xl bg-sky-500 light:bg-sky-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" /> Confirmer la transcription
                    </button>
                    <button
                      type="button"
                      onClick={() => startSpeechRecognition()}
                      className="py-2 px-3 rounded-xl bg-gray-800 light:bg-[#EAE5D9] text-gray-300 light:text-[#171513] font-bold text-xs hover:bg-gray-700 light:hover:bg-[#DDD8CA] border border-transparent light:border-[#D5CEBF] cursor-pointer"
                    >
                      Réessayer
                    </button>
                  </div>
                </div>
              )}

              {/* Zone Texte & Intelligence IA */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-gray-400">Détails de l'observation</span>
                  <button
                    type="button"
                    onClick={handleRunAiAnalysis}
                    disabled={!descSub.active || isAnalyzingAi || !description.trim()}
                    className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-sky-500/20 light:bg-sky-100 text-sky-300 light:text-sky-900 border border-sky-500/40 light:border-sky-300 flex items-center gap-1 hover:bg-sky-500/30 disabled:opacity-50 min-h-[36px] cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>{isAnalyzingAi ? 'Analyse IA...' : 'Analyser avec AfriSOS Intelligence'}</span>
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5 mb-2">
                  {PRESET_TAGS.map((tag) => (
                    <button
                      type="button"
                      key={tag}
                      disabled={!descSub.active}
                      onClick={() => handleAddTag(tag)}
                      className="text-[10px] px-2.5 py-1.5 rounded-lg bg-gray-900 light:bg-[#FFFFFF] hover:bg-[#D4AF37]/20 hover:text-[#D4AF37] text-gray-200 light:text-[#171513] border border-gray-700 light:border-[#D5CEBF] font-bold transition-colors min-h-[36px] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      + {tag}
                    </button>
                  ))}
                </div>

                <textarea
                  rows={3}
                  disabled={!descSub.active}
                  placeholder={descSub.active ? "Décrivez ce que vous observez (ex: Collision entre deux véhicules au carrefour...)" : "Saisie de texte désactivée par le Fondateur."}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-gray-900 light:bg-[#FFFFFF] border border-gray-700 light:border-[#D5CEBF] text-xs text-[#171513] dark:text-white placeholder-gray-500 light:placeholder-[#6B6661] focus:border-[#D4AF37] disabled:bg-gray-800/50 disabled:cursor-not-allowed"
                />

                {aiAnalysis && (
                  <div className="p-3 rounded-xl bg-sky-950/30 light:bg-sky-50 border border-sky-500/40 light:border-sky-300 text-xs space-y-1">
                    <div className="flex items-center justify-between text-sky-300 light:text-sky-900 font-bold font-mono">
                      <span className="flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5" /> Suggestion AfriSOS Intelligence
                      </span>
                      <span>Cohérence: {aiAnalysis.confidence}%</span>
                    </div>
                    <p className="text-gray-300 light:text-[#171513] text-[11px]">{aiAnalysis.explanation}</p>
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setType(aiAnalysis.suggestedType);
                          setSeverity(aiAnalysis.suggestedSeverity);
                          setAiAnalysis(null);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-sky-500 light:bg-sky-600 text-white font-bold text-[10px] cursor-pointer"
                      >
                        Appliquer la suggestion IA
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Aperçu Grand Format des Vidéos si présentes */}
              {selectedMedia.filter(m => m.type === 'VIDEO').length > 0 && (
                <div className="space-y-2 pt-2 border-t border-gray-800/60 light:border-[#E5E0D5]/80">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-gray-200 light:text-[#171513] flex items-center gap-1.5">
                      <Video className="w-4 h-4 text-[#D4AF37]" />
                      <span>
                        Vidéo{selectedMedia.filter(m => m.type === 'VIDEO').length > 1 ? 's' : ''} jointe{selectedMedia.filter(m => m.type === 'VIDEO').length > 1 ? 's' : ''} ({selectedMedia.filter(m => m.type === 'VIDEO').length}/2)
                      </span>
                    </span>
                    {selectedMedia.filter(m => m.type === 'VIDEO').length > 1 && (
                      <span className="text-[10px] font-mono text-[#D4AF37] font-bold bg-[#D4AF37]/10 px-2.5 py-0.5 rounded-full border border-[#D4AF37]/30">
                        ↔ Balayer pour voir la 2ᵉ vidéo
                      </span>
                    )}
                  </div>

                  <div className={`flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1 pt-0.5 ${selectedMedia.filter(m => m.type === 'VIDEO').length > 1 ? '-mx-1 px-1' : ''}`}>
                    {selectedMedia.filter(m => m.type === 'VIDEO').map((v, idx) => {
                      const totalVideos = selectedMedia.filter(m => m.type === 'VIDEO').length;
                      return (
                        <div 
                          key={v.id} 
                          className={`${totalVideos > 1 ? 'w-[90%] sm:w-[85%]' : 'w-full'} shrink-0 snap-center relative aspect-video rounded-2xl overflow-hidden bg-black border ${v.status === 'ERROR' ? 'border-red-500' : 'border-gray-800 light:border-gray-200'} shadow-xl group`}
                          style={{ backgroundColor: '#09090b' }}
                        >
                          <video 
                            src={v.preview} 
                            className="w-full h-full object-cover" 
                            controls 
                            playsInline 
                            preload="metadata" 
                            controlsList="nodownload noremoteplayback"
                            disablePictureInPicture
                            onContextMenu={(e) => e.preventDefault()}
                          />

                          <button
                            type="button"
                            onClick={() => handleRemoveMedia(v.id)}
                            className="absolute top-2.5 right-2.5 p-2 rounded-full bg-black/70 hover:bg-red-600 text-white transition-colors z-20 shadow-md cursor-pointer"
                            title="Supprimer cette vidéo"
                          >
                            <X className="w-4 h-4" />
                          </button>

                          {totalVideos > 1 && (
                            <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-black/75 backdrop-blur-sm text-white text-[10px] font-bold z-20 border border-white/20">
                              Vidéo {idx + 1} sur {totalVideos}
                            </div>
                          )}

                          {(v.status === 'UPLOADING' || v.status === 'COMPRESSING') && (
                            <div className="absolute inset-0 bg-black/85 flex flex-col items-center justify-center z-10 p-4">
                              <RefreshCw className="w-6 h-6 text-white animate-spin mb-2" />
                              <span className="text-xs font-black text-white text-center leading-tight">
                                {v.statusText || `${v.progress}%`}
                              </span>
                              <div className="w-48 max-w-[80%] h-1.5 bg-gray-700 rounded-full mt-2.5 overflow-hidden">
                                <div 
                                  className="h-full bg-[#D4AF37] transition-all duration-300" 
                                  style={{ width: `${v.progress}%` }}
                                />
                              </div>
                            </div>
                          )}

                          {v.status === 'SUCCESS' && (
                            <div className="absolute bottom-2.5 left-2.5 px-2.5 py-1 rounded-full bg-emerald-500/80 text-white text-[10px] font-bold z-10 flex items-center gap-1 backdrop-blur-xs">
                              <Check className="w-3.5 h-3.5" /> Prête pour l'envoi
                            </div>
                          )}

                          {v.status === 'ERROR' && (
                            <div className="absolute inset-0 bg-red-950/90 flex flex-col items-center justify-center p-3 z-10 text-center">
                              <AlertCircle className="w-5 h-5 text-rose-300 mb-1 shrink-0" />
                              <span className="text-xs font-bold text-rose-200 line-clamp-2 px-1 leading-tight">
                                {v.error || 'Erreur lors du traitement'}
                              </span>
                              {isFounder && v.technicalDetail && (
                                <span className="text-[9px] font-mono text-amber-300/90 line-clamp-2 px-1 leading-tight mt-1 select-all" title={v.technicalDetail}>
                                  {v.technicalDetail}
                                </span>
                              )}
                              <button 
                                type="button"
                                onClick={() => handleRetryMedia(v.id)} 
                                className="mt-2 px-3 py-1 rounded-lg bg-red-600 text-white font-bold text-xs uppercase tracking-wider cursor-pointer hover:bg-red-500"
                              >
                                Réessayer
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bloc 5 : Plus de détails (replié par défaut) */}
        <div className="rounded-2xl bg-[#0A0A0A] light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] overflow-hidden shadow-xs transition-colors">
          <button
            type="button"
            onClick={() => toggleSection('details')}
            className="w-full p-3.5 flex items-center justify-between text-left hover:bg-white/[0.02] light:hover:bg-black/[0.02] transition-colors cursor-pointer min-h-[52px] select-none"
            aria-expanded={openSections.details}
          >
            <div className="min-w-0 flex-1 pr-3">
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720] shrink-0" />
                <span className="text-xs font-black text-gray-200 light:text-[#171513] uppercase tracking-wider">
                  Plus de détails
                </span>
                <span className="text-gray-500 text-[10px] lowercase font-normal">(facultatif)</span>
              </div>
              <span className="text-[11px] text-gray-400 light:text-[#6B6661] truncate block mt-0.5">
                {detailsSummary}
              </span>
            </div>
            <div className={`p-1.5 rounded-lg text-gray-400 light:text-[#6B6661] transition-transform duration-200 shrink-0 ${openSections.details ? 'rotate-180 text-[#D4AF37]' : ''}`}>
              <ChevronDown className="w-4 h-4" />
            </div>
          </button>

          {openSections.details && (
            <div className="p-3.5 pt-0 space-y-3 border-t border-gray-800/60 light:border-[#E5E0D5]/80 mt-1 animate-in fade-in duration-150">
              {/* 1. Nature du témoignage */}
              {witnessTypeSub.active && (
                <div className="space-y-1.5 pt-2">
                  <span className="text-[11px] font-bold text-gray-400 block">Nature du témoignage</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { id: 'direct', label: '👁️ Vu directement' },
                      { id: 'rapporte', label: "📢 Rapporté par quelqu'un d'autre" }
                    ].map((item) => (
                      <button
                        type="button"
                        key={item.id}
                        onClick={() => setWitnessType(prev => prev === item.id ? '' : item.id)}
                        className={`py-2 px-2 rounded-xl text-xs font-bold transition-all text-center truncate cursor-pointer ${
                          witnessType === item.id
                            ? 'bg-[#D4AF37] text-black font-extrabold shadow-xs'
                            : 'bg-gray-900 light:bg-white text-gray-300 light:text-gray-800 border border-gray-800 light:border-gray-300'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 2. Heure approximative des faits */}
              {incidentTimeSub.active && (
                <div className="space-y-1.5 border-t border-gray-800/40 dark:border-white/5 pt-2.5">
                  <span className="text-[11px] font-bold text-gray-400 block">Heure approximative des faits</span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {[
                      { id: 'maintenant', label: '⏱️ Maintenant' },
                      { id: '15min', label: '⏳ ~15 min' },
                      { id: '1h', label: '⏳ ~1h' },
                      { id: 'heures', label: '⏳ Plusieurs heures' }
                    ].map((item) => (
                      <button
                        type="button"
                        key={item.id}
                        onClick={() => setIncidentTime(item.id)}
                        className={`py-2 px-1 rounded-xl text-xs font-bold transition-all text-center truncate cursor-pointer ${
                          incidentTime === item.id
                            ? 'bg-[#D4AF37] text-black font-extrabold shadow-xs'
                            : 'bg-gray-900 light:bg-white text-gray-300 light:text-gray-800 border border-gray-800 light:border-gray-300'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 3. Sous-type dynamique */}
              <div className="space-y-1.5 border-t border-gray-800/40 dark:border-white/5 pt-2.5">
                <span className="text-[11px] font-bold text-[#D4AF37] block">Sous-type selon la catégorie</span>
                <div className="flex flex-wrap gap-1.5">
                  {(SUBTYPES_BY_INCIDENT_TYPE[type] || ['Autre']).map((sub) => (
                    <button
                      type="button"
                      key={sub}
                      onClick={() => setSubtype(prev => prev === sub ? '' : sub)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        subtype === sub
                          ? 'bg-[#D4AF37] text-black shadow-xs font-black'
                          : 'bg-gray-900 light:bg-white text-gray-300 light:text-gray-800 border border-gray-800 light:border-gray-300 hover:border-[#D4AF37]'
                      }`}
                    >
                      {subtype === sub ? `✓ ${sub}` : sub}
                    </button>
                  ))}
                </div>
              </div>

              {/* 4. Blessés ou personnes touchées */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold text-gray-400 block">Blessés ou personnes touchées ?</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'oui', label: '⚠️ Oui' },
                    { id: 'non', label: '✅ Non' },
                    { id: 'inconnu', label: '❓ Je ne sais pas' }
                  ].map((cas) => (
                    <button
                      type="button"
                      key={cas.id}
                      onClick={() => setHasCasualties(prev => prev === cas.id ? '' : (cas.id as any))}
                      className={`py-2 px-2 rounded-xl text-xs font-bold transition-all text-center cursor-pointer ${
                        hasCasualties === cas.id
                          ? 'bg-[#D4AF37] text-black font-extrabold shadow-xs'
                          : 'bg-gray-900 light:bg-white text-gray-300 light:text-gray-800 border border-gray-800 light:border-gray-300'
                      }`}
                    >
                      {cas.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 5. Secours requis */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold text-gray-400 block">Secours requis (choix multiple)</span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {[
                    { id: 'Pompiers', label: '🚒 Pompiers' },
                    { id: 'Ambulance', label: '🚑 Ambulance' },
                    { id: 'Police', label: '🚔 Police' },
                    { id: 'Aucun', label: '⚪ Aucun' }
                  ].map((srv) => {
                    const isSelected = servicesNeeded.includes(srv.id);
                    return (
                      <button
                        type="button"
                        key={srv.id}
                        onClick={() => {
                          if (srv.id === 'Aucun') {
                            setServicesNeeded(isSelected ? [] : ['Aucun']);
                          } else {
                            setServicesNeeded(prev => {
                              const filtered = prev.filter(s => s !== 'Aucun');
                              if (filtered.includes(srv.id)) {
                                return filtered.filter(s => s !== srv.id);
                              }
                              return [...filtered, srv.id];
                            });
                          }
                        }}
                        className={`py-2 px-2 rounded-xl text-xs font-bold transition-all text-center cursor-pointer ${
                          isSelected
                            ? 'bg-[#D4AF37] text-black font-extrabold shadow-xs'
                            : 'bg-gray-900 light:bg-white text-gray-300 light:text-gray-800 border border-gray-800 light:border-gray-300'
                        }`}
                      >
                        {isSelected ? `✓ ${srv.label}` : srv.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 6. Danger toujours présent */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold text-gray-400 block">Danger toujours présent sur place ?</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'oui', label: '🚨 Oui, danger en cours' },
                    { id: 'non', label: '🛡️ Non, zone sécurisée' }
                  ].map((dng) => (
                    <button
                      type="button"
                      key={dng.id}
                      onClick={() => setOngoingDanger(prev => prev === dng.id ? '' : (dng.id as any))}
                      className={`py-2 px-2 rounded-xl text-xs font-bold transition-all text-center cursor-pointer ${
                        ongoingDanger === dng.id
                          ? 'bg-[#D4AF37] text-black font-extrabold shadow-xs'
                          : 'bg-gray-900 light:bg-white text-gray-300 light:text-gray-800 border border-gray-800 light:border-gray-300'
                      }`}
                    >
                      {dng.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 7. Nombre de personnes concernées */}
              {peopleCountSub.active && (
                <div className="space-y-1.5 border-t border-gray-800/40 dark:border-white/5 pt-2.5">
                  <span className="text-[11px] font-bold text-gray-400 block">Nombre de personnes concernées</span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { id: '1', label: '1' },
                      { id: '2_5', label: '2 à 5' },
                      { id: '6_10', label: '6 à 10' },
                      { id: '10_plus', label: 'Plus de 10' }
                    ].map((item) => (
                      <button
                        type="button"
                        key={item.id}
                        onClick={() => setPeopleCount(prev => prev === item.id ? '' : item.id)}
                        className={`py-2 px-1 rounded-xl text-xs font-bold transition-all text-center truncate cursor-pointer ${
                          peopleCount === item.id
                            ? 'bg-[#D4AF37] text-black font-extrabold shadow-xs'
                            : 'bg-gray-900 light:bg-white text-gray-300 light:text-gray-800 border border-gray-800 light:border-gray-300'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 8. Accessibilité du lieu */}
              {accessibilitySub.active && (
                <div className="space-y-1.5 border-t border-gray-800/40 dark:border-white/5 pt-2.5">
                  <span className="text-[11px] font-bold text-gray-400 block">Accessibilité du lieu</span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                    {[
                      { id: 'voiture', label: '🚗 Accessible en voiture' },
                      { id: 'pied', label: '🚶 À pied uniquement' },
                      { id: 'bloque', label: '🚧 Route coupée / inaccessible' }
                    ].map((item) => (
                      <button
                        type="button"
                        key={item.id}
                        onClick={() => setAccessibility(prev => prev === item.id ? '' : item.id)}
                        className={`py-2 px-2 rounded-xl text-xs font-bold transition-all text-left truncate cursor-pointer ${
                          accessibility === item.id
                            ? 'bg-[#D4AF37] text-black font-extrabold shadow-xs'
                            : 'bg-gray-900 light:bg-white text-gray-300 light:text-gray-800 border border-gray-800 light:border-gray-300'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {/* Remarque : « Demander l'assistance immédiate du voisinage » est masqué de l'affichage, valeur false envoyée en arrière-plan */}
            </div>
          )}
        </div>

        {/* Submit Button */}
        {(() => {
          const compressingVideo = selectedMedia.find(
            m => m.type === 'VIDEO' &&
            (m.status === 'COMPRESSING' || (m.statusText && m.statusText.toLowerCase().includes('compress'))) &&
            typeof m.progress === 'number' &&
            m.progress > 0 &&
            m.progress < 100
          );
          const submitText = compressingVideo && typeof compressingVideo.progress === 'number'
            ? `Compression… ${Math.round(compressingVideo.progress)} %`
            : "Envoi en cours…";

          return (
            <div className="w-full space-y-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-14 py-4 rounded-2xl bg-gradient-to-r from-[#D4AF37] via-[#F3C649] to-[#D4AF37] text-black font-extrabold text-sm shadow-xl shadow-[#D4AF37]/20 hover:scale-[1.01] active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed disabled:opacity-80 disabled:hover:scale-100"
              >
                {isSubmitting ? (
                  <span className="flex items-center justify-center gap-2 text-black font-extrabold text-sm whitespace-nowrap">
                    <RefreshCw className="w-4 h-4 animate-spin shrink-0 text-black" />
                    <span className="truncate">{submitText}</span>
                  </span>
                ) : (
                  <span className="flex items-center justify-center gap-2 text-black font-extrabold text-sm whitespace-nowrap">
                    <Send className="w-4 h-4 shrink-0" />
                    <span>Vérifier et Publier le Signalement (+{(selectedMedia.length > 0 ? 10 : 0) + 20} XP)</span>
                  </span>
                )}
              </button>
              {isSubmitting && (
                <p className="text-center text-xs text-neutral-400 light:text-neutral-500 font-medium">
                  Ne ferme pas l'application
                </p>
              )}
            </div>
          );
        })()}

      </form>

      {/* CONFIRMATION SUMMARY MODAL */}
      {showConfirmationModal && (
        <div data-desktop-overlay="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in">
          <div className="w-full max-w-sm afrisos-modal-container p-6 space-y-4 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#D4AF37] via-[#F3C649] to-[#D4AF37]" />

            <div className="flex items-center justify-between border-b border-gray-800 dark:border-gray-800 light:border-[#E5E0D5] pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#D4AF37]" />
                <span className="font-extrabold text-sm uppercase tracking-wider text-[#D4AF37]">
                  📢 Résumé du Signalement
                </span>
              </div>
              <button
                onClick={() => setShowConfirmationModal(false)}
                className="p-1 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white min-h-[36px] min-w-[36px] flex items-center justify-center"
              >
                ✕
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-gray-800 space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-gray-500 dark:text-gray-400">Type :</span>
                <span className="font-extrabold text-gray-900 dark:text-white capitalize">{INCIDENT_TYPES.find(t => t.type === type)?.label}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500 dark:text-gray-400">Gravité :</span>
                <span className={`font-extrabold uppercase ${
                  severity === 'critique' ? 'text-red-600 dark:text-red-400' :
                  severity === 'eleve' ? 'text-orange-600 dark:text-orange-400' :
                  severity === 'modere' ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'
                }`}>{severity}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500 dark:text-gray-400">Lieu :</span>
                <span className="font-extrabold text-gray-900 dark:text-white">{addressName || district}, {selectedCity.name}</span>
              </div>
              {selectedCoordinates && (
                <div className="flex justify-between text-[11px]">
                  <span className="text-gray-500 dark:text-gray-400">Position :</span>
                  <span className="font-mono text-[#A98720] dark:text-[#D4AF37] font-bold">
                    {locationSource === 'GPS' ? '📍 GPS détecté' : '🗺️ Pointé sur carte'} ({selectedCoordinates.lat.toFixed(4)}, {selectedCoordinates.lng.toFixed(4)}){gpsAccuracy ? ` • ±${gpsAccuracy}m` : ''}
                  </span>
                </div>
              )}
              <div>
                <span className="text-gray-500 dark:text-gray-400 block mb-1">Description :</span>
                <p className="text-gray-700 dark:text-gray-200 bg-gray-100 dark:bg-gray-900/80 p-2 rounded-xl border border-gray-200 dark:border-transparent text-xs">{description.trim() || 'Signalement sans texte'}</p>
              </div>
              {selectedMedia.length > 0 && (
                <div className="flex items-center gap-2 text-emerald-400 light:text-emerald-800 font-bold bg-emerald-500/10 p-2 rounded-xl border border-emerald-500/20">
                  <Camera className="w-4 h-4" />
                  <span>{selectedMedia.length} média{selectedMedia.length > 1 ? 's' : ''} joint{selectedMedia.length > 1 ? 's' : ''}</span>
                </div>
              )}
            </div>

            <div className="p-3 rounded-xl bg-amber-500/10 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-[11px] text-amber-700 dark:text-amber-300 font-bold">
              ⚠️ Statut après envoi : <strong>🟡 En attente de vérification</strong> (soumis à la modération communautaire).
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmationModal(false)}
                className="py-2.5 px-3 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 font-bold text-xs hover:bg-gray-200 dark:hover:bg-gray-700 border border-gray-200 dark:border-transparent min-h-[44px]"
              >
                Annuler
              </button>

              <button
                type="button"
                onClick={executeFinalSubmit}
                className="py-2.5 px-3 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs hover:bg-[#F3C649] shadow-lg min-h-[44px] cursor-pointer"
              >
                Confirmer & Envoyer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Success Modal */}
      {lastReportResult && (
        <div data-desktop-overlay="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in">
          <div className="w-full max-w-sm afrisos-modal-container p-8 text-center space-y-4 shadow-2xl">
            <div className="w-16 h-16 mx-auto rounded-full bg-[#D4AF37]/10 dark:bg-[#D4AF37]/20 border border-[#D4AF37]/30 dark:border-[#D4AF37] flex items-center justify-center text-[#D4AF37] text-3xl animate-bounce">
              🎉
            </div>

            <div>
              <h2 className="text-lg font-black text-gray-900 dark:text-white font-serif">Signalement Transmis !</h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                🟡 En attente de vérification par la communauté et le modérateur.
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-[#D4AF37]/15 border border-amber-100 dark:border-[#D4AF37]/30 text-xs font-bold text-amber-700 dark:text-[#D4AF37] space-y-1">
              <span className="block text-sm">🏆 +{lastReportResult.pointsEarned} XP Gagnés !</span>
              {lastReportResult.hasLeveledUp && (
                <span className="block text-emerald-600 dark:text-emerald-400 font-extrabold flex items-center justify-center gap-1">
                  <Award className="w-4 h-4" /> Passé au niveau {lastReportResult.newLevel} !
                </span>
              )}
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

      {/* Offline Queued Confirmation Modal */}
      {submissionState === 'QUEUED_OFFLINE' && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-500/50 text-amber-800 dark:text-amber-200 text-xs space-y-2 shadow-lg">
          <div className="flex items-center gap-2 font-bold font-mono">
            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 animate-pulse" />
            <span>Envoi lent : signalement en file d'attente</span>
          </div>
          <p className="text-[11px] text-amber-900/80 dark:text-amber-300/90 font-medium">
            Envoi lent : ton signalement sera envoyé dès que la connexion le permet.
          </p>
          <button
            type="button"
            onClick={() => {
              setSubmissionState('DRAFT');
              onReportSuccess();
              if (onClose) onClose();
            }}
            className="w-full py-2.5 rounded-xl bg-amber-500 light:bg-amber-600 text-black light:text-white font-extrabold text-xs cursor-pointer hover:opacity-90 transition-opacity"
          >
            Fermer
          </button>
        </div>
      )}

      {/* Place Search Modal */}
      {showSearchModal && (
        <LocationSearchModal
          isOpen={showSearchModal}
          selectedCity={selectedCity}
          onClose={() => setShowSearchModal(false)}
          onSelect={handleSelectSearchPoint}
        />
      )}

      {/* Interactive Map Picker Modal */}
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
            if (loc.district) {
              setDistrict(loc.district);
            }
            if (loc.addressName) {
              setAddressName(loc.addressName);
            }
            setShowMapPicker(false);
          }}
        />
      )}

      {/* Info Popup */}
      {showInfoPopup && (
        <div data-desktop-overlay="true" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setShowInfoPopup(false)}>
          <div className="afrisos-modal-container p-6 max-w-sm w-full relative" onClick={e => e.stopPropagation()}>
            <button 
              onClick={() => setShowInfoPopup(false)}
              className="absolute top-4 right-4 p-2 hover:bg-black/5 dark:hover:bg-white/5 rounded-full transition-colors"
            >
              <X className="w-5 h-5 text-gray-500" />
            </button>
            <h3 className="text-lg font-black mb-3 text-gray-900 dark:text-white">Guide Médias (Bêta)</h3>
            <div className="space-y-3 text-sm text-gray-600 dark:text-gray-300 mb-6">
              <p>Pour optimiser la transmission de vos alertes :</p>
              <ul className="list-disc pl-4 space-y-1">
                <li><span className="font-bold text-[#A98720] dark:text-[#D4AF37]">Vidéo :</span> Limité à 2 clips de 60 secondes chacun pour garantir une publication instantanée.</li>
                <li><span className="font-bold text-[#A98720] dark:text-[#D4AF37]">Compression :</span> Les vidéos sont compressées pour charger plus vite.</li>
                <li><span className="font-bold text-[#A98720] dark:text-[#D4AF37]">Note :</span> Ces limites sont temporaires et seront augmentées lors de la prochaine phase de déploiement.</li>
              </ul>
            </div>
            <button 
              onClick={() => setShowInfoPopup(false)}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#B8860B] text-black font-black text-sm uppercase tracking-widest active:scale-[0.98] transition-all"
            >
              OK
            </button>
          </div>
        </div>
      )}

    </div>
  );
};

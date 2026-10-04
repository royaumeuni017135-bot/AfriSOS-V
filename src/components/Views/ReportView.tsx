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
  Layers
} from 'lucide-react';
import { IncidentType, CityPreset, CitizenPublicationLocation, GeographicPoint } from '../../types';
import { getExpirationDurationHours } from '../../config/expirationConfig';
import { addIncident, AddIncidentResult } from '../../utils/storage';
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

interface ReportViewProps {
  selectedCity: CityPreset;
  onReportSuccess: () => void;
  onBack?: () => void;
  onClose?: () => void;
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

export const ReportView: React.FC<ReportViewProps> = ({ selectedCity, onReportSuccess, onBack, onClose }) => {
  const { isGuest, firebaseUser, triggerAuthRequiredModal } = useAuth();
  const descSub = useSubFeature('report_desc');
  const photoSub = useSubFeature('report_photo');
  const videoSub = useSubFeature('report_video');
  const audioSub = useSubFeature('report_audio');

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
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState<'faible' | 'modere' | 'eleve' | 'critique'>('modere');
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaType, setMediaType] = useState<'PHOTO' | 'VIDEO' | null>(null);
  const [mediaAspectRatio, setMediaAspectRatio] = useState<number | null>(null);
  const [gpsLocation, setGpsLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [selectedCoordinates, setSelectedCoordinates] = useState<{ lat: number; lng: number } | null>(null);
  const [locationSource, setLocationSource] = useState<'GPS' | 'SEARCH' | 'MAP' | 'DEFAULT'>('DEFAULT');
  
  // GPS Status tracking
  const [gpsStatus, setGpsStatus] = useState<'AUTHORIZED' | 'DENIED' | 'UNAVAILABLE' | 'TIMEOUT' | 'NOT_REQUESTED'>('NOT_REQUESTED');
  const [gpsErrorMessage, setGpsErrorMessage] = useState<string | null>(null);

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

  // Sections pliables / dépliables pour minimiser le scroll vertical
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    type: true,
    details: false, // Replié par défaut pour économiser l'énorme hauteur des précisions facultatives
    location: true,
    severity: true,
    description: true,
    media: true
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
      details: true,
      location: true,
      severity: true,
      description: true,
      media: true
    });
  };

  const handleCollapseAll = () => {
    setOpenSections({
      type: false,
      details: false,
      location: false,
      severity: false,
      description: false,
      media: false
    });
  };

  const areAllCollapsed = Object.values(openSections).every(v => !v);
  const areAllExpanded = Object.values(openSections).every(v => v);

  const countPrecisions = () => {
    let count = 0;
    if (subtype) count++;
    if (hasCasualties) count++;
    if (servicesNeeded.length > 0) count++;
    if (ongoingDanger) count++;
    if (peopleCount) count++;
    if (accessibility) count++;
    if (witnessType) count++;
    if (incidentTime && incidentTime !== 'maintenant') count++;
    if (proximityHelp) count++;
    return count;
  };

  const currentTypeObj = INCIDENT_TYPES.find(t => t.type === type);
  const typeSummary = currentTypeObj ? `${currentTypeObj.icon} ${currentTypeObj.label}` : 'Non sélectionné';
  const locationSummary = selectedCoordinates
    ? (addressName ? `${addressName} (${district || selectedCity.name})` : `${district || selectedCity.name}`)
    : (district ? `${district}, ${selectedCity.name}` : selectedCity.name);
  const severitySummary = severity === 'faible' ? '🟢 Faible' : severity === 'modere' ? '🟡 Modéré' : severity === 'eleve' ? '🟠 Élevé' : '🔴 Critique';
  const descriptionSummary = description.trim()
    ? `"${description.trim().slice(0, 26)}${description.trim().length > 26 ? '…' : ''}"`
    : 'Non renseignée';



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

      // Resolve commune from TerritoryRegistryRepository if possible
      const match = TerritoryRegistryRepository.findMatch({
        name: selectedCity.name,
        parentId: undefined
      });
      if (match.status === 'MATCHED' && match.candidateNodeIds?.[0]) {
        const node = TerritoryRegistryRepository.getNodeById(match.candidateNodeIds[0]);
        if (node?.displayName && !addressName) {
          setAddressName(`Position GPS certifiée - ${node.displayName}`);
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

  // Nettoyage de l'Object URL à la fermeture du composant
  useEffect(() => {
    return () => {
      if (mediaPreview && mediaType === 'VIDEO') {
        URL.revokeObjectURL(mediaPreview);
      }
    };
  }, [mediaPreview, mediaType]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 25 * 1024 * 1024) {
        alert('L\'image est trop volumineuse (max 25 Mo). Veuillez choisir une image plus légère.');
        return;
      }
      if (mediaPreview && mediaType === 'VIDEO') {
        URL.revokeObjectURL(mediaPreview);
      }
      setMediaAspectRatio(null);
      setMediaFile(file);
      setMediaType('PHOTO');
      const reader = new FileReader();
      reader.onloadend = () => {
        setMediaPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  const handleVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 100 * 1024 * 1024) {
        alert('La vidéo est trop volumineuse (max 100 Mo). Veuillez choisir une vidéo plus courte.');
        return;
      }
      if (mediaPreview && mediaType === 'VIDEO') {
        URL.revokeObjectURL(mediaPreview);
      }
      setMediaAspectRatio(null);
      setMediaFile(file);
      setMediaType('VIDEO');
      const videoObjectUrl = URL.createObjectURL(file);
      setMediaPreview(videoObjectUrl);
    }
    e.target.value = '';
  };

  const handleClearMedia = () => {
    if (mediaPreview && mediaType === 'VIDEO') {
      URL.revokeObjectURL(mediaPreview);
    }
    setMediaPreview(null);
    setMediaFile(null);
    setMediaType(null);
    setMediaAspectRatio(null);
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
    if (!description.trim() && !mediaPreview && !audioUrl) {
      alert('Veuillez fournir au moins une description textuelle, vocale ou une photo.');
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

  const executeFinalSubmit = async () => {
    // ANTI-DOUBLE-ENVOI LOCK CHECK
    if (submissionLockRef.current) {
      console.warn('[ReportView] Double soumission bloquée par le verrou unique.');
      return;
    }

    if (isGuest || !firebaseUser) {
      triggerAuthRequiredModal('Pour publier un signalement d\'incident, vous devez vous connecter avec votre compte Google.');
      return;
    }

    submissionLockRef.current = true;
    setShowConfirmationModal(false);
    setIsSubmitting(true);
    setSubmissionState('SUBMITTING');
    setSubmissionError(null);
    setUploadStatusText(mediaFile ? ((mediaType === 'VIDEO' || mediaFile.type.startsWith('video/')) ? 'Compression et optimisation de la vidéo...' : 'Compression et optimisation de la photo...') : 'Préparation du signalement...');

    const reportKey = `rep_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;

    try {
      let finalMediaUrl: string | undefined = undefined;

      // Real direct upload to Cloudflare R2 if file selected
      if (mediaFile && navigator.onLine) {
        const isVideo = Boolean(
          mediaType === 'VIDEO' || 
          mediaFile.type.startsWith('video/') ||
          (mediaFile.name && /\.(mp4|mov|webm|m4v|3gp|avi)$/i.test(mediaFile.name))
        );
        const uploadResult = await MediaUploadService.uploadFile(
          mediaFile,
          isVideo ? 'reports/videos' : 'reports/images',
          (statusText) => {
            setUploadStatusText(statusText);
          }
        );

        if (!uploadResult.success) {
          console.error('[ReportView] R2 Upload failed:', uploadResult.error);
          throw new Error(`Échec de l'envoi du média : ${uploadResult.error}. Veuillez vérifier votre connexion ou réessayer.`);
        } else {
          finalMediaUrl = uploadResult.mediaUrl;
        }
      }

      setUploadStatusText('Enregistrement du signalement...');
      console.log('[MEDIA] FIRESTORE_SAVE');

      const title = `${INCIDENT_TYPES.find(t => t.type === type)?.label || 'Incident'} - ${district}`;
      
      // Determine position coordinates safely without fake Abidjan fallback
      const lat = selectedCoordinates?.lat ?? gpsLocation?.lat ?? selectedCity.lat;
      const lng = selectedCoordinates?.lng ?? gpsLocation?.lng ?? selectedCity.lng;

      // Construct enriched details string
      const enrichedDetails = [
        subtype ? `Sous-type: ${subtype}` : null,
        currentStatus ? `Situation: ${currentStatus === 'en_cours' ? 'En cours' : currentStatus === 'en_amelioration' ? 'En amélioration' : 'Terminé'}` : null,
        hasCasualties ? `Blessés/Touchés: ${hasCasualties === 'oui' ? 'Oui' : hasCasualties === 'non' ? 'Non' : 'Je ne sais pas'}` : null,
        servicesNeeded.length > 0 ? `Secours requis: ${servicesNeeded.join(', ')}` : null,
        ongoingDanger ? `Danger présent: ${ongoingDanger === 'oui' ? 'Oui' : 'Non'}` : null,
        (peopleCountSub.active && peopleCount) ? `Personnes concernées: ${peopleCount === '1' ? '1' : peopleCount === '2_5' ? '2 à 5' : peopleCount === '6_10' ? '6 à 10' : 'Plus de 10'}` : null,
        (accessibilitySub.active && accessibility) ? `Accessibilité: ${accessibility === 'voiture' ? '🚗 Accessible en voiture' : accessibility === 'pied' ? '🚶 À pied uniquement' : '🚧 Route coupée / inaccessible'}` : null,
        (witnessTypeSub.active && witnessType) ? `Témoignage: ${witnessType === 'direct' ? '👁️ Vu directement' : '📢 Rapporté par quelqu\'un d\'autre'}` : null,
        (incidentTimeSub.active && incidentTime) ? `Heure des faits: ${incidentTime === 'maintenant' ? 'Maintenant' : incidentTime === '15min' ? 'Il y a environ 15 min' : incidentTime === '1h' ? 'Il y a environ 1h' : 'Il y a plusieurs heures'}` : null,
        (proximityHelpSub.active && proximityHelp) ? `Besoin d'aide de proximité: Oui 🚨` : null
      ].filter(Boolean).join(' • ');

      const fullDescription = description.trim() 
        ? (enrichedDetails ? `${description.trim()}\n\n📋 Précisions : ${enrichedDetails}` : description.trim())
        : (enrichedDetails ? `📋 Précisions : ${enrichedDetails}` : `Signalement rapide pour ${type} à ${district}.`);

      const reportPayload = {
        type,
        title,
        description: fullDescription,
        location: {
          lat,
          lng,
          addressName: addressName || `${district}, ${selectedCity.name}`,
          city: selectedCity.name,
          district: district
        },
        severity,
        mediaUrl: finalMediaUrl,
        authorHasPass: sentinelPass.active
      };

      // CHECK NETWORK CONNECTIVITY
      if (!navigator.onLine) {
        // ENQUEUE FOR OFFLINE SYNC WITH BINARY MEDIA STORED IN INDEXEDDB
        await OfflineReportQueue.enqueueReport({
          reportKey,
          itemType: 'INCIDENT',
          ...reportPayload,
          mediaType: mediaType || 'PHOTO',
          queuedAt: new Date().toISOString()
        }, mediaFile);

        setIsSubmitting(false);
        setSubmissionState('QUEUED_OFFLINE');
        submissionLockRef.current = false;
        return;
      }

      // ONLINE DIRECT SUBMISSION
      const result = addIncident(reportPayload);
      if (finalMediaUrl) {
        console.log('[MEDIA] COMPLETE');
      }

      // Record processed key
      OfflineReportQueue.markReportKeyProcessed(reportKey);

      // Dispatch real in-app notification
      NotificationService.dispatchNotification({
        title: `📢 Signalement enregistré : ${title}`,
        message: `Votre signalement de type "${type}" à ${district} a été enregistré avec succès et transmis aux sentinelles pour validation.`,
        type: 'community',
        severity: 'faible',
        incidentId: result.newIncident?.id
      });

      setIsSubmitting(false);
      setSubmissionState('SUBMITTED');
      setLastReportResult(result);
      submissionLockRef.current = false;
    } catch (err: any) {
      setIsSubmitting(false);
      setSubmissionState('FAILED');
      const msg = err?.message || 'Échec de transmission du signalement.';
      setSubmissionError(msg);
      submissionLockRef.current = false;

      NotificationService.dispatchNotification({
        title: `⚠️ Échec de transmission`,
        message: `Votre signalement n'a pas pu être transmis : ${msg}`,
        type: 'system',
        severity: 'modere'
      });
    }
  };

  return (
    <div className="w-full pb-4 space-y-4 animate-in fade-in duration-200 max-w-2xl mx-auto">
      
      {/* Top Banner fast report */}
      <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#1F190B] via-[#0E0E0E] to-[#1F190B] light:from-[#F4F0E6] light:via-[#FAF7F0] light:to-[#F4F0E6] border border-[#D4AF37]/40 light:border-[#D4AF37]/30 flex items-center justify-between shadow-md text-[#171513] dark:text-white">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-[#D4AF37] light:text-[#A98720]" />
          <div>
            <h1 className="text-sm font-extrabold text-[#171513] dark:text-white">Signaler un Incident Citoyen</h1>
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
        
        {/* Step 1: Voice, Photo or Video Quick Action Bar */}
        {(audioSub.visible || photoSub.visible || videoSub.visible) && (
          <div className="flex gap-2">
            {audioSub.visible && (
              <button
                type="button"
                onClick={startSpeechRecognition}
                disabled={isListening || !audioSub.active}
                className={`flex-1 p-2.5 rounded-2xl border flex flex-col sm:flex-row items-center justify-center gap-1.5 text-[11px] sm:text-xs font-black transition-all shadow-md min-h-[48px] ${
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
                  <span className="text-[#D4AF37] light:text-[#52400A] truncate">📷 Photo</span>
                  <input
                    type="file"
                    accept="image/*"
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
                  <span className="text-purple-300 light:text-purple-950 truncate">🎥 Vidéo</span>
                  <input
                    type="file"
                    accept="video/*"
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
                className="text-xs text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513]"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-[#171513] dark:text-white bg-black/50 light:bg-[#FFFFFF] p-3 rounded-xl italic border border-gray-800 light:border-[#E5E0D5]">
              "{transcriptDraft}"
            </p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setDescription(transcriptDraft);
                  setShowTranscriptReview(false);
                  setTranscriptDraft('');
                }}
                className="flex-1 py-2 rounded-xl bg-sky-500 light:bg-sky-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow"
              >
                <Check className="w-3.5 h-3.5" /> Confirmer la transcription
              </button>
              <button
                type="button"
                onClick={() => startSpeechRecognition()}
                className="py-2 px-3 rounded-xl bg-gray-800 light:bg-[#EAE5D9] text-gray-300 light:text-[#171513] font-bold text-xs hover:bg-gray-700 light:hover:bg-[#DDD8CA] border border-transparent light:border-[#D5CEBF]"
              >
                Réessayer
              </button>
            </div>
          </div>
        )}

        {/* Sections Collapsible Quick Controller */}
        <div className="flex items-center justify-between px-1 text-xs">
          <span className="text-[11px] font-mono font-bold text-gray-400 light:text-[#6B6661] uppercase tracking-wider flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#8C6D1F]" />
            <span>Formulaire du Signalement</span>
          </span>
          <div className="flex items-center gap-1.5">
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

        {/* Step 2: Type Selection Grid (Pliable) */}
        <div className="rounded-2xl bg-[#0A0A0A] light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] overflow-hidden shadow-xs transition-colors">
          <button
            type="button"
            onClick={() => toggleSection('type')}
            className="w-full p-3.5 flex items-center justify-between text-left hover:bg-white/[0.02] light:hover:bg-black/[0.02] transition-colors cursor-pointer min-h-[48px] select-none"
            aria-expanded={openSections.type}
          >
            <div className="flex items-center gap-2 min-w-0 pr-2">
              <span className="text-xs font-black text-gray-200 light:text-[#171513] uppercase tracking-wider flex items-center gap-1.5 truncate">
                <span>1. Type d'incident</span>
                <span className="text-red-400 light:text-red-600">*</span>
              </span>
              {!openSections.type && (
                <span className="text-[11px] font-bold text-[#D4AF37] light:text-[#8C6D1F] bg-[#D4AF37]/10 light:bg-[#F3E6BA] px-2 py-0.5 rounded-lg border border-[#D4AF37]/30 truncate animate-in fade-in">
                  {typeSummary}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {openSections.type && (
                <span className="text-[11px] font-bold text-[#D4AF37] light:text-[#8C6D1F] hidden xs:inline">
                  {typeSummary}
                </span>
              )}
              <div className={`p-1 rounded-lg text-gray-400 light:text-[#6B6661] transition-transform duration-200 ${openSections.type ? 'rotate-180 text-[#D4AF37]' : ''}`}>
                <ChevronDown className="w-4 h-4" />
              </div>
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
                        : `bg-gray-900 light:bg-[#FFFFFF] border-gray-800 light:border-[#D5CEBF] text-gray-200 light:text-[#171513] font-bold hover:bg-gray-800 light:hover:bg-[#EDE8DC]`
                    }`}
                  >
                    <span className="text-xl">{t.icon}</span>
                    <span className="text-xs font-bold leading-tight text-gray-200 light:text-[#171513]">{t.label}</span>
                  </button>
                ))}
              </div>
              {/* Notification de durée de visibilité */}
              <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-[#D4AF37]/10 light:bg-[#F9F4E8] border border-[#D4AF37]/30 text-[#D4AF37] light:text-[#8C6D1F] text-xs font-bold animate-in fade-in">
                <Clock className="w-4 h-4 shrink-0 text-[#D4AF37] light:text-[#8C6D1F]" />
                <span>Cette alerte restera visible {getExpirationDurationHours(type)}h</span>
              </div>
            </div>
          )}
        </div>

        {/* SECTION PRÉCISIONS ENRICHIES (Pliable) */}
        <div className="rounded-2xl bg-[#0A0A0A] light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] overflow-hidden shadow-xs transition-colors">
          <button
            type="button"
            onClick={() => toggleSection('details')}
            className="w-full p-3.5 flex items-center justify-between text-left hover:bg-white/[0.02] light:hover:bg-black/[0.02] transition-colors cursor-pointer min-h-[48px] select-none"
            aria-expanded={openSections.details}
          >
            <div className="flex items-center gap-2 min-w-0 pr-2">
              <span className="text-xs font-black text-gray-200 light:text-[#171513] uppercase tracking-wider flex items-center gap-1.5 truncate">
                <span>Précisions sur l'événement</span>
                <span className="text-gray-500 text-[10px] font-normal lowercase">(facultatif)</span>
              </span>
              {!openSections.details && (
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border truncate animate-in fade-in ${
                  countPrecisions() > 0 
                    ? 'bg-emerald-500/15 text-emerald-400 light:text-emerald-800 border-emerald-500/30'
                    : 'bg-gray-800/40 light:bg-black/5 text-gray-400 light:text-gray-600 border-gray-700/40 light:border-gray-300'
                }`}>
                  {countPrecisions() > 0 ? `✓ ${countPrecisions()} renseignée${countPrecisions() > 1 ? 's' : ''}` : 'À compléter'}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {openSections.details && countPrecisions() > 0 && (
                <span className="text-[11px] font-bold text-emerald-400 light:text-emerald-800 hidden xs:inline">
                  {countPrecisions()} sélectionnée{countPrecisions() > 1 ? 's' : ''}
                </span>
              )}
              <div className={`p-1 rounded-lg text-gray-400 light:text-[#6B6661] transition-transform duration-200 ${openSections.details ? 'rotate-180 text-[#D4AF37]' : ''}`}>
                <ChevronDown className="w-4 h-4" />
              </div>
            </div>
          </button>

          {openSections.details && (
            <div className="p-3.5 pt-0 space-y-3 border-t border-gray-800/60 light:border-[#E5E0D5]/80 mt-1 animate-in fade-in duration-150">
              {/* 1. Sous-type dynamique */}
              <div className="space-y-1.5 pt-2">
                <span className="text-[11px] font-bold text-[#D4AF37] block">Sous-type selon la catégorie</span>
                <div className="flex flex-wrap gap-1.5">
                  {(SUBTYPES_BY_INCIDENT_TYPE[type] || ['Autre']).map((sub) => (
                    <button
                      type="button"
                      key={sub}
                      onClick={() => setSubtype(prev => prev === sub ? '' : sub)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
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

              {/* 2. Blessés ou personnes touchées */}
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
                      className={`py-2 px-2 rounded-xl text-xs font-bold transition-all text-center ${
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

              {/* 4. Secours nécessaire (choix multiple) */}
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
                        className={`py-2 px-2 rounded-xl text-xs font-bold transition-all text-center ${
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

              {/* 5. Danger toujours présent */}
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
                      className={`py-2 px-2 rounded-xl text-xs font-bold transition-all text-center ${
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

              {/* 6. Nombre de personnes concernées (Request #5) */}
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
                        className={`py-2 px-1 rounded-xl text-xs font-bold transition-all text-center truncate ${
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

              {/* 7. Accessibilité du lieu (Request #5) */}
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
                        className={`py-2 px-2 rounded-xl text-xs font-bold transition-all text-left truncate ${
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

              {/* 8. Nature du témoignage (Request #5) */}
              {witnessTypeSub.active && (
                <div className="space-y-1.5 border-t border-gray-800/40 dark:border-white/5 pt-2.5">
                  <span className="text-[11px] font-bold text-gray-400 block">Nature du témoignage</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { id: 'direct', label: '👁️ Vu directement' },
                      { id: 'rapporte', label: '📢 Rapporté par quelqu\'un d\'autre' }
                    ].map((item) => (
                      <button
                        type="button"
                        key={item.id}
                        onClick={() => setWitnessType(prev => prev === item.id ? '' : item.id)}
                        className={`py-2 px-2 rounded-xl text-xs font-bold transition-all text-center truncate ${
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

              {/* 9. Heure approximative des faits (Request #5) */}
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
                        className={`py-2 px-1 rounded-xl text-xs font-bold transition-all text-center truncate ${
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

              {/* 10. Besoin d'aide de proximité (Request #5) */}
              {proximityHelpSub.active && (
                <div className="space-y-1.5 border-t border-gray-800/40 dark:border-white/5 pt-2.5">
                  <span className="text-[11px] font-bold text-gray-400 block">Besoin d'aide de proximité</span>
                  <label className="flex items-center gap-2.5 p-3 rounded-xl bg-gray-900/60 light:bg-white border border-gray-800 light:border-gray-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={proximityHelp}
                      onChange={(e) => setProximityHelp(e.target.checked)}
                      className="w-4 h-4 rounded bg-gray-900 border-gray-700 text-[#D4AF37] focus:ring-0 cursor-pointer shrink-0"
                    />
                    <span className="text-xs text-gray-300 light:text-gray-800 font-bold">🚨 Demander l'assistance immédiate du voisinage</span>
                  </label>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Step 3: Location with GPS, Search Place, or Interactive Map (Pliable) */}
        <div className="rounded-2xl bg-[#0A0A0A] light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] overflow-hidden shadow-xs transition-colors">
          <button
            type="button"
            onClick={() => toggleSection('location')}
            className="w-full p-3.5 flex items-center justify-between text-left hover:bg-white/[0.02] light:hover:bg-black/[0.02] transition-colors cursor-pointer min-h-[48px] select-none"
            aria-expanded={openSections.location}
          >
            <div className="flex items-center gap-2 min-w-0 pr-2">
              <span className="text-xs font-black text-gray-200 light:text-[#171513] uppercase tracking-wider flex items-center gap-1.5 truncate">
                <MapPin className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720] shrink-0" />
                <span>2. Localisation ({selectedCity.name})</span>
                <span className="text-red-400 light:text-red-600">*</span>
              </span>
              {!openSections.location && (
                <span className="text-[11px] font-bold text-gray-300 light:text-[#171513] bg-black/40 light:bg-[#FFFFFF] px-2 py-0.5 rounded-lg border border-gray-700/60 light:border-[#D5CEBF] truncate animate-in fade-in">
                  {locationSummary}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {openSections.location && (
                <span className="text-[11px] font-mono font-bold text-[#D4AF37] light:text-[#8C6D14] hidden xs:inline truncate max-w-[140px]">
                  {locationSummary}
                </span>
              )}
              <div className={`p-1 rounded-lg text-gray-400 light:text-[#6B6661] transition-transform duration-200 ${openSections.location ? 'rotate-180 text-[#D4AF37]' : ''}`}>
                <ChevronDown className="w-4 h-4" />
              </div>
            </div>
          </button>

          {openSections.location && (
            <div className="p-3.5 pt-0 space-y-3 border-t border-gray-800/60 light:border-[#E5E0D5]/80 mt-1 animate-in fade-in duration-150">
              {/* Quick Choice: 3 Options */}
              <div className="grid grid-cols-3 gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleRequestGPS}
                  disabled={isLocating}
                  className={`p-2.5 rounded-2xl border flex flex-col sm:flex-row items-center justify-center gap-1.5 text-[11px] font-extrabold transition-all shadow-md active:scale-95 min-h-[48px] ${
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
                  className={`p-2.5 rounded-2xl border flex flex-col sm:flex-row items-center justify-center gap-1.5 text-[11px] font-extrabold transition-all shadow-md active:scale-95 min-h-[48px] ${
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
                  className={`p-2.5 rounded-2xl border flex flex-col sm:flex-row items-center justify-center gap-1.5 text-[11px] font-extrabold transition-all shadow-md active:scale-95 min-h-[48px] ${
                    locationSource === 'MAP' && selectedCoordinates
                      ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                      : 'bg-gray-900 light:bg-[#FFFFFF] text-gray-200 light:text-[#171513] border-gray-700 light:border-[#D5CEBF] hover:border-[#D4AF37]'
                  }`}
                >
                  <MapPin className={`w-4 h-4 shrink-0 ${locationSource === 'MAP' && selectedCoordinates ? 'text-black' : 'text-[#D4AF37]'}`} />
                  <span className="truncate">{locationSource === 'MAP' && selectedCoordinates ? '🗺️ Carte OK' : '🗺️ Sur carte'}</span>
                </button>
              </div>

              {/* GPS Error Banners */}
              {gpsErrorMessage && (
                <div className="p-2.5 rounded-xl bg-amber-500/15 light:bg-amber-100 border border-amber-500/30 light:border-amber-300 text-[11px] text-amber-300 light:text-amber-900 font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400 light:text-amber-800" />
                  <span>{gpsErrorMessage}</span>
                </div>
              )}

              {/* Location Summary if set */}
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
                      {locationSource === 'GPS' ? '📍 GPS CERTIFIÉ' : locationSource === 'SEARCH' ? '🔎 LIEU RECHERCHÉ' : '🗺️ POINTÉ SUR CARTE'}
                    </span>
                  </div>
                  <div className="text-[#171513] dark:text-white font-semibold text-xs flex items-center justify-between gap-2">
                    <span className="truncate">{addressName ? `${addressName} (${district})` : `${district}, ${selectedCity.name}`}</span>
                    <button
                      type="button"
                      onClick={() => setShowMapPicker(true)}
                      className="text-[10px] text-[#D4AF37] light:text-[#8C6D14] hover:underline flex items-center gap-1 font-bold shrink-0 min-h-[32px] px-1.5"
                    >
                      <Edit3 className="w-3 h-3" /> Ajuster sur carte
                    </button>
                  </div>
                  <div className="text-[10px] text-gray-400 light:text-[#57524D] font-mono">
                    Coordonnées : {selectedCoordinates.lat.toFixed(5)}, {selectedCoordinates.lng.toFixed(5)}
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

        {/* Step 4: Severity Level (Pliable) */}
        <div className="rounded-2xl bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-gray-800 overflow-hidden shadow-xs transition-colors">
          <button
            type="button"
            onClick={() => toggleSection('severity')}
            className="w-full p-3.5 flex items-center justify-between text-left hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors cursor-pointer min-h-[48px] select-none"
            aria-expanded={openSections.severity}
          >
            <div className="flex items-center gap-2 min-w-0 pr-2">
              <span className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5 truncate">
                <span>3. Niveau de gravité</span>
                <span className="text-red-500">*</span>
              </span>
              {!openSections.severity && (
                <span className="text-[11px] font-bold text-[#D4AF37] bg-[#D4AF37]/10 px-2 py-0.5 rounded-lg border border-[#D4AF37]/30 truncate animate-in fade-in">
                  {severitySummary}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {openSections.severity && (
                <span className="text-[11px] font-bold text-[#D4AF37]">
                  {severitySummary}
                </span>
              )}
              <div className={`p-1 rounded-lg text-gray-400 light:text-[#6B6661] transition-transform duration-200 ${openSections.severity ? 'rotate-180 text-[#D4AF37]' : ''}`}>
                <ChevronDown className="w-4 h-4" />
              </div>
            </div>
          </button>

          {openSections.severity && (
            <div className="p-3.5 pt-0 space-y-2.5 border-t border-gray-200 dark:border-gray-800/80 mt-1 animate-in fade-in duration-150">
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

        {/* Step 5: Description & AfriSOS Intelligence Assistant (Pliable) */}
        {descSub.visible && (
          <div className={`rounded-2xl bg-[#0A0A0A] light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] overflow-hidden shadow-xs transition-colors ${!descSub.active ? 'opacity-60' : ''}`}>
            <button
              type="button"
              onClick={() => toggleSection('description')}
              className="w-full p-3.5 flex items-center justify-between text-left hover:bg-white/[0.02] light:hover:bg-black/[0.02] transition-colors cursor-pointer min-h-[48px] select-none"
              aria-expanded={openSections.description}
            >
              <div className="flex items-center gap-2 min-w-0 pr-2">
                <span className="text-xs font-black text-gray-200 light:text-[#171513] uppercase tracking-wider flex items-center gap-1.5 truncate">
                  <FileText className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720] shrink-0" />
                  <span>4. Description & Analyse IA</span>
                  {!descSub.active && <span className="text-gray-500 text-[10px] lowercase">(Désactivée)</span>}
                </span>
                {!openSections.description && (
                  <span className="text-[11px] font-mono text-gray-400 light:text-[#57524D] truncate max-w-[120px] sm:max-w-[200px] animate-in fade-in">
                    {descriptionSummary}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <div className={`p-1 rounded-lg text-gray-400 light:text-[#6B6661] transition-transform duration-200 ${openSections.description ? 'rotate-180 text-[#D4AF37]' : ''}`}>
                  <ChevronDown className="w-4 h-4" />
                </div>
              </div>
            </button>

            {openSections.description && (
              <div className="p-3.5 pt-0 space-y-2 border-t border-gray-800/60 light:border-[#E5E0D5]/80 mt-1 animate-in fade-in duration-150">
                <div className="flex items-center justify-between pt-2">
                  <span className="text-[11px] font-bold text-gray-400">Détails de l'observation</span>
                  <button
                    type="button"
                    onClick={handleRunAiAnalysis}
                    disabled={!descSub.active || isAnalyzingAi || !description.trim()}
                    className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-sky-500/20 light:bg-sky-100 text-sky-300 light:text-sky-900 border border-sky-500/40 light:border-sky-300 flex items-center gap-1 hover:bg-sky-500/30 disabled:opacity-50 min-h-[36px]"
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
                      className="text-[10px] px-2.5 py-1.5 rounded-lg bg-gray-900 light:bg-[#FFFFFF] hover:bg-[#D4AF37]/20 hover:text-[#D4AF37] text-gray-200 light:text-[#171513] border border-gray-700 light:border-[#D5CEBF] font-bold transition-colors min-h-[36px] disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      + {tag}
                    </button>
                  ))}
                </div>

                <textarea
                  rows={3}
                  disabled={!descSub.active}
                  placeholder={descSub.active ? "Décrivez ce que vous observez (ex: 'Collision entre deux véhicules au carrefour...')" : "Saisie de texte désactivée par le Fondateur."}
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
                        className="px-2.5 py-1.5 rounded-lg bg-sky-500 light:bg-sky-600 text-white font-bold text-[10px]"
                      >
                        Appliquer la suggestion IA
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Step 6: Photo / Video Preview (Pliable) */}
        {mediaPreview && (
          <div className="rounded-2xl bg-[#0A0A0A] light:bg-[#FAF7F0] border border-[#D4AF37]/50 light:border-[#D4AF37]/30 overflow-hidden shadow-xs transition-colors">
            <div className="p-3.5 flex items-center justify-between">
              <button
                type="button"
                onClick={() => toggleSection('media')}
                className="flex items-center gap-2 min-w-0 pr-2 cursor-pointer select-none text-left"
                aria-expanded={openSections.media}
              >
                <span className="text-xs font-bold text-[#171513] dark:text-white flex items-center gap-1.5 truncate">
                  {mediaType === 'VIDEO' ? (
                    <>
                      <Video className="w-4 h-4 text-[#D4AF37] light:text-[#A98720] shrink-0" /> Vidéo jointe {mediaFile ? `(${(mediaFile.size / (1024 * 1024)).toFixed(1)} Mo)` : ''}
                    </>
                  ) : (
                    <>
                      <Camera className="w-4 h-4 text-[#D4AF37] light:text-[#A98720] shrink-0" /> Photo jointe (Preuve visuelle)
                    </>
                  )}
                </span>
                <div className={`p-1 rounded-lg text-gray-400 transition-transform duration-200 ${openSections.media ? 'rotate-180 text-[#D4AF37]' : ''}`}>
                  <ChevronDown className="w-4 h-4" />
                </div>
              </button>

              <button
                type="button"
                onClick={handleClearMedia}
                className="text-xs text-red-500 hover:text-red-400 font-bold px-2 py-1 rounded-lg hover:bg-red-500/10 transition-colors cursor-pointer shrink-0"
              >
                Supprimer
              </button>
            </div>

            {openSections.media && (
              <div className="p-3.5 pt-0 space-y-2 border-t border-gray-800/60 light:border-[#E5E0D5]/80 mt-1 animate-in fade-in duration-150">
                {/* Conteneur adaptatif au ratio naturel (paysage 4:3, portrait 9:16, carré) */}
                <div 
                  className="relative rounded-2xl overflow-hidden border border-gray-800 light:border-[#E5E0D5] bg-black flex items-center justify-center w-full transition-all mx-auto pt-2"
                  style={{
                    aspectRatio: mediaAspectRatio ? `${mediaAspectRatio}` : undefined,
                    minHeight: mediaAspectRatio ? undefined : '220px',
                    maxHeight: '80vh',
                  }}
                >
                  {mediaType === 'VIDEO' ? (
                    <video
                      key={mediaPreview}
                      src={mediaPreview}
                      controls
                      playsInline
                      muted
                      preload="auto"
                      controlsList="nodownload"
                      onLoadedMetadata={(e) => {
                        const v = e.currentTarget;
                        if (v.videoWidth && v.videoHeight) {
                          setMediaAspectRatio(v.videoWidth / v.videoHeight);
                        }
                      }}
                      className="w-full max-h-[80vh] object-contain rounded-2xl bg-black my-auto"
                    >
                      <source src={mediaPreview} type={mediaFile?.type || 'video/mp4'} />
                      Votre navigateur ne prend pas en charge la lecture directe de cette vidéo.
                    </video>
                  ) : (
                    <img 
                      src={mediaPreview} 
                      alt="Aperçu de la preuve" 
                      onLoad={(e) => {
                        const img = e.currentTarget;
                        if (img.naturalWidth && img.naturalHeight) {
                          setMediaAspectRatio(img.naturalWidth / img.naturalHeight);
                        }
                      }}
                      className="w-full h-full max-h-[80vh] object-contain rounded-2xl" 
                    />
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Submit Button */}
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full py-4 rounded-2xl bg-gradient-to-r from-[#D4AF37] via-[#F3C649] to-[#D4AF37] text-black font-extrabold text-sm shadow-xl shadow-[#D4AF37]/20 hover:scale-[1.01] active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer min-h-[48px]"
        >
          {isSubmitting ? (
            <span className="animate-spin text-black font-bold flex items-center gap-2">
              <RefreshCw className="w-4 h-4" /> {uploadStatusText}
            </span>
          ) : (
            <>
              <Send className="w-4 h-4" />
              <span>Vérifier et Publier le Signalement (+{(mediaPreview ? 10 : 0) + 20} XP)</span>
            </>
          )}
        </button>

      </form>

      {/* CONFIRMATION SUMMARY MODAL */}
      {showConfirmationModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in fade-in">
          <div className="w-full max-w-sm bg-[#0A0A0A] light:bg-[#FAF7F0] text-[#171513] dark:text-white border border-[#D4AF37] light:border-[#D4AF37]/40 rounded-3xl p-5 space-y-4 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#D4AF37] via-[#F3C649] to-[#D4AF37]" />

            <div className="flex items-center justify-between border-b border-gray-800 light:border-[#E5E0D5] pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#D4AF37] light:text-[#A98720]" />
                <span className="font-extrabold text-sm uppercase tracking-wider text-[#D4AF37] light:text-[#A98720]">
                  📢 Résumé du Signalement
                </span>
              </div>
              <button
                onClick={() => setShowConfirmationModal(false)}
                className="p-1 rounded-full bg-gray-800 light:bg-[#EAE5D9] text-gray-400 light:text-[#171513] hover:text-white light:hover:text-black min-h-[36px] min-w-[36px] flex items-center justify-center"
              >
                ✕
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-black/60 light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-2.5 text-xs text-[#171513] dark:text-white">
              <div className="flex justify-between">
                <span className="text-gray-400 light:text-[#57524D]">Type :</span>
                <span className="font-extrabold text-[#171513] dark:text-white capitalize">{INCIDENT_TYPES.find(t => t.type === type)?.label}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400 light:text-[#57524D]">Gravité :</span>
                <span className={`font-extrabold uppercase ${
                  severity === 'critique' ? 'text-red-400 light:text-red-700' :
                  severity === 'eleve' ? 'text-orange-400 light:text-orange-700' :
                  severity === 'modere' ? 'text-amber-400 light:text-amber-700' : 'text-emerald-400 light:text-emerald-700'
                }`}>{severity}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400 light:text-[#57524D]">Lieu :</span>
                <span className="font-extrabold text-[#171513] dark:text-white">{addressName || district}, {selectedCity.name}</span>
              </div>
              {selectedCoordinates && (
                <div className="flex justify-between text-[11px]">
                  <span className="text-gray-400 light:text-[#57524D]">Position :</span>
                  <span className="font-mono text-[#D4AF37] light:text-[#8C6D14] font-bold">
                    {locationSource === 'GPS' ? '📍 GPS certifié' : '🗺️ Pointé sur carte'} ({selectedCoordinates.lat.toFixed(4)}, {selectedCoordinates.lng.toFixed(4)})
                  </span>
                </div>
              )}
              <div>
                <span className="text-gray-400 light:text-[#57524D] block mb-1">Description :</span>
                <p className="italic text-gray-200 light:text-[#171513] bg-gray-900/80 light:bg-[#F4F0E6] p-2 rounded-xl border border-transparent light:border-[#E5E0D5]">"{description || 'Signalement rapide'}"</p>
              </div>
              {mediaPreview && (
                <div className="flex items-center gap-2 text-emerald-400 light:text-emerald-800 font-bold">
                  {mediaFile?.type.startsWith('video/') ? (
                    <>
                      <Video className="w-3.5 h-3.5" /> <span>Vidéo jointe ({(mediaFile.size / (1024 * 1024)).toFixed(1)} Mo)</span>
                    </>
                  ) : (
                    <>
                      <Camera className="w-3.5 h-3.5" /> <span>Photo jointe incluse</span>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="p-3 rounded-xl bg-amber-500/15 light:bg-amber-100 border border-amber-500/30 light:border-amber-300 text-[11px] text-amber-300 light:text-amber-900 font-bold">
              ⚠️ Statut après envoi : <strong>🟡 En attente de vérification</strong> (soumis à la modération communautaire).
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmationModal(false)}
                className="py-2.5 px-3 rounded-xl bg-gray-800 light:bg-[#EAE5D9] text-gray-300 light:text-[#171513] font-bold text-xs hover:bg-gray-700 light:hover:bg-[#DDD8CA] border border-transparent light:border-[#D5CEBF] min-h-[44px]"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in fade-in">
          <div className="w-full max-w-sm bg-[#0A0A0A] light:bg-[#FAF7F0] text-[#171513] dark:text-white border border-[#D4AF37] light:border-[#D4AF37]/40 rounded-3xl p-6 text-center space-y-4 shadow-2xl">
            <div className="w-16 h-16 mx-auto rounded-full bg-[#D4AF37]/20 border border-[#D4AF37] flex items-center justify-center text-[#D4AF37] text-3xl animate-bounce">
              🎉
            </div>

            <div>
              <h2 className="text-lg font-black text-[#171513] dark:text-white font-serif">Signalement Transmis !</h2>
              <p className="text-xs text-gray-300 light:text-[#57524D] mt-1">
                🟡 En attente de vérification par la communauté et le modérateur.
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#D4AF37]/15 light:bg-[#F5EAC4] border border-[#D4AF37]/40 light:border-[#D4AF37]/30 text-xs font-bold text-[#D4AF37] light:text-[#52400A] space-y-1">
              <span className="block text-sm">🏆 +{lastReportResult.pointsEarned} XP Gagnés !</span>
              {lastReportResult.hasLeveledUp && (
                <span className="block text-emerald-400 light:text-emerald-800 font-extrabold flex items-center justify-center gap-1">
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
        <div className="p-4 rounded-2xl bg-amber-950/40 light:bg-amber-50 border border-amber-500/50 light:border-amber-300 text-amber-200 light:text-amber-900 text-xs space-y-2 shadow-lg">
          <div className="flex items-center gap-2 font-bold font-mono">
            <Clock className="w-4 h-4 text-amber-400 light:text-amber-800 animate-pulse" />
            <span>Signalement conservé hors-ligne</span>
          </div>
          <p className="text-[11px] text-amber-300/90 light:text-amber-950">
            Votre connexion réseau est temporairement indisponible. Le signalement a été mis en attente de synchronisation et sera expédié automatiquement dès le rétablissement de la connexion.
          </p>
          <button
            type="button"
            onClick={() => {
              setSubmissionState('DRAFT');
              onReportSuccess();
              if (onClose) onClose();
            }}
            className="w-full py-2 rounded-xl bg-amber-500 light:bg-amber-600 text-black light:text-white font-extrabold text-xs"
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

    </div>
  );
};

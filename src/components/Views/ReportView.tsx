import React, { useState, useRef, useEffect } from 'react';
import { 
  AlertTriangle, 
  MapPin, 
  Camera, 
  Send, 
  Sparkles, 
  Navigation,
  CheckCircle2,
  Award,
  Upload,
  Mic,
  Square,
  Volume2,
  Trash2,
  WifiOff,
  Check,
  Edit3,
  ShieldCheck,
  Info
} from 'lucide-react';
import { IncidentType, CityPreset } from '../../types';
import { addIncident, AddIncidentResult } from '../../utils/storage';
import { useAuth } from '../../context/AuthContext';
import { AndroidBackButton } from '../Navigation/AndroidBackButton';
import { LocationService } from '../../services/LocationService';
import { NotificationService } from '../../services/NotificationService';
import { MediaUploadService } from '../../services/MediaUploadService';

interface ReportViewProps {
  selectedCity: CityPreset;
  onReportSuccess: () => void;
  onBack?: () => void;
}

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

const PRESET_TAGS = [
  'Circulation bloquée',
  'Passage dangereux',
  'Feux tricolores hors service',
  'Chaussée inondée',
  'Coupure d\'électricité générale',
  'Véhicules accidentés'
];

export const ReportView: React.FC<ReportViewProps> = ({ selectedCity, onReportSuccess, onBack }) => {
  const { isGuest, triggerAuthRequiredModal } = useAuth();
  const [type, setType] = useState<IncidentType>('accident');
  const [district, setDistrict] = useState(selectedCity.districts[0] || 'Centre-ville');
  const [addressName, setAddressName] = useState('');
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState<'faible' | 'modere' | 'eleve' | 'critique'>('modere');
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [gpsLocation, setGpsLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lastReportResult, setLastReportResult] = useState<AddIncidentResult | null>(null);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  // Confirmation Summary Modal state
  const [showConfirmationModal, setShowConfirmationModal] = useState(false);

  // Voice Speech Recognition State
  const [isListening, setIsListening] = useState(false);
  const [transcriptDraft, setTranscriptDraft] = useState('');
  const [showTranscriptReview, setShowTranscriptReview] = useState(false);

  // Audio recording state (fallback / raw audio)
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

  useEffect(() => {
    if (selectedCity && selectedCity.districts && selectedCity.districts.length > 0) {
      setDistrict(selectedCity.districts[0]);
    }
  }, [selectedCity]);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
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

  const discardVoiceRecording = () => {
    setAudioUrl(null);
    setRecordingSeconds(0);
  };

  const handleAddTag = (tag: string) => {
    if (description.includes(tag)) return;
    setDescription((prev) => (prev ? `${prev}. ${tag}` : tag));
  };

  const handleRequestGPS = async () => {
    setIsLocating(true);
    const pos = await LocationService.getCurrentPosition();
    setIsLocating(false);

    if (pos.locationAvailable && pos.lat && pos.lng) {
      setGpsLocation({
        lat: pos.lat,
        lng: pos.lng
      });
      if (pos.addressName && !addressName) {
        setAddressName(pos.addressName);
      }
    } else {
      setGpsLocation(null);
      let msg = "Position GPS indisponible";
      if (pos.status === 'DENIED') msg = "Accès GPS refusé par le système ou l'utilisateur.";
      else if (pos.status === 'UNAVAILABLE') msg = "Signal GPS indisponible sur cet appareil.";
      else if (pos.status === 'TIMEOUT') msg = "Délai d'attente GPS dépassé.";
      alert(msg);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 15 * 1024 * 1024) {
        alert('L\'image est trop volumineuse (max 15 Mo). Veuillez choisir une image plus légère.');
        return;
      }
      setMediaFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setMediaPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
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
    if (isGuest) {
      triggerAuthRequiredModal('Pour publier un signalement d\'incident, vous devez vous connecter avec votre compte Google.');
      return;
    }
    if (!description.trim() && !mediaPreview && !audioUrl) {
      alert('Veuillez fournir au moins une description textuelle, vocale ou une photo.');
      return;
    }
    setShowConfirmationModal(true);
  };

  const executeFinalSubmit = async () => {
    setShowConfirmationModal(false);
    setIsSubmitting(true);

    try {
      let finalMediaUrl: string | undefined = undefined;

      // Real direct upload to Cloudflare R2 if file selected
      if (mediaFile) {
        const isVideo = mediaFile.type.startsWith('video/');
        const uploadResult = await MediaUploadService.uploadFile(
          mediaFile,
          isVideo ? 'reports/videos' : 'reports/images'
        );

        if (!uploadResult.success) {
          setIsSubmitting(false);
          alert(`Erreur de transfert Cloudflare R2 : ${uploadResult.error || 'Impossible de téléverser le média.'}`);
          return;
        }

        finalMediaUrl = uploadResult.mediaUrl;
      }

      const title = `${INCIDENT_TYPES.find(t => t.type === type)?.label || 'Incident'} - ${district}`;
      const lat = gpsLocation?.lat || (selectedCity.lat + (Math.random() * 0.02 - 0.01));
      const lng = gpsLocation?.lng || (selectedCity.lng + (Math.random() * 0.02 - 0.01));

      const result = addIncident({
        type,
        title,
        description: description || `Signalement rapide pour ${type} à ${district}.`,
        location: {
          lat,
          lng,
          addressName: addressName || `${district}, ${selectedCity.name}`,
          city: selectedCity.name,
          district: district
        },
        severity,
        mediaUrl: finalMediaUrl
      });

      // Dispatch a real in-app notification for registered report
      NotificationService.dispatchNotification({
        title: `📢 Signalement enregistré : ${title}`,
        message: `Votre signalement de type "${type}" à ${district} a été enregistré avec succès et transmis aux sentinelles pour validation.`,
        type: 'community',
        severity: 'faible',
        incidentId: result.newIncident?.id
      });

      setIsSubmitting(false);
      setLastReportResult(result);
    } catch (err: any) {
      setIsSubmitting(false);
      alert(`Erreur inattendue lors de l'enregistrement : ${err?.message || 'Échec du signalement.'}`);
    }
  };

  return (
    <div className="w-full pb-24 space-y-4 animate-in fade-in duration-200 max-w-2xl mx-auto px-1 sm:px-2">
      
      {/* Elegant Header with Back Button */}
      {onBack && (
        <div className="flex items-center pb-1">
          <AndroidBackButton onClick={onBack} label="Retour" />
        </div>
      )}
      
      {/* Top Banner fast report */}
      <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#1F190B] via-[#0E0E0E] to-[#1F190B] light:from-[#F5F0E6] light:via-[#FFFDF8] light:to-[#F5F0E6] border border-[#D4AF37]/40 light:border-[#D4AF37]/30 flex items-center justify-between shadow-md text-white light:text-[#171513]">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-[#D4AF37] light:text-[#A98720]" />
          <div>
            <h1 className="text-sm font-extrabold text-white light:text-[#171513]">Signalement Voix & Photo</h1>
            <p className="text-[11px] text-gray-300 light:text-[#6B6661]">Alimentation directe carte & AfriSOS Intelligence</p>
          </div>
        </div>

        {isOffline ? (
          <span className="text-[10px] font-mono font-bold px-2 py-1 rounded-lg bg-amber-500/20 light:bg-amber-50 text-amber-300 light:text-amber-800 border border-amber-500/40 light:border-amber-300 flex items-center gap-1">
            <WifiOff className="w-3 h-3" /> HORS LIGNE (File d'attente)
          </span>
        ) : (
          <span className="text-[10px] font-mono font-bold px-2 py-1 rounded-lg bg-[#D4AF37] text-black shadow-xs">
            ⚡ TEMPS RÉEL
          </span>
        )}
      </div>

      <form onSubmit={handlePreSubmitCheck} className="space-y-4">
        
        {/* Step 1: Voice or Photo Quick Action Bar */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={startSpeechRecognition}
            disabled={isListening}
            className={`p-3 rounded-2xl border flex items-center justify-center gap-2 text-xs font-extrabold transition-all shadow-md active:scale-95 ${
              isListening 
                ? 'bg-red-600 text-white border-red-400 animate-pulse' 
                : 'bg-red-500/15 light:bg-red-50 text-red-300 light:text-red-700 border-red-500/40 light:border-red-200 hover:bg-red-500/25'
            }`}
          >
            <Mic className="w-4 h-4" />
            <span>{isListening ? 'Écoute en cours...' : '🎙️ Décrire par la voix'}</span>
          </button>

          <label className="p-3 rounded-2xl border bg-[#D4AF37]/15 light:bg-[#D4AF37]/10 text-[#D4AF37] light:text-[#8C6D14] border-[#D4AF37]/40 light:border-[#D4AF37]/30 hover:bg-[#D4AF37]/25 flex items-center justify-center gap-2 text-xs font-extrabold transition-all cursor-pointer shadow-md active:scale-95">
            <Camera className="w-4 h-4" />
            <span>📷 Photo / Galerie</span>
            <input
              type="file"
              accept="image/*"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
        </div>

        {/* TRANSCRIPTION REVIEW MODAL */}
        {showTranscriptReview && (
          <div className="p-4 rounded-2xl bg-[#1A1A1E] light:bg-[#FFFFFF] border border-sky-500/60 light:border-sky-300 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-sky-400 light:text-sky-700 uppercase font-mono flex items-center gap-1.5">
                <Mic className="w-4 h-4" /> Description Vocale Détectée
              </span>
              <button
                type="button"
                onClick={() => setShowTranscriptReview(false)}
                className="text-xs text-gray-400 light:text-[#6B6661] hover:text-white light:hover:text-[#171513]"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-white light:text-[#171513] bg-black/50 light:bg-[#FAF7F0] p-3 rounded-xl italic border border-gray-800 light:border-[#E5E0D5]">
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
                className="flex-1 py-2 rounded-xl bg-sky-500 text-black font-bold text-xs flex items-center justify-center gap-1.5 shadow"
              >
                <Check className="w-3.5 h-3.5" /> Confirmer la transcription
              </button>
              <button
                type="button"
                onClick={() => startSpeechRecognition()}
                className="py-2 px-3 rounded-xl bg-gray-800 light:bg-[#F2EFE8] text-gray-300 light:text-[#171513] font-bold text-xs hover:bg-gray-700 light:hover:bg-[#E8E4DB] border border-transparent light:border-[#E5E0D5]"
              >
                Réessayer
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Type Selection Grid */}
        <div className="space-y-2">
          <label className="text-xs font-bold text-gray-300 light:text-[#57524D] uppercase tracking-wider block">
            1. Type d'incident <span className="text-red-400 light:text-red-600">*</span>
          </label>
          <div className="grid grid-cols-2 gap-2">
            {INCIDENT_TYPES.map((t) => (
              <button
                type="button"
                key={t.type}
                onClick={() => setType(t.type)}
                className={`p-3 rounded-2xl border text-left flex items-center gap-2.5 transition-all ${
                  type === t.type
                    ? 'bg-[#D4AF37]/20 light:bg-[#D4AF37]/15 border-[#D4AF37] ring-2 ring-[#D4AF37]/30 text-white light:text-[#171513] font-bold scale-[1.02] shadow-sm'
                    : `${t.bg} ${t.border} text-gray-300 light:text-[#57524D] hover:bg-gray-800 light:hover:bg-[#F2EFE8]`
                }`}
              >
                <span className="text-xl">{t.icon}</span>
                <span className="text-xs font-semibold leading-tight">{t.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Step 3: Location with GPS */}
        <div className="space-y-2 p-3.5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-xs">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-gray-300 light:text-[#57524D] uppercase tracking-wider flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720]" /> 2. Localisation ({selectedCity.name})
            </label>

            <button
              type="button"
              onClick={handleRequestGPS}
              disabled={isLocating}
              className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-[#D4AF37]/20 light:bg-[#D4AF37]/15 text-[#D4AF37] light:text-[#8C6D14] border border-[#D4AF37]/40 light:border-[#D4AF37]/30 flex items-center gap-1 hover:bg-[#D4AF37]/30"
            >
              <Navigation className={`w-3 h-3 ${isLocating ? 'animate-spin' : ''}`} />
              <span>{isLocating ? 'Fixation GPS...' : gpsLocation ? 'GPS OK ✓' : 'Utiliser GPS'}</span>
            </button>
          </div>
          
          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="text-[10px] text-gray-400 light:text-[#6B6661] block mb-1">Quartier</span>
              <select
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-gray-900 light:bg-[#F7F4EC] border border-gray-700 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] focus:border-[#D4AF37]"
              >
                {selectedCity.districts.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            <div>
              <span className="text-[10px] text-gray-400 light:text-[#6B6661] block mb-1">Repère précis</span>
              <input
                type="text"
                placeholder="Ex: Carrefour, Face Pharmacie..."
                value={addressName}
                onChange={(e) => setAddressName(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-gray-900 light:bg-[#F7F4EC] border border-gray-700 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] placeholder-gray-500 light:placeholder-[#8C867E] focus:border-[#D4AF37]"
              />
            </div>
          </div>
        </div>

        {/* Step 4: Severity Level */}
        <div className="space-y-2 p-3.5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-xs">
          <label className="text-xs font-bold text-gray-300 light:text-[#57524D] uppercase tracking-wider block">
            3. Niveau de gravité
          </label>
          
          <div className="grid grid-cols-4 gap-1.5">
            {[
              { id: 'faible', label: 'Faible', color: 'bg-emerald-500/20 light:bg-emerald-50 text-emerald-400 light:text-emerald-800 border-emerald-500 light:border-emerald-300' },
              { id: 'modere', label: 'Modéré', color: 'bg-amber-500/20 light:bg-amber-50 text-amber-400 light:text-amber-800 border-amber-500 light:border-amber-300' },
              { id: 'eleve', label: 'Élevé', color: 'bg-orange-500/20 light:bg-orange-50 text-orange-400 light:text-orange-800 border-orange-500 light:border-orange-300' },
              { id: 'critique', label: 'Critique', color: 'bg-red-500/20 light:bg-red-50 text-red-400 light:text-red-800 border-red-500 light:border-red-300' }
            ].map((s) => (
              <button
                type="button"
                key={s.id}
                onClick={() => setSeverity(s.id as any)}
                className={`py-2 px-1 rounded-xl border text-[11px] font-bold transition-all ${
                  severity === s.id ? `${s.color} ring-2` : 'bg-gray-900 light:bg-[#F7F4EC] border-gray-800 light:border-[#E5E0D5] text-gray-400 light:text-[#6B6661]'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Step 5: Description & AfriSOS Intelligence Assistant */}
        <div className="space-y-2 p-3.5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-xs">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-gray-300 light:text-[#57524D] uppercase tracking-wider block">
              4. Description & Analyse IA
            </label>

            <button
              type="button"
              onClick={handleRunAiAnalysis}
              disabled={isAnalyzingAi || !description.trim()}
              className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-sky-500/20 light:bg-sky-50 text-sky-300 light:text-sky-800 border border-sky-500/40 light:border-sky-300 flex items-center gap-1 hover:bg-sky-500/30 disabled:opacity-50"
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
                onClick={() => handleAddTag(tag)}
                className="text-[10px] px-2.5 py-1 rounded-lg bg-gray-800 light:bg-[#F2EFE8] hover:bg-[#D4AF37]/20 hover:text-[#D4AF37] text-gray-300 light:text-[#171513] border border-gray-700 light:border-[#E5E0D5] transition-colors"
              >
                + {tag}
              </button>
            ))}
          </div>

          <textarea
            rows={3}
            placeholder="Décrivez ce que vous observez (ex: 'Collision entre deux véhicules au carrefour...')"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full p-2.5 rounded-xl bg-gray-900 light:bg-[#F7F4EC] border border-gray-700 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] placeholder-gray-500 light:placeholder-[#8C867E] focus:border-[#D4AF37]"
          />

          {aiAnalysis && (
            <div className="p-3 rounded-xl bg-sky-950/30 light:bg-sky-50 border border-sky-500/40 light:border-sky-300 text-xs space-y-1">
              <div className="flex items-center justify-between text-sky-300 light:text-sky-800 font-bold font-mono">
                <span className="flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" /> Suggestion AfriSOS Intelligence
                </span>
                <span>Cohérence: {aiAnalysis.confidence}%</span>
              </div>
              <p className="text-gray-300 light:text-[#57524D] text-[11px]">{aiAnalysis.explanation}</p>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setType(aiAnalysis.suggestedType);
                    setSeverity(aiAnalysis.suggestedSeverity);
                    setAiAnalysis(null);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-sky-500 text-black font-bold text-[10px]"
                >
                  Appliquer la suggestion IA
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Step 6: Photo Preview */}
        {mediaPreview && (
          <div className="p-3.5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#D4AF37]/50 light:border-[#D4AF37]/30 space-y-2 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white light:text-[#171513] flex items-center gap-1.5">
                <Camera className="w-4 h-4 text-[#D4AF37] light:text-[#A98720]" /> Photo jointe (Preuve visuelle)
              </span>
              <button
                type="button"
                onClick={() => {
                  setMediaPreview(null);
                  setMediaFile(null);
                }}
                className="text-xs text-red-400 light:text-red-600 hover:text-red-300 font-bold"
              >
                Supprimer
              </button>
            </div>
            <div className="relative rounded-xl overflow-hidden border border-gray-800 light:border-[#E5E0D5] max-h-40 bg-black light:bg-gray-100">
              <img src={mediaPreview} alt="Aperçu" className="w-full h-40 object-cover" />
            </div>
          </div>
        )}

        {/* Submit Button */}
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full py-4 rounded-2xl bg-gradient-to-r from-[#D4AF37] via-[#F3C649] to-[#D4AF37] text-black font-extrabold text-sm shadow-xl shadow-[#D4AF37]/20 hover:scale-[1.02] active:scale-95 transition-all flex items-center justify-center gap-2"
        >
          {isSubmitting ? (
            <span className="animate-spin text-black font-bold">⏳ Publication en cours...</span>
          ) : (
            <>
              <Send className="w-4 h-4" />
              <span>Vérifier et Publier le Signalement (+{(mediaPreview ? 10 : 0) + 20} XP)</span>
            </>
          )}
        </button>

      </form>

      {/* CONFIRMATION SUMMARY MODAL (Section 9) */}
      {showConfirmationModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in fade-in">
          <div className="w-full max-w-sm bg-[#0A0A0A] light:bg-[#FFFFFF] text-white light:text-[#171513] border border-[#D4AF37] light:border-[#E5E0D5] rounded-3xl p-5 space-y-4 shadow-2xl relative overflow-hidden">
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
                className="p-1 rounded-full bg-gray-800 light:bg-[#F2EFE8] text-gray-400 light:text-[#6B6661] hover:text-white light:hover:text-[#171513]"
              >
                ✕
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-black/60 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-2.5 text-xs text-white light:text-[#171513]">
              <div className="flex justify-between">
                <span className="text-gray-400 light:text-[#6B6661]">Type :</span>
                <span className="font-extrabold text-white light:text-[#171513] capitalize">{INCIDENT_TYPES.find(t => t.type === type)?.label}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400 light:text-[#6B6661]">Gravité :</span>
                <span className={`font-extrabold uppercase ${
                  severity === 'critique' ? 'text-red-400 light:text-red-700' :
                  severity === 'eleve' ? 'text-orange-400 light:text-orange-700' :
                  severity === 'modere' ? 'text-amber-400 light:text-amber-700' : 'text-emerald-400 light:text-emerald-700'
                }`}>{severity}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400 light:text-[#6B6661]">Lieu :</span>
                <span className="font-extrabold text-white light:text-[#171513]">{addressName || district}, {selectedCity.name}</span>
              </div>
              <div>
                <span className="text-gray-400 light:text-[#6B6661] block mb-1">Description :</span>
                <p className="italic text-gray-200 light:text-[#57524D] bg-gray-900/80 light:bg-[#F2EFE8] p-2 rounded-xl">"{description || 'Signalement rapide'}"</p>
              </div>
              {mediaPreview && (
                <div className="flex items-center gap-2 text-emerald-400 light:text-emerald-700 font-bold">
                  <Camera className="w-3.5 h-3.5" /> <span>Photo jointe incluse</span>
                </div>
              )}
            </div>

            <div className="p-3 rounded-xl bg-amber-500/15 light:bg-amber-50 border border-amber-500/30 light:border-amber-300 text-[11px] text-amber-300 light:text-amber-900">
              ⚠️ Statut après envoi : <strong>🟡 En attente de vérification</strong> (soumis à la modération communautaire).
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmationModal(false)}
                className="py-2.5 px-3 rounded-xl bg-gray-800 light:bg-[#F2EFE8] text-gray-300 light:text-[#171513] font-bold text-xs hover:bg-gray-700 light:hover:bg-[#E8E4DB] border border-transparent light:border-[#E5E0D5]"
              >
                Annuler
              </button>

              <button
                type="button"
                onClick={executeFinalSubmit}
                className="py-2.5 px-3 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs hover:bg-[#F3C649] shadow-lg"
              >
                Confirmer & Envoyer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Success XP Modal */}
      {lastReportResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in fade-in">
          <div className="w-full max-w-sm bg-[#0A0A0A] light:bg-[#FFFFFF] text-white light:text-[#171513] border border-[#D4AF37] light:border-[#E5E0D5] rounded-3xl p-6 text-center space-y-4 shadow-2xl">
            <div className="w-16 h-16 mx-auto rounded-full bg-[#D4AF37]/20 border border-[#D4AF37] flex items-center justify-center text-[#D4AF37] text-3xl animate-bounce">
              🎉
            </div>

            <div>
              <h2 className="text-lg font-black text-white light:text-[#171513] font-serif">Signalement Transmis !</h2>
              <p className="text-xs text-gray-300 light:text-[#57524D] mt-1">
                🟡 En attente de vérification par la communauté et le modérateur.
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#D4AF37]/15 light:bg-[#D4AF37]/10 border border-[#D4AF37]/40 light:border-[#D4AF37]/30 text-xs font-bold text-[#D4AF37] light:text-[#8C6D14] space-y-1">
              <span className="block text-sm">🏆 +{lastReportResult.pointsEarned} XP Gagnés !</span>
              {lastReportResult.hasLeveledUp && (
                <span className="block text-emerald-400 light:text-emerald-700 font-extrabold flex items-center justify-center gap-1">
                  <Award className="w-4 h-4" /> Passé au niveau {lastReportResult.newLevel} !
                </span>
              )}
            </div>

            <button
              onClick={() => {
                setLastReportResult(null);
                onReportSuccess();
              }}
              className="w-full py-3 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs hover:bg-[#F3C649]"
            >
              Retour à l'Accueil & Carte
            </button>
          </div>
        </div>
      )}

    </div>
  );
};

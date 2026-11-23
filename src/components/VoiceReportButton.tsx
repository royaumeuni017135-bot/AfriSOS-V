import React, { useState, useRef, useEffect } from 'react';
import { Mic, MicOff, Loader2, Sparkles, AlertCircle } from 'lucide-react';

interface VoiceReportButtonProps {
  onTranscriptionComplete: (transcription: string) => void;
  className?: string;
}

export const VoiceReportButton: React.FC<VoiceReportButtonProps> = ({
  onTranscriptionComplete,
  className = ''
}) => {
  const [isListening, setIsListening] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSupported, setIsSupported] = useState(true);
  const [secondsLeft, setSecondsLeft] = useState(8);
  const countdownRef = useRef<number | null>(null);

  const recognitionRef = useRef<any>(null);
  const timeoutRef = useRef<number | null>(null);
  const transcriptRef = useRef<string>('');

  useEffect(() => {
    // Vérification de compatibilité Web Speech API
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setIsSupported(false);
    }

    return () => {
      stopListening();
    };
  }, []);

  const startListening = () => {
    setErrorMessage(null);
    setLiveTranscript('');
    transcriptRef.current = '';

    // Déclenchement silencieux de la géolocalisation haute précision dès le départ du micro
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          (window as any)._lastVoiceGpsLocation = {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
            accuracy: position.coords.accuracy,
            timestamp: Date.now()
          };
        },
        (err) => {
          console.warn('[VoiceReportButton] Géolocalisation haute précision indisponible:', err.message);
        },
        { enableHighAccuracy: true, timeout: 5000, maximumAge: 10000 }
      );
    }

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setErrorMessage("La reconnaissance vocale n'est pas supportée par votre navigateur.");
      setTimeout(() => setErrorMessage(null), 4000);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = 'fr-FR';
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsListening(true);
        setSecondsLeft(8);
        if (countdownRef.current) clearInterval(countdownRef.current);
        countdownRef.current = window.setInterval(() => setSecondsLeft(n => (n > 0 ? n - 1 : 0)), 1000);
        // Timeout de sécurité Talkie-Walkie : arrêt automatique après 8 secondes si aucun arrêt manuel
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        timeoutRef.current = window.setTimeout(() => {
          stopListening();
        }, 8000);
      };

      recognition.onresult = (event: any) => {
        let currentText = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          currentText += event.results[i][0].transcript;
        }
        setLiveTranscript(currentText);
        transcriptRef.current = currentText;
      };

      recognition.onerror = (event: any) => {
        console.warn('[VoiceReportButton] Erreur reconnaissance vocale:', event.error);
        if (event.error === 'not-allowed') {
          setErrorMessage('Autorisation microphone refusée.');
        } else if (event.error !== 'no-speech') {
          setErrorMessage('Erreur microphone. Réessayez.');
        }
        stopListening();
      };

      recognition.onend = () => {
        setIsListening(false);
        if (countdownRef.current) { clearInterval(countdownRef.current); countdownRef.current = null; }
        if (timeoutRef.current) {
          clearTimeout(timeoutRef.current);
          timeoutRef.current = null;
        }

        const finalText = transcriptRef.current.trim();
        if (finalText) {
          onTranscriptionComplete(finalText);
        } else {
          setErrorMessage("Je n'ai rien entendu. Rapprochez-vous et réessayez.");
          setTimeout(() => setErrorMessage(null), 4000);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err) {
      console.error('[VoiceReportButton] Impossible de démarrer le micro:', err);
      setErrorMessage('Microphone indisponible.');
      setIsListening(false);
    }
  };

  const stopListening = () => {
    if (countdownRef.current) { clearInterval(countdownRef.current); countdownRef.current = null; }
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (_) {}
      recognitionRef.current = null;
    }
    setIsListening(false);
  };

  const handleToggleVoice = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  };

  if (!isSupported) {
    return null;
  }

  return (
    <div className={`relative flex items-center ${className}`}>
      {/* BULLE D'ÉTAT DYNAMIQUE "TALKIE-WALKIE" */}
      {isListening && (
        <div className="absolute right-14 bottom-0 z-50 flex flex-col items-end pointer-events-none animate-in fade-in zoom-in-95 duration-150">
          <div className="bg-[#0A0D14]/95 dark:bg-[#0A0D14]/95 light:bg-[#FAF7F0]/95 backdrop-blur-md border border-red-500/60 light:border-red-400 p-2.5 rounded-2xl shadow-[0_10px_30px_rgba(239,68,68,0.35)] min-w-[200px] max-w-[260px] text-right space-y-1">
            <div className="flex items-center justify-end gap-1.5 text-xs font-bold text-red-500 light:text-red-600">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
              <span>Je vous écoute… {secondsLeft} s</span>
            </div>
            <p className="text-[11px] text-gray-200 light:text-[#2B2723] italic leading-tight truncate">
              {liveTranscript ? `« ${liveTranscript} »` : 'Dites quoi et où : « Accident au carrefour de la Riviera »'}
            </p>
            <span className="text-[9px] text-gray-400 font-mono block">
              Fini ? Touchez le micro. AfriSOS devine le type pour vous.
            </span>
          </div>
        </div>
      )}

      {/* MESSAGE D'ERREUR ÉPHÉMÈRE */}
      {errorMessage && (
        <div className="absolute right-14 bottom-0 z-50 bg-black/90 text-amber-300 text-xs px-3 py-1.5 rounded-xl border border-amber-500/40 shadow-xl whitespace-nowrap animate-in fade-in">
          <span className="flex items-center gap-1">
            <AlertCircle className="w-3.5 h-3.5" />
            {errorMessage}
          </span>
        </div>
      )}

      {/* BOUTON FLOTTANT (FAB) */}
      <button
        type="button"
        onClick={handleToggleVoice}
        aria-label={isListening ? "Arrêter l'enregistrement vocal" : 'Signaler un incident par la voix'}
        title="Signalement vocal rapide"
        className={`w-12 h-12 rounded-full flex items-center justify-center transition-all duration-200 cursor-pointer shadow-xl active:scale-95 border ${
          isListening
            ? 'bg-red-600 border-red-400 text-white shadow-[0_0_25px_rgba(239,68,68,0.8)] scale-110'
            : 'bg-[#0A0D14]/90 light:bg-[#FFFDF8] hover:bg-black text-[#D4AF37] light:text-[#8A6A12] border-[#D4AF37]/50 light:border-[#D4AF37]/60 hover:scale-105'
        }`}
      >
        {isListening ? (
          <div className="relative flex items-center justify-center">
            <span className="absolute w-8 h-8 rounded-full bg-red-400/50 animate-ping pointer-events-none" />
            <Mic className="w-5 h-5 text-white" />
          </div>
        ) : (
          <div className="relative flex items-center justify-center">
            <Mic className="w-5 h-5" />
            <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[#D4AF37] animate-pulse" />
          </div>
        )}
      </button>
    </div>
  );
};

export default VoiceReportButton;

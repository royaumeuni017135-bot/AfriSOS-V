import React, { useState, useEffect, useRef } from 'react';
import { 
  Bot, 
  Send, 
  Sparkles, 
  ArrowLeft, 
  RefreshCw, 
  Trash2, 
  ShieldCheck, 
  AlertTriangle, 
  Wifi, 
  WifiOff, 
  MapPin, 
  Radio, 
  Info,
  ExternalLink,
  PhoneCall,
  CheckCircle2,
  Lock,
  Award,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Square
} from 'lucide-react';
import { 
  Incident, 
  CityPreset, 
  CopilotMessage, 
  CopilotSourceType, 
  CopilotConfidenceLevel, 
  CopilotAction,
  MainTab 
} from '../../types';
import { RaphaelProgress, RaphaelSkillNode } from '../../types/raphaelProgress';
import { CopilotService } from '../../services/CopilotService';
import { LocationService, PositionResult } from '../../services/LocationService';
import { RaphaelProgressService } from '../../services/RaphaelProgressService';
import { calculateGeneralRisk } from '../../services/IntelligenceService';
import { isMockIncident } from '../../repositories/IncidentRepository';
import { useAuth } from '../../context/AuthContext';
import { useSubFeature } from '../../context/ModuleRegistryContext';
import { AndroidBackButton } from '../Navigation/AndroidBackButton';

interface CopilotViewProps {
  incidents: Incident[];
  selectedCity: CityPreset;
  onBack: () => void;
  onNavigateToTab?: (tab: MainTab) => void;
  onOpenSOS?: () => void;
  onOpenSecondaryView?: (view: any) => void;
}

const getEvolutionStageLabel = (stage?: string) => {
  switch (stage) {
    case 'RAPHAEL_INITIE': return 'Raphaël Initié 🌟';
    case 'RAPHAEL_SAGE': return 'Raphaël Sage 🧙‍♂️';
    case 'RAPHAEL_GRAND_SAGE': return 'Raphaël Grand Sage 👑';
    case 'RAPHAEL_SOUVERAIN': return 'Raphaël Souverain 💎';
    default: return 'Raphaël Initié 🌟';
  }
};

const getEvolutionStageDescription = (stage?: string) => {
  switch (stage) {
    case 'RAPHAEL_INITIE': return "Noyau de Conscience initial. Raphaël apprend les bases de votre zone et offre des conseils d'orientation générale.";
    case 'RAPHAEL_SAGE': return "Conscience éveillée. Intelligence spatiale accrue, détection proactive des menaces sur vos trajets.";
    case 'RAPHAEL_GRAND_SAGE': return "Connexion de crise. Canal crypté direct de détresse avec les secours et les forces d'intervention.";
    case 'RAPHAEL_SOUVERAIN': return "Omniscience citoyenne. Coordination multi-sentinelles, consensus démocratique territorial de haut niveau.";
    default: return "Noyau de Conscience initial. Raphaël apprend les bases de votre zone et offre des conseils d'orientation générale.";
  }
};

const COPILOT_STORAGE_KEY = 'afrisos_copilot_messages_v2';

export const CopilotView: React.FC<CopilotViewProps> = ({
  incidents,
  selectedCity,
  onBack,
  onNavigateToTab,
  onOpenSOS,
  onOpenSecondaryView
}) => {
  const { user } = useAuth();

  // Sub-feature hooks
  const chatSub = useSubFeature('copilot_chat');
  const skillsSub = useSubFeature('copilot_skills');
  const analysisSub = useSubFeature('copilot_analysis');
  const tripSub = useSubFeature('copilot_trip');
  const intelSub = useSubFeature('copilot_intel');

  const [activeSubTab, setActiveSubTab] = useState<'chat' | 'progression'>('chat');

  // Sync active sub-tab based on sub-feature visibility
  useEffect(() => {
    if (!chatSub.visible && activeSubTab === 'chat' && skillsSub.visible) {
      setActiveSubTab('progression');
    } else if (!skillsSub.visible && activeSubTab === 'progression' && chatSub.visible) {
      setActiveSubTab('chat');
    }
  }, [chatSub.visible, skillsSub.visible, activeSubTab]);

  const [progress, setProgress] = useState<RaphaelProgress | null>(null);
  const [skillNodes, setSkillNodes] = useState<RaphaelSkillNode[]>([]);
  const [isLoadingProgress, setIsLoadingProgress] = useState(true);

  const hasSkill = (id: string) => {
    if (!progress) return true; // Default to accessible while loading to prevent UI flickering
    return progress.skills[id] === true;
  };

  const fetchProgress = async () => {
    setIsLoadingProgress(true);
    try {
      const p = await RaphaelProgressService.getProgress();
      const s = await RaphaelProgressService.getSkillTree();
      setProgress(p);
      setSkillNodes(s);
    } catch (e) {
      console.error('[CopilotView] Error loading progress', e);
    } finally {
      setIsLoadingProgress(false);
    }
  };

  const [gpsPosition, setGpsPosition] = useState<PositionResult | undefined>(undefined);
  const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [isTyping, setIsTyping] = useState<boolean>(false);
  const [inputQuery, setInputQuery] = useState<string>('');
  const [lastError, setLastError] = useState<string | null>(null);
  const [lastSyncTime, setLastSyncTime] = useState<string>(
    new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  );

  // --- RECONNAISSANCE VOCALE (Web Speech API - SpeechRecognition) ---
  const [isListening, setIsListening] = useState<boolean>(false);
  const recognitionRef = useRef<any>(null);
  const baseQueryRef = useRef<string>('');
  const silenceTimerRef = useRef<any>(null);
  const isSpeechRecognitionSupported = typeof window !== 'undefined' && Boolean(
    (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
  );

  // --- SYNTHÈSE VOCALE (Web Speech API - SpeechSynthesis) ---
  const isSpeechSynthesisSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const [playingMessageId, setPlayingMessageId] = useState<string | null>(null);
  const [autoSpeechEnabled, setAutoSpeechEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('afrisos_copilot_auto_speech') === 'true';
    } catch {
      return false;
    }
  });

  const toggleAutoSpeech = () => {
    setAutoSpeechEnabled(prev => {
      const next = !prev;
      try {
        localStorage.setItem('afrisos_copilot_auto_speech', String(next));
      } catch {}
      if (!next) {
        stopSpeaking();
      }
      return next;
    });
  };

  // Helper pour nettoyer le texte avant lecture vocale fluide
  const cleanTextForSpeech = (rawText: string): string => {
    return rawText
      .replace(/(\*\*|\*|_|~~)/g, '')
      .replace(/#+\s*/g, '')
      .replace(/^[•\-\*]\s+/gm, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[🗺️🚨📞➕🛡️⭐📢🤖🌤️🌧️🚦📍💡📊🌟🧙‍♂️👑💎✅⚠️ℹ️🔄]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  };

  const stopSpeaking = () => {
    if (!isSpeechSynthesisSupported) return;
    try {
      window.speechSynthesis.cancel();
    } catch {}
    setPlayingMessageId(null);
  };

  const speakMessage = (messageId: string, rawText: string) => {
    if (!isSpeechSynthesisSupported) return;

    if (!hasSkill('voice_speak')) {
      setLastError("🔒 Synthèse Vocale Verrouillée : Débloquez la compétence 'Synthèse Vocale' dans votre arbre de progression pour écouter Raphaël.");
      setTimeout(() => setLastError(null), 5000);
      return;
    }

    if (playingMessageId === messageId) {
      stopSpeaking();
      return;
    }

    stopSpeaking();

    const cleanText = cleanTextForSpeech(rawText);
    if (!cleanText) return;

    try {
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.lang = 'fr-FR';
      utterance.rate = 1.0;
      utterance.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const frVoice = voices.find(v => v.lang && v.lang.startsWith('fr') && (
        v.name.includes('Google') || 
        v.name.includes('Natural') || 
        v.name.includes('Henri') || 
        v.name.includes('Thomas') || 
        v.name.includes('Amelie') || 
        v.name.includes('Audrey') ||
        v.name.includes('French')
      ));
      if (frVoice) {
        utterance.voice = frVoice;
      } else {
        const anyFr = voices.find(v => v.lang && v.lang.startsWith('fr'));
        if (anyFr) utterance.voice = anyFr;
      }

      utterance.onstart = () => {
        setPlayingMessageId(messageId);
      };

      utterance.onend = () => {
        setPlayingMessageId(null);
      };

      utterance.onerror = (err) => {
        console.warn('[Copilot SpeechSynthesis] Erreur de lecture vocale:', err);
        setPlayingMessageId(null);
      };

      window.speechSynthesis.speak(utterance);
    } catch (e) {
      console.warn('[Copilot SpeechSynthesis] Échec de la synthèse vocale:', e);
      setPlayingMessageId(null);
    }
  };

  // Déclencher ou arrêter la dictée vocale
  const toggleListening = () => {
    if (!isSpeechRecognitionSupported) return;

    if (!hasSkill('voice_listen')) {
      setLastError("🔒 Saisie Vocale Verrouillée : Débloquez la compétence 'Reconnaissance Vocale' dans votre arbre de progression pour dicter vos messages.");
      setTimeout(() => setLastError(null), 5000);
      return;
    }

    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }

    if (isListening) {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
      }
      setIsListening(false);
      return;
    }

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    try {
      // Mémorise le texte déjà existant dans le champ avant de commencer à parler
      baseQueryRef.current = inputQuery.trim();

      const recognition = new SpeechRecognition();
      recognition.lang = 'fr-FR';
      recognition.continuous = false;
      recognition.interimResults = true;

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event: any) => {
        // Reconstruit l'ensemble de la transcription de la session actuelle
        let fullTranscript = '';
        for (let i = 0; i < event.results.length; i++) {
          const result = event.results[i];
          if (result && result[0] && result[0].transcript) {
            fullTranscript += result[0].transcript;
          }
        }

        const cleanVoice = fullTranscript.trim();
        if (cleanVoice) {
          const base = baseQueryRef.current;
          // Remplace proprement le contenu sans jamais additionner/dupliquer les résultats intermédiaires
          setInputQuery(base ? `${base} ${cleanVoice}` : cleanVoice);
        }

        // Arrêt automatique propre après un court silence
        if (silenceTimerRef.current) {
          clearTimeout(silenceTimerRef.current);
        }
        silenceTimerRef.current = setTimeout(() => {
          if (recognitionRef.current) {
            try {
              recognitionRef.current.stop();
            } catch {}
          }
        }, 1800);
      };

      recognition.onspeechend = () => {
        if (silenceTimerRef.current) {
          clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = null;
        }
        try {
          recognition.stop();
        } catch {}
      };

      recognition.onerror = (event: any) => {
        if (event.error !== 'no-speech') {
          console.warn('[Copilot SpeechRecognition] Erreur de reconnaissance:', event.error);
        }
        if (silenceTimerRef.current) {
          clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = null;
        }
        setIsListening(false);
      };

      recognition.onend = () => {
        if (silenceTimerRef.current) {
          clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = null;
        }
        setIsListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err) {
      console.warn('[Copilot SpeechRecognition] Impossible de démarrer la reconnaissance:', err);
      setIsListening(false);
    }
  };

  // Arrêter l'audio et le micro au démontage du composant
  useEffect(() => {
    return () => {
      stopSpeaking();
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
      }
    };
  }, []);

  // Scroll management
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const isAutoScrollEnabled = useRef<boolean>(true);

  // Initialize or restore conversation history with user ID isolation
  const [messages, setMessages] = useState<CopilotMessage[]>([]);

  useEffect(() => {
    fetchProgress();
  }, [selectedCity.id, messages.length]);

  useEffect(() => {
    const userId = user?.id || 'guest';
    const key = `${COPILOT_STORAGE_KEY}_${userId}_${selectedCity.id}`;
    let saved = localStorage.getItem(key);
    if (!saved) {
      // Migration douce
      const oldKey = `${COPILOT_STORAGE_KEY}_${selectedCity.id}`;
      saved = localStorage.getItem(oldKey);
      if (saved) {
        localStorage.setItem(key, saved);
        localStorage.removeItem(oldKey);
      }
    }
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
          return;
        }
      } catch {
        // ignore
      }
    }

    // Default welcome message based on actual incidents
    const cityIncs = incidents.filter(i => !isMockIncident(i) && i.location.city.toLowerCase() === selectedCity.name.toLowerCase());
    const risk = calculateGeneralRisk(cityIncs);

    setMessages([
      {
        id: 'welcome_1',
        sender: 'copilot',
        text: `Bonjour ! Je suis **Raphaël**, votre copilote intelligent de sécurité territoriale pour **${selectedCity.name}**.\n\n📊 **Synthèse en direct :**\n- **${cityIncs.length} incident(s)** actif(s) enregistré(s).\n- Niveau de risque global : **${risk.label}** (${risk.score}/100).\n- **${risk.interruptedRoutes}** route(s) perturbée(s).\n\n💡 **Recommandation :** ${risk.advice}\n\n*Posez-moi une question précise sur un quartier, un itinéraire, ou une situation d'urgence.*`,
        timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
        sourceType: 'SYSTEM_ANALYSIS',
        confidenceLevel: 'HIGH',
        confidenceScore: risk.score,
        suggestions: [
          ...(analysisSub.visible ? [
            'Que se passe-t-il autour de moi ?',
            `Situation vers ${selectedCity.districts[0] || 'Cocody'} ?`
          ] : []),
          ...(tripSub.visible ? [
            'Quelles sont les routes bloquées ?',
            'Est-ce prudent de sortir maintenant ?'
          ] : [])
        ],
        actions: [
          { label: '🗺️ Explorer la Carte', actionType: 'NAVIGATE_MAP' },
          { label: '🚨 Voir les Alertes', actionType: 'NAVIGATE_ALERTS' }
        ]
      }
    ]);
  }, [selectedCity.id, user?.id, analysisSub.visible, tripSub.visible]);

  // Save conversation state
  useEffect(() => {
    if (messages.length > 0) {
      try {
        const userId = user?.id || 'guest';
        localStorage.setItem(`${COPILOT_STORAGE_KEY}_${userId}_${selectedCity.id}`, JSON.stringify(messages));
      } catch {
        // ignore
      }
    }
  }, [messages, selectedCity.id, user?.id]);

  // Online / Offline listener
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Fetch real GPS on mount
  useEffect(() => {
    let mounted = true;
    LocationService.getCurrentPosition(selectedCity).then(pos => {
      if (mounted) {
        setGpsPosition(pos);
        setLastSyncTime(new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }));
      }
    });

    // Trigger regular active check-in XP once per day
    RaphaelProgressService.triggerRegularCheckin().catch(() => {});

    return () => {
      mounted = false;
    };
  }, [selectedCity]);

  // Handle Scroll to detect if user manually scrolled up
  const handleScroll = () => {
    if (!scrollContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollContainerRef.current;
    // If user is within 80px from bottom, auto-scroll is allowed
    isAutoScrollEnabled.current = scrollHeight - (scrollTop + clientHeight) < 80;
  };

  const scrollToBottom = (force = false) => {
    if (force || isAutoScrollEnabled.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

  // Handle sending query
  const handleSend = async (queryToSend?: string) => {
    const query = (queryToSend || inputQuery).trim();
    if (!query || isTyping) return;

    setLastError(null);

    // 1. Append user message
    const userMessage: CopilotMessage = {
      id: `user_${Date.now()}`,
      sender: 'user',
      text: query,
      timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    };

    setMessages(prev => [...prev, userMessage]);
    setInputQuery('');
    setIsTyping(true);
    scrollToBottom(true);

    try {
      const response = await CopilotService.query({
        prompt: query,
        selectedCity,
        conversationHistory: [...messages, userMessage],
        currentGps: gpsPosition,
        userTrustScore: user?.trustScore,
        userRole: user?.role,
        unlockedSkills: progress?.skills
      });

      setMessages(prev => [...prev, response.message]);
      setLastSyncTime(new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }));
      
      // Lecture vocale automatique si activée
      if (autoSpeechEnabled && response.message?.text && hasSkill('voice_speak')) {
        speakMessage(response.message.id, response.message.text);
      }

      // Award XP via RaphaelProgressService
      try {
        const isSafetyQuery = query.toLowerCase().includes('danger') || 
                              query.toLowerCase().includes('sécurité') || 
                              query.toLowerCase().includes('risque') || 
                              query.toLowerCase().includes('accident') || 
                              query.toLowerCase().includes('itinéraire') || 
                              query.toLowerCase().includes('route');
        if (isSafetyQuery) {
          await RaphaelProgressService.triggerSafetyAction();
        } else {
          await RaphaelProgressService.triggerConversationUse();
        }
      } catch (xpErr) {
        console.warn('XP award failed', xpErr);
      }
    } catch (err: any) {
      console.error('[CopilotView] Error in query handler:', err);
      setLastError('Le Copilot est momentanément indisponible. Veuillez réessayer.');
      
      const errorMsg: CopilotMessage = {
        id: `err_${Date.now()}`,
        sender: 'copilot',
        text: '⚠️ **Service momentanément indisponible.**\nUne erreur est survenue lors de l\'analyse territoriale. Veuillez vérifier votre connexion ou cliquer sur Réessayer.',
        timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
        sourceType: 'SYSTEM_ANALYSIS',
        confidenceLevel: 'INSUFFICIENT_DATA',
        isError: true,
        actions: [{ label: '🔄 Réessayer', actionType: 'RETRY', payload: query }]
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setIsTyping(false);
    }
  };

  // Reset conversation
  const handleResetConversation = () => {
    stopSpeaking();
    if (isListening && recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch {}
      setIsListening(false);
    }
    const cityIncs = incidents.filter(i => !isMockIncident(i) && i.location.city.toLowerCase() === selectedCity.name.toLowerCase());
    const risk = calculateGeneralRisk(cityIncs);

    const freshWelcome: CopilotMessage = {
      id: `welcome_${Date.now()}`,
      sender: 'copilot',
      text: `Conversation réinitialisée pour **${selectedCity.name}**.\n\n📊 **Statut en direct :**\n- ${cityIncs.length} incident(s) répertorié(s).\n- Niveau de risque : **${risk.label}** (${risk.score}/100).\n\nEn quoi puis-je vous orienter ?`,
      timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
      sourceType: 'SYSTEM_ANALYSIS',
      confidenceLevel: 'HIGH',
      confidenceScore: risk.score,
      suggestions: [
        ...(analysisSub.visible ? [
          'Que se passe-t-il autour de moi ?',
          `Situation vers ${selectedCity.districts[0] || 'Cocody'} ?`
        ] : []),
        ...(tripSub.visible ? [
          'Quelles sont les routes bloquées ?',
          'Est-ce prudent de sortir maintenant ?'
        ] : [])
      ],
      actions: [
        { label: '🗺️ Voir la Carte', actionType: 'NAVIGATE_MAP' },
        { label: '🚨 Voir les Alertes', actionType: 'NAVIGATE_ALERTS' }
      ]
    };

    setMessages([freshWelcome]);
    try {
      const userId = user?.id || 'guest';
      localStorage.removeItem(`${COPILOT_STORAGE_KEY}_${userId}_${selectedCity.id}`);
    } catch {
      // ignore
    }
  };

  // Handle Smart Action clicks
  const handleExecuteAction = (action: CopilotAction) => {
    switch (action.actionType) {
      case 'NAVIGATE_MAP':
        if (onNavigateToTab) onNavigateToTab('map');
        break;
      case 'NAVIGATE_ALERTS':
        if (onNavigateToTab) onNavigateToTab('alerts');
        break;
      case 'NAVIGATE_REPORT':
        if (onNavigateToTab) onNavigateToTab('report');
        break;
      case 'NAVIGATE_PROFILE':
        if (onNavigateToTab) onNavigateToTab('profile');
        break;
      case 'NAVIGATE_INTELLIGENCE':
        if (onOpenSecondaryView) onOpenSecondaryView('intelligence');
        break;
      case 'TRIGGER_SOS':
        if (onOpenSOS) onOpenSOS();
        break;
      case 'CALL_EMERGENCY':
        if (action.payload) {
          window.location.href = action.payload;
        }
        break;
      case 'RETRY':
        if (action.payload) {
          handleSend(action.payload);
        }
        break;
    }
  };

  // Helper badge renderers
  const renderSourcePill = (sourceType?: CopilotSourceType) => {
    if (!sourceType) return null;
    switch (sourceType) {
      case 'REAL_DATA':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <ShieldCheck className="w-3 h-3" /> Donnée Réelle AfriSOS
          </span>
        );
      case 'COMMUNITY_REPORT':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">
            <Radio className="w-3 h-3" /> Signalement Communautaire
          </span>
        );
      case 'SYSTEM_ANALYSIS':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30">
            <Sparkles className="w-3 h-3 text-[#F3C649]" /> Analyse Système
          </span>
        );
      case 'GENERAL_ADVICE':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-blue-500/10 text-blue-400 border border-blue-500/20">
            <Info className="w-3 h-3" /> Information Générale
          </span>
        );
      default:
        return null;
    }
  };

  const renderConfidenceBadge = (level?: CopilotConfidenceLevel) => {
    if (!level) return null;
    switch (level) {
      case 'HIGH':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-emerald-950/40 text-emerald-300 border border-emerald-800/40">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span> Confiance élevée
          </span>
        );
      case 'MODERATE':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-amber-950/40 text-amber-300 border border-amber-800/40">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span> Confiance modérée
          </span>
        );
      case 'UNVERIFIED':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-orange-950/40 text-orange-300 border border-orange-800/40">
            <span className="w-1.5 h-1.5 rounded-full bg-orange-400"></span> Donnée non vérifiée
          </span>
        );
      case 'INSUFFICIENT_DATA':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-gray-800 text-gray-300 border border-gray-700">
            <span className="w-1.5 h-1.5 rounded-full bg-gray-400"></span> Donnée insuffisante
          </span>
        );
    }
  };

  // Helper text formatter for clean rendering
  const renderFormattedText = (rawText: string) => {
    const lines = rawText.split('\n');
    return (
      <div className="space-y-1.5 text-[13px] leading-relaxed">
        {lines.map((line, idx) => {
          const trimmed = line.trim();
          if (!trimmed) {
            return <div key={idx} className="h-1" />;
          }

          // Format bold text **text**
          const parts = line.split(/(\*\*.*?\*\*)/g);
          const formattedParts = parts.map((part, pIdx) => {
            if (part.startsWith('**') && part.endsWith('**')) {
              return <strong key={pIdx} className="font-bold text-[#F3C649] light:text-[#8C7322]">{part.slice(2, -2)}</strong>;
            }
            if (part.startsWith('*') && part.endsWith('*')) {
              return <em key={pIdx} className="italic opacity-90">{part.slice(1, -1)}</em>;
            }
            return part;
          });

          if (trimmed.startsWith('•') || trimmed.startsWith('-')) {
            return (
              <div key={idx} className="flex items-start gap-2 pl-2">
                <span className="text-[#D4AF37] font-bold mt-0.5">•</span>
                <span className="flex-1">{formattedParts}</span>
              </div>
            );
          }

          return <p key={idx}>{formattedParts}</p>;
        })}
      </div>
    );
  };

  return (
    <div className="w-full h-full flex flex-col bg-[#050505] text-white light:bg-[#FBF9F4] light:text-[#171513] relative overflow-hidden">
      
      {/* 1. FIXED HEADER */}
      <header className="shrink-0 px-4 py-3 border-b border-[#2A2A2A] light:border-[#E5DFD5] bg-[#0E0E0E]/95 light:bg-[#FFFFFF]/95 backdrop-blur-md z-20 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <AndroidBackButton onClick={onBack} label="Retour" />

          <div className="flex items-center gap-2.5">
            <div className="relative p-2 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#D4AF37] shadow-sm">
              <Bot className="w-5 h-5 text-[#D4AF37] light:text-[#A98720]" />
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            </div>

            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="text-sm font-extrabold font-serif tracking-tight text-[#171513] dark:text-white">
                  Raphaël AI
                </h1>
                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#D4AF37]/20 text-[#D4AF37] light:text-[#A98720] border border-[#D4AF37]/30">
                  Système Actif
                </span>
              </div>
              <p className="text-[11px] text-gray-400 light:text-[#6B6661] flex items-center gap-1.5">
                <span>Intelligence Territoriale</span>
                <span>•</span>
                <span className="font-semibold text-gray-300 light:text-[#171513]">{selectedCity.name}</span>
              </p>
            </div>
          </div>
        </div>

        {/* Right Status Badges & Action Buttons */}
        <div className="flex items-center gap-2">
          {/* Audio Auto-Speech Toggle */}
          {isSpeechSynthesisSupported && (
            <button
              onClick={toggleAutoSpeech}
              title={autoSpeechEnabled ? "Lecture vocale automatique activée (cliquez pour désactiver)" : "Activer la lecture vocale automatique des réponses de Raphaël"}
              className={`p-2 rounded-xl transition-all border flex items-center gap-1.5 active:scale-95 ${
                autoSpeechEnabled
                  ? 'bg-[#D4AF37]/20 text-[#D4AF37] border-[#D4AF37]/50 shadow-sm'
                  : 'text-gray-400 hover:text-gray-200 bg-[#141414] light:bg-[#F0EBE1] border-transparent hover:border-gray-700'
              }`}
            >
              {autoSpeechEnabled ? <Volume2 className="w-4 h-4 text-[#D4AF37]" /> : <VolumeX className="w-4 h-4" />}
              <span className="text-[10px] hidden md:inline font-medium">
                {autoSpeechEnabled ? 'Voix Auto' : 'Muet'}
              </span>
            </button>
          )}

          {/* Connection status badge */}
          <div className={`hidden sm:flex items-center gap-1 px-2 py-1 rounded-xl text-[10px] font-medium border ${
            isOnline 
              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' 
              : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
          }`}>
            {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
            <span>{isOnline ? 'En direct' : 'Hors-ligne'}</span>
          </div>

          {/* Reset chat button / Reload */}
          <button
            onClick={() => {
              handleResetConversation();
              fetchProgress();
            }}
            title="Recharger et réinitialiser la session Raphaël"
            className="p-2 rounded-xl text-gray-400 hover:text-[#D4AF37] hover:bg-[#1A1A1A] light:hover:bg-[#F0EBE1] transition-all border border-transparent hover:border-[#D4AF37]/30 flex items-center gap-1.5 active:scale-95"
          >
            <RefreshCw className="w-4 h-4" />
            <span className="text-[10px] hidden sm:inline">Réinitialiser</span>
          </button>
        </div>
      </header>

      {/* 2. SUB-TABS NAVIGATION (CHAT VS PROGRESSION) */}
      {(chatSub.visible || skillsSub.visible) && (
        <div className="shrink-0 bg-[#0E0E0E] light:bg-[#FFFFFF] border-b border-[#2A2A2A] light:border-[#E5DFD5] px-4 py-2 flex items-center gap-2">
          {chatSub.visible && (
            <button
              onClick={() => setActiveSubTab('chat')}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 min-h-[44px] ${
                activeSubTab === 'chat'
                  ? 'bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30'
                  : 'text-gray-400 hover:text-white hover:bg-white/5 border border-transparent'
              }`}
            >
              <Bot className="w-3.5 h-3.5" />
              <span>Dialogue Interactif</span>
            </button>
          )}
          {skillsSub.visible && (
            <button
              onClick={() => {
                setActiveSubTab('progression');
                fetchProgress();
              }}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 min-h-[44px] ${
                activeSubTab === 'progression'
                  ? 'bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30'
                  : 'text-gray-400 hover:text-white hover:bg-white/5 border border-transparent'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Compétences & Évolution</span>
            </button>
          )}
        </div>
      )}

      {!chatSub.visible && !skillsSub.visible ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-4">
          <Lock className="w-12 h-12 text-[#D4AF37] opacity-60" />
          <h2 className="text-base font-bold text-[#171513] dark:text-white">Service Raphaël AI indisponible</h2>
          <p className="text-xs text-gray-400 light:text-[#6B6661] max-w-sm">
            Toutes les fonctionnalités de l'assistant intelligent ont été momentanément suspendues par la municipalité.
          </p>
        </div>
      ) : activeSubTab === 'progression' ? (
        /* ==================== TAB 2: PROGRESSION & SKILL TREE ==================== */
        <div className="flex-1 overflow-y-auto p-4 space-y-6 animate-in fade-in duration-200">
          {isLoadingProgress || !progress ? (
            <div className="flex flex-col items-center justify-center py-12 gap-3">
              <RefreshCw className="w-8 h-8 text-[#D4AF37] animate-spin" />
              <p className="text-xs text-gray-400">Analyse du graphe de compétences de Raphaël...</p>
            </div>
          ) : (
            <div className={!skillsSub.active ? 'opacity-50 pointer-events-none select-none' : ''}>
              {!skillsSub.active && (
                <div className="mb-4 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs flex items-center gap-2.5 pointer-events-auto select-text">
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>L'arbre de compétences et l'évolution de Raphaël sont temporairement suspendus.</span>
                </div>
              )}
              {/* STATE CARD */}
              <div className="p-5 rounded-2xl bg-[#0A0A0A] light:bg-white border border-[#2A2A2A] light:border-[#E5DFD5] space-y-4 shadow-xl">
                <div className="flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#D4AF37]">
                      Stade cognitif de Raphaël
                    </span>
                    <h2 className="text-base font-black tracking-tight text-[#171513] dark:text-white flex items-center gap-1.5">
                      {getEvolutionStageLabel(progress.evolution)}
                    </h2>
                  </div>
                  <div className="p-3 rounded-2xl bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/20 flex flex-col items-center justify-center min-w-[70px]">
                    <span className="text-[9px] font-mono uppercase opacity-75">Niveau</span>
                    <span className="text-lg font-black">{progress.level}</span>
                  </div>
                </div>

                <p className="text-xs text-gray-400 light:text-[#6B6661] leading-relaxed">
                  {getEvolutionStageDescription(progress.evolution)}
                </p>

                {/* PROGRESS BAR */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-gray-300 light:text-gray-700">Harmonie Cognitive (XP)</span>
                    <span className="font-mono text-[#D4AF37] font-bold">
                      {progress.xp} XP / {RaphaelProgressService.getXpRequiredForLevel(progress.level + 1)} XP
                    </span>
                  </div>
                  
                  <div className="w-full h-3 rounded-full bg-gray-950 light:bg-gray-200 overflow-hidden border border-white/5">
                    <div 
                      className="h-full bg-gradient-to-r from-[#D4AF37] to-[#F3C649] rounded-full shadow-[0_0_12px_rgba(212,175,55,0.4)] transition-all duration-500"
                      style={{
                        width: `${Math.min(100, Math.max(0, ((progress.xp - RaphaelProgressService.getXpRequiredForLevel(progress.level)) / (Math.max(1, RaphaelProgressService.getXpRequiredForLevel(progress.level + 1) - RaphaelProgressService.getXpRequiredForLevel(progress.level)))) * 100))}%`
                      }}
                    />
                  </div>
                  <p className="text-[10px] text-gray-400 light:text-gray-500 italic">
                    *Prochain niveau requis : {Math.max(0, RaphaelProgressService.getXpRequiredForLevel(progress.level + 1) - progress.xp)} XP restants
                  </p>
                </div>

                {/* INFO TRICKS */}
                <div className="p-3 rounded-xl bg-[#141414] light:bg-[#F3EFE6] text-[11px] text-gray-400 light:text-[#6B6661] flex items-start gap-2.5">
                  <Info className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
                  <p>
                    <strong>Comment évoluer ?</strong> Posez des questions sur la sécurité (+15 XP), effectuez des vérifications d'itinéraires (+30 XP) ou connectez-vous quotidiennement (+25 XP). L'arbre s'active automatiquement avec votre harmonie.
                  </p>
                </div>
              </div>

              {/* SKILLS CHIPS */}
              <div className="space-y-5">
                <div className="border-b border-[#2A2A2A] light:border-[#E5DFD5] pb-2">
                  <h3 className="text-sm font-black uppercase tracking-wider text-[#171513] dark:text-white flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#D4AF37]" />
                    <span>Réseau de Connexions Actives</span>
                  </h3>
                  <p className="text-[11px] text-gray-400 light:text-[#6B6661] mt-0.5">
                    Liaisons cognitives et compétences débloquées pour Raphaël dans {selectedCity.name}.
                  </p>
                </div>

                {['core', 'mobility', 'safety', 'community'].map((branchName) => {
                  const branchNodes = skillNodes.filter(n => n.branch === branchName);
                  const getBranchLabel = (b: string) => {
                    if (b === 'core') return 'Noyau de Conscience';
                    if (b === 'mobility') return 'Escorte & Mobilité';
                    if (b === 'safety') return 'Secours & Protection';
                    return 'Engagement & Citoyenneté';
                  };
                  const getBranchBadgeStyle = (b: string) => {
                    if (b === 'core') return 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20';
                    if (b === 'mobility') return 'bg-amber-500/10 text-amber-400 border-amber-500/20';
                    if (b === 'safety') return 'bg-rose-500/10 text-rose-400 border-rose-500/20';
                    return 'bg-purple-500/10 text-purple-400 border-purple-500/20';
                  };

                  if (branchNodes.length === 0) return null;

                  return (
                    <div key={branchName} className="space-y-3">
                      <div className="flex items-center gap-2">
                        <span className={`text-[10px] font-mono font-black px-2 py-0.5 rounded border uppercase ${getBranchBadgeStyle(branchName)}`}>
                          {getBranchLabel(branchName)}
                        </span>
                        <div className="flex-1 h-[1px] bg-gray-800/80 light:bg-gray-200" />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {branchNodes.map((node) => {
                          const status = RaphaelProgressService.evaluateSkillStatus(node, progress);
                          const isUnlocked = status === 'UNLOCKED';
                          
                          return (
                            <div 
                              key={node.id} 
                              className={`p-4 rounded-xl border transition-all relative overflow-hidden flex flex-col justify-between h-full ${
                                isUnlocked 
                                  ? 'bg-[#0A0A0A] light:bg-white border-[#D4AF37]/50 shadow-[0_4px_12px_rgba(212,175,55,0.08)]' 
                                  : 'bg-[#0A0A0A]/40 light:bg-gray-100/40 border-gray-800/80 light:border-gray-200 opacity-60'
                              }`}
                            >
                              {isUnlocked && (
                                <div className="absolute top-0 right-0 w-16 h-16 bg-[#D4AF37]/5 rounded-bl-full pointer-events-none" />
                              )}

                              <div className="space-y-1.5">
                                <div className="flex items-start justify-between gap-2">
                                  <h4 className="text-xs font-bold text-[#171513] dark:text-white">
                                    {node.name}
                                  </h4>
                                  {isUnlocked ? (
                                    <span className="text-[9px] font-mono font-bold text-emerald-400 flex items-center gap-1 shrink-0 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded">
                                      Actif ✅
                                    </span>
                                  ) : (
                                    <span className="text-[9px] font-mono font-bold text-gray-400 flex items-center gap-1 shrink-0 bg-gray-850 light:bg-gray-200 border border-transparent px-1.5 py-0.5 rounded">
                                      <Lock className="w-2.5 h-2.5" /> Bloqué
                                    </span>
                                  )}
                                </div>

                                <p className="text-[11px] text-gray-400 light:text-[#6B6661] leading-relaxed">
                                  {node.description}
                                </p>
                              </div>

                              <div className="mt-3 pt-2.5 border-t border-gray-900/50 light:border-gray-100 flex items-center justify-between text-[10px] text-gray-400">
                                <span className="font-mono">Harmonie : Nv.{node.requiredLevel}</span>
                                {!isUnlocked && node.prerequisiteSkillIds.length > 0 && (
                                  <span className="text-[#D4AF37] font-semibold">Prérequis nécessaire</span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* ==================== TAB 1: INTERACTIVE DIALOGUE CHAT ==================== */
        <>
          {/* OFFLINE / LIVE SYNC BANNER */}
          {!isOnline && (
            <div className="shrink-0 px-4 py-2 bg-amber-500/10 border-b border-amber-500/30 flex items-center justify-between text-xs text-amber-300">
              <div className="flex items-center gap-2">
                <WifiOff className="w-4 h-4 text-amber-400" />
                <span>Mode hors-ligne : Données locales activées. Les alertes en direct ne sont pas actualisées.</span>
              </div>
              <span className="text-[10px] opacity-75 font-mono">Cache local</span>
            </div>
          )}

          {/* CONVERSATION SCROLL AREA */}
          <div 
            ref={scrollContainerRef}
            onScroll={handleScroll}
            className="flex-1 overflow-y-auto p-4 space-y-4 scroll-smooth"
          >
            {messages.map((msg) => {
              const isUser = msg.sender === 'user';

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} animate-in fade-in duration-200`}
                >
                  {/* Message Bubble */}
                  <div
                    className={`max-w-[92%] sm:max-w-[80%] p-4 rounded-2xl shadow-sm space-y-2.5 transition-all ${
                      isUser
                        ? 'bg-[#D4AF37] text-black font-medium rounded-tr-sm shadow-md'
                        : 'bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#2A2A2A] light:border-[#E5DFD5] text-gray-200 light:text-[#171513] rounded-tl-sm shadow-[0_4px_20px_rgba(0,0,0,0.2)]'
                    }`}
                  >
                    {!isUser && (msg.sourceType || msg.confidenceLevel) && (
                      <div className="flex flex-wrap items-center gap-1.5 pb-1 border-b border-gray-800/80 light:border-gray-100">
                        {renderSourcePill(msg.sourceType)}
                        {renderConfidenceBadge(msg.confidenceLevel)}
                      </div>
                    )}

                    {isUser ? (
                      <p className="text-[13px] leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                    ) : (
                      renderFormattedText(msg.text)
                    )}

                    {!isUser && msg.actions && msg.actions.length > 0 && (
                      <div className="pt-2 flex flex-wrap gap-2">
                        {msg.actions.map((act, actIdx) => (
                          <button
                            key={actIdx}
                            onClick={() => handleExecuteAction(act)}
                            className={`text-xs px-3 py-1.5 rounded-xl font-semibold flex items-center gap-1.5 transition-all ${
                              act.actionType === 'TRIGGER_SOS'
                                ? 'bg-red-600 hover:bg-red-700 text-white shadow-lg shadow-red-900/30 animate-pulse'
                                : act.actionType === 'CALL_EMERGENCY'
                                ? 'bg-blue-600 hover:bg-blue-700 text-white'
                                : 'bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 text-[#D4AF37] light:text-[#8C7322] border border-[#D4AF37]/40'
                            }`}
                          >
                            {act.label}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-between text-[10px] font-mono opacity-90 pt-1 border-t border-white/5 light:border-black/5 mt-1">
                      {!isUser && msg.territorialContext?.dataTimestamp ? (
                        <span className="text-gray-400 light:text-gray-500">Synchro : {msg.territorialContext.dataTimestamp}</span>
                      ) : <span />}

                      <div className="flex items-center gap-2">
                        {!isUser && isSpeechSynthesisSupported && (
                          <button
                            type="button"
                            onClick={() => speakMessage(msg.id, msg.text)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-sans font-semibold transition-all active:scale-95 shadow-sm ${
                              !hasSkill('voice_speak')
                                ? 'bg-gray-800/40 text-gray-500 border border-gray-700/50 cursor-not-allowed'
                                : playingMessageId === msg.id
                                ? 'bg-rose-500/20 text-rose-400 border border-rose-500/50 animate-pulse'
                                : 'bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 text-[#D4AF37] light:text-[#8C7322] border border-[#D4AF37]/30'
                            }`}
                            title={
                              !hasSkill('voice_speak')
                                ? "🔒 Synthèse vocale verrouillée"
                                : playingMessageId === msg.id
                                ? "Arrêter la lecture vocale"
                                : "Écouter la réponse de Raphaël (synthèse vocale en français)"
                            }
                          >
                            {!hasSkill('voice_speak') ? (
                              <>
                                <Lock className="w-3.5 h-3.5" />
                                <span>Écouter (Verrouillé)</span>
                              </>
                            ) : playingMessageId === msg.id ? (
                              <>
                                <Square className="w-3.5 h-3.5 fill-current" />
                                <span>⏸ Arrêter</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#8C7322]" />
                                <span>🔊 Écouter</span>
                              </>
                            )}
                          </button>
                        )}

                        <span className={isUser ? 'text-black font-semibold' : 'text-gray-400 light:text-gray-500'}>
                          {msg.timestamp}
                        </span>
                      </div>
                    </div>
                  </div>

                  {!isUser && msg.suggestions && msg.suggestions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2.5 max-w-[92%] sm:max-w-[80%] pl-1">
                      {msg.suggestions.map((sug, sIdx) => (
                        <button
                          key={sIdx}
                          onClick={() => handleSend(sug)}
                          disabled={isTyping}
                          className="text-[11px] px-3 py-1.5 rounded-xl bg-[#1A1A1A] light:bg-[#F3EFE6] hover:bg-[#D4AF37]/20 text-gray-300 light:text-gray-800 hover:text-[#D4AF37] border border-[#2A2A2A] light:border-[#E5DFD5] transition-all flex items-center gap-1.5 shadow-sm active:scale-95 disabled:opacity-50"
                        >
                          <Sparkles className="w-3 h-3 text-[#D4AF37]" />
                          <span>{sug}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {isTyping && (
              <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#D4AF37]/30 text-xs text-[#D4AF37] w-fit shadow-md animate-in fade-in">
                <RefreshCw className="w-4 h-4 animate-spin text-[#D4AF37]" />
                <div className="space-y-0.5">
                  <p className="font-semibold">Analyse territoriale en cours...</p>
                  <p className="text-[10px] text-gray-400">Croisement des données actives de {selectedCity.name}</p>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* FIXED BOTTOM COMPOSER */}
          <footer className="shrink-0 p-3 bg-[#0A0A0A]/95 light:bg-[#FFFFFF]/95 border-t border-[#2A2A2A] light:border-[#E5DFD5] backdrop-blur-md z-20 font-sans">
            {!chatSub.active ? (
              <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-2xl text-center text-xs text-amber-400 max-w-4xl mx-auto flex items-center justify-center gap-2 min-h-[48px] select-text">
                <Lock className="w-4 h-4 shrink-0" />
                <span>Le dialogue avec Raphaël AI est temporairement désactivé par l'administrateur communal.</span>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (isListening && recognitionRef.current) {
                    try { recognitionRef.current.stop(); } catch {}
                    setIsListening(false);
                  }
                  handleSend();
                }}
                className="flex items-center gap-2 max-w-4xl mx-auto"
              >
                <div className="relative flex-1">
                  <input
                    type="text"
                    placeholder={isListening ? "🎙️ Écoute en direct... Parlez en français" : "Posez une question ou discutez avec Raphaël..."}
                    value={inputQuery}
                    onChange={(e) => setInputQuery(e.target.value)}
                    disabled={isTyping}
                    className={`w-full py-3.5 pl-4 pr-10 rounded-2xl bg-[#141414] light:bg-[#F3EFE6] border transition-all text-xs sm:text-sm text-[#171513] dark:text-white placeholder-gray-500 light:placeholder-gray-400 focus:outline-none ${
                      isListening
                        ? 'border-rose-500 ring-2 ring-rose-500/30'
                        : 'border-[#2A2A2A] light:border-[#E5DFD5] focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]'
                    }`}
                  />
                  {inputQuery.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() => setInputQuery('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white p-1 text-xs"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {/* Bouton Microphone (Reconnaissance Vocale Web Speech API) */}
                {isSpeechRecognitionSupported && (
                  <button
                    type="button"
                    onClick={toggleListening}
                    disabled={isTyping}
                    className={`p-3.5 rounded-2xl border transition-all active:scale-95 flex items-center justify-center shrink-0 min-w-[48px] min-h-[48px] ${
                      !hasSkill('voice_listen')
                        ? 'bg-[#141414]/50 text-gray-600 border-gray-800/80 cursor-not-allowed'
                        : isListening
                        ? 'bg-rose-600 hover:bg-rose-700 text-white border-rose-500 shadow-lg shadow-rose-600/40 animate-pulse'
                        : 'bg-[#141414] light:bg-[#F3EFE6] hover:bg-[#D4AF37]/20 text-gray-300 light:text-gray-700 hover:text-[#D4AF37] border-[#2A2A2A] light:border-[#E5DFD5]'
                    }`}
                    title={
                      !hasSkill('voice_listen')
                        ? "🔒 Saisie Vocale verrouillée"
                        : isListening
                        ? "Arrêter l'écoute vocale"
                        : "Parler à Raphaël (reconnaissance vocale en français)"
                    }
                  >
                    {!hasSkill('voice_listen') ? (
                      <Lock className="w-5 h-5 text-gray-500" />
                    ) : isListening ? (
                      <MicOff className="w-5 h-5 text-white" />
                    ) : (
                      <Mic className="w-5 h-5 text-[#D4AF37] light:text-[#8C7322]" />
                    )}
                  </button>
                )}

                <button
                  type="submit"
                  disabled={!inputQuery.trim() || isTyping}
                  className="p-3.5 rounded-2xl bg-[#D4AF37] hover:bg-[#F3C649] text-black font-extrabold shadow-md shadow-[#D4AF37]/20 transition-all disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 flex items-center justify-center shrink-0 min-w-[48px] min-h-[48px]"
                  title="Envoyer le message"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            )}
          </footer>
        </>
      )}

    </div>
  );
};

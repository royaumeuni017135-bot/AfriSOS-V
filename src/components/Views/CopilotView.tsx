import React, { useState, useEffect, useRef } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../../config/firebase';
import { 
  Bot, 
  Send, 
  Sparkles, 
  ArrowLeft, 
  RefreshCw, 
  Trash2, 
  ShieldCheck, 
  AlertTriangle, 
  Crown, 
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
  Square,
  Play,
  Settings,
  Paperclip,
  ShoppingBag,
  Wrench,
  X,
  Copy,
  Check,
  ClipboardPaste,
  Zap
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
import { PublicationService } from '../../services/PublicationService';
import { calculateGeneralRisk } from '../../services/IntelligenceService';
import { isMockIncident } from '../../repositories/IncidentRepository';
import { useAuth } from '../../context/AuthContext';
import { getStyleItem } from '../../shared/styleShop';
import { RaphaelVoiceShelf } from '../Copilot/RaphaelVoiceShelf';
import { useSubFeature, useModuleRegistry } from '../../context/ModuleRegistryContext';
import { AndroidBackButton } from '../Navigation/AndroidBackButton';
import { PageHeader } from '../Navigation/PageHeader';
import { MangaSkillTreeView } from '../Copilot/MangaSkillTreeView';
import { RaphaelSkillShopModal } from '../Copilot/RaphaelSkillShopModal';
import { RaphaelVitrineModal } from '../Copilot/RaphaelVitrineModal';
import { RaphaelChatAvatar, RaphaelHeaderIcon, UserChatAvatar, useRaphaelVitrine } from '../Copilot/ChatAvatars';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { BugReportView } from './BugReportView';
import { SuggestionView } from './SuggestionView';
import {
  executeRegisteredCopilotAction,
  MODULE_UNAVAILABLE_MESSAGE,
  PrefillReportDraftParams,
  MapFocusParams
} from '../../services/copilotActions';
import { ThemeMode } from '../../utils/storage';

/**
 * Détecte si le message de l'utilisateur exprime un bug ou une suggestion :
 * - BUG : bug, bogue, problème, ne marche pas, ne fonctionne pas, plante, erreur, lent, bloqué
 * - SUGGESTION : suggestion, idée, amélioration, il faudrait, je propose, ajouter
 * Si les deux sont présents, BUG prime.
 * Jamais pour une salutation simple.
 */
export const detectFeedbackIntent = (rawText?: string): 'BUG' | 'SUGGESTION' | null => {
  if (!rawText || typeof rawText !== 'string') return null;

  if (CopilotService.isSimpleGreeting(rawText)) {
    return null;
  }

  const normalized = rawText
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  const bugKeywords = [
    'bug',
    'bogue',
    'probleme',
    'ne marche pas',
    'ne fonctionne pas',
    'plante',
    'erreur',
    'lent',
    'bloque'
  ];

  const suggestionKeywords = [
    'suggestion',
    'idee',
    'amelioration',
    'il faudrait',
    'je propose',
    'ajouter'
  ];

  const hasBug = bugKeywords.some(kw => normalized.includes(kw));
  const hasSuggestion = suggestionKeywords.some(kw => normalized.includes(kw));

  if (hasBug) return 'BUG';
  if (hasSuggestion) return 'SUGGESTION';
  return null;
};

interface CopilotViewProps {
  incidents: Incident[];
  selectedCity: CityPreset;
  onBack: () => void;
  onNavigateToTab?: (tab: MainTab, mapFocus?: MapFocusParams) => void;
  onOpenSOS?: () => void;
  onOpenSecondaryView?: (view: any) => void;
  onSelectTheme?: (theme: ThemeMode) => void;
  onPrefillReportDraft?: (draft: PrefillReportDraftParams) => void;
  initialQuery?: string;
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
  onOpenSecondaryView,
  onSelectTheme,
  onPrefillReportDraft,
  initialQuery
}) => {
  const { user, firebaseUser, raphaelConfig } = useAuth();
  const { keyboardInset } = useKeyboardInset();
  const { getModule, isModuleOperationalForCitizen, isModuleVisible, isSuperFounder } = useModuleRegistry();
  const [actionToast, setActionToast] = useState<string | null>(null);
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const showActionToast = (msg: string) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setActionToast(msg);
    toastTimeoutRef.current = setTimeout(() => {
      setActionToast(null);
    }, 3200);
  };

  const raphaelSkillsMod = getModule('raphael_skills');
  const skillsMode: 'ACTIVE' | 'COMING_SOON' | 'MAINTENANCE' | 'HIDDEN' =
    (raphaelSkillsMod?.mode as any) || (raphaelSkillsMod?.status as any) || 'COMING_SOON';

  const userEmail = (firebaseUser?.email || user?.email || '').toLowerCase().trim();
  const vitrineWelcome = useRaphaelVitrine().welcome.trim();
  const isFounderUser = isSuperFounder || PublicationService.isFounder(userEmail, user) || user?.role === 'FOUNDER' || (user as any)?.isFounder === true;

  // Sub-feature hooks
  const chatSub = useSubFeature('copilot_chat');
  const skillsSub = useSubFeature('copilot_skills');
  const analysisSub = useSubFeature('copilot_analysis');
  const tripSub = useSubFeature('copilot_trip');
  const intelSub = useSubFeature('copilot_intel');
  // Interrupteur séparé de la boutique (éteint par défaut) : le Fondateur la voit toujours
  const shopSub = useSubFeature('raphael_shop');
  const isShopAvailable = isFounderUser || (shopSub.visible && shopSub.active && Boolean(shopSub.module));

  const [isShopModalOpen, setIsShopModalOpen] = useState<boolean>(false);

  // Visibilité de l'onglet Compétences & Évolution
  // Le Fondateur voit TOUJOURS l'onglet. Les citoyens ne le voient que si mode !== 'HIDDEN' et skillsSub.visible.
  const isSkillsTabVisible = isFounderUser || (skillsMode !== 'HIDDEN' && skillsSub.visible);

  const [activeSubTab, setActiveSubTab] = useState<'chat' | 'progression'>('chat');

  // Sync active sub-tab based on sub-feature visibility
  useEffect(() => {
    if (!chatSub.visible && activeSubTab === 'chat' && isSkillsTabVisible) {
      setActiveSubTab('progression');
    } else if (!isSkillsTabVisible && activeSubTab === 'progression' && chatSub.visible) {
      setActiveSubTab('chat');
    }
  }, [chatSub.visible, isSkillsTabVisible, activeSubTab]);

  // Si citoyen et mode non ACTIVE, interdire l'ouverture de la boutique
  useEffect(() => {
    if (!isFounderUser && (skillsMode !== 'ACTIVE' || !isShopAvailable) && isShopModalOpen) {
      setIsShopModalOpen(false);
    }
  }, [isFounderUser, skillsMode, isShopModalOpen, isShopAvailable]);

  const [isVitrineOpen, setIsVitrineOpen] = useState(false);
  const [progress, setProgress] = useState<RaphaelProgress | null>(null);
  const [skillNodes, setSkillNodes] = useState<RaphaelSkillNode[]>([]);
  const [isLoadingProgress, setIsLoadingProgress] = useState(true);

  const hasSkill = (id: string) => {
    if (!progress) return true; // Default to accessible while loading to prevent UI flickering
    return progress.skills[id] === true;
  };

  // Les boutons liés à une compétence disparaissent quand la compétence n'est pas utilisable
  // (page Compétences désactivée, compétence non débloquée ou pas encore disponible). Le Fondateur garde tout.
  const canUseSkill = (id: string) => {
    if (isFounderUser) return true;
    if (skillsMode !== 'ACTIVE') return false;
    if (!hasSkill(id)) return false;
    const node = skillNodes.find((n) => n.id === id);
    return !node || node.enabled !== false;
  };
  const [showToolsMenu, setShowToolsMenu] = useState<boolean>(false);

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
  const [isPendingSecurityQuery, setIsPendingSecurityQuery] = useState<boolean>(false);
  const [showWakingServerMessage, setShowWakingServerMessage] = useState<boolean>(false);
  const [inputQuery, setInputQuery] = useState<string>('');
  const [lastError, setLastError] = useState<string | null>(null);
  const [lastSyncTime, setLastSyncTime] = useState<string>(
    new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  );

  // État de la fenêtre modale de feedback (bug ou suggestion détecté)
  const [feedbackModal, setFeedbackModal] = useState<{
    isOpen: boolean;
    type: 'BUG' | 'SUGGESTION';
    initialDescription: string;
    messageId?: string;
  } | null>(null);

  const [submittedFeedbackMessageIds, setSubmittedFeedbackMessageIds] = useState<Record<string, boolean>>({});
  const [hasJustSubmittedFeedback, setHasJustSubmittedFeedback] = useState<string | null>(null);

  // --- CONTRÔLE D'ABORT ET ÉTATS DU FLUX IA ---
  const abortControllerRef = useRef<AbortController | null>(null);
  const isVoiceModeRef = useRef<boolean>(false);
  // --- MODE LIVE (conversation vocale continue) + messages visibles pour micro / photo ---
  const [isLive, setIsLive] = useState<boolean>(false);
  const isLiveRef = useRef<boolean>(false);
  const isListeningRef = useRef<boolean>(false);
  const toggleListeningRef = useRef<() => void>(() => {});
  const rearmPendingRef = useRef<boolean>(false);
  const rearmLive = (delay: number) => {
    if (!isLiveRef.current || rearmPendingRef.current) return;
    rearmPendingRef.current = true;
    setTimeout(() => {
      rearmPendingRef.current = false;
      if (isLiveRef.current && !isListeningRef.current && !isTypingRef.current) toggleListeningRef.current();
    }, delay);
  };
  const isTypingRef = useRef<boolean>(false);
  // --- COUPER À LA VOIX (mode Live, interrupteur Fondateur « copilot_live_bargein », éteint par défaut) ---
  // Pendant que Raphaël parle, on mesure le volume du micro (annulation d'écho activée).
  // Il ne se coupe que si le son dépasse nettement le niveau de sa propre voix, de façon continue.
  const bargeInEnabledRef = useRef<boolean>(false);
  bargeInEnabledRef.current = getModule('copilot_live_bargein')?.status === 'ACTIVE';
  const bargeStreamRef = useRef<MediaStream | null>(null);
  const bargeCtxRef = useRef<AudioContext | null>(null);
  const bargeTimerRef = useRef<any>(null);
  const bargeWantedRef = useRef<boolean>(false);
  const bargeDeniedRef = useRef<boolean>(false);
  const stopBargeInMonitor = () => {
    bargeWantedRef.current = false;
    if (bargeTimerRef.current) { clearInterval(bargeTimerRef.current); bargeTimerRef.current = null; }
    try { bargeStreamRef.current?.getTracks().forEach(t => t.stop()); } catch {}
    bargeStreamRef.current = null;
    try { bargeCtxRef.current?.close(); } catch {}
    bargeCtxRef.current = null;
  };
  const startBargeInMonitor = async () => {
    if (!bargeInEnabledRef.current || !isLiveRef.current || bargeDeniedRef.current) return;
    if (bargeWantedRef.current) return;
    bargeWantedRef.current = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false }
      });
      // La lecture s'est peut-être déjà arrêtée pendant l'ouverture du micro : on le libère aussitôt
      if (!bargeWantedRef.current || !isLiveRef.current) { stream.getTracks().forEach(t => t.stop()); return; }
      const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) { stream.getTracks().forEach(t => t.stop()); bargeWantedRef.current = false; return; }
      const ctx: AudioContext = new Ctx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(analyser);
      bargeStreamRef.current = stream;
      bargeCtxRef.current = ctx;
      const buf = new Float32Array(analyser.fftSize);
      const startedAt = Date.now();
      let baseline = 0;
      let loud = 0;
      bargeTimerRef.current = setInterval(() => {
        analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length);
        // 1) Pendant les 0,8 premières secondes : on mesure l'écho de la propre voix de Raphaël (référence)
        if (Date.now() - startedAt < 800) { baseline = Math.max(baseline, rms); return; }
        // 2) Ensuite : il faut un son bien plus fort que cette référence, pendant au moins 0,3 s de suite
        const threshold = Math.max(0.08, baseline * 2.5);
        loud = rms > threshold ? loud + 1 : Math.max(0, loud - 1);
        if (loud >= 6) {
          stopBargeInMonitor();
          stopSpeaking();
          isSpeakingCancelledRef.current = false;
          rearmLive(250);
        }
      }, 50);
    } catch {
      // Micro refusé ou indisponible : on n'insiste pas pendant cette session
      bargeDeniedRef.current = true;
      bargeWantedRef.current = false;
    }
  };
  // Dernière phrase prononcée par Raphaël : sert à ignorer l'écho du haut-parleur capté par le micro en mode Live
  const lastSpokenRef = useRef<string>('');
  const normalizeSpeech = (t: string) => t.toLowerCase().replace(/[^a-z0-9à-ÿ ]/g, ' ').replace(/\s+/g, ' ').trim();
  const [chatNotice, setChatNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<any>(null);
  const showNotice = (msg: string) => {
    setChatNotice(msg);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setChatNotice(null), 7000);
  };

  // --- RECONNAISSANCE VOCALE (Web Speech API - SpeechRecognition) ---
  const [isListening, setIsListening] = useState<boolean>(false);
  const [isVoiceMode, setIsVoiceMode] = useState<boolean>(false);
  const recognitionRef = useRef<any>(null);
  const baseQueryRef = useRef<string>('');
  const silenceTimerRef = useRef<any>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const latestQueryRef = useRef<string>('');
  const shouldAutoSendVoiceRef = useRef<boolean>(false);
  const isSpeechRecognitionSupported = typeof window !== 'undefined' && Boolean(
    (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
  );

  // --- SYNTHÈSE VOCALE (Web Speech API - SpeechSynthesis) ---
  const isSpeechSynthesisSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const [playingMessageId, setPlayingMessageId] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [autoSpeechEnabled, setAutoSpeechEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('afrisos_copilot_auto_speech') === 'true';
    } catch {
      return false;
    }
  });

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceName, setSelectedVoiceName] = useState<string>(() => {
    try {
      return localStorage.getItem('afrisos_copilot_voice_name') || '';
    } catch {
      return '';
    }
  });

  // --- COPIE DE MESSAGE & PRESSE-PAPIERS DU CHAMP DE SAISIE (Appui long Coller / Copier) ---
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const copyTimeoutRef = useRef<any>(null);
  const COPILOT_CLIPBOARD_KEY = 'afrisos_copilot_clipboard_buffer';
  const lastCopiedTextRef = useRef<string>('');
  const [showComposerClipboardMenu, setShowComposerClipboardMenu] = useState<boolean>(false);
  const [composerCopiedFeedback, setComposerCopiedFeedback] = useState<boolean>(false);
  const composerLongPressTimerRef = useRef<any>(null);
  const composerTouchStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const composerMenuContainerRef = useRef<HTMLDivElement>(null);

  const saveToClipboardBuffer = (text: string) => {
    if (!text) return;
    lastCopiedTextRef.current = text;
    try {
      localStorage.setItem(COPILOT_CLIPBOARD_KEY, text);
    } catch {}
  };

  const writeTextToClipboard = async (text: string): Promise<boolean> => {
    if (!text) return false;
    saveToClipboardBuffer(text);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {}
    try {
      const textArea = document.createElement('textarea');
      textArea.value = text;
      textArea.style.position = 'fixed';
      textArea.style.left = '-999999px';
      textArea.style.top = '-999999px';
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      document.execCommand('copy');
      textArea.remove();
      return true;
    } catch (err) {
      console.error('[CopilotView] Fallback copy error:', err);
      return false;
    }
  };

  const handleCopyMessage = async (messageId: string, text: string) => {
    try {
      await writeTextToClipboard(text);

      setCopiedMessageId(messageId);
      if (copyTimeoutRef.current) {
        clearTimeout(copyTimeoutRef.current);
      }
      copyTimeoutRef.current = setTimeout(() => {
        setCopiedMessageId(null);
      }, 2000);
    } catch (err) {
      console.error('[CopilotView] Failed to copy message:', err);
    }
  };

  // Capture globale des événements copy/cut pour alimenter le presse-papiers interne de secours
  useEffect(() => {
    try {
      const savedClip = localStorage.getItem(COPILOT_CLIPBOARD_KEY);
      if (savedClip) {
        lastCopiedTextRef.current = savedClip;
      }
    } catch {}

    const handleGlobalCopyOrCut = () => {
      try {
        const activeEl = document.activeElement;
        if (
          activeEl &&
          (activeEl instanceof HTMLTextAreaElement || activeEl instanceof HTMLInputElement) &&
          typeof activeEl.selectionStart === 'number' &&
          typeof activeEl.selectionEnd === 'number' &&
          activeEl.selectionStart !== activeEl.selectionEnd
        ) {
          const selected = activeEl.value.slice(activeEl.selectionStart, activeEl.selectionEnd);
          if (selected) saveToClipboardBuffer(selected);
          return;
        }
        const selection = window.getSelection()?.toString();
        if (selection) {
          saveToClipboardBuffer(selection);
        }
      } catch {}
    };

    document.addEventListener('copy', handleGlobalCopyOrCut);
    document.addEventListener('cut', handleGlobalCopyOrCut);
    return () => {
      document.removeEventListener('copy', handleGlobalCopyOrCut);
      document.removeEventListener('cut', handleGlobalCopyOrCut);
    };
  }, []);

  // Fermeture du menu contextuel Coller/Copier lors d'un clic/toucher à l'extérieur
  useEffect(() => {
    if (!showComposerClipboardMenu) return;
    const handlePointerDownOutside = (e: MouseEvent | TouchEvent) => {
      if (
        composerMenuContainerRef.current &&
        !composerMenuContainerRef.current.contains(e.target as Node)
      ) {
        setShowComposerClipboardMenu(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDownOutside);
    document.addEventListener('touchstart', handlePointerDownOutside);
    return () => {
      document.removeEventListener('mousedown', handlePointerDownOutside);
      document.removeEventListener('touchstart', handlePointerDownOutside);
    };
  }, [showComposerClipboardMenu]);

  const clearComposerLongPressTimer = () => {
    if (composerLongPressTimerRef.current) {
      clearTimeout(composerLongPressTimerRef.current);
      composerLongPressTimerRef.current = null;
    }
  };

  const startComposerLongPress = (clientX?: number, clientY?: number) => {
    if (isTyping) return;
    clearComposerLongPressTimer();
    if (typeof clientX === 'number' && typeof clientY === 'number') {
      composerTouchStartPosRef.current = { x: clientX, y: clientY };
    } else {
      composerTouchStartPosRef.current = null;
    }
    composerLongPressTimerRef.current = setTimeout(() => {
      setShowComposerClipboardMenu(true);
    }, 420);
  };

  const handleComposerTouchMove = (e: React.TouchEvent<HTMLTextAreaElement>) => {
    if (!composerTouchStartPosRef.current || !e.touches[0]) return;
    const dx = Math.abs(e.touches[0].clientX - composerTouchStartPosRef.current.x);
    const dy = Math.abs(e.touches[0].clientY - composerTouchStartPosRef.current.y);
    if (dx > 12 || dy > 12) {
      clearComposerLongPressTimer();
    }
  };

  const handlePasteIntoComposer = async () => {
    let textToPaste = '';
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        textToPaste = await navigator.clipboard.readText();
      }
    } catch {
      // Permission refusée ou environnement restreint : repli sur le tampon interne
    }

    if (!textToPaste) {
      textToPaste = lastCopiedTextRef.current;
      if (!textToPaste) {
        try {
          textToPaste = localStorage.getItem(COPILOT_CLIPBOARD_KEY) || '';
        } catch {}
      }
    } else {
      saveToClipboardBuffer(textToPaste);
    }

    if (!textToPaste) {
      showActionToast('Presse-papiers vide — copiez d’abord un texte.');
      setShowComposerClipboardMenu(false);
      return;
    }

    const textarea = textareaRef.current;
    const currentVal = inputQuery;
    const start = textarea && typeof textarea.selectionStart === 'number' ? textarea.selectionStart : currentVal.length;
    const end = textarea && typeof textarea.selectionEnd === 'number' ? textarea.selectionEnd : currentVal.length;

    const nextValue = currentVal.slice(0, start) + textToPaste + currentVal.slice(end);
    setInputQuery(nextValue);
    latestQueryRef.current = nextValue;
    setShowComposerClipboardMenu(false);
    showActionToast('Texte collé');

    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        const cursorPos = start + textToPaste.length;
        try {
          textareaRef.current.setSelectionRange(cursorPos, cursorPos);
        } catch {}
      }
    }, 20);
  };

  const handleCopyFromComposer = async () => {
    const textarea = textareaRef.current;
    let textToCopy = inputQuery;

    if (
      textarea &&
      typeof textarea.selectionStart === 'number' &&
      typeof textarea.selectionEnd === 'number' &&
      textarea.selectionStart !== textarea.selectionEnd
    ) {
      const selectedPart = inputQuery.slice(textarea.selectionStart, textarea.selectionEnd);
      if (selectedPart.trim().length > 0) {
        textToCopy = selectedPart;
      }
    }

    if (!textToCopy.trim()) {
      showActionToast('Aucun texte à copier dans le champ.');
      setShowComposerClipboardMenu(false);
      return;
    }

    await writeTextToClipboard(textToCopy);
    setComposerCopiedFeedback(true);
    showActionToast('Texte copié dans le presse-papiers');
    setTimeout(() => {
      setComposerCopiedFeedback(false);
      setShowComposerClipboardMenu(false);
    }, 900);
  };

  const [showVoiceSettingsModal, setShowVoiceSettingsModal] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(() => {
    try {
      return parseFloat(localStorage.getItem('afrisos_copilot_playback_speed') || '1');
    } catch {
      return 1;
    }
  });
  const [voicePitch, setVoicePitch] = useState<number>(() => {
    try {
      return parseFloat(localStorage.getItem('afrisos_copilot_voice_pitch') || '1');
    } catch {
      return 1;
    }
  });
  const [voiceVolume, setVoiceVolume] = useState<number>(() => {
    try {
      const v = parseFloat(localStorage.getItem('afrisos_copilot_voice_volume') || '1');
      return Number.isFinite(v) ? Math.max(0.2, Math.min(1, v)) : 1;
    } catch {
      return 1;
    }
  });
  const [attachedImage, setAttachedImage] = useState<{ base64: string; mimeType: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    // Permet de re-choisir la même photo plus tard
    const resetInput = () => { try { input.value = ''; } catch {} };

    if (!file.type.startsWith('image/')) {
      showNotice("Pour l'instant, Raphaël analyse seulement les photos (pas les vidéos ni les documents).");
      resetInput();
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => { showNotice("Impossible de lire cette photo. Essaie-en une autre."); resetInput(); };
    reader.onload = (event) => {
      const img = new Image();
      img.onerror = () => { showNotice("Cette photo n'a pas pu être ouverte. Essaie-en une autre."); resetInput(); };
      img.onload = () => {
        try {
          // Compression progressive : le serveur n'accepte pas les envois trop lourds (1 Mo au total)
          const attempts: Array<[number, number]> = [[1024, 0.85], [800, 0.7], [640, 0.6], [480, 0.5]];
          let dataUrl = '';
          for (const [maxDim, quality] of attempts) {
            let width = img.width;
            let height = img.height;
            if (width > maxDim || height > maxDim) {
              if (width > height) { height = Math.round((height * maxDim) / width); width = maxDim; }
              else { width = Math.round((width * maxDim) / height); height = maxDim; }
            }
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            canvas.getContext('2d')?.drawImage(img, 0, 0, width, height);
            dataUrl = canvas.toDataURL('image/jpeg', quality);
            if (dataUrl.length < 450000) break;
          }
          setAttachedImage({ base64: dataUrl, mimeType: 'image/jpeg' });
        } catch {
          showNotice("Cette photo n'a pas pu être préparée. Essaie-en une autre.");
        }
        resetInput();
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const speechQueueRef = useRef<{ text: string; delay: number; hasEmphasis: boolean }[]>([]);
  const currentQueueIndexRef = useRef<number>(0);
  const speechTimeoutRef = useRef<any>(null);
  const isSpeakingCancelledRef = useRef<boolean>(false);

  const splitTextIntoSegments = (text: string): { text: string; delay: number; hasEmphasis: boolean }[] => {
    if (!text) return [];

    const sentenceParts = text.split(/([.!?;\n]+)/);
    const segments: { text: string; delay: number; hasEmphasis: boolean }[] = [];

    let currentSentence = '';
    for (const part of sentenceParts) {
      if (!part) continue;

      if (/^[.!?;\n]+$/.test(part)) {
        currentSentence += part;
        if (currentSentence.trim()) {
          const hasEmphasis = currentSentence.includes('**') || currentSentence.includes('*');
          const cleanSentence = cleanTextForSpeech(currentSentence);

          if (cleanSentence) {
            const subParts = cleanSentence.split(/([,:]+)/);
            let currentSub = '';

            for (const sub of subParts) {
              if (!sub) continue;

              if (/^[,:]+$/.test(sub)) {
                currentSub += sub;
                const cleanSub = cleanTextForSpeech(currentSub);
                if (cleanSub) {
                  segments.push({
                    text: cleanSub,
                    delay: 110,
                    hasEmphasis
                  });
                }
                currentSub = '';
              } else {
                const cleanSub = cleanTextForSpeech(currentSub);
                if (cleanSub) {
                  segments.push({
                    text: cleanSub,
                    delay: 220,
                    hasEmphasis
                  });
                }
                currentSub = sub;
              }
            }

            const cleanSubLeftover = cleanTextForSpeech(currentSub);
            if (cleanSubLeftover) {
              segments.push({
                text: cleanSubLeftover,
                delay: 220,
                hasEmphasis
              });
            }
          }
          currentSentence = '';
        }
      } else {
        currentSentence += part;
      }
    }

    if (currentSentence.trim()) {
      const hasEmphasis = currentSentence.includes('**') || currentSentence.includes('*');
      const cleanSentence = cleanTextForSpeech(currentSentence);
      if (cleanSentence) {
        segments.push({
          text: cleanSentence,
          delay: 220,
          hasEmphasis
        });
      }
    }

    return segments.filter(s => s.text.trim().length > 0);
  };

  // Helper pour nettoyer le texte avant lecture vocale fluide et naturelle
  const cleanTextForSpeech = (rawText: string): string => {
    if (!rawText) return '';
    return rawText
      .replace(/AfriSOS/gi, 'Afri SOS')
      // 1. Nettoyage ciblé du Markdown (astérisques, dièses, tildes, underscores, liens, puces)
      .replace(/(\*\*|\*|_|~~|`)/g, '')
      .replace(/#+\s*/g, '')
      .replace(/^[•\-\*]\s+/gm, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      // 2. Suppression complète des emojis unicode
      .replace(/[\u{1F300}-\u{1F6FF}\u{1F900}-\u{1F9FF}\u{1F600}-\u{1F64F}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}]/gu, '')
      // 3. Normalisation des virgules, points-virgules, sauts de ligne et espaces
      .replace(/[,;:]+/g, ', ')
      .replace(/[\r\n]+/g, '. ')
      .replace(/\.\s*\./g, '.')
      .replace(/\s+/g, ' ')
      .trim();
  };

  useEffect(() => {
    if (!isSpeechSynthesisSupported) return;

    const updateVoices = () => {
      const allVoices = window.speechSynthesis.getVoices();
      const fr = allVoices.filter(v => v.lang && v.lang.toLowerCase().startsWith('fr'));
      
      const dedupMap = new Map<string, SpeechSynthesisVoice>();
      for (const voice of fr) {
        const existing = dedupMap.get(voice.name);
        if (!existing) {
          dedupMap.set(voice.name, voice);
        } else {
          const isExistingFrFR = existing.lang.toLowerCase() === 'fr-fr';
          const isNewFrFR = voice.lang.toLowerCase() === 'fr-fr';
          if (!isExistingFrFR && isNewFrFR) {
            dedupMap.set(voice.name, voice);
          }
        }
      }
      
      const voiceQuality = (v: SpeechSynthesisVoice) => {
        const n = v.name.toLowerCase();
        let score = 0;
        if (n.includes('neural') || n.includes('natural')) score += 50;
        if (n.includes('online')) score += 20;
        if (n.includes('premium') || n.includes('enhanced') || n.includes('siri')) score += 40;
        if (n.includes('google')) score += 30;
        if (v.lang.toLowerCase() === 'fr-fr') score += 5;
        if (v.localService === false) score += 5;
        return score;
      };
      const sortedVoices = Array.from(dedupMap.values()).sort((a, b) => voiceQuality(b) - voiceQuality(a));
      setVoices(sortedVoices);

      // Si aucune voix n'a encore été sélectionnée par l'utilisateur, pré-sélectionner la meilleure voix naturelle francophone disponible
      if (!selectedVoiceName && sortedVoices.length > 0) {
        const bestDefault = sortedVoices[0];
        if (bestDefault) {
          setSelectedVoiceName(bestDefault.name);
        }
      }
    };

    updateVoices();
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.onvoiceschanged = updateVoices;
    }
    return () => {
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.onvoiceschanged = null;
      }
    };
  }, [isSpeechSynthesisSupported, selectedVoiceName]);

  const testVoice = (voiceName: string) => {
    if (!isSpeechSynthesisSupported) return;
    try {
      window.speechSynthesis.cancel();
      const testText = cleanTextForSpeech("Bonjour, je suis Raphaël AI, votre assistant d'intelligence territoriale.");
      const testUtterance = new SpeechSynthesisUtterance(testText);
      testUtterance.lang = 'fr-FR';
      const equippedVoice = getStyleItem((user as any)?.styleVoice);
      testUtterance.rate = Math.max(0.6, Math.min(1.8, equippedVoice?.rate ?? (playbackSpeed || 1.0)));
      testUtterance.pitch = Math.max(0.4, Math.min(1.8, equippedVoice?.pitch ?? (voicePitch || 1.0)));
      testUtterance.volume = voiceVolume;

      const allVoices = window.speechSynthesis.getVoices();
      const voice = allVoices.find(v => v.name === voiceName);
      if (voice) {
        testUtterance.voice = voice;
      } else {
        const anyFr = allVoices.find(v => v.lang && v.lang.toLowerCase().startsWith('fr'));
        if (anyFr) testUtterance.voice = anyFr;
      }
      window.speechSynthesis.speak(testUtterance);
    } catch (e) {
      console.warn('[Copilot Test Voice] Speech synthesis test failed:', e);
    }
  };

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

  const stopSpeaking = () => {
    stopBargeInMonitor();
    if (!isSpeechSynthesisSupported) return;
    isSpeakingCancelledRef.current = true;
    if (speechTimeoutRef.current) {
      clearTimeout(speechTimeoutRef.current);
      speechTimeoutRef.current = null;
    }
    try {
      window.speechSynthesis.cancel();
    } catch {}
    speechQueueRef.current = [];
    currentQueueIndexRef.current = 0;
    setPlayingMessageId(null);
    setIsSpeaking(false);
  };

  const playNextSegment = (messageId: string) => {
    if (isSpeakingCancelledRef.current || !isSpeechSynthesisSupported) {
      setIsSpeaking(false);
      return;
    }

    const queue = speechQueueRef.current;
    const index = currentQueueIndexRef.current;

    if (index >= queue.length) {
      setPlayingMessageId(null);
      setIsSpeaking(false);
      stopBargeInMonitor();
      if (isLiveRef.current && !isSpeakingCancelledRef.current) {
        rearmLive(400);
      }
      return;
    }

    const segment = queue[index];
    try {
      const cleaned = cleanTextForSpeech(segment.text);
      if (!cleaned) {
        currentQueueIndexRef.current++;
        playNextSegment(messageId);
        return;
      }

      const utterance = new SpeechSynthesisUtterance(cleaned);
      utterance.lang = 'fr-FR';

      // Application exacte des paramètres de vitesse (rate) et de tonalité (pitch) stockés dans la configuration locale
      // Voix achetée dans la Boutique de style : elle remplace les réglages manuels tant qu'elle est équipée
      const styleVoice = getStyleItem((user as any)?.styleVoice);
      utterance.rate = Math.max(0.6, Math.min(1.8, styleVoice?.rate ?? (playbackSpeed || 1.0)));
      utterance.pitch = Math.max(0.4, Math.min(1.8, styleVoice?.pitch ?? (voicePitch || 1.0)));
      utterance.volume = voiceVolume;

      const voices = window.speechSynthesis.getVoices();
      let chosenVoice: SpeechSynthesisVoice | undefined = undefined;

      if (selectedVoiceName) {
        chosenVoice = voices.find(v => v.name === selectedVoiceName);
      }

      if (!chosenVoice) {
        chosenVoice = voices.find(v => v.lang && v.lang.startsWith('fr') && (
          v.name.includes('Natural') || 
          v.name.includes('Google') || 
          v.name.includes('Neural') || 
          v.name.includes('Henri') || 
          v.name.includes('Thomas') || 
          v.name.includes('Amelie') || 
          v.name.includes('Audrey') ||
          v.name.includes('French')
        ));
      }

      if (!chosenVoice) {
        chosenVoice = voices.find(v => v.lang && v.lang.startsWith('fr'));
      }

      if (chosenVoice) {
        utterance.voice = chosenVoice;
      }

      utterance.onstart = () => {
        setPlayingMessageId(messageId);
        setIsSpeaking(true);
        if (isLiveRef.current) void startBargeInMonitor();
      };

      utterance.onend = () => {
        if (isSpeakingCancelledRef.current) return;
        currentQueueIndexRef.current++;
        // Pause courte de 100ms entre phrases pour une dictée fluide et naturelle
        if (currentQueueIndexRef.current < queue.length) {
          speechTimeoutRef.current = setTimeout(() => {
            playNextSegment(messageId);
          }, 100);
        } else {
          // Fin de la lecture audio globale de Raphaël
          setPlayingMessageId(null);
          setIsSpeaking(false);

          stopBargeInMonitor();
          // Réarmement automatique de la capture vocale "Live" si le mode vocal est actif
          if ((isVoiceModeRef.current || isLiveRef.current) && isSpeechRecognitionSupported && !isListeningRef.current) {
            if (isLiveRef.current) rearmLive(300);
            else speechTimeoutRef.current = setTimeout(() => {
              if (!isListeningRef.current) toggleListeningRef.current();
            }, 300);
          }
        }
      };

      utterance.onerror = (err) => {
        console.warn('[Copilot SpeechSynthesis] Erreur segment:', err);
        if ((err as any)?.error === 'not-allowed') {
          showNotice("Le son est bloqué par ton téléphone. Touche l'écran puis réessaie, et vérifie que le volume média n'est pas à zéro.");
        }
        currentQueueIndexRef.current++;
        playNextSegment(messageId);
      };

      window.speechSynthesis.speak(utterance);
    } catch (e) {
      console.warn('[Copilot SpeechSynthesis] Échec de synthèse du segment:', e);
      setPlayingMessageId(null);
      setIsSpeaking(false);
    }
  };

  const speakMessage = (messageId: string, rawText: string) => {
    if (!isSpeechSynthesisSupported) return;

    if (playingMessageId === messageId) {
      stopSpeaking();
      return;
    }

    // Protection contre les erreurs audio : ignorer les textes invalides ou les JSONs d'erreur bruts
    if (!rawText || !rawText.trim()) return;
    const trimmed = rawText.trim();
    if (trimmed.startsWith('{') && (trimmed.includes('"error"') || trimmed.includes('"code"'))) {
      console.warn('[Copilot SpeechSynthesis] Ignoré : message d\'erreur JSON brut.');
      return;
    }

    stopSpeaking();
    isSpeakingCancelledRef.current = false;
    lastSpokenRef.current = normalizeSpeech(rawText);

    const segments = splitTextIntoSegments(rawText);
    if (segments.length === 0) return;

    speechQueueRef.current = segments;
    currentQueueIndexRef.current = 0;

    playNextSegment(messageId);
  };

  // Déclencher ou arrêter la dictée vocale
  const unlockSpeech = () => {
    // Certains téléphones bloquent la voix tant qu'elle n'a pas été « réveillée » par un geste de l'utilisateur
    try {
      if (isSpeechSynthesisSupported) {
        const u = new SpeechSynthesisUtterance(' ');
        u.volume = 0;
        window.speechSynthesis.speak(u);
      }
    } catch {}
  };

  const toggleListening = () => {
    if (!isSpeechRecognitionSupported) {
      showNotice("La dictée vocale n'est pas disponible sur ce navigateur. Essaie avec Google Chrome.");
      return;
    }
    unlockSpeech();

    // Coupure automatique de la synthèse vocale au clic sur le micro
    stopSpeaking();

    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }

    if (isListening) {
      // Un appui sur le micro pendant l'écoute arrête aussi le mode Live
      isLiveRef.current = false;
      setIsLive(false);
      shouldAutoSendVoiceRef.current = false;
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
      // Repart d'un texte propre : évite de renvoyer l'ancienne phrase si rien n'est capté cette fois
      latestQueryRef.current = baseQueryRef.current;
      isVoiceModeRef.current = true;
      isSpeakingCancelledRef.current = false;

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
          const newQuery = base ? `${base} ${cleanVoice}` : cleanVoice;
          setInputQuery(newQuery);
          latestQueryRef.current = newQuery;
        }

        // Arrêt automatique propre après un silence de 3,2 secondes (au lieu de 1,8 s)
        if (silenceTimerRef.current) {
          clearTimeout(silenceTimerRef.current);
        }
        silenceTimerRef.current = setTimeout(() => {
          if (recognitionRef.current) {
            try {
              recognitionRef.current.stop();
            } catch {}
          }
        }, 3200);
      };

      recognition.onspeechend = () => {
        // Délai de grâce de 3,2 s pour laisser le temps de faire une courte pause sans couper prématurément
        if (!silenceTimerRef.current) {
          silenceTimerRef.current = setTimeout(() => {
            if (recognitionRef.current) {
              try {
                recognitionRef.current.stop();
              } catch {}
            }
          }, 3200);
        }
      };

      recognition.onerror = (event: any) => {
        if (event.error !== 'no-speech') {
          console.warn('[Copilot SpeechRecognition] Erreur de reconnaissance:', event.error);
        }
        const err = event.error;
        if (err === 'not-allowed' || err === 'service-not-allowed') {
          isLiveRef.current = false;
          setIsLive(false);
          showNotice("Le micro est bloqué. Autorise le micro pour AfriSOS dans les réglages de ton téléphone ou du navigateur, puis réessaie.");
        } else if (err === 'audio-capture') {
          isLiveRef.current = false;
          setIsLive(false);
          showNotice("Aucun micro n'a été détecté sur cet appareil.");
        } else if (err === 'network') {
          isLiveRef.current = false;
          setIsLive(false);
          showNotice("La reconnaissance vocale a besoin d'internet. Vérifie ta connexion et réessaie.");
        } else if (err === 'language-not-supported') {
          showNotice("La reconnaissance vocale en français n'est pas disponible sur cet appareil.");
        }
        if (silenceTimerRef.current) {
          clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = null;
        }
        shouldAutoSendVoiceRef.current = false;
        setIsListening(false);
      };

      recognition.onend = () => {
        if (silenceTimerRef.current) {
          clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = null;
        }
        setIsListening(false);
        recognitionRef.current = null;

        // Mode Live : si rien n'a été dit, on réécoute tout de suite (sans envoyer)
        const hadText = Boolean(latestQueryRef.current.trim()) && shouldAutoSendVoiceRef.current;
        if (isLiveRef.current && !hadText) rearmLive(500);

        // Mode Live : si le micro a capté Raphaël lui-même (écho du haut-parleur), on ignore et on réécoute
        if (isLiveRef.current && shouldAutoSendVoiceRef.current) {
          const heard = normalizeSpeech(latestQueryRef.current.slice(baseQueryRef.current.length));
          if (heard.length >= 3 && lastSpokenRef.current.includes(heard)) {
            shouldAutoSendVoiceRef.current = false;
            latestQueryRef.current = baseQueryRef.current;
            setInputQuery(baseQueryRef.current);
            rearmLive(700);
          }
        }

        // Envoi automatique si la dictée s'est terminée naturellement avec un texte transcrit
        if (shouldAutoSendVoiceRef.current) {
          shouldAutoSendVoiceRef.current = false;
          const textToSend = latestQueryRef.current.trim();
          if (textToSend) {
            setIsVoiceMode(true);
            setTimeout(() => {
              handleSend(textToSend, true);
            }, 300);
          }
        }
      };

      recognitionRef.current = recognition;
      shouldAutoSendVoiceRef.current = true;
      recognition.start();
    } catch (err) {
      console.warn('[Copilot SpeechRecognition] Impossible de démarrer la reconnaissance:', err);
      shouldAutoSendVoiceRef.current = false;
      setIsListening(false);
    }
  };

  toggleListeningRef.current = toggleListening;
  useEffect(() => { isListeningRef.current = isListening; }, [isListening]);
  useEffect(() => { isTypingRef.current = isTyping; }, [isTyping]);

  // Bouton « Live » : conversation vocale continue (écoute, envoi, réponse parlée, réécoute)
  const toggleLive = () => {
    if (isLiveRef.current) {
      isLiveRef.current = false;
      setIsLive(false);
      isVoiceModeRef.current = false;
      shouldAutoSendVoiceRef.current = false;
      if (recognitionRef.current) { try { recognitionRef.current.stop(); } catch {} }
      setIsListening(false);
      stopSpeaking();
      return;
    }
    if (!isSpeechRecognitionSupported) {
      showNotice("Le mode Live a besoin de la dictée vocale, indisponible sur ce navigateur. Essaie avec Google Chrome.");
      return;
    }
    unlockSpeech();
    isLiveRef.current = true;
    setIsLive(true);
    showNotice("Mode Live activé : parle, Raphaël te répond à voix haute. Touche Live pour arrêter.");
    if (!isListeningRef.current) toggleListening();
  };

  // Arrêter l'audio et le micro au démontage du composant
  useEffect(() => {
    return () => {
      isLiveRef.current = false;
      stopBargeInMonitor();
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

  // Initialize conversation state and pagination limit
  const [messages, setMessages] = useState<CopilotMessage[]>([]);
  const [messagesLimit, setMessagesLimit] = useState<number>(50);
  const [showClearConfirmModal, setShowClearConfirmModal] = useState<boolean>(false);
  const [isClearingChat, setIsClearingChat] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  useEffect(() => {
    fetchProgress();
  }, [selectedCity.id, messages.length]);

  // Synchronisation en temps réel avec Firestore users/{uid}/raphaelChat/main (comptes connectés) OU localStorage (invités)
  useEffect(() => {
    const userUid = (user?.id && user.id !== 'guest') ? user.id : (firebaseUser?.uid || null);

    if (userUid && db) {
      const localCacheKey = `afrisos_copilot_chat_${userUid}`;
      const importFlagKey = `afrisos_copilot_imported_${userUid}`;

      // 1. Afficher le cache local tout de suite à l'ouverture connectée
      let localUpdatedAt = '';
      try {
        const cachedRaw = localStorage.getItem(localCacheKey);
        if (cachedRaw) {
          const parsedCache = JSON.parse(cachedRaw);
          if (parsedCache && Array.isArray(parsedCache.messages) && parsedCache.messages.length > 0) {
            // Les anciennes réponses « hors ligne » ne doivent pas être rejouées quand on est connecté.
            const keepCached = navigator.onLine === false
              ? parsedCache.messages
              : parsedCache.messages.filter((m: any) => m?.isOfflineResponse !== true);
            setMessages(keepCached);
            localUpdatedAt = parsedCache.updatedAt || '';
          }
        }
      } catch (err) {
        console.warn('[CopilotView] Local cache read warning:', err);
      }

      // 2. À la première ouverture connectée : importer l'historique local sans supprimer le localStorage
      const runLocalImportOnce = async () => {
        try {
          if (localStorage.getItem(importFlagKey)) return;

          const prefix = `afrisos_copilot_messages_v2_${userUid}_`;
          const exactKey = `afrisos_copilot_messages_v2_${userUid}`;
          const rawCollected: any[] = [];

          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && (k.startsWith(prefix) || k === exactKey)) {
              try {
                const val = localStorage.getItem(k);
                if (val) {
                  const parsed = JSON.parse(val);
                  if (Array.isArray(parsed)) {
                    rawCollected.push(...parsed);
                  }
                }
              } catch {}
            }
          }

          if (rawCollected.length > 0 && auth?.currentUser) {
            const seen = new Set<string>();
            const uniqueMsgs: Array<{ id: string; sender: 'user' | 'assistant'; text: string; timestamp: string }> = [];

            for (const m of rawCollected) {
              if (!m || typeof m !== 'object') continue;
              const text = typeof m.text === 'string' ? m.text : '';
              if (!text || text.includes('data:image/')) continue;
              const dedupKey = m.id || `${m.sender}_${text}_${m.timestamp}`;
              if (seen.has(dedupKey)) continue;
              seen.add(dedupKey);

              const sender = m.sender === 'user' ? 'user' : 'assistant';
              const timestamp = typeof m.timestamp === 'string' && !isNaN(new Date(m.timestamp).getTime())
                ? new Date(m.timestamp).toISOString()
                : new Date().toISOString();

              uniqueMsgs.push({
                id: m.id || `imp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
                sender,
                text,
                timestamp
              });
            }

            uniqueMsgs.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
            const finalToImport = uniqueMsgs.slice(-100);

            if (finalToImport.length > 0) {
              const idToken = await auth.currentUser.getIdToken();
              const importRes = await fetch('/api/copilot/history/import', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'Authorization': `Bearer ${idToken}`
                },
                body: JSON.stringify({ messages: finalToImport })
              });

              if (importRes.ok || importRes.status === 409) {
                localStorage.setItem(importFlagKey, 'true');
              }
            } else {
              localStorage.setItem(importFlagKey, 'true');
            }
          } else {
            localStorage.setItem(importFlagKey, 'true');
          }
        } catch (importErr) {
          console.warn('[CopilotView] First-time local import error:', importErr);
        }
      };

      runLocalImportOnce();

      // 3. UN SEUL onSnapshot sur le document serveur users/{uid}/raphaelChat/main
      setIsSyncing(true);
      const chatDocRef = doc(db, 'users', userUid, 'raphaelChat', 'main');

      const unsubscribe = onSnapshot(
        chatDocRef,
        (docSnap) => {
          setIsSyncing(false);
          if (docSnap.exists()) {
            const data = docSnap.data();
            const serverUpdatedAt = data?.updatedAt || '';
            const serverMessages = Array.isArray(data?.messages) ? data.messages : [];

            // Remplace par le document serveur s'il est plus récent
            const isServerNewer = !localUpdatedAt || !serverUpdatedAt || new Date(serverUpdatedAt).getTime() >= new Date(localUpdatedAt).getTime();

            if (isServerNewer && serverMessages.length > 0) {
              const formattedMessages: CopilotMessage[] = serverMessages.map((d: any) => {
                const rawTime = d.timestamp || d.createdAt;
                const formattedTime = rawTime
                  ? (rawTime.length <= 8 && rawTime.includes(':')
                      ? rawTime
                      : new Date(rawTime).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }))
                  : new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

                return {
                  id: d.id || `doc_${Math.random()}`,
                  sender: (d.sender === 'assistant' || d.sender === 'copilot') ? 'copilot' : 'user',
                  text: d.text || '',
                  timestamp: formattedTime,
                  sendStatus: 'sent',
                  isOfflineResponse: false
                };
              });

              // Mettre à jour le cache local
              try {
                localStorage.setItem(localCacheKey, JSON.stringify({
                  messages: formattedMessages,
                  updatedAt: serverUpdatedAt
                }));
                localUpdatedAt = serverUpdatedAt;
              } catch {}

              setMessages((prevMessages) => {
                const sendingTempMsgs = prevMessages.filter((m) => m.sendStatus === 'sending');
                const unsavedTempMsgs = sendingTempMsgs.filter(
                  (temp) => !formattedMessages.some((fs) => fs.id === temp.id || fs.text === temp.text)
                );

                const offlineLocalMsgs = prevMessages.filter((m) => m.isOfflineResponse === true);
                // Connecté : ces réponses locales ne sont plus utiles (sinon elles se recollent en bas à chaque synchro).
                const unsavedOfflineMsgs = navigator.onLine === false
                  ? offlineLocalMsgs.filter((off) => !formattedMessages.some((fs) => fs.id === off.id))
                  : [];

                return [...formattedMessages, ...unsavedOfflineMsgs, ...unsavedTempMsgs];
              });
            }
          } else {
            // Aucun document serveur : si le cache local est vide, afficher le message initial
            setMessages((prev) => {
              if (prev.length > 0) return prev;
              return [
                {
                  id: 'welcome_1',
                  sender: 'copilot',
                  text: `Bonjour ! Je suis **Raphaël**. Comment vas-tu aujourd'hui ? En quoi puis-je t'accompagner ou échanger avec toi ?`,
                  timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
                  sourceType: 'GENERAL_ADVICE',
                  confidenceLevel: 'HIGH',
                  suggestions: [
                    'Que se passe-t-il dans ma zone ?',
                    'Quelles sont les alertes actives ?',
                    'Comment signaler un incident ?'
                  ]
                }
              ];
            });
          }
        },
        (err) => {
          // Sans réseau, continue avec le cache sans écraser les messages
          console.warn('[CopilotView] onSnapshot sync warning (mode cache actif):', err?.message || err);
          setIsSyncing(false);
        }
      );

      return () => {
        unsubscribe();
      };
    } else {
      // Invités : Clé localStorage unique 'afrisos_copilot_history_v1' (les invités restent en local)
      const guestKey = 'afrisos_copilot_history_v1';
      let saved: string | null = null;
      try {
        saved = localStorage.getItem(guestKey);
      } catch {}

      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setMessages(parsed);
            return;
          }
        } catch {}
      }

      setMessages([
        {
          id: 'welcome_1',
          sender: 'copilot',
          text: `Bonjour ! Je suis **Raphaël**. Comment vas-tu aujourd'hui ? En quoi puis-je t'accompagner ou échanger avec toi ?`,
          timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
          sourceType: 'GENERAL_ADVICE',
          confidenceLevel: 'HIGH',
          suggestions: [
            'Que se passe-t-il dans ma zone ?',
            'Quelles sont les alertes actives ?',
            'Comment signaler un incident ?'
          ]
        }
      ]);
    }
  }, [user?.id, firebaseUser?.uid]);

  // Sauvegarde dans localStorage pour les invités OU mise à jour cache local pour les utilisateurs connectés
  useEffect(() => {
    const userUid = (user?.id && user.id !== 'guest') ? user.id : (firebaseUser?.uid || null);
    if (!userUid) {
      if (messages.length > 0) {
        try {
          localStorage.setItem('afrisos_copilot_history_v1', JSON.stringify(messages));
        } catch {}
      }
    } else {
      if (messages.length > 0) {
        try {
          const cacheKey = `afrisos_copilot_chat_${userUid}`;
          const currentRaw = localStorage.getItem(cacheKey);
          let currentUpdatedAt = new Date().toISOString();
          if (currentRaw) {
            try {
              const p = JSON.parse(currentRaw);
              if (p?.updatedAt) currentUpdatedAt = p.updatedAt;
            } catch {}
          }
          localStorage.setItem(cacheKey, JSON.stringify({
            messages,
            updatedAt: currentUpdatedAt
          }));
        } catch {}
      }
    }
  }, [messages, user?.id, firebaseUser?.uid]);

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

    // Handle initial query if provided (e.g. from HomeView summary)
    if (initialQuery) {
      // Delay slightly to ensure messages are loaded/initialized
      const timer = setTimeout(() => {
        handleSend(initialQuery);
      }, 600);
      return () => {
        mounted = false;
        clearTimeout(timer);
      };
    }

    return () => {
      mounted = false;
    };
  }, [selectedCity, initialQuery]);

  // Handle Scroll to detect if user manually scrolled up and trigger older messages pagination
  const handleScroll = () => {
    if (!scrollContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollContainerRef.current;
    // If user is within 80px from bottom, auto-scroll is allowed
    isAutoScrollEnabled.current = scrollHeight - (scrollTop + clientHeight) < 80;

    // Charger les messages plus anciens lorsqu'on défile vers le haut (pagination)
    if (scrollTop < 40 && messages.length >= messagesLimit) {
      setMessagesLimit(prev => prev + 30);
    }
  };

  const scrollToBottom = (force = false) => {
    if (force || isAutoScrollEnabled.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

  useEffect(() => {
    if (keyboardInset > 0) {
      scrollToBottom(true);
    }
  }, [keyboardInset]);

  // Auto-resize textarea dynamiquement au fur et à mesure de la saisie ou de la dictée
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      const nextHeight = Math.max(40, Math.min(textareaRef.current.scrollHeight, 140));
      textareaRef.current.style.height = `${nextHeight}px`;
    }
  }, [inputQuery]);

  // Détecte si la requête posée porte sur un incident ou la sécurité territoriale
  const isSecurityQueryText = (text: string): boolean => {
    const t = text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return (
      t.includes('danger') ||
      t.includes('securite') ||
      t.includes('risque') ||
      t.includes('incident') ||
      t.includes('alerte') ||
      t.includes('accident') ||
      t.includes('itineraire') ||
      t.includes('route') ||
      t.includes('quartier') ||
      t.includes('sos') ||
      t.includes('police') ||
      t.includes('secours') ||
      t.includes('agress') ||
      t.includes('vol') ||
      t.includes('feu') ||
      t.includes('arme') ||
      t.includes('braqu') ||
      t.includes('sentinelle')
    );
  };

  // Timer de réveil serveur (8 secondes) pendant l'attente d'une réponse
  useEffect(() => {
    let timer: NodeJS.Timeout | null = null;
    if (isTyping) {
      setShowWakingServerMessage(false);
      timer = setTimeout(() => {
        setShowWakingServerMessage(true);
      }, 8000);
    } else {
      setShowWakingServerMessage(false);
    }
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [isTyping]);

  // Fonction d'arrêt d'urgence : Couper la parole et annuler la génération
  const stopGeneration = () => {
    // 1. Interrompre immédiatement la requête réseau en cours
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    // 2. Couper immédiatement la synthèse vocale
    stopSpeaking();
    // 3. Réinitialiser les états d'attente/génération/lecture
    setIsTyping(false);
    setIsSpeaking(false);
    setIsPendingSecurityQuery(false);
  };

  // Handle sending query
  const handleSend = async (queryToSend?: string, isVoiceInput: boolean = false) => {
    let query = (queryToSend || inputQuery).trim();
    if (query.length > 1000) { query = query.slice(0, 1000); showNotice('Message coupé à 1000 caractères.'); }
    if ((!query && !attachedImage) || isTyping) return;

    // Coupure automatique de tout son en cours
    stopSpeaking();

    // Mise à jour de isVoiceMode & isVoiceModeRef : true si envoi par la voix, false si clavier
    const currentIsVoiceMode = isVoiceInput || (isVoiceModeRef.current && Boolean(queryToSend));
    setIsVoiceMode(currentIsVoiceMode);
    isVoiceModeRef.current = currentIsVoiceMode;

    setLastError(null);

    // Initialisation d'un nouvel AbortController
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    // 1. Append user message & immediate local emergency instructions if clear emergency detected
    const tempUserId = `user_temp_${Date.now()}`;
    const userMessage: CopilotMessage = {
      id: tempUserId,
      sender: 'user',
      text: query || "[Image envoyée pour analyse]",
      timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
      sendStatus: 'sending'
    };

    const isEmergency = CopilotService.isEmergencyPrompt(query);
    let instantEmergencyMsgId: string | null = null;

    if (isEmergency) {
      instantEmergencyMsgId = `emergency_instant_${Date.now()}`;
      const emergencyInstantMessage: CopilotMessage = {
        id: instantEmergencyMsgId,
        sender: 'copilot',
        text: `🚨 **CONSIGNES DE SÉCURITÉ IMMÉDIATE :**\n\n1. Mettez-vous immédiatement à l'abri dans un lieu fréquenté ou sécurisé.\n2. Ne tentez pas d'affronter une menace physique.\n3. **Déclenchez le bouton SOS** ci-dessous pour alerter vos proches et transmettre votre géolocalisation.\n\n📞 **Numéros d'urgence officiels (Côte d'Ivoire) :**\n- **Police Secours :** 170 / 110\n- **Sapeurs-Pompiers (GSPM) :** 180\n- **SAMU :** 185`,
        timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
        sourceType: 'GENERAL_ADVICE',
        confidenceLevel: 'HIGH',
        actions: [
          { label: '🚨 Déclencher SOS d\'Urgence', actionType: 'TRIGGER_SOS', action: 'TRIGGER_SOS', variant: 'danger' },
          { label: '📞 Appeler Police Secours (170)', actionType: 'CALL_EMERGENCY', action: 'CALL_EMERGENCY', payload: 'tel:170', variant: 'secondary' }
        ]
      };
      setMessages(prev => [...prev, userMessage, emergencyInstantMessage]);
    } else {
      setMessages(prev => [...prev, userMessage]);
    }

    setInputQuery('');
    setIsPendingSecurityQuery(isSecurityQueryText(query));
    setIsTyping(true);
    scrollToBottom(true);

    const isRealConnectedUser = Boolean(firebaseUser && user && user.id && user.id !== 'guest_user_id' && user.id !== 'guest');
    const realPublicPseudo = isRealConnectedUser ? (user.publicPseudo || user.pseudo || '') : '';

    try {
      const response = await CopilotService.query({
        prompt: query || "Analyse cette image et dis-moi ce qu'il y a à savoir ou si un danger particulier est visible.",
        selectedCity,
        conversationHistory: [...messages, userMessage],
        currentGps: gpsPosition,
        userTrustScore: user?.trustScore,
        userRole: user?.role,
        userName: realPublicPseudo,
        userProfile: {
          publicPseudo: realPublicPseudo,
          city: selectedCity?.name || 'Abidjan',
          tone: 'tutoiement'
        },
        unlockedSkills: progress?.skills,
        imageBase64: attachedImage?.base64,
        imageMimeType: attachedImage?.mimeType,
        liveMode: isLiveRef.current,
        signal: controller.signal
      });

      setAttachedImage(null);
      if (typeof response.quotaRemaining === 'number' && response.quotaRemaining >= 0 && response.quotaRemaining <= 3) {
        showNotice(response.quotaRemaining === 0 ? "C'était ta dernière question gratuite d'aujourd'hui." : `Il te reste ${response.quotaRemaining} question${response.quotaRemaining > 1 ? 's' : ''} aujourd'hui.`);
      }

      // Si le serveur a renvoyé userMessageId, remplacer tempUserId par userMessageId
      const realUserMsgId = (response as any)?.userMessageId;
      if (realUserMsgId) {
        setMessages(prev => prev.map(m => m.id === tempUserId ? { ...m, id: realUserMsgId, sendStatus: 'sent' } : m));
      } else {
        setMessages(prev => prev.map(m => m.id === tempUserId ? { ...m, sendStatus: 'sent' } : m));
      }

      const aiMsg = response.message;
      if (aiMsg) {
        if ((response as any)?.assistantMessageId) {
          aiMsg.id = (response as any).assistantMessageId;
        }
        if (response.useLocalEngine && !isOnline) {
          aiMsg.isOfflineResponse = true;
        }

        if (isEmergency && aiMsg.text) {
          const accompanimentText = aiMsg.text.includes('170')
            ? aiMsg.text.replace(/🚨 \*\*CONSIGNES DE SÉCURITÉ IMMÉDIATE :[\s\S]*?(?=💬|\n\n|\n[A-Z]|$)/, '').trim()
            : aiMsg.text;

          if (accompanimentText && !accompanimentText.includes('CONSIGNES DE SÉCURITÉ IMMÉDIATE')) {
            const accompanimentMsg: CopilotMessage = {
              id: `accompaniment_${Date.now()}`,
              sender: 'copilot',
              text: `💬 **Accompagnement de Raphaël :**\n${accompanimentText}`,
              timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
              sourceType: 'GENERAL_ADVICE',
              confidenceLevel: 'HIGH'
            };
            setMessages(prev => prev.some(m => m.id === accompanimentMsg.id) ? prev : [...prev, accompanimentMsg]);
          }
        } else {
          setMessages(prev => prev.some(m => m.id === aiMsg.id) ? prev : [...prev, aiMsg]);
        }

        if (aiMsg.allowClientActions !== false && Array.isArray(aiMsg.clientActions) && aiMsg.clientActions.length > 0) {
          for (const clientAct of aiMsg.clientActions) {
            if (clientAct && clientAct.id) {
              handleExecuteAction({
                label: clientAct.label || `Action ${clientAct.id}`,
                actionType: clientAct.id,
                action: clientAct.id,
                payload: clientAct.params
              });
            }
          }
        }
      }

      setLastSyncTime(new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }));
      
      // Auto-Lecture vocale (Text-To-Speech) : Déclenchée immédiatement si le message a été envoyé par la voix (isVoiceModeRef)
      if (isVoiceModeRef.current && response.message?.text) {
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
      if (err?.name === 'AbortError' || controller.signal.aborted) {
        console.log('[CopilotView] Génération annulée par l\'utilisateur.');
        return;
      }

      console.error('[CopilotView] Error in query handler:', err);
      setLastError(null);
      
      const isEmergencyQuery = query.toLowerCase().includes('agress') || 
                              query.toLowerCase().includes('secours') || 
                              query.toLowerCase().includes('danger') || 
                              query.toLowerCase().includes('accident') ||
                              query.toLowerCase().includes('feu') ||
                              query.toLowerCase().includes('arme') ||
                              query.toLowerCase().includes('saigne') ||
                              query.toLowerCase().includes('blesse');

      const fallbackText = isEmergencyQuery
        ? `🚨 **CONSIGNES DE SÉCURITÉ IMMÉDIATE :**\n\n1. Mettez-vous immédiatement à l'abri.\n2. Ne tentez pas d'affronter une menace physique.\n3. **Déclenchez le bouton SOS** ci-dessous pour transmettre votre alerte.\n\n📞 **Numéros d'urgence :**\n- **Police Secours :** 170 / 110\n- **Sapeurs-Pompiers :** 180`
        : `Je suis très sollicité en ce moment, je réponds avec mes informations locales. Réessayez dans un instant.`;

      const errorMsg: CopilotMessage = {
        id: `fallback_${Date.now()}`,
        sender: 'copilot',
        text: fallbackText,
        timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
        sourceType: 'SYSTEM_ANALYSIS',
        confidenceLevel: isEmergencyQuery ? 'HIGH' : 'INSUFFICIENT_DATA',
        isError: false,
        actions: isEmergencyQuery
          ? [
              { label: "🚨 Déclencher SOS d'Urgence", actionType: 'TRIGGER_SOS' },
              { label: '📞 Appeler Police Secours (170)', actionType: 'CALL_EMERGENCY', payload: 'tel:170' }
            ]
          : [{ label: '🔄 Réessayer', actionType: 'RETRY', payload: query }]
      };
      setMessages(prev => [...prev, errorMsg]);
      if (isVoiceModeRef.current) {
        speakMessage(errorMsg.id, errorMsg.text);
      }
    } finally {
      setIsTyping(false);
      abortControllerRef.current = null;
      // Mode Live : si Raphaël ne parle pas (voix absente, erreur, réponse vide), on réécoute quand même
      if (isLiveRef.current) {
        setTimeout(() => {
          const speakingNow = speechQueueRef.current.length > 0
            && currentQueueIndexRef.current < speechQueueRef.current.length
            && !isSpeakingCancelledRef.current;
          if (isLiveRef.current && !speakingNow && !isListeningRef.current && !isTypingRef.current) rearmLive(300);
        }, 2500);
      }
    }
  };

  // Reset conversation trigger
  const handleResetConversation = () => {
    stopSpeaking();
    if (isListening && recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch {}
      setIsListening(false);
    }
    setShowClearConfirmModal(true);
  };

  const handleClearHistoryConfirm = async () => {
    setIsClearingChat(true);
    try {
      const userUid = (user?.id && user.id !== 'guest') ? user.id : (firebaseUser?.uid || null);
      if (userUid && auth && auth.currentUser) {
        const idToken = await auth.currentUser.getIdToken();
        await fetch('/api/copilot/history', {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${idToken}`
          }
        });
        try {
          localStorage.removeItem(`afrisos_copilot_chat_${userUid}`);
        } catch {}
      } else {
        localStorage.removeItem('afrisos_copilot_history_v1');
      }

      setMessages([
        {
          id: `welcome_${Date.now()}`,
          sender: 'copilot',
          text: `Conversation réinitialisée. Bonjour ! Comment puis-je t'aider ou de quoi souhaites-tu discuter ?`,
          timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
          sourceType: 'GENERAL_ADVICE',
          confidenceLevel: 'HIGH',
          suggestions: [
            'Que se passe-t-il dans ma zone ?',
            'Quelles sont les alertes actives ?',
            'Comment signaler un incident ?'
          ]
        }
      ]);
    } catch (err) {
      console.error('[CopilotView] Clear history error:', err);
    } finally {
      setIsClearingChat(false);
      setShowClearConfirmModal(false);
    }
  };

  // Handle Smart Action clicks with Lot A closed action registry
  const handleExecuteAction = (action: CopilotAction) => {
    const act = action.actionType || action.action;

    // Actions historiques / raccourcis natifs simples
    if (act === 'CALL_EMERGENCY') {
      window.location.href = action.payload || 'tel:170';
      return;
    }
    if (act === 'RETRY') {
      if (action.payload) handleSend(action.payload);
      return;
    }

    // Exécution sécurisée via le registre fermé (Lot A)
    const result = executeRegisteredCopilotAction(
      action,
      {
        onSelectTheme,
        onNavigateTab: (tab, mapFocus) => {
          if (onNavigateToTab) onNavigateToTab(tab, mapFocus);
        },
        onNavigateView: (view) => {
          if (onOpenSecondaryView) onOpenSecondaryView(view);
        },
        onPrefillReportDraft: (draft) => {
          if (onPrefillReportDraft) {
            onPrefillReportDraft(draft);
          } else if (onNavigateToTab) {
            onNavigateToTab('report');
          }
        },
        onOpenSOSModal: () => {
          if (onOpenSOS) onOpenSOS();
        },
        showToast: (msg) => {
          showActionToast(msg);
        }
      },
      {
        isModuleAvailable: (moduleId: string) => {
          if (isSuperFounder) return true;
          return isModuleOperationalForCitizen ? isModuleOperationalForCitizen(moduleId) : true;
        }
      }
    );

    if (!result.executed) {
      if (
        result.message === MODULE_UNAVAILABLE_MESSAGE ||
        result.reason === 'MODULE_UNAVAILABLE' ||
        result.reason === 'UNKNOWN_ACTION'
      ) {
        showActionToast(MODULE_UNAVAILABLE_MESSAGE);
      }
    }
  };

  // Helper badge renderers
  const renderSourcePill = (sourceType?: CopilotSourceType) => {
    if (!sourceType) return null;
    switch (sourceType) {
      case 'REAL_DATA':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[#092218] text-emerald-400 light:bg-emerald-50 light:text-emerald-800 border border-[#144632] light:border-emerald-300">
            <ShieldCheck className="w-3 h-3" /> Donnée Réelle AfriSOS
          </span>
        );
      case 'COMMUNITY_REPORT':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[#241A08] text-amber-400 light:bg-amber-50 light:text-amber-900 border border-[#4D3810] light:border-amber-300">
            <Radio className="w-3 h-3" /> Signalement Communautaire
          </span>
        );
      case 'SYSTEM_ANALYSIS':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[#241E0C] text-[#D4AF37] light:bg-amber-100 light:text-[#7A5B00] border border-[#59481A] light:border-amber-300">
            <Sparkles className="w-3 h-3 text-[#F3C649] light:text-[#7A5B00]" /> Analyse Système
          </span>
        );
      case 'GENERAL_ADVICE':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[#0C192E] text-blue-400 light:bg-blue-50 light:text-blue-900 border border-[#1E3A66] light:border-blue-300">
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
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-[#081C15] text-emerald-300 light:bg-emerald-50 light:text-emerald-800 border border-[#144632] light:border-emerald-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 light:bg-emerald-600"></span> Confiance élevée
          </span>
        );
      case 'MODERATE':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-[#221706] text-amber-300 light:bg-amber-50 light:text-amber-900 border border-[#4D3810] light:border-amber-300">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 light:bg-amber-600"></span> Confiance modérée
          </span>
        );
      case 'UNVERIFIED':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-[#241206] text-orange-300 light:bg-orange-50 light:text-orange-900 border border-[#52280E] light:border-orange-300">
            <span className="w-1.5 h-1.5 rounded-full bg-orange-400 light:bg-orange-600"></span> Donnée non vérifiée
          </span>
        );
      case 'INSUFFICIENT_DATA':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-gray-800 text-gray-300 light:bg-stone-100 light:text-stone-800 border border-gray-700 light:border-stone-300">
            <span className="w-1.5 h-1.5 rounded-full bg-gray-400 light:bg-stone-600"></span> Donnée insuffisante
          </span>
        );
    }
  };

  // Helper text formatter for clean rendering (including chemical formulas)
  const renderFormattedText = (rawText: string) => {
    // Format chemical subscript formulas (e.g., H_2O -> H₂O, CO_2 -> CO₂) and strip LaTeX dollar signs
    const formattedChemical = rawText
      .replace(/([A-Za-z\)])_([0-9]+)/g, (_, char, nums) => {
        const subscripts = ['₀','₁','₂','₃','₄','₅','₆','₇','₈','₉'];
        const converted = String(nums).split('').map(n => subscripts[parseInt(n, 10)] || n).join('');
        return char + converted;
      })
      .replace(/\$([^\$]+)\$/g, '$1');

    const lines = formattedChemical.split('\n');
    return (
      <div className="space-y-1.5 text-[13px] leading-relaxed">
        {lines.map((line, idx) => {
          const trimmed = line.trim();
          if (!trimmed || /^[-*_]{3,}$/.test(trimmed)) {
            return <div key={idx} className="h-1" />;
          }

          const cleanedLine = line.replace(/^\s*#{1,6}\s+/, '');

          // Format bold text **text**
          const parts = cleanedLine.split(/(\*\*.*?\*\*)/g);
          const formattedParts = parts.map((part, pIdx) => {
            if (part.startsWith('**') && part.endsWith('**')) {
              return <strong key={pIdx} className="font-bold text-[#F3C649] light:text-[#8C7322]">{part.slice(2, -2)}</strong>;
            }
            if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
              return <em key={pIdx} className="italic text-gray-300 light:text-[#383531]">{part.slice(1, -1)}</em>;
            }
            return part;
          });

          if (trimmed.startsWith('•') || /^-\s+/.test(trimmed)) {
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

  const fxMode = typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search).get('fx')
    : null;

  return (
    <div
      data-copilot-view="true"
      data-copilot-fx={fxMode || undefined}
      className="w-full h-full min-h-0 max-h-full flex flex-col bg-[#050505] text-white light:bg-[#FBF9F4] light:text-[#171513] relative overflow-hidden"
    >
      
      {/* Toast visuel de confirmation des actions exécutées */}
      {actionToast && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 px-4 py-2 bg-emerald-600 text-white rounded-xl shadow-xl text-xs font-semibold flex items-center gap-2 pointer-events-none animate-in fade-in slide-in-from-top-2 border border-emerald-400/30">
          <span>{actionToast}</span>
        </div>
      )}

      {/* 1. FIXED HEADER PARTAGÉ AVEC SÉLECTEUR INTÉGRÉ SOUS L'INTITULÉ */}
      <PageHeader
        title="Raphaël AI"
        subtitle={
          <div className="flex flex-col gap-[2px] min-w-0">
            <span className="text-[10px] leading-[14px] font-mono tracking-wide text-gray-300 light:text-[#6B6661] truncate">
              Intelligence Territoriale • {selectedCity.name}
            </span>
            {isSkillsTabVisible ? (
              <div className="inline-flex items-center gap-1 mt-0.5 text-[9px] font-mono">
                <button
                  type="button"
                  onClick={() => setActiveSubTab('chat')}
                  className={`px-1.5 py-0.5 rounded transition-all cursor-pointer font-bold ${
                    activeSubTab === 'chat'
                      ? 'bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40 shadow-xs'
                      : 'text-gray-400 hover:text-white'
                  }`}
                  title="Afficher la conversation avec Raphaël"
                >
                  💬 Dialogue
                </button>
                <span className="text-gray-500 opacity-40">/</span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveSubTab('progression');
                    fetchProgress();
                  }}
                  className={`px-1.5 py-0.5 rounded transition-all cursor-pointer font-bold ${
                    activeSubTab === 'progression'
                      ? 'bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40 shadow-xs'
                      : 'text-gray-400 hover:text-white'
                  }`}
                  title="Afficher l'arbre de compétences et l'évolution de Raphaël"
                >
                  ✨ Compétences
                </button>
              </div>
            ) : (
              <span className="text-[9px] text-[#D4AF37]/70 font-mono">💬 Dialogue actif</span>
            )}
          </div>
        }
        icon={RaphaelHeaderIcon}
        onBack={onBack}
        className="mx-0 mt-0 rounded-none mb-0 shrink-0 sticky top-0 z-20 py-2"
        rightAction={
          <div className="flex flex-col items-end gap-1">
            <div className="flex items-center gap-1.5">
              {isFounderUser && (
                <button
                  type="button"
                  data-testid="raphael-vitrine-button"
                  onClick={() => setIsVitrineOpen(true)}
                  className="min-h-[36px] px-2.5 rounded-lg bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40 text-[11px] font-bold cursor-pointer"
                >
                  Vitrine
                </button>
              )}
              {/* Audio Auto-Speech Toggle */}
              {isSpeechSynthesisSupported && (
                <button
                  onClick={toggleAutoSpeech}
                  title={autoSpeechEnabled ? "Lecture vocale automatique activée" : "Activer la lecture vocale"}
                  className={`p-1.5 rounded-lg transition-all border flex items-center justify-center active:scale-95 cursor-pointer ${
                    autoSpeechEnabled
                      ? 'bg-[var(--gold)]/20 text-[var(--gold)] border-[var(--gold)]/50'
                      : 'text-gray-400 bg-white/5 border-[var(--card-border)]'
                  }`}
                >
                  {autoSpeechEnabled ? <Volume2 className="w-3.5 h-3.5 text-[var(--gold)]" /> : <VolumeX className="w-3.5 h-3.5" />}
                </button>
              )}

              {/* Paramètres Vocaux (⚙️) */}
              {isSpeechSynthesisSupported && (
                <button
                  type="button"
                  onClick={() => setShowVoiceSettingsModal(true)}
                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[#D4AF37] border border-[#D4AF37]/30 flex items-center justify-center cursor-pointer transition-all"
                  title="Paramètres de voix"
                >
                  <Settings className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Synchroniser / Hors ligne label positioned vertically */}
            <div className="flex items-center gap-1 text-[8px] font-mono tracking-tighter opacity-80">
              <span className={`w-1 h-1 rounded-full ${isOnline ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`}></span>
              <span className={isOnline ? 'text-emerald-400' : 'text-amber-400'}>
                {isOnline ? 'Synchroniser' : 'Hors ligne'}
              </span>
            </div>

            {/* Tiny delete discussion button right below synchroniser */}
            <button
              onClick={handleResetConversation}
              title="Supprimer la discussion"
              className="flex items-center gap-1 text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-red-500/10 text-red-400 border border-red-500/30 hover:bg-red-500/25 active:scale-95 transition-all cursor-pointer mt-0.5"
            >
              <Trash2 className="w-3 h-3 text-red-400" />
              <span>Supprimer</span>
            </button>
          </div>
        }
      />

      {!chatSub.visible && !isSkillsTabVisible ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-4">
          <Lock className="w-12 h-12 text-[#D4AF37] opacity-60" />
          <h2 className="text-base font-bold text-[#171513] dark:text-white">Service Raphaël AI indisponible</h2>
          <p className="text-xs text-gray-400 light:text-[#6B6661] max-w-sm">
            Toutes les fonctionnalités de l'assistant intelligent ont été momentanément suspendues par la municipalité.
          </p>
        </div>
      ) : activeSubTab === 'progression' ? (
        /* ==================== TAB 2: PROGRESSION & SKILL TREE ==================== */
        <div className="flex-1 flex flex-col overflow-hidden animate-in fade-in duration-200 bg-[#0E0E0E] light:bg-[#FAF8F5]">
          {!isFounderUser && skillsMode === 'COMING_SOON' ? (
            /* ÉCRAN CITOYEN : BIENTÔT DISPONIBLE (PRESTIGIEUX) */
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-6 max-w-lg mx-auto animate-in fade-in duration-300">
              <div className="relative">
                <div className="absolute -inset-6 rounded-full bg-gradient-to-r from-[#D4AF37]/30 via-amber-500/20 to-[#AA7C11]/30 blur-3xl animate-pulse" />
                <div className="relative w-24 h-24 rounded-3xl bg-gradient-to-b from-[#FFFDF8] via-[#FAF3E0] to-[#EFE2C3] dark:from-[#D4AF37]/25 dark:via-amber-950/40 dark:to-black/80 border-2 border-[#D4AF37] dark:border-[#D4AF37]/60 flex items-center justify-center text-[#7A5B00] dark:text-[#D4AF37] shadow-xl backdrop-blur-2xl">
                  <Sparkles className="w-12 h-12 text-[#A98720] dark:text-[#FFE58F] animate-pulse drop-shadow-sm" />
                  <Crown className="w-5 h-5 text-[#8C6B10] dark:text-[#D4AF37] absolute -top-2.5 -right-2.5 transform rotate-12 drop-shadow-md" />
                </div>
              </div>
              <div className="space-y-3">
                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#D4AF37]/15 dark:bg-gradient-to-r dark:from-[#D4AF37]/15 dark:via-[#D4AF37]/25 dark:to-[#D4AF37]/15 text-[#7A5B00] dark:text-[#FFE58F] font-mono text-[10.5px] font-black uppercase tracking-[0.22em] border border-[#D4AF37]/60 dark:border-[#D4AF37]/40 shadow-xs">
                  <Sparkles className="w-3.5 h-3.5 text-[#8C6B10] dark:text-[#D4AF37]" />
                  <span>Exclusivité souveraine</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-black font-serif bg-clip-text text-transparent bg-gradient-to-r from-[#7A5B00] via-[#B8860B] to-[#5C4400] dark:from-[#FFE58F] dark:via-[#D4AF37] dark:to-[#AA7C11] tracking-tight">
                  Compétences & Évolution
                </h2>
                <div className="w-16 h-0.5 mx-auto bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent my-1" />
              </div>
              <p className="text-xs sm:text-sm text-[#332E27] dark:text-gray-300 font-medium leading-relaxed font-sans max-w-md mx-auto">
                L'arbre des compétences de Raphaël et la boutique d'évolution préparent leur arrivée souveraine. Vous pourrez très bientôt débloquer de nouvelles aptitudes cognitives, accomplir des missions territoriales et faire évoluer votre assistant souverain.
              </p>
              <button
                type="button"
                onClick={() => setActiveSubTab('chat')}
                className="inline-flex items-center gap-2.5 px-8 py-3.5 rounded-full bg-[#FAF7F0] hover:bg-[#F2ECE0] border border-[#D4AF37] text-[#7A5B00] hover:text-black dark:bg-gradient-to-r dark:from-[#D4AF37]/20 dark:via-[#D4AF37]/10 dark:to-[#D4AF37]/20 dark:hover:from-[#D4AF37]/30 dark:hover:to-[#D4AF37]/30 dark:border-[#D4AF37]/60 dark:text-[#D4AF37] dark:hover:text-white text-xs font-black uppercase tracking-[0.2em] transition-all duration-300 shadow-md active:scale-95 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 text-[#8C6B10] dark:text-[#D4AF37]" />
                <span>Retour</span>
              </button>
            </div>
          ) : !isFounderUser && skillsMode === 'MAINTENANCE' ? (
            /* ÉCRAN CITOYEN : EN MAINTENANCE (PRESTIGIEUX) */
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-6 max-w-lg mx-auto animate-in fade-in duration-300">
              <div className="relative">
                <div className="absolute -inset-4 rounded-full bg-amber-500/20 blur-2xl animate-pulse" />
                <div className="relative w-20 h-20 rounded-3xl bg-gradient-to-b from-amber-500/20 to-amber-950/40 border border-amber-500/40 flex items-center justify-center text-amber-400 shadow-2xl backdrop-blur-xl">
                  <Wrench className="w-10 h-10 animate-bounce" />
                </div>
              </div>
              <div className="space-y-3">
                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-500/10 text-amber-400 font-mono text-[10px] font-black uppercase tracking-[0.2em] border border-amber-500/30">
                  <span>Mise à niveau souveraine</span>
                </div>
                <h2 className="text-2xl font-black font-serif text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-amber-400 to-amber-500 tracking-tight">
                  En maintenance, revenez bientôt
                </h2>
              </div>
              <p className="text-xs sm:text-sm text-[#8C8275] dark:text-gray-300 leading-relaxed font-sans max-w-md mx-auto">
                L'arbre de compétences de Raphaël fait actuellement l'objet d'une mise à niveau souveraine. Merci de votre patience, les services seront rétablis sous peu.
              </p>
              <button
                type="button"
                onClick={() => setActiveSubTab('chat')}
                className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full bg-white/5 hover:bg-white/10 dark:bg-black/60 dark:hover:bg-black/80 border border-amber-500/40 text-amber-300 hover:text-amber-200 text-xs font-black uppercase tracking-widest transition-all duration-300 shadow-lg active:scale-95 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 text-amber-400" />
                <span>Retour</span>
              </button>
            </div>
          ) : isLoadingProgress || !progress ? (
            <div className="flex-1 flex flex-col items-center justify-center py-12 gap-3">
              <RefreshCw className="w-8 h-8 text-[#D4AF37] animate-spin" />
              <p className="text-xs text-gray-400 light:text-[#6B6661]">Analyse du graphe de compétences de Raphaël...</p>
            </div>
          ) : (
            <div className={`flex-1 flex flex-col overflow-hidden ${!skillsSub.active && !isFounderUser ? 'opacity-50 pointer-events-none select-none' : ''}`}>
              {/* PASTILLE APERÇU FONDATEUR (Toujours visible pour le fondateur) */}
              {isFounderUser && (
                <div className="shrink-0 bg-gradient-to-r from-amber-500/20 via-[#0A0A0A] to-[#0A0A0A] light:from-amber-500/20 light:via-white light:to-white border-b border-[#D4AF37]/40 px-4 py-2 flex items-center justify-between gap-3 select-text shadow-xs">
                  <div className="flex items-center gap-2.5">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black uppercase bg-[#D4AF37] text-black shadow-xs">
                      aperçu fondateur
                    </span>
                    <span className="text-xs font-mono font-bold text-[#D4AF37] light:text-[#8C7322]">
                      {skillsMode === 'ACTIVE' && 'Mode citoyen actuel : ACTIF 🟢 (arbre & boutique ouverts)'}
                      {skillsMode === 'COMING_SOON' && 'Mode citoyen actuel : BIENTÔT DISPONIBLE 🔵 (arbre & boutique masqués aux citoyens)'}
                      {skillsMode === 'MAINTENANCE' && 'Mode citoyen actuel : EN MAINTENANCE 🟡 (écran de maintenance pour les citoyens)'}
                      {skillsMode === 'HIDDEN' && 'Mode citoyen actuel : MASQUÉ 🙈 (onglet invisible pour les citoyens)'}
                    </span>
                  </div>
                  <span className="text-[10px] text-gray-400 light:text-gray-500 font-mono hidden sm:inline">
                    Accès souverain Fondateur
                  </span>
                </div>
              )}

              {!skillsSub.active && !isFounderUser && (
                <div className="p-4 bg-amber-500/10 light:bg-amber-50 border-b border-amber-500/30 light:border-amber-300 text-amber-400 light:text-amber-800 text-xs flex items-center gap-2.5 pointer-events-auto select-text">
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>L'arbre de compétences et l'évolution de Raphaël sont temporairement suspendus.</span>
                </div>
              )}
              
              {/* SLIM COGNITIVE PROGRESSION BAND (GRADER MINCE D'ÉVOLUTION RAPHAËL) */}
              <div className="shrink-0 bg-[#0A0A0A] light:bg-[#FFFFFF] border-b border-[#2A2A2A] light:border-[#E5DFD5] px-2.5 py-1 space-y-0.5 shadow-2xs select-text">
                <div className="flex items-center justify-between gap-1.5">
                  
                  {/* Gauche : Rang Raphaël + Badge Niveau */}
                  <div className="flex items-center gap-1.5 min-w-0">
                    <div className="flex items-center gap-1 flex-wrap min-w-0">
                      <h2 className="text-[11px] sm:text-xs font-black tracking-tight text-[#171513] dark:text-white truncate">
                        {getEvolutionStageLabel(progress.evolution)}
                      </h2>
                      <span className="px-1.5 py-0.2 rounded-md bg-[#D4AF37]/15 text-[#D4AF37] light:text-[#8C7322] border border-[#D4AF37]/30 text-[9px] font-mono font-black shrink-0">
                        Niveau {progress.level}
                      </span>
                    </div>
                  </div>

                  {/* Droite : Boutons Actions (Débloquer tout pour Fondateur + Boutique) */}
                  <div className="flex items-center gap-1 shrink-0">
                    {/* BOUTON FONDATEUR : DÉBLOQUER TOUT IMMÉDIATEMENT */}
                    {isFounderUser && (
                      <button
                        type="button"
                        onClick={async () => {
                          await RaphaelProgressService.unlockAllSkillsForFounder();
                          await fetchProgress();
                        }}
                        className="min-h-[26px] py-0.5 px-2 rounded-lg bg-gradient-to-r from-amber-500 to-[#D4AF37] hover:from-amber-400 hover:to-[#E5BF47] text-black font-extrabold text-[9.5px] shadow-2xs active:scale-95 transition-all cursor-pointer flex items-center gap-1 shrink-0"
                        title="Débloquer immédiatement toutes les compétences de Raphaël (Privilège Fondateur)"
                      >
                        <Zap className="w-3 h-3 fill-current text-black" />
                        <span className="font-black">⚡ Débloquer tout</span>
                      </button>
                    )}

                    {/* BOUTIQUE DE COMPÉTENCES SOUVERAINE (interrupteur séparé) */}
                    {isShopAvailable && <button
                      type="button"
                      onClick={() => setIsShopModalOpen(true)}
                      className="min-h-[26px] py-0.5 px-2 rounded-lg bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 border border-[#D4AF37]/40 text-[#8A6A12] dark:text-[#D4AF37] flex items-center gap-1 font-mono font-bold text-[9.5px] transition-all active:scale-95 cursor-pointer shrink-0"
                      title="Ouvrir la Boutique de Compétences"
                    >
                      <ShoppingBag className="w-3 h-3 shrink-0" />
                      <span className="hidden xs:inline">Boutique</span>
                    </button>}
                  </div>

                </div>

                {/* Progress Bar Mince */}
                <div className="flex items-center gap-1.5 pt-0">
                  <div className="flex-1 h-1 rounded-full bg-gray-950 light:bg-[#E5DFD5] overflow-hidden border border-white/5 light:border-[#D5CFC5] relative">
                    <div 
                      className="h-full bg-gradient-to-r from-[#D4AF37] to-[#F3C649] rounded-full shadow-2xs transition-all duration-500"
                      style={{
                        width: `${Math.min(100, Math.max(0, ((progress.xp - RaphaelProgressService.getXpRequiredForLevel(progress.level)) / (Math.max(1, RaphaelProgressService.getXpRequiredForLevel(progress.level + 1) - RaphaelProgressService.getXpRequiredForLevel(progress.level)))) * 100))}%`
                      }}
                    />
                  </div>
                  <span className="text-[8.5px] font-mono font-bold text-[#D4AF37] light:text-[#8C7322] shrink-0">
                    {progress.xp} / {RaphaelProgressService.getXpRequiredForLevel(progress.level + 1)} XP
                  </span>
                </div>
              </div>

              {/* FULL PAGE COMPÉTENCES - BORD À BORD */}
              <div className="flex-1 relative w-full overflow-hidden flex flex-col bg-[#09090b] light:bg-[#FFFDF8]">
                <MangaSkillTreeView 
                  progress={progress} 
                  skillNodes={skillNodes} 
                  onProgressUpdated={() => { fetchProgress(); }} 
                />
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

          {/* CLEAR CHAT CONFIRMATION MODAL */}
          {showClearConfirmModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4 animate-in fade-in duration-200">
              <div className="w-full max-w-sm rounded-2xl bg-[#141414] light:bg-[#FAF8F5] border border-neutral-800 light:border-amber-200/80 p-5 shadow-2xl space-y-4">
                <div className="flex items-center gap-3 text-amber-500">
                  <Trash2 className="w-5 h-5 shrink-0 text-red-500" />
                  <h3 className="text-sm font-bold text-neutral-100 light:text-neutral-900">
                    Effacer ma conversation
                  </h3>
                </div>
                <p className="text-xs text-neutral-300 light:text-neutral-700 leading-relaxed">
                  Voulez-vous vraiment effacer l'ensemble de votre conversation Raphaël ?
                </p>
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    onClick={() => setShowClearConfirmModal(false)}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold text-neutral-400 light:text-neutral-600 hover:text-neutral-200 hover:bg-neutral-800/50 light:hover:bg-amber-100 transition"
                  >
                    Annuler
                  </button>
                  <button
                    onClick={handleClearHistoryConfirm}
                    disabled={isClearingChat}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-500 text-white transition flex items-center gap-1.5 shadow-lg shadow-red-900/30 cursor-pointer"
                  >
                    {isClearingChat ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                    Confirmer la suppression
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* VOICE SETTINGS MODAL */}
          {showVoiceSettingsModal && (
            <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
              <div className="bg-[#141414] light:bg-[#FFFFFF] border border-[#D4AF37]/40 rounded-3xl p-5 max-w-sm w-full shadow-2xl space-y-4 text-xs">
                <div className="flex items-center justify-between border-b border-gray-800 light:border-gray-200 pb-3">
                  <div className="flex items-center gap-2 text-[#D4AF37]">
                    <Volume2 className="w-4 h-4" />
                    <span className="font-bold font-serif uppercase tracking-wider">Paramètres Vocaux de Raphaël</span>
                  </div>
                  <button
                    onClick={() => setShowVoiceSettingsModal(false)}
                    className="p-1.5 rounded-full hover:bg-white/10 text-gray-400 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-2">
                  <label className="text-[11px] font-semibold text-gray-300 light:text-gray-700 block">
                    Sélectionnez la voix vocale :
                  </label>
                  <select
                    value={selectedVoiceName}
                    onChange={(e) => {
                      const newVoice = e.target.value;
                      setSelectedVoiceName(newVoice);
                      try {
                        localStorage.setItem('afrisos_copilot_voice_name', newVoice);
                      } catch {}
                    }}
                    className="w-full text-xs bg-black light:bg-white text-white light:text-[#171513] border border-gray-700 light:border-gray-300 rounded-xl px-3 py-2.5 outline-none focus:border-[#D4AF37]"
                  >
                    <option value="">Sélection automatique (Défaut)</option>
                    {voices.map((v) => (
                      <option key={v.name} value={v.name}>
                        {/neural|natural|premium|enhanced|google|siri/i.test(v.name) ? '★ ' : ''}{v.name} ({v.lang})
                      </option>
                    ))}
                  </select>
                </div>

                <RaphaelVoiceShelf
                  shopVisible={typeof isModuleVisible === 'function' ? isModuleVisible('style_shop') : isModuleOperationalForCitizen('style_shop')}
                  equippedVoiceId={(user as any)?.styleVoice || null}
                  playbackSpeed={playbackSpeed}
                  voicePitch={voicePitch}
                  onPreset={(speed, pitch) => {
                    setPlaybackSpeed(speed);
                    setVoicePitch(pitch);
                    try {
                      localStorage.setItem('afrisos_copilot_playback_speed', String(speed));
                      localStorage.setItem('afrisos_copilot_voice_pitch', String(pitch));
                    } catch {}
                  }}
                  onTest={() => testVoice(selectedVoiceName)}
                />

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-semibold text-gray-300 light:text-gray-700 block">Volume de la voix :</label>
                    <span className="text-[10px] font-mono font-bold text-[#D4AF37]">{Math.round(voiceVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0.2"
                    max="1"
                    step="0.05"
                    value={voiceVolume}
                    onChange={(e) => {
                      const vol = parseFloat(e.target.value);
                      setVoiceVolume(vol);
                      try { localStorage.setItem('afrisos_copilot_voice_volume', vol.toString()); } catch {}
                    }}
                    className="w-full accent-[#D4AF37] h-1.5 bg-gray-700 rounded-lg cursor-pointer"
                  />
                </div>

                {(user as any)?.styleVoice && (
                  <p className="text-[10px] text-[#D4AF37]">Voix de la boutique équipée : la vitesse et la tonalité sont celles de cette voix.</p>
                )}
                {raphaelConfig.playbackSpeedControlEnabled && !(user as any)?.styleVoice && (
                  <>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-semibold text-gray-300 light:text-gray-700 block">
                          Vitesse de lecture (Rate) :
                        </label>
                        <span className="text-[10px] font-mono font-bold text-[#D4AF37]">{playbackSpeed.toFixed(2)}x</span>
                      </div>
                      <input 
                        type="range"
                        min="0.6"
                        max="1.8"
                        step="0.05"
                        value={playbackSpeed}
                        onChange={(e) => {
                          const speed = parseFloat(e.target.value);
                          setPlaybackSpeed(speed);
                          try {
                            localStorage.setItem('afrisos_copilot_playback_speed', speed.toString());
                          } catch {}
                        }}
                        className="w-full accent-[#D4AF37] h-1.5 bg-gray-700 rounded-lg cursor-pointer"
                      />
                      <div className="flex justify-between text-[8px] text-gray-500 font-mono">
                        <span>Lent (0.6x)</span>
                        <span>Normal (1.0x)</span>
                        <span>Rapide (1.8x)</span>
                      </div>
                    </div>

                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-semibold text-gray-300 light:text-gray-700 block">
                          Tonalité de la voix (Pitch) :
                        </label>
                        <span className="text-[10px] font-mono font-bold text-[#D4AF37]">{voicePitch.toFixed(2)}</span>
                      </div>
                      <input 
                        type="range"
                        min="0.4"
                        max="1.8"
                        step="0.05"
                        value={voicePitch}
                        onChange={(e) => {
                          const p = parseFloat(e.target.value);
                          setVoicePitch(p);
                          try {
                            localStorage.setItem('afrisos_copilot_voice_pitch', p.toString());
                          } catch {}
                        }}
                        className="w-full accent-[#D4AF37] h-1.5 bg-gray-700 rounded-lg cursor-pointer"
                      />
                      <div className="flex justify-between text-[8px] text-gray-500 font-mono">
                        <span>Grave (0.4)</span>
                        <span>Naturel (1.0)</span>
                        <span>Aigu (1.8)</span>
                      </div>
                    </div>
                  </>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-800 light:border-gray-200">
                  <button
                    type="button"
                    onClick={() => testVoice(selectedVoiceName)}
                    className="px-4 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#E6C65A] text-black font-bold flex items-center gap-1.5 shadow-md cursor-pointer active:scale-95 transition-all"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Tester la voix</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* CONVERSATION SCROLL AREA */}
          <div 
            ref={scrollContainerRef}
            onScroll={handleScroll}
            data-copilot-messages-container="true"
            className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-4 space-y-4 bg-[#050505] light:bg-[#FBF9F4]"
          >
            {messages.map((msg, index) => {
              const isUser = msg.sender === 'user';
              const prevUserMsg = !isUser ? messages.slice(0, index).reverse().find(m => m.sender === 'user') : undefined;
              const feedbackIntent = prevUserMsg ? detectFeedbackIntent(prevUserMsg.text) : null;
              const isLastAssistantMessageInBlock = !isUser && (index === messages.length - 1 || messages[index + 1]?.sender === 'user');

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  {/* Message Bubble (avec la photo à côté, comme dans une messagerie) */}
                  <div className={`flex items-end gap-2 max-w-full ${isUser ? 'flex-row-reverse' : ''}`}>
                  {isUser ? <UserChatAvatar src={(user as any)?.avatar} name={(user as any)?.name} /> : <RaphaelChatAvatar />}
                  <div
                    data-copilot-bubble="true"
                    className={`max-w-[calc(100%-40px)] sm:max-w-[80%] px-4 py-2.5 rounded-2xl space-y-1.5 ${
                      isUser
                        ? 'bg-[#D4AF37] text-black font-medium rounded-tr-sm'
                        : 'bg-[#0E0E0E] light:bg-[#FFFFFF] border border-[#2A2A2A] light:border-[#E5DFD5] text-gray-200 light:text-[#171513] rounded-tl-sm'
                    }`}
                  >
                    {!isUser && (msg.sourceType || msg.confidenceLevel || msg.isOfflineResponse) && (
                      <div className="flex flex-wrap items-center gap-1.5 pb-1 border-b border-[#222222] light:border-[#EBE6DC]">
                        {msg.isOfflineResponse && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[#241A08] text-amber-400 light:bg-amber-100 light:text-amber-800 border border-[#4D3810] light:border-amber-300">
                            <WifiOff className="w-3 h-3" /> Réponse hors ligne
                          </span>
                        )}
                        {renderSourcePill(msg.sourceType)}
                        {renderConfidenceBadge(msg.confidenceLevel)}
                      </div>
                    )}

                    {isUser ? (
                      <p className="text-[13px] leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                    ) : (
                      renderFormattedText(vitrineWelcome && msg.id === 'welcome_1' ? vitrineWelcome : msg.text)
                    )}

                    {!isUser && msg.actions && msg.actions.length > 0 && (
                      <div className="pt-2 flex flex-wrap gap-2">
                        {msg.actions.map((act, actIdx) => (
                          <button
                            key={actIdx}
                            onClick={() => handleExecuteAction(act)}
                            className={`text-xs px-3 py-1.5 rounded-xl font-semibold flex items-center gap-1.5 cursor-pointer ${
                              act.actionType === 'TRIGGER_SOS'
                                ? 'bg-red-600 hover:bg-red-700 text-white'
                                : act.actionType === 'CALL_EMERGENCY'
                                ? 'bg-blue-600 hover:bg-blue-700 text-white'
                                : 'bg-[#241E0C] hover:bg-[#332A11] light:bg-[#FAF3E0] text-[#D4AF37] light:text-[#8C7322] border border-[#59481A] light:border-[#D4AF37]'
                            }`}
                          >
                            {act.label}
                          </button>
                        ))}
                      </div>
                    )}

                    <div
                      data-copilot-bubble-footer="true"
                      className={`flex items-center justify-between text-[10px] font-mono pt-1.5 border-t mt-1.5 ${
                        isUser
                          ? 'border-[#B89628]'
                          : 'border-[#222222] light:border-[#E5DFD5]'
                      }`}
                    >
                      {!isUser && msg.territorialContext?.dataTimestamp ? (
                        <span className="text-gray-400 light:text-gray-500">Synchro : {msg.territorialContext.dataTimestamp}</span>
                      ) : <span />}

                      <div className="flex items-center gap-2">
                        {/* Bouton Copier discret avec retour visuel d'encoche verte */}
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(msg.id, msg.text)}
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-sans font-medium cursor-pointer ${
                            copiedMessageId === msg.id
                              ? 'bg-[#092218] light:bg-emerald-50 text-emerald-400 light:text-emerald-700 border border-[#144632] light:border-emerald-300'
                              : isUser
                              ? 'text-black hover:bg-[#C5A028]'
                              : 'text-gray-400 light:text-[#57524D] hover:text-[#D4AF37] hover:bg-[#181818] light:hover:bg-[#F3EFE6]'
                          }`}
                          title={copiedMessageId === msg.id ? "Copié !" : "Copier le message"}
                          aria-label="Copier le message"
                        >
                          {copiedMessageId === msg.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-400 light:text-emerald-700" />
                              <span className="text-[10px] text-emerald-400 light:text-emerald-700 font-semibold">Copié</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline text-[10px]">Copier</span>
                            </>
                          )}
                        </button>

                        {!isUser && isSpeechSynthesisSupported && (
                          <button
                            type="button"
                            onClick={() => speakMessage(msg.id, msg.text)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-sans font-semibold cursor-pointer ${
                              playingMessageId === msg.id
                                ? 'bg-[#2A0F14] light:bg-rose-50 text-rose-400 light:text-rose-700 border border-[#6E1D2A] light:border-rose-300'
                                : 'bg-[#241E0C] hover:bg-[#332A11] light:bg-[#FAF3E0] light:hover:bg-[#F2E6C2] text-[#D4AF37] light:text-[#8C7322] border border-[#59481A] light:border-[#D4AF37]'
                            }`}
                            title={playingMessageId === msg.id ? "Arrêter la lecture vocale" : "Écouter la réponse de Raphaël (synthèse vocale en français)"}
                          >
                            {playingMessageId === msg.id ? (
                              <>
                                <Square className="w-3.5 h-3.5 fill-current" />
                                <span>Arrêter</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#8C7322]" />
                                <span>Écouter</span>
                              </>
                            )}
                          </button>
                        )}

                        <span className={`inline-flex items-center gap-1 ${isUser ? 'text-black font-semibold' : 'text-gray-400 light:text-gray-500'}`} title={isUser && msg.sendStatus === 'sending' ? "Envoi en cours..." : undefined}>
                          {isUser && msg.sendStatus === 'sending' && (
                            <RefreshCw className="w-3 h-3 animate-spin text-black mr-0.5" />
                          )}
                          {msg.timestamp}
                        </span>
                      </div>
                    </div>
                  </div>
                  </div>

                  {/* Bouton discret de feedback sous la réponse de Raphaël si bug ou idée détecté */}
                  {!isUser && feedbackIntent && isLastAssistantMessageInBlock && (
                    <div className="mt-2 pl-1 max-w-[92%] sm:max-w-[80%]">
                      {submittedFeedbackMessageIds[msg.id] ? (
                        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#141414] light:bg-[#F3EFE6] text-emerald-400 light:text-emerald-700 border border-[#2A2A2A] light:border-[#E5DFD5]">
                          <span>✓ Envoyé</span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setFeedbackModal({
                            isOpen: true,
                            type: feedbackIntent,
                            initialDescription: prevUserMsg?.text || '',
                            messageId: msg.id
                          })}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#141414] light:bg-[#F3EFE6] hover:bg-[#241E0C] light:hover:bg-[#EAE3D2] text-gray-200 light:text-gray-800 hover:text-[#D4AF37] border border-[#2A2A2A] light:border-[#E5DFD5] cursor-pointer"
                        >
                          <span>{feedbackIntent === 'BUG' ? '🛠️' : '💡'}</span>
                          <span>{feedbackIntent === 'BUG' ? "Envoyer ce bug à l'équipe" : "Envoyer cette suggestion à l'équipe"}</span>
                        </button>
                      )}
                    </div>
                  )}

                  {!isUser && msg.suggestions && msg.suggestions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2.5 max-w-[92%] sm:max-w-[80%] pl-1">
                      {msg.suggestions.map((sug, sIdx) => (
                        <button
                          key={sIdx}
                          onClick={() => handleSend(sug)}
                          disabled={isTyping}
                          className="text-[11px] px-3 py-1.5 rounded-xl bg-[#141414] light:bg-[#F3EFE6] hover:bg-[#241E0C] light:hover:bg-[#EAE3D2] text-gray-200 light:text-gray-800 hover:text-[#D4AF37] border border-[#2A2A2A] light:border-[#E5DFD5] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                          <span>{sug}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {isTyping && (
              <div className="flex flex-col gap-1.5 w-fit">
                <div className="flex items-center gap-2" aria-label="Raphaël réfléchit">
                  <RaphaelChatAvatar />
                  <div className="flex items-center gap-1.5 px-3 py-2.5 rounded-2xl bg-[#0E0E0E] light:bg-[#FFFFFF] border border-[#59481A] light:border-[#D4AF37] w-fit">
                    {[0, 1, 2].map((i) => (
                      <span key={i} className="block w-1 h-1 rounded-full bg-[#D4AF37] animate-bounce" style={{ animationDelay: `${i * 160}ms`, animationDuration: '0.9s' }} />
                    ))}
                    <span className="text-[11px] text-gray-400 light:text-[#57524D] pl-1">Raphaël réfléchit…</span>
                  </div>
                </div>
                {showWakingServerMessage && (
                  <p className="text-[10px] text-amber-400 light:text-amber-700 px-1">
                    Raphaël met plus de temps que d'habitude à répondre, merci de patienter…
                  </p>
                )}
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* FIXED BOTTOM COMPOSER */}
          <footer
            className="shrink-0 px-3 py-2 sm:py-2.5 bg-[#0A0A0A] light:bg-[#FFFFFF] border-t border-[#2A2A2A] light:border-[#E5DFD5] z-20 font-sans afrisos-composer"
          >
            {!chatSub.active ? (
              <div className="p-2.5 bg-amber-500/10 border border-amber-500/30 rounded-xl text-center text-xs text-amber-400 max-w-4xl mx-auto flex items-center justify-center gap-2 select-text">
                <Lock className="w-4 h-4 shrink-0" />
                <span>Le dialogue avec Raphaël AI est temporairement désactivé par l'administrateur communal.</span>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  shouldAutoSendVoiceRef.current = false;
                  if (isListening && recognitionRef.current) {
                    try { recognitionRef.current.stop(); } catch {}
                    setIsListening(false);
                  }
                  handleSend();
                }}
                className="flex flex-col gap-1.5 max-w-4xl mx-auto"
              >
                {/* Image / File Thumbnail Preview if attached */}
                {attachedImage && (
                  <div className="relative inline-flex items-center gap-2 p-1.5 rounded-xl bg-black/60 light:bg-gray-200 border border-[#D4AF37]/50 w-fit">
                    {attachedImage.mimeType.startsWith('image/') ? (
                      <img src={attachedImage.base64} alt="Aperçu" className="w-12 h-12 object-cover rounded-lg" />
                    ) : (
                      <div className="w-12 h-12 rounded-lg bg-[#D4AF37]/20 flex items-center justify-center text-[#D4AF37]">
                        <Paperclip className="w-5 h-5" />
                      </div>
                    )}
                    <div className="text-xs text-gray-200 light:text-gray-800 pr-5">
                      <span className="font-bold block">Fichier joint</span>
                      <span className="text-[10px] text-[#D4AF37]">Prêt pour analyse</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAttachedImage(null);
                        if (fileInputRef.current) fileInputRef.current.value = '';
                      }}
                      className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-600 text-white flex items-center justify-center shadow-md hover:bg-red-700 cursor-pointer"
                      title="Retirer la pièce jointe"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}

                {/* Bannière visuelle d'écoute vocale active avec ondes animées */}
                {isListening && (
                  <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-400 text-xs font-mono animate-in fade-in slide-in-from-bottom-1">
                    <div className="flex items-center gap-2">
                      <span className="relative flex h-2.5 w-2.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500"></span>
                      </span>
                      <span className="font-bold text-[11px] sm:text-xs">🎙️ Raphaël vous écoute... Parlez en continu</span>
                    </div>
                    <button type="button" onClick={toggleListening} className="px-2 py-0.5 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer">Arrêter</button>
                    {/* Ondes sonores animées */}
                    <div className="flex items-center gap-0.5 h-3">
                      <span className="w-0.5 h-full bg-rose-400 rounded-full animate-pulse" style={{ animationDuration: '400ms' }}></span>
                      <span className="w-0.5 h-2 bg-rose-400 rounded-full animate-pulse" style={{ animationDuration: '600ms' }}></span>
                      <span className="w-0.5 h-full bg-rose-400 rounded-full animate-pulse" style={{ animationDuration: '300ms' }}></span>
                      <span className="w-0.5 h-1.5 bg-rose-400 rounded-full animate-pulse" style={{ animationDuration: '500ms' }}></span>
                    </div>
                  </div>
                )}

                {chatNotice && (
                  <div
                    role="status"
                    onClick={() => setChatNotice(null)}
                    className="px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-300 light:text-amber-800 text-xs leading-snug cursor-pointer"
                  >
                    {chatNotice}
                  </div>
                )}

                <div className="flex items-end gap-1.5 sm:gap-2 w-full">
                  <input 
                    type="file" 
                    ref={fileInputRef} 
                    onChange={handleImageSelect} 
                    accept="image/*" 
                    className="hidden" 
                  />

                  <div className="relative flex-1">
                    {/* Petit bouton flottant : ouvre les outils (micro, photo, live) */}
                    <button
                      type="button"
                      onClick={() => setShowToolsMenu((v) => !v)}
                      aria-label="Outils : micro, photo, live"
                      className={`absolute -top-3.5 left-2 z-10 h-7 w-7 rounded-full border shadow-md flex items-center justify-center transition-all active:scale-90 cursor-pointer ${
                        showToolsMenu || isListening || isLive
                          ? 'bg-[#D4AF37] border-[#D4AF37] text-black'
                          : 'bg-[#141414] light:bg-[#FFFDF8] border-[#D4AF37]/60 text-[#D4AF37] light:text-[#8C7322]'
                      }`}
                    >
                      <span className={`text-lg leading-none font-bold transition-transform ${showToolsMenu ? 'rotate-45' : ''}`}>+</span>
                    </button>
                    {showToolsMenu && (
                      <>
                        <div className="fixed inset-0 z-20" onClick={() => setShowToolsMenu(false)} />
                        <div className="absolute bottom-full left-0 mb-5 z-30 w-56 rounded-2xl bg-[#141414] light:bg-white border border-[#D4AF37]/40 shadow-2xl p-1.5 flex flex-col gap-1 animate-in fade-in slide-in-from-bottom-1">
                          <button
                            type="button"
                            onClick={() => { setShowToolsMenu(false); toggleListening(); }}
                            className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-sm font-bold text-gray-200 light:text-gray-800 hover:bg-[#D4AF37]/15 cursor-pointer"
                          >
                            <Mic className="w-4 h-4 text-[#D4AF37] light:text-[#8C7322] shrink-0" />
                            {isListening ? 'Arrêter la dictée' : 'Dicter un message'}
                          </button>
                          {raphaelConfig.photoAnalysisEnabled && canUseSkill('visual_analysis') && (
                            <button
                              type="button"
                              onClick={() => { setShowToolsMenu(false); fileInputRef.current?.click(); }}
                              disabled={isTyping}
                              className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-sm font-bold text-gray-200 light:text-gray-800 hover:bg-[#D4AF37]/15 cursor-pointer disabled:opacity-40"
                            >
                              <Paperclip className="w-4 h-4 text-[#D4AF37] light:text-[#8C7322] shrink-0" />
                              Joindre une photo
                            </button>
                          )}
                          {canUseSkill('voice_live') && (
                            <button
                              type="button"
                              onClick={() => { setShowToolsMenu(false); toggleLive(); }}
                              disabled={isTyping}
                              className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-sm font-bold text-gray-200 light:text-gray-800 hover:bg-[#D4AF37]/15 cursor-pointer disabled:opacity-40"
                            >
                              <Radio className="w-4 h-4 text-[#D4AF37] light:text-[#8C7322] shrink-0" />
                              {isLive ? 'Arrêter le Live' : 'Passer en Live'}
                            </button>
                          )}
                        </div>
                      </>
                    )}
                    <textarea
                      ref={textareaRef}
                      rows={1}
                      enterKeyHint="enter"
                      placeholder={isListening ? "🎙️ Écoute en direct..." : "Écrire à Raphaël…"}
                      value={inputQuery}
                      maxLength={1000}
                      onChange={(e) => {
                        let v = e.target.value;
                        if (v.length > 1000) { v = v.slice(0, 1000); showNotice('Message limité à 1000 caractères : envoie le reste dans un second message.'); }
                        setInputQuery(v);
                        latestQueryRef.current = v;
                      }}
                      onKeyDown={(e) => {
                        // Détection appareil mobile / écran tactile
                        const isMobile = typeof window !== 'undefined' && (
                          (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
                          ('ontouchstart' in window && window.innerWidth <= 1024) ||
                          /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || '')
                        );

                        if (e.key === 'Enter') {
                          // Sur mobile (écran tactile) : Entrée / flèche du clavier virtuel va TOUJOURS à la ligne, ne jamais envoyer
                          if (isMobile) {
                            return;
                          }

                          // Sur ordinateur (clavier physique) : Entrée seule envoie, Maj+Entrée saute une ligne
                          if (!e.shiftKey) {
                            e.preventDefault();
                            shouldAutoSendVoiceRef.current = false;
                            if (isListening && recognitionRef.current) {
                              try { recognitionRef.current.stop(); } catch {}
                              setIsListening(false);
                            }
                            handleSend();
                          }
                        }
                      }}
                      disabled={isTyping}
                      className={`w-full py-3 pl-3.5 pr-8 rounded-xl bg-[#141414] light:bg-[#F3EFE6] border transition-colors text-sm sm:text-sm text-[#171513] dark:text-white placeholder-gray-500 light:placeholder-gray-400 focus:outline-none resize-none min-h-[48px] max-h-[140px] overflow-y-auto no-scrollbar leading-relaxed ${
                        isListening
                          ? 'border-rose-500 ring-2 ring-rose-500/30'
                          : 'border-[#2A2A2A] light:border-[#E5DFD5] focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]'
                      }`}
                    />
                    {inputQuery.trim().length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setInputQuery('');
                          latestQueryRef.current = '';
                          if (textareaRef.current) {
                            textareaRef.current.style.height = '48px';
                          }
                        }}
                        className="absolute right-2.5 top-2.5 text-gray-400 hover:text-white p-1 text-xs"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  {/* Bouton d'Arrêt d'urgence (Stop / Couper la parole) quand Raphaël répond ou parle */}
                  {(isTyping || isSpeaking) ? (
                    <button
                      type="button"
                      onClick={stopGeneration}
                      className="h-12 px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold shadow-md shadow-red-600/30 transition-all active:scale-95 flex items-center gap-1.5 shrink-0 cursor-pointer animate-in fade-in"
                      title="Arrêter la réponse et couper la parole"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span className="text-xs">Stop</span>
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={(!inputQuery.trim() && !attachedImage)}
                      className="h-12 w-12 rounded-xl bg-[#D4AF37] hover:bg-[#F3C649] text-black font-extrabold shadow-sm shadow-[#D4AF37]/20 transition-all disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 flex items-center justify-center shrink-0 cursor-pointer"
                      title="Envoyer le message"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </form>
            )}
          </footer>
        </>
      )}

      {/* Écran LIVE : conversation vocale en direct, sans fil de discussion */}
      {isLive && (() => {
        const lastReply = [...messages].reverse().find((m) => m.sender === 'copilot');
        const status = isListening ? 'Je t’écoute…' : isTyping ? 'Je réfléchis…' : isSpeaking ? 'Raphaël te parle' : 'Un instant…';
        const tone = isListening ? 'rose' : isSpeaking ? 'amber' : 'sky';
        const ring = tone === 'rose' ? 'bg-rose-500' : tone === 'amber' ? 'bg-[#D4AF37]' : 'bg-sky-400';
        return (
          <div className="fixed inset-0 z-[320] flex flex-col items-center justify-between px-6 py-10 bg-gradient-to-b from-[#0B0B10] via-[#14110A] to-[#0B0B10] text-white animate-in fade-in">
            <div className="text-center">
              <div className="text-[11px] font-mono uppercase tracking-[0.3em] text-[#D4AF37]">Raphaël AI · Live</div>
              <div className="mt-1 text-xs text-gray-400">Conversation vocale en direct</div>
            </div>

            <div className="flex flex-col items-center gap-8 w-full max-w-md">
              <div className="relative flex items-center justify-center h-52 w-52">
                <span className={`absolute inline-flex h-full w-full rounded-full opacity-20 animate-ping ${ring}`} style={{ animationDuration: isListening ? '1.4s' : '2.4s' }} />
                <span className={`absolute inline-flex h-40 w-40 rounded-full opacity-30 animate-pulse ${ring}`} />
                <span className={`relative flex h-28 w-28 items-center justify-center rounded-full shadow-2xl ${ring}`}>
                  {isListening ? <Mic className="w-10 h-10 text-white" /> : isSpeaking ? <Volume2 className="w-10 h-10 text-black" /> : <Radio className="w-10 h-10 text-white" />}
                </span>
              </div>

              <div className="text-xl font-extrabold tracking-wide">{status}</div>

              <div className="w-full min-h-[84px] text-center">
                {isListening && inputQuery.trim() ? (
                  <p className="text-base text-rose-200 leading-relaxed">« {inputQuery.trim()} »</p>
                ) : lastReply?.text ? (
                  <p className="text-sm text-gray-300 leading-relaxed line-clamp-5">{lastReply.text}</p>
                ) : (
                  <p className="text-sm text-gray-500">Parle naturellement, je te réponds à voix haute.</p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={toggleLive}
              className="h-14 px-8 rounded-full bg-red-600 hover:bg-red-700 text-white font-extrabold text-sm shadow-lg shadow-red-600/40 active:scale-95 cursor-pointer"
            >
              Terminer le Live
            </button>
          </div>
        );
      })()}

      {/* Fenêtres modales de retour (Bug / Suggestion) */}
      {feedbackModal?.isOpen && feedbackModal.type === 'BUG' && (
        <BugReportView
          isModal={true}
          initialDescription={feedbackModal.initialDescription}
          source="raphael"
          onClose={() => {
            const msgId = feedbackModal.messageId;
            const submitted = hasJustSubmittedFeedback === msgId || (msgId && submittedFeedbackMessageIds[msgId]);
            setFeedbackModal(null);
            setHasJustSubmittedFeedback(null);
            if (msgId && submitted) {
              setTimeout(() => {
                const confirmationMsg: CopilotMessage = {
                  id: `conf_${Date.now()}`,
                  sender: 'copilot',
                  text: "Merci, j'ai transmis ton retour à l'équipe 🙏",
                  timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
                };
                setMessages(prev => [...prev, confirmationMsg]);
              }, 150);
            }
          }}
          onSuccess={() => {
            const msgId = feedbackModal.messageId;
            if (msgId) {
              setSubmittedFeedbackMessageIds(prev => ({ ...prev, [msgId]: true }));
              setHasJustSubmittedFeedback(msgId);
            }
          }}
        />
      )}

      {feedbackModal?.isOpen && feedbackModal.type === 'SUGGESTION' && (
        <SuggestionView
          isModal={true}
          initialDescription={feedbackModal.initialDescription}
          source="raphael"
          onClose={() => {
            const msgId = feedbackModal.messageId;
            const submitted = hasJustSubmittedFeedback === msgId || (msgId && submittedFeedbackMessageIds[msgId]);
            setFeedbackModal(null);
            setHasJustSubmittedFeedback(null);
            if (msgId && submitted) {
              setTimeout(() => {
                const confirmationMsg: CopilotMessage = {
                  id: `conf_${Date.now()}`,
                  sender: 'copilot',
                  text: "Merci, j'ai transmis ton retour à l'équipe 🙏",
                  timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
                };
                setMessages(prev => [...prev, confirmationMsg]);
              }, 150);
            }
          }}
          onSuccess={() => {
            const msgId = feedbackModal.messageId;
            if (msgId) {
              setSubmittedFeedbackMessageIds(prev => ({ ...prev, [msgId]: true }));
              setHasJustSubmittedFeedback(msgId);
            }
          }}
        />
      )}

      {/* MODALE BOUTIQUE DE TECHNIQUES RAPHAËL */}
      {isFounderUser && isVitrineOpen && <RaphaelVitrineModal onClose={() => setIsVitrineOpen(false)} />}
      <RaphaelSkillShopModal
        isOpen={isShopModalOpen}
        onClose={() => setIsShopModalOpen(false)}
        skillNodes={skillNodes}
        progress={progress}
        onPurchaseSuccess={() => {
          fetchProgress();
        }}
      />

    </div>
  );
};

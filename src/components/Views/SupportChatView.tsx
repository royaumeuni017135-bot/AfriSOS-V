import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Send, 
  ShieldCheck, 
  Clock, 
  CheckCheck, 
  MessageSquare,
  AlertCircle,
  Loader2,
  Info
} from 'lucide-react';
import { collection, query, where, orderBy, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../../config/firebase';
import { SentinelleUser } from '../../types';
import { PageHeader } from '../Navigation/PageHeader';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { subscribeToFaqSettings, FAQCategoryData, INITIAL_FAQ_DATA, FAQ_ITEM_MODULES } from '../../services/faqConfigService';
import { SupportAutoAssistant } from './SupportAutoAssistant';
import { BotLine, BotState, botHandle, buildBotCategories, menuText } from '../../utils/supportBot';

export type SupportStatus = 'AWAITING_FOUNDER' | 'ANSWERED' | 'CLOSED';

export interface FirestoreSupportMessage {
  id: string;
  senderRole: 'USER' | 'FOUNDER';
  text: string;
  createdAt?: any;
}

export interface FirestoreSupportConversation {
  id: string;
  userId: string;
  userDisplayName: string;
  status: SupportStatus;
  createdAt: string;
  updatedAt: string;
  lastMessagePreview?: string;
  unreadByFounder?: number;
  unreadByUser?: number;
}

interface SupportChatViewProps {
  onBack: () => void;
  user: SentinelleUser;
  initialText?: string;
}

export const SupportChatView: React.FC<SupportChatViewProps> = ({
  onBack,
  user,
  initialText
}) => {
  const [conversation, setConversation] = useState<FirestoreSupportConversation | null>(null);
  const [messages, setMessages] = useState<FirestoreSupportMessage[]>([]);
  const [inputText, setInputText] = useState(initialText || '');
  const [sendStatus, setSendStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isInitialLoading, setIsInitialLoading] = useState(true);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Assistant automatique (menu numéroté, sans IA) : répond d'abord ; le reste part vers l'équipe
  const { isModuleVisible } = useModuleRegistry();
  const [faqCats, setFaqCats] = useState<FAQCategoryData[]>(INITIAL_FAQ_DATA);
  useEffect(() => subscribeToFaqSettings(setFaqCats), []);
  const botCats = useMemo(() => buildBotCategories(faqCats as any, isModuleVisible, FAQ_ITEM_MODULES), [faqCats, isModuleVisible]);
  const [botState, setBotState] = useState<BotState>({ level: 'menu' });
  const [botLog, setBotLog] = useState<BotLine[]>([]);
  const [botOpen, setBotOpen] = useState(true);
  const botSeq = useRef(0);
  useEffect(() => {
    if (botCats.length > 0 && botLog.length === 0) {
      botSeq.current += 1;
      setBotLog([{ id: botSeq.current, from: 'bot', text: menuText(botCats) }]);
    }
  }, [botCats, botLog.length]);
  /** true = le robot a répondu (rien n'est envoyé à l'équipe) */
  const runBot = (text: string): boolean => {
    if (botCats.length === 0) return false;
    const r = botHandle(botState, text, botCats);
    setBotState(r.state);
    if (!r.handled) return false;
    setBotLog(prev => [
      ...prev,
      { id: ++botSeq.current, from: 'user' as const, text },
      ...r.replies.map(rep => ({ id: ++botSeq.current, from: 'bot' as const, text: rep })),
    ].slice(-30));
    setBotOpen(true);
    return true;
  };

  // 1. Écoute temps réel de la conversation citoyenne sur Firestore
  useEffect(() => {
    if (!db || !user?.id) {
      setIsInitialLoading(false);
      return;
    }

    try {
      const qConv = query(
        collection(db, 'supportConversations'),
        where('userId', '==', user.id)
      );

      const unsubscribeConv = onSnapshot(
        qConv,
        (snap) => {
          setIsInitialLoading(false);
          if (snap.empty) {
            setConversation(null);
            setMessages([]);
            return;
          }

          const convs: FirestoreSupportConversation[] = snap.docs.map(d => ({
            id: d.id,
            ...(d.data() as any)
          }));

          // Privilégier la conversation ouverte (AWAITING_FOUNDER ou ANSWERED) ou la plus récente
          const open = convs.find(c => c.status === 'AWAITING_FOUNDER' || c.status === 'ANSWERED') 
            || convs.sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime())[0];

          setConversation(open);

          // Si des messages non lus par l'utilisateur existent, marquer comme lu côté serveur
          if (open && (open.unreadByUser || 0) > 0) {
            markConversationAsRead(open.id);
          }
        },
        (err) => {
          console.warn('[SupportChatView] Firestore conversation notice:', err.message);
          setIsInitialLoading(false);
        }
      );

      return () => unsubscribeConv();
    } catch (e) {
      console.warn('[SupportChatView] Query attach error:', e);
      setIsInitialLoading(false);
    }
  }, [user?.id]);

  // 2. Écoute temps réel de la sous-collection messages
  useEffect(() => {
    if (!db || !conversation?.id) {
      setMessages([]);
      return;
    }

    try {
      const qMsgs = query(
        collection(db, 'supportConversations', conversation.id, 'messages'),
        orderBy('createdAt', 'asc')
      );

      const unsubscribeMsgs = onSnapshot(
        qMsgs,
        (snap) => {
          const list: FirestoreSupportMessage[] = snap.docs.map(d => ({
            id: d.id,
            ...(d.data() as any)
          }));
          setMessages(list);

          // Si un nouveau message arrive alors que le fil est ouvert
          if (conversation && (conversation.unreadByUser || 0) > 0) {
            markConversationAsRead(conversation.id);
          }
        },
        (err) => {
          console.warn('[SupportChatView] Firestore messages notice:', err.message);
        }
      );

      return () => unsubscribeMsgs();
    } catch (e) {
      console.warn('[SupportChatView] Messages query attach error:', e);
    }
  }, [conversation?.id]);

  // Défilement automatique vers le bas
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sendStatus]);

  // Marquer la conversation comme lue côté serveur
  const markConversationAsRead = async (convId: string) => {
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;

      await fetch('/api/support/read', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ conversationId: convId })
      });
    } catch (e) {
      console.warn('[SupportChatView] Read notice:', e);
    }
  };

  // Envoi de message via le serveur souverain POST /api/support/message
  const handleSendMessage = async () => {
    const trimmed = inputText.trim();
    if (!trimmed || sendStatus === 'sending') return;

    // Salutation ou numéro : réponse automatique, rien n'est envoyé à l'équipe
    if (runBot(trimmed)) {
      setInputText('');
      setErrorMessage(null);
      return;
    }

    if (!navigator.onLine) {
      setErrorMessage('Connexion réseau indisponible. Veuillez vérifier votre connexion Internet.');
      setSendStatus('error');
      return;
    }

    setSendStatus('sending');
    setErrorMessage(null);

    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        throw new Error('Votre session a expiré. Veuillez vous reconnecter.');
      }

      const response = await fetch('/api/support/message', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          text: trimmed,
          userDisplayName: user?.name || 'Citoyen'
        })
      });

      if (response.status === 429) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.error || 'Limite de messages atteinte. Veuillez patienter avant de renvoyer un message.');
      }

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.error || `Erreur d'envoi (${response.status}).`);
      }

      setInputText('');
      setSendStatus('sent');
      setTimeout(() => {
        setSendStatus('idle');
      }, 2500);
      setTimeout(() => inputRef.current?.focus(), 60);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Échec de transmission du message.');
      setSendStatus('error');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const getStatusBadge = (status?: SupportStatus) => {
    switch (status) {
      case 'AWAITING_FOUNDER':
        return {
          label: 'En attente de prise en charge',
          className: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
        };
      case 'ANSWERED':
        return {
          label: 'Réponse de l’équipe reçue',
          className: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
        };
      case 'CLOSED':
        return {
          label: 'Dossier résolu et clôturé',
          className: 'bg-gray-500/15 text-gray-600 dark:text-gray-400 border-gray-500/30'
        };
      default:
        return {
          label: 'Assistance officielle disponible',
          className: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30'
        };
    }
  };

  const statusBadge = getStatusBadge(conversation?.status);

  return (
    <div className="flex flex-col h-full w-full max-w-2xl mx-auto bg-[#FBF9F4] dark:bg-[#050505] text-[#171513] dark:text-[#F5F1E6] font-sans antialiased select-none">
      
      {/* 1. Header Support */}
      <PageHeader
        title="Support & Assistance"
        subtitle="Équipe officielle d’assistance AfriSOS"
        icon={MessageSquare}
        onBack={onBack}
        className="mx-0 mt-0 rounded-none mb-0"
        rightAction={
          <div className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold border shrink-0 flex items-center gap-1 ${statusBadge.className}`}>
            <span>{statusBadge.label}</span>
          </div>
        }
      />

      {/* 2. Message d'accueil sobre & certifié */}
      <div className="px-4 py-2 bg-[#FAF7F0] dark:bg-[#0A0A0A] border-b border-[#E5E0D5] dark:border-gray-800/80 text-[11px] text-[#6B6661] dark:text-gray-400 flex items-center gap-2 shrink-0">
        <ShieldCheck className="w-4 h-4 text-[#D4AF37] shrink-0" />
        <span className="truncate">
          Un assistant automatique répond d’abord. Pour un conseiller officiel, écrivez votre message.
        </span>
      </div>

      {/* 3. Fil de conversation direct */}
      <main className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5 afrisos-keyboard-scroll-pad">
        {botCats.length > 0 && (
          <SupportAutoAssistant
            log={botLog}
            state={botState}
            cats={botCats}
            open={botOpen}
            onToggle={() => setBotOpen(o => !o)}
            onChoose={(c) => { runBot(c); }}
          />
        )}
        
        {isInitialLoading ? (
          <div className="py-12 text-center text-xs font-mono text-gray-500 flex flex-col items-center gap-2">
            <Loader2 className="w-5 h-5 text-[#D4AF37] animate-spin" />
            <span>Connexion au canal d'assistance...</span>
          </div>
        ) : messages.length === 0 ? (
          <div className="p-6 text-center bg-white dark:bg-[#0E0E0E] rounded-3xl border border-[#E5E0D5] dark:border-gray-800 space-y-2 shadow-xs my-6">
            <div className="w-12 h-12 rounded-2xl bg-[#D4AF37]/15 text-[#D4AF37] flex items-center justify-center mx-auto">
              <MessageSquare className="w-6 h-6" />
            </div>
            <h3 className="text-xs font-black uppercase tracking-wider text-[#171513] dark:text-white font-serif">
              Comment pouvons-nous vous aider ?
            </h3>
            <p className="text-[11.5px] text-[#6B6661] dark:text-gray-400 max-w-sm mx-auto leading-relaxed">
              Décrivez votre demande ci-dessous (incident, recharge, compte ou question). Un membre de l'équipe vous répondra ici en temps réel.
            </p>
          </div>
        ) : (
          messages.map((m) => {
            const isUser = m.senderRole === 'USER';
            let formattedTime = 'À l’instant';
            if (m.createdAt) {
              try {
                const dateObj = typeof m.createdAt.toDate === 'function' 
                  ? m.createdAt.toDate() 
                  : new Date(m.createdAt);
                if (!isNaN(dateObj.getTime())) {
                  formattedTime = dateObj.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
                }
              } catch {
                formattedTime = 'Récent';
              }
            }

            return (
              <div 
                key={m.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} space-y-1 animate-in fade-in duration-150`}
              >
                {/* Entête du message */}
                <div className="flex items-center gap-1.5 px-1">
                  {!isUser && (
                    <span className="px-1.5 py-0.2 rounded bg-[#D4AF37]/15 text-[#D4AF37] text-[9px] font-mono font-bold border border-[#D4AF37]/30">
                      Officiel
                    </span>
                  )}
                  <span className="text-[10px] font-mono font-medium text-[#6B6661] dark:text-gray-400">
                    {isUser ? 'Vous' : 'Conseiller AfriSOS'}
                  </span>
                  <span className="text-[9px] font-mono text-[#A8A29E] dark:text-gray-500">
                    {formattedTime}
                  </span>
                </div>

                {/* Bulle de texte */}
                <div 
                  className={`max-w-[85%] sm:max-w-[78%] px-4 py-3 rounded-2xl text-xs sm:text-[13px] leading-relaxed break-words shadow-xs ${
                    isUser
                      ? 'bg-[#D4AF37] text-black font-medium rounded-tr-xs'
                      : 'bg-white dark:bg-[#141417] text-[#171513] dark:text-[#F5F1E6] border border-[#E5E0D5] dark:border-gray-800 rounded-tl-xs'
                  }`}
                >
                  {m.text}
                </div>

                {/* Statut de lecture pour l'expéditeur */}
                {isUser && (
                  <div className="flex items-center gap-1 text-[9px] font-mono text-[#A8A29E] dark:text-gray-500 pr-1">
                    <CheckCheck className="w-3 h-3 text-emerald-500" />
                    <span>Transmis</span>
                  </div>
                )}
              </div>
            );
          })
        )}

        <div ref={messagesEndRef} />
      </main>

      {/* 4. Barre de saisie Android-first */}
      <footer className="p-3 bg-white dark:bg-[#0E0E0E] border-t border-[#E5E0D5] dark:border-gray-800 shrink-0 space-y-2 afrisos-composer">
        {errorMessage && (
          <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs flex items-center gap-2 animate-in fade-in">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="flex-1">{errorMessage}</span>
          </div>
        )}

        {sendStatus === 'sent' && (
          <div className="px-2 py-0.5 text-[10px] font-mono text-emerald-600 dark:text-emerald-400 flex items-center gap-1 animate-in fade-in">
            <CheckCheck className="w-3.5 h-3.5" />
            <span>Message envoyé à l'équipe.</span>
          </div>
        )}

        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            type="text"
            value={inputText}
            maxLength={1000}
            onChange={(e) => {
              setInputText(e.target.value);
              if (errorMessage) setErrorMessage(null);
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              conversation?.status === 'CLOSED'
                ? 'Conversation clôturée. Écrivez pour réouvrir une demande...'
                : 'Écrivez votre message à l\'équipe...'
            }
            className="flex-1 px-4 py-3 rounded-2xl bg-[#FAF7F0] dark:bg-[#181818] border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white placeholder-[#A8A29E] dark:placeholder-gray-500 focus:border-[#D4AF37] outline-none transition-all shadow-inner"
          />

          <button
            onClick={handleSendMessage}
            disabled={!inputText.trim() || sendStatus === 'sending'}
            className="p-3 rounded-2xl bg-[#D4AF37] hover:bg-[#b5952f] text-black font-bold disabled:opacity-40 transition-all active:scale-95 shadow-xs shrink-0 cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
            title="Envoyer le message"
            aria-label="Envoyer"
          >
            {sendStatus === 'sending' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
          </button>
        </div>

        <div className="flex items-center justify-between text-[9.5px] font-mono text-[#6B6661] dark:text-gray-500 px-1">
          <span className="flex items-center gap-1">
            <Info className="w-3 h-3 text-[#D4AF37] shrink-0" />
            <span>{sendStatus === 'sending' ? 'Envoi en cours...' : 'Canal direct sécurisé'}</span>
          </span>
          <span>1000 car. max</span>
        </div>
      </footer>

    </div>
  );
};

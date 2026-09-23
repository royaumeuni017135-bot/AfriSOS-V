import React, { useState, useEffect, useRef } from 'react';
import { 
  ArrowLeft, 
  Send, 
  ShieldCheck, 
  Clock, 
  CheckCheck, 
  MessageSquare,
  AlertCircle,
  HelpCircle,
  User,
  Info
} from 'lucide-react';
import { SentinelleUser } from '../../types';
import { 
  SupportService, 
  SupportMessage, 
  SupportConversation, 
  SupportTicketStatus 
} from '../../services/SupportService';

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
  const [conversation, setConversation] = useState<SupportConversation | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [inputText, setInputText] = useState(initialText || '');
  const [sending, setSending] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Charger la conversation et les vrais messages
  const loadChat = () => {
    const conv = SupportService.getOrCreateConversation(user);
    setConversation(conv);
    const msgs = SupportService.getMessages(user.id);
    setMessages(msgs);
    SupportService.markReadByUser(user.id);
  };

  useEffect(() => {
    loadChat();

    // Actualisation périodique pour recevoir les réponses humaines des conseillers
    const interval = setInterval(() => {
      const msgs = SupportService.getMessages(user.id);
      setMessages(prev => {
        if (msgs.length > prev.length) {
          const lastNew = msgs[msgs.length - 1];
          if (lastNew.senderRole === 'support') {
            SupportService.playInAppSupportChime();
          }
        }
        return msgs;
      });
      const allConvs = SupportService.getAllConversations();
      const updatedConv = allConvs.find(c => c.userId === user.id);
      if (updatedConv) {
        setConversation(updatedConv);
      }
      SupportService.markReadByUser(user.id);
    }, 2500);

    return () => clearInterval(interval);
  }, [user.id]);

  // Défilement automatique vers le dernier message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Envoi réel du message à l'équipe Support
  const handleSendMessage = () => {
    const trimmed = inputText.trim();
    if (!trimmed || sending) return;

    setSending(true);
    try {
      SupportService.sendMessageFromUser(user, trimmed);
      setInputText('');
      loadChat();
    } catch (err) {
      console.error('[SupportChatView] Erreur envoi message:', err);
    } finally {
      setSending(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const getStatusBadge = (status?: SupportTicketStatus) => {
    switch (status) {
      case 'NOUVEAU':
        return {
          label: 'Demande transmise',
          className: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
        };
      case 'EN_COURS':
        return {
          label: 'Pris en charge',
          className: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30'
        };
      case 'EN_ATTENTE_UTILISATEUR':
        return {
          label: 'Réponse de l’équipe',
          className: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
        };
      case 'RESOLU':
        return {
          label: 'Dossier résolu',
          className: 'bg-gray-500/15 text-gray-600 dark:text-gray-400 border-gray-500/30'
        };
      default:
        return {
          label: 'Connecté',
          className: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
        };
    }
  };

  const statusBadge = getStatusBadge(conversation?.status);

  return (
    <div className="flex flex-col h-full w-full max-w-2xl mx-auto bg-[#FBF9F4] dark:bg-[#050505] text-[#171513] dark:text-[#F5F1E6] font-sans antialiased select-none">
      
      {/* 1. Header Support Humain */}
      <header className="px-4 py-3 bg-white dark:bg-[#0E0E0E] border-b border-[#E5E0D5] dark:border-gray-800 flex items-center justify-between gap-3 sticky top-0 z-10 shadow-xs shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={onBack}
            className="p-2 rounded-xl bg-[#FAF7F0] dark:bg-[#181818] border border-[#E5E0D5] dark:border-gray-800 text-[#171513] dark:text-gray-200 hover:text-[#D4AF37] transition-all active:scale-95 cursor-pointer shrink-0"
            title="Retour"
            aria-label="Retour"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-black font-serif tracking-wide text-[#171513] dark:text-white flex items-center gap-1.5 truncate">
              <span>🆘 Support & Assistance</span>
            </h1>
            <div className="flex items-center gap-1.5 text-[10.5px] text-[#6B6661] dark:text-gray-400">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0 animate-pulse" />
              <span className="truncate">Équipe d’assistance officielle AfriSOS</span>
            </div>
          </div>
        </div>

        {/* Badge de statut du ticket */}
        <div className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold border shrink-0 flex items-center gap-1 ${statusBadge.className}`}>
          <span>{statusBadge.label}</span>
        </div>
      </header>

      {/* 2. Message d'accueil sobre & certifié */}
      <div className="px-4 py-2 bg-[#FAF7F0] dark:bg-[#0A0A0A] border-b border-[#E5E0D5] dark:border-gray-800/80 text-[11px] text-[#6B6661] dark:text-gray-400 flex items-center gap-2 shrink-0">
        <ShieldCheck className="w-4 h-4 text-[#D4AF37] shrink-0" />
        <span className="truncate">
          Vous êtes en contact avec l'équipe d'assistance AfriSOS. Échanges 100% humains et sécurisés.
        </span>
      </div>

      {/* 3. Fil de conversation direct (User <-> Équipe Support) */}
      <main className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5">
        
        {/* Message d'introduction si aucun échange */}
        {messages.length === 0 && (
          <div className="p-6 text-center bg-white dark:bg-[#0E0E0E] rounded-3xl border border-[#E5E0D5] dark:border-gray-800 space-y-2 shadow-xs my-6">
            <div className="w-12 h-12 rounded-2xl bg-[#D4AF37]/15 text-[#D4AF37] flex items-center justify-center mx-auto">
              <MessageSquare className="w-6 h-6" />
            </div>
            <h3 className="text-xs font-black uppercase tracking-wider text-[#171513] dark:text-white font-serif">
              Comment pouvons-nous vous aider ?
            </h3>
            <p className="text-[11.5px] text-[#6B6661] dark:text-gray-400 max-w-sm mx-auto leading-relaxed">
              Décrivez votre demande ci-dessous (incident technique, recharge Wallet, contestation ou compte). Un conseiller vous répondra directement ici.
            </p>
          </div>
        )}

        {/* Liste des messages réels */}
        {messages.map((m) => {
          const isUser = m.senderRole === 'user';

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
                  {isUser ? 'Vous' : m.senderName}
                </span>
                <span className="text-[9px] font-mono text-[#A8A29E] dark:text-gray-500">
                  {new Date(m.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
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
                {m.content}
              </div>

              {/* Statut de lecture pour les messages envoyés */}
              {isUser && (
                <div className="flex items-center gap-1 text-[9px] font-mono text-[#A8A29E] dark:text-gray-500 pr-1">
                  <CheckCheck className="w-3 h-3 text-emerald-500" />
                  <span>Transmis</span>
                </div>
              )}
            </div>
          );
        })}

        <div ref={messagesEndRef} />
      </main>

      {/* 4. Barre de saisie Android-first */}
      <footer className="p-3 bg-white dark:bg-[#0E0E0E] border-t border-[#E5E0D5] dark:border-gray-800 shrink-0 space-y-1.5">
        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Écrivez votre message à l'équipe..."
            className="flex-1 px-4 py-3 rounded-2xl bg-[#FAF7F0] dark:bg-[#181818] border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white placeholder-[#A8A29E] dark:placeholder-gray-500 focus:border-[#D4AF37] outline-none transition-all shadow-inner"
          />

          <button
            onClick={handleSendMessage}
            disabled={!inputText.trim() || sending}
            className="p-3 rounded-2xl bg-[#D4AF37] hover:bg-[#b5952f] text-black font-bold disabled:opacity-40 transition-all active:scale-95 shadow-xs shrink-0 cursor-pointer"
            title="Envoyer le message"
            aria-label="Envoyer"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>

        {/* Note d'information son / notifications en premier plan vs push PWA fermée */}
        <div className="flex items-center justify-between text-[9.5px] font-mono text-[#6B6661] dark:text-gray-500 px-1">
          <span className="flex items-center gap-1">
            <Info className="w-3 h-3 text-[#D4AF37] shrink-0" />
            <span>Son actif au premier plan. Push PWA fermée via futur serveur FCM.</span>
          </span>
          <span>Délai moyen : ~15 min</span>
        </div>
      </footer>

    </div>
  );
};

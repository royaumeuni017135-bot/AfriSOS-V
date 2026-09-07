import React, { useState, useEffect, useRef } from 'react';
import { 
  ArrowLeft, 
  Send, 
  ShieldCheck, 
  Clock, 
  CheckCheck, 
  HelpCircle, 
  Sparkles, 
  Info,
  Lock,
  MessageSquare
} from 'lucide-react';
import { SentinelleUser } from '../../types';
import { SupportService, SupportMessage, SupportConversation } from '../../services/SupportService';

interface SupportChatViewProps {
  onBack: () => void;
  user: SentinelleUser;
}

export const SupportChatView: React.FC<SupportChatViewProps> = ({
  onBack,
  user
}) => {
  const [conversation, setConversation] = useState<SupportConversation | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Load conversation & messages
  const loadChat = () => {
    const conv = SupportService.getOrCreateConversation(user);
    setConversation(conv);
    const msgs = SupportService.getMessages(user.id);
    setMessages(msgs);
    SupportService.markReadByUser(user.id);
  };

  useEffect(() => {
    loadChat();
    // Refresh interval every 3 seconds to pick up support replies
    const interval = setInterval(() => {
      const msgs = SupportService.getMessages(user.id);
      setMessages(msgs);
    }, 3000);

    return () => clearInterval(interval);
  }, [user]);

  // Auto scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = (textToSend?: string) => {
    const text = textToSend || inputText;
    if (!text.trim() || sending) return;

    setSending(true);
    try {
      SupportService.sendMessageFromUser(user, text);
      setInputText('');
      loadChat();
    } catch (e) {
      console.error('[SupportChat] Error sending message:', e);
    } finally {
      setSending(false);
    }
  };

  const quickTopics = [
    'Problème avec mon Wallet ou ma recharge Mobile Money',
    'Question sur mon statut Sentinelle et mes points',
    'Aide pour déclencher ou annuler une alerte SOS',
    'Information sur mon abonnement AfriSOS'
  ];

  const formatTime = (isoString: string) => {
    try {
      const date = new Date(isoString);
      return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  return (
    <div className="w-full max-w-2xl mx-auto h-full flex flex-col rounded-none sm:rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border-0 sm:border border-gray-800 light:border-[#E5E0D5] shadow-xl overflow-hidden animate-in fade-in duration-200">
      
      {/* 1. Header */}
      <div className="p-3.5 sm:p-4 bg-[#121212] light:bg-[#FAF7F0] border-b border-gray-800 light:border-[#E5E0D5] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 rounded-xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-gray-300 light:text-[#171513] hover:text-[#D4AF37] transition-all active:scale-95"
            title="Retour"
            aria-label="Retour"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2.5">
            <div className="relative">
              <div className="w-10 h-10 rounded-full bg-[#1A1A1A] border-2 border-[#D4AF37] flex items-center justify-center text-[#D4AF37] font-black shadow">
                <ShieldCheck className="w-6 h-6 text-[#D4AF37]" />
              </div>
              <span className="w-3 h-3 rounded-full bg-emerald-500 border-2 border-[#121212] absolute bottom-0 right-0 animate-pulse" />
            </div>

            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="text-xs sm:text-sm font-extrabold text-white light:text-[#171513] font-serif">
                  AfriSOS Assistance
                </h2>
                <span className="px-1.5 py-0.2 rounded bg-[#D4AF37]/20 text-[#D4AF37] text-[8px] font-mono font-bold uppercase border border-[#D4AF37]/40">
                  Officiel
                </span>
              </div>
              <p className="text-[10px] text-gray-400 light:text-[#6B6661] flex items-center gap-1">
                <span>Équipe Support Client</span>
                <span>•</span>
                <span className="text-emerald-400 font-mono">En ligne 24h/24</span>
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <span className="hidden sm:inline-flex text-[10px] font-mono px-2 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 items-center gap-1">
            <Lock className="w-3 h-3" />
            Chiffré
          </span>
        </div>
      </div>

      {/* 2. Chat Body / Messages Scroll Area */}
      <div className="flex-1 p-4 overflow-y-auto space-y-4 bg-[#050505] light:bg-[#FAF7F0]/40">
        
        {/* Security Notice */}
        <div className="p-3 rounded-2xl bg-[#121212] light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] text-center space-y-1">
          <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-[#D4AF37]">
            <Lock className="w-3.5 h-3.5" />
            <span>Fil de conversation sécurisé</span>
          </div>
          <p className="text-[10px] text-gray-400 light:text-[#6B6661] max-w-sm mx-auto">
            Cet échange est strictement confidentiel entre vous et l'équipe officielle d'assistance AfriSOS.
          </p>
        </div>

        {/* Quick Suggestion Chips if few messages */}
        {messages.length <= 2 && (
          <div className="p-3.5 rounded-2xl bg-[#0F0D09] light:bg-[#FFF9EA] border border-[#D4AF37]/30 space-y-2">
            <span className="text-[10px] font-bold text-[#D4AF37] uppercase tracking-wider block font-mono">
              💡 Suggestions de sujets rapides :
            </span>
            <div className="flex flex-wrap gap-1.5">
              {quickTopics.map((topic, i) => (
                <button
                  key={i}
                  onClick={() => handleSendMessage(topic)}
                  className="px-2.5 py-1.5 rounded-xl bg-[#1A1813] light:bg-[#FFFFFF] border border-[#D4AF37]/40 hover:border-[#D4AF37] text-[11px] text-gray-200 light:text-[#171513] transition-all text-left active:scale-95"
                >
                  {topic}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Messages List */}
        {messages.map((msg) => {
          const isUser = msg.senderRole === 'user';

          return (
            <div 
              key={msg.id}
              className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} space-y-1 animate-in fade-in duration-150`}
            >
              <div className="flex items-center gap-1.5 px-1">
                <span className="text-[9px] font-mono font-bold text-gray-400">
                  {isUser ? user.name : 'AfriSOS Assistance'}
                </span>
                <span className="text-[9px] font-mono text-gray-500">
                  {formatTime(msg.timestamp)}
                </span>
              </div>

              <div 
                className={`max-w-[85%] sm:max-w-[75%] p-3.5 rounded-2xl text-xs leading-relaxed shadow-sm ${
                  isUser
                    ? 'bg-[#D4AF37] text-black font-semibold rounded-tr-none'
                    : 'bg-[#151515] light:bg-[#FFFFFF] text-white light:text-[#171513] border border-gray-800 light:border-[#E5E0D5] rounded-tl-none'
                }`}
              >
                {msg.content}
              </div>
            </div>
          );
        })}

        {/* Waiting status banner if user last message */}
        {conversation?.status === 'waiting' && (
          <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[10px] font-mono flex items-center justify-center gap-1.5">
            <Clock className="w-3.5 h-3.5 animate-spin" />
            <span>Message transmis à l'assistance. Un conseiller prend en charge votre demande...</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* 3. Bottom Input Bar */}
      <div className="p-3 sm:p-4 bg-[#121212] light:bg-[#FAF7F0] border-t border-gray-800 light:border-[#E5E0D5] shrink-0">
        <form 
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage();
          }}
          className="flex items-center gap-2"
        >
          <input 
            type="text" 
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Écrire un message à l'assistance AfriSOS..."
            className="flex-1 px-4 py-3 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] placeholder-gray-500 focus:border-[#D4AF37] outline-none shadow-sm transition-all"
          />

          <button
            type="submit"
            disabled={!inputText.trim() || sending}
            className="p-3 rounded-2xl bg-[#D4AF37] hover:bg-[#F3C649] text-black font-bold disabled:opacity-40 transition-all shadow active:scale-95 shrink-0"
            title="Envoyer"
            aria-label="Envoyer"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>

    </div>
  );
};

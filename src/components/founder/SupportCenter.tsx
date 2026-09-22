import React, { useState, useEffect } from 'react';
import { 
  MessageSquare, 
  Search, 
  Send, 
  CheckCircle2, 
  Clock, 
  User, 
  Shield, 
  MapPin, 
  RefreshCw,
  AlertCircle,
  Filter
} from 'lucide-react';
import { SentinelleUser } from '../../types';
import { SupportService, SupportConversation, SupportMessage } from '../../services/SupportService';

interface SupportCenterProps {
  currentUser: SentinelleUser;
  triggerQuickAction: (msg: string) => void;
}

export const SupportCenter: React.FC<SupportCenterProps> = ({
  currentUser,
  triggerQuickAction
}) => {
  const [conversations, setConversations] = useState<SupportConversation[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [activeMessages, setActiveMessages] = useState<SupportMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'waiting' | 'replied' | 'resolved'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const refreshData = () => {
    const all = SupportService.getAllConversations();
    setConversations(all);
    if (selectedUserId) {
      const msgs = SupportService.getMessages(selectedUserId);
      setActiveMessages(msgs);
    } else if (all.length > 0) {
      setSelectedUserId(all[0].userId);
      setActiveMessages(SupportService.getMessages(all[0].userId));
    }
  };

  useEffect(() => {
    refreshData();
  }, []);

  const selectedConv = conversations.find(c => c.userId === selectedUserId);

  const handleSelectUser = (userId: string) => {
    setSelectedUserId(userId);
    setActiveMessages(SupportService.getMessages(userId));
  };

  const handleSendReply = () => {
    if (!replyText.trim() || !selectedUserId) return;

    try {
      SupportService.sendMessageFromSupport(currentUser, selectedUserId, replyText);
      setReplyText('');
      triggerQuickAction(`Réponse envoyée à l'utilisateur #${selectedUserId.substring(0, 8)}.`);
      refreshData();
    } catch (e: any) {
      console.error('[SupportCenter] Error sending reply:', e);
    }
  };

  const handleMarkResolved = () => {
    if (!selectedUserId) return;
    SupportService.markConversationResolved(selectedUserId);
    triggerQuickAction(`Conversation avec #${selectedUserId.substring(0, 8)} marquée comme résolue.`);
    refreshData();
  };

  const filteredConversations = conversations.filter(conv => {
    if (statusFilter !== 'all' && conv.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        conv.userName.toLowerCase().includes(q) ||
        (conv.userEmail && conv.userEmail.toLowerCase().includes(q)) ||
        conv.lastMessage.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-4 animate-in fade-in duration-200 text-white light:text-[#1C1A17] select-none">
      
      {/* Header Banner */}
      <div className="p-4 rounded-3xl bg-[#0A0D14] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E2DCD2] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm">
        <div>
          <h3 className="text-xs font-black text-white light:text-[#1C1A17] font-serif uppercase tracking-wider flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#D4AF37]" />
            <span>Centre de Support & Messagerie Assistance</span>
          </h3>
          <p className="text-[11px] text-gray-400 light:text-[#6B645C] mt-0.5">
            Gérez en direct les demandes d'assistance individuelles des membres AfriSOS.
          </p>
        </div>

        <button
          onClick={refreshData}
          className="px-3.5 py-2 rounded-xl bg-gray-900 light:bg-[#FAF7F0] hover:bg-gray-800 light:hover:bg-[#EFEAE1] text-gray-300 light:text-[#1C1A17] text-xs font-mono font-bold flex items-center gap-1.5 border border-gray-800 light:border-[#E2DCD2] transition-colors min-h-[44px]"
        >
          <RefreshCw className="w-3.5 h-3.5 text-[#D4AF37]" />
          <span>Actualiser</span>
        </button>
      </div>

      {/* Main Grid: Left Conversation List, Right Active Thread */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        
        {/* Left Column: Conversations List */}
        <div className="lg:col-span-5 p-4 rounded-3xl bg-[#0A0D14] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E2DCD2] space-y-3 shadow-sm">
          
          {/* Search & Filter */}
          <div className="space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-400 light:text-[#78716A] absolute left-3 top-1/2 -translate-y-1/2" />
              <input 
                type="text" 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Chercher un utilisateur..."
                className="w-full pl-8 pr-3 py-2 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E2DCD2] text-xs text-white light:text-[#1C1A17] placeholder-gray-500 light:placeholder-[#78716A] focus:border-[#D4AF37] outline-none min-h-[44px]"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {[
                { id: 'all', label: 'Tous' },
                { id: 'waiting', label: 'En attente' },
                { id: 'replied', label: 'Répondus' },
                { id: 'resolved', label: 'Résolus' }
              ].map(f => (
                <button
                  key={f.id}
                  onClick={() => setStatusFilter(f.id as any)}
                  className={`px-3 py-1.5 rounded-xl text-[10px] font-mono font-bold whitespace-nowrap transition-all min-h-[36px] ${
                    statusFilter === f.id 
                      ? 'bg-[#D4AF37] text-black shadow font-extrabold' 
                      : 'bg-gray-900 light:bg-[#FAF7F0] text-gray-400 light:text-[#6B645C] hover:text-white light:hover:text-[#1C1A17] border border-transparent light:border-[#E2DCD2]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Conversations Items */}
          <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
            {filteredConversations.length === 0 ? (
              <div className="p-6 text-center text-gray-400 light:text-[#78716A] text-xs">
                Aucune conversation d'assistance trouvée.
              </div>
            ) : (
              filteredConversations.map(conv => {
                const isSelected = conv.userId === selectedUserId;

                return (
                  <button
                    key={conv.userId}
                    onClick={() => handleSelectUser(conv.userId)}
                    className={`w-full p-3 rounded-2xl border text-left transition-all flex items-start gap-2.5 min-h-[64px] ${
                      isSelected
                        ? 'bg-[#1A1813] light:bg-[#FAF7F0] border-[#D4AF37] light:border-[#D4AF37]'
                        : 'bg-[#0A0D14] light:bg-[#FFFFFF] border-gray-800/80 light:border-[#E2DCD2] hover:border-gray-700 light:hover:border-[#D4AF37]/50'
                    }`}
                  >
                    <img 
                      src={conv.userAvatar} 
                      alt={conv.userName} 
                      className="w-10 h-10 rounded-full object-cover border border-[#D4AF37]/50 shrink-0 mt-0.5"
                    />

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-white light:text-[#1C1A17] truncate">
                          {conv.userName}
                        </span>
                        <span className={`text-[8px] font-mono font-bold px-2 py-0.5 rounded-full ${
                          conv.status === 'waiting' 
                            ? 'bg-amber-500/20 light:bg-amber-100 text-amber-300 light:text-amber-900 border border-amber-500/30'
                            : conv.status === 'replied'
                            ? 'bg-emerald-500/20 light:bg-emerald-100 text-emerald-300 light:text-emerald-800 border border-emerald-500/30'
                            : 'bg-gray-800 light:bg-gray-200 text-gray-400 light:text-gray-700'
                        }`}>
                          {conv.status === 'waiting' ? 'En attente' : conv.status === 'replied' ? 'Répondu' : 'Résolu'}
                        </span>
                      </div>

                      <p className="text-[10.5px] text-gray-400 light:text-[#6B645C] truncate mt-0.5">
                        {conv.lastMessage}
                      </p>

                      <div className="flex items-center justify-between text-[9px] font-mono text-gray-500 light:text-[#78716A] mt-1.5">
                        <span>📍 {conv.userCity || 'Inconnu'}</span>
                        <span>{new Date(conv.lastMessageTime).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Active Thread & Agent Reply Box */}
        <div className="lg:col-span-7 p-4 rounded-3xl bg-[#0A0D14] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E2DCD2] flex flex-col h-[600px] shadow-sm">
          {selectedConv ? (
            <>
              {/* Thread Header */}
              <div className="pb-3 border-b border-gray-800 light:border-[#E2DCD2] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-3">
                  <img 
                    src={selectedConv.userAvatar} 
                    alt={selectedConv.userName} 
                    className="w-10 h-10 rounded-full object-cover border-2 border-[#D4AF37]"
                  />
                  <div>
                    <h4 className="text-xs font-bold text-white light:text-[#1C1A17] flex items-center gap-1.5">
                      <span>{selectedConv.userName}</span>
                      <span className="text-[10px] font-mono text-gray-400 light:text-[#78716A]">({selectedConv.userLevel || 'Membre'})</span>
                    </h4>
                    <p className="text-[10px] text-gray-400 light:text-[#78716A] font-mono">
                      {selectedConv.userEmail || 'Aucun e-mail'} • Score de confiance: {selectedConv.userTrustScore || 50}
                    </p>
                  </div>
                </div>

                <button
                  onClick={handleMarkResolved}
                  className="px-3.5 py-2 rounded-xl bg-emerald-500/20 light:bg-emerald-100 hover:bg-emerald-500/30 text-emerald-300 light:text-emerald-800 font-mono font-bold text-xs border border-emerald-500/30 flex items-center gap-1 transition-colors shrink-0 min-h-[44px]"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Résoudre</span>
                </button>
              </div>

              {/* Thread Messages */}
              <div className="flex-1 p-3.5 overflow-y-auto space-y-3 bg-[#050505] light:bg-[#FAF7F0] rounded-2xl border border-gray-800/80 light:border-[#E2DCD2] my-3">
                {activeMessages.map(m => {
                  const isSupport = m.senderRole === 'support';

                  return (
                    <div 
                      key={m.id}
                      className={`flex flex-col ${isSupport ? 'items-end' : 'items-start'} space-y-1`}
                    >
                      <div className="flex items-center gap-1 px-1">
                        <span className="text-[9px] font-mono text-gray-400 light:text-[#78716A]">
                          {isSupport ? 'AfriSOS Support Agent' : m.senderName}
                        </span>
                        <span className="text-[9px] font-mono text-gray-600 light:text-[#A8A29E]">
                          {new Date(m.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>

                      <div 
                        className={`max-w-[85%] p-3 rounded-2xl text-xs leading-relaxed ${
                          isSupport
                            ? 'bg-[#D4AF37] text-black font-semibold shadow-sm'
                            : 'bg-[#181818] light:bg-[#FFFFFF] text-white light:text-[#1C1A17] border border-gray-800 light:border-[#E2DCD2] shadow-sm'
                        }`}
                      >
                        {m.content}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Reply Box */}
              <div className="pt-2 border-t border-gray-800 light:border-[#E2DCD2] space-y-2 shrink-0">
                <textarea 
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Tapez la réponse officielle au membre..."
                  rows={2}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E2DCD2] text-xs text-white light:text-[#1C1A17] placeholder-gray-500 light:placeholder-[#78716A] focus:border-[#D4AF37] outline-none resize-none"
                />

                <div className="flex justify-end">
                  <button
                    onClick={handleSendReply}
                    disabled={!replyText.trim()}
                    className="px-5 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#F3C649] text-black font-extrabold text-xs disabled:opacity-40 flex items-center gap-1.5 transition-all shadow min-h-[44px]"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Envoyer la réponse officielle</span>
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center text-gray-400 light:text-[#78716A] space-y-2">
              <MessageSquare className="w-8 h-8 text-[#D4AF37] opacity-50" />
              <p className="text-xs font-bold text-white light:text-[#1C1A17]">Sélectionnez une conversation</p>
              <p className="text-[11px] text-gray-400 light:text-[#78716A]">Choisissez un utilisateur à gauche pour consulter son historique d'assistance.</p>
            </div>
          )}
        </div>

      </div>

    </div>
  );
};

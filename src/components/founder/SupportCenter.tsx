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
    <div className="space-y-4 animate-in fade-in duration-200">
      
      {/* Header Banner */}
      <div className="p-4 rounded-2xl bg-[#0A0A0A] border border-gray-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-xs font-black text-white font-serif uppercase tracking-wider flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#D4AF37]" />
            <span>Centre de Support & Messagerie Assistance</span>
          </h3>
          <p className="text-[11px] text-gray-400">
            Gérez en direct les demandes d'assistance individuelles des membres AfriSOS.
          </p>
        </div>

        <button
          onClick={refreshData}
          className="px-3 py-1.5 rounded-xl bg-gray-900 hover:bg-gray-800 text-gray-300 text-xs font-mono font-bold flex items-center gap-1.5 border border-gray-800 transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5 text-[#D4AF37]" />
          <span>Actualiser</span>
        </button>
      </div>

      {/* Main Grid: Left Conversation List, Right Active Thread */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        
        {/* Left Column: Conversations List */}
        <div className="lg:col-span-5 p-3.5 rounded-2xl bg-[#0A0A0A] border border-gray-800 space-y-3">
          
          {/* Search & Filter */}
          <div className="space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input 
                type="text" 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Chercher un utilisateur..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-[#0A0A0A] border border-gray-800 text-xs text-white placeholder-gray-500 focus:border-[#D4AF37] outline-none"
              />
            </div>

            <div className="flex items-center gap-1 overflow-x-auto pb-1 scrollbar-none">
              {[
                { id: 'all', label: 'Tous' },
                { id: 'waiting', label: 'En attente' },
                { id: 'replied', label: 'Répondus' },
                { id: 'resolved', label: 'Résolus' }
              ].map(f => (
                <button
                  key={f.id}
                  onClick={() => setStatusFilter(f.id as any)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold whitespace-nowrap transition-all ${
                    statusFilter === f.id 
                      ? 'bg-[#D4AF37] text-black' 
                      : 'bg-gray-900 text-gray-400 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Conversations Items */}
          <div className="space-y-1.5 max-h-[500px] overflow-y-auto">
            {filteredConversations.length === 0 ? (
              <div className="p-6 text-center text-gray-500 text-xs">
                Aucune conversation d'assistance trouvée.
              </div>
            ) : (
              filteredConversations.map(conv => {
                const isSelected = conv.userId === selectedUserId;

                return (
                  <button
                    key={conv.userId}
                    onClick={() => handleSelectUser(conv.userId)}
                    className={`w-full p-2.5 rounded-xl border text-left transition-all flex items-start gap-2.5 ${
                      isSelected
                        ? 'bg-[#1A1813] border-[#D4AF37]'
                        : 'bg-[#0A0A0A] border-gray-800/80 hover:border-gray-700'
                    }`}
                  >
                    <img 
                      src={conv.userAvatar} 
                      alt={conv.userName} 
                      className="w-9 h-9 rounded-full object-cover border border-[#D4AF37]/50 shrink-0 mt-0.5"
                    />

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-white truncate">
                          {conv.userName}
                        </span>
                        <span className={`text-[8px] font-mono font-bold px-1.5 py-0.2 rounded ${
                          conv.status === 'waiting' 
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            : conv.status === 'replied'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            : 'bg-gray-800 text-gray-400'
                        }`}>
                          {conv.status === 'waiting' ? 'En attente' : conv.status === 'replied' ? 'Répondu' : 'Résolu'}
                        </span>
                      </div>

                      <p className="text-[10px] text-gray-400 truncate mt-0.5">
                        {conv.lastMessage}
                      </p>

                      <div className="flex items-center justify-between text-[9px] font-mono text-gray-500 mt-1">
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
        <div className="lg:col-span-7 p-4 rounded-2xl bg-[#0A0A0A] border border-gray-800 flex flex-col h-[600px]">
          {selectedConv ? (
            <>
              {/* Thread Header */}
              <div className="pb-3 border-b border-gray-800 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-3">
                  <img 
                    src={selectedConv.userAvatar} 
                    alt={selectedConv.userName} 
                    className="w-10 h-10 rounded-full object-cover border-2 border-[#D4AF37]"
                  />
                  <div>
                    <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                      <span>{selectedConv.userName}</span>
                      <span className="text-[10px] font-mono text-gray-400">({selectedConv.userLevel || 'Membre'})</span>
                    </h4>
                    <p className="text-[10px] text-gray-400 font-mono">
                      {selectedConv.userEmail || 'Aucun e-mail'} • Score de confiance: {selectedConv.userTrustScore || 50}
                    </p>
                  </div>
                </div>

                <button
                  onClick={handleMarkResolved}
                  className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 font-mono font-bold text-xs border border-emerald-500/30 flex items-center gap-1 transition-colors shrink-0"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Résoudre</span>
                </button>
              </div>

              {/* Thread Messages */}
              <div className="flex-1 p-3 overflow-y-auto space-y-3 bg-[#050505] rounded-xl border border-gray-800/80 my-3">
                {activeMessages.map(m => {
                  const isSupport = m.senderRole === 'support';

                  return (
                    <div 
                      key={m.id}
                      className={`flex flex-col ${isSupport ? 'items-end' : 'items-start'} space-y-1`}
                    >
                      <div className="flex items-center gap-1 px-1">
                        <span className="text-[9px] font-mono text-gray-400">
                          {isSupport ? 'AfriSOS Support Agent' : m.senderName}
                        </span>
                        <span className="text-[9px] font-mono text-gray-600">
                          {new Date(m.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>

                      <div 
                        className={`max-w-[85%] p-3 rounded-xl text-xs leading-relaxed ${
                          isSupport
                            ? 'bg-[#D4AF37] text-black font-semibold'
                            : 'bg-[#181818] text-white border border-gray-800'
                        }`}
                      >
                        {m.content}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Reply Box */}
              <div className="pt-2 border-t border-gray-800 space-y-2 shrink-0">
                <textarea 
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Tapez la réponse officielle au membre..."
                  rows={2}
                  className="w-full px-3 py-2 rounded-xl bg-[#0A0A0A] border border-gray-800 text-xs text-white focus:border-[#D4AF37] outline-none resize-none"
                />

                <div className="flex justify-end">
                  <button
                    onClick={handleSendReply}
                    disabled={!replyText.trim()}
                    className="px-4 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#F3C649] text-black font-extrabold text-xs disabled:opacity-40 flex items-center gap-1.5 transition-all shadow"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Envoyer la réponse officielle</span>
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center text-gray-500 space-y-2">
              <MessageSquare className="w-8 h-8 text-[#D4AF37] opacity-50" />
              <p className="text-xs font-bold text-white">Sélectionnez une conversation</p>
              <p className="text-[11px] text-gray-400">Choisissez un utilisateur à gauche pour consulter son historique d'assistance.</p>
            </div>
          )}
        </div>

      </div>

    </div>
  );
};

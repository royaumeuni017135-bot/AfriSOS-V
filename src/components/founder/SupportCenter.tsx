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
  Filter,
  Bug,
  Lightbulb,
  ExternalLink,
  Tag,
  CheckCheck
} from 'lucide-react';
import { SentinelleUser } from '../../types';
import { 
  SupportService, 
  SupportConversation, 
  SupportMessage,
  SupportTicketStatus 
} from '../../services/SupportService';
import { 
  UserFeedbackRepository, 
  UserFeedbackItem, 
  BugStatus, 
  SuggestionStatus 
} from '../../repositories/UserFeedbackRepository';

interface SupportCenterProps {
  currentUser: SentinelleUser;
  triggerQuickAction: (msg: string) => void;
}

export const SupportCenter: React.FC<SupportCenterProps> = ({
  currentUser,
  triggerQuickAction
}) => {
  // 3 Volets souverains séparés
  const [mainTab, setMainTab] = useState<'assistance' | 'bugs' | 'suggestions'>('assistance');

  // État Assistance Humaine
  const [conversations, setConversations] = useState<SupportConversation[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [activeMessages, setActiveMessages] = useState<SupportMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | SupportTicketStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // État Bugs & Suggestions
  const [bugs, setBugs] = useState<UserFeedbackItem[]>([]);
  const [suggestions, setSuggestions] = useState<UserFeedbackItem[]>([]);
  const [bugFilter, setBugFilter] = useState<string>('ALL');
  const [suggestionFilter, setSuggestionFilter] = useState<string>('ALL');

  const refreshData = () => {
    // 1. Charger conversations Support
    const allConvs = SupportService.getAllConversations();
    setConversations(allConvs);

    if (selectedUserId) {
      const msgs = SupportService.getMessages(selectedUserId);
      setActiveMessages(msgs);
      SupportService.markReadBySupport(selectedUserId);
    } else if (allConvs.length > 0) {
      setSelectedUserId(allConvs[0].userId);
      setActiveMessages(SupportService.getMessages(allConvs[0].userId));
      SupportService.markReadBySupport(allConvs[0].userId);
    }

    // 2. Charger Bugs & Suggestions
    setBugs(UserFeedbackRepository.getBugs());
    setSuggestions(UserFeedbackRepository.getSuggestions());
  };

  useEffect(() => {
    refreshData();
    const interval = setInterval(() => {
      refreshData();
    }, 4000);
    return () => clearInterval(interval);
  }, [selectedUserId]);

  const selectedConv = conversations.find(c => c.userId === selectedUserId);

  const handleSelectUser = (userId: string) => {
    setSelectedUserId(userId);
    setActiveMessages(SupportService.getMessages(userId));
    SupportService.markReadBySupport(userId);
  };

  const handleSendReply = () => {
    if (!replyText.trim() || !selectedUserId) return;

    try {
      SupportService.sendMessageFromSupport(currentUser, selectedUserId, replyText);
      setReplyText('');
      triggerQuickAction(`Réponse transmise au citoyen #${selectedUserId.substring(0, 8)}.`);
      refreshData();
    } catch (e: any) {
      console.error('[SupportCenter] Erreur envoi réponse:', e);
    }
  };

  const handleUpdateTicketStatus = (newStatus: SupportTicketStatus) => {
    if (!selectedUserId) return;
    SupportService.updateConversationStatus(selectedUserId, newStatus);
    triggerQuickAction(`Statut de la conversation passé à : ${newStatus}`);
    refreshData();
  };

  const handleUpdateBugStatus = async (id: string, newStatus: BugStatus) => {
    await UserFeedbackRepository.updateStatus(id, newStatus);
    triggerQuickAction(`Statut bug mis à jour : ${newStatus}`);
    refreshData();
  };

  const handleUpdateSuggestionStatus = async (id: string, newStatus: SuggestionStatus) => {
    await UserFeedbackRepository.updateStatus(id, newStatus);
    triggerQuickAction(`Statut recommandation mis à jour : ${newStatus}`);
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

  const getStatusBadge = (status: SupportTicketStatus) => {
    switch (status) {
      case 'NOUVEAU':
        return { label: 'NOUVEAU', cls: 'bg-amber-500/20 text-amber-500 border-amber-500/40' };
      case 'EN_COURS':
        return { label: 'EN COURS', cls: 'bg-blue-500/20 text-blue-500 border-blue-500/40' };
      case 'EN_ATTENTE_UTILISATEUR':
        return { label: 'RÉPONSE ENVOYÉE', cls: 'bg-purple-500/20 text-purple-500 border-purple-500/40' };
      case 'RESOLU':
        return { label: 'RÉSOLU', cls: 'bg-emerald-500/20 text-emerald-500 border-emerald-500/40' };
      default:
        return { label: status, cls: 'bg-gray-500/20 text-gray-400 border-gray-500/40' };
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200 text-[#171513] dark:text-[#F5F1E6] select-none">
      
      {/* 1. EN-TÊTE SOUVERAIN DU CENTRE DE SUPPORT & TRAITEMENT CITOYEN */}
      <div className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/30 shadow-xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500/20 to-amber-600/10 border border-[#D4AF37]/40 flex items-center justify-center shrink-0 shadow-inner">
              <MessageSquare className="w-6 h-6 text-[#D4AF37]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase tracking-widest font-black text-amber-600 dark:text-[#D4AF37] bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-full border border-amber-300 dark:border-amber-800">
                  ÉCOSYSTÈME & FINANCES
                </span>
                <span className="text-[10px] uppercase font-bold text-[#8C867E] dark:text-gray-400">
                  RELATIONS CITOYENNES & SUPPORT
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black font-serif uppercase tracking-tight text-[#171513] dark:text-white mt-0.5">
                Centre de Support & Traitement Citoyen
              </h2>
            </div>
          </div>

          <button
            onClick={refreshData}
            className="px-4 py-2.5 rounded-2xl bg-[#FAF7F0] dark:bg-black border border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37] text-[#171513] dark:text-white text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-sm shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Actualiser les flux</span>
          </button>
        </div>

        <div className="h-px bg-gradient-to-r from-[#D4AF37]/40 via-[#D4AF37]/10 to-transparent" />

        <p className="text-xs text-[#6B6661] dark:text-gray-400 max-w-2xl leading-relaxed">
          Distinction stricte et traitement souverain entre les messages directs des citoyens, les signalements de bugs applicatifs et les recommandations d'améliorations.
        </p>

        {/* 3 Onglets Souverains */}
        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#E5E0D5] dark:border-gray-800/80">
          <button
            onClick={() => setMainTab('assistance')}
            className={`py-2.5 px-3 rounded-2xl text-xs font-mono font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              mainTab === 'assistance'
                ? 'bg-[#D4AF37] text-black shadow-xs font-extrabold'
                : 'bg-[#FAF7F0] dark:bg-[#141417] border border-[#E5E0D5] dark:border-gray-800 text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white'
            }`}
          >
            <MessageSquare className="w-4 h-4 shrink-0" />
            <span className="truncate">🆘 Assistance ({conversations.length})</span>
          </button>

          <button
            onClick={() => setMainTab('bugs')}
            className={`py-2.5 px-3 rounded-2xl text-xs font-mono font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              mainTab === 'bugs'
                ? 'bg-rose-500 text-white shadow-xs font-extrabold'
                : 'bg-[#FAF7F0] dark:bg-[#141417] border border-[#E5E0D5] dark:border-gray-800 text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white'
            }`}
          >
            <Bug className="w-4 h-4 shrink-0" />
            <span className="truncate">🛠️ Bugs ({bugs.length})</span>
          </button>

          <button
            onClick={() => setMainTab('suggestions')}
            className={`py-2.5 px-3 rounded-2xl text-xs font-mono font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              mainTab === 'suggestions'
                ? 'bg-amber-500 text-black shadow-xs font-extrabold'
                : 'bg-[#FAF7F0] dark:bg-[#141417] border border-[#E5E0D5] dark:border-gray-800 text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white'
            }`}
          >
            <Lightbulb className="w-4 h-4 shrink-0" />
            <span className="truncate">💡 Idées ({suggestions.length})</span>
          </button>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 2. VOLET 1 : ASSISTANCE HUMAINE (CONVERSATIONS DIRECTES)   */}
      {/* ========================================================= */}
      {mainTab === 'assistance' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          
          {/* Liste des conversations à gauche */}
          <div className="lg:col-span-5 p-4 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 space-y-3 shadow-xs">
            
            {/* Recherche & Filtre par statut */}
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input 
                  type="text" 
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Chercher un utilisateur ou message..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white placeholder-gray-400 focus:border-[#D4AF37] outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pb-1">
                {[
                  { id: 'all', label: 'Tous' },
                  { id: 'NOUVEAU', label: 'Nouveau' },
                  { id: 'EN_COURS', label: 'En cours' },
                  { id: 'EN_ATTENTE_UTILISATEUR', label: 'Répondu' },
                  { id: 'RESOLU', label: 'Résolu' }
                ].map(f => (
                  <button
                    key={f.id}
                    onClick={() => setStatusFilter(f.id as any)}
                    className={`px-2.5 py-1.5 rounded-xl text-[10px] font-mono font-bold whitespace-nowrap transition-all cursor-pointer ${
                      statusFilter === f.id 
                        ? 'bg-[#D4AF37] text-black shadow-xs font-extrabold' 
                        : 'bg-[#FAF7F0] dark:bg-gray-900 text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white border border-[#E5E0D5] dark:border-gray-800'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Liste déroulante des conversations */}
            <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
              {filteredConversations.length === 0 ? (
                <div className="p-8 text-center text-gray-400 text-xs">
                  Aucune conversation correspondante.
                </div>
              ) : (
                filteredConversations.map(conv => {
                  const isSelected = conv.userId === selectedUserId;
                  const b = getStatusBadge(conv.status);

                  return (
                    <button
                      key={conv.userId}
                      onClick={() => handleSelectUser(conv.userId)}
                      className={`w-full p-3 rounded-2xl border text-left transition-all flex items-start gap-2.5 cursor-pointer ${
                        isSelected
                          ? 'bg-[#FAF7F0] dark:bg-[#1A1813] border-[#D4AF37] shadow-xs'
                          : 'bg-white dark:bg-[#0A0D14] border-[#E5E0D5] dark:border-gray-800/80 hover:border-[#D4AF37]/50'
                      }`}
                    >
                      <div className="relative shrink-0">
                        <img 
                          src={conv.userAvatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=200'} 
                          alt={conv.userName} 
                          className="w-10 h-10 rounded-full object-cover border border-[#D4AF37]/50"
                        />
                        {conv.unreadCountSupport > 0 && (
                          <span className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-rose-500 text-white text-[9px] font-mono font-bold flex items-center justify-center animate-pulse">
                            {conv.unreadCountSupport}
                          </span>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold text-[#171513] dark:text-white truncate">
                            {conv.userName}
                          </span>
                          <span className={`text-[8px] font-mono font-bold px-2 py-0.5 rounded-full border ${b.cls}`}>
                            {b.label}
                          </span>
                        </div>

                        <p className="text-[10.5px] text-[#6B6661] dark:text-gray-400 truncate mt-0.5">
                          {conv.lastMessage}
                        </p>

                        <div className="flex items-center justify-between text-[9px] font-mono text-[#A8A29E] dark:text-gray-500 mt-1.5">
                          <span>📍 {conv.userCity || 'Abidjan'}</span>
                          <span>{new Date(conv.lastMessageTime).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Fil de discussion actif & Réponse officielle à droite */}
          <div className="lg:col-span-7 p-4 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 flex flex-col h-[600px] shadow-xs">
            {selectedConv ? (
              <>
                {/* En-tête de la discussion */}
                <div className="pb-3 border-b border-[#E5E0D5] dark:border-gray-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-3">
                    <img 
                      src={selectedConv.userAvatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=200'} 
                      alt={selectedConv.userName} 
                      className="w-10 h-10 rounded-full object-cover border-2 border-[#D4AF37]"
                    />
                    <div>
                      <h4 className="text-xs font-bold text-[#171513] dark:text-white flex items-center gap-1.5">
                        <span>{selectedConv.userName}</span>
                        <span className="text-[10px] font-mono text-[#6B6661] dark:text-gray-400">({selectedConv.userLevel || 'Citoyen'})</span>
                      </h4>
                      <p className="text-[10px] text-[#6B6661] dark:text-gray-400 font-mono">
                        {selectedConv.userEmail || 'Compte vérifié'} • Score : {selectedConv.userTrustScore || 50}/100
                      </p>
                    </div>
                  </div>

                  {/* Boutons de changement de statut */}
                  <div className="flex items-center gap-1.5">
                    {selectedConv.status !== 'EN_COURS' && (
                      <button
                        onClick={() => handleUpdateTicketStatus('EN_COURS')}
                        className="px-2.5 py-1.5 rounded-xl bg-blue-500/15 hover:bg-blue-500/25 text-blue-600 dark:text-blue-400 font-mono text-[10px] font-bold border border-blue-500/30 transition-all cursor-pointer"
                      >
                        Prendre en charge
                      </button>
                    )}
                    {selectedConv.status !== 'RESOLU' ? (
                      <button
                        onClick={() => handleUpdateTicketStatus('RESOLU')}
                        className="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-600 dark:text-emerald-400 font-mono text-[10px] font-bold border border-emerald-500/30 flex items-center gap-1 transition-all cursor-pointer"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Résoudre</span>
                      </button>
                    ) : (
                      <button
                        onClick={() => handleUpdateTicketStatus('EN_COURS')}
                        className="px-2.5 py-1.5 rounded-xl bg-gray-500/15 hover:bg-gray-500/25 text-gray-600 dark:text-gray-400 font-mono text-[10px] font-bold border border-gray-500/30 transition-all cursor-pointer"
                      >
                        Rouvrir
                      </button>
                    )}
                  </div>
                </div>

                {/* Messages réels */}
                <div className="flex-1 p-3.5 overflow-y-auto space-y-3 bg-[#FAF7F0] dark:bg-[#050505] rounded-2xl border border-[#E5E0D5] dark:border-gray-800/80 my-3">
                  {activeMessages.length === 0 ? (
                    <div className="p-6 text-center text-[#6B6661] dark:text-gray-400 text-xs">
                      Aucun message dans cette conversation.
                    </div>
                  ) : (
                    activeMessages.map(m => {
                      const isSupport = m.senderRole === 'support';

                      return (
                        <div 
                          key={m.id}
                          className={`flex flex-col ${isSupport ? 'items-end' : 'items-start'} space-y-1`}
                        >
                          <div className="flex items-center gap-1 px-1">
                            <span className="text-[9px] font-mono text-[#6B6661] dark:text-gray-400 font-bold">
                              {isSupport ? 'AfriSOS Assistance (Vous)' : m.senderName}
                            </span>
                            <span className="text-[9px] font-mono text-[#A8A29E] dark:text-gray-500">
                              {new Date(m.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>

                          <div 
                            className={`max-w-[85%] p-3 rounded-2xl text-xs leading-relaxed ${
                              isSupport
                                ? 'bg-[#D4AF37] text-black font-semibold shadow-xs'
                                : 'bg-white dark:bg-[#181818] text-[#171513] dark:text-white border border-[#E5E0D5] dark:border-gray-800 shadow-xs'
                            }`}
                          >
                            {m.content}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Formulaire de réponse de l'agent */}
                <div className="pt-2 border-t border-[#E5E0D5] dark:border-gray-800 space-y-2 shrink-0">
                  <textarea 
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Saisissez la réponse officielle du support..."
                    rows={2}
                    className="w-full px-3.5 py-2 rounded-2xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white placeholder-gray-400 focus:border-[#D4AF37] outline-none resize-none"
                  />

                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono text-[#6B6661] dark:text-gray-400">
                      Statut après réponse : <strong className="text-purple-600 dark:text-purple-400">EN_ATTENTE_UTILISATEUR</strong>
                    </span>

                    <button
                      onClick={handleSendReply}
                      disabled={!replyText.trim()}
                      className="px-4 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#b5952f] text-black font-extrabold text-xs disabled:opacity-40 flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Envoyer la réponse</span>
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center text-[#6B6661] dark:text-gray-400 space-y-2">
                <MessageSquare className="w-8 h-8 text-[#D4AF37] opacity-50" />
                <p className="text-xs font-bold text-[#171513] dark:text-white">Sélectionnez une demande citoyenne</p>
                <p className="text-[11px] text-[#6B6661] dark:text-gray-400">Cliquez sur un utilisateur à gauche pour afficher la conversation.</p>
              </div>
            )}
          </div>

        </div>
      )}

      {/* ========================================================= */}
      {/* 3. VOLET 2 : SIGNALEMENTS DE BUGS (CLOISONNÉ)             */}
      {/* ========================================================= */}
      {mainTab === 'bugs' && (
        <div className="p-4 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-2 border-b border-[#E5E0D5] dark:border-gray-800">
            <div>
              <h4 className="text-xs font-black uppercase tracking-wider text-rose-600 dark:text-rose-400 font-mono flex items-center gap-1.5">
                <Bug className="w-4 h-4" />
                <span>Registre des Anomalies Logicielles (Bugs)</span>
              </h4>
              <p className="text-[10.5px] text-[#6B6661] dark:text-gray-400">
                Rapports techniques générés via la vue dédiée Signaler un Bug.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {['ALL', 'NOUVEAU', 'EN_ANALYSE', 'EN_COURS', 'RESOLU', 'REJETE'].map(st => (
                <button
                  key={st}
                  onClick={() => setBugFilter(st)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold transition-all cursor-pointer ${
                    bugFilter === st
                      ? 'bg-rose-500 text-white'
                      : 'bg-[#FAF7F0] dark:bg-gray-900 text-[#6B6661] dark:text-gray-400 border border-[#E5E0D5] dark:border-gray-800'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {bugs.filter(b => bugFilter === 'ALL' || b.status === bugFilter).length === 0 ? (
              <div className="p-8 text-center text-[#6B6661] dark:text-gray-400 text-xs">
                Aucun bug répertorié pour ce statut.
              </div>
            ) : (
              bugs
                .filter(b => bugFilter === 'ALL' || b.status === bugFilter)
                .map(bug => (
                  <div 
                    key={bug.id}
                    className="p-3.5 rounded-2xl bg-[#FAF7F0] dark:bg-[#111114] border border-[#E5E0D5] dark:border-gray-800 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-mono font-bold text-rose-600 dark:text-rose-400 uppercase">
                          [{bug.category}] • {bug.id}
                        </span>
                        <h5 className="text-xs font-bold text-[#171513] dark:text-white mt-0.5">
                          {bug.title}
                        </h5>
                      </div>

                      <select
                        value={bug.status}
                        onChange={(e) => handleUpdateBugStatus(bug.id, e.target.value as BugStatus)}
                        className="px-2 py-1 rounded-lg bg-white dark:bg-black border border-[#E5E0D5] dark:border-gray-700 text-[10px] font-mono font-bold text-[#171513] dark:text-white"
                      >
                        <option value="NOUVEAU">NOUVEAU</option>
                        <option value="EN_ANALYSE">EN_ANALYSE</option>
                        <option value="EN_COURS">EN_COURS</option>
                        <option value="RESOLU">RESOLU</option>
                        <option value="REJETE">REJETE</option>
                      </select>
                    </div>

                    <p className="text-[11px] text-[#57524D] dark:text-gray-300 leading-relaxed">
                      {bug.description}
                    </p>

                    <div className="flex items-center justify-between text-[9.5px] font-mono text-[#A8A29E] dark:text-gray-500 pt-1 border-t border-[#E5E0D5] dark:border-gray-800/60">
                      <span>Rapporté par : {bug.userName} ({bug.userEmail || 'Non communiqué'})</span>
                      <span>{new Date(bug.createdAt).toLocaleDateString('fr-FR')} {new Date(bug.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                  </div>
                ))
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* 4. VOLET 3 : RECOMMANDATIONS CITOYENNES (CLOISONNÉ)       */}
      {/* ========================================================= */}
      {mainTab === 'suggestions' && (
        <div className="p-4 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-2 border-b border-[#E5E0D5] dark:border-gray-800">
            <div>
              <h4 className="text-xs font-black uppercase tracking-wider text-amber-600 dark:text-amber-400 font-mono flex items-center gap-1.5">
                <Lightbulb className="w-4 h-4" />
                <span>Registre des Recommandations & Suggestions Citoyennes</span>
              </h4>
              <p className="text-[10.5px] text-[#6B6661] dark:text-gray-400">
                Idées de fonctionnalités et améliorations envoyées par les membres.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {['ALL', 'NOUVELLE', 'ANALYSEE', 'PLANIFIEE', 'REALISEE', 'REJETEE'].map(st => (
                <button
                  key={st}
                  onClick={() => setSuggestionFilter(st)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold transition-all cursor-pointer ${
                    suggestionFilter === st
                      ? 'bg-amber-500 text-black'
                      : 'bg-[#FAF7F0] dark:bg-gray-900 text-[#6B6661] dark:text-gray-400 border border-[#E5E0D5] dark:border-gray-800'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {suggestions.filter(s => suggestionFilter === 'ALL' || s.status === suggestionFilter).length === 0 ? (
              <div className="p-8 text-center text-[#6B6661] dark:text-gray-400 text-xs">
                Aucune recommandation répertoriée pour ce statut.
              </div>
            ) : (
              suggestions
                .filter(s => suggestionFilter === 'ALL' || s.status === suggestionFilter)
                .map(sug => (
                  <div 
                    key={sug.id}
                    className="p-3.5 rounded-2xl bg-[#FAF7F0] dark:bg-[#111114] border border-[#E5E0D5] dark:border-gray-800 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-mono font-bold text-amber-600 dark:text-amber-400 uppercase">
                          [{sug.category}] • {sug.id}
                        </span>
                        <h5 className="text-xs font-bold text-[#171513] dark:text-white mt-0.5">
                          {sug.title}
                        </h5>
                      </div>

                      <select
                        value={sug.status}
                        onChange={(e) => handleUpdateSuggestionStatus(sug.id, e.target.value as SuggestionStatus)}
                        className="px-2 py-1 rounded-lg bg-white dark:bg-black border border-[#E5E0D5] dark:border-gray-700 text-[10px] font-mono font-bold text-[#171513] dark:text-white"
                      >
                        <option value="NOUVELLE">NOUVELLE</option>
                        <option value="ANALYSEE">ANALYSEE</option>
                        <option value="PLANIFIEE">PLANIFIEE</option>
                        <option value="REALISEE">REALISEE</option>
                        <option value="REJETEE">REJETEE</option>
                      </select>
                    </div>

                    <p className="text-[11px] text-[#57524D] dark:text-gray-300 leading-relaxed">
                      {sug.description}
                    </p>

                    <div className="flex items-center justify-between text-[9.5px] font-mono text-[#A8A29E] dark:text-gray-500 pt-1 border-t border-[#E5E0D5] dark:border-gray-800/60">
                      <span>Proposé par : {sug.userName} ({sug.userEmail || 'Non communiqué'})</span>
                      <span>{new Date(sug.createdAt).toLocaleDateString('fr-FR')} {new Date(sug.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                  </div>
                ))
            )}
          </div>
        </div>
      )}

    </div>
  );
};

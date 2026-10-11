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
  CheckCheck,
  Archive,
  ArchiveRestore
} from 'lucide-react';
import { collection, query, orderBy, limit, onSnapshot, where } from 'firebase/firestore';
import { db } from '../../config/firebase';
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
import { useFounderPendingCounts } from '../../hooks/useFounderPendingCounts';

interface SupportCenterProps {
  currentUser: SentinelleUser;
  triggerQuickAction: (msg: string) => void;
}

export const SupportCenter: React.FC<SupportCenterProps> = ({
  currentUser,
  triggerQuickAction
}) => {
  const { archiveDoc, unarchiveDoc, notificationState } = useFounderPendingCounts();

  // 3 Volets souverains séparés
  const [mainTab, setMainTab] = useState<'assistance' | 'bugs' | 'suggestions'>('assistance');

  // État Assistance Humaine
  const [conversations, setConversations] = useState<SupportConversation[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [activeMessages, setActiveMessages] = useState<SupportMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | SupportTicketStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // État Bugs & Suggestions synchronisés Firestore
  const [bugs, setBugs] = useState<UserFeedbackItem[]>([]);
  const [suggestions, setSuggestions] = useState<UserFeedbackItem[]>([]);
  const [bugFilter, setBugFilter] = useState<string>('ALL');
  const [suggestionFilter, setSuggestionFilter] = useState<string>('ALL');
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  const refreshLocalData = () => {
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
  };

  useEffect(() => {
    refreshLocalData();
    const interval = setInterval(() => {
      refreshLocalData();
    }, 4000);
    return () => clearInterval(interval);
  }, [selectedUserId]);

  // Écoute en temps réel de Firestore (/afrisos_feedbacks)
  useEffect(() => {
    if (!db) {
      setBugs(UserFeedbackRepository.getBugs());
      setSuggestions(UserFeedbackRepository.getSuggestions());
      return;
    }

    try {
      const q = query(collection(db, 'afrisos_feedbacks'), orderBy('createdAt', 'desc'), limit(150));
      const unsubscribe = onSnapshot(
        q,
        (snap) => {
          const items: UserFeedbackItem[] = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              type: data.type || (d.id.startsWith('bug_') ? 'BUG' : 'SUGGESTION'),
              category: data.category || 'Général',
              title: data.title || (data.type === 'BUG' ? 'Signalement de Bug' : 'Suggestion'),
              description: data.description || '',
              affectedModule: data.affectedModule,
              mediaUrl: data.mediaUrl,
              priority: data.priority,
              userId: data.userId,
              userName: data.userName || 'Citoyen',
              userEmail: data.userEmail,
              status: data.status || 'NOUVEAU',
              createdAt: typeof data.createdAt?.toDate === 'function'
                ? data.createdAt.toDate().toISOString()
                : (typeof data.createdAt === 'string' ? data.createdAt : new Date().toISOString()),
              updatedAt: typeof data.updatedAt?.toDate === 'function'
                ? data.updatedAt.toDate().toISOString()
                : (typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString())
            };
          });

          const bugList = items.filter(i => i.type === 'BUG');
          const sugList = items.filter(i => i.type === 'SUGGESTION');
          setBugs(bugList);
          setSuggestions(sugList);

          // Si assistance n'a aucune conversation mais qu'il y a des retours, basculer vers bugs
          if (SupportService.getAllConversations().length === 0 && (bugList.length > 0 || sugList.length > 0)) {
            if (bugList.length > 0) setMainTab('bugs');
            else if (sugList.length > 0) setMainTab('suggestions');
          }
        },
        (err) => {
          console.warn('[SupportCenter] Firestore feedbacks error:', err);
          setBugs(UserFeedbackRepository.getBugs());
          setSuggestions(UserFeedbackRepository.getSuggestions());
        }
      );

      return () => unsubscribe();
    } catch (e) {
      console.warn('[SupportCenter] Listener attach error:', e);
    }
  }, []);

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
      setActiveMessages(SupportService.getMessages(selectedUserId));
      setReplyText('');
      refreshLocalData();
      triggerQuickAction('Réponse d\'assistance envoyée avec succès.');
    } catch (err: any) {
      alert(err.message || 'Erreur lors de l\'envoi');
    }
  };

  const handleUpdateStatus = (newStatus: SupportTicketStatus) => {
    if (!selectedUserId) return;
    SupportService.updateConversationStatus(selectedUserId, newStatus);
    refreshLocalData();
    triggerQuickAction(`Ticket passé à l'état : ${newStatus}`);
  };

  const handleUpdateBugStatus = async (id: string, newStatus: BugStatus) => {
    await UserFeedbackRepository.updateStatus(id, newStatus);
    triggerQuickAction(`Statut de l'anomalie mis à jour : ${newStatus}`);
  };

  const handleUpdateSuggestionStatus = async (id: string, newStatus: SuggestionStatus) => {
    await UserFeedbackRepository.updateStatus(id, newStatus);
    triggerQuickAction(`Statut recommandation mis à jour : ${newStatus}`);
  };

  const handleArchiveItem = async (id: string) => {
    setActionLoadingId(id);
    try {
      await archiveDoc(id);
      triggerQuickAction('Élément archivé du tableau de bord Fondateur.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleUnarchiveItem = async (id: string) => {
    setActionLoadingId(id);
    try {
      await unarchiveDoc(id);
      triggerQuickAction('Élément restauré dans le registre actif.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const isArchived = (id: string) => Boolean(notificationState.archived?.[id]);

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

  const activeBugs = bugs.filter(b => !isArchived(b.id));
  const archivedBugs = bugs.filter(b => isArchived(b.id));

  const activeSuggestions = suggestions.filter(s => !isArchived(s.id));
  const archivedSuggestions = suggestions.filter(s => isArchived(s.id));

  const displayedBugs = bugFilter === 'ARCHIVED'
    ? archivedBugs
    : activeBugs.filter(b => bugFilter === 'ALL' || b.status === bugFilter);

  const displayedSuggestions = suggestionFilter === 'ARCHIVED'
    ? archivedSuggestions
    : activeSuggestions.filter(s => suggestionFilter === 'ALL' || s.status === suggestionFilter);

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
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37] shrink-0 shadow-inner">
              <MessageSquare className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase tracking-widest font-black text-[#8A6A12] dark:text-[#D4AF37] bg-[#D4AF37]/10 px-2.5 py-0.5 rounded-full border border-[#D4AF37]/30 font-mono">
                  RELATION CITOYENNE DIRECTE & BUGS
                </span>
                <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-extrabold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  TEMPS RÉEL
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black font-serif uppercase tracking-tight text-[#171513] dark:text-white mt-0.5">
                Centre Support 24/7 & Retours Citoyens
              </h2>
            </div>
          </div>

          {/* SÉLECTEUR DES 3 VOLETS CLOISONNÉS */}
          <div className="flex items-center bg-[#FAF7F0] dark:bg-white/5 p-1 rounded-2xl border border-[#E5E0D5] dark:border-gray-800 gap-1">
            <button
              onClick={() => setMainTab('assistance')}
              className={`px-3.5 py-2 rounded-xl text-xs font-mono font-bold transition-all min-h-[40px] cursor-pointer ${
                mainTab === 'assistance'
                  ? 'bg-[#D4AF37] text-black shadow-md font-black'
                  : 'text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white'
              }`}
            >
              Assistance ({conversations.length})
            </button>
            <button
              onClick={() => setMainTab('bugs')}
              className={`px-3.5 py-2 rounded-xl text-xs font-mono font-bold transition-all min-h-[40px] flex items-center gap-1.5 cursor-pointer ${
                mainTab === 'bugs'
                  ? 'bg-rose-500 text-white shadow-md font-black'
                  : 'text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white'
              }`}
            >
              <Bug className="w-3.5 h-3.5" />
              <span>Bugs ({activeBugs.length})</span>
            </button>
            <button
              onClick={() => setMainTab('suggestions')}
              className={`px-3.5 py-2 rounded-xl text-xs font-mono font-bold transition-all min-h-[40px] flex items-center gap-1.5 cursor-pointer ${
                mainTab === 'suggestions'
                  ? 'bg-amber-500 text-black shadow-md font-black'
                  : 'text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white'
              }`}
            >
              <Lightbulb className="w-3.5 h-3.5" />
              <span>Idées ({activeSuggestions.length})</span>
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 2. VOLET 1 : ASSISTANCE HUMAINE DIRECTE                  */}
      {/* ========================================================= */}
      {mainTab === 'assistance' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 h-[620px]">
          
          {/* Colonne Gauche : Liste des Utilisateurs */}
          <div className="lg:col-span-4 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 shadow-xs flex flex-col overflow-hidden">
            <div className="p-3.5 border-b border-[#E5E0D5] dark:border-gray-800 space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#6B6661] dark:text-gray-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher par citoyen ou email..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-[#FAF7F0] dark:bg-white/5 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white placeholder-[#6B6661] outline-hidden font-mono"
                />
              </div>

              <div className="flex items-center gap-1 overflow-x-auto pb-1 text-[10px] font-mono">
                {(['all', 'NOUVEAU', 'EN_COURS', 'RESOLU'] as const).map(st => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    className={`px-2 py-1 rounded-lg transition-all shrink-0 cursor-pointer ${
                      statusFilter === st
                        ? 'bg-[#D4AF37] text-black font-extrabold'
                        : 'bg-[#FAF7F0] dark:bg-white/5 text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white'
                    }`}
                  >
                    {st === 'all' ? 'TOUS' : st}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#E5E0D5] dark:divide-gray-800/60">
              {filteredConversations.length === 0 ? (
                <div className="p-8 text-center text-[#6B6661] dark:text-gray-400 text-xs">
                  Aucune conversation d'assistance directe.
                </div>
              ) : (
                filteredConversations.map(conv => {
                  const isSelected = conv.userId === selectedUserId;
                  const st = getStatusBadge(conv.status);

                  return (
                    <button
                      key={conv.userId}
                      onClick={() => handleSelectUser(conv.userId)}
                      className={`w-full text-left p-3.5 transition-all flex items-start gap-3 cursor-pointer ${
                        isSelected 
                          ? 'bg-[#D4AF37]/15 dark:bg-[#D4AF37]/10 border-l-4 border-[#D4AF37]' 
                          : 'hover:bg-black/5 dark:hover:bg-white/5'
                      }`}
                    >
                      <div className="w-9 h-9 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/40 flex items-center justify-center font-bold text-xs text-[#8A6A12] dark:text-[#D4AF37] shrink-0 mt-0.5">
                        {conv.userName ? conv.userName.charAt(0).toUpperCase() : 'C'}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-xs truncate text-[#171513] dark:text-white">
                            {conv.userName}
                          </span>
                          <span className={`px-1.5 py-0.2 rounded text-[8px] font-mono border ${st.cls}`}>
                            {st.label}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#6B6661] dark:text-gray-400 truncate mt-0.5 font-sans">
                          {conv.lastMessage || 'Aucun message'}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Colonne Droite : Fil de discussion */}
          <div className="lg:col-span-8 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 shadow-xs flex flex-col overflow-hidden">
            {selectedConv ? (
              <>
                <div className="p-3.5 border-b border-[#E5E0D5] dark:border-gray-800 flex items-center justify-between gap-3 bg-[#FAF7F0] dark:bg-white/5">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/40 flex items-center justify-center font-bold text-xs text-[#8A6A12] dark:text-[#D4AF37]">
                      {selectedConv.userName.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-xs text-[#171513] dark:text-white truncate">{selectedConv.userName}</h3>
                      <p className="text-[10px] text-[#6B6661] dark:text-gray-400 font-mono">UID: {selectedConv.userId}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={selectedConv.status}
                      onChange={(e) => handleUpdateStatus(e.target.value as SupportTicketStatus)}
                      className="px-2.5 py-1 rounded-xl bg-white dark:bg-black border border-[#E5E0D5] dark:border-gray-700 text-xs font-mono font-bold text-[#171513] dark:text-white"
                    >
                      <option value="NOUVEAU">NOUVEAU</option>
                      <option value="EN_COURS">EN COURS</option>
                      <option value="EN_ATTENTE_UTILISATEUR">RÉPONSE ENVOYÉE</option>
                      <option value="RESOLU">RÉSOLU</option>
                    </select>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {activeMessages.length === 0 ? (
                    <div className="p-8 text-center text-[#6B6661] dark:text-gray-400 text-xs">
                      Aucun message dans cette conversation.
                    </div>
                  ) : (
                    activeMessages.map(m => {
                      const isSupport = m.senderRole === 'support';
                      return (
                        <div key={m.id} className={`flex ${isSupport ? 'justify-end' : 'justify-start'}`}>
                          <div className={`max-w-[75%] p-3 rounded-2xl text-xs space-y-1 ${
                            isSupport 
                              ? 'bg-[#D4AF37] text-black rounded-tr-none font-medium' 
                              : 'bg-[#FAF7F0] dark:bg-white/10 text-[#171513] dark:text-white rounded-tl-none'
                          }`}>
                            <p className="leading-relaxed">{m.content}</p>
                            <span className="text-[9px] font-mono opacity-70 block text-right">
                              {new Date(m.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="p-3 border-t border-[#E5E0D5] dark:border-gray-800 bg-[#FAF7F0] dark:bg-white/5 flex items-center gap-2">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSendReply()}
                    placeholder="Saisissez la réponse officielle du support..."
                    className="flex-1 px-3.5 py-2 rounded-xl bg-white dark:bg-black border border-[#E5E0D5] dark:border-gray-700 text-xs text-[#171513] dark:text-white outline-hidden"
                  />
                  <button
                    onClick={handleSendReply}
                    className="px-4 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#b5952f] text-black font-extrabold text-xs flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Envoyer</span>
                  </button>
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
      {/* 3. VOLET 2 : SIGNALEMENTS DE BUGS (AVEC ARCHIVAGE)        */}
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
              {['ALL', 'NOUVEAU', 'EN_ANALYSE', 'EN_COURS', 'RESOLU', 'REJETE', 'ARCHIVED'].map(st => (
                <button
                  key={st}
                  onClick={() => setBugFilter(st)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold transition-all cursor-pointer ${
                    bugFilter === st
                      ? (st === 'ARCHIVED' ? 'bg-gray-700 text-white' : 'bg-rose-500 text-white')
                      : 'bg-[#FAF7F0] dark:bg-gray-900 text-[#6B6661] dark:text-gray-400 border border-[#E5E0D5] dark:border-gray-800'
                  }`}
                >
                  {st === 'ARCHIVED' ? 'ARCHIVÉS' : st}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {displayedBugs.length === 0 ? (
              <div className="p-8 text-center text-[#6B6661] dark:text-gray-400 text-xs">
                Aucun bug répertorié pour ce statut.
              </div>
            ) : (
              displayedBugs.map(bug => {
                const archived = isArchived(bug.id);
                return (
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

                      <div className="flex items-center gap-2">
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

                        {archived ? (
                          <button
                            type="button"
                            onClick={() => handleUnarchiveItem(bug.id)}
                            disabled={actionLoadingId === bug.id}
                            className="px-2 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 text-[10px] font-mono font-bold flex items-center gap-1 hover:bg-emerald-500 hover:text-white transition-all cursor-pointer"
                          >
                            <ArchiveRestore className="w-3 h-3" />
                            <span>Désarchiver</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleArchiveItem(bug.id)}
                            disabled={actionLoadingId === bug.id}
                            className="px-2 py-1 rounded-lg bg-gray-900/10 dark:bg-white/10 text-gray-700 dark:text-gray-300 text-[10px] font-mono font-bold flex items-center gap-1 hover:bg-[#D4AF37] hover:text-black transition-all cursor-pointer"
                          >
                            <Archive className="w-3 h-3" />
                            <span>Archiver</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-[11px] text-[#57524D] dark:text-gray-300 leading-relaxed">
                      {bug.description}
                    </p>

                    <div className="flex items-center justify-between text-[9.5px] font-mono text-[#A8A29E] dark:text-gray-500 pt-1 border-t border-[#E5E0D5] dark:border-gray-800/60">
                      <span>Rapporté par : {bug.userName} ({bug.userEmail || 'Non communiqué'})</span>
                      <span>{new Date(bug.createdAt).toLocaleDateString('fr-FR')} {new Date(bug.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* 4. VOLET 3 : RECOMMANDATIONS CITOYENNES (AVEC ARCHIVAGE)  */}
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
              {['ALL', 'NOUVELLE', 'ANALYSEE', 'PLANIFIEE', 'REALISEE', 'REJETEE', 'ARCHIVED'].map(st => (
                <button
                  key={st}
                  onClick={() => setSuggestionFilter(st)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold transition-all cursor-pointer ${
                    suggestionFilter === st
                      ? (st === 'ARCHIVED' ? 'bg-gray-700 text-white' : 'bg-amber-500 text-black')
                      : 'bg-[#FAF7F0] dark:bg-gray-900 text-[#6B6661] dark:text-gray-400 border border-[#E5E0D5] dark:border-gray-800'
                  }`}
                >
                  {st === 'ARCHIVED' ? 'ARCHIVÉS' : st}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {displayedSuggestions.length === 0 ? (
              <div className="p-8 text-center text-[#6B6661] dark:text-gray-400 text-xs">
                Aucune recommandation répertoriée pour ce statut.
              </div>
            ) : (
              displayedSuggestions.map(sug => {
                const archived = isArchived(sug.id);
                return (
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

                      <div className="flex items-center gap-2">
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

                        {archived ? (
                          <button
                            type="button"
                            onClick={() => handleUnarchiveItem(sug.id)}
                            disabled={actionLoadingId === sug.id}
                            className="px-2 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 text-[10px] font-mono font-bold flex items-center gap-1 hover:bg-emerald-500 hover:text-white transition-all cursor-pointer"
                          >
                            <ArchiveRestore className="w-3 h-3" />
                            <span>Désarchiver</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleArchiveItem(sug.id)}
                            disabled={actionLoadingId === sug.id}
                            className="px-2 py-1 rounded-lg bg-gray-900/10 dark:bg-white/10 text-gray-700 dark:text-gray-300 text-[10px] font-mono font-bold flex items-center gap-1 hover:bg-[#D4AF37] hover:text-black transition-all cursor-pointer"
                          >
                            <Archive className="w-3 h-3" />
                            <span>Archiver</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-[11px] text-[#57524D] dark:text-gray-300 leading-relaxed">
                      {sug.description}
                    </p>

                    <div className="flex items-center justify-between text-[9.5px] font-mono text-[#A8A29E] dark:text-gray-500 pt-1 border-t border-[#E5E0D5] dark:border-gray-800/60">
                      <span>Proposé par : {sug.userName} ({sug.userEmail || 'Non communiqué'})</span>
                      <span>{new Date(sug.createdAt).toLocaleDateString('fr-FR')} {new Date(sug.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

    </div>
  );
};

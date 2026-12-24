import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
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
  ArchiveRestore,
  HelpCircle,
  Crown,
  X as CloseX
} from 'lucide-react';
import { FaqAdminManager } from './FaqAdminManager';
import { collection, query, orderBy, limit, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../../config/firebase';
import { SentinelleUser } from '../../types';
import { 
  UserFeedbackRepository, 
  UserFeedbackItem, 
  BugStatus, 
  SuggestionStatus 
} from '../../repositories/UserFeedbackRepository';
import { useFounderPendingCounts } from '../../hooks/useFounderPendingCounts';
import { SupportBotSettingsPanel } from './SupportBotSettingsPanel';

export type SupportStatus = 'AWAITING_FOUNDER' | 'ANSWERED' | 'CLOSED';

export interface FirestoreSupportMessage {
  id: string;
  senderRole: 'USER' | 'FOUNDER' | 'BOT';
  text: string;
  createdAt: string;
}

export interface FirestoreSupportConversation {
  id: string;
  userId: string;
  userDisplayName: string;
  userEmail?: string;
  status: SupportStatus;
  createdAt: string;
  updatedAt: string;
  lastMessagePreview?: string;
  unreadByFounder?: number;
  unreadByUser?: number;
  isPriority?: boolean;
  planId?: string;
}

interface SupportCenterProps {
  currentUser: SentinelleUser;
  triggerQuickAction: (msg: string) => void;
}

export const SupportCenter: React.FC<SupportCenterProps> = ({
  currentUser,
  triggerQuickAction
}) => {
  const { markSeen, archiveDoc, unarchiveDoc, notificationState } = useFounderPendingCounts();

  // 4 Volets souverains séparés (Assistance, Bugs, Idées, FAQ)
  const [mainTab, setMainTab] = useState<'assistance' | 'bugs' | 'suggestions' | 'faq'>('assistance');

  // État Assistance Humaine synchronisé Firestore
  const [conversations, setConversations] = useState<FirestoreSupportConversation[]>([]);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const msgEndRef = useRef<HTMLDivElement | null>(null);
  const [activeMessages, setActiveMessages] = useState<FirestoreSupportMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | SupportStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isClosing, setIsClosing] = useState(false);

  // État Bugs & Suggestions synchronisés Firestore
  const [bugs, setBugs] = useState<UserFeedbackItem[]>([]);
  const [suggestions, setSuggestions] = useState<UserFeedbackItem[]>([]);
  const [bugFilter, setBugFilter] = useState<string>('ALL');
  const [suggestionFilter, setSuggestionFilter] = useState<string>('ALL');
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // 1. Écoute temps réel de supportConversations (AWAITING_FOUNDER en premier, puis updatedAt décroissant)
  useEffect(() => {
    if (!db) return;

    try {
      const qConv = collection(db, 'supportConversations');
      const unsubscribe = onSnapshot(
        qConv,
        (snap) => {
          const list: FirestoreSupportConversation[] = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              userId: data.userId || '',
              userDisplayName: data.userDisplayName || data.userName || 'Citoyen',
              userEmail: data.userEmail || '',
              status: (data.status as SupportStatus) || 'AWAITING_FOUNDER',
              createdAt: typeof data.createdAt?.toDate === 'function'
                ? data.createdAt.toDate().toISOString()
                : (typeof data.createdAt === 'string' ? data.createdAt : new Date().toISOString()),
              updatedAt: typeof data.updatedAt?.toDate === 'function'
                ? data.updatedAt.toDate().toISOString()
                : (typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString()),
              lastMessagePreview: data.lastMessagePreview || '',
              unreadByFounder: data.unreadByFounder || 0,
              unreadByUser: data.unreadByUser || 0,
              isPriority: !!data.isPriority,
              planId: data.planId || 'FREE'
            };
          });

          // Priority sorting: isPriority first, then AWAITING_FOUNDER, then updatedAt
          list.sort((a, b) => {
            const aPriority = a.isPriority ? 1 : 0;
            const bPriority = b.isPriority ? 1 : 0;
            if (aPriority !== bPriority) return bPriority - aPriority;

            const aWait = a.status === 'AWAITING_FOUNDER' ? 1 : 0;
            const bWait = b.status === 'AWAITING_FOUNDER' ? 1 : 0;
            if (aWait !== bWait) return bWait - aWait;

            const timeA = new Date(a.updatedAt || a.createdAt).getTime() || 0;
            const timeB = new Date(b.updatedAt || b.createdAt).getTime() || 0;
            return timeB - timeA;
          });

          setConversations(list);

          // Ne jamais ouvrir une conversation tout seul : le fondateur clique lui-même.
          // On garde la sélection seulement si la conversation existe encore.
          setSelectedConvId((prev) => (prev && list.some(c => c.id === prev) ? prev : null));
        },
        (err) => {
          console.warn('[SupportCenter] Firestore supportConversations error:', err);
        }
      );

      return () => unsubscribe();
    } catch (e) {
      console.warn('[SupportCenter] supportConversations attach error:', e);
    }
  }, []);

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

  const selectedConv = conversations.find(c => c.id === selectedConvId);
  useEffect(() => {
    const el = msgEndRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [activeMessages, selectedConvId]);

  // Marquer conversation comme lue côté serveur avec le token Firebase et mettre à jour le badge
  const markConversationAsRead = async (convId: string) => {
    try {
      if (convId) {
        markSeen('feedback', [convId]);
      }

      const token = await auth?.currentUser?.getIdToken();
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
      console.warn('[SupportCenter] markConversationAsRead notice:', e);
    }
  };

  // 2. Écoute temps réel de la sous-collection messages pour le fil sélectionné
  useEffect(() => {
    if (!db || !selectedConvId) {
      setActiveMessages([]);
      return;
    }

    markConversationAsRead(selectedConvId);

    try {
      const qMsgs = query(
        collection(db, 'supportConversations', selectedConvId, 'messages'),
        orderBy('createdAt', 'asc')
      );

      const unsubscribe = onSnapshot(
        qMsgs,
        (snap) => {
          const msgs: FirestoreSupportMessage[] = snap.docs.map((d) => {
            const data = d.data();
            let createdIso = new Date().toISOString();
            if (typeof data.createdAt?.toDate === 'function') {
              createdIso = data.createdAt.toDate().toISOString();
            } else if (typeof data.createdAt === 'string') {
              createdIso = data.createdAt;
            } else if (typeof data.createdAt?.seconds === 'number') {
              createdIso = new Date(data.createdAt.seconds * 1000).toISOString();
            }

            return {
              id: d.id,
              senderRole: data.senderRole || 'USER',
              text: data.text || (data as any).content || '',
              createdAt: createdIso
            };
          });

          msgs.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
          setActiveMessages(msgs);
        },
        (err) => {
          console.warn('[SupportCenter] Firestore messages error:', err);
        }
      );

      return () => unsubscribe();
    } catch (e) {
      console.warn('[SupportCenter] Messages attach error:', e);
    }
  }, [selectedConvId]);

  const handleSelectConv = (convId: string) => {
    setSelectedConvId(convId);
    markSeen('feedback', [convId]);
  };

  // Répondre : POST /api/admin/support/reply { conversationId, text }
  const handleSendReply = async () => {
    const text = replyText.trim();
    if (!text || !selectedConvId || isSending) return;

    setIsSending(true);
    try {
      const token = await auth?.currentUser?.getIdToken();
      if (!token) {
        alert('Votre session a expiré. Veuillez vous reconnecter.');
        setIsSending(false);
        return;
      }

      const res = await fetch('/api/admin/support/reply', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          conversationId: selectedConvId,
          text
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Erreur lors de l\'envoi de la réponse');
      }

      setReplyText('');
      triggerQuickAction('Réponse d\'assistance envoyée avec succès.');
    } catch (err: any) {
      alert(err.message || 'Erreur lors de l\'envoi de la réponse');
    } finally {
      setIsSending(false);
    }
  };

  // Bouton Clore : POST /api/admin/support/close { conversationId }
  const handleCloseConversation = async () => {
    if (!selectedConvId || isClosing) return;

    setIsClosing(true);
    try {
      const token = await auth?.currentUser?.getIdToken();
      if (!token) {
        alert('Votre session a expiré. Veuillez vous reconnecter.');
        setIsClosing(false);
        return;
      }

      const res = await fetch('/api/admin/support/close', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          conversationId: selectedConvId
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Erreur lors de la clôture de la conversation');
      }

      triggerQuickAction('Conversation d\'assistance clôturée avec succès.');
    } catch (err: any) {
      alert(err.message || 'Erreur lors de la clôture de la conversation');
    } finally {
      setIsClosing(false);
    }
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
        conv.userDisplayName.toLowerCase().includes(q) ||
        conv.userId.toLowerCase().includes(q) ||
        (conv.userEmail && conv.userEmail.toLowerCase().includes(q)) ||
        (conv.lastMessagePreview && conv.lastMessagePreview.toLowerCase().includes(q))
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

  const getStatusBadge = (status: SupportStatus) => {
    switch (status) {
      case 'AWAITING_FOUNDER':
        return { label: 'EN ATTENTE', cls: 'bg-amber-500/20 text-amber-500 border-amber-500/40' };
      case 'ANSWERED':
        return { label: 'RÉPONDU', cls: 'bg-emerald-500/20 text-emerald-500 border-emerald-500/40' };
      case 'CLOSED':
        return { label: 'CLOS', cls: 'bg-gray-500/20 text-gray-400 border-gray-500/40' };
      default:
        return { label: status, cls: 'bg-gray-500/20 text-gray-400 border-gray-500/40' };
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200 text-[#171513] dark:text-[#F5F1E6] select-none">
      
      <SupportBotSettingsPanel />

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
            <button
              onClick={() => setMainTab('faq')}
              className={`px-3.5 py-2 rounded-xl text-xs font-mono font-bold transition-all min-h-[40px] flex items-center gap-1.5 cursor-pointer ${
                mainTab === 'faq'
                  ? 'bg-sky-500 text-black shadow-md font-black'
                  : 'text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Gestion FAQ</span>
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
          <div className="lg:col-span-12 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 shadow-xs flex flex-col overflow-hidden">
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
                {[
                  { id: 'all', label: 'TOUS' },
                  { id: 'AWAITING_FOUNDER', label: 'EN ATTENTE' },
                  { id: 'ANSWERED', label: 'RÉPONDUS' },
                  { id: 'CLOSED', label: 'CLOSES' }
                ].map(st => (
                  <button
                    key={st.id}
                    onClick={() => setStatusFilter(st.id as any)}
                    className={`px-2 py-1 rounded-lg transition-all shrink-0 cursor-pointer ${
                      statusFilter === st.id
                        ? 'bg-[#D4AF37] text-black font-extrabold'
                        : 'bg-[#FAF7F0] dark:bg-white/5 text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white'
                    }`}
                  >
                    {st.label}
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
                  const isSelected = conv.id === selectedConvId;
                  const st = getStatusBadge(conv.status);
                  const unread = conv.unreadByFounder || 0;

                  return (
                    <button
                      key={conv.id}
                      onClick={() => handleSelectConv(conv.id)}
                      className={`w-full text-left p-3.5 transition-all flex items-start gap-3 cursor-pointer ${
                        isSelected 
                          ? 'bg-[#D4AF37]/15 dark:bg-[#D4AF37]/10 border-l-4 border-[#D4AF37]' 
                          : 'hover:bg-black/5 dark:hover:bg-white/5'
                      }`}
                    >
                      <div className="w-9 h-9 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/40 flex items-center justify-center font-bold text-xs text-[#8A6A12] dark:text-[#D4AF37] shrink-0 mt-0.5">
                        {conv.userDisplayName ? conv.userDisplayName.charAt(0).toUpperCase() : 'C'}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-xs truncate text-[#171513] dark:text-white flex items-center gap-1">
                            {conv.userDisplayName}
                            {conv.isPriority && (
                              <span title="Client Ultra">
                                <Crown className="w-2.5 h-2.5 text-amber-500 shrink-0" />
                              </span>
                            )}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {unread > 0 && (
                              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" title={`${unread} non lu(s)`} />
                            )}
                            <span className={`px-1.5 py-0.2 rounded text-[8px] font-mono border ${st.cls}`}>
                              {st.label}
                            </span>
                          </div>
                        </div>
                        <p className="text-[11px] text-[#6B6661] dark:text-gray-400 truncate mt-0.5 font-sans">
                          {conv.lastMessagePreview || 'Aucun message'}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Colonne Droite : Fil de discussion */}
          {selectedConv && createPortal(
          <div data-desktop-overlay="true" className="fixed inset-0 z-[400] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4 animate-in fade-in" role="dialog" aria-modal="true" onClick={() => setSelectedConvId(null)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full sm:max-w-2xl h-[92dvh] sm:h-[80vh] rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 shadow-2xl flex flex-col overflow-hidden">
            {selectedConv ? (
              <>
                <div className="p-3.5 border-b border-[#E5E0D5] dark:border-gray-800 flex items-center justify-between gap-3 bg-[#FAF7F0] dark:bg-white/5">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/40 flex items-center justify-center font-bold text-xs text-[#8A6A12] dark:text-[#D4AF37]">
                      {selectedConv.userDisplayName ? selectedConv.userDisplayName.charAt(0).toUpperCase() : 'C'}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-xs text-[#171513] dark:text-white truncate">{selectedConv.userDisplayName}</h3>
                        {selectedConv.isPriority && (
                          <span className="px-1.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-[8px] font-black uppercase tracking-wider flex items-center gap-1">
                            <Crown className="w-2 h-2" />
                            Ultra
                          </span>
                        )}
                        <span className={`px-1.5 py-0.5 rounded text-[8px] font-mono border ${getStatusBadge(selectedConv.status).cls}`}>
                          {getStatusBadge(selectedConv.status).label}
                        </span>
                      </div>
                      <p className="text-[10px] text-[#6B6661] dark:text-gray-400 font-mono truncate">UID: {selectedConv.userId}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {selectedConv.status !== 'CLOSED' ? (
                      <button
                        onClick={handleCloseConversation}
                        disabled={isClosing}
                        className="px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-600 dark:text-rose-400 font-mono text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                        title="Clôturer cette conversation de support"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{isClosing ? 'Clôture...' : 'Clore'}</span>
                      </button>
                    ) : (
                      <span className="px-2.5 py-1 rounded-xl bg-gray-500/10 border border-gray-500/30 text-gray-400 font-mono text-[11px] font-medium">
                        Clôturée
                      </span>
                    )}
                    <button
                      onClick={() => setSelectedConvId(null)}
                      className="w-8 h-8 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/20 flex items-center justify-center text-[#171513] dark:text-white cursor-pointer"
                      title="Fermer"
                      aria-label="Fermer la conversation"
                    >
                      <CloseX className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div ref={msgEndRef} className="flex-1 overflow-y-auto p-4 space-y-3">
                  {activeMessages.length === 0 ? (
                    <div className="p-8 text-center text-[#6B6661] dark:text-gray-400 text-xs">
                      Aucun message dans cette conversation.
                    </div>
                  ) : (
                    activeMessages.map(m => {
                      const isBot = m.senderRole === 'BOT';
                      const isSupport = isBot || m.senderRole === 'FOUNDER' || (m.senderRole as any) === 'support';
                      return (
                        <div key={m.id} className={`flex ${isSupport ? 'justify-end' : 'justify-start'}`}>
                          <div className={`max-w-[75%] p-3 rounded-2xl text-xs space-y-1 ${
                            isSupport 
                              ? 'bg-[#D4AF37] text-black rounded-tr-none font-medium' 
                              : 'bg-[#FAF7F0] dark:bg-white/10 text-[#171513] dark:text-white rounded-tl-none'
                          }`}>
                            {isBot && <span className="text-[9px] font-mono font-bold uppercase block opacity-70">Assistant automatique</span>}
                            <p className="leading-relaxed">{m.text}</p>
                            <span className="text-[9px] font-mono opacity-70 block text-right">
                              {new Date(m.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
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
                    onKeyDown={(e) => e.key === 'Enter' && !isSending && handleSendReply()}
                    placeholder="Saisissez la réponse officielle du Fondateur..."
                    disabled={isSending}
                    className="flex-1 px-3.5 py-2 rounded-xl bg-white dark:bg-black border border-[#E5E0D5] dark:border-gray-700 text-xs text-[#171513] dark:text-white outline-hidden disabled:opacity-50"
                  />
                  <button
                    onClick={handleSendReply}
                    disabled={isSending || !replyText.trim()}
                    className="px-4 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#b5952f] text-black font-extrabold text-xs flex items-center gap-1.5 transition-all shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{isSending ? 'Envoi...' : 'Envoyer'}</span>
                  </button>
                </div>
              </>
            ) : null}
          </div>
          </div>,
          document.body
          )}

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

      {/* ========================================================= */}
      {/* 5. VOLET 4 : GESTION DE LA FAQ SOUVERAINE                 */}
      {/* ========================================================= */}
      {mainTab === 'faq' && (
        <FaqAdminManager onNotify={(msg) => triggerQuickAction(msg)} />
      )}

    </div>
  );
};

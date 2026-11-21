import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X as CloseX } from 'lucide-react';
import { 
  Bug, 
  Lightbulb, 
  Search, 
  Filter, 
  RefreshCw, 
  Clock, 
  User, 
  Layers, 
  CheckCircle2, 
  AlertCircle, 
  Tag, 
  ChevronRight,
  ExternalLink,
  Trash2,
  Edit3
} from 'lucide-react';
import { collection, query, orderBy, limit, onSnapshot } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { 
  UserFeedbackRepository, 
  UserFeedbackItem, 
  BugStatus, 
  SuggestionStatus 
} from '../../repositories/UserFeedbackRepository';
import { SentinelleUser } from '../../types';

interface FeedbackCenterProps {
  currentUser?: SentinelleUser;
  triggerQuickAction: (msg: string) => void;
  targetFeedbackId?: string | null;
}

const BUG_STATUSES: BugStatus[] = ['NOUVEAU', 'EN_ANALYSE', 'EN_COURS', 'RESOLU', 'REJETE'];
const SUGGESTION_STATUSES: SuggestionStatus[] = ['NOUVELLE', 'ANALYSEE', 'PLANIFIEE', 'REALISEE', 'REJETEE'];

export const FeedbackCenter: React.FC<FeedbackCenterProps> = ({
  currentUser,
  triggerQuickAction,
  targetFeedbackId
}) => {
  const [activeTab, setActiveTab] = useState<'bugs' | 'suggestions'>('bugs');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'RAPHAEL' | 'APP'>('ALL');
  const [bugs, setBugs] = useState<UserFeedbackItem[]>([]);
  const [suggestions, setSuggestions] = useState<UserFeedbackItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [selectedItem, setSelectedItem] = useState<UserFeedbackItem | null>(null);
  const [adminNotesInput, setAdminNotesInput] = useState('');
  const [isSavingNotes, setIsSavingNotes] = useState(false);
  const [hasAttemptedTargetFind, setHasAttemptedTargetFind] = useState(false);

  useEffect(() => {
    if (!targetFeedbackId || hasAttemptedTargetFind) return;
    const all = [...bugs, ...suggestions];
    if (all.length === 0) return;

    const matched = all.find(i => i.id === targetFeedbackId);
    if (matched) {
      if (matched.type === 'BUG') {
        setActiveTab('bugs');
      } else {
        setActiveTab('suggestions');
      }
      setSelectedItem(matched);
      setHasAttemptedTargetFind(true);
    } else {
      triggerQuickAction("Ce retour n'existe plus");
      setHasAttemptedTargetFind(true);
    }
  }, [targetFeedbackId, bugs, suggestions, hasAttemptedTargetFind, triggerQuickAction]);

  // Fonction de repli manuel ou chargement initial du cache local
  const loadLocalCache = () => {
    const all = UserFeedbackRepository.getAll();
    setBugs(all.filter(i => i.type === 'BUG'));
    setSuggestions(all.filter(i => i.type === 'SUGGESTION'));
  };

  // Synchronisation continue Firestore en temps réel (/afrisos_feedbacks) avec fusion locale
  useEffect(() => {
    // 1. Initialisation instantanée depuis le cache local (secours hors ligne)
    loadLocalCache();

    if (!db) return;

    try {
      const feedbacksRef = collection(db, 'afrisos_feedbacks');
      const q = query(feedbacksRef, orderBy('createdAt', 'desc'), limit(100));

      const unsubscribe = onSnapshot(
        q,
        (snapshot) => {
          const remoteItems: UserFeedbackItem[] = snapshot.docs.map((docSnap) => {
            const data = docSnap.data();
            return {
              id: docSnap.id,
              type: data.type || (docSnap.id.startsWith('bug_') ? 'BUG' : 'SUGGESTION'),
              category: data.category || 'Général',
              title: data.title,
              description: data.description || '',
              affectedModule: data.affectedModule,
              mediaUrl: data.mediaUrl,
              priority: data.priority,
              context: data.context,
              userId: data.userId,
              userName: data.userName,
              userEmail: data.userEmail,
              status: data.status || (data.type === 'BUG' ? 'NOUVEAU' : 'NOUVELLE'),
              createdAt: typeof data.createdAt?.toDate === 'function'
                ? data.createdAt.toDate().toISOString()
                : (typeof data.createdAt === 'string' ? data.createdAt : new Date().toISOString()),
              updatedAt: typeof data.updatedAt?.toDate === 'function'
                ? data.updatedAt.toDate().toISOString()
                : (typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString()),
              adminNotes: data.adminNotes,
              source: data.source || 'app',
              isLocalOnly: false
            };
          });

          // Fusion sans doublons : on repère les retours présents UNIQUEMENT sur le stockage local du téléphone
          const currentLocal = UserFeedbackRepository.getAll();
          const remoteIdSet = new Set(remoteItems.map(r => r.id));
          const localOnlyItems = currentLocal
            .filter(loc => !remoteIdSet.has(loc.id))
            .map(loc => ({ ...loc, isLocalOnly: true }));

          const merged = [...remoteItems, ...localOnlyItems];
          merged.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

          // Sauvegarde locale pour usage ultérieur hors connexion
          UserFeedbackRepository.saveAllLocal(merged);

          setBugs(merged.filter(i => i.type === 'BUG'));
          setSuggestions(merged.filter(i => i.type === 'SUGGESTION'));

          // Mise à jour de l'élément sélectionné
          setSelectedItem(prev => {
            if (!prev) return null;
            return merged.find(m => m.id === prev.id) || prev;
          });
        },
        (error) => {
          console.warn('[FeedbackCenter] onSnapshot Firestore notice, repli sur cache local:', error.message || error);
          loadLocalCache();
        }
      );

      return () => unsubscribe();
    } catch (e) {
      console.warn('[FeedbackCenter] Subscription error:', e);
      loadLocalCache();
    }
  }, []);

  // Synchronisation du champ de notes quand l'élément sélectionné change
  useEffect(() => {
    setAdminNotesInput(selectedItem?.adminNotes || '');
  }, [selectedItem?.id]);

  const handleUpdateStatus = async (item: UserFeedbackItem, newStatus: any) => {
    await UserFeedbackRepository.updateStatus(item.id, newStatus, adminNotesInput);
    triggerQuickAction(`Statut mis à jour pour #${item.id} -> ${newStatus}`);
    if (selectedItem?.id === item.id) {
      setSelectedItem(prev => prev ? { ...prev, status: newStatus, adminNotes: adminNotesInput, updatedAt: new Date().toISOString() } : null);
    }
  };

  const handleSaveAdminNotes = async () => {
    if (!selectedItem) return;
    setIsSavingNotes(true);
    try {
      await UserFeedbackRepository.updateAdminNotes(selectedItem.id, adminNotesInput);
      triggerQuickAction(`Notes administrateur enregistrées pour #${selectedItem.id}`);
      setSelectedItem(prev => prev ? { ...prev, adminNotes: adminNotesInput, updatedAt: new Date().toISOString() } : null);
    } finally {
      setIsSavingNotes(false);
    }
  };

  const handleDeleteItem = async (id: string) => {
    if (!confirm('Supprimer définitivement cet élément ?')) return;
    await UserFeedbackRepository.deleteItem(id);
    triggerQuickAction(`Retour #${id} supprimé.`);
    if (selectedItem?.id === id) {
      setSelectedItem(null);
    }
  };

  // Filtrage
  const currentList = activeTab === 'bugs' ? bugs : suggestions;
  const filteredList = currentList.filter(item => {
    if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;

    // Filtre source (Tous / Via Raphaël / Via l'app) - anciens retours sans source traités comme 'app'
    const itemSource = item.source === 'raphael' ? 'raphael' : 'app';
    if (sourceFilter === 'RAPHAEL' && itemSource !== 'raphael') return false;
    if (sourceFilter === 'APP' && itemSource !== 'app') return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchDesc = item.description.toLowerCase().includes(q);
      const matchCat = item.category.toLowerCase().includes(q);
      const matchUser = (item.userName || '').toLowerCase().includes(q);
      const matchUserId = (item.userId || '').toLowerCase().includes(q);
      const matchMod = (item.affectedModule || '').toLowerCase().includes(q);
      return matchDesc || matchCat || matchUser || matchUserId || matchMod;
    }
    return true;
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'NOUVEAU':
      case 'NOUVELLE':
        return 'bg-blue-500/10 text-blue-500 border-blue-500/30';
      case 'EN_ANALYSE':
      case 'ANALYSEE':
        return 'bg-amber-500/10 text-amber-500 border-amber-500/30';
      case 'EN_COURS':
      case 'PLANIFIEE':
        return 'bg-purple-500/10 text-purple-500 border-purple-500/30';
      case 'RESOLU':
      case 'REALISEE':
        return 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30';
      case 'REJETE':
      case 'REJETEE':
        return 'bg-red-500/10 text-red-500 border-red-500/30';
      default:
        return 'bg-gray-500/10 text-gray-400 border-gray-500/30';
    }
  };

  const formatDate = (isoStr: string) => {
    try {
      const d = new Date(isoStr);
      return `${d.toLocaleDateString('fr-FR')} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
    } catch {
      return isoStr;
    }
  };

  const formatShortUserId = (userId?: string) => {
    if (!userId) return '';
    if (userId.length <= 8) return userId;
    return `${userId.substring(0, 8)}…`;
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200 text-[#171513] dark:text-white select-none">
      
      {/* 1. EN-TÊTE SOUVERAIN DES RETOURS CITOYENS */}
      <div className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/50 shadow-sm dark:shadow-xl relative overflow-hidden space-y-4 transition-colors">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#FAF7F0] dark:bg-black/50 border border-[#D4AF37]/50 flex items-center justify-center text-red-600 dark:text-red-400 shadow-2xs shrink-0">
              <Bug className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold uppercase bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30">
                  PÔLE 4 · ÉCOSYSTÈME & RETOURS
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-500/30 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
                  FEEDBACK CENTRAL (FIRESTORE)
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black font-serif text-[#171513] dark:text-white tracking-wide mt-1">
                Retours Utilisateurs (Bugs & Suggestions)
              </h1>
              <p className="text-xs text-[#57524D] dark:text-gray-400">
                Registre technique et produit des signalements d'anomalies et recommandations citoyennes.
              </p>
            </div>
          </div>

          <button 
            onClick={loadLocalCache}
            className="px-4 py-2.5 rounded-2xl bg-[#FAF7F0] dark:bg-white/5 border border-[#E5E0D5] dark:border-gray-800 text-[#8A6A12] dark:text-[#D4AF37] hover:border-[#D4AF37] transition-all flex items-center gap-2 text-xs font-mono font-bold cursor-pointer shrink-0 active:scale-95 shadow-2xs"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Actualiser</span>
          </button>
        </div>

        {/* Ligne de séparation dorée fine */}
        <div className="w-full h-[1.5px] bg-gradient-to-r from-[#D4AF37] via-[#D4AF37]/60 to-transparent mt-2" />
      </div>

      {/* Segmented Control - BUGS vs RECOMMANDATIONS & Filtre Source */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5">
        <div className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-[#FAF7F0] dark:bg-black/60 border border-[#E5E0D5] dark:border-gray-800 flex-1">
          <button
            onClick={() => {
              setActiveTab('bugs');
              setStatusFilter('ALL');
              setSelectedItem(null);
            }}
            className={`py-3 px-4 rounded-xl font-mono text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeTab === 'bugs'
                ? 'bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/40 shadow-sm'
                : 'text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white'
            }`}
          >
            <Bug className="w-4 h-4" />
            <span>BUGS DÉTECTÉS ({bugs.length})</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('suggestions');
              setStatusFilter('ALL');
              setSelectedItem(null);
            }}
            className={`py-3 px-4 rounded-xl font-mono text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeTab === 'suggestions'
                ? 'bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/40 shadow-sm'
                : 'text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white'
            }`}
          >
            <Lightbulb className="w-4 h-4" />
            <span>RECOMMANDATIONS ({suggestions.length})</span>
          </button>
        </div>

        {/* Filtre Source : Tous / Via Raphaël / Via l'app */}
        <div className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-[#FAF7F0] dark:bg-black/60 border border-[#E5E0D5] dark:border-gray-800 shrink-0">
          <button
            type="button"
            onClick={() => setSourceFilter('ALL')}
            className={`py-2 px-3 rounded-xl font-mono text-xs font-bold transition-all cursor-pointer ${
              sourceFilter === 'ALL'
                ? 'bg-[#171513] text-white dark:bg-white dark:text-black shadow-xs'
                : 'text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white'
            }`}
          >
            Tous
          </button>
          <button
            type="button"
            onClick={() => setSourceFilter('RAPHAEL')}
            className={`py-2 px-3 rounded-xl font-mono text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              sourceFilter === 'RAPHAEL'
                ? 'bg-[#D4AF37] text-black font-black shadow-xs'
                : 'text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white'
            }`}
          >
            <span>🤖</span>
            <span>Via Raphaël</span>
          </button>
          <button
            type="button"
            onClick={() => setSourceFilter('APP')}
            className={`py-2 px-3 rounded-xl font-mono text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              sourceFilter === 'APP'
                ? 'bg-[#171513] text-white dark:bg-white dark:text-black shadow-xs'
                : 'text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white'
            }`}
          >
            <span>📱</span>
            <span>Via l'app</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row items-center gap-2">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder={activeTab === 'bugs' ? "Filtrer les bugs par description, module, utilisateur..." : "Filtrer les suggestions..."}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 rounded-2xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white placeholder-gray-400 focus:outline-none focus:border-[#D4AF37]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            onClick={() => setStatusFilter('ALL')}
            className={`px-3 py-2 rounded-xl text-xs font-mono font-bold border transition-all cursor-pointer whitespace-nowrap ${
              statusFilter === 'ALL'
                ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                : 'bg-white dark:bg-[#0A0D14] text-[#57524D] dark:text-gray-400 border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37]/50'
            }`}
          >
            TOUS ({currentList.length})
          </button>

          {(activeTab === 'bugs' ? BUG_STATUSES : SUGGESTION_STATUSES).map(st => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-2 rounded-xl text-xs font-mono font-bold border transition-all cursor-pointer whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-[#171513] text-white dark:bg-white dark:text-black border-transparent shadow-xs'
                  : 'bg-white dark:bg-[#0A0D14] text-[#57524D] dark:text-gray-400 border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37]/50'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split Screen */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        
        {/* Left Col: List */}
        <div className="lg:col-span-7 space-y-2.5">
          {filteredList.length === 0 ? (
            <div className="p-12 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 text-center space-y-2">
              <div className="w-12 h-12 rounded-full bg-[#FAF7F0] dark:bg-gray-900 flex items-center justify-center mx-auto text-gray-500">
                {activeTab === 'bugs' ? <Bug className="w-6 h-6" /> : <Lightbulb className="w-6 h-6" />}
              </div>
              <h4 className="text-xs font-mono font-bold text-[#171513] dark:text-white">Aucun retour trouvé</h4>
              <p className="text-[11px] text-[#6B6661] dark:text-gray-400">
                {searchQuery || statusFilter !== 'ALL' ? 'Modifiez vos filtres de recherche.' : 'Aucun élément n\'a été enregistré pour le moment.'}
              </p>
            </div>
          ) : (
            filteredList.map(item => {
              const isSelected = selectedItem?.id === item.id;
              const shortUid = formatShortUserId(item.userId);
              return (
                <div
                  key={item.id}
                  onClick={() => setSelectedItem(item)}
                  className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#FDF9ED] dark:bg-[#1C180F] border-[#D4AF37] ring-2 ring-[#D4AF37]/50 shadow-md'
                      : 'bg-white dark:bg-[#0A0D14] border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37]/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-black border ${getStatusBadge(item.status)}`}>
                        {item.status}
                      </span>
                      {item.isLocalOnly && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-extrabold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                          LOCAL
                        </span>
                      )}
                      {item.source === 'raphael' && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-extrabold bg-[#D4AF37]/20 text-[#6B5005] dark:text-[#E6C65A] border border-[#D4AF37]/40 flex items-center gap-1">
                          <span>🤖</span>
                          <span>Via Raphaël</span>
                        </span>
                      )}
                      <span className="text-[10px] font-mono text-[#403B35] dark:text-gray-300 px-2 py-0.5 rounded-full bg-black/5 dark:bg-white/10 border border-[#E5E0D5] dark:border-gray-700 font-bold">
                        {item.type === 'BUG' ? 'BUG' : 'RECOMMANDATION'}
                      </span>
                      <span className="text-[10px] font-mono font-bold text-[#8A6A12] dark:text-[#E6C65A] px-2 py-0.5 rounded-full bg-[#D4AF37]/15">
                        {item.category}
                      </span>
                      {item.affectedModule && (
                        <span className="text-[10px] font-mono text-[#57524D] dark:text-gray-300 flex items-center gap-1">
                          <Layers className="w-3 h-3" />
                          <span>{item.affectedModule}</span>
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-mono text-[#6B6661] dark:text-gray-400 whitespace-nowrap flex items-center gap-1 shrink-0 font-medium">
                      <Clock className="w-3 h-3" />
                      <span>{formatDate(item.createdAt)}</span>
                    </span>
                  </div>

                  {item.title && (
                    <h4 className="text-xs font-bold text-[#171513] dark:text-white mb-0.5">
                      {item.title}
                    </h4>
                  )}
                  <p className={`text-xs leading-relaxed ${
                    isSelected
                      ? 'text-[#171513] dark:text-white font-medium'
                      : 'text-[#2D2821] dark:text-gray-200'
                  } line-clamp-2`}>
                    {item.description}
                  </p>

                  <div className="flex items-center justify-between mt-3 pt-2 border-t border-[#E5E0D5] dark:border-gray-800/80 text-[10px] text-[#6B6661] dark:text-gray-400 font-mono">
                    <span className="flex items-center gap-1.5 truncate">
                      <User className="w-3 h-3 shrink-0 text-[#8A6A12] dark:text-[#D4AF37]" />
                      <span className="font-bold text-[#171513] dark:text-white">{item.userName || 'Anonyme'}</span>
                      {shortUid && (
                        <span className="text-gray-500 dark:text-gray-400 font-normal">({shortUid})</span>
                      )}
                      {item.userEmail && <span className="hidden sm:inline text-gray-500 dark:text-gray-400">· {item.userEmail}</span>}
                    </span>
                    {item.mediaUrl && (
                      <span className="text-[#8A6A12] dark:text-[#D4AF37] font-bold shrink-0">1 capture jointe</span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right Col: Detail & Action Panel */}
        <div className="lg:col-span-5">
          {selectedItem ? (
            createPortal(
            <div data-desktop-overlay="true" className="fixed inset-0 z-[400] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4 animate-in fade-in" role="dialog" aria-modal="true" onClick={() => setSelectedItem(null)}>
            <div onClick={(e) => e.stopPropagation()} className="p-5 rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 space-y-4 shadow-2xl w-full sm:max-w-lg max-h-[92dvh] sm:max-h-[85vh] overflow-y-auto">
              
              <div className="flex items-center justify-between pb-3 border-b border-[#E5E0D5] dark:border-gray-800">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-black border ${getStatusBadge(selectedItem.status)}`}>
                    {selectedItem.status}
                  </span>
                  {selectedItem.isLocalOnly && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-extrabold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                      LOCAL (TÉLÉPHONE)
                    </span>
                  )}
                  {selectedItem.source === 'raphael' && (
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-extrabold bg-[#D4AF37]/20 text-[#6B5005] dark:text-[#E6C65A] border border-[#D4AF37]/40 flex items-center gap-1">
                      <span>🤖</span>
                      <span>Via Raphaël</span>
                    </span>
                  )}
                  <span className="text-[10px] font-mono text-[#6B6661] dark:text-gray-400">
                    ID: {selectedItem.id}
                  </span>
                </div>

                <button
                  onClick={() => handleDeleteItem(selectedItem.id)}
                  className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
                  title="Supprimer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setSelectedItem(null)}
                  className="p-1.5 rounded-full bg-black/5 dark:bg-white/10 text-[#171513] dark:text-white cursor-pointer"
                  title="Fermer"
                  aria-label="Fermer"
                >
                  <CloseX className="w-4 h-4" />
                </button>
              </div>

              {/* Description */}
              <div className="space-y-1">
                <span className="text-[10px] font-mono font-bold uppercase text-[#6B6661] dark:text-gray-400">
                  Description détaillée
                </span>
                <p className="text-xs text-[#171513] dark:text-gray-100 bg-[#FAF7F0] dark:bg-black/60 p-3.5 rounded-2xl border border-[#E5E0D5] dark:border-gray-800 whitespace-pre-wrap leading-relaxed">
                  {selectedItem.description}
                </p>
              </div>

              {/* Context si suggestion */}
              {selectedItem.context && (
                <div className="space-y-1">
                  <span className="text-[10px] font-mono font-bold uppercase text-[#6B6661] dark:text-gray-400">
                    Contexte d'usage
                  </span>
                  <p className="text-xs text-[#171513] dark:text-gray-200 bg-[#FAF7F0] dark:bg-black/30 p-2.5 rounded-xl border border-[#E5E0D5] dark:border-gray-800/60">
                    {selectedItem.context}
                  </p>
                </div>
              )}

              {/* Métadonnées */}
              <div className="grid grid-cols-2 gap-2 text-[10px] font-mono">
                <div className="p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800/60">
                  <span className="text-[#6B6661] dark:text-gray-400 block text-[9.5px]">Type</span>
                  <strong className="text-[#171513] dark:text-white font-bold">{selectedItem.type === 'BUG' ? 'Signalement Bug' : 'Recommandation'}</strong>
                </div>

                <div className="p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800/60">
                  <span className="text-[#6B6661] dark:text-gray-400 block text-[9.5px]">Catégorie</span>
                  <strong className="text-[#8A6A12] dark:text-[#E6C65A] font-bold">{selectedItem.category}</strong>
                </div>

                {selectedItem.affectedModule && (
                  <div className="p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800/60 col-span-2">
                    <span className="text-[#6B6661] dark:text-gray-400 block text-[9.5px]">Module concerné</span>
                    <strong className="text-[#171513] dark:text-white font-bold">{selectedItem.affectedModule}</strong>
                  </div>
                )}

                <div className="p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800/60 col-span-2">
                  <span className="text-[#6B6661] dark:text-gray-400 block text-[9.5px]">Auteur</span>
                  <span className="text-[#171513] dark:text-white font-bold">{selectedItem.userName || 'Anonyme'}</span>
                  {selectedItem.userId && (
                    <span className="text-gray-500 dark:text-gray-400 ml-1.5 font-normal">({selectedItem.userId})</span>
                  )}
                  {selectedItem.userEmail && (
                    <span className="text-gray-500 dark:text-gray-400 block mt-0.5 font-normal">✉️ {selectedItem.userEmail}</span>
                  )}
                </div>

                <div className="p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800/60 col-span-2">
                  <span className="text-[#6B6661] dark:text-gray-400 block text-[9.5px]">Canal d'origine</span>
                  <strong className="text-[#171513] dark:text-white flex items-center gap-1.5">
                    {selectedItem.source === 'raphael' ? (
                      <>
                        <span>🤖</span>
                        <span className="text-[#8A6A12] dark:text-[#E6C65A]">Via Raphaël (Assistant conversationnel)</span>
                      </>
                    ) : (
                      <>
                        <span>📱</span>
                        <span>Via l'application (Formulaire standard)</span>
                      </>
                    )}
                  </strong>
                </div>

                <div className="p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800/60 col-span-2">
                  <span className="text-[#6B6661] dark:text-gray-400 block text-[9.5px]">Date de création</span>
                  <span className="text-[#171513] dark:text-gray-200">{formatDate(selectedItem.createdAt)}</span>
                </div>
              </div>

              {/* Capture d'écran jointe */}
              {selectedItem.mediaUrl && (
                <div className="space-y-1.5">
                  <span className="text-[10px] font-mono font-bold uppercase text-[#6B6661] dark:text-gray-400">
                    Capture d'écran jointe
                  </span>
                  <a 
                    href={selectedItem.mediaUrl} 
                    target="_blank" 
                    rel="noreferrer"
                    className="block rounded-2xl overflow-hidden border border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37] transition-all group relative"
                  >
                    <img 
                      src={selectedItem.mediaUrl} 
                      alt="Capture jointe" 
                      className="w-full h-36 object-cover" 
                    />
                    <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                      <span className="text-xs text-white font-mono font-bold flex items-center gap-1">
                        <ExternalLink className="w-4 h-4" />
                        Ouvrir en grand
                      </span>
                    </div>
                  </a>
                </div>
              )}

              {/* Notes Administrateur */}
              <div className="space-y-1.5 pt-2 border-t border-[#E5E0D5] dark:border-gray-800">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono font-bold uppercase text-[#6B6661] dark:text-gray-400 flex items-center gap-1">
                    <Edit3 className="w-3 h-3 text-[#8A6A12] dark:text-[#D4AF37]" />
                    Notes Administrateur (Firestore)
                  </span>
                  {adminNotesInput !== (selectedItem.adminNotes || '') && (
                    <span className="text-[9px] font-mono text-amber-600 dark:text-amber-400 font-bold">
                      Non enregistré
                    </span>
                  )}
                </div>
                <textarea
                  value={adminNotesInput}
                  onChange={(e) => setAdminNotesInput(e.target.value)}
                  placeholder="Ajouter des notes internes pour l'équipe (synchronisées Firestore)..."
                  rows={2}
                  className="w-full p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/60 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:border-[#D4AF37] resize-none"
                />
                <button
                  onClick={handleSaveAdminNotes}
                  disabled={isSavingNotes}
                  className="w-full py-2 px-3 rounded-xl bg-[#FAF7F0] dark:bg-white/5 border border-[#E5E0D5] dark:border-gray-800 text-[#8A6A12] dark:text-[#D4AF37] hover:border-[#D4AF37] text-[10px] font-mono font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-95 shadow-2xs"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{isSavingNotes ? 'Enregistrement...' : 'Enregistrer les notes'}</span>
                </button>
              </div>

              {/* Modification du statut */}
              <div className="space-y-2 pt-2 border-t border-[#E5E0D5] dark:border-gray-800">
                <span className="text-[10px] font-mono font-bold uppercase text-[#6B6661] dark:text-gray-400 block">
                  Changer le statut souverain
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(selectedItem.type === 'BUG' ? BUG_STATUSES : SUGGESTION_STATUSES).map(st => (
                    <button
                      key={st}
                      onClick={() => handleUpdateStatus(selectedItem, st)}
                      className={`px-2.5 py-1 rounded-xl text-[10px] font-mono font-black border transition-all cursor-pointer ${
                        selectedItem.status === st
                          ? 'bg-[#D4AF37] text-black border-[#D4AF37] shadow-sm'
                          : 'bg-[#FAF7F0] dark:bg-gray-900 text-[#403B35] dark:text-gray-200 border-[#E5E0D5] dark:border-gray-800 hover:text-black dark:hover:text-white hover:border-[#D4AF37]/40'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

            </div>
            </div>,
            document.body
            )
          ) : (
            <div className="p-8 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 text-center text-[#6B6661] dark:text-gray-400 text-xs font-mono">
              Sélectionnez un signalement dans la liste pour consulter ses détails et modifier son statut.
            </div>
          )}
        </div>

      </div>

    </div>
  );
};

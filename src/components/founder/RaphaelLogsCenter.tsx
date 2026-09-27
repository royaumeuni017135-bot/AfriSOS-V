import React, { useState, useEffect } from 'react';
import { Bot, Search, Filter, AlertTriangle, CheckCircle, RefreshCw, Globe, User, Clock, MessageSquare } from 'lucide-react';
import { db } from '../../config/firebase';
import { collection, getDocs, query, orderBy, limit, doc, updateDoc } from 'firebase/firestore';

interface RaphaelLog {
  id: string;
  userId?: string;
  userMessage?: string;
  raphaelResponse?: string;
  timestamp?: string;
  selectedCity?: string;
  source?: string;
  flagged?: boolean;
  smartActionsTriggered?: string[];
}

interface RaphaelLogsCenterProps {
  triggerQuickAction: (msg: string) => void;
}

export const RaphaelLogsCenter: React.FC<RaphaelLogsCenterProps> = ({ triggerQuickAction }) => {
  const [logs, setLogs] = useState<RaphaelLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterCity, setFilterCity] = useState<string>('ALL');
  const [filterUser, setFilterUser] = useState<string>('');
  const [filterFlaggedOnly, setFilterFlaggedOnly] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const fetchLogs = async () => {
    setLoading(true);
    try {
      if (!db) {
        setLogs([]);
        setLoading(false);
        return;
      }
      const q = query(collection(db, 'raphael_logs'), orderBy('timestamp', 'desc'), limit(150));
      const snap = await getDocs(q);
      const items: RaphaelLog[] = [];
      snap.forEach(docSnap => {
        items.push({
          id: docSnap.id,
          ...docSnap.data()
        } as RaphaelLog);
      });
      setLogs(items);
    } catch (e: any) {
      console.warn('[RaphaelLogsCenter] Erreur lecture logs Firestore:', e?.message || e);
      // Fallback mock data if collection empty or offline
      setLogs([
        {
          id: 'mock_1',
          userId: 'user_abidjan_01',
          userMessage: 'Où est le poste de police le plus proche à Cocody ?',
          raphaelResponse: 'Commissariat du 8ème arrondissement Cocody Riviera 2.',
          timestamp: new Date().toISOString(),
          selectedCity: 'Abidjan',
          source: 'llm',
          flagged: false
        },
        {
          id: 'mock_2',
          userId: 'user_marcory_02',
          userMessage: 'Alerte inondation carrefour anoumabo',
          raphaelResponse: '🚨 [ALERTE D\'URGENCE DÉTECTÉE] : Signalement pris en compte.',
          timestamp: new Date(Date.now() - 3600000).toISOString(),
          selectedCity: 'Abidjan',
          source: 'deterministic',
          flagged: true
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  const handleToggleFlag = async (logId: string, currentFlag: boolean) => {
    try {
      if (db && !logId.startsWith('mock_')) {
        const ref = doc(db, 'raphael_logs', logId);
        await updateDoc(ref, { flagged: !currentFlag });
      }
      setLogs(prev => prev.map(l => l.id === logId ? { ...l, flagged: !currentFlag } : l));
      triggerQuickAction('Statut du log mis à jour avec succès');
    } catch (e: any) {
      alert('Impossible de mettre à jour le log : ' + e.message);
    }
  };

  const filteredLogs = logs.filter(log => {
    if (filterCity !== 'ALL' && log.selectedCity && log.selectedCity !== filterCity) return false;
    if (filterUser && log.userId && !log.userId.toLowerCase().includes(filterUser.toLowerCase())) return false;
    if (filterFlaggedOnly && !log.flagged) return false;
    if (searchTerm) {
      const query = searchTerm.toLowerCase();
      const matchMsg = log.userMessage?.toLowerCase().includes(query);
      const matchResp = log.raphaelResponse?.toLowerCase().includes(query);
      const matchUser = log.userId?.toLowerCase().includes(query);
      if (!matchMsg && !matchResp && !matchUser) return false;
    }
    return true;
  });

  const availableCities = Array.from(new Set(logs.map(l => l.selectedCity).filter(Boolean))) as string[];

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      
      {/* Header Banner */}
      <div className="p-6 rounded-3xl bg-white dark:bg-gradient-to-br dark:from-[#0A0A0A] dark:to-[#171513] border border-sky-300 dark:border-sky-500/30 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xl">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Bot className="w-6 h-6 text-sky-600 dark:text-sky-400" />
            <h2 className="text-lg font-black text-[#171513] dark:text-white font-serif uppercase tracking-wider">
              Journal d'Observabilité Raphaël (IA & Copilote)
            </h2>
          </div>
          <p className="text-xs text-[#6B6661] dark:text-gray-400 max-w-xl">
            Surveillez en temps réel tous les échanges entre les citoyens et l'intelligence artificielle Raphaël. Filtrez par ville, utilisateur ou signalements à vérifier.
          </p>
        </div>

        <button
          onClick={fetchLogs}
          disabled={loading}
          className="px-4 py-2.5 rounded-2xl bg-sky-500 hover:bg-sky-400 text-stone-950 font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-lg shrink-0 disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualiser les flux</span>
        </button>
      </div>

      {/* Filter Controls Bar */}
      <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Search Input */}
        <div className="relative">
          <Search className="absolute left-3 top-3 w-4 h-4 text-[#8C867E] dark:text-gray-400" />
          <input
            type="text"
            placeholder="Rechercher dans les messages..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#FAF7F0] dark:bg-black border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white placeholder-[#8C867E] dark:placeholder-gray-500 focus:border-sky-500 outline-none"
          />
        </div>

        {/* City Filter */}
        <div className="relative">
          <Globe className="absolute left-3 top-3 w-4 h-4 text-[#8C867E] dark:text-gray-400" />
          <select
            value={filterCity}
            onChange={(e) => setFilterCity(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#FAF7F0] dark:bg-black border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white focus:border-sky-500 outline-none appearance-none"
          >
            <option value="ALL">Toutes les villes</option>
            {availableCities.map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        {/* User Filter */}
        <div className="relative">
          <User className="absolute left-3 top-3 w-4 h-4 text-[#8C867E] dark:text-gray-400" />
          <input
            type="text"
            placeholder="Filtrer par ID utilisateur..."
            value={filterUser}
            onChange={(e) => setFilterUser(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#FAF7F0] dark:bg-black border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white placeholder-[#8C867E] dark:placeholder-gray-500 focus:border-sky-500 outline-none"
          />
        </div>

        {/* Flagged Toggle */}
        <button
          onClick={() => setFilterFlaggedOnly(!filterFlaggedOnly)}
          className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
            filterFlaggedOnly 
              ? 'bg-rose-50 dark:bg-rose-500/20 border-rose-300 dark:border-rose-500/50 text-rose-700 dark:text-rose-400' 
              : 'bg-[#FAF7F0] dark:bg-black border-[#E5E0D5] dark:border-gray-800 text-[#6B6661] dark:text-gray-400 hover:text-[#171513] dark:hover:text-white'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>{filterFlaggedOnly ? 'Signalés uniquement' : 'Tous les signalements'}</span>
        </button>
      </div>

      {/* Logs Table / Cards Feed */}
      <div className="space-y-3">
        {loading ? (
          <div className="p-12 text-center text-[#8C867E] dark:text-gray-500 text-xs font-mono">
            Chargement des logs Raphaël depuis Firestore...
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="p-12 text-center rounded-3xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 space-y-2">
            <MessageSquare className="w-8 h-8 text-[#8C867E] dark:text-gray-600 mx-auto" />
            <p className="text-sm font-bold text-[#171513] dark:text-white">Aucun log trouvé</p>
            <p className="text-xs text-[#6B6661] dark:text-gray-400">Modifiez vos filtres de recherche pour afficher les interactions.</p>
          </div>
        ) : (
          filteredLogs.map((log) => (
            <div 
              key={log.id} 
              className={`p-4 rounded-3xl border transition-all space-y-3 ${
                log.flagged 
                  ? 'bg-rose-50/70 dark:bg-rose-950/10 border-rose-300 dark:border-rose-500/40' 
                  : 'bg-white dark:bg-[#0A0A0A] border-[#E5E0D5] dark:border-gray-800 hover:border-sky-500/30'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E5E0D5] dark:border-gray-800/80 pb-2.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-mono font-bold text-sky-700 dark:text-sky-400 bg-sky-50 dark:bg-sky-500/10 px-2.5 py-0.5 rounded-full border border-sky-200 dark:border-sky-500/20">
                    👤 {log.userId || 'Anonyme'}
                  </span>
                  <span className="text-xs font-mono text-[#6B6661] dark:text-gray-400 bg-[#FAF7F0] dark:bg-black/60 px-2 py-0.5 rounded-lg border border-[#E5E0D5] dark:border-gray-800">
                    📍 {log.selectedCity || 'Abidjan'}
                  </span>
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded-md font-bold uppercase ${
                    log.source === 'llm' ? 'bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-400' : 'bg-amber-50 dark:bg-amber-500/20 text-amber-800 dark:text-amber-400'
                  }`}>
                    Moteur : {log.source || 'llm'}
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-[11px] font-mono text-[#8C867E] dark:text-gray-500 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {log.timestamp ? new Date(log.timestamp).toLocaleString('fr-FR') : 'Récemment'}
                  </span>
                  <button
                    onClick={() => handleToggleFlag(log.id, !!log.flagged)}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                      log.flagged
                        ? 'bg-rose-500 text-white border-rose-600'
                        : 'bg-[#FAF7F0] dark:bg-black text-[#6B6661] dark:text-gray-400 border-[#E5E0D5] dark:border-gray-800 hover:border-rose-500/50 hover:text-rose-600 dark:hover:text-rose-400'
                    }`}
                  >
                    {log.flagged ? '🚩 Signalé' : 'Marquer'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {/* User Message */}
                <div className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-black/60 border border-[#E5E0D5] dark:border-gray-800 space-y-1">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#6B6661] dark:text-gray-400">Message citoyen :</span>
                  <p className="text-[#171513] dark:text-white font-medium leading-relaxed">{log.userMessage || '—'}</p>
                </div>

                {/* Raphael Response */}
                <div className="p-3 rounded-2xl bg-sky-50/70 dark:bg-sky-950/15 border border-sky-200 dark:border-sky-500/20 space-y-1">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400">Réponse de Raphaël :</span>
                  <p className="text-[#171513] dark:text-gray-200 font-medium leading-relaxed">{log.raphaelResponse || '—'}</p>
                </div>
              </div>

              {log.smartActionsTriggered && log.smartActionsTriggered.length > 0 && (
                <div className="flex items-center gap-2 pt-1 text-[11px] font-mono text-amber-800 dark:text-amber-400">
                  <span className="font-bold">⚡ Actions déclenchées :</span>
                  <div className="flex gap-1 flex-wrap">
                    {log.smartActionsTriggered.map((act, idx) => (
                      <span key={idx} className="bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 px-2 py-0.5 rounded-md">
                        {act}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>

    </div>
  );
};

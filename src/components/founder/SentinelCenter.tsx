import React, { useState, useEffect } from 'react';
import { 
  Users, 
  Crown, 
  Search, 
  CheckCircle2, 
  ShieldAlert, 
  Award, 
  ChevronRight, 
  X,
  UserCheck,
  PauseCircle,
  AlertTriangle,
  PlayCircle,
  FileText,
  Clock,
  ShieldCheck,
  Activity
} from 'lucide-react';
import { SentinelApplication, SentinelStatus } from '../../types';
import { SentinelService } from '../../services/SentinelService';

interface Sentinel {
  id: string;
  name: string;
  city: string;
  points: number;
  rank: string;
  badgeGranted: boolean;
  status?: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'PAUSED';
}

interface SentinelCenterProps {
  sentinelsList: Sentinel[];
  grantFounderBadgeToSentinel: (id: string, name: string) => void;
  triggerQuickAction: (msg: string) => void;
}

export const SentinelCenter: React.FC<SentinelCenterProps> = ({
  sentinelsList,
  grantFounderBadgeToSentinel,
  triggerQuickAction
}) => {
  const [activeTab, setActiveTab] = useState<'roster' | 'applications' | 'discipline' | 'audit'>('roster');
  const [search, setSearch] = useState('');
  const [selectedSentinel, setSelectedSentinel] = useState<Sentinel | null>(null);

  // Applications & Audit state
  const [applications, setApplications] = useState<SentinelApplication[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  useEffect(() => {
    loadData();
  }, [activeTab]);

  const loadData = async () => {
    const apps = await SentinelService.fetchApplicationsForFounder();
    setApplications(apps);
    setAuditLogs(SentinelService.getAuditLogs());
  };

  const filteredSentinels = sentinelsList.filter(s => 
    s.name.toLowerCase().includes(search.toLowerCase()) || 
    s.city.toLowerCase().includes(search.toLowerCase()) ||
    s.rank.toLowerCase().includes(search.toLowerCase())
  );

  const pendingApplications = applications.filter(a => a.status === 'PENDING');

  const handleReviewApp = async (appId: string, status: 'APPROVED' | 'REJECTED') => {
    await SentinelService.reviewApplication(appId, status, 'jhs.kmj7@gmail.com', `Decision Founder: ${status}`);
    triggerQuickAction(status === 'APPROVED' ? '✓ Candidature approuvée. Sentinelle promue !' : '✕ Candidature refusée.');
    loadData();
  };

  const handleDisciplineAction = async (userId: string, newStatus: SentinelStatus) => {
    await SentinelService.setSentinelStatus(userId, newStatus, 'jhs.kmj7@gmail.com');
    triggerQuickAction(`Statut de la Sentinelle mis à jour : ${newStatus}`);
    setSelectedSentinel(null);
    loadData();
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-200 text-white">
      
      {/* 1. Header & Navigation Tabs */}
      <div className="p-4 rounded-3xl bg-[#121212] border border-gray-800 space-y-3">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <span className="text-[10px] font-mono font-bold text-[#D4AF37] uppercase tracking-wider flex items-center gap-1.5">
              <Crown className="w-3.5 h-3.5" />
              <span>COMMANDEMENT UNIFIÉ DES SENTINELLES</span>
            </span>
            <h3 className="text-base font-black text-white font-serif mt-0.5">
              Sentinel Command Center
            </h3>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Rechercher une sentinelle..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-gray-900 border border-gray-700 text-xs text-white placeholder-gray-500 focus:border-[#D4AF37] focus:outline-none"
            />
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex p-1 rounded-2xl bg-[#07090F] border border-gray-800 text-xs overflow-x-auto no-scrollbar gap-1">
          <button
            onClick={() => setActiveTab('roster')}
            className={`px-3 py-2 rounded-xl font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'roster' ? 'bg-[#D4AF37] text-black' : 'text-gray-400 hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Effectif Sentinelles ({sentinelsList.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('applications')}
            className={`px-3 py-2 rounded-xl font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'applications' ? 'bg-[#D4AF37] text-black' : 'text-gray-400 hover:text-white'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>Candidatures ({pendingApplications.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('discipline')}
            className={`px-3 py-2 rounded-xl font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'discipline' ? 'bg-[#D4AF37] text-black' : 'text-gray-400 hover:text-white'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Discipline & Sanctions</span>
          </button>

          <button
            onClick={() => setActiveTab('audit')}
            className={`px-3 py-2 rounded-xl font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'audit' ? 'bg-[#D4AF37] text-black' : 'text-gray-400 hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Journal d'Audit</span>
          </button>
        </div>
      </div>

      {/* 2. TAB A: ROSTER LIST */}
      {activeTab === 'roster' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filteredSentinels.map((sentinel) => (
            <div 
              key={sentinel.id}
              onClick={() => setSelectedSentinel(sentinel)}
              className="p-4 rounded-2xl bg-[#121212] border border-gray-800 hover:border-[#D4AF37]/40 transition-all cursor-pointer flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#D4AF37]/30 to-[#F5D061]/20 border border-[#D4AF37] flex items-center justify-center font-black text-xs text-[#D4AF37] shadow">
                  {sentinel.name.substring(0, 2).toUpperCase()}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-xs text-white">{sentinel.name}</span>
                    {sentinel.badgeGranted && (
                      <span className="text-[9px] font-mono font-bold bg-[#D4AF37]/20 text-[#D4AF37] px-2 py-0.5 rounded-full border border-[#D4AF37]/30 flex items-center gap-1">
                        <Crown className="w-2.5 h-2.5" /> Médaillé
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-gray-400 font-mono block pt-0.5">
                    📍 {sentinel.city} • {sentinel.rank} • <strong className="text-emerald-400">{sentinel.points} pts</strong>
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                <button
                  onClick={() => grantFounderBadgeToSentinel(sentinel.id, sentinel.name)}
                  className={`px-3 py-1.5 rounded-xl font-mono text-xs font-extrabold transition-all ${
                    sentinel.badgeGranted 
                      ? 'bg-gray-800 text-gray-400 cursor-default' 
                      : 'bg-[#D4AF37] text-black hover:bg-[#F5D061]'
                  }`}
                >
                  {sentinel.badgeGranted ? '✓ Médaillé' : '👑 Médaille'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 3. TAB B: CANDIDATURES */}
      {activeTab === 'applications' && (
        <div className="space-y-3">
          {pendingApplications.length === 0 ? (
            <div className="p-8 text-center bg-[#121212] rounded-3xl border border-gray-800 text-gray-400 space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto opacity-50" />
              <p className="text-xs font-bold">Toutes les candidatures ont été traitées.</p>
            </div>
          ) : (
            pendingApplications.map((app) => (
              <div key={app.id} className="p-4 rounded-3xl bg-[#121212] border border-gray-800 space-y-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37] flex items-center justify-center font-bold text-xs text-[#D4AF37]">
                      {app.userName.substring(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <h4 className="text-xs font-extrabold text-white">{app.userName}</h4>
                      <p className="text-[10px] text-gray-400 font-mono">📍 {app.zone} • {app.userEmail}</p>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-amber-400 bg-amber-950/60 px-2 py-0.5 rounded-full border border-amber-800/60">
                    PENDING
                  </span>
                </div>

                <div className="p-3 rounded-2xl bg-black/50 border border-gray-800 text-xs text-gray-300 space-y-1">
                  <span className="text-[10px] text-gray-500 uppercase font-mono block">Motivation :</span>
                  <p className="italic">{app.motivation}</p>
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    onClick={() => handleReviewApp(app.id, 'APPROVED')}
                    className="flex-1 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#F5D061] text-black font-extrabold text-xs flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approuver & Promouvoir</span>
                  </button>

                  <button
                    onClick={() => handleReviewApp(app.id, 'REJECTED')}
                    className="py-2 px-4 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-300 font-bold text-xs"
                  >
                    Refuser
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* 4. TAB C: DISCIPLINE */}
      {activeTab === 'discipline' && (
        <div className="p-4 rounded-3xl bg-[#121212] border border-gray-800 space-y-4">
          <div className="flex items-center gap-2 text-red-400">
            <ShieldAlert className="w-5 h-5" />
            <h3 className="text-xs font-extrabold font-serif uppercase tracking-wider">Missions de Rétablissement de l'Ordre</h3>
          </div>

          <p className="text-xs text-gray-300">
            Sélectionnez une sentinelle pour modifier son statut opérationnel (Mettre en Pause, Suspendre, Réactiver).
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {sentinelsList.map((s) => (
              <div key={s.id} className="p-3 rounded-2xl bg-black/50 border border-gray-800 flex items-center justify-between">
                <div>
                  <span className="font-bold text-xs text-white block">{s.name}</span>
                  <span className="text-[10px] text-gray-500 font-mono">Status : {s.status || 'ACTIVE'}</span>
                </div>

                <div className="flex gap-1">
                  <button
                    onClick={() => handleDisciplineAction(s.id, 'SUSPENDED')}
                    className="px-2.5 py-1 rounded-xl bg-red-950 hover:bg-red-900 border border-red-800 text-red-300 font-mono text-[10px] font-bold"
                  >
                    Suspendre
                  </button>
                  <button
                    onClick={() => handleDisciplineAction(s.id, 'ACTIVE')}
                    className="px-2.5 py-1 rounded-xl bg-emerald-950 hover:bg-emerald-900 border border-emerald-800 text-emerald-300 font-mono text-[10px] font-bold"
                  >
                    Réactiver
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. TAB D: AUDIT LOG */}
      {activeTab === 'audit' && (
        <div className="p-4 rounded-3xl bg-[#121212] border border-gray-800 space-y-3">
          <h3 className="text-xs font-extrabold text-[#D4AF37] uppercase tracking-wider flex items-center gap-1.5">
            <Activity className="w-4 h-4" />
            <span>Journal Supérieur d'Audit du Fondateur</span>
          </h3>

          {auditLogs.length === 0 ? (
            <p className="text-xs text-gray-500 italic py-2">Aucun événement d'audit enregistré.</p>
          ) : (
            <div className="space-y-2">
              {auditLogs.map((log) => (
                <div key={log.id} className="p-2.5 rounded-xl bg-black/60 border border-gray-800/80 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-gray-200 block">{log.action}</span>
                    <span className="text-[10px] text-gray-500 font-mono">{log.actorUidOrEmail} • {new Date(log.timestamp).toLocaleString()}</span>
                  </div>
                  <span className="text-[10px] font-mono text-[#D4AF37] bg-[#D4AF37]/10 px-2 py-0.5 rounded-md border border-[#D4AF37]/20">
                    AUDIT OK
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Sentinel Detail Modal */}
      {selectedSentinel && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0C0F17] border border-[#D4AF37]/50 rounded-3xl p-6 w-full max-w-md space-y-4 shadow-2xl relative">
            <button
              onClick={() => setSelectedSentinel(null)}
              className="absolute top-4 right-4 text-gray-400 hover:text-white p-1 rounded-lg bg-gray-900 border border-gray-800"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-[#D4AF37]/20 border border-[#D4AF37] flex items-center justify-center text-[#D4AF37] font-black text-base">
                {selectedSentinel.name.substring(0, 2).toUpperCase()}
              </div>
              <div>
                <h4 className="text-base font-black text-white font-serif">{selectedSentinel.name}</h4>
                <p className="text-xs text-[#D4AF37] font-mono">ID : {selectedSentinel.id}</p>
              </div>
            </div>

            <div className="space-y-2 text-xs font-mono bg-black/50 p-3 rounded-2xl border border-gray-800 text-gray-300">
              <div className="flex justify-between py-1 border-b border-gray-800/80">
                <span className="text-gray-400">Ville / Zone :</span>
                <span className="text-white font-bold">{selectedSentinel.city}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-800/80">
                <span className="text-gray-400">Rang Actuel :</span>
                <span className="text-[#D4AF37] font-bold">{selectedSentinel.rank}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-800/80">
                <span className="text-gray-400">Points de Confiance :</span>
                <span className="text-emerald-400 font-bold">{selectedSentinel.points} pts</span>
              </div>
            </div>

            <div className="flex gap-2">
              {!selectedSentinel.badgeGranted && (
                <button
                  onClick={() => {
                    grantFounderBadgeToSentinel(selectedSentinel.id, selectedSentinel.name);
                    setSelectedSentinel(null);
                  }}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs flex items-center justify-center gap-1.5 shadow"
                >
                  <Crown className="w-4 h-4" />
                  <span>Décerner Médaille d'Or</span>
                </button>
              )}
              <button
                onClick={() => {
                  triggerQuickAction(`Sentinelle ${selectedSentinel.name} notifiée avec succès.`);
                  setSelectedSentinel(null);
                }}
                className="flex-1 py-2.5 px-3 rounded-xl bg-gray-800 text-white font-bold text-xs"
              >
                Envoyer Directive
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

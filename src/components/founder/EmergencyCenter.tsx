import React, { useState, useEffect } from 'react';
import { AlertOctagon, CheckCircle2, Trash2, Search, ShieldCheck, Flame, ChevronRight, X, PhoneCall, Wifi, Battery, MapPin, RefreshCw } from 'lucide-react';
import { Incident, SOSAlertData } from '../../types';
import { voteIncident, saveIncidents } from '../../utils/storage';
import { SOSRepository } from '../../repositories/SOSRepository';
import { auth } from '../../config/firebase';
import { ClosedItemsPanel } from './ClosedItemsPanel';

interface EmergencyCenterProps {
  incidents: Incident[];
  setIncidents: React.Dispatch<React.SetStateAction<Incident[]>>;
  addAuditLog: (action: string, category: 'moderation' | 'broadcast' | 'system' | 'security') => void;
  triggerQuickAction: (msg: string) => void;
}

export const EmergencyCenter: React.FC<EmergencyCenterProps> = ({
  incidents,
  setIncidents,
  addAuditLog,
  triggerQuickAction
}) => {
  const [activeTab, setActiveTab] = useState<'incidents' | 'sos' | 'closed'>('sos');
  const [severityFilter, setSeverityFilter] = useState<'all' | 'critique' | 'eleve' | 'moyen' | 'faible'>('all');
  const [search, setSearch] = useState('');
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);

  // SOS Admin State
  const [sosAlerts, setSosAlerts] = useState<SOSAlertData[]>([]);
  const [selectedSOS, setSelectedSOS] = useState<SOSAlertData | null>(null);
  const [isLoadingSOS, setIsLoadingSOS] = useState(false);

  const fetchSOS = async () => {
    setIsLoadingSOS(true);
    try {
      const activeList = await SOSRepository.getAllActiveAlerts();
      setSosAlerts(activeList);
    } catch (e) {
      console.warn('[EmergencyCenter] Failed to fetch active SOS:', e);
    } finally {
      setIsLoadingSOS(false);
    }
  };

  useEffect(() => {
    fetchSOS();
    const interval = setInterval(fetchSOS, 10000); // refresh every 10s
    return () => clearInterval(interval);
  }, []);

  const handleResolveSOSAdmin = async (sosId: string) => {
    const res = await SOSRepository.resolveSOSAsAdmin(sosId, "Clôturé depuis le Centre de Commande AfriSOS", "Centre d'Urgence Admin");
    if (!res.ok) {
      triggerQuickAction(`❌ ${res.error || 'Clôture impossible.'}`);
      return;
    }
    addAuditLog(`Clôture d'urgence du SOS #${sosId}`, 'security');
    triggerQuickAction(`✅ Alerte SOS #${sosId.slice(-6)} clôturée.`);
    setSosAlerts(prev => prev.filter(a => a.id !== sosId));
    setSelectedSOS(null);
    fetchSOS();
  };

  // Clôture en une fois de tous les SOS restés ouverts depuis plus de 24 h (oubliés)
  const handleResolveStaleSOS = async () => {
    const limit = Date.now() - 24 * 3600 * 1000;
    const stale = sosAlerts.filter(a => new Date(a.createdAt || a.timestamp).getTime() < limit);
    if (stale.length === 0) {
      triggerQuickAction('Aucun SOS de plus de 24 h à clôturer.');
      return;
    }
    let done = 0;
    let lastError = '';
    for (const a of stale) {
      const r = await SOSRepository.resolveSOSAsAdmin(a.id, 'Clôturé automatiquement : SOS resté ouvert plus de 24 h', "Centre d'Urgence Admin");
      if (r.ok) done++; else lastError = r.error || '';
    }
    addAuditLog(`Clôture groupée de ${done} SOS de plus de 24 h`, 'security');
    triggerQuickAction(done === stale.length ? `✅ ${done} SOS de plus de 24 h clôturés.` : `⚠️ ${done}/${stale.length} clôturés. ${lastError}`);
    fetchSOS();
  };

  const handleCertify = async (id: string) => {
    const res = await voteIncident(id, 'confirm', auth?.currentUser?.uid || 'founder_admin');
    setIncidents(res.incidents);
    addAuditLog(`Certification souveraine de l'incident #${id}`, 'moderation');
    triggerQuickAction(`Incident #${id} certifié par le Centre d'Urgence.`);
  };

  const handleDelete = (id: string) => {
    const updated = incidents.filter(i => i.id !== id);
    setIncidents(updated);
    saveIncidents(updated);
    addAuditLog(`Archivage d'urgence de l'incident #${id} (sans pénalité)`, 'moderation');
    triggerQuickAction(`Incident #${id} archivé et retiré du flux critique.`);
  };

  const filtered = incidents.filter(i => {
    const matchesSearch = i.title.toLowerCase().includes(search.toLowerCase()) || 
                          i.description.toLowerCase().includes(search.toLowerCase()) ||
                          i.location.city.toLowerCase().includes(search.toLowerCase());
    const matchesSeverity = severityFilter === 'all' || i.severity === severityFilter;
    return matchesSearch && matchesSeverity;
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-200 text-[#171513] dark:text-white">
      
      {/* 1. EN-TÊTE SOUVERAIN DU CENTRE DES URGENCES */}
      <div className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/50 shadow-sm dark:shadow-xl relative overflow-hidden space-y-4 transition-colors">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#FAF7F0] dark:bg-black/50 border border-[#D4AF37]/50 flex items-center justify-center text-rose-600 dark:text-rose-400 shadow-2xs shrink-0">
              <AlertOctagon className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold uppercase bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30">
                  PÔLE 2 · SÉCURITÉ & URGENCES
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                  CANAL PRIORITAIRE ACTIF
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black font-serif text-[#171513] dark:text-white tracking-wide mt-1">
                Incidents d'Urgence & SOS Intelligent
              </h1>
              <p className="text-xs text-[#57524D] dark:text-gray-400">
                Supervision directe des appels d'urgence SOS, télémétrie batterie/réseau et certification des incidents critiques.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
            <span className="px-3 py-1.5 rounded-xl bg-[#FAF7F0] dark:bg-white/5 border border-[#E5E0D5] dark:border-gray-800 text-xs font-mono font-bold text-rose-600 dark:text-rose-400">
              {sosAlerts.length} SOS en cours • {filtered.length} Incidents
            </span>
          </div>
        </div>

        {/* Ligne de séparation dorée fine */}
        <div className="w-full h-[1.5px] bg-gradient-to-r from-[#D4AF37] via-[#D4AF37]/60 to-transparent mt-2" />
      </div>

      {/* Tab Selector: Incidents vs SOS Intelligence */}
      <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-[#FAF7F0] dark:bg-black/60 border border-[#E5E0D5] dark:border-gray-800">
        <button
          onClick={() => setActiveTab('sos')}
          className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-bold font-mono transition-all flex items-center justify-center gap-2 min-h-[44px] cursor-pointer ${
            activeTab === 'sos'
              ? 'bg-rose-600 text-white font-extrabold shadow-lg shadow-rose-600/30'
              : 'text-[#6B6661] dark:text-gray-400 hover:text-[#171513] dark:hover:text-white'
          }`}
        >
          <AlertOctagon className="w-4 h-4 animate-pulse" />
          <span>🚨 SOS INTELLIGENT DIRECT ({sosAlerts.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('incidents')}
          className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-bold font-mono transition-all flex items-center justify-center gap-2 min-h-[44px] cursor-pointer ${
            activeTab === 'incidents'
              ? 'bg-[#D4AF37] text-black font-extrabold shadow'
              : 'text-[#6B6661] dark:text-gray-400 hover:text-[#171513] dark:hover:text-white'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>MODÉRATION INCIDENTS ({filtered.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('closed')}
          className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-bold font-mono transition-all flex items-center justify-center gap-2 min-h-[44px] cursor-pointer ${
            activeTab === 'closed'
              ? 'bg-emerald-600 text-white font-extrabold shadow'
              : 'text-[#6B6661] dark:text-gray-400 hover:text-[#171513] dark:hover:text-white'
          }`}
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>CLÔTURÉS</span>
        </button>
      </div>

      {activeTab === 'closed' ? (
        <ClosedItemsPanel triggerQuickAction={triggerQuickAction} />
      ) : activeTab === 'sos' ? (
        /* ADMIN SOS MONITORING PANEL */
        <div className="space-y-3">
          <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 flex items-center justify-between shadow-xs">
            <div>
              <h3 className="text-xs font-extrabold uppercase font-mono text-[#171513] dark:text-white flex items-center gap-2">
                <span>Alertes SOS En Temps Réel</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-600 text-white font-bold">
                  {sosAlerts.length} ACTIFS
                </span>
              </h3>
              <p className="text-[11px] text-[#6B6661] dark:text-gray-400">Suivi des signaux d'urgence, état batterie, GPS et synchronisation.</p>
            </div>

            {sosAlerts.some(a => new Date(a.createdAt || a.timestamp).getTime() < Date.now() - 24 * 3600 * 1000) && (
              <button
                onClick={handleResolveStaleSOS}
                className="px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-[11px] min-h-[44px] cursor-pointer"
                title="Clôturer tous les SOS restés ouverts depuis plus de 24 h"
              >
                Clôturer les SOS de +24 h
              </button>
            )}

            <button
              onClick={fetchSOS}
              disabled={isLoadingSOS}
              className="p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-gray-900 border border-[#E5E0D5] dark:border-gray-700 text-[#171513] dark:text-gray-300 hover:text-black dark:hover:text-white min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
              title="Actualiser"
            >
              <RefreshCw className={`w-4 h-4 ${isLoadingSOS ? 'animate-spin text-[#D4AF37]' : ''}`} />
            </button>
          </div>

          {sosAlerts.length === 0 ? (
            <div className="p-8 text-center bg-white dark:bg-[#0A0D14] rounded-3xl border border-[#E5E0D5] dark:border-gray-800 text-[#6B6661] dark:text-gray-400 space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto opacity-70" />
              <p className="text-xs font-bold text-[#171513] dark:text-white">Aucune alerte SOS d'urgence active.</p>
              <p className="text-[11px] text-[#8C867E] dark:text-gray-500">Tous les signaux d'urgence sont actuellement normaux ou résolus.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {sosAlerts.map((sos) => (
                <div
                  key={sos.id}
                  onClick={() => setSelectedSOS(sos)}
                  className="p-4 rounded-2xl bg-gradient-to-b from-rose-50/70 via-white to-[#FAF7F0] dark:from-rose-950/30 dark:via-[#121215] dark:to-[#0D0E12] border border-rose-300 dark:border-rose-500/50 hover:border-rose-400 transition-all cursor-pointer space-y-3 shadow-md"
                >
                  <div className="flex items-center justify-between border-b border-[#E5E0D5] dark:border-gray-800/80 pb-2">
                    <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[9px] font-mono font-black uppercase tracking-wider">
                      🚨 SOS {sos.emergencyType}
                    </span>
                    <span className="text-[10px] font-mono text-[#6B6661] dark:text-gray-400 bg-[#FAF7F0] dark:bg-black/60 px-2 py-0.5 rounded-lg border border-[#E5E0D5] dark:border-gray-800">
                      📍 {sos.city}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <h4 className="text-sm font-extrabold text-[#171513] dark:text-white flex items-center justify-between">
                      <span>{sos.userName}</span>
                      <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-mono font-bold">
                        {sos.status === 'RECEIVED' ? '🟢 Serveur Sync' : '📴 File Locale'}
                      </span>
                    </h4>
                    <p className="text-xs text-[#57524D] dark:text-gray-300 font-mono flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                      <span className="truncate">{sos.location?.addressName || 'Coordonnées GPS disponibles'}</span>
                    </p>
                  </div>

                  {/* Telemetry metadata */}
                  <div className="grid grid-cols-3 gap-1 pt-2 border-t border-[#E5E0D5] dark:border-gray-800/80 text-[10px] font-mono text-[#6B6661] dark:text-gray-400">
                    <div>Précision: <strong className="text-[#171513] dark:text-white">±{sos.location?.accuracy || 15}m</strong></div>
                    <div>Batterie: <strong className="text-[#171513] dark:text-white">{sos.batteryAvailable && sos.batteryLevel !== null ? `${sos.batteryLevel}%` : 'N/A'}</strong></div>
                    <div>Réseau: <strong className={sos.networkStatus === 'online' ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>{sos.networkStatus}</strong></div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* INCIDENTS MODERATION PANEL */
        <div className="space-y-3">
          <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 space-y-3 shadow-xs">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-[#8C867E] dark:text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Filtrer les incidents d'urgence..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#FAF7F0] dark:bg-gray-900 border border-[#E5E0D5] dark:border-gray-700 text-xs text-[#171513] dark:text-white placeholder-[#8C867E] dark:placeholder-gray-500 focus:border-[#D4AF37] focus:outline-none min-h-[44px]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
                {[
                  { id: 'all', label: 'Tous' },
                  { id: 'critique', label: '🚨 Critique' },
                  { id: 'eleve', label: '⚠️ Élevé' },
                  { id: 'moyen', label: '⚡ Moyen' }
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setSeverityFilter(f.id as any)}
                    className={`px-3 py-2 rounded-xl text-xs font-mono font-bold whitespace-nowrap transition-all min-h-[44px] cursor-pointer ${
                      severityFilter === f.id
                        ? 'bg-[#D4AF37] text-black font-extrabold shadow'
                        : 'bg-[#FAF7F0] dark:bg-gray-900 text-[#6B6661] dark:text-gray-400 hover:text-[#171513] dark:hover:text-white border border-[#E5E0D5] dark:border-gray-800'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="p-8 text-center bg-white dark:bg-[#0A0D14] rounded-3xl border border-[#E5E0D5] dark:border-gray-800 text-[#6B6661] dark:text-gray-400 space-y-2">
              <AlertOctagon className="w-8 h-8 text-[#D4AF37] mx-auto opacity-50" />
              <p className="text-xs font-bold text-[#171513] dark:text-white">Aucun incident d'urgence actif dans ce filtre.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filtered.map((inc) => (
                <div 
                  key={inc.id}
                  onClick={() => setSelectedIncident(inc)}
                  className="p-4 rounded-2xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37]/50 transition-all cursor-pointer space-y-3 flex flex-col justify-between shadow-xs"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-mono font-black uppercase ${
                        inc.severity === 'critique' ? 'bg-red-500/15 text-rose-700 dark:text-red-400 border border-red-500/30' :
                        inc.severity === 'eleve' ? 'bg-amber-500/15 text-amber-800 dark:text-amber-400 border border-amber-500/30' :
                        'bg-emerald-500/15 text-emerald-800 dark:text-emerald-400 border border-emerald-500/30'
                      }`}>
                        {inc.severity}
                      </span>
                      <span className="text-[10px] font-mono text-[#6B6661] dark:text-gray-400 bg-[#FAF7F0] dark:bg-gray-900 px-2 py-0.5 rounded-lg border border-[#E5E0D5] dark:border-gray-800">
                        📍 {inc.location.city} • {(inc as any).timeAgo || 'Récent'}
                      </span>
                    </div>

                    <h4 className="text-sm font-extrabold text-[#171513] dark:text-white">{inc.title}</h4>
                    <p className="text-xs text-[#57524D] dark:text-gray-300 leading-relaxed line-clamp-2">{inc.description}</p>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[#E5E0D5] dark:border-gray-800/80 text-[10px] text-[#6B6661] dark:text-gray-400 font-mono">
                    <span>Signalé par : {inc.authorName}</span>
                    <span className="text-emerald-700 dark:text-emerald-400 font-bold">✓ {inc.confirmationsCount} confirmations</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SOS Detail Modal for Admin */}
      {selectedSOS && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0C0F17] border border-rose-300 dark:border-rose-500/60 rounded-3xl p-6 w-full max-w-md space-y-4 shadow-2xl relative text-[#171513] dark:text-white">
            <button
              onClick={() => setSelectedSOS(null)}
              className="absolute top-4 right-4 text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white p-2 rounded-xl bg-[#FAF7F0] dark:bg-gray-900 border border-[#E5E0D5] dark:border-gray-800 min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-1">
              <span className="px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-mono font-black uppercase">
                🚨 SOS ALERTE #{selectedSOS.id.slice(-6)}
              </span>
              <h3 className="text-lg font-black text-[#171513] dark:text-white font-serif">{selectedSOS.userName}</h3>
              <p className="text-xs text-[#6B6661] dark:text-gray-400">{selectedSOS.userPhone || 'Membre AfriSOS'}</p>
            </div>

            <div className="space-y-1.5 text-xs font-mono bg-[#FAF7F0] dark:bg-black/70 p-3 rounded-2xl border border-[#E5E0D5] dark:border-gray-800 text-[#57524D] dark:text-gray-300">
              <p>📍 Ville : <strong className="text-[#171513] dark:text-white">{selectedSOS.city}</strong></p>
              <p>📍 Position : <strong className="text-[#171513] dark:text-white">{selectedSOS.location?.addressName}</strong></p>
              <p>🎯 GPS Accuracy : <strong className="text-[#D4AF37]">±{selectedSOS.location?.accuracy || 15}m</strong></p>
              <p>🔋 Batterie : <strong className="text-[#171513] dark:text-white">{selectedSOS.batteryAvailable && selectedSOS.batteryLevel !== null ? `${selectedSOS.batteryLevel}%` : 'Indisponible'}</strong></p>
              <p>📡 Réseau : <strong className="text-emerald-700 dark:text-emerald-400">{selectedSOS.networkStatus}</strong></p>
              <p>🕒 Heure : <strong className="text-[#171513] dark:text-gray-200">{new Date(selectedSOS.timestamp).toLocaleString()}</strong></p>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => handleResolveSOSAdmin(selectedSOS.id)}
                className="flex-1 py-3 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shadow min-h-[44px] cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Clôturer le SOS</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Incident Detail Modal */}
      {selectedIncident && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0C0F17] border border-[#D4AF37]/50 rounded-3xl p-6 w-full max-w-md space-y-5 shadow-2xl relative text-[#171513] dark:text-white">
            <button
              onClick={() => setSelectedIncident(null)}
              className="absolute top-4 right-4 text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white p-2 rounded-xl bg-[#FAF7F0] dark:bg-gray-900 border border-[#E5E0D5] dark:border-gray-800 min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-2">
              <span className="px-2.5 py-0.5 rounded-full bg-red-500/15 text-rose-700 dark:text-red-400 text-[10px] font-mono font-bold uppercase">
                {selectedIncident.severity}
              </span>
              <h3 className="text-base font-black text-[#171513] dark:text-white font-serif">{selectedIncident.title}</h3>
              <p className="text-xs text-[#57524D] dark:text-gray-300 leading-relaxed">{selectedIncident.description}</p>
            </div>

            <div className="space-y-1.5 text-xs font-mono bg-[#FAF7F0] dark:bg-black/50 p-3 rounded-2xl border border-[#E5E0D5] dark:border-gray-800 text-[#57524D] dark:text-gray-300">
              <p>• Ville : <strong className="text-[#171513] dark:text-white">{selectedIncident.location.city}</strong></p>
              <p>• Auteur : <strong className="text-[#171513] dark:text-white">{selectedIncident.authorName}</strong></p>
              <p>• Confirmations : <strong className="text-emerald-700 dark:text-emerald-400">{selectedIncident.confirmationsCount}</strong></p>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => {
                  handleCertify(selectedIncident.id);
                  setSelectedIncident(null);
                }}
                className="flex-1 py-3 px-3 rounded-xl bg-[#D4AF37] hover:bg-[#F5D061] text-black font-extrabold text-xs flex items-center justify-center gap-1.5 shadow min-h-[44px] cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Certifier Souverain</span>
              </button>

              <button
                onClick={() => {
                  handleDelete(selectedIncident.id);
                  setSelectedIncident(null);
                }}
                className="py-3 px-3 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-700 dark:text-red-300 border border-red-500/30 text-xs font-bold min-h-[44px] cursor-pointer"
              >
                Archiver
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};


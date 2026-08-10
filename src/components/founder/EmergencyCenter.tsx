import React, { useState } from 'react';
import { AlertOctagon, CheckCircle2, Trash2, Search, ShieldCheck, Flame, ChevronRight, X } from 'lucide-react';
import { Incident } from '../../types';
import { voteIncident, saveIncidents } from '../../utils/storage';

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
  const [severityFilter, setSeverityFilter] = useState<'all' | 'critique' | 'eleve' | 'moyen' | 'faible'>('all');
  const [search, setSearch] = useState('');
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);

  const handleCertify = (id: string) => {
    const res = voteIncident(id, 'confirm');
    setIncidents(res.incidents);
    addAuditLog(`Certification souveraine de l'incident #${id}`, 'moderation');
    triggerQuickAction(`Incident #${id} certifié par le Centre d'Urgence.`);
  };

  const handleDelete = (id: string) => {
    const updated = incidents.filter(i => i.id !== id);
    setIncidents(updated);
    saveIncidents(updated);
    addAuditLog(`Archivage d'urgence de l'incident #${id}`, 'moderation');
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
    <div className="space-y-4 animate-in fade-in duration-200">
      
      {/* Filters & Search */}
      <div className="p-4 rounded-2xl bg-[#121212] border border-gray-800 space-y-3">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Filtrer les incidents d'urgence..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-gray-900 border border-gray-700 text-xs text-white placeholder-gray-500 focus:border-[#D4AF37] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto no-scrollbar">
            {[
              { id: 'all', label: 'Tous' },
              { id: 'critique', label: '🚨 Critique' },
              { id: 'eleve', label: '⚠️ Élevé' },
              { id: 'moyen', label: '⚡ Moyen' }
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setSeverityFilter(f.id as any)}
                className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold whitespace-nowrap transition-all ${
                  severityFilter === f.id
                    ? 'bg-[#D4AF37] text-black font-extrabold'
                    : 'bg-gray-900 text-gray-400 hover:text-white border border-gray-800'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Incidents Queue */}
      {filtered.length === 0 ? (
        <div className="p-8 text-center bg-[#121212] rounded-3xl border border-gray-800 text-gray-400 space-y-2">
          <AlertOctagon className="w-8 h-8 text-[#D4AF37] mx-auto opacity-50" />
          <p className="text-xs font-bold">Aucun incident d'urgence actif dans ce filtre.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((inc) => (
            <div 
              key={inc.id}
              onClick={() => setSelectedIncident(inc)}
              className="p-4 rounded-2xl bg-[#121212] border border-gray-800 hover:border-[#D4AF37]/50 transition-all cursor-pointer space-y-3 flex flex-col justify-between"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-mono font-black uppercase ${
                    inc.severity === 'critique' ? 'bg-red-500/20 text-red-400 border border-red-500/40' :
                    inc.severity === 'eleve' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40' :
                    'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                  }`}>
                    {inc.severity}
                  </span>
                  <span className="text-[10px] font-mono text-gray-400 bg-gray-900 px-2 py-0.5 rounded-lg border border-gray-800">
                    📍 {inc.location.city} • {inc.timeAgo}
                  </span>
                </div>

                <h4 className="text-sm font-extrabold text-white">{inc.title}</h4>
                <p className="text-xs text-gray-300 leading-relaxed line-clamp-2">{inc.description}</p>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-gray-800/80 text-[10px] text-gray-400 font-mono">
                <span>Signalé par : {inc.authorName}</span>
                <span className="text-emerald-400 font-bold">✓ {inc.confirmationsCount} confirmations</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Incident Detail Modal */}
      {selectedIncident && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-[#0C0F17] border border-[#D4AF37]/50 rounded-3xl p-6 w-full max-w-md space-y-5 shadow-2xl relative">
            <button
              onClick={() => setSelectedIncident(null)}
              className="absolute top-4 right-4 text-gray-400 hover:text-white p-1 rounded-lg bg-gray-900 border border-gray-800"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-2">
              <span className="px-2.5 py-0.5 rounded-full bg-red-500/20 text-red-400 text-[10px] font-mono font-bold uppercase">
                {selectedIncident.severity}
              </span>
              <h3 className="text-base font-black text-white font-serif">{selectedIncident.title}</h3>
              <p className="text-xs text-gray-300 leading-relaxed">{selectedIncident.description}</p>
            </div>

            <div className="space-y-1.5 text-xs font-mono bg-black/50 p-3 rounded-2xl border border-gray-800 text-gray-300">
              <p>• Ville : <strong className="text-white">{selectedIncident.location.city}</strong></p>
              <p>• Auteur : <strong className="text-white">{selectedIncident.authorName}</strong></p>
              <p>• Confirmations : <strong className="text-emerald-400">{selectedIncident.confirmationsCount}</strong></p>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => {
                  handleCertify(selectedIncident.id);
                  setSelectedIncident(null);
                }}
                className="flex-1 py-2.5 px-3 rounded-xl bg-[#D4AF37] hover:bg-[#F5D061] text-black font-extrabold text-xs flex items-center justify-center gap-1.5 shadow"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Certifier Souverain</span>
              </button>

              <button
                onClick={() => {
                  handleDelete(selectedIncident.id);
                  setSelectedIncident(null);
                }}
                className="py-2.5 px-3 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/40 text-xs font-bold"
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

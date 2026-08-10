import React, { useState } from 'react';
import { Users, Crown, Search, CheckCircle2, ShieldAlert, Award, ChevronRight, X } from 'lucide-react';

interface Sentinel {
  id: string;
  name: string;
  city: string;
  points: number;
  rank: string;
  badgeGranted: boolean;
  status?: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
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
  const [search, setSearch] = useState('');
  const [selectedSentinel, setSelectedSentinel] = useState<Sentinel | null>(null);

  const filtered = sentinelsList.filter(s => 
    s.name.toLowerCase().includes(search.toLowerCase()) || 
    s.city.toLowerCase().includes(search.toLowerCase()) ||
    s.rank.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      
      {/* Header & Search */}
      <div className="p-4 rounded-2xl bg-[#0B0F18] border border-gray-800 space-y-3">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-xs font-black text-white font-serif uppercase tracking-wider flex items-center gap-2">
              <Users className="w-4 h-4 text-[#D4AF37]" />
              <span>Centre de Commandement des Sentinelles ({sentinelsList.length})</span>
            </h3>
            <p className="text-[11px] text-gray-400">
              Gérez les sentinelles d'élite, attribuez les distinctions impériales et contrôlez les zones.
            </p>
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
      </div>

      {/* Sentinels Roster List */}
      {filtered.length === 0 ? (
        <div className="p-8 text-center bg-[#0B0F18] rounded-3xl border border-gray-800 text-gray-400 space-y-2">
          <Users className="w-8 h-8 text-[#D4AF37] mx-auto opacity-50" />
          <p className="text-xs font-bold">Aucune sentinelle trouvée.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((sentinel) => (
            <div 
              key={sentinel.id}
              onClick={() => setSelectedSentinel(sentinel)}
              className="p-4 rounded-2xl bg-[#0B0F18] border border-gray-800 hover:border-[#D4AF37]/40 transition-all cursor-pointer flex items-center justify-between gap-3"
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

      {/* Sentinel Detail Modal */}
      {selectedSentinel && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-[#0C0F17] border border-[#D4AF37]/50 rounded-3xl p-6 w-full max-w-md space-y-5 shadow-2xl relative">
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
              <div className="flex justify-between py-1">
                <span className="text-gray-400">Médaille du Fondateur :</span>
                <span className={selectedSentinel.badgeGranted ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold'}>
                  {selectedSentinel.badgeGranted ? 'ATTRIBUÉE' : 'NON ATTRIBUÉE'}
                </span>
              </div>
            </div>

            <div className="flex gap-2">
              {!selectedSentinel.badgeGranted && (
                <button
                  onClick={() => {
                    grantFounderBadgeToSentinel(selectedSentinel.id, selectedSentinel.name);
                    setSelectedSentinel(null);
                  }}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-[#D4AF37] hover:bg-[#F5D061] text-black font-extrabold text-xs flex items-center justify-center gap-1.5 shadow"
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
                className="flex-1 py-2.5 px-3 rounded-xl bg-gray-800 hover:bg-gray-700 text-white font-bold text-xs"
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

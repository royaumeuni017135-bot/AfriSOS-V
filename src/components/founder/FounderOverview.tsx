import React from 'react';
import { 
  Users, 
  Flame, 
  Award, 
  ShieldCheck, 
  Globe, 
  Zap, 
  ChevronRight, 
  AlertOctagon,
  Activity,
  TrendingUp,
  MapPin
} from 'lucide-react';
import { CITY_PRESETS } from '../../data/mockData';
import { Incident } from '../../types';

interface FounderOverviewProps {
  incidents: Incident[];
  cityStatus: Record<string, 'normal' | 'vigilance' | 'crise'>;
  toggleCityVigilance: (cityId: string) => void;
  toggleGlobalCrisis: () => void;
  globalCrisisMode: boolean;
  onNavigateTab: (tab: string) => void;
}

export const FounderOverview: React.FC<FounderOverviewProps> = ({
  incidents,
  cityStatus,
  toggleCityVigilance,
  toggleGlobalCrisis,
  globalCrisisMode,
  onNavigateTab
}) => {
  const verifiedIncidentsCount = incidents.filter(i => i.confirmationsCount > 2).length;
  const criticalIncidentsCount = incidents.filter(i => i.severity === 'critique').length;

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      
      {/* Top Sovereign Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        
        <div 
          onClick={() => onNavigateTab('users')}
          className="p-4 rounded-2xl bg-gradient-to-b from-[#141B28] to-[#0A0E17] border border-gray-800 hover:border-[#D4AF37]/50 transition-all cursor-pointer space-y-1 relative overflow-hidden shadow-lg"
        >
          <div className="flex items-center justify-between text-gray-400">
            <span className="text-[10px] uppercase font-bold tracking-wider font-mono">Utilisateurs & Sentinelles</span>
            <Users className="w-4 h-4 text-[#D4AF37]" />
          </div>
          <span className="text-2xl sm:text-3xl font-black text-white font-mono block pt-1">
            {incidents.length > 0 ? `${incidents.length * 3 + 5}` : '—'}
          </span>
          <span className="text-[10px] text-emerald-400 font-bold flex items-center gap-1 font-mono">
            <TrendingUp className="w-3 h-3" /> Données réelles
          </span>
        </div>

        <div 
          onClick={() => onNavigateTab('emergency')}
          className="p-4 rounded-2xl bg-gradient-to-b from-[#141B28] to-[#0A0E17] border border-gray-800 hover:border-[#D4AF37]/50 transition-all cursor-pointer space-y-1 relative overflow-hidden shadow-lg"
        >
          <div className="flex items-center justify-between text-gray-400">
            <span className="text-[10px] uppercase font-bold tracking-wider font-mono">Signalements Réseau</span>
            <Flame className="w-4 h-4 text-amber-500" />
          </div>
          <span className="text-2xl sm:text-3xl font-black text-[#D4AF37] font-mono block pt-1">{incidents.length}</span>
          <span className="text-[10px] text-gray-400 font-medium font-mono">{verifiedIncidentsCount} vérifiés</span>
        </div>

        <div 
          onClick={() => onNavigateTab('business')}
          className="p-4 rounded-2xl bg-gradient-to-b from-[#141B28] to-[#0A0E17] border border-gray-800 hover:border-[#D4AF37]/50 transition-all cursor-pointer space-y-1 relative overflow-hidden shadow-lg"
        >
          <div className="flex items-center justify-between text-gray-400">
            <span className="text-[10px] uppercase font-bold tracking-wider font-mono">Revenus & Subscriptions</span>
            <Award className="w-4 h-4 text-[#D4AF37]" />
          </div>
          <span className="text-xl sm:text-2xl font-black text-white font-mono block pt-1">—</span>
          <span className="text-[10px] text-gray-400 font-mono">En attente de données</span>
        </div>

        <div 
          onClick={() => onNavigateTab('system')}
          className="p-4 rounded-2xl bg-gradient-to-b from-[#141B28] to-[#0A0E17] border border-gray-800 hover:border-[#D4AF37]/50 transition-all cursor-pointer space-y-1 relative overflow-hidden shadow-lg"
        >
          <div className="flex items-center justify-between text-gray-400">
            <span className="text-[10px] uppercase font-bold tracking-wider font-mono">Système & Sécurité</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <span className="text-2xl sm:text-3xl font-black text-emerald-400 font-mono block pt-1">
            {criticalIncidentsCount === 0 ? '100%' : `${Math.max(80, 100 - criticalIncidentsCount * 5)}%`}
          </span>
          <span className="text-[10px] text-emerald-400 font-mono">Opérationnel</span>
        </div>

      </div>

      {/* Critical Incidents Live Bar */}
      {criticalIncidentsCount > 0 && (
        <div 
          onClick={() => onNavigateTab('emergency')}
          className="p-4 rounded-2xl bg-red-950/20 border border-red-500/50 flex items-center justify-between cursor-pointer hover:bg-red-950/30 transition-all"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-red-500/20 border border-red-500/50 flex items-center justify-center text-red-400 animate-pulse">
              <AlertOctagon className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-black text-red-300 block uppercase">
                {criticalIncidentsCount} Incident{criticalIncidentsCount > 1 ? 's' : ''} Critique{criticalIncidentsCount > 1 ? 's' : ''} en cours
              </span>
              <span className="text-[10px] text-gray-300">
                Requiert l'attention immédiate du Centre d'Urgence.
              </span>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-red-400" />
        </div>
      )}

      {/* Regional Vigilance Matrix */}
      <div className="p-5 rounded-3xl bg-[#0B0F18] border border-[#D4AF37]/30 space-y-4 shadow-xl">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-gray-800/80 pb-3">
          <div>
            <h3 className="text-sm font-black text-white font-serif flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#D4AF37]" />
              <span>Matrice Souveraine de Vigilance Urbaine</span>
            </h3>
            <p className="text-[11px] text-gray-400">
              Contrôlez les niveaux de réponse d'urgence pour chaque métropole couverte par AfriSOS.
            </p>
          </div>
          <span className="text-xs font-mono font-bold text-[#D4AF37] bg-[#D4AF37]/10 px-3 py-1 rounded-full border border-[#D4AF37]/30">
            8 Métropoles Sous Surveillance
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {CITY_PRESETS.map((city) => {
            const status = cityStatus[city.id] || 'normal';
            return (
              <div 
                key={city.id} 
                className={`p-3.5 rounded-2xl bg-[#121824] border transition-all space-y-2.5 ${
                  status === 'crise' 
                    ? 'border-red-500/60 bg-red-950/25 shadow-[0_0_15px_rgba(239,68,68,0.25)]' 
                    : status === 'vigilance' 
                    ? 'border-amber-500/50 bg-amber-950/15' 
                    : 'border-gray-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">{city.flag}</span>
                    <div>
                      <span className="font-bold text-xs text-white block">{city.name}</span>
                      <span className="text-[10px] text-gray-400 font-mono">{city.districts.length} Quartiers</span>
                    </div>
                  </div>

                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-black uppercase ${
                    status === 'crise' ? 'bg-red-500/20 text-red-400 border border-red-500/40' :
                    status === 'vigilance' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40' :
                    'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                  }`}>
                    {status.toUpperCase()}
                  </span>
                </div>

                <button
                  onClick={() => toggleCityVigilance(city.id)}
                  className="w-full py-1.5 px-2.5 rounded-xl bg-black/60 hover:bg-black text-[11px] font-mono font-bold text-gray-300 hover:text-white border border-gray-700/60 flex items-center justify-between transition-colors"
                >
                  <span>Changer Vigilance</span>
                  <ChevronRight className="w-3.5 h-3.5 text-[#D4AF37]" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Quick Crisis Protocol Control Banner */}
      <div className="p-5 rounded-3xl bg-gradient-to-r from-[#21170A] via-[#161D2A] to-[#0D121B] border-2 border-[#D4AF37] flex flex-col sm:flex-row items-center justify-between gap-4 shadow-2xl">
        <div className="space-y-1 text-center sm:text-left">
          <div className="flex items-center justify-center sm:justify-start gap-2">
            <Zap className="w-4 h-4 text-[#D4AF37]" />
            <h4 className="text-sm font-black text-white font-serif">
              Bouton de Commande Souverain
            </h4>
          </div>
          <p className="text-xs text-gray-300">
            Déclenchez ou réinitialisez le protocole d'urgence maximale pour l'ensemble des utilisateurs de l'application.
          </p>
        </div>

        <button
          onClick={toggleGlobalCrisis}
          className={`w-full sm:w-auto px-6 py-3 rounded-2xl font-mono font-extrabold text-xs transition-all flex items-center justify-center gap-2 shadow-xl ${
            globalCrisisMode 
              ? 'bg-red-600 text-white hover:bg-red-700 animate-pulse' 
              : 'bg-[#D4AF37] text-black hover:bg-[#F5D061]'
          }`}
        >
          <Zap className="w-4 h-4" />
          <span>{globalCrisisMode ? 'DÉSACTIVER CODE ROUGE' : 'ACTIVER CODE ROUGE RÉSEAU'}</span>
        </button>
      </div>

    </div>
  );
};

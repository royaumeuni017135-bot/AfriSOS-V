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
  MapPin,
  MessageSquare,
  Wallet,
  Radio,
  Clock,
  ShieldAlert,
  Server
} from 'lucide-react';
import { CITY_PRESETS } from '../../data/mockData';
import { Incident } from '../../types';
import { getDepositRequests, getWithdrawalRequests } from '../../services/walletService';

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
  const pendingModerationCount = incidents.filter(i => i.confirmationsCount < 3).length;

  const pendingDeposits = getDepositRequests().filter(d => d.status === 'PENDING').length;
  const pendingWithdrawals = getWithdrawalRequests().filter(w => w.status === 'PENDING').length;
  const pendingFinanceTotal = pendingDeposits + pendingWithdrawals;

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      
      {/* LEVEL 1: SOVEREIGN SYSTEM STATUS & ACTION CENTER HEADER */}
      <div className="p-5 rounded-3xl bg-gradient-to-br from-[#121212] via-[#0C0F17] to-[#121212] light:bg-[#FFFFFF] border-2 border-[#D4AF37]/40 light:border-[#D4AF37]/30 shadow-2xl space-y-4">
        
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-gray-800 light:border-gray-200 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
              <span className="text-[10px] font-mono font-extrabold text-[#D4AF37] uppercase tracking-widest bg-[#D4AF37]/10 px-2.5 py-0.5 rounded-full border border-[#D4AF37]/30">
                CENTRE DE COMMANDEMENT ACTIF
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-black font-serif text-white light:text-[#171513] tracking-wide flex items-center gap-2">
              <span>AFRISOS FOUNDER CENTER</span>
              <span className="text-xs text-[#D4AF37] font-mono">● THE THRONE</span>
            </h2>
            <p className="text-xs text-gray-400 light:text-[#6B6661]">
              Surveillance stratégique multi-noeuds en temps réel — 8 Métropoles Régionales
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right font-mono text-xs hidden sm:block">
              <span className="text-gray-400 light:text-[#6B6661] block text-[10px]">PULSATION RÉSEAU</span>
              <span className="text-emerald-400 font-bold">100% OPÉRATIONNEL</span>
            </div>
            <div className="p-3 rounded-2xl bg-[#D4AF37]/10 border border-[#D4AF37]/40 text-[#D4AF37] text-center font-mono">
              <span className="text-[10px] block font-bold text-gray-400 light:text-[#6B6661]">NŒUDS</span>
              <span className="text-base font-black">8/8</span>
            </div>
          </div>
        </div>

        {/* ACTION CENTER: INTERVENTIONS PRIORITAIRES */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between text-xs font-mono font-bold text-[#D4AF37]">
            <span className="flex items-center gap-1.5 uppercase text-[11px] tracking-wider">
              <Zap className="w-3.5 h-3.5 text-[#D4AF37] animate-bounce" />
              <span>ACTION CENTER — INTERVENTIONS PRIORITAIRES</span>
            </span>
            <span className="text-[10px] text-gray-400 light:text-[#6B6661]">Orientation Rapide 1-Click</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            
            <button
              onClick={() => onNavigateTab('emergency')}
              className="p-2.5 rounded-2xl bg-red-950/20 light:bg-red-50 border border-red-500/40 hover:border-red-500 text-left transition-all group flex items-center justify-between"
            >
              <div className="space-y-0.5">
                <span className="text-[10px] font-bold text-red-400 light:text-red-700 block uppercase font-mono">Urgences SOS</span>
                <span className="text-xs font-black text-white light:text-red-950 block">{criticalIncidentsCount} Critiques</span>
              </div>
              <AlertOctagon className="w-4 h-4 text-red-500 group-hover:scale-110 transition-transform" />
            </button>

            <button
              onClick={() => onNavigateTab('moderation')}
              className="p-2.5 rounded-2xl bg-amber-950/20 light:bg-amber-50 border border-amber-500/40 hover:border-amber-500 text-left transition-all group flex items-center justify-between"
            >
              <div className="space-y-0.5">
                <span className="text-[10px] font-bold text-amber-400 light:text-amber-800 block uppercase font-mono">Modération</span>
                <span className="text-xs font-black text-white light:text-amber-950 block">{pendingModerationCount} En attente</span>
              </div>
              <ShieldAlert className="w-4 h-4 text-amber-500 group-hover:scale-110 transition-transform" />
            </button>

            <button
              onClick={() => onNavigateTab('support')}
              className="p-2.5 rounded-2xl bg-blue-950/20 light:bg-blue-50 border border-blue-500/40 hover:border-blue-500 text-left transition-all group flex items-center justify-between"
            >
              <div className="space-y-0.5">
                <span className="text-[10px] font-bold text-blue-400 light:text-blue-700 block uppercase font-mono">Support 24/7</span>
                <span className="text-xs font-black text-white light:text-blue-950 block">Chat Assistance</span>
              </div>
              <MessageSquare className="w-4 h-4 text-blue-400 group-hover:scale-110 transition-transform" />
            </button>

            <button
              onClick={() => onNavigateTab('finance')}
              className="p-2.5 rounded-2xl bg-emerald-950/20 light:bg-emerald-50 border border-emerald-500/40 hover:border-emerald-500 text-left transition-all group flex items-center justify-between"
            >
              <div className="space-y-0.5">
                <span className="text-[10px] font-bold text-emerald-400 light:text-emerald-800 block uppercase font-mono">Finances</span>
                <span className="text-xs font-black text-white light:text-emerald-950 block">{pendingFinanceTotal} Transactions</span>
              </div>
              <Wallet className="w-4 h-4 text-emerald-400 group-hover:scale-110 transition-transform" />
            </button>

            <button
              onClick={() => onNavigateTab('broadcast')}
              className="p-2.5 rounded-2xl bg-purple-950/20 light:bg-purple-50 border border-purple-500/40 hover:border-purple-500 text-left transition-all group flex items-center justify-between"
            >
              <div className="space-y-0.5">
                <span className="text-[10px] font-bold text-purple-400 light:text-purple-700 block uppercase font-mono">Décret Souverain</span>
                <span className="text-xs font-black text-white light:text-purple-950 block">Promulguer</span>
              </div>
              <Radio className="w-4 h-4 text-purple-400 group-hover:scale-110 transition-transform" />
            </button>

          </div>
        </div>

      </div>

      {/* LEVEL 2: CRITICAL ALERTS BANNER */}
      {criticalIncidentsCount > 0 && (
        <div 
          onClick={() => onNavigateTab('emergency')}
          className="p-4 rounded-2xl bg-red-950/30 light:bg-red-50 border-2 border-red-500/70 flex items-center justify-between cursor-pointer hover:bg-red-950/40 transition-all shadow-xl"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-500/20 border border-red-500/50 flex items-center justify-center text-red-500 animate-pulse">
              <AlertOctagon className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs font-black text-red-400 light:text-red-700 block uppercase font-mono">
                🚨 {criticalIncidentsCount} INCIDENT{criticalIncidentsCount > 1 ? 'S' : ''} CRITIQUE{criticalIncidentsCount > 1 ? 'S' : ''} EN COURS
              </span>
              <span className="text-[11px] text-gray-300 light:text-[#171513] font-medium">
                Action immédiate recommandée au Centre d'Urgence.
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1 text-red-400 font-extrabold text-xs">
            <span>Intervenir</span>
            <ChevronRight className="w-4 h-4" />
          </div>
        </div>
      )}

      {/* LEVEL 3: CORE OPERATIONAL METRICS GRID */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        
        <div 
          onClick={() => onNavigateTab('users')}
          className="p-4 rounded-2xl bg-[#121212] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all cursor-pointer space-y-1 relative overflow-hidden shadow-lg"
        >
          <div className="flex items-center justify-between text-gray-400 light:text-[#6B6661]">
            <span className="text-[10px] uppercase font-bold tracking-wider font-mono">Utilisateurs & Sentinelles</span>
            <Users className="w-4 h-4 text-[#D4AF37]" />
          </div>
          <span className="text-2xl sm:text-3xl font-black text-white light:text-[#171513] font-mono block pt-1">
            {incidents.length > 0 ? `${incidents.length * 3 + 12}` : '12'}
          </span>
          <span className="text-[10px] text-emerald-400 font-bold flex items-center gap-1 font-mono">
            <TrendingUp className="w-3 h-3" /> Données Synchronisées
          </span>
        </div>

        <div 
          onClick={() => onNavigateTab('emergency')}
          className="p-4 rounded-2xl bg-[#121212] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all cursor-pointer space-y-1 relative overflow-hidden shadow-lg"
        >
          <div className="flex items-center justify-between text-gray-400 light:text-[#6B6661]">
            <span className="text-[10px] uppercase font-bold tracking-wider font-mono">Signalements Réseau</span>
            <Flame className="w-4 h-4 text-amber-500" />
          </div>
          <span className="text-2xl sm:text-3xl font-black text-[#D4AF37] font-mono block pt-1">{incidents.length}</span>
          <span className="text-[10px] text-gray-400 light:text-[#6B6661] font-medium font-mono">{verifiedIncidentsCount} certifiés</span>
        </div>

        <div 
          onClick={() => onNavigateTab('finance')}
          className="p-4 rounded-2xl bg-[#121212] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all cursor-pointer space-y-1 relative overflow-hidden shadow-lg"
        >
          <div className="flex items-center justify-between text-gray-400 light:text-[#6B6661]">
            <span className="text-[10px] uppercase font-bold tracking-wider font-mono">Finances & Wallet</span>
            <Wallet className="w-4 h-4 text-[#D4AF37]" />
          </div>
          <span className="text-2xl sm:text-3xl font-black text-white light:text-[#171513] font-mono block pt-1">
            {pendingFinanceTotal > 0 ? `${pendingFinanceTotal}` : '0'}
          </span>
          <span className="text-[10px] text-amber-400 font-mono font-bold">
            {pendingFinanceTotal} demande{pendingFinanceTotal > 1 ? 's' : ''} en attente
          </span>
        </div>

        <div 
          onClick={() => onNavigateTab('system')}
          className="p-4 rounded-2xl bg-[#121212] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all cursor-pointer space-y-1 relative overflow-hidden shadow-lg"
        >
          <div className="flex items-center justify-between text-gray-400 light:text-[#6B6661]">
            <span className="text-[10px] uppercase font-bold tracking-wider font-mono">Infrastructure & Santé</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <span className="text-2xl sm:text-3xl font-black text-emerald-400 font-mono block pt-1">
            {criticalIncidentsCount === 0 ? '100%' : `${Math.max(80, 100 - criticalIncidentsCount * 5)}%`}
          </span>
          <span className="text-[10px] text-emerald-400 font-mono font-bold">Système Opérationnel</span>
        </div>

      </div>

      {/* LEVEL 4: MATRICE SOUVERAINE DE VIGILANCE URBAINE */}
      <div className="p-5 rounded-3xl bg-[#121212] light:bg-[#FFFFFF] border border-[#D4AF37]/30 light:border-[#E5E0D5] space-y-4 shadow-xl">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-gray-800/80 light:border-gray-200 pb-3">
          <div>
            <h3 className="text-sm font-black text-white light:text-[#171513] font-serif flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#D4AF37]" />
              <span>Matrice Souveraine de Vigilance Urbaine</span>
            </h3>
            <p className="text-[11px] text-gray-400 light:text-[#6B6661]">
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
                className={`p-3.5 rounded-2xl bg-[#080B12] light:bg-[#FAF7F0] border transition-all space-y-2.5 ${
                  status === 'crise' 
                    ? 'border-red-500/60 bg-red-950/25 light:bg-red-50 shadow-[0_0_15px_rgba(239,68,68,0.25)]' 
                    : status === 'vigilance' 
                    ? 'border-amber-500/50 bg-amber-950/15 light:bg-amber-50' 
                    : 'border-gray-800 light:border-[#E5E0D5]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">{city.flag}</span>
                    <div>
                      <span className="font-bold text-xs text-white light:text-[#171513] block">{city.name}</span>
                      <span className="text-[10px] text-gray-400 light:text-[#6B6661] font-mono">{city.districts.length} Quartiers</span>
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
                  className="w-full py-1.5 px-2.5 rounded-xl bg-black/60 light:bg-white hover:bg-black light:hover:bg-[#E5E0D5] text-[11px] font-mono font-bold text-gray-300 light:text-[#171513] border border-gray-700/60 light:border-gray-300 flex items-center justify-between transition-colors"
                >
                  <span>Changer Vigilance</span>
                  <ChevronRight className="w-3.5 h-3.5 text-[#D4AF37]" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* QUICK CRISIS PROTOCOL CONTROL BANNER */}
      <div className="p-5 rounded-3xl bg-gradient-to-r from-[#21170A] via-[#161D2A] to-[#0D121B] light:bg-[#FAF7F0] border-2 border-[#D4AF37] flex flex-col sm:flex-row items-center justify-between gap-4 shadow-2xl">
        <div className="space-y-1 text-center sm:text-left">
          <div className="flex items-center justify-center sm:justify-start gap-2">
            <Zap className="w-4 h-4 text-[#D4AF37]" />
            <h4 className="text-sm font-black text-white light:text-[#171513] font-serif">
              Bouton de Commande Souverain (Code Rouge)
            </h4>
          </div>
          <p className="text-xs text-gray-300 light:text-[#6B6661]">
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


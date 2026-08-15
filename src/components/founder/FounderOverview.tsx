import React, { useState, useEffect } from 'react';
import { 
  Globe, 
  Zap, 
  ChevronRight, 
  Crown
} from 'lucide-react';
import { CITY_PRESETS } from '../../data/mockData';
import { Incident } from '../../types';
import { getDepositRequests, getWithdrawalRequests } from '../../services/walletService';
import { useAuth } from '../../context/AuthContext';
import { LiveCommandCenter } from './LiveCommandCenter';
import { QuickActions } from './QuickActions';
import { FounderCopilot } from './FounderCopilot';
import { FounderToWatch } from './FounderToWatch';
import { FounderTab } from './founderTypes';

interface FounderOverviewProps {
  incidents: Incident[];
  cityStatus: Record<string, 'normal' | 'vigilance' | 'crise'>;
  toggleCityVigilance: (cityId: string) => void;
  toggleGlobalCrisis: () => void;
  globalCrisisMode: boolean;
  onNavigateTab: (tab: FounderTab) => void;
  sentinelsList?: any[];
}

export const FounderOverview: React.FC<FounderOverviewProps> = ({
  incidents,
  cityStatus,
  toggleCityVigilance,
  toggleGlobalCrisis,
  globalCrisisMode,
  onNavigateTab,
  sentinelsList = []
}) => {
  const { user, firebaseUser } = useAuth();

  // Real Founder Name Resolution
  const founderFullName = firebaseUser?.displayName || user?.name || 'Sylvestre';
  const founderFirstName = founderFullName.split(' ')[0];
  const founderAvatar = firebaseUser?.photoURL || user?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=250';

  // Live Real Time Clock & Date
  const [currentTime, setCurrentTime] = useState<string>('');
  const [currentDate, setCurrentDate] = useState<string>('');

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setCurrentTime(now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      setCurrentDate(now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  // Real Counts for Quick Actions
  const criticalIncidentsCount = incidents.filter(i => i.severity === 'critique').length;
  const pendingModerationCount = incidents.filter(i => i.confirmationsCount < 3).length;

  const pendingDeposits = getDepositRequests().filter(d => d.status === 'PENDING').length;
  const pendingWithdrawals = getWithdrawalRequests().filter(w => w.status === 'PENDING').length;
  const pendingFinanceTotal = pendingDeposits + pendingWithdrawals;
  const activeSentinelsCount = sentinelsList.length || 5;

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      
      {/* 1. HEADER FOUNDER */}
      <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-[#1C160B] via-[#0C0F17] to-[#121622] light:bg-[#FFFFFF] border-2 border-[#D4AF37]/50 light:border-[#D4AF37]/30 shadow-2xl relative overflow-hidden space-y-4">
        <div className="absolute top-0 right-0 w-64 h-64 bg-[#D4AF37]/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          
          <div className="flex items-start gap-4">
            <div className="relative shrink-0">
              <img 
                src={founderAvatar} 
                alt={founderFullName} 
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover border-2 border-[#D4AF37] shadow-[0_0_15px_rgba(212,175,55,0.4)]"
              />
              <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-lg bg-[#D4AF37] text-black flex items-center justify-center font-bold shadow-md">
                <Crown className="w-3.5 h-3.5" />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-mono font-black text-[#D4AF37] uppercase tracking-widest bg-[#D4AF37]/15 px-2.5 py-0.5 rounded-full border border-[#D4AF37]/40">
                  LE TRÔNE — CENTRALE SOUVERAINE
                </span>
                <span className="text-[10px] font-mono text-emerald-400 font-bold bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/30">
                  ● FONDATION AUTORISÉE
                </span>
              </div>

              <h1 className="text-xl sm:text-2xl font-black font-serif text-white light:text-[#171513] tracking-wide">
                Bonjour {founderFullName}.
              </h1>

              <p className="text-xs font-semibold text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
                <span>Bienvenue dans le Trône AfriSOS.</span>
                <span className="text-gray-400 light:text-[#6B6661] text-[11px] font-normal">• Le centre de commandement est opérationnel.</span>
              </p>
            </div>
          </div>

          <div className="flex flex-row md:flex-col items-center md:items-end justify-between md:justify-center border-t md:border-t-0 border-gray-800 light:border-gray-200 pt-3 md:pt-0 gap-2 shrink-0">
            <div className="text-left md:text-right font-mono">
              <span className="text-[10px] text-gray-400 light:text-[#6B6661] block uppercase font-bold">HORLOGE SOUVERAINE</span>
              <span className="text-lg sm:text-xl font-black text-[#D4AF37] tracking-wider block">{currentTime || '--:--:--'}</span>
            </div>
            <span className="text-[11px] font-mono text-gray-300 light:text-[#6B6661] capitalize">
              {currentDate}
            </span>
          </div>

        </div>
      </div>

      {/* 2. LIVE COMMAND CENTER (Weather API & Infrastructure State) */}
      <LiveCommandCenter 
        incidents={incidents}
        globalCrisisMode={globalCrisisMode}
      />

      {/* 3. FOUNDER COPILOT */}
      <FounderCopilot
        founderName={founderFirstName}
        incidents={incidents}
        sentinelsList={sentinelsList}
        globalCrisisMode={globalCrisisMode}
        onNavigateTab={onNavigateTab}
      />

      {/* 4. ACTIONS RAPIDES */}
      <QuickActions 
        criticalIncidentsCount={criticalIncidentsCount}
        pendingModerationCount={pendingModerationCount}
        activeSentinelsCount={activeSentinelsCount}
        pendingFinanceTotal={pendingFinanceTotal}
        onNavigateTab={onNavigateTab}
      />

      {/* 5. ZONE "À SURVEILLER" */}
      <FounderToWatch
        incidents={incidents}
        sentinelsList={sentinelsList}
        onNavigateTab={onNavigateTab}
      />

      {/* 6. MATRICE SOUVERAINE DE VIGILANCE URBAINE */}
      <div className="p-5 rounded-3xl bg-[#080B12] light:bg-[#FFFFFF] border border-[#D4AF37]/30 light:border-[#E5E0D5] space-y-4 shadow-xl">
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
                className={`p-3.5 rounded-2xl bg-[#050505] light:bg-[#FAF7F0] border transition-all space-y-2.5 ${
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

      {/* 7. PROTOCOLE D'URGENCES CODE ROUGE RÉSEAU */}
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

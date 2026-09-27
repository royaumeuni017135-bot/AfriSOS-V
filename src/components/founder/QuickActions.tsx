import React from 'react';
import { 
  Zap, 
  AlertOctagon, 
  ShieldAlert, 
  ShieldCheck, 
  MessageSquare, 
  Rocket, 
  Radio 
} from 'lucide-react';
import { FounderTab } from './founderTypes';

interface QuickActionsProps {
  criticalIncidentsCount: number;
  pendingModerationCount: number;
  activeSentinelsCount: number;
  onNavigateTab: (tab: FounderTab) => void;
}

export const QuickActions: React.FC<QuickActionsProps> = ({
  criticalIncidentsCount,
  pendingModerationCount,
  activeSentinelsCount,
  onNavigateTab
}) => {
  return (
    <div className="p-5 rounded-3xl bg-[#0A0D14] light:bg-[#FFFFFF] border border-[#D4AF37]/30 light:border-[#E5E0D5] shadow-xl space-y-4">
      
      <div className="flex items-center justify-between border-b border-gray-800 light:border-gray-200 pb-3">
        <div className="flex items-center gap-2">
          <Zap className="w-4 h-4 text-[#D4AF37]" />
          <h3 className="text-xs sm:text-sm font-black font-serif text-[#171513] dark:text-white uppercase tracking-wider">
            ACTIONS RAPIDES DE COMMANDEMENT
          </h3>
        </div>
        <span className="text-[10px] font-mono text-gray-400 light:text-[#6B6661]">Accès Direct 1-Click</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        
        <button
          onClick={() => onNavigateTab('emergency')}
          className="p-3 rounded-2xl bg-red-950/20 light:bg-red-50 border border-red-500/40 hover:border-red-500 text-left transition-all group flex flex-col justify-between space-y-2 active:scale-95"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-red-400 light:text-red-700 uppercase font-mono">Urgences SOS</span>
            <AlertOctagon className="w-4 h-4 text-red-500 group-hover:scale-110 transition-transform" />
          </div>
          <div>
            <span className="text-sm font-black text-white light:text-red-950 block">{criticalIncidentsCount} Critiques</span>
            <span className="text-[9px] text-red-700/80 dark:text-red-300/80 block font-mono">Intervention directe</span>
          </div>
        </button>

        <button
          onClick={() => onNavigateTab('moderation')}
          className="p-3 rounded-2xl bg-amber-950/20 light:bg-amber-50 border border-amber-500/40 hover:border-amber-500 text-left transition-all group flex flex-col justify-between space-y-2 active:scale-95"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-amber-400 light:text-amber-800 uppercase font-mono">Modération</span>
            <ShieldAlert className="w-4 h-4 text-amber-500 group-hover:scale-110 transition-transform" />
          </div>
          <div>
            <span className="text-sm font-black text-white light:text-amber-950 block">{pendingModerationCount} En attente</span>
            <span className="text-[9px] text-amber-800/80 dark:text-amber-300/80 block font-mono">Validation signalements</span>
          </div>
        </button>

        <button
          onClick={() => onNavigateTab('sentinels')}
          className="p-3 rounded-2xl bg-emerald-950/20 light:bg-emerald-50 border border-emerald-500/40 hover:border-emerald-500 text-left transition-all group flex flex-col justify-between space-y-2 active:scale-95"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-emerald-400 light:text-emerald-800 uppercase font-mono">Sentinelles</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400 group-hover:scale-110 transition-transform" />
          </div>
          <div>
            <span className="text-sm font-black text-white light:text-emerald-950 block">{activeSentinelsCount} Actives</span>
            <span className="text-[9px] text-emerald-800/80 dark:text-emerald-300/80 block font-mono">Grades & Distinctions</span>
          </div>
        </button>

        <button
          onClick={() => onNavigateTab('support')}
          className="p-3 rounded-2xl bg-blue-950/20 light:bg-blue-50 border border-blue-500/40 hover:border-blue-500 text-left transition-all group flex flex-col justify-between space-y-2 active:scale-95"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-blue-400 light:text-blue-700 uppercase font-mono">Support 24/7</span>
            <MessageSquare className="w-4 h-4 text-blue-400 group-hover:scale-110 transition-transform" />
          </div>
          <div>
            <span className="text-sm font-black text-white light:text-blue-950 block">Chat Direct</span>
            <span className="text-[9px] text-blue-800/80 dark:text-blue-300/80 block font-mono">Assistance citoyens</span>
          </div>
        </button>

        <button
          onClick={() => onNavigateTab('deployment')}
          className="p-3 rounded-2xl bg-purple-950/20 light:bg-purple-50 border border-purple-500/40 hover:border-purple-500 text-left transition-all group flex flex-col justify-between space-y-2 active:scale-95"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-purple-400 light:text-purple-800 uppercase font-mono">Modules</span>
            <Rocket className="w-4 h-4 text-purple-400 group-hover:scale-110 transition-transform" />
          </div>
          <div>
            <span className="text-sm font-black text-white light:text-purple-950 block">Déploiement</span>
            <span className="text-[9px] text-purple-800/80 dark:text-purple-300/80 block font-mono">Contrôle réel</span>
          </div>
        </button>

        <button
          onClick={() => onNavigateTab('broadcast')}
          className="p-3 rounded-2xl bg-indigo-950/20 light:bg-indigo-50 border border-indigo-500/40 hover:border-indigo-500 text-left transition-all group flex flex-col justify-between space-y-2 active:scale-95"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-indigo-400 light:text-indigo-800 uppercase font-mono">Décrets</span>
            <Radio className="w-4 h-4 text-indigo-400 group-hover:scale-110 transition-transform" />
          </div>
          <div>
            <span className="text-sm font-black text-white light:text-indigo-950 block">Broadcast</span>
            <span className="text-[9px] text-indigo-800/80 dark:text-indigo-300/80 block font-mono">Annonce réseau</span>
          </div>
        </button>

      </div>
    </div>
  );
};

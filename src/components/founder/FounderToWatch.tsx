import React from 'react';
import { 
  Eye, 
  ShieldAlert, 
  AlertOctagon, 
  Wallet, 
  ShieldCheck, 
  ChevronRight, 
  CheckCircle2 
} from 'lucide-react';
import { Incident } from '../../types';
import { getDepositRequests, getWithdrawalRequests } from '../../services/walletService';
import { FounderTab } from './founderTypes';

interface FounderToWatchProps {
  incidents: Incident[];
  sentinelsList?: any[];
  onNavigateTab: (tab: FounderTab) => void;
}

export const FounderToWatch: React.FC<FounderToWatchProps> = ({
  incidents,
  sentinelsList = [],
  onNavigateTab
}) => {
  // Real attention items
  const criticalIncidents = incidents.filter(i => i.severity === 'critique');
  const pendingModerationIncidents = incidents.filter(i => i.confirmationsCount < 3);

  const pendingDeposits = getDepositRequests().filter(d => d.status === 'PENDING');
  const pendingWithdrawals = getWithdrawalRequests().filter(w => w.status === 'PENDING');
  const totalPendingFinance = pendingDeposits.length + pendingWithdrawals.length;

  const pendingSentinels = sentinelsList.filter(s => !s.badgeGranted);

  const hasItemsToWatch = 
    criticalIncidents.length > 0 || 
    pendingModerationIncidents.length > 0 || 
    totalPendingFinance > 0 || 
    pendingSentinels.length > 0;

  return (
    <div className="p-5 sm:p-6 rounded-3xl bg-[#090C14] light:bg-[#FFFFFF] border-2 border-[#D4AF37]/35 light:border-[#E5E0D5] shadow-xl space-y-4">
      
      {/* Section Header */}
      <div className="flex items-center justify-between border-b border-gray-800/80 light:border-gray-200 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/25">
            <Eye className="w-4 h-4 text-[#D4AF37]" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-black font-serif text-white light:text-[#171513] uppercase tracking-wider">
              À SURVEILLER
            </h3>
            <p className="text-[11px] text-gray-400 light:text-[#6B6661]">
              Synthèse en direct des éléments nécessitant votre attention
            </p>
          </div>
        </div>
        <span className="text-[10px] font-mono font-bold text-[#D4AF37] bg-[#D4AF37]/10 px-2.5 py-1 rounded-full border border-[#D4AF37]/30">
          Suivi Temps Réel
        </span>
      </div>

      {/* Real Items Grid / List */}
      {!hasItemsToWatch ? (
        <div className="p-6 text-center rounded-2xl bg-[#050505] light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-2">
          <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
          <h4 className="text-xs font-bold text-white light:text-[#171513]">
            Aucun élément nécessitant votre attention.
          </h4>
          <p className="text-[11px] text-gray-400 max-w-sm mx-auto">
            L'ensemble des signalements est certifié, les finances sont validées et les Sentinelles sont en ordre de marche.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          
          {/* Critical Incidents Card */}
          {criticalIncidents.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-red-950/25 light:bg-red-50 border border-red-500/50 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-xl bg-red-500/20 text-red-400 shrink-0">
                  <AlertOctagon className="w-4 h-4 animate-bounce" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-black text-white light:text-red-950 truncate">
                    🔴 {criticalIncidents.length} Alerte(s) Critique(s) en cours
                  </h4>
                  <p className="text-[10px] text-red-300/80 light:text-red-700 truncate font-mono mt-0.5">
                    Urgence SOS nécessitant votre arbitrage ou levée de levée de doute
                  </p>
                </div>
              </div>

              <button
                onClick={() => onNavigateTab('emergency')}
                className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-mono font-bold text-xs shrink-0 flex items-center gap-1 transition-all min-h-[36px]"
              >
                <span>Traiter</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Pending Moderation Card */}
          {pendingModerationIncidents.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-amber-950/20 light:bg-amber-50 border border-amber-500/40 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 shrink-0">
                  <ShieldAlert className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-black text-white light:text-amber-950 truncate">
                    🟡 {pendingModerationIncidents.length} Signalement(s) à modérer
                  </h4>
                  <p className="text-[10px] text-amber-300/80 light:text-amber-800 truncate font-mono mt-0.5">
                    Moins de 3 confirmations communautaires enregistrées
                  </p>
                </div>
              </div>

              <button
                onClick={() => onNavigateTab('moderation')}
                className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-black font-mono font-bold text-xs shrink-0 flex items-center gap-1 transition-all min-h-[36px]"
              >
                <span>Modérer</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Pending Finance Card */}
          {totalPendingFinance > 0 && (
            <div className="p-3.5 rounded-2xl bg-purple-950/20 light:bg-purple-50 border border-purple-500/40 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-xl bg-purple-500/20 text-purple-400 shrink-0">
                  <Wallet className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-black text-white light:text-purple-950 truncate">
                    🟡 {totalPendingFinance} Operation(s) financière(s) en attente
                  </h4>
                  <p className="text-[10px] text-purple-300/80 light:text-purple-800 truncate font-mono mt-0.5">
                    {pendingDeposits.length} Recharges Mobile Money / {pendingWithdrawals.length} Retraits
                  </p>
                </div>
              </div>

              <button
                onClick={() => onNavigateTab('finance')}
                className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-mono font-bold text-xs shrink-0 flex items-center gap-1 transition-all min-h-[36px]"
              >
                <span>Vérifier</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Pending Sentinels Card */}
          {pendingSentinels.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-emerald-950/20 light:bg-emerald-50 border border-emerald-500/40 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400 shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-black text-white light:text-emerald-950 truncate">
                    🟡 {pendingSentinels.length} Candidature(s) Sentinelle à examiner
                  </h4>
                  <p className="text-[10px] text-emerald-300/80 light:text-emerald-800 truncate font-mono mt-0.5">
                    Vérification des faits de terrain et attribution du badge
                  </p>
                </div>
              </div>

              <button
                onClick={() => onNavigateTab('sentinels')}
                className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-black font-mono font-bold text-xs shrink-0 flex items-center gap-1 transition-all min-h-[36px]"
              >
                <span>Examiner</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

        </div>
      )}

    </div>
  );
};

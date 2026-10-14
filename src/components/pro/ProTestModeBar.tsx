import React from 'react';
import { Crown, RefreshCw, X, Play, ArrowRight } from 'lucide-react';
import { ProSimulationService, ProSimulationState } from '../../utils/proSimulation';

interface ProTestModeBarProps {
  state: ProSimulationState | null;
  onSetState: (state: ProSimulationState | null) => void;
}

export const ProTestModeBar: React.FC<ProTestModeBarProps> = ({
  state,
  onSetState
}) => {
  if (state === null) {
    return (
      <div className="p-3 rounded-2xl bg-black/60 dark:bg-white/5 border border-[#D4AF37]/40 text-xs flex items-center justify-between gap-3 my-2 animate-in fade-in duration-300">
        <span className="text-gray-300 dark:text-gray-400 font-medium text-[11px] flex items-center gap-1.5">
          👑 <strong className="text-[#D4AF37]">Espace Fondateur</strong> — Mode Test inactif
        </span>
        <button
          type="button"
          onClick={() => onSetState(1)}
          className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-black font-extrabold text-[11px] shadow transition-all shrink-0 cursor-pointer flex items-center gap-1"
        >
          <Play className="w-3 h-3 fill-current" />
          <span>Lancer le parcours Espace Pro (État 1)</span>
        </button>
      </div>
    );
  }

  const isFinal = state === 7;

  return (
    <div className={`p-3.5 rounded-2xl ${isFinal ? 'bg-emerald-500' : 'bg-amber-500'} text-black font-extrabold text-xs flex flex-col gap-3 shadow-lg my-2 animate-in slide-in-from-top-2 duration-300`}>
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-1.5 min-w-0 truncate">
          <span className={`w-2.5 h-2.5 rounded-full ${isFinal ? 'bg-white' : 'bg-red-600'} block shrink-0 animate-ping`} />
          🧪 ÉTAT {state}/7 (MODE TEST) : {getStateDescription(state)}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onSetState(1)}
            className="px-2.5 py-1.5 rounded-xl bg-black/20 hover:bg-black/30 text-black text-[10px] font-black transition-all flex items-center gap-1 cursor-pointer"
            title="Revenir à l'État 1"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Resimuler</span>
          </button>
          <button
            type="button"
            onClick={() => onSetState(null)}
            className="px-2.5 py-1.5 rounded-xl bg-black text-white hover:bg-neutral-800 text-[10px] font-black transition-all flex items-center gap-1 cursor-pointer"
          >
            <X className="w-3 h-3" />
            <span>Quitter</span>
          </button>
        </div>
      </div>

      {state < 7 && (
        <button
          onClick={() => onSetState((state + 1) as ProSimulationState)}
          className="w-full min-h-[44px] bg-black text-white rounded-xl font-black text-xs flex items-center justify-center gap-2 hover:bg-neutral-900 transition-all active:scale-[0.98] cursor-pointer"
        >
          <span>{getNextStepAction(state)}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      )}

      {state === 7 && (
        <button
          onClick={() => onSetState(1)}
          className="w-full min-h-[44px] bg-black text-white rounded-xl font-black text-xs flex items-center justify-center gap-2 hover:bg-neutral-900 transition-all active:scale-[0.98] cursor-pointer"
        >
          <span>Simuler la suppression de l'équipe (Retour à l'État 1)</span>
          <RefreshCw className="w-4 h-4" />
        </button>
      )}
    </div>
  );
};

function getStateDescription(state: ProSimulationState): string {
  switch (state) {
    case 1: return "Aucune équipe - Découverte";
    case 2: return "Formulaire de création pré-rempli";
    case 3: return "Équipe créée - État initial";
    case 4: return "Limite atteinte (3/3 membres)";
    case 5: return "Paiement envoyé - En attente";
    case 6: return "Plan PRO activé";
    case 7: return "Plan ULTRA - Vue membre invité";
    default: return "";
  }
}

function getNextStepAction(state: ProSimulationState): string {
  switch (state) {
    case 1: return "Simuler le début de la création (Passer à l'État 2)";
    case 2: return "Simuler la création de l'équipe (Passer à l'État 3)";
    case 3: return "Simuler l'ajout de 3 membres (Passer à l'État 4)";
    case 4: return "Simuler le choix de l'offre Pro (Passer à l'État 5)";
    case 5: return "Simuler l'approbation du Fondateur (Passer à l'État 6)";
    case 6: return "Simuler le passage à Ultra (Passer à l'État 7)";
    default: return "Passer à l'étape suivante";
  }
}

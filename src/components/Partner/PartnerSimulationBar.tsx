import React from 'react';
import { ArrowRight, Play, RefreshCw, X, FlaskConical } from 'lucide-react';
import { PARTNER_SIM_DESCRIPTIONS, PARTNER_SIM_LAST, PARTNER_SIM_NEXT, type PartnerSimState } from '../../utils/partnerSimulation';

interface Props {
  state: PartnerSimState | null;
  onSetState: (s: PartnerSimState | null) => void;
}

/** Barre du mode test Fondateur : fait défiler l'espace prestataire page par page (aucune écriture). */
export const PartnerSimulationBar: React.FC<Props> = ({ state, onSetState }) => {
  if (state === null) {
    return (
      <div data-testid="partner-sim-bar" className="p-4 rounded-3xl bg-amber-50 dark:bg-[#121620] border-2 border-[#D4AF37] shadow-md space-y-3">
        <div className="flex items-center gap-2">
          <FlaskConical className="w-5 h-5 text-[#8A6A12] dark:text-[#D4AF37]" />
          <span className="text-xs font-black text-[#171513] dark:text-white uppercase tracking-wider">Espace Fondateur – Simulation prestataire inactive</span>
        </div>
        <button
          type="button"
          onClick={() => onSetState(1)}
          className="w-full min-h-[44px] px-4 rounded-2xl bg-[#D4AF37] hover:bg-[#E5C048] text-[#171513] font-black text-xs flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>Lancer le parcours prestataire (page par page)</span>
        </button>
      </div>
    );
  }

  const isFinal = state === PARTNER_SIM_LAST;
  return (
    <div data-testid="partner-sim-bar" className={`p-4 rounded-3xl ${isFinal ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-[#171513]'} font-extrabold text-xs flex flex-col gap-3 shadow-md`}>
      <div className="flex items-center gap-2">
        <div className={`w-3 h-3 rounded-full ${isFinal ? 'bg-white' : 'bg-red-700'} shrink-0 animate-pulse`} />
        <span className="text-xs font-black uppercase tracking-wide">
          ÉTAPE {state}/{PARTNER_SIM_LAST} (SIMULATION) : {PARTNER_SIM_DESCRIPTIONS[state]}
        </span>
      </div>
      <p className="text-[10px] font-bold opacity-80">Rien n'est enregistré : tout est simulé en mémoire. Vous pouvez aussi toucher les vrais boutons de la page.</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => onSetState(1)} className="min-h-[44px] px-3 rounded-xl bg-black/20 hover:bg-black/30 text-current text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer border border-black/20 active:scale-[0.98]">
          <RefreshCw className="w-4 h-4" />
          <span>Resimuler</span>
        </button>
        <button type="button" onClick={() => onSetState(null)} className="min-h-[44px] px-3 rounded-xl bg-black text-white hover:bg-neutral-900 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98]">
          <X className="w-4 h-4" />
          <span>Quitter le test</span>
        </button>
      </div>
      {state < PARTNER_SIM_LAST && (
        <button type="button" onClick={() => onSetState((state + 1) as PartnerSimState)} className="w-full min-h-[44px] px-4 bg-black text-white rounded-2xl font-black text-xs flex items-center justify-center gap-2 hover:bg-neutral-900 cursor-pointer active:scale-[0.98]">
          <span className="truncate">{PARTNER_SIM_NEXT[state]}</span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </button>
      )}
    </div>
  );
};

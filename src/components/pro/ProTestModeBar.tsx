import React from 'react';
import { Crown, RefreshCw, X, Play, ArrowRight } from 'lucide-react';
import { ProSimulationState } from '../../utils/proSimulation';
import { useProLanguage } from '../../context/ProLanguageContext';

interface ProTestModeBarProps {
  state: ProSimulationState | null;
  onSetState: (state: ProSimulationState | null) => void;
}

export const ProTestModeBar: React.FC<ProTestModeBarProps> = ({
  state,
  onSetState
}) => {
  const { t } = useProLanguage();
  // If state is null, we show the "Espace Fondateur – Mode Test inactif" banner
  if (state === null) {
    return (
      <div className="p-4 rounded-3xl bg-amber-50 dark:bg-[#121620] border-2 border-[#D4AF37] shadow-md space-y-3 animate-in fade-in slide-in-from-top-2 duration-300">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Crown className="w-5 h-5 text-[#8A6A12] dark:text-[#D4AF37]" />
            <span className="text-xs font-black text-[#171513] dark:text-white uppercase tracking-wider">
              {t('Espace Fondateur – Mode Test inactif', 'Founder Space – Test Mode inactive')}
            </span>
          </div>
          <span className="text-xs bg-[#D4AF37] text-[#171513] font-black px-2.5 py-0.5 rounded-full">
            {t('Fondateur', 'Founder')}
          </span>
        </div>

        <button
          onClick={() => onSetState(1)}
          className="w-full min-h-[44px] px-4 rounded-2xl bg-[#D4AF37] hover:bg-[#E5C048] text-[#171513] font-black text-xs flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer active:scale-[0.98]"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>{t('Lancer le parcours Espace Pro (État 1)', 'Start the Pro Space walkthrough (State 1)')}</span>
        </button>
      </div>
    );
  }

  const isFinal = state === 7;
  const barBg = isFinal ? 'bg-emerald-600' : 'bg-amber-500';
  const textColor = isFinal ? 'text-white' : 'text-[#171513]';

  return (
    <div className={`p-4 rounded-3xl ${barBg} ${textColor} font-extrabold text-xs flex flex-col gap-3 shadow-md animate-in slide-in-from-top-2 duration-300`}>
      {/* Title & Status */}
      <div className="flex items-center gap-2">
        <div className={`w-3 h-3 rounded-full ${isFinal ? 'bg-white' : 'bg-red-700'} shrink-0 animate-pulse`} />
        <span className="text-xs font-black uppercase tracking-wide">
          {t(`ÉTAT ${state}/7 (MODE TEST) : ${getStateDescription(state)}`, `STATE ${state}/7 (TEST MODE): ${getStateDescriptionEn(state)}`)}
        </span>
      </div>

      {/* Control Buttons (44px min touch target, high contrast) */}
      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() => onSetState(1)}
          className="min-h-[44px] px-3 rounded-xl bg-white/90 hover:bg-white text-[#171513] dark:bg-[#121620] dark:hover:bg-[#1A2030] dark:text-white text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer border border-[#171513]/25 dark:border-white/25 active:scale-[0.98]"
          title={t('Resimuler', 'Re-simulate')}
          aria-label={t('Resimuler le parcours', 'Re-simulate the walkthrough')}
        >
          <RefreshCw className="w-4 h-4" />
          <span>{t('Resimuler', 'Re-simulate')}</span>
        </button>
        <button
          onClick={() => onSetState(null)}
          className="min-h-[44px] px-3 rounded-xl bg-white text-[#171513] border border-[#171513]/25 hover:bg-[#FAF7F0] dark:bg-[#121620] dark:text-white dark:border-white/25 dark:hover:bg-[#1A2030] text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-sm active:scale-[0.98]"
          title={t('Quitter le mode test', 'Exit test mode')}
          aria-label={t('Quitter le mode test', 'Exit test mode')}
        >
          <X className="w-4 h-4" />
          <span>{t('Quitter le test', 'Exit test')}</span>
        </button>
      </div>

      {/* Action to advance state */}
      {state < 7 && (
        <button
          onClick={() => onSetState((state + 1) as ProSimulationState)}
          className="w-full min-h-[44px] px-4 bg-white text-[#171513] border border-[#171513]/25 hover:bg-[#FAF7F0] dark:bg-[#121620] dark:text-white dark:border-white/25 dark:hover:bg-[#1A2030] rounded-2xl font-black text-xs flex items-center justify-center gap-2 hover:bg-neutral-900 transition-all cursor-pointer shadow-sm active:scale-[0.98]"
        >
          <span className="truncate">{t(getNextStepAction(state), getNextStepActionEn(state))}</span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </button>
      )}

      {state === 7 && (
        <button
          onClick={() => onSetState(1)}
          className="w-full min-h-[44px] px-4 bg-white text-[#171513] border border-[#171513]/25 hover:bg-[#FAF7F0] dark:bg-[#121620] dark:text-white dark:border-white/25 dark:hover:bg-[#1A2030] rounded-2xl font-black text-xs flex items-center justify-center gap-2 hover:bg-neutral-900 transition-all cursor-pointer shadow-sm active:scale-[0.98]"
        >
          <span>{t("Simuler la suppression de l'équipe (Retour à l'État 1)", 'Simulate deleting the team (Back to State 1)')}</span>
          <RefreshCw className="w-4 h-4 shrink-0" />
        </button>
      )}
    </div>
  );
};

function getStateDescription(state: ProSimulationState): string {
  switch (state) {
    case 1: return "Aucune équipe (Découverte)";
    case 2: return "Création pré-remplie";
    case 3: return "Équipe créée (0/3)";
    case 4: return "Limite atteinte (3/3)";
    case 5: return "Demande Pro en attente";
    case 6: return "Plan Pro actif (3/10)";
    case 7: return "Plan Ultra (Vue invité)";
    default: return "";
  }
}

function getStateDescriptionEn(state: ProSimulationState): string {
  switch (state) {
    case 1: return "No team (Discovery)";
    case 2: return "Pre-filled creation";
    case 3: return "Team created (0/3)";
    case 4: return "Limit reached (3/3)";
    case 5: return "Pro request pending";
    case 6: return "Pro plan active (3/10)";
    case 7: return "Ultra plan (Guest view)";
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

function getNextStepActionEn(state: ProSimulationState): string {
  switch (state) {
    case 1: return "Simulate starting the creation (Go to State 2)";
    case 2: return "Simulate creating the team (Go to State 3)";
    case 3: return "Simulate adding 3 members (Go to State 4)";
    case 4: return "Simulate choosing the Pro plan (Go to State 5)";
    case 5: return "Simulate the Founder's approval (Go to State 6)";
    case 6: return "Simulate upgrading to Ultra (Go to State 7)";
    default: return "Go to the next step";
  }
}

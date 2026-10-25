import React from 'react';
import { NAV_FOUNDER_MENU_ICONS } from './navSharedIcons';

export interface FounderReportChoiceMenuProps {
  isOpen: boolean;
  isSuperFounder: boolean;
  sovereignSignalEnabled?: boolean;
  onClose: () => void;
  onSelectIncidentReport: () => void;
  onSelectSovereignSignal: () => void;
  onDisableSovereignSignal?: () => void;
  mode?: 'modal' | 'popover-top' | 'popover-bottom';
}

/**
 * Mécanisme commun unique de choix de signalement réservé exclusivement au Fondateur.
 * S'affiche uniquement si le Signal souverain est activé (sovereignSignalEnabled !== false).
 * Propose :
 * 1. « Signaler un incident » (voie normale citoyenne)
 * 2. « Signal souverain » (publications permanentes qui ne disparaissent pas)
 * Aucun rendu pour un citoyen (!isSuperFounder).
 */
export const FounderReportChoiceMenu: React.FC<FounderReportChoiceMenuProps> = ({
  isOpen,
  isSuperFounder,
  sovereignSignalEnabled = true,
  onClose,
  onSelectIncidentReport,
  onSelectSovereignSignal,
  onDisableSovereignSignal,
  mode = 'modal'
}) => {
  if (!isOpen || !isSuperFounder || sovereignSignalEnabled === false) {
    return null;
  }

  const FounderReportIcon = NAV_FOUNDER_MENU_ICONS.report;
  const FounderSovereignIcon = NAV_FOUNDER_MENU_ICONS.sovereign;
  const FounderCloseIcon = NAV_FOUNDER_MENU_ICONS.close;

  const menuCard = (
    <div
      data-testid="report-founder-menu"
      onClick={(e) => e.stopPropagation()}
      className={
        mode === 'popover-bottom'
          ? 'absolute bottom-22 left-1/2 -translate-x-1/2 bg-[#0C101A] light:bg-white border border-[#D4AF37]/50 rounded-2xl shadow-2xl p-2.5 w-72 z-50 animate-in fade-in slide-in-from-bottom-2 space-y-1.5'
          : mode === 'popover-top'
          ? 'absolute top-12 right-0 bg-[#0C101A] light:bg-white border border-[#D4AF37]/50 rounded-2xl shadow-2xl p-2.5 w-72 z-50 animate-in fade-in slide-in-from-top-2 space-y-1.5'
          : 'w-full max-w-sm bg-[#0C101A] light:bg-white border border-[#D4AF37]/60 rounded-3xl shadow-2xl p-4 space-y-2.5 animate-in zoom-in-95 fade-in duration-150'
      }
    >
      <div className="flex items-center justify-between px-2 py-1 border-b border-gray-800 light:border-gray-200">
        <div className="text-[10px] font-mono text-[#D4AF37] uppercase font-black tracking-wider">
          Choix du canal • Fondateur
        </div>
        <button
          type="button"
          data-testid="founder-choice-close"
          onClick={onClose}
          className="p-1 rounded-full hover:bg-white/10 light:hover:bg-black/5 transition-colors cursor-pointer"
          style={{ width: 36, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          aria-label="Fermer le menu fondateur"
        >
          <FounderCloseIcon className="w-4 h-4 text-gray-400" />
        </button>
      </div>

      {/* Choix 1 : Voie normale citoyenne */}
      <button
        type="button"
        data-testid="founder-choice-incident"
        onClick={() => {
          onClose();
          onSelectIncidentReport();
        }}
        className="w-full text-left px-3 py-2.5 rounded-2xl text-xs font-bold text-white light:text-gray-900 hover:bg-gray-800/90 light:hover:bg-gray-100 border border-white/5 light:border-gray-200/80 flex items-center gap-3 transition-colors cursor-pointer"
      >
        <div className="w-9 h-9 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 flex items-center justify-center shrink-0">
          <FounderReportIcon className="w-4 h-4 text-[#D4AF37]" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-black text-xs text-white light:text-gray-900">
            Signaler un incident
          </div>
          <div className="text-[10px] font-medium text-gray-400 light:text-gray-600 truncate">
            Publier un signalement (voie normale)
          </div>
        </div>
      </button>

      {/* Choix 2 : Signal souverain (publications qui ne disparaissent pas) */}
      <button
        type="button"
        data-testid="founder-choice-sovereign"
        onClick={() => {
          onClose();
          onSelectSovereignSignal();
        }}
        className="w-full text-left px-3 py-2.5 rounded-2xl text-xs font-black text-[#D4AF37] bg-[#D4AF37]/10 hover:bg-[#D4AF37]/20 border border-[#D4AF37]/40 flex items-center gap-3 transition-colors cursor-pointer"
      >
        <div className="w-9 h-9 rounded-xl bg-[#D4AF37] text-black flex items-center justify-center shrink-0 shadow-sm">
          <FounderSovereignIcon className="w-4 h-4 stroke-[2.5]" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-black text-xs text-[#D4AF37] light:text-[#8C7322]">
            Signal souverain
          </div>
          <div className="text-[10px] font-medium text-[#D4AF37]/80 light:text-[#8C7322]/80 truncate">
            Publication permanente qui ne disparaît pas
          </div>
        </div>
      </button>

      {onDisableSovereignSignal && (
        <div className="pt-1 border-t border-gray-800/80 light:border-gray-200/80">
          <button
            type="button"
            data-testid="founder-choice-disable-sovereign"
            onClick={() => {
              onClose();
              onDisableSovereignSignal();
            }}
            className="w-full py-1.5 px-2 rounded-xl text-[10px] font-mono text-gray-400 hover:text-gray-200 light:text-gray-500 light:hover:text-gray-800 hover:bg-white/5 light:hover:bg-black/5 transition-colors cursor-pointer text-center"
          >
            Désactiver Signal souverain (réactivable au Centre Fondateur)
          </button>
        </div>
      )}
    </div>
  );

  if (mode === 'popover-top' || mode === 'popover-bottom') {
    return menuCard;
  }

  return (
    <div
      data-testid="founder-report-choice-backdrop"
      data-desktop-overlay="true"
      onClick={onClose}
      className="fixed inset-0 z-[75] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
    >
      {menuCard}
    </div>
  );
};

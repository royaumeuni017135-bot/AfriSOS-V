import React from 'react';
import { X } from 'lucide-react';

export interface PopupHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  onClose: () => void;
  closeLabel?: string;
}

/**
 * En-tête des fenêtres pop-up (Sommaire du jour, Offres, Abonnements).
 * Même apparence que PageHeader (même hauteur, mêmes polices, même icône) ;
 * seule différence : une croix à DROITE au lieu de la flèche retour à gauche.
 */
export const PopupHeader: React.FC<PopupHeaderProps> = ({ title, subtitle, icon: Icon, onClose, closeLabel = 'Fermer' }) => (
  <header
    data-testid="popup-header"
    className="sticky top-0 z-40 shrink-0 px-[12px] py-[10px] bg-[var(--card)] border-b-2 border-[var(--gold)]/30 light:border-[var(--card-border)] shadow-lg shadow-black/5 dark:shadow-black/40"
  >
    <div className="flex items-center justify-between gap-[8px] min-h-[44px]">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-[8px] min-w-0">
          {Icon && (
            <div className="w-[28px] h-[28px] rounded-[10px] bg-[var(--gold)]/15 border border-[var(--gold)]/35 flex items-center justify-center shrink-0 shadow-xs text-[var(--gold)]">
              <Icon className="w-[14px] h-[14px] text-[var(--gold)]" />
            </div>
          )}
          <h1 className="text-[18px] leading-[22px] font-serif font-black tracking-tight text-[var(--gold)] truncate pr-[6px]">{title}</h1>
        </div>
        {subtitle && (
          <div className="text-[10px] leading-[14px] line-clamp-1 text-[var(--text-secondary)] font-mono tracking-wide mt-[2px]">{subtitle}</div>
        )}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label={closeLabel}
        title={closeLabel}
        data-testid="popup-close"
        className="relative before:absolute before:-inset-[7px] before:content-[''] inline-flex items-center justify-center h-[32px] w-[32px] rounded-[10px] bg-[var(--card)] border border-[var(--gold)]/35 hover:border-[var(--gold)] text-[var(--gold)] shadow-sm hover:shadow transition-all active:scale-95 shrink-0 cursor-pointer"
      >
        <X className="w-[16px] h-[16px] text-[var(--gold)] shrink-0" />
      </button>
    </div>
  </header>
);

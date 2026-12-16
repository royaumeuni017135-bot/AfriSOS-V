import React from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, X } from 'lucide-react';

/**
 * Module de réglages « compact » : une seule ligne dans la page (courte),
 * et le contenu complet s'ouvre dans une fenêtre au milieu de l'écran.
 */
export const SettingsPopupModule: React.FC<{
  testId?: string;
  icon: React.ReactNode;
  title: string;
  summary?: string;
  disabled?: boolean;
  disabledProps?: Record<string, string>;
  children: React.ReactNode;
}> = ({ testId, icon, title, summary, disabled, disabledProps, children }) => {
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        data-testid={testId}
        {...(disabledProps || {})}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className={`w-full min-h-[56px] px-4 py-3 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm flex items-center justify-between gap-3 text-left cursor-pointer ${
          disabled ? 'opacity-60' : ''
        }`}
      >
        <span className="min-w-0 flex-1">
          <span className="text-xs font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
            {icon}
            <span>{title}</span>
          </span>
          {summary && (
            <span className="block mt-0.5 text-[12px] font-mono font-bold text-gray-400 light:text-[#57524D] truncate">{summary}</span>
          )}
        </span>
        <ChevronRight className="w-5 h-5 shrink-0 text-gray-400 light:text-[#57524D]" aria-hidden="true" />
      </button>

      {open && createPortal(
        <div
          className="fixed inset-0 z-[9000] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[85vh] flex flex-col rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-gray-800/60 light:border-[#E5E0D5]">
              <span className="text-xs font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5 min-w-0">
                {icon}
                <span className="truncate">{title}</span>
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Fermer"
                data-testid="settings-popup-close"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-gray-300 light:text-[#171513] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 space-y-4 overflow-y-auto">{children}</div>
            <div className="px-4 pb-4">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="w-full min-h-[44px] rounded-xl bg-[#D4AF37] text-[#171513] text-sm font-bold cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};

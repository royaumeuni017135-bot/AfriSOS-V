import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Settings, HelpCircle, X } from 'lucide-react';
import { getSosSendMode, setSosSendMode, type SosSendMode } from '../services/SosSendModeService';

interface Props {
  onChange?: (mode: SosSendMode) => void;
}

const OPTIONS: Array<{ id: SosSendMode; title: string; help: string }> = [
  {
    id: 'auto',
    title: 'Automatique (SMS de l\'application)',
    help: "Quand tu appuies sur SMS, le message part tout seul vers ton proche, sans ouvrir ton téléphone. Il est envoyé par AfriSOS : c'est gratuit pour toi, dans la limite de quelques envois par jour. Ton proche doit être vérifié. Si l'envoi échoue, on ouvre ton SMS à la place."
  },
  {
    id: 'manual',
    title: 'Manuel (mon téléphone)',
    help: "Quand tu appuies sur SMS, ton téléphone ouvre ta messagerie avec le message déjà prêt. Tu appuies toi-même sur Envoyer. Le SMS est payé par ton forfait. Utile si tu n'as pas droit aux SMS de l'application."
  }
];

export default function SosSendModeSettings({ onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<SosSendMode>(() => getSosSendMode());
  const [helpOpen, setHelpOpen] = useState<SosSendMode | null>(null);

  const choose = (m: SosSendMode) => {
    setMode(m);
    setSosSendMode(m);
    onChange?.(m);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-testid="sos-send-mode-gear"
        aria-label="Réglage de l'envoi des SMS d'alerte"
        className="flex items-center gap-1.5 px-2.5 py-2 min-h-[44px] rounded-xl bg-gray-100 dark:bg-white/10 text-[#171513] dark:text-gray-100 text-[11px] font-bold border border-gray-300 dark:border-white/10 cursor-pointer"
      >
        <Settings className="w-4 h-4" />
        <span>Envoi des SMS : {mode === 'auto' ? 'automatique' : 'manuel'}</span>
      </button>

      {open && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[10050] flex items-center justify-center p-4 bg-black/60 backdrop-blur-lg"
          role="dialog"
          aria-modal="true"
          aria-label="Envoi des SMS d'alerte"
          data-testid="sos-send-mode-dialog"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/50 p-4 space-y-3 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-[#171513] dark:text-white">Comment envoyer les SMS d'alerte ?</h3>
              <button type="button" onClick={() => setOpen(false)} aria-label="Fermer" className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer text-[#171513] dark:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[11px] text-[#57524D] dark:text-[#CBD5E1]">Un seul réglage pour tous tes proches. Tu peux le changer quand tu veux.</p>

            {OPTIONS.map((o) => (
              <div key={o.id} className={`rounded-2xl border p-3 space-y-2 ${mode === o.id ? 'border-[#D4AF37] bg-amber-50 dark:bg-[#121620]' : 'border-gray-300 dark:border-white/10'}`}>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={mode === o.id}
                    data-testid={`sos-send-mode-${o.id}`}
                    onClick={() => choose(o.id)}
                    className="flex items-center gap-2 text-left min-h-[44px] cursor-pointer flex-1"
                  >
                    <span className={`w-4 h-4 rounded-full border-2 shrink-0 ${mode === o.id ? 'border-[#D4AF37] bg-[#D4AF37]' : 'border-gray-500'}`} />
                    <span className="text-xs font-bold text-[#171513] dark:text-white">{o.title}</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Explication : ${o.title}`}
                    aria-expanded={helpOpen === o.id}
                    onClick={() => setHelpOpen(helpOpen === o.id ? null : o.id)}
                    className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer text-[#8A6A12] dark:text-[#D4AF37]"
                  >
                    <HelpCircle className="w-4 h-4" />
                  </button>
                </div>
                {helpOpen === o.id && <p className="text-[11px] leading-relaxed text-[#383531] dark:text-[#CBD5E1]">{o.help}</p>}
              </div>
            ))}

            <p className="text-[11px] text-[#57524D] dark:text-[#CBD5E1]">
              WhatsApp : le bouton ouvre la conversation avec le message prêt, et tu appuies sur Envoyer. WhatsApp ne permet pas l'envoi automatique.
            </p>
            <button type="button" onClick={() => setOpen(false)} className="w-full py-2.5 min-h-[44px] rounded-xl bg-[#D4AF37] text-black font-black text-xs cursor-pointer">
              OK
            </button>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

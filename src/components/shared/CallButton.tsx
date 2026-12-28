import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Phone, X } from 'lucide-react';
import { splitPhones, toTelHref } from '../../shared/phones';

interface CallButtonProps {
  /** Le champ téléphone tel qu'enregistré (peut contenir plusieurs numéros). */
  phone: string;
  className?: string;
  children?: React.ReactNode;
  title?: string;
  testId?: string;
  /** Nom affiché dans la fenêtre de choix (ex. nom de la pharmacie). */
  label?: string;
}

/**
 * Bouton « Appeler » : un seul numéro → appel direct ; plusieurs numéros → une petite fenêtre
 * demande lequel appeler (au lieu de coller tous les numéros dans un seul lien).
 */
export const CallButton: React.FC<CallButtonProps> = ({ phone, className = '', children, title, testId, label }) => {
  const [open, setOpen] = useState(false);
  const numbers = splitPhones(phone);
  if (numbers.length === 0) return null;
  const content = children ?? <Phone className="w-4 h-4" />;

  if (numbers.length === 1) {
    return (
      <a href={toTelHref(numbers[0])} className={className} title={title} data-testid={testId}>
        {content}
      </a>
    );
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`${className} cursor-pointer`} title={title} data-testid={testId}>
        {content}
      </button>
      {open && createPortal(
        <div
          className="fixed inset-0 z-[10050] flex items-end sm:items-center justify-center bg-black/80"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-label="Choisir le numéro à appeler"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-4 space-y-2.5"
            style={{ backgroundColor: '#FFFFFF', color: '#171513' }}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-base font-black">Quel numéro appeler ?</p>
                {label && <p className="text-xs truncate" style={{ color: '#57524D' }}>{label}</p>}
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Fermer" className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer" style={{ backgroundColor: '#171513' }}>
                <X className="w-5 h-5" color="#FFFFFF" />
              </button>
            </div>
            {numbers.map((n) => (
              <a
                key={n}
                href={toTelHref(n)}
                onClick={() => setOpen(false)}
                className="flex items-center justify-center gap-2 min-h-[52px] rounded-2xl font-black text-base"
                style={{ backgroundColor: '#D4AF37', color: '#171513' }}
              >
                <Phone className="w-5 h-5" />
                <span>{n}</span>
              </a>
            ))}
          </div>
        </div>,
        document.body
      )}
    </>
  );
};

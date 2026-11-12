import React, { useState } from 'react';
import { TOKEN_TERMS, TOKEN_TERMS_TITLE } from '../shared/tokenTerms';

/** Petit rappel repliable : les jetons ne sont pas de l'argent. À poser sur chaque écran de jetons. */
export const TokenTermsNotice: React.FC<{ className?: string }> = ({ className = '' }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className={`rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-3 py-2 text-[11px] text-[#5C4710] dark:text-[#F3D77A] ${className}`} data-testid="token-terms-notice">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="w-full flex items-center justify-between gap-2 font-bold text-left cursor-pointer">
        <span>📜 {TOKEN_TERMS_TITLE} : les jetons ne sont pas retirables en argent.</span>
        <span aria-hidden="true">{open ? '–' : '+'}</span>
      </button>
      {open && (
        <ul className="mt-1.5 list-disc pl-4 space-y-1 font-normal">
          {TOKEN_TERMS.map((t) => <li key={t}>{t}</li>)}
        </ul>
      )}
    </div>
  );
};

export default TokenTermsNotice;

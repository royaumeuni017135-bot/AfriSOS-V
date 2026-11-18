import React from 'react';
import { TOKEN_TERMS, TOKEN_TERMS_TITLE } from '../shared/tokenTerms';
import { InfoBubble } from './ui/InfoBubble';

/** Rappel : les jetons ne sont pas de l'argent. À poser sur chaque écran de jetons. Le détail s'ouvre en pop-up. */
export const TokenTermsNotice: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`rounded-xl border border-[var(--gold)]/40 bg-[var(--gold)]/10 px-3 py-2 text-[11px] text-[var(--text-primary)] flex items-center justify-between gap-2 ${className}`} data-testid="token-terms-notice">
    <span className="font-bold min-w-0">📜 {TOKEN_TERMS_TITLE} : les jetons ne sont pas retirables en argent.</span>
    <InfoBubble title={TOKEN_TERMS_TITLE} long testId="token-terms-help">
      <ul className="list-disc pl-4 space-y-1">
        {TOKEN_TERMS.map((t) => <li key={t}>{t}</li>)}
      </ul>
    </InfoBubble>
  </div>
);

export default TokenTermsNotice;

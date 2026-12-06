import React from 'react';
import { BadgeCheck } from 'lucide-react';

/** Bandeau « Pass actif » : affiché dans la fonction qu'un pass débloque, pour que la personne sache ce qu'elle a acheté. */
export function formatPassEnd(iso?: string): string {
  const t = Date.parse(String(iso || ''));
  if (!Number.isFinite(t)) return '';
  return new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
}

interface Props {
  /** Nom de l'offre, ex. « Pass Trajet ». */
  name: string;
  expiresAt?: string;
  /** Ce que le pass change concrètement ici (une ou deux phrases vraies). */
  children?: React.ReactNode;
  testId?: string;
}

export const ActivePassBanner: React.FC<Props> = ({ name, expiresAt, children, testId }) => {
  const end = formatPassEnd(expiresAt);
  return (
    <div
      data-testid={testId || 'active-pass-banner'}
      className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-3 flex items-start gap-2.5 text-left"
    >
      <BadgeCheck className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
      <div className="min-w-0">
        <p className="text-xs font-black text-emerald-600 dark:text-emerald-400">
          {name} actif{end ? ` · jusqu'au ${end}` : ''}
        </p>
        {children && <p className="text-[11px] leading-snug text-gray-700 dark:text-gray-300 mt-0.5">{children}</p>}
      </div>
    </div>
  );
};

import React from 'react';
import { Crown } from 'lucide-react';

/**
 * Bandeau léger « abonnement actif » : une ligne, une petite couronne dorée.
 * Affiché dans la fonction qu'un pass ou un plan débloque, pour que la personne sache qu'elle l'a bien.
 */
export function formatPassEnd(iso?: string, nowMs: number = Date.now()): string {
  const t = Date.parse(String(iso || ''));
  if (!Number.isFinite(t)) return '';
  const d = new Date(t);
  const day = d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  // Pass court (moins de 48 h) : l'heure compte ; sinon la date suffit.
  if (t - nowMs < 48 * 3600_000) return `${day} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
  return day;
}

interface Props {
  /** Nom de l'offre, ex. « Pass Trajet ». */
  name: string;
  expiresAt?: string;
  /** Une courte phrase vraie sur ce que ça change ici (facultatif). */
  children?: React.ReactNode;
  testId?: string;
}

export const ActivePassBanner: React.FC<Props> = ({ name, expiresAt, children, testId }) => {
  const end = formatPassEnd(expiresAt);
  return (
    <div
      data-testid={testId || 'active-pass-banner'}
      className="rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-3 py-1.5 text-left"
    >
      <p className="flex items-center gap-1.5 text-[11px] font-black text-[#8A6A12] dark:text-[#D4AF37]">
        <Crown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{name} actif{end ? ` · jusqu'au ${end}` : ''}</span>
      </p>
      {children && <p className="text-[10px] leading-snug text-gray-600 dark:text-gray-400 mt-0.5 pl-5">{children}</p>}
    </div>
  );
};

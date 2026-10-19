import React from 'react';

interface FounderNameBadgeProps {
  className?: string;
  onClick?: (e: React.MouseEvent) => void;
}

/**
 * Composant réutilisable pour afficher l'identité officielle du Fondateur :
 * Pastille dorée avec couronne 👑 et texte « AfriSOS officiel » (sans troncature).
 * Conçu Android-first avec zone tactile minimale de 44-48px.
 */
export const FounderNameBadge: React.FC<FounderNameBadgeProps> = ({ className = '', onClick }) => {
  return (
    <span
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-[#D4AF37] via-[#F3C649] to-[#B8860B] text-black text-xs font-black shadow-xs whitespace-nowrap shrink-0 select-none border border-[#FFE58F]/60 transition-all ${
        onClick ? 'cursor-pointer active:scale-95 hover:brightness-105' : ''
      } ${className}`}
      title="AfriSOS officiel — Commandement Fondateur"
    >
      <span className="text-xs leading-none shrink-0">👑</span>
      <span className="tracking-tight leading-none text-[10.5px] sm:text-xs font-black uppercase whitespace-nowrap text-black">
        AfriSOS officiel
      </span>
    </span>
  );
};

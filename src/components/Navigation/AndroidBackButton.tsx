import React from 'react';
import { ArrowLeft } from 'lucide-react';

interface AndroidBackButtonProps {
  onClick: () => void;
  label?: string;
  className?: string;
}

export const AndroidBackButton: React.FC<AndroidBackButtonProps> = ({
  onClick,
  label = "Retour",
  className = "",
}) => {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-2 py-2 px-3.5 rounded-xl bg-[var(--card)] border border-[var(--gold)]/35 hover:border-[var(--gold)] text-[var(--gold)] shadow-sm hover:shadow transition-all text-xs font-black active:scale-95 shrink-0 min-w-[44px] min-h-[44px] cursor-pointer ${className}`}
      id="android-back-button"
      aria-label={label}
    >
      <ArrowLeft className="w-4 h-4 text-[var(--gold)] shrink-0" />
      {label && <span className="tracking-wide">{label}</span>}
    </button>
  );
};

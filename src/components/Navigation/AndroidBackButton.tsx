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
      className={`relative before:absolute before:-inset-[7px] before:content-[''] inline-flex items-center gap-[4px] h-[30px] py-[4px] px-[10px] rounded-[10px] bg-[var(--card)] border border-[var(--gold)]/35 hover:border-[var(--gold)] text-[var(--gold)] shadow-sm hover:shadow transition-all text-[11px] leading-[14px] font-bold active:scale-95 shrink-0 cursor-pointer ${className}`}
      id="android-back-button"
      aria-label={label}
    >
      <ArrowLeft className="w-[14px] h-[14px] text-[var(--gold)] shrink-0" />
      {label && <span className="tracking-wide whitespace-nowrap">{label}</span>}
    </button>
  );
};


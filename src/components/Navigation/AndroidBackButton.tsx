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
      className={`relative before:absolute before:-inset-[7px] before:content-[''] inline-flex items-center justify-center h-[32px] w-[32px] rounded-[10px] bg-[var(--card)] border border-[var(--gold)]/35 hover:border-[var(--gold)] text-[var(--gold)] shadow-sm hover:shadow transition-all active:scale-95 shrink-0 cursor-pointer ${className}`}
      id="android-back-button"
      aria-label={label}
      title={label}
    >
      <ArrowLeft className="w-[16px] h-[16px] text-[var(--gold)] shrink-0" />
    </button>
  );
};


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
      className={`inline-flex items-center gap-2 py-2 px-3.5 rounded-xl bg-[#0E0E0E] light:bg-[#FFFFFF] border border-[#D4AF37]/35 hover:border-[#D4AF37] text-[#D4AF37] light:text-[#A98720] hover:text-[#E6C75A] shadow-sm hover:shadow transition-all text-xs font-black active:scale-95 shrink-0 min-h-[44px] cursor-pointer ${className}`}
      id="android-back-button"
      aria-label={label}
    >
      <ArrowLeft className="w-4 h-4 text-[#D4AF37] light:text-[#A98720] shrink-0" />
      {label && <span className="tracking-wide">{label}</span>}
    </button>
  );
};

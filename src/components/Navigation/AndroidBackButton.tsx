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
      className={`flex items-center gap-2 py-2 px-3 rounded-xl bg-gray-900/60 light:bg-white border border-[#D4AF37]/35 hover:border-[#D4AF37] text-[#D4AF37] hover:text-[#E6C75A] transition-all text-xs font-extrabold active:scale-95 shrink-0 ${className}`}
      id="android-back-button"
    >
      <ArrowLeft className="w-4 h-4 text-[#D4AF37]" />
      {label && <span>{label}</span>}
    </button>
  );
};

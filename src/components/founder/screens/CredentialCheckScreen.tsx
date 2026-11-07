import React from 'react';
import { Crown, Loader2 } from 'lucide-react';

export const CredentialCheckScreen: React.FC = () => {
  return (
    <div className="w-full h-[100vh] h-[100dvh] afrisos-dvh afrisos-ios-dvh flex flex-col items-center justify-center p-4 bg-[#030509] text-white font-sans">
      <div className="flex flex-col items-center gap-4 animate-in fade-in duration-300">
        <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-[#D4AF37]/20 via-[#F5D061]/30 to-[#D4AF37]/10 border-2 border-[#D4AF37] flex items-center justify-center text-[#D4AF37] shadow-[0_0_30px_rgba(212,175,55,0.4)]">
          <Crown className="w-8 h-8 text-[#D4AF37] animate-pulse" />
        </div>
        <div className="flex items-center gap-2 text-sm font-mono text-gray-300 font-bold">
          <Loader2 className="w-4 h-4 text-[#D4AF37] animate-spin" />
          <span>Vérification de l'accréditation souveraine...</span>
        </div>
      </div>
    </div>
  );
};

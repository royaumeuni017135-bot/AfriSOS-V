import React from 'react';
import { Crown } from 'lucide-react';

export const FounderEntryAnimation: React.FC = () => {
  return (
    <div className="w-screen h-screen bg-[#050505] text-white flex flex-col items-center justify-center relative overflow-hidden font-sans select-none z-50">
      <div className="absolute inset-0 bg-gradient-to-b from-[#D4AF37]/15 via-transparent to-[#050505] blur-3xl pointer-events-none" />
      
      {/* Pulsing Radar Rings */}
      <div className="relative flex items-center justify-center">
        <div className="absolute w-48 h-48 rounded-full border border-[#D4AF37]/20 animate-ping" />
        <div className="absolute w-36 h-36 rounded-full border-2 border-[#D4AF37]/40 animate-pulse" />
        <div className="w-24 h-24 rounded-3xl bg-gradient-to-br from-[#2D220E] via-[#161B27] to-[#0A0D14] border-2 border-[#D4AF37] shadow-[0_0_50px_rgba(212,175,55,0.6)] flex items-center justify-center text-[#D4AF37] transform animate-bounce">
          <Crown className="w-12 h-12 text-[#D4AF37]" />
        </div>
      </div>

      <div className="mt-8 text-center space-y-2 z-10">
        <span className="text-xs font-mono font-black text-[#D4AF37] uppercase tracking-widest bg-[#D4AF37]/10 px-3 py-1 rounded-full border border-[#D4AF37]/40">
          AUTHENTIFICATION SOUVERAINE EN COURS
        </span>
        <h2 className="text-2xl sm:text-3xl font-black font-serif text-white tracking-widest uppercase">
          THE THRONE
        </h2>
        <p className="text-xs font-mono text-emerald-400 font-bold flex items-center justify-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
          <span>INITIALISATION DU CENTRE DE COMMANDEMENT AFRISOS...</span>
        </p>
      </div>

      <div className="mt-8 w-64 h-1 bg-gray-900 rounded-full overflow-hidden border border-[#D4AF37]/30 z-10">
        <div className="h-full bg-gradient-to-r from-[#D4AF37] to-[#F5D061] animate-pulse w-full" />
      </div>
    </div>
  );
};

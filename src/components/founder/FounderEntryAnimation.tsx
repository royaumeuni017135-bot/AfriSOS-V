import React, { useEffect, useState } from 'react';
import { AfriSOSLogo } from '../branding/AfriSOSLogo';

interface FounderEntryAnimationProps {
  onComplete?: () => void;
}

export const FounderEntryAnimation: React.FC<FounderEntryAnimationProps> = ({ onComplete }) => {
  const [stage, setStage] = useState<number>(0);
  const [scene, setScene] = useState<1 | 2>(1);
  const [isFadingOut, setIsFadingOut] = useState<boolean>(false);

  useEffect(() => {
    // 1. Respect prefers-reduced-motion: bypass animation immediately
    if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onComplete?.();
      return;
    }

    // 2. Choregraphed Vector/CSS sequence (total duration: ~5000ms, 2 scènes de ~2,5 s)
    // Stage 1 (100ms): Backdrop dims, golden vector ring appears
    const timer1 = setTimeout(() => setStage(1), 100);
    // Stage 2 (600ms): Ring expansion & golden luminous line
    const timer2 = setTimeout(() => setStage(2), 600);
    // Stage 3 (1200ms): "AFRISOS" display title appears
    const timer3 = setTimeout(() => setStage(3), 1200);
    // Stage 4 (1800ms): "CENTRE DE PILOTAGE FONDATEUR" appears
    const timer4 = setTimeout(() => setStage(4), 1800);
    // Scène 2 (2500ms) : anneaux 3D en orbite + couronne, puis fondu et entrée au tableau
    const timer5 = setTimeout(() => setScene(2), 2500);
    const timer6 = setTimeout(() => setIsFadingOut(true), 4700);
    // Completion callback (5000ms)
    const timerEnd = setTimeout(() => {
      onComplete?.();
    }, 5000);

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
      clearTimeout(timer4);
      clearTimeout(timer5);
      clearTimeout(timer6);
      clearTimeout(timerEnd);
    };
  }, [onComplete]);

  // Click-to-skip allows instant entry on tap
  const handleInstantSkip = () => {
    onComplete?.();
  };

  return (
    <div 
      onClick={handleInstantSkip}
      role="region"
      aria-label="Transition d'accès au Trône Fondateur"
      className={`fixed inset-0 z-[100] bg-[#050505] text-white flex flex-col items-center justify-center select-none overflow-hidden cursor-pointer transition-opacity duration-200 ${
        isFadingOut ? 'opacity-0' : 'opacity-100'
      }`}
    >
      <style>{`
        @keyframes founderOrbitA { from { transform: rotateX(70deg) rotateZ(0deg); } to { transform: rotateX(70deg) rotateZ(360deg); } }
        @keyframes founderOrbitB { from { transform: rotateY(70deg) rotateZ(0deg); } to { transform: rotateY(70deg) rotateZ(-360deg); } }
        @keyframes founderOrbitC { from { transform: rotateX(25deg) rotateY(25deg) rotateZ(0deg); } to { transform: rotateX(25deg) rotateY(25deg) rotateZ(360deg); } }
        @keyframes founderCrownRise { 0% { opacity: 0; transform: translateY(14px) scale(0.85); } 100% { opacity: 1; transform: translateY(0) scale(1); } }
        @keyframes founderSparkle { 0%,100% { opacity: 0.25; } 50% { opacity: 1; } }
        .founder-orbit-a { animation: founderOrbitA 3.2s linear infinite; }
        .founder-orbit-b { animation: founderOrbitB 4s linear infinite; }
        .founder-orbit-c { animation: founderOrbitC 5s linear infinite; }
        .founder-crown-rise { animation: founderCrownRise 0.9s ease-out both; }
        .founder-sparkle { animation: founderSparkle 1.4s ease-in-out infinite; }
      `}</style>

      {/* SCÈNE 1 : anneau doré et titre */}
      <div className={`absolute inset-0 flex flex-col items-center justify-center transition-opacity duration-500 ${scene === 1 ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
      {/* 1. Deep Sovereign Aura */}
      <div 
        className={`absolute inset-0 bg-radial from-[#D4AF37]/15 via-[#0A0D14]/80 to-[#050505] transition-opacity duration-500 pointer-events-none ${
          stage >= 1 ? 'opacity-100' : 'opacity-0'
        }`} 
      />

      {/* 2. Vector Golden Ring & Central Emblem */}
      <div className="relative flex items-center justify-center w-48 h-48 sm:w-56 sm:h-56">
        
        {/* Soft Golden Halo Pulse */}
        <div 
          className={`absolute inset-0 rounded-full bg-[#D4AF37]/10 blur-2xl transition-all duration-700 ${
            stage >= 2 ? 'scale-125 opacity-100' : 'scale-75 opacity-0'
          }`} 
        />

        {/* Outer Expanding Golden Ring (SVG Vector) */}
        <svg 
          viewBox="0 0 200 200" 
          className={`w-full h-full absolute inset-0 transition-all duration-700 ease-out ${
            stage >= 1 ? 'scale-100 opacity-100' : 'scale-50 opacity-0'
          } ${stage >= 2 ? 'scale-110' : ''}`}
        >
          {/* Subtle Outer Dashed Ring */}
          <circle 
            cx="100" 
            cy="100" 
            r="88" 
            fill="none" 
            stroke="#D4AF37" 
            strokeWidth="1" 
            strokeOpacity="0.3" 
            strokeDasharray="4 6"
          />
          {/* Primary Golden Ring */}
          <circle 
            cx="100" 
            cy="100" 
            r="80" 
            fill="none" 
            stroke="url(#goldGradient)" 
            strokeWidth="2" 
            strokeLinecap="round"
            className="origin-center"
          />
          <defs>
            <linearGradient id="goldGradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FAF7F0" />
              <stop offset="30%" stopColor="#D4AF37" />
              <stop offset="70%" stopColor="#E6C65A" />
              <stop offset="100%" stopColor="#A98720" />
            </linearGradient>
          </defs>
        </svg>

        {/* AfriSOS Central Symbol */}
        <div 
          className={`p-4 rounded-2xl bg-[#3A3A3A] border border-white/10 shadow-md flex items-center justify-center transition-all duration-500 z-10 ${
            stage >= 1 ? 'scale-100 opacity-100' : 'scale-75 opacity-0'
          }`}
        >
          <AfriSOSLogo variant="symbol" size="lg" />
        </div>
      </div>

      {/* 3. Luminous Horizontal Gold Beam Line */}
      <div 
        className={`mt-4 h-[1px] bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent transition-all duration-500 ease-out z-10 ${
          stage >= 2 ? 'w-48 sm:w-64 opacity-100' : 'w-0 opacity-0'
        }`} 
      />

      {/* 4. Typography: "AFRISOS" then "CENTRE DE PILOTAGE FONDATEUR" */}
      <div className="mt-5 text-center space-y-2 z-10 px-4 max-w-sm">
        <h2 
          className={`text-2xl sm:text-3xl font-black font-serif tracking-[0.25em] text-[#D4AF37] uppercase transition-all duration-300 transform ${
            stage >= 3 ? 'translate-y-0 opacity-100 scale-100' : 'translate-y-2 opacity-0 scale-95'
          }`}
        >
          AFRISOS
        </h2>

        <p 
          className={`text-[10px] sm:text-xs font-mono font-bold tracking-[0.2em] text-white/90 uppercase transition-all duration-300 transform ${
            stage >= 4 ? 'translate-y-0 opacity-100' : 'translate-y-1 opacity-0'
          }`}
        >
          CENTRE DE PILOTAGE FONDATEUR
        </p>

        <div 
          className={`pt-1 flex items-center justify-center gap-1.5 transition-all duration-300 ${
            stage >= 4 ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
          <span className="text-[9px] font-mono tracking-wider text-emerald-400/90 font-bold uppercase">
            ACCÈS SOUVERAIN AU TRÔNE
          </span>
        </div>
      </div>

      </div>

      {/* SCÈNE 2 : anneaux 3D en orbite autour de la couronne */}
      <div className={`absolute inset-0 flex flex-col items-center justify-center transition-opacity duration-700 ${scene === 2 ? 'opacity-100' : 'opacity-0 pointer-events-none'}`} aria-hidden={scene !== 2}>
        <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(circle at 50% 45%, rgba(124,58,237,0.22) 0%, rgba(212,175,55,0.08) 40%, transparent 70%)' }} />
        <div className="relative w-56 h-56 flex items-center justify-center" style={{ perspective: '700px', transformStyle: 'preserve-3d' }}>
          {scene === 2 && (
            <>
              <div className="absolute inset-0 rounded-full founder-orbit-a" style={{ border: '2px solid rgba(212,175,55,0.85)', boxShadow: '0 0 18px rgba(212,175,55,0.45)' }} />
              <div className="absolute inset-3 rounded-full founder-orbit-b" style={{ border: '2px solid rgba(124,58,237,0.85)', boxShadow: '0 0 18px rgba(124,58,237,0.45)' }} />
              <div className="absolute inset-7 rounded-full founder-orbit-c" style={{ border: '1.5px dashed rgba(250,247,240,0.7)' }} />
              <span className="absolute top-3 left-8 w-1.5 h-1.5 rounded-full founder-sparkle" style={{ background: '#D4AF37' }} />
              <span className="absolute bottom-6 right-7 w-1.5 h-1.5 rounded-full founder-sparkle" style={{ background: '#7C3AED', animationDelay: '0.5s' }} />
              <span className="absolute top-1/2 right-2 w-1 h-1 rounded-full founder-sparkle" style={{ background: '#FAF7F0', animationDelay: '0.9s' }} />
              <svg viewBox="0 0 24 24" className="w-20 h-20 founder-crown-rise" fill="none" style={{ filter: 'drop-shadow(0 0 14px rgba(212,175,55,0.7))' }}>
                <path d="M3 18h18M4 18l1.2-8.4a.6.6 0 0 1 1.1-.2L8 13l3.3-5.2a.8.8 0 0 1 1.4 0L16 13l1.7-3.6a.6.6 0 0 1 1.1.2L20 18" stroke="#D4AF37" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </>
          )}
        </div>
        <div className="mt-8 text-center z-10 px-4">
          <h2 className="text-2xl sm:text-3xl font-black font-serif tracking-[0.2em] text-[#D4AF37] uppercase founder-crown-rise">Trône Fondateur</h2>
          <p className="mt-2 text-[11px] font-mono tracking-[0.25em] text-white/80 uppercase founder-crown-rise" style={{ animationDelay: '0.5s' }}>Bienvenue, Fondateur</p>
        </div>
      </div>

      {/* Skip indicator hint */}
      <span className="absolute bottom-6 text-[9px] font-mono text-gray-500/80 tracking-wider uppercase">
        Touchez pour passer
      </span>
    </div>
  );
};

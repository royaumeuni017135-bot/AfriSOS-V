import React, { useEffect, useState, useRef } from 'react';

/**
 * Écran d'ouverture de l'adresse Fondateur (PWA séparée).
 * Volontairement TRÈS différent de l'écran d'ouverture de l'application des utilisateurs
 * (SplashScreen.tsx) : pas de bouclier doré, pas de skyline/avion, pas de lettrage « AfriSOS ».
 * Ici : fond obsidienne, anneau tournant, couronne, texte « Espace Fondateur ».
 */
export interface FounderSplashScreenProps {
  ready?: boolean;
  onDone?: () => void;
  progress?: number;
}

const TARGET_DURATION_MS = 1200;

export const FounderSplashScreen: React.FC<FounderSplashScreenProps> = ({
  ready = false,
  onDone,
  progress: externalProgress
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [displayPercent, setDisplayPercent] = useState<number>(0);
  const [isFadingOut, setIsFadingOut] = useState<boolean>(false);

  const readyRef = useRef<boolean>(ready);
  readyRef.current = ready;
  const onDoneRef = useRef<(() => void) | undefined>(onDone);
  onDoneRef.current = onDone;
  const externalProgressRef = useRef<number | undefined>(externalProgress);
  externalProgressRef.current = externalProgress;

  useEffect(() => {
    const startTime = performance.now();
    let completed = false;
    let rafId: number;

    const step = (now: number) => {
      if (completed) return;
      let currentProgress = 0;
      const ext = externalProgressRef.current;

      if (ext !== undefined) {
        currentProgress = Math.min(100, Math.max(0, ext));
      } else {
        const elapsed = now - startTime;
        const isReady = readyRef.current;
        if (elapsed < TARGET_DURATION_MS) {
          currentProgress = (elapsed / TARGET_DURATION_MS) * 100;
          if (!isReady && currentProgress > 92 && elapsed < 6000) currentProgress = 92;
        } else {
          currentProgress = isReady || elapsed >= 6000 ? 100 : 92;
        }
      }

      currentProgress = Math.min(100, Math.max(0, currentProgress));
      setDisplayPercent(Math.floor(currentProgress));

      if (currentProgress >= 100 && !completed) {
        completed = true;
        setDisplayPercent(100);
        setTimeout(() => {
          setIsFadingOut(true);
          setTimeout(() => onDoneRef.current?.(), 350);
        }, 150);
        return;
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const ringAngle = (displayPercent / 100) * 360;

  return (
    <div
      ref={containerRef}
      role="progressbar"
      aria-valuenow={displayPercent}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label="Ouverture de l'Espace Fondateur"
      data-testid="founder-splash-screen"
      className={`fixed inset-0 w-full h-[100vh] h-[100dvh] max-h-[100dvh] z-50 flex flex-col items-center justify-center overflow-hidden select-none bg-[#07060A] text-white transition-opacity duration-350 ease-out ${
        isFadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <span className="sr-only" aria-live="polite">Ouverture de l'espace fondateur : {displayPercent}%</span>

      <style>{`
        @keyframes founderRingSpin { to { transform: rotate(360deg); } }
        @keyframes founderAuraPulse {
          0%, 100% { opacity: 0.35; transform: scale(0.96); }
          50% { opacity: 0.65; transform: scale(1.04); }
        }
        .founder-splash-ring { animation: founderRingSpin 2.6s linear infinite; }
        .founder-splash-aura { animation: founderAuraPulse 2.2s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .founder-splash-ring { animation: none !important; }
          .founder-splash-aura { animation: none !important; opacity: 0.5 !important; transform: none !important; }
        }
      `}</style>

      {/* Aura violette discrète, distincte du halo doré de l'appli citoyenne */}
      <div
        className="absolute inset-0 pointer-events-none founder-splash-aura"
        style={{
          background: 'radial-gradient(circle at 50% 45%, rgba(124,58,237,0.20) 0%, rgba(124,58,237,0.06) 40%, transparent 70%)'
        }}
      />

      <div className="relative flex flex-col items-center gap-5 z-10">
        {/* Anneau tournant + couronne fixe au centre */}
        <div className="relative w-24 h-24 flex items-center justify-center">
          <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full founder-splash-ring">
            <circle cx="50" cy="50" r="42" fill="none" stroke="#1A1A22" strokeWidth="3" />
            <circle
              cx="50" cy="50" r="42" fill="none" stroke="#D4AF37" strokeWidth="3" strokeLinecap="round"
              strokeDasharray={`${(ringAngle / 360) * 264} 264`}
            />
          </svg>
          <div className="w-14 h-14 rounded-2xl bg-[#101018] border border-[#D4AF37]/50 flex items-center justify-center shadow-[0_0_24px_rgba(212,175,55,0.25)]">
            <svg viewBox="0 0 24 24" className="w-7 h-7" fill="none">
              <path
                d="M3 18h18M4 18l1.2-8.4a.6.6 0 0 1 1.1-.2L8 13l3.3-5.2a.8.8 0 0 1 1.4 0L16 13l1.7-3.6a.6.6 0 0 1 1.1.2L20 18"
                stroke="#D4AF37" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>

        <div className="flex flex-col items-center text-center gap-1">
          <span className="text-[10px] font-mono tracking-[0.3em] uppercase text-[#7C3AED]">Accès Souverain</span>
          <h1 className="text-xl font-black font-serif tracking-wide text-[#D4AF37]">Espace Fondateur</h1>
        </div>

        <div className="w-40 h-[3px] rounded-full bg-white/10 overflow-hidden">
          <div className="h-full bg-gradient-to-r from-[#7C3AED] to-[#D4AF37] transition-all duration-150" style={{ width: `${displayPercent}%` }} />
        </div>
      </div>
    </div>
  );
};

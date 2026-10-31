import React, { useEffect, useState, useRef } from 'react';

export interface SplashScreenProps {
  ready?: boolean;
  onDone?: () => void;
  progress?: number;
}

const SPLASH_SESSION_KEY = 'afrisos_splash_seen';
const TARGET_DURATION_MS = 2000;

export const SplashScreen: React.FC<SplashScreenProps> = ({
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
        } else {
          if (isReady || elapsed >= 5000) {
            currentProgress = 100;
          } else {
            currentProgress = 95;
          }
        }
      }

      currentProgress = Math.min(100, Math.max(0, currentProgress));
      const roundedInt = Math.min(100, Math.floor(currentProgress));

      setDisplayPercent(roundedInt);

      if (containerRef.current) {
        containerRef.current.style.setProperty('--p', (currentProgress / 100).toFixed(4));
      }

      if (currentProgress >= 100 && !completed) {
        completed = true;
        setDisplayPercent(100);

        if (containerRef.current) {
          containerRef.current.style.setProperty('--p', '1');
        }

        setTimeout(() => {
          setIsFadingOut(true);
          setTimeout(() => {
            try {
              sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
            } catch (_) {}
            if (onDoneRef.current) {
              onDoneRef.current();
            }
          }, 350);
        }, 150);

        return;
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      role="progressbar"
      aria-valuenow={displayPercent}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label="Initialisation de la plateforme AfriSOS"
      className={`fixed inset-0 z-50 flex flex-col justify-between overflow-hidden select-none bg-gradient-to-b from-[#070B14] via-[#0D1526] to-[#12203A] text-white transition-opacity duration-350 ease-out ${
        isFadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        ['--p' as string]: '0'
      }}
    >
      <span className="sr-only" aria-live="polite">
        Chargement : {displayPercent}%
      </span>

      <style>{`
        @keyframes splashLogoScale {
          0% { opacity: 0; transform: scale(0.92); }
          100% { opacity: 1; transform: scale(1); }
        }
        @keyframes splashFadeIn {
          0% { opacity: 0; }
          100% { opacity: 1; }
        }

        .splash-logo-animated {
          animation: splashLogoScale 0.6s ease-out forwards;
          will-change: transform, opacity;
        }
        .splash-city-block {
          animation: splashFadeIn 0.8s ease-out 0.2s forwards;
          opacity: 0;
          will-change: opacity;
        }

        @media (prefers-reduced-motion: reduce) {
          .splash-logo-animated,
          .splash-city-block {
            animation: none !important;
            opacity: 1 !important;
            transform: none !important;
          }
        }
      `}</style>

      {/* --- 1. HAUT : LOGO + NOM ET SLOGAN ENSEMBLE --- */}
      <div className="pt-[20vh] sm:pt-[22vh] flex flex-col items-center justify-center px-4 relative z-20">
        <div className="relative flex flex-col items-center splash-logo-animated">
          {/* Halo doré doux */}
          <div className="absolute -inset-8 rounded-full bg-gradient-to-r from-[#D4AF37]/35 via-[#F3D98B]/40 to-[#A98720]/30 blur-2xl pointer-events-none opacity-80" />

          <div className="relative flex flex-col items-center gap-2.5">
            {/* Emblème Bouclier Doré */}
            <div className="w-20 h-20 sm:w-22 sm:h-22 rounded-3xl bg-gradient-to-br from-[#F3D98B] via-[#D4AF37] to-[#785F14] p-1 shadow-2xl flex items-center justify-center">
              <div className="w-full h-full rounded-[22px] bg-[#070B14] flex items-center justify-center">
                <svg viewBox="0 0 24 24" className="w-11 h-11 text-[#F3D98B]" fill="currentColor">
                  <path d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3zm1 14h-2v-2h2v2zm0-4h-2V7h2v5z" />
                </svg>
              </div>
            </div>

            {/* Nom & Slogan ensemble */}
            <div className="flex flex-col items-center text-center mt-1">
              <span className="text-3xl sm:text-4xl font-black font-serif tracking-wider text-[#F3D98B] drop-shadow-md">
                AfriSOS
              </span>
              <span className="text-xs sm:text-sm font-sans font-bold tracking-[0.25em] text-[#F3F0E6] uppercase mt-0.5">
                Sécurité · Solidarité
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* --- 2. CENTRE : SILHOUETTE DE LA VILLE EN UN SEUL BLOC (FONDU SIMPLE) --- */}
      <div className="relative w-full max-w-lg mx-auto flex-1 flex flex-col justify-end overflow-hidden pb-12 z-10 splash-city-block">
        {/* Lueur dorée douce à l'horizon */}
        <div className="absolute bottom-12 inset-x-0 h-20 bg-gradient-to-t from-[#D4AF37]/20 via-[#A98720]/10 to-transparent pointer-events-none" />

        {/* CONTENEUR UNIFIÉ VILLE */}
        <div className="relative w-full h-[140px] overflow-hidden">
          <svg viewBox="0 0 360 140" className="w-full h-full" preserveAspectRatio="none">
            <defs>
              <linearGradient id="goldMidGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#0D1526" stopOpacity="0.95" />
              </linearGradient>
              <linearGradient id="goldNearGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#F3D98B" stopOpacity="0.9" />
                <stop offset="60%" stopColor="#D4AF37" stopOpacity="0.5" />
                <stop offset="100%" stopColor="#070B14" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Étoiles fixes et discrètes */}
            <circle cx="20" cy="15" r="1.1" fill="#F3D98B" opacity="0.8" />
            <circle cx="55" cy="22" r="1.3" fill="#F3D98B" opacity="0.6" />
            <circle cx="88" cy="12" r="1" fill="#FFFFFF" opacity="0.7" />
            <circle cx="120" cy="28" r="1.4" fill="#F3D98B" opacity="0.8" />
            <circle cx="165" cy="10" r="1.2" fill="#F3D98B" opacity="0.7" />
            <circle cx="210" cy="20" r="1.5" fill="#FFFFFF" opacity="0.8" />
            <circle cx="255" cy="14" r="1.1" fill="#F3D98B" opacity="0.6" />
            <circle cx="295" cy="26" r="1.3" fill="#F3D98B" opacity="0.8" />
            <circle cx="340" cy="18" r="1.2" fill="#FFFFFF" opacity="0.7" />

            {/* Silhouette arrière-plan lointain */}
            <path
              d="M 0 120 L 15 120 L 15 85 L 35 85 L 35 120 L 60 120 L 60 70 L 85 70 L 85 120 L 110 120 L 110 90 L 135 90 L 135 120 L 170 120 L 170 65 L 195 65 L 195 120 L 230 120 L 230 80 L 250 80 L 250 120 L 290 120 L 290 75 L 320 75 L 320 120 L 360 120 L 360 140 L 0 140 Z"
              fill="#0B1322"
              opacity="0.6"
            />

            {/* Silhouette milieu d'Abidjan (Postel, CCIA, Pyramide) */}
            <path
              d="M 20 120 L 20 80 L 40 80 L 40 120 L 70 120 L 70 42 L 98 42 L 98 120 L 105 120 L 130 60 L 155 120 L 165 120 L 165 38 L 192 38 L 192 120 L 210 120 L 210 58 L 235 58 L 235 120 L 330 120 L 330 75 L 350 75 L 350 120 Z"
              fill="url(#goldMidGrad)"
            />

            {/* Contours fins dorés & Pont HKB Alassane Ouattara */}
            <path
              d="M 10 120 L 10 90 L 30 90 L 30 120 M 68 120 L 68 35 L 100 35 L 100 120 M 100 120 L 130 52 L 160 120 M 162 120 L 162 30 L 190 30 L 190 120 M 208 120 L 208 50 L 232 50 L 232 120 M 332 120 L 332 68 L 352 68 L 352 120"
              fill="none"
              stroke="url(#goldNearGrad)"
              strokeWidth="1.2"
            />
            <path d="M 264 120 L 268 22 L 272 120" fill="none" stroke="#F3D98B" strokeWidth="1.4" />
            <line x1="268" y1="26" x2="242" y2="105" stroke="#F3D98B" strokeWidth="0.8" opacity="0.8" />
            <line x1="268" y1="38" x2="250" y2="105" stroke="#F3D98B" strokeWidth="0.8" opacity="0.8" />
            <line x1="268" y1="50" x2="258" y2="105" stroke="#F3D98B" strokeWidth="0.8" opacity="0.8" />
            <line x1="268" y1="26" x2="294" y2="105" stroke="#F3D98B" strokeWidth="0.8" opacity="0.8" />
            <line x1="268" y1="38" x2="286" y2="105" stroke="#F3D98B" strokeWidth="0.8" opacity="0.8" />
            <line x1="268" y1="50" x2="278" y2="105" stroke="#F3D98B" strokeWidth="0.8" opacity="0.8" />
            <line x1="235" y1="105" x2="330" y2="105" stroke="#F3D98B" strokeWidth="1.5" />
          </svg>
        </div>

        {/* LIGNE DE SOLEIL / RIVE */}
        <div className="w-full h-[1px] bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent opacity-80" />

        {/* REFLET DE LA LAGUNE ÉBRIÉ */}
        <div className="w-full h-6 overflow-hidden relative opacity-15 pointer-events-none scale-y-[-1] blur-[0.5px]">
          <div className="w-full h-full bg-gradient-to-b from-[#D4AF37] via-transparent to-transparent" />
        </div>
      </div>

      {/* --- 3. BAS : BARRE ET CURSEUR SYNCHRONISÉS (0% -> 100%) --- */}
      <div className="w-full pb-8 sm:pb-12 px-4 sm:px-6 flex flex-col items-center relative z-20">
        {/* Conteneur de Route sécurisé */}
        <div className="relative w-full max-w-md h-3 bg-[#070C16] border border-[#D4AF37]/30 rounded-full overflow-hidden flex items-center shadow-inner">
          {/* Ligne dorée qui se remplit de 0% à 100% */}
          <div
            className="absolute left-0 top-0 bottom-0 bg-gradient-to-r from-[#785F14] via-[#D4AF37] to-[#F3D98B] rounded-full transition-all duration-75 ease-linear"
            style={{ width: `${displayPercent}%` }}
          />

          {/* Curseur lumineux + comète parfaitement aligné sur displayPercent */}
          <div
            className="absolute top-1/2 pointer-events-none flex items-center justify-end transition-all duration-75 ease-linear"
            style={{
              left: `${displayPercent}%`,
              transform: `translate3d(calc(-100% * (${displayPercent} / 100)), -50%, 0)`
            }}
          >
            <div
              className="w-10 h-2 rounded-full shrink-0"
              style={{
                background: 'linear-gradient(90deg, transparent 0%, rgba(212, 175, 55, 0.2) 40%, rgba(243, 217, 139, 0.95) 100%)'
              }}
            />
            <div className="w-3.5 h-3.5 rounded-full bg-[#FFFFFF] shadow-[0_0_12px_#F3D98B] border border-[#F3D98B] shrink-0 -ml-1.5" />
          </div>
        </div>

        {/* --- 4. TEXTE : SLOGAN & POURCENTAGE UNIFIÉ --- */}
        <div className="w-full max-w-md flex items-center justify-between mt-3 px-1">
          <span className="text-xs font-semibold text-[#F3F0E6] tracking-wide flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#F3D98B] animate-pulse" />
            Veille citoyenne en cours
          </span>

          <span className="text-xs font-mono font-bold text-[#F3D98B] tracking-wider bg-[#070B14]/80 px-2 py-0.5 rounded-md border border-[#D4AF37]/30">
            {displayPercent} %
          </span>
        </div>
      </div>
    </div>
  );
};

export default SplashScreen;

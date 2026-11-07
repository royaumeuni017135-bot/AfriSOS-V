import React, { useEffect, useState, useRef } from 'react';

export interface SplashScreenProps {
  ready?: boolean;
  onDone?: () => void;
  progress?: number;
}

const SPLASH_SESSION_KEY = 'afrisos_splash_seen';
const TARGET_DURATION_MS = 3500;

const BRAND_NAME = ['A', 'f', 'r', 'i', 'S', 'O', 'S'];

export const SplashScreen: React.FC<SplashScreenProps> = ({
  ready = false,
  onDone,
  progress: externalProgress
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [displayPercent, setDisplayPercent] = useState<number>(0);
  const [isFadingOut, setIsFadingOut] = useState<boolean>(false);
  const [isEndingZoom, setIsEndingZoom] = useState<boolean>(false);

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
          if (!isReady && currentProgress > 92 && elapsed < 6000) {
            currentProgress = 92;
          }
        } else {
          if (isReady || elapsed >= 6000) {
            currentProgress = 100;
          } else {
            currentProgress = 92;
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

        setIsEndingZoom(true);

        setTimeout(() => {
          setIsFadingOut(true);
          setTimeout(() => {
            try {
              sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
            } catch (_) {}
            if (onDoneRef.current) {
              onDoneRef.current();
            }
          }, 400);
        }, 180);

        return;
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(rafId);
    };
  }, []);

  // Calculs dérivés pour les étapes de l'animation pilotés par displayPercent
  const strokeDashoffset = Math.max(0, 60 * (1 - Math.min(1, displayPercent / 28)));
  const fillOpacity = Math.max(0, Math.min(1, (displayPercent - 18) / 18));
  const shimmerTranslate = displayPercent >= 40 && displayPercent <= 70
    ? ((displayPercent - 40) / 30) * 250 - 50
    : -100;
  const shimmerOpacity = displayPercent >= 40 && displayPercent <= 70 ? 0.75 : 0;
  const sloganOpacity = Math.max(0, Math.min(1, (displayPercent - 45) / 20));
  const letterSpacingClass = 'tracking-[0.1em]';

  return (
    <div
      ref={containerRef}
      role="progressbar"
      aria-valuenow={displayPercent}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label="Initialisation de la plateforme AfriSOS"
      className={`fixed inset-0 w-full h-[100vh] h-[100dvh] max-h-[100dvh] afrisos-dvh afrisos-ios-dvh z-50 flex flex-col justify-between overflow-hidden select-none bg-gradient-to-b from-[#050811] via-[#091122] to-[#0E1B34] text-white transition-opacity duration-400 ease-out ${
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
        @keyframes goldGlowPulse {
          0%, 100% { opacity: 0.45; transform: scale(0.98); }
          50% { opacity: 0.85; transform: scale(1.05); }
        }

        .splash-halo-breathing {
          animation: goldGlowPulse 2.8s ease-in-out infinite;
        }

        @media (prefers-reduced-motion: reduce) {
          .splash-halo-breathing {
            animation: none !important;
            opacity: 0.6 !important;
            transform: none !important;
          }
        }
      `}</style>

      {/* --- 1. HAUT : HALO DOURÉ ET BOUCLIER + NOM LETTRE PAR LETTRE --- */}
      <div className="pt-[18vh] pt-[18dvh] sm:pt-[20vh] sm:pt-[20dvh] flex flex-col items-center justify-center px-4 relative z-20">
        <div
          className={`relative flex flex-col items-center transition-transform duration-300 ease-out ${
            isEndingZoom ? 'scale-105' : 'scale-100'
          }`}
        >
          {/* Halo doré inspirant et respirant */}
          <div
            className="absolute -inset-10 rounded-full pointer-events-none splash-halo-breathing"
            style={{
              background: 'radial-gradient(circle, rgba(243,217,139,0.40) 0%, rgba(212,175,55,0.18) 45%, rgba(212,175,55,0) 72%)'
            }}
          />

          <div className="relative flex flex-col items-center gap-3">
            {/* Emblème Bouclier Doré avec tracé SVG stroke-dashoffset + Reflet Sheen */}
            <div className="relative w-20 h-20 sm:w-22 sm:h-22 rounded-3xl bg-gradient-to-br from-[#F3D98B] via-[#D4AF37] to-[#6E550E] p-1 shadow-2xl flex items-center justify-center overflow-hidden">
              <div className="w-full h-full rounded-[22px] bg-[#050811] flex items-center justify-center relative overflow-hidden">
                {/* SVG Bouclier avec contour animé & remplissage */}
                <svg viewBox="0 0 24 24" className="w-11 h-11 text-[#F3D98B]" fill="none">
                  {/* Contour tracé en stroke */}
                  <path
                    d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3z"
                    stroke="#F3D98B"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray="60"
                    strokeDashoffset={strokeDashoffset}
                    className="transition-all duration-100 ease-out"
                  />
                  {/* Remplissage progressif */}
                  <path
                    d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3z"
                    fill="currentColor"
                    fillOpacity={fillOpacity}
                    className="transition-opacity duration-150 ease-out"
                  />
                  {/* Icône d'urgence interne */}
                  <path
                    d="M13 16h-2v-2h2v2zm0-4h-2V7h2v5z"
                    fill="#050811"
                    opacity={fillOpacity > 0.4 ? 1 : 0}
                  />
                </svg>

                {/* Reflet lumineux de lumière (Sheen traverse une fois) */}
                <div
                  className="absolute top-0 bottom-0 w-10 bg-gradient-to-r from-transparent via-white/80 to-transparent transform -skew-x-20 pointer-events-none"
                  style={{
                    transform: `translateX(${shimmerTranslate}%) skewX(-20deg)`,
                    opacity: shimmerOpacity
                  }}
                />
              </div>
            </div>

            {/* Nom "AfriSOS" lettre par lettre & Slogan */}
            <div className="flex flex-col items-center text-center mt-1">
              <div className={`flex items-center text-3xl sm:text-4xl font-black font-serif text-[#F3D98B] drop-shadow-md ${letterSpacingClass}`}>
                {BRAND_NAME.map((letter, idx) => {
                  const letterThreshold = 18 + idx * 5;
                  const isVisible = displayPercent >= letterThreshold;
                  return (
                    <span
                      key={idx}
                      className={`inline-block transition-all duration-200 ease-out ${
                        isVisible ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-1 scale-90'
                      }`}
                    >
                      {letter}
                    </span>
                  );
                })}
              </div>

              {/* Slogan "SÉCURITÉ · SOLIDARITÉ" en fondu */}
              <span
                className="text-xs sm:text-sm font-sans font-bold tracking-[0.25em] text-[#F3F0E6] uppercase mt-1 transition-opacity duration-300 ease-out"
                style={{ opacity: sloganOpacity }}
              >
                Sécurité · Solidarité
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* --- 2. CENTRE : SILHOUETTE D'ABIDJAN SANS PYRAMIDE (RÉVÉLÉE DE GAUCHE À DROITE EN SYNCHRO PROGRESSION) --- */}
      <div className="relative w-full max-w-lg mx-auto flex-1 flex flex-col justify-end overflow-hidden pb-10 z-10">
        {/* Lueur dorée douce à l'horizon */}
        <div className="absolute bottom-10 inset-x-0 h-20 bg-gradient-to-t from-[#D4AF37]/20 via-[#9A7B1C]/10 to-transparent pointer-events-none" />

        {/* CONTENEUR SYNCHRONISÉ VILLE (DE GAUCHE À DROITE PAR POLYGON / CLIP-PATH) */}
        <div
          className="relative w-full h-[140px] overflow-hidden"
          style={{
            clipPath: `inset(0 ${100 - displayPercent}% 0 0)`
          }}
        >
          <svg viewBox="0 0 360 140" className="w-full h-full" preserveAspectRatio="none">
            <defs>
              <linearGradient id="goldLineGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.4" />
                <stop offset="50%" stopColor="#F3D98B" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#D4AF37" stopOpacity="0.6" />
              </linearGradient>
              <linearGradient id="goldFillGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.3" />
                <stop offset="100%" stopColor="#080F1E" stopOpacity="0.95" />
              </linearGradient>
            </defs>

            {/* Étoiles fixes et discrètes */}
            <circle cx="25" cy="18" r="1" fill="#F3D98B" opacity="0.7" />
            <circle cx="75" cy="12" r="1.2" fill="#FFFFFF" opacity="0.8" />
            <circle cx="140" cy="22" r="1.1" fill="#F3D98B" opacity="0.6" />
            <circle cx="210" cy="14" r="1.3" fill="#F3D98B" opacity="0.8" />
            <circle cx="310" cy="20" r="1" fill="#FFFFFF" opacity="0.7" />

            {/* Silhouette d'Abidjan sans pyramide : Tours administrative Postel/CCIA & Pont à haubans HKB */}
            <path
              d="M 15 120 L 15 75 L 42 75 L 42 120 L 58 120 L 58 38 L 94 38 L 94 120 L 108 120 L 108 50 L 142 50 L 142 120 L 158 120 L 158 32 L 188 32 L 188 120 L 205 120 L 205 60 L 232 60 L 232 120 L 345 120 L 345 140 L 15 140 Z"
              fill="url(#goldFillGrad)"
            />

            {/* Contours dorés très fins */}
            <path
              d="M 15 120 L 15 75 L 42 75 L 42 120 M 58 120 L 58 38 L 94 38 L 94 120 M 108 120 L 108 50 L 142 50 L 142 120 M 158 120 L 158 32 L 188 32 L 188 120 M 205 120 L 205 60 L 232 60 L 232 120 M 325 120 L 325 72 L 345 72 L 345 120"
              fill="none"
              stroke="url(#goldLineGrad)"
              strokeWidth="1.2"
              vectorEffect="non-scaling-stroke"
            />

            {/* Pylône & Haubans du Pont HKB */}
            <path d="M 270 120 L 274 22 L 278 120" fill="none" stroke="#F3D98B" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
            <line x1="274" y1="26" x2="245" y2="105" stroke="#F3D98B" strokeWidth="0.8" opacity="0.75" vectorEffect="non-scaling-stroke" />
            <line x1="274" y1="38" x2="254" y2="105" stroke="#F3D98B" strokeWidth="0.8" opacity="0.75" vectorEffect="non-scaling-stroke" />
            <line x1="274" y1="50" x2="263" y2="105" stroke="#F3D98B" strokeWidth="0.8" opacity="0.75" vectorEffect="non-scaling-stroke" />
            <line x1="274" y1="26" x2="303" y2="105" stroke="#F3D98B" strokeWidth="0.8" opacity="0.75" vectorEffect="non-scaling-stroke" />
            <line x1="274" y1="38" x2="294" y2="105" stroke="#F3D98B" strokeWidth="0.8" opacity="0.75" vectorEffect="non-scaling-stroke" />
            <line x1="274" y1="50" x2="285" y2="105" stroke="#F3D98B" strokeWidth="0.8" opacity="0.75" vectorEffect="non-scaling-stroke" />
            <line x1="235" y1="105" x2="335" y2="105" stroke="#F3D98B" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          </svg>
        </div>

        {/* LIGNE DE SOLEIL / RIVE */}
        <div className="w-full h-[1px] bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent opacity-80" />

        {/* REFLET LAGUNAIRE */}
        <div className="w-full h-5 overflow-hidden relative opacity-15 pointer-events-none scale-y-[-1]">
          <div className="w-full h-full bg-gradient-to-b from-[#D4AF37] via-transparent to-transparent" />
        </div>
      </div>

      {/* --- 3. BAS : BARRE ET CURSEUR SYNCHRONISÉS (0% -> 100%) --- */}
      <div className="w-full pb-8 sm:pb-12 px-4 sm:px-6 flex flex-col items-center relative z-20">
        {/* Conteneur de la ligne fine dorée */}
        <div className="relative w-full max-w-md h-2.5 bg-[#050811] border border-[#D4AF37]/30 rounded-full overflow-hidden flex items-center shadow-inner">
          {/* Ligne dorée se remplissant de 0% à 100% */}
          <div
            className="absolute left-0 top-0 bottom-0 bg-gradient-to-r from-[#6E550E] via-[#D4AF37] to-[#F3D98B] rounded-full"
            style={{ width: `${displayPercent}%` }}
          />

          {/* Curseur avec tête lumineuse parfaitement synchronisé */}
          <div
            className="absolute top-1/2 pointer-events-none flex items-center justify-end"
            style={{
              left: `${displayPercent}%`,
              transform: `translate3d(calc(-100% * (${displayPercent} / 100)), -50%, 0)`
            }}
          >
            <div
              className="w-8 h-2 rounded-full shrink-0"
              style={{
                background: 'linear-gradient(90deg, transparent 0%, rgba(212, 175, 55, 0.25) 40%, rgba(243, 217, 139, 0.95) 100%)'
              }}
            />
            <div className="w-3.5 h-3.5 rounded-full bg-[#FFFFFF] shadow-[0_0_12px_#F3D98B] border border-[#F3D98B] shrink-0 -ml-1.5" />
          </div>
        </div>

        {/* --- 4. TEXTE ET POURCENTAGE PROVENANT DE LA MÊME VALEUR --- */}
        <div className="w-full max-w-md flex items-center justify-between mt-3 px-1">
          <span className="text-xs font-semibold text-[#F3F0E6] tracking-wide flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#F3D98B] animate-pulse" />
            Veille citoyenne en cours
          </span>

          <span className="text-xs font-mono font-bold text-[#F3D98B] tracking-wider bg-[#050811]/80 px-2 py-0.5 rounded-md border border-[#D4AF37]/30">
            {displayPercent} %
          </span>
        </div>
      </div>
    </div>
  );
};

export default SplashScreen;

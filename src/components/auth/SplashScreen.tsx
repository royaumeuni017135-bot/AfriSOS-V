import React, { useEffect, useState, useRef } from 'react';

export interface SplashScreenProps {
  ready?: boolean;
  onDone?: () => void;
  progress?: number;
}

const SPLASH_SESSION_KEY = 'afrisos_splash_seen';

export const SplashScreen: React.FC<SplashScreenProps> = ({
  ready = false,
  onDone,
  progress: externalProgress
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [displayPercent, setDisplayPercent] = useState<number>(0);
  const [isLogoGlowing, setIsLogoGlowing] = useState<boolean>(false);
  const [isFadingOut, setIsFadingOut] = useState<boolean>(false);

  const readyRef = useRef<boolean>(ready);
  readyRef.current = ready;

  const onDoneRef = useRef<(() => void) | undefined>(onDone);
  onDoneRef.current = onDone;

  const externalProgressRef = useRef<number | undefined>(externalProgress);
  externalProgressRef.current = externalProgress;

  useEffect(() => {
    // Calcul de la durée minimale (2.6s au 1er lancement de session, 0.9s ensuite)
    const isFirstLaunch = typeof window !== 'undefined' ? !sessionStorage.getItem(SPLASH_SESSION_KEY) : true;
    const minDuration = isFirstLaunch ? 2600 : 900;

    const startTime = performance.now();
    let completionStartTime: number | null = null;
    let progressAtCompletionStart = 0;
    let completed = false;
    let lastPercentInt = -1;
    let currentProgress = 0;
    let rafId: number;

    const step = (now: number) => {
      if (completed) return;

      const ext = externalProgressRef.current;
      if (ext !== undefined) {
        currentProgress = Math.min(100, Math.max(0, ext));
      } else {
        const elapsed = now - startTime;
        const isReady = readyRef.current;
        const isSafetyTimeout = elapsed >= 10000;

        if (completionStartTime === null) {
          if ((isReady && elapsed >= minDuration) || isSafetyTimeout) {
            completionStartTime = now;
            progressAtCompletionStart = currentProgress;
          } else {
            if (elapsed < minDuration) {
              const t = Math.min(1, elapsed / minDuration);
              // Courbe douce ease-out jusqu'à 90%
              const easeOut = 1 - Math.pow(1 - t, 2.2);
              currentProgress = 90 * easeOut;
            } else {
              // En attente que ready devienne vrai (ou timeout 10s)
              const extraT = Math.min(1, (elapsed - minDuration) / (10000 - minDuration));
              currentProgress = 90 + 4 * extraT;
            }
          }
        }

        if (completionStartTime !== null) {
          const compElapsed = now - completionStartTime;
          const compRatio = Math.min(1, compElapsed / 500); // Rejoint 100% en 500ms
          const easeComp = 1 - Math.pow(1 - compRatio, 2);
          currentProgress = progressAtCompletionStart + (100 - progressAtCompletionStart) * easeComp;
        }
      }

      currentProgress = Math.min(100, Math.max(0, currentProgress));

      // Mise à jour directe de la variable CSS --p pour le rendu GPU (0.0000 à 1.0000)
      const ratio = currentProgress / 100;
      if (containerRef.current) {
        containerRef.current.style.setProperty('--p', ratio.toFixed(4));
      }

      // Mise à jour de l'état React UNIQUEMENT quand l'entier change
      const roundedInt = Math.min(100, Math.floor(currentProgress));
      if (roundedInt !== lastPercentInt) {
        lastPercentInt = roundedInt;
        setDisplayPercent(roundedInt);
      }

      // Arrivée à 100% : illumination logo (300ms) puis fondu (350ms) puis onDone
      if (currentProgress >= 100 && !completed) {
        completed = true;
        setDisplayPercent(100);
        if (containerRef.current) {
          containerRef.current.style.setProperty('--p', '1');
        }

        setIsLogoGlowing(true);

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
        }, 300);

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

      {/* ANIMATIONS CSS REPOUSSEMENT GPU (OPACITY / TRANSFORM ONLY + REDUCED MOTION) */}
      <style>{`
        @keyframes splashBreatheHalo {
          0%, 100% { opacity: 0.6; transform: scale(0.96); }
          50% { opacity: 1; transform: scale(1.06); }
        }
        @keyframes splashPulseLogo {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.08); }
        }
        @keyframes splashParallaxFar {
          0% { transform: translate3d(0, 0, 0); }
          100% { transform: translate3d(-360px, 0, 0); }
        }
        @keyframes splashParallaxMid {
          0% { transform: translate3d(0, 0, 0); }
          100% { transform: translate3d(-360px, 0, 0); }
        }
        @keyframes splashParallaxNear {
          0% { transform: translate3d(0, 0, 0); }
          100% { transform: translate3d(-360px, 0, 0); }
        }
        @keyframes splashTwinkleSlow {
          0%, 100% { opacity: 0.2; }
          50% { opacity: 0.95; }
        }
        @keyframes splashTwinkleFast {
          0%, 100% { opacity: 0.9; }
          50% { opacity: 0.15; }
        }

        .splash-halo-breathe {
          animation: splashBreatheHalo 3s ease-in-out infinite;
          will-change: transform, opacity;
        }
        .splash-logo-pulse {
          animation: splashPulseLogo 0.4s ease-out;
          will-change: transform;
        }
        .splash-layer-far {
          animation: splashParallaxFar 80s linear infinite;
          will-change: transform;
        }
        .splash-layer-mid {
          animation: splashParallaxMid 40s linear infinite;
          will-change: transform;
        }
        .splash-layer-near {
          animation: splashParallaxNear 20s linear infinite;
          will-change: transform;
        }
        .splash-twinkle-s {
          animation: splashTwinkleSlow 2.8s ease-in-out infinite;
          will-change: opacity;
        }
        .splash-twinkle-f {
          animation: splashTwinkleFast 1.8s ease-in-out infinite;
          will-change: opacity;
        }

        @media (prefers-reduced-motion: reduce) {
          .splash-halo-breathe,
          .splash-logo-pulse,
          .splash-layer-far,
          .splash-layer-mid,
          .splash-layer-near,
          .splash-twinkle-s,
          .splash-twinkle-f {
            animation: none !important;
          }
        }
      `}</style>

      {/* --- 1. COMPOSITION HAUT : LOGO AU CENTRE HAUT (28% DE LA HAUTEUR), 2X PLUS GRAND + HALO DOUX --- */}
      <div className="pt-[22vh] sm:pt-[24vh] flex flex-col items-center justify-center px-4 relative z-20">
        <div className="relative flex flex-col items-center">
          {/* Halo doré doux qui respire (opacité 0.6 à 1 sur 3s) */}
          <div
            className="absolute -inset-8 rounded-full bg-gradient-to-r from-[#D4AF37]/35 via-[#F3D98B]/40 to-[#A98720]/30 blur-2xl splash-halo-breathe pointer-events-none"
          />

          <div
            className={`relative flex flex-col items-center gap-2.5 transition-transform duration-300 ${
              isLogoGlowing ? 'splash-logo-pulse filter drop-shadow-[0_0_28px_rgba(243,217,139,0.9)]' : ''
            }`}
          >
            {/* Emblème Bouclier Doré (Agrandie x2) */}
            <div className="w-20 h-20 sm:w-22 sm:h-22 rounded-3xl bg-gradient-to-br from-[#F3D98B] via-[#D4AF37] to-[#785F14] p-1 shadow-2xl flex items-center justify-center">
              <div className="w-full h-full rounded-[22px] bg-[#070B14] flex items-center justify-center">
                <svg viewBox="0 0 24 24" className="w-11 h-11 text-[#F3D98B]" fill="currentColor">
                  <path d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3zm1 14h-2v-2h2v2zm0-4h-2V7h2v5z" />
                </svg>
              </div>
            </div>

            {/* Nom & Ligne de Marque */}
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

      {/* --- 2. CENTRE / FOND : SKYLINE D'ABIDJAN EN 3 PLANS DE PROFONDEUR + SCINTILLEMENTS + REFLET LAGUNE --- */}
      <div className="relative w-full max-w-lg mx-auto flex-1 flex flex-col justify-end overflow-hidden pb-14 z-10">
        
        {/* Lueur dorée douce à l'horizon */}
        <div className="absolute bottom-16 inset-x-0 h-20 bg-gradient-to-t from-[#D4AF37]/20 via-[#A98720]/10 to-transparent pointer-events-none" />

        {/* CONTENEUR PARALLAXE SKYLINE DE 3 PLANS */}
        <div className="relative w-full h-[140px] overflow-hidden">
          
          {/* 25 PETITES ÉTOILES ET FENÊTRES SCINTILLANTES */}
          <svg viewBox="0 0 360 140" className="absolute inset-0 w-full h-full pointer-events-none z-10" preserveAspectRatio="none">
            {/* Étoiles célestes */}
            <circle cx="20" cy="15" r="1.1" fill="#F3D98B" className="splash-twinkle-s" />
            <circle cx="55" cy="22" r="1.3" fill="#F3D98B" className="splash-twinkle-f" />
            <circle cx="88" cy="12" r="1" fill="#FFFFFF" className="splash-twinkle-s" />
            <circle cx="120" cy="28" r="1.4" fill="#F3D98B" className="splash-twinkle-f" />
            <circle cx="165" cy="10" r="1.2" fill="#F3D98B" className="splash-twinkle-s" />
            <circle cx="210" cy="20" r="1.5" fill="#FFFFFF" className="splash-twinkle-f" />
            <circle cx="255" cy="14" r="1.1" fill="#F3D98B" className="splash-twinkle-s" />
            <circle cx="295" cy="26" r="1.3" fill="#F3D98B" className="splash-twinkle-f" />
            <circle cx="340" cy="18" r="1.2" fill="#FFFFFF" className="splash-twinkle-s" />

            {/* Fenêtres des tours d'Abidjan */}
            <rect x="76" y="50" width="1.5" height="2" fill="#F3D98B" className="splash-twinkle-f" />
            <rect x="80" y="62" width="1.5" height="2" fill="#F3D98B" className="splash-twinkle-s" />
            <rect x="92" y="44" width="1.5" height="2" fill="#F3D98B" className="splash-twinkle-f" />
            <rect x="170" y="58" width="1.5" height="2" fill="#F3D98B" className="splash-twinkle-s" />
            <rect x="182" y="40" width="1.5" height="2" fill="#F3D98B" className="splash-twinkle-f" />
            <rect x="188" y="70" width="1.5" height="2" fill="#F3D98B" className="splash-twinkle-s" />
            <rect x="220" y="65" width="1.5" height="2" fill="#F3D98B" className="splash-twinkle-f" />
            <rect x="228" y="78" width="1.5" height="2" fill="#F3D98B" className="splash-twinkle-s" />
            <rect x="270" y="38" width="1" height="1" fill="#F3D98B" className="splash-twinkle-f" />
            <rect x="272" y="52" width="1" height="1" fill="#F3D98B" className="splash-twinkle-s" />
            <rect x="340" y="80" width="1.5" height="2" fill="#F3D98B" className="splash-twinkle-f" />
            <rect x="346" y="90" width="1.5" height="2" fill="#F3D98B" className="splash-twinkle-s" />
            <rect x="120" y="85" width="1.5" height="1.5" fill="#F3D98B" className="splash-twinkle-f" />
            <rect x="138" y="92" width="1.5" height="1.5" fill="#F3D98B" className="splash-twinkle-s" />
            <rect x="148" y="98" width="1.5" height="1.5" fill="#F3D98B" className="splash-twinkle-f" />
            <rect x="26" y="82" width="1.5" height="2" fill="#F3D98B" className="splash-twinkle-s" />
          </svg>

          {/* SVG SKYLINE DÉCOUPE DES 3 PLANS (REPEATED HORIZONTALLY FOR PARALLAX LOOP) */}
          {/* PLAN 1 : Lointain très sombre (Défilement 80s) */}
          <div className="absolute inset-0 flex splash-layer-far opacity-40">
            {[0, 1].map((key) => (
              <svg key={key} viewBox="0 0 360 140" className="w-[360px] h-full shrink-0" preserveAspectRatio="none">
                <path
                  d="M 0 120 L 15 120 L 15 85 L 35 85 L 35 120 L 60 120 L 60 70 L 85 70 L 85 120 L 110 120 L 110 90 L 135 90 L 135 120 L 170 120 L 170 65 L 195 65 L 195 120 L 230 120 L 230 80 L 250 80 L 250 120 L 290 120 L 290 75 L 320 75 L 320 120 L 360 120 L 360 140 L 0 140 Z"
                  fill="#0B1322"
                />
              </svg>
            ))}
          </div>

          {/* PLAN 2 : Milieu doré 40% (Défilement 40s) */}
          <div className="absolute inset-0 flex splash-layer-mid opacity-70">
            {[0, 1].map((key) => (
              <svg key={key} viewBox="0 0 360 140" className="w-[360px] h-full shrink-0" preserveAspectRatio="none">
                <defs>
                  <linearGradient id={`goldMid_${key}`} x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.45" />
                    <stop offset="100%" stopColor="#0D1526" stopOpacity="0.9" />
                  </linearGradient>
                </defs>
                {/* Silhouette Postel, CCIA, Pyramide */}
                <path
                  d="M 20 120 L 20 80 L 40 80 L 40 120 L 70 120 L 70 42 L 98 42 L 98 120 L 105 120 L 130 60 L 155 120 L 165 120 L 165 38 L 192 38 L 192 120 L 210 120 L 210 58 L 235 58 L 235 120 L 330 120 L 330 75 L 350 75 L 350 120 Z"
                  fill={`url(#goldMid_${key})`}
                />
              </svg>
            ))}
          </div>

          {/* PLAN 3 : Premier plan doré fin & Pont HKB (Défilement 20s) */}
          <div className="absolute inset-0 flex splash-layer-near">
            {[0, 1].map((key) => (
              <svg key={key} viewBox="0 0 360 140" className="w-[360px] h-full shrink-0" preserveAspectRatio="none">
                <defs>
                  <linearGradient id={`goldNear_${key}`} x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#F3D98B" stopOpacity="0.9" />
                    <stop offset="60%" stopColor="#D4AF37" stopOpacity="0.5" />
                    <stop offset="100%" stopColor="#070B14" stopOpacity="0" />
                  </linearGradient>
                </defs>

                {/* Contour fin doré des immeubles et du pont */}
                <path
                  d="M 10 120 L 10 90 L 30 90 L 30 120 M 68 120 L 68 35 L 100 35 L 100 120 M 100 120 L 130 52 L 160 120 M 162 120 L 162 30 L 190 30 L 190 120 M 208 120 L 208 50 L 232 50 L 232 120 M 332 120 L 332 68 L 352 68 L 352 120"
                  fill="none"
                  stroke={`url(#goldNear_${key})`}
                  strokeWidth="1.2"
                />

                {/* Pont Alassane Ouattara HKB (Pylône haubané) */}
                <path d="M 264 120 L 268 22 L 272 120" fill="none" stroke="#F3D98B" strokeWidth="1.4" />
                <line x1="268" y1="26" x2="242" y2="105" stroke="#F3D98B" strokeWidth="0.8" opacity="0.8" />
                <line x1="268" y1="38" x2="250" y2="105" stroke="#F3D98B" strokeWidth="0.8" opacity="0.8" />
                <line x1="268" y1="50" x2="258" y2="105" stroke="#F3D98B" strokeWidth="0.8" opacity="0.8" />
                <line x1="268" y1="26" x2="294" y2="105" stroke="#F3D98B" strokeWidth="0.8" opacity="0.8" />
                <line x1="268" y1="38" x2="286" y2="105" stroke="#F3D98B" strokeWidth="0.8" opacity="0.8" />
                <line x1="268" y1="50" x2="278" y2="105" stroke="#F3D98B" strokeWidth="0.8" opacity="0.8" />
                <line x1="235" y1="105" x2="330" y2="105" stroke="#F3D98B" strokeWidth="1.5" />
              </svg>
            ))}
          </div>
        </div>

        {/* LIGNE DE SOLEIL / RIVE */}
        <div className="w-full h-[1px] bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent opacity-80" />

        {/* REFLET DE LA LAGUNE ÉBRIÉ (COPIE INVERSÉE À 12% D'OPACITÉ AVEC DÉGRADÉ) */}
        <div className="w-full h-8 overflow-hidden relative opacity-12 pointer-events-none scale-y-[-1] blur-[0.5px]">
          <div className="w-full h-full bg-gradient-to-b from-[#D4AF37] via-transparent to-transparent" />
        </div>
      </div>

      {/* --- 3. BAS : POINT LUMINEUX DORÉ + TRAÎNÉE EN COMÈTE SUR LA ROUTE (SANS VOITURE) --- */}
      <div className="w-full pb-8 sm:pb-12 px-4 sm:px-6 flex flex-col items-center relative z-20">
        
        {/* Conteneur de Route sécurisé */}
        <div className="relative w-full max-w-md h-8 bg-[#070C16] border-y border-[#D4AF37]/30 rounded-xl overflow-hidden flex items-center shadow-inner">
          
          {/* Fine ligne de route dorée (parcours déjà effectué) */}
          <div
            className="absolute left-0 top-1/2 -translate-y-1/2 h-[2px] bg-gradient-to-r from-[#785F14] via-[#D4AF37] to-[#F3D98B]"
            style={{
              width: '100%',
              transform: 'scaleX(var(--p, 0))',
              transformOrigin: 'left center'
            }}
          />

          {/* POINT LUMINEUX DORÉ + TRAÎNÉE EN COMÈTE EN AVANCE SUR LA ROUTE */}
          <div
            className="absolute left-0 top-1/2 -translate-y-1/2 z-10 pointer-events-none flex items-center justify-end"
            style={{
              width: '100px',
              height: '16px',
              willChange: 'transform',
              transform: 'translate3d(calc(var(--p, 0) * (100% - 20px)), 0, 0)'
            }}
          >
            {/* Traînée de comète en dégradé qui s'effile */}
            <div
              className="w-20 h-2.5 rounded-full"
              style={{
                background: 'linear-gradient(90deg, transparent 0%, rgba(212, 175, 55, 0.2) 40%, rgba(243, 217, 139, 0.95) 100%)'
              }}
            />
            {/* Point lumineux central (Comète) */}
            <div className="w-3.5 h-3.5 rounded-full bg-[#FFFFFF] shadow-[0_0_12px_#F3D98B] border border-[#F3D98B] shrink-0 -ml-2" />
          </div>
        </div>

        {/* --- 4. TEXTE : "VEILLE CITOYENNE EN COURS" & POURCENTAGE MONO (CONTRASTE >= 4.5:1) --- */}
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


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

      // 1. Mise à jour directe de la variable CSS --p pour le rendu GPU (0.0000 à 1.0000)
      const ratio = currentProgress / 100;
      if (containerRef.current) {
        containerRef.current.style.setProperty('--p', ratio.toFixed(4));
      }

      // 2. Mise à jour de l'état React UNIQUEMENT quand l'entier change (anti-re-render inutile)
      const roundedInt = Math.min(100, Math.floor(currentProgress));
      if (roundedInt !== lastPercentInt) {
        lastPercentInt = roundedInt;
        setDisplayPercent(roundedInt);
      }

      // 3. Arrivée à 100% : illumination logo (300ms) puis fondu (350ms) puis onDone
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
      className={`fixed inset-0 z-50 flex flex-col justify-between overflow-hidden select-none bg-gradient-to-b from-[#070B14] to-[#101828] text-white transition-opacity duration-350 ease-out ${
        isFadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        // Valeur initiale de repli si le premier rAF tarde
        ['--p' as string]: '0'
      }}
    >
      <span className="sr-only" aria-live="polite">
        Chargement : {displayPercent}%
      </span>

      {/* STYLES ÉPURÉS & ACCESSIBILITÉ PREFERS-REDUCED-MOTION */}
      <style>{`
        @keyframes splashRoadDash {
          0% { background-position: 0px 0; }
          100% { background-position: -36px 0; }
        }
        @keyframes splashWheelSpin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        @keyframes splashTwinkleA {
          0%, 100% { opacity: 0.35; }
          50% { opacity: 1; }
        }
        @keyframes splashTwinkleB {
          0%, 100% { opacity: 0.9; }
          50% { opacity: 0.25; }
        }
        .splash-road-line {
          animation: splashRoadDash 0.45s linear infinite;
          will-change: transform;
        }
        .splash-wheel-spin {
          animation: splashWheelSpin 0.45s linear infinite;
        }
        .splash-twinkle-1 {
          animation: splashTwinkleA 2.4s ease-in-out infinite;
        }
        .splash-twinkle-2 {
          animation: splashTwinkleB 3.1s ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .splash-road-line,
          .splash-wheel-spin,
          .splash-twinkle-1,
          .splash-twinkle-2 {
            animation: none !important;
          }
        }
      `}</style>

      {/* --- 1. HAUT : LOGO AFRISOS AVEC ILLUMINATION DORÉE À 100% --- */}
      <div className="pt-8 sm:pt-12 flex flex-col items-center justify-center px-4">
        <div
          className={`flex items-center gap-3 transition-all duration-300 ${
            isLogoGlowing ? 'scale-105 filter drop-shadow-[0_0_18px_rgba(243,217,139,0.85)]' : ''
          }`}
        >
          {/* Emblème Bouclier Doré */}
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br from-[#D4AF37] via-[#A98720] to-[#785F14] p-0.5 shadow-md flex items-center justify-center">
            <div className="w-full h-full rounded-[14px] bg-[#070B14] flex items-center justify-center">
              <svg viewBox="0 0 24 24" className="w-6 h-6 text-[#F3D98B]" fill="currentColor">
                <path d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3zm1 14h-2v-2h2v2zm0-4h-2V7h2v5z" />
              </svg>
            </div>
          </div>

          <div className="flex flex-col">
            <span className="text-xl sm:text-2xl font-black font-serif tracking-wider text-[#F3D98B]">
              AfriSOS
            </span>
            <span className="text-[10px] sm:text-[11px] font-sans font-semibold tracking-widest text-[#E5DFD5]/80 uppercase">
              Sécurité • Solidarité
            </span>
          </div>
        </div>
      </div>

      {/* --- 2. CENTRE : SKYLINE STYLISÉE D'ABIDJAN (PLATEAU, PYRAMIDE, PONT, LAGUNE) --- */}
      <div className="relative w-full max-w-lg mx-auto flex-1 flex items-end justify-center px-2 pb-2">
        <svg
          viewBox="0 0 360 140"
          className="w-full h-auto max-h-[170px]"
          preserveAspectRatio="xMidYEnd meet"
        >
          <defs>
            <linearGradient id="skylineGold" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#F3D98B" stopOpacity="0.95" />
              <stop offset="60%" stopColor="#D4AF37" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#785F14" stopOpacity="0.25" />
            </linearGradient>
            <linearGradient id="lagoonFade" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#070B14" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Étoiles & lumières de tour scintillantes (max 8 lumières discrètes) */}
          <circle cx="55" cy="38" r="1.3" fill="#F3D98B" className="splash-twinkle-1" />
          <circle cx="108" cy="22" r="1.3" fill="#F3D98B" className="splash-twinkle-2" />
          <circle cx="130" cy="54" r="1.2" fill="#F3D98B" className="splash-twinkle-1" />
          <circle cx="185" cy="18" r="1.4" fill="#F3D98B" className="splash-twinkle-2" />
          <circle cx="218" cy="32" r="1.2" fill="#F3D98B" className="splash-twinkle-1" />
          <circle cx="270" cy="15" r="1.5" fill="#F3D98B" className="splash-twinkle-2" />
          <circle cx="315" cy="42" r="1.2" fill="#F3D98B" className="splash-twinkle-1" />

          {/* Silhouette stylisée des bâtiments du Plateau */}
          {/* Bâtiments gauche */}
          <path
            d="M 20 110 L 20 72 L 42 72 L 42 62 L 68 62 L 68 110"
            fill="none"
            stroke="url(#skylineGold)"
            strokeWidth="1.2"
          />
          {/* Tour Postel / Grande Tour */}
          <path
            d="M 72 110 L 72 35 L 102 35 L 102 110"
            fill="none"
            stroke="url(#skylineGold)"
            strokeWidth="1.2"
          />
          <line x1="87" y1="35" x2="87" y2="24" stroke="#F3D98B" strokeWidth="1" />

          {/* La Pyramide du Plateau (Édifice triangulaire emblématique d'Abidjan) */}
          <polygon
            points="130,52 158,110 102,110"
            fill="none"
            stroke="url(#skylineGold)"
            strokeWidth="1.2"
          />
          <line x1="130" y1="52" x2="130" y2="110" stroke="url(#skylineGold)" strokeWidth="0.8" opacity="0.6" />
          <line x1="116" y1="80" x2="144" y2="80" stroke="url(#skylineGold)" strokeWidth="0.8" opacity="0.6" />
          <line x1="110" y1="96" x2="150" y2="96" stroke="url(#skylineGold)" strokeWidth="0.8" opacity="0.6" />

          {/* Tour CCIA et Centre des Affaires */}
          <path
            d="M 164 110 L 164 42 L 180 42 L 180 28 L 194 28 L 194 42 L 206 42 L 206 110"
            fill="none"
            stroke="url(#skylineGold)"
            strokeWidth="1.2"
          />
          <line x1="187" y1="28" x2="187" y2="18" stroke="#F3D98B" strokeWidth="1" />

          {/* Tour Administrative */}
          <path
            d="M 212 110 L 212 50 L 236 50 L 236 110"
            fill="none"
            stroke="url(#skylineGold)"
            strokeWidth="1.2"
          />

          {/* Pont Alassane Ouattara (Pylône haubané & tablier) */}
          {/* Pylône central du pont */}
          <path
            d="M 266 110 L 270 20 L 274 110"
            fill="none"
            stroke="url(#skylineGold)"
            strokeWidth="1.3"
          />
          {/* Câbles haubanés rayonnants */}
          <line x1="270" y1="24" x2="245" y2="95" stroke="#F3D98B" strokeWidth="0.8" opacity="0.75" />
          <line x1="270" y1="36" x2="252" y2="95" stroke="#F3D98B" strokeWidth="0.8" opacity="0.75" />
          <line x1="270" y1="48" x2="259" y2="95" stroke="#F3D98B" strokeWidth="0.8" opacity="0.75" />
          <line x1="270" y1="24" x2="295" y2="95" stroke="#F3D98B" strokeWidth="0.8" opacity="0.75" />
          <line x1="270" y1="36" x2="288" y2="95" stroke="#F3D98B" strokeWidth="0.8" opacity="0.75" />
          <line x1="270" y1="48" x2="281" y2="95" stroke="#F3D98B" strokeWidth="0.8" opacity="0.75" />

          {/* Tablier horizontal du pont */}
          <line x1="238" y1="95" x2="335" y2="95" stroke="url(#skylineGold)" strokeWidth="1.5" />

          {/* Immeuble rive droite */}
          <path
            d="M 335 110 L 335 68 L 352 68 L 352 110"
            fill="none"
            stroke="url(#skylineGold)"
            strokeWidth="1.2"
          />

          {/* Ligne de rive / Tablier global */}
          <line x1="10" y1="110" x2="355" y2="110" stroke="#D4AF37" strokeWidth="1.2" opacity="0.85" />

          {/* Reflets dorés sur la lagune Ébrié */}
          <line x1="30" y1="116" x2="100" y2="116" stroke="url(#lagoonFade)" strokeWidth="1" />
          <line x1="115" y1="117" x2="160" y2="117" stroke="url(#lagoonFade)" strokeWidth="1" />
          <line x1="170" y1="118" x2="230" y2="118" stroke="url(#lagoonFade)" strokeWidth="1" />
          <line x1="250" y1="117" x2="310" y2="117" stroke="url(#lagoonFade)" strokeWidth="1" />
          <line x1="45" y1="123" x2="85" y2="123" stroke="url(#lagoonFade)" strokeWidth="0.8" />
          <line x1="175" y1="124" x2="215" y2="124" stroke="url(#lagoonFade)" strokeWidth="0.8" />
          <line x1="260" y1="124" x2="295" y2="124" stroke="url(#lagoonFade)" strokeWidth="0.8" />
        </svg>
      </div>

      {/* --- 3. BAS : ROUTE HORIZONTALE AVEC VOITURE STYLISÉE (PROGRESSION 0% -> 100%) --- */}
      <div className="w-full pb-8 sm:pb-12 px-4 sm:px-6 flex flex-col items-center">
        
        {/* Conteneur de Route sécurisé */}
        <div className="relative w-full max-w-md h-12 bg-[#090D16] border-y border-[#D4AF37]/35 rounded-xl overflow-hidden flex items-center shadow-inner">
          
          {/* Ligne pointillée dorée qui défile */}
          <div
            className="absolute inset-x-0 h-0.5 splash-road-line pointer-events-none"
            style={{
              backgroundImage: 'repeating-linear-gradient(90deg, #F3D98B 0px, #F3D98B 16px, transparent 16px, transparent 32px)',
              backgroundSize: '32px 2px'
            }}
          />

          {/* VÉHICULE : BERLINE NEUTRE STYLISÉE (SANS AUCUNE AMBULANCE NI GYROPHARE) */}
          <div
            className="absolute left-2 z-10 flex items-center pointer-events-none"
            style={{
              width: '96px',
              height: '32px',
              willChange: 'transform',
              // Glissement matériel fluide le long de la route basé sur --p
              transform: 'translate3d(calc(var(--p, 0) * (100% + (100% * 0) - 96px + (100vw - 100vw))), 0, 0)',
              // Pour la largeur du conteneur parent (calc exact sur la route)
              left: '0px',
              transformOrigin: 'left center'
            }}
          >
            {/* Déplacement calculé sur la largeur de la piste (max-w-md - 96px) */}
            <div
              className="relative w-24 h-8 flex items-center"
              style={{
                transform: 'translate3d(calc(var(--p, 0) * (100% * 0.0 + (100% - 96px))), 0, 0)'
              }}
            >
              {/* Note: le conteneur ci-dessus exploite le style dynamique direct via containerRef --p */}
            </div>
          </div>

          {/* Véhicule Berline avec binding dynamique CSS */}
          <div
            className="absolute left-0 z-10 pointer-events-none"
            style={{
              willChange: 'transform',
              transform: 'translate3d(calc(var(--p, 0) * (calc(100% - 96px))), 0, 0)'
            }}
          >
            <div className="relative w-24 h-8 flex items-center">
              {/* Faisceau doux des deux phares avant (#F3D98B) */}
              <div
                className="absolute right-[-44px] top-1/2 -translate-y-1/2 w-12 h-6 pointer-events-none"
                style={{
                  background: 'linear-gradient(90deg, rgba(243, 217, 139, 0.45) 0%, rgba(243, 217, 139, 0) 100%)',
                  clipPath: 'polygon(0% 40%, 100% 0%, 100% 100%, 0% 60%)'
                }}
              />

              {/* Silhouette Vectorielle Berline Neutre Or */}
              <svg viewBox="0 0 120 40" className="w-24 h-8">
                <defs>
                  <linearGradient id="carBodyGold" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#F3D98B" />
                    <stop offset="60%" stopColor="#D4AF37" />
                    <stop offset="100%" stopColor="#8A6A12" />
                  </linearGradient>
                </defs>

                {/* Carrosserie Berline Stylisée */}
                <path
                  d="M 8 26 C 10 26 12 18 24 16 L 40 16 L 56 8 L 86 8 L 102 18 L 114 20 C 117 21 118 24 116 26 L 8 26 Z"
                  fill="url(#carBodyGold)"
                  stroke="#F3D98B"
                  strokeWidth="0.8"
                />

                {/* Vitres Sombres Teintées */}
                <path
                  d="M 43 15 L 56 10 L 70 10 L 70 15 Z"
                  fill="#0B0F19"
                  stroke="#D4AF37"
                  strokeWidth="0.5"
                />
                <path
                  d="M 73 10 L 85 10 L 98 17 L 73 17 Z"
                  fill="#0B0F19"
                  stroke="#D4AF37"
                  strokeWidth="0.5"
                />

                {/* Phares chauds avant (#F3D98B) */}
                <path d="M 113 20 L 116 21 L 115 24 L 112 23 Z" fill="#F3D98B" />

                {/* Phare arrière rouge sobre */}
                <rect x="8" y="21" width="3" height="3" rx="0.5" fill="#EF4444" opacity="0.9" />

                {/* Roue Arrière */}
                <g transform="translate(28, 26)">
                  <circle cx="0" cy="0" r="7" fill="#070B14" stroke="#D4AF37" strokeWidth="1.2" />
                  <g className="splash-wheel-spin">
                    <line x1="-5" y1="0" x2="5" y2="0" stroke="#F3D98B" strokeWidth="0.8" />
                    <line x1="0" y1="-5" x2="0" y2="5" stroke="#F3D98B" strokeWidth="0.8" />
                  </g>
                </g>

                {/* Roue Avant */}
                <g transform="translate(92, 26)">
                  <circle cx="0" cy="0" r="7" fill="#070B14" stroke="#D4AF37" strokeWidth="1.2" />
                  <g className="splash-wheel-spin">
                    <line x1="-5" y1="0" x2="5" y2="0" stroke="#F3D98B" strokeWidth="0.8" />
                    <line x1="0" y1="-5" x2="0" y2="5" stroke="#F3D98B" strokeWidth="0.8" />
                  </g>
                </g>
              </svg>
            </div>
          </div>
        </div>

        {/* Barre de progression fine et synchronisée (GPU compositeur scaleX) */}
        <div className="w-full max-w-md h-1 bg-[#1A2234] rounded-full overflow-hidden mt-3">
          <div
            className="h-full w-full bg-gradient-to-r from-[#8A6A12] via-[#D4AF37] to-[#F3D98B] rounded-full"
            style={{
              transform: 'scaleX(var(--p, 0))',
              transformOrigin: 'left center'
            }}
          />
        </div>

        {/* Informations sous la route : "Veille citoyenne en cours" & Compteur "NN %" */}
        <div className="w-full max-w-md flex items-center justify-between mt-2.5 px-1">
          <span className="text-xs font-medium text-[#E5DFD5] tracking-wide flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#F3D98B] animate-pulse" />
            Veille citoyenne en cours
          </span>

          <span className="text-xs font-mono font-bold text-[#F3D98B] tracking-wider">
            {displayPercent} %
          </span>
        </div>
      </div>
    </div>
  );
};

export default SplashScreen;

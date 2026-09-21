import React, { useState, useEffect } from 'react';

export const SessionLoadingScreen: React.FC = () => {
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof document !== 'undefined') {
      return document.documentElement.classList.contains('dark');
    }
    return false;
  });

  const [isOnline, setIsOnline] = useState<boolean>(() => {
    return typeof navigator !== 'undefined' ? navigator.onLine : true;
  });

  useEffect(() => {
    const checkTheme = () => {
      if (typeof document !== 'undefined') {
        const dark = document.documentElement.classList.contains('dark');
        setIsDark(dark);
      }
    };
    checkTheme();

    const observer = new MutationObserver(checkTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class']
    });

    let mediaListener: (() => void) | null = null;
    if (typeof window !== 'undefined' && window.matchMedia) {
      const media = window.matchMedia('(prefers-color-scheme: dark)');
      mediaListener = () => checkTheme();
      media.addEventListener('change', mediaListener);
    }

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      observer.disconnect();
      if (mediaListener && typeof window !== 'undefined' && window.matchMedia) {
        window.matchMedia('(prefers-color-scheme: dark)').removeEventListener('change', mediaListener);
      }
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return (
    <div 
      className={`fixed inset-0 z-[9999] h-[100dvh] w-full flex flex-col justify-between p-4 sm:p-6 text-center select-none transition-colors duration-500 overflow-hidden ${
        isDark ? 'text-[#FFFFFF]' : 'text-[#171513]'
      }`}
      style={{
        backgroundColor: isDark ? '#050505' : '#FBF9F4',
      }}
      aria-live="polite"
      aria-busy="true"
    >
      {/* =========================================================================
          STYLES DÉDIÉS : SCÈNE VECTORIELLE, AMBULANCE, GYROPHARE, MOTIFS & REDUCED-MOTION
          ========================================================================= */}
      <style>{`
        /* Déplacement continu et traversée de l'ambulance (gauche -> centre -> droite) */
        @keyframes ambulanceDriveAcross {
          0% {
            transform: translateX(-140%);
            opacity: 0;
          }
          4% {
            opacity: 1;
          }
          50% {
            transform: translateX(0%);
            opacity: 1;
          }
          96% {
            opacity: 1;
          }
          100% {
            transform: translateX(140%);
            opacity: 0;
          }
        }

        /* Suspension dynamique réaliste */
        @keyframes ambulanceSuspension {
          0%, 100% { transform: translateY(0px); }
          25% { transform: translateY(-1.8px); }
          50% { transform: translateY(0.5px); }
          75% { transform: translateY(-1.2px); }
        }

        /* Rotation continue des rayons de roues */
        @keyframes wheelSpokeRotation {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }

        /* Défilement continu des bandes blanches / or de la route */
        @keyframes roadFlowAnimation {
          0% { background-position: 0px 0; }
          100% { background-position: -80px 0; }
        }

        /* Défilement de la glissière de sécurité */
        @keyframes guardrailFlowAnimation {
          0% { background-position: 0px 0; }
          100% { background-position: -60px 0; }
        }

        /* Balayage rotatif du radar de veille */
        @keyframes radarScanRotation {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }

        /* Gyrophare d'urgence rouge */
        @keyframes beaconFlashRed {
          0%, 100% { opacity: 0.25; transform: scale(0.9); }
          40% { opacity: 1; transform: scale(1.35); filter: drop-shadow(0 0 10px rgba(239,68,68,0.9)); }
          55% { opacity: 0.15; transform: scale(0.85); }
        }

        /* Gyrophare d'urgence bleu / or */
        @keyframes beaconFlashBlue {
          0%, 100% { opacity: 0.15; transform: scale(0.85); }
          50% { opacity: 0.25; transform: scale(0.9); }
          90% { opacity: 1; transform: scale(1.35); filter: drop-shadow(0 0 10px rgba(59,130,246,0.9)); }
        }

        /* Faisceau lumineux volumétrique des phares avant */
        @keyframes headlightBeamPulse {
          0%, 100% { opacity: 0.85; transform: scaleX(0.98); }
          50% { opacity: 1; transform: scaleX(1.02); }
        }

        /* Défilement parallaxe discret de la silhouette urbaine */
        @keyframes citySilhouetteScroll {
          0% { transform: translateX(0); }
          100% { transform: translateX(-60px); }
        }

        /* Barre de chargement indéterminée (pulse continu) */
        @keyframes indeterminateBarShimmer {
          0% {
            transform: translateX(-100%);
          }
          50% {
            transform: translateX(30%);
          }
          100% {
            transform: translateX(120%);
          }
        }

        /* Pulsation subtile des motifs radar et balises */
        @keyframes subtleRadarPulse {
          0%, 100% { transform: scale(1); opacity: 0.6; }
          50% { transform: scale(1.06); opacity: 1; }
        }

        /* Lignes de vitesse aérodynamiques */
        @keyframes speedLineStreak {
          0% { transform: translateX(60px); opacity: 0; }
          40% { opacity: 0.8; }
          100% { transform: translateX(-100px); opacity: 0; }
        }

        /* Classes d'animation */
        .afrisos-ambulance-traverse {
          animation: ambulanceDriveAcross 5.5s cubic-bezier(0.4, 0, 0.2, 1) infinite;
        }

        .afrisos-ambulance-chassis {
          animation: ambulanceSuspension 0.35s ease-in-out infinite;
        }

        .afrisos-wheel-spin {
          animation: wheelSpokeRotation 0.32s linear infinite;
          transform-origin: center;
        }

        .afrisos-road-flow {
          animation: roadFlowAnimation 0.45s linear infinite;
        }

        .afrisos-guardrail-flow {
          animation: guardrailFlowAnimation 0.7s linear infinite;
        }

        .afrisos-radar-sweep {
          animation: radarScanRotation 4s linear infinite;
          transform-origin: center;
        }

        .afrisos-beacon-red {
          animation: beaconFlashRed 0.5s ease-in-out infinite;
        }

        .afrisos-beacon-blue {
          animation: beaconFlashBlue 0.5s ease-in-out infinite;
        }

        .afrisos-headlight {
          animation: headlightBeamPulse 1.2s ease-in-out infinite;
        }

        .afrisos-skyline-parallax {
          animation: citySilhouetteScroll 8s linear infinite alternate;
        }

        .afrisos-indeterminate-bar {
          animation: indeterminateBarShimmer 1.6s cubic-bezier(0.4, 0, 0.2, 1) infinite;
        }

        .afrisos-pulse-ring {
          animation: subtleRadarPulse 2.8s ease-in-out infinite;
        }

        .afrisos-speedline-1 {
          animation: speedLineStreak 1.4s linear infinite;
        }
        .afrisos-speedline-2 {
          animation: speedLineStreak 1.8s linear 0.4s infinite;
        }
        .afrisos-speedline-3 {
          animation: speedLineStreak 1.2s linear 0.8s infinite;
        }

        /* Respect strict de prefers-reduced-motion */
        @media (prefers-reduced-motion: reduce) {
          .afrisos-ambulance-traverse,
          .afrisos-ambulance-chassis,
          .afrisos-wheel-spin,
          .afrisos-road-flow,
          .afrisos-guardrail-flow,
          .afrisos-radar-sweep,
          .afrisos-skyline-parallax,
          .afrisos-indeterminate-bar,
          .afrisos-pulse-ring,
          .afrisos-speedline-1,
          .afrisos-speedline-2,
          .afrisos-speedline-3 {
            animation: none !important;
          }
          .afrisos-ambulance-traverse {
            transform: translateX(0%) !important;
            opacity: 1 !important;
          }
          .afrisos-beacon-red,
          .afrisos-beacon-blue {
            animation: none !important;
            opacity: 0.85 !important;
          }
          .afrisos-indeterminate-bar {
            width: 100% !important;
            transform: none !important;
          }
        }
      `}</style>

      {/* =========================================================================
          MOTIFS GRAPHIQUES DE FOND SUR TOUTE LA PAGE (NON INTERACTIFS)
          ========================================================================= */}
      {/* 1. Dégradé atmosphérique radial de fond */}
      <div 
        className="absolute inset-0 transition-all duration-500 pointer-events-none"
        style={{
          background: isDark
            ? 'radial-gradient(circle at 50% 30%, #16120A 0%, #0A0805 50%, #050505 100%)'
            : 'radial-gradient(circle at 50% 25%, #FFFDF7 0%, #FAF5EB 40%, #F1E9D7 80%, #E7DDC7 100%)'
        }}
      />

      {/* 2. Grille technique de repères d'urgence en arrière-plan */}
      <div 
        className="absolute inset-0 pointer-events-none opacity-[0.035] dark:opacity-[0.05]"
        style={{
          backgroundImage: `linear-gradient(${isDark ? '#D4AF37' : '#000'} 1px, transparent 1px), linear-gradient(90deg, ${isDark ? '#D4AF37' : '#000'} 1px, transparent 1px)`,
          backgroundSize: '24px 24px'
        }}
      />

      {/* 3. Cercles concentriques et réticules tactiques aux angles */}
      <div className="absolute -top-16 -left-16 w-56 h-56 rounded-full border border-[#D4AF37]/15 pointer-events-none" />
      <div className="absolute -top-8 -left-8 w-40 h-40 rounded-full border border-[#D4AF37]/20 pointer-events-none" />
      <div className="absolute top-12 left-6 w-2 h-2 rounded-full bg-[#D4AF37]/30 pointer-events-none" />

      <div className="absolute -top-20 -right-20 w-64 h-64 rounded-full border border-[#D4AF37]/15 pointer-events-none" />
      <div className="absolute -top-10 -right-10 w-44 h-44 rounded-full border border-[#D4AF37]/20 pointer-events-none" />
      <div className="absolute top-16 right-8 w-2 h-2 rounded-full bg-red-500/30 pointer-events-none" />

      <div className="absolute -bottom-16 -left-16 w-52 h-52 rounded-full border border-[#D4AF37]/10 pointer-events-none" />
      <div className="absolute -bottom-20 -right-20 w-60 h-60 rounded-full border border-[#D4AF37]/10 pointer-events-none" />

      {/* 4. Halo lumineux doré supérieur */}
      <div 
        className="absolute -top-28 left-1/2 -translate-x-1/2 w-[340px] sm:w-[520px] h-[220px] rounded-full blur-3xl pointer-events-none opacity-25 dark:opacity-35"
        style={{
          background: 'radial-gradient(circle, #D4AF37 0%, #EF4444 35%, transparent 70%)'
        }}
      />

      {/* =========================================================================
          ① ZONE SUPÉRIEURE : MOTIFS DE VEILLE & RADAR VISUEL DISCRET
          ========================================================================= */}
      <div className="relative z-10 w-full max-w-md mx-auto pt-2 sm:pt-3 flex flex-col items-center space-y-2 pointer-events-none">
        
        {/* Signalétique officielle discrète de veille */}
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#D4AF37]/35 bg-[#D4AF37]/10 dark:bg-[#D4AF37]/15 backdrop-blur-md shadow-xs">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-red-600" />
          </span>
          <span className="text-[10px] sm:text-[11px] font-mono font-black tracking-widest text-[#A98720] dark:text-[#D4AF37] uppercase">
            SERVICES DE SECOURS D'URGENCE & MOBILITÉ
          </span>
        </div>

        {/* Console de veille avec Radar graphique épuré */}
        <div className="w-full flex items-center justify-between px-3 py-1.5 text-[10px] font-mono text-gray-500 dark:text-gray-400">
          
          {/* Motif technique gauche */}
          <div className="flex items-center gap-2 text-left">
            <div className="w-1.5 h-6 rounded-full bg-[#D4AF37]/40" />
            <div className="leading-tight">
              <span className="block font-bold text-gray-700 dark:text-gray-300 tracking-wider">CORRIDOR ACTIF</span>
              <span className="text-[9px] text-[#A98720] dark:text-[#D4AF37]">PRIORITÉ D'INTERVENTION</span>
            </div>
          </div>

          {/* RADAR GRAPHIQUE DISCRET (PUREMENT DÉCORATIF, SANS FAUSSES DONNÉES) */}
          <div 
            className="relative w-10 h-10 rounded-full border border-[#D4AF37]/45 bg-black/30 dark:bg-black/60 flex items-center justify-center overflow-hidden shadow-inner afrisos-pulse-ring"
            aria-hidden="true"
          >
            {/* Cercles concentriques intérieurs */}
            <div className="absolute inset-0 rounded-full border border-[#D4AF37]/25 scale-75" />
            <div className="absolute inset-0 rounded-full border border-[#D4AF37]/15 scale-50" />
            <div className="absolute inset-0 rounded-full border border-[#D4AF37]/10 scale-25" />

            {/* Réticule en croix */}
            <div className="absolute inset-x-0 top-1/2 h-[1px] bg-[#D4AF37]/20 -translate-y-1/2" />
            <div className="absolute inset-y-0 left-1/2 w-[1px] bg-[#D4AF37]/20 -translate-x-1/2" />

            {/* Faisceau rotatif de balayage */}
            <svg className="afrisos-radar-sweep absolute inset-0 w-full h-full" viewBox="0 0 40 40">
              <defs>
                <linearGradient id="radarSweepGradient" x1="20" y1="20" x2="38" y2="12">
                  <stop offset="0%" stopColor="rgba(212, 175, 55, 0.45)" />
                  <stop offset="100%" stopColor="rgba(212, 175, 55, 0.0)" />
                </linearGradient>
              </defs>
              <polygon points="20,20 38,10 38,22" fill="url(#radarSweepGradient)" />
              <line x1="20" y1="20" x2="38" y2="20" stroke="#D4AF37" strokeWidth="1.2" strokeLinecap="round" />
            </svg>

            {/* 2 points d'impulsion purement abstraits */}
            <span className="absolute top-2.5 right-2.5 w-1 h-1 rounded-full bg-red-500 animate-ping opacity-75" />
            <span className="absolute bottom-2.5 left-3 w-1 h-1 rounded-full bg-[#D4AF37]/80" />
            <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37] shadow-[0_0_5px_#D4AF37]" />
          </div>

          {/* Motif technique droit */}
          <div className="flex items-center gap-2 text-right justify-end">
            <div className="leading-tight">
              <span className="block font-bold text-gray-700 dark:text-gray-300 tracking-wider">VIGILANCE SOS</span>
              <span className="text-[9px] text-[#A98720] dark:text-[#D4AF37]">RÉPONSE RAPIDE</span>
            </div>
            <div className="w-1.5 h-6 rounded-full bg-red-500/40" />
          </div>

        </div>

      </div>

      {/* =========================================================================
          ② ZONE CENTRALE : TRAJECTOIRE D'INTERVENTION, AMBULANCE RÉALISTE & ROUTE
          ========================================================================= */}
      <div className="relative z-10 w-full max-w-md mx-auto my-auto py-2 sm:py-3 flex flex-col items-center">
        
        {/* Trajectoire d'intervention stylisée inspirée d'un trajet GPS (PUREMENT GRAPHIQUE) */}
        <div className="w-full px-2 mb-1.5 pointer-events-none opacity-45 dark:opacity-60" aria-hidden="true">
          <svg className="w-full h-8 sm:h-9" viewBox="0 0 360 36" fill="none" preserveAspectRatio="none">
            {/* Chemin de guidage ondulé */}
            <path 
              d="M 10 28 Q 70 8, 130 20 T 250 14 T 350 24" 
              stroke="#D4AF37" 
              strokeWidth="2" 
              strokeDasharray="5 4" 
              strokeLinecap="round"
            />
            {/* Ligne d'aura plus douce */}
            <path 
              d="M 10 28 Q 70 8, 130 20 T 250 14 T 350 24" 
              stroke="rgba(212, 175, 55, 0.25)" 
              strokeWidth="6" 
              strokeLinecap="round"
            />
            {/* Points d'étape abstraits */}
            <circle cx="15" cy="28" r="3.5" fill="#D4AF37" />
            <circle cx="130" cy="20" r="3" fill="#D4AF37" />
            <circle cx="250" cy="14" r="3.5" fill="#EF4444" className="animate-pulse" />
            <circle cx="345" cy="24" r="3" fill="#D4AF37" />
          </svg>
        </div>

        {/* Scène cinématique complète */}
        <div 
          className={`w-full rounded-3xl overflow-hidden border backdrop-blur-md transition-all shadow-xl relative flex flex-col items-center ${
            isDark 
              ? 'bg-gradient-to-b from-[#0E0C08] via-[#090806] to-[#040404] border-[#D4AF37]/35 shadow-[0_12px_40px_-8px_rgba(212,175,55,0.25)]' 
              : 'bg-gradient-to-b from-[#FFFDF8] via-[#FAF6EE] to-[#F1E9D7] border-[#D4AF37]/45 shadow-[0_12px_40px_-8px_rgba(212,175,55,0.18)]'
          }`}
        >
          {/* Bandeau supérieur de la scène : corridor d'urgence */}
          <div className="w-full px-4 py-1.5 border-b border-gray-800/40 dark:border-gray-800/80 light:border-[#E5E0D5] flex items-center justify-between bg-black/10 dark:bg-black/30">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              <span className="text-[10px] font-black uppercase tracking-wider text-gray-800 dark:text-gray-200 font-mono">
                INTERVENTION D'URGENCE
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[9px] font-mono text-[#A98720] dark:text-[#D4AF37] font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37] animate-ping" />
              <span>MOBILITÉ ACTIVE</span>
            </div>
          </div>

          {/* ARÈNE VISUELLE : AMBULANCE VECTORIELLE RÉALISTE EN TRAVERSÉE */}
          <div className="relative w-full h-[155px] sm:h-[170px] overflow-hidden flex flex-col justify-end">
            
            {/* 1. Silhouette urbaine discrète d'arrière-plan avec défilement subtil */}
            <div className="afrisos-skyline-parallax absolute top-2 left-0 right-0 h-16 pointer-events-none opacity-20 dark:opacity-25 flex items-end" aria-hidden="true">
              <svg className="w-[560px] h-full" viewBox="0 0 560 60" fill="currentColor">
                <rect x="10" y="24" width="18" height="36" />
                <rect x="34" y="14" width="24" height="46" />
                <rect x="64" y="28" width="18" height="32" />
                <rect x="88" y="10" width="32" height="50" />
                <rect x="126" y="22" width="22" height="38" />
                <rect x="154" y="8" width="34" height="52" />
                <rect x="194" y="26" width="20" height="34" />
                <rect x="220" y="12" width="30" height="48" />
                <rect x="256" y="28" width="18" height="32" />
                <rect x="280" y="16" width="32" height="44" />
                <rect x="318" y="24" width="22" height="36" />
                <rect x="346" y="10" width="36" height="50" />
                <rect x="388" y="20" width="24" height="40" />
                <rect x="418" y="14" width="30" height="46" />
                <rect x="454" y="26" width="22" height="34" />
                <rect x="482" y="8" width="34" height="52" />
                <rect x="522" y="22" width="26" height="38" />
              </svg>
            </div>

            {/* 2. Lignes de vitesse aérodynamiques d'arrière-plan */}
            <div className="absolute top-10 left-0 right-0 h-12 pointer-events-none overflow-hidden" aria-hidden="true">
              <div className="afrisos-speedline-1 absolute top-2 right-12 w-24 h-[1.5px] bg-gradient-to-l from-[#D4AF37]/70 to-transparent rounded-full" />
              <div className="afrisos-speedline-2 absolute top-6 right-24 w-32 h-[1px] bg-gradient-to-l from-red-500/60 to-transparent rounded-full" />
              <div className="afrisos-speedline-3 absolute top-9 right-8 w-20 h-[1px] bg-gradient-to-l from-[#D4AF37]/50 to-transparent rounded-full" />
            </div>

            {/* 3. Glissière de sécurité d'arrière-plan défilant */}
            <div 
              className="afrisos-guardrail-flow absolute bottom-[36px] left-0 right-0 h-[8px] pointer-events-none opacity-40 dark:opacity-50"
              style={{
                backgroundImage: 'repeating-linear-gradient(90deg, #888 0px, #888 2px, transparent 2px, transparent 28px)',
                backgroundSize: '28px 8px',
                borderBottom: '1px solid #666'
              }}
              aria-hidden="true"
            />

            {/* 4. CONTENEUR EN MOUVEMENT : TRAVERSÉE DE L'AMBULANCE */}
            <div className="afrisos-ambulance-traverse relative z-20 w-full flex items-end pl-2 sm:pl-4 pb-[18px]">
              
              {/* Châssis vibrant avec suspension réaliste */}
              <div className="afrisos-ambulance-chassis relative flex items-end">
                
                {/* GRAND FAISCEAU LUMINEUX DES PHARES AVANT PROJETÉ SUR LA CHAUSSÉE */}
                <div 
                  className="afrisos-headlight absolute left-[150px] bottom-[3px] w-[190px] sm:w-[240px] h-[52px] pointer-events-none z-10"
                  style={{
                    background: 'linear-gradient(90deg, rgba(255,255,255,0.95) 0%, rgba(245,208,97,0.55) 30%, rgba(212,175,55,0.2) 75%, transparent 100%)',
                    clipPath: 'polygon(0% 40%, 100% 0%, 100% 100%, 0% 70%)',
                    filter: 'drop-shadow(0 0 12px rgba(245,208,97,0.7))'
                  }}
                  aria-hidden="true"
                />

                {/* Sillage de vitesse et traînées lumineuses à l'arrière */}
                <div className="absolute -left-12 bottom-3 flex flex-col gap-1.5 opacity-70 pointer-events-none" aria-hidden="true">
                  <div className="w-10 h-[1.5px] rounded-full bg-gradient-to-l from-red-500 to-transparent" />
                  <div className="w-14 h-[1.5px] rounded-full bg-gradient-to-l from-[#D4AF37] to-transparent" />
                  <div className="w-8 h-[1.5px] rounded-full bg-gradient-to-l from-red-500/80 to-transparent" />
                </div>

                {/* DESSIN VECTORIEL HAUTE DÉFINITION D'UNE AMBULANCE RÉALISTE */}
                <div className="relative w-[164px] sm:w-[182px] h-[78px] sm:h-[86px] drop-shadow-xl" role="img" aria-label="Ambulance d'intervention AfriSOS">
                  <svg className="w-full h-full" viewBox="0 0 190 90" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <defs>
                      {/* Carrosserie blanche nacrée avec volume réaliste */}
                      <linearGradient id="ambBodyGrad" x1="0" y1="0" x2="0" y2="100%">
                        <stop offset="0%" stopColor="#FFFFFF" />
                        <stop offset="55%" stopColor="#F8FAFC" />
                        <stop offset="85%" stopColor="#E2E8F0" />
                        <stop offset="100%" stopColor="#CBD5E1" />
                      </linearGradient>

                      {/* Vitres fumées avec reflets d'angle */}
                      <linearGradient id="ambGlassGrad" x1="0" y1="0" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#1E293B" />
                        <stop offset="60%" stopColor="#0F172A" />
                        <stop offset="100%" stopColor="#020617" />
                      </linearGradient>

                      {/* Bande or métallique AfriSOS */}
                      <linearGradient id="ambGoldStripe" x1="0" y1="0" x2="100%" y2="0">
                        <stop offset="0%" stopColor="#B48A1E" />
                        <stop offset="35%" stopColor="#F5D061" />
                        <stop offset="70%" stopColor="#D4AF37" />
                        <stop offset="100%" stopColor="#E5BE4A" />
                      </linearGradient>
                    </defs>

                    {/* GYROPHARE SUR LE PAVILLON : RAMPE LUMINEUSE DOUBLE AVEC HALO */}
                    <g transform="translate(80, 5)">
                      {/* Base de la rampe aérodynamique */}
                      <rect x="0" y="5" width="34" height="4" rx="2" fill="#1E293B" stroke="#475569" strokeWidth="0.8" />
                      
                      {/* Balise Gauche (Rouge d'urgence éclatant) */}
                      <ellipse cx="7" cy="4" rx="5" ry="3.5" fill="#EF4444" className="afrisos-beacon-red" />
                      <circle cx="7" cy="4" r="9" fill="rgba(239, 68, 68, 0.45)" className="afrisos-beacon-red" />

                      {/* Balise Droite (Bleu d'urgence éclatant) */}
                      <ellipse cx="27" cy="4" rx="5" ry="3.5" fill="#3B82F6" className="afrisos-beacon-blue" />
                      <circle cx="27" cy="4" r="9" fill="rgba(59, 130, 246, 0.45)" className="afrisos-beacon-blue" />

                      {/* Stroboscope central doré */}
                      <rect x="15" y="3" width="4" height="3" rx="1" fill="#F5D061" />
                    </g>

                    {/* GYROPHARE ARRIÈRE SECONDAIRE */}
                    <rect x="10" y="16" width="3" height="5" rx="1" fill="#EF4444" className="afrisos-beacon-red" />

                    {/* CARROSSERIE PRINCIPALE DU VÉHICULE MÉDICAL */}
                    {/* Profil complet : compartiment sanitaire arrière, cabine avant profilée, capot et calandre */}
                    <path 
                      d="M 8 64 L 8 24 Q 8 18 14 16 L 118 16 Q 124 16 128 22 L 150 36 Q 154 39 162 41 L 176 45 Q 180 47 180 54 L 180 64 Q 180 66 178 66 L 164 66 Q 164 56 150 56 Q 136 56 136 66 L 56 66 Q 56 56 42 56 Q 28 56 28 66 L 10 66 Q 8 66 8 64 Z" 
                      fill="url(#ambBodyGrad)" 
                      stroke="#475569" 
                      strokeWidth="1.3"
                    />

                    {/* VITRAGES TEINTÉS & CABINE */}
                    {/* Pare-brise profilé avant */}
                    <path d="M 129 23 L 148 37 L 126 37 Z" fill="url(#ambGlassGrad)" stroke="#334155" strokeWidth="0.8" />
                    {/* Reflet sur pare-brise */}
                    <line x1="133" y1="26" x2="142" y2="35" stroke="rgba(255,255,255,0.4)" strokeWidth="1.2" strokeLinecap="round" />

                    {/* Vitre latérale conducteur */}
                    <rect x="104" y="23" width="19" height="13" rx="2" fill="url(#ambGlassGrad)" stroke="#334155" strokeWidth="0.8" />
                    {/* Silhouette du secouriste au volant */}
                    <circle cx="113" cy="29" r="3" fill="#E2E8F0" opacity="0.85" />

                    {/* Vitres médicales du compartiment sanitaire */}
                    <rect x="24" y="23" width="34" height="13" rx="2" fill="url(#ambGlassGrad)" stroke="#334155" strokeWidth="0.8" />
                    <rect x="64" y="23" width="34" height="13" rx="2" fill="url(#ambGlassGrad)" stroke="#334155" strokeWidth="0.8" />

                    {/* DÉCOUPES ET LIGNES DE PORTIÈRES */}
                    {/* Portière avant */}
                    <line x1="100" y1="21" x2="100" y2="65" stroke="#94A3B8" strokeWidth="0.9" />
                    {/* Poignée de portière avant */}
                    <rect x="103" y="44" width="5" height="1.8" rx="0.9" fill="#1E293B" />

                    {/* Porte latérale coulissante du compartiment médical */}
                    <line x1="60" y1="21" x2="60" y2="65" stroke="#94A3B8" strokeWidth="0.9" />
                    <line x1="20" y1="21" x2="20" y2="65" stroke="#94A3B8" strokeWidth="0.9" />
                    {/* Rail de porte coulissante */}
                    <line x1="22" y1="46" x2="58" y2="46" stroke="#64748B" strokeWidth="0.8" />
                    {/* Poignée de porte latérale */}
                    <rect x="53" y="43" width="5" height="1.8" rx="0.9" fill="#1E293B" />

                    {/* RÉTROVISEUR LATÉRAL */}
                    <path d="M 126 38 L 132 37 L 132 42 L 126 41 Z" fill="#1E293B" stroke="#475569" strokeWidth="0.8" />

                    {/* SÉRIGRAPHIE HAUTE VISIBILITÉ (BANDES RÉFLÉCHISSANTES OR AFRISOS & ROUGE SECOURS) */}
                    {/* Bande or métallique continue */}
                    <path d="M 8 42 L 174 46 L 174 50 L 8 46 Z" fill="url(#ambGoldStripe)" />
                    {/* Bande rouge vif à chevrons */}
                    <path d="M 8 47 L 176 51 L 176 55 L 8 51 Z" fill="#DC2626" />
                    
                    {/* Chevrons réfléchissants jaunes sur la bande rouge */}
                    <polygon points="12,48 15,48.5 13,50 10,49.5" fill="#FEF08A" />
                    <polygon points="22,49 25,49.5 23,51 20,50.5" fill="#FEF08A" />
                    <polygon points="32,50 35,50.5 33,52 30,51.5" fill="#FEF08A" />

                    {/* Inscription latérale claire "AMBULANCE" */}
                    <text x="60" y="44" fill="#0F172A" fontSize="6.5" fontWeight="900" fontFamily="sans-serif" letterSpacing="1">
                      AMBULANCE
                    </text>

                    {/* ÉTOILE DE VIE MÉDICALE (CROIX BLEUE / ROUGE À 6 BRANCHES) */}
                    <g transform="translate(36, 40) scale(0.75)">
                      <circle cx="0" cy="0" r="8" fill="#DC2626" />
                      {/* Croix médicale */}
                      <rect x="-2" y="-6" width="4" height="12" rx="0.8" fill="#FFFFFF" />
                      <rect x="-6" y="-2" width="12" height="4" rx="0.8" fill="#FFFFFF" />
                      <circle cx="0" cy="0" r="2" fill="#F5D061" />
                    </g>

                    {/* FEU AVANT PRINCIPAL (Bloc optique LED allumé avec projecteur) */}
                    <rect x="174" y="48" width="6" height="6" rx="1.5" fill="#FEF08A" stroke="#EAB308" strokeWidth="0.9" />
                    <circle cx="177" cy="51" r="2.2" fill="#FFFFFF" />

                    {/* FEU ARRIÈRE HAUTE INTENSITÉ (Feu stop rouge) */}
                    <rect x="8" y="32" width="3" height="10" rx="1" fill="#EF4444" />
                    <rect x="8" y="44" width="3" height="4" rx="0.8" fill="#F59E0B" />

                    {/* PARE-CHOCS AVANT ET ARRIÈRE RENFORCÉS */}
                    <rect x="172" y="58" width="9" height="7" rx="2" fill="#1E293B" stroke="#475569" strokeWidth="0.8" />
                    <rect x="7" y="58" width="7" height="7" rx="2" fill="#1E293B" stroke="#475569" strokeWidth="0.8" />

                    {/* ROUES RÉALISTES AVEC JANTES DORÉES EN ROTATION ACTIVE */}
                    {/* Roue Arrière */}
                    <g transform="translate(42, 66)">
                      {/* Pneu extérieur sculpté */}
                      <circle cx="0" cy="0" r="12" fill="#0F172A" stroke="#334155" strokeWidth="2" />
                      <circle cx="0" cy="0" r="8" fill="#1E293B" />
                      {/* Jante multi-branches dorée rotative */}
                      <g className="afrisos-wheel-spin">
                        <line x1="-7" y1="0" x2="7" y2="0" stroke="#D4AF37" strokeWidth="1.8" strokeLinecap="round" />
                        <line x1="0" y1="-7" x2="0" y2="7" stroke="#D4AF37" strokeWidth="1.8" strokeLinecap="round" />
                        <line x1="-5" y1="-5" x2="5" y2="5" stroke="#F5D061" strokeWidth="1.4" strokeLinecap="round" />
                        <line x1="-5" y1="5" x2="5" y2="-5" stroke="#F5D061" strokeWidth="1.4" strokeLinecap="round" />
                        <circle cx="0" cy="0" r="2.8" fill="#D4AF37" stroke="#92400E" strokeWidth="0.6" />
                      </g>
                    </g>

                    {/* Roue Avant */}
                    <g transform="translate(150, 66)">
                      {/* Pneu extérieur sculpté */}
                      <circle cx="0" cy="0" r="12" fill="#0F172A" stroke="#334155" strokeWidth="2" />
                      <circle cx="0" cy="0" r="8" fill="#1E293B" />
                      {/* Jante multi-branches dorée rotative */}
                      <g className="afrisos-wheel-spin">
                        <line x1="-7" y1="0" x2="7" y2="0" stroke="#D4AF37" strokeWidth="1.8" strokeLinecap="round" />
                        <line x1="0" y1="-7" x2="0" y2="7" stroke="#D4AF37" strokeWidth="1.8" strokeLinecap="round" />
                        <line x1="-5" y1="-5" x2="5" y2="5" stroke="#F5D061" strokeWidth="1.4" strokeLinecap="round" />
                        <line x1="-5" y1="5" x2="5" y2="-5" stroke="#F5D061" strokeWidth="1.4" strokeLinecap="round" />
                        <circle cx="0" cy="0" r="2.8" fill="#D4AF37" stroke="#92400E" strokeWidth="0.6" />
                      </g>
                    </g>
                  </svg>
                </div>

              </div>

            </div>

            {/* 5. ROUTE VECTORIELLE RÉALISTE SOUS L'AMBULANCE */}
            <div 
              className="relative z-10 w-full h-[34px] bg-gradient-to-b from-[#18181B] via-[#09090B] to-[#000000] border-t-2 border-[#D4AF37]/70 overflow-hidden flex flex-col justify-center"
              aria-hidden="true"
            >
              {/* Reflet lumineux des phares sur le bitume */}
              <div 
                className="absolute left-[140px] top-0 bottom-0 w-[180px] pointer-events-none opacity-45"
                style={{
                  background: 'radial-gradient(ellipse at 30% 50%, rgba(245,208,97,0.55) 0%, transparent 80%)'
                }}
              />

              {/* Reflet d'urgence rouge du gyrophare sur la route */}
              <div 
                className="afrisos-beacon-red absolute left-[60px] top-0 bottom-0 w-[80px] pointer-events-none opacity-35"
                style={{
                  background: 'radial-gradient(ellipse at 50% 50%, rgba(239,68,68,0.7) 0%, transparent 80%)'
                }}
              />

              {/* Ligne médiane discontinue défilant en continu */}
              <div 
                className="afrisos-road-flow w-full h-[4px]"
                style={{
                  backgroundImage: 'repeating-linear-gradient(90deg, #F5D061 0px, #F5D061 24px, transparent 24px, transparent 54px)',
                  backgroundSize: '54px 4px',
                  boxShadow: '0 0 7px rgba(245, 208, 97, 0.75)'
                }}
              />

              {/* Ligne de rive continue inférieure */}
              <div className="absolute bottom-0.5 left-0 right-0 h-[1.5px] bg-gray-500/50" />
            </div>

          </div>

          {/* Bandeau inférieur de la scène : balisage de sécurité */}
          <div className="w-full px-4 py-1.5 border-t border-gray-800/40 dark:border-gray-800/80 light:border-[#E5E0D5] flex items-center justify-between text-[10px] font-mono text-gray-400 bg-black/15 dark:bg-black/40">
            <span className="flex items-center gap-1.5 font-bold text-[#A98720] dark:text-[#D4AF37]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37]" />
              CORRIDOR D'URGENCE SÉCURISÉ
            </span>
            <span className="font-bold text-gray-600 dark:text-gray-300">
              PRIORITÉ 1
            </span>
          </div>

        </div>

      </div>

      {/* =========================================================================
          ③ ZONE INFÉRIEURE : VÉRIFICATION DE SESSION & ÉTAT RÉSEAU RÉEL
          ========================================================================= */}
      <div className="relative z-10 w-full max-w-md mx-auto pb-2 sm:pb-3 flex flex-col items-center space-y-2.5 pointer-events-none">
        
        {/* Module de vérification de session avec jauge indéterminée élégante */}
        <div 
          className={`w-full p-4 rounded-3xl border backdrop-blur-md transition-all space-y-3 ${
            isDark 
              ? 'bg-[#0A0A0A]/90 border-[#D4AF37]/35 shadow-[0_8px_25px_-6px_rgba(212,175,55,0.25)]' 
              : 'bg-[#FFFDF8]/95 border-[#D4AF37]/40 shadow-[0_8px_25px_-6px_rgba(212,175,55,0.18)]'
          }`}
        >
          {/* Ligne d'état principale : message authentique de session */}
          <div className="flex items-center justify-between text-xs px-0.5">
            <span className="font-bold text-gray-800 dark:text-gray-200 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#D4AF37] animate-ping" />
              <span>Vérification de la session en cours...</span>
            </span>
          </div>

          {/* Jauge de progression INDÉTERMINÉE (AUCUN FAUX POURCENTAGE 0%, 25%, 50%, 100%) */}
          <div className="w-full h-2 rounded-full bg-gray-200 dark:bg-gray-800/80 overflow-hidden relative p-[1px]">
            <div 
              className="afrisos-indeterminate-bar h-full w-1/2 rounded-full"
              style={{
                background: 'linear-gradient(90deg, #A98720 0%, #D4AF37 50%, #F5D061 100%)',
                boxShadow: isDark 
                  ? '0 0 12px rgba(212, 175, 55, 0.7)' 
                  : '0 0 10px rgba(212, 175, 55, 0.5)'
              }}
            />
          </div>

          {/* Statut réseau réel vérifié via navigator.onLine */}
          <div className="flex items-center justify-between pt-0.5 text-[10px] font-mono tracking-wider uppercase font-bold">
            <span className="text-gray-400 dark:text-gray-500">
              RÉSEAU DE SECOURS
            </span>

            <div className="flex items-center gap-1.5">
              {isOnline ? (
                <>
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]" />
                  </span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-black">
                    CONNEXION ACTIVE
                  </span>
                </>
              ) : (
                <>
                  <span className="inline-flex rounded-full h-2 w-2 bg-amber-500 shadow-[0_0_6px_rgba(245,158,11,0.7)]" />
                  <span className="text-amber-500 font-black">
                    MODE HORS-LIGNE
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Mention discrète de souveraineté et secours */}
        <p className="text-[9px] font-mono text-gray-400 dark:text-gray-600 tracking-wider">
          SYSTÈME D'ASSISTANCE D'URGENCE • VEILLE ACTIVE
        </p>

      </div>

    </div>
  );
};

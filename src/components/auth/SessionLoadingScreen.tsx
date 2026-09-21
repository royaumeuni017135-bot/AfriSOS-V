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
        /* Déplacement continu et traversée de l'ambulance (gauche -> centre -> droite) sur 3s */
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

        /* Barre de chargement uniforme, régulière et tranquille sur 3 secondes */
        @keyframes uniformProgressBarFill {
          0% {
            width: 0%;
          }
          100% {
            width: 100%;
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
          animation: ambulanceDriveAcross 3s cubic-bezier(0.35, 0.1, 0.25, 1) infinite;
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

        .afrisos-uniform-progress-bar {
          animation: uniformProgressBarFill 3s linear forwards;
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
          .afrisos-pulse-ring,
          .afrisos-speedline-1,
          .afrisos-speedline-2,
          .afrisos-speedline-3 {
            animation: none !important;
          }
          .afrisos-uniform-progress-bar {
            animation: none !important;
            width: 100% !important;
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
            
            {/* 1. Façades architecturales réalistes et silhouette urbaine détaillée */}
            <div className="afrisos-skyline-parallax absolute top-0 left-0 right-0 h-20 pointer-events-none opacity-85 dark:opacity-75 flex items-end overflow-hidden" aria-hidden="true">
              <svg className="w-[840px] h-full shrink-0" viewBox="0 0 840 80" fill="none" xmlns="http://www.w3.org/2000/svg">
                <defs>
                  {/* Dégradés pour façades réalistes */}
                  <linearGradient id="bldgGrad1" x1="0" y1="0" x2="0" y2="100%">
                    <stop offset="0%" stopColor={isDark ? "#2C2B30" : "#D4CDC5"} />
                    <stop offset="100%" stopColor={isDark ? "#1E1D22" : "#B8AFA5"} />
                  </linearGradient>
                  <linearGradient id="bldgGrad2" x1="0" y1="0" x2="0" y2="100%">
                    <stop offset="0%" stopColor={isDark ? "#3A3428" : "#E2D2BC"} />
                    <stop offset="100%" stopColor={isDark ? "#242018" : "#C4B298"} />
                  </linearGradient>
                  <linearGradient id="bldgGrad3" x1="0" y1="0" x2="0" y2="100%">
                    <stop offset="0%" stopColor={isDark ? "#252B33" : "#C7D3DF"} />
                    <stop offset="100%" stopColor={isDark ? "#171B20" : "#A6B4C4"} />
                  </linearGradient>
                  <linearGradient id="bldgGrad4" x1="0" y1="0" x2="0" y2="100%">
                    <stop offset="0%" stopColor={isDark ? "#382924" : "#DEC0B5"} />
                    <stop offset="100%" stopColor={isDark ? "#231916" : "#BF9C90"} />
                  </linearGradient>
                  <linearGradient id="roofTileGrad" x1="0" y1="0" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#C25E3E" />
                    <stop offset="50%" stopColor="#A34628" />
                    <stop offset="100%" stopColor="#7E311A" />
                  </linearGradient>
                  <linearGradient id="windowLitGrad" x1="0" y1="0" x2="0" y2="100%">
                    <stop offset="0%" stopColor="#FEF08A" />
                    <stop offset="100%" stopColor="#F59E0B" />
                  </linearGradient>
                  <linearGradient id="windowBlueGrad" x1="0" y1="0" x2="0" y2="100%">
                    <stop offset="0%" stopColor="#93C5FD" />
                    <stop offset="100%" stopColor="#3B82F6" />
                  </linearGradient>
                  <linearGradient id="awningStripes" x1="0" y1="0" x2="20" y2="0" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#DC2626" />
                    <stop offset="50%" stopColor="#DC2626" />
                    <stop offset="50.1%" stopColor="#F5D061" />
                    <stop offset="100%" stopColor="#F5D061" />
                  </linearGradient>
                </defs>

                {/* ========================================================
                    BÂTIMENT 1 : Immeuble contemporain 3 niveaux (x=10, w=68)
                    ======================================================== */}
                <g>
                  {/* Corps principal */}
                  <rect x="10" y="16" width="68" height="64" fill="url(#bldgGrad1)" stroke={isDark ? "#4B4852" : "#9C9286"} strokeWidth="0.8" />
                  {/* Acrotère & Toit terrasse avec garde-corps */}
                  <rect x="8" y="14" width="72" height="3" fill={isDark ? "#3E3C45" : "#A89E90"} />
                  <line x1="12" y1="12" x2="76" y2="12" stroke={isDark ? "#63606E" : "#7A7062"} strokeWidth="0.8" />
                  <line x1="20" y1="14" x2="20" y2="12" stroke={isDark ? "#63606E" : "#7A7062"} strokeWidth="0.6" />
                  <line x1="44" y1="14" x2="44" y2="12" stroke={isDark ? "#63606E" : "#7A7062"} strokeWidth="0.6" />
                  <line x1="68" y1="14" x2="68" y2="12" stroke={isDark ? "#63606E" : "#7A7062"} strokeWidth="0.6" />
                  {/* Antenne technique */}
                  <line x1="28" y1="14" x2="28" y2="4" stroke="#D4AF37" strokeWidth="0.8" />
                  <circle cx="28" cy="4" r="1" fill="#EF4444" />

                  {/* Étage 2 : Fenêtres avec volets & éclairage chaud */}
                  <rect x="16" y="22" width="14" height="11" rx="0.5" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />
                  <line x1="23" y1="22" x2="23" y2="33" stroke="#451A03" strokeWidth="0.5" />
                  <line x1="16" y1="27.5" x2="30" y2="27.5" stroke="#451A03" strokeWidth="0.5" />

                  <rect x="37" y="22" width="14" height="11" rx="0.5" fill={isDark ? "#1A1A22" : "#5A6578"} stroke="#334155" strokeWidth="0.5" />
                  <line x1="44" y1="22" x2="44" y2="33" stroke="#334155" strokeWidth="0.5" />

                  <rect x="58" y="22" width="14" height="11" rx="0.5" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />
                  <line x1="65" y1="22" x2="65" y2="33" stroke="#451A03" strokeWidth="0.5" />

                  {/* Étage 1 : Balcon filant & fenêtres */}
                  <rect x="14" y="38" width="60" height="2" fill={isDark ? "#4B4852" : "#9C9286"} />
                  <line x1="14" y1="36" x2="74" y2="36" stroke="#D4AF37" strokeWidth="0.8" />
                  <line x1="24" y1="38" x2="24" y2="36" stroke="#D4AF37" strokeWidth="0.5" />
                  <line x1="44" y1="38" x2="44" y2="36" stroke="#D4AF37" strokeWidth="0.5" />
                  <line x1="64" y1="38" x2="64" y2="36" stroke="#D4AF37" strokeWidth="0.5" />

                  <rect x="18" y="42" width="12" height="11" rx="0.5" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />
                  <rect x="38" y="42" width="12" height="11" rx="0.5" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />
                  <rect x="58" y="42" width="12" height="11" rx="0.5" fill={isDark ? "#1A1A22" : "#5A6578"} stroke="#334155" strokeWidth="0.5" />

                  {/* Rez-de-chaussée : Entrée & Boutique */}
                  <rect x="18" y="58" width="18" height="18" fill="#1E293B" stroke="#D4AF37" strokeWidth="0.6" />
                  <line x1="27" y1="58" x2="27" y2="76" stroke="#D4AF37" strokeWidth="0.5" />
                  <rect x="42" y="60" width="30" height="16" fill={isDark ? "#111827" : "#475569"} stroke="#64748B" strokeWidth="0.6" />
                  <rect x="44" y="62" width="26" height="12" fill="url(#windowLitGrad)" opacity="0.85" />
                </g>

                {/* ========================================================
                    BÂTIMENT 2 : Maison de ville avec toit en tuiles (x=88, w=62)
                    ======================================================== */}
                <g>
                  {/* Toit en pente en tuiles terracotta */}
                  <polygon points="86,24 119,8 152,24" fill="url(#roofTileGrad)" stroke="#5B2312" strokeWidth="0.8" />
                  {/* Lignes de tuiles */}
                  <line x1="94" y1="20" x2="144" y2="20" stroke="#E07A5F" strokeWidth="0.5" opacity="0.6" />
                  <line x1="104" y1="14" x2="134" y2="14" stroke="#E07A5F" strokeWidth="0.5" opacity="0.6" />
                  {/* Façade ocre/terracotta */}
                  <rect x="90" y="24" width="60" height="56" fill="url(#bldgGrad2)" stroke={isDark ? "#4D3D28" : "#B59E7C"} strokeWidth="0.8" />

                  {/* Fenêtres à arc cintré au 1er étage */}
                  <path d="M 98 40 L 98 34 A 6 6 0 0 1 110 34 L 110 40 Z" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.6" />
                  <path d="M 130 40 L 130 34 A 6 6 0 0 1 142 34 L 142 40 Z" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.6" />
                  {/* Volets ouverts décoratifs */}
                  <rect x="94" y="32" width="3.5" height="9" fill="#78350F" rx="0.5" />
                  <rect x="110.5" y="32" width="3.5" height="9" fill="#78350F" rx="0.5" />
                  <rect x="126" y="32" width="3.5" height="9" fill="#78350F" rx="0.5" />
                  <rect x="142.5" y="32" width="3.5" height="9" fill="#78350F" rx="0.5" />

                  {/* Auvent rayé rouge/or au rez-de-chaussée */}
                  <polygon points="94,54 146,54 150,60 90,60" fill="url(#awningStripes)" stroke="#78350F" strokeWidth="0.6" />
                  {/* Devanture / Porte */}
                  <rect x="100" y="60" width="16" height="16" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />
                  <rect x="122" y="60" width="18" height="16" fill="#291A10" stroke="#D4AF37" strokeWidth="0.6" />
                  <circle cx="134" cy="68" r="1" fill="#D4AF37" />
                </g>

                {/* ========================================================
                    BÂTIMENT 3 : Clinique / Pôle d'Urgence Médical (x=160, w=84)
                    ======================================================== */}
                <g>
                  {/* Bâtiment bleu-acier moderne */}
                  <rect x="160" y="8" width="84" height="72" fill="url(#bldgGrad3)" stroke={isDark ? "#384554" : "#8A9BAE"} strokeWidth="0.8" />
                  {/* Enseigne avec Croix Médicale d'urgence */}
                  <rect x="186" y="11" width="32" height="9" rx="2" fill="#0F172A" stroke="#DC2626" strokeWidth="0.8" />
                  <rect x="199" y="13" width="6" height="5" rx="0.5" fill="#EF4444" />
                  <rect x="200.5" y="12" width="3" height="7" rx="0.5" fill="#EF4444" />
                  <circle cx="202" cy="15.5" r="1.2" fill="#FFFFFF" />

                  {/* Grandes baies vitrées bleutées / reflets de verre */}
                  {/* Étage 3 */}
                  <rect x="168" y="24" width="20" height="10" rx="0.5" fill="url(#windowBlueGrad)" stroke="#1E293B" strokeWidth="0.5" opacity="0.9" />
                  <rect x="192" y="24" width="20" height="10" rx="0.5" fill="url(#windowBlueGrad)" stroke="#1E293B" strokeWidth="0.5" opacity="0.9" />
                  <rect x="216" y="24" width="20" height="10" rx="0.5" fill="url(#windowBlueGrad)" stroke="#1E293B" strokeWidth="0.5" opacity="0.9" />

                  {/* Étage 2 */}
                  <rect x="168" y="38" width="20" height="10" rx="0.5" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />
                  <rect x="192" y="38" width="20" height="10" rx="0.5" fill="url(#windowBlueGrad)" stroke="#1E293B" strokeWidth="0.5" opacity="0.9" />
                  <rect x="216" y="38" width="20" height="10" rx="0.5" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />

                  {/* Étage 1 */}
                  <rect x="168" y="52" width="20" height="10" rx="0.5" fill="url(#windowBlueGrad)" stroke="#1E293B" strokeWidth="0.5" opacity="0.9" />
                  <rect x="192" y="52" width="20" height="10" rx="0.5" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />
                  <rect x="216" y="52" width="20" height="10" rx="0.5" fill="url(#windowBlueGrad)" stroke="#1E293B" strokeWidth="0.5" opacity="0.9" />

                  {/* Rez-de-chaussée : Sas d'ambulance automatique */}
                  <rect x="180" y="66" width="44" height="14" fill="#020617" stroke="#DC2626" strokeWidth="0.8" />
                  <line x1="202" y1="66" x2="202" y2="80" stroke="#DC2626" strokeWidth="0.6" />
                </g>

                {/* ========================================================
                    BÂTIMENT 4 : Maison urbaine chaleureuse brique & terre (x=254, w=58)
                    ======================================================== */}
                <g>
                  {/* Toit plat avec pergola & végétaux */}
                  <rect x="254" y="20" width="58" height="60" fill="url(#bldgGrad4)" stroke={isDark ? "#4A332B" : "#B08A7C"} strokeWidth="0.8" />
                  <rect x="252" y="18" width="62" height="3" fill={isDark ? "#5C4137" : "#C7A193"} />
                  {/* Petits arbustes de toit */}
                  <ellipse cx="262" cy="16" rx="4" ry="3" fill="#15803D" />
                  <ellipse cx="272" cy="15" rx="5" ry="3.5" fill="#16A34A" />
                  <ellipse cx="300" cy="16" rx="4" ry="3" fill="#15803D" />

                  {/* Fenêtres avec encadrements détaillés */}
                  <rect x="262" y="28" width="16" height="12" rx="0.5" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.6" />
                  <rect x="286" y="28" width="16" height="12" rx="0.5" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.6" />

                  <rect x="262" y="45" width="16" height="12" rx="0.5" fill={isDark ? "#171B20" : "#5A6578"} stroke="#334155" strokeWidth="0.5" />
                  <rect x="286" y="45" width="16" height="12" rx="0.5" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.6" />

                  {/* Porte d'entrée bois & fenêtre rdc */}
                  <rect x="262" y="62" width="14" height="16" fill="#451A03" stroke="#D4AF37" strokeWidth="0.6" />
                  <circle cx="272" cy="70" r="1" fill="#D4AF37" />
                  <rect x="284" y="64" width="20" height="12" rx="0.5" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />
                </g>

                {/* ========================================================
                    BÂTIMENT 5 : Tour d'affaires & Télécoms (x=320, w=76)
                    ======================================================== */}
                <g>
                  {/* Tour haute 4 étages */}
                  <rect x="320" y="4" width="76" height="76" fill="url(#bldgGrad1)" stroke={isDark ? "#4B4852" : "#9C9286"} strokeWidth="0.8" />
                  {/* Pylône télécoms */}
                  <line x1="358" y1="4" x2="358" y2="-6" stroke="#D4AF37" strokeWidth="1" />
                  <polygon points="358,-6 354,-2 362,-2" fill="#EF4444" />

                  {/* Matrice de fenêtres architecturales */}
                  {[12, 26, 40, 54].map((yPos, rowIdx) => (
                    <g key={rowIdx}>
                      <rect x="328" y={yPos} width="16" height="9" rx="0.5" fill={rowIdx % 2 === 0 ? "url(#windowLitGrad)" : "url(#windowBlueGrad)"} stroke="#1E293B" strokeWidth="0.5" />
                      <rect x="350" y={yPos} width="16" height="9" rx="0.5" fill={(rowIdx + 1) % 2 === 0 ? "url(#windowLitGrad)" : "url(#windowBlueGrad)"} stroke="#1E293B" strokeWidth="0.5" />
                      <rect x="372" y={yPos} width="16" height="9" rx="0.5" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />
                    </g>
                  ))}

                  {/* Hall d'accueil au RDC */}
                  <rect x="330" y="66" width="56" height="14" fill="#0F172A" stroke="#D4AF37" strokeWidth="0.8" />
                  <rect x="334" y="68" width="48" height="10" fill="url(#windowLitGrad)" opacity="0.9" />
                </g>

                {/* ========================================================
                    BÂTIMENT 6 : Résidence avec toit en tuiles & balcons (x=404, w=70)
                    ======================================================== */}
                <g>
                  <polygon points="400,22 439,6 478,22" fill="url(#roofTileGrad)" stroke="#5B2312" strokeWidth="0.8" />
                  <rect x="404" y="22" width="70" height="58" fill="url(#bldgGrad2)" stroke={isDark ? "#4D3D28" : "#B59E7C"} strokeWidth="0.8" />

                  {/* Fenêtres d'étage */}
                  <rect x="414" y="30" width="14" height="11" rx="0.5" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />
                  <rect x="434" y="30" width="14" height="11" rx="0.5" fill={isDark ? "#171B20" : "#5A6578"} stroke="#334155" strokeWidth="0.5" />
                  <rect x="454" y="30" width="14" height="11" rx="0.5" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />

                  {/* Balcon étage 1 */}
                  <rect x="410" y="45" width="58" height="2" fill="#D4AF37" />
                  <rect x="416" y="48" width="12" height="11" rx="0.5" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />
                  <rect x="436" y="48" width="12" height="11" rx="0.5" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />
                  <rect x="456" y="48" width="12" height="11" rx="0.5" fill={isDark ? "#171B20" : "#5A6578"} stroke="#334155" strokeWidth="0.5" />

                  {/* RDC Boutique & porte */}
                  <polygon points="412,62 466,62 470,68 408,68" fill="url(#awningStripes)" stroke="#78350F" strokeWidth="0.5" />
                  <rect x="418" y="68" width="16" height="12" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />
                  <rect x="442" y="68" width="18" height="12" fill="#291A10" stroke="#D4AF37" strokeWidth="0.6" />
                </g>

                {/* ========================================================
                    BÂTIMENT 7 : Bâtiment Moderne d'angle (x=482, w=82)
                    ======================================================== */}
                <g>
                  <rect x="482" y="12" width="82" height="68" fill="url(#bldgGrad3)" stroke={isDark ? "#384554" : "#8A9BAE"} strokeWidth="0.8" />
                  <rect x="480" y="10" width="86" height="3" fill="#D4AF37" />

                  {/* Fenêtres verticales */}
                  <rect x="492" y="20" width="18" height="14" rx="0.5" fill="url(#windowBlueGrad)" stroke="#1E293B" strokeWidth="0.5" />
                  <rect x="518" y="20" width="18" height="14" rx="0.5" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />
                  <rect x="542" y="20" width="18" height="14" rx="0.5" fill="url(#windowBlueGrad)" stroke="#1E293B" strokeWidth="0.5" />

                  <rect x="492" y="38" width="18" height="14" rx="0.5" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />
                  <rect x="518" y="38" width="18" height="14" rx="0.5" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />
                  <rect x="542" y="38" width="18" height="14" rx="0.5" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />

                  <rect x="500" y="58" width="48" height="18" fill="#0A0F1D" stroke="#D4AF37" strokeWidth="0.8" />
                  <rect x="506" y="60" width="36" height="12" fill="url(#windowLitGrad)" opacity="0.9" />
                </g>

                {/* ========================================================
                    BÂTIMENT 8 : Immeuble résidentiel d'arrière-plan (x=572, w=90)
                    ======================================================== */}
                <g>
                  <rect x="572" y="18" width="90" height="62" fill="url(#bldgGrad1)" stroke={isDark ? "#4B4852" : "#9C9286"} strokeWidth="0.8" />
                  <rect x="580" y="26" width="14" height="10" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />
                  <rect x="602" y="26" width="14" height="10" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />
                  <rect x="624" y="26" width="14" height="10" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />
                  <rect x="646" y="26" width="14" height="10" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />

                  <rect x="580" y="42" width="14" height="10" fill="url(#windowBlueGrad)" stroke="#1E293B" strokeWidth="0.5" />
                  <rect x="602" y="42" width="14" height="10" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />
                  <rect x="624" y="42" width="14" height="10" fill="url(#windowBlueGrad)" stroke="#1E293B" strokeWidth="0.5" />
                  <rect x="646" y="42" width="14" height="10" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />

                  <rect x="590" y="60" width="54" height="18" fill="#1E293B" stroke="#64748B" strokeWidth="0.6" />
                </g>

                {/* ========================================================
                    BÂTIMENT 9 : Maison traditionnelle ocre (x=670, w=66)
                    ======================================================== */}
                <g>
                  <polygon points="666,24 703,8 740,24" fill="url(#roofTileGrad)" stroke="#5B2312" strokeWidth="0.8" />
                  <rect x="670" y="24" width="66" height="56" fill="url(#bldgGrad2)" stroke={isDark ? "#4D3D28" : "#B59E7C"} strokeWidth="0.8" />
                  <rect x="680" y="34" width="16" height="12" rx="0.5" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />
                  <rect x="708" y="34" width="16" height="12" rx="0.5" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />
                  <rect x="692" y="56" width="22" height="20" fill="#291A10" stroke="#D4AF37" strokeWidth="0.6" />
                </g>

                {/* ========================================================
                    BÂTIMENT 10 : Centre Civique et Sécurisé (x=744, w=84)
                    ======================================================== */}
                <g>
                  <rect x="744" y="10" width="84" height="70" fill="url(#bldgGrad3)" stroke={isDark ? "#384554" : "#8A9BAE"} strokeWidth="0.8" />
                  <rect x="742" y="8" width="88" height="3" fill="#D4AF37" />
                  <rect x="754" y="18" width="18" height="12" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />
                  <rect x="780" y="18" width="18" height="12" fill="url(#windowBlueGrad)" stroke="#1E293B" strokeWidth="0.5" />
                  <rect x="804" y="18" width="18" height="12" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />

                  <rect x="754" y="36" width="18" height="12" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />
                  <rect x="780" y="36" width="18" height="12" fill="url(#windowLitGrad)" stroke="#451A03" strokeWidth="0.5" />
                  <rect x="804" y="36" width="18" height="12" fill="url(#windowBlueGrad)" stroke="#1E293B" strokeWidth="0.5" />

                  <rect x="764" y="56" width="50" height="20" fill="#0F172A" stroke="#D4AF37" strokeWidth="0.8" />
                </g>

                {/* ========================================================
                    LAMPADAIRES URBAINS & FAISCEAUX DE LUMIÈRE
                    ======================================================== */}
                {/* Lampadaire 1 (x=80) */}
                <g>
                  <line x1="82" y1="78" x2="82" y2="40" stroke="#71717A" strokeWidth="1" />
                  <path d="M 82 40 Q 82 35, 87 35 L 89 35" stroke="#71717A" strokeWidth="1" fill="none" />
                  <ellipse cx="89" cy="36" rx="2" ry="1" fill="#FEF08A" />
                  <polygon points="86,37 92,37 98,78 80,78" fill="rgba(254, 240, 138, 0.12)" />
                </g>

                {/* Lampadaire 2 (x=248) */}
                <g>
                  <line x1="250" y1="78" x2="250" y2="40" stroke="#71717A" strokeWidth="1" />
                  <path d="M 250 40 Q 250 35, 255 35 L 257 35" stroke="#71717A" strokeWidth="1" fill="none" />
                  <ellipse cx="257" cy="36" rx="2" ry="1" fill="#FEF08A" />
                  <polygon points="254,37 260,37 266,78 248,78" fill="rgba(254, 240, 138, 0.12)" />
                </g>

                {/* Lampadaire 3 (x=398) */}
                <g>
                  <line x1="400" y1="78" x2="400" y2="40" stroke="#71717A" strokeWidth="1" />
                  <path d="M 400 40 Q 400 35, 405 35 L 407 35" stroke="#71717A" strokeWidth="1" fill="none" />
                  <ellipse cx="407" cy="36" rx="2" ry="1" fill="#FEF08A" />
                  <polygon points="404,37 410,37 416,78 398,78" fill="rgba(254, 240, 138, 0.12)" />
                </g>

                {/* Lampadaire 4 (x=664) */}
                <g>
                  <line x1="666" y1="78" x2="666" y2="40" stroke="#71717A" strokeWidth="1" />
                  <path d="M 666 40 Q 666 35, 671 35 L 673 35" stroke="#71717A" strokeWidth="1" fill="none" />
                  <ellipse cx="673" cy="36" rx="2" ry="1" fill="#FEF08A" />
                  <polygon points="670,37 676,37 682,78 664,78" fill="rgba(254, 240, 138, 0.12)" />
                </g>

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

          {/* Jauge de progression UNIFORME SUR 3 SECONDES (REMPLISSAGE RÉGULIER ET TRANQUILLE SANS PRÉCIPITATION) */}
          <div className="w-full h-2 rounded-full bg-gray-200 dark:bg-gray-800/80 overflow-hidden relative p-[1px]">
            <div 
              className="afrisos-uniform-progress-bar h-full rounded-full"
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

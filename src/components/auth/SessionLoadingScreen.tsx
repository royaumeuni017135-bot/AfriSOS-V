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
      className={`fixed inset-0 z-[9999] h-[100dvh] w-full flex flex-col justify-between text-center select-none transition-colors duration-500 overflow-hidden pt-[max(12px,env(safe-area-inset-top))] pb-[max(12px,env(safe-area-inset-bottom))] px-[max(8px,env(safe-area-inset-left))] px-[max(8px,env(safe-area-inset-right))] ${
        isDark ? 'text-[#FFFFFF]' : 'text-[#171513]'
      }`}
      style={{
        backgroundColor: isDark ? '#060504' : '#FAF6EE',
      }}
      aria-live="polite"
      aria-busy="true"
    >
      {/* =========================================================================
          STYLES DÉDIÉS : SCÈNE VASTE & PERSPECTIVE ROUTIÈRE
          ========================================================================= */}
      <style>{`
        /* Déplacement continu et traversée complète de l'ambulance sur la chaussée */
        @keyframes ambulanceDriveAcross {
          0% {
            transform: translateX(-240px);
            opacity: 0;
          }
          2% {
            opacity: 1;
          }
          98% {
            opacity: 1;
          }
          100% {
            transform: translateX(1280px);
            opacity: 0;
          }
        }

        /* Suspension dynamique avec léger roulement sur la chaussée */
        @keyframes ambulanceSuspension {
          0%, 100% { transform: translateY(0px); }
          25% { transform: translateY(-1.5px); }
          50% { transform: translateY(0.5px); }
          75% { transform: translateY(-0.8px); }
        }

        /* Rotation continue des jantes d'ambulance */
        @keyframes wheelSpokeRotation {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }

        /* Défilement continu des marquages au sol */
        @keyframes roadFlowAnimation {
          0% { background-position: 0px 0; }
          100% { background-position: -120px 0; }
        }

        /* Balayage rotatif du radar de contrôle */
        @keyframes radarScanRotation {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }

        /* Gyrophare d'urgence rouge */
        @keyframes beaconFlashRed {
          0%, 100% { opacity: 0.25; transform: scale(0.9); }
          40% { opacity: 1; transform: scale(1.35); filter: drop-shadow(0 0 12px rgba(239,68,68,0.95)); }
          55% { opacity: 0.15; transform: scale(0.85); }
        }

        /* Gyrophare d'urgence bleu */
        @keyframes beaconFlashBlue {
          0%, 100% { opacity: 0.15; transform: scale(0.85); }
          50% { opacity: 0.25; transform: scale(0.9); }
          90% { opacity: 1; transform: scale(1.35); filter: drop-shadow(0 0 12px rgba(59,130,246,0.95)); }
        }

        /* Faisceau lumineux volumétrique des phares avant */
        @keyframes headlightBeamPulse {
          0%, 100% { opacity: 0.85; transform: scaleX(0.98); }
          50% { opacity: 1; transform: scaleX(1.02); }
        }

        /* Défilement parallaxe continu des grands bâtiments en arrière-plan */
        @keyframes citySilhouetteScroll {
          0% { transform: translateX(0px); }
          100% { transform: translateX(-120px); }
        }

        /* Barre de chargement uniforme régulière sur 3 secondes */
        @keyframes uniformProgressBarFill {
          0% { width: 0%; }
          100% { width: 100%; }
        }

        /* Pulsation du radar */
        @keyframes subtleRadarPulse {
          0%, 100% { transform: scale(1); opacity: 0.6; }
          50% { transform: scale(1.06); opacity: 1; }
        }

        /* Classes d'animation */
        .afrisos-ambulance-traverse {
          animation: ambulanceDriveAcross 3.6s cubic-bezier(0.35, 0.05, 0.25, 1) infinite;
        }

        .afrisos-ambulance-chassis {
          animation: ambulanceSuspension 0.32s ease-in-out infinite;
        }

        .afrisos-wheel-spin {
          animation: wheelSpokeRotation 0.26s linear infinite;
          transform-origin: center;
        }

        .afrisos-road-flow {
          animation: roadFlowAnimation 0.4s linear infinite;
        }

        .afrisos-radar-sweep {
          animation: radarScanRotation 3.5s linear infinite;
          transform-origin: center;
        }

        .afrisos-beacon-red {
          animation: beaconFlashRed 0.48s ease-in-out infinite;
        }

        .afrisos-beacon-blue {
          animation: beaconFlashBlue 0.48s ease-in-out infinite;
        }

        .afrisos-headlight {
          animation: headlightBeamPulse 1.1s ease-in-out infinite;
        }

        .afrisos-skyline-parallax {
          animation: citySilhouetteScroll 16s linear infinite alternate;
        }

        .afrisos-uniform-progress-bar {
          animation: uniformProgressBarFill 3s linear forwards;
        }

        .afrisos-pulse-ring {
          animation: subtleRadarPulse 2.8s ease-in-out infinite;
        }

        /* Respect strict de prefers-reduced-motion */
        @media (prefers-reduced-motion: reduce) {
          .afrisos-ambulance-traverse,
          .afrisos-ambulance-chassis,
          .afrisos-wheel-spin,
          .afrisos-road-flow,
          .afrisos-radar-sweep,
          .afrisos-skyline-parallax,
          .afrisos-pulse-ring {
            animation: none !important;
          }
          .afrisos-uniform-progress-bar {
            animation: none !important;
            width: 100% !important;
          }
          .afrisos-ambulance-traverse {
            transform: translateX(450px) !important;
            opacity: 1 !important;
          }
          .afrisos-beacon-red,
          .afrisos-beacon-blue {
            animation: none !important;
            opacity: 0.85 !important;
          }
        }
      `}</style>

      {/* =========================================================================
          MOTIFS GRAPHIQUES DE FOND ATMOSPHÉRIQUE (PLEINE PAGE)
          ========================================================================= */}
      <div 
        className="absolute inset-0 transition-all duration-500 pointer-events-none"
        style={{
          background: isDark
            ? 'radial-gradient(circle at 50% 25%, #1A140B 0%, #0D0A06 50%, #050403 100%)'
            : 'radial-gradient(circle at 50% 25%, #FFFFFF 0%, #FAF2E3 45%, #F0E2CA 80%, #E6D4B7 100%)'
        }}
      />

      {/* Grille technique globale */}
      <div 
        className="absolute inset-0 pointer-events-none opacity-[0.03] dark:opacity-[0.05]"
        style={{
          backgroundImage: `linear-gradient(${isDark ? '#D4AF37' : '#000'} 1px, transparent 1px), linear-gradient(90deg, ${isDark ? '#D4AF37' : '#000'} 1px, transparent 1px)`,
          backgroundSize: '28px 28px'
        }}
      />

      {/* Halo lumineux supérieur */}
      <div 
        className="absolute -top-32 left-1/2 -translate-x-1/2 w-[500px] sm:w-[750px] h-[300px] rounded-full blur-3xl pointer-events-none opacity-30 dark:opacity-40"
        style={{
          background: 'radial-gradient(circle, #D4AF37 0%, #EF4444 40%, transparent 75%)'
        }}
      />

      {/* =========================================================================
          ① EN-TÊTE : RADAR ET CONSOLE D'INTERVENTION
          ========================================================================= */}
      <div className="relative z-20 w-full max-w-lg mx-auto pt-1 flex flex-col items-center space-y-1.5 pointer-events-none shrink-0">
        
        {/* Signalétique officielle */}
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/10 dark:bg-[#D4AF37]/20 backdrop-blur-md shadow-xs">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-red-600" />
          </span>
          <span className="text-[10px] sm:text-[11px] font-mono font-black tracking-widest text-[#96761A] dark:text-[#D4AF37] uppercase">
            CORRIDOR DE SECOURS & MOBILITÉ ACTIVE
          </span>
        </div>

        {/* Console tactique avec Radar */}
        <div className="w-full flex items-center justify-between px-3 py-1 text-[10px] font-mono text-gray-600 dark:text-gray-300">
          
          <div className="flex items-center gap-2 text-left">
            <div className="w-1.5 h-6 rounded-full bg-[#D4AF37]" />
            <div className="leading-tight">
              <span className="block font-bold text-gray-800 dark:text-gray-200 tracking-wider">CORRIDOR PRIORITAIRE</span>
              <span className="text-[9px] text-[#856613] dark:text-[#D4AF37]">RÉSEAU ROUTIER SÉCURISÉ</span>
            </div>
          </div>

          {/* RADAR DE VEILLE */}
          <div 
            className="relative w-10 h-10 rounded-full border border-[#D4AF37]/50 bg-black/40 dark:bg-black/70 flex items-center justify-center overflow-hidden shadow-inner afrisos-pulse-ring"
            aria-hidden="true"
          >
            <div className="absolute inset-0 rounded-full border border-[#D4AF37]/30 scale-75" />
            <div className="absolute inset-0 rounded-full border border-[#D4AF37]/20 scale-50" />
            <div className="absolute inset-x-0 top-1/2 h-[1px] bg-[#D4AF37]/30 -translate-y-1/2" />
            <div className="absolute inset-y-0 left-1/2 w-[1px] bg-[#D4AF37]/30 -translate-x-1/2" />

            <svg className="afrisos-radar-sweep absolute inset-0 w-full h-full" viewBox="0 0 40 40">
              <defs>
                <linearGradient id="radarSweepGrad" x1="20" y1="20" x2="38" y2="12">
                  <stop offset="0%" stopColor="rgba(212, 175, 55, 0.55)" />
                  <stop offset="100%" stopColor="rgba(212, 175, 55, 0.0)" />
                </linearGradient>
              </defs>
              <polygon points="20,20 38,10 38,22" fill="url(#radarSweepGrad)" />
              <line x1="20" y1="20" x2="38" y2="20" stroke="#D4AF37" strokeWidth="1.2" strokeLinecap="round" />
            </svg>

            <span className="absolute top-2 right-2 w-1 h-1 rounded-full bg-red-500 animate-ping" />
            <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37] shadow-[0_0_6px_#D4AF37]" />
          </div>

          <div className="flex items-center gap-2 text-right justify-end">
            <div className="leading-tight">
              <span className="block font-bold text-gray-800 dark:text-gray-200 tracking-wider">SÉCURITÉ VILLE</span>
              <span className="text-[9px] text-[#856613] dark:text-[#D4AF37]">SOUVERAINETÉ AFRISOS</span>
            </div>
            <div className="w-1.5 h-6 rounded-full bg-red-500" />
          </div>

        </div>

      </div>

      {/* =========================================================================
          ② ZONE CENTRALE : SCÈNE URBAINE IMMERSIVE PLEINE PAGE (BÂTIMENTS VASTES ET ROUTE LARGE)
          ========================================================================= */}
      <div className="relative z-10 w-full flex-1 my-1 flex flex-col justify-end overflow-hidden">
        
        {/* SVG PANORAMIQUE HAUTE DÉFINITION : VILLE, LAMPADAIRES, ROUTE VASTE ET AMBULANCE */}
        <div className="relative w-full h-full min-h-[260px] sm:min-h-[320px] flex items-end overflow-hidden">
          <svg 
            className="w-full h-full min-w-full object-cover" 
            viewBox="0 0 1200 380" 
            preserveAspectRatio="xMidYBottom slice"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              {/* Dégradés pour façades architecturales */}
              <linearGradient id="bldgGradHospital" x1="0" y1="0" x2="0" y2="100%">
                <stop offset="0%" stopColor={isDark ? "#283240" : "#C3D2E2"} />
                <stop offset="100%" stopColor={isDark ? "#141C28" : "#9FB2C8"} />
              </linearGradient>

              <linearGradient id="bldgGradCivic" x1="0" y1="0" x2="0" y2="100%">
                <stop offset="0%" stopColor={isDark ? "#3A3022" : "#E2D2BC"} />
                <stop offset="100%" stopColor={isDark ? "#221C12" : "#C4B298"} />
              </linearGradient>

              <linearGradient id="bldgGradTower" x1="0" y1="0" x2="0" y2="100%">
                <stop offset="0%" stopColor={isDark ? "#2C2C35" : "#D4CBD8"} />
                <stop offset="100%" stopColor={isDark ? "#171720" : "#AFA5B6"} />
              </linearGradient>

              <linearGradient id="roofTerracotta" x1="0" y1="0" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#C25E3E" />
                <stop offset="100%" stopColor="#7E311A" />
              </linearGradient>

              <linearGradient id="windowLitWarm" x1="0" y1="0" x2="0" y2="100%">
                <stop offset="0%" stopColor="#FEF08A" />
                <stop offset="100%" stopColor="#F59E0B" />
              </linearGradient>

              <linearGradient id="windowLitCyan" x1="0" y1="0" x2="0" y2="100%">
                <stop offset="0%" stopColor="#A5F3FC" />
                <stop offset="100%" stopColor="#0284C7" />
              </linearGradient>

              <linearGradient id="asphaltGrad" x1="0" y1="0" x2="0" y2="100%">
                <stop offset="0%" stopColor="#2E2E33" />
                <stop offset="35%" stopColor="#1E1E22" />
                <stop offset="100%" stopColor="#0C0C0E" />
              </linearGradient>

              {/* Sérigraphie ambulance */}
              <linearGradient id="ambBodyGrad" x1="0" y1="0" x2="0" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="60%" stopColor="#F1F5F9" />
                <stop offset="100%" stopColor="#CBD5E1" />
              </linearGradient>

              <linearGradient id="ambGoldStripe" x1="0" y1="0" x2="100%" y2="0">
                <stop offset="0%" stopColor="#B48A1E" />
                <stop offset="50%" stopColor="#F5D061" />
                <stop offset="100%" stopColor="#D4AF37" />
              </linearGradient>

              <linearGradient id="headlightConeGrad" x1="0" y1="0" x2="100%" y2="0">
                <stop offset="0%" stopColor="rgba(255, 255, 255, 0.95)" />
                <stop offset="30%" stopColor="rgba(245, 208, 97, 0.65)" />
                <stop offset="75%" stopColor="rgba(212, 175, 55, 0.25)" />
                <stop offset="100%" stopColor="rgba(212, 175, 55, 0.0)" />
              </linearGradient>
            </defs>

            {/* ========================================================
                1. DÉCOR EN ARRIÈRE-PLAN : VASTE SILHOUETTE URBAINE RÉPARTIE
                ======================================================== */}
            <g className="afrisos-skyline-parallax">
              
              {/* BÂTIMENT 1 : CENTRE HOSPITALIER UNIVERSITAIRE D'URGENCE (x=0, w=180, h=205) */}
              <g>
                <rect x="0" y="25" width="180" height="205" fill="url(#bldgGradHospital)" stroke={isDark ? "#3B4B5E" : "#8AA2BD"} strokeWidth="1" />
                {/* Enseigne Croix Médicale Lumineuse */}
                <rect x="55" y="33" width="70" height="18" rx="4" fill="#0F172A" stroke="#EF4444" strokeWidth="1.2" />
                <rect x="86" y="37" width="8" height="10" rx="1" fill="#EF4444" />
                <rect x="80" y="40" width="20" height="4" rx="1" fill="#EF4444" />
                <circle cx="90" cy="42" r="1.5" fill="#FFFFFF" />

                {/* Fenêtres d'étages */}
                {[60, 88, 116, 144, 172, 200].map((yPos, idx) => (
                  <g key={idx}>
                    <rect x="18" y={yPos} width="26" height="15" rx="1" fill={idx % 2 === 0 ? "url(#windowLitCyan)" : "url(#windowLitWarm)"} />
                    <rect x="58" y={yPos} width="26" height="15" rx="1" fill="url(#windowLitWarm)" />
                    <rect x="98" y={yPos} width="26" height="15" rx="1" fill={idx % 3 === 0 ? "url(#windowLitCyan)" : "url(#windowLitWarm)"} />
                    <rect x="138" y={yPos} width="26" height="15" rx="1" fill="url(#windowLitCyan)" />
                  </g>
                ))}
              </g>

              {/* BÂTIMENT 2 : RÉSIDENCE CIVIQUE AVEC AUVENT ET BALCONS (x=175, w=175, h=170) */}
              <g>
                <polygon points="165,60 262,25 360,60" fill="url(#roofTerracotta)" stroke="#5B2312" strokeWidth="1" />
                <rect x="175" y="60" width="175" height="170" fill="url(#bldgGradCivic)" stroke={isDark ? "#4D3D28" : "#B59E7C"} strokeWidth="1" />
                
                {/* Balcons */}
                <rect x="185" y="80" width="155" height="3" fill="#D4AF37" />
                <rect x="185" y="130" width="155" height="3" fill="#D4AF37" />
                <rect x="185" y="180" width="155" height="3" fill="#D4AF37" />

                {/* Fenêtres */}
                {[90, 140, 190].map((yPos, idx) => (
                  <g key={idx}>
                    <rect x="195" y={yPos} width="32" height="20" rx="1" fill="url(#windowLitWarm)" stroke="#451A03" strokeWidth="0.6" />
                    <rect x="246" y={yPos} width="32" height="20" rx="1" fill="url(#windowLitWarm)" stroke="#451A03" strokeWidth="0.6" />
                    <rect x="297" y={yPos} width="32" height="20" rx="1" fill={idx % 2 === 0 ? "url(#windowLitWarm)" : "url(#windowLitCyan)"} stroke="#451A03" strokeWidth="0.6" />
                  </g>
                ))}
              </g>

              {/* BÂTIMENT 3 : TOUR TÉLÉCOM ET SÉCURITÉ URBAINE (x=345, w=165, h=215) */}
              <g>
                <rect x="345" y="15" width="165" height="215" fill="url(#bldgGradTower)" stroke={isDark ? "#454552" : "#9B92A4"} strokeWidth="1" />
                {/* Pylône d'antenne */}
                <line x1="427" y1="15" x2="427" y2="-10" stroke="#D4AF37" strokeWidth="2.5" />
                <circle cx="427" cy="-10" r="3.5" fill="#EF4444" className="animate-ping" />

                {/* Baies vitrées */}
                {[30, 58, 86, 114, 142, 170, 198].map((yPos, idx) => (
                  <g key={idx}>
                    <rect x="362" y={yPos} width="34" height="16" rx="1" fill={idx % 2 === 0 ? "url(#windowLitWarm)" : "url(#windowLitCyan)"} />
                    <rect x="410" y={yPos} width="34" height="16" rx="1" fill="url(#windowLitCyan)" />
                    <rect x="458" y={yPos} width="34" height="16" rx="1" fill="url(#windowLitWarm)" />
                  </g>
                ))}
              </g>

              {/* BÂTIMENT 4 : PÔLE SÉCURITÉ CIVILE & SAPEURS-POMPIERS (x=500, w=190, h=195) */}
              <g>
                <rect x="500" y="35" width="190" height="195" fill="url(#bldgGradHospital)" stroke={isDark ? "#3B4B5E" : "#8AA2BD"} strokeWidth="1" />
                <rect x="545" y="42" width="100" height="18" rx="3" fill="#1E293B" stroke="#DC2626" strokeWidth="1.2" />
                <text x="595" y="55" fill="#FFFFFF" fontSize="10" fontWeight="900" textAnchor="middle" fontFamily="sans-serif">
                  SECOURS 180
                </text>

                {[68, 98, 128, 158].map((yPos, idx) => (
                  <g key={idx}>
                    <rect x="518" y={yPos} width="38" height="18" rx="1" fill="url(#windowLitWarm)" />
                    <rect x="576" y={yPos} width="38" height="18" rx="1" fill="url(#windowLitCyan)" />
                    <rect x="634" y={yPos} width="38" height="18" rx="1" fill="url(#windowLitWarm)" />
                  </g>
                ))}
                {/* Sas de sortie d'urgence au RDC */}
                <rect x="530" y="185" width="130" height="45" fill="#020617" stroke="#DC2626" strokeWidth="1.2" />
              </g>

              {/* BÂTIMENT 5 : RÉSIDENCE TRADITIONNELLE TERRACOTTA (x=680, w=180, h=168) */}
              <g>
                <polygon points="670,62 770,28 870,62" fill="url(#roofTerracotta)" stroke="#5B2312" strokeWidth="1" />
                <rect x="680" y="62" width="180" height="168" fill="url(#bldgGradCivic)" stroke={isDark ? "#4D3D28" : "#B59E7C"} strokeWidth="1" />
                {[82, 128, 174].map((yPos, idx) => (
                  <g key={idx}>
                    <rect x="700" y={yPos} width="34" height="22" rx="1" fill="url(#windowLitWarm)" stroke="#451A03" strokeWidth="0.6" />
                    <rect x="753" y={yPos} width="34" height="22" rx="1" fill="url(#windowLitWarm)" stroke="#451A03" strokeWidth="0.6" />
                    <rect x="806" y={yPos} width="34" height="22" rx="1" fill={idx % 2 === 0 ? "url(#windowLitWarm)" : "url(#windowLitCyan)"} stroke="#451A03" strokeWidth="0.6" />
                  </g>
                ))}
              </g>

              {/* BÂTIMENT 6 : COMPLEXE SOUVERAIN DE DÉFENSE (x=850, w=180, h=210) */}
              <g>
                <rect x="850" y="20" width="180" height="210" fill="url(#bldgGradTower)" stroke={isDark ? "#454552" : "#9B92A4"} strokeWidth="1" />
                {[38, 68, 98, 128, 158, 188].map((yPos, idx) => (
                  <g key={idx}>
                    <rect x="870" y={yPos} width="38" height="18" rx="1" fill={idx % 2 === 0 ? "url(#windowLitCyan)" : "url(#windowLitWarm)"} />
                    <rect x="921" y={yPos} width="38" height="18" rx="1" fill="url(#windowLitWarm)" />
                    <rect x="972" y={yPos} width="38" height="18" rx="1" fill="url(#windowLitCyan)" />
                  </g>
                ))}
              </g>

              {/* BÂTIMENT 7 : CLINIQUE D'INTERVENTION SECONDAIRE (x=1020, w=180, h=190) */}
              <g>
                <rect x="1020" y="40" width="180" height="190" fill="url(#bldgGradHospital)" stroke={isDark ? "#3B4B5E" : "#8AA2BD"} strokeWidth="1" />
                {[60, 92, 124, 156, 188].map((yPos, idx) => (
                  <g key={idx}>
                    <rect x="1040" y={yPos} width="34" height="18" rx="1" fill="url(#windowLitWarm)" />
                    <rect x="1093" y={yPos} width="34" height="18" rx="1" fill="url(#windowLitCyan)" />
                    <rect x="1146" y={yPos} width="34" height="18" rx="1" fill="url(#windowLitWarm)" />
                  </g>
                ))}
              </g>

              {/* LAMPADAIRES URBAINS HAUTS AVEC PROJECTION LUMINEUSE */}
              {[70, 240, 420, 590, 770, 940, 1120].map((xPos, lIdx) => (
                <g key={lIdx}>
                  <line x1={xPos} y1="230" x2={xPos} y2="125" stroke="#71717A" strokeWidth="2.5" />
                  <path d={`M ${xPos} 125 Q ${xPos} 112, ${xPos + 14} 112 L ${xPos + 22} 112`} stroke="#71717A" strokeWidth="2.2" fill="none" />
                  <ellipse cx={xPos + 22} cy="114" rx="4" ry="2" fill="#FEF08A" />
                  {/* Faisceau lumineux du lampadaire jusqu'à la chaussée */}
                  <polygon points={`${xPos + 12},115 ${xPos + 32},115 ${xPos + 65},230 ${xPos - 20},230`} fill="rgba(254, 240, 138, 0.12)" />
                </g>
              ))}

            </g>

            {/* ========================================================
                2. TROTTOIR ET BORDURE DE SECTEUR
                ======================================================== */}
            <rect x="0" y="222" width="1200" height="8" fill="#475569" />
            <line x1="0" y1="230" x2="1200" y2="230" stroke="#D4AF37" strokeWidth="2" />
            <rect x="0" y="230" width="1200" height="4" fill="#1E293B" />

            {/* ========================================================
                3. ROUTE VASTE EN ASPHALTE (SPACIEUSE ET PLEINE LARGEUR)
                ======================================================== */}
            <rect x="0" y="234" width="1200" height="146" fill="url(#asphaltGrad)" />

            {/* Ligne d'épaulement jaune */}
            <line x1="0" y1="240" x2="1200" y2="240" stroke="#F5D061" strokeWidth="1.5" opacity="0.9" />

            {/* Double ligne continue médiane dorée */}
            <line x1="0" y1="298" x2="1200" y2="298" stroke="#F5D061" strokeWidth="2.5" />
            <line x1="0" y1="303" x2="1200" y2="303" stroke="#F5D061" strokeWidth="2.5" />

            {/* Marquage discontinu de voie principale */}
            <g className="afrisos-road-flow">
              <line 
                x1="0" y1="344" x2="1200" y2="344" 
                stroke="#FFFFFF" 
                strokeWidth="3" 
                strokeDasharray="40 40" 
                opacity="0.85"
              />
            </g>

            {/* Glissière de sécurité inférieure */}
            <line x1="0" y1="376" x2="1200" y2="376" stroke="#52525B" strokeWidth="4" />

            {/* ========================================================
                4. VÉHICULE EN MOUVEMENT : AMBULANCE POSITIONNÉE SUR LA ROUTE
                ======================================================== */}
            <g className="afrisos-ambulance-traverse">
              
              {/* GROUPE AMBULANCE + OMBRES DE CONTACT DIRECTEMENT SUR L'ASPHALTE */}
              <g className="afrisos-ambulance-chassis">
                
                {/* PROJECTION DU GRAND FAISCEAU DES PHARES SUR L'ASPHALTE */}
                <polygon 
                  points="175,246 550,265 510,340 175,268" 
                  fill="url(#headlightConeGrad)" 
                  className="afrisos-headlight"
                  style={{ filter: 'drop-shadow(0 0 12px rgba(245,208,97,0.8))' }}
                />

                {/* LUMIÈRES ROUGE ET BLEUE DES GYROPHARES PROJETÉES SUR LA ROUTE */}
                <ellipse cx="60" cy="282" rx="70" ry="10" fill="rgba(239,68,68,0.35)" className="afrisos-beacon-red" />
                <ellipse cx="140" cy="282" rx="70" ry="10" fill="rgba(59,130,246,0.35)" className="afrisos-beacon-blue" />

                {/* OMBRES DE CONTACT RÉALISTES SOUS LES PNEUS DIRECTEMENT SUR L'ASPHALTE */}
                <ellipse cx="42" cy="282" rx="18" ry="4" fill="#000000" opacity="0.9" />
                <ellipse cx="150" cy="282" rx="18" ry="4" fill="#000000" opacity="0.9" />
                <rect x="20" y="278" width="145" height="4" fill="#000000" opacity="0.55" />

                {/* CORPS DE L'AMBULANCE (REPOSANT EXACTEMENT SUR LES ROUES ET LA ROUTE) */}
                <g transform="translate(0, 196)">
                  <svg width="190" height="90" viewBox="0 0 190 90" fill="none">
                    
                    {/* GYROPHARE HAUTE VISIBILITÉ */}
                    <g transform="translate(80, 4)">
                      <rect x="0" y="5" width="34" height="4" rx="2" fill="#1E293B" stroke="#475569" strokeWidth="0.8" />
                      <ellipse cx="7" cy="4" rx="5" ry="3.5" fill="#EF4444" className="afrisos-beacon-red" />
                      <circle cx="7" cy="4" r="10" fill="rgba(239, 68, 68, 0.5)" className="afrisos-beacon-red" />
                      <ellipse cx="27" cy="4" rx="5" ry="3.5" fill="#3B82F6" className="afrisos-beacon-blue" />
                      <circle cx="27" cy="4" r="10" fill="rgba(59, 130, 246, 0.5)" className="afrisos-beacon-blue" />
                      <rect x="15" y="3" width="4" height="3" rx="1" fill="#F5D061" />
                    </g>

                    {/* GYROPHARE ARRIÈRE */}
                    <rect x="10" y="16" width="3" height="5" rx="1" fill="#EF4444" className="afrisos-beacon-red" />

                    {/* CARROSSERIE D'AMBULANCE */}
                    <path 
                      d="M 8 72 L 8 24 Q 8 18 14 16 L 118 16 Q 124 16 128 22 L 150 36 Q 154 39 162 41 L 176 45 Q 180 47 180 54 L 180 72 Q 180 74 178 74 L 164 74 Q 164 62 150 62 Q 136 62 136 74 L 56 74 Q 56 62 42 62 Q 28 62 28 74 L 10 74 Q 8 74 8 72 Z" 
                      fill="url(#ambBodyGrad)" 
                      stroke="#334155" 
                      strokeWidth="1.4"
                    />

                    {/* VITRAGES */}
                    <path d="M 129 23 L 148 37 L 126 37 Z" fill="#0F172A" stroke="#334155" strokeWidth="0.8" />
                    <line x1="133" y1="26" x2="142" y2="35" stroke="rgba(255,255,255,0.5)" strokeWidth="1.2" strokeLinecap="round" />
                    <rect x="104" y="23" width="19" height="13" rx="2" fill="#0F172A" stroke="#334155" strokeWidth="0.8" />
                    <circle cx="113" cy="29" r="3" fill="#E2E8F0" opacity="0.9" />

                    <rect x="24" y="23" width="34" height="13" rx="2" fill="#0F172A" stroke="#334155" strokeWidth="0.8" />
                    <rect x="64" y="23" width="34" height="13" rx="2" fill="#0F172A" stroke="#334155" strokeWidth="0.8" />

                    {/* PORTES ET LIGNES */}
                    <line x1="100" y1="21" x2="100" y2="73" stroke="#94A3B8" strokeWidth="0.9" />
                    <rect x="103" y="46" width="5" height="2" rx="1" fill="#1E293B" />
                    <line x1="60" y1="21" x2="60" y2="73" stroke="#94A3B8" strokeWidth="0.9" />
                    <line x1="20" y1="21" x2="20" y2="73" stroke="#94A3B8" strokeWidth="0.9" />

                    {/* RÉTROVISEUR */}
                    <path d="M 126 38 L 132 37 L 132 42 L 126 41 Z" fill="#1E293B" stroke="#475569" strokeWidth="0.8" />

                    {/* BANDES RÉFLÉCHISSANTES SÉRIGRAPHIÉES */}
                    <path d="M 8 44 L 174 48 L 174 52 L 8 48 Z" fill="url(#ambGoldStripe)" />
                    <path d="M 8 49 L 176 53 L 176 57 L 8 53 Z" fill="#DC2626" />

                    <text x="60" y="46" fill="#0F172A" fontSize="7" fontWeight="900" fontFamily="sans-serif" letterSpacing="1">
                      AMBULANCE
                    </text>

                    {/* ÉTOILE DE VIE */}
                    <g transform="translate(36, 42) scale(0.8)">
                      <circle cx="0" cy="0" r="8" fill="#DC2626" />
                      <rect x="-2" y="-6" width="4" height="12" rx="0.8" fill="#FFFFFF" />
                      <rect x="-6" y="-2" width="12" height="4" rx="0.8" fill="#FFFFFF" />
                      <circle cx="0" cy="0" r="2" fill="#F5D061" />
                    </g>

                    {/* PHARE AVANT LED */}
                    <rect x="174" y="50" width="6" height="6" rx="1.5" fill="#FEF08A" stroke="#EAB308" strokeWidth="1" />
                    <circle cx="177" cy="53" r="2.2" fill="#FFFFFF" />

                    {/* FEU ARRIÈRE STOP */}
                    <rect x="8" y="34" width="3" height="10" rx="1" fill="#EF4444" />

                    {/* PARE-CHOCS */}
                    <rect x="172" y="64" width="9" height="8" rx="2" fill="#1E293B" stroke="#475569" strokeWidth="1" />
                    <rect x="7" y="64" width="7" height="8" rx="2" fill="#1E293B" stroke="#475569" strokeWidth="1" />

                    {/* ROUES EN CONTACT DIRECT AVEC LA CHAUSSÉE */}
                    {/* Roue Arrière */}
                    <g transform="translate(42, 72)">
                      <circle cx="0" cy="0" r="14" fill="#0F172A" stroke="#334155" strokeWidth="2.5" />
                      <circle cx="0" cy="0" r="9.5" fill="#1E293B" />
                      <g className="afrisos-wheel-spin">
                        <line x1="-8" y1="0" x2="8" y2="0" stroke="#D4AF37" strokeWidth="2" strokeLinecap="round" />
                        <line x1="0" y1="-8" x2="0" y2="8" stroke="#D4AF37" strokeWidth="2" strokeLinecap="round" />
                        <line x1="-6" y1="-6" x2="6" y2="6" stroke="#F5D061" strokeWidth="1.5" strokeLinecap="round" />
                        <line x1="-6" y1="6" x2="6" y2="-6" stroke="#F5D061" strokeWidth="1.5" strokeLinecap="round" />
                        <circle cx="0" cy="0" r="3.2" fill="#D4AF37" stroke="#92400E" strokeWidth="0.8" />
                      </g>
                    </g>

                    {/* Roue Avant */}
                    <g transform="translate(150, 72)">
                      <circle cx="0" cy="0" r="14" fill="#0F172A" stroke="#334155" strokeWidth="2.5" />
                      <circle cx="0" cy="0" r="9.5" fill="#1E293B" />
                      <g className="afrisos-wheel-spin">
                        <line x1="-8" y1="0" x2="8" y2="0" stroke="#D4AF37" strokeWidth="2" strokeLinecap="round" />
                        <line x1="0" y1="-8" x2="0" y2="8" stroke="#D4AF37" strokeWidth="2" strokeLinecap="round" />
                        <line x1="-6" y1="-6" x2="6" y2="6" stroke="#F5D061" strokeWidth="1.5" strokeLinecap="round" />
                        <line x1="-6" y1="6" x2="6" y2="-6" stroke="#F5D061" strokeWidth="1.5" strokeLinecap="round" />
                        <circle cx="0" cy="0" r="3.2" fill="#D4AF37" stroke="#92400E" strokeWidth="0.8" />
                      </g>
                    </g>

                  </svg>
                </g>

              </g>

            </g>

          </svg>
        </div>

        {/* Bandeau d'information bas de scène */}
        <div className="w-full px-4 py-1.5 border-t border-gray-800/40 dark:border-gray-800/80 flex items-center justify-between text-[10px] font-mono text-gray-700 dark:text-gray-300 bg-black/20 dark:bg-black/50 backdrop-blur-md">
          <span className="flex items-center gap-1.5 font-bold text-[#8A6A12] dark:text-[#D4AF37]">
            <span className="w-2 h-2 rounded-full bg-[#D4AF37] animate-pulse" />
            CORRIDOR DE SÉCURITÉ ACTIF
          </span>
          <span className="font-bold text-gray-800 dark:text-gray-200">
            PRIORITÉ D'INTERVENTION
          </span>
        </div>

      </div>

      {/* =========================================================================
          ③ MODULE INFÉRIEUR : VÉRIFICATION DE SESSION & ÉTAT RÉSEAU
          ========================================================================= */}
      <div className="relative z-20 w-full max-w-lg mx-auto pb-1 flex flex-col items-center space-y-2 pointer-events-none shrink-0">
        
        <div 
          className={`w-full p-3.5 sm:p-4 rounded-2xl border backdrop-blur-md transition-all space-y-2.5 ${
            isDark 
              ? 'bg-[#0A0A0A]/95 border-[#D4AF37]/40 shadow-[0_8px_30px_-6px_rgba(212,175,55,0.3)]' 
              : 'bg-[#FFFDF8]/95 border-[#D4AF37]/50 shadow-[0_8px_30px_-6px_rgba(212,175,55,0.2)]'
          }`}
        >
          {/* Ligne d'état de session */}
          <div className="flex items-center justify-between text-xs px-0.5">
            <span className="font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#D4AF37] animate-ping" />
              <span>Vérification de la session en cours...</span>
            </span>
          </div>

          {/* JAUGE DE PROGRESSION RÉGULIÈRE SUR 3 SECONDES */}
          <div className="w-full h-2.5 rounded-full bg-gray-200 dark:bg-gray-800/90 overflow-hidden relative p-[1px]">
            <div 
              className="afrisos-uniform-progress-bar h-full rounded-full"
              style={{
                background: 'linear-gradient(90deg, #8A6A12 0%, #D4AF37 50%, #F5D061 100%)',
                boxShadow: isDark 
                  ? '0 0 14px rgba(212, 175, 55, 0.8)' 
                  : '0 0 12px rgba(212, 175, 55, 0.6)'
              }}
            />
          </div>

          {/* Statut réseau réel */}
          <div className="flex items-center justify-between pt-0.5 text-[10px] font-mono tracking-wider uppercase font-bold">
            <span className="text-gray-500 dark:text-gray-400">
              RÉSEAU D'URGENCE
            </span>

            <div className="flex items-center gap-1.5">
              {isOnline ? (
                <>
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]" />
                  </span>
                  <span className="text-emerald-700 dark:text-emerald-400 font-black">
                    CONNEXION ACTIVE
                  </span>
                </>
              ) : (
                <>
                  <span className="inline-flex rounded-full h-2 w-2 bg-amber-500 shadow-[0_0_6px_rgba(245,158,11,0.7)]" />
                  <span className="text-amber-600 dark:text-amber-400 font-black">
                    MODE HORS-LIGNE
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <p className="text-[9px] font-mono text-gray-500 dark:text-gray-400 tracking-wider">
          SYSTEME D'ASSISTANCE D'URGENCE AFRISOS • VEILLE ACTIVE
        </p>

      </div>

    </div>
  );
};

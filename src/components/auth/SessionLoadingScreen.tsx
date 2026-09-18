import React, { useState, useEffect } from 'react';
import { AfriSOSLogo } from '../branding/AfriSOSLogo';

export const SessionLoadingScreen: React.FC = () => {
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof document !== 'undefined') {
      return document.documentElement.classList.contains('dark');
    }
    return false;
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

    // Écoute du changement système si applicable
    let mediaListener: (() => void) | null = null;
    if (typeof window !== 'undefined' && window.matchMedia) {
      const media = window.matchMedia('(prefers-color-scheme: dark)');
      mediaListener = () => checkTheme();
      media.addEventListener('change', mediaListener);
    }

    return () => {
      observer.disconnect();
      if (mediaListener && typeof window !== 'undefined' && window.matchMedia) {
        window.matchMedia('(prefers-color-scheme: dark)').removeEventListener('change', mediaListener);
      }
    };
  }, []);

  return (
    <div 
      className={`fixed inset-0 z-[9999] min-h-screen w-full flex flex-col items-center justify-center p-6 text-center select-none transition-colors duration-500 overflow-hidden ${
        isDark ? 'text-[#FFFFFF]' : 'text-[#171513]'
      }`}
      style={{
        backgroundColor: isDark ? '#050505' : '#FBF9F4',
      }}
    >
      {/* 1. ARRIÈRE-PLAN DÉGRADÉ IVOIRE CHAUD / NOIR PROFOND */}
      <div 
        className="absolute inset-0 transition-all duration-500 pointer-events-none"
        style={{
          background: isDark
            ? 'radial-gradient(circle at 50% 45%, #12100C 0%, #0A0907 45%, #050505 100%)'
            : 'radial-gradient(circle at 50% 42%, #FFFDF8 0%, #FAF6EE 35%, #F4EFE2 70%, #EBE3D3 100%)'
        }}
      />

      {/* 2. HALO LUMINEUX RADIAL OR / IVOIRE AUTOUR DU SYMBOLE */}
      <div 
        className="absolute inset-0 transition-opacity duration-500 pointer-events-none"
        style={{
          background: isDark
            ? 'radial-gradient(circle at 50% 40%, rgba(212, 175, 55, 0.12) 0%, rgba(212, 175, 55, 0.03) 45%, transparent 75%)'
            : 'radial-gradient(circle at 50% 38%, rgba(212, 175, 55, 0.18) 0%, rgba(245, 208, 97, 0.08) 35%, rgba(251, 249, 244, 0) 70%)'
        }}
      />

      {/* 3. GÉOMÉTRIE VECTORIELLE ARCS & CERCLES CONCENTRIQUES EN OR MÉTALLIQUE */}
      <div className="absolute inset-0 pointer-events-none flex items-center justify-center overflow-hidden">
        <svg 
          className={`w-[360px] h-[360px] sm:w-[520px] sm:h-[520px] lg:w-[620px] lg:h-[620px] transition-opacity duration-500 ${
            isDark ? 'opacity-40' : 'opacity-65'
          }`} 
          viewBox="0 0 600 600" 
          fill="none" 
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            {/* Dégradé or métallique pour les cercles fins */}
            <linearGradient id="goldMetallicGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.8" />
              <stop offset="30%" stopColor="#F5D061" stopOpacity="0.95" />
              <stop offset="70%" stopColor="#D4AF37" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#997A1E" stopOpacity="0.7" />
            </linearGradient>

            <linearGradient id="goldWaveGrad" x1="50%" y1="0%" x2="50%" y2="100%">
              <stop offset="0%" stopColor="#F5D061" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#D4AF37" stopOpacity="0.2" />
            </linearGradient>

            {/* Masque radial pour estomper les bords externes */}
            <radialGradient id="fadeMask" cx="50%" cy="50%" r="50%">
              <stop offset="50%" stopColor="#FFF" stopOpacity="1" />
              <stop offset="90%" stopColor="#FFF" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#FFF" stopOpacity="0" />
            </radialGradient>
          </defs>

          <g mask="url(#fadeMask)">
            {/* Cercles concentriques fins */}
            <circle cx="300" cy="300" r="275" stroke="url(#goldMetallicGrad)" strokeWidth="0.8" strokeDasharray="6 10" />
            <circle cx="300" cy="300" r="235" stroke="url(#goldMetallicGrad)" strokeWidth="1" strokeOpacity="0.5" />
            <circle cx="300" cy="300" r="195" stroke="url(#goldMetallicGrad)" strokeWidth="0.8" strokeDasharray="3 7" strokeOpacity="0.6" />
            <circle cx="300" cy="300" r="155" stroke="url(#goldMetallicGrad)" strokeWidth="1.2" strokeOpacity="0.7" />
            <circle cx="300" cy="300" r="115" stroke="url(#goldMetallicGrad)" strokeWidth="0.9" strokeDasharray="4 6" strokeOpacity="0.75" />
            <circle cx="300" cy="300" r="75" stroke="url(#goldMetallicGrad)" strokeWidth="0.6" strokeOpacity="0.5" />

            {/* Arcs d'ondes supérieures (écho au signal de la balise AfriSOS) */}
            <path d="M 230 190 A 90 90 0 0 1 370 190" stroke="url(#goldWaveGrad)" strokeWidth="1.4" strokeLinecap="round" />
            <path d="M 205 165 A 125 125 0 0 1 395 165" stroke="url(#goldWaveGrad)" strokeWidth="1.2" strokeLinecap="round" strokeDasharray="4 4" />
            <path d="M 180 140 A 160 160 0 0 1 420 140" stroke="url(#goldWaveGrad)" strokeWidth="1" strokeLinecap="round" />

            {/* Repères cardinaux et micro-points dorés discrets */}
            <circle cx="300" cy="25" r="2" fill="#D4AF37" />
            <circle cx="300" cy="575" r="2" fill="#D4AF37" />
            <circle cx="25" cy="300" r="2" fill="#D4AF37" />
            <circle cx="575" cy="300" r="2" fill="#D4AF37" />
            
            <circle cx="162" cy="162" r="1.5" fill="#F5D061" />
            <circle cx="438" cy="162" r="1.5" fill="#F5D061" />
            <circle cx="162" cy="438" r="1.5" fill="#F5D061" />
            <circle cx="438" cy="438" r="1.5" fill="#F5D061" />

            {/* Lignes axiales légères */}
            <line x1="300" y1="20" x2="300" y2="70" stroke="url(#goldMetallicGrad)" strokeWidth="0.8" strokeOpacity="0.5" />
            <line x1="300" y1="530" x2="300" y2="580" stroke="url(#goldMetallicGrad)" strokeWidth="0.8" strokeOpacity="0.5" />
            <line x1="20" y1="300" x2="70" y2="300" stroke="url(#goldMetallicGrad)" strokeWidth="0.8" strokeOpacity="0.5" />
            <line x1="530" y1="300" x2="580" y2="300" stroke="url(#goldMetallicGrad)" strokeWidth="0.8" strokeOpacity="0.5" />
          </g>
        </svg>
      </div>

      {/* 4. CONTENU PRINCIPAL PARFAITEMENT CENTRÉ */}
      <div className="relative z-10 flex flex-col items-center justify-center space-y-6 max-w-sm mx-auto px-4">
        
        {/* Logo AfriSOS complet (symbole officiel + AFRI[SOS] + Veille • Alerte • Protège) */}
        <div className="transform transition-transform duration-300 hover:scale-102 shrink-0">
          <AfriSOSLogo
            variant="full"
            theme={isDark ? 'dark' : 'light'}
            size="lg"
            showTagline={true}
            animated={false}
          />
        </div>

        {/* 5. CONTENEUR ÉLÉGANT IVOIRE & OR POUR L'INDICATEUR ET LE STATUT */}
        <div 
          className={`w-full max-w-[280px] p-4 rounded-3xl backdrop-blur-md transition-all duration-300 flex flex-col items-center space-y-3.5 border ${
            isDark 
              ? 'bg-[#0A0A0A]/85 border-[#D4AF37]/30 shadow-[0_8px_25px_-6px_rgba(212,175,55,0.25)]' 
              : 'bg-[#FFFDF8]/90 border-[#D4AF37]/40 shadow-[0_8px_25px_-6px_rgba(212,175,55,0.18),0_2px_8px_-2px_rgba(180,140,40,0.08)]'
          }`}
        >
          {/* Anneau de progression doré fluide */}
          <div className="relative w-8 h-8 flex items-center justify-center">
            <div 
              className="absolute inset-0 rounded-full border-2 border-[#D4AF37]/25 border-t-[#D4AF37] border-r-[#F5D061] animate-spin"
              style={{
                boxShadow: isDark 
                  ? '0 0 14px rgba(212, 175, 55, 0.4)' 
                  : '0 0 12px rgba(212, 175, 55, 0.3)'
              }}
            />
            <div className="w-1.5 h-1.5 rounded-full bg-[#D4AF37] shadow-[0_0_6px_rgba(212,175,55,0.8)]" />
          </div>

          {/* Messages d'état */}
          <div className="space-y-1.5">
            <p className={`text-xs font-semibold tracking-wide font-sans ${
              isDark ? 'text-[#EDE8DC]' : 'text-[#171513]'
            }`}>
              Vérification de la session en cours...
            </p>
            
            <div className="flex items-center justify-center gap-1.5 text-[10px] font-mono tracking-widest uppercase font-black text-[#A98720] dark:text-[#D4AF37]">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_6px_rgba(16,185,129,0.7)]" />
              <span>RÉSEAU SÉCURISÉ</span>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};


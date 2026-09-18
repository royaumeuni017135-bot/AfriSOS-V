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
      className={`fixed inset-0 z-[9999] min-h-screen w-full flex flex-col items-center justify-center p-6 text-center select-none transition-colors duration-300 ${
        isDark 
          ? 'bg-[#050505] text-[#FFFFFF]' 
          : 'bg-[#FFFFFF] text-[#171513]'
      }`}
      style={{
        backgroundColor: isDark ? '#050505' : '#FFFFFF',
      }}
    >
      {/* Arrière-plan continu avec subtil halo doré et arcs élégants inspirés du bouclier */}
      <div className="absolute inset-0 pointer-events-none flex items-center justify-center overflow-hidden">
        {/* Dégradé radial ultra-doux (fond continu sans coupure) */}
        <div 
          className="absolute inset-0 transition-opacity duration-300"
          style={{
            background: isDark 
              ? 'radial-gradient(circle at 50% 50%, rgba(212, 175, 55, 0.05) 0%, rgba(5, 5, 5, 0.95) 70%, #050505 100%)'
              : 'radial-gradient(circle at 50% 50%, rgba(251, 249, 244, 0.8) 0%, rgba(247, 244, 236, 0.4) 60%, #FFFFFF 100%)'
          }}
        />

        {/* Arcs géométriques ultra-fins en filigrane doré noble */}
        <svg 
          className="w-[320px] h-[320px] sm:w-[420px] sm:h-[420px] opacity-35 dark:opacity-20 transition-opacity duration-300" 
          viewBox="0 0 400 400" 
          fill="none" 
          xmlns="http://www.w3.org/2000/svg"
        >
          <circle cx="200" cy="200" r="180" stroke="#D4AF37" strokeWidth="1" strokeDasharray="4 8" />
          <circle cx="200" cy="200" r="140" stroke="#D4AF37" strokeWidth="0.8" strokeOpacity="0.6" />
          <circle cx="200" cy="200" r="95" stroke="#D4AF37" strokeWidth="0.5" strokeOpacity="0.4" />
        </svg>
      </div>

      {/* Contenu principal parfaitement centré */}
      <div className="relative z-10 flex flex-col items-center justify-center space-y-6 max-w-xs mx-auto">
        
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

        {/* Indicateur de chargement & Statut opérationnel */}
        <div className="flex flex-col items-center space-y-3.5 pt-1">
          {/* Anneau de progression doré fluide */}
          <div className="relative w-8 h-8 flex items-center justify-center">
            <div 
              className="absolute inset-0 rounded-full border-2 border-[#D4AF37]/25 border-t-[#D4AF37] border-r-[#D4AF37]/80 animate-spin"
              style={{
                boxShadow: isDark 
                  ? '0 0 12px rgba(212, 175, 55, 0.35)' 
                  : '0 0 10px rgba(212, 175, 55, 0.25)'
              }}
            />
            <div className="w-1.5 h-1.5 rounded-full bg-[#D4AF37]" />
          </div>

          {/* Messages d'état */}
          <div className="space-y-1.5">
            <p className={`text-xs font-semibold tracking-wide font-sans ${
              isDark ? 'text-[#EDE8DC]' : 'text-[#3E3A35]'
            }`}>
              Vérification de la session en cours...
            </p>
            
            <div className="flex items-center justify-center gap-1.5 text-[10px] font-mono tracking-widest uppercase font-bold text-[#A98720] dark:text-[#D4AF37]">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_6px_rgba(16,185,129,0.6)]" />
              <span>RÉSEAU SÉCURISÉ</span>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};

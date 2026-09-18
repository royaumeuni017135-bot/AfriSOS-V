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
      const dark = document.documentElement.classList.contains('dark');
      setIsDark(dark);
    };
    checkTheme();

    const observer = new MutationObserver(checkTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class']
    });

    return () => observer.disconnect();
  }, []);

  return (
    <div className="fixed inset-0 z-[9999] min-h-screen w-full bg-[#FBF9F4] dark:bg-[#050505] flex flex-col items-center justify-center p-6 text-center text-[#171513] dark:text-[#F5F1E6] select-none animate-in fade-in duration-300">
      {/* Halo lumineux doré d'arrière-plan */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-[#D4AF37]/10 dark:bg-[#D4AF37]/15 rounded-full blur-3xl pointer-events-none animate-pulse" />

      <div className="relative flex flex-col items-center space-y-6 max-w-xs">
        {/* Logo AfriSOS complet transparent (symbole royal + AFRI[SOS] + Veille • Alerte • Protège) */}
        <div className="transform transition-transform duration-500 hover:scale-105">
          <AfriSOSLogo
            variant="full"
            theme={isDark ? 'dark' : 'light'}
            size="lg"
            showTagline={true}
            animated={false}
          />
        </div>

        {/* Animation raffinée de chargement dorée */}
        <div className="flex flex-col items-center space-y-3 pt-2">
          {/* Anneau doré fin avec effet de lueur et point central */}
          <div className="relative w-8 h-8 flex items-center justify-center">
            <div className="absolute inset-0 rounded-full border-2 border-[#D4AF37]/25 dark:border-[#D4AF37]/20 border-t-[#D4AF37] border-r-[#D4AF37]/80 animate-spin shadow-[0_0_14px_rgba(212,175,55,0.4)]" />
            <div className="w-1.5 h-1.5 rounded-full bg-[#D4AF37] shadow-[0_0_6px_#D4AF37]" />
          </div>

          {/* Statut de vérification de session */}
          <div className="space-y-1">
            <p className="text-xs font-medium tracking-wide text-gray-600 dark:text-gray-300 font-sans">
              Vérification de la session en cours...
            </p>
            <div className="flex items-center justify-center gap-1.5 text-[10px] font-mono text-[#A98720] dark:text-[#D4AF37]/80 tracking-widest uppercase font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400/90 animate-pulse" />
              <span>Réseau Sécurisé</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

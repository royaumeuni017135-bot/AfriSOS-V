import React, { useState, useEffect } from 'react';

export interface AfriSOSLogoProps {
  variant?: 'full' | 'symbol' | 'compact' | 'icon';
  theme?: 'dark' | 'light' | 'gold' | 'system';
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showTagline?: boolean;
  className?: string;
  animated?: boolean;
  monochrome?: boolean;
}

/**
 * Official AfriSOS Master Brand Logo Component
 * Intégration transparente et harmonieuse aux thèmes Clair (Ivoire & Or) & Sombre (Noir & Or).
 * Conserve 100% des détails du symbole maître : grand A doré, bouclier, cercle,
 * ondes de signal, silhouette de l'Afrique, balise rouge et reflets dorés.
 */
export const AfriSOSLogo: React.FC<AfriSOSLogoProps> = ({
  variant = 'full',
  theme,
  size = 'md',
  showTagline = true,
  className = '',
  animated = false
}) => {
  // Détection dynamique et réactive du thème actif de l'application
  const [activeIsDark, setActiveIsDark] = useState<boolean>(() => {
    if (theme === 'dark') return true;
    if (theme === 'light') return false;
    if (typeof document !== 'undefined') {
      return document.documentElement.classList.contains('dark');
    }
    return false;
  });

  useEffect(() => {
    if (theme === 'dark') {
      setActiveIsDark(true);
      return;
    }
    if (theme === 'light') {
      setActiveIsDark(false);
      return;
    }

    const checkTheme = () => {
      const isDarkClass = document.documentElement.classList.contains('dark');
      setActiveIsDark(isDarkClass);
    };

    checkTheme();

    // Observer les changements de classe sur <html> pour réagir instantanément
    const observer = new MutationObserver(() => {
      checkTheme();
    });

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class']
    });

    return () => observer.disconnect();
  }, [theme]);

  const isLight = !activeIsDark;

  // Master High-Resolution Transparent PNG assets for crisp direct GPU rendering
  // (Prevents double-resampling anti-aliasing blur from SVG raster embedding)
  const symbolSrc = isLight 
    ? '/branding/afrisos-symbol-light.png' 
    : '/branding/afrisos-symbol-dark.png';

  const logoSrc = isLight 
    ? '/branding/afrisos-logo-light.svg' 
    : '/branding/afrisos-logo.svg';

  // Fallback handler if direct PNG or SVG path needs fallback
  const handleImageError = (e: React.SyntheticEvent<HTMLImageElement, Event>, fallbackSrc: string) => {
    const target = e.currentTarget;
    if (target.src !== fallbackSrc) {
      target.src = fallbackSrc;
    }
  };

  // Symbol sizes (1:1 ratio)
  const symbolSizes = {
    xs: 'w-6 h-6',
    sm: 'w-9 h-9',
    md: 'w-12 h-12',
    lg: 'w-16 h-16',
    xl: 'w-24 h-24'
  };

  // Full master logo sizes
  const fullLogoSizes = {
    xs: 'w-24 h-24 max-w-[96px]',
    sm: 'w-36 h-36 max-w-[144px]',
    md: 'w-48 h-48 max-w-[192px]',
    lg: 'w-60 h-60 max-w-[240px]',
    xl: 'w-72 h-72 max-w-[280px]'
  };

  const animClass = animated ? 'animate-pulse' : '';

  // Enhanced contrast & sharpness filters for gold details and red beacon
  const imageFilterStyle: React.CSSProperties = {
    imageRendering: 'crisp-edges',
    WebkitFontSmoothing: 'antialiased',
    filter: isLight 
      ? 'contrast(1.05) brightness(1.02) saturate(1.04)' 
      : 'contrast(1.06) brightness(1.05) saturate(1.06) drop-shadow(0 2px 8px rgba(212,175,55,0.18))',
    backfaceVisibility: 'hidden',
    transform: 'translateZ(0)'
  };

  // Standalone Symbol (e.g. Header bar, Small badges, Founder header)
  if (variant === 'symbol' || variant === 'icon') {
    return (
      <div className={`inline-flex items-center justify-center shrink-0 bg-transparent ${className}`}>
        <img
          src={symbolSrc}
          alt="AfriSOS"
          className={`${symbolSizes[size] || symbolSizes.md} object-contain shrink-0 ${animClass}`}
          style={imageFilterStyle}
          loading="eager"
          decoding="async"
          onError={(e) => handleImageError(e, isLight ? '/branding/afrisos-symbol-light.svg' : '/branding/afrisos-symbol.svg')}
        />
      </div>
    );
  }

  // Compact Horizontal format (Symbol + Text side by side)
  if (variant === 'compact') {
    return (
      <div className={`inline-flex items-center gap-2.5 shrink-0 bg-transparent ${className}`}>
        <img
          src={symbolSrc}
          alt="AfriSOS"
          className={`${symbolSizes[size] || symbolSizes.sm} object-contain shrink-0 ${animClass}`}
          style={imageFilterStyle}
          loading="eager"
          decoding="async"
          onError={(e) => handleImageError(e, isLight ? '/branding/afrisos-symbol-light.svg' : '/branding/afrisos-symbol.svg')}
        />
        <div className="flex flex-col">
          <span className={`font-black tracking-wider font-serif leading-none ${size === 'xs' ? 'text-sm' : size === 'sm' ? 'text-base' : 'text-lg'} ${isLight ? 'text-[#171513]' : 'text-white'}`}>
            <span className="text-[#D4AF37]">AFRI</span><span className="text-[#FF3B30]">SOS</span>
          </span>
          {showTagline && (
            <span className="text-[7.5px] font-bold tracking-widest uppercase text-gray-400 light:text-[#6B6661] mt-0.5">
              Veille • Alerte • Protège
            </span>
          )}
        </div>
      </div>
    );
  }

  // Full Master Brand Artwork (Centered for SplashScreen, Onboarding, Modals, Profile)
  return (
    <div className={`inline-flex flex-col items-center justify-center text-center shrink-0 bg-transparent ${className}`}>
      <img
        src={symbolSrc}
        alt="AfriSOS — Veille. Alerte. Protège."
        className={`${fullLogoSizes[size] || fullLogoSizes.md} object-contain shrink-0 ${animClass}`}
        style={imageFilterStyle}
        loading="eager"
        decoding="async"
        onError={(e) => handleImageError(e, logoSrc)}
      />
    </div>
  );
};


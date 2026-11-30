import React from 'react';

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
 * Rétablit fidèlement le logo maître d'origine :
 * - Grand « A » et « C » / bouclier protecteur noir & or
 * - Silhouette géographique d'Afrique & ondes de transmission dorées
 * - Balise rouge d'intervention d'urgence au sommet
 * - Cercle extérieur doré biseauté sur fond minéral épuré
 * - Typographie officielle AFRI (Or) SOS (Rouge) et devise "Veille • Alerte • Protège"
 */
export const AfriSOSLogo: React.FC<AfriSOSLogoProps> = ({
  variant = 'full',
  size = 'md',
  showTagline = true,
  className = '',
  animated = false
}) => {
  // Dimensionnement du symbole (ratio 1:1)
  const symbolSizeClasses: Record<string, string> = {
    xs: 'w-6 h-6',
    sm: 'w-9 h-9',
    md: 'w-12 h-12',
    lg: 'w-16 h-16',
    xl: 'w-24 h-24'
  };

  // Dimensionnement du logo complet vertical
  const fullSizeClasses: Record<string, string> = {
    xs: 'w-20 h-20 max-w-[80px]',
    sm: 'w-28 h-28 max-w-[112px]',
    md: 'w-40 h-40 max-w-[160px]',
    lg: 'w-52 h-52 max-w-[208px]',
    xl: 'w-64 h-64 max-w-[256px]'
  };

  const animClass = animated ? 'animate-pulse' : '';

  // Master High-Resolution Transparent Assets
  const symbolSrc = '/branding/afrisos-symbol-dark-384.png'; // version légère (139 Ko au lieu de 1,1 Mo), même logo
  const fallbackSvg = '/branding/afrisos-symbol.svg';

  const handleImageError = (e: React.SyntheticEvent<HTMLImageElement, Event>) => {
    const target = e.currentTarget;
    if (target.src !== fallbackSvg) {
      target.src = fallbackSvg;
    }
  };

  // Image rendering filter style ensuring high fidelity
  const imageFilterStyle: React.CSSProperties = {
    imageRendering: 'crisp-edges',
    WebkitFontSmoothing: 'antialiased',
    filter: 'drop-shadow(0 2px 8px rgba(212,175,55,0.22))',
    backfaceVisibility: 'hidden',
    transform: 'translateZ(0)'
  };

  // Rendu du symbole officiel d'origine
  const renderOfficialSymbol = (customClasses: string) => (
    <picture>
      <source srcSet="/branding/afrisos-symbol-dark-384.webp" type="image/webp" />
      <img
        src={symbolSrc}
        alt="Symbole Officiel AfriSOS"
        className={`${customClasses} object-contain shrink-0 select-none ${animClass}`}
        style={imageFilterStyle}
        loading="eager"
        decoding="async"
        onError={handleImageError}
      />
    </picture>
  );

  // Variante 1 : Symbole seul (Header, Marqueurs, Badges, Notifications)
  if (variant === 'symbol' || variant === 'icon') {
    return (
      <div className={`inline-flex items-center justify-center shrink-0 bg-transparent ${className}`}>
        {renderOfficialSymbol(symbolSizeClasses[size] || symbolSizeClasses.md)}
      </div>
    );
  }

  // Variante 2 : Format Compact Horizontal (Symbole + Titre AFRI / SOS)
  if (variant === 'compact') {
    return (
      <div className={`inline-flex items-center gap-2.5 shrink-0 bg-transparent ${className}`}>
        {renderOfficialSymbol(symbolSizeClasses[size] || symbolSizeClasses.sm)}
        <div className="flex flex-col text-left">
          <div className="flex items-center font-black tracking-wider leading-none">
            <span className={`text-[#D4AF37] font-black ${size === 'xs' ? 'text-xs' : size === 'sm' ? 'text-sm' : 'text-base'}`}>
              AFRI
            </span>
            <span className={`text-[#EF4444] font-black ${size === 'xs' ? 'text-xs' : size === 'sm' ? 'text-sm' : 'text-base'}`}>
              SOS
            </span>
          </div>
          {showTagline && (
            <span className="text-[7.5px] font-bold tracking-widest uppercase text-[#D4AF37]/90 dark:text-[#D4AF37]/80 mt-0.5">
              Veille • Alerte • Protège
            </span>
          )}
        </div>
      </div>
    );
  }

  // Variante 3 : Master Brand Logo Complet (Centré vertical pour Onboarding, Modals, Profil)
  return (
    <div className={`inline-flex flex-col items-center justify-center text-center shrink-0 bg-transparent ${className}`}>
      {renderOfficialSymbol(fullSizeClasses[size] || fullSizeClasses.md)}
      
      {/* Typographie officielle de marque AfriSOS */}
      <div className="flex items-center justify-center font-black tracking-widest mt-2 leading-none">
        <span className={`text-[#D4AF37] font-black font-serif ${size === 'xs' ? 'text-sm' : size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-xl'}`}>
          AFRI
        </span>
        <span className={`text-[#EF4444] font-black font-serif ${size === 'xs' ? 'text-sm' : size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-xl'}`}>
          SOS
        </span>
      </div>

      {showTagline && (
        <span className="text-[9px] font-mono font-bold tracking-[0.22em] uppercase text-[#D4AF37]/90 dark:text-[#D4AF37]/80 mt-1">
          VEILLE • ALERTE • PROTÈGE
        </span>
      )}
    </div>
  );
};




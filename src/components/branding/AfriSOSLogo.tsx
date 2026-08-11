import React from 'react';

export interface AfriSOSLogoProps {
  variant?: 'full' | 'symbol' | 'compact' | 'icon';
  theme?: 'dark' | 'light';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showTagline?: boolean;
  className?: string;
  animated?: boolean;
}

export const AfriSOSLogo: React.FC<AfriSOSLogoProps> = ({
  variant = 'full',
  theme = 'dark',
  size = 'md',
  showTagline = true,
  className = '',
  animated = false
}) => {
  const isDark = theme === 'dark';

  // Dimension presets
  const sizeMap = {
    sm: { symbol: 32, text: 'text-sm', tagline: 'text-[9px]' },
    md: { symbol: 44, text: 'text-xl', tagline: 'text-[10px]' },
    lg: { symbol: 68, text: 'text-2xl', tagline: 'text-xs' },
    xl: { symbol: 96, text: 'text-4xl', tagline: 'text-sm' }
  };

  const dims = sizeMap[size];

  // SVG Symbol Graphic - Iconic "A" with Integrated Emergency SOS Signal
  const SymbolGraphic = (
    <svg 
      viewBox="0 0 512 512" 
      width={dims.symbol} 
      height={dims.symbol} 
      className={`shrink-0 ${animated ? 'animate-pulse' : ''}`}
      aria-label="AfriSOS Symbol A - Signal d'urgence"
      role="img"
    >
      <defs>
        <radialGradient id="afrisosBgGrad" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={isDark ? "#121212" : "#FFFFFF"} />
          <stop offset="100%" stopColor={isDark ? "#000000" : "#F5F1E6"} />
        </radialGradient>

        <linearGradient id="afrisosGoldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFF2BF" />
          <stop offset="30%" stopColor="#D4AF37" />
          <stop offset="75%" stopColor="#A88219" />
          <stop offset="100%" stopColor="#F5D061" />
        </linearGradient>

        <linearGradient id="afrisosGoldSoft" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#F5D061" />
          <stop offset="100%" stopColor="#967114" />
        </linearGradient>

        <radialGradient id="afrisosBeaconGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#D4AF37" stopOpacity="1" />
          <stop offset="50%" stopColor="#FF3B30" stopOpacity="0.8" />
          <stop offset="100%" stopColor="#D4AF37" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Outer App Container (Only rendered when variant is 'icon' or inside rounded badges) */}
      {variant === 'icon' && (
        <rect width="512" height="512" rx="128" fill="url(#afrisosBgGrad)" stroke="url(#afrisosGoldGrad)" strokeWidth="8" />
      )}

      {/* 1. SOS EMERGENCY SIGNAL ARCS (Integrated at Crown of 'A') */}
      <path 
        d="M 186 68 A 80 80 0 0 1 326 68" 
        fill="none" 
        stroke="url(#afrisosGoldGrad)" 
        strokeWidth="10" 
        strokeLinecap="round" 
      />
      <path 
        d="M 154 44 A 120 120 0 0 1 358 44" 
        fill="none" 
        stroke="url(#afrisosGoldGrad)" 
        strokeWidth="8" 
        strokeLinecap="round" 
        opacity="0.8" 
      />
      <path 
        d="M 122 20 A 160 160 0 0 1 390 20" 
        fill="none" 
        stroke="url(#afrisosGoldGrad)" 
        strokeWidth="6" 
        strokeLinecap="round" 
        opacity="0.5" 
      />

      {/* 2. APEX BEACON DIAMOND (Crown Pulse Core) */}
      <circle cx="256" cy="98" r="24" fill="url(#afrisosBeaconGlow)" opacity="0.6" />
      <path 
        d="M 256 78 L 270 98 L 256 118 L 242 98 Z" 
        fill="url(#afrisosGoldGrad)" 
      />

      {/* 3. ICONIC LETTER "A" CHEVRON LEGS */}
      <path 
        d="M 256 110 L 118 425 L 180 425 L 256 250 L 332 425 L 394 425 Z" 
        fill="url(#afrisosGoldGrad)" 
      />

      {/* 4. EMERGENCY CROSSBAR & SHIELD BRIDGE */}
      <path 
        d="M 172 315 L 340 315 L 324 355 L 188 355 Z" 
        fill="url(#afrisosGoldGrad)" 
      />

      {/* 5. INNER PROTECTION SHIELD CORE */}
      <path 
        d="M 256 325 L 292 352 C 292 396 256 422 256 422 C 256 422 220 396 220 352 Z" 
        fill={isDark ? "#121212" : "#FFFFFF"} 
        stroke="url(#afrisosGoldGrad)" 
        strokeWidth="4" 
        strokeLinejoin="round" 
      />

      {/* 6. CENTRAL ALERT NODE IN SHIELD */}
      <circle cx="256" cy="365" r="8" fill="#FF3B30" />
      <circle cx="256" cy="365" r="4" fill="#FFFFFF" />
    </svg>
  );

  if (variant === 'symbol' || variant === 'icon') {
    return <div className={`inline-flex items-center justify-center ${className}`}>{SymbolGraphic}</div>;
  }

  if (variant === 'compact') {
    return (
      <div className={`inline-flex items-center gap-2.5 ${className}`}>
        {SymbolGraphic}
        <span className={`font-black tracking-wider font-serif ${dims.text} ${isDark ? 'text-[#F5F1E6]' : 'text-[#000000]'}`}>
          AFRI<span className="text-[#D4AF37]">SOS</span>
        </span>
      </div>
    );
  }

  // Variant "full"
  return (
    <div className={`flex flex-col items-center text-center gap-2.5 ${className}`}>
      {SymbolGraphic}
      
      <div>
        <h1 className={`font-black tracking-widest font-serif leading-none ${dims.text} ${isDark ? 'text-[#F5F1E6]' : 'text-[#000000]'}`}>
          AFRI<span className="text-[#D4AF37]">SOS</span>
        </h1>

        {showTagline && (
          <p className={`font-extrabold tracking-widest uppercase mt-1.5 ${dims.tagline} text-[#D4AF37]`}>
            Votre sécurité. Notre communauté.
          </p>
        )}
      </div>
    </div>
  );
};

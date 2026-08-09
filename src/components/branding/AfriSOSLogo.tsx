import React from 'react';

export interface AfriSOSLogoProps {
  variant?: 'full' | 'symbol' | 'compact';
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
    sm: { symbol: 28, text: 'text-sm', tagline: 'text-[9px]' },
    md: { symbol: 40, text: 'text-lg', tagline: 'text-[10px]' },
    lg: { symbol: 64, text: 'text-2xl', tagline: 'text-xs' },
    xl: { symbol: 96, text: 'text-4xl', tagline: 'text-sm' }
  };

  const dims = sizeMap[size];

  // SVG Symbol Component
  const SymbolGraphic = (
    <svg 
      viewBox="0 0 512 512" 
      width={dims.symbol} 
      height={dims.symbol} 
      className={`shrink-0 ${animated ? 'animate-pulse' : ''}`}
    >
      <defs>
        <radialGradient id="logoBgGrad" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={isDark ? "#1E2738" : "#FFFFFF"} />
          <stop offset="100%" stopColor={isDark ? "#0B0F17" : "#F5F2EB"} />
        </radialGradient>

        <linearGradient id="logoGoldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFE082" />
          <stop offset="40%" stopColor="#D4AF37" />
          <stop offset="80%" stopColor="#AA7C11" />
          <stop offset="100%" stopColor="#F3C649" />
        </linearGradient>

        <radialGradient id="logoAlertGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FF3B30" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#D4AF37" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Rounded Container Background */}
      <rect width="512" height="512" rx="120" fill="url(#logoBgGrad)" />

      {/* Shield Outline */}
      <path 
        d="M 256 64 C 340 64 400 90 400 180 C 400 310 300 400 256 438 C 212 400 112 310 112 180 C 112 90 172 64 256 64 Z" 
        fill={isDark ? "#121824" : "#FFFFFF"} 
        stroke="url(#logoGoldGrad)" 
        strokeWidth="14" 
        strokeLinejoin="round"
      />

      {/* Africa Map Silhouette */}
      <path 
        d="M 230 135 C 245 132, 275 130, 295 142 C 305 150, 318 165, 310 180 C 305 190, 290 195, 295 208 C 300 220, 285 240, 275 255 C 268 268, 260 282, 256 295 C 252 282, 245 268, 240 255 C 235 240, 222 230, 212 215 C 202 200, 195 185, 200 170 C 205 155, 218 140, 230 135 Z" 
        fill="url(#logoGoldGrad)" 
      />

      {/* Madagascar */}
      <path d="M 315 235 C 318 230, 322 245, 318 255 C 315 260, 312 245, 315 235 Z" fill="url(#logoGoldGrad)" />

      {/* Beacon Center SOS Pulse */}
      <circle cx="240" cy="195" r="32" fill="url(#logoAlertGlow)" />
      <circle cx="240" cy="195" r="10" fill="#FFFFFF" />
      <circle cx="240" cy="195" r="5" fill="#D4AF37" />
    </svg>
  );

  if (variant === 'symbol') {
    return <div className={`inline-flex items-center justify-center ${className}`}>{SymbolGraphic}</div>;
  }

  if (variant === 'compact') {
    return (
      <div className={`inline-flex items-center gap-2 ${className}`}>
        {SymbolGraphic}
        <span className={`font-black tracking-tight font-serif ${dims.text} ${isDark ? 'text-white' : 'text-gray-900'}`}>
          AFRI<span className="text-[#D4AF37]">SOS</span>
        </span>
      </div>
    );
  }

  // Variant "full"
  return (
    <div className={`flex flex-col items-center text-center gap-2 ${className}`}>
      {SymbolGraphic}
      
      <div>
        <h1 className={`font-black tracking-widest font-serif leading-none ${dims.text} ${isDark ? 'text-white' : 'text-gray-900'}`}>
          AFRI<span className="text-[#D4AF37]">SOS</span>
        </h1>

        {showTagline && (
          <p className={`font-extrabold tracking-widest uppercase mt-1 ${dims.tagline} text-[#D4AF37]`}>
            Votre sécurité. Notre communauté.
          </p>
        )}
      </div>
    </div>
  );
};

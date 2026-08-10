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
          <stop offset="0%" stopColor={isDark ? "#121212" : "#FFFFFF"} />
          <stop offset="100%" stopColor={isDark ? "#000000" : "#F7F3E9"} />
        </radialGradient>

        <linearGradient id="logoGoldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFE599" />
          <stop offset="35%" stopColor="#D4AF37" />
          <stop offset="75%" stopColor="#AA7C11" />
          <stop offset="100%" stopColor="#F3C649" />
        </linearGradient>

        <linearGradient id="logoGoldSoftGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#F5D061" />
          <stop offset="100%" stopColor="#B8860B" />
        </linearGradient>

        <radialGradient id="logoPinGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FF3B30" stopOpacity="0.9" />
          <stop offset="70%" stopColor="#D4AF37" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#FF3B30" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Rounded Container Background */}
      <rect width="512" height="512" rx="120" fill="url(#logoBgGrad)" />

      {/* 1. SIGNAL WAVES */}
      <path d="M 212 55 A 52 52 0 0 1 300 55" fill="none" stroke="url(#logoGoldGrad)" strokeWidth="6" strokeLinecap="round" />
      <path d="M 188 38 A 82 82 0 0 1 324 38" fill="none" stroke="url(#logoGoldGrad)" strokeWidth="5" strokeLinecap="round" opacity="0.8" />
      <path d="M 164 21 A 112 112 0 0 1 348 21" fill="none" stroke="url(#logoGoldGrad)" strokeWidth="4" strokeLinecap="round" opacity="0.5" />

      {/* 2. DYNAMIC ORBIT ARC */}
      <path d="M 80 230 C 65 330 140 440 256 478 C 372 440 447 330 432 230" fill="none" stroke="url(#logoGoldGrad)" strokeWidth="4" strokeDasharray="10 8" opacity="0.6" />

      {/* 3. SHIELD */}
      <path 
        d="M 256 80 C 348 80 408 106 408 200 C 408 335 306 428 256 458 C 206 428 104 335 104 200 C 104 106 164 80 256 80 Z" 
        fill={isDark ? "#121212" : "#FFFFFF"} 
        stroke="url(#logoGoldGrad)" 
        strokeWidth="12" 
        strokeLinejoin="round"
      />

      {/* 4. STYLIZED 'A' */}
      <path d="M 256 118 L 165 315 L 198 315 L 256 188 L 314 315 L 347 315 Z" fill="url(#logoGoldGrad)" />
      <path d="M 192 250 L 320 250 L 310 270 L 202 270 Z" fill="url(#logoGoldGrad)" />

      {/* 5. AFRICA CONTINENT SILHOUETTE */}
      <path 
        d="M 235 242 C 248 238, 272 236, 288 248 C 298 256, 310 270, 302 285 C 298 295, 285 300, 288 312 C 292 322, 280 340, 270 355 C 264 366, 258 380, 256 392 C 254 380, 248 366, 242 355 C 236 340, 225 330, 218 315 C 210 300, 202 285, 208 272 C 214 258, 224 246, 235 242 Z" 
        fill="url(#logoGoldSoftGrad)" 
        opacity="0.95"
      />
      <path d="M 310 325 C 313 320, 317 332, 313 342 C 310 345, 308 332, 310 325 Z" fill="url(#logoGoldSoftGrad)" />

      {/* 6. LOCATION PIN & BEACON */}
      <circle cx="242" cy="285" r="28" fill="url(#logoPinGlow)" />
      <path d="M 242 268 C 233 268, 225 276, 225 285 C 225 298, 242 314, 242 314 C 242 314, 259 298, 259 285 C 259 276, 251 268, 242 268 Z" fill="#FF3B30" stroke="#FFFFFF" strokeWidth="2" />
      <circle cx="242" cy="284" r="4.5" fill="#FFFFFF" />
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

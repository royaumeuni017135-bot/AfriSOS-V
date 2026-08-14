import React from 'react';

export interface AfriSOSLogoProps {
  variant?: 'full' | 'symbol' | 'compact' | 'icon';
  theme?: 'dark' | 'light' | 'gold';
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showTagline?: boolean;
  className?: string;
  animated?: boolean;
  monochrome?: boolean;
  simplified?: boolean;
}

/**
 * Official AfriSOS Royal Security & Mobility Emblem
 * 
 * Geometry:
 * - Core Architectural "A": Symbolizing AfriSOS, Alert, Assistance, Africa, Action
 * - Ascending Road & Navigation Axis: Central perspective corridor running up through the 'A'
 * - Forward Navigation Arrow: Precision guidance vector pointing to the apex
 * - Royal Faceted Geometry: 3D Ashanti/Kente inspired metallic gold facets
 * - Protection Shield Rim: Integrated crossbar & shield contour
 * - Intelligence Radar Halo: Fine signal arcs & communication nodes
 */
export const AfriSOSLogo: React.FC<AfriSOSLogoProps> = ({
  variant = 'full',
  theme = 'dark',
  size = 'md',
  showTagline = true,
  className = '',
  animated = false,
  monochrome = false,
  simplified = false
}) => {
  const isDark = theme === 'dark';
  const isGoldOnly = theme === 'gold';

  // Dimension presets
  const sizeMap = {
    xs: { symbol: 24, text: 'text-xs', tagline: 'text-[8px]', gap: 'gap-1.5' },
    sm: { symbol: 36, text: 'text-sm', tagline: 'text-[9px]', gap: 'gap-2' },
    md: { symbol: 52, text: 'text-xl', tagline: 'text-[10px]', gap: 'gap-2.5' },
    lg: { symbol: 76, text: 'text-2xl', tagline: 'text-xs', gap: 'gap-3' },
    xl: { symbol: 108, text: 'text-4xl', tagline: 'text-sm', gap: 'gap-3.5' }
  };

  const dims = sizeMap[size] || sizeMap.md;

  // Decide if we use simplified emblem (e.g. for small sizes or explicitly requested)
  const isSimplified = simplified || size === 'xs' || size === 'sm';

  // Render SVG Graphic
  const SymbolGraphic = (
    <svg 
      viewBox="0 0 512 512" 
      width={dims.symbol} 
      height={dims.symbol} 
      className={`shrink-0 transition-transform duration-300 ${animated ? 'animate-pulse' : ''}`}
      aria-label="Emblème Officiel AfriSOS - Securité & Mobility"
      role="img"
    >
      <defs>
        {/* Dark Container BG */}
        <radialGradient id="afrisosEmblemBgDark" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#141414" />
          <stop offset="60%" stopColor="#0A0A0A" />
          <stop offset="100%" stopColor="#050505" />
        </radialGradient>

        {/* Light Container BG */}
        <radialGradient id="afrisosEmblemBgLight" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#F7F4EC" />
        </radialGradient>

        {/* Royal Gold Primary Metal Gradient */}
        <linearGradient id="afrisosGoldPrimary" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFF5D0" />
          <stop offset="22%" stopColor="#E6C65A" />
          <stop offset="55%" stopColor="#D4AF37" />
          <stop offset="82%" stopColor="#A98720" />
          <stop offset="100%" stopColor="#F3D982" />
        </linearGradient>

        {/* Royal Gold Light Highlight Facet */}
        <linearGradient id="afrisosGoldLight" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFF9E6" />
          <stop offset="50%" stopColor="#F3D982" />
          <stop offset="100%" stopColor="#C6A15B" />
        </linearGradient>

        {/* Royal Gold Deep Shadow Bevel */}
        <linearGradient id="afrisosGoldDark" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#A98720" />
          <stop offset="50%" stopColor="#7E6212" />
          <stop offset="100%" stopColor="#54400A" />
        </linearGradient>

        {/* Ascending Road Gradient */}
        <linearGradient id="afrisosRoadGrad" x1="0%" y1="100%" x2="0%" y2="0%">
          <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.15" />
          <stop offset="50%" stopColor="#E6C65A" stopOpacity="0.8" />
          <stop offset="100%" stopColor="#FFF5D0" stopOpacity="1" />
        </linearGradient>

        {/* Radar Halo Pulse Glow */}
        <radialGradient id="afrisosCrownGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.45" />
          <stop offset="60%" stopColor="#D4AF37" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#D4AF37" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* 0. ICON CONTAINER (Only for variant="icon") */}
      {variant === 'icon' && (
        <>
          <rect 
            width="512" 
            height="512" 
            rx="128" 
            fill={isDark ? "url(#afrisosEmblemBgDark)" : "url(#afrisosEmblemBgLight)"} 
            stroke={monochrome ? (isDark ? "#FFFFFF" : "#171513") : "url(#afrisosGoldPrimary)"} 
            strokeWidth="8" 
          />
          <rect 
            x="12" 
            y="12" 
            width="488" 
            height="488" 
            rx="116" 
            fill="none" 
            stroke={monochrome ? "none" : "url(#afrisosGoldPrimary)"} 
            strokeWidth="1.5" 
            strokeDasharray="8 8" 
            opacity="0.3" 
          />
        </>
      )}

      {/* 1. INTELLIGENCE RADAR ARCS & SIGNAL NODES (Omitted in simplified mode) */}
      {!isSimplified && !monochrome && (
        <g id="radar-arcs">
          <path 
            d="M 166 85 A 110 110 0 0 1 346 85" 
            fill="none" 
            stroke="url(#afrisosGoldPrimary)" 
            strokeWidth="2" 
            strokeLinecap="round" 
            strokeDasharray="6 6" 
            opacity="0.6" 
          />
          <path 
            d="M 136 60 A 150 150 0 0 1 376 60" 
            fill="none" 
            stroke="url(#afrisosGoldPrimary)" 
            strokeWidth="1.5" 
            strokeLinecap="round" 
            opacity="0.4" 
          />
          <path 
            d="M 106 35 A 190 190 0 0 1 406 35" 
            fill="none" 
            stroke="url(#afrisosGoldPrimary)" 
            strokeWidth="1" 
            strokeLinecap="round" 
            opacity="0.2" 
          />

          {/* Precision Territorial Nodes */}
          <circle cx="256" cy="22" r="3" fill="url(#afrisosGoldLight)" />
          <circle cx="166" cy="85" r="2.5" fill="url(#afrisosGoldLight)" />
          <circle cx="346" cy="85" r="2.5" fill="url(#afrisosGoldLight)" />
        </g>
      )}

      {/* 2. CROWN CREST & BEACON GLOW */}
      <circle cx="256" cy="90" r="32" fill="url(#afrisosCrownGlow)" opacity="0.8" />

      {/* Apex Diamond Crest */}
      <path 
        d="M 256 55 L 274 85 L 256 112 L 238 85 Z" 
        fill={monochrome ? (isDark ? "#FFFFFF" : "#171513") : "url(#afrisosGoldLight)"} 
      />

      {/* 3. THE ARCHITECTURAL "A" LEGS (Monumental Metallic Pillars) */}
      
      {/* Left Main Pillar Facet */}
      <path 
        d="M 256 100 L 238 85 L 98 425 L 162 425 L 228 260 L 256 215 Z" 
        fill={monochrome ? (isDark ? "#FFFFFF" : "#171513") : "url(#afrisosGoldPrimary)"} 
      />
      {/* Left Inner Shadow Bevel */}
      {!monochrome && (
        <path 
          d="M 228 260 L 162 425 L 196 425 L 248 290 Z" 
          fill="url(#afrisosGoldDark)" 
        />
      )}

      {/* Right Main Pillar Facet */}
      <path 
        d="M 256 100 L 274 85 L 414 425 L 350 425 L 284 260 L 256 215 Z" 
        fill={monochrome ? (isDark ? "#FFFFFF" : "#171513") : "url(#afrisosGoldPrimary)"} 
      />
      {/* Right Inner Shadow Bevel */}
      {!monochrome && (
        <path 
          d="M 284 260 L 350 425 L 316 425 L 264 290 Z" 
          fill="url(#afrisosGoldDark)" 
        />
      )}

      {/* 4. MODERN ASHANTI DIAMOND CHEVRON (Center Apex Facet) */}
      {!monochrome && (
        <path 
          d="M 222 195 L 256 165 L 290 195 L 256 212 Z" 
          fill="url(#afrisosGoldLight)" 
          opacity="0.9" 
        />
      )}

      {/* 5. INTEGRATED PERSPECTIVE ROAD CORRIDOR & NAVIGATION AXIS */}
      
      {/* Ascending Road Surface Cutout */}
      <path 
        d="M 196 425 L 244 275 L 268 275 L 316 425 Z" 
        fill={isDark ? "#050505" : "#FFFFFF"} 
        opacity={monochrome ? "0" : "0.95"}
      />

      {/* Road Left Boundary Line */}
      <path 
        d="M 205 425 L 245 275 L 249 275 L 211 425 Z" 
        fill={monochrome ? (isDark ? "#FFFFFF" : "#171513") : "url(#afrisosRoadGrad)"} 
      />

      {/* Road Right Boundary Line */}
      <path 
        d="M 307 425 L 267 275 L 263 275 L 301 425 Z" 
        fill={monochrome ? (isDark ? "#FFFFFF" : "#171513") : "url(#afrisosRoadGrad)"} 
      />

      {/* Road Central Vector Lane (Dashed Centerline) */}
      {!isSimplified && (
        <line 
          x1="256" 
          y1="425" 
          x2="256" 
          y2="280" 
          stroke={monochrome ? (isDark ? "#FFFFFF" : "#171513") : "url(#afrisosGoldLight)"} 
          strokeWidth="4" 
          strokeDasharray="14 10" 
          strokeLinecap="round"
        />
      )}

      {/* FORWARD NAVIGATION ARROW NODE (Pointing to Apex) */}
      <path 
        d="M 256 128 L 278 172 L 256 160 L 234 172 Z" 
        fill={monochrome ? (isDark ? "#FFFFFF" : "#171513") : "url(#afrisosGoldLight)"} 
      />

      {/* 6. SHIELD CROSSBAR & RITUAL SECURITY RIM */}
      <path 
        d="M 170 282 L 342 282 L 330 306 L 182 306 Z" 
        fill={monochrome ? (isDark ? "#FFFFFF" : "#171513") : "url(#afrisosGoldPrimary)"} 
      />

      {/* Subtle Inner Protection Shield Outline */}
      {!isSimplified && !monochrome && (
        <path 
          d="M 256 312 L 288 338 C 288 378 256 402 256 402 C 256 402 224 378 224 338 Z" 
          fill="none" 
          stroke="url(#afrisosGoldPrimary)" 
          strokeWidth="2.5" 
          strokeDasharray="4 4" 
          opacity="0.7" 
        />
      )}

      {/* Central Security Sentinel Pulse Node */}
      <circle 
        cx="256" 
        cy="355" 
        r="6" 
        fill={monochrome ? (isDark ? "#FFFFFF" : "#171513") : "url(#afrisosGoldLight)"} 
      />
      <circle 
        cx="256" 
        cy="355" 
        r="3" 
        fill={isDark ? "#050505" : "#FFFFFF"} 
      />
    </svg>
  );

  // Return standalone symbol / icon
  if (variant === 'symbol' || variant === 'icon') {
    return (
      <div className={`inline-flex items-center justify-center ${className}`}>
        {SymbolGraphic}
      </div>
    );
  }

  // Variant "compact" (horizontal)
  if (variant === 'compact') {
    return (
      <div className={`inline-flex items-center ${dims.gap} ${className}`}>
        {SymbolGraphic}
        <div className="flex flex-col">
          <span className={`font-black tracking-widest font-serif leading-none ${dims.text} ${isDark ? 'text-white' : 'text-[#171513]'}`}>
            AFRI<span className="text-[#D4AF37] light:text-[#A98720]">SOS</span>
          </span>
        </div>
      </div>
    );
  }

  // Variant "full" (vertical centered)
  return (
    <div className={`flex flex-col items-center text-center ${dims.gap} ${className}`}>
      {SymbolGraphic}
      
      <div className="flex flex-col items-center">
        <h1 className={`font-black tracking-widest font-serif leading-none ${dims.text} ${isDark ? 'text-white' : 'text-[#171513]'}`}>
          AFRI<span className="text-[#D4AF37] light:text-[#A98720]">SOS</span>
        </h1>

        {showTagline && (
          <p className={`font-extrabold tracking-widest uppercase mt-1.5 ${dims.tagline} text-[#D4AF37] light:text-[#A98720]`}>
            Votre sécurité. Notre communauté.
          </p>
        )}
      </div>
    </div>
  );
};

import React from 'react';

/**
 * Avion de ligne qui survole la ville de temps en temps (approche vers l'aéroport).
 * Animation CSS pure, lente et discrète ; coupée si le téléphone demande de réduire les animations.
 */
const SkylinePlane: React.FC = () => (
  <div aria-hidden data-testid="skyline-plane" className="skyline-plane absolute inset-x-0 top-3 h-8 pointer-events-none overflow-hidden z-10">
    <style>{`
      @keyframes skyPlaneFly {
        0% { transform: translate3d(-18%, 10px, 0); opacity: 0; }
        6% { opacity: 1; }
        46% { transform: translate3d(112%, -6px, 0); opacity: 1; }
        50%, 100% { transform: translate3d(112%, -6px, 0); opacity: 0; }
      }
      @keyframes skyPlaneBeacon { 0%, 70%, 100% { opacity: .15; } 80% { opacity: 1; } }
      @keyframes skyPlaneStrobe { 0%, 88%, 100% { opacity: .1; } 92% { opacity: 1; } }
      .skyline-plane-body { position: absolute; left: 0; top: 0; width: 46px; animation: skyPlaneFly 11s linear 1.2s infinite; opacity: 0; }
      .skyline-plane-beacon { animation: skyPlaneBeacon 1.4s ease-in-out infinite; }
      .skyline-plane-strobe { animation: skyPlaneStrobe 1.1s linear infinite; }
      @media (prefers-reduced-motion: reduce) { .skyline-plane { display: none; } }
      html.afri-reduce-motion .skyline-plane { display: none; }
    `}</style>
    <div className="skyline-plane-body">
      <svg viewBox="0 0 60 20" className="w-full h-auto">
        <defs>
          <linearGradient id="planeTrail" x1="1" y1="0" x2="0" y2="0">
            <stop offset="0%" stopColor="#F3E3B0" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#F3E3B0" stopOpacity="0" />
          </linearGradient>
        </defs>
        {/* Traînée discrète */}
        <rect x="-40" y="9.4" width="44" height="1" fill="url(#planeTrail)" />
        {/* Fuselage, ailes, dérive et empennage (vue de profil, légère montée) */}
        <g fill="#E8E2D0" stroke="#F3D98B" strokeWidth="0.3" transform="rotate(-4 30 10)">
          <path d="M6 9.2 Q8 7.6 14 7.6 H46 Q54 7.8 57 10 Q54 12 46 12.2 H14 Q8 12 6 10.6 Z" />
          <path d="M26 11.6 L38 11.6 L30 17.6 L24 17.6 Z" fill="#CFC8B2" />
          <path d="M22 7.6 L32 7.6 L26 2.4 L21 2.4 Z" fill="#CFC8B2" opacity="0.8" />
          <path d="M6 9.2 L3 3 L9 3 L12 8.2 Z" fill="#CFC8B2" />
          <ellipse cx="33" cy="12.7" rx="3" ry="1.4" fill="#BDB69E" />
        </g>
        {/* Rangée de hublots */}
        <g fill="#2B2A26" opacity="0.7">
          {Array.from({ length: 14 }).map((_, i) => <circle key={i} cx={17 + i * 2.1} cy="9.2" r="0.45" />)}
        </g>
        {/* Feux de navigation */}
        <circle className="skyline-plane-beacon" cx="30" cy="7.4" r="1.1" fill="#FF3B3B" />
        <circle className="skyline-plane-strobe" cx="4.2" cy="3" r="1" fill="#FFFFFF" />
        <circle className="skyline-plane-strobe" cx="57" cy="10" r="0.9" fill="#FFFFFF" />
      </svg>
    </div>
  </div>
);

export default SkylinePlane;

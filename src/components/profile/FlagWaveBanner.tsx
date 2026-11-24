import React, { useId } from 'react';

/**
 * Bandeau « Couleurs d'Éburnie » : les trois bandes (orange à gauche, blanc au milieu, vert à droite) restent
 * en place sur toute la hauteur, et le drapeau ondule comme s'il était soufflé par le vent
 * (déformation douce + plis de lumière qui glissent). Aucune rotation, aucun défilement des bandes.
 * « Réduire les animations » (réglage de l'app) et prefers-reduced-motion figent le drapeau.
 */
export const FlagWaveBanner: React.FC<{
  className?: string;
  height?: number | string;
  testId?: string;
  rounded?: boolean;
}> = ({ className = '', height = 56, testId, rounded = false }) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const filterId = `flagwave${uid}`;
  const foldId = `flagfold${uid}`;
  return (
    <div
      aria-hidden
      data-testid={testId}
      className={`afri-flag-wave relative overflow-hidden ${rounded ? 'rounded-md' : ''} ${className}`}
      style={{ height }}
    >
      <svg
        className="absolute inset-0 w-full h-full"
        viewBox="0 0 300 56"
        preserveAspectRatio="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <filter id={filterId} x="-5%" y="-30%" width="110%" height="160%" colorInterpolationFilters="sRGB">
            <feTurbulence type="turbulence" baseFrequency="0.012 0.05" numOctaves="1" seed="3" result="noise">
              <animate attributeName="baseFrequency" dur="7s" repeatCount="indefinite"
                values="0.012 0.05;0.018 0.065;0.012 0.05" />
            </feTurbulence>
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="9" xChannelSelector="R" yChannelSelector="G" />
          </filter>
          <linearGradient id={foldId} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="50" y2="0" spreadMethod="repeat">
            <stop offset="0" stopColor="#000" stopOpacity="0.16" />
            <stop offset="0.5" stopColor="#fff" stopOpacity="0.20" />
            <stop offset="1" stopColor="#000" stopOpacity="0.16" />
            <animateTransform attributeName="gradientTransform" type="translate" from="0 0" to="50 0" dur="2.6s" repeatCount="indefinite" />
          </linearGradient>
        </defs>
        <g filter={`url(#${filterId})`}>
          <rect x="-20" y="-20" width="120" height="96" fill="#F77F00" />
          <rect x="100" y="-20" width="100" height="96" fill="#FFFFFF" />
          <rect x="200" y="-20" width="120" height="96" fill="#009E60" />
          <rect x="-20" y="-20" width="340" height="96" fill={`url(#${foldId})`} />
        </g>
      </svg>
    </div>
  );
};

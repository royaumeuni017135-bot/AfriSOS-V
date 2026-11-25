import React, { useId } from 'react';

export const FLAG_BANNER_BACKGROUND = 'linear-gradient(90deg,#F77F00 33%,#FFFFFF 33% 66%,#009E60 66%)';

/**
 * Bandeau de profil qui flotte au vent, comme un drapeau : TOUS les bandeaux de la boutique l'utilisent.
 * Les couleurs restent en place (aucune rotation, aucun défilement). Le vent déforme franchement le bandeau,
 * par rafales (la force monte puis redescend), et des plis de lumière glissent dessus.
 * « Réduire les animations » (réglage de l'app) et prefers-reduced-motion le figent.
 */
export const FlagWaveBanner: React.FC<{
  background?: string;
  className?: string;
  height?: number | string;
  testId?: string;
  rounded?: boolean;
}> = ({ background = FLAG_BANNER_BACKGROUND, className = '', height = 56, testId, rounded = false }) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const filterId = `bannerwind${uid}`;
  return (
    <div
      aria-hidden
      data-testid={testId}
      className={`afri-flag-wave relative overflow-hidden ${rounded ? 'rounded-md' : ''} ${className}`}
      style={{ height }}
    >
      <svg width="0" height="0" className="absolute" focusable="false" aria-hidden>
        <defs>
          <filter id={filterId} x="-10%" y="-60%" width="120%" height="220%" colorInterpolationFilters="sRGB">
            <feTurbulence type="turbulence" baseFrequency="0.011 0.045" numOctaves="2" seed="7" result="noise">
              <animate attributeName="baseFrequency" dur="3.6s" repeatCount="indefinite"
                values="0.011 0.045;0.019 0.075;0.011 0.045" />
            </feTurbulence>
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="22" xChannelSelector="R" yChannelSelector="G">
              <animate attributeName="scale" dur="2.8s" repeatCount="indefinite" values="14;30;14" />
            </feDisplacementMap>
          </filter>
        </defs>
      </svg>
      <div
        className="afri-flag-wave-inner absolute"
        style={{ inset: '-16px', background, filter: `url(#${filterId})` }}
      >
        <div className="afri-flag-wave-folds absolute inset-0" />
      </div>
    </div>
  );
};

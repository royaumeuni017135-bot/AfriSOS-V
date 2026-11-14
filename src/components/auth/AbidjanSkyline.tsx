import React from 'react';

/**
 * Silhouette d'Abidjan pour l'écran de démarrage : tours du Plateau (retraits, antennes,
 * couronnes, fenêtres allumées), cathédrale à croix, pont à haubans à deux pylônes,
 * cocotiers, lagune avec reflets. Pas de pyramide (choix de la marque).
 * Dessin pur SVG, aucune image à télécharger.
 */

const W = 512;
const GROUND = 124; // ligne de rive

type Kind = 'flat' | 'setback' | 'spire' | 'slant' | 'crown' | 'round';
interface Tower { x: number; w: number; h: number; kind: Kind }

// Quartier du Plateau, de gauche à droite (x, largeur, hauteur)
const TOWERS: Tower[] = [
  { x: 6, w: 20, h: 38, kind: 'flat' },
  { x: 30, w: 24, h: 70, kind: 'setback' },
  { x: 58, w: 18, h: 52, kind: 'slant' },
  { x: 80, w: 28, h: 92, kind: 'crown' },
  { x: 112, w: 20, h: 60, kind: 'flat' },
  { x: 136, w: 26, h: 104, kind: 'spire' },
  { x: 166, w: 22, h: 74, kind: 'round' },
  { x: 192, w: 30, h: 84, kind: 'setback' },
  { x: 226, w: 18, h: 56, kind: 'flat' },
  { x: 248, w: 24, h: 66, kind: 'slant' },
  { x: 276, w: 20, h: 44, kind: 'flat' }
];

// Immeubles lointains (plus clairs, plus bas) pour la profondeur
const FAR: Array<[number, number, number]> = [
  [0, 14, 30], [16, 12, 44], [50, 10, 36], [74, 14, 58], [104, 10, 40], [128, 14, 66], [160, 10, 48],
  [186, 14, 60], [220, 10, 40], [244, 12, 52], [270, 10, 34], [290, 14, 46]
];

function towerPath(t: Tower): string {
  const { x, w, h, kind } = t;
  const y = GROUND - h;
  const r = x + w;
  switch (kind) {
    case 'setback': {
      const inset = w * 0.22;
      const y2 = y + h * 0.28;
      return `M${x} ${GROUND} V${y2} H${x + inset} V${y} H${r - inset} V${y2} H${r} V${GROUND} Z`;
    }
    case 'spire': {
      const mid = x + w / 2;
      return `M${x} ${GROUND} V${y + 10} L${mid - 3} ${y + 10} L${mid} ${y - 16} L${mid + 3} ${y + 10} L${r} ${y + 10} V${GROUND} Z`;
    }
    case 'slant':
      return `M${x} ${GROUND} V${y + 12} L${r} ${y} V${GROUND} Z`;
    case 'crown': {
      const s = w / 5;
      return `M${x} ${GROUND} V${y + 8} H${x + s} V${y + 3} H${x + 2 * s} V${y} H${x + 3 * s} V${y + 3} H${x + 4 * s} V${y + 8} H${r} V${GROUND} Z`;
    }
    case 'round': {
      const rad = w / 2;
      return `M${x} ${GROUND} V${y + rad} A${rad} ${rad} 0 0 1 ${r} ${y + rad} V${GROUND} Z`;
    }
    default:
      return `M${x} ${GROUND} V${y} H${r} V${GROUND} Z`;
  }
}

// Pont à haubans à deux pylônes (zone droite)
const DECK_Y = 108;
const PYLONS = [352, 436];
const PYLON_TOP = 22;

function cables(px: number): React.ReactNode[] {
  const lines: React.ReactNode[] = [];
  for (let i = 0; i < 8; i++) {
    const top = PYLON_TOP + 6 + i * 4.5;
    const dx = 12 + i * 8.5;
    lines.push(<line key={`l${px}-${i}`} x1={px} y1={top} x2={px - dx} y2={DECK_Y} />);
    lines.push(<line key={`r${px}-${i}`} x1={px} y1={top} x2={px + dx} y2={DECK_Y} />);
  }
  return lines;
}

const PALMS = [326, 506];

const AbidjanSkyline: React.FC = () => {
  const lamps: number[] = [];
  for (let x = 306; x < 512; x += 14) lamps.push(x);

  return (
    <svg viewBox={`0 0 ${W} 140`} className="w-full h-full" preserveAspectRatio="xMidYMax meet" data-testid="abidjan-skyline">
      <defs>
        <linearGradient id="skyFarGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#7F8FB0" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#0A1226" stopOpacity="0.9" />
        </linearGradient>
        <linearGradient id="skyTowerGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#9FB0CC" stopOpacity="0.5" />
          <stop offset="65%" stopColor="#2A3A5C" stopOpacity="0.88" />
          <stop offset="100%" stopColor="#0A1226" stopOpacity="1" />
        </linearGradient>
        <linearGradient id="skyTowerGradWarm" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#B8963A" stopOpacity="0.4" />
          <stop offset="70%" stopColor="#3D3418" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#0A1226" stopOpacity="1" />
        </linearGradient>
        <linearGradient id="skyEdgeWhite" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#DCE6F7" stopOpacity="0.8" />
        </linearGradient>
        <linearGradient id="skyEdgeGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.55" />
          <stop offset="50%" stopColor="#F3D98B" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#D4AF37" stopOpacity="0.7" />
        </linearGradient>
        <linearGradient id="skyWaterGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#050811" stopOpacity="0" />
        </linearGradient>
        {/* Fenêtres : petites cases dorées en quadrillage */}
        <pattern id="skyWindows" width="6" height="8" patternUnits="userSpaceOnUse">
          <rect x="1.2" y="1.5" width="2" height="2.4" fill="#F4F7FF" opacity="0.5" />
        </pattern>
        <pattern id="skyWindowsSparse" width="6" height="8" patternUnits="userSpaceOnUse">
          <rect x="1.5" y="2" width="2" height="2.6" fill="#F3D98B" opacity="0.4" />
        </pattern>
        <linearGradient id="skyShade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#000000" stopOpacity="0" />
          <stop offset="55%" stopColor="#000000" stopOpacity="0.05" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.38" />
        </linearGradient>
        <radialGradient id="skyHorizonGlow" cx="0.5" cy="1" r="0.75">
          <stop offset="0%" stopColor="#E2B64C" stopOpacity="0.34" />
          <stop offset="55%" stopColor="#7A5A1C" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#050811" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="skyHaze" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#E9C46A" stopOpacity="0" />
          <stop offset="100%" stopColor="#E9C46A" stopOpacity="0.2" />
        </linearGradient>
        <clipPath id="skyAboveWater"><rect x="0" y="0" width={W} height={GROUND} /></clipPath>
      </defs>

      <style>{`
        @keyframes skyTwinkle { 0%, 100% { opacity: .25; } 50% { opacity: .95; } }
        .sky-twinkle { animation: skyTwinkle 3.4s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { .sky-twinkle { animation: none; opacity: .7; } }
      `}</style>

      {/* Lueur d'horizon et croissant de lune */}
      <rect x="0" y="0" width={W} height={GROUND} fill="url(#skyHorizonGlow)" />
      <path d="M452 20 a9 9 0 1 0 8 13 a7 7 0 1 1 -8 -13 z" fill="#F3E3B0" opacity="0.85" />
      {/* Étoiles */}
      {[[25, 18, 1], [75, 10, 1.2], [140, 20, 1.1], [210, 12, 1.3], [320, 16, 1], [400, 10, 1.2], [480, 22, 1]].map(([cx, cy, r], i) => (
        <circle key={i} cx={cx} cy={cy} r={r} fill={i % 2 ? '#FFFFFF' : '#F3D98B'} opacity="0.75" />
      ))}

      {/* Plan lointain */}
      <g clipPath="url(#skyAboveWater)">
        {FAR.map(([x, w, h], i) => (
          <rect key={i} x={x} y={GROUND - h} width={w} height={h} fill="url(#skyFarGrad)" />
        ))}
      </g>

      {/* Tours du Plateau */}
      <g clipPath="url(#skyAboveWater)">
        {TOWERS.map((t, i) => {
          const d = towerPath(t);
          return (
            <g key={i}>
              <path d={d} fill={i % 3 === 1 ? 'url(#skyTowerGradWarm)' : 'url(#skyTowerGrad)'} />
              <path d={d} fill={i % 2 ? 'url(#skyWindowsSparse)' : 'url(#skyWindows)'} />
              <path d={d} fill="url(#skyShade)" />
              <path d={d} fill="none" stroke={i % 3 === 1 ? 'url(#skyEdgeGrad)' : 'url(#skyEdgeWhite)'} strokeWidth="1" vectorEffect="non-scaling-stroke" />
              {/* Détails de toit : local technique, réservoir, mât */}
              {(t.kind === 'flat' || t.kind === 'setback' || t.kind === 'slant') && (
                <g stroke="#E6EEFF" strokeWidth="0.8" fill="#1B2742" vectorEffect="non-scaling-stroke">
                  <rect x={t.x + t.w * 0.3} y={GROUND - t.h - 4} width={t.w * 0.28} height="4" />
                  <line x1={t.x + t.w * 0.75} y1={GROUND - t.h} x2={t.x + t.w * 0.75} y2={GROUND - t.h - 9} fill="none" />
                </g>
              )}

            </g>
          );
        })}
        {/* Feux d'antenne et fenêtres qui scintillent doucement */}
        <circle cx={149} cy={GROUND - 120} r="1.6" fill="#FFD6D6" className="sky-twinkle" />
        <circle cx={94} cy={GROUND - 94} r="1.2" fill="#FFD6D6" className="sky-twinkle" style={{ animationDelay: '1.1s' }} />
        <rect x="203" y={GROUND - 60} width="2" height="2.4" fill="#FFF3C4" className="sky-twinkle" style={{ animationDelay: '.6s' }} />
        <rect x="40" y={GROUND - 48} width="2" height="2.4" fill="#FFF3C4" className="sky-twinkle" style={{ animationDelay: '2s' }} />
        <rect x="262" y={GROUND - 40} width="2" height="2.4" fill="#FFF3C4" className="sky-twinkle" style={{ animationDelay: '1.6s' }} />

        {/* Cathédrale à croix, au pied des tours */}
        <g>
          <path d={`M${300} ${GROUND} V${GROUND - 40} L${306} ${GROUND - 78} L${312} ${GROUND - 40} V${GROUND} Z`} fill="url(#skyTowerGrad)" stroke="url(#skyEdgeGrad)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          <path d={`M${306} ${GROUND - 78} v-9 M${302.5} ${GROUND - 83} h7`} stroke="#F3D98B" strokeWidth="1.4" strokeLinecap="round" fill="none" />
        </g>
      </g>

      {/* Cocotiers sur la rive */}
      {PALMS.map((px) => (
        <g key={px} stroke="#F3D98B" strokeLinecap="round" fill="none" opacity="0.8" clipPath="url(#skyAboveWater)">
          <path d={`M${px} ${GROUND} Q${px + 2} ${GROUND - 16} ${px - 1} ${GROUND - 30}`} strokeWidth="1.6" />
          <path d={`M${px - 1} ${GROUND - 30} q-12 -2 -18 6 M${px - 1} ${GROUND - 30} q-8 -9 -16 -6 M${px - 1} ${GROUND - 30} q10 -2 17 6 M${px - 1} ${GROUND - 30} q7 -10 15 -7 M${px - 1} ${GROUND - 30} q0 -9 2 -12`} strokeWidth="1.1" />
        </g>
      ))}

      {/* Pont à haubans (deux pylônes, tablier éclairé, piles) */}
      <g stroke="#F3D98B" fill="none">
        <line x1="296" y1={DECK_Y} x2="512" y2={DECK_Y} strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
        <line x1="296" y1={DECK_Y + 3} x2="512" y2={DECK_Y + 3} strokeWidth="0.8" opacity="0.6" vectorEffect="non-scaling-stroke" />
        {PYLONS.map((px) => (
          <g key={px}>
            {/* Pylône en A resserré, avec traverse */}
            <path d={`M${px - 5} ${GROUND} L${px - 1.6} ${PYLON_TOP} L${px + 1.6} ${PYLON_TOP} L${px + 5} ${GROUND}`} strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
            <line x1={px - 3} y1={PYLON_TOP + 22} x2={px + 3} y2={PYLON_TOP + 22} strokeWidth="1" />
            <g strokeWidth="0.7" opacity="0.7" vectorEffect="non-scaling-stroke">{cables(px)}</g>
          </g>
        ))}
        {/* Piles intermédiaires */}
        {[300, 394, 480].map((x) => (
          <line key={x} x1={x} y1={DECK_Y + 3} x2={x} y2={GROUND} strokeWidth="1.2" opacity="0.7" vectorEffect="non-scaling-stroke" />
        ))}
      </g>
      {/* Lampadaires du tablier */}
      <g fill="#FFF3C4">
        {lamps.map((x, i) => (
          <circle key={x} cx={x} cy={DECK_Y - 2} r="0.9" opacity="0.9" className={i % 5 === 0 ? 'sky-twinkle' : undefined} style={i % 5 === 0 ? { animationDelay: `${(i % 7) * 0.4}s` } : undefined} />
        ))}
      </g>

      {/* Brume chaude au pied de la ville */}
      <rect x="0" y={GROUND - 46} width={W} height="46" fill="url(#skyHaze)" />

      {/* Lagune : reflet des tours et du pont, estompé */}
      <g transform={`translate(0 ${GROUND * 2}) scale(1 -1)`} opacity="0.14">
        {TOWERS.map((t, i) => <path key={i} d={towerPath(t)} fill="#F3D98B" />)}
        {PYLONS.map((px) => <path key={px} d={`M${px - 5} ${GROUND} L${px - 1.6} ${PYLON_TOP + 60} L${px + 1.6} ${PYLON_TOP + 60} L${px + 5} ${GROUND}`} stroke="#F3D98B" fill="none" />)}
      </g>
      <rect x="0" y={GROUND} width={W} height={140 - GROUND} fill="url(#skyWaterGrad)" />
      {[GROUND + 4, GROUND + 8, GROUND + 12].map((y, i) => (
        <line key={y} x1={20 + i * 30} y1={y} x2={W - 20 - i * 24} y2={y} stroke="#F3D98B" strokeWidth="0.5" strokeDasharray="14 10" opacity="0.28" />
      ))}
    </svg>
  );
};

export default AbidjanSkyline;

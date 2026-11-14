import React from 'react';
import { WALLPAPER_SCENES } from '../../shared/styleShop';

interface Props { sceneKey?: string | null; compact?: boolean; }

// Positions fixes (pas de hasard) : rendu stable, peu d'éléments pour rester léger.
const SLOTS = [8, 22, 36, 50, 64, 78, 90, 15, 44, 70];

export const AppWallpaper: React.FC<Props> = ({ sceneKey, compact }) => {
  const scene = sceneKey ? WALLPAPER_SCENES[sceneKey] : undefined;
  if (!scene) return null;
  const count = compact ? 5 : SLOTS.length;
  return (
    <div
      aria-hidden
      data-testid="app-wallpaper"
      className={`afri-wallpaper ${compact ? 'absolute' : 'absolute'} inset-0 z-0 pointer-events-none overflow-hidden`}
      style={{ background: scene.background }}
    >
      {SLOTS.slice(0, count).map((left, i) => (
        <span
          key={i}
          className={`afri-wp-particle afri-wp-${scene.motion}`}
          style={{ left: `${left}%`, animationDelay: `${(i * 1.3) % 7}s`, animationDuration: `${9 + (i % 4) * 2}s`, fontSize: `${16 + (i % 3) * 6}px` }}
        >
          {scene.particles[i % scene.particles.length]}
        </span>
      ))}
      {/* Voile pour garder les textes lisibles */}
      <div className="afri-wp-scrim absolute inset-0" />
    </div>
  );
};

export default AppWallpaper;

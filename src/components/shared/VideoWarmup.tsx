import React from 'react';
import { canPrefetchInBackground } from '../../utils/dataSaver';

/**
 * Préchargement léger des vidéos du Flux : on télécharge seulement les premiers Ko
 * (pas de balise <video> cachée, pour ne pas empiler de lecteurs vidéo sur Android).
 * - Se déclenche quand la carte approche de l'écran (environ 1 à 2 écrans avant).
 * - Au plus 5 débuts de vidéo par session, un seul téléchargement à la fois.
 * - Jamais si économie de données, connexion très lente ou app en arrière-plan.
 */
const MAX_PER_SESSION = 5;
const START_BYTES = 500_000;

const done = new Set<string>();
const queue: string[] = [];
let running = false;

async function pump() {
  if (running) return;
  running = true;
  try {
    while (queue.length) {
      const url = queue.shift()!;
      if (!canPrefetchInBackground()) continue;
      try {
        await fetch(url, {
          headers: { Range: `bytes=0-${START_BYTES - 1}` },
          mode: 'no-cors',
          cache: 'force-cache',
        });
      } catch { /* silencieux : la vidéo se chargera normalement au clic */ }
    }
  } finally {
    running = false;
  }
}

function requestWarmup(url: string) {
  if (!url || done.has(url) || done.size >= MAX_PER_SESSION) return;
  if (!/^https:\/\//i.test(url)) return;
  if (!canPrefetchInBackground()) return;
  done.add(url);
  queue.push(url);
  void pump();
}

export const VideoWarmup: React.FC<{ url?: string | null }> = ({ url }) => {
  const ref = React.useRef<HTMLSpanElement | null>(null);
  React.useEffect(() => {
    const el = ref.current;
    if (!el || !url || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          requestWarmup(url);
          io.disconnect();
        }
      },
      { rootMargin: '1400px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [url]);
  return <span ref={ref} aria-hidden="true" className="pointer-events-none absolute left-0 top-0 h-px w-px opacity-0" />;
};

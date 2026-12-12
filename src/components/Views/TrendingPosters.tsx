import React, { useEffect, useRef, useState } from 'react';

export interface Poster {
  key: string;
  title: string;
  subtitle: string;
  tag: string;
  imageUrl: string;
  Icon: React.ComponentType<{ className?: string }>;
  tone: string;
  /** Couleur du titre choisie par le Fondateur (#RRGGBB) ; blanc par défaut. */
  textColor?: string;
  onOpen: () => void;
}

const AUTOPLAY_MS = 4500;
const PAUSE_AFTER_TOUCH_MS = 9000;

/** Affiches « Tendances » : 3 ou 4 panneaux qui défilent seuls, glissables au doigt, avec des points. */
export const TrendingPosters: React.FC<{ posters: Poster[] }> = ({ posters }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const pausedUntil = useRef(0);
  const count = posters.length;

  const goTo = (i: number) => {
    const el = ref.current;
    if (!el) return;
    el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
  };

  useEffect(() => {
    if (count < 2) return;
    let reduce = false;
    try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { /* ignoré */ }
    if (reduce) return;
    const t = setInterval(() => {
      if (Date.now() < pausedUntil.current || document.hidden) return;
      const el = ref.current;
      if (!el) return;
      const cur = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
      goTo((cur + 1) % count);
    }, AUTOPLAY_MS);
    return () => clearInterval(t);
  }, [count]);

  if (count === 0) return null;

  return (
    <div className="space-y-2" data-testid="boutique-posters">
      <div
        ref={ref}
        onScroll={(e) => { const el = e.currentTarget; setIndex(Math.round(el.scrollLeft / Math.max(1, el.clientWidth))); }}
        onPointerDown={() => { pausedUntil.current = Date.now() + PAUSE_AFTER_TOUCH_MS; }}
        className="flex overflow-x-auto snap-x snap-mandatory rounded-3xl"
        style={{ scrollbarWidth: 'none' }}
      >
        {posters.map((p) => (
          <button
            key={p.key}
            type="button"
            onClick={p.onOpen}
            data-testid="poster"
            aria-label={`${p.title}. ${p.subtitle}`}
            className={`relative snap-center shrink-0 w-full h-44 overflow-hidden text-left bg-gradient-to-br ${p.tone} cursor-pointer`}
          >
            {p.imageUrl
              ? <img src={p.imageUrl} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="absolute inset-0 w-full h-full object-cover" />
              : <p.Icon className="absolute -right-4 -bottom-4 w-40 h-40 text-white/25" />}
            <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
            {p.tag && <span className="absolute left-3 top-3 px-2.5 py-1 rounded-full text-xs font-bold" style={{ color: '#FFFFFF', background: 'rgba(0,0,0,0.55)' }}>{p.tag}</span>}
            <span className="absolute inset-x-0 bottom-0 p-4 space-y-1">
              <span className="block text-lg font-black leading-tight" style={{ color: p.textColor || '#FFFFFF', textShadow: '0 1px 3px rgba(0,0,0,.75)' }}>{p.title}</span>
              {p.subtitle && <span className="block text-xs leading-snug line-clamp-2" style={{ color: p.textColor || '#FFFFFF', textShadow: '0 1px 2px rgba(0,0,0,.75)' }}>{p.subtitle}</span>}
              <span className="inline-block mt-1 px-3 py-1 rounded-full bg-[#D4AF37] text-black text-xs font-extrabold">Découvrir →</span>
            </span>
          </button>
        ))}
      </div>
      {count > 1 && (
        <div className="flex justify-center gap-1.5" role="tablist" aria-label="Affiches">
          {posters.map((p, i) => (
            <button
              key={p.key}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={`Affiche ${i + 1}`}
              onClick={() => { pausedUntil.current = Date.now() + PAUSE_AFTER_TOUCH_MS; goTo(i); }}
              className="min-w-[24px] min-h-[24px] flex items-center justify-center cursor-pointer"
            >
              <span className={`block h-2 rounded-full transition-all ${i === index ? 'w-5 bg-[var(--gold)]' : 'w-2 bg-[var(--gold)]/35'}`} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

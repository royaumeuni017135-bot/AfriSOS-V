import React from 'react';
import { useProLanguage } from '../../context/ProLanguageContext';

/** Animations de l'Espace Pro (désactivées si l'appareil demande moins de mouvement). */
const PRO_ANIM_CSS = `
@keyframes proanim-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}
@keyframes proanim-halo{0%,100%{opacity:.35;transform:scale(.96)}50%{opacity:.8;transform:scale(1.06)}}
@keyframes proanim-shimmer{0%{background-position:-200% 0}100%{background-position:200% 0}}
@keyframes proanim-rise{0%{opacity:0;transform:translateY(14px)}100%{opacity:1;transform:translateY(0)}}
@keyframes proanim-spark{0%{transform:translateY(0) scale(.6);opacity:0}15%{opacity:.9}100%{transform:translateY(-110vh) scale(1.1);opacity:0}}
.proanim-float{animation:proanim-float 4s ease-in-out infinite}
.proanim-halo{animation:proanim-halo 3.4s ease-in-out infinite;background:radial-gradient(circle,rgba(212,175,55,.55),rgba(212,175,55,0) 70%)}
.proanim-gold{background:linear-gradient(100deg,#B8860B 20%,#F7E08A 45%,#D4AF37 55%,#B8860B 80%);background-size:200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:proanim-shimmer 3.5s linear infinite}
.proanim-rise{opacity:0;animation:proanim-rise .6s ease-out forwards}
.proanim-spark{position:absolute;bottom:-12px;border-radius:9999px;background:#D4AF37;box-shadow:0 0 8px rgba(212,175,55,.8);animation:proanim-spark linear infinite}
@media (prefers-reduced-motion:reduce){.proanim-float,.proanim-halo,.proanim-gold,.proanim-spark{animation:none}.proanim-rise{animation:none;opacity:1}}
`;

const SPARKS = [
  { left: '8%', size: 4, dur: 14, delay: 0 }, { left: '19%', size: 3, dur: 18, delay: 4 }, { left: '31%', size: 5, dur: 16, delay: 8 },
  { left: '44%', size: 3, dur: 20, delay: 2 }, { left: '57%', size: 4, dur: 15, delay: 6 }, { left: '68%', size: 3, dur: 19, delay: 10 },
  { left: '79%', size: 5, dur: 17, delay: 3 }, { left: '90%', size: 4, dur: 21, delay: 7 }
];

/** Fond blanc-or (clair) / noir-or (sombre) avec de petites étincelles dorées qui montent. */
export const ProBackdrop: React.FC<{ children: React.ReactNode; className?: string; center?: boolean }> = ({ children, className = '', center = false }) => (
  <div className={`relative h-[100dvh] overflow-y-auto overflow-x-hidden overscroll-contain [-webkit-overflow-scrolling:touch] bg-gradient-to-b from-white via-[#FBF6E6] to-[#F1E2AE] dark:from-black dark:via-[#0B0905] dark:to-[#1C1606] ${className}`}>
    <style>{PRO_ANIM_CSS}</style>
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
      <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[120%] h-64 rounded-full bg-[#D4AF37]/15 dark:bg-[#D4AF37]/10 blur-3xl" />
      {SPARKS.map((p, i) => (
        <span key={i} className="proanim-spark" style={{ left: p.left, width: p.size, height: p.size, animationDuration: `${p.dur}s`, animationDelay: `${p.delay}s` }} />
      ))}
    </div>
    <div className={center ? 'relative min-h-full flex items-center justify-center p-4' : 'relative min-h-full'}>{children}</div>
  </div>
);

/** En-tête de marque : icône + « Afri » (blanc/noir selon le thème) + « SOS » rouge + « PRO » doré. */
export const ProBrandHeader: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { t } = useProLanguage();
  const box = compact ? 'w-20 h-20' : 'w-28 h-28';
  return (
    <div className="flex flex-col items-center gap-2 proanim-rise" data-testid="pro-brand-header">
      <div className="relative">
        <span aria-hidden="true" className="proanim-halo absolute -inset-4 rounded-[2rem]" />
        <img src="/icons/pro-icon-192.png" alt="AfriSOS Pro" width={112} height={112} className={`relative ${box} rounded-3xl border border-[#D4AF37]/60 shadow-xl proanim-float`} />
      </div>
      <div className={`${compact ? 'text-2xl' : 'text-3xl'} font-black tracking-tight leading-none`} aria-label="AfriSOS Pro">
        <span className="text-[#171513] dark:text-white">Afri</span><span className="text-[#E11D2E]">SOS</span>{' '}<span className="proanim-gold">PRO</span>
      </div>
      {!compact && <p className="text-xs font-bold tracking-widest uppercase text-[#8A6A12] dark:text-[#D4AF37]">{t('Équipe · Flotte · Sécurité', 'Team · Fleet · Safety')}</p>}
    </div>
  );
};

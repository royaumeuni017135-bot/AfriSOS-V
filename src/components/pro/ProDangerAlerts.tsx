import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, X } from 'lucide-react';
import type { Incident } from '../../types';
import { useProLanguage } from '../../context/ProLanguageContext';

const EMOJI: Record<string, string> = { incendie: '🔥', accident: '🚗', inondation: '🌧️', route_bloquee: '🚧' };
const SOUND_KEY = 'afrisos_pro_sound';
const FRESH_MS = 5 * 60 * 1000;
/** Pendant ces premières secondes, la liste se charge : rien n'est considéré comme nouveau. */
const GRACE_MS = 6000;
const SHOW_MS = 20000;

const readSound = (): boolean => { try { return localStorage.getItem(SOUND_KEY) !== 'off'; } catch { return true; } };

function beep() {
  try {
    const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.5);
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + 0.55);
    osc.onended = () => { try { ctx.close(); } catch { /* ignoré */ } };
  } catch { /* le son est facultatif */ }
}

/** Bannière d'alerte dans l'Espace Pro quand un NOUVEAU danger est signalé (mêmes signalements que la carte). Les dangers déjà présents à l'ouverture ne déclenchent rien. */
export const ProDangerAlerts: React.FC<{ incidents: Incident[] }> = ({ incidents }) => {
  const { t } = useProLanguage();
  const seen = useRef<Set<string>>(new Set());
  const startedAt = useRef<number>(Date.now());
  const timers = useRef<number[]>([]);
  const [shown, setShown] = useState<Incident[]>([]);
  const [sound, setSound] = useState<boolean>(readSound);

  useEffect(() => {
    if (Date.now() - startedAt.current < GRACE_MS) { incidents.forEach((i) => seen.current.add(i.id)); return; }
    const fresh = incidents.filter((i) => {
      if (seen.current.has(i.id)) return false;
      seen.current.add(i.id);
      const ts = Date.parse(i.createdAt);
      if (!Number.isFinite(ts) || Date.now() - ts > FRESH_MS) return false;
      if (i.confidenceStatus === 'rejete' || i.confidenceStatus === 'resolu') return false;
      if ((i as any).status === 'rejected' || (i as any).status === 'resolved') return false;
      return true;
    });
    if (fresh.length === 0) return;
    setShown((prev) => [...fresh, ...prev].slice(0, 3));
    if (sound) beep();
    const ids = new Set(fresh.map((i) => i.id));
    timers.current.push(window.setTimeout(() => setShown((prev) => prev.filter((i) => !ids.has(i.id))), SHOW_MS));
  }, [incidents, sound]);

  useEffect(() => () => { timers.current.forEach((id) => window.clearTimeout(id)); timers.current = []; }, []);

  const toggleSound = () => {
    const next = !sound;
    setSound(next);
    try { localStorage.setItem(SOUND_KEY, next ? 'on' : 'off'); } catch { /* ignoré */ }
    if (next) beep();
  };

  return (
    <div className="max-w-5xl mx-auto mb-2 space-y-2" data-testid="pro-danger-alerts">
      <div className="flex justify-end">
        <button type="button" onClick={toggleSound} aria-pressed={sound} aria-label={sound ? t("Couper le son des alertes", 'Mute alert sound') : t("Activer le son des alertes", 'Turn on alert sound')} data-testid="pro-danger-sound" className="min-h-[36px] px-3 rounded-full border border-[#D4AF37]/50 bg-white dark:bg-[#0A0D14] text-[#8A6A12] dark:text-[#D4AF37] text-[11px] font-black flex items-center gap-1.5 cursor-pointer">
          {sound ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          {sound ? t('Son des alertes', 'Alert sound') : t('Son coupé', 'Muted')}
        </button>
      </div>
      {shown.map((i) => (
        <div key={i.id} role="alert" data-testid={`pro-danger-${i.id}`} className="flex items-start gap-2 p-3 rounded-2xl bg-red-50 dark:bg-red-950/60 border border-red-500/60 text-[#171513] dark:text-white">
          <span className="text-xl leading-none" aria-hidden="true">{EMOJI[i.type] || '⚠️'}</span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-black text-red-700 dark:text-red-300">{t('Nouveau danger signalé', 'New danger reported')}</p>
            <p className="text-sm font-bold break-words">{i.title || i.type}</p>
            <p className="text-[11px] text-[#57524D] dark:text-slate-300">{t('Visible sur la carte de votre espace.', 'Visible on your space map.')}</p>
          </div>
          <button type="button" onClick={() => setShown((prev) => prev.filter((x) => x.id !== i.id))} aria-label={t('Fermer', 'Close')} className="shrink-0 w-9 h-9 flex items-center justify-center rounded-full cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
      ))}
    </div>
  );
};

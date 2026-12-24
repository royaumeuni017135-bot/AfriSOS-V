import React, { useEffect, useRef, useState } from 'react';
import { AfriSOSLogo } from './branding/AfriSOSLogo';
import { getSchedule, formatRemaining } from '../utils/maintenance';

interface Props {
  message?: string;
  startAt?: string | null;
  endAt?: string | null;
  onSOS: () => void;
  onSovereignLogin?: () => void;
  now: number;
}

const BEST_KEY = 'afrisos_maintenance_game_best_v1';
const GAME_SECONDS = 20;

function fmt(ms: number): string {
  try {
    return new Date(ms).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  } catch { return new Date(ms).toISOString().slice(0, 16).replace('T', ' '); }
}

/** Petit jeu d'attente : touche le bouclier doré le plus de fois possible en 20 secondes. */
const WaitingGame: React.FC = () => {
  const [state, setState] = useState<'idle' | 'play' | 'done'>('idle');
  const [score, setScore] = useState(0);
  const [left, setLeft] = useState(GAME_SECONDS);
  const [pos, setPos] = useState({ x: 50, y: 50 });
  const [best, setBest] = useState(0);
  const scoreRef = useRef(0);

  useEffect(() => {
    try { setBest(Number(localStorage.getItem(BEST_KEY)) || 0); } catch { /* ignoré */ }
  }, []);

  useEffect(() => {
    if (state !== 'play') return;
    const t = window.setInterval(() => {
      setLeft((l) => {
        if (l <= 1) {
          window.clearInterval(t);
          setState('done');
          const final = scoreRef.current;
          setBest((b) => {
            const nb = Math.max(b, final);
            try { localStorage.setItem(BEST_KEY, String(nb)); } catch { /* ignoré */ }
            return nb;
          });
          return 0;
        }
        return l - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [state]);

  const start = () => { scoreRef.current = 0; setScore(0); setLeft(GAME_SECONDS); setPos({ x: 50, y: 50 }); setState('play'); };
  const hit = () => {
    scoreRef.current += 1; setScore(scoreRef.current);
    setPos({ x: 10 + Math.random() * 80, y: 10 + Math.random() * 80 });
  };

  return (
    <div data-testid="maintenance-game" className="w-full rounded-2xl border border-[var(--card-border,rgba(212,175,55,0.25))] bg-[var(--card,#141414)] p-4 text-center space-y-3">
      <p className="text-xs font-bold text-[var(--text-primary)]">Un petit jeu pendant l'attente</p>
      {state === 'idle' && (
        <>
          <p className="text-[11px] text-[var(--text-secondary)]">Touche le bouclier doré le plus vite possible pendant {GAME_SECONDS} secondes.{best > 0 ? ` Ton record : ${best}.` : ''}</p>
          <button type="button" data-testid="maintenance-game-start" onClick={start} className="px-5 py-2.5 rounded-xl bg-[#D4AF37] text-black text-xs font-black cursor-pointer active:scale-95 transition-all">Jouer</button>
        </>
      )}
      {state === 'play' && (
        <>
          <div className="flex justify-between text-[11px] font-bold text-[var(--text-secondary)]"><span>Score : {score}</span><span>{left} s</span></div>
          <div className="relative w-full h-40 rounded-xl bg-black/5 overflow-hidden touch-manipulation">
            <button
              type="button" aria-label="Bouclier" data-testid="maintenance-game-target" onClick={hit}
              style={{ left: `${pos.x}%`, top: `${pos.y}%`, transform: 'translate(-50%, -50%)' }}
              className="absolute w-12 h-12 rounded-full bg-[#D4AF37] text-black text-xl font-black shadow-lg active:scale-90 transition-transform cursor-pointer"
            >🛡</button>
          </div>
        </>
      )}
      {state === 'done' && (
        <>
          <p className="text-sm font-black text-[var(--text-primary)]">Score : {score}</p>
          <p className="text-[11px] text-[var(--text-secondary)]">Record : {best}</p>
          <button type="button" onClick={start} className="px-5 py-2.5 rounded-xl bg-[#D4AF37] text-black text-xs font-black cursor-pointer active:scale-95 transition-all">Rejouer</button>
        </>
      )}
    </div>
  );
};

/** Écran de maintenance : calme, informatif, avec le SOS toujours accessible. */
export const MaintenanceScreen: React.FC<Props> = ({ message, startAt, endAt, onSOS, onSovereignLogin, now }) => {
  const schedule = getSchedule({ maintenanceStartAt: startAt, maintenanceEndAt: endAt });
  const inWindow = !!schedule && now >= schedule.start && now < schedule.end;
  const remaining = inWindow && schedule ? schedule.end - now : null;
  const progress = inWindow && schedule ? Math.min(100, Math.max(0, ((now - schedule.start) / (schedule.end - schedule.start)) * 100)) : null;

  return (
    <div data-testid="maintenance-screen" className="fixed inset-0 z-50 overflow-y-auto bg-[var(--bg,#0A0A0A)] text-[var(--text-primary,#fff)] font-sans">
      <div className="min-h-full max-w-md mx-auto flex flex-col items-center justify-between gap-6 px-5 pt-[max(2.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="flex flex-col items-center gap-4 w-full">
          <AfriSOSLogo variant="full" size="md" showTagline={false} />
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-600 text-[11px] font-bold">
            <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full rounded-full bg-amber-500 opacity-60 animate-ping" /><span className="relative inline-flex h-2 w-2 rounded-full bg-amber-500" /></span>
            Maintenance en cours
          </span>
        </div>

        <div className="w-full text-center space-y-4">
          <h2 className="text-2xl font-black leading-tight">On améliore AfriSOS pour vous</h2>
          <p data-testid="maintenance-message" className="text-sm text-[var(--text-secondary,#9ca3af)] leading-relaxed">
            {message && message.trim() ? message : 'On revient bientôt.'}
          </p>

          {schedule && (
            <div data-testid="maintenance-range" className="rounded-2xl border border-[var(--card-border,rgba(212,175,55,0.25))] bg-[var(--card,#141414)] p-4 space-y-3 text-left">
              <div className="flex justify-between text-[11px] text-[var(--text-secondary,#9ca3af)]"><span>Début</span><span className="font-bold text-[var(--text-primary,#fff)]">{fmt(schedule.start)}</span></div>
              <div className="flex justify-between text-[11px] text-[var(--text-secondary,#9ca3af)]"><span>Fin prévue</span><span className="font-bold text-[var(--text-primary,#fff)]">{fmt(schedule.end)}</span></div>
              {progress !== null && (
                <>
                  <div className="h-2 w-full rounded-full bg-black/10 overflow-hidden"><div className="h-full bg-[#D4AF37] transition-all" style={{ width: `${progress}%` }} /></div>
                  <p data-testid="maintenance-remaining" className="text-center text-xs font-black text-[#8A6A12]">Retour dans environ {formatRemaining(remaining || 0)}</p>
                </>
              )}
            </div>
          )}

          <button
            type="button" onClick={onSOS} data-testid="maintenance-sos"
            className="w-full py-4 px-6 rounded-2xl bg-red-600 hover:bg-red-500 text-white font-black text-sm tracking-wide shadow-lg shadow-red-600/30 active:scale-95 transition-all cursor-pointer"
          >
            🚨 Déclencher un SOS d'urgence
          </button>
          <p className="text-[11px] text-[var(--text-secondary,#9ca3af)]">Le SOS reste disponible à tout moment, même pendant la maintenance.</p>
        </div>

        <div className="w-full space-y-4">
          <WaitingGame />
          <div className="text-center space-y-1">
            <p className="text-[10px] text-[var(--text-secondary,#9ca3af)]">Cette page se met à jour toute seule : tu reviens dans l'application dès que c'est terminé.</p>
            {onSovereignLogin && (
              <button type="button" onClick={onSovereignLogin} className="text-[9px] text-[var(--text-secondary,#9ca3af)] underline cursor-pointer">Connexion Souveraine</button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

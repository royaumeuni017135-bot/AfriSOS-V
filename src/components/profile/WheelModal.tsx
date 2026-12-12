import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X, ScrollText } from 'lucide-react';
import { WheelService } from '../../services/communityService';
import { WHEEL_TOS, WHEEL_TOS_TITLE, WHEEL_PRIZES, WHEEL_SECTORS } from '../../shared/wheelFortune';
import { TokenTermsNotice } from '../TokenTermsNotice';
import { useAuth } from '../../context/AuthContext';
import { isSupremeFounder } from '../../config/founder';

interface Props { isOpen: boolean; onClose: () => void; }

type State = Awaited<ReturnType<typeof WheelService.state>>;

const TosText: React.FC = () => (
  <div className="space-y-2.5">
    {WHEEL_TOS.map((t) => (
      <div key={t.title}>
        <p className="text-xs font-black text-gray-900 dark:text-white">{t.title}</p>
        <p className="text-[11px] leading-relaxed text-gray-600 dark:text-gray-300">{t.text}</p>
      </div>
    ))}
  </div>
);

const SECTOR_COLORS = ['#B8860B', '#0F766E', '#374151', '#9A3412', '#7C3AED', '#1D4ED8', '#BE123C', '#166534', '#A16207', '#0E7490', '#6D28D9', '#CA8A04', '#0369A1'];
const SECTOR_N = WHEEL_SECTORS.length;
const SECTOR_ANGLE = 360 / SECTOR_N;

const polar = (r: number, deg: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [100 + r * Math.cos(a), 100 + r * Math.sin(a)];
};

const WheelGraphic: React.FC<{ rotation: number; spinning: boolean }> = ({ rotation, spinning }) => (
  <div className="relative mx-auto w-64 h-64 max-w-full" aria-hidden="true">
    <div className="absolute left-1/2 -top-1 -translate-x-1/2 z-10 text-2xl drop-shadow">▼</div>
    <svg viewBox="0 0 200 200" className="w-full h-full" style={{ transform: `rotate(${rotation}deg)`, transition: spinning ? 'transform 4.6s cubic-bezier(0.12, 0.7, 0.1, 1)' : 'none' }}>
      <circle cx="100" cy="100" r="98" fill="#D4AF37" />
      {WHEEL_SECTORS.map((id, i) => {
        const prize = WHEEL_PRIZES.find((p) => p.id === id);
        const [x1, y1] = polar(92, i * SECTOR_ANGLE);
        const [x2, y2] = polar(92, (i + 1) * SECTOR_ANGLE);
        const [tx, ty] = polar(68, i * SECTOR_ANGLE + SECTOR_ANGLE / 2);
        return (
          <g key={i}>
            <path d={`M100 100 L${x1} ${y1} A92 92 0 0 1 ${x2} ${y2} Z`} fill={SECTOR_COLORS[i % SECTOR_COLORS.length]} stroke="#fff" strokeWidth="1" />
            <g transform={`rotate(${i * SECTOR_ANGLE + SECTOR_ANGLE / 2} ${tx} ${ty})`}>
              <text x={tx} y={ty - 6} fontSize="11" textAnchor="middle" dominantBaseline="central">{prize?.emoji}</text>
              <text x={tx} y={ty + 8} fontSize="7" fontWeight="800" fill="#fff" textAnchor="middle" dominantBaseline="central">{prize?.short}</text>
            </g>
          </g>
        );
      })}
      <circle cx="100" cy="100" r="14" fill="#fff" stroke="#D4AF37" strokeWidth="3" />
      <text x="100" y="100" fontSize="12" textAnchor="middle" dominantBaseline="central">🎡</text>
    </svg>
  </div>
);

const celebrate = () => {
  try { navigator.vibrate?.([80, 40, 120]); } catch { /* ignore */ }
  try {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    const ctx = new Ctx();
    [660, 880, 1100].forEach((f, i) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.frequency.value = f; g.gain.value = 0.08; o.connect(g); g.connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.12); o.stop(ctx.currentTime + i * 0.12 + 0.1);
    });
  } catch { /* ignore */ }
};

export const WheelModal: React.FC<Props> = ({ isOpen, onClose }) => {
  const [st, setSt] = useState<State | null>(null);
  const [msg, setMsg] = useState('');
  const [showTos, setShowTos] = useState(false);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<{ emoji: string; label: string; won: number; styleName: string | null } | null>(null);
  const [rotation, setRotation] = useState(0);
  const [showPrizes, setShowPrizes] = useState(false);
  const [burst, setBurst] = useState(false);
  const timers = useRef<number[]>([]);
  const { user: authUser } = useAuth();
  const canTest = isSupremeFounder(authUser);
  const [founderOn, setFounderOn] = useState(false);
  const [forcePrize, setForcePrize] = useState('t20');
  const [forceCode, setForceCode] = useState('');

  const [restoreNote, setRestoreNote] = useState('');
  const [restorePlan, setRestorePlan] = useState<{ winTotal: number; stakeTotal: number; styleItems: number; avatars: number } | null>(null);
  const [restoreBusy, setRestoreBusy] = useState(false);
  // Étape 1 : montrer ce qui sera retiré (rien n'est modifié)
  const restoreTest = async () => {
    setRestoreBusy(true); setRestoreNote('Vérification…'); setRestorePlan(null);
    try {
      const p = await WheelService.founderRestore(forceCode, true);
      if (p.spins === 0 && p.styleItems === 0 && p.avatars === 0) { setRestoreNote('Rien à rétablir : aucun gain de Roue trouvé.'); return; }
      setRestorePlan(p);
      setRestoreNote(`Retirer ${p.winTotal} jeton(s) gagné(s), rendre ${p.stakeTotal} jeton(s) de mises, retirer ${p.styleItems} article(s) de style et ${p.avatars} avatar(s). Confirmer ?`);
    } catch (e: any) { setRestoreNote(`Erreur : ${e?.message || 'service indisponible'}`); } finally { setRestoreBusy(false); }
  };
  // Étape 2 : appliquer
  const restoreConfirm = async () => {
    setRestoreBusy(true); setRestoreNote('Rétablissement en cours…');
    try {
      const r = await WheelService.founderRestore(forceCode, false);
      setRestorePlan(null);
      setRestoreNote(`✅ Rétabli. Ton solde est maintenant de ${r.newBalance} jeton(s).`);
      load();
    } catch (e: any) { setRestoreNote(`Erreur : ${e?.message || 'service indisponible'}`); } finally { setRestoreBusy(false); }
  };

  const load = useCallback(() => {
    WheelService.state().then((r) => { setSt(r); setMsg(''); }).catch((e) => setMsg(e.message));
  }, []);
  useEffect(() => () => { timers.current.forEach((t) => window.clearTimeout(t)); }, []);
  useEffect(() => { if (isOpen) { setResult(null); setShowTos(false); setAgree(false); load(); } }, [isOpen, load]);

  if (!isOpen) return null;

  const accept = async () => {
    setBusy(true);
    try { await WheelService.acceptTos(); load(); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };

  const spin = async () => {
    if (!st || spinning) return;
    setSpinning(true); setResult(null); setMsg(''); setBurst(false);
    try {
      const r = await WheelService.spin(st.cost, canTest && founderOn ? { prizeId: forcePrize, code: forceCode } : undefined);
      const idxs = WHEEL_SECTORS.map((id, i) => (id === r.prize.id ? i : -1)).filter((i) => i >= 0);
      const idx = idxs.length ? idxs[Math.floor(Math.random() * idxs.length)] : 0;
      const center = idx * SECTOR_ANGLE + SECTOR_ANGLE / 2 + (Math.random() - 0.5) * (SECTOR_ANGLE * 0.6);
      const cur = rotation;
      const delta = ((((-center - cur) % 360) + 360) % 360);
      setRotation(cur + 360 * 5 + delta);
      const t = window.setTimeout(() => {
        setResult({ emoji: r.prize.emoji, label: r.prize.label, won: r.won, styleName: r.styleName });
        setSt((old) => (old ? { ...old, balance: r.balance, usedToday: r.usedToday, dailyLimit: r.dailyLimit } : old));
        if (r.won > 0 || r.styleName) { setBurst(true); celebrate(); }
        setSpinning(false);
      }, 4700);
      timers.current.push(t);
    } catch (e: any) { setMsg(e.message); load(); setSpinning(false); }
  };

  const share = async () => {
    if (!result) return;
    const gain = result.styleName ? `un article de style (${result.styleName})` : `${result.won} jetons`;
    const text = `🎡 J'ai gagné ${gain} à la Roue AfriSOS ! Tente ta chance : https://afrisos.online`;
    try {
      if (navigator.share) { await navigator.share({ text }); return; }
    } catch { /* annulé ou indisponible : on copie */ }
    try { await navigator.clipboard.writeText(text); setMsg('Texte copié. Colle-le sur WhatsApp, Facebook ou TikTok.'); } catch { setMsg(text); }
  };

  const needTos = st && !st.tosAccepted;
  const left = st ? Math.max(0, st.dailyLimit - st.usedToday) : 0;

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={onClose} role="dialog" aria-modal="true" aria-label="Roue à jetons">
      <div className="w-full max-w-md max-h-[88vh] flex flex-col rounded-3xl border border-[#D4AF37]/40 bg-white dark:bg-[#111] shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-gray-800">
          <div>
            <h3 className="text-sm font-black text-gray-900 dark:text-white">Roue à jetons</h3>
            {st && <p className="text-[11px] text-gray-500 dark:text-gray-400">Ton solde : <b className="text-[#D4AF37]">{st.balance} jeton(s)</b></p>}
          </div>
          <div className="flex items-center gap-1">
            {st?.tosAccepted && (
              <button type="button" onClick={() => setShowTos((v) => !v)} aria-label="Lire les CGU de la roue" title="CGU" className="p-2 text-[#8A6A12] dark:text-[#D4AF37] cursor-pointer"><ScrollText className="w-4 h-4" /></button>
            )}
            <button type="button" onClick={onClose} aria-label="Fermer" className="p-2 text-gray-500 cursor-pointer"><X className="w-4 h-4" /></button>
          </div>
        </div>
        <div className="px-4 py-4 overflow-y-auto space-y-3">
          {msg && <p className="text-[11px] text-[#8A6A12] dark:text-[#D4AF37]">{msg}</p>}
          {!st && !msg && <p className="text-xs text-gray-500">Chargement…</p>}
          {st?.blocked && <p className="text-xs text-red-500 font-bold">Ton accès à la roue est suspendu.</p>}

          {st && needTos && !st.blocked && (
            <div className="space-y-3">
              <p className="text-sm font-black text-gray-900 dark:text-white">{WHEEL_TOS_TITLE}</p>
              <div className="max-h-[38vh] overflow-y-auto rounded-xl border border-gray-200 dark:border-gray-800 p-3"><TosText /></div>
              <label className="flex items-start gap-2 text-[11px] text-gray-700 dark:text-gray-200"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5" /> J'ai lu et j'accepte les CGU. Je sais que les jetons ne sont pas retirables en argent.</label>
              <button type="button" disabled={!agree || busy} onClick={accept} className="w-full py-2.5 rounded-xl bg-[#D4AF37] text-black text-xs font-black cursor-pointer disabled:opacity-40">J'accepte et je continue</button>
            </div>
          )}

          {st && st.tosAccepted && showTos && (
            <div className="space-y-2">
              <p className="text-sm font-black text-gray-900 dark:text-white">{WHEEL_TOS_TITLE}</p>
              <TosText />
              <button type="button" onClick={() => setShowTos(false)} className="text-[11px] font-bold text-[#8A6A12] dark:text-[#D4AF37] cursor-pointer">Retour à la roue</button>
            </div>
          )}

          {st && st.tosAccepted && !showTos && !st.blocked && (
            <div className="space-y-3 text-center">
              <WheelGraphic rotation={rotation} spinning={spinning} />
              {burst && <div className="text-3xl animate-bounce" aria-hidden="true">🎉✨🎊✨🎉</div>}
              {result && (
                <p className="text-sm font-black text-gray-900 dark:text-white">
                  {result.styleName ? `🎉 ${result.label} : ${result.styleName}` : result.won >= 1000 ? `🏆 ${result.label} !!!` : result.won >= st.cost ? `🎉 ${result.label}` : result.won > 0 ? `Petit bonus : +${result.won} jetons` : 'Pas de chance cette fois. Retente demain 🍀'}
                </p>
              )}
              {result && (result.won > 0 || result.styleName) && !spinning && (
                <button type="button" onClick={share} className="w-full py-2 rounded-xl border border-[#D4AF37] text-[#8A6A12] dark:text-[#D4AF37] text-xs font-black cursor-pointer">📤 Partager mon gain</button>
              )}
              {canTest && (
                <div className="rounded-xl border border-dashed border-[#D4AF37]/60 p-2 text-left space-y-1">
                  <button type="button" onClick={() => setFounderOn((v) => !v)} data-testid="wheel-founder-toggle" className="text-[11px] font-black text-[#8A6A12] dark:text-[#D4AF37] cursor-pointer">🧪 Mode fondateur (test) : {founderOn ? 'ACTIVÉ' : 'désactivé'}</button>
                  {founderOn && (
                    <div className="space-y-1">
                      <select value={forcePrize} onChange={(e) => setForcePrize(e.target.value)} className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-[#1a1a1a] text-xs p-1.5 text-gray-900 dark:text-white">
                        {st.prizes.map((p) => <option key={p.id} value={p.id}>{p.emoji} {p.label}</option>)}
                      </select>
                      <input type="password" value={forceCode} onChange={(e) => setForceCode(e.target.value)} placeholder="Code serveur" autoComplete="off" className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-[#1a1a1a] text-xs p-1.5 text-gray-900 dark:text-white" />
                      <p className="text-[10px] text-gray-500 dark:text-gray-400">Le prochain tour donnera ce lot (le tour est quand même facturé). Test seulement.</p>
                      <button type="button" disabled={restoreBusy || !forceCode || !!restorePlan} data-testid="wheel-founder-restore" onClick={restoreTest} className="w-full py-1.5 rounded-lg text-[11px] font-black cursor-pointer disabled:opacity-40" style={{ background: '#B91C1C', color: '#FFFFFF' }}>
                        ↩️ Rétablir mon solde et mes lots (annuler les tours de test)
                      </button>
                      {!forceCode && <p className="text-[10px] text-gray-500 dark:text-gray-400">Écris d'abord ton code serveur ci-dessus.</p>}
                      {restoreNote && <p data-testid="wheel-restore-note" className="text-[11px] font-bold rounded-lg p-2" style={{ background: '#FEF3C7', color: '#78350F', border: '1px solid #D4AF37' }}>{restoreNote}</p>}
                      {restorePlan && (
                        <div className="flex gap-2">
                          <button type="button" disabled={restoreBusy} data-testid="wheel-restore-confirm" onClick={restoreConfirm} className="flex-1 py-2 rounded-lg text-[11px] font-black cursor-pointer disabled:opacity-40" style={{ background: '#B91C1C', color: '#FFFFFF' }}>Oui, rétablir</button>
                          <button type="button" disabled={restoreBusy} onClick={() => { setRestorePlan(null); setRestoreNote(''); }} className="flex-1 py-2 rounded-lg text-[11px] font-black cursor-pointer border border-gray-400 text-gray-700 dark:text-gray-200">Annuler</button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
              <button type="button" disabled={spinning || left <= 0 || (st.usedToday >= st.freeDaily && st.balance < st.cost)} onClick={spin} className="w-full py-3 rounded-xl bg-[#D4AF37] text-black text-sm font-black cursor-pointer disabled:opacity-40">
                {spinning ? 'La roue tourne…' : (st.usedToday < st.freeDaily ? '🎁 Tourner (gratuit)' : `Tourner (${st.cost} jetons)`)}
              </button>
              <p className="text-[10px] text-gray-500 dark:text-gray-400">Tours restants aujourd'hui : {left}/{st.dailyLimit}. {st.usedToday >= st.freeDaily && st.balance < st.cost ? 'Jetons insuffisants.' : ''}</p>
              <button type="button" onClick={() => setShowPrizes((v) => !v)} className="text-[11px] font-bold text-[#8A6A12] dark:text-[#D4AF37] cursor-pointer">{showPrizes ? 'Masquer les lots' : 'Voir les lots possibles'}</button>
              {showPrizes && (
                <ul className="grid grid-cols-2 gap-1 text-left text-[11px] text-gray-700 dark:text-gray-200">
                  {st.prizes.map((p) => <li key={p.id} className="rounded-lg bg-[#D4AF37]/10 px-2 py-1">{p.emoji} {p.label}</li>)}
                </ul>
              )}
              <TokenTermsNotice />
              <p className="text-[10px] text-gray-500 dark:text-gray-400">Un cadeau du jour : les gros lots sont rares. Les jetons ne sont pas retirables en argent.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default WheelModal;

import React, { useCallback, useEffect, useState } from 'react';
import { X, ScrollText } from 'lucide-react';
import { WheelService } from '../../services/communityService';
import { WHEEL_TOS, WHEEL_TOS_TITLE } from '../../shared/wheelFortune';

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

export const WheelModal: React.FC<Props> = ({ isOpen, onClose }) => {
  const [st, setSt] = useState<State | null>(null);
  const [msg, setMsg] = useState('');
  const [showTos, setShowTos] = useState(false);
  const [adult, setAdult] = useState(false);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<{ emoji: string; label: string; won: number; styleName: string | null } | null>(null);
  const [shown, setShown] = useState('🎡');

  const load = useCallback(() => {
    WheelService.state().then((r) => { setSt(r); setMsg(''); }).catch((e) => setMsg(e.message));
  }, []);
  useEffect(() => { if (isOpen) { setResult(null); setShowTos(false); setAdult(false); setAgree(false); load(); } }, [isOpen, load]);

  if (!isOpen) return null;

  const accept = async () => {
    setBusy(true);
    try { await WheelService.acceptTos(); load(); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };

  const spin = async () => {
    if (!st || spinning) return;
    setSpinning(true); setResult(null); setMsg('');
    const emojis = st.prizes.map((p) => p.emoji);
    const timer = window.setInterval(() => setShown(emojis[Math.floor(Math.random() * emojis.length)] || '🎡'), 90);
    try {
      const [r] = await Promise.all([WheelService.spin(st.cost), new Promise((ok) => setTimeout(ok, 1500))]);
      setResult({ emoji: r.prize.emoji, label: r.prize.label, won: r.won, styleName: r.styleName });
      setShown(r.prize.emoji);
      setSt({ ...st, balance: r.balance, usedToday: r.usedToday, dailyLimit: r.dailyLimit });
    } catch (e: any) { setMsg(e.message); load(); } finally { window.clearInterval(timer); setSpinning(false); }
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
              <label className="flex items-start gap-2 text-[11px] text-gray-700 dark:text-gray-200"><input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} className="mt-0.5" /> J'ai 18 ans ou plus.</label>
              <label className="flex items-start gap-2 text-[11px] text-gray-700 dark:text-gray-200"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5" /> J'ai lu et j'accepte les CGU. Je sais que les jetons gagnés ne sont pas retirables en argent.</label>
              <button type="button" disabled={!adult || !agree || busy} onClick={accept} className="w-full py-2.5 rounded-xl bg-[#D4AF37] text-black text-xs font-black cursor-pointer disabled:opacity-40">J'accepte et je continue</button>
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
              <div className={`mx-auto w-28 h-28 rounded-full border-4 border-[#D4AF37] bg-[#D4AF37]/10 flex items-center justify-center text-5xl ${spinning ? 'animate-pulse' : ''}`}>{shown}</div>
              {result && (
                <p className="text-sm font-black text-gray-900 dark:text-white">
                  {result.won > 0 || result.styleName ? `🎉 ${result.styleName ? `Article de style : ${result.styleName}` : result.label}` : 'Perdu, retente ta chance.'}
                </p>
              )}
              <button type="button" disabled={spinning || left <= 0 || st.balance < st.cost} onClick={spin} className="w-full py-3 rounded-xl bg-[#D4AF37] text-black text-sm font-black cursor-pointer disabled:opacity-40">
                {spinning ? 'La roue tourne…' : `Tourner (${st.cost} jetons)`}
              </button>
              <p className="text-[10px] text-gray-500 dark:text-gray-400">Tours restants aujourd'hui : {left}/{st.dailyLimit}. {st.balance < st.cost ? 'Jetons insuffisants.' : ''}</p>
              <p className="text-[10px] text-gray-500 dark:text-gray-400">Gagner est rare. Les jetons gagnés ne sont pas retirables en argent. Joue avec raison.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default WheelModal;

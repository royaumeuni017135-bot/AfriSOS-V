import React, { useCallback, useEffect, useState } from 'react';
import { HeartPulse, CheckCircle2 } from 'lucide-react';
import { EldersService, EldersState } from '../../services/EldersService';

/** Côté parent : accepter le suivi « Pack Aînés », choisir son heure, et appuyer sur « Je vais bien ». N'apparaît que s'il y a une invitation. */
export const ElderCheckinCard: React.FC = () => {
  const [state, setState] = useState<EldersState | null>(null);
  const [hour, setHour] = useState(10);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => { setState(await EldersService.mine()); }, []);
  useEffect(() => { void load(); }, [load]);

  const e = state?.asElder;
  if (!e) return null;

  const run = async (fn: () => Promise<{ ok: boolean; data: any }>, okMsg: string) => {
    setBusy(true); setMsg(null);
    const r = await fn();
    setMsg(r.ok ? okMsg : (r.data?.error || 'Action impossible.'));
    await load();
    setBusy(false);
  };

  const today = new Date().toISOString().slice(0, 10);
  const doneToday = !!e.lastCheckinAt && e.lastCheckinAt.slice(0, 10) === today;

  return (
    <div data-testid="elder-checkin-card" className="p-4 rounded-2xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 light:bg-[#FFF8E1] space-y-3">
      <div className="flex items-center gap-2">
        <HeartPulse className="w-5 h-5 text-[#D4AF37] light:text-[#A98720]" />
        <p className="text-sm font-black text-white light:text-[#171513]">
          {e.consent ? 'Je vais bien' : `${e.buyerName} aimerait te rassurer`}
        </p>
      </div>
      {!e.consent ? (
        <>
          <p className="text-xs text-gray-200 light:text-[#171513]">
            Chaque jour tu appuies sur un bouton « Je vais bien ». Si tu oublies, ta famille est prévenue. Aucune position n'est envoyée. Tu peux arrêter quand tu veux.
          </p>
          <label className="text-xs text-gray-200 light:text-[#171513] flex items-center gap-2">
            Heure limite chaque jour :
            <select value={hour} onChange={(ev) => setHour(Number(ev.target.value))} className="min-h-[44px] rounded-xl px-2 bg-black/40 light:bg-white text-white light:text-[#171513] border border-white/20 light:border-[#E5E0D5] text-sm">
              {Array.from({ length: 17 }, (_, i) => i + 6).map((h) => <option key={h} value={h}>{h} h</option>)}
            </select>
          </label>
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={() => run(() => EldersService.respond(true, hour), 'Merci, le suivi est activé.')} data-testid="elder-accept" className="flex-1 min-h-[48px] rounded-2xl bg-gradient-to-r from-[#E6C65A] via-[#D4AF37] to-[#C59F2D] text-black font-black text-sm cursor-pointer disabled:opacity-50">J'accepte</button>
            <button type="button" disabled={busy} onClick={() => run(() => EldersService.respond(false), 'Invitation refusée.')} className="flex-1 min-h-[48px] rounded-2xl border border-white/20 light:border-[#E5E0D5] text-white light:text-[#171513] font-bold text-sm cursor-pointer">Refuser</button>
          </div>
        </>
      ) : (
        <>
          <p className="text-xs text-gray-200 light:text-[#171513]">Ta famille est prévenue si tu n'as pas appuyé 2 h après {e.deadlineHour} h.</p>
          <button type="button" disabled={busy || doneToday} onClick={() => run(() => EldersService.checkin(), 'Merci, ta famille est rassurée.')} data-testid="elder-checkin" className="w-full min-h-[56px] rounded-2xl bg-emerald-500 text-black font-black text-base cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2">
            <CheckCircle2 className="w-5 h-5" />{doneToday ? "C'est fait pour aujourd'hui" : 'Je vais bien'}
          </button>
          <button type="button" disabled={busy} onClick={() => run(() => EldersService.stop(), 'Suivi arrêté.')} className="text-xs underline text-gray-300 light:text-[#57524D] min-h-[44px] cursor-pointer">Arrêter le suivi</button>
        </>
      )}
      {msg && <p className="text-xs font-semibold text-[#E6C75A] light:text-[#7A5F00]" role="status">{msg}</p>}
    </div>
  );
};

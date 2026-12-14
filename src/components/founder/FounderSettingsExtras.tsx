import React, { useState } from 'react';
import { FounderSecurityService } from '../../services/founderSecurityService';
import { FOUNDER_MODULES } from './founderModules';

const START_KEY = 'afrisos_founder_start_tab';

function readLS(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function writeLS(key: string, value: string | null) {
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* ignoré */ }
}

const inputCls = 'w-full min-h-[44px] px-3 rounded-xl bg-black/30 border border-white/15 text-[14px] text-white placeholder-gray-500';

/** Changer le code personnel du fondateur (demande l'ancien). Le code reste sur cet appareil, jamais envoyé ni affiché. */
export const FounderPasscodeChange: React.FC = () => {
  const [oldC, setOldC] = useState('');
  const [newC, setNewC] = useState('');
  const [newC2, setNewC2] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const has = FounderSecurityService.hasFounderPasscode();

  if (!has) {
    return <p className="text-[12px] text-gray-300">Aucun code personnel n'est encore créé sur cet appareil : il te sera demandé à ta prochaine connexion.</p>;
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    if (newC !== newC2) { setMsg({ ok: false, text: 'Les deux nouveaux codes ne sont pas identiques.' }); return; }
    setBusy(true);
    try {
      const r = await FounderSecurityService.changeFounderPasscode(oldC, newC);
      if (r.success) {
        setMsg({ ok: true, text: 'Code changé. Utilise le nouveau code à ta prochaine connexion.' });
        setOldC(''); setNewC(''); setNewC2('');
      } else {
        setMsg({ ok: false, text: r.error || 'Changement impossible.' });
      }
    } catch {
      setMsg({ ok: false, text: 'Changement impossible.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-2" data-testid="founder-passcode-change">
      <span className="text-[12px] text-gray-300 font-medium block">Changer mon code personnel</span>
      <input type="password" autoComplete="off" value={oldC} onChange={(e) => setOldC(e.target.value)} placeholder="Ancien code" className={inputCls} />
      <input type="password" autoComplete="off" value={newC} onChange={(e) => setNewC(e.target.value)} placeholder="Nouveau code" className={inputCls} />
      <input type="password" autoComplete="off" value={newC2} onChange={(e) => setNewC2(e.target.value)} placeholder="Répète le nouveau code" className={inputCls} />
      {msg && <p className={`text-[12px] font-bold ${msg.ok ? 'text-emerald-400' : 'text-red-400'}`}>{msg.text}</p>}
      <button type="submit" disabled={busy || !oldC || !newC} className="w-full min-h-[44px] rounded-xl border border-[#D4AF37]/50 text-[#D4AF37] text-[13px] font-bold disabled:opacity-40 cursor-pointer">
        {busy ? 'Un instant…' : 'Changer le code'}
      </button>
    </form>
  );
};

/** Page qui s'ouvre en premier dans le tableau fondateur. */
export const FounderStartPage: React.FC = () => {
  const [value, setValue] = useState<string>(() => readLS(START_KEY) || 'overview');
  return (
    <div className="space-y-2" data-testid="founder-start-page">
      <label className="text-[12px] text-gray-300 font-medium block" htmlFor="founder-start-tab">Page d'ouverture du tableau</label>
      <select
        id="founder-start-tab"
        value={value}
        onChange={(e) => { setValue(e.target.value); writeLS(START_KEY, e.target.value === 'overview' ? null : e.target.value); }}
        className={inputCls}
      >
        {FOUNDER_MODULES.map((m) => (
          <option key={m.id} value={m.id} style={{ color: '#171513' }}>{m.label}</option>
        ))}
      </select>
      <p className="text-[12px] text-gray-400">S'applique à la prochaine ouverture du tableau.</p>
    </div>
  );
};

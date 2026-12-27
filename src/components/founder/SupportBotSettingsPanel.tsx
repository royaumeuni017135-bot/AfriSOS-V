import React, { useCallback, useEffect, useState } from 'react';
import { Bot } from 'lucide-react';
import { auth } from '../../config/firebase';

type Provider = 'gemini' | 'anthropic' | 'openai';
interface Settings { enabled: boolean; provider: Provider; model: string }
type Keys = Record<Provider, boolean>;

const LABELS: Record<Provider, string> = { gemini: 'Gemini (Google)', anthropic: 'Anthropic (Claude)', openai: 'OpenAI (ChatGPT)' };

/** Interrupteur de l'assistant IA du Support. Éteint par défaut. Le conseiller humain n'est jamais concerné. */
export const SupportBotSettingsPanel: React.FC = () => {
  const [s, setS] = useState<Settings | null>(null);
  const [keys, setKeys] = useState<Keys>({ gemini: false, anthropic: false, openai: false });
  const [model, setModel] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  const call = useCallback(async (method: 'GET' | 'POST', body?: Partial<Settings>) => {
    const token = await auth?.currentUser?.getIdToken();
    if (!token) throw new Error('auth');
    const r = await fetch('/api/admin/support-bot/settings', {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: body ? JSON.stringify(body) : undefined
    });
    const j = await r.json();
    if (!r.ok || !j.success) throw new Error(j.error || 'ERR');
    return j as { settings: Settings; keys: Keys };
  }, []);

  useEffect(() => {
    call('GET').then((j) => { setS(j.settings); setKeys(j.keys); setModel(j.settings.model); }).catch(() => setMsg('Réglage indisponible pour le moment.'));
  }, [call]);

  const save = async (patch: Partial<Settings>) => {
    setBusy(true); setMsg('');
    try {
      const j = await call('POST', patch);
      setS(j.settings); setKeys(j.keys); setModel(j.settings.model);
      setMsg('✅ Enregistré.');
    } catch { setMsg('Échec de l’enregistrement. Réessayez.'); }
    setBusy(false);
  };

  const toggle = () => {
    if (!s) return;
    if (!s.enabled) {
      if (!keys[s.provider]) { setMsg(`Aucune clé ${LABELS[s.provider]} n’est enregistrée dans le coffre : l’assistant ne répondrait pas.`); return; }
      const ok = window.confirm(
        `Activer l’assistant IA du Support avec ${LABELS[s.provider]} ?\n\n• Les messages des citoyens seront envoyés à ce fournisseur.\n• Chaque réponse peut consommer votre quota ou coûter de l’argent.\n• Rappel : une partie des tests automatiques n’est pas encore réparée, demandez à Claude de les vérifier avant d’activer.\n\nLes conseillers humains continuent de répondre normalement.`
      );
      if (!ok) return;
    }
    save({ enabled: !s.enabled });
  };

  return (
    <div className="rounded-2xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-700 p-4 space-y-3 select-text" data-testid="support-bot-settings">
      <button type="button" onClick={() => setOpen(!open)} className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left">
        <span className="flex items-center gap-2 text-sm font-black"><Bot className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" /> Assistant IA du Support</span>
        <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${s?.enabled ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-400' : 'bg-gray-500/15 text-[#6B6661] dark:text-gray-300'}`}>
          {s ? (s.enabled ? 'Activé' : 'Éteint') : '…'}
        </span>
      </button>
      {open && s && (
        <div className="space-y-3">
          <p className="text-xs text-[#6B6661] dark:text-gray-300">Quand il est éteint, seuls les conseillers humains répondent. Quand il est allumé, un assistant répond d’abord dans la conversation, puis s’arrête dès que vous répondez.</p>
          <button type="button" disabled={busy} onClick={toggle} data-testid="support-bot-toggle"
            className={`w-full min-h-[48px] rounded-xl text-sm font-black ${s.enabled ? 'bg-rose-600 text-white' : 'bg-[#D4AF37] text-black'} disabled:opacity-50`}>
            {s.enabled ? 'Éteindre l’assistant' : 'Allumer l’assistant'}
          </button>
          <label className="block text-xs font-bold">Fournisseur d’IA
            <select value={s.provider} disabled={busy} onChange={(e) => save({ provider: e.target.value as Provider })}
              className="mt-1 w-full min-h-[44px] rounded-xl border border-[#E5E0D5] dark:border-gray-700 bg-white dark:bg-black/30 px-2 text-sm">
              {(Object.keys(LABELS) as Provider[]).map((p) => (
                <option key={p} value={p}>{LABELS[p]} {keys[p] ? '— clé présente' : '— clé absente'}</option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-bold">Modèle (laisser vide = modèle par défaut)
            <input value={model} maxLength={80} onChange={(e) => setModel(e.target.value)} onBlur={() => model !== s.model && save({ model })}
              placeholder="ex. claude-haiku-5-5, gpt-4o-mini"
              className="mt-1 w-full min-h-[44px] rounded-xl border border-[#E5E0D5] dark:border-gray-700 bg-white dark:bg-black/30 px-2 text-sm" />
          </label>
          <p className="text-xs text-[#6B6661] dark:text-gray-300">Les clés se gèrent dans le coffre des clés, jamais ici.</p>
        </div>
      )}
      {msg && <p className="text-xs font-bold">{msg}</p>}
    </div>
  );
};

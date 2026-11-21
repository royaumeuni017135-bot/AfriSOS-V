import React, { useEffect, useState, useCallback } from 'react';
import { auth } from '../../config/firebase';

type Cfg = {
  guideEnabled: boolean; posterEnabled: boolean; alertsEnabled: boolean; wallEnabled: boolean; remindersEnabled: boolean; familyNotifsEnabled: boolean;
  guideSteps: string[]; guideNumbers: Array<{ label: string; number: string }>;
};

const SWITCHES: Array<{ key: keyof Cfg; label: string; help: string }> = [
  { key: 'guideEnabled', label: 'Guide « premières heures »', help: 'Affiche les conseils et numéros utiles aux familles.' },
  { key: 'posterEnabled', label: 'Affiche partageable', help: 'Bouton « Affiche » sur les fiches vérifiées (image à partager).' },
  { key: 'alertsEnabled', label: 'Alerte par commune', help: 'Les citoyens inscrits reçoivent une notification à chaque avis vérifié de leur commune.' },
  { key: 'wallEnabled', label: 'Mur « Retrouvés »', help: 'Affiche les fiches clôturées avec l\'accord de la famille (sans photo).' },
  { key: 'remindersEnabled', label: 'Rappel hebdomadaire aux familles', help: 'Une notification par semaine au déclarant tant que la fiche est active.' },
  { key: 'familyNotifsEnabled', label: 'Notifications aux familles', help: 'Prévient le déclarant quand sa fiche est validée, refusée, retrouvée, ou qu\'une info arrive.' },
];

export const MissingPersonsOptionsPanel: React.FC<{ onNotify?: (m: string) => void }> = ({ onNotify }) => {
  const [cfg, setCfg] = useState<Cfg | null>(null);
  const [steps, setSteps] = useState('');
  const [numbers, setNumbers] = useState('');
  const [busy, setBusy] = useState(false);

  const token = useCallback(async () => (auth?.currentUser ? auth.currentUser.getIdToken() : null), []);

  const load = useCallback(async () => {
    try {
      const t = await token(); if (!t) return;
      const r = await fetch('/api/missing-persons/config', { headers: { Authorization: `Bearer ${t}` } });
      const d = await r.json();
      if (d?.success) {
        setCfg(d.config);
        setSteps((d.config.guideSteps || []).join('\n'));
        setNumbers((d.config.guideNumbers || []).map((n: any) => `${n.label} | ${n.number}`).join('\n'));
      }
    } catch { /* silencieux */ }
  }, [token]);
  useEffect(() => { load(); }, [load]);

  const save = async (patch: Record<string, any>) => {
    setBusy(true);
    try {
      const t = await token();
      const r = await fetch('/api/admin/missing-persons/config', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify(patch)
      });
      const d = await r.json().catch(() => ({}));
      if (d?.success) { setCfg(d.config); onNotify?.('Options enregistrées.'); } else onNotify?.(d?.message || 'Échec.');
    } finally { setBusy(false); }
  };

  if (!cfg) return null;
  return (
    <div className="p-4 rounded-2xl bg-[#111318] border border-white/10 space-y-3">
      <h3 className="text-xs font-black uppercase tracking-wider text-white">Options (désactivées par défaut)</h3>
      {SWITCHES.map(s => (
        <label key={s.key} className="flex items-start gap-3 text-xs text-gray-200">
          <input type="checkbox" disabled={busy} checked={cfg[s.key] === true} onChange={e => save({ [s.key]: e.target.checked })} className="mt-0.5 w-4 h-4" />
          <span><b>{s.label}</b><br /><span className="text-gray-400">{s.help}</span></span>
        </label>
      ))}
      <div className="space-y-1">
        <label className="text-[11px] font-bold text-gray-300">Conseils du guide (une ligne par conseil)</label>
        <textarea value={steps} onChange={e => setSteps(e.target.value)} rows={5} className="w-full p-2 rounded-xl bg-black/40 border border-white/10 text-xs text-white" />
        <label className="text-[11px] font-bold text-gray-300">Numéros utiles (une ligne : Nom | Numéro) — à renseigner par toi</label>
        <textarea value={numbers} onChange={e => setNumbers(e.target.value)} rows={3} placeholder="Police secours | 111" className="w-full p-2 rounded-xl bg-black/40 border border-white/10 text-xs text-white" />
        <button disabled={busy} onClick={() => save({
          guideSteps: steps.split('\n').map(x => x.trim()).filter(Boolean),
          guideNumbers: numbers.split('\n').map(l => { const [a, ...b] = l.split('|'); return { label: (a || '').trim(), number: b.join('|').trim() }; }).filter(n => n.label && n.number)
        })} className="px-3 py-2 rounded-xl bg-[#D4AF37] text-black text-xs font-black">Enregistrer le guide</button>
      </div>
    </div>
  );
};

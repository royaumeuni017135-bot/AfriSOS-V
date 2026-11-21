import React, { useEffect, useState } from 'react';
import { InfoBubble } from '../ui/InfoBubble';
import { ServiceRequestService } from '../../services/ServiceRequestService';
import { DEFAULT_CHOICE_SETTINGS, PartnerChoiceSettings, normalizeChoiceSettings, CHOICE_RULES } from '../../shared/partnerChoice';

/** Fondateur : activer « Choisir mon prestataire » (jetons), régler les délais et les prix. */
export default function PartnerChoiceSettingsPanel() {
  const [s, setS] = useState<PartnerChoiceSettings>(DEFAULT_CHOICE_SETTINGS);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    ServiceRequestService.authedCall('/api/admin/services/choice/settings').then(d => {
      if (d?.success) setS(normalizeChoiceSettings(d.settings));
    }).catch(() => {});
  }, []);

  const save = async () => {
    setBusy(true);
    const d = await ServiceRequestService.authedCall('/api/admin/services/choice/settings', { method: 'POST', body: { settings: s } });
    setBusy(false);
    if (d?.success) { setS(normalizeChoiceSettings(d.settings)); setMsg('Enregistré.'); } else setMsg(d?.error || 'Échec.');
  };

  const num = (v: string) => Number(v.replace(/\D/g, '')) || 0;
  const row = (label: string, k: 'NEW' | 'RELIABLE' | 'EXCELLENT') => (
    <div className="grid grid-cols-3 gap-2 items-center text-[11px]">
      <span>{label}</span>
      <input data-testid={`price-${k}`} inputMode="numeric" value={s.prices[k].tokens} onChange={e => setS({ ...s, prices: { ...s.prices, [k]: { ...s.prices[k], tokens: num(e.target.value) } } })} className="rounded-lg border border-white/15 bg-transparent px-2 py-1" />
      <input inputMode="numeric" value={s.prices[k].crossedTokens} onChange={e => setS({ ...s, prices: { ...s.prices, [k]: { ...s.prices[k], crossedTokens: num(e.target.value) } } })} className="rounded-lg border border-white/15 bg-transparent px-2 py-1" />
    </div>
  );

  return (
    <div data-testid="partner-choice-settings" className="rounded-2xl border border-[#D4AF37]/30 bg-[#D4AF37]/5 p-4 space-y-3 text-xs">
      <p className="font-extrabold text-sm">⭐ Choix payant du prestataire (jetons)</p>
      <p className="opacity-80 leading-snug">
        Par défaut, une demande part à tous les prestataires proches. Avec cette option, le client paie des jetons (non remboursés) pour qu'un prestataire soit prioritaire et pour voir son numéro. Les jetons reviennent à AfriSOS. Tant que c'est désactivé, seul le Fondateur peut l'essayer.
      </p>
      <label className="flex items-center gap-2 font-bold">
        <input data-testid="choice-enabled" type="checkbox" checked={s.enabled} onChange={e => setS({ ...s, enabled: e.target.checked })} />
        Ouvrir l'option à tous les citoyens
      </label>
      <p className="text-[10px] opacity-70">Pour que les citoyens voient le bouton, le module « Choix du prestataire (jetons) » doit aussi être Actif dans la roue ⚙️ du Profil.</p>
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">Délai normal (min)
          <input inputMode="numeric" value={s.normalWindowMin} onChange={e => setS({ ...s, normalWindowMin: num(e.target.value) })} className="w-full rounded-lg border border-white/15 bg-transparent px-2 py-1" />
        </label>
        <label className="space-y-1">Délai urgence (min)
          <input inputMode="numeric" value={s.urgentWindowMin} onChange={e => setS({ ...s, urgentWindowMin: num(e.target.value) })} className="w-full rounded-lg border border-white/15 bg-transparent px-2 py-1" />
        </label>
      </div>
      <div className="space-y-1.5">
        <div className="grid grid-cols-3 gap-2 text-[10px] font-mono opacity-70"><span>Prestataire</span><span>Prix (jetons)</span><span>Prix barré</span></div>
        {row('Débutant', 'NEW')}
        {row('Fiable / Très fiable', 'RELIABLE')}
        {row('Excellent', 'EXCELLENT')}
      </div>
      <InfoBubble label="Règles lues par les clients" title="Règles du choix du prestataire" long testId="choice-rules-help">
        <ol className="list-decimal pl-5 space-y-1">{CHOICE_RULES.map((r, i) => <li key={i}>{r}</li>)}</ol>
      </InfoBubble>
      <button type="button" data-testid="choice-save" disabled={busy} onClick={save} className="w-full py-2.5 rounded-xl bg-[#D4AF37] text-black font-extrabold disabled:opacity-50">Enregistrer</button>
      {msg && <p className="text-center">{msg}</p>}
    </div>
  );
}

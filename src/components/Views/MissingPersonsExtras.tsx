import React, { useEffect, useState, useCallback } from 'react';
import { BookOpen, Bell, Heart, Share2, Loader2, Phone } from 'lucide-react';
import { CITY_PRESETS } from '../../data/locations';
import { drawMissingPoster } from '../../utils/missingPosterCanvas';

export interface MissingPersonsConfig {
  guideEnabled: boolean; posterEnabled: boolean; alertsEnabled: boolean;
  wallEnabled: boolean; remindersEnabled: boolean; familyNotifsEnabled?: boolean;
  guideSteps: string[]; guideNumbers: Array<{ label: string; number: string }>;
}

const card = 'p-4 rounded-2xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] space-y-2';

export const FirstHoursGuide: React.FC<{ cfg: MissingPersonsConfig }> = ({ cfg }) => {
  const [open, setOpen] = useState(false);
  if (!cfg.guideEnabled) return null;
  return (
    <div className={card}>
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-center gap-2 text-left text-sm font-black">
        <BookOpen className="w-4 h-4 text-[#D4AF37]" /> Que faire dans les premières heures ?
      </button>
      {open && (
        <div className="space-y-2">
          <ol className="list-decimal pl-5 space-y-1 text-xs text-gray-300 light:text-[#171513]">
            {cfg.guideSteps.map((s, i) => <li key={i}>{s}</li>)}
          </ol>
          {cfg.guideNumbers.length > 0 && (
            <div className="space-y-1 pt-1">
              {cfg.guideNumbers.map((n, i) => (
                <a key={i} href={`tel:${n.number.replace(/\s/g, '')}`} className="flex items-center gap-2 text-xs font-bold text-[#D4AF37]">
                  <Phone className="w-3.5 h-3.5" /> {n.label} : {n.number}
                </a>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const CommuneAlertCard: React.FC<{ cfg: MissingPersonsConfig; getToken: () => Promise<string | null>; onNotify?: (m: string) => void; simulate?: boolean }> = ({ simulate, cfg, getToken, onNotify }) => {
  const [enabled, setEnabled] = useState(false);
  const [commune, setCommune] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!cfg.alertsEnabled || simulate) return;
    (async () => {
      try {
        const t = await getToken(); if (!t) return;
        const r = await fetch('/api/missing-persons/alert-subscription', { headers: { Authorization: `Bearer ${t}` } });
        const d = await r.json().catch(() => ({}));
        if (d?.success) { setEnabled(!!d.enabled); setCommune(d.commune || ''); }
      } catch { /* silencieux */ }
    })();
  }, [cfg.alertsEnabled, getToken]);

  const save = async (nextEnabled: boolean, nextCommune: string) => {
    if (simulate) {
      setEnabled(nextEnabled); setCommune(nextCommune);
      onNotify?.('TEST : alerte simulée, rien n\'est enregistré.');
      return;
    }
    setBusy(true);
    try {
      const t = await getToken(); if (!t) return;
      const r = await fetch('/api/missing-persons/alert-subscription', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` },
        body: JSON.stringify({ enabled: nextEnabled, commune: nextCommune })
      });
      const d = await r.json().catch(() => ({}));
      if (d?.success) { setEnabled(nextEnabled); setCommune(nextCommune); onNotify?.(nextEnabled ? 'Alertes activées pour ta commune.' : 'Alertes désactivées.'); }
      else onNotify?.(d?.message || "Impossible de modifier l'alerte.");
    } catch { onNotify?.('Erreur réseau.'); } finally { setBusy(false); }
  };

  if (!cfg.alertsEnabled) return null;
  return (
    <div className={card}>
      <div className="flex items-center gap-2 text-sm font-black"><Bell className="w-4 h-4 text-[#D4AF37]" /> Être prévenu dans ma commune</div>
      <p className="text-[11px] text-gray-400">Tu reçois une notification quand un avis vérifié concerne ta commune. Ta position n'est jamais utilisée.</p>
      <div className="flex gap-2">
        <select value={commune} onChange={e => setCommune(e.target.value)} className="flex-1 px-3 py-2 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] text-xs">
          <option value="">Choisir ma commune</option>
          {CITY_PRESETS.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
        </select>
        <button disabled={busy || (!enabled && !commune)} onClick={() => save(!enabled, commune)}
          className="px-3 py-2 rounded-xl bg-[#D4AF37] text-black text-xs font-black disabled:opacity-50 min-h-[40px]">
          {enabled ? 'Désactiver' : 'Activer'}
        </button>
      </div>
      {enabled && <p className="text-[11px] font-semibold text-emerald-200 light:text-[#0F5132]">Alerte active : {commune}</p>}
    </div>
  );
};

export const FoundWall: React.FC<{ cfg: MissingPersonsConfig; getToken: () => Promise<string | null>; simulate?: boolean; onCount?: (count: number) => void; refreshKey?: number }> = ({ cfg, getToken, simulate, onCount, refreshKey }) => {
  const [items, setItems] = useState<Array<{ id: string; firstNameOrUnknown: string; city: string }>>([]);
  useEffect(() => {
    if (simulate) { const examples = [{ id: 's1', firstNameOrUnknown: 'Exemple (test)', city: 'Abidjan' }, { id: 's2', firstNameOrUnknown: 'Exemple (test)', city: 'Bouaké' }]; setItems(examples); onCount?.(examples.length); return; }
    if (!cfg.wallEnabled) { setItems([]); onCount?.(0); return; }
    (async () => {
      try {
        const t = await getToken(); if (!t) return;
        const r = await fetch('/api/missing-persons/wall', { headers: { Authorization: `Bearer ${t}` } });
        const d = await r.json().catch(() => ({}));
        if (d?.success && Array.isArray(d.items)) { setItems(d.items); onCount?.(d.items.length); }
      } catch { /* silencieux */ }
    })();
  }, [cfg.wallEnabled, getToken, simulate, onCount, refreshKey]);
  if (!cfg.wallEnabled || items.length === 0) return null;
  return (
    <div className={card}>
      <div className="flex items-center gap-2 text-sm font-black"><Heart className="w-4 h-4 text-emerald-300 light:text-[#0F5132]" /> Retrouvés grâce à la communauté</div>
      <p className="text-2xl font-black text-emerald-300 light:text-[#0F5132]">{items.length}</p>
      <div className="flex flex-wrap gap-2">
        {items.map(i => <span key={i.id} className="text-[11px] font-medium px-2 py-1 rounded-full bg-emerald-500/15 light:bg-emerald-100 text-emerald-100 light:text-[#0F5132] border border-emerald-400/35 light:border-emerald-700/30">{i.firstNameOrUnknown || 'Une personne'} · {i.city}</span>)}
      </div>
    </div>
  );
};

export const PosterButton: React.FC<{
  item: { id: string; firstNameOrUnknown: string; approxAge: string; city: string; district: string; lastSeenDate: string; description: string; photoKeys: string[] };
  getToken: () => Promise<string | null>;
}> = ({ item, getToken }) => {
  const [busy, setBusy] = useState(false);
  const make = useCallback(async () => {
    setBusy(true);
    try {
      let photo: ImageBitmap | null = null;
      try {
        const t = await getToken();
        const key = item.photoKeys?.[0];
        if (t && key) {
          const q = new URLSearchParams({ id: item.id, key });
          const r = await fetch(`/api/missing-persons/photo-signed-url?${q}`, { headers: { Authorization: `Bearer ${t}` } });
          const d = await r.json();
          if (d?.signedUrl) { const img = await fetch(d.signedUrl); photo = await createImageBitmap(await img.blob()); }
        }
      } catch { photo = null; }
      const canvas = document.createElement('canvas');
      drawMissingPoster(canvas, { name: item.firstNameOrUnknown, age: item.approxAge, city: item.city, district: item.district, lastSeenDate: item.lastSeenDate, description: item.description, photo });
      const blob: Blob | null = await new Promise(res => canvas.toBlob(b => res(b), 'image/png'));
      if (!blob) return;
      const file = new File([blob], 'avis-de-recherche.png', { type: 'image/png' });
      const nav: any = navigator;
      if (nav.canShare && nav.canShare({ files: [file] })) { await nav.share({ files: [file], text: 'Avis de recherche — AfriSOS' }).catch(() => {}); }
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'avis-de-recherche.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
    } finally { setBusy(false); }
  }, [item, getToken]);
  return (
    <button onClick={make} disabled={busy} className="py-2 px-3 rounded-xl bg-white/5 light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5] text-gray-200 light:text-[#171513] text-xs font-bold flex items-center gap-1 disabled:opacity-50">
      {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Share2 className="w-3.5 h-3.5" />} Affiche
    </button>
  );
};

export const ScamWarning: React.FC = () => (
  <div role="note" className="p-3 rounded-2xl bg-amber-500/10 light:bg-amber-50 border border-amber-500/40 text-[11px] leading-relaxed text-amber-200 light:text-[#6B4E00]">
    <strong className="block text-xs font-black">⚠ Protéger la famille et éviter les arnaques</strong>
    Ne verse jamais d'argent, ne communique aucun code SMS, mot de passe, pièce d'identité ou adresse précise à un inconnu. Méfie-toi des personnes qui réclament une récompense ou prétendent détenir une information. Transmets les témoignages dans AfriSOS, en privé, et laisse les autorités vérifier les faits. Ne republie pas de rumeur ni de coordonnées personnelles.
  </div>
);

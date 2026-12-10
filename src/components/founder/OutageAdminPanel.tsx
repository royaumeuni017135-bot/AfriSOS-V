import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ServiceRequestService } from '../../services/ServiceRequestService';

interface Report { id: string; type: string; communeId: string; district: string; reporterId: string; reporterName?: string; createdAt: string; active: boolean }
const ICON: Record<string, string> = { ELECTRICITE: '⚡', EAU: '💧', RESEAU: '📶' };

/** Fondateur : voir les signalements de coupure du Radar et supprimer les faux. */
export const OutageAdminPanel: React.FC = () => {
  const [reports, setReports] = useState<Report[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [feedOn, setFeedOn] = useState(false);
  useEffect(() => { ServiceRequestService.authedCall('/api/admin/outage/settings').then(d => d?.success && setFeedOn(!!d.enabled)); }, []);
  const toggleFeed = async () => {
    const d = await ServiceRequestService.authedCall('/api/admin/outage/settings', { method: 'POST', body: { enabled: !feedOn } });
    if (d?.success) setFeedOn(!!d.enabled); else setMsg(d?.error || 'Échec.');
  };

  const load = useCallback(async () => {
    const d = await ServiceRequestService.authedCall('/api/admin/outage');
    if (d?.success) setReports(d.reports || []); else setMsg(d?.message || 'Chargement impossible.');
  }, []);
  useEffect(() => { load(); }, [load]);

  const groups = useMemo(() => {
    const m = new Map<string, { key: string; type: string; commune: string; district: string; ids: string[]; reporters: Set<string>; names: Set<string>; last: string }>();
    reports.filter(r => r.active).forEach(r => {
      const key = `${r.type}|${r.communeId}|${r.district}`.toLowerCase();
      const g = m.get(key) || { key, type: r.type, commune: r.communeId, district: r.district, ids: [], reporters: new Set<string>(), names: new Set<string>(), last: '' };
      g.ids.push(r.id); g.reporters.add(r.reporterId); g.names.add(r.reporterName || `compte …${String(r.reporterId).slice(-4)}`); if (r.createdAt > g.last) g.last = r.createdAt;
      m.set(key, g);
    });
    return Array.from(m.values()).sort((a, b) => b.reporters.size - a.reporters.size || b.last.localeCompare(a.last));
  }, [reports]);

  const del = async (ids: string[], zones: Array<{ type: string; commune: string; district: string }> = []) => {
    setBusy(true); setMsg(null);
    const d = await ServiceRequestService.authedCall('/api/admin/outage/delete', { method: 'POST', body: { ids, zones } });
    setBusy(false);
    setMsg(d?.success ? `🗑️ ${d.deleted} signalement(s) supprimé(s).` : d?.message || 'Échec.');
    await load();
  };

  const activeCount = reports.filter(r => r.active).length;
  return (
    <div data-testid="outage-admin" className="space-y-3 text-xs">
      <div className="rounded-2xl border border-[#D4AF37]/40 p-4">
        <p className="font-extrabold text-sm">📡 Radar des coupures</p>
        <p className="opacity-80 mt-1">{activeCount} signalement(s) actif(s) sur 24 h · {groups.length} zone(s). Une zone est « confirmée » à partir de 2 personnes différentes.</p>
        <p className="opacity-80 mt-1" data-testid="outage-where">Où ça s'affiche : sur l'accueil (carte « Radar des coupures », si le module est actif) et, à partir de 2 personnes différentes, dans le fil (si l'alerte automatique ci-dessous est activée). Chaque suppression est enregistrée dans le journal d'audit.</p>
      </div>
      <label className="rounded-2xl border border-white/15 p-3 flex items-center justify-between gap-3 cursor-pointer">
        <span className="min-w-0"><b>Alerte automatique dans le fil</b><br /><span className="opacity-70">Quand 2 personnes confirment une coupure, AfriSOS publie une alerte (24 h).</span></span>
        <input data-testid="outage-feed-toggle" type="checkbox" checked={feedOn} onChange={toggleFeed} className="w-5 h-5 shrink-0" />
      </label>
      {msg && <p className="text-center font-bold">{msg}</p>}
      {groups.length === 0 ? (
        <p className="text-center opacity-70 py-6">Aucune coupure signalée en ce moment.</p>
      ) : groups.map(g => (
        <div key={g.key} className="rounded-2xl border border-white/15 p-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="font-bold truncate">{ICON[g.type] || '⚠️'} {g.type} — {g.district}, {g.commune}</p>
            <p className="opacity-70">{g.ids.length} signalement(s) · {g.reporters.size} personne(s) · {g.reporters.size >= 2 ? 'confirmée' : 'à confirmer'}</p>
            <p className="opacity-70 truncate" data-testid="outage-reporters">Signalé par : {Array.from(g.names).join(', ')}</p>
          </div>
          <button type="button" disabled={busy} onClick={() => del(g.ids, [{ type: g.type, commune: g.commune, district: g.district }])} className="shrink-0 px-3 py-2 rounded-xl bg-red-600 text-white font-bold cursor-pointer disabled:opacity-50">Supprimer</button>
        </div>
      ))}
    </div>
  );
};

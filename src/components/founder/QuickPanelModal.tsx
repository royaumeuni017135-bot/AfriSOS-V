import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, RefreshCw, X } from 'lucide-react';
import { auth } from '../../config/firebase';

interface Quick {
  version: string | null;
  startedAt: string;
  site: boolean;
  firestore: boolean;
  saspay: 'éteint' | 'test' | 'réel';
  sms: { live: boolean; testOnly: boolean; dailyMax: number; sentToday: number; citizens: boolean; plan: { units: number | null; expiresAt: string | null; status: string } };
  lastSmsIssue: { at: string; kind: string; status: string; reason: string | null } | null;
}

async function load(): Promise<Quick> {
  const u = auth?.currentUser;
  if (!u) throw new Error('Non connecté');
  const token = await u.getIdToken();
  const res = await fetch('/api/founder/quick-status', { headers: { Authorization: `Bearer ${token}` } });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.success) throw new Error(data?.error || 'Réservé au Fondateur');
  return data as Quick;
}

const Row: React.FC<{ label: string; value: React.ReactNode; ok?: boolean | null }> = ({ label, value, ok = null }) => (
  <div className="flex items-center justify-between gap-3 py-1.5 border-b border-white/5 last:border-0">
    <span className="text-[11px] text-gray-400">{label}</span>
    <span className={`text-xs font-black text-right ${ok === true ? 'text-emerald-400' : ok === false ? 'text-red-400' : 'text-white'}`}>{value}</span>
  </div>
);

/** « Tableau rapide » : lecture seule, aucune valeur sensible. Les données ne sont servies qu'au Fondateur connecté. */
export const QuickPanelModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [q, setQ] = useState<Quick | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setBusy(true); setError('');
    try { setQ(await load()); } catch (e: any) { setError(e?.message || 'Erreur'); } finally { setBusy(false); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  return createPortal(
    <div data-testid="quick-panel-modal" className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/70 backdrop-blur-lg" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="w-full max-w-sm max-h-[90vh] overflow-y-auto rounded-2xl bg-[#0A0A0A] border border-[#D4AF37]/40 p-5 space-y-3 text-white" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black uppercase tracking-wider text-[#D4AF37]">Tableau rapide</h3>
          <div className="flex items-center gap-1">
            <button type="button" onClick={refresh} disabled={busy} aria-label="Actualiser" className="p-1.5 text-gray-300 hover:text-white cursor-pointer">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}</button>
            <button type="button" onClick={onClose} aria-label="Fermer" data-testid="quick-panel-close" className="p-1.5 text-gray-300 hover:text-white cursor-pointer"><X className="w-4 h-4" /></button>
          </div>
        </div>
        {error && <p className="text-[11px] text-red-400 font-bold">{error}</p>}
        {q && (
          <div>
            <Row label="Site" value={q.site ? 'En ligne' : 'Hors ligne'} ok={q.site} />
            <Row label="Base de données" value={q.firestore ? 'Répond' : 'Ne répond pas'} ok={q.firestore} />
            <Row label="Version" value={q.version || '—'} />
            <Row label="Dernier démarrage" value={q.startedAt.replace('T', ' ').slice(0, 16)} />
            <Row label="SMS restants" value={q.sms.plan.units === null ? '—' : q.sms.plan.units} ok={q.sms.plan.units === null ? null : q.sms.plan.units > 5} />
            <Row label="Envoi réel de SMS" value={q.sms.live ? 'Activé' : 'Coupé'} ok={q.sms.live} />
            <Row label="Mode test SMS" value={q.sms.testOnly ? 'Mon numéro seulement' : 'Tout le monde'} />
            <Row label="SMS pour les citoyens" value={q.sms.citizens ? 'Activé' : 'Coupé'} />
            <Row label="SMS envoyés aujourd'hui" value={`${q.sms.sentToday} / ${q.sms.dailyMax}`} />
            <Row label="Paiement Mobile Money" value={q.saspay === 'éteint' ? 'Éteint' : q.saspay === 'test' ? 'Mode test' : 'Paiement réel'} />
            <Row label="Dernier souci SMS" value={q.lastSmsIssue ? `${q.lastSmsIssue.at.slice(5, 16).replace('T', ' ')} · ${q.lastSmsIssue.status}${q.lastSmsIssue.reason ? ` (${q.lastSmsIssue.reason})` : ''}` : 'Aucun'} ok={q.lastSmsIssue ? false : true} />
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

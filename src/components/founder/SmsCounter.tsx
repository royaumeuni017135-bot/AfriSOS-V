import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, MessageSquare, RefreshCw, X } from 'lucide-react';
import { auth } from '../../config/firebase';

interface SmsStatus {
  live: boolean;
  testOnly: boolean;
  dailyMax: number;
  sentToday: number;
  sent7d: number;
  sent30d: number;
  byKind: Record<string, number>;
  recent: Array<{ at: string; kind: string; status: string; reason: string | null; code: string | null; to: string }>;
  smsServerEnabled?: boolean;
  plan: { source: string; units: number | null; expiresAt: string | null; status: string; offerName: string; error?: string };
}

const KIND_LABEL: Record<string, string> = { OTP: 'Codes', SOS: 'SOS contacts', INVITE: 'Invitations', FOUNDER_ALERT: 'Alertes Fondateur', TEST: 'Tests' };

async function loadStatus(refresh = false): Promise<SmsStatus> {
  const u = auth?.currentUser;
  if (!u) throw new Error('Non connecté');
  const token = await u.getIdToken();
  const res = await fetch(`/api/founder/sms-status${refresh ? '?refresh=1' : ''}`, { headers: { Authorization: `Bearer ${token}` } });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.success) throw new Error(data?.error || 'Lecture impossible');
  return data as SmsStatus;
}

function daysLeft(iso: string | null): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? Math.ceil((t - Date.now()) / 86400000) : null;
}

/** Couleur du petit bouton : vert / orange / rouge selon ce qui reste. */
function levelOf(s: SmsStatus | null): 'ok' | 'warn' | 'bad' | 'none' {
  if (!s) return 'none';
  const p = s.plan;
  if (p.units === null && !p.expiresAt) return 'none';
  const d = daysLeft(p.expiresAt);
  if (p.status === 'EXPIRED' || (p.units !== null && p.units <= 0) || (d !== null && d <= 0)) return 'bad';
  if ((p.units !== null && p.units <= 10) || (d !== null && d <= 5)) return 'warn';
  return 'ok';
}

/** Compteur de SMS : en ligne avec les autres boutons de l'en-tête (inline), ou posé sur le coin du logo. */
export const SmsCounterButton: React.FC<{ inline?: boolean }> = ({ inline = false }) => {
  const [status, setStatus] = useState<SmsStatus | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadStatus().then((s) => { if (!cancelled) setStatus(s); }).catch(() => { /* bouton neutre */ });
    return () => { cancelled = true; };
  }, []);

  const level = levelOf(status);
  const color = level === 'ok' ? 'bg-emerald-500' : level === 'warn' ? 'bg-amber-500' : level === 'bad' ? 'bg-red-600 animate-pulse' : 'bg-gray-500';

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-testid="founder-sms-counter-btn"
        aria-label="Compteur de SMS"
        title="Compteur de SMS Orange"
        className={inline
          ? `relative w-8 h-8 rounded-lg ${color} text-white flex items-center justify-center cursor-pointer shrink-0 before:content-[''] before:absolute before:-inset-1.5`
          : `absolute -bottom-1.5 -right-1.5 w-[22px] h-[22px] rounded-full ${color} text-white ring-2 ring-[#06080E] flex items-center justify-center cursor-pointer z-10 before:content-[''] before:absolute before:-inset-2`}
      >
        <MessageSquare className={inline ? 'w-4 h-4' : 'w-3 h-3'} />
      </button>
      {open && <SmsCounterModal initial={status} onClose={() => setOpen(false)} onData={setStatus} />}
    </>
  );
};

const SmsCounterModal: React.FC<{ initial: SmsStatus | null; onClose: () => void; onData: (s: SmsStatus) => void }> = ({ initial, onClose, onData }) => {
  const [s, setS] = useState<SmsStatus | null>(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [units, setUnits] = useState('');
  const [expires, setExpires] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [switchMsg, setSwitchMsg] = useState('');

  const refresh = useCallback(async () => {
    setBusy(true); setError(null);
    try { const d = await loadStatus(true); setS(d); onData(d); } catch (e: any) { setError(e?.message || 'Erreur'); } finally { setBusy(false); }
  }, [onData]);

  useEffect(() => { void refresh(); }, [refresh]);

  const saveManual = async () => {
    setMsg(null);
    try {
      const token = await auth!.currentUser!.getIdToken();
      const res = await fetch('/api/founder/sms-plan', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ units: Number(units), expiresAt: expires }) });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) throw new Error(data?.error || 'Erreur');
      setMsg('Forfait enregistré.'); await refresh();
    } catch (e: any) { setMsg(e?.message || 'Erreur'); }
  };

  const toggleCitizens = async () => {
    if (!s) return;
    const next = !s.smsServerEnabled;
    setBusy(true); setSwitchMsg('');
    try {
      const u = auth?.currentUser;
      if (!u) throw new Error('Non connecté');
      const token = await u.getIdToken();
      const res = await fetch('/api/founder/sms-server-enabled', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ enabled: next })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) throw new Error(data?.error || 'Erreur');
      await refresh();
      setSwitchMsg(next ? 'SMS activés pour les citoyens.' : 'SMS désactivés pour les citoyens.');
    } catch (e: any) { setSwitchMsg(e?.message || 'Erreur'); } finally { setBusy(false); }
  };

  const d = daysLeft(s?.plan.expiresAt ?? null);
  const lvl = levelOf(s);

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/70 backdrop-blur-lg" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="w-full max-w-sm max-h-[90vh] overflow-y-auto rounded-2xl bg-[#0A0A0A] border border-[#D4AF37]/40 p-5 space-y-3 text-white" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-black uppercase tracking-wider text-[#D4AF37]">Compteur SMS Orange</h3>
          <div className="flex items-center gap-1">
            <button type="button" onClick={refresh} disabled={busy} aria-label="Actualiser" className="p-1.5 text-gray-300 hover:text-white cursor-pointer">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}</button>
            <button type="button" onClick={onClose} aria-label="Fermer" className="p-1.5 text-gray-300 hover:text-white cursor-pointer"><X className="w-4 h-4" /></button>
          </div>
        </div>

        {error && <p className="text-[11px] text-red-400 font-bold">{error}</p>}

        {s && (
          <>
            <div data-testid="sms-citizens-switch" className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${s.smsServerEnabled ? 'bg-emerald-500/10 border-emerald-500/40' : 'bg-white/5 border-white/10'}`}>
              <div className="min-w-0">
                <p className="text-xs font-black">SMS pour les citoyens</p>
                <p className="text-[10px] text-gray-400">SOS et invitations des comptes normaux. {s.smsServerEnabled ? 'Activé.' : 'Désactivé : seul le Fondateur envoie.'}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={!!s.smsServerEnabled}
                data-testid="sms-citizens-toggle"
                disabled={busy}
                onClick={toggleCitizens}
                className={`shrink-0 min-w-[64px] min-h-[36px] px-3 rounded-full text-[11px] font-black cursor-pointer disabled:opacity-50 ${s.smsServerEnabled ? 'bg-emerald-500 text-black' : 'bg-gray-600 text-white'}`}
              >
                {s.smsServerEnabled ? 'ACTIVÉ' : 'COUPÉ'}
              </button>
            </div>
            {switchMsg && <p data-testid="sms-citizens-msg" className="text-[11px] text-emerald-400">{switchMsg}</p>}

            <div className={`p-3 rounded-xl border ${lvl === 'bad' ? 'bg-red-500/10 border-red-500/40' : lvl === 'warn' ? 'bg-amber-500/10 border-amber-500/40' : 'bg-white/5 border-white/10'}`}>
              <p className="text-[11px] text-gray-400">Restants ({s.plan.source === 'orange' ? 'lus chez Orange' : s.plan.source === 'manuel' ? 'saisis à la main' : 'inconnus'})</p>
              <p className="text-2xl font-black">{s.plan.units === null ? '—' : s.plan.units} <span className="text-xs font-bold text-gray-400">SMS</span></p>
              <p className="text-[11px] text-gray-300 mt-1">
                {s.plan.expiresAt ? `Expire le ${s.plan.expiresAt.slice(0, 10)}${d !== null ? ` (${d > 0 ? `dans ${d} j` : 'expiré'})` : ''}` : 'Date d’expiration inconnue'}
                {s.plan.status ? ` · ${s.plan.status}` : ''}
              </p>
              {s.plan.error && <p className="text-[10px] text-amber-400 mt-1">{s.plan.error}</p>}
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              {[['Aujourd’hui', s.sentToday], ['7 jours', s.sent7d], ['30 jours', s.sent30d]].map(([l, v]) => (
                <div key={String(l)} className="p-2 rounded-xl bg-white/5 border border-white/10">
                  <p className="text-lg font-black">{v}</p><p className="text-[10px] text-gray-400">{l}</p>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-gray-400">
              Envoyés (30 j) : {Object.keys(s.byKind).length ? Object.entries(s.byKind).map(([k, v]) => `${KIND_LABEL[k] || k} ${v}`).join(' · ') : 'aucun'}.
              {' '}Plafond du jour : {s.dailyMax}. {s.live ? 'Envoi réel activé' : 'Envoi réel NON activé'}{s.testOnly ? ' · mode test (numéros de test seulement)' : ''}.
            </p>

            <div>
              <p className="text-[11px] font-bold text-[#D4AF37] mb-1">Derniers envois</p>
              <div className="space-y-1 max-h-40 overflow-y-auto">
                {s.recent.length === 0 && <p className="text-[11px] text-gray-500">Rien pour l’instant.</p>}
                {s.recent.map((r, i) => (
                  <p key={i} className="text-[10px] font-mono text-gray-300">
                    {r.at.slice(5, 16).replace('T', ' ')} · {KIND_LABEL[r.kind] || r.kind} · {r.to} · <span className={r.status === 'envoyé' ? 'text-emerald-400' : 'text-amber-400'}>{r.status}{r.reason ? ` (${r.reason}${r.code ? ' ' + r.code : ''})` : ''}</span>
                  </p>
                ))}
              </div>
            </div>

            {s.plan.source !== 'orange' && (
              <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-2">
                <p className="text-[11px] text-gray-300">Orange ne donne pas le solde ? Saisis ton forfait une fois : l’app décompte elle-même.</p>
                <input type="number" inputMode="numeric" value={units} onChange={(e) => setUnits(e.target.value)} placeholder="SMS achetés (ex : 100)" className="w-full px-3 py-2 rounded-lg bg-black/40 border border-gray-700 text-xs" />
                <input type="date" value={expires} onChange={(e) => setExpires(e.target.value)} className="w-full px-3 py-2 rounded-lg bg-black/40 border border-gray-700 text-xs" />
                <button type="button" onClick={saveManual} disabled={!units || !expires} className="w-full py-2 rounded-lg bg-[#D4AF37] text-black text-xs font-black disabled:opacity-50 cursor-pointer">Enregistrer</button>
                {msg && <p className="text-[11px] text-emerald-400">{msg}</p>}
              </div>
            )}
          </>
        )}
        {!s && !error && <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-[#D4AF37]" /></div>}
      </div>
    </div>,
    document.body
  );
};

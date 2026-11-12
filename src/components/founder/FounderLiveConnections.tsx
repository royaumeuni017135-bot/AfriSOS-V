import React, { useCallback, useEffect, useState } from 'react';
import { PresenceService, LiveConnectionRow, LiveConnectionsData } from '../../services/communityService';

type Tab = 'online' | 'signups' | 'logins' | 'removed';

const fmt = (iso?: string | null): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

export const FounderLiveConnections: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('online');
  const [data, setData] = useState<LiveConnectionsData | null>(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<LiveConnectionRow | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await PresenceService.founderConnections());
      setError('');
    } catch (e: any) {
      setError(e?.message || 'Lecture impossible.');
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [open, load]);

  const rows = !data ? [] : tab === 'online' ? data.online : tab === 'signups' ? data.recentSignups : tab === 'logins' ? data.lastLogins : (data.removed || []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Connexions en direct"
        className="fixed right-4 bottom-40 desktop:bottom-24 z-[90] w-12 h-12 rounded-full bg-[#D4AF37] text-black shadow-xl flex items-center justify-center text-xl font-black active:scale-95"
      >
        👥
        {data && data.online.length > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-500 text-white text-[10px] flex items-center justify-center">{data.online.length}</span>
        )}
      </button>

      {open && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => { setOpen(false); setSelected(null); }} role="dialog" aria-modal="true" aria-label="Connexions en direct">
          <div className="w-full max-w-md max-h-[85vh] flex flex-col rounded-3xl border border-[#D4AF37]/40 bg-white dark:bg-[#111] shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-gray-800">
              <h3 className="text-sm font-black text-gray-900 dark:text-white">Connexions en direct</h3>
              <button type="button" onClick={() => { setOpen(false); setSelected(null); }} className="text-xs font-bold text-gray-500 px-2 py-1">Fermer</button>
            </div>

            {data && !data.tracking && (
              <p className="mx-4 mt-3 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-800 dark:text-amber-300">
                Le suivi est désactivé : activez le module « Connexions en direct » dans le Centre de Déploiement pour enregistrer les connexions à partir de maintenant.
              </p>
            )}
            {error && <p className="mx-4 mt-3 text-[11px] text-red-500">{error}</p>}

            {selected ? (
              <div className="p-4 space-y-2 overflow-y-auto text-xs text-gray-800 dark:text-gray-200">
                <button type="button" onClick={() => setSelected(null)} className="text-[11px] font-bold text-[#D4AF37]">← Retour</button>
                <h4 className="text-base font-black">{selected.name}</h4>
                <p>{selected.reason ? `🚫 ${selected.reason}` : selected.online ? '🟢 En ligne maintenant' : '⚪ Hors ligne'}</p>
                <p><b>Téléphone :</b> {selected.phone || '—'}</p>
                <p><b>Email :</b> {selected.email || '—'}</p>
                <p><b>Rôle :</b> {selected.role}</p>
                <p><b>Inscrit le :</b> {fmt(selected.createdAt)}</p>
                <p><b>Dernière connexion :</b> {fmt(selected.lastLoginAt)}</p>
                <p><b>Dernière activité :</b> {fmt(selected.lastSeenAt)}</p>
                <p className="text-[10px] text-gray-400 break-all">ID : {selected.uid}</p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap gap-1.5 px-4 py-3">
                  {([['online', `En ligne${data ? ` (${data.online.length})` : ''}`], ['signups', 'Inscrits récents'], ['logins', 'Dernières connexions'], ['removed', `Supprimés / inexistants${data ? ` (${(data.removed || []).length})` : ''}`]] as Array<[Tab, string]>).map(([k, label]) => (
                    <button key={k} type="button" onClick={() => setTab(k)} className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${tab === k ? 'bg-[#D4AF37] text-black border-[#D4AF37]' : 'border-gray-300 dark:border-gray-700 text-gray-600 dark:text-gray-300'}`}>{label}</button>
                  ))}
                </div>
                <div className="px-4 pb-4 overflow-y-auto space-y-2">
                  {!data && !error && <p className="text-xs text-gray-500">Chargement…</p>}
                  {data && rows.length === 0 && <p className="text-xs text-gray-500">Rien à afficher pour le moment.</p>}
                  {rows.map(r => (
                    <button key={r.uid} type="button" onClick={() => setSelected(r)} className="w-full text-left p-3 rounded-2xl border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-[#0A0A0A] active:scale-[0.99]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-gray-900 dark:text-white truncate">{r.online ? '🟢 ' : ''}{r.name}</span>
                        <span className="text-[10px] font-mono text-gray-500 shrink-0">{r.phone || ''}</span>
                      </div>
                      <p className="text-[10px] text-gray-500 mt-0.5">
                        {tab === 'removed' ? `${r.reason || 'Compte inexistant'} · dernière activité : ${fmt(r.lastSeenAt)}` : tab === 'signups' ? `Inscrit : ${fmt(r.createdAt)}` : tab === 'online' ? `Actif : ${fmt(r.lastSeenAt)}` : `Dernière activité : ${fmt(r.lastSeenAt)}`}
                      </p>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export default FounderLiveConnections;

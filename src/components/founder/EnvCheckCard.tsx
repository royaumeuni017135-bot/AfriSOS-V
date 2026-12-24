import React, { useCallback, useEffect, useState } from 'react';
import { KeyRound, RefreshCw, CheckCircle2, XCircle, AlertTriangle, Lock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface Item { name: string; group?: string; level?: string; note?: string; present: boolean; value?: string; masked?: string }
interface Status { configured: boolean; unlocked: boolean; lockedUntil: number }

/** Coffre des variables Render : code d'accès propre, valeurs peu sensibles en clair, clés secrètes masquées. */
export const EnvCheckCard: React.FC = () => {
  const { firebaseUser } = useAuth();
  const [status, setStatus] = useState<Status | null>(null);
  const [code, setCode] = useState('');
  const [code2, setCode2] = useState('');
  const [items, setItems] = useState<Item[] | null>(null);
  const [others, setOthers] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const call = useCallback(async (path: string, method = 'GET', body?: unknown) => {
    const token = await firebaseUser?.getIdToken();
    const res = await fetch(`/api/founder/vault/${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  }, [firebaseUser]);

  const refreshStatus = useCallback(async () => {
    try { const r = await call('status'); if (r.ok) setStatus(r.data); else setMsg(r.data?.error || 'Erreur'); } catch { setMsg('Erreur réseau'); }
  }, [call]);

  const loadEnv = useCallback(async () => {
    setBusy(true); setMsg('');
    const r = await call('env');
    if (r.ok) { setItems(r.data.items); setOthers(r.data.others || []); }
    else { setItems(null); setMsg(r.data?.error || 'Erreur'); if (r.status === 423) refreshStatus(); }
    setBusy(false);
  }, [call, refreshStatus]);

  useEffect(() => { refreshStatus(); }, [refreshStatus]);
  useEffect(() => { if (status?.unlocked && !items) loadEnv(); }, [status?.unlocked, items, loadEnv]);
  // Les valeurs disparaissent de l'écran après 2 minutes
  useEffect(() => {
    if (!items) return;
    const t = window.setTimeout(() => { setItems(null); setOthers([]); setMsg('Valeurs masquées automatiquement.'); }, 120000);
    return () => window.clearTimeout(t);
  }, [items]);

  const submit = async (kind: 'setup' | 'unlock') => {
    setMsg('');
    if (kind === 'setup' && code !== code2) { setMsg('Les deux codes ne sont pas identiques.'); return; }
    setBusy(true);
    const r = await call(kind, 'POST', { code });
    setBusy(false);
    setCode(''); setCode2('');
    if (r.ok) { await refreshStatus(); } else { setMsg(r.data?.error || 'Erreur'); refreshStatus(); }
  };
  const lock = async () => { await call('lock', 'POST', {}); setItems(null); setOthers([]); refreshStatus(); };

  const lockedMin = status?.lockedUntil ? Math.ceil((status.lockedUntil - Date.now()) / 60000) : 0;
  const missing = (items || []).filter(i => !i.present && (i.level === 'obligatoire' || i.level === 'conseillée'));
  const danger = (items || []).filter(i => i.present && i.level === 'interdite');
  const groups = Array.from(new Set((items || []).map(i => i.group)));

  const row = (i: Item) => (
    <li key={i.name} className="flex items-start gap-2 text-xs">
      {i.present ? <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /> : <XCircle className={`w-4 h-4 shrink-0 ${i.level === 'facultative' ? 'text-slate-300' : 'text-red-500'}`} />}
      <span className="break-all">
        <b>{i.name}</b>{i.level ? <span className="text-slate-400"> ({i.level}{i.note ? ` · ${i.note}` : ''})</span> : null}
        {i.present && (i.value !== undefined ? <><br /><span className="font-mono text-slate-700 dark:text-slate-200 select-text">{i.value || '(vide)'}</span></> : <><br /><span className="font-mono text-slate-400">{i.masked} · 🔒 secret</span></>)}
      </span>
    </li>
  );

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
      <div className="flex items-center gap-2">
        <KeyRound className="w-5 h-5 text-indigo-500" />
        <h3 className="font-bold text-sm text-slate-900 dark:text-white">Coffre des variables Render</h3>
      </div>
      <p className="text-xs text-slate-500">Protégé par ton code d'accès. Les clés secrètes ne s'affichent jamais en entier. Chaque ouverture est notée et t'envoie une alerte.</p>

      {!status && !msg && <p className="text-xs text-slate-400">Chargement…</p>}

      {status && !status.configured && (
        <div className="space-y-2">
          <p className="text-xs font-bold text-slate-800 dark:text-slate-200">Crée ton code d'accès (10 caractères minimum, différent de tes autres codes).</p>
          <input type="password" autoComplete="new-password" value={code} onChange={e => setCode(e.target.value)} placeholder="Nouveau code" className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm" />
          <input type="password" autoComplete="new-password" value={code2} onChange={e => setCode2(e.target.value)} placeholder="Répète le code" className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm" />
          <p className="text-[11px] text-amber-700 dark:text-amber-400">Si tu perds ce code, il faudra le supprimer dans Firebase (document founderVault/config). Note-le dans un endroit sûr.</p>
          <button onClick={() => submit('setup')} disabled={busy || code.length < 10} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold disabled:opacity-50">Créer le code</button>
        </div>
      )}

      {status?.configured && !status.unlocked && (
        <div className="space-y-2">
          {lockedMin > 0 ? (
            <p className="text-xs text-red-600 font-bold flex gap-1"><Lock className="w-4 h-4" /> Trop d'essais. Réessaie dans {lockedMin} min.</p>
          ) : (
            <>
              <input type="password" autoComplete="off" value={code} onChange={e => setCode(e.target.value)} placeholder="Code d'accès du coffre" className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm" />
              <button onClick={() => submit('unlock')} disabled={busy || !code} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold disabled:opacity-50">Ouvrir le coffre</button>
            </>
          )}
        </div>
      )}

      {status?.unlocked && (
        <div className="space-y-3">
          <div className="flex gap-2">
            <button onClick={loadEnv} disabled={busy} className="flex items-center gap-2 px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold disabled:opacity-50"><RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} /> Actualiser</button>
            <button onClick={lock} className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 text-xs font-bold"><Lock className="w-4 h-4" /> Fermer le coffre</button>
          </div>
          {items && (
            <>
              <p className="text-xs font-bold text-slate-800 dark:text-slate-200">{missing.length === 0 ? '✅ Rien d\'important ne manque.' : `⚠️ ${missing.length} variable(s) à ajouter :`}</p>
              {missing.length > 0 && <p className="text-xs text-amber-700 dark:text-amber-400 break-words">{missing.map(m => m.name).join(', ')}</p>}
              {danger.length > 0 && <p className="text-xs text-red-600 font-bold flex gap-1"><AlertTriangle className="w-4 h-4 shrink-0" /> À supprimer en Production : {danger.map(d => d.name).join(', ')}</p>}
              {groups.map(g => (
                <div key={g}>
                  <p className="text-[11px] font-black uppercase text-slate-400 mb-1">{g}</p>
                  <ul className="space-y-2">{items.filter(i => i.group === g).map(row)}</ul>
                </div>
              ))}
              <div>
                <p className="text-[11px] font-black uppercase text-slate-400 mb-1">Autres variables présentes ({others.length})</p>
                <ul className="space-y-2">{others.length ? others.map(row) : <li className="text-xs text-slate-500">Aucune</li>}</ul>
              </div>
            </>
          )}
        </div>
      )}
      {msg && <p className="text-xs text-red-600">{msg}</p>}
    </div>
  );
};

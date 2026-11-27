import React, { useState } from 'react';
import { KeyRound, RefreshCw, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface Item { name: string; group: string; level: 'obligatoire' | 'conseillée' | 'facultative' | 'interdite'; note?: string; present: boolean }

/** Fondateur : voir quelles variables existent sur Render (noms seulement, jamais les valeurs). */
export const EnvCheckCard: React.FC = () => {
  const { firebaseUser } = useAuth();
  const [items, setItems] = useState<Item[] | null>(null);
  const [others, setOthers] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true); setError('');
    try {
      const token = await firebaseUser?.getIdToken();
      const res = await fetch('/api/founder/env-check', { headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Erreur');
      setItems(data.items); setOthers(data.others || []);
    } catch (e: any) { setError(e?.message || 'Erreur'); }
    setLoading(false);
  };

  const missing = (items || []).filter(i => !i.present && (i.level === 'obligatoire' || i.level === 'conseillée'));
  const danger = (items || []).filter(i => i.present && i.level === 'interdite');
  const groups = Array.from(new Set((items || []).map(i => i.group)));

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
      <div className="flex items-center gap-2">
        <KeyRound className="w-5 h-5 text-indigo-500" />
        <h3 className="font-bold text-sm text-slate-900 dark:text-white">Variables Render de ce site</h3>
      </div>
      <p className="text-xs text-slate-500">Montre seulement les noms (présente / absente). Les valeurs ne sont jamais affichées.</p>
      <button onClick={load} disabled={loading} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold disabled:opacity-50">
        <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Vérifier maintenant
      </button>
      {error && <p className="text-xs text-red-600">{error}</p>}
      {items && (
        <div className="space-y-3">
          <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
            {missing.length === 0 ? '✅ Rien d\'important ne manque.' : `⚠️ ${missing.length} variable(s) à ajouter :`}
          </p>
          {missing.length > 0 && <p className="text-xs text-amber-700 dark:text-amber-400 break-words">{missing.map(m => m.name).join(', ')}</p>}
          {danger.length > 0 && (
            <p className="text-xs text-red-600 font-bold flex gap-1"><AlertTriangle className="w-4 h-4 shrink-0" /> À supprimer en Production : {danger.map(d => d.name).join(', ')}</p>
          )}
          {groups.map(g => (
            <div key={g}>
              <p className="text-[11px] font-black uppercase text-slate-400 mb-1">{g}</p>
              <ul className="space-y-1">
                {items.filter(i => i.group === g).map(i => (
                  <li key={i.name} className="flex items-start gap-2 text-xs">
                    {i.present ? <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /> : <XCircle className={`w-4 h-4 shrink-0 ${i.level === 'facultative' ? 'text-slate-300' : 'text-red-500'}`} />}
                    <span className="break-all"><b>{i.name}</b> <span className="text-slate-400">({i.level}{i.note ? ` · ${i.note}` : ''})</span></span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div>
            <p className="text-[11px] font-black uppercase text-slate-400 mb-1">Autres noms présents sur Render ({others.length})</p>
            <p className="text-xs text-slate-600 dark:text-slate-300 break-all">{others.length ? others.join(', ') : 'Aucun'}</p>
          </div>
        </div>
      )}
    </div>
  );
};

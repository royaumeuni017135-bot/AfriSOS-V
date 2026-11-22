import React, { useState } from 'react';
import { getAuth } from 'firebase/auth';
import { useAuth } from '../../context/AuthContext';

/** Trois cases : quelle photo je vois dans l'application (pour moi seul ; les publications gardent l'identité publique). */
export const AvatarDisplayChoice: React.FC = () => {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const mode = (user as any).avatarDisplayMode || 'profile';
  const options: { id: 'profile' | 'sentinel' | 'anonymity'; label: string; show: boolean }[] = [
    { id: 'profile', label: 'Ma photo de profil', show: true },
    { id: 'sentinel', label: 'Mon avatar Sentinelle', show: !!(user as any).sentinelAvatar },
    { id: 'anonymity', label: 'Mon avatar anonymat', show: true },
  ];
  const choose = async (id: string) => {
    setBusy(true); setMsg('');
    try {
      const token = await getAuth().currentUser?.getIdToken();
      const r = await fetch('/api/avatar-display-mode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ mode: id })
      });
      const b = await r.json().catch(() => ({}));
      if (!r.ok) setMsg(b?.error || 'Erreur.');
    } catch { setMsg('Erreur réseau.'); }
    setBusy(false);
  };
  return (
    <div className="p-4 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-gray-800 space-y-2 text-xs">
      <div className="font-black text-gray-800 dark:text-gray-200">Photo affichée dans l'application</div>
      <div className="text-[10px] text-gray-500">Visible par toi seul. Les publications montrent toujours ton identité publique.</div>
      <div className="grid grid-cols-3 gap-2">
        {options.filter(o => o.show).map(o => (
          <button key={o.id} type="button" disabled={busy} onClick={() => choose(o.id)}
            className={`min-h-[44px] px-2 rounded-xl border font-bold text-[11px] leading-tight ${mode === o.id ? 'bg-[#D4AF37]/20 border-[#D4AF37]' : 'border-gray-200 dark:border-gray-800'}`}>
            {o.label}
          </button>
        ))}
      </div>
      {msg && <div className="text-[11px] font-bold text-red-600">{msg}</div>}
    </div>
  );
};

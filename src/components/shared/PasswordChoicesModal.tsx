import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, ShieldAlert, X } from 'lucide-react';
import {
  fetchPasswordPrefs,
  savePasswordPrefs,
  translatePasswordError,
  type PasswordPrefs,
} from '../../services/AccountPasswordService';

type Key = 'google' | 'phone';
const LABELS: Record<Key, { title: string; desc: string }> = {
  google: { title: 'Connexion avec Google', desc: 'Demander mon mot de passe après la connexion Google.' },
  phone: { title: 'Connexion avec mon numéro', desc: 'Demander mon mot de passe après le code SMS.' },
};

/** Fenêtre au milieu de l'écran : la personne choisit où son mot de passe est demandé. */
export const PasswordChoicesModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [prefs, setPrefs] = useState<PasswordPrefs | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Désactivation en attente : avertissement + mot de passe
  const [pendingOff, setPendingOff] = useState<Key | null>(null);
  const [password, setPassword] = useState('');
  const [wait, setWait] = useState(0);

  useEffect(() => {
    fetchPasswordPrefs().then(setPrefs).catch((e) => setError(e?.message || 'Lecture impossible.'));
  }, []);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const apply = async (key: Key, value: boolean, pwd?: string) => {
    setBusy(true);
    setError(null);
    try {
      const r = await savePasswordPrefs({ [key]: value } as any, pwd);
      setPrefs((p) => (p ? { ...p, ...r } : p));
      setPendingOff(null);
      setPassword('');
    } catch (e: any) {
      setError(translatePasswordError(e));
    } finally {
      setBusy(false);
    }
  };

  const toggle = (key: Key) => {
    if (!prefs || busy) return;
    const on = prefs[key];
    if (on) {
      setPendingOff(key);
      setPassword('');
      setError(null);
      setWait(5);
    } else {
      void apply(key, true);
    }
  };

  const node = (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/70 backdrop-blur-lg" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="w-full max-w-sm rounded-2xl bg-[#0A0A0A] border border-[#D4AF37]/40 p-5 space-y-4 text-white max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-sm font-black uppercase tracking-wider text-[#D4AF37]">Où mon mot de passe est demandé</h3>
          <button type="button" onClick={onClose} aria-label="Fermer" className="p-1 text-gray-400 hover:text-white cursor-pointer"><X className="w-4 h-4" /></button>
        </div>

        {!prefs && !error && <div className="flex justify-center py-4"><Loader2 className="w-5 h-5 animate-spin text-[#D4AF37]" /></div>}

        {prefs && !prefs.hasPassword && (
          <p className="text-xs text-gray-300">Ajoute d'abord un mot de passe à ton compte (formulaire « Ajouter un mot de passe » dans les Réglages). Ensuite, tu pourras choisir ici.</p>
        )}

        {prefs && prefs.hasPassword && !pendingOff && (
          <div className="space-y-3">
            {(['google', 'phone'] as Key[]).map((k) => (
              <div key={k} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="min-w-0">
                  <p className="text-xs font-bold">{LABELS[k].title}</p>
                  <p className="text-[11px] text-gray-400">{LABELS[k].desc}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs[k]}
                  disabled={busy}
                  onClick={() => toggle(k)}
                  className={`shrink-0 w-12 h-7 rounded-full p-0.5 transition-colors cursor-pointer ${prefs[k] ? 'bg-emerald-600' : 'bg-gray-600'}`}
                >
                  <span className={`block w-6 h-6 rounded-full bg-white transition-transform ${prefs[k] ? 'translate-x-5' : ''}`} />
                </button>
              </div>
            ))}
            <p className="text-[11px] text-gray-400">Conseil : laisse ces choix activés pour protéger ton compte.</p>
          </div>
        )}

        {prefs && prefs.hasPassword && pendingOff && (
          <div className="space-y-3">
            <div className="flex gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/40">
              <ShieldAlert className="w-5 h-5 text-red-400 shrink-0" />
              <p className="text-xs text-red-200">
                <strong>Attention.</strong> Si tu désactives cette sécurité ({LABELS[pendingOff].title.toLowerCase()}), quelqu'un qui se connecte de cette façon sans être toi pourra entrer dans ton compte. C'est à tes risques et périls.
              </p>
            </div>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Ton mot de passe, pour confirmer que c'est toi"
              className="w-full px-3 py-2 rounded-xl bg-black/40 border border-gray-700 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
            />
            <div className="flex gap-2">
              <button type="button" onClick={() => { setPendingOff(null); setPassword(''); setError(null); }} className="flex-1 py-2.5 rounded-xl bg-white/10 text-xs font-bold min-h-[44px] cursor-pointer">Annuler</button>
              <button
                type="button"
                disabled={busy || wait > 0 || !password}
                onClick={() => apply(pendingOff, false, password)}
                className="flex-1 py-2.5 rounded-xl bg-red-600 text-white text-xs font-bold min-h-[44px] disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Vérification…' : wait > 0 ? `Je confirme (${wait})` : 'Je confirme'}
              </button>
            </div>
          </div>
        )}

        {error && <p className="text-[11px] font-bold text-red-400">{error}</p>}
      </div>
    </div>
  );
  return createPortal(node, document.body);
};

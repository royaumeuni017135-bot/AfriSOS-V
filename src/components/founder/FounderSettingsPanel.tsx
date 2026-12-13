import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Info, Loader2, LogOut, Moon, Palette, RefreshCw, ShieldCheck, Sun, Type, UserCog, X } from 'lucide-react';
import { auth } from '../../config/firebase';
import { FounderLinkLogin } from './FounderLinkLogin';
import { getStoredFontFamily, saveFontFamily, type FontFamily } from '../../utils/storage';

const FONT_OPTIONS: { id: FontFamily; label: string }[] = [
  { id: 'system', label: 'Système' },
  { id: 'inter', label: 'Inter' },
  { id: 'roboto', label: 'Roboto' },
  { id: 'jakarta', label: 'Plus Jakarta Sans' },
  { id: 'playfair', label: 'Playfair Display (Serif)' },
  { id: 'barlow', label: 'Barlow Condensed (Compacte)' },
  { id: 'caveat', label: 'Caveat (Manuscrite)' },
  { id: 'dancing', label: 'Dancing Script (Cursive)' },
  { id: 'marck', label: 'Marck Script (Script)' },
  { id: 'pacifico', label: 'Pacifico (Cursive Douce)' },
  { id: 'satisfy', label: 'Satisfy (Cursive Élégante)' },
  { id: 'greatvibes', label: 'Great Vibes (Calligraphie)' },
  { id: 'kalam', label: 'Kalam (Scribe Africain)' },
  { id: 'sacramento', label: 'Sacramento (Script Fine)' }
];

function applyFontFamily(font: FontFamily) {
  const root = document.documentElement;
  FONT_OPTIONS.forEach((f) => root.classList.remove(`font-family-${f.id}`));
  root.classList.add(`font-family-${font}`);
  saveFontFamily(font);
}

/** Section repliable : tout le panneau reste rangé, une section ouverte à la fois n'est pas imposée. */
const Section: React.FC<{ id: string; title: string; icon: React.ReactNode; defaultOpen?: boolean; children: React.ReactNode }> = ({ id, title, icon, defaultOpen, children }) => {
  const [open, setOpen] = useState(!!defaultOpen);
  return (
    <section data-testid={`founder-settings-section-${id}`} className="rounded-xl border border-white/10 bg-white/[0.03]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full min-h-[44px] flex items-center justify-between gap-2 px-3 py-2 cursor-pointer"
      >
        <span className="flex items-center gap-2 text-[13px] font-bold" style={{ color: '#D4AF37' }}>{icon}{title}</span>
        <ChevronDown className={`w-4 h-4 text-gray-300 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="px-3 pb-3 space-y-2">{children}</div>}
    </section>
  );
};

interface SystemInfo {
  version: string | null;
  startedAt: string;
}

async function loadSystemInfo(): Promise<SystemInfo> {
  const u = auth?.currentUser;
  if (!u) throw new Error('Non connecté');
  const token = await u.getIdToken();
  const res = await fetch('/api/founder/quick-status', { headers: { Authorization: `Bearer ${token}` } });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.success) throw new Error(data?.error || 'Réservé au Fondateur');
  return { version: data.version ?? null, startedAt: data.startedAt };
}

function formatDate(iso: string | undefined): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return iso;
  }
}

interface FounderSettingsPanelProps {
  onClose: () => void;
  founderTheme: 'light' | 'dark';
  toggleFounderTheme: () => void;
  onSignOut: () => void;
}

/**
 * Paramètres Fondateur : les réglages essentiels de l'appli (thème, déconnexion) + informations
 * propres au Fondateur (dernier déploiement / commit). Le « type de review » demandé par Sylvester
 * n'est pas encore clair (à préciser avec lui) : laissé de côté pour l'instant, pas inventé au hasard.
 */
export const FounderSettingsPanel: React.FC<FounderSettingsPanelProps> = ({
  onClose,
  founderTheme,
  toggleFounderTheme,
  onSignOut
}) => {
  const [info, setInfo] = useState<SystemInfo | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [font, setFont] = useState<FontFamily>(() => getStoredFontFamily());

  const handleSelectFont = useCallback((f: FontFamily) => {
    setFont(f);
    applyFontFamily(f);
  }, []);

  const refresh = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      setInfo(await loadSystemInfo());
    } catch (e: any) {
      setError(e?.message || 'Erreur');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return createPortal(
    <div
      data-testid="founder-settings-panel"
      className="fixed inset-0 z-[10000] flex items-start sm:items-center justify-center p-4 bg-black/70"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm mt-14 sm:mt-0 max-h-[85vh] overflow-y-auto rounded-2xl bg-[#0A0A0A] border border-[#D4AF37]/40 p-5 space-y-4 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black uppercase tracking-wider text-[#D4AF37]">Paramètres Fondateur</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            data-testid="founder-settings-close"
            className="p-1.5 text-gray-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <Section id="apparence" title="Apparence" icon={<Palette className="w-4 h-4" />} defaultOpen>
        {/* Thème */}
        <div className="flex items-center justify-between py-2 border-b border-white/10">
          <span className="text-[12px] text-gray-300 font-medium">Thème</span>
          <button
            type="button"
            onClick={toggleFounderTheme}
            data-testid="founder-settings-theme-btn"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#D4AF37]/40 text-[11px] font-mono font-bold text-[#D4AF37] cursor-pointer"
          >
            {founderTheme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            {founderTheme === 'light' ? 'Clair' : 'Sombre'}
          </button>
        </div>

        {/* Choix des caractères (police) */}
        <div className="py-2 border-b border-white/10">
          <div className="flex items-center gap-1.5 mb-2">
            <Type className="w-3.5 h-3.5 text-gray-400" />
            <span className="text-[12px] text-gray-300 font-medium">Police de caractères</span>
          </div>
          <div className="flex flex-wrap gap-1.5" data-testid="founder-settings-font-list">
            {FONT_OPTIONS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => handleSelectFont(f.id)}
                data-testid={`founder-settings-font-${f.id}`}
                className={`px-2.5 py-1.5 rounded-lg border text-[12px] font-bold min-h-[44px] cursor-pointer transition-colors ${
                  font === f.id
                    ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#D4AF37]'
                    : 'border-white/15 text-gray-300 hover:border-white/30'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        </Section>

        <Section id="compte" title="Compte et connexion" icon={<UserCog className="w-4 h-4" />}>
        {/* Lier e-mail + mot de passe et téléphone au compte Fondateur */}
        <FounderLinkLogin />

        {/* Déconnexion */}
        <button
          type="button"
          onClick={onSignOut}
          data-testid="founder-settings-signout-btn"
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-gray-600 text-gray-300 font-mono font-bold text-[12px] cursor-pointer hover:bg-white/5"
        >
          <LogOut className="w-4 h-4" />
          Se déconnecter
        </button>
        </Section>

        <Section id="systeme" title="Système" icon={<Info className="w-4 h-4" />}>
        {/* Informations système : date & dernier commit déployé */}
        <div className="py-1">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] text-gray-400 font-mono uppercase tracking-wider">Système</span>
            <button type="button" onClick={refresh} disabled={busy} aria-label="Actualiser" className="p-1 text-gray-400 hover:text-white cursor-pointer">
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            </button>
          </div>
          {error && <p className="text-[11px] text-red-400 font-bold">{error}</p>}
          {info && (
            <div className="space-y-1">
              <div className="flex items-center justify-between py-1 border-b border-white/5">
                <span className="text-[11px] text-gray-400">Dernier commit</span>
                <span className="text-xs font-mono font-black text-white">{info.version || '—'}</span>
              </div>
              <div className="flex items-center justify-between py-1">
                <span className="text-[11px] text-gray-400">Dernier déploiement</span>
                <span className="text-xs font-mono font-black text-white">{formatDate(info.startedAt)}</span>
              </div>
            </div>
          )}
        </div>

        </Section>

        <Section id="securite" title="Sécurité" icon={<ShieldCheck className="w-4 h-4" />}>
          <p className="text-[12px] text-gray-300 leading-relaxed">
            Le bouton rouge « Verrou » (en haut) coupe l'application pour tous les citoyens. Ton code personnel et tes énigmes protègent cette adresse. Pour changer de compte, utilise « Se déconnecter » dans « Compte et connexion ».
          </p>
        </Section>

      </div>
    </div>,
    document.body
  );
};

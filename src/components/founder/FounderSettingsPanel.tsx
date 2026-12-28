import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bell, Check, ChevronDown, Facebook, HardDrive, History, Info, KeyRound, Loader2, LogOut, MessageCircle,
  Moon, Palette, RefreshCw, ShieldCheck, Smartphone, Sun, Trash2, Type, UserCog, X, Zap
} from 'lucide-react';
import { auth } from '../../config/firebase';
import { FounderLinkLogin } from './FounderLinkLogin';
import { NetworkBadge, type NetworkKind } from '../common/NetworkBadge';
import { FounderPasscodeChange, FounderStartPage } from './FounderSettingsExtras';
import { getFounderDeviceId, getFounderDeviceLabel } from '../../utils/founderDeviceId';
import { getDisabledFonts, getStoredFontFamily, getStoredTextSize, saveFontFamily, saveTextSize, type FontFamily, type TextSize } from '../../utils/storage';
import { getReduceMotion, setReduceMotion } from '../../utils/reduceMotion';
import { PushNotificationService, type PushStatus } from '../../services/PushNotificationService';
import { subscribeToContactSettings, type AppContactSettings } from '../../services/contactConfigService';
import { useFounderBottomBarStyle } from '../../utils/founderNavStyle';
import { MyDevicesList } from '../shared/MyDevicesList';

// Mêmes polices, mêmes noms et mêmes exemples que dans les Paramètres de l'application normale.
const FONT_OPTIONS: { id: FontFamily; label: string; sample: string }[] = [
  { id: 'inter', label: 'Inter', sample: 'Le SOS à portée de main. Lisibilité moderne.' },
  { id: 'roboto', label: 'Roboto', sample: 'Le SOS à portée de main. Standard Android.' },
  { id: 'jakarta', label: 'Plus Jakarta Sans', sample: 'Le SOS à portée de main. Clarté géométrique.' },
  { id: 'caveat', label: 'Caveat (Manuscrite)', sample: 'Le SOS à portée de main. Tracé manuscrit vivant.' },
  { id: 'dancing', label: 'Dancing Script (Cursive)', sample: 'Le SOS à portée de main. Écriture cursive fluide.' },
  { id: 'marck', label: 'Marck Script (Script)', sample: 'Le SOS à portée de main. Style calligraphique.' },
  { id: 'pacifico', label: 'Pacifico (Cursive Douce)', sample: 'Le SOS à portée de main. Style chaleureux.' },
  { id: 'satisfy', label: 'Satisfy (Cursive Élégante)', sample: 'Le SOS à portée de main. Écriture fluide.' },
  { id: 'greatvibes', label: 'Great Vibes (Calligraphie Royale)', sample: 'Le SOS à portée de main. Prestige et distinction.' },
  { id: 'kalam', label: 'Kalam (Scribe Africain / Main)', sample: 'Le SOS à portée de main. Tracé authentique.' },
  { id: 'sacramento', label: 'Sacramento (Script Fine)', sample: 'Le SOS à portée de main. Légèreté élégante.' },
  { id: 'playfair', label: 'Playfair Display (Serif)', sample: 'Le SOS à portée de main. Serif haute distinction.' },
  { id: 'barlow', label: 'Barlow Condensed (Compacte)', sample: 'Le SOS à portée de main. Densité optimisée.' },
  { id: 'system', label: 'Système', sample: 'Le SOS à portée de main. Typographie native.' }
];

function applyFontFamily(font: FontFamily) {
  const root = document.documentElement;
  FONT_OPTIONS.forEach((f) => root.classList.remove(`font-family-${f.id}`));
  root.classList.add(`font-family-${font}`);
  saveFontFamily(font);
}

/** Interrupteur (remplace les petits boutons « Activé / Coupé ») : plus clair et plus facile à toucher. */
const Toggle: React.FC<{ on: boolean; onChange: () => void; disabled?: boolean; label: string; testId?: string }> = ({ on, onChange, disabled, label, testId }) => (
  <button
    type="button"
    role="switch"
    aria-checked={on}
    aria-label={label}
    disabled={disabled}
    onClick={onChange}
    data-testid={testId}
    className={`relative shrink-0 w-12 h-7 rounded-full transition-colors cursor-pointer disabled:opacity-50 ${on ? 'bg-[#D4AF37]' : 'bg-white/15'}`}
  >
    <span className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : ''}`} />
  </button>
);

/** Ligne « texte à gauche, réglage à droite ». */
const Row: React.FC<{ title: string; hint?: string; children: React.ReactNode }> = ({ title, hint, children }) => (
  <div className="flex items-center justify-between gap-3 py-2.5 min-h-[48px]">
    <div className="min-w-0">
      <p className="text-[13px] font-semibold text-gray-100">{title}</p>
      {hint && <p className="text-[11px] text-gray-400 leading-snug">{hint}</p>}
    </div>
    {children}
  </div>
);

/** Section repliable : une carte avec une pastille dorée pour l'icône, un résumé, et le contenu en dessous. */
const Section: React.FC<{ id: string; title: string; hint?: string; icon: React.ReactNode; openId: string | null; onToggle: (id: string) => void; children: React.ReactNode }> = ({ id, title, hint, icon, openId, onToggle, children }) => {
  const open = openId === id;
  return (
    <section data-testid={`founder-settings-section-${id}`} className={`rounded-2xl border transition-colors ${open ? 'border-[#D4AF37]/40 bg-white/[0.05]' : 'border-white/10 bg-white/[0.03]'}`}>
      <button
        type="button"
        onClick={() => onToggle(id)}
        aria-expanded={open}
        className="w-full min-h-[56px] flex items-center gap-3 px-3 py-2.5 cursor-pointer text-left"
      >
        <span className="shrink-0 w-9 h-9 rounded-xl bg-[#D4AF37]/15 text-[#D4AF37] flex items-center justify-center">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-bold text-white">{title}</span>
          {hint && <span className="block text-[11px] text-gray-400 truncate">{hint}</span>}
        </span>
        <ChevronDown className={`w-4 h-4 shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="px-3.5 pb-3.5 pt-1 space-y-2 border-t border-white/10">{children}</div>}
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
  onOpenSecurity?: () => void;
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
  onSignOut,
  onOpenSecurity
}) => {
  const [info, setInfo] = useState<SystemInfo | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Toutes les sections sont pliées à l'ouverture ; une seule reste dépliée à la fois.
  const [openSection, setOpenSection] = useState<string | null>(null);
  const toggleSection = useCallback((id: string) => setOpenSection((cur) => (cur === id ? null : id)), []);
  const [font, setFont] = useState<FontFamily>(() => getStoredFontFamily());
  const [founderBarStyle, setFounderBarStyle] = useFounderBottomBarStyle();
  const [disabledFonts] = useState<string[]>(() => { try { return getDisabledFonts(); } catch { return []; } });
  const [textSize, setTextSize] = useState<TextSize>(() => getStoredTextSize());
  const handleTextSize = useCallback((t: TextSize) => {
    setTextSize(t);
    const root = document.documentElement;
    root.classList.remove('text-size-compact', 'text-size-standard', 'text-size-grand');
    root.classList.add(`text-size-${t}`);
    saveTextSize(t);
  }, []);

  const handleSelectFont = useCallback((f: FontFamily) => {
    setFont(f);
    applyFontFamily(f);
  }, []);

  // Réduire les animations (identique au réglage de l'application normale)
  const [reduceMotionOn, setReduceMotionOn] = useState<boolean>(() => getReduceMotion());
  const handleToggleReduceMotion = useCallback(() => {
    setReduceMotionOn((cur) => {
      const next = !cur;
      setReduceMotion(next);
      return next;
    });
  }, []);

  // Notifications push (même service que l'application normale)
  const [pushStatus, setPushStatus] = useState<PushStatus | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const refreshPushStatus = useCallback(async () => {
    try { setPushStatus(await PushNotificationService.getPushStatus()); } catch { /* ignore */ }
  }, []);
  useEffect(() => { void refreshPushStatus(); }, [refreshPushStatus]);
  const handleTogglePush = useCallback(async () => {
    setPushBusy(true);
    try {
      if (pushStatus?.subscribed) {
        await PushNotificationService.unsubscribeFromPush(auth?.currentUser?.uid || '');
      } else {
        const u = auth?.currentUser;
        const token = u ? await u.getIdToken() : undefined;
        await PushNotificationService.subscribeToPush(u?.uid || '', token);
      }
    } finally {
      await refreshPushStatus();
      setPushBusy(false);
    }
  }, [pushStatus, refreshPushStatus]);

  // Application & Données : taille du cache + vider
  const [storageSize, setStorageSize] = useState<string>('—');
  const [cacheCleared, setCacheCleared] = useState(false);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const handlePrepareClearCache = useCallback(async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
        const estimate = await navigator.storage.estimate();
        const usageBytes = estimate.usage || 0;
        setStorageSize(usageBytes > 1024 * 1024 ? `${(usageBytes / (1024 * 1024)).toFixed(1)} MB` : `${(usageBytes / 1024).toFixed(1)} KB`);
      } else {
        setStorageSize('Cache actif');
      }
    } catch {
      setStorageSize('Cache actif');
    }
    setConfirmingClear(true);
  }, []);
  const handleConfirmClearCache = useCallback(async () => {
    try {
      if ('caches' in window) {
        const names = await caches.keys();
        await Promise.all(names.map((name) => caches.delete(name)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch { /* on continue : le rechargement reste utile */ }
    setConfirmingClear(false);
    setCacheCleared(true);
    setTimeout(() => { try { window.location.reload(); } catch { setCacheCleared(false); } }, 900);
  }, []);

  // Assistance & Réseaux officiels (mêmes réglages que l'application normale)
  const [contact, setContact] = useState<AppContactSettings | null>(null);
  // Seuls les liens en https:// sont proposés ; on n'affiche que le nom (le lien reste derrière).
  const safeHttps = (u?: string) => (u && /^https:\/\//i.test(u.trim()) ? u.trim() : '');
  const waDigits = (contact?.whatsapp || '').replace(/\D/g, '');
  const networkLinks = [
    { key: 'wa-contact' as NetworkKind, label: 'Contact WhatsApp', href: waDigits ? `https://wa.me/${waDigits}` : '' },
    { key: 'wa-group' as NetworkKind, label: 'Groupe WhatsApp', href: safeHttps(contact?.whatsappGroupUrl) },
    { key: 'wa-channel' as NetworkKind, label: 'Chaîne WhatsApp', href: safeHttps(contact?.whatsappChannelUrl) },
    { key: 'facebook' as NetworkKind, label: 'Facebook', href: safeHttps(contact?.facebookUrl) },
    { key: 'instagram' as NetworkKind, label: 'Instagram', href: safeHttps(contact?.instagramUrl) },
    { key: 'tiktok' as NetworkKind, label: 'TikTok', href: safeHttps(contact?.tiktokUrl) }
  ].filter((l) => l.href);
  useEffect(() => {
    const unsub = subscribeToContactSettings((s) => setContact(s));
    return () => { if (unsub) unsub(); };
  }, []);

  // Notifications : catégories + heures de silence (les alertes critiques/sécurité partent toujours, non listées ici)
  const [notifPrefs, setNotifPrefs] = useState<{ categories: { money: boolean; system: boolean }; quietHours: { enabled: boolean; start: string; end: string } } | null>(null);
  const [notifPrefsBusy, setNotifPrefsBusy] = useState(false);
  const loadNotifPrefs = useCallback(async () => {
    try {
      const u = auth?.currentUser; if (!u) return;
      const token = await u.getIdToken();
      const res = await fetch('/api/founder/notif-prefs', { headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json().catch(() => null);
      if (data?.success) setNotifPrefs({ categories: data.categories, quietHours: data.quietHours });
    } catch { /* ignore */ }
  }, []);
  useEffect(() => { void loadNotifPrefs(); }, [loadNotifPrefs]);
  const saveNotifPrefs = useCallback(async (next: typeof notifPrefs) => {
    if (!next) return;
    setNotifPrefs(next);
    setNotifPrefsBusy(true);
    try {
      const u = auth?.currentUser; if (!u) return;
      const token = await u.getIdToken();
      await fetch('/api/founder/notif-prefs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(next)
      });
    } finally {
      setNotifPrefsBusy(false);
    }
  }, []);

  // Appareils connectés : liste + déconnexion à distance
  interface DeviceRow { docId: string; deviceId: string; label: string; lastSeenAt: string }
  const [devices, setDevices] = useState<DeviceRow[] | null>(null);
  const [devicesBusy, setDevicesBusy] = useState(false);
  const currentDeviceId = useState(() => getFounderDeviceId())[0];
  const loadDevices = useCallback(async () => {
    try {
      const u = auth?.currentUser; if (!u) return;
      const token = await u.getIdToken();
      const res = await fetch('/api/founder/devices', { headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json().catch(() => null);
      if (data?.success) setDevices(data.devices);
    } catch { /* ignore */ }
  }, []);
  useEffect(() => { void loadDevices(); }, [loadDevices]);
  const handleRevokeDevice = useCallback(async (docId: string) => {
    if (!window.confirm('Cette action coupe les sessions de ton compte fondateur sur TOUS les appareils. Tu devras te reconnecter ici (Google, puis ton code). Continuer ?')) return;
    setDevicesBusy(true);
    try {
      const u = auth?.currentUser; if (!u) return;
      const token = await u.getIdToken();
      await fetch('/api/founder/devices/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ docId })
      });
      // Les sessions sont coupées côté serveur : on se reconnecte (Google, puis code) sur cet appareil.
      try { await auth?.signOut(); } catch { /* ignoré */ }
    } finally {
      setDevicesBusy(false);
    }
  }, [loadDevices]);
  const handleRevokeOthers = useCallback(async () => {
    if (!window.confirm('Cette action coupe les sessions de ton compte fondateur sur TOUS les appareils. Tu devras te reconnecter ici (Google, puis ton code). Continuer ?')) return;
    setDevicesBusy(true);
    try {
      const u = auth?.currentUser; if (!u) return;
      const token = await u.getIdToken();
      await fetch('/api/founder/devices/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ exceptDeviceId: currentDeviceId })
      });
      // Les sessions sont coupées côté serveur : on se reconnecte (Google, puis code) sur cet appareil.
      try { await auth?.signOut(); } catch { /* ignoré */ }
    } finally {
      setDevicesBusy(false);
    }
  }, [loadDevices, currentDeviceId]);

  // Historique : les dernières actions Fondateur (adminAuditLogs, déjà écrit par ailleurs)
  interface AuditRow { id: string; action: string; at: string; by: string }
  const [auditLog, setAuditLog] = useState<AuditRow[] | null>(null);
  const [auditBusy, setAuditBusy] = useState(false);
  const loadAuditLog = useCallback(async () => {
    setAuditBusy(true);
    try {
      const u = auth?.currentUser; if (!u) return;
      const token = await u.getIdToken();
      const res = await fetch('/api/founder/audit-log?limit=20', { headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json().catch(() => null);
      if (data?.success) setAuditLog(data.entries);
    } finally {
      setAuditBusy(false);
    }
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
      className="fixed inset-0 z-[10000] flex items-end sm:items-center justify-center sm:p-4 bg-black/92 backdrop-blur-lg"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#0A0A0A] border border-[#D4AF37]/30 px-4 pb-6 text-white shadow-[0_26px_90px_rgba(0,0,0,0.96)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 -mx-4 px-4 pt-3 pb-3 mb-3 bg-[#0A0A0A]/95 backdrop-blur border-b border-white/10">
          <div className="w-10 h-1 rounded-full bg-white/20 mx-auto mb-3 sm:hidden" />
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-[17px] font-black text-white">Paramètres Fondateur</h3>
              <p className="text-[11px] text-gray-400">Réglages de ton espace et de tes appareils</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              data-testid="founder-settings-close"
              className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center text-gray-200 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
        <Section id="apparence" hint="Thème, police, taille du texte" openId={openSection} onToggle={toggleSection} title="Apparence" icon={<Palette className="w-4 h-4" />}>
        {/* Thème */}
        <div className="flex items-center justify-between py-2 border-b border-white/10">
          <span className="text-[12px] text-gray-300 font-medium">Thème</span>
          <button
            type="button"
            onClick={toggleFounderTheme}
            data-testid="founder-settings-theme-btn"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#D4AF37]/40 text-[12px] font-mono font-bold text-[#D4AF37] cursor-pointer"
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
          <div className="max-h-64 overflow-y-auto rounded-xl border border-white/10 divide-y divide-white/5" data-testid="founder-settings-font-list">
            {FONT_OPTIONS.filter((f) => !disabledFonts.includes(f.id)).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => handleSelectFont(f.id)}
                data-testid={`founder-settings-font-${f.id}`}
                aria-pressed={font === f.id}
                className={`w-full min-h-[56px] px-3 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                  font === f.id ? 'bg-[#D4AF37]/15' : 'hover:bg-white/5'
                }`}
              >
                <span className="min-w-0">
                  <span className={`block text-[15px] font-bold truncate ${font === f.id ? 'text-[#D4AF37]' : 'text-gray-100'} font-preview-${f.id}`}>{f.label}</span>
                  <span className={`block text-[13px] text-gray-400 break-words font-preview-${f.id}`}>{f.sample}</span>
                </span>
                {font === f.id && <Check className="w-4 h-4 shrink-0 text-[#D4AF37]" />}
              </button>
            ))}
          </div>
        </div>

        <div className="py-2" data-testid="founder-settings-textsize">
          <span className="text-[12px] text-gray-300 font-medium block mb-2">Taille du texte</span>
          <div className="grid grid-cols-3 gap-1.5">
            {([['compact', 'Petit'], ['standard', 'Normal'], ['grand', 'Grand']] as [TextSize, string][]).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => handleTextSize(id)}
                aria-pressed={textSize === id}
                data-testid={`founder-settings-textsize-${id}`}
                className={`min-h-[44px] rounded-lg border text-[12px] font-bold cursor-pointer ${textSize === id ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#D4AF37]' : 'border-white/15 text-gray-300'}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="py-2 border-t border-white/10" data-testid="founder-settings-bar-style">
          <span className="text-[12px] text-gray-300 font-medium block mb-2">Barre du bas (Tableau de bord)</span>
          <div className="grid grid-cols-2 gap-1.5">
            {([
              ['docked', 'Collée (ultra-fine)'],
              ['floating', 'Flottante']
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFounderBarStyle(id)}
                aria-pressed={founderBarStyle === id}
                data-testid={`founder-settings-barstyle-${id}`}
                className={`min-h-[42px] rounded-lg border text-[12px] font-bold cursor-pointer ${
                  founderBarStyle === id
                    ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#D4AF37]'
                    : 'border-white/15 text-gray-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        </Section>

        <Section id="compte" hint="Connexion et déconnexion" openId={openSection} onToggle={toggleSection} title="Compte et connexion" icon={<UserCog className="w-4 h-4" />}>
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

        <Section id="raccourcis" hint="Page d'ouverture" openId={openSection} onToggle={toggleSection} title="Raccourcis" icon={<Zap className="w-4 h-4" />}>
          <FounderStartPage />
        </Section>

        <Section id="systeme" hint="Version et dernier déploiement" openId={openSection} onToggle={toggleSection} title="Système" icon={<Info className="w-4 h-4" />}>
        {/* Informations système : date & dernier commit déployé */}
        <div className="py-1">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[12px] text-gray-400 font-mono uppercase tracking-wider">Système</span>
            <button type="button" onClick={refresh} disabled={busy} aria-label="Actualiser" className="p-1 text-gray-400 hover:text-white cursor-pointer">
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            </button>
          </div>
          {error && <p className="text-[12px] text-red-400 font-bold">{error}</p>}
          {info && (
            <div className="space-y-1">
              <div className="flex items-center justify-between py-1 border-b border-white/5">
                <span className="text-[12px] text-gray-400">Dernier commit</span>
                <span className="text-xs font-mono font-black text-white">{info.version || '—'}</span>
              </div>
              <div className="flex items-center justify-between py-1">
                <span className="text-[12px] text-gray-400">Dernier déploiement</span>
                <span className="text-xs font-mono font-black text-white">{formatDate(info.startedAt)}</span>
              </div>
            </div>
          )}
        </div>

        </Section>

        <Section id="securite" hint="Code d'accès et 2FA" openId={openSection} onToggle={toggleSection} title="Sécurité" icon={<ShieldCheck className="w-4 h-4" />}>
          <FounderPasscodeChange />
          <p className="text-[12px] text-gray-300 leading-relaxed">
            Le bouton rouge « Verrou » (en haut) coupe l'application pour tous les citoyens. Ton code personnel et tes énigmes protègent cette adresse. Pour changer de compte, utilise « Se déconnecter » dans « Compte et connexion ».
          </p>
          {onOpenSecurity && (
            <button
              type="button"
              onClick={onOpenSecurity}
              data-testid="founder-settings-security-btn"
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#D4AF37]/40 text-[#D4AF37] font-mono font-bold text-[12px] cursor-pointer hover:bg-[#D4AF37]/10"
            >
              <KeyRound className="w-4 h-4" />
              Code d'accès &amp; 2FA
            </button>
          )}
        </Section>

        <Section id="appareils" hint="Où ton compte est connecté, où tu reçois les alertes" openId={openSection} onToggle={toggleSection} title="Appareils connectés" icon={<Smartphone className="w-4 h-4" />}>
          <p className="text-[12px] font-bold text-[#D4AF37]">Sessions du compte Fondateur</p>
          {!devices ? (
            <p className="text-[12px] text-gray-500">Chargement…</p>
          ) : devices.length === 0 ? (
            <p className="text-[12px] text-gray-500">Aucun appareil enregistré pour le moment.</p>
          ) : (
            <div className="space-y-2">
              {devices.map((d) => {
                const isThis = d.deviceId === currentDeviceId;
                return (
                  <div key={d.docId} className="flex items-center justify-between gap-2 py-1.5 border-b border-white/10 last:border-0">
                    <div className="min-w-0">
                      <p className="text-[12px] text-gray-200 font-medium truncate">
                        {d.label}{isThis && <span className="text-[#D4AF37]"> (cet appareil)</span>}
                      </p>
                      <p className="text-[11px] text-gray-500">
                        {d.lastSeenAt ? `Vu le ${new Date(d.lastSeenAt).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}` : ''}
                      </p>
                    </div>
                    {!isThis && (
                      <button
                        type="button"
                        onClick={() => handleRevokeDevice(d.docId)}
                        disabled={devicesBusy}
                        className="shrink-0 px-2.5 py-1.5 rounded-lg border border-red-500/50 text-red-400 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                      >
                        Déconnecter
                      </button>
                    )}
                  </div>
                );
              })}
              {devices.length > 1 && (
                <button
                  type="button"
                  onClick={handleRevokeOthers}
                  disabled={devicesBusy}
                  className="w-full mt-1 min-h-[44px] px-3 rounded-lg border border-red-500/50 text-red-400 text-[12px] font-bold cursor-pointer disabled:opacity-50"
                >
                  Déconnecter tous les autres appareils
                </button>
              )}
            </div>
          )}
          <div className="pt-3 mt-2 border-t border-white/10 space-y-2">
            <p className="text-[12px] font-bold text-[#D4AF37]">Appareils qui reçoivent tes notifications</p>
            <MyDevicesList tone="dark" />
          </div>
        </Section>

        <Section id="affichage" hint="Animations" openId={openSection} onToggle={toggleSection} title="Affichage" icon={<Zap className="w-4 h-4" />}>
          <Row title="Réduire les animations" hint="Plus rapide, économise la batterie">
            <Toggle on={reduceMotionOn} onChange={handleToggleReduceMotion} label="Réduire les animations" testId="founder-settings-reduce-motion-btn" />
          </Row>
        </Section>

        <Section id="notifications" hint="Alertes, silence, catégories" openId={openSection} onToggle={toggleSection} title="Notifications" icon={<Bell className="w-4 h-4" />}>
          <Row
            title="Notifications sur cet appareil"
            hint={pushStatus?.permission === 'denied'
              ? 'Bloquées dans ce navigateur'
              : !pushStatus?.supported
              ? 'Non supportées sur cet appareil'
              : pushStatus?.subscribed ? 'Activées' : 'Désactivées'}
          >
            {pushStatus?.supported && pushStatus?.permission !== 'denied' && (
              <Toggle on={Boolean(pushStatus?.subscribed)} onChange={handleTogglePush} disabled={pushBusy} label="Notifications sur cet appareil" testId="founder-settings-push-btn" />
            )}
          </Row>
          {pushStatus?.permission === 'denied' && (
            <p className="text-[12px] text-gray-500">Autorise les notifications dans les réglages de ton navigateur pour ce site.</p>
          )}

          <div className="mt-3 pt-3 border-t border-white/10 space-y-3">
            <p className="text-[11px] text-gray-500">SOS, sécurité et code d'accès sont toujours envoyés, même en silence.</p>
            {!notifPrefs ? (
              <p className="text-[12px] text-gray-500">Chargement…</p>
            ) : (
              <>
                <Row title="Argent (paiements, recharges)">
                  <Toggle on={notifPrefs.categories.money} disabled={notifPrefsBusy} label="Argent (paiements, recharges)" onChange={() => saveNotifPrefs({ ...notifPrefs, categories: { ...notifPrefs.categories, money: !notifPrefs.categories.money } })} />
                </Row>
                <Row title="Système (le reste)">
                  <Toggle on={notifPrefs.categories.system} disabled={notifPrefsBusy} label="Système (le reste)" onChange={() => saveNotifPrefs({ ...notifPrefs, categories: { ...notifPrefs.categories, system: !notifPrefs.categories.system } })} />
                </Row>
                <Row title="Heures de silence" hint="SOS et sécurité passent quand même">
                  <Toggle on={notifPrefs.quietHours.enabled} disabled={notifPrefsBusy} label="Heures de silence" onChange={() => saveNotifPrefs({ ...notifPrefs, quietHours: { ...notifPrefs.quietHours, enabled: !notifPrefs.quietHours.enabled } })} />
                </Row>
                {notifPrefs.quietHours.enabled && (
                  <div className="flex items-center gap-2">
                    <input
                      type="time"
                      value={notifPrefs.quietHours.start}
                      onChange={(e) => saveNotifPrefs({ ...notifPrefs, quietHours: { ...notifPrefs.quietHours, start: e.target.value } })}
                      className="flex-1 px-2 py-1.5 rounded-lg border border-white/15 bg-black/30 text-gray-200 text-[12px]"
                    />
                    <span className="text-gray-500 text-[11px]">à</span>
                    <input
                      type="time"
                      value={notifPrefs.quietHours.end}
                      onChange={(e) => saveNotifPrefs({ ...notifPrefs, quietHours: { ...notifPrefs.quietHours, end: e.target.value } })}
                      className="flex-1 px-2 py-1.5 rounded-lg border border-white/15 bg-black/30 text-gray-200 text-[12px]"
                    />
                  </div>
                )}
              </>
            )}
          </div>
        </Section>

        <Section id="donnees" hint="Vider le cache" openId={openSection} onToggle={toggleSection} title="Application &amp; Données" icon={<HardDrive className="w-4 h-4" />}>
          {!confirmingClear ? (
            <button
              type="button"
              onClick={handlePrepareClearCache}
              data-testid="founder-settings-clear-cache-btn"
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-gray-600 text-gray-300 font-mono font-bold text-[12px] cursor-pointer hover:bg-white/5"
            >
              <Trash2 className="w-4 h-4" />
              Vider le cache
            </button>
          ) : cacheCleared ? (
            <p className="text-[12px] text-[#D4AF37] font-bold text-center py-1">Cache vidé, rechargement…</p>
          ) : (
            <div className="space-y-2">
              <p className="text-[12px] text-gray-300">Cache actuel : <span className="font-mono font-bold text-white">{storageSize}</span>. La page va se recharger, la connexion n'est pas perdue.</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => setConfirmingClear(false)} className="flex-1 px-3 py-2 rounded-lg border border-white/15 text-gray-300 text-[12px] font-bold cursor-pointer">Annuler</button>
                <button type="button" onClick={handleConfirmClearCache} data-testid="founder-settings-clear-cache-confirm" className="flex-1 px-3 py-2 rounded-lg border border-red-500 text-red-400 text-[12px] font-bold cursor-pointer">Confirmer</button>
              </div>
            </div>
          )}
        </Section>

        <Section id="assistance" hint="Contacts et réseaux" openId={openSection} onToggle={toggleSection} title="Assistance &amp; Réseaux" icon={<MessageCircle className="w-4 h-4" />}>
          <div className="space-y-1.5" data-testid="founder-settings-networks">
            {networkLinks.map((l) => (
              <a key={l.key} href={l.href} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 min-h-[44px] px-3 rounded-xl border border-white/10 text-[13px] font-bold text-gray-200 hover:text-[#D4AF37] hover:border-[#D4AF37]/40">
                <NetworkBadge kind={l.key} size={32} iconUrl={contact?.networkIcons?.[l.key]} /> {l.label}
              </a>
            ))}
            {networkLinks.length === 0 && (
              <p className="text-[12px] text-gray-400">Aucun contact configuré pour le moment.</p>
            )}
          </div>
        </Section>

        <Section
          id="historique"
          hint="Dernières actions"
          openId={openSection}
          onToggle={(id) => { toggleSection(id); if (id === 'historique' && !auditLog) void loadAuditLog(); }}
          title="Historique"
          icon={<History className="w-4 h-4" />}
        >
          {auditBusy ? (
            <p className="text-[12px] text-gray-500">Chargement…</p>
          ) : !auditLog || auditLog.length === 0 ? (
            <p className="text-[12px] text-gray-500">Aucune action enregistrée pour le moment.</p>
          ) : (
            <div className="space-y-1.5 max-h-64 overflow-y-auto">
              {auditLog.map((e) => (
                <div key={e.id} className="py-1 border-b border-white/10 last:border-0">
                  <p className="text-[12px] text-gray-200 font-medium">{e.action}</p>
                  <p className="text-[11px] text-gray-500">
                    {e.at ? new Date(e.at).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''}
                    {e.by ? ` · ${e.by}` : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Section>

        </div>
      </div>
    </div>,
    document.body
  );
};

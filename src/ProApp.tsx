import React, { useEffect, useState } from 'react';
import { Building2, Download, Lock } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ModuleRegistryProvider, useModuleRegistry } from './context/ModuleRegistryContext';
import { MonetizationDrawer } from './components/MonetizationDrawer';
import { MaintenanceScreen } from './components/MaintenanceScreen';
import { isMaintenanceActive } from './utils/maintenance';
import { ModuleStatusGuard } from './components/ModuleStatusGuard';
import { ProDashboardView } from './components/Views/ProDashboardView';
import { applyThemeSynchronously } from './utils/theme';
import { getStoredTheme, getStoredIncidents } from './utils/storage';
import { IncidentRepository, isMockIncident } from './repositories/IncidentRepository';
import { isIncidentExpired } from './services/IncidentExpirationService';
import type { Incident } from './types';
import { ProLanguageProvider, useProLanguage } from './context/ProLanguageContext';
import { ProLanguageToggle } from './components/pro/ProLanguageToggle';

/**
 * Espace Pro séparé (PWA installable), sur le modèle de l'adresse Fondateur.
 * Entrée légère : seulement la connexion et le tableau Pro (pas de fil, pas de carte d'accueil).
 * Mêmes comptes et même base que l'application ; aucune nouvelle inscription.
 */
export const PRO_PAGE_PATH = '/espace-pro';

const goHome = () => { window.location.assign('/'); };

const Centered: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="min-h-screen flex items-center justify-center p-4 bg-[#FAF7F0] dark:bg-[#05070B]">
    <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 shadow-sm p-6 space-y-4 text-center text-[#171513] dark:text-white">
      {children}
    </div>
  </div>
);

const ProLogin: React.FC = () => {
  const { signInWithGoogle, signInWithEmail, authError } = useAuth();
  const { t } = useProLanguage();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true); setError('');
    try { await fn(); } catch (e: any) { setError(e?.message || t('Connexion impossible pour le moment.', 'Unable to sign in right now.')); } finally { setBusy(false); }
  };

  return (
    <Centered>
      <ProLanguageToggle />
      <div className="w-14 h-14 mx-auto rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37]"><Building2 className="w-7 h-7" /></div>
      <h1 className="text-xl font-serif font-black">AfriSOS Pro</h1>
      <p className="text-sm text-[#57524D] dark:text-[#CBD5E1]">{t("Connectez-vous avec le même compte que l'application AfriSOS.", 'Sign in with the same account as the AfriSOS app.')}</p>
      <button type="button" disabled={busy} onClick={() => run(() => signInWithGoogle())} data-testid="pro-login-google" className="w-full min-h-[48px] rounded-xl bg-[#D4AF37] text-[#171513] font-black disabled:opacity-50 cursor-pointer">{t('Continuer avec Google', 'Continue with Google')}</button>
      <form className="space-y-2 text-left" onSubmit={(e) => { e.preventDefault(); if (email.trim() && password) void run(() => signInWithEmail(email.trim(), password)); }}>
        <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t('Adresse e-mail', 'Email address')} className="w-full min-h-[48px] px-3 rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-[#121620] text-[#171513] dark:text-white" />
        <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t('Mot de passe', 'Password')} className="w-full min-h-[48px] px-3 rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-[#121620] text-[#171513] dark:text-white" />
        <button type="submit" disabled={busy || !email.trim() || !password} className="w-full min-h-[48px] rounded-xl border border-[#D4AF37]/60 text-[#171513] dark:text-white font-bold disabled:opacity-50 cursor-pointer">{t('Se connecter par e-mail', 'Sign in by email')}</button>
      </form>
      {(error || authError) && <p role="alert" className="text-xs font-bold text-red-700 dark:text-red-300">{error || authError}</p>}
      <button type="button" onClick={goHome} className="text-xs font-bold underline text-[#57524D] dark:text-[#CBD5E1] min-h-[44px] cursor-pointer">{t('Pas encore de compte ? Ouvrir AfriSOS', 'No account yet? Open AfriSOS')}</button>
    </Centered>
  );
};

const InstallBar: React.FC = () => {
  const { t } = useProLanguage();
  const [prompt, setPrompt] = useState<any>(() => (window as any).deferredPWAInstallPrompt || null);
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
  useEffect(() => {
    const h = () => setPrompt((window as any).deferredPWAInstallPrompt || null);
    window.addEventListener('pwa-prompt-captured', h);
    return () => window.removeEventListener('pwa-prompt-captured', h);
  }, []);
  if (standalone) return null;
  if (prompt) {
    return (
      <button type="button" data-testid="pro-install" onClick={async () => { try { await prompt.prompt(); } catch { /* ignoré */ } (window as any).deferredPWAInstallPrompt = null; setPrompt(null); }}
        className="w-full min-h-[44px] mb-2 rounded-xl border border-[#D4AF37]/50 bg-white dark:bg-[#121620] text-[#171513] dark:text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer">
        <Download className="w-4 h-4" /> {t('Installer AfriSOS Pro sur ce téléphone', 'Install AfriSOS Pro on this phone')}
      </button>
    );
  }
  if (isIos) {
    return <p className="mb-2 text-xs text-center text-[#57524D] dark:text-[#CBD5E1]">{t("Pour installer : bouton Partager, puis « Sur l'écran d'accueil ».", "To install: tap Share, then “Add to Home Screen”.")}</p>;
  }
  return null;
};

/** Mêmes signalements citoyens en direct que la carte de l'application (écoute Firestore + copie locale). */
function useLiveIncidents(uid?: string | null, enabled = true): Incident[] {
  const [list, setList] = useState<Incident[]>([]);
  useEffect(() => {
    if (!enabled) return;
    const load = () => {
      try {
        const demo = IncidentRepository.isDemoMode();
        setList(getStoredIncidents(uid || undefined).filter((i) => !isIncidentExpired(i) && (demo || !isMockIncident(i))));
      } catch { setList([]); }
    };
    load();
    const unsub = IncidentRepository.subscribe(load);
    return () => { try { unsub(); } catch { /* ignoré */ } };
  }, [uid, enabled]);
  return list;
}

const ProShell: React.FC = () => {
  const { firebaseUser, isGuest, loading, systemConfig } = useAuth();
  const { isSuperFounder } = useModuleRegistry();
  const { t } = useProLanguage();
  const [plansOpen, setPlansOpen] = useState(false);
  const liveIncidents = useLiveIncidents(firebaseUser?.uid, Boolean(firebaseUser) && !isGuest);

  if (loading) {
    return <Centered><p className="text-sm font-bold">{t('Chargement…', 'Loading…')}</p></Centered>;
  }
  // Maintenance : mêmes règles que l'application (seul le Fondateur passe)
  if (isMaintenanceActive(systemConfig, Date.now()) && !isSuperFounder) {
    return <MaintenanceScreen message={/maintenance souveraine/i.test(systemConfig?.maintenanceMessage || '') ? '' : systemConfig?.maintenanceMessage} startAt={systemConfig?.maintenanceStartAt} endAt={systemConfig?.maintenanceEndAt} now={Date.now()} onSOS={goHome} />;
  }
  if (!firebaseUser || isGuest) return <ProLogin />;

  return (
    <div className="min-h-screen bg-[#FAF7F0] dark:bg-[#05070B] px-3 pt-3">
      <div className="max-w-5xl mx-auto">
        <ProLanguageToggle />
        <InstallBar />
        <ModuleStatusGuard moduleId="pro_dashboard" onBack={goHome} onGoHome={goHome}>
          <ProDashboardView standalone incidents={liveIncidents} onBack={goHome} onOpenPlans={() => setPlansOpen(true)} />
        </ModuleStatusGuard>
        <MonetizationDrawer isOpen={plansOpen} onOpenFamily={goHome} onClose={() => setPlansOpen(false)} />
      </div>
    </div>
  );
};

export default function ProApp() {
  useEffect(() => {
    // Mêmes réglages que l'application : thème clair/sombre, manifeste et titre propres à l'Espace Pro, jamais indexé.
    applyThemeSynchronously(getStoredTheme(), false);
    document.title = 'AfriSOS Pro';
    document.querySelector('link[rel="manifest"]')?.setAttribute('href', '/pro-manifest.json');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#D4AF37');
    const robots = document.createElement('meta');
    robots.name = 'robots'; robots.content = 'noindex, nofollow';
    document.head.appendChild(robots);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/pro-sw.js', { scope: PRO_PAGE_PATH }).catch(() => undefined);
    }
    return () => { robots.remove(); };
  }, []);

  return (
    <ProLanguageProvider>
      <AuthProvider>
        <ModuleRegistryProvider>
          <ProShell />
        </ModuleRegistryProvider>
      </AuthProvider>
    </ProLanguageProvider>
  );
}

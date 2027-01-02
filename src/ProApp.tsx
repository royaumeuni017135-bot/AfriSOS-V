import React, { useEffect, useState } from 'react';
import { Building2, Download, Wrench, ChevronRight } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ModuleRegistryProvider, useModuleRegistry } from './context/ModuleRegistryContext';
import { MonetizationDrawer } from './components/MonetizationDrawer';
import { MaintenanceScreen } from './components/MaintenanceScreen';
import { isMaintenanceActive } from './utils/maintenance';
import { ModuleStatusGuard } from './components/ModuleStatusGuard';
import { ProDashboardView } from './components/Views/ProDashboardView';
import { FounderModeSwitch } from './components/founder/FounderModeSwitch';
import { AfriSOSLogo } from './components/branding/AfriSOSLogo';
import { ProBackdrop, ProBrandHeader } from './components/pro/ProBrand';
import { InfoBubble } from './components/ui/InfoBubble';
import { ProLoginScreen } from './components/pro/ProLoginScreen';
import { PartnerSpaceView } from './components/Partner/PartnerSpaceView';
import { applyThemeSynchronously } from './utils/theme';
import { getStoredTheme, getStoredIncidents } from './utils/storage';
import { IncidentRepository, isMockIncident } from './repositories/IncidentRepository';
import { ProDangerAlerts } from './components/pro/ProDangerAlerts';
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

type ProSpace = 'entreprise' | 'prestataire';
const SPACE_KEY = 'afrisos_pro_space';
const readSpace = (): ProSpace | null => {
  // Lien depuis l'application (/espace-pro?space=prestataire) : ouvre directement l'espace demandé
  try {
    const q = new URLSearchParams(window.location.search).get('space');
    if (q === 'entreprise' || q === 'prestataire') { writeSpace(q); return q; }
  } catch { /* ignoré */ }
  try { const v = localStorage.getItem(SPACE_KEY); return v === 'entreprise' || v === 'prestataire' ? v : null; } catch { return null; }
};
const writeSpace = (v: ProSpace | null) => {
  try { if (v) localStorage.setItem(SPACE_KEY, v); else localStorage.removeItem(SPACE_KEY); } catch { /* ignoré */ }
};

/** Choix de l'espace : Entreprise (équipe, flotte) ou Prestataire / Partenaire (interventions individuelles). */
const SpaceChooser: React.FC<{ onPick: (s: ProSpace) => void }> = ({ onPick }) => {
  const { t } = useProLanguage();
  return (
  <div className="max-w-md mx-auto pt-6 space-y-4 text-[#171513] dark:text-white" data-testid="pro-space-chooser">
    <ProBrandHeader />
    <p className="text-sm text-center text-[#57524D] dark:text-[#CBD5E1]">{t('Choisissez votre espace.', 'Choose your space.')}</p>
    {([
      { id: 'entreprise' as const, icon: Building2, title: t('Entreprise', 'Business'), desc: t('Équipe, véhicules, carte et alertes de votre flotte.', 'Team, vehicles, map and alerts for your fleet.'),
        help: (
          <>
            <p><strong>{t('Choisissez Entreprise si vous dirigez une société ou une organisation avec une équipe.', 'Choose Business if you run a company or organisation with a team.')}</strong></p>
            <p>{t("Vous suivez vos agents et vos véhicules sur la carte, vous recevez les alertes de votre équipe et les signalements citoyens près de vous.", 'You follow your agents and vehicles on the map and receive your team’s alerts and nearby citizen reports.')}</p>
            <p>{t('Exemples : société de transport, taxis ou VTC, société de sécurité, livraison.', 'Examples: transport company, taxis or ride-hailing, security company, delivery.')}</p>
            <p>{t("Ce n'est pas pour une personne seule qui rend service à des clients : dans ce cas, choisissez Prestataire.", 'This is not for a single person serving customers: in that case, choose Provider.')}</p>
          </>
        ) },
      { id: 'prestataire' as const, icon: Wrench, title: t('Prestataire / Partenaire', 'Provider / Partner'), desc: t('Vos demandes, interventions, profil et abonnement.', 'Your requests, jobs, profile and subscription.'),
        help: (
          <>
            <p><strong>{t("Choisissez Prestataire si vous rendez des services aux clients d'AfriSOS.", 'Choose Provider if you offer services to AfriSOS customers.')}</strong></p>
            <p>{t("Les clients vous trouvent dans l'application AfriSOS. Ici, vous gérez votre candidature, vos demandes, vos interventions, votre profil et votre abonnement.", 'Customers find you in the AfriSOS app. Here you manage your application, requests, jobs, profile and subscription.')}</p>
            <p>{t('Exemples : dépanneur, mécanicien, remorquage, chauffeur, serrurier, médical, pharmacie.', 'Examples: breakdown assistance, mechanic, towing, driver, locksmith, medical, pharmacy.')}</p>
            <p>{t('Si vous gérez une équipe et une flotte de véhicules, choisissez plutôt Entreprise.', 'If you manage a team and a fleet of vehicles, choose Business instead.')}</p>
          </>
        ) }
    ]).map((o) => (
      <div key={o.id} className="flex items-center gap-2 proanim-rise" style={{ animationDelay: o.id === 'entreprise' ? '0.25s' : '0.4s' }}>
        <button type="button" data-testid={`pro-space-${o.id}`} onClick={() => onPick(o.id)}
          className="flex-1 min-w-0 min-h-[72px] p-4 rounded-2xl bg-white/90 dark:bg-[#0A0D14]/90 border border-[#D4AF37]/50 shadow-sm hover:shadow-[0_0_18px_rgba(212,175,55,0.35)] flex items-center gap-3 text-left cursor-pointer active:scale-[0.99] transition-all">
          <div className="w-11 h-11 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37] shrink-0"><o.icon className="w-5 h-5" /></div>
          <div className="min-w-0 flex-1">
            <span className="block text-sm font-black">{o.title}</span>
            <span className="block text-xs text-[#57524D] dark:text-[#CBD5E1]">{o.desc}</span>
          </div>
          <ChevronRight className="w-4 h-4 text-[#D4AF37] shrink-0" />
        </button>
        <InfoBubble variant="icon" title={o.title} long testId={`pro-space-help-${o.id}`}>{o.help}</InfoBubble>
      </div>
    ))}
    <button type="button" onClick={goHome} className="w-full text-xs font-bold underline text-[#57524D] dark:text-[#CBD5E1] min-h-[44px] cursor-pointer">{t("Ouvrir l'application AfriSOS", 'Open the AfriSOS app')}</button>
  </div>
  );
};

const Centered: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="min-h-screen flex items-center justify-center p-4 bg-black">
    <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 shadow-sm p-6 space-y-4 text-center text-[#171513] dark:text-white">
      {children}
    </div>
  </div>
);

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
        className="w-[calc(100%-3rem)] min-h-[44px] mb-2 rounded-xl border border-[#D4AF37]/50 bg-white dark:bg-[#121620] text-[#171513] dark:text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer">
        <Download className="w-4 h-4" /> {t('Installer AfriSOS Pro sur ce téléphone', 'Install AfriSOS Pro on this phone')}
      </button>
    );
  }
  if (isIos) {
    return <p className="mb-2 pr-12 text-xs text-center text-[#57524D] dark:text-[#CBD5E1]">{t("Pour installer : bouton Partager, puis « Sur l'écran d'accueil ».", "To install: tap Share, then “Add to Home Screen”.")}</p>;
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
  const [space, setSpaceState] = useState<ProSpace | null>(readSpace);
  const setSpace = (v: ProSpace | null) => { writeSpace(v); setSpaceState(v); };
  useEffect(() => {
    try {
      const u = new URL(window.location.href);
      if (u.searchParams.has('space')) { u.searchParams.delete('space'); window.history.replaceState(null, '', u.pathname + (u.search || '') + u.hash); }
    } catch { /* ignoré */ }
  }, []);
  const liveIncidents = useLiveIncidents(firebaseUser?.uid, Boolean(firebaseUser) && !isGuest);

  if (loading) {
    return <Centered><p className="text-sm font-bold">{t('Chargement…', 'Loading…')}</p></Centered>;
  }
  // Maintenance : mêmes règles que l'application (seul le Fondateur passe)
  if (isMaintenanceActive(systemConfig, Date.now()) && !isSuperFounder) {
    return <MaintenanceScreen message={/maintenance souveraine/i.test(systemConfig?.maintenanceMessage || '') ? '' : systemConfig?.maintenanceMessage} startAt={systemConfig?.maintenanceStartAt} endAt={systemConfig?.maintenanceEndAt} now={Date.now()} onSOS={goHome} />;
  }
  if (!firebaseUser || isGuest) return <ProLoginScreen onOpenApp={goHome} />;

  return (
    <ProBackdrop className={space === null ? 'px-3 pt-3' : 'px-3'}>
      <div className="max-w-5xl mx-auto">
        <ProLanguageToggle />
        <InstallBar />
        <ProDangerAlerts incidents={liveIncidents} />
        {space === null && <SpaceChooser onPick={setSpace} />}
        {space === 'entreprise' && (
          <ModuleStatusGuard moduleId="pro_dashboard" onBack={() => setSpace(null)} onGoHome={goHome}>
            <ProDashboardView standalone incidents={liveIncidents} onBack={() => setSpace(null)} onOpenPlans={() => setPlansOpen(true)} />
          </ModuleStatusGuard>
        )}
        {space === 'prestataire' && (
          <div className="max-w-xl mx-auto" data-testid="pro-partner-space">
            <PartnerSpaceView reserveRight onBack={() => setSpace(null)} onOpenWallet={goHome} />
          </div>
        )}
        {space === 'entreprise' && (
          <div className="max-w-xl mx-auto mt-6 pb-40 md:pb-8" data-testid="pro-offers-footer">
            <div className="p-4 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/40 space-y-2 text-[#171513] dark:text-white">
              <h3 className="text-sm font-black">{t('Plus de fonctions ? Découvrez les offres', 'Want more features? See the plans')}</h3>
              <p className="text-xs text-[#57524D] dark:text-[#CBD5E1]">{t("L'offre gratuite reste disponible. Les offres payantes ajoutent plus de capacité et de fonctions.", 'The free plan stays available. Paid plans add more capacity and features.')}</p>
              <button type="button" data-testid="pro-offers-footer-btn" onClick={() => setPlansOpen(true)} className="w-full min-h-[44px] rounded-xl bg-[#D4AF37] text-[#171513] text-sm font-black cursor-pointer">{t('Voir les offres', 'See plans')}</button>
            </div>
          </div>
        )}
        <div className="max-w-xl mx-auto px-2" data-testid="pro-founder-switch"><FounderModeSwitch /></div>
        <div className="flex justify-end px-2 pb-28 md:pb-6 opacity-80" data-testid="pro-real-logo">
          <AfriSOSLogo variant="symbol" size="xs" showTagline={false} />
        </div>
        <MonetizationDrawer onlyRayon="biz" isOpen={plansOpen} onOpenFamily={goHome} onClose={() => setPlansOpen(false)} />
      </div>
    </ProBackdrop>
  );
};

export default function ProApp() {
  useEffect(() => {
    // Mêmes réglages que l'application : thème clair/sombre, manifeste et titre propres à l'Espace Pro, jamais indexé.
    applyThemeSynchronously(getStoredTheme(), false);
    document.title = 'AfriSOS Pro';
    document.querySelector('link[rel="manifest"]')?.setAttribute('href', '/pro-manifest.json');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#000000');
    document.querySelector('link[rel="apple-touch-icon"]')?.setAttribute('href', '/icons/pro-apple-touch-icon.png');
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

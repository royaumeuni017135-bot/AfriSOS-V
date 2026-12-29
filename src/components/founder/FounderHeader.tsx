import React, { useState, useRef, useEffect } from 'react';
import { FounderLockdownButton } from './FounderLockdownButton';
import { 
  Bell, 
  AlertOctagon, 
  ArrowLeft, 
  Sun, 
  Moon, 
  CheckCircle2, 
  ChevronRight, 
  Wallet, 
  ShieldCheck, 
  Flag, 
  Siren, 
  Wrench, 
  MessageSquare, 
  Briefcase,
  Crown,
  ListChecks,
  ToggleRight,
  Settings,
  X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { EnvCheckCard } from './EnvCheckCard';
import { FounderSwitchesModal } from './FounderSwitchesModal';
import { FounderSettingsPanel } from './FounderSettingsPanel';
import { AfriSOSLogo } from '../branding/AfriSOSLogo';
import { FounderTab } from './founderTypes';
import { SmsCounterButton } from './SmsCounter';
import { useFounderPendingCounts, formatPendingBadge } from '../../hooks/useFounderPendingCounts';
import { ServiceRequestService } from '../../services/ServiceRequestService';
import { formatTimeAgo } from '../../utils/timeAgo';

interface FounderLogNotif {
  id: string;
  title: string;
  body: string;
  type?: string;
  createdAt: string;
  read: boolean;
}

interface FounderHeaderProps {
  activeTab: FounderTab;
  setActiveTab: (tab: FounderTab) => void;
  criticalIncidentsCount: number;
  globalCrisisMode: boolean;
  toggleGlobalCrisis: () => void;
  founderTheme: 'light' | 'dark';
  toggleFounderTheme: () => void;
  onSignOut?: () => void;
  onBack: () => void;
  onOpenSecurity?: () => void;
  hideBackButton?: boolean;
}

export const FounderHeader: React.FC<FounderHeaderProps> = ({
  activeTab,
  setActiveTab,
  criticalIncidentsCount,
  globalCrisisMode,
  toggleGlobalCrisis,
  founderTheme,
  toggleFounderTheme,
  onSignOut,
  onBack,
  onOpenSecurity,
  hideBackButton = false
}) => {
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const [isEnvOpen, setIsEnvOpen] = useState(false);
  const [isSwitchesOpen, setIsSwitchesOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const { counts } = useFounderPendingCounts();
  const [panelMode, setPanelMode] = useState<'pending' | 'historique'>('pending');
  const [history, setHistory] = useState<FounderLogNotif[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [historyUnread, setHistoryUnread] = useState(0);

  // Petit badge discret sur l'onglet Historique, même panneau fermé.
  useEffect(() => {
    let alive = true;
    ServiceRequestService.authedCall('/api/admin/founder-notifications/unread-count')
      .then(d => { if (alive && d?.success) setHistoryUnread(d.unreadCount || 0); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  const loadHistory = async () => {
    try {
      const d = await ServiceRequestService.authedCall('/api/admin/founder-notifications?limit=50');
      if (d?.success) {
        setHistory(d.notifications || []);
        setHistoryUnread(d.unreadCount || 0);
      }
    } catch { /* réseau indisponible : on affiche la liste vide */ }
    setHistoryLoaded(true);
  };

  const markOneRead = async (n: FounderLogNotif) => {
    if (n.read) return;
    setHistory(h => h.map(x => x.id === n.id ? { ...x, read: true } : x));
    setHistoryUnread(c => Math.max(0, c - 1));
    await ServiceRequestService.authedCall(`/api/admin/founder-notifications/${n.id}/read`, { method: 'POST' }).catch(() => {});
  };

  const markAllRead = async () => {
    setHistory(h => h.map(x => ({ ...x, read: true })));
    setHistoryUnread(0);
    await ServiceRequestService.authedCall('/api/admin/founder-notifications/mark-all-read', { method: 'POST' }).catch(() => {});
  };

  // Fermeture au clic extérieur ou touche Echap
  useEffect(() => {
    if (!isPanelOpen) return;
    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      if (panelRef.current && !panelRef.current.contains(event.target as Node)) {
        setIsPanelOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsPanelOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside, { passive: true });
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isPanelOpen]);

  // Back button is strictly hidden in Deployment Center (activeTab === 'deployment') so it only lives at the bottom of the page
  const isBackHidden = hideBackButton || activeTab === 'deployment';

  // Sources de notifications avec leur module respectif
  const sources = [
    {
      id: 'finance',
      label: 'Recharges Boutique',
      count: counts.finance,
      tab: 'finance' as FounderTab,
      icon: Wallet,
      color: 'text-emerald-500'
    },
    {
      id: 'sentinels',
      label: 'Candidatures sentinelles',
      count: counts.sentinels,
      tab: 'sentinels' as FounderTab,
      icon: ShieldCheck,
      color: 'text-[#D4AF37]'
    },
    {
      id: 'moderation',
      label: 'Publications signalées',
      count: counts.moderation,
      tab: 'moderation' as FounderTab,
      icon: Flag,
      color: 'text-amber-500'
    },
    {
      id: 'emergency',
      label: 'Incidents critiques actifs',
      count: counts.emergency,
      tab: 'emergency' as FounderTab,
      icon: Siren,
      color: 'text-red-500'
    },
    {
      id: 'services',
      label: 'Dépannages',
      count: counts.services,
      tab: 'services' as FounderTab,
      icon: Wrench,
      color: 'text-blue-500'
    },
    {
      id: 'feedback',
      label: 'Support & Retours citoyens',
      count: counts.feedback,
      tab: 'support' as FounderTab,
      icon: MessageSquare,
      color: 'text-purple-500'
    },
    {
      id: 'business',
      label: 'Abonnements',
      count: counts.business,
      tab: 'business' as FounderTab,
      icon: Briefcase,
      color: 'text-indigo-500'
    }
  ];

  // Règle 1 : Ligne à 0 masquée
  const visibleSources = sources.filter(s => s.count > 0);

  // Règle 4 : Le total du badge doit égaler la somme exacte des lignes du panneau
  const badgeTotal = visibleSources.reduce((acc, curr) => acc + curr.count, 0);

  const isDark = founderTheme === 'dark';

  return (
    <header
      data-testid="founder-header"
      className={`w-full ${
        isDark
          ? 'bg-gradient-to-r from-[#06080E] via-[#0B101B] to-[#06080E] text-white shadow-[0_4px_20px_rgba(0,0,0,0.5)]'
          : 'bg-white dark:bg-gradient-to-r dark:from-[#06080E] dark:via-[#0B101B] dark:to-[#06080E] text-[#171513] dark:text-white shadow-xs'
      } border-b border-[#D4AF37]/45 px-3 sm:px-5 py-2 sm:py-2 flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-2 gap-y-1.5 shrink-0 relative ${isPanelOpen ? 'z-[9000]' : 'z-30'} transition-colors`}
    >
      {/* Fine gold Wakanda accent line along the bottom edge */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[1px] bg-gradient-to-r from-transparent via-[#D4AF37]/80 to-transparent" />

      {/* Brand & Identity — Net logo, full non-truncated title, discreet aligned Vérifié badge */}
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 basis-full sm:basis-0 sm:flex-1">
        <div
          className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg border border-[#D4AF37]/45 flex items-center justify-center shrink-0 relative ${
            isDark
              ? 'bg-[#0F1523] shadow-[0_0_12px_rgba(212,175,55,0.15)]'
              : 'bg-[#FAF7F0] dark:bg-[#0F1523] shadow-2xs'
          }`}
        >
          <AfriSOSLogo variant="symbol" size="sm" />
        </div>

        <div className="min-w-0 flex-1 flex flex-col justify-center">
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
            <h1
              data-testid="founder-header-title"
              className={`text-[12px] sm:text-sm md:text-base font-black font-serif tracking-wide leading-tight ${
                isDark ? 'text-white' : 'text-[#171513] dark:text-white'
              }`}
            >
              <span className={isDark ? 'text-[#D4AF37]' : 'text-[#8A6A12] dark:text-[#D4AF37]'}>AfriSOS</span>
              <span className="mx-1 text-[#D4AF37]/70">·</span>
              <span>Centre Fondateur</span>
            </h1>
            <span
              data-testid="founder-verified-badge"
              className={`px-1.5 py-0.5 rounded-md bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[8px] sm:text-[9px] font-mono font-bold uppercase tracking-wider inline-flex items-center gap-1 shrink-0 leading-none ${
                isDark ? 'text-[#F5D061]' : 'text-[#8A6A12] dark:text-[#F5D061]'
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0 inline-block" />
              <span>Vérifié</span>
            </span>
          </div>
          <p
            className={`hidden lg:block text-[10px] font-mono font-medium leading-tight mt-0.5 ${
              isDark ? 'text-gray-400' : 'text-[#57524D] dark:text-gray-400'
            }`}
          >
            Centre de pilotage opérationnel & déploiement
          </p>
        </div>
      </div>

      {/* Action Controls — Visual 36px (w-9 h-9), Touch Target 44px (min-w-[44px] min-h-[44px]), right-aligned */}
      <div data-testid="founder-header-actions" className="flex items-center justify-between sm:justify-end gap-0.5 sm:gap-1.5 w-full sm:w-auto shrink-0 sm:ml-auto rounded-xl bg-[#D4AF37]/[0.07] sm:bg-transparent px-1 sm:px-0">

        <FounderLockdownButton />
        {/* Le bouton "Quitter" autonome a été retiré : la déconnexion se fait désormais
            uniquement depuis le panneau Paramètres (bouton engrenage, tout à droite). */}

        {/* Global Crisis (Code Rouge) - Large screens */}
        <button
          type="button"
          onClick={toggleGlobalCrisis}
          className={`hidden lg:flex items-center gap-1.5 px-2.5 h-9 min-h-[44px] rounded-lg border font-mono font-extrabold text-[11px] transition-all cursor-pointer ${
            globalCrisisMode 
              ? 'bg-red-600 text-white border-red-400 shadow-[0_0_20px_rgba(220,38,38,0.6)] animate-pulse' 
              : 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/35 hover:bg-red-500/20'
          }`}
        >
          <AlertOctagon className="w-3.5 h-3.5" />
          <span>{globalCrisisMode ? 'CODE ROUGE ACTIF' : 'CODE ROUGE'}</span>
        </button>

        {/* Compteur de SMS : dans l'espace libre de la barre de boutons, un peu plus petit */}
        <div className="min-w-[34px] min-h-[40px] flex items-center justify-center">
          <SmsCounterButton inline />
        </div>

        {/* État des variables Render (présente / manquante) : accès rapide, protégé par le code du coffre */}
        <button
          type="button"
          onClick={() => setIsEnvOpen(true)}
          data-testid="founder-env-btn"
          className="min-w-[34px] min-h-[40px] flex items-center justify-center cursor-pointer text-[#8A6A12] dark:text-[#D4AF37] active:scale-95 transition-all"
          title="État des variables (présente / manquante)"
          aria-label="État des variables"
        >
          <ListChecks className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setIsSwitchesOpen(true)}
          data-testid="founder-switches-btn"
          className="min-w-[34px] min-h-[40px] flex items-center justify-center cursor-pointer text-[#8A6A12] dark:text-[#D4AF37] active:scale-95 transition-all"
          title="Mes interrupteurs"
          aria-label="Mes interrupteurs"
        >
          <ToggleRight className="w-4 h-4" />
        </button>
        {isSwitchesOpen && <FounderSwitchesModal onClose={() => setIsSwitchesOpen(false)} />}
        {isEnvOpen && typeof document !== 'undefined' && createPortal(
          <div
            data-testid="founder-env-modal"
            className="fixed inset-0 z-[10000] bg-black/70 backdrop-blur-lg flex items-center justify-center p-3"
            onClick={() => setIsEnvOpen(false)}
          >
            <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl" onClick={e => e.stopPropagation()}>
              <div className="flex justify-end mb-1">
                <button
                  type="button"
                  onClick={() => setIsEnvOpen(false)}
                  aria-label="Fermer"
                  data-testid="founder-env-close"
                  className="p-2 rounded-full bg-white/90 text-black cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <EnvCheckCard />
            </div>
          </div>,
          document.body
        )}

        {/* Theme Toggle Button (36px visual box inside 44px touch target) */}
        <button
          type="button"
          onClick={toggleFounderTheme}
          data-testid="founder-theme-btn"
          className="min-w-[36px] min-h-[40px] w-9 h-10 flex items-center justify-center cursor-pointer group focus:outline-none"
          title={founderTheme === 'light' ? 'Passer au thème sombre' : 'Passer au thème clair (officiel)'}
          aria-label="Basculer le thème"
        >
          <span
            data-testid="founder-theme-btn-box"
            className={`w-8 h-8 rounded-lg border border-[#D4AF37]/40 group-hover:border-[#D4AF37] group-active:scale-95 transition-all flex items-center justify-center ${
              isDark
                ? 'bg-[#101624] text-[#D4AF37] shadow-inner'
                : 'bg-[#FAF7F0] dark:bg-[#101624] text-[#8A6A12] dark:text-[#D4AF37] shadow-2xs'
            }`}
          >
            {founderTheme === 'light' ? (
              <Moon className="w-4 h-4 text-[#8A6A12]" />
            ) : (
              <Sun className="w-4 h-4 text-[#F5D061]" />
            )}
          </span>
        </button>

        {/* Le bouton Sécurité & Code d'Accès (clé) a été déplacé dans Paramètres, pour alléger l'en-tête. */}

        {/* Notifications / Alerts Button (36px visual box inside 44px touch target, with same badge) */}
        <div className="relative" ref={panelRef}>
          <button
            type="button"
            onClick={() => setIsPanelOpen(prev => !prev)}
            data-testid="founder-notifications-btn"
            className="min-w-[36px] min-h-[40px] w-9 h-10 flex items-center justify-center cursor-pointer group relative focus:outline-none"
            title="Alertes & Notifications Fondateur"
            aria-label="Alertes et notifications en attente"
            aria-expanded={isPanelOpen}
          >
            <span
              data-testid="founder-notifications-btn-box"
              className={`w-9 h-9 rounded-lg border transition-all flex items-center justify-center relative group-active:scale-95 ${
                isPanelOpen || activeTab === 'alerts'
                  ? 'bg-gradient-to-br from-[#D4AF37] to-[#F5D061] text-black border-[#F5D061] font-black shadow-[0_0_12px_rgba(212,175,55,0.4)]'
                  : isDark
                    ? 'bg-[#101624] text-[#D4AF37] border-[#D4AF37]/40 group-hover:border-[#D4AF37] shadow-inner'
                    : 'bg-[#FAF7F0] dark:bg-[#101624] text-[#8A6A12] dark:text-[#D4AF37] border-[#D4AF37]/40 group-hover:border-[#D4AF37] shadow-2xs'
              }`}
            >
              <Bell className={`w-4 h-4 ${isPanelOpen || activeTab === 'alerts' ? 'text-black' : isDark ? 'text-[#D4AF37]' : 'text-[#8A6A12]'}`} />
              {badgeTotal > 0 && (
                <span
                  data-testid="founder-notifications-badge"
                  className={`min-w-[17px] h-[17px] px-1 rounded-full bg-red-600 text-white font-mono font-black text-[9px] flex items-center justify-center absolute -top-1.5 -right-1.5 ring-2 ${
                    isDark ? 'ring-[#06080E]' : 'ring-white'
                  } shadow-sm animate-pulse`}
                >
                  {formatPendingBadge(badgeTotal)}
                </span>
              )}
            </span>
          </button>

          {/* Panneau contextuel des notifications */}
          {isPanelOpen && (
            <div className="absolute right-0 top-full mt-2 w-72 sm:w-80 max-w-[calc(100vw-24px)] bg-white dark:bg-[#0F141F] border border-[#E5E0D5] dark:border-[#D4AF37]/40 rounded-2xl shadow-2xl z-[9001] overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              {/* Entête du panneau */}
              <div className="px-3.5 py-2.5 bg-[#FAF7F0] dark:bg-white/5 border-b border-[#E5E0D5] dark:border-gray-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bell className="w-3.5 h-3.5 text-[#8A6A12] dark:text-[#D4AF37]" />
                  <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#171513] dark:text-white">
                    {panelMode === 'pending' ? 'Urgences & Attentes' : 'Historique'}
                  </span>
                </div>
                {panelMode === 'pending' && badgeTotal > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-black bg-red-500/15 text-red-600 dark:text-red-400 border border-red-500/30">
                    {badgeTotal} au total
                  </span>
                )}
                {panelMode === 'historique' && historyUnread > 0 && (
                  <button type="button" onClick={markAllRead} className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30 cursor-pointer">
                    Tout marquer lu
                  </button>
                )}
              </div>

              {/* Onglets : À traiter / Historique */}
              <div className="flex border-b border-[#E5E0D5] dark:border-gray-800">
                <button
                  type="button"
                  data-testid="founder-notif-tab-pending"
                  onClick={() => setPanelMode('pending')}
                  className={`flex-1 py-2 text-[10.5px] font-mono font-bold uppercase tracking-wider cursor-pointer transition-colors ${panelMode === 'pending' ? 'text-[#8A6A12] dark:text-[#D4AF37] border-b-2 border-[#D4AF37]' : 'text-[#57524D] dark:text-gray-500'}`}
                >
                  À traiter{badgeTotal > 0 ? ` (${badgeTotal})` : ''}
                </button>
                <button
                  type="button"
                  data-testid="founder-notif-tab-historique"
                  onClick={() => { setPanelMode('historique'); if (!historyLoaded) void loadHistory(); }}
                  className={`flex-1 py-2 text-[10.5px] font-mono font-bold uppercase tracking-wider cursor-pointer transition-colors relative ${panelMode === 'historique' ? 'text-[#8A6A12] dark:text-[#D4AF37] border-b-2 border-[#D4AF37]' : 'text-[#57524D] dark:text-gray-500'}`}
                >
                  Historique
                  {historyUnread > 0 && (
                    <span className="ml-1 inline-flex min-w-[15px] h-[15px] px-1 rounded-full bg-red-600 text-white text-[8.5px] font-black items-center justify-center align-middle">
                      {historyUnread > 99 ? '99+' : historyUnread}
                    </span>
                  )}
                </button>
              </div>

              {/* Contenu : liste des sources > 0 ou « Rien en attente » */}
              {panelMode === 'historique' ? (
                !historyLoaded ? (
                  <div className="p-6 text-center text-[11px] text-[#57524D] dark:text-gray-400">Chargement…</div>
                ) : history.length === 0 ? (
                  <div className="p-6 text-center">
                    <Bell className="w-8 h-8 text-[#D4AF37]/60 mx-auto mb-2" />
                    <p className="text-sm font-bold text-[#171513] dark:text-white">Aucune notification pour l'instant</p>
                    <p className="text-[11px] text-[#57524D] dark:text-gray-400 mt-1">Tout ce qui t'est envoyé apparaîtra ici, même si tu rates le push sur ton téléphone.</p>
                  </div>
                ) : (
                  <div className="divide-y divide-[#E5E0D5] dark:divide-gray-800/60 max-h-[60vh] overflow-y-auto">
                    {history.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => markOneRead(n)}
                        className="w-full flex items-start gap-2.5 px-3.5 py-3 hover:bg-[#D4AF37]/10 dark:hover:bg-white/5 transition-colors text-left cursor-pointer"
                      >
                        <span className={`mt-1 w-1.5 h-1.5 rounded-full shrink-0 ${n.read ? 'bg-transparent' : 'bg-[#D4AF37]'}`} />
                        <div className="min-w-0 flex-1">
                          <p className={`text-xs truncate ${n.read ? 'font-medium text-[#57524D] dark:text-gray-400' : 'font-bold text-[#171513] dark:text-white'}`}>{n.title}</p>
                          {n.body && <p className="text-[10.5px] text-[#57524D] dark:text-gray-500 line-clamp-2 mt-0.5">{n.body}</p>}
                          <p className="text-[9.5px] text-[#8A6A12]/70 dark:text-[#D4AF37]/60 mt-1 font-mono">{formatTimeAgo(n.createdAt)}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )
              ) : visibleSources.length === 0 ? (
                <div className="p-6 text-center">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2 opacity-90" />
                  <p className="text-sm font-bold text-[#171513] dark:text-white">
                    Rien en attente
                  </p>
                  <p className="text-[11px] text-[#57524D] dark:text-gray-400 mt-1">
                    Toutes les demandes et alertes sont traitées.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#E5E0D5] dark:divide-gray-800/60 max-h-[60vh] overflow-y-auto">
                  {visibleSources.map((source) => {
                    const Icon = source.icon;
                    return (
                      <button
                        key={source.id}
                        type="button"
                        onClick={() => {
                          setActiveTab(source.tab);
                          setIsPanelOpen(false);
                        }}
                        className="w-full flex items-center justify-between px-3.5 py-3 hover:bg-[#D4AF37]/10 dark:hover:bg-white/5 transition-colors text-left min-h-[44px] cursor-pointer group active:scale-[0.99]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="p-1.5 rounded-lg bg-[#FAF7F0] dark:bg-white/5 border border-[#E5E0D5] dark:border-gray-800 shrink-0">
                            <Icon className={`w-4 h-4 ${source.color}`} />
                          </div>
                          <span className="text-xs font-bold text-[#171513] dark:text-gray-200 group-hover:text-[#8A6A12] dark:group-hover:text-[#D4AF37] transition-colors truncate">
                            {source.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 ml-2">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-black bg-red-500 text-white shadow-xs">
                            {source.count}
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 text-[#57524D] dark:text-gray-500 group-hover:translate-x-0.5 transition-transform" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Bas de panneau : accès direct au centre d'alertes */}
              <div className="p-2 bg-[#FAF7F0] dark:bg-black/30 border-t border-[#E5E0D5] dark:border-gray-800">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('alerts');
                    setIsPanelOpen(false);
                  }}
                  className="w-full py-1.5 px-3 rounded-lg text-center text-[10px] font-mono font-bold text-[#8A6A12] dark:text-[#D4AF37] hover:bg-[#D4AF37]/15 transition-colors flex items-center justify-center gap-1.5 min-h-[32px] cursor-pointer"
                >
                  <span>Ouvrir le centre d'alertes global</span>
                  <ChevronRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Paramètres Fondateur : tout à droite de l'en-tête (thème, déconnexion, infos système) */}
        <button
          type="button"
          onClick={() => setIsSettingsOpen(true)}
          data-testid="founder-settings-btn"
          className="min-w-[36px] min-h-[40px] w-9 h-10 flex items-center justify-center cursor-pointer group focus:outline-none"
          title="Paramètres Fondateur"
          aria-label="Paramètres"
        >
          <span
            data-testid="founder-settings-btn-box"
            className={`w-8 h-8 rounded-lg border border-[#D4AF37]/40 group-hover:border-[#D4AF37] group-active:scale-95 transition-all flex items-center justify-center ${
              isDark
                ? 'bg-[#101624] text-[#D4AF37] shadow-inner'
                : 'bg-[#FAF7F0] dark:bg-[#101624] text-[#8A6A12] dark:text-[#D4AF37] shadow-2xs'
            }`}
          >
            <Settings className={`w-4 h-4 ${isDark ? 'text-[#D4AF37]' : 'text-[#8A6A12]'}`} />
          </span>
        </button>
        {isSettingsOpen && (
          <FounderSettingsPanel
            onClose={() => setIsSettingsOpen(false)}
            founderTheme={founderTheme}
            toggleFounderTheme={toggleFounderTheme}
            onSignOut={() => {
              setIsSettingsOpen(false);
              onSignOut?.();
            }}
            onOpenSecurity={onOpenSecurity ? () => { setIsSettingsOpen(false); onOpenSecurity(); } : undefined}
          />
        )}
      </div>
    </header>
  );
};

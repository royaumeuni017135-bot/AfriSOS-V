import React, { useState } from 'react';
import { AfriSOSLogo } from '../branding/AfriSOSLogo';
import { MainTab } from './BottomNav';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { useHeaderSyncContext } from '../../context/HeaderSyncContext';
import { SentinelleUser, CityPreset } from '../../types';
import { UserAvatar } from '../shared/UserAvatar';
import { getPublicAuthorName } from '../../utils/publicIdentity';
import { 
  TOP_NAV_ITEMS, 
  NAV_SECTIONS, 
  NavItemConfig 
} from '../../config/navigationRegistry';
import { 
  PlusCircle, 
  Globe, 
  ChevronDown, 
  ChevronRight 
} from 'lucide-react';

interface DesktopSidebarProps {
  activeTab: MainTab;
  secondaryView: string;
  onNavigateTab: (tab: MainTab) => void;
  onNavigateSecondary: (view: string) => void;
  unreadNotifsCount?: number;
  selectedCity?: CityPreset;
  onOpenCityMenu?: () => void;
  onOpenReport: () => void;
  onOpenProfile: () => void;
  onOpenWallet?: () => void;
  onOpenMonetization: () => void;
  onOpenPro: () => void;
  onOpenSentinelHub?: () => void;
  onOpenIntelligence?: () => void;
  onOpenCommunications?: () => void;
  onOpenExplore?: () => void;
  onOpenPublications?: () => void;
  onOpenTripProtection?: () => void;
  onOpenFamily?: () => void;
  onOpenServices?: () => void;
  onOpenMap?: () => void;
  onOpenCopilot?: () => void;
  onOpenSettings: () => void;
  onOpenHelp?: () => void;
  onOpenSupportChat?: () => void;
  onOpenPwaDiagnostic?: () => void;
  onOpenFounderDashboard?: () => void;
  isSuperFounder?: boolean;
  onOpenScamReport?: () => void;
  isScamHunterActive?: boolean;
  currentUser?: SentinelleUser | null;
}

export const DesktopSidebar: React.FC<DesktopSidebarProps> = ({
  activeTab,
  secondaryView,
  onNavigateTab,
  onNavigateSecondary,
  unreadNotifsCount = 0,
  selectedCity,
  onOpenCityMenu,
  onOpenReport,
  onOpenProfile,
  onOpenWallet,
  onOpenMonetization,
  onOpenPro,
  onOpenSentinelHub,
  onOpenIntelligence,
  onOpenCommunications,
  onOpenExplore,
  onOpenPublications,
  onOpenTripProtection,
  onOpenFamily,
  onOpenServices,
  onOpenMap,
  onOpenCopilot,
  onOpenSettings,
  onOpenHelp,
  onOpenSupportChat,
  onOpenPwaDiagnostic,
  onOpenFounderDashboard,
  isSuperFounder = false,
  onOpenScamReport,
  isScamHunterActive = false,
  currentUser
}) => {
  const { isModuleVisible, getModuleStatus } = useModuleRegistry();

  // Unified click handler map aligned strictly with LeftDrawer
  const handleItemClick = (itemId: string) => {
    switch (itemId) {
      case 'home':
        onNavigateSecondary('none');
        onNavigateTab('home');
        break;
      case 'sentinel':
        if (onOpenSentinelHub) {
          onOpenSentinelHub();
        } else {
          onNavigateSecondary('sentinel');
          onNavigateTab('sentinel');
        }
        break;
      case 'alerts':
        onNavigateSecondary('none');
        onNavigateTab('alerts');
        break;
      case 'map':
        if (onOpenMap) {
          onOpenMap();
        } else {
          onNavigateSecondary('none');
          onNavigateTab('map');
        }
        break;
      case 'trip_protection':
        if (onOpenTripProtection) {
          onOpenTripProtection();
        } else {
          onNavigateSecondary('trip-protection');
        }
        break;
      case 'family':
        if (onOpenFamily) {
          onOpenFamily();
        } else {
          onNavigateSecondary('family');
        }
        break;
      case 'copilot':
        if (onOpenCopilot) {
          onOpenCopilot();
        } else {
          onNavigateSecondary('copilot');
        }
        break;
      case 'publications':
        if (onOpenPublications) {
          onOpenPublications();
        } else {
          onNavigateSecondary('publications');
        }
        break;
      case 'explore':
        if (onOpenExplore) {
          onOpenExplore();
        } else {
          onNavigateSecondary('explore');
        }
        break;
      case 'services':
        if (onOpenServices) {
          onOpenServices();
        } else {
          onNavigateSecondary('services');
        }
        break;
      case 'intelligence':
        if (onOpenIntelligence) {
          onOpenIntelligence();
        } else {
          onNavigateSecondary('intelligence');
        }
        break;
      case 'communications':
        if (onOpenCommunications) {
          onOpenCommunications();
        } else {
          onNavigateSecondary('communications');
        }
        break;
      case 'scam_report':
        if (onOpenScamReport) {
          onOpenScamReport();
        } else {
          onNavigateSecondary('scam-report');
        }
        break;
      case 'wallet':
        if (onOpenWallet) {
          onOpenWallet();
        } else {
          onNavigateSecondary('wallet');
        }
        break;
      case 'monetization':
        onOpenMonetization();
        break;
      case 'pro':
        onOpenPro();
        break;
      case 'settings':
        onOpenSettings();
        break;
      case 'help':
        if (onOpenHelp) {
          onOpenHelp();
        } else {
          onNavigateSecondary('help');
        }
        break;
      case 'support_chat':
        if (onOpenSupportChat) {
          onOpenSupportChat();
        } else {
          onNavigateSecondary('support-chat');
        }
        break;
      case 'pwa_diagnostic':
        if (onOpenPwaDiagnostic) {
          onOpenPwaDiagnostic();
        } else {
          window.location.href = '/pwa-diagnostic';
        }
        break;
      case 'founder_throne':
        if (onOpenFounderDashboard) {
          onOpenFounderDashboard();
        } else {
          onNavigateSecondary('founder');
        }
        break;
      default:
        onNavigateSecondary('none');
        onNavigateTab('home');
        break;
    }
  };

  // Helper to determine if an item is active
  const isItemActive = (itemId: string): boolean => {
    switch (itemId) {
      case 'home':
        return activeTab === 'home' && secondaryView === 'none';
      case 'sentinel':
        return activeTab === 'sentinel' || secondaryView === 'sentinel';
      case 'alerts':
        return activeTab === 'alerts' && secondaryView === 'none';
      case 'map':
        return activeTab === 'map' && secondaryView === 'none';
      case 'trip_protection':
        return secondaryView === 'trip-protection';
      case 'family':
        return secondaryView === 'family';
      case 'copilot':
        return secondaryView === 'copilot';
      case 'publications':
        return secondaryView === 'publications';
      case 'explore':
        return secondaryView === 'explore';
      case 'services':
        return secondaryView === 'services';
      case 'intelligence':
        return secondaryView === 'intelligence';
      case 'communications':
        return secondaryView === 'communications';
      case 'scam_report':
        return secondaryView === 'scam-report';
      case 'wallet':
        return secondaryView === 'wallet';
      case 'monetization':
        return secondaryView === 'monetization';
      case 'pro':
        return secondaryView === 'pro';
      case 'settings':
        return secondaryView === 'settings';
      case 'help':
        return secondaryView === 'help';
      case 'support_chat':
        return secondaryView === 'support-chat';
      case 'pwa_diagnostic':
        return secondaryView === 'pwa_diagnostic';
      case 'founder_throne':
        return secondaryView === 'founder' || (typeof window !== 'undefined' && window.location.pathname === '/The_Throne_Of_Sylvester_Founder');
      default:
        return false;
    }
  };

  // Render standard navigation item
  const renderItem = (item: NavItemConfig) => {
    const Icon = item.icon;
    const active = isItemActive(item.id);
    const badge = item.badgeType === 'unreadNotifs' ? unreadNotifsCount : null;
    const itemStatus = item.moduleId ? getModuleStatus(item.moduleId) : 'ACTIVE';

    return (
      <button
        key={item.id}
        type="button"
        role="menuitem"
        onClick={() => handleItemClick(item.id)}
        className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] ${
          active
            ? 'bg-[#D4AF37]/15 light:bg-[#D4AF37]/20 text-[#D4AF37] light:text-[#8C7322] font-bold border-l-4 border-[#D4AF37] shadow-sm'
            : 'text-gray-400 light:text-gray-700 hover:text-white light:hover:text-black hover:bg-white/5 light:hover:bg-black/5'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className={`shrink-0 transition-transform group-hover:scale-105 ${
            active ? 'text-[#D4AF37] light:text-[#8C7322]' : 'text-gray-400 light:text-gray-600 group-hover:text-white light:group-hover:text-black'
          }`}>
            <Icon className="w-4 h-4" />
          </span>
          <span className="truncate">{item.label}</span>
          {itemStatus === 'COMING_SOON' && (
            <span className="text-[8px] font-mono font-black px-1.5 py-0.5 rounded border uppercase bg-[#D4AF37]/20 light:bg-[#8C7322]/15 text-[#D4AF37] light:text-[#8C7322] border-[#D4AF37]/40 light:border-[#8C7322]/40 shrink-0">
              Bientôt
            </span>
          )}
        </div>
        {typeof badge === 'number' && badge > 0 && (
          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-red-600 text-white shadow-sm shrink-0">
            {badge > 99 ? '99+' : badge}
          </span>
        )}
      </button>
    );
  };

  // Check item visibility based strictly on module registry & LeftDrawer constraints
  const checkItemVisible = (item: NavItemConfig, sectionModuleId?: string): boolean => {
    if (item.requiresFounder && !isSuperFounder) return false;
    if (item.requiresScamHunter && (!isScamHunterActive || !onOpenScamReport)) return false;

    if (!item.moduleId) return true; // Home or unconstrained

    if (sectionModuleId && !isModuleVisible(sectionModuleId, 'drawer')) {
      return false;
    }

    // Special top-level items (e.g. sentinel or alerts) can be visible in nav or drawer
    if (item.id === 'sentinel') {
      return isModuleVisible('sentinel', 'nav') || isModuleVisible('sentinel', 'drawer');
    }
    if (item.id === 'alerts') {
      return isModuleVisible('alerts', 'nav') || isModuleVisible('alerts', 'drawer');
    }

    return isModuleVisible(item.moduleId, 'drawer');
  };

  return (
    <nav 
      aria-label="Navigation principale"
      className="w-full h-full flex flex-col justify-between bg-[#050505] light:bg-[#FBF9F4] border-r border-gray-800/80 light:border-[#E5E0D5] p-4 select-none overflow-y-auto no-scrollbar"
    >
      {/* 1. Header: Logo + Title + Tagline */}
      <div className="space-y-4">
        <div 
          onClick={() => {
            onNavigateSecondary('none');
            onNavigateTab('home');
          }}
          className="flex items-center gap-3 cursor-pointer group"
          title="Retour à l'accueil AfriSOS"
        >
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#D4AF37] to-[#F3E5AB] flex items-center justify-center p-0.5 shadow-md shadow-[#D4AF37]/20 group-hover:scale-105 transition-transform">
            <AfriSOSLogo variant="symbol" size="sm" showTagline={false} />
          </div>
          <div>
            <h1 className="font-serif text-base font-black tracking-wider leading-none">
              <span className="text-[#D4AF37]">AFRI</span><span className="text-[#FF3B30]">SOS</span>
            </h1>
            <p className="text-[11px] text-gray-400 light:text-gray-600 font-medium mt-1 leading-none">
              Le SOS à portée de main
            </p>
          </div>
        </div>

        {/* 2. Main Action Button: + Signaler un incident */}
        <button
          type="button"
          onClick={onOpenReport}
          className="w-full py-3.5 px-4 rounded-xl bg-[#D4AF37] hover:bg-[#c29e2f] active:scale-[0.98] text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-[#D4AF37]/25 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#D4AF37]"
          title="Signaler un incident d'urgence ou de vigilance"
        >
          <PlusCircle className="w-4 h-4 stroke-[2.5]" />
          <span>+ Signaler un incident</span>
        </button>

        {/* 2b. BOUTON ZONE ET SOUS-MODULE DE ZONE (Identique mode PC) */}
        <div className="w-full space-y-2" data-testid="desktop-zone-section">
          <button
            type="button"
            data-testid="desktop-zone-button"
            onClick={onOpenCityMenu}
            className="w-full p-2.5 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/25 hover:border-[#D4AF37]/60 text-[#D4AF37] light:text-[#A98720] transition-all flex items-center justify-between text-left active:scale-[0.99] min-h-[44px] shadow-2xs cursor-pointer"
            title="Sélectionner une zone d'opération manuelle"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 rounded-lg bg-[#D4AF37]/15 text-[#D4AF37] shrink-0">
                <Globe className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-mono font-bold text-[#D4AF37] light:text-[#A98720]">
                    Zone
                  </span>
                  <span className="text-xs font-bold text-[#171513] dark:text-white truncate">
                    • {selectedCity?.flag || '🇨🇮'} {selectedCity?.name || 'Abidjan'}
                  </span>
                </div>
                <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                  Territoire &amp; Zone d&apos;Opération
                </span>
              </div>
            </div>
            <ChevronDown className="w-4 h-4 text-[#D4AF37] shrink-0" />
          </button>

        </div>

        {/* 3. Navigation Sections */}
        <div className="space-y-4 pt-2">
          
          {/* Top Block: Accueil, Sentinelles, Notifications */}
          <div className="space-y-1">
            {TOP_NAV_ITEMS.filter(item => checkItemVisible(item)).map(renderItem)}
          </div>

          {/* Categorized Sections */}
          {NAV_SECTIONS.map((section) => {
            if (!isModuleVisible(section.moduleId, 'drawer')) return null;

            const visibleItems = section.items.filter(item => checkItemVisible(item, section.moduleId));
            if (visibleItems.length === 0) return null;

            return (
              <div key={section.id} className="space-y-1">
                <div className="px-3 text-[10px] font-black uppercase tracking-widest text-[#D4AF37] light:text-[#8C7322]/90">
                  {section.title}
                </div>
                {visibleItems.map(renderItem)}
              </div>
            );
          })}

        </div>
      </div>

      {/* 4. Footer: Citizen Profile */}
      <div className="pt-4 mt-4 border-t border-white/10 light:border-[#E5E0D5]">
        <button
          type="button"
          onClick={onOpenProfile}
          className={`w-full flex items-center gap-3 p-2 rounded-xl transition-colors cursor-pointer group text-left ${
            activeTab === 'profile' || secondaryView === 'profile'
              ? 'bg-[#D4AF37]/15 light:bg-[#D4AF37]/20 border border-[#D4AF37]/40'
              : 'hover:bg-white/5 light:hover:bg-black/5'
          }`}
          title="Accéder à mon profil"
        >
          <UserAvatar
            user={currentUser}
            src={currentUser?.avatar}
            name={currentUser?.name}
            frameId={currentUser?.avatarFrameId}
            auraId={currentUser?.avatarAuraId}
            accessoryId={currentUser?.avatarAccessoryId}
            size={36}
            className="ring-2 ring-[#D4AF37]/50 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-white light:text-gray-900 truncate">
              {currentUser ? getPublicAuthorName(currentUser) : 'Citoyen AfriSOS'}
            </div>
            <div className="text-[11px] text-gray-400 light:text-gray-600 truncate">
              @{currentUser?.publicPseudo || currentUser?.pseudo || 'citoyen'}
            </div>
          </div>
        </button>
      </div>
    </nav>
  );
};

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { FounderDesktopSidebarNav } from '../FounderDesktopSidebarNav';
import { FounderHeader } from '../FounderHeader';
import { FounderModulesNav } from '../FounderModules';
import { AndroidPageLayout } from '../../Navigation/AndroidPageLayout';
import { isFounderOrCofounder, FOUNDER_UID } from '../../../utils/publicIdentity';

// Mock useFounderPendingCounts so FounderDesktopSidebarNav renders reliably in test environment
vi.mock('../../../hooks/useFounderPendingCounts', () => ({
  useFounderPendingCounts: () => ({
    counts: {
      finance: 2,
      financeDocs: [],
      sentinels: 0,
      sentinelsDocs: [],
      moderation: 1,
      moderationDocs: [],
      emergency: 0,
      emergencyDocs: [],
      services: 0,
      servicesDocs: [],
      feedback: 0,
      feedbackDocs: [],
      business: 0,
      businessDocs: [],
      total: 3
    }
  }),
  formatPendingBadge: (count: number) => (count > 0 ? String(count) : '')
}));

const setViewport = (width: number, height: number) => {
  Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { writable: true, configurable: true, value: height });
  window.dispatchEvent(new Event('resize'));
};

describe('Founder PC Adaptation & Sovereignty', () => {
  describe('Founder Access & Rights Validation', () => {
    it('grants access to supreme founder with valid custom claims', () => {
      const user = { uid: 'custom_uid_99', claims: { supremeFounder: true } };
      expect(isFounderOrCofounder(user)).toBe(true);
    });

    it('grants access to founder with official sovereign UID', () => {
      const user = { uid: FOUNDER_UID, email: 'founder@afrisos.org' };
      expect(isFounderOrCofounder(user)).toBe(true);
    });

    it('rejects ordinary users without founder claims or sovereign UID', () => {
      const regularUser = { uid: 'regular_user_99', email: 'citizen@afrisos.org', role: 'user' };
      expect(isFounderOrCofounder(regularUser)).toBe(false);
      expect(isFounderOrCofounder(null)).toBe(false);
      expect(isFounderOrCofounder(undefined)).toBe(false);
    });
  });

  describe('FounderDesktopSidebarNav Component', () => {
    it('renders sovereign elite shortcuts (Vue Souveraine, Œil de Dieu, Pôles)', () => {
      const onSelectTab = vi.fn();
      render(
        <FounderDesktopSidebarNav
          activeTab="overview"
          setActiveTab={onSelectTab}
        />
      );

      expect(screen.getAllByText(/Vue Souveraine/).length).toBeGreaterThan(0);
      expect(screen.getByText(/L'Œil de Dieu/)).toBeTruthy();
      expect(screen.getByText(/Pôles Stratégiques/)).toBeTruthy();
    });

    it('switches tabs when clicking on an elite shortcut', () => {
      const onSelectTab = vi.fn();
      render(
        <FounderDesktopSidebarNav
          activeTab="overview"
          setActiveTab={onSelectTab}
        />
      );

      const godEyeBtn = screen.getByText(/L'Œil de Dieu/);
      fireEvent.click(godEyeBtn);
      expect(onSelectTab).toHaveBeenCalledWith('gods-eye');
    });

    it('filters modules using the search input', () => {
      render(
        <FounderDesktopSidebarNav
          activeTab="overview"
          setActiveTab={vi.fn()}
        />
      );

      const searchInput = screen.getByPlaceholderText(/Filtrer les modules/i);
      fireEvent.change(searchInput, { target: { value: 'Trésorerie' } });

      expect(screen.getByText(/Trésorerie/)).toBeTruthy();
      expect(screen.queryByText(/Gestion Légale/)).toBeNull();
    });
  });

  describe('FounderHeader & FounderModulesNav Wakanda Redesign (360px & 1440px)', () => {
    it.each([
      [360, 800],
      [1440, 900]
    ])(
      'renders at %ipx x %ipx without truncated title or cut-off tabs, with 36px/44px right-aligned action buttons and gold active tab',
      (width, height) => {
        setViewport(width, height);
        const setActiveTab = vi.fn();
        const toggleTheme = vi.fn();
        const openSecurity = vi.fn();

        const { unmount } = render(
          <div>
            <FounderHeader
              activeTab="deployment"
              setActiveTab={setActiveTab}
              criticalIncidentsCount={0}
              globalCrisisMode={false}
              toggleGlobalCrisis={vi.fn()}
              founderTheme="light"
              toggleFounderTheme={toggleTheme}
              onBack={vi.fn()}
              onOpenSecurity={openSecurity}
            />
            <FounderModulesNav
              activeTab="deployment"
              setActiveTab={setActiveTab}
              criticalIncidentsCount={0}
              pendingModerationCount={1}
              pendingSentinelsCount={0}
              onBack={vi.fn()}
            />
          </div>
        );

        // 1. En-tête sombre profond Wakanda avec fin liseré doré (même en thème clair)
        const header = screen.getByTestId('founder-header');
        expect(header.className).toContain('from-[#06080E]');
        expect(header.className).toContain('border-[#D4AF37]/45');

        // 2. Titre complet "AfriSOS · Centre Fondateur" sans classe truncate
        const title = screen.getByTestId('founder-header-title');
        expect(title.textContent).toContain('AfriSOS');
        expect(title.textContent).toContain('Centre Fondateur');
        expect(title.className).not.toContain('truncate');

        // 3. Badge "Vérifié" discret et aligné
        const verifiedBadge = screen.getByTestId('founder-verified-badge');
        expect(verifiedBadge.textContent).toContain('Vérifié');

        // 4. Boutons thème, clé, notifications : visuel 36px (w-9 h-9) et zone tactile 44px (min-w-[44px] min-h-[44px])
        const themeBtn = screen.getByTestId('founder-theme-btn');
        const themeBox = screen.getByTestId('founder-theme-btn-box');
        expect(themeBtn.className).toContain('min-w-[44px]');
        expect(themeBtn.className).toContain('min-h-[44px]');
        expect(themeBox.className).toContain('w-9');
        expect(themeBox.className).toContain('h-9');

        const securityBtn = screen.getByTestId('founder-security-btn');
        const securityBox = screen.getByTestId('founder-security-btn-box');
        expect(securityBtn.className).toContain('min-w-[44px]');
        expect(securityBtn.className).toContain('min-h-[44px]');
        expect(securityBox.className).toContain('w-9');
        expect(securityBox.className).toContain('h-9');

        const notifBtn = screen.getByTestId('founder-notifications-btn');
        const notifBox = screen.getByTestId('founder-notifications-btn-box');
        const notifBadge = screen.getByTestId('founder-notifications-badge');
        expect(notifBtn.className).toContain('min-w-[44px]');
        expect(notifBtn.className).toContain('min-h-[44px]');
        expect(notifBox.className).toContain('w-9');
        expect(notifBox.className).toContain('h-9');
        expect(notifBadge.textContent).toBe('3');

        // 5. Barre d'onglets défilable horizontalement avec libellés complets sans troncature et onglet actif en or
        const mobileTabbar = screen.getByTestId('founder-mobile-tabbar');
        expect(mobileTabbar.className).toContain('overflow-x-auto');
        expect(mobileTabbar.className).toContain('whitespace-nowrap');

        const activeModuleTab = screen.getByTestId('founder-active-module-tab');
        expect(activeModuleTab.textContent).toContain('🚀 Déploiement & Modules');
        expect(activeModuleTab.className).not.toContain('truncate');
        expect(activeModuleTab.className).toContain('from-[#D4AF37]');
        expect(activeModuleTab.className).toContain('to-[#F5D061]');

        const polesTab = screen.getByTestId('founder-poles-tab');
        const godsEyeTab = screen.getByTestId('founder-godseye-tab');
        const modulesDrawerTab = screen.getByTestId('founder-modules-drawer-tab');
        expect(polesTab.textContent).toBe('Pôles');
        expect(godsEyeTab.textContent).toContain('Œil de Dieu');
        expect(modulesDrawerTab.textContent).toContain('Modules');

        unmount();
        setViewport(1024, 768);
      }
    );
  });

  describe('AndroidPageLayout PC Wide Content Mode', () => {
    it('removes the 820px middle column limit when wideContent is true and hides right drawer', () => {
      const { container } = render(
        <AndroidPageLayout
          wideContent={true}
          sidebar={<div data-testid="sidebar">Sidebar</div>}
          rightPanel={undefined}
        >
          <div data-testid="founder-dashboard">Large Founder Grid</div>
        </AndroidPageLayout>
      );

      const middleColumn = container.querySelector('#android-page-layout');
      expect(middleColumn).toBeTruthy();
      expect(middleColumn?.className).toContain('desktop:max-w-none');
      expect(middleColumn?.className).not.toContain('desktop:max-w-[820px]');
      expect(screen.queryByLabelText(/Déplier le tiroir Carte & Alertes/i)).toBeNull();
      expect(screen.getByTestId('founder-dashboard')).toBeTruthy();
    });

    it('keeps the 820px middle column limit and renders right panel handle when wideContent is false', () => {
      const { container } = render(
        <AndroidPageLayout
          wideContent={false}
          sidebar={<div data-testid="sidebar">Sidebar</div>}
          rightPanel={<div data-testid="right-panel">Right Panel</div>}
        >
          <div data-testid="citizen-feed">Standard Feed</div>
        </AndroidPageLayout>
      );

      const middleColumn = container.querySelector('#android-page-layout');
      expect(middleColumn).toBeTruthy();
      expect(middleColumn?.className).toContain('desktop:max-w-[820px]');
      expect(screen.getByLabelText(/Déplier le tiroir Carte & Alertes/i)).toBeTruthy();
    });
  });
});

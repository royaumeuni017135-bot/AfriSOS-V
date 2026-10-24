import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { FounderDesktopSidebarNav } from '../FounderDesktopSidebarNav';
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

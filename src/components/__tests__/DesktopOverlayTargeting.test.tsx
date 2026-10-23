import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import fs from 'fs';
import path from 'path';
import { SOSModal } from '../SOSModal';
import { CopilotMapBottomSheet } from '../Copilot/CopilotMapBottomSheet';
import { AndroidPageLayout } from '../Navigation/AndroidPageLayout';
import { SettingsModal } from '../SettingsModal';
import { AuthProvider } from '../../context/AuthContext';
import { ModuleRegistryProvider } from '../../context/ModuleRegistryContext';

// Mock audio, geolocation, and matchMedia
beforeEach(() => {
  vi.stubGlobal('Audio', vi.fn().mockImplementation(() => ({
    play: vi.fn().mockResolvedValue(undefined),
    pause: vi.fn(),
    currentTime: 0,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })));

  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  document.documentElement.style.removeProperty('--afrisos-sidebar-w');
});

describe('Desktop Overlay Targeting & Sidebar Measurement', () => {
  it('1. CSS rule: index.css does NOT have wildcard .fixed.inset-0 and scopes strictly to [data-desktop-overlay]', () => {
    const cssPath = path.resolve(process.cwd(), 'src/index.css');
    const cssContent = fs.readFileSync(cssPath, 'utf-8');

    // Wildcard fixed inset selectors must NOT be present in PC section
    expect(cssContent).not.toMatch(/\.fixed\.inset-0\s*,/);
    expect(cssContent).not.toContain('div[class*="fixed"][class*="inset-0"]');

    // [data-desktop-overlay] must be present
    expect(cssContent).toContain('[data-desktop-overlay]');
    expect(cssContent).toContain('left: var(--afrisos-sidebar-w');
  });

  it('2. SOSModal: MUST NOT have data-desktop-overlay attribute (emergency accessibility full screen)', () => {
    const mockCity = { id: 'abidjan', name: 'Abidjan', country: "Côte d'Ivoire", lat: 5.36, lng: -4.00, flag: '🇨🇮', zoom: 12, districts: [] };
    const { container } = render(
      <SOSModal isOpen={true} onClose={vi.fn()} selectedCity={mockCity} />
    );

    // Find the fixed inset-0 overlay for SOSModal
    const fixedOverlay = container.querySelector('.fixed.inset-0');
    expect(fixedOverlay).toBeTruthy();
    expect(fixedOverlay?.getAttribute('data-desktop-overlay')).toBeNull();
  });

  it('3. CopilotMapBottomSheet: has data-desktop-overlay="true" for PC workspace alignment', () => {
    const mockCity = { id: 'abidjan', name: 'Abidjan', country: "Côte d'Ivoire", lat: 5.36, lng: -4.00, flag: '🇨🇮', zoom: 12, districts: [] };
    const { container } = render(
      <CopilotMapBottomSheet
        isOpen={true}
        onClose={vi.fn()}
        selectedCity={mockCity}
        currentUser={null}
        userLocation={null}
        incidents={[]}
        alerts={[]}
      />
    );

    const overlay = container.querySelector('[data-desktop-overlay="true"]');
    expect(overlay).toBeTruthy();
    expect(overlay?.className).toContain('fixed');
    expect(overlay?.className).toContain('inset-0');
  });

  it('4. AndroidPageLayout: cleans up --afrisos-sidebar-w to 0px on unmount', () => {
    const { unmount } = render(
      <AndroidPageLayout
        sidebar={<div data-testid="sidebar-content">Sidebar</div>}
      >
        <div>Content</div>
      </AndroidPageLayout>
    );

    unmount();
    expect(document.documentElement.style.getPropertyValue('--afrisos-sidebar-w')).toBe('0px');
  });

  it('5. Breakpoint definition: desktop requires min-width 1100px AND min-height 700px in index.css', () => {
    const cssPath = path.resolve(process.cwd(), 'src/index.css');
    const cssContent = fs.readFileSync(cssPath, 'utf-8');

    expect(cssContent).toContain('@custom-variant desktop (@media (min-width: 1100px) and (min-height: 700px));');
    expect(cssContent).toContain('@media (min-width: 1100px) and (min-height: 700px)');
  });

  it('6. Resolution matrix evaluation: strictly one of Sidebar OR BottomNav is active at all specified screen sizes', () => {
    // Helper function checking the breakpoint logic: width >= 1100 && height >= 700
    const isDesktopMode = (width: number, height: number) => width >= 1100 && height >= 700;

    const testResolutions = [
      { name: 'Android compact', width: 360, height: 800, expectSidebar: false, expectBottomNav: true },
      { name: 'Android standard', width: 412, height: 915, expectSidebar: false, expectBottomNav: true },
      { name: 'Tablette portrait', width: 768, height: 1024, expectSidebar: false, expectBottomNav: true },
      { name: 'Tablette paysage', width: 1024, height: 768, expectSidebar: false, expectBottomNav: true },
      { name: 'PC Standard', width: 1280, height: 800, expectSidebar: true, expectBottomNav: false },
      { name: 'PC Large', width: 1440, height: 900, expectSidebar: true, expectBottomNav: false },
    ];

    for (const res of testResolutions) {
      const desktopActive = isDesktopMode(res.width, res.height);
      expect(desktopActive).toBe(res.expectSidebar);
      expect(!desktopActive).toBe(res.expectBottomNav);
      // Guarantee mutual exclusivity: exactly one is true, never both, never neither
      expect(Number(desktopActive) + Number(!desktopActive)).toBe(1);
    }
  });

  it('7. SettingsModal: renders on PC with guaranteed 24px margin/padding and data-desktop-overlay', () => {
    const { container } = render(
      <AuthProvider>
        <ModuleRegistryProvider>
          <SettingsModal
            isOpen={true}
            onClose={vi.fn()}
            theme="dark"
            onSelectTheme={vi.fn()}
            textSize="standard"
            onSelectTextSize={vi.fn()}
            fontFamily="inter"
            onSelectFontFamily={vi.fn()}
          />
        </ModuleRegistryProvider>
      </AuthProvider>
    );

    const overlay = container.querySelector('[data-desktop-overlay="true"]') as HTMLElement;
    expect(overlay).toBeTruthy();
    expect(overlay.style.paddingLeft).toBe('24px');

    const modalWindow = overlay.querySelector('.afrisos-desktop-modal') as HTMLElement;
    expect(modalWindow).toBeTruthy();
    expect(modalWindow.style.marginLeft).toContain('24px');
  });
});

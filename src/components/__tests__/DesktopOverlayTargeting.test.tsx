import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import fs from 'fs';
import path from 'path';
import { SOSModal } from '../SOSModal';
import { CopilotMapBottomSheet } from '../Copilot/CopilotMapBottomSheet';
import { AndroidPageLayout } from '../Navigation/AndroidPageLayout';

// Mock audio and geolocation
beforeEach(() => {
  vi.stubGlobal('Audio', vi.fn().mockImplementation(() => ({
    play: vi.fn().mockResolvedValue(undefined),
    pause: vi.fn(),
    currentTime: 0,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })));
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
    expect(cssContent).toContain('@custom-variant desktop (@media (min-width: 900px) and (min-height: 600px));');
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
});

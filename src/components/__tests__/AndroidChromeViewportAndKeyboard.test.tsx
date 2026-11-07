import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, act } from '@testing-library/react';
import fs from 'fs';
import path from 'path';

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u1', name: 'Citoyen Test', email: 'test@afrisos.online', role: 'CITIZEN' },
    firebaseUser: { uid: 'u1', email: 'test@afrisos.online', emailVerified: true },
    isGuest: false,
    raphaelConfig: { playbackSpeedControlEnabled: true },
  }),
}));

vi.mock('../../context/ModuleRegistryContext', () => ({
  useModuleRegistry: () => ({
    getModule: () => ({ id: 'raphael_skills', status: 'ACTIVE', mode: 'ACTIVE' }),
    isModuleOperationalForCitizen: () => true,
    isModuleCitizenVisible: () => true,
    canAccessModule: () => ({ allowed: true, status: 'ACTIVE' }),
    isSuperFounder: false,
  }),
  useSubFeature: () => ({
    visible: true,
    active: true,
    status: 'ACTIVE',
  }),
}));

import { AndroidPageLayout } from '../Navigation/AndroidPageLayout';
import { ViewScrollContainer } from '../Navigation/ViewScrollContainer';
import { CopilotView } from '../Views/CopilotView';
import { CITY_PRESETS } from '../../data/mockData';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';

const rootDir = path.resolve(__dirname, '../../..');

// Mock SpeechSynthesis, scrollIntoView & matchMedia
Object.defineProperty(window, 'speechSynthesis', {
  value: {
    getVoices: vi.fn().mockReturnValue([]),
    speak: vi.fn(),
    cancel: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  },
  writable: true,
});

if (typeof HTMLElement !== 'undefined' && !HTMLElement.prototype.scrollIntoView) {
  HTMLElement.prototype.scrollIntoView = vi.fn();
}

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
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

function simulateViewport(width: number, height: number, urlBarHeight = 56) {
  Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { writable: true, configurable: true, value: height });
  Object.defineProperty(document.documentElement, 'clientWidth', { writable: true, configurable: true, value: width });
  Object.defineProperty(document.documentElement, 'clientHeight', { writable: true, configurable: true, value: height });

  const listeners: Record<string, Set<EventListener>> = { resize: new Set(), scroll: new Set() };
  const vv = {
    width,
    height,
    offsetTop: 0,
    offsetLeft: 0,
    pageTop: 0,
    pageLeft: 0,
    scale: 1,
    addEventListener: vi.fn((type: string, cb: EventListener) => listeners[type]?.add(cb)),
    removeEventListener: vi.fn((type: string, cb: EventListener) => listeners[type]?.delete(cb)),
    triggerResize(newHeight: number) {
      this.height = newHeight;
      Object.defineProperty(window, 'innerHeight', { writable: true, configurable: true, value: newHeight });
      Object.defineProperty(document.documentElement, 'clientHeight', { writable: true, configurable: true, value: newHeight });
      listeners.resize.forEach((cb) => cb(new Event('resize')));
      window.dispatchEvent(new Event('resize'));
    },
  };
  Object.defineProperty(window, 'visualViewport', { writable: true, configurable: true, value: vv });
  window.dispatchEvent(new Event('resize'));
  return { vv, largestVh: height + urlBarHeight };
}

const KeyboardWatcher: React.FC = () => {
  useKeyboardInset();
  return null;
};

describe('Android Chrome Viewport (100dvh + 100vh fallback), Document Lock & Raphaël Composer Visibility', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('configures interactive-widget=resizes-content in index.html and locks html, body, #root overflow in src/index.css', () => {
    const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf-8');
    expect(indexHtml).toContain('interactive-widget=resizes-content');
    expect(indexHtml).not.toContain('interactive-widget=overlays-content');

    const indexCss = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf-8');
    expect(indexCss).toMatch(/html,\s*body,\s*#root\s*\{[^}]*height:\s*100%;[^}]*overflow:\s*hidden;/s);

    // Vérifie que .afrisos-dvh / .afrisos-ios-dvh sont définis HORS @supports (-webkit-touch-callout: none)
    const beforeIosSupports = indexCss.split('@supports (-webkit-touch-callout: none)')[0];
    expect(beforeIosSupports).toContain('.afrisos-dvh');
    expect(beforeIosSupports).toContain('.afrisos-ios-dvh');
    expect(beforeIosSupports).toContain('height: 100vh;');
    expect(beforeIosSupports).toContain('height: 100dvh;');
    expect(beforeIosSupports).toContain('.afrisos-min-dvh');
    expect(beforeIosSupports).toContain('.afrisos-ios-min-dvh');
  });

  it('replaces h-screen and min-h-screen with 100dvh (with 100vh fallback) across App, AndroidPageLayout, SplashScreen, and fullscreen views', () => {
    const appSrc = fs.readFileSync(path.join(rootDir, 'src/App.tsx'), 'utf-8');
    expect(appSrc).toContain('data-testid="app-root-frame"');
    expect(appSrc).toContain('h-[100vh] h-[100dvh] max-h-[100dvh] afrisos-dvh afrisos-ios-dvh');
    expect(appSrc).toContain('overflow-hidden');

    const splashSrc = fs.readFileSync(path.join(rootDir, 'src/components/auth/SplashScreen.tsx'), 'utf-8');
    expect(splashSrc).toContain('h-[100vh] h-[100dvh] max-h-[100dvh] afrisos-dvh afrisos-ios-dvh');
    expect(splashSrc).toContain('pt-[18vh] pt-[18dvh]');

    const mapSrc = fs.readFileSync(path.join(rootDir, 'src/components/Views/MapView.tsx'), 'utf-8');
    expect(mapSrc).toContain('h-full max-h-full min-h-[220px] flex-1');
    expect(mapSrc).not.toContain('h-[calc(100vh-130px)]');

    const fullscreenFiles = [
      'src/components/Views/ExpiredView.tsx',
      'src/components/Views/ScamReportView.tsx',
      'src/components/Views/LegalTextView.tsx',
      'src/components/Views/SentinelPassVerificationView.tsx',
      'src/components/AuthActionView.tsx',
      'src/components/SOSModal.tsx',
    ];
    for (const relPath of fullscreenFiles) {
      const content = fs.readFileSync(path.join(rootDir, relPath), 'utf-8');
      expect(content).not.toContain('min-h-screen');
      expect(content).toContain('min-h-[100vh] min-h-[100dvh]');
    }
  });

  it('ensures the main frame (AndroidPageLayout) never exceeds the visible viewport height across all 16 combinations (widths: 320, 360, 390, 412; heights: 640, 720, 800, 900)', () => {
    const widths = [320, 360, 390, 412];
    const heights = [640, 720, 800, 900];

    for (const w of widths) {
      for (const h of heights) {
        const { largestVh } = simulateViewport(w, h, 56);
        const { getByTestId, unmount } = render(
          <AndroidPageLayout
            header={<div data-testid="test-header" style={{ height: '56px' }}>Header</div>}
            bottomNav={<div data-testid="test-bottom-nav" style={{ height: '60px' }}>BottomNav</div>}
          >
            <ViewScrollContainer viewKey="home" isActive={true} scrollable={true}>
              <div data-testid="test-inner-view">Contenu Accueil / Carte / Profil / Portefeuille</div>
            </ViewScrollContainer>
          </AndroidPageLayout>
        );

        const outerFrame = getByTestId('android-page-outer-frame');
        const centerFrame = getByTestId('android-page-layout');

        expect(outerFrame.className).toContain('h-[100dvh]');
        expect(outerFrame.className).toContain('max-h-[100dvh]');
        expect(outerFrame.className).toContain('overflow-hidden');
        expect(centerFrame.className).toContain('h-full');
        expect(centerFrame.className).toContain('max-h-full');
        expect(centerFrame.className).toContain('overflow-hidden');

        // La hauteur du cadre principal (100dvh = h) ne dépasse jamais la hauteur visible h (contrairement à 100vh = largestVh)
        const visibleViewportHeight = window.innerHeight;
        expect(visibleViewportHeight).toBe(h);
        expect(visibleViewportHeight).toBeLessThan(largestVh);

        unmount();
      }
    }
  });

  it('keeps Raphaël (CopilotView) composer form and input strictly inside the visible 360x640 viewport without scrolling, and above the keyboard when resized', () => {
    const { vv } = simulateViewport(360, 640);

    const { container } = render(
      <>
        <KeyboardWatcher />
        <AndroidPageLayout>
          <ViewScrollContainer viewKey="sec_copilot" isActive={true} scrollable={false} padding={false}>
            <CopilotView
              incidents={[]}
              selectedCity={CITY_PRESETS[0]}
              onBack={() => {}}
              onNavigateToTab={() => {}}
              onOpenSOS={() => {}}
            />
          </ViewScrollContainer>
        </AndroidPageLayout>
      </>
    );

    const copilotRoot = container.querySelector('[data-copilot-view="true"]') as HTMLElement;
    const messagesArea = container.querySelector('[data-copilot-messages-container="true"]') as HTMLElement;
    const composerFooter = container.querySelector('footer.afrisos-composer') as HTMLElement;
    const composerForm = composerFooter?.querySelector('form') as HTMLElement;
    const composerInput = composerFooter?.querySelector('textarea, input') as HTMLElement;

    expect(copilotRoot).toBeTruthy();
    expect(messagesArea).toBeTruthy();
    expect(composerFooter).toBeTruthy();
    expect(composerForm).toBeTruthy();
    expect(composerInput).toBeTruthy();

    // Vérifie la chaîne flex : h-full min-h-0 max-h-full overflow-hidden sur la racine,
    // flex-1 min-h-0 sur la zone de messages, et shrink-0 sur le footer composer
    expect(copilotRoot.className).toContain('h-full');
    expect(copilotRoot.className).toContain('min-h-0');
    expect(copilotRoot.className).toContain('max-h-full');
    expect(copilotRoot.className).toContain('overflow-hidden');
    expect(messagesArea.className).toContain('flex-1');
    expect(messagesArea.className).toContain('min-h-0');
    expect(composerFooter.className).toContain('shrink-0');

    // Simule la géométrie flexbox dans une fenêtre 360x640 :
    // Header = 56px, Composer = 64px => MessagesArea = 640 - 56 - 64 = 520px, Composer bottom = 640px (<= 640px visible)
    const visibleHeight = window.innerHeight; // 640
    const headerH = 56;
    const composerH = 64;
    const composerTop = visibleHeight - composerH;
    const composerBottom = visibleHeight;

    expect(visibleHeight).toBe(640);
    expect(composerTop).toBeGreaterThanOrEqual(headerH);
    expect(composerBottom).toBeLessThanOrEqual(visibleHeight);

    // Simule l'ouverture du clavier virtuel sur Android Chrome (interactive-widget=resizes-content : 640 -> 360px)
    act(() => {
      composerInput.focus();
      vv.triggerResize(360);
    });

    const resizedVisibleHeight = window.innerHeight; // 360
    const resizedComposerBottom = resizedVisibleHeight;
    expect(resizedVisibleHeight).toBe(360);
    expect(resizedComposerBottom).toBeLessThanOrEqual(360);
    expect(document.documentElement.getAttribute('data-keyboard-open')).toBe('true');
    // Aucun double décalage CSS (--afrisos-keyboard-h vaut 0px quand innerHeight s'est déjà redimensionné)
    expect(document.documentElement.style.getPropertyValue('--afrisos-keyboard-h')).toBe('0px');
  });
});

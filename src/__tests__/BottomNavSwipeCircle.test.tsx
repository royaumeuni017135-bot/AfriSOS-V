// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { BottomNav } from '../components/Navigation/BottomNav';
import { NavigationConfigService } from '../services/NavigationConfigService';

vi.mock('../context/ModuleRegistryContext', () => ({
  useModuleRegistry: () => ({
    isModuleVisible: () => true,
    getModuleStatus: () => 'ACTIVE',
    isSuperFounder: false,
  }),
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: null,
    firebaseUser: null,
    isSuperFounder: false,
    systemConfig: {},
  }),
}));

vi.mock('../hooks/useFounderMode', () => ({
  useFounderModeActive: () => false,
}));

vi.mock('../hooks/useBarSlot', () => ({
  useBarSlot: () => 'sentinel',
}));

vi.mock('../services/HomeStudioService', () => ({
  DEFAULT_HOME_STUDIO_CONFIG: {
    navigation: { mode: undefined },
  },
  HomeStudioService: {
    subscribeConfig: () => () => {},
  },
}));

describe('BottomNav floating swipe-to-circle gesture', () => {
  beforeEach(() => {
    window.localStorage.clear();
    NavigationConfigService.setUserBarStyle('floating');
    document.documentElement.style.removeProperty('--afrisos-bottom-nav-h');
    document.documentElement.style.removeProperty('--afrisos-sos-shift');
  });

  const swipe = (el: HTMLElement, startX: number, endX: number, startY = 20, endY = 20) => {
    fireEvent.pointerDown(el, { pointerId: 1, clientX: startX, clientY: startY, button: 0, pointerType: 'touch' });
    fireEvent.pointerMove(el, { pointerId: 1, clientX: (startX + endX) / 2, clientY: endY, pointerType: 'touch' });
    fireEvent.pointerMove(el, { pointerId: 1, clientX: endX, clientY: endY, pointerType: 'touch' });
    fireEvent.pointerUp(el, { pointerId: 1, clientX: endX, clientY: endY, pointerType: 'touch' });
  };

  it('replie la barre flottante en cercle Signaler au glissement droite -> gauche sans changer de page, puis se rouvre au glissement vers la droite', () => {
    const onTabChange = vi.fn();
    render(<BottomNav activeTab="map" onTabChange={onTabChange} />);

    const navRoot = screen.getByTestId('bottom-nav');
    expect(navRoot.getAttribute('data-nav-mode')).toBe('floating');
    expect(navRoot.getAttribute('data-nav-collapsed')).toBe('false');

    const floatingBar = screen.getByLabelText('Barre de navigation inférieure');
    swipe(floatingBar, 220, 120);

    // La barre devient un cercle contenant uniquement Signaler et on reste sur la page Carte
    expect(navRoot.getAttribute('data-nav-collapsed')).toBe('circle');
    expect(screen.queryByTestId('bottom-tab-home')).toBeNull();
    expect(screen.queryByTestId('bottom-tab-map')).toBeNull();
    expect(screen.queryByTestId('bottom-nav-collapse-toggle')).toBeNull();
    const circleBtn = screen.getByTestId('nav-report-button');
    expect(circleBtn.getAttribute('data-collapsed-circle')).toBe('true');
    const circleContainer = screen.getByTestId('bottom-nav-circle-container');
    expect(circleContainer.className).toContain('gap-1');
    const expandBtn = screen.getByTestId('bottom-nav-circle-expand');
    expect(expandBtn.className).not.toContain('rounded-full');
    expect(expandBtn.className).toContain('bg-transparent');
    expect(expandBtn.className).toContain('border-0');
    expect(onTabChange).not.toHaveBeenCalled();

    // Glissement vers la droite sur le cercle -> la barre complète se rouvre sans déclencher Signaler
    swipe(circleContainer, 40, 130);
    fireEvent.click(circleBtn);
    expect(navRoot.getAttribute('data-nav-collapsed')).toBe('false');
    expect(screen.getByTestId('bottom-tab-home')).toBeTruthy();
    expect(screen.getByTestId('bottom-tab-map')).toBeTruthy();
    expect(onTabChange).not.toHaveBeenCalled();
  });

  it('ouvre la barre complète au clic sur la flèche nue à côté du bouton Signaler', () => {
    render(<BottomNav activeTab="home" onTabChange={vi.fn()} />);

    swipe(screen.getByLabelText('Barre de navigation inférieure'), 220, 120);
    const expandBtn = screen.getByTestId('bottom-nav-circle-expand');
    fireEvent.click(expandBtn);

    expect(screen.getByTestId('bottom-nav').getAttribute('data-nav-collapsed')).toBe('false');
    expect(screen.getByTestId('bottom-tab-home')).toBeTruthy();
  });

  it('ouvre Signaler au clic court sur le cercle replié', () => {
    const onTabChange = vi.fn();
    render(<BottomNav activeTab="home" onTabChange={onTabChange} />);

    swipe(screen.getByLabelText('Barre de navigation inférieure'), 220, 120);
    const circleBtn = screen.getByTestId('nav-report-button');
    fireEvent.click(circleBtn);

    expect(onTabChange).toHaveBeenCalledTimes(1);
    expect(onTabChange).toHaveBeenCalledWith('report');
  });

  it('ne fonctionne pas en mode collée au bas (fixed) et déplie automatiquement le cercle lors du passage en mode fixed', () => {
    const onTabChange = vi.fn();
    render(<BottomNav activeTab="home" onTabChange={onTabChange} />);

    // Repli en mode flottant
    swipe(screen.getByLabelText('Barre de navigation inférieure'), 220, 120);
    expect(screen.getByTestId('bottom-nav').getAttribute('data-nav-collapsed')).toBe('circle');

    // Passage en mode collée au bas (fixed) -> réouverture forcée
    act(() => {
      NavigationConfigService.setUserBarStyle('fixed');
    });
    const navRoot = screen.getByTestId('bottom-nav');
    expect(navRoot.getAttribute('data-nav-mode')).toBe('fixed');
    expect(navRoot.getAttribute('data-nav-collapsed')).toBe('false');
    expect(screen.getByTestId('bottom-tab-home')).toBeTruthy();

    // Tentative de glissement gauche en mode fixed -> ignorée
    swipe(screen.getByLabelText('Barre de navigation inférieure'), 240, 100);
    expect(navRoot.getAttribute('data-nav-collapsed')).toBe('false');
    expect(screen.getByTestId('bottom-tab-home')).toBeTruthy();
    expect(onTabChange).not.toHaveBeenCalled();
  });
});

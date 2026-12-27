// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { OfflineBanner } from '../components/OfflineBanner';

describe('OfflineBanner floating auto-dismiss pop-up', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: true,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('affiche un pop-up flottant sous l’en-tête lors de la coupure puis disparaît automatiquement', () => {
    render(<OfflineBanner />);
    expect(screen.queryByTestId('offline-banner')).toBeNull();

    act(() => {
      Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: false });
      window.dispatchEvent(new Event('offline'));
    });

    const banner = screen.getByTestId('offline-banner');
    expect(banner.textContent).toContain('Pas de connexion');
    expect(banner.style.top).toContain('5.25rem');

    act(() => {
      vi.advanceTimersByTime(4100);
    });
    expect(screen.queryByTestId('offline-banner')).toBeNull();

    act(() => {
      Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: true });
      window.dispatchEvent(new Event('online'));
    });

    expect(screen.getByTestId('offline-banner').textContent).toContain('Connexion rétablie');

    act(() => {
      vi.advanceTimersByTime(3100);
    });
    expect(screen.queryByTestId('offline-banner')).toBeNull();
  });

  it('peut être fermé manuellement au clic sur le bouton de fermeture', () => {
    render(<OfflineBanner />);

    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(screen.getByTestId('offline-banner')).toBeTruthy();

    fireEvent.click(screen.getByLabelText("Fermer l'alerte réseau"));
    expect(screen.queryByTestId('offline-banner')).toBeNull();
  });
});

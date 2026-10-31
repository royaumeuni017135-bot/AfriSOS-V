import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, act, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom';
import SplashScreen from '../auth/SplashScreen';

describe('SplashScreen — Single Progress Value & Animation Sequence', () => {
  beforeEach(() => {
    cleanup();
    vi.useFakeTimers();
  });

  it('1. Progression unifiée : progresse de 0% à 100% et appelle onDone à la fin de la séquence de 2s', async () => {
    const onDoneMock = vi.fn();

    const { getByRole, getByText } = render(
      <SplashScreen ready={true} onDone={onDoneMock} />
    );

    const progressBar = getByRole('progressbar');
    expect(progressBar).toBeDefined();

    // Avance de 2000ms pour atteindre 100%
    await act(async () => {
      vi.advanceTimersByTime(2000);
      await Promise.resolve();
    });

    expect(getByText(/100 %/i)).toBeDefined();

    // Avance des delais de transition de sortie (150ms + 350ms)
    await act(async () => {
      vi.advanceTimersByTime(500);
      await Promise.resolve();
    });

    expect(onDoneMock).toHaveBeenCalledTimes(1);

    vi.useRealTimers();
  });

  it('2. Attente de la préparation : se stabilise à 95% si ready=false, puis atteint 100% dès que ready=true', async () => {
    const onDoneMock = vi.fn();

    const { rerender, getByText } = render(
      <SplashScreen ready={false} onDone={onDoneMock} />
    );

    // Avance de 2000ms alors que ready=false
    await act(async () => {
      vi.advanceTimersByTime(2000);
      await Promise.resolve();
    });

    // Reste à 95% en attente
    expect(getByText(/95 %/i)).toBeDefined();
    expect(onDoneMock).not.toHaveBeenCalled();

    // Application prête
    rerender(<SplashScreen ready={true} onDone={onDoneMock} />);

    // Avance de 100ms pour atteindre 100%
    await act(async () => {
      vi.advanceTimersByTime(100);
      await Promise.resolve();
    });

    expect(getByText(/100 %/i)).toBeDefined();

    vi.useRealTimers();
  });
});

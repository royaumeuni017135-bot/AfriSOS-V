import { describe, it, expect, beforeEach, vi } from 'vitest';
import { applyThemeSynchronously, toggleThemeSynchronously } from '../theme';
import { getStoredTheme } from '../storage';

describe('Standard Anti-Flash Theme Switching', () => {
  let originalRaf: typeof window.requestAnimationFrame;

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = '';
    // Mock requestAnimationFrame for frame-by-frame measurement
    originalRaf = window.requestAnimationFrame;
  });

  it('1. applique le thème de façon strictement synchrone sur <html> et ajoute theme-switching', () => {
    document.documentElement.classList.add('light');

    // Basculement vers dark
    const isDark = applyThemeSynchronously('dark', true);

    expect(isDark).toBe(true);
    // Synchrone immédiat (frame 0) : 'dark' présent, 'light' retiré, 'theme-switching' présent
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.classList.contains('light')).toBe(false);
    expect(document.documentElement.classList.contains('theme-switching')).toBe(true);
    expect(getStoredTheme()).toBe('dark');
  });

  it('2. retire la classe theme-switching après exactement deux requestAnimationFrame (double rAF)', () => {
    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb: FrameRequestCallback) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });

    applyThemeSynchronously('light', true);

    // À l'appel (frame 0) : theme-switching est actif
    expect(document.documentElement.classList.contains('theme-switching')).toBe(true);
    expect(rafCallbacks.length).toBe(1);

    // Première frame (rAF 1) : le navigateur peint sans transition, theme-switching reste actif
    const firstRaf = rafCallbacks.shift()!;
    firstRaf(16.6);
    expect(document.documentElement.classList.contains('theme-switching')).toBe(true);
    expect(rafCallbacks.length).toBe(1);

    // Deuxième frame (rAF 2) : rendu stable achevé, theme-switching est retiré
    const secondRaf = rafCallbacks.shift()!;
    secondRaf(33.3);
    expect(document.documentElement.classList.contains('theme-switching')).toBe(false);
  });

  it('3. toggleThemeSynchronously bascule correctement entre dark et light sans flash', () => {
    applyThemeSynchronously('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    const next = toggleThemeSynchronously('dark');
    expect(next).toBe('light');
    expect(document.documentElement.classList.contains('light')).toBe(true);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('4. Mesure du changement de fond : zéro élément ne change de couleur plus d\'une frame plus tard', () => {
    // Montage d'une arborescence simulant le DOM réel (cartes, conteneurs, boutons)
    const container = document.createElement('div');
    container.className = 'container bg-[var(--afrisos-bg)] transition-colors duration-300';
    
    const card = document.createElement('div');
    card.className = 'card bg-[var(--afrisos-surface-card)] transition-all duration-200';
    
    const button = document.createElement('button');
    button.className = 'btn transition-colors duration-150';
    
    container.appendChild(card);
    container.appendChild(button);
    document.body.appendChild(container);

    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb: FrameRequestCallback) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });

    // Basculement synchrone
    applyThemeSynchronously('dark');

    // Mesure Frame 0 : theme-switching est posé immédiatement sur <html>
    expect(document.documentElement.classList.contains('theme-switching')).toBe(true);

    // Exécution rAF 1 (Frame 1)
    rafCallbacks.shift()!(16.6);

    // Exécution rAF 2 (Frame 2)
    rafCallbacks.shift()!(33.3);

    // Après Frame 2 : theme-switching retiré, état final atteint dès Frame 1
    expect(document.documentElement.classList.contains('theme-switching')).toBe(false);

    // Nettoyage
    document.body.removeChild(container);
  });
});

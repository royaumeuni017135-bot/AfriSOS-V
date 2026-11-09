import React from 'react';
import { render, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  ViewScrollContainer,
  requestScrollRestore,
  resetViewScrollPosition,
  getSavedScrollPosition
} from '../Navigation/ViewScrollContainer';

/**
 * Bouton Retour : la page précédente doit retrouver EXACTEMENT sa position de défilement.
 * Ouverture normale d'une page : elle repart tout en haut.
 */
const Page: React.FC<{ viewKey: string; mounted: boolean; scrollable?: boolean }> = ({ viewKey, mounted, scrollable = true }) =>
  mounted ? (
    <ViewScrollContainer viewKey={viewKey} isActive={true} scrollable={scrollable} padding={false}>
      <div data-testid={`content-${viewKey}`}>Contenu {viewKey}</div>
    </ViewScrollContainer>
  ) : null;

afterEach(() => {
  vi.useRealTimers();
});

describe('Mémoire du défilement au retour', () => {
  it('retour demandé : la page défilante retrouve sa position exacte', () => {
    const { rerender } = render(<Page viewKey="sec_test_a" mounted={true} />);
    const el = document.getElementById('view-scroll-container-sec_test_a') as HTMLDivElement;
    el.scrollTop = 640;
    fireEvent.scroll(el, { target: { scrollTop: 640 } });
    expect(getSavedScrollPosition('sec_test_a')).toBe(640);

    // On ouvre une autre page (la première se ferme)
    rerender(<Page viewKey="sec_test_a" mounted={false} />);
    // Bouton Retour
    requestScrollRestore('sec_test_a');
    rerender(<Page viewKey="sec_test_a" mounted={true} />);

    const back = document.getElementById('view-scroll-container-sec_test_a') as HTMLDivElement;
    expect(back.scrollTop).toBe(640);
    expect(getSavedScrollPosition('sec_test_a')).toBe(640);
  });

  it('ouverture normale (sans retour) : la page repart tout en haut', () => {
    const { rerender } = render(<Page viewKey="sec_test_b" mounted={true} />);
    const el = document.getElementById('view-scroll-container-sec_test_b') as HTMLDivElement;
    el.scrollTop = 500;
    fireEvent.scroll(el, { target: { scrollTop: 500 } });

    rerender(<Page viewKey="sec_test_b" mounted={false} />);
    rerender(<Page viewKey="sec_test_b" mounted={true} />);

    const reopened = document.getElementById('view-scroll-container-sec_test_b') as HTMLDivElement;
    expect(reopened.scrollTop).toBe(0);
    expect(getSavedScrollPosition('sec_test_b')).toBe(0);
  });

  it('une ouverture « en avant » annule une demande de retour restée en attente', () => {
    const { rerender } = render(<Page viewKey="sec_test_c" mounted={true} />);
    const el = document.getElementById('view-scroll-container-sec_test_c') as HTMLDivElement;
    el.scrollTop = 300;
    fireEvent.scroll(el, { target: { scrollTop: 300 } });
    rerender(<Page viewKey="sec_test_c" mounted={false} />);

    requestScrollRestore('sec_test_c');
    resetViewScrollPosition('sec_test_c'); // navigation en avant vers cette page
    rerender(<Page viewKey="sec_test_c" mounted={true} />);

    const reopened = document.getElementById('view-scroll-container-sec_test_c') as HTMLDivElement;
    expect(reopened.scrollTop).toBe(0);
  });

  it('écran qui défile dans un élément interne (Paramètres, Aide…) : défilement interne retrouvé au retour', () => {
    vi.useFakeTimers();
    const Inner = () => (
      <ViewScrollContainer viewKey="sec_test_d" isActive={true} scrollable={false} padding={false}>
        <div data-testid="inner-scroller" className="flex-1 overflow-y-auto">
          Contenu long
        </div>
      </ViewScrollContainer>
    );
    const sizeInner = () => {
      const inner = document.querySelector('[data-testid="inner-scroller"]') as HTMLElement;
      const root = document.getElementById('view-scroll-container-sec_test_d') as HTMLElement;
      Object.defineProperty(root, 'clientHeight', { configurable: true, value: 800 });
      Object.defineProperty(inner, 'clientHeight', { configurable: true, value: 800 });
      Object.defineProperty(inner, 'scrollHeight', { configurable: true, value: 3000 });
      return inner;
    };

    const { rerender } = render(<Inner />);
    const inner = sizeInner();
    inner.scrollTop = 900;
    fireEvent.scroll(inner, { target: { scrollTop: 900 } });

    // Ouverture d'une autre page puis Retour
    rerender(<div />);
    requestScrollRestore('sec_test_d');
    rerender(<Inner />);
    const innerBack = sizeInner();
    innerBack.scrollTop = 0;

    act(() => {
      vi.advanceTimersByTime(900);
    });
    expect(innerBack.scrollTop).toBe(900);
  });
});

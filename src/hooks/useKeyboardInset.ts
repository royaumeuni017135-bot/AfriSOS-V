import { useState, useEffect, useCallback } from 'react';

export interface KeyboardInsetInfo {
  keyboardInset: number;
  isKeyboardOpen: boolean;
}

function updateGlobalCssVar(inset: number) {
  if (typeof document === 'undefined' || !document.documentElement) return;
  const pxValue = `${inset}px`;
  document.documentElement.style.setProperty('--afrisos-keyboard-h', pxValue);
  document.documentElement.setAttribute('data-keyboard-open', inset > 0 ? 'true' : 'false');
}

/**
 * Hook universel détectant la hauteur occupée par le clavier virtuel sur mobile.
 * 
 * Fonctionne en synergie avec `interactive-widget=overlays-content` dans le viewport meta :
 * - Le viewport de mise en page (layout viewport / page) n'est PAS redimensionné ni compressé.
 * - `window.visualViewport` reflète la portion visible non couverte par le clavier.
 * - Écrit la variable CSS globale `--afrisos-keyboard-h` sur `document.documentElement`.
 * - Retourne 0 sur PC (largeur >= 1100px ET hauteur >= 700px) ou quand aucun clavier virtuel n'est levé.
 */
export function useKeyboardInset(minThreshold: number = 60): KeyboardInsetInfo {
  const [inset, setInset] = useState<number>(0);

  const calculateInset = useCallback(() => {
    if (typeof window === 'undefined') return 0;

    // Mode PC (largeur >= 1100px ET hauteur >= 700px) : forcer 0
    if (window.innerWidth >= 1100 && window.innerHeight >= 700) {
      return 0;
    }

    const vv = window.visualViewport;
    if (!vv) return 0;

    const layoutHeight = window.innerHeight;
    const visualBottom = vv.height + vv.offsetTop;
    const rawDiff = layoutHeight - visualBottom;

    // Filtre les légères variations de la barre d'adresse du navigateur (généralement < 50px)
    if (rawDiff >= minThreshold) {
      return Math.max(0, Math.round(rawDiff));
    }
    return 0;
  }, [minThreshold]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const scrollToActiveInput = (currentInset: number) => {
      if (currentInset <= 0) return;
      const activeEl = document.activeElement;
      if (!activeEl) return;
      const tagName = activeEl.tagName.toUpperCase();
      const isEditable = tagName === 'INPUT' || tagName === 'TEXTAREA' || activeEl.getAttribute('contenteditable') === 'true';
      if (isEditable) {
        try {
          activeEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        } catch {}
      }
    };

    const update = () => {
      const nextInset = calculateInset();
      updateGlobalCssVar(nextInset);
      setInset(prev => {
        if (prev !== nextInset) {
          if (nextInset > 0) {
            setTimeout(() => scrollToActiveInput(nextInset), 50);
          }
          return nextInset;
        }
        return prev;
      });
    };

    const handleFocusOut = () => {
      if (timeoutId !== null) clearTimeout(timeoutId);
      timeoutId = setTimeout(update, 120);
    };

    const handleFocusIn = () => {
      update();
    };

    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', update);
      vv.addEventListener('scroll', update);
    }
    window.addEventListener('resize', update);
    window.addEventListener('focusin', handleFocusIn);
    window.addEventListener('focusout', handleFocusOut);

    // Évaluation initiale
    update();

    return () => {
      if (timeoutId !== null) clearTimeout(timeoutId);
      if (vv) {
        vv.removeEventListener('resize', update);
        vv.removeEventListener('scroll', update);
      }
      window.removeEventListener('resize', update);
      window.removeEventListener('focusin', handleFocusIn);
      window.removeEventListener('focusout', handleFocusOut);
    };
  }, [calculateInset]);

  return {
    keyboardInset: inset,
    isKeyboardOpen: inset > 0
  };
}

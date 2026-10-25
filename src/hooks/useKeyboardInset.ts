import { useState, useEffect, useCallback } from 'react';

export interface KeyboardInsetInfo {
  keyboardInset: number;
  isKeyboardOpen: boolean;
}

/**
 * Hook universel détectant la hauteur occupée par le clavier virtuel sur mobile.
 * 
 * Fonctionne en synergie avec `interactive-widget=overlays-content` dans le viewport meta :
 * - Le viewport de mise en page (layout viewport / page) n'est PAS redimensionné ni compressé.
 * - `window.visualViewport` reflète la portion visible non couverte par le clavier.
 * - Retourne 0 sur PC / tablettes avec clavier physique ou quand aucun clavier virtuel n'est levé.
 */
export function useKeyboardInset(minThreshold: number = 60): KeyboardInsetInfo {
  const [inset, setInset] = useState<number>(0);

  const calculateInset = useCallback(() => {
    if (typeof window === 'undefined') return 0;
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
    const update = () => {
      const nextInset = calculateInset();
      setInset(prev => (prev !== nextInset ? nextInset : prev));
    };

    const handleFocusOut = () => {
      if (timeoutId !== null) clearTimeout(timeoutId);
      timeoutId = setTimeout(update, 120);
    };

    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', update);
      vv.addEventListener('scroll', update);
    }
    window.addEventListener('resize', update);
    window.addEventListener('focusin', update);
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
      window.removeEventListener('focusin', update);
      window.removeEventListener('focusout', handleFocusOut);
    };
  }, [calculateInset]);

  return {
    keyboardInset: inset,
    isKeyboardOpen: inset > 0
  };
}

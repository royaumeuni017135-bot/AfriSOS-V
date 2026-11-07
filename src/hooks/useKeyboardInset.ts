import { useState, useEffect, useCallback, useRef } from 'react';

export interface KeyboardInsetInfo {
  keyboardInset: number;
  rawKeyboardInset: number;
  isKeyboardOpen: boolean;
  initialInnerHeight: number;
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
 * Combine l'API VirtualKeyboard (navigator.virtualKeyboard), visualViewport, et un calcul
 * adaptatif soustrayant le redimensionnement du layout viewport (window.innerHeight)
 * afin d'éviter les doubles décalages sur Android Chrome.
 */
export function useKeyboardInset(minThreshold: number = 60): KeyboardInsetInfo {
  const [inset, setInset] = useState<number>(0);
  const [rawInset, setRawInset] = useState<number>(0);
  const [keyboardOpenState, setKeyboardOpenState] = useState<boolean>(false);
  const initialInnerHeightRef = useRef<number>(
    typeof window !== 'undefined'
      ? Math.max(window.innerHeight || 0, window.visualViewport?.height || 0)
      : 0
  );

  // Avec interactive-widget=resizes-content dans index.html, on laisse le navigateur
  // redimensionner nativement la page sur Android Chrome (overlaysContent = false)
  useEffect(() => {
    if (typeof navigator !== 'undefined' && 'virtualKeyboard' in navigator) {
      try {
        (navigator as any).virtualKeyboard.overlaysContent = false;
      } catch {
        // Ignore si en lecture seule
      }
    }
  }, []);

  const updateInitialHeightIfNeeded = useCallback((currentHeight: number, isEditableActive: boolean) => {
    if (!isEditableActive) {
      if (currentHeight > initialInnerHeightRef.current || Math.abs(currentHeight - initialInnerHeightRef.current) > 150) {
        initialInnerHeightRef.current = currentHeight;
      }
    }
  }, []);

  const calculateInset = useCallback(() => {
    if (typeof window === 'undefined') return { effectiveInset: 0, rawDiff: 0, isOpen: false };

    // Mode PC / Tablette large (largeur >= 1100px ET hauteur >= 700px) : forcer 0
    if (window.innerWidth >= 1100 && window.innerHeight >= 700) {
      return { effectiveInset: 0, rawDiff: 0, isOpen: false };
    }

    const activeEl = document.activeElement;
    const isEditable = Boolean(
      activeEl &&
      (activeEl.tagName === 'INPUT' ||
       activeEl.tagName === 'TEXTAREA' ||
       activeEl.getAttribute('contenteditable') === 'true')
    );

    updateInitialHeightIfNeeded(window.innerHeight, isEditable);

    // 1. Détection via VirtualKeyboard API si supporté
    let rawDiff = 0;
    if (typeof navigator !== 'undefined' && 'virtualKeyboard' in navigator) {
      const vkRect = (navigator as any).virtualKeyboard?.boundingRect;
      if (vkRect && vkRect.height > 0) {
        rawDiff = vkRect.height;
      }
    }

    // 2. Secours via window.visualViewport
    if (rawDiff <= 0) {
      const vv = window.visualViewport;
      if (vv) {
        const layoutHeight = window.innerHeight;
        const visualBottom = vv.height + vv.offsetTop;
        const computedDiff = layoutHeight - visualBottom;
        if (computedDiff >= minThreshold) {
          rawDiff = computedDiff;
        }
      }
    }

    // 3. Gestion du cas où le navigateur redimensionne le layout viewport (interactive-widget=resizes-content)
    // Quand innerHeight diminue, les éléments 'bottom: 0' et 100dvh sont DÉJÀ remontés par l'OS.
    // L'inset effectif à appliquer est la différence entre la hauteur brute du clavier et la réduction de innerHeight.
    const deltaH = isEditable ? Math.max(0, initialInnerHeightRef.current - window.innerHeight) : 0;
    const effectiveRawDiff = Math.max(rawDiff, deltaH >= minThreshold ? deltaH : 0);
    const effectiveInset = Math.max(0, Math.round(rawDiff - deltaH));
    const isOpen = effectiveInset > 0 || deltaH >= minThreshold;

    return {
      effectiveInset,
      rawDiff: Math.max(0, Math.round(effectiveRawDiff)),
      isOpen
    };
  }, [minThreshold, updateInitialHeightIfNeeded]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const scrollToActiveInputCenter = () => {
      const activeEl = document.activeElement as HTMLElement | null;
      if (!activeEl) return;
      const tagName = activeEl.tagName.toUpperCase();
      const isEditable = tagName === 'INPUT' || tagName === 'TEXTAREA' || activeEl.getAttribute('contenteditable') === 'true';
      if (isEditable && !activeEl.closest?.('.afrisos-composer')) {
        try {
          activeEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
        } catch {}
      }
    };

    const update = () => {
      const { effectiveInset, rawDiff, isOpen } = calculateInset();
      updateGlobalCssVar(effectiveInset);
      if (typeof document !== 'undefined' && document.documentElement) {
        document.documentElement.setAttribute('data-keyboard-open', isOpen ? 'true' : 'false');
      }
      setKeyboardOpenState(isOpen);
      setInset(prev => {
        if (prev !== effectiveInset) {
          if (effectiveInset > 0) {
            setTimeout(() => scrollToActiveInputCenter(), 50);
          }
          return effectiveInset;
        }
        return prev;
      });
      setRawInset(rawDiff);
    };

    const handleFocusOut = () => {
      if (timeoutId !== null) clearTimeout(timeoutId);
      timeoutId = setTimeout(update, 120);
    };

    const handleFocusIn = () => {
      update();
      setTimeout(scrollToActiveInputCenter, 250);
      setTimeout(scrollToActiveInputCenter, 500);
    };

    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', update);
      vv.addEventListener('scroll', update);
    }

    if (typeof navigator !== 'undefined' && 'virtualKeyboard' in navigator) {
      try {
        (navigator as any).virtualKeyboard.addEventListener('geometrychange', update);
      } catch {}
    }

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && typeof document !== 'undefined' && document.documentElement) {
      ro = new ResizeObserver(() => {
        update();
      });
      ro.observe(document.documentElement);
    }

    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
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
      if (typeof navigator !== 'undefined' && 'virtualKeyboard' in navigator) {
        try {
          (navigator as any).virtualKeyboard.removeEventListener('geometrychange', update);
        } catch {}
      }
      if (ro) {
        ro.disconnect();
      }
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      window.removeEventListener('focusin', handleFocusIn);
      window.removeEventListener('focusout', handleFocusOut);
    };
  }, [calculateInset]);

  return {
    keyboardInset: inset,
    rawKeyboardInset: rawInset,
    isKeyboardOpen: keyboardOpenState,
    initialInnerHeight: initialInnerHeightRef.current
  };
}


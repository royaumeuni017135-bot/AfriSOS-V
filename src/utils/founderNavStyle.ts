import { useState, useEffect } from 'react';

export type FounderBottomBarStyle = 'docked' | 'floating';

export const FOUNDER_BOTTOM_BAR_STYLE_KEY = 'afrisos_founder_bottom_bar_style_v1';
export const FOUNDER_BOTTOM_BAR_EVENT = 'afrisos:founder-bottom-bar-style';

export function getFounderBottomBarStyle(): FounderBottomBarStyle {
  if (typeof window === 'undefined') return 'docked';
  try {
    const raw = window.localStorage.getItem(FOUNDER_BOTTOM_BAR_STYLE_KEY);
    if (raw === 'floating') return 'floating';
    return 'docked';
  } catch {
    return 'docked';
  }
}

export function setFounderBottomBarStyle(style: FounderBottomBarStyle): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FOUNDER_BOTTOM_BAR_STYLE_KEY, style);
    window.dispatchEvent(new CustomEvent(FOUNDER_BOTTOM_BAR_EVENT, { detail: style }));
  } catch {
    // ignore storage errors
  }
}

export function useFounderBottomBarStyle(): [FounderBottomBarStyle, (next: FounderBottomBarStyle) => void] {
  const [style, setStyleState] = useState<FounderBottomBarStyle>(() => getFounderBottomBarStyle());

  useEffect(() => {
    const handle = (e: Event) => {
      const ce = e as CustomEvent<FounderBottomBarStyle>;
      if (ce.detail === 'docked' || ce.detail === 'floating') {
        setStyleState(ce.detail);
      } else {
        setStyleState(getFounderBottomBarStyle());
      }
    };
    window.addEventListener(FOUNDER_BOTTOM_BAR_EVENT, handle);
    return () => window.removeEventListener(FOUNDER_BOTTOM_BAR_EVENT, handle);
  }, []);

  return [
    style,
    (next: FounderBottomBarStyle) => {
      setStyleState(next);
      setFounderBottomBarStyle(next);
    }
  ];
}

import React, { useState, useEffect } from 'react';

export function KeyboardDebugOverlay() {
  const [showDebug, setShowDebug] = useState<boolean>(false);
  const [metrics, setMetrics] = useState({
    windowInnerHeight: 0,
    windowInnerWidth: 0,
    visualViewportHeight: 0,
    visualViewportOffsetTop: 0,
    calculatedCssVar: '0px',
    hasVirtualKeyboard: false,
    vkOverlaysContent: false,
    vkRectHeight: 0,
    chromeVersion: 'N/A',
    activeElementTag: 'NONE'
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isKbDebug = window.location.search.includes('kbdebug=1');
    setShowDebug(isKbDebug);

    if (!isKbDebug) return;

    const getChromeVersion = () => {
      const ua = navigator.userAgent;
      const match = ua.match(/Chrome\/([0-9.]+)/) || ua.match(/CriOS\/([0-9.]+)/);
      return match ? match[1] : 'Non-Chrome';
    };

    const updateMetrics = () => {
      const vv = window.visualViewport;
      const hasVK = typeof navigator !== 'undefined' && 'virtualKeyboard' in navigator;
      const vkObj = hasVK ? (navigator as any).virtualKeyboard : null;
      const cssVar = document.documentElement.style.getPropertyValue('--afrisos-keyboard-h') ||
        getComputedStyle(document.documentElement).getPropertyValue('--afrisos-keyboard-h') || '0px';

      const active = document.activeElement;
      const activeTag = active ? `${active.tagName}${active.id ? '#' + active.id : ''}` : 'NONE';

      setMetrics({
        windowInnerHeight: window.innerHeight,
        windowInnerWidth: window.innerWidth,
        visualViewportHeight: vv ? Math.round(vv.height) : 0,
        visualViewportOffsetTop: vv ? Math.round(vv.offsetTop) : 0,
        calculatedCssVar: cssVar.trim(),
        hasVirtualKeyboard: hasVK,
        vkOverlaysContent: vkObj ? Boolean(vkObj.overlaysContent) : false,
        vkRectHeight: vkObj && vkObj.boundingRect ? Math.round(vkObj.boundingRect.height) : 0,
        chromeVersion: getChromeVersion(),
        activeElementTag: activeTag
      });
    };

    updateMetrics();

    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', updateMetrics);
      vv.addEventListener('scroll', updateMetrics);
    }
    if (typeof navigator !== 'undefined' && 'virtualKeyboard' in navigator) {
      try {
        (navigator as any).virtualKeyboard.addEventListener('geometrychange', updateMetrics);
      } catch {}
    }
    window.addEventListener('resize', updateMetrics);
    window.addEventListener('focusin', updateMetrics);
    window.addEventListener('focusout', updateMetrics);

    const interval = setInterval(updateMetrics, 500);

    return () => {
      clearInterval(interval);
      if (vv) {
        vv.removeEventListener('resize', updateMetrics);
        vv.removeEventListener('scroll', updateMetrics);
      }
      if (typeof navigator !== 'undefined' && 'virtualKeyboard' in navigator) {
        try {
          (navigator as any).virtualKeyboard.removeEventListener('geometrychange', updateMetrics);
        } catch {}
      }
      window.removeEventListener('resize', updateMetrics);
      window.removeEventListener('focusin', updateMetrics);
      window.removeEventListener('focusout', updateMetrics);
    };
  }, []);

  if (!showDebug) return null;

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 99999,
        backgroundColor: 'rgba(15, 23, 42, 0.94)',
        color: '#38bdf8',
        backdropFilter: 'blur(8px)',
        borderBottom: '1px solid rgba(56, 189, 248, 0.3)',
        padding: '6px 10px',
        fontSize: '11px',
        fontFamily: 'monospace',
        lineHeight: '1.4',
        pointerEvents: 'none',
        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.4)'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', color: '#f8fafc', marginBottom: '2px' }}>
        <span>🔍 KEYBOARD DEBUG PANEL (?kbdebug=1)</span>
        <span style={{ color: '#a7f3d0' }}>Chrome: {metrics.chromeVersion}</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2px 8px' }}>
        <div>window.innerHeight: <strong style={{ color: '#facc15' }}>{metrics.windowInnerHeight}px</strong></div>
        <div>visualViewport.height: <strong style={{ color: '#facc15' }}>{metrics.visualViewportHeight}px</strong></div>
        <div>visualViewport.offsetTop: <strong style={{ color: '#facc15' }}>{metrics.visualViewportOffsetTop}px</strong></div>
        <div>--afrisos-keyboard-h: <strong style={{ color: '#4ade80' }}>{metrics.calculatedCssVar}</strong></div>
        <div>virtualKeyboard API: <strong style={{ color: metrics.hasVirtualKeyboard ? '#4ade80' : '#f87171' }}>{metrics.hasVirtualKeyboard ? 'YES' : 'NO'}</strong></div>
        <div>overlaysContent: <strong style={{ color: metrics.vkOverlaysContent ? '#4ade80' : '#f87171' }}>{metrics.vkOverlaysContent ? 'true' : 'false'}</strong></div>
        <div>vkRect.height: <strong style={{ color: '#facc15' }}>{metrics.vkRectHeight}px</strong></div>
        <div>activeEl: <strong style={{ color: '#e0e7ff' }}>{metrics.activeElementTag}</strong></div>
      </div>
    </div>
  );
}

import React, { useState } from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { AndroidPageLayout } from '../AndroidPageLayout';
import { BottomNav, MainTab } from '../BottomNav';
import { ModuleRegistryProvider } from '../../../context/ModuleRegistryContext';
import { AuthProvider } from '../../../context/AuthContext';

// Global mock for ResizeObserver if needed in jsdom
if (typeof window.ResizeObserver === 'undefined') {
  class MockResizeObserver {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  }
  window.ResizeObserver = MockResizeObserver as any;
}

describe('Anti-Loop Layout Tests — Proof of No Repeated Re-renders or Empty CSS Writes', () => {
  beforeEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('1. AndroidPageLayout: Re-rendering parent with new inline header prop does NOT cause infinite re-renders or repeated setProperty calls', () => {
    const setPropertySpy = vi.spyOn(document.documentElement.style, 'setProperty');

    let renderCount = 0;
    const TestContainer = () => {
      const [count, setCount] = useState(0);
      renderCount++;

      return (
        <div>
          <button data-testid="test-inc-btn" onClick={() => setCount(c => c + 1)}>
            Increment {count}
          </button>
          <AndroidPageLayout
            header={<div data-testid="header-content">Header {count}</div>}
            bottomNav={<div data-testid="bottom-content">Bottom Nav</div>}
            sidebar={<div data-testid="sidebar-content">Sidebar</div>}
          >
            <div data-testid="main-content">Content {count}</div>
          </AndroidPageLayout>
        </div>
      );
    };

    const { getByTestId } = render(<TestContainer />);
    
    // Initial render count should be 1
    expect(renderCount).toBe(1);

    const initialSetPropertyCalls = setPropertySpy.mock.calls.length;

    // Trigger state change in parent (simulating button click / tab change)
    fireEvent.click(getByTestId('test-inc-btn'));

    // Parent re-rendered exactly once
    expect(renderCount).toBe(2);

    // Number of new setProperty calls must be strictly bounded (0 or minimal if values unchanged)
    const callsAfterClick = setPropertySpy.mock.calls.length - initialSetPropertyCalls;
    expect(callsAfterClick).toBeLessThanOrEqual(3);

    // Trigger second click
    fireEvent.click(getByTestId('test-inc-btn'));
    expect(renderCount).toBe(3);
  });

  it('2. BottomNav: Tab change does not set --afrisos-bottom-nav-h to 0px and back repeatedly', () => {
    const setPropertySpy = vi.spyOn(document.documentElement.style, 'setProperty');

    const TestBottomNavWrapper = () => {
      const [tab, setTab] = useState<MainTab>('home');
      return (
        <AuthProvider>
          <ModuleRegistryProvider>
            <BottomNav activeTab={tab} onTabChange={setTab} />
            <button data-testid="switch-tab-btn" onClick={() => setTab('map')}>Switch to Map</button>
          </ModuleRegistryProvider>
        </AuthProvider>
      );
    };

    const { getByTestId } = render(<TestBottomNavWrapper />);

    const setPropCalls = setPropertySpy.mock.calls.map(c => [c[0], c[1]]);
    
    // Switch tab
    fireEvent.click(getByTestId('switch-tab-btn'));

    const newSetPropCalls = setPropertySpy.mock.calls.slice(setPropCalls.length).map(c => [c[0], c[1]]);
    
    // Changing activeTab without changing bottomNav height MUST NOT issue unnecessary setProperty calls for height
    const zeroResets = newSetPropCalls.filter(c => c[0] === '--afrisos-bottom-nav-h' && c[1] === '0px');
    expect(zeroResets.length).toBe(0);
  });
});

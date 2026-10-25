import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useKeyboardInset } from '../useKeyboardInset';

describe('useKeyboardInset hook', () => {
  const originalVisualViewport = window.visualViewport;

  beforeEach(() => {
    Object.defineProperty(window, 'innerHeight', {
      writable: true,
      configurable: true,
      value: 800
    });
  });

  afterEach(() => {
    Object.defineProperty(window, 'visualViewport', {
      writable: true,
      configurable: true,
      value: originalVisualViewport
    });
  });

  it('returns 0 inset and isKeyboardOpen: false when visualViewport equals innerHeight (desktop / no virtual keyboard)', () => {
    Object.defineProperty(window, 'visualViewport', {
      writable: true,
      configurable: true,
      value: {
        height: 800,
        offsetTop: 0,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn()
      }
    });

    const { result } = renderHook(() => useKeyboardInset());
    expect(result.current.keyboardInset).toBe(0);
    expect(result.current.isKeyboardOpen).toBe(false);
  });

  it('detects virtual keyboard height when visualViewport shrinks beyond threshold', () => {
    const listeners: Record<string, Function[]> = {};
    const mockVv = {
      height: 800,
      offsetTop: 0,
      addEventListener: vi.fn((event, handler) => {
        listeners[event] = listeners[event] || [];
        listeners[event].push(handler);
      }),
      removeEventListener: vi.fn()
    };

    Object.defineProperty(window, 'visualViewport', {
      writable: true,
      configurable: true,
      value: mockVv
    });

    const { result } = renderHook(() => useKeyboardInset());
    expect(result.current.keyboardInset).toBe(0);
    expect(result.current.isKeyboardOpen).toBe(false);

    // Simulate virtual keyboard appearance: height reduces from 800 to 520 (inset = 280)
    act(() => {
      mockVv.height = 520;
      listeners['resize']?.forEach(fn => fn());
    });

    expect(result.current.keyboardInset).toBe(280);
    expect(result.current.isKeyboardOpen).toBe(true);
    expect(document.documentElement.style.getPropertyValue('--afrisos-keyboard-h')).toBe('280px');

    // Simulate virtual keyboard closing
    act(() => {
      mockVv.height = 800;
      listeners['resize']?.forEach(fn => fn());
    });

    expect(result.current.keyboardInset).toBe(0);
    expect(result.current.isKeyboardOpen).toBe(false);
    expect(document.documentElement.style.getPropertyValue('--afrisos-keyboard-h')).toBe('0px');
  });

  it('forces 0 inset and isKeyboardOpen: false on PC screens (width >= 1100 && height >= 700)', () => {
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 1200 });
    Object.defineProperty(window, 'innerHeight', { writable: true, configurable: true, value: 800 });

    const mockVv = {
      height: 500,
      offsetTop: 0,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    };

    Object.defineProperty(window, 'visualViewport', {
      writable: true,
      configurable: true,
      value: mockVv
    });

    const { result } = renderHook(() => useKeyboardInset());
    expect(result.current.keyboardInset).toBe(0);
    expect(result.current.isKeyboardOpen).toBe(false);
    expect(document.documentElement.style.getPropertyValue('--afrisos-keyboard-h')).toBe('0px');
  });

  it('ignores minor variations below threshold (e.g. browser address bar collapse)', () => {
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 390 });
    Object.defineProperty(window, 'innerHeight', { writable: true, configurable: true, value: 800 });

    const listeners: Record<string, Function[]> = {};
    const mockVv = {
      height: 800,
      offsetTop: 0,
      addEventListener: vi.fn((event, handler) => {
        listeners[event] = listeners[event] || [];
        listeners[event].push(handler);
      }),
      removeEventListener: vi.fn()
    };

    Object.defineProperty(window, 'visualViewport', {
      writable: true,
      configurable: true,
      value: mockVv
    });

    const { result } = renderHook(() => useKeyboardInset(60));

    // Address bar height shift: 35px (< 60px)
    act(() => {
      mockVv.height = 765;
      listeners['resize']?.forEach(fn => fn());
    });

    expect(result.current.keyboardInset).toBe(0);
    expect(result.current.isKeyboardOpen).toBe(false);
  });
});

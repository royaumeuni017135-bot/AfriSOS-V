import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { ModuleRegistryProvider, useModuleRegistry } from '../../context/ModuleRegistryContext';
import { AuthProvider } from '../../context/AuthContext';
import { ModuleRegistryRepository } from '../../repositories/ModuleRegistryRepository';
import { CANONICAL_DEFAULT_MODULES } from '../../config/defaultModules';

const CACHE_KEY = 'afrisos_module_registry_cache_v1';

// Test consumer component
const TestModuleConsumer: React.FC = () => {
  const { isModuleVisible, isModuleOperationalForCitizen, loading, hasCache } = useModuleRegistry();

  return (
    <div>
      <div data-testid="loading-state">{loading ? 'LOADING' : 'READY'}</div>
      <div data-testid="has-cache-state">{hasCache ? 'HAS_CACHE' : 'NO_CACHE'}</div>
      <div data-testid="sos-button">{isModuleVisible('sos') ? 'SOS_VISIBLE' : 'SOS_HIDDEN'}</div>
      <div data-testid="header">{isModuleVisible('header') ? 'HEADER_VISIBLE' : 'HEADER_HIDDEN'}</div>
      <div data-testid="report-button">{isModuleVisible('report') ? 'REPORT_VISIBLE' : 'REPORT_HIDDEN'}</div>
      <div data-testid="services-module">{isModuleVisible('services') ? 'SERVICES_VISIBLE' : 'SERVICES_HIDDEN'}</div>
      <div data-testid="pro-dashboard">{isModuleVisible('pro_dashboard') ? 'PRO_VISIBLE' : 'PRO_HIDDEN'}</div>
      <div data-testid="map-module">{isModuleVisible('map') ? 'MAP_VISIBLE' : 'MAP_HIDDEN'}</div>
    </div>
  );
};

describe('ModuleRegistry Cache & Anti-Flash Behavior', () => {
  let mockSubscribeCallbacks: { onUpdate: (mods: any) => void; onError?: (err: any) => void } | null = null;

  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();

    vi.spyOn(ModuleRegistryRepository, 'subscribeModules').mockImplementation((onUpdate, onError) => {
      mockSubscribeCallbacks = { onUpdate, onError };
      return () => {};
    });
  });

  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    mockSubscribeCallbacks = null;
  });

  it('(i) Cache containing a HIDDEN module: the menu never displays it, even on first frame', () => {
    // Populate localStorage cache with 'services' set to HIDDEN
    const cachedModules: Record<string, any> = {};
    CANONICAL_DEFAULT_MODULES.forEach(m => {
      cachedModules[m.id] = { ...m };
    });
    cachedModules['services'] = { ...cachedModules['services'], status: 'HIDDEN', isCitizenVisible: false };

    localStorage.setItem(CACHE_KEY, JSON.stringify({
      version: 1,
      timestamp: new Date().toISOString(),
      modules: cachedModules
    }));

    render(
      <AuthProvider>
        <ModuleRegistryProvider>
          <TestModuleConsumer />
        </ModuleRegistryProvider>
      </AuthProvider>
    );

    // Frame 1 check: hasCache is true, services is HIDDEN from start
    expect(screen.getByTestId('has-cache-state').textContent).toBe('HAS_CACHE');
    expect(screen.getByTestId('services-module').textContent).toBe('SERVICES_HIDDEN');
    expect(screen.getByTestId('sos-button').textContent).toBe('SOS_VISIBLE');
    expect(screen.getByTestId('report-button').textContent).toBe('REPORT_VISIBLE');
  });

  it('(ii) No cache: no module-dependent items render before response, while SOS, Header and Signaler remain visible', () => {
    // localStorage is empty
    render(
      <AuthProvider>
        <ModuleRegistryProvider>
          <TestModuleConsumer />
        </ModuleRegistryProvider>
      </AuthProvider>
    );

    // Before Firestore response (loading = true, hasCache = false)
    expect(screen.getByTestId('loading-state').textContent).toBe('LOADING');
    expect(screen.getByTestId('has-cache-state').textContent).toBe('NO_CACHE');

    // Exceptions are visible
    expect(screen.getByTestId('sos-button').textContent).toBe('SOS_VISIBLE');
    expect(screen.getByTestId('header').textContent).toBe('HEADER_VISIBLE');
    expect(screen.getByTestId('report-button').textContent).toBe('REPORT_VISIBLE');

    // Module-dependent items are NOT visible before Firestore responds
    expect(screen.getByTestId('services-module').textContent).toBe('SERVICES_HIDDEN');
    expect(screen.getByTestId('pro-dashboard').textContent).toBe('PRO_HIDDEN');
    expect(screen.getByTestId('map-module').textContent).toBe('MAP_HIDDEN');

    // Firestore responds with default active modules
    const activeMods: Record<string, any> = {};
    CANONICAL_DEFAULT_MODULES.forEach(m => {
      activeMods[m.id] = { ...m, status: 'ACTIVE', isCitizenVisible: true };
    });

    act(() => {
      mockSubscribeCallbacks?.onUpdate(activeMods);
    });

    // Now loading = false, items appear smoothly
    expect(screen.getByTestId('loading-state').textContent).toBe('READY');
    expect(screen.getByTestId('services-module').textContent).toBe('SERVICES_VISIBLE');
    expect(screen.getByTestId('pro-dashboard').textContent).toBe('PRO_VISIBLE');
    expect(screen.getByTestId('map-module').textContent).toBe('MAP_VISIBLE');
  });

  it('(iii) Stale cache then different Firestore response: updates smoothly without flicker', () => {
    // Stale cache: services was ACTIVE in cache
    const staleMods: Record<string, any> = {};
    CANONICAL_DEFAULT_MODULES.forEach(m => {
      staleMods[m.id] = { ...m, status: 'ACTIVE', isCitizenVisible: true };
    });

    localStorage.setItem(CACHE_KEY, JSON.stringify({
      version: 1,
      timestamp: new Date().toISOString(),
      modules: staleMods
    }));

    render(
      <AuthProvider>
        <ModuleRegistryProvider>
          <TestModuleConsumer />
        </ModuleRegistryProvider>
      </AuthProvider>
    );

    // Initial render uses cache immediately
    expect(screen.getByTestId('has-cache-state').textContent).toBe('HAS_CACHE');
    expect(screen.getByTestId('services-module').textContent).toBe('SERVICES_VISIBLE');

    // Firestore responds with services updated to HIDDEN
    const updatedFirestoreMods = { ...staleMods };
    updatedFirestoreMods['services'] = { ...staleMods['services'], status: 'HIDDEN', isCitizenVisible: false };

    act(() => {
      mockSubscribeCallbacks?.onUpdate(updatedFirestoreMods);
    });

    // State updates smoothly
    expect(screen.getByTestId('services-module').textContent).toBe('SERVICES_HIDDEN');

    // Verify localStorage was updated with new Firestore snapshot
    const savedInStorage = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
    expect(savedInStorage.modules.services.status).toBe('HIDDEN');
  });

  it('(iv) Base navigation tabs (home, map, sentinel, alerts) have default value on nav surface during loading, while non-base modules remain hidden', () => {
    const NavTestConsumer: React.FC = () => {
      const { isModuleVisible } = useModuleRegistry();
      return (
        <div>
          <div data-testid="nav-home">{isModuleVisible('home', 'nav') ? 'VISIBLE' : 'HIDDEN'}</div>
          <div data-testid="nav-map">{isModuleVisible('map', 'nav') ? 'VISIBLE' : 'HIDDEN'}</div>
          <div data-testid="nav-sentinel">{isModuleVisible('sentinel', 'nav') ? 'VISIBLE' : 'HIDDEN'}</div>
          <div data-testid="nav-alerts">{isModuleVisible('alerts', 'nav') ? 'VISIBLE' : 'HIDDEN'}</div>
          <div data-testid="drawer-services">{isModuleVisible('services', 'drawer') ? 'VISIBLE' : 'HIDDEN'}</div>
        </div>
      );
    };

    render(
      <AuthProvider>
        <ModuleRegistryProvider>
          <NavTestConsumer />
        </ModuleRegistryProvider>
      </AuthProvider>
    );

    expect(screen.getByTestId('nav-home').textContent).toBe('VISIBLE');
    expect(screen.getByTestId('nav-map').textContent).toBe('VISIBLE');
    expect(screen.getByTestId('nav-sentinel').textContent).toBe('VISIBLE');
    expect(screen.getByTestId('nav-alerts').textContent).toBe('VISIBLE');
    expect(screen.getByTestId('drawer-services').textContent).toBe('HIDDEN');
  });
});

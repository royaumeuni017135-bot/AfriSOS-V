import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MapView } from '../Views/MapView';

// Mock Leaflet so it renders cleanly in JSDOM
vi.mock('leaflet', () => {
  const mockLayerGroup = {
    addTo: vi.fn().mockReturnThis(),
    clearLayers: vi.fn(),
  };
  const mockTileLayer = {
    addTo: vi.fn().mockReturnThis(),
    bringToBack: vi.fn(),
  };
  const mockMap = {
    setView: vi.fn().mockReturnThis(),
    invalidateSize: vi.fn(),
    remove: vi.fn(),
    removeLayer: vi.fn(),
    flyTo: vi.fn(),
    panTo: vi.fn(),
    zoomIn: vi.fn(),
    zoomOut: vi.fn(),
  };
  return {
    default: {
      map: vi.fn(() => mockMap),
      tileLayer: vi.fn(() => mockTileLayer),
      layerGroup: vi.fn(() => mockLayerGroup),
      divIcon: vi.fn(() => ({})),
      marker: vi.fn(() => ({
        addTo: vi.fn().mockReturnThis(),
        on: vi.fn().mockReturnThis(),
      })),
      circle: vi.fn(() => ({
        addTo: vi.fn().mockReturnThis(),
        on: vi.fn().mockReturnThis(),
      })),
    },
  };
});

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'u1',
      name: 'Citoyen Test',
      role: 'CITOYEN',
      trustScore: 80,
    },
    firebaseUser: null,
    isGuest: true,
  }),
}));

vi.mock('../../context/HeaderSyncContext', () => ({
  useHeaderSyncContext: () => ({
    detectedCommune: 'Cocody',
    detectedMetropole: 'Abidjan',
    locationStatus: 'AVAILABLE',
    locationText: 'Cocody, Abidjan',
    weatherStatus: 'READY',
    weatherData: { temp: 28, label: 'Ensoleillé', icon: '☀️' },
    localTimeStr: '12:30',
    criticalAlertsCount: 0,
    activeAlertsCount: 0,
    coords: { latitude: 5.35, longitude: -3.98 },
  }),
}));

vi.mock('../../context/ModuleRegistryContext', () => ({
  useModuleRegistry: () => ({
    isModuleActive: () => true,
    canAccessModule: () => ({ allowed: true, status: 'ACTIVE' }),
    isModuleCitizenVisible: () => true,
    modules: [],
  }),
}));

vi.mock('../../hooks/useUserPlan', () => ({
  useUserPlan: () => ({
    userPlan: 'FREE',
  }),
}));

describe('MapView compact territorial band & details panel vs Raphaël button', () => {
  const defaultCity = {
    id: 'abidjan',
    name: 'Abidjan (Métropole)',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.359952,
    lng: -4.008256,
    zoom: 12,
    districts: ['Cocody', 'Plateau'],
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders a small, single-line, stagnant territorial band that is above and separated from the unopened Raphaël button', () => {
    render(
      <MapView
        incidents={[]}
        selectedCity={defaultCity}
        onVoteIncident={vi.fn()}
        onShareIncident={vi.fn()}
        onOpenReport={vi.fn()}
      />
    );

    const bandContainer = screen.getByTestId('map-territory-compact-band');
    const toggleBtn = screen.getByTestId('map-territory-details-toggle');
    const raphaelContainer = screen.getByTestId('map-raphael-floating-container');

    // Compact single-band styling: small height (h-8), single-line (whitespace-nowrap + overflow-hidden), constrained width (max-w-[180px])
    expect(bandContainer.className).toContain('max-w-[180px]');
    expect(bandContainer.className).toContain('z-[460]');
    expect(toggleBtn.className).toContain('h-8');
    expect(toggleBtn.className).toContain('whitespace-nowrap');
    expect(toggleBtn.className).toContain('overflow-hidden');
    expect(toggleBtn.className).toContain('transition-colors');
    expect(toggleBtn.className).not.toContain('transition-all');

    // Unopened Raphaël button container is at z-[400], strictly lower than the band (z-[460])
    expect(raphaelContainer.className).toContain('z-[400]');

    // Clean compact label without redundant "(Métropole)"
    expect(toggleBtn.textContent).toContain('Cocody · Abidjan');
    expect(toggleBtn.textContent).toContain('Détails');
  });

  it('opens the territorial details panel on clicking Détails without triggering popup-toggle jump and with z-index above the unopened Raphaël button', () => {
    const popupToggleSpy = vi.fn();
    window.addEventListener('afrisos:popup-toggle', popupToggleSpy);

    render(
      <MapView
        incidents={[]}
        selectedCity={defaultCity}
        onVoteIncident={vi.fn()}
        onShareIncident={vi.fn()}
        onOpenReport={vi.fn()}
      />
    );

    const toggleBtn = screen.getByTestId('map-territory-details-toggle');
    expect(screen.queryByTestId('map-territory-details-panel')).toBeNull();

    // Click "Détails"
    fireEvent.click(toggleBtn);

    const detailsPanel = screen.getByTestId('map-territory-details-panel');
    expect(detailsPanel).toBeTruthy();
    expect(detailsPanel.textContent).toContain('Détails & Métriques Territoriales');
    expect(detailsPanel.textContent).toContain('MÉTRIQUES DE ZONE EN DIRECT');

    // Panel has z-[520], strictly higher than the unopened Raphaël button (z-[400])
    expect(detailsPanel.className).toContain('z-[520]');

    // Stagnant: opening territory details must NOT dispatch afrisos:popup-toggle (which would collapse --afrisos-bottom-nav-h and make the bar jump)
    expect(popupToggleSpy).not.toHaveBeenCalled();

    window.removeEventListener('afrisos:popup-toggle', popupToggleSpy);
  });
});

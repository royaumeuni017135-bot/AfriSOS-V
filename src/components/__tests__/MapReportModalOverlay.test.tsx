import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MapView } from '../Views/MapView';
import { ReportBottomSheet } from '../Views/ReportBottomSheet';

// Mock Leaflet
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
        bindPopup: vi.fn().mockReturnThis(),
      })),
      circle: vi.fn(() => ({
        addTo: vi.fn().mockReturnThis(),
        on: vi.fn().mockReturnThis(),
      })),
      polyline: vi.fn(() => ({
        addTo: vi.fn().mockReturnThis(),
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
    isModuleCitizenVisible: (id: string) => true,
    isModuleActive: (id: string) => true,
    canAccessModule: () => ({ allowed: true }),
  }),
  useSubFeature: () => true,
}));

vi.mock('../../hooks/useUserPlan', () => ({
  useUserPlan: () => ({
    userPlan: { hasPass: false },
    activeRole: 'CITIZEN',
  }),
}));

vi.mock('../ModuleStatusGuard', () => ({
  ModuleStatusGuard: ({ children }: { children: React.ReactNode }) => <div data-testid="module-guard">{children}</div>,
}));

vi.mock('../Views/ReportView', () => ({
  ReportView: ({ onClose }: { onClose?: () => void }) => (
    <div data-testid="mock-report-view">
      <span>Contenu Formulaire Signalement</span>
      {onClose && <button onClick={onClose}>Fermer ReportView</button>}
    </div>
  ),
}));

const mockCity = {
  id: 'abidjan',
  name: 'Abidjan',
  country: "Côte d'Ivoire",
  flag: '🇨🇮',
  lat: 5.36,
  lng: -4.0083,
  zoom: 12,
  districts: ['Cocody'],
};

describe('Map page overlay and report modal coverage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('affiche l en-tête, le bouton Raphaël et le micro quand le formulaire est fermé', () => {
    render(
      <MapView
        incidents={[]}
        selectedCity={mockCity}
        onVoteIncident={vi.fn()}
        onShareIncident={vi.fn()}
        onOpenReport={vi.fn()}
        isReportOpen={false}
      />
    );

    // En-tête visible
    expect(screen.getByTestId('map-header-bar')).toBeTruthy();
    // Bouton micro visible
    expect(screen.getByTestId('map-voice-report-floating-container')).toBeTruthy();
    // Bouton Raphaël visible
    expect(screen.getByTestId('map-raphael-floating-container')).toBeTruthy();
    // Bande territoriale visible
    expect(screen.getByTestId('map-territory-compact-band')).toBeTruthy();
  });

  it('masque l en-tête, le bouton Raphaël et le micro quand isReportOpen est true', () => {
    render(
      <MapView
        incidents={[]}
        selectedCity={mockCity}
        onVoteIncident={vi.fn()}
        onShareIncident={vi.fn()}
        onOpenReport={vi.fn()}
        isReportOpen={true}
      />
    );

    // En-tête masqué
    expect(screen.queryByTestId('map-header-bar')).toBeNull();
    // Bouton micro masqué
    expect(screen.queryByTestId('map-voice-report-floating-container')).toBeNull();
    // Bouton Raphaël masqué
    expect(screen.queryByTestId('map-raphael-floating-container')).toBeNull();
    // Bande territoriale masquée
    expect(screen.queryByTestId('map-territory-compact-band')).toBeNull();
  });

  it('masque et réaffiche les éléments via l événement afrisos:report-modal-toggle', () => {
    render(
      <MapView
        incidents={[]}
        selectedCity={mockCity}
        onVoteIncident={vi.fn()}
        onShareIncident={vi.fn()}
        onOpenReport={vi.fn()}
      />
    );

    expect(screen.getByTestId('map-header-bar')).toBeTruthy();
    expect(screen.getByTestId('map-raphael-floating-container')).toBeTruthy();

    // Ouverture du formulaire via événement
    act(() => {
      window.dispatchEvent(new CustomEvent('afrisos:report-modal-toggle', { detail: { isOpen: true } }));
    });

    expect(screen.queryByTestId('map-header-bar')).toBeNull();
    expect(screen.queryByTestId('map-raphael-floating-container')).toBeNull();
    expect(screen.queryByTestId('map-voice-report-floating-container')).toBeNull();

    // Fermeture du formulaire via événement
    act(() => {
      window.dispatchEvent(new CustomEvent('afrisos:report-modal-toggle', { detail: { isOpen: false } }));
    });

    expect(screen.getByTestId('map-header-bar')).toBeTruthy();
    expect(screen.getByTestId('map-raphael-floating-container')).toBeTruthy();
    expect(screen.getByTestId('map-voice-report-floating-container')).toBeTruthy();
  });

  it('rend ReportBottomSheet dans document.body avec un z-index supérieur z-[1000]', () => {
    render(
      <ReportBottomSheet
        isOpen={true}
        onClose={vi.fn()}
        selectedCity={mockCity}
        onReportSuccess={vi.fn()}
      />
    );

    const overlay = screen.getByTestId('report-bottom-sheet-overlay');
    expect(overlay).toBeTruthy();
    expect(overlay.parentElement).toBe(document.body);
    expect(overlay.className).toContain('z-[1000]');
    expect(screen.getByText('Signaler un incident')).toBeTruthy();
    expect(screen.getByTestId('mock-report-view')).toBeTruthy();
  });
});

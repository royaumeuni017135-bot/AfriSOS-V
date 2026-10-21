import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom';
import { SOSModal } from '../SOSModal';
import { SOSRepository } from '../../repositories/SOSRepository';
import { UserRepository } from '../../repositories/UserRepository';
import { LocationService } from '../../services/LocationService';
import { ModuleRegistryProvider } from '../../context/ModuleRegistryContext';
import { AuthProvider } from '../../context/AuthContext';
import { CityPreset, SentinelleUser, SOSAlertData } from '../../types';

const mockCity: CityPreset = {
  id: 'abidjan',
  name: 'Abidjan',
  lat: 5.3364,
  lng: -4.0267,
  country: 'Côte d\'Ivoire',
  flag: '🇨🇮',
  zoom: 12,
  districts: ['Cocody', 'Plateau', 'Yopougon']
};

const renderWithProviders = (ui: React.ReactElement) => {
  return render(
    <AuthProvider>
      <ModuleRegistryProvider>
        {ui}
      </ModuleRegistryProvider>
    </AuthProvider>
  );
};

describe('SOSModal - Validation du rendu React et Règle des Hooks', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('1. ÉTAT INVITÉ : doit re-rendre sans erreur de hooks lors du passage closed -> open', () => {
    vi.spyOn(UserRepository, 'get').mockReturnValue(null);
    
    // 1. Rendu initial avec isOpen = false
    const { rerender, container } = renderWithProviders(
      <SOSModal isOpen={false} onClose={() => {}} selectedCity={mockCity} />
    );
    expect(container.firstChild).toBeNull();

    // 2. Re-rendu avec isOpen = true (Clic sur le bouton SOS)
    expect(() => {
      rerender(
        <AuthProvider>
          <ModuleRegistryProvider>
            <SOSModal isOpen={true} onClose={() => {}} selectedCity={mockCity} />
          </ModuleRegistryProvider>
        </AuthProvider>
      );
    }).not.toThrow();

    // 3. Fermeture et réouverture
    expect(() => {
      rerender(
        <AuthProvider>
          <ModuleRegistryProvider>
            <SOSModal isOpen={false} onClose={() => {}} selectedCity={mockCity} />
          </ModuleRegistryProvider>
        </AuthProvider>
      );
      rerender(
        <AuthProvider>
          <ModuleRegistryProvider>
            <SOSModal isOpen={true} onClose={() => {}} selectedCity={mockCity} />
          </ModuleRegistryProvider>
        </AuthProvider>
      );
    }).not.toThrow();
  });

  it('2. ÉTAT CONNECTÉ : doit re-rendre sans erreur de hooks', () => {
    vi.spyOn(UserRepository, 'get').mockReturnValue({
      id: 'user_123',
      name: 'Koffi Diallo',
      email: 'koffi@afrisos.org',
      role: 'USER',
      level: 'Observateur',
      badgeTitle: 'Citoyen',
      avatar: '',
      city: 'Abidjan',
      district: 'Cocody',
      points: 50,
      trustScore: 85
    } as SentinelleUser);

    const { rerender } = renderWithProviders(
      <SOSModal isOpen={false} onClose={() => {}} selectedCity={mockCity} />
    );

    expect(() => {
      rerender(
        <AuthProvider>
          <ModuleRegistryProvider>
            <SOSModal isOpen={true} onClose={() => {}} selectedCity={mockCity} />
          </ModuleRegistryProvider>
        </AuthProvider>
      );
    }).not.toThrow();
  });

  it('3. ÉTAT ALERTE DÉJÀ ACTIVE : doit ouvrir le suivi de l\'alerte sans erreur de hooks', () => {
    vi.spyOn(SOSRepository, 'getActiveSOS').mockReturnValue({
      id: 'sos_active_999',
      userId: 'user_123',
      userName: 'Koffi Diallo',
      city: 'Abidjan',
      emergencyType: 'SECURITY',
      status: 'RECEIVED',
      location: { lat: 5.3364, lng: -4.0267, accuracy: 10, addressName: 'Cocody' },
      locationAvailable: true,
      timestamp: new Date().toISOString(),
      batteryLevel: 85,
      batteryCharging: false,
      batteryAvailable: true,
      networkStatus: 'online',
      emergencyContactsNotified: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      syncedToCloud: true
    } as SOSAlertData);

    const { rerender } = renderWithProviders(
      <SOSModal isOpen={false} onClose={() => {}} selectedCity={mockCity} />
    );

    expect(() => {
      rerender(
        <AuthProvider>
          <ModuleRegistryProvider>
            <SOSModal isOpen={true} onClose={() => {}} selectedCity={mockCity} />
          </ModuleRegistryProvider>
        </AuthProvider>
      );
    }).not.toThrow();
  });

  it('4. ÉTAT GPS REFUSÉ : doit gérer le fallback territorial sans erreur de hooks', () => {
    vi.spyOn(LocationService, 'getCurrentPosition').mockResolvedValue({
      lat: 0,
      lng: 0,
      accuracy: null,
      locationAvailable: false,
      addressName: 'Position GPS indisponible'
    });

    const { rerender } = renderWithProviders(
      <SOSModal isOpen={false} onClose={() => {}} selectedCity={mockCity} />
    );

    expect(() => {
      rerender(
        <AuthProvider>
          <ModuleRegistryProvider>
            <SOSModal isOpen={true} onClose={() => {}} selectedCity={mockCity} />
          </ModuleRegistryProvider>
        </AuthProvider>
      );
    }).not.toThrow();
  });

  it('5. ÉTAT HORS LIGNE : doit fonctionner en résilience locale sans erreur de hooks', () => {
    Object.defineProperty(navigator, 'onLine', { value: false, writable: true });

    const { rerender } = renderWithProviders(
      <SOSModal isOpen={false} onClose={() => {}} selectedCity={mockCity} />
    );

    expect(() => {
      rerender(
        <AuthProvider>
          <ModuleRegistryProvider>
            <SOSModal isOpen={true} onClose={() => {}} selectedCity={mockCity} />
          </ModuleRegistryProvider>
        </AuthProvider>
      );
    }).not.toThrow();
  });

  it('6. AUCUN PARTAGE CRÉÉ SI AUCUN SOS DÉCLENCHÉ : ouverture du modal fermé puis ouvert sans SOS actif', () => {
    vi.spyOn(SOSRepository, 'getActiveSOS').mockReturnValue(null);

    const { queryByText } = renderWithProviders(
      <SOSModal isOpen={true} onClose={() => {}} selectedCity={mockCity} />
    );

    // Aucun "Lien actif" ne doit figurer dans l'arbre DOM
    expect(queryByText(/Lien actif/i)).toBeNull();
    expect(queryByText(/Arrêter le partage/i)).toBeNull();
  });

  it('7. PARTAGE CRÉÉ SUR SOS ACTIF : doit afficher le lien et permettre de l\'arrêter', async () => {
    // 1. Mock SOS actif
    vi.spyOn(SOSRepository, 'getActiveSOS').mockReturnValue({
      id: 'sos_123',
      userId: 'user_123',
      emergencyType: 'SECURITY',
      cityPreset: mockCity,
      status: 'RECEIVED',
      locationData: { lat: 5.33, lng: -4.02, locationAvailable: true },
      deviceStatus: { networkStatus: 'online' },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    } as any);

    // 2. Mock Position GPS valide
    vi.spyOn(LocationService, 'getCurrentPosition').mockResolvedValue({
      lat: 5.3364,
      lng: -4.0267,
      accuracy: 10,
      locationAvailable: true,
      addressName: 'Abidjan Plateau'
    });

    // 3. Mock création de partage
    const { ShareLocationService } = await import('../../services/ShareLocationService');
    vi.spyOn(ShareLocationService, 'createShare').mockResolvedValue({
      shareId: 'share_mock_789',
      fullUrl: 'https://afrisos.online/s/share_mock_789'
    } as any);

    const { findByText } = renderWithProviders(
      <SOSModal isOpen={true} onClose={() => {}} selectedCity={mockCity} />
    );

    // Le lien doit apparaître (attente asynchrone car useEffect après refreshStatus)
    const activeLink = await findByText(/Lien actif/i, { exact: false });
    expect(activeLink).toBeDefined();
    expect(activeLink.textContent).toContain('share_mock_789');
    
    const stopButton = await findByText(/Arrêter le partage/i);
    expect(stopButton).toBeDefined();
  });
});

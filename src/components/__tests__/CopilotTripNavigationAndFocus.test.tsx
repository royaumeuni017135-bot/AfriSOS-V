import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { CopilotMapBottomSheet } from '../Copilot/CopilotMapBottomSheet';
import { ProtectedTripRepository } from '../../repositories/ProtectedTripRepository';
import { ProtectedTrip, CityPreset } from '../../types';

const mockCity: CityPreset = {
  id: 'abidjan',
  name: 'Abidjan',
  country: "Côte d'Ivoire",
  lat: 5.36,
  lng: -4.00,
  flag: '🇨🇮',
  zoom: 12,
  districts: ['Cocody', 'Plateau', 'Yopougon']
};

describe('Copilot Active Trip Navigation & Map Focus', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('1. Clic sur « Voir le tracé sur la carte » envoie la destination et l’origine réelles du trajet actif à la carte', async () => {
    // 1. Arrange: Trajet actif vers Destination X
    const testTrip: ProtectedTrip = {
      id: 'trip_test_x_123',
      origin: {
        name: 'Cocody St Jean',
        lat: 5.3410,
        lng: -4.0010,
        city: 'Abidjan',
        district: 'Cocody'
      },
      destination: {
        name: 'Plateau Postel 2001',
        lat: 5.3290,
        lng: -4.0210,
        city: 'Abidjan',
        district: 'Plateau'
      },
      status: 'PROTECTED',
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      distanceKm: 4.8,
      estimatedMinutes: 14,
      activeImpacts: [],
      mode: 'NORMAL',
      waypoints: [
        { name: 'Cocody St Jean', lat: 5.3410, lng: -4.0010, city: 'Abidjan' },
        { name: 'Plateau Postel 2001', lat: 5.3290, lng: -4.0210, city: 'Abidjan' }
      ]
    };

    ProtectedTripRepository.saveActiveTrip(testTrip);

    const onFocusTripMock = vi.fn();
    const onFocusLocationMock = vi.fn();
    const onCloseMock = vi.fn();

    let customEventDetail: any = null;
    const eventHandler = (e: any) => {
      customEventDetail = e.detail;
    };
    window.addEventListener('afrisos_focus_trip_on_map', eventHandler);

    render(
      <CopilotMapBottomSheet
        isOpen={true}
        onClose={onCloseMock}
        selectedCity={mockCity}
        currentUser={null}
        incidents={[]}
        alerts={[]}
        onFocusTrip={onFocusTripMock}
        onFocusLocation={onFocusLocationMock}
      />
    );

    // 2. Click "Mon trajet" quick action
    const myTripButton = screen.getByRole('button', { name: /^mon trajet$/i });
    fireEvent.click(myTripButton);

    // Verify trip details appear in Copilot chat
    expect(await screen.findByText(/Détails de votre trajet protégé/i)).toBeTruthy();
    expect(screen.getAllByText(/Plateau Postel 2001/i).length).toBeGreaterThan(0);

    // 3. Click "🗺️ Voir le tracé sur la carte"
    const viewOnMapButton = await screen.findByText('🗺️ Voir le tracé sur la carte');
    fireEvent.click(viewOnMapButton);

    // 4. Assert: la carte reçoit Destination X (nom et coordonnées)
    expect(onFocusTripMock).toHaveBeenCalledTimes(1);
    expect(onFocusTripMock).toHaveBeenCalledWith(
      expect.objectContaining({
        destination: expect.objectContaining({
          name: 'Plateau Postel 2001',
          lat: 5.3290,
          lng: -4.0210
        }),
        origin: expect.objectContaining({
          name: 'Cocody St Jean',
          lat: 5.3410,
          lng: -4.0010
        })
      })
    );

    expect(onFocusLocationMock).toHaveBeenCalledWith(5.3290, -4.0210, 15);
    expect(customEventDetail).toEqual(
      expect.objectContaining({
        destination: expect.objectContaining({
          name: 'Plateau Postel 2001',
          lat: 5.3290,
          lng: -4.0210
        })
      })
    );

    expect(onCloseMock).toHaveBeenCalled();
    window.removeEventListener('afrisos_focus_trip_on_map', eventHandler);
  });

  it('2. En l’absence de payload dans une action historique, le fallback lit le trajet actif du repository et n’utilise pas de valeur par défaut cachée', async () => {
    const destinationY: ProtectedTrip = {
      id: 'trip_test_y_456',
      origin: {
        name: 'Gare de Yopougon',
        lat: 5.3120,
        lng: -4.0220,
        city: 'Abidjan'
      },
      destination: {
        name: 'Aéroport Félix Houphouët-Boigny',
        lat: 5.2610,
        lng: -3.9260,
        city: 'Abidjan'
      },
      status: 'PROTECTED',
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      distanceKm: 18.5,
      estimatedMinutes: 35,
      activeImpacts: [],
      mode: 'NORMAL'
    };

    ProtectedTripRepository.saveActiveTrip(destinationY);

    const onFocusTripMock = vi.fn();
    const onFocusLocationMock = vi.fn();

    render(
      <CopilotMapBottomSheet
        isOpen={true}
        onClose={vi.fn()}
        selectedCity={mockCity}
        currentUser={null}
        incidents={[]}
        alerts={[]}
        onFocusTrip={onFocusTripMock}
        onFocusLocation={onFocusLocationMock}
      />
    );

    // Déclencher "Mon trajet"
    const myTripButton = screen.getByRole('button', { name: /^mon trajet$/i });
    fireEvent.click(myTripButton);

    const viewOnMapButton = await screen.findByText('🗺️ Voir le tracé sur la carte');
    fireEvent.click(viewOnMapButton);

    expect(onFocusTripMock).toHaveBeenCalledWith(
      expect.objectContaining({
        destination: expect.objectContaining({
          name: 'Aéroport Félix Houphouët-Boigny',
          lat: 5.2610,
          lng: -3.9260
        })
      })
    );

    expect(onFocusLocationMock).toHaveBeenCalledWith(5.2610, -3.9260, 15);
  });
});

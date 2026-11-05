import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { GeographicSearchService } from '../../services/GeographicSearchService';
import { ProtectedTripRepository } from '../../repositories/ProtectedTripRepository';
import { CITY_PRESETS } from '../../data/locations';
import { TripProtectionView } from '../Views/TripProtectionView';
import { LocationService } from '../../services/LocationService';

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'user_test_1', name: 'Test User' },
    firebaseUser: { uid: 'user_test_1' },
    isAuthenticated: true,
    signInWithGoogle: vi.fn(),
  }),
}));

vi.mock('../../context/ModuleRegistryContext', () => ({
  useSubFeature: () => ({
    visible: true,
    active: true,
  }),
}));

vi.mock('../../hooks/useEffectivePlan', () => ({
  useEffectivePlan: () => ({
    planId: 'CITOYEN',
    isSimulated: false,
    realPlanId: 'CITOYEN',
    clearSimulatedPlan: vi.fn(),
    setSimulatedPlan: vi.fn(),
  }),
}));

vi.mock('../Publications/LocationMapPickerModal', () => ({
  LocationMapPickerModal: ({ isOpen }: { isOpen: boolean }) =>
    isOpen ? <div data-testid="location-map-picker-modal">Sélecteur sur carte</div> : null,
}));

describe('TripProtection & GeographicSearchService — Fix Williamsville/Adjamé fake coordinates bug', () => {
  const abidjanPreset = CITY_PRESETS[0]; // Abidjan: lat 5.3484, lng -4.0305 (Williamsville/Adjamé center)

  beforeEach(() => {
    localStorage.clear();
    GeographicSearchService.setLastKnownGps(null);
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('1. lieu inconnu -> searchPlaces retourne [] (aucune coordonnée inventée par hash/offset)', () => {
    const res1 = GeographicSearchService.searchPlaces('LieuTotalementInconnuXyz123', abidjanPreset);
    expect(res1).toEqual([]);

    const res2 = GeographicSearchService.searchPlaces('Pharmacie Inexistante Bassam 999');
    expect(res2).toEqual([]);
  });

  it('2. recherche en ligne avec GPS -> URL Nominatim contient viewbox et countrycodes=ci et NE contient PAS la ville sélectionnée', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => [
        {
          name: 'Pharmacie du Phare',
          display_name: 'Pharmacie du Phare, Grand-Bassam, Côte d\'Ivoire',
          lat: '5.2061',
          lon: '-3.7388',
          address: {
            town: 'Grand-Bassam',
            suburb: 'Phare',
          },
        },
      ],
    } as Response);

    const bassamGps = { lat: 5.205, lng: -3.738 };
    const results = await GeographicSearchService.searchPlacesAsync(
      'Pharmacie du Phare',
      abidjanPreset, // Even though Abidjan is the selectedCity preset!
      bassamGps
    );

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const calledUrl = String(fetchSpy.mock.calls[0][0]);

    // Must contain countrycodes=ci and viewbox around GPS (lon_min,lat_max,lon_max,lat_min) + bounded=0
    expect(calledUrl).toContain('countrycodes=ci');
    expect(calledUrl).toContain('viewbox=-4.2380,5.7050,-3.2380,4.7050');
    expect(calledUrl).toContain('bounded=0');

    // Must NOT contain the selected city name ("Abidjan") appended to query
    expect(decodeURIComponent(calledUrl)).not.toContain('Abidjan');

    expect(results.length).toBeGreaterThan(0);
    expect(results[0].lat).toBeCloseTo(5.2061, 4);
    expect(results[0].lng).toBeCloseTo(-3.7388, 4);
  });

  it('3. texte de destination non sélectionné -> « Voir sur la carte » bloqué et message « Choisissez un lieu dans la liste »', async () => {
    vi.spyOn(LocationService, 'getCurrentPosition').mockResolvedValue({
      lat: 5.205,
      lng: -3.738,
      addressName: 'Grand-Bassam',
      accuracy: 10,
      locationAvailable: true,
    });

    const onOpenMap = vi.fn();
    render(
      <TripProtectionView
        selectedCity={abidjanPreset}
        incidents={[]}
        onOpenMap={onOpenMap}
      />
    );

    // Wait for initial GPS origin to resolve
    await waitFor(() => {
      expect(LocationService.getCurrentPosition).toHaveBeenCalled();
    });

    const destInput = screen.getByPlaceholderText(/Ex: Plateau, Aéroport, Zone 4/i);
    fireEvent.change(destInput, { target: { value: 'Grand-Bassam' } });

    // Message prompting user to select from list must be shown
    expect(await screen.findByText(/Choisissez un lieu dans la liste/i)).toBeTruthy();

    // "Voir sur la carte" button must be disabled and blocked
    const viewOnMapBtn = screen.getByRole('button', { name: /Voir sur la carte/i });
    expect((viewOnMapBtn as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(viewOnMapBtn);
    expect(onOpenMap).not.toHaveBeenCalled();
    expect(ProtectedTripRepository.getActiveTrip()).toBeNull();
  });

  it('4. destination choisie dans la liste -> la carte reçoit ses coordonnées exactes', async () => {
    vi.spyOn(LocationService, 'getCurrentPosition').mockResolvedValue({
      lat: 5.205,
      lng: -3.738,
      addressName: 'Grand-Bassam Quartier France',
      accuracy: 10,
      locationAvailable: true,
    });

    const onOpenMap = vi.fn();
    render(
      <TripProtectionView
        selectedCity={abidjanPreset}
        incidents={[]}
        onOpenMap={onOpenMap}
      />
    );

    // Wait for GPS origin to be set
    const originInput = screen.getByPlaceholderText(/Ex: Cocody, Yopougon, Grand-Bassam/i) as HTMLInputElement;
    await waitFor(() => {
      expect(originInput.value).toContain('Ma position GPS actuelle');
    });

    const destInput = screen.getByPlaceholderText(/Ex: Plateau, Aéroport, Zone 4/i);
    fireEvent.focus(destInput);
    fireEvent.change(destInput, { target: { value: 'Port-Bouët Aéroport' } });

    // Click the suggestion from the list
    const suggestion = await screen.findByText('Port-Bouët Aéroport Houphouët-Boigny');
    fireEvent.click(suggestion);

    // Wait for "Voir sur la carte" to become enabled
    const viewOnMapBtn = await screen.findByRole('button', { name: /Voir sur la carte/i });
    await waitFor(() => {
      expect((viewOnMapBtn as HTMLButtonElement).disabled).toBe(false);
    });

    fireEvent.click(viewOnMapBtn);
    expect(onOpenMap).toHaveBeenCalledTimes(1);

    const activeTrip = ProtectedTripRepository.getActiveTrip();
    expect(activeTrip).not.toBeNull();
    expect(activeTrip?.destination.name).toBe('Port-Bouët Aéroport Houphouët-Boigny');
    expect(activeTrip?.destination.lat).toBeCloseTo(5.2610, 4);
    expect(activeTrip?.destination.lng).toBeCloseTo(-3.9260, 4);
  });

  it('5. utilisateur à Grand-Bassam qui choisit un lieu de Bassam -> destination à Grand-Bassam, jamais à Williamsville/Adjamé', async () => {
    // User is physically in Grand-Bassam (5.2050, -3.7380), even though selectedCity preset is Abidjan (5.3484, -4.0305)
    vi.spyOn(LocationService, 'getCurrentPosition').mockResolvedValue({
      lat: 5.205,
      lng: -3.738,
      addressName: 'Grand-Bassam (France)',
      accuracy: 10,
      locationAvailable: true,
    });

    const onOpenMap = vi.fn();
    render(
      <TripProtectionView
        selectedCity={abidjanPreset}
        incidents={[]}
        onOpenMap={onOpenMap}
      />
    );

    const originInput = screen.getByPlaceholderText(/Ex: Cocody, Yopougon, Grand-Bassam/i) as HTMLInputElement;
    await waitFor(() => {
      expect(originInput.value).toContain('Ma position GPS actuelle');
    });

    const destInput = screen.getByPlaceholderText(/Ex: Plateau, Aéroport, Zone 4/i);
    fireEvent.focus(destInput);
    fireEvent.change(destInput, { target: { value: 'Moossou' } });

    // Select "Grand-Bassam Moossou / Carrefour Phare" from the suggestion list
    const bassamOption = await screen.findByText('Grand-Bassam Moossou / Carrefour Phare');
    fireEvent.click(bassamOption);

    const viewOnMapBtn = await screen.findByRole('button', { name: /Voir sur la carte/i });
    await waitFor(() => {
      expect((viewOnMapBtn as HTMLButtonElement).disabled).toBe(false);
    });

    fireEvent.click(viewOnMapBtn);

    const savedTrip = ProtectedTripRepository.getActiveTrip();
    expect(savedTrip).not.toBeNull();

    // Origin is the user's real GPS in Grand-Bassam
    expect(savedTrip!.origin.lat).toBeCloseTo(5.205, 3);
    expect(savedTrip!.origin.lng).toBeCloseTo(-3.738, 3);

    // Destination is in Grand-Bassam (5.2180, -3.7550), NEVER near Williamsville/Adjamé (5.3484, -4.0305)
    expect(savedTrip!.destination.lat).toBeCloseTo(5.218, 3);
    expect(savedTrip!.destination.lng).toBeCloseTo(-3.755, 3);
    expect(Math.abs(savedTrip!.destination.lat - 5.3484)).toBeGreaterThan(0.1);
    expect(Math.abs(savedTrip!.destination.lng - -4.0305)).toBeGreaterThan(0.2);
  });
});

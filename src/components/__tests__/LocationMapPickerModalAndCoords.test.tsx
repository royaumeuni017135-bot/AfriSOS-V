import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { LocationMapPickerModal } from '../Publications/LocationMapPickerModal';
import { PublicationService } from '../../services/PublicationService';
import { PublicationRepository } from '../../repositories/PublicationRepository';
import { addIncident } from '../../utils/storage';
import { CityPreset, CitizenPublicationLocation } from '../../types';

// Mock Leaflet
vi.mock('leaflet', () => {
  const mockMap = {
    addTo: vi.fn().mockReturnThis(),
    remove: vi.fn(),
    invalidateSize: vi.fn(),
    flyTo: vi.fn(),
    on: vi.fn()
  };
  const mockMarker = {
    addTo: vi.fn().mockReturnThis(),
    setLatLng: vi.fn(),
    getLatLng: vi.fn().mockReturnValue({ lat: 5.3672, lng: -3.9875 }),
    on: vi.fn()
  };
  const mockTileLayer = {
    addTo: vi.fn().mockReturnThis()
  };

  return {
    default: {
      map: vi.fn().mockReturnValue(mockMap),
      marker: vi.fn().mockReturnValue(mockMarker),
      tileLayer: vi.fn().mockReturnValue(mockTileLayer),
      divIcon: vi.fn().mockReturnValue({})
    }
  };
});

const mockCity: CityPreset = {
  id: 'abidjan',
  name: 'Abidjan',
  lat: 5.3364,
  lng: -4.0267,
  country: "Côte d'Ivoire",
  flag: '🇨🇮',
  zoom: 12,
  districts: ['Cocody', 'Plateau', 'Yopougon']
};

describe('LocationMapPickerModal & Coordinates Normalization Tests', () => {
  beforeEach(() => {
    cleanup();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('1. Onglet GPS : validation remplit tous les champs (lat, lng, latitude, longitude, district, zone, addressName, city, isGpsConfirmed)', async () => {
    let confirmedLoc: CitizenPublicationLocation | null = null;
    const handleConfirm = (loc: CitizenPublicationLocation) => {
      confirmedLoc = loc;
    };

    render(
      <LocationMapPickerModal
        isOpen={true}
        selectedCity={mockCity}
        initialLocation={{ lat: 5.3672, lng: -3.9875, latitude: 5.3672, longitude: -3.9875 }}
        onClose={() => {}}
        onConfirm={handleConfirm}
      />
    );

    // Vérifier les 2 onglets en haut
    expect(screen.getByText(/Ma position \(GPS\)/i)).toBeDefined();
    expect(screen.getByText(/Rechercher/i)).toBeDefined();

    // Cliquer sur Valider la position
    const confirmBtn = screen.getByRole('button', { name: /Valider la position/i });
    fireEvent.click(confirmBtn);

    expect(confirmedLoc).not.toBeNull();
    if (confirmedLoc) {
      const loc = confirmedLoc as CitizenPublicationLocation;
      expect(loc.lat).toBe(5.3672);
      expect(loc.lng).toBe(-3.9875);
      expect(loc.latitude).toBe(5.3672);
      expect(loc.longitude).toBe(-3.9875);
      expect(loc.city).toBe('Abidjan');
      expect(loc.district).toBeTruthy();
      expect(loc.zone).toBeTruthy();
      expect(loc.addressName).toBeTruthy();
      expect(typeof loc.isGpsConfirmed).toBe('boolean');
    }
  });

  it('2. Onglet Rechercher : choix par recherche remplit tous les champs et met à jour la position', async () => {
    let confirmedLoc: CitizenPublicationLocation | null = null;
    const handleConfirm = (loc: CitizenPublicationLocation) => {
      confirmedLoc = loc;
    };

    render(
      <LocationMapPickerModal
        isOpen={true}
        selectedCity={mockCity}
        onClose={() => {}}
        onConfirm={handleConfirm}
      />
    );

    // Basculer sur l'onglet Rechercher
    const searchTabBtn = screen.getByText(/Rechercher/i);
    fireEvent.click(searchTabBtn);

    // Rechercher un lieu dans le champ
    const inputs = screen.getAllByPlaceholderText(/Carrefour Duncan/i);
    fireEvent.change(inputs[0], { target: { value: 'Carrefour Duncan' } });

    // Attendre l'affichage de la suggestion / résultat
    await waitFor(() => {
      expect(screen.getAllByText(/Carrefour Duncan/i).length).toBeGreaterThan(0);
    });

    // Sélectionner le premier bouton repère / résultat
    const placeBtns = screen.getAllByText(/Carrefour Duncan/i);
    fireEvent.click(placeBtns[0]);

    // Valider la position
    const confirmBtn = screen.getByRole('button', { name: /Valider la position/i });
    fireEvent.click(confirmBtn);

    expect(confirmedLoc).not.toBeNull();
    if (confirmedLoc) {
      const loc = confirmedLoc as CitizenPublicationLocation;
      expect(loc.lat).toBe(5.3672);
      expect(loc.lng).toBe(-3.9875);
      expect(loc.latitude).toBe(5.3672);
      expect(loc.longitude).toBe(-3.9875);
      expect(loc.city).toBe('Abidjan');
      expect(loc.district).toBeTruthy();
      expect(loc.addressName).toContain('Carrefour Duncan');
    }
  });

  it('3. Refus de permission GPS -> Affiche une bannière claire avec lien vers l\'onglet Rechercher', async () => {
    const mockGeolocation = {
      getCurrentPosition: vi.fn((_success, error) => {
        error({ code: 1, PERMISSION_DENIED: 1, message: 'User denied' });
      })
    };
    vi.stubGlobal('navigator', { geolocation: mockGeolocation });

    render(
      <LocationMapPickerModal
        isOpen={true}
        selectedCity={mockCity}
        onClose={() => {}}
        onConfirm={() => {}}
      />
    );

    // Cliquer sur Choisir ma position
    const gpsBtn = screen.getByText(/Choisir ma position \(GPS actuel\)/i);
    fireEvent.click(gpsBtn);

    // Vérifier l'affichage de la bannière
    await waitFor(() => {
      expect(screen.getAllByText(/Accès GPS refusé/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Rechercher par nom →/i).length).toBeGreaterThan(0);
    });

    // Cliquer sur Rechercher par nom → doit basculer vers l'onglet Rechercher
    const switchBtn = screen.getAllByText(/Rechercher par nom →/i)[0];
    fireEvent.click(switchBtn);

    expect(screen.getAllByPlaceholderText(/Carrefour Duncan/i).length).toBeGreaterThan(0);
  });

  it('4. Coordonnées à 0 : lat et lng égalent latitude et longitude même quand lat/lng d\'origine valaient 0', async () => {
    // Cas A : PublicationService.createPublication avec lat: 0 mais latitude: 5.359
    await PublicationService.createPublication({
      authorId: 'test_author_123',
      authorName: 'Testeur',
      caption: 'Signalement test coordonnées',
      mediaType: 'TEXT',
      location: {
        lat: 0,
        lng: 0,
        latitude: 5.359,
        longitude: -4.008,
        city: 'Abidjan',
        district: 'Cocody'
      }
    });

    const allPubs = PublicationRepository.getAll();
    expect(allPubs.length).toBeGreaterThan(0);
    const pub = allPubs[0];
    expect(pub.location?.lat).toBe(5.359);
    expect(pub.location?.lng).toBe(-4.008);
    expect(pub.location?.latitude).toBe(5.359);
    expect(pub.location?.longitude).toBe(-4.008);

    // Cas B : addIncident avec lat: 0 mais latitude: 5.359
    const incRes = addIncident({
      type: 'accident',
      title: 'Collision carrefour',
      description: 'Test accident',
      location: {
        lat: 0,
        lng: 0,
        latitude: 5.359,
        longitude: -4.008,
        addressName: 'Carrefour',
        city: 'Abidjan'
      } as any,
      severity: 'modere'
    });

    expect(incRes.newIncident.location.lat).toBe(5.359);
    expect(incRes.newIncident.location.lng).toBe(-4.008);
    expect((incRes.newIncident.location as any).latitude).toBe(5.359);
    expect((incRes.newIncident.location as any).longitude).toBe(-4.008);
  });
});

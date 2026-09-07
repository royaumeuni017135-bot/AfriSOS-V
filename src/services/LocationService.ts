import { CityPreset } from '../types';

export interface PositionResult {
  lat: number;
  lng: number;
  accuracy: number | null; // accuracy in meters e.g. 12
  locationAvailable: boolean;
  addressName: string;
}

export class LocationService {
  /**
   * Attempts to retrieve current GPS coordinates via Geolocation API.
   * If unavailable or denied, returns locationAvailable: false without falsely reporting accurate city coordinates.
   */
  static async getCurrentPosition(cityFallback: CityPreset): Promise<PositionResult> {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      return {
        lat: cityFallback.lat,
        lng: cityFallback.lng,
        accuracy: null,
        locationAvailable: false,
        addressName: 'Position GPS indisponible'
      };
    }

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          resolve({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: Math.round(pos.coords.accuracy) || 15,
            locationAvailable: true,
            addressName: `GPS haute précision (±${Math.round(pos.coords.accuracy)}m)`
          });
        },
        (err) => {
          console.warn('[LocationService] Geolocation unavailable:', err.message);
          resolve({
            lat: cityFallback.lat,
            lng: cityFallback.lng,
            accuracy: null,
            locationAvailable: false,
            addressName: 'Position GPS indisponible'
          });
        },
        {
          enableHighAccuracy: true,
          timeout: 6000,
          maximumAge: 10000
        }
      );
    });
  }
}

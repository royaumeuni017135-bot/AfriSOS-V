import { CityPreset } from '../types';

export interface PositionResult {
  lat: number;
  lng: number;
  accuracy: number | null; // accuracy in meters e.g. 12
  locationAvailable: boolean;
  status?: 'AUTHORIZED' | 'DENIED' | 'UNAVAILABLE' | 'TIMEOUT' | 'ERROR';
  addressName: string;
}

export class LocationService {
  /**
   * Attempts to retrieve current GPS coordinates via Geolocation API.
   * If unavailable or denied, returns locationAvailable: false without falsely reporting accurate city coordinates.
   */
  static async getCurrentPosition(cityFallback?: CityPreset): Promise<PositionResult> {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      return {
        lat: 0,
        lng: 0,
        accuracy: null,
        locationAvailable: false,
        status: 'UNAVAILABLE',
        addressName: 'Position GPS indisponible'
      };
    }

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          if ((lat === 0 && lng === 0) || !lat || !lng) {
            resolve({
              lat: 0,
              lng: 0,
              accuracy: null,
              locationAvailable: false,
              status: 'UNAVAILABLE',
              addressName: 'Position GPS indisponible'
            });
            return;
          }
          resolve({
            lat,
            lng,
            accuracy: Math.round(pos.coords.accuracy) || 15,
            locationAvailable: true,
            status: 'AUTHORIZED',
            addressName: `GPS haute précision (±${Math.round(pos.coords.accuracy)}m)`
          });
        },
        (err) => {
          console.warn('[LocationService] Geolocation unavailable:', err.message);
          let status: 'DENIED' | 'UNAVAILABLE' | 'TIMEOUT' | 'ERROR' = 'ERROR';
          let addressName = 'Position GPS indisponible';
          
          if (err.code === err.PERMISSION_DENIED) {
            status = 'DENIED';
            addressName = 'Accès GPS refusé';
          } else if (err.code === err.POSITION_UNAVAILABLE) {
            status = 'UNAVAILABLE';
            addressName = 'Position GPS indisponible';
          } else if (err.code === err.TIMEOUT) {
            status = 'TIMEOUT';
            addressName = 'Délai d\'attente GPS dépassé';
          }

          resolve({
            lat: 0,
            lng: 0,
            accuracy: null,
            locationAvailable: false,
            status,
            addressName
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

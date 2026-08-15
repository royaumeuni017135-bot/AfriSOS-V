import { GeographicPoint, CityPreset } from '../types';
import { CITY_PRESETS } from '../data/locations';
import { LocationService } from './LocationService';

export const IVORIAN_GEOGRAPHIC_DATABASE: GeographicPoint[] = [
  // --- ABIDJAN DISTRICTS & LANDMARKS ---
  { name: 'Yopougon (Centre & Siporex)', city: 'Abidjan', district: 'Yopougon', lat: 5.312, lng: -4.022 },
  { name: 'Yopougon Bel Air / Ficgayo', city: 'Abidjan', district: 'Yopougon', lat: 5.328, lng: -4.038 },
  { name: 'Yopougon Maroc', city: 'Abidjan', district: 'Yopougon', lat: 5.345, lng: -4.052 },
  { name: 'Cocody Riviera 3 / Jacques Prevert', city: 'Abidjan', district: 'Cocody', lat: 5.359, lng: -4.008 },
  { name: 'Cocody Carrefour de la Vie', city: 'Abidjan', district: 'Cocody', lat: 5.333, lng: -4.018 },
  { name: 'Cocody Angré 8ème Tranche', city: 'Abidjan', district: 'Cocody', lat: 5.382, lng: -3.992 },
  { name: 'Cocody Boulevard Latrille', city: 'Abidjan', district: 'Cocody', lat: 5.348, lng: -4.012 },
  { name: 'Cocody St Jean / Université', city: 'Abidjan', district: 'Cocody', lat: 5.341, lng: -4.001 },
  { name: 'Bingerville Centre', city: 'Abidjan', district: 'Bingerville', lat: 5.356, lng: -3.886 },
  { name: 'Plateau Centre Administratif', city: 'Abidjan', district: 'Plateau', lat: 5.325, lng: -4.019 },
  { name: 'Marcory Zone 4 / Biétry', city: 'Abidjan', district: 'Marcory', lat: 5.295, lng: -3.985 },
  { name: 'Treichville Gare / Boulevard Nanan', city: 'Abidjan', district: 'Treichville', lat: 5.302, lng: -4.008 },
  { name: 'Adjame Liberté / Gare Routière', city: 'Abidjan', district: 'Adjame', lat: 5.351, lng: -4.025 },
  { name: 'Abobo Rond-point Mairie', city: 'Abidjan', district: 'Abobo', lat: 5.415, lng: -4.018 },
  { name: 'Koumassi Remblais', city: 'Abidjan', district: 'Koumassi', lat: 5.291, lng: -3.952 },
  { name: 'Port-Bouët Aéroport Houphouët-Boigny', city: 'Abidjan', district: 'Port-Bouët', lat: 5.261, lng: -3.926 },
  { name: 'Autoroute du Nord PK18', city: 'Abidjan', district: 'Yopougon', lat: 5.420, lng: -4.080 },
  { name: 'Pont Henri Konan Bédié (HKB)', city: 'Abidjan', district: 'Cocody / Marcory', lat: 5.318, lng: -3.998 },

  // --- MAJOR IVORIAN CITIES ---
  { name: 'Bouaké Centre Ville', city: 'Bouaké', district: 'Centre', lat: 7.693, lng: -5.031 },
  { name: 'Yamoussoukro Basilique / Centre', city: 'Yamoussoukro', district: 'Centre', lat: 6.816, lng: -5.276 },
  { name: 'San-Pédro Port / Centre', city: 'San-Pédro', district: 'Bas-Sassandra', lat: 4.750, lng: -6.633 },
  { name: 'Korhogo Centre', city: 'Korhogo', district: 'Savanes', lat: 9.458, lng: -5.629 },
  { name: 'Grand-Bassam Quartier France', city: 'Grand-Bassam', district: 'Sud-Comoé', lat: 5.205, lng: -3.738 },
  { name: 'Daloa Centre', city: 'Daloa', district: 'Haut-Sassandra', lat: 6.877, lng: -6.450 },
  { name: 'Man Mont Tonkpi / Centre', city: 'Man', district: 'Dix-Huit Montagnes', lat: 7.412, lng: -7.553 }
];

export class GeographicSearchService {
  /**
   * Searches geographical places with priority to Côte d'Ivoire.
   */
  static searchPlaces(query: string, currentCity?: CityPreset): GeographicPoint[] {
    const q = query.trim().toLowerCase();
    if (!q) {
      return IVORIAN_GEOGRAPHIC_DATABASE.slice(0, 8);
    }

    const matches = IVORIAN_GEOGRAPHIC_DATABASE.filter(p => 
      p.name.toLowerCase().includes(q) ||
      p.city.toLowerCase().includes(q) ||
      (p.district && p.district.toLowerCase().includes(q))
    );

    // Also search CITY_PRESETS if needed
    CITY_PRESETS.forEach(preset => {
      if (preset.name.toLowerCase().includes(q) || preset.country.toLowerCase().includes(q)) {
        if (!matches.some(m => m.city.toLowerCase() === preset.name.toLowerCase())) {
          matches.push({
            name: `${preset.name} (${preset.country})`,
            city: preset.name,
            district: preset.districts[0] || 'Centre',
            lat: preset.lat,
            lng: preset.lng
          });
        }
      }
    });

    if (matches.length > 0) {
      return matches;
    }

    // Fallback: If user enters a custom place name, generate a point based on city preset or default offset
    const baseCity = currentCity || CITY_PRESETS[0];
    const hash = q.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    const latOffset = ((hash % 50) - 25) / 1000; // ±0.025 deg
    const lngOffset = (((hash * 3) % 50) - 25) / 1000;

    return [{
      name: query.trim(),
      city: baseCity.name,
      district: baseCity.districts[0] || 'Zone Rapprochée',
      lat: baseCity.lat + latOffset,
      lng: baseCity.lng + lngOffset
    }];
  }

  /**
   * Helper to fetch current GPS location as a GeographicPoint
   */
  static async getGpsPoint(selectedCity: CityPreset): Promise<GeographicPoint> {
    const pos = await LocationService.getCurrentPosition(selectedCity);
    return {
      name: pos.locationAvailable ? '📍 Ma position GPS actuelle' : `📍 Position GPS (${selectedCity.name})`,
      city: selectedCity.name,
      district: pos.addressName,
      lat: pos.lat,
      lng: pos.lng,
      isGpsPosition: true
    };
  }
}

import { GeographicPoint, CityPreset } from '../types';
import { CITY_PRESETS } from '../data/locations';
import { LocationService } from './LocationService';

export const IVORIAN_GEOGRAPHIC_DATABASE: GeographicPoint[] = [
  // --- ABIDJAN COCODY & LANDMARKS ---
  { name: 'Carrefour Duncan', city: 'Abidjan', district: 'Cocody (Deux-Plateaux / Duncan)', lat: 5.3672, lng: -3.9875 },
  { name: 'Riviera Palmeraie', city: 'Abidjan', district: 'Cocody (Riviera Palmeraie)', lat: 5.3712, lng: -3.9545 },
  { name: 'Cocody Angré (8ème Tranche)', city: 'Abidjan', district: 'Cocody (Angré)', lat: 5.3850, lng: -3.9920 },
  { name: 'Cocody Angré (Château / 7ème Tranche)', city: 'Abidjan', district: 'Cocody (Angré)', lat: 5.3910, lng: -3.9880 },
  { name: 'Cocody Angré (9ème Tranche / Soleil 3)', city: 'Abidjan', district: 'Cocody (Angré)', lat: 5.3980, lng: -3.9960 },
  { name: 'CHU de Cocody', city: 'Abidjan', district: 'Cocody (Université)', lat: 5.3435, lng: -4.0048 },
  { name: 'CHU d\'Angré', city: 'Abidjan', district: 'Cocody (Angré CHU)', lat: 5.4050, lng: -3.9720 },
  { name: 'Boulevard François Mitterrand', city: 'Abidjan', district: 'Cocody (Mitterrand)', lat: 5.3520, lng: -3.9780 },
  { name: 'Boulevard Latrille (Deux-Plateaux)', city: 'Abidjan', district: 'Cocody (Deux-Plateaux)', lat: 5.3580, lng: -4.0080 },
  { name: 'Cocody Riviera 2', city: 'Abidjan', district: 'Cocody (Riviera)', lat: 5.3480, lng: -3.9850 },
  { name: 'Cocody Riviera 3 (Lycée Français)', city: 'Abidjan', district: 'Cocody (Riviera 3)', lat: 5.3590, lng: -3.9680 },
  { name: 'Cocody Riviera Golf', city: 'Abidjan', district: 'Cocody (Riviera Golf)', lat: 5.3390, lng: -3.9780 },
  { name: 'Cocody Riviera Bonoumin', city: 'Abidjan', district: 'Cocody (Bonoumin)', lat: 5.3620, lng: -3.9720 },
  { name: 'Cocody Riviera Faya / Nouveau Goudron', city: 'Abidjan', district: 'Cocody (Faya)', lat: 5.3780, lng: -3.9350 },
  { name: 'Cocody Riviera Abatta', city: 'Abidjan', district: 'Cocody (Abatta)', lat: 5.3650, lng: -3.9120 },
  { name: 'Cocody Carrefour de la Vie', city: 'Abidjan', district: 'Cocody (Centre)', lat: 5.3330, lng: -4.0180 },
  { name: 'Cocody St Jean / Université FHB', city: 'Abidjan', district: 'Cocody (St Jean)', lat: 5.3410, lng: -4.0010 },
  { name: 'Cocody Deux-Plateaux Vallons', city: 'Abidjan', district: 'Cocody (Vallons)', lat: 5.3550, lng: -4.0020 },
  { name: 'Cocody Deux-Plateaux Aghien', city: 'Abidjan', district: 'Cocody (Aghien)', lat: 5.3720, lng: -3.9980 },
  { name: 'Cocody Danga', city: 'Abidjan', district: 'Cocody (Danga)', lat: 5.3320, lng: -4.0080 },
  { name: 'Cocody Ambassades', city: 'Abidjan', district: 'Cocody (Ambassades)', lat: 5.3280, lng: -4.0020 },
  { name: 'Cocody Blokhauss', city: 'Abidjan', district: 'Cocody (Blokhauss)', lat: 5.3240, lng: -4.0090 },
  { name: 'Cocody Anono', city: 'Abidjan', district: 'Cocody (Anono)', lat: 5.3420, lng: -3.9720 },

  // --- ABIDJAN YOPOUGON ---
  { name: 'Yopougon Siporex / Gare', city: 'Abidjan', district: 'Yopougon (Siporex)', lat: 5.3120, lng: -4.0220 },
  { name: 'Yopougon Ficgayo / Bel Air', city: 'Abidjan', district: 'Yopougon (Ficgayo)', lat: 5.3280, lng: -4.0380 },
  { name: 'Yopougon Carrefour Sable', city: 'Abidjan', district: 'Yopougon (Sable)', lat: 5.3370, lng: -4.0680 },
  { name: 'Yopougon Maroc / Carrefour Oasis', city: 'Abidjan', district: 'Yopougon (Maroc)', lat: 5.3450, lng: -4.0520 },
  { name: 'Yopougon Niangon Sud / Nord', city: 'Abidjan', district: 'Yopougon (Niangon)', lat: 5.3250, lng: -4.0880 },
  { name: 'Yopougon Toits Rouges', city: 'Abidjan', district: 'Yopougon (Toits Rouges)', lat: 5.3200, lng: -4.0620 },
  { name: 'Yopougon Sideci / Palais de Justice', city: 'Abidjan', district: 'Yopougon (Sideci)', lat: 5.3360, lng: -4.0500 },
  { name: 'Yopougon Académie / Zone Industrielle', city: 'Abidjan', district: 'Yopougon (Zone Industrielle)', lat: 5.3520, lng: -4.0820 },
  { name: 'CHU de Yopougon', city: 'Abidjan', district: 'Yopougon (CHU)', lat: 5.3610, lng: -4.0950 },
  { name: 'Yopougon Gesco / Autoroute du Nord', city: 'Abidjan', district: 'Yopougon (Gesco)', lat: 5.3780, lng: -4.0990 },

  // --- ABIDJAN PLATEAU & BRIDGES ---
  { name: 'Plateau Centre Administratif (Place de la République)', city: 'Abidjan', district: 'Plateau', lat: 5.3250, lng: -4.0190 },
  { name: 'Plateau Avenue Chardy / Rue du Commerce', city: 'Abidjan', district: 'Plateau', lat: 5.3210, lng: -4.0170 },
  { name: 'Plateau Cité Administrative / Tour Postel 2001', city: 'Abidjan', district: 'Plateau', lat: 5.3290, lng: -4.0210 },
  { name: 'Pont Henri Konan Bédié (HKB)', city: 'Abidjan', district: 'Cocody / Marcory', lat: 5.3180, lng: -3.9980 },
  { name: 'Pont Alassane Ouattara (5ème Pont)', city: 'Abidjan', district: 'Plateau / Cocody', lat: 5.3340, lng: -4.0150 },
  { name: 'Pont Général de Gaulle', city: 'Abidjan', district: 'Plateau / Treichville', lat: 5.3190, lng: -4.0160 },
  { name: 'Pont Houphouët-Boigny', city: 'Abidjan', district: 'Plateau / Treichville', lat: 5.3210, lng: -4.0190 },

  // --- ABIDJAN MARCORY & TREICHVILLE ---
  { name: 'Marcory Zone 4 (Rue du 7 Décembre)', city: 'Abidjan', district: 'Marcory (Zone 4)', lat: 5.2950, lng: -3.9850 },
  { name: 'Marcory Biétry / Boulevard de Marseille', city: 'Abidjan', district: 'Marcory (Biétry)', lat: 5.2890, lng: -3.9890 },
  { name: 'Marcory Grand Carrefour / Marché', city: 'Abidjan', district: 'Marcory (Centre)', lat: 5.3050, lng: -3.9820 },
  { name: 'Marcory Résidentiel / Carrefour Solibra', city: 'Abidjan', district: 'Marcory (Solibra)', lat: 5.3080, lng: -3.9970 },
  { name: 'Marcory Boulevard VGE (Cap Sud / Prima)', city: 'Abidjan', district: 'Marcory (VGE)', lat: 5.3020, lng: -3.9820 },
  { name: 'Treichville Gare de Bassam / Avenue 16', city: 'Abidjan', district: 'Treichville', lat: 5.3020, lng: -4.0080 },
  { name: 'Treichville Palais des Sports / Boulevard Nanan', city: 'Abidjan', district: 'Treichville', lat: 5.3080, lng: -4.0120 },
  { name: 'CHU de Treichville', city: 'Abidjan', district: 'Treichville (CHU)', lat: 5.3050, lng: -4.0090 },

  // --- ABIDJAN ADJAMÉ, ABOBO & KOUMASSI ---
  { name: 'Adjamé Liberté / Gare Routière', city: 'Abidjan', district: 'Adjamé (Liberté)', lat: 5.3510, lng: -4.0250 },
  { name: 'Adjamé Grand Marché / Forum', city: 'Abidjan', district: 'Adjamé (Marché)', lat: 5.3560, lng: -4.0270 },
  { name: 'Adjamé 220 Logements', city: 'Abidjan', district: 'Adjamé (220 Logements)', lat: 5.3480, lng: -4.0200 },
  { name: 'Abobo Rond-point Mairie / Gendarmerie', city: 'Abidjan', district: 'Abobo (Mairie)', lat: 5.4150, lng: -4.0180 },
  { name: 'Abobo Gare / PK 18', city: 'Abidjan', district: 'Abobo (Gare)', lat: 5.4220, lng: -4.0230 },
  { name: 'Abobo Samaké / Dokui', city: 'Abidjan', district: 'Abobo (Dokui)', lat: 5.3950, lng: -4.0150 },
  { name: 'Abobo Carrefour Camp Militaire', city: 'Abidjan', district: 'Abobo (Camp Militaire)', lat: 5.4350, lng: -4.0120 },
  { name: 'Abobo Avocatier / Belle-Ville', city: 'Abidjan', district: 'Abobo (Avocatier)', lat: 5.4380, lng: -4.0320 },
  { name: 'Koumassi Remblais / Saint-Étienne', city: 'Abidjan', district: 'Koumassi (Remblais)', lat: 5.2910, lng: -3.9520 },
  { name: 'Koumassi Grand Carrefour / Marché', city: 'Abidjan', district: 'Koumassi (Centre)', lat: 5.2980, lng: -3.9480 },
  { name: 'Koumassi Campement / Soweto', city: 'Abidjan', district: 'Koumassi (Campement)', lat: 5.2850, lng: -3.9380 },

  // --- PORT-BOUËT & BINGERVILLE ---
  { name: 'Port-Bouët Aéroport Houphouët-Boigny', city: 'Abidjan', district: 'Port-Bouët (Aéroport)', lat: 5.2610, lng: -3.9260 },
  { name: 'Port-Bouët Carrefour Akwaba / Phare', city: 'Abidjan', district: 'Port-Bouët (Akwaba)', lat: 5.2670, lng: -3.9350 },
  { name: 'Port-Bouët Vridi / Zone Portuaire', city: 'Abidjan', district: 'Port-Bouët (Vridi)', lat: 5.2580, lng: -4.0020 },
  { name: 'Port-Bouët Gonzagueville / Derrière Wharf', city: 'Abidjan', district: 'Port-Bouët (Gonzagueville)', lat: 5.2480, lng: -3.8820 },
  { name: 'Bingerville Centre / Jardin Botanique', city: 'Abidjan', district: 'Bingerville', lat: 5.3560, lng: -3.8860 },
  { name: 'Bingerville Feh Kessé / Carrefour Blanchon', city: 'Abidjan', district: 'Bingerville (Feh Kessé)', lat: 5.3620, lng: -3.9050 },
  { name: 'Attécoubé Agban / Locodjro', city: 'Abidjan', district: 'Attécoubé', lat: 5.3350, lng: -4.0380 },
  { name: 'Songon Centre / Bimbresso', city: 'Abidjan', district: 'Songon', lat: 5.3210, lng: -4.2480 },
  { name: 'Anyama Centre Ville / Mairie', city: 'Abidjan', district: 'Anyama', lat: 5.4950, lng: -4.0510 },

  // --- MAJOR CITIES IN CÔTE D'IVOIRE ---
  { name: 'Grand-Bassam Quartier France / Plage', city: 'Grand-Bassam', district: 'Grand-Bassam (France)', lat: 5.2050, lng: -3.7380 },
  { name: 'Grand-Bassam Moossou / Carrefour Phare', city: 'Grand-Bassam', district: 'Grand-Bassam (Moossou)', lat: 5.2180, lng: -3.7550 },
  { name: 'Grand-Bassam Impérial / Mockeyville', city: 'Grand-Bassam', district: 'Grand-Bassam (Impérial)', lat: 5.2120, lng: -3.7420 },
  { name: 'Grand-Bassam Grand Marché / Gare', city: 'Grand-Bassam', district: 'Grand-Bassam (Centre)', lat: 5.2085, lng: -3.7395 },
  { name: 'Yamoussoukro Basilique Notre-Dame de la Paix', city: 'Yamoussoukro', district: 'Yamoussoukro (Basilique)', lat: 6.8110, lng: -5.2960 },
  { name: 'Yamoussoukro Fondation Félix Houphouët-Boigny', city: 'Yamoussoukro', district: 'Yamoussoukro (Fondation)', lat: 6.8200, lng: -5.2810 },
  { name: 'Bouaké Centre Ville / Grand Marché', city: 'Bouaké', district: 'Bouaké (Commerce)', lat: 7.6930, lng: -5.0310 },
  { name: 'Bouaké Nimbo / Ahougnanssou', city: 'Bouaké', district: 'Bouaké (Nimbo)', lat: 7.6880, lng: -5.0480 },
  { name: 'San-Pédro Port / Cité Bardot', city: 'San-Pédro', district: 'San-Pédro (Port)', lat: 4.7500, lng: -6.6330 },
  { name: 'Korhogo Mont Korhogo / Centre', city: 'Korhogo', district: 'Korhogo (Centre)', lat: 9.4580, lng: -5.6290 },
  { name: 'Daloa Centre / Grand Marché', city: 'Daloa', district: 'Daloa (Commerce)', lat: 6.8770, lng: -6.4500 },
  { name: 'Man Mont Tonkpi / Cascade', city: 'Man', district: 'Man (Centre)', lat: 7.4120, lng: -7.5530 },
  { name: 'Gagnoa Centre / Dioulabougou', city: 'Gagnoa', district: 'Gagnoa', lat: 6.1330, lng: -5.9500 },
  { name: 'Abengourou Palais Royal / Centre', city: 'Abengourou', district: 'Abengourou', lat: 6.7290, lng: -3.4960 },
  { name: 'Assinie Mafia / Bord de Lagune', city: 'Assinie', district: 'Assinie (Mafia)', lat: 5.1380, lng: -3.2840 }
];

export class GeographicSearchService {
  private static lastKnownGps: { lat: number; lng: number } | null = null;

  static setLastKnownGps(gps: { lat: number; lng: number } | null): void {
    GeographicSearchService.lastKnownGps = gps;
  }

  static getLastKnownGps(): { lat: number; lng: number } | null {
    return GeographicSearchService.lastKnownGps;
  }

  /**
   * Searches geographical places synchronously with priority to Côte d'Ivoire.
   * Never invents coordinates: returns [] when no real match exists.
   */
  static searchPlaces(query: string, currentCity?: CityPreset): GeographicPoint[] {
    const q = query.trim().toLowerCase();
    if (!q) {
      const defaultCity = currentCity?.name?.toLowerCase();
      if (defaultCity) {
        const cityPlaces = IVORIAN_GEOGRAPHIC_DATABASE.filter(p => p.city.toLowerCase() === defaultCity);
        if (cityPlaces.length > 0) {
          return cityPlaces.slice(0, 10);
        }
      }
      return IVORIAN_GEOGRAPHIC_DATABASE.slice(0, 10);
    }

    const normalizeStr = (s: string) =>
      s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

    // Split query terms for smart multi-word matching (e.g. "carrefour duncan", "riviera palmeraie")
    const terms = normalizeStr(q).split(/\s+/).filter(t => t.length > 0);

    const matches = IVORIAN_GEOGRAPHIC_DATABASE.filter(p => {
      const targetString = normalizeStr(`${p.name} ${p.city} ${p.district || ''}`);
      return terms.every(term => targetString.includes(term));
    });

    // Also search CITY_PRESETS if not already covered
    CITY_PRESETS.forEach(preset => {
      const presetString = normalizeStr(`${preset.name} ${preset.country}`);
      if (terms.every(term => presetString.includes(term))) {
        if (!matches.some(m => m.city.toLowerCase() === preset.name.toLowerCase() && m.name.toLowerCase() === preset.name.toLowerCase())) {
          matches.push({
            name: `${preset.name} (${preset.country})`,
            city: preset.name,
            district: preset.districts[0] || 'Centre-ville',
            lat: preset.lat,
            lng: preset.lng
          });
        }
      }
    });

    if (matches.length > 0) {
      return matches.slice(0, 15);
    }

    return [];
  }

  /**
   * Asynchronously searches places with online OpenStreetMap Nominatim geocoding
   * oriented toward the user's real GPS position (viewbox ±0.5°, bounded=0, countrycodes=ci),
   * combined with the local offline database.
   */
  private static searchCache = new Map<string, { at: number; value: GeographicPoint[] }>();

  static async searchPlacesAsync(
    query: string,
    currentCity?: CityPreset,
    userGps?: { lat: number; lng: number } | null
  ): Promise<GeographicPoint[]> {
    const localResults = GeographicSearchService.searchPlaces(query, currentCity);
    const q = query.trim();

    if (!q || q.length < 2 || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      return localResults;
    }

    // Mémoire des recherches récentes : moins d'appels au service public gratuit (Nominatim limite à ~1 appel/s).
    const cacheOn = !((import.meta as any).env?.MODE === 'test');
    const gpsForCache = userGps !== undefined ? userGps : GeographicSearchService.lastKnownGps;
    const cacheKey = `${q.toLowerCase()}|${gpsForCache ? `${gpsForCache.lat.toFixed(1)},${gpsForCache.lng.toFixed(1)}` : 'x'}`;
    if (cacheOn) {
      const hit = GeographicSearchService.searchCache.get(cacheKey);
      if (hit && Date.now() - hit.at < 10 * 60 * 1000) return hit.value;
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2500);

      const searchParam = encodeURIComponent(q);
      let url = `https://nominatim.openstreetmap.org/search?q=${searchParam}&format=json&addressdetails=1&limit=5&countrycodes=ci`;

      const gps = userGps !== undefined ? userGps : GeographicSearchService.lastKnownGps;
      if (
        gps &&
        typeof gps.lat === 'number' &&
        typeof gps.lng === 'number' &&
        Number.isFinite(gps.lat) &&
        Number.isFinite(gps.lng) &&
        (gps.lat !== 0 || gps.lng !== 0)
      ) {
        const minLon = (gps.lng - 0.5).toFixed(4);
        const maxLat = (gps.lat + 0.5).toFixed(4);
        const maxLon = (gps.lng + 0.5).toFixed(4);
        const minLat = (gps.lat - 0.5).toFixed(4);
        url += `&viewbox=${minLon},${maxLat},${maxLon},${minLat}&bounded=0`;
      }

      const response = await fetch(url, {
        headers: {
          'Accept-Language': 'fr,en'
        },
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data) && data.length > 0) {
          const onlinePoints: GeographicPoint[] = data.map((item: any) => {
            const addr = item.address || {};
            const district = addr.suburb || addr.neighbourhood || addr.city_district || addr.quarter || addr.road || 'Zone';
            const city = addr.city || addr.town || addr.village || addr.municipality || addr.county || currentCity?.name || 'Côte d\'Ivoire';
            return {
              name: item.name || item.display_name.split(',')[0],
              city: city,
              district: district,
              lat: parseFloat(item.lat),
              lng: parseFloat(item.lon)
            };
          }).filter(p => !isNaN(p.lat) && !isNaN(p.lng));

          // Merge online results first without duplicates
          const combined = [...onlinePoints];
          for (const local of localResults) {
            const isDup = combined.some(o => 
              Math.abs(o.lat - local.lat) < 0.002 && Math.abs(o.lng - local.lng) < 0.002
            );
            if (!isDup) {
              combined.push(local);
            }
          }
          const finalList = combined.slice(0, 15);
          if (cacheOn) {
            if (GeographicSearchService.searchCache.size > 80) GeographicSearchService.searchCache.clear();
            GeographicSearchService.searchCache.set(cacheKey, { at: Date.now(), value: finalList });
          }
          return finalList;
        }
      }
    } catch (e) {
      // Graceful fallback to local results on network timeout or CORS
    }

    return localResults;
  }

  /**
   * Géocodage inverse : convertit des coordonnées GPS (lat, lng) en nom de lieu / quartier précis
   */
  static async reverseGeocode(lat: number, lng: number, selectedCity?: CityPreset): Promise<string> {
    // 1. Recherche instantanée dans la base locale d'intérêt
    let bestMatch: GeographicPoint | null = null;
    let minDistSq = Infinity;

    for (const pt of IVORIAN_GEOGRAPHIC_DATABASE) {
      const dLat = pt.lat - lat;
      const dLng = pt.lng - lng;
      const distSq = dLat * dLat + dLng * dLng;
      if (distSq < minDistSq) {
        minDistSq = distSq;
        bestMatch = pt;
      }
    }

    // Si le lieu local le plus proche est à moins de ~1.5km (distSq < 0.00025)
    if (bestMatch && minDistSq < 0.00025) {
      return bestMatch.name || bestMatch.district || selectedCity?.name || 'Position détectée';
    }

    // 2. Si réseau en ligne, interroger la géolocalisation inversée OSM Nominatim
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 2000);
        const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=17&addressdetails=1`;
        const res = await fetch(url, { 
          headers: { 'Accept-Language': 'fr' },
          signal: controller.signal
        });
        clearTimeout(timeoutId);

        if (res.ok) {
          const data = await res.json();
          const addr = data.address || {};
          const road = addr.road || addr.pedestrian || addr.suburb || addr.neighbourhood || addr.quarter || addr.amenity;
          const district = addr.suburb || addr.neighbourhood || addr.city_district || addr.quarter;

          if (road && district && road !== district) {
            return `${road}, ${district}`;
          }
          if (road) return road;
          if (district) return district;
        }
      } catch {
        // En cas de timeout ou erreur réseau, continuer vers le meilleur match local
      }
    }

    if (bestMatch) {
      return bestMatch.name || bestMatch.district || selectedCity?.name || 'Position détectée';
    }

    return selectedCity?.districts?.[0] || selectedCity?.name || 'Position GPS';
  }

  /**
   * Helper to fetch current GPS location as a GeographicPoint.
   * Returns null if real GPS is unavailable (never returns {lat:0,lng:0} or city center).
   */
  static async getGpsPoint(selectedCity: CityPreset): Promise<GeographicPoint | null> {
    try {
      const pos = await LocationService.getCurrentPosition(selectedCity);
      if (
        !pos ||
        pos.locationAvailable === false ||
        typeof pos.lat !== 'number' ||
        typeof pos.lng !== 'number' ||
        !Number.isFinite(pos.lat) ||
        !Number.isFinite(pos.lng) ||
        (pos.lat === 0 && pos.lng === 0)
      ) {
        return null;
      }
      GeographicSearchService.lastKnownGps = { lat: pos.lat, lng: pos.lng };
      return {
        name: '📍 Ma position GPS actuelle',
        city: selectedCity.name,
        district: pos.addressName,
        lat: pos.lat,
        lng: pos.lng,
        isGpsPosition: true
      };
    } catch {
      return null;
    }
  }
}


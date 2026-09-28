import { CityPreset, Incident, CitizenPublication, Alert } from '../types';
import { isIncidentExpired } from '../services/IncidentExpirationService';

export interface SupportedCountry {
  code: string;
  name: string;
  flag: string;
  phoneCode: string;
  active: boolean;
  statusBadge?: string;
  region?: string;
  availableCitiesCount?: number;
}

/**
 * Central Source of Truth for Countries & Geographic Data in AfriSOS
 */
export const SUPPORTED_COUNTRIES: SupportedCountry[] = [
  {
    code: 'CI',
    name: "Côte d'Ivoire",
    flag: '🇨🇮',
    phoneCode: '+225',
    active: true,
    region: 'Afrique de l\'Ouest',
    availableCitiesCount: 24
  },
  {
    code: 'SN',
    name: 'Sénégal',
    flag: '🇸🇳',
    phoneCode: '+221',
    active: false,
    statusBadge: 'Bientôt disponible',
    region: 'Afrique de l\'Ouest'
  },
  {
    code: 'ML',
    name: 'Mali',
    flag: '🇲🇱',
    phoneCode: '+223',
    active: false,
    statusBadge: 'Bientôt disponible',
    region: 'Afrique de l\'Ouest'
  },
  {
    code: 'BF',
    name: 'Burkina Faso',
    flag: '🇧🇫',
    phoneCode: '+226',
    active: false,
    statusBadge: 'Bientôt disponible',
    region: 'Afrique de l\'Ouest'
  },
  {
    code: 'BJ',
    name: 'Bénin',
    flag: '🇧🇯',
    phoneCode: '+229',
    active: false,
    statusBadge: 'Bientôt disponible',
    region: 'Afrique de l\'Ouest'
  },
  {
    code: 'TG',
    name: 'Togo',
    flag: '🇹🇬',
    phoneCode: '+228',
    active: false,
    statusBadge: 'Bientôt disponible',
    region: 'Afrique de l\'Ouest'
  },
  {
    code: 'GN',
    name: 'Guinée',
    flag: '🇬🇳',
    phoneCode: '+224',
    active: false,
    statusBadge: 'Bientôt disponible',
    region: 'Afrique de l\'Ouest'
  },
  {
    code: 'GH',
    name: 'Ghana',
    flag: '🇬🇭',
    phoneCode: '+233',
    active: false,
    statusBadge: 'Bientôt disponible',
    region: 'Afrique de l\'Ouest'
  },
  {
    code: 'NG',
    name: 'Nigeria',
    flag: '🇳🇬',
    phoneCode: '+234',
    active: false,
    statusBadge: 'Bientôt disponible',
    region: 'Afrique de l\'Ouest'
  }
];

export interface ExtendedCityPreset extends CityPreset {
  category?: 'metro' | 'commune' | 'interior';
  regionName?: string;
}

export const IVORIAN_COMMUNES_AND_CITIES: ExtendedCityPreset[] = [
  // 1. Métropole Principale
  {
    id: 'abidjan',
    name: 'Abidjan (Métropole)',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.359952,
    lng: -4.008256,
    zoom: 12,
    category: 'metro',
    regionName: 'District Autonome d\'Abidjan',
    districts: [
      'Cocody',
      'Yopougon',
      'Abobo',
      'Marcory',
      'Plateau',
      'Treichville',
      'Adjamé',
      'Koumassi',
      'Port-Bouët',
      'Attécoubé',
      'Bingerville',
      'Anyama',
      'Songon'
    ]
  },

  // 2. Communes du Grand Abidjan
  {
    id: 'cocody',
    name: 'Cocody',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.3610,
    lng: -3.9850,
    zoom: 13,
    category: 'commune',
    regionName: 'Abidjan Nord-Est',
    districts: ['Riviera 1-2-3-4', 'Deux Plateaux', 'Angré', 'Mermoz', 'St Jean', 'Palmeraie', 'Anono', 'Blockhauss', 'Danga']
  },
  {
    id: 'yopougon',
    name: 'Yopougon',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.3400,
    lng: -4.0700,
    zoom: 13,
    category: 'commune',
    regionName: 'Abidjan Ouest',
    districts: ['Niangon', 'Toits Rouges', 'Siporex', 'Gargoute', 'Cité Verte', 'Bande Rouge', 'Maroc', 'Selmer', 'Sideci']
  },
  {
    id: 'abobo',
    name: 'Abobo',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.4167,
    lng: -4.0167,
    zoom: 13,
    category: 'commune',
    regionName: 'Abidjan Nord',
    districts: ['SOGEFIHA', 'Abobo Avocatier', 'Abobo PK18', 'Anokoua Kouté', 'Akéikoi', 'N’Dotré', 'Samaké', 'Gare']
  },
  {
    id: 'marcory',
    name: 'Marcory',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.3050,
    lng: -3.9880,
    zoom: 13,
    category: 'commune',
    regionName: 'Abidjan Sud',
    districts: ['Zone 4C', 'Biétry', 'Anoumabo', 'Marcory Résidentiel', 'Remblais', 'Champroux', 'GFCI']
  },
  {
    id: 'treichville',
    name: 'Treichville',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.3000,
    lng: -4.0100,
    zoom: 13,
    category: 'commune',
    regionName: 'Abidjan Sud',
    districts: ['Avenue 16', 'Cité Arras', 'Zone Industrielle', 'Bassin Minier', 'Belleville', 'Rue 12', 'France-Amérique']
  },
  {
    id: 'koumassi',
    name: 'Koumassi',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.2900,
    lng: -3.9500,
    zoom: 13,
    category: 'commune',
    regionName: 'Abidjan Sud-Est',
    districts: ['Prodomo', 'Grand Campement', 'Sopim', 'Acalia', 'Sicogi', 'Remblais', 'Zone Industrielle']
  },
  {
    id: 'port_bouet',
    name: 'Port-Bouët',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.2500,
    lng: -3.9300,
    zoom: 13,
    category: 'commune',
    regionName: 'Abidjan Littoral',
    districts: ['Aéroport F.H.B', 'Vridi', 'Gonzagueville', 'Jean Folly', 'Adjouffou', 'Derrière Wharf', 'Abattoir']
  },
  {
    id: 'adjame',
    name: 'Adjamé',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.3500,
    lng: -4.0200,
    zoom: 13,
    category: 'commune',
    regionName: 'Abidjan Centre-Nord',
    districts: ['Forum', 'Mirador', 'Williamsville', 'Paillet', 'Indénié', '220 Logements', 'Bracodi']
  },
  {
    id: 'plateau',
    name: 'Plateau',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.3260,
    lng: -4.0190,
    zoom: 14,
    category: 'commune',
    regionName: 'Centre des Affaires',
    districts: ['Centre des Affaires', 'Avenue Chardy', 'Cité Administrative', 'République', 'Avenue Delafosse', 'Poste']
  },
  {
    id: 'attecoube',
    name: 'Attécoubé',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.3333,
    lng: -4.0500,
    zoom: 13,
    category: 'commune',
    regionName: 'Abidjan Ouest',
    districts: ['Santai', 'Boribana', 'Agban', 'Locodjro', 'Abobo-Doumé', 'Sebroko']
  },
  {
    id: 'bingerville',
    name: 'Bingerville',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.3550,
    lng: -3.8850,
    zoom: 13,
    category: 'commune',
    regionName: 'Grand Abidjan Est',
    districts: ['Cité Feh Kessé', 'ECA', 'Jardin Botanique', 'Anan', 'Eloka', 'Blanchon', 'Savane']
  },
  {
    id: 'anyama',
    name: 'Anyama',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.4920,
    lng: -4.0510,
    zoom: 13,
    category: 'commune',
    regionName: 'Grand Abidjan Nord',
    districts: ['Zossonkoi', 'Anyama Résidentiel', 'Schneider', 'Brofodoumé', 'Stade Ebimpé', 'Belle-Ville']
  },
  {
    id: 'songon',
    name: 'Songon',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.3160,
    lng: -4.2500,
    zoom: 12,
    category: 'commune',
    regionName: 'Grand Abidjan Ouest',
    districts: ['Songon Agban', 'Songon Dagbé', 'Songon Kassemble', 'Bago', 'M’Brimbo', 'Abiaté']
  },

  // 3. Grandes Villes de l'Intérieur & Capitales
  {
    id: 'yamoussoukro',
    name: 'Yamoussoukro',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 6.8276,
    lng: -5.2893,
    zoom: 13,
    category: 'interior',
    regionName: 'District Autonome (Capitale Politique)',
    districts: ['Basilique', 'Fondation', 'Morofé', 'Assabou', 'N’Zuessy', '200 Logements', 'Dioulakro', 'Kokrenou']
  },
  {
    id: 'bouake',
    name: 'Bouaké',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 7.6900,
    lng: -5.0300,
    zoom: 13,
    category: 'interior',
    regionName: 'Région du Gbêkê (Centre)',
    districts: ['Commerce', 'Koko', 'Ahougnanssou', 'Nimbo', 'Dar-es-Salam', 'Broukro', 'Air France', 'Belleville']
  },
  {
    id: 'san_pedro',
    name: 'San-Pédro',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 4.7485,
    lng: -6.6363,
    zoom: 13,
    category: 'interior',
    regionName: 'Région de San-Pédro (Sud-Ouest)',
    districts: ['Zone Portuaire', 'Cité', 'Bardot', 'Sewéké', 'Balmer', 'Lac', 'Bardo 13']
  },
  {
    id: 'korhogo',
    name: 'Korhogo',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 9.4580,
    lng: -5.6296,
    zoom: 13,
    category: 'interior',
    regionName: 'Région du Poro (Nord)',
    districts: ['Koko', 'Soba', 'Sinistré', 'Téhéni', 'Petit Paris', 'Air France', 'Gbonzoro']
  },
  {
    id: 'daloa',
    name: 'Daloa',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 6.8774,
    lng: -6.4502,
    zoom: 13,
    category: 'interior',
    regionName: 'Région du Haut-Sassandra (Centre-Ouest)',
    districts: ['Commerce', 'Tazibouo', 'Lobia', 'Gbeuliville', 'Marais', 'Kennedy', 'Labia']
  },
  {
    id: 'man',
    name: 'Man',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 7.4125,
    lng: -7.5538,
    zoom: 13,
    category: 'interior',
    regionName: 'Région du Tonkpi (18 Montagnes / Ouest)',
    districts: ['Grand Gbapleu', 'Domoraud', 'Libreville', 'Doyagouiné', 'Kôkô', 'Sari', 'Cascades']
  },
  {
    id: 'gagnoa',
    name: 'Gagnoa',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 6.1319,
    lng: -5.9506,
    zoom: 13,
    category: 'interior',
    regionName: 'Région du Gôh (Centre-Ouest)',
    districts: ['Babré', 'Garahio', 'Dioulabougou', 'Commerce', 'Zapredia', 'Gnagbodougnoa']
  },
  {
    id: 'divo',
    name: 'Divo',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.8374,
    lng: -5.3572,
    zoom: 13,
    category: 'interior',
    regionName: 'Région du Lôh-Djiboua (Sud)',
    districts: ['Bada', 'Dialogue', 'Grémian', 'Libreville', 'Konankro', 'Plateau']
  },
  {
    id: 'abengourou',
    name: 'Abengourou',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 6.7297,
    lng: -3.4964,
    zoom: 13,
    category: 'interior',
    regionName: 'Région de l\'Indénié-Djuablin (Est)',
    districts: ['Plateau', 'Agnikro', 'Cafétou', 'Adaou', 'Relais', 'Château']
  },
  {
    id: 'grand_bassam',
    name: 'Grand-Bassam',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.2078,
    lng: -3.7389,
    zoom: 13,
    category: 'interior',
    regionName: 'Région du Sud-Comoé (Littoral)',
    districts: ['Quartier France (Patrimoine)', 'Impérial', 'Moossou', 'Phare', 'Rosiers', 'Cafop']
  },
  {
    id: 'soubre',
    name: 'Soubré',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.7856,
    lng: -6.5939,
    zoom: 13,
    category: 'interior',
    regionName: 'Région de la Nawa (Sud-Ouest)',
    districts: ['Campement', 'Gbakro', 'Résidentiel', 'Zone Barrage', 'Kipea']
  }
];

export const CITY_PRESETS: CityPreset[] = IVORIAN_COMMUNES_AND_CITIES;

export function getPresetById(id: string): CityPreset {
  const found = CITY_PRESETS.find(c => c.id === id);
  return found || CITY_PRESETS[0];
}

/**
 * Calculates geographic distance in kilometers using the Haversine formula
 */
export function calculateDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // Earth radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Filters incidents corresponding strictly to the selected City or Commune
 */
export function filterIncidentsForCity(incidents: Incident[], city: CityPreset): Incident[] {
  if (!city || !incidents || incidents.length === 0) return [];

  const cityNameNorm = city.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const isAbidjanMetro = city.id === 'abidjan';

  return incidents.filter(inc => {
    if (!inc.location) return false;
    if (isIncidentExpired(inc)) return false;

    const incCityNorm = (inc.location.city || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const incDistrictNorm = (inc.location.district || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const incAddressNorm = (inc.location.addressName || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

    const dist = calculateDistanceKm(city.lat, city.lng, inc.location.lat, inc.location.lng);

    // 1. Abidjan Métropole : regroupe tous les incidents de la région d'Abidjan (< 35km ou ville Abidjan)
    if (isAbidjanMetro) {
      if (incCityNorm.includes('abidjan') || dist <= 35) return true;
      if (city.districts?.some(d => incDistrictNorm.includes(d.toLowerCase()))) return true;
      return false;
    }

    // 2. Commune spécifique d'Abidjan (ex: Cocody, Yopougon, Abobo, Marcory)
    if (incDistrictNorm.includes(cityNameNorm) || incAddressNorm.includes(cityNameNorm)) {
      return true;
    }
    if (city.districts && city.districts.some(d => incDistrictNorm.includes(d.toLowerCase()) || incAddressNorm.includes(d.toLowerCase()))) {
      return true;
    }

    // 3. Ville de l'Intérieur spécifique (ex: Yamoussoukro, Bouaké, San-Pédro, Korhogo)
    if (incCityNorm.includes(cityNameNorm) || incAddressNorm.includes(cityNameNorm) || incDistrictNorm.includes(cityNameNorm)) {
      return true;
    }

    // 4. Proximité géographique directe (dans un rayon de 15 km du centre ville/commune)
    if (dist <= 12) {
      return true;
    }

    return false;
  });
}

/**
 * Filters citizen publications corresponding strictly to the selected City or Commune
 */
export function filterPublicationsForCity(publications: CitizenPublication[], city: CityPreset): CitizenPublication[] {
  if (!city || !publications || publications.length === 0) return [];

  const cityNameNorm = (city.name || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const isAbidjanMetro = city.id === 'abidjan';

  return publications.filter(pub => {
    if (!pub.location) return false;

    const pubCityNorm = (pub.location.city || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const pubDistrictNorm = (pub.location.district || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const pubAddressNorm = (pub.location.addressName || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

    const lat = pub.location.lat ?? pub.location.latitude;
    const lng = pub.location.lng ?? pub.location.longitude;

    const hasCoords = typeof lat === 'number' && typeof lng === 'number';
    const dist = hasCoords ? calculateDistanceKm(city.lat, city.lng, lat, lng) : 99999;

    // 1. Abidjan Métropole : regroupe tout le Grand Abidjan
    if (isAbidjanMetro) {
      if (pubCityNorm.includes('abidjan') || (!pubCityNorm && hasCoords && dist <= 35) || dist <= 35) return true;
      if (city.districts?.some(d => pubDistrictNorm.includes(d.toLowerCase()))) return true;
      return false;
    }

    // 2. Commune spécifique d'Abidjan (ex: Cocody, Yopougon, Abobo)
    if (pubDistrictNorm.includes(cityNameNorm) || pubAddressNorm.includes(cityNameNorm)) {
      return true;
    }
    if (city.districts && city.districts.some(d => pubDistrictNorm.includes(d.toLowerCase()) || pubAddressNorm.includes(d.toLowerCase()))) {
      return true;
    }

    // 3. Ville de l'Intérieur spécifique (ex: Yamoussoukro, Bouaké, San-Pédro)
    if (pubCityNorm.includes(cityNameNorm) || pubDistrictNorm.includes(cityNameNorm) || pubAddressNorm.includes(cityNameNorm)) {
      return true;
    }

    // 4. Proximité géographique directe
    if (hasCoords && dist <= 15) {
      return true;
    }

    return false;
  });
}

/**
 * Filters official alerts corresponding strictly to the selected City or Commune
 */
export function filterAlertsForCity(alerts: Alert[], city: CityPreset): Alert[] {
  if (!city || !alerts || alerts.length === 0) return [];

  const cityNameNorm = (city.name || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const isAbidjanMetro = city.id === 'abidjan';

  return alerts.filter(alt => {
    if (!alt.location) return false;

    const altCityNorm = (alt.location.city || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const altDistrictNorm = (alt.location.district || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const altAddressNorm = (alt.location.addressName || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

    const dist = calculateDistanceKm(city.lat, city.lng, alt.location.lat, alt.location.lng);

    // 1. Abidjan Métropole
    if (isAbidjanMetro) {
      if (altCityNorm.includes('abidjan') || dist <= 35) return true;
      if (city.districts?.some(d => altDistrictNorm.includes(d.toLowerCase()))) return true;
      return false;
    }

    // 2. Commune spécifique
    if (altDistrictNorm.includes(cityNameNorm) || altAddressNorm.includes(cityNameNorm)) {
      return true;
    }
    if (city.districts && city.districts.some(d => altDistrictNorm.includes(d.toLowerCase()) || altAddressNorm.includes(d.toLowerCase()))) {
      return true;
    }

    // 3. Ville de l'Intérieur
    if (altCityNorm.includes(cityNameNorm) || altDistrictNorm.includes(cityNameNorm) || altAddressNorm.includes(cityNameNorm)) {
      return true;
    }

    // 4. Proximité
    if (dist <= 15) {
      return true;
    }

    return false;
  });
}

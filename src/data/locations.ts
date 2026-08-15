import { CityPreset } from '../types';

export interface SupportedCountry {
  code: string;
  name: string;
  flag: string;
  phoneCode: string;
  active: boolean;
}

/**
 * Central Source of Truth for Geographic Data in AfriSOS
 * Focused exclusively on CÔTE D'IVOIRE (Grand Abidjan Communes & Localities)
 */
export const SUPPORTED_COUNTRIES: SupportedCountry[] = [
  {
    code: 'CI',
    name: "Côte d'Ivoire",
    flag: '🇨🇮',
    phoneCode: '+225',
    active: true
  }
];

export const IVORIAN_COMMUNES: CityPreset[] = [
  {
    id: 'abidjan',
    name: 'Abidjan (Métropole)',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.359952,
    lng: -4.008256,
    zoom: 12,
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
  {
    id: 'cocody',
    name: 'Cocody',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.3610,
    lng: -3.9850,
    zoom: 13,
    districts: ['Riviera 3', 'Deux Plateaux', 'Angré', 'Mermoz', 'St Jean', 'Palmeraie', 'Anono', 'Blockhauss']
  },
  {
    id: 'yopougon',
    name: 'Yopougon',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.3400,
    lng: -4.0700,
    zoom: 13,
    districts: ['Niangon', 'Toits Rouges', 'Sipores', 'Gargoute', 'Cité Verte', 'Bande Rouge', 'Maroc']
  },
  {
    id: 'abobo',
    name: 'Abobo',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.4167,
    lng: -4.0167,
    zoom: 13,
    districts: ['SOGEFIHA', 'Abobo Avocatier', 'Abobo PK18', 'Anokoua Kouté', 'Akéikoi', 'N’Dotré']
  },
  {
    id: 'marcory',
    name: 'Marcory',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.3050,
    lng: -3.9880,
    zoom: 13,
    districts: ['Zone 4C', 'Biétry', 'Anoumabo', 'Marcory Résidentiel', 'Remblais']
  },
  {
    id: 'treichville',
    name: 'Treichville',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.3000,
    lng: -4.0100,
    zoom: 13,
    districts: ['Avenue 16', 'Cité Arras', 'Zone Industrielle', 'Bassin Minier', 'Belleville']
  },
  {
    id: 'koumassi',
    name: 'Koumassi',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.2900,
    lng: -3.9500,
    zoom: 13,
    districts: ['Prodomo', 'Grand Campement', 'Sopim', 'Acalia', 'Sicogi']
  },
  {
    id: 'port_bouet',
    name: 'Port-Bouët',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.2500,
    lng: -3.9300,
    zoom: 13,
    districts: ['Aéroport Felix Houphouët', 'Vridi', 'Gonzagueville', 'Jean Folly', 'Adjouffou']
  },
  {
    id: 'adjame',
    name: 'Adjamé',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.3500,
    lng: -4.0200,
    zoom: 13,
    districts: ['Forum', 'Mirador', 'Williamsville', 'Paillet', 'Indénié']
  },
  {
    id: 'plateau',
    name: 'Plateau',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.3260,
    lng: -4.0190,
    zoom: 14,
    districts: ['Centre des Affaires', 'Avenue Chardy', 'Cité Administrative', 'République']
  },
  {
    id: 'attecoube',
    name: 'Attécoubé',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.3333,
    lng: -4.0500,
    zoom: 13,
    districts: ['Santai', 'Boribana', 'Agban', 'Locodjro', 'Abobo-Doumé']
  },
  {
    id: 'bingerville',
    name: 'Bingerville',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.3550,
    lng: -3.8850,
    zoom: 13,
    districts: ['Cité Feh Kessé', 'ECA', 'Botanique', 'Anan', 'Eloka']
  },
  {
    id: 'anyama',
    name: 'Anyama',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.4920,
    lng: -4.0510,
    zoom: 13,
    districts: ['Zossonkoi', 'Anyama Résidentiel', 'Schneider', 'Brofodoumé']
  },
  {
    id: 'songon',
    name: 'Songon',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 5.3160,
    lng: -4.2500,
    zoom: 12,
    districts: ['Songon Agban', 'Songon Dagbé', 'Songon Kassemble', 'Bago']
  },
  {
    id: 'yamoussoukro',
    name: 'Yamoussoukro',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    lat: 6.8276,
    lng: -5.2893,
    zoom: 12,
    districts: ['Basilique', 'Fondation', 'Morofé', 'Assabou', 'N’Zuessy']
  }
];

export const CITY_PRESETS: CityPreset[] = IVORIAN_COMMUNES;

export function getPresetById(id: string): CityPreset {
  const found = CITY_PRESETS.find(c => c.id === id);
  return found || CITY_PRESETS[0];
}

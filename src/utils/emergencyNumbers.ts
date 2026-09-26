export interface EmergencyNumbers {
  country: string;
  police: string;
  samu: string;
  firefighters: string;
  general: string;
  labelPolice: string;
  labelSamu: string;
  labelFirefighters: string;
}

export const EMERGENCY_NUMBERS_BY_COUNTRY: Record<string, EmergencyNumbers> = {
  "Côte d'Ivoire": {
    country: "Côte d'Ivoire",
    police: "170 / 110",
    samu: "185",
    firefighters: "180",
    general: "112",
    labelPolice: "Police Secours (170 / 110)",
    labelSamu: "SAMU Abidjan (185)",
    labelFirefighters: "GSPM Sapeurs-Pompiers (180)"
  },
  "Sénégal": {
    country: "Sénégal",
    police: "17",
    samu: "15",
    firefighters: "18",
    general: "112",
    labelPolice: "Police Nationale (17)",
    labelSamu: "SAMU Sénégal (15)",
    labelFirefighters: "Sapeurs-Pompiers (18)"
  },
  "Cameroun": {
    country: "Cameroun",
    police: "117",
    samu: "119",
    firefighters: "118",
    general: "112",
    labelPolice: "Police Nationale (117)",
    labelSamu: "SAMU Cameroun (119)",
    labelFirefighters: "Corps des Sapeurs-Pompiers (118)"
  },
  "Gabon": {
    country: "Gabon",
    police: "1730",
    samu: "1300",
    firefighters: "18",
    general: "112",
    labelPolice: "Police Secours (1730)",
    labelSamu: "SAMU Gabon (1300)",
    labelFirefighters: "Sapeurs-Pompiers (18)"
  },
  "Mali": {
    country: "Mali",
    police: "17",
    samu: "15",
    firefighters: "18",
    general: "112",
    labelPolice: "Police Secours (17)",
    labelSamu: "SAMU Mali (15)",
    labelFirefighters: "Protection Civile (18)"
  },
  "Bénin": {
    country: "Bénin",
    police: "117",
    samu: "112",
    firefighters: "118",
    general: "112",
    labelPolice: "Police Républicaine (117)",
    labelSamu: "SAMU Bénin (112)",
    labelFirefighters: "Groupement Sapeurs-Pompiers (118)"
  },
  "Togo": {
    country: "Togo",
    police: "117",
    samu: "8200",
    firefighters: "118",
    general: "112",
    labelPolice: "Police Secours (117)",
    labelSamu: "SAMU Togo (8200)",
    labelFirefighters: "Corps des Sapeurs-Pompiers (118)"
  },
  "République Démocratique du Congo": {
    country: "RDC",
    police: "112",
    samu: "118",
    firefighters: "118",
    general: "112",
    labelPolice: "Police Nationale (112)",
    labelSamu: "Urgences Médicales (118)",
    labelFirefighters: "Sapeurs-Pompiers (118)"
  },
  "Congo": {
    country: "Congo-Brazzaville",
    police: "112",
    samu: "112",
    firefighters: "118",
    general: "112",
    labelPolice: "Police Secours (112)",
    labelSamu: "Urgences Médicales (112)",
    labelFirefighters: "Sapeurs-Pompiers (118)"
  },
  "France": {
    country: "France",
    police: "17",
    samu: "15",
    firefighters: "18",
    general: "112",
    labelPolice: "Police Secours (17)",
    labelSamu: "SAMU (15)",
    labelFirefighters: "Sapeurs-Pompiers (18)"
  }
};

export const DEFAULT_EMERGENCY_NUMBERS: EmergencyNumbers = {
  country: "International / Générique",
  police: "112",
  samu: "112",
  firefighters: "112",
  general: "112",
  labelPolice: "Police / Secours d'urgence (112)",
  labelSamu: "SAMU / Urgences Médicales (112)",
  labelFirefighters: "Sapeurs-Pompiers / Protection Civile (112)"
};

/**
 * Récupère dynamiquement les numéros d'urgence officiels selon le pays de la métropole.
 */
export function getEmergencyNumbersForCountry(countryName?: string): EmergencyNumbers {
  if (!countryName || typeof countryName !== 'string') {
    return DEFAULT_EMERGENCY_NUMBERS;
  }
  const clean = countryName.trim();
  
  for (const [key, value] of Object.entries(EMERGENCY_NUMBERS_BY_COUNTRY)) {
    if (clean.toLowerCase().includes(key.toLowerCase()) || key.toLowerCase().includes(clean.toLowerCase())) {
      return value;
    }
  }

  // Alias checks
  if (clean.toLowerCase().includes('ivoire') || clean.toLowerCase().includes('abidjan')) return EMERGENCY_NUMBERS_BY_COUNTRY["Côte d'Ivoire"];
  if (clean.toLowerCase().includes('senegal') || clean.toLowerCase().includes('dakar')) return EMERGENCY_NUMBERS_BY_COUNTRY["Sénégal"];
  if (clean.toLowerCase().includes('cameroun') || clean.toLowerCase().includes('douala') || clean.toLowerCase().includes('yaounde')) return EMERGENCY_NUMBERS_BY_COUNTRY["Cameroun"];
  if (clean.toLowerCase().includes('gabon') || clean.toLowerCase().includes('libreville')) return EMERGENCY_NUMBERS_BY_COUNTRY["Gabon"];
  if (clean.toLowerCase().includes('rdc') || clean.toLowerCase().includes('kinshasa')) return EMERGENCY_NUMBERS_BY_COUNTRY["République Démocratique du Congo"];
  if (clean.toLowerCase().includes('brazzaville')) return EMERGENCY_NUMBERS_BY_COUNTRY["Congo"];

  return DEFAULT_EMERGENCY_NUMBERS;
}

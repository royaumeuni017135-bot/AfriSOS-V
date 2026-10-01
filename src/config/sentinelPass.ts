export interface SentinelPassInfo {
  id: 'SENTINEL_PASS';
  name: string;
  priceXof: number;
  durationDays: number;
  currency: string;
  features: string[];
}

export const SENTINEL_PASS_CONFIG: SentinelPassInfo = {
  id: 'SENTINEL_PASS',
  name: 'Pass Sentinelle & Privilèges',
  priceXof: 5000,
  durationDays: 90,
  currency: 'FCFA',
  features: [
    'Badge officiel "Sentinelle Pass" doré',
    'Signalements citoyens mis en avant sur la carte',
    'Rayon étendu de détection des alertes (50 km)',
    'Notifications SMS prioritaires incluses',
    'Accès prioritaire aux missions de vérification'
  ]
};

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
  priceXof: 3000,
  durationDays: 30,
  currency: 'XOF',
  features: [
    'Badge officiel "Sentinelle Pass" certifié',
    'Carte Sentinelle Numérique avec QR Code',
    'Bouton "Alerter mon quartier" exclusif',
    'Rapport Hebdomadaire de Zone personnalisé',
    'Alertes SMS Prioritaires (Gratuit)',
    'Signalements citoyens mis en avant'
  ]
};

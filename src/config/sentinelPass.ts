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
    'Badge officiel « Sentinelle Pass » certifié sur ton profil et tes signalements',
    'Carte Sentinelle Numérique personnelle avec QR Code de vérification publique',
    'Bouton exclusif « Alerter mon quartier » (diffusion rapide de proximité)',
    'Alertes SMS Prioritaires incluses (1 SMS prioritaire par jour)',
    'Rapport Hebdomadaire de Zone personnalisé (incidents & vigilance)',
    'Mise en avant prioritaire de tes signalements citoyens'
  ]
};

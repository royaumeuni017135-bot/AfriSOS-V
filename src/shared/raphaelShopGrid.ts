/**
 * Grille de prix de la boutique de Raphaël (en francs CFA, débités du portefeuille AfriSOS).
 * Validée par le Fondateur le 21/11/2026. Les compétences de sécurité physique n'y figurent JAMAIS (jamais vendues).
 * Règle : si le Fondateur a déjà mis une compétence en vente avec SON prix (purchasable = true et prix > 0),
 * son choix est conservé ; sinon la grille s'applique.
 */
export const RAPHAEL_SHOP_GRID: Record<string, number> = {
  // Utilitaire
  pharmacies_garde: 500, nouchi_translator: 500, negotiation_coach: 600,
  admin_procedures: 750, transport_calc: 750, profile_memory: 750,
  // Pratique
  outage_radar: 1000, ride_witness: 1000, griot_quartier: 1000, ceremony_budget: 1000, citizen_corroboration: 1000,
  mobile_money_compare: 1100,
  flood_alert: 1250, neighborhood_report: 1250, heatmap_zones: 1250, provider_check: 1250,
  rumor_check: 1250, scam_hunter: 1250, fake_sms_detector: 1250, trusted_market: 1250,
  // Innovant
  neighborhood_twin: 1500, timestamp_proof: 1500, sms_ussd: 1500, visual_analysis: 1500,
  walking_companion: 1750, smart_report: 1750, web_grounding: 1750, daily_brief: 1750,
  voice_live: 2000, local_languages: 2000, voice_translate: 2000, council_of_elders: 2000,
  // Majeur
  itinerary_oracle: 2500, sovereign_autonomy: 3000
};

export function applyRaphaelShopGrid<T extends { id: string; price?: number; purchasable?: boolean; enabled?: boolean }>(node: T): T {
  const gridPrice = RAPHAEL_SHOP_GRID[node.id];
  if (!gridPrice) return node;
  if ((node as any).isPhysicalSafety === true || (node as any).branch === 'safety') return node;
  if (node.purchasable === true && typeof node.price === 'number' && node.price > 0) return node;
  return { ...node, purchasable: true, price: gridPrice };
}

export interface RaphaelRequestPack { id: string; requests: number; priceXof: number; label: string }
/** Paquets de requêtes en plus (elles ne s'effacent pas à minuit) */
export const RAPHAEL_REQUEST_PACKS: RaphaelRequestPack[] = [
  { id: 'req_10', requests: 10, priceXof: 200, label: '+10 requêtes' },
  { id: 'req_30', requests: 30, priceXof: 500, label: '+30 requêtes' },
  { id: 'req_100', requests: 100, priceXof: 1500, label: '+100 requêtes' }
];

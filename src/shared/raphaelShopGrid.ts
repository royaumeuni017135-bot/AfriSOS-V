/**
 * Grille de prix de la boutique de Raphaël (en JETONS, débités du porte-monnaie de jetons (la sacoche). Jamais en francs).
 * Validée par le Fondateur le 21/11/2026. Les compétences de sécurité physique n'y figurent JAMAIS (jamais vendues).
 * Règle : si le Fondateur a déjà mis une compétence en vente avec SON prix (purchasable = true et prix > 0),
 * son choix est conservé ; sinon la grille s'applique.
 */
export const RAPHAEL_SHOP_GRID: Record<string, number> = {
  // Utilitaire
  pharmacies_garde: 100, nouchi_translator: 100, negotiation_coach: 120,
  admin_procedures: 150, transport_calc: 150, profile_memory: 150,
  // Pratique
  outage_radar: 200, ride_witness: 200, griot_quartier: 200, ceremony_budget: 200, citizen_corroboration: 200,
  mobile_money_compare: 220,
  flood_alert: 250, neighborhood_report: 250, heatmap_zones: 250, provider_check: 250,
  rumor_check: 250, scam_hunter: 250, fake_sms_detector: 250, trusted_market: 250,
  // Innovant
  neighborhood_twin: 300, timestamp_proof: 300, sms_ussd: 300, visual_analysis: 300,
  walking_companion: 350, smart_report: 350, web_grounding: 350, daily_brief: 350,
  voice_live: 400, local_languages: 400, voice_translate: 400, council_of_elders: 400,
  // Majeur
  itinerary_oracle: 500, sovereign_autonomy: 600
};

export function applyRaphaelShopGrid<T extends { id: string; price?: number; purchasable?: boolean; enabled?: boolean }>(node: T): T {
  const gridPrice = RAPHAEL_SHOP_GRID[node.id];
  if (!gridPrice) return node;
  if ((node as any).isPhysicalSafety === true || (node as any).branch === 'safety') return node;
  if (node.purchasable === true && typeof node.price === 'number' && node.price > 0) return node;
  return { ...node, purchasable: true, price: gridPrice };
}

export interface RaphaelRequestPack { id: string; requests: number; priceTokens: number; label: string }
/** Paquets de requêtes en plus (elles ne s'effacent pas à minuit) */
export const RAPHAEL_REQUEST_PACKS: RaphaelRequestPack[] = [
  { id: 'req_10', requests: 10, priceTokens: 40, label: '+10 requêtes' },
  { id: 'req_30', requests: 30, priceTokens: 100, label: '+30 requêtes' },
  { id: 'req_100', requests: 100, priceTokens: 300, label: '+100 requêtes' }
];

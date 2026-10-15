/**
 * Configuration tarifaire et forfaits partagés pour l'application AfriSOS.
 * Contient les forfaits familiaux, professionnels, le Pass Sentinelle et le catalogue de services.
 */

export const BUSINESS_PLANS = {
  FREE: {
    id: "FREE",
    name: "Standard AfriSOS",
    priceMonthlyXof: 0,
    priceYearlyXof: 0,
    currency: "FCFA"
  },
  PREMIUM_CHAUFFEUR: {
    id: "PREMIUM_CHAUFFEUR",
    name: "Chauffeur Premium",
    priceMonthlyXof: 3000,
    priceYearlyXof: 30000,
    currency: "FCFA"
  },
  PRO: {
    id: "PRO",
    name: "Compte Pro / Indépendant",
    priceMonthlyXof: 10000,
    priceYearlyXof: 100000,
    currency: "FCFA"
  },
  ENTERPRISE: {
    id: "ENTERPRISE",
    name: "Entreprise & Flotte",
    priceMonthlyXof: 45000,
    priceYearlyXof: 450000,
    currency: "FCFA"
  }
} as const;

export const FAMILY_PLANS = {
  FREE: {
    id: "FREE",
    name: "Family Free",
    priceMonthlyXof: 0,
    priceYearlyXof: 0,
    currency: "FCFA",
    maxMembers: 2
  },
  PLUS: {
    id: "PLUS",
    name: "Family Plus",
    priceMonthlyXof: 1500,
    priceYearlyXof: 15000,
    currency: "FCFA",
    maxMembers: 5
  },
  PRO: {
    id: "PRO",
    name: "Family Pro",
    priceMonthlyXof: 3000,
    priceYearlyXof: 30000,
    currency: "FCFA",
    maxMembers: 10
  },
  MAX: {
    id: "MAX",
    name: "Family Max",
    priceMonthlyXof: 5000,
    priceYearlyXof: 50000,
    currency: "FCFA",
    maxMembers: 15
  }
} as const;

export const SENTINEL_PASS_CONFIG = {
  id: "SENTINEL_PASS",
  name: "Pass Sentinelle & Privilèges",
  priceXof: 3000,
  durationDays: 30,
  currency: "XOF"
} as const;

export const SERVICES_CATALOG = {
  PREMIUM_CHAUFFEUR: {
    id: "PREMIUM_CHAUFFEUR",
    name: "Abonnement Chauffeur Premium (30j)",
    price: 3000,
    currency: "XOF"
  },
  PRO: {
    id: "PRO",
    name: "Compte Pro / Indépendant (30j)",
    price: 10000,
    currency: "XOF"
  },
  ENTERPRISE: {
    id: "ENTERPRISE",
    name: "Abonnement Entreprise & Flotte (30j)",
    price: 45000,
    currency: "XOF"
  },
  SERVICE_ADVANCED_ANALYSIS: {
    id: "SERVICE_ADVANCED_ANALYSIS",
    name: "Analyse Avancée de Zone",
    price: 1000,
    currency: "XOF"
  },
  SERVICE_ALERT_SMS: {
    id: "SERVICE_ALERT_SMS",
    name: "Alerte Route SMS Prioritaire",
    price: 500,
    currency: "XOF"
  },
  SERVICE_EMERGENCY_ASSIST: {
    id: "SERVICE_EMERGENCY_ASSIST",
    name: "Assistance Chauffeur SOS Express",
    price: 2000,
    currency: "XOF"
  }
} as const;

export const VERIFICATION_FEE_XOF = 5000;
export const VERIFICATION_RENEWAL_XOF = 2500;


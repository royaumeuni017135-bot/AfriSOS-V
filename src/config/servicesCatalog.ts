import { ServiceCatalogItem } from '../types';

export const SERVICES_CATALOG: Record<string, ServiceCatalogItem> = {
  PREMIUM_CHAUFFEUR: {
    id: 'PREMIUM_CHAUFFEUR',
    name: 'Abonnement Chauffeur Premium (30j)',
    description: 'Alertes routières avancées, accès prioritaire aux zones de contournement et assistance SOS prioritaire.',
    category: 'PREMIUM',
    price: 3000,
    currency: 'XOF',
    status: 'active',
    createdAt: '2026-08-10T00:00:00Z',
    updatedAt: '2026-08-10T00:00:00Z',
  },
  PRO: {
    id: 'PRO',
    name: 'Compte Pro / Indépendant (30j)',
    description: 'Outils analytiques, rapports détaillés, support 7j/7 et gestion d’équipe/chauffeurs.',
    category: 'PRO',
    price: 10000,
    currency: 'XOF',
    status: 'active',
    createdAt: '2026-08-10T00:00:00Z',
    updatedAt: '2026-08-10T00:00:00Z',
  },
  ENTERPRISE: {
    id: 'ENTERPRISE',
    name: 'Abonnement Entreprise & Flotte (30j)',
    description: 'Gestion complète de flottes illimitées, tableau de bord d’intelligence, et intégration API.',
    category: 'PRO',
    price: 45000,
    currency: 'XOF',
    status: 'active',
    createdAt: '2026-08-10T00:00:00Z',
    updatedAt: '2026-08-10T00:00:00Z',
  },
  SERVICE_ADVANCED_ANALYSIS: {
    id: 'SERVICE_ADVANCED_ANALYSIS',
    name: 'Analyse Avancée de Zone',
    description: 'Génère un rapport de sécurité routière géolocalisé complet et détaillé pour un itinéraire ou zone. (Inclus avec PREMIUM & PRO)',
    category: 'INTELLIGENCE',
    price: 1000,
    currency: 'XOF',
    status: 'active',
    createdAt: '2026-08-10T00:00:00Z',
    updatedAt: '2026-08-10T00:00:00Z',
  },
  SERVICE_ALERT_SMS: {
    id: 'SERVICE_ALERT_SMS',
    name: 'Alerte Route SMS Prioritaire',
    description: 'Notifications SMS instantanées et personnalisées en cas de perturbations majeures ou d\'incidents graves sur votre zone. (Inclus avec PREMIUM & PRO)',
    category: 'ALERTS',
    price: 500,
    currency: 'XOF',
    status: 'active',
    createdAt: '2026-08-10T00:00:00Z',
    updatedAt: '2026-08-10T00:00:00Z',
  },
  SERVICE_EMERGENCY_ASSIST: {
    id: 'SERVICE_EMERGENCY_ASSIST',
    name: 'Assistance Chauffeur SOS Express',
    description: 'Accès 24h/24 à un réseau d\'assistants locaux AfriSOS en cas de panne, crevaison ou détresse sur les axes routiers. (Inclus avec PREMIUM & PRO)',
    category: 'SERVICES',
    price: 2000,
    currency: 'XOF',
    status: 'active',
    createdAt: '2026-08-10T00:00:00Z',
    updatedAt: '2026-08-10T00:00:00Z',
  },
};

export const getCatalogItems = (): ServiceCatalogItem[] => {
  return Object.values(SERVICES_CATALOG).filter((item) => item.status === 'active');
};

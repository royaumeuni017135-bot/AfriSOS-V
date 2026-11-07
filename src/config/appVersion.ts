/**
 * AfriSOS - Source Unique de Vérité pour les Versions Logicielles Déployées
 * 
 * Version officielle 1.0.0
 */

declare const __APP_VERSION__: string | undefined;
declare const __BUILD_TIME__: string | undefined;
declare const __APP_COMMIT__: string | undefined;

export const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';
export const BUILD_TIME = typeof __BUILD_TIME__ !== 'undefined' ? __BUILD_TIME__ : '2026-10-19T00:00:00.000Z';
export const APP_COMMIT = typeof __APP_COMMIT__ !== 'undefined' ? __APP_COMMIT__ : 'dev';
export const FOUNDER_VERSION = '1.0.0';
export const SERVER_VERSION = '1.0.0';

export interface ComponentVersionInfo {
  id: string;
  name: string;
  version: string;
  type: 'DEPLOYED_CODE' | 'DYNAMIC_ENGINE' | 'DATA_SPEC';
  description: string;
  sourceFile: string;
  releasedAt: string;
  notes: string;
}

export interface VersionHistoryEntry {
  id: string;
  version: string;
  notes: string;
  date: string;
  founderEmail: string;
}

export const INITIAL_COMPONENT_VERSIONS: Record<string, ComponentVersionInfo> = {
  APP: {
    id: 'APP',
    name: 'Application Citoyenne (APP)',
    version: APP_VERSION,
    type: 'DEPLOYED_CODE',
    description: 'Interface citoyenne PWA (signalements, navigation, SOS, carte et wallet).',
    sourceFile: 'public/version.json & src/config/appVersion.ts',
    releasedAt: '2026-10-02T00:00:00Z',
    notes: 'Version 1.0.0 : Lancement officiel avec architecture server-authoritative.'
  },
  FOUNDER: {
    id: 'FOUNDER',
    name: 'Espace Trône (FOUNDER)',
    version: FOUNDER_VERSION,
    type: 'DEPLOYED_CODE',
    description: 'Console souveraine de commandement, gouvernance, audits et modération.',
    sourceFile: 'src/config/appVersion.ts',
    releasedAt: '2026-10-02T00:00:00Z',
    notes: 'Version 1.0.0 : Centre de déploiement, audit temps réel et registre de versions.'
  },
  SERVER: {
    id: 'SERVER',
    name: 'API Serveur Express (SERVER)',
    version: SERVER_VERSION,
    type: 'DEPLOYED_CODE',
    description: 'Backend Node.js/Express, endpoints financiers, notifications et auth Firebase.',
    sourceFile: 'server.ts & api/health.ts',
    releasedAt: '2026-10-02T00:00:00Z',
    notes: 'Version 1.0.0 : Vérification stricte des tokens et transactions grand livre.'
  },
  RAPHAEL_ENGINE: {
    id: 'RAPHAEL_ENGINE',
    name: 'Moteur IA Raphaël (RAPHAEL_ENGINE)',
    version: '1',
    type: 'DYNAMIC_ENGINE',
    description: 'Cerveau cognitif, orchestration des modèles LLM et agents d’intervention.',
    sourceFile: 'server.ts & src/components/founder/RaphaelEngineCenter.tsx',
    releasedAt: '2026-09-28T00:00:00Z',
    notes: 'Moteur Raphaël v1 : Modèle primaire gemini-3.8-flash avec historique de configuration.'
  },
  INTELLIGENCE_ENGINE: {
    id: 'INTELLIGENCE_ENGINE',
    name: 'Moteur Déterministe (INTELLIGENCE_ENGINE)',
    version: 'AFRISOS_INTELLIGENCE_2.2',
    type: 'DYNAMIC_ENGINE',
    description: 'Moteur de corrélation de terrain C7.2, alertes géospatiales et évaluation de risques.',
    sourceFile: 'src/services/IntelligenceService.ts',
    releasedAt: '2026-09-25T00:00:00Z',
    notes: 'Version 2.2 : Corrélation matricielle multi-incidents et indices de confiance.'
  },
  TERRITORY_DATA: {
    id: 'TERRITORY_DATA',
    name: 'Données Territoriales (TERRITORY_DATA)',
    version: '2024 / Décrets 2013-294',
    type: 'DATA_SPEC',
    description: 'Nomenclature officielle des 201 communes, départements et régions de Côte d’Ivoire.',
    sourceFile: 'src/data/officialCommunes.ts & officialDepartments.ts',
    releasedAt: '2026-09-20T00:00:00Z',
    notes: 'DGAT-2024 / RGPH-2021 : Cartographie légale certifiée des 201 communes.'
  },
  FIRESTORE_RULES: {
    id: 'FIRESTORE_RULES',
    name: 'Règles de Sécurité (FIRESTORE_RULES)',
    version: '2.0.0',
    type: 'DATA_SPEC',
    description: 'Règles de sécurité Cloud Firestore v2, RBAC et contraintes financières souveraines.',
    sourceFile: 'firestore.rules',
    releasedAt: '2026-10-01T00:00:00Z',
    notes: 'Règles v2 : Protection stricte du grand livre, pass sentinelle et registre de versions.'
  },
  PRICING_CATALOG: {
    id: 'PRICING_CATALOG',
    name: 'Grille Tarifaire (PRICING_CATALOG)',
    version: '1.0.0',
    type: 'DATA_SPEC',
    description: 'Catalogue des forfaits Chauffeur, Pro, Entreprise et Pass Sentinelle.',
    sourceFile: 'src/config/businessPlans.ts & src/config/sentinelPass.ts',
    releasedAt: '2026-10-01T00:00:00Z',
    notes: 'Grille 1.0.0 : Chauffeur 3k, Pro 10k, Enterprise 45k, Pass Sentinelle 3k (30j).'
  }
};

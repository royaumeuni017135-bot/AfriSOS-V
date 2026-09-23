export type TerritoryType = 
  | 'PAYS'
  | 'DISTRICT'
  | 'REGION'
  | 'DEPARTEMENT'
  | 'COMMUNE'
  | 'SOUS_PREFECTURE'
  | 'VILLE'
  | 'LOCALITE'
  | 'QUARTIER'
  | 'VILLAGE'
  | 'CAMPEMENT';

export type TerritoryStatus = 'ACTIVE' | 'INACTIVE' | 'MAINTENANCE' | 'COMING_SOON' | 'ERROR';

/** Catégories officielles des services d'urgence */
export type EmergencyServiceCategory = 'SAMU' | 'POMPIERS' | 'POLICE' | 'GENDARMERIE' | 'HOPITAL';

/** Niveau de compétence administrative et territoriale du service d'urgence */
export type EmergencyScopeLevel = 'NATIONAL' | 'REGIONAL' | 'DEPARTEMENTAL' | 'COMMUNAL' | 'LOCAL';

/** Statut de vérification officielle des données d'urgence */
export type EmergencyVerificationStatus = 'VERIFIED_OFFICIAL' | 'PENDING' | 'COMMUNITY_REPORTED';

/** Structure optionnelle et rétrocompatible pour rattacher un service d'urgence officiel à un territoire */
export interface TerritorialEmergencyRecord {
  id: string;
  territoryId: string;
  category: EmergencyServiceCategory;
  officialCenterName: string;
  primaryNumber: string;
  secondaryNumbers?: string[];
  scopeLevel: EmergencyScopeLevel;
  verificationStatus: EmergencyVerificationStatus;
  officialSource: string;
  verifiedAt: string;
}

export interface TerritoryNode {
  /** Identifiant unique et stable du territoire (ex: "ci-abidjan", "ci-cocody", "ci-cocody-angre") */
  id: string;
  /** Code officiel éventuel (ex: ISO, INSEE, code postal ou code territorial administratif) */
  code?: string;
  /** Nom officiel du territoire (ex: "Commune de Cocody") */
  officialName: string;
  /** Nom d'affichage dans l'interface citoyenne (ex: "Cocody") */
  displayName: string;
  /** Type administratif ou géographique du territoire */
  type: TerritoryType;
  /** Code ISO-2 du pays rattaché (ex: "CI") */
  countryCode: string;
  /** Identifiant du territoire parent direct (ex: "ci-abidjan" pour "ci-cocody") */
  parentId?: string;
  /** Latitude de référence du centre du territoire (si disponible) */
  lat?: number;
  /** Longitude de référence du centre du territoire (si disponible) */
  lng?: number;
  /** Niveau de zoom recommandé pour la carte Leaflet lors de la sélection */
  zoomHint?: number;
  /** Statut d'activation opérationnelle du territoire */
  status: TerritoryStatus;
  /** Indicateur de visibilité dans l'interface citoyenne */
  isCitizenVisible: boolean;
  /** Rétrocompatibilité : Correspondance directe vers l'identifiant historique CityPreset */
  legacyCityId?: string;
  /** Code officiel optionnel (Phase 10B) */
  officialCode?: string;
  /** Liste explicite d'alias déclarés manuellement (Phase 10B) */
  aliases?: string[];
  /** Métadonnées d'importation officielles (Phase 10A) */
  sourceType?: 'OFFICIAL' | 'HISTORICAL' | 'MANUAL';
  sourceName?: string;
  sourceUrl?: string;
  sourceVersion?: string;
  verifiedAt?: string;
  verifiedBy?: string;
  /** État d'ouverture/verrouillage dynamique par le Founder (OPEN = ouvert, LOCKED = verrouillé) */
  territoryState?: 'OPEN' | 'LOCKED';
}

export type MatchStatus = 'MATCHED' | 'CREATED' | 'AMBIGUOUS' | 'CONFLICT';

export type MatchType =
  | 'MATCH_OFFICIAL_ID'
  | 'MATCH_LEGACY_ID'
  | 'MATCH_OFFICIAL_CODE'
  | 'MATCH_NAME_PARENT'
  | 'MATCH_ALIAS_PARENT'
  | 'NO_MATCH_CREATED'
  | 'AMBIGUOUS_MATCH'
  | 'IDENTIFIER_CONFLICT';

export interface MatchResult {
  status: MatchStatus;
  matchType: MatchType;
  candidateNodeIds?: string[];
  reason?: string;
}


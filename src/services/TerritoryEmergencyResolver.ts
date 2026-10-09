import { TerritoryRegistryRepository } from '../repositories/TerritoryRegistryRepository';
import { 
  TerritorialEmergencyRecord, 
  EmergencyServiceCategory, 
  EmergencyScopeLevel, 
  EmergencyVerificationStatus, 
  TerritoryNode 
} from '../types/territory';

export interface ResolvedEmergencyResult {
  category: EmergencyServiceCategory;
  territoryId: string;
  territoryName: string;
  officialCenterName: string;
  primaryNumber: string;
  secondaryNumbers?: string[];
  scopeLevel: EmergencyScopeLevel | 'NATIONAL_FALLBACK';
  verificationStatus: EmergencyVerificationStatus | 'VERIFIED_OFFICIAL';
  officialSource: string;
  verifiedAt: string;
  isNationalFallback: boolean;
}

/** Registre en mémoire des enregistrements d'urgence territorialisés, initialisé avec les sources officielles du GSPM */
let emergencyRecords: TerritorialEmergencyRecord[] = [
  {
    id: 'em-pomp-indene',
    territoryId: 'adjame',
    category: 'POMPIERS',
    officialCenterName: 'GSPM - Caserne de l\'Indénié (Adjamé)',
    primaryNumber: '20211289',
    scopeLevel: 'COMMUNAL',
    verificationStatus: 'VERIFIED_OFFICIAL',
    officialSource: 'Office National de la Protection Civile (ONPC) / Groupement des Sapeurs-Pompiers Militaires (GSPM)',
    verifiedAt: '2026-09-07T00:00:00Z'
  },
  {
    id: 'em-pomp-yopougon',
    territoryId: 'yopougon',
    category: 'POMPIERS',
    officialCenterName: 'GSPM - Caserne de Yopougon',
    primaryNumber: '23451690',
    scopeLevel: 'COMMUNAL',
    verificationStatus: 'VERIFIED_OFFICIAL',
    officialSource: 'Office National de la Protection Civile (ONPC) / Groupement des Sapeurs-Pompiers Militaires (GSPM)',
    verifiedAt: '2026-09-07T00:00:00Z'
  },
  {
    id: 'em-pomp-marcory',
    territoryId: 'marcory',
    category: 'POMPIERS',
    officialCenterName: 'GSPM - Caserne de Marcory (Zone 4)',
    primaryNumber: '21357365',
    scopeLevel: 'COMMUNAL',
    verificationStatus: 'VERIFIED_OFFICIAL',
    officialSource: 'Office National de la Protection Civile (ONPC) / Groupement des Sapeurs-Pompiers Militaires (GSPM)',
    verifiedAt: '2026-09-07T00:00:00Z'
  },
  {
    id: 'em-pomp-yamoussoukro',
    territoryId: 'yamoussoukro',
    category: 'POMPIERS',
    officialCenterName: 'GSPM - Caserne de Yamoussoukro',
    primaryNumber: '30641100',
    secondaryNumbers: ['30644212'],
    scopeLevel: 'COMMUNAL',
    verificationStatus: 'VERIFIED_OFFICIAL',
    officialSource: 'Office National de la Protection Civile (ONPC) / Groupement des Sapeurs-Pompiers Militaires (GSPM)',
    verifiedAt: '2026-09-07T00:00:00Z'
  }
];

/**
 * Service centralisé de résolution des secours d'urgence territorialisés.
 * Permet d'associer un territoire et un type d'urgence au centre de secours
 * vérifié le plus proche et le plus pertinent d'un point de vue de la hiérarchie territoriale.
 */
export class TerritoryEmergencyResolver {
  
  /**
   * Enregistre dynamiquement un enregistrement d'urgence territorialisé.
   */
  static registerEmergencyRecord(record: TerritorialEmergencyRecord): void {
    const exists = emergencyRecords.some(r => r.id === record.id);
    if (!exists) {
      emergencyRecords.push(record);
    }
  }

  /**
   * Vide le registre d'urgence territorialisé en mémoire (principalement utile pour les tests).
   */
  static clearRegistry(): void {
    emergencyRecords = [];
  }

  /**
   * Récupère tous les enregistrements enregistrés en mémoire.
   */
  static getAllRecords(): TerritorialEmergencyRecord[] {
    return [...emergencyRecords];
  }

  /**
   * Résout le service de secours le plus adapté pour un territoire et une catégorie donnés.
   * Règle de priorité territoriale ascendante : 
   * Rechercher d'abord un numéro LOCAL vérifié pour le territoire ciblé.
   * Si non trouvé, remonter la hiérarchie territoriale : LOCAL -> COMMUNAL -> DEPARTEMENTAL -> REGIONAL -> NATIONAL.
   * Seuls les numéros avec le statut de vérification 'VERIFIED_OFFICIAL' sont retenus pour la résolution automatique.
   */
  static resolve(territoryId: string, category: EmergencyServiceCategory): ResolvedEmergencyResult {
    let currentNode: TerritoryNode | undefined = TerritoryRegistryRepository.getNodeById(territoryId);
    
    // Si le nœud existe, on parcourt la hiérarchie ascendante
    while (currentNode) {
      const recordsForNode = emergencyRecords.filter(
        r => r.territoryId === currentNode!.id && 
             r.category === category && 
             r.verificationStatus === 'VERIFIED_OFFICIAL'
      );

      if (recordsForNode.length > 0) {
        // En cas de multiples enregistrements, on prend le premier
        const record = recordsForNode[0];
        return {
          category: record.category,
          territoryId: currentNode.id,
          territoryName: currentNode.displayName,
          officialCenterName: record.officialCenterName,
          primaryNumber: record.primaryNumber,
          secondaryNumbers: record.secondaryNumbers,
          scopeLevel: record.scopeLevel,
          verificationStatus: record.verificationStatus,
          officialSource: record.officialSource,
          verifiedAt: record.verifiedAt,
          isNationalFallback: false
        };
      }

      // Remonter au nœud parent direct
      if (currentNode.parentId) {
        currentNode = TerritoryRegistryRepository.getNodeById(currentNode.parentId);
      } else {
        currentNode = undefined;
      }
    }

    // Fallback National Sécurisé (Si aucun enregistrement vérifié n'est trouvé dans la hiérarchie)
    return this.getNationalFallback(category, territoryId);
  }

  /**
   * Retourne le fallback national de sécurité correspondant à la catégorie d'urgence demandée.
   */
  private static getNationalFallback(category: EmergencyServiceCategory, territoryId: string): ResolvedEmergencyResult {
    const node = TerritoryRegistryRepository.getNodeById(territoryId);
    const territoryName = node ? node.displayName : 'Inconnu';

    let primaryNumber = '112'; // Numéro d'urgence universel mondial par défaut
    let officialCenterName = 'Centre National de Coordination d\'Urgence';

    switch (category) {
      case 'POMPIERS':
        primaryNumber = '180';
        officialCenterName = 'Groupement des Sapeurs-Pompiers Militaires (GSPM)';
        break;
      case 'SAMU':
        primaryNumber = '185';
        officialCenterName = 'SAMU National / Service d\'Ambulance';
        break;
      case 'POLICE':
        primaryNumber = '170';
        officialCenterName = 'Police Secours Nationale';
        break;
      case 'GENDARMERIE':
        primaryNumber = '145';
        officialCenterName = 'Gendarmerie Nationale';
        break;
      case 'HOPITAL':
        primaryNumber = '185';
        officialCenterName = 'Urgences SAMU / Réseau Hospitalier';
        break;
    }

    return {
      category,
      territoryId,
      territoryName,
      officialCenterName,
      primaryNumber,
      secondaryNumbers: category === 'POLICE' ? ['110'] : undefined,
      scopeLevel: 'NATIONAL_FALLBACK',
      verificationStatus: 'VERIFIED_OFFICIAL',
      officialSource: 'Ministère de la Santé et de l\'Intérieur de Côte d\'Ivoire',
      verifiedAt: new Date().toISOString(),
      isNationalFallback: true
    };
  }
}

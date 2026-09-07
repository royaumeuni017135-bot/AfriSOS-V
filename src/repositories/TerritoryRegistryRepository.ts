import { CITY_PRESETS } from '../data/locations';
import { TerritoryNode } from '../types/territory';
import { buildTerritoryNodesFromLegacyPresets, findTerritoryNodeByLegacyId } from '../utils/territoryAdapters';

/** Cache local mémoire pour le registre de nœuds territoriaux */
let inMemoryTerritoryNodes: TerritoryNode[] = buildTerritoryNodesFromLegacyPresets(CITY_PRESETS);

export class TerritoryRegistryRepository {
  /**
   * Récupère la liste complète des nœuds territoriaux en mémoire.
   */
  static getAllNodes(): TerritoryNode[] {
    return [...inMemoryTerritoryNodes];
  }

  /**
   * Récupère un nœud territorial par son identifiant unique ou par son legacyCityId.
   */
  static getNodeById(id: string): TerritoryNode | undefined {
    return findTerritoryNodeByLegacyId(inMemoryTerritoryNodes, id);
  }

  /**
   * Récupère tous les territoires enfants rattachés à un parentId donné.
   */
  static getNodesByParentId(parentId: string): TerritoryNode[] {
    return inMemoryTerritoryNodes.filter(n => n.parentId === parentId);
  }

  /**
   * Récupère toutes les subdivisions (quartiers, localités, villages, campements) rattachées à un parentId donné.
   */
  static getSubdivisionsByParentId(parentId: string): TerritoryNode[] {
    return inMemoryTerritoryNodes.filter(n => n.parentId === parentId && n.id.includes('--'));
  }

  /**
   * Récupère toutes les subdivisions associées à un legacyCityId historique.
   */
  static getSubdivisionsByLegacyCityId(legacyCityId: string): TerritoryNode[] {
    return inMemoryTerritoryNodes.filter(n => n.legacyCityId === legacyCityId && n.id.includes('--'));
  }

  /**
   * Filtre la liste des nœuds territoriaux visibles pour les citoyens (isCitizenVisible === true et status !== 'ERROR').
   */
  static filterCitizenVisibleNodes(nodes: TerritoryNode[]): TerritoryNode[] {
    return nodes.filter(n => n.isCitizenVisible !== false && n.status !== 'ERROR');
  }

  /**
   * Permet la mise à jour dynamique d'un nœud territorial en mémoire.
   */
  static updateNodeConfig(id: string, updates: Partial<TerritoryNode>): TerritoryNode | undefined {
    const index = inMemoryTerritoryNodes.findIndex(n => n.id === id || n.legacyCityId === id);
    if (index === -1) return undefined;

    const updated = {
      ...inMemoryTerritoryNodes[index],
      ...updates,
    };
    inMemoryTerritoryNodes[index] = updated;
    return updated;
  }
}

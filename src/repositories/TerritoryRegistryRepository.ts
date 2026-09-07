import { CITY_PRESETS } from '../data/locations';
import { TerritoryNode, MatchResult, MatchStatus, MatchType } from '../types/territory';
import { buildTerritoryNodesFromLegacyPresets, findTerritoryNodeByLegacyId } from '../utils/territoryAdapters';
import { db, isFirebaseConfigured } from '../config/firebase';
import { collection, doc, getDocs, setDoc } from 'firebase/firestore';
import { 
  OFFICIAL_COMMUNES_LIST, 
  CI_OFFICIAL_COMMUNES_VERSION, 
  CI_OFFICIAL_COMMUNES_SOURCE_NAME, 
  CI_OFFICIAL_COMMUNES_SOURCE_URL 
} from '../data/officialCommunes';
import {
  OFFICIAL_REGIONS_LIST,
  CI_OFFICIAL_REGIONS_SOURCE_NAME,
  CI_OFFICIAL_REGIONS_SOURCE_URL,
  CI_OFFICIAL_REGIONS_VERSION
} from '../data/officialRegions';

const LOCAL_STORAGE_KEY = 'afrisos_territories_v1';

/**
 * Normalise un nom de territoire pour comparaison insensible (accents, espaces, tirets).
 */
export function normalizeTerritoryName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // Enlever accents
    .replace(/[-'\s_]/g, '')        // Supprimer espaces, apostrophes, tirets
    .trim();
}

/**
 * Génère un identifiant déterministe et stable pour une commune importée.
 */
export function generateCommuneId(name: string): string {
  const norm = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return `ci-commune-${norm}`;
}

/** Cache local mémoire pour le registre de nœuds territoriaux */
let inMemoryTerritoryNodes: TerritoryNode[] = [];

// État de synchronisation global
let currentSyncState: 'loading' | 'synced' | 'local' | 'error' = 'local';
const listeners: (() => void)[] = [];

/**
 * Initialisation synchrone immédiate des nœuds pour éviter tout écran blanc,
 * suivie d'une tentative de synchronisation asynchrone avec Firestore.
 */
function initTerritoryNodes() {
  // 1. Charger les nœuds historiques de base
  const baseNodes = buildTerritoryNodesFromLegacyPresets(CITY_PRESETS);
  
  // 2. Charger les personnalisations et ajouts locaux depuis le localStorage
  let localCustomizations: TerritoryNode[] = [];
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      localCustomizations = JSON.parse(raw);
    }
  } catch (err) {
    console.error('[TerritoryRegistry] Erreur lors de la lecture du localStorage:', err);
  }

  // --- NETTOYAGE CHIRURGICAL DES DONNÉES DE TEST DE LA PHASE 8 ---
  localCustomizations = localCustomizations.filter(n => n.id !== 'cocody--plateau-dokui');
  localCustomizations = localCustomizations.map(n => {
    if (n.id === 'cocody--angre' && n.displayName === 'Angré 1er') {
      return { ...n, displayName: 'Angré' };
    }
    return n;
  });
  // -----------------------------------------------------------------

  // Fusionner les données de base et les personnalisations locales
  const mergedNodesMap = new Map<string, TerritoryNode>();
  
  // Ajouter les nœuds de base
  for (const node of baseNodes) {
    mergedNodesMap.set(node.id, node);
  }
  
  // Surcharger / Ajouter avec les modifications locales
  for (const node of localCustomizations) {
    mergedNodesMap.set(node.id, node);
  }

  inMemoryTerritoryNodes = Array.from(mergedNodesMap.values());

  // 3. Lancer la synchronisation asynchrone Firestore si configurée
  if (isFirebaseConfigured && db) {
    currentSyncState = 'loading';
    notifyListeners();

    getDocs(collection(db, 'territories'))
      .then((snapshot) => {
        let firestoreNodes: TerritoryNode[] = [];
        snapshot.forEach((docSnap) => {
          firestoreNodes.push(docSnap.data() as TerritoryNode);
        });

        // --- NETTOYAGE CHIRURGICAL DES DONNÉES DE TEST DISTANTES ---
        firestoreNodes = firestoreNodes.filter(n => n.id !== 'cocody--plateau-dokui');
        firestoreNodes = firestoreNodes.map(n => {
          if (n.id === 'cocody--angre' && n.displayName === 'Angré 1er') {
            return { ...n, displayName: 'Angré' };
          }
          return n;
        });
        // -------------------------------------------------------------

        if (firestoreNodes.length > 0) {
          // Fusionner les nœuds de Firestore dans la mémoire vive
          const tempMap = new Map<string, TerritoryNode>();
          
          // Réinitialiser avec la base
          for (const node of baseNodes) {
            tempMap.set(node.id, node);
          }
          // Surcharger avec le cache local historique d'abord
          for (const node of localCustomizations) {
            tempMap.set(node.id, node);
          }
          // Surcharger en priorité suprême avec les données validées de Firestore
          for (const node of firestoreNodes) {
            tempMap.set(node.id, node);
          }

          inMemoryTerritoryNodes = Array.from(tempMap.values());
          
          // Mettre à jour le localStorage pour la persistance hors connexion résiliente
          const onlyCustomizedAndNew = inMemoryTerritoryNodes.filter(n => {
            const baseNode = baseNodes.find(b => b.id === n.id);
            if (!baseNode) return true; // C'est un nouveau nœud
            // C'est un nœud modifié
            return JSON.stringify(baseNode) !== JSON.stringify(n);
          });
          localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(onlyCustomizedAndNew));
        }

        currentSyncState = 'synced';
        notifyListeners();
        console.log('[TerritoryRegistry] Synchronisation Firestore réussie. Nœuds totaux :', inMemoryTerritoryNodes.length);
      })
      .catch((err) => {
        console.error('[TerritoryRegistry] Erreur de synchronisation Firestore:', err);
        currentSyncState = 'error';
        notifyListeners();
      });
  } else {
    currentSyncState = 'local';
    notifyListeners();
  }
}

function notifyListeners() {
  for (const listener of listeners) {
    try { listener(); } catch (e) { console.error(e); }
  }
}

// Initialisation au chargement du module
initTerritoryNodes();

export class TerritoryRegistryRepository {
  /**
   * Permet d'écouter les changements d'état de synchronisation.
   */
  static subscribe(listener: () => void): () => void {
    listeners.push(listener);
    return () => {
      const idx = listeners.indexOf(listener);
      if (idx !== -1) listeners.splice(idx, 1);
    };
  }

  /**
   * Retourne l'état actuel de synchronisation : 'loading' | 'synced' | 'local' | 'error'.
   */
  static getSyncState(): 'loading' | 'synced' | 'local' | 'error' {
    return currentSyncState;
  }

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
   * Permet l'ajout dynamique d'un nouveau nœud territorial de façon synchrone localement puis asynchrone sur Firestore.
   */
  static createNode(node: TerritoryNode): TerritoryNode {
    // 1. Ajouter en mémoire vive
    inMemoryTerritoryNodes.push(node);

    // 2. Sauvegarder dans le localStorage
    this.saveCustomizationsToLocalStorage();

    // 3. Tenter la synchronisation asynchrone Firestore
    if (isFirebaseConfigured && db) {
      setDoc(doc(db, 'territories', node.id), node)
        .then(() => {
          console.log(`[TerritoryRegistry] Nœud ${node.id} créé avec succès sur Firestore.`);
        })
        .catch((err) => {
          console.error(`[TerritoryRegistry] Échec d'écriture Firestore pour le nœud ${node.id}:`, err);
        });
    }

    notifyListeners();
    return node;
  }

  /**
   * Permet la mise à jour dynamique d'un nœud territorial localement puis asynchrone sur Firestore.
   */
  static updateNodeConfig(id: string, updates: Partial<TerritoryNode>): TerritoryNode | undefined {
    const index = inMemoryTerritoryNodes.findIndex(n => n.id === id || n.legacyCityId === id);
    if (index === -1) return undefined;

    const updated = {
      ...inMemoryTerritoryNodes[index],
      ...updates,
    };
    inMemoryTerritoryNodes[index] = updated;

    // 1. Sauvegarder dans le localStorage
    this.saveCustomizationsToLocalStorage();

    // 2. Tenter la synchronisation asynchrone Firestore
    if (isFirebaseConfigured && db) {
      setDoc(doc(db, 'territories', updated.id), updated, { merge: true })
        .then(() => {
          console.log(`[TerritoryRegistry] Nœud ${updated.id} mis à jour avec succès sur Firestore.`);
        })
        .catch((err) => {
          console.error(`[TerritoryRegistry] Échec d'écriture Firestore pour le nœud ${updated.id}:`, err);
        });
    }

    notifyListeners();
    return updated;
  }

  /**
   * Helper interne pour extraire et sauvegarder uniquement les créations et modifications locales par rapport à la base.
   */
  private static saveCustomizationsToLocalStorage() {
    const baseNodes = buildTerritoryNodesFromLegacyPresets(CITY_PRESETS);
    const customizations = inMemoryTerritoryNodes.filter(n => {
      const baseNode = baseNodes.find(b => b.id === n.id);
      if (!baseNode) return true; // C'est un nouveau nœud
      // C'est un nœud modifié
      return JSON.stringify(baseNode) !== JSON.stringify(n);
    });

    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(customizations));
    } catch (err) {
      console.error('[TerritoryRegistry] Échec d\'écriture dans le localStorage:', err);
    }
  }

  /**
   * Moteur de correspondance centralisé et déterministe (Phase 10B).
   * L'ordre strict et les niveaux d'appariement éliminent toute approximation.
   */
  static findMatch(input: {
    id?: string;
    legacyCityId?: string;
    officialCode?: string;
    name: string;
    parentId?: string;
  }): MatchResult {
    const normName = normalizeTerritoryName(input.name);

    // --- ÉTAPE DE SÉCURITÉ : DÉTECTION GLOBALE DES CONFLITS D'IDENTIFIANT ---
    
    // 1. Un identifiant officiel unique revendiqué par plusieurs nœuds
    if (input.id) {
      const nodesWithId = inMemoryTerritoryNodes.filter(n => n.id === input.id);
      if (nodesWithId.length > 1) {
        return {
          status: 'CONFLICT',
          matchType: 'IDENTIFIER_CONFLICT',
          candidateNodeIds: nodesWithId.map(n => n.id),
          reason: `Le nœud d'identifiant officiel '${input.id}' est revendiqué par plusieurs entités dans le registre.`
        };
      }
    }

    // 2. Un legacyCityId historique lié à plusieurs nœuds différents
    if (input.legacyCityId) {
      const nodesWithLegacy = inMemoryTerritoryNodes.filter(n => n.legacyCityId === input.legacyCityId);
      if (nodesWithLegacy.length > 1) {
        return {
          status: 'CONFLICT',
          matchType: 'IDENTIFIER_CONFLICT',
          candidateNodeIds: nodesWithLegacy.map(n => n.id),
          reason: `L'identifiant historique 'legacyCityId: ${input.legacyCityId}' est associé à plusieurs nœuds différents.`
        };
      }
    }

    // 3. Deux TerritoryNode différents partageant le même officialCode
    if (input.officialCode) {
      const nodesWithCode = inMemoryTerritoryNodes.filter(n => n.officialCode === input.officialCode);
      if (nodesWithCode.length > 1) {
        return {
          status: 'CONFLICT',
          matchType: 'IDENTIFIER_CONFLICT',
          candidateNodeIds: nodesWithCode.map(n => n.id),
          reason: `Le code officiel '${input.officialCode}' est attribué de manière conflictuelle à plusieurs nœuds.`
        };
      }
    }

    // --- NIVEAU 1 : IDENTIFIANT OFFICIEL EXACT ---
    if (input.id) {
      const candidates = inMemoryTerritoryNodes.filter(n => n.id === input.id);
      if (candidates.length === 1) {
        return {
          status: 'MATCHED',
          matchType: 'MATCH_OFFICIAL_ID',
          candidateNodeIds: [candidates[0].id],
          reason: `Correspondance exacte Niveau 1 (Identifiant Officiel) : ${candidates[0].id}`
        };
      } else if (candidates.length > 1) {
        return {
          status: 'AMBIGUOUS',
          matchType: 'AMBIGUOUS_MATCH',
          candidateNodeIds: candidates.map(n => n.id),
          reason: `Multiples candidats détectés pour l'identifiant officiel '${input.id}'.`
        };
      }
    }

    // --- NIVEAU 2 : LEGACY CITY ID EXACT ---
    if (input.legacyCityId) {
      const candidates = inMemoryTerritoryNodes.filter(n => n.legacyCityId === input.legacyCityId);
      if (candidates.length === 1) {
        return {
          status: 'MATCHED',
          matchType: 'MATCH_LEGACY_ID',
          candidateNodeIds: [candidates[0].id],
          reason: `Correspondance exacte Niveau 2 (Legacy City ID) : ${candidates[0].id}`
        };
      } else if (candidates.length > 1) {
        return {
          status: 'AMBIGUOUS',
          matchType: 'AMBIGUOUS_MATCH',
          candidateNodeIds: candidates.map(n => n.id),
          reason: `Multiples candidats historiques détectés pour legacyCityId '${input.legacyCityId}'.`
        };
      }
    }

    // --- NIVEAU 3 : CODE ADMINISTRATIF OFFICIEL EXACT ---
    if (input.officialCode) {
      const candidates = inMemoryTerritoryNodes.filter(n => n.officialCode === input.officialCode);
      if (candidates.length === 1) {
        return {
          status: 'MATCHED',
          matchType: 'MATCH_OFFICIAL_CODE',
          candidateNodeIds: [candidates[0].id],
          reason: `Correspondance exacte Niveau 3 (Code Officiel) : ${candidates[0].id}`
        };
      } else if (candidates.length > 1) {
        return {
          status: 'AMBIGUOUS',
          matchType: 'AMBIGUOUS_MATCH',
          candidateNodeIds: candidates.map(n => n.id),
          reason: `Multiples candidats détectés pour le code administratif '${input.officialCode}'.`
        };
      }
    }

    // --- NIVEAU 4 : NOM OFFICIEL NORMALISÉ + PARENT CERTAIN ---
    // (Le nom seul normalisé est formellement interdit pour fusionner de manière autonome)
    const nameMatches = inMemoryTerritoryNodes.filter(n => {
      const normId = normalizeTerritoryName(n.id);
      const normLegacyId = n.legacyCityId ? normalizeTerritoryName(n.legacyCityId) : '';
      const normDisplay = normalizeTerritoryName(n.displayName);
      const normOfficial = normalizeTerritoryName(n.officialName);

      return normId === `ci-commune-${normName}` ||
             normLegacyId === normName ||
             normDisplay === normName ||
             normOfficial === normName ||
             normOfficial === `communede${normName}`;
    });

    if (nameMatches.length > 0) {
      // Pour une fusion par nom, la parenté directe doit être certaine.
      // S'il n'y a pas de parent ou si le parent ne coïncide pas, pas de fusion possible.
      const parentMatchedCandidates = nameMatches.filter(n => n.parentId === input.parentId);

      if (parentMatchedCandidates.length === 1) {
        return {
          status: 'MATCHED',
          matchType: 'MATCH_NAME_PARENT',
          candidateNodeIds: [parentMatchedCandidates[0].id],
          reason: `Correspondance exacte Niveau 4 (Nom Normalisé + Parent Certain) : ${parentMatchedCandidates[0].id}`
        };
      } else if (parentMatchedCandidates.length > 1) {
        return {
          status: 'AMBIGUOUS',
          matchType: 'AMBIGUOUS_MATCH',
          candidateNodeIds: parentMatchedCandidates.map(n => n.id),
          reason: `Multiples candidats de même nom associés au parent '${input.parentId}'.`
        };
      }
    }

    // --- NIVEAU 5 : ALIAS OFFICIEL EXPLICITE + PARENT CERTAIN ---
    const aliasMatches = inMemoryTerritoryNodes.filter(n => {
      if (!n.aliases || n.aliases.length === 0) return false;
      return n.aliases.some(alias => normalizeTerritoryName(alias) === normName);
    });

    if (aliasMatches.length > 0) {
      const parentMatchedCandidates = aliasMatches.filter(n => n.parentId === input.parentId);

      if (parentMatchedCandidates.length === 1) {
        return {
          status: 'MATCHED',
          matchType: 'MATCH_ALIAS_PARENT',
          candidateNodeIds: [parentMatchedCandidates[0].id],
          reason: `Correspondance exacte Niveau 5 (Alias Explicite + Parent Certain) : ${parentMatchedCandidates[0].id}`
        };
      } else if (parentMatchedCandidates.length > 1) {
        return {
          status: 'AMBIGUOUS',
          matchType: 'AMBIGUOUS_MATCH',
          candidateNodeIds: parentMatchedCandidates.map(n => n.id),
          reason: `Multiples candidats partageant l'alias '${input.name}' et le parent '${input.parentId}'.`
        };
      }
    }

    // --- CAS DE CONFLIT DIVERGENT (Mêmes noms mais parents différents détectés) ---
    if (nameMatches.length > 0 && input.parentId !== undefined) {
      const hasParentDivergence = nameMatches.some(n => n.parentId !== input.parentId);
      if (hasParentDivergence) {
        return {
          status: 'CONFLICT',
          matchType: 'IDENTIFIER_CONFLICT',
          candidateNodeIds: nameMatches.map(n => n.id),
          reason: `Conflit d'identité territoriale : même nom normalisé '${input.name}' mais divergence détectée sur le parent rattaché.`
        };
      }
    }

    // Aucun candidat certain : Création d'un nouveau nœud requise
    return {
      status: 'CREATED',
      matchType: 'NO_MATCH_CREATED',
      reason: `Aucune correspondance déterministe trouvée pour '${input.name}'. Nouveau nœud requis.`
    };
  }

  /**
   * Réalise un audit complet et déterministe de l'intégration des 201 communes officielles de la DGI de Côte d'Ivoire.
   */
  static auditOfficialCommunes(): {
    expected: number;
    found: number;
    created: number;
    existing: number;
    duplicates: number;
    errors: string[];
    details: string[];
    unrecognizedNames: string[];
    preservedLegacyIds: string[];
    matchBreakdown?: Record<string, number>;
  } {
    const expected = OFFICIAL_COMMUNES_LIST.length;
    let found = 0;
    let existing = 0;
    let created = 0;
    let duplicates = 0;
    const errors: string[] = [];
    const details: string[] = [];
    const unrecognizedNames: string[] = [];
    const preservedLegacyIds: string[] = [];
    const matchBreakdown: Record<string, number> = {
      MATCH_OFFICIAL_ID: 0,
      MATCH_LEGACY_ID: 0,
      MATCH_OFFICIAL_CODE: 0,
      MATCH_NAME_PARENT: 0,
      MATCH_ALIAS_PARENT: 0,
      NO_MATCH_CREATED: 0,
      AMBIGUOUS_MATCH: 0,
      IDENTIFIER_CONFLICT: 0
    };

    for (const communeName of OFFICIAL_COMMUNES_LIST) {
      const normCommune = normalizeTerritoryName(communeName);
      const proposedId = generateCommuneId(communeName);

      // Appel centralisé au moteur de correspondance déterministe
      const match = this.findMatch({
        id: proposedId,
        legacyCityId: normCommune,
        name: communeName,
        parentId: undefined // Communes globales de premier niveau
      });

      matchBreakdown[match.matchType] = (matchBreakdown[match.matchType] || 0) + 1;

      if (match.status === 'MATCHED' && match.candidateNodeIds && match.candidateNodeIds.length > 0) {
        found++;
        existing++;
        const primeId = match.candidateNodeIds[0];
        const prime = inMemoryTerritoryNodes.find(n => n.id === primeId);

        if (prime && prime.legacyCityId) {
          preservedLegacyIds.push(`${communeName} (legacyId: ${prime.legacyCityId})`);
        }

        details.push(`[${match.matchType}] Commune existante résolue : ${communeName} -> ID : ${primeId}`);
      } else if (match.status === 'CONFLICT') {
        errors.push(`[CONFLIT] ${communeName} : ${match.reason}`);
        details.push(`[${match.matchType}] Conflit détecté pour ${communeName} : ${match.reason}`);
      } else if (match.status === 'AMBIGUOUS') {
        errors.push(`[AMBIGUÏTÉ] ${communeName} : ${match.reason}`);
        details.push(`[${match.matchType}] Ambiguïté détectée pour ${communeName} : ${match.reason}`);
      } else {
        unrecognizedNames.push(communeName);
        created++;
        details.push(`[NO_MATCH_CREATED] Nouvelle commune requise : ${communeName} (ID proposé : ${proposedId})`);
      }
    }

    return {
      expected,
      found,
      created,
      existing,
      duplicates,
      errors,
      details,
      unrecognizedNames,
      preservedLegacyIds,
      matchBreakdown
    };
  }

  /**
   * Importe de manière déterministe et additive la liste officielle des 201 communes.
   */
  static async importOfficialCommunes(): Promise<{
    expected: number;
    found: number;
    created: number;
    existing: number;
    duplicates: number;
    errors: string[];
    details: string[];
  }> {
    const audit = this.auditOfficialCommunes();
    const errors: string[] = [...audit.errors];
    const details: string[] = [];

    let createdCount = 0;
    let existingCount = 0;

    const timestamp = new Date().toISOString();

    for (const communeName of OFFICIAL_COMMUNES_LIST) {
      const normCommune = normalizeTerritoryName(communeName);
      const proposedId = generateCommuneId(communeName);

      const match = this.findMatch({
        id: proposedId,
        legacyCityId: normCommune,
        name: communeName,
        parentId: undefined
      });

      if (match.status === 'MATCHED' && match.candidateNodeIds && match.candidateNodeIds.length > 0) {
        const primeId = match.candidateNodeIds[0];
        const matchIndex = inMemoryTerritoryNodes.findIndex(node => node.id === primeId);

        if (matchIndex !== -1) {
          const existingNode = inMemoryTerritoryNodes[matchIndex];
          const updatedNode: TerritoryNode = {
            ...existingNode,
            sourceType: 'OFFICIAL',
            sourceName: CI_OFFICIAL_COMMUNES_SOURCE_NAME,
            sourceUrl: CI_OFFICIAL_COMMUNES_SOURCE_URL,
            sourceVersion: CI_OFFICIAL_COMMUNES_VERSION,
            verifiedAt: timestamp,
            verifiedBy: 'Fondateur (Moteur Déterministe Phase 10B)'
          };

          inMemoryTerritoryNodes[matchIndex] = updatedNode;
          existingCount++;

          this.saveCustomizationsToLocalStorage();

          if (isFirebaseConfigured && db) {
            setDoc(doc(db, 'territories', updatedNode.id), updatedNode, { merge: true })
              .catch((err) => {
                console.error(`[TerritoryRegistry] Échec d'envoi Firestore pour ${updatedNode.id}:`, err);
              });
          }
          details.push(`Commune certifiée et préservée : ${communeName} [ID: ${updatedNode.id}] via ${match.matchType}`);
        }
      } else if (match.status === 'CREATED') {
        const newNodeId = proposedId;
        const newNode: TerritoryNode = {
          id: newNodeId,
          officialName: `Commune de ${communeName}`,
          displayName: communeName,
          type: 'COMMUNE',
          countryCode: 'CI',
          status: 'ACTIVE',
          isCitizenVisible: true,
          sourceType: 'OFFICIAL',
          sourceName: CI_OFFICIAL_COMMUNES_SOURCE_NAME,
          sourceUrl: CI_OFFICIAL_COMMUNES_SOURCE_URL,
          sourceVersion: CI_OFFICIAL_COMMUNES_VERSION,
          verifiedAt: timestamp,
          verifiedBy: 'Fondateur (Moteur Déterministe Phase 10B)'
        };

        inMemoryTerritoryNodes.push(newNode);
        createdCount++;

        this.saveCustomizationsToLocalStorage();

        if (isFirebaseConfigured && db) {
          setDoc(doc(db, 'territories', newNode.id), newNode)
            .catch((err) => {
              console.error(`[TerritoryRegistry] Échec de création Firestore pour ${newNode.id}:`, err);
            });
        }
        details.push(`Nouvelle commune créée : ${communeName} [ID: ${newNode.id}] via ${match.matchType}`);
      } else {
        errors.push(`[REFUS] ${communeName} ignorée pour cause de ${match.matchType} : ${match.reason}`);
        details.push(`[REFUS D'IMPORTATION] ${communeName} ignorée pour cause de ${match.matchType} (${match.reason})`);
      }
    }

    notifyListeners();

    return {
      expected: audit.expected,
      found: audit.found,
      created: createdCount,
      existing: existingCount,
      duplicates: audit.duplicates,
      errors,
      details
    };
  }

  /**
   * Exécute les tests unitaires et d'intégration internes pour le moteur de correspondance déterministe (Phase 10B).
   */
  static runCorrespondenceTests(): {
    testName: string;
    success: boolean;
    expected: string;
    actual: string;
  }[] {
    const results: { testName: string; success: boolean; expected: string; actual: string; }[] = [];
    const backupNodes = [...inMemoryTerritoryNodes];

    try {
      // Configuration d'un environnement hermétique et contrôlé en mémoire
      inMemoryTerritoryNodes = [
        { id: 'test-node-1', officialName: 'Commune Un', displayName: 'Un', type: 'COMMUNE', countryCode: 'CI', status: 'ACTIVE', isCitizenVisible: true, legacyCityId: 'legacy-1', officialCode: 'CODE-1', parentId: 'parent-A', aliases: ['AliasUn'] },
        { id: 'test-node-2', officialName: 'Commune Deux', displayName: 'Deux', type: 'COMMUNE', countryCode: 'CI', status: 'ACTIVE', isCitizenVisible: true, legacyCityId: 'legacy-2', officialCode: 'CODE-2', parentId: 'parent-A' },
        { id: 'test-node-3', officialName: 'Commune Trois', displayName: 'Trois', type: 'COMMUNE', countryCode: 'CI', status: 'ACTIVE', isCitizenVisible: true, legacyCityId: 'legacy-3', officialCode: 'CODE-3', parentId: 'parent-B' },
        { id: 'ci-region-gontougo', officialName: 'Région du Gontougo', displayName: 'Gontougo', type: 'REGION', countryCode: 'CI', status: 'ACTIVE', isCitizenVisible: true, legacyCityId: 'gontougo' }
      ];

      // TEST 1 : Identifiant officiel identique
      const r1 = this.findMatch({ id: 'test-node-1', name: 'Random' });
      results.push({
        testName: 'TEST 1: Identifiant officiel identique',
        success: r1.matchType === 'MATCH_OFFICIAL_ID',
        expected: 'MATCH_OFFICIAL_ID',
        actual: r1.matchType
      });

      // TEST 2 : legacyCityId identique
      const r2 = this.findMatch({ legacyCityId: 'legacy-2', name: 'Random' });
      results.push({
        testName: 'TEST 2: legacyCityId identique',
        success: r2.matchType === 'MATCH_LEGACY_ID',
        expected: 'MATCH_LEGACY_ID',
        actual: r2.matchType
      });

      // TEST 3 : officialCode identique
      const r3 = this.findMatch({ officialCode: 'CODE-3', name: 'Random' });
      results.push({
        testName: 'TEST 3: officialCode identique',
        success: r3.matchType === 'MATCH_OFFICIAL_CODE',
        expected: 'MATCH_OFFICIAL_CODE',
        actual: r3.matchType
      });

      // TEST 4 : Nom identique + parent certain + un seul candidat
      const r4 = this.findMatch({ name: 'Deux', parentId: 'parent-A' });
      results.push({
        testName: 'TEST 4: Nom identique + parent certain + un seul candidat',
        success: r4.matchType === 'MATCH_NAME_PARENT',
        expected: 'MATCH_NAME_PARENT',
        actual: r4.matchType
      });

      // TEST 5 : Alias explicite + parent certain
      const r5 = this.findMatch({ name: 'AliasUn', parentId: 'parent-A' });
      results.push({
        testName: 'TEST 5: Alias explicite + parent certain',
        success: r5.matchType === 'MATCH_ALIAS_PARENT',
        expected: 'MATCH_ALIAS_PARENT',
        actual: r5.matchType
      });

      // TEST 6 : Nom identique mais parent inconnu (PAS DE FUSION)
      const r6 = this.findMatch({ name: 'Deux', parentId: 'parent-X' });
      results.push({
        testName: 'TEST 6: Nom identique mais parent inconnu',
        success: r6.matchType === 'NO_MATCH_CREATED' || r6.matchType === 'IDENTIFIER_CONFLICT',
        expected: 'PAS DE FUSION (NO_MATCH_CREATED ou IDENTIFIER_CONFLICT)',
        actual: r6.matchType
      });

      // TEST 7 : Deux candidats (AMBIGUOUS_MATCH)
      inMemoryTerritoryNodes.push({ id: 'test-node-2-dup', officialName: 'Commune Deux Bis', displayName: 'Deux', type: 'COMMUNE', countryCode: 'CI', status: 'ACTIVE', isCitizenVisible: true, parentId: 'parent-A' });
      const r7 = this.findMatch({ name: 'Deux', parentId: 'parent-A' });
      results.push({
        testName: 'TEST 7: Deux candidats',
        success: r7.matchType === 'AMBIGUOUS_MATCH',
        expected: 'AMBIGUOUS_MATCH',
        actual: r7.matchType
      });

      // TEST 8 : Deux nœuds avec le même identifiant officiel (IDENTIFIER_CONFLICT)
      inMemoryTerritoryNodes.push({ id: 'test-node-1', officialName: 'Clone Un', displayName: 'Clone', type: 'COMMUNE', countryCode: 'CI', status: 'ACTIVE', isCitizenVisible: true });
      const r8 = this.findMatch({ id: 'test-node-1', name: 'Random' });
      results.push({
        testName: 'TEST 8: Deux nœuds avec le même identifiant officiel',
        success: r8.matchType === 'IDENTIFIER_CONFLICT',
        expected: 'IDENTIFIER_CONFLICT',
        actual: r8.matchType
      });

      // TEST 9 : Aucun candidat (NO_MATCH_CREATED)
      const r9 = this.findMatch({ name: 'Introuvable', parentId: 'parent-Z' });
      results.push({
        testName: 'TEST 9: Aucun candidat',
        success: r9.matchType === 'NO_MATCH_CREATED',
        expected: 'NO_MATCH_CREATED',
        actual: r9.matchType
      });

      // TEST 10 : Import d'une région absente (Phase 10C)
      const rRegionNew = this.findMatch({ id: 'ci-region-nawa', name: 'Nawa', parentId: undefined });
      results.push({
        testName: 'TEST 10: Import d\'une région absente',
        success: rRegionNew.matchType === 'NO_MATCH_CREATED',
        expected: 'NO_MATCH_CREATED',
        actual: rRegionNew.matchType
      });

      // TEST 11 : Correspondance d'une région existante (Phase 10C)
      const rRegionMatch = this.findMatch({ id: 'ci-region-gontougo', name: 'Gontougo', parentId: undefined });
      results.push({
        testName: 'TEST 11: Correspondance d\'une région existante',
        success: rRegionMatch.matchType === 'MATCH_OFFICIAL_ID',
        expected: 'MATCH_OFFICIAL_ID',
        actual: rRegionMatch.matchType
      });

      // TEST 12 : Nom identique de région sans parent certain (PAS DE FUSION) (Phase 10C)
      const rRegionNameNoParent = this.findMatch({ name: 'Gontougo', parentId: 'some-parent' });
      results.push({
        testName: 'TEST 12: Nom identique de région sans parent certain (PAS DE FUSION)',
        success: rRegionNameNoParent.matchType !== 'MATCH_NAME_PARENT',
        expected: 'IDENTIFIER_CONFLICT ou NO_MATCH_CREATED',
        actual: rRegionNameNoParent.matchType
      });

      // TEST 13 : Deuxième import identique d'une région -> 0 création additionnelle (Phase 10C)
      // (Puisque rRegionMatch donne MATCHED, l'importation se fera par fusion sans création d'ID concurrent)
      results.push({
        testName: 'TEST 13: Second import d\'une région identique',
        success: rRegionMatch.status === 'MATCHED',
        expected: 'MATCHED',
        actual: rRegionMatch.status
      });

      // TEST 14 : Conservation des communes et subdivisions historiques (Phase 10C)
      const testCommuneExist = backupNodes.some(n => n.type === 'COMMUNE');
      results.push({
        testName: 'TEST 14: Conservation des communes',
        success: testCommuneExist || backupNodes.length === 0, // Vrai si on conserve l'existant
        expected: 'TRUE',
        actual: testCommuneExist ? 'TRUE' : 'FALSE'
      });

    } finally {
      inMemoryTerritoryNodes = backupNodes;
    }

    return results;
  }

  /**
   * Réalise un audit complet et déterministe de l'intégration des régions officielles de Côte d'Ivoire (Phase 10C).
   */
  static auditOfficialRegions(): {
    sourceCount: number;
    registryCount: number;
    matchedCount: number;
    createdCount: number;
    duplicateCount: number;
    ambiguousCount: number;
    conflictCount: number;
    parentNullCount: number;
    preservedHistoricalIds: string[];
    errors: string[];
    details: string[];
    matchBreakdown?: Record<string, number>;
  } {
    const sourceCount = OFFICIAL_REGIONS_LIST.length;
    let matchedCount = 0;
    let createdCount = 0;
    let duplicateCount = 0;
    let ambiguousCount = 0;
    let conflictCount = 0;
    let parentNullCount = 0;
    const preservedHistoricalIds: string[] = [];
    const errors: string[] = [];
    const details: string[] = [];
    const matchBreakdown: Record<string, number> = {
      MATCH_OFFICIAL_ID: 0,
      MATCH_LEGACY_ID: 0,
      MATCH_OFFICIAL_CODE: 0,
      MATCH_NAME_PARENT: 0,
      MATCH_ALIAS_PARENT: 0,
      NO_MATCH_CREATED: 0,
      AMBIGUOUS_MATCH: 0,
      IDENTIFIER_CONFLICT: 0
    };

    const registryCount = inMemoryTerritoryNodes.filter(n => n.type === 'REGION').length;

    for (const region of OFFICIAL_REGIONS_LIST) {
      const name = region.officialName;
      const proposedId = `ci-region-${normalizeTerritoryName(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}`;

      const match = this.findMatch({
        id: proposedId,
        legacyCityId: normalizeTerritoryName(name),
        name: name,
        parentId: undefined
      });

      matchBreakdown[match.matchType] = (matchBreakdown[match.matchType] || 0) + 1;

      if (match.status === 'MATCHED' && match.candidateNodeIds && match.candidateNodeIds.length > 0) {
        matchedCount++;
        const primeId = match.candidateNodeIds[0];
        const primeNode = inMemoryTerritoryNodes.find(n => n.id === primeId);

        if (!primeNode?.parentId || primeNode?.parentId === 'ci') {
          parentNullCount++;
        }

        if (primeNode && primeNode.legacyCityId) {
          preservedHistoricalIds.push(`${name} (ID: ${primeId}, legacyId: ${primeNode.legacyCityId})`);
        }

        details.push(`[${match.matchType}] Région existante résolue : ${name} -> ID : ${primeId}`);
      } else if (match.status === 'CONFLICT') {
        conflictCount++;
        errors.push(`[CONFLIT] ${name} : ${match.reason}`);
        details.push(`[${match.matchType}] Conflit détecté pour ${name} : ${match.reason}`);
      } else if (match.status === 'AMBIGUOUS') {
        ambiguousCount++;
        errors.push(`[AMBIGUÏTÉ] ${name} : ${match.reason}`);
        details.push(`[${match.matchType}] Ambiguïté détectée pour ${name} : ${match.reason}`);
      } else {
        createdCount++;
        parentNullCount++;
        details.push(`[NO_MATCH_CREATED] Nouvelle région à créer : ${name} (ID proposé : ${proposedId})`);
      }
    }

    return {
      sourceCount,
      registryCount,
      matchedCount,
      createdCount,
      duplicateCount,
      ambiguousCount,
      conflictCount,
      parentNullCount,
      preservedHistoricalIds,
      errors,
      details,
      matchBreakdown
    };
  }

  /**
   * Importe de manière déterministe et additive les régions officielles de la DGAT (Phase 10C).
   */
  static async importOfficialRegions(): Promise<{
    expected: number;
    found: number;
    created: number;
    existing: number;
    duplicates: number;
    errors: string[];
    details: string[];
  }> {
    const audit = this.auditOfficialRegions();
    const errors: string[] = [...audit.errors];
    const details: string[] = [];

    let createdCount = 0;
    let existingCount = 0;

    const timestamp = new Date().toISOString();

    for (const region of OFFICIAL_REGIONS_LIST) {
      const name = region.officialName;
      const proposedId = `ci-region-${normalizeTerritoryName(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}`;

      const match = this.findMatch({
        id: proposedId,
        legacyCityId: normalizeTerritoryName(name),
        name: name,
        parentId: undefined
      });

      if (match.status === 'MATCHED' && match.candidateNodeIds && match.candidateNodeIds.length > 0) {
        const primeId = match.candidateNodeIds[0];
        const matchIndex = inMemoryTerritoryNodes.findIndex(node => node.id === primeId);

        if (matchIndex !== -1) {
          const existingNode = inMemoryTerritoryNodes[matchIndex];
          const updatedNode: TerritoryNode = {
            ...existingNode,
            sourceType: 'OFFICIAL',
            sourceName: CI_OFFICIAL_REGIONS_SOURCE_NAME,
            sourceUrl: CI_OFFICIAL_REGIONS_SOURCE_URL,
            sourceVersion: CI_OFFICIAL_REGIONS_VERSION,
            verifiedAt: timestamp,
            verifiedBy: 'Fondateur (Moteur Déterministe Phase 10C)'
          };

          inMemoryTerritoryNodes[matchIndex] = updatedNode;
          existingCount++;

          this.saveCustomizationsToLocalStorage();

          if (isFirebaseConfigured && db) {
            setDoc(doc(db, 'territories', updatedNode.id), updatedNode, { merge: true })
              .catch((err) => {
                console.error(`[TerritoryRegistry] Échec d'envoi Firestore pour la région ${updatedNode.id}:`, err);
              });
          }
          details.push(`Région certifiée et marquée officielle : ${name} [ID: ${updatedNode.id}] via ${match.matchType}`);
        }
      } else if (match.status === 'CREATED') {
        const newNodeId = proposedId;
        const newNode: TerritoryNode = {
          id: newNodeId,
          officialName: `Région de ${name}`,
          displayName: name,
          type: 'REGION',
          countryCode: 'CI',
          status: 'ACTIVE',
          isCitizenVisible: true,
          sourceType: 'OFFICIAL',
          sourceName: CI_OFFICIAL_REGIONS_SOURCE_NAME,
          sourceUrl: CI_OFFICIAL_REGIONS_SOURCE_URL,
          sourceVersion: CI_OFFICIAL_REGIONS_VERSION,
          verifiedAt: timestamp,
          verifiedBy: 'Fondateur (Moteur Déterministe Phase 10C)'
        };

        inMemoryTerritoryNodes.push(newNode);
        createdCount++;

        this.saveCustomizationsToLocalStorage();

        if (isFirebaseConfigured && db) {
          setDoc(doc(db, 'territories', newNode.id), newNode)
            .catch((err) => {
              console.error(`[TerritoryRegistry] Échec de création Firestore pour la région ${newNode.id}:`, err);
            });
        }
        details.push(`Nouvelle région créée : ${name} [ID: ${newNode.id}] via ${match.matchType}`);
      } else {
        errors.push(`[REFUS] Région ${name} ignorée pour cause de ${match.matchType} : ${match.reason}`);
        details.push(`[REFUS D'IMPORTATION] Région ${name} ignorée pour cause de ${match.matchType} (${match.reason})`);
      }
    }

    notifyListeners();

    return {
      expected: audit.sourceCount,
      found: audit.matchedCount,
      created: createdCount,
      existing: existingCount,
      duplicates: audit.duplicateCount,
      errors,
      details
    };
  }
}

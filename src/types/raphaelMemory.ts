/**
 * Modèle de données pour la Mémoire à Long Terme de Raphaël (AfriSOS V2.0)
 * Stocké dans users/{uid}/raphaelMemory/profile
 */

export interface RaphaelMemory {
  userId?: string;
  /** Quartier ou commune de résidence (ex: "Yopougon Siporex", "Cocody Angré") */
  homeZone?: string;
  /** Lieu de travail, d'études ou de commerce (ex: "Plateau", "Marché d'Adjamé") */
  workZone?: string;
  /** Moyens de transport réguliers (ex: ["gbaka", "wôrô-wôrô", "bus SOTRA", "Yango"]) */
  commuteHabits?: string[];
  /** Trajets ou axes fréquemment empruntés (ex: ["Yopougon -> Plateau via autoroute du Nord"]) */
  frequentRoutes?: string[];
  /** Habitudes de vie ou routines sécuritaires (ex: ["rentre tard le vendredi", "évite les carrefours sombres"]) */
  habits?: string[];
  /** Goûts et préférences personnelles (ex: ["fan de l'ASEC Mimosas", "aime le coupé-décalé", "préfère les alertes rapides"]) */
  preferences?: string[];
  /** Faits importants durables (ex: ["a deux enfants", "tient une pharmacie", "a un proche vulnérable"]) */
  importantFacts?: string[];
  /** Prénom ou surnom d'usage préféré */
  nickname?: string;
  /** Date ISO de la dernière mise à jour de la mémoire */
  lastUpdated?: string;
  /** Compteur de cycles d'extraction */
  extractedCount?: number;
}

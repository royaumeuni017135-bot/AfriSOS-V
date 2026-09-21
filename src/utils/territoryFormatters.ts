import { Alert } from '../types';
import { TerritoryNode } from '../types/territory';
import { TerritoryRegistryRepository } from '../repositories/TerritoryRegistryRepository';

function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // km
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function findNearestNodeByCoords(lat: number, lng: number, maxKm = 15): TerritoryNode | null {
  const nodes = TerritoryRegistryRepository.getAllNodes();
  let nearest: TerritoryNode | null = null;
  let minDistance = maxKm;

  for (const node of nodes) {
    if (typeof node.lat === 'number' && typeof node.lng === 'number' && (node.lat !== 0 || node.lng !== 0)) {
      const dist = calculateDistance(lat, lng, node.lat, node.lng);
      if (dist < minDistance) {
        minDistance = dist;
        nearest = node;
      }
    }
  }

  return nearest;
}

/**
 * Formate le libellé territorial réel d'une alerte à partir du registre central
 * sans jamais inventer de commune ni utiliser 'Abidjan' par défaut.
 */
export function formatAlertTerritory(alert: Alert): string {
  if (!alert || !alert.location) return 'Zone non identifiée';

  const { city, district, addressName, lat, lng } = alert.location;

  let node: TerritoryNode | null = null;
  const allNodes = TerritoryRegistryRepository.getAllNodes();

  if (district && district.trim().length > 0) {
    node = allNodes.find(
      n => (n.displayName && n.displayName.toLowerCase() === district.toLowerCase()) ||
           (n.officialName && n.officialName.toLowerCase() === district.toLowerCase())
    ) || null;
  }

  if (!node && city && city.trim().length > 0 && city !== 'Zone non définie' && city.toLowerCase() !== 'abidjan') {
    node = TerritoryRegistryRepository.getNodeById(city.toLowerCase()) || null;
  }

  if (!node && typeof lat === 'number' && typeof lng === 'number' && (lat !== 0 || lng !== 0)) {
    node = findNearestNodeByCoords(lat, lng, 15);
  }

  if (node) {
    const chain = TerritoryRegistryRepository.getHierarchyChain(node.id);
    if (chain.found && chain.targetNode) {
      const communeName = chain.targetNode.displayName || chain.targetNode.officialName;
      let parentPart = '';
      if (chain.department) {
        parentPart = chain.department.displayName.replace(/^Département d'|^Département de /i, '');
      } else if (chain.region) {
        parentPart = chain.region.displayName.replace(/^Région du |^Région de /i, '');
      }
      const addr = addressName && addressName.trim().length > 0 ? `${addressName} • ` : '';
      const baseLoc = parentPart ? `${communeName} (${parentPart})` : communeName;
      return `${addr}${baseLoc}`;
    }
  }

  // Fallback direct sur les champs bruts s'ils sont explicites et valides
  const parts: string[] = [];
  if (addressName && addressName.trim().length > 0) parts.push(addressName);
  if (district && district.trim().length > 0) parts.push(district);
  if (city && city.trim().length > 0 && city !== 'Zone non définie' && city.toLowerCase() !== 'abidjan') parts.push(city);

  if (parts.length > 0) {
    return parts.join(', ');
  }

  return 'Zone non identifiée';
}

/**
 * Vérifie si une alerte possède des coordonnées GPS réelles et valides (non nulles / 0,0).
 */
export function hasValidCoordinates(alert: Alert): boolean {
  if (!alert || !alert.location) return false;
  const { lat, lng } = alert.location;
  if (typeof lat !== 'number' || typeof lng !== 'number') return false;
  if (isNaN(lat) || isNaN(lng)) return false;
  if (lat === 0 && lng === 0) return false;
  return true;
}

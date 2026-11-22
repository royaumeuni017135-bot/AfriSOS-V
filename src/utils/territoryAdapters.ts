import { CityPreset } from '../types';
import { ExtendedCityPreset } from '../data/locations';
import { TerritoryNode, TerritoryType } from '../types/territory';

/**
 * Convertit un CityPreset / ExtendedCityPreset historique en TerritoryNode.
 * Préserve 100% des propriétés pour garantir une rétrocompatibilité parfaite.
 */
export function cityPresetToTerritoryNode(city: ExtendedCityPreset | CityPreset): TerritoryNode {
  let type: TerritoryType = 'VILLE';
  let parentId: string | undefined = undefined;

  const category = (city as ExtendedCityPreset).category;

  if (category === 'metro') {
    type = 'VILLE';
  } else if (category === 'commune') {
    type = 'COMMUNE';
    // Si la commune appartient à la métropole d'Abidjan
    if (city.country === "Côte d'Ivoire") {
      parentId = 'abidjan';
    }
  } else if (category === 'interior') {
    type = 'VILLE';
  }

  // Résolution du code ISO pays
  let countryCode = 'CI';
  if (city.country === 'Sénégal') countryCode = 'SN';
  else if (city.country === 'Mali') countryCode = 'ML';
  else if (city.country === 'Burkina Faso') countryCode = 'BF';
  else if (city.country === 'Bénin') countryCode = 'BJ';
  else if (city.country === 'Togo') countryCode = 'TG';
  else if (city.country === 'Guinée') countryCode = 'GN';
  else if (city.country === 'Ghana') countryCode = 'GH';
  else if (city.country === 'Nigeria') countryCode = 'NG';

  const isOpenAbidjan = city.id === 'abidjan' || parentId === 'abidjan' || city.id.toLowerCase().includes('abidjan');
  // Grandes villes de l'intérieur de la Côte d'Ivoire : ouvertes par défaut (le Fondateur peut toujours les verrouiller).
  const isOpenIvorianCity = category === 'interior' && countryCode === 'CI';

  return {
    id: city.id,
    code: city.id.toUpperCase(),
    officialName: (city as ExtendedCityPreset).regionName 
      ? `${city.name} (${(city as ExtendedCityPreset).regionName})`
      : city.name,
    displayName: city.name,
    type,
    countryCode,
    parentId,
    lat: city.lat,
    lng: city.lng,
    zoomHint: city.zoom,
    status: 'ACTIVE',
    isCitizenVisible: true,
    legacyCityId: city.id,
    territoryState: (isOpenAbidjan || isOpenIvorianCity) ? 'OPEN' : 'LOCKED',
  };
}

/**
 * Convertit un TerritoryNode vers la structure historique ExtendedCityPreset.
 * Permet aux composants existants (Header, Map, Report) d'utiliser le nouveau modèle.
 */
export function territoryNodeToCityPreset(node: TerritoryNode, districts: string[] = []): ExtendedCityPreset {
  let category: 'metro' | 'commune' | 'interior' | undefined = undefined;
  if (node.type === 'COMMUNE') {
    category = 'commune';
  } else if (node.type === 'VILLE' && node.id === 'abidjan') {
    category = 'metro';
  } else if (node.type === 'VILLE') {
    category = 'interior';
  }

  // Résolution du nom complet du pays
  let countryName = "Côte d'Ivoire";
  if (node.countryCode === 'SN') countryName = 'Sénégal';
  else if (node.countryCode === 'ML') countryName = 'Mali';
  else if (node.countryCode === 'BF') countryName = 'Burkina Faso';
  else if (node.countryCode === 'BJ') countryName = 'Bénin';
  else if (node.countryCode === 'TG') countryName = 'Togo';
  else if (node.countryCode === 'GN') countryName = 'Guinée';
  else if (node.countryCode === 'GH') countryName = 'Ghana';
  else if (node.countryCode === 'NG') countryName = 'Nigeria';

  return {
    id: node.legacyCityId || node.id,
    name: node.displayName,
    country: countryName,
    flag: getCountryFlag(node.countryCode),
    lat: node.lat ?? 5.3600,
    lng: node.lng ?? -4.0083,
    zoom: node.zoomHint ?? 12,
    districts,
    category,
    regionName: node.type === 'COMMUNE' ? 'District Autonome d\'Abidjan' : undefined
  };
}

/**
 * Génère une liste de TerritoryNode à partir des presets historiques,
 * en incluant également toutes les subdivisions (districts) en tant que nœuds enfants.
 */
export function buildTerritoryNodesFromLegacyPresets(presets: ExtendedCityPreset[]): TerritoryNode[] {
  const nodes: TerritoryNode[] = [];
  
  for (const preset of presets) {
    // 1. Ajouter le nœud parent
    const parentNode = cityPresetToTerritoryNode(preset);
    nodes.push(parentNode);
    
    // 2. Ajouter les subdivisions enfants (si présentes)
    if (preset.districts && preset.districts.length > 0) {
      for (const district of preset.districts) {
        const slug = slugifySubdivision(district);
        const childId = `${preset.id}--${slug}`;
        
        let childType: TerritoryType = 'QUARTIER';
        const lowerDistrict = district.toLowerCase();
        
        // Règles de typage déterministes et non fictives
        if (lowerDistrict.includes('campement')) {
          childType = 'CAMPEMENT';
        } else if (lowerDistrict.includes('village')) {
          childType = 'VILLAGE';
        } else if (preset.category === 'interior') {
          // Pour l'intérieur, ne pas deviner arbitrairement entre quartier/localité
          childType = 'LOCALITE'; 
        } else {
          childType = 'QUARTIER';
        }
        
        nodes.push({
          id: childId,
          code: childId.toUpperCase(),
          officialName: `${district} (${preset.name})`,
          displayName: district,
          type: childType,
          countryCode: parentNode.countryCode,
          parentId: parentNode.id,
          lat: parentNode.lat, // Hérite des coordonnées de la commune parente si non spécifiques
          lng: parentNode.lng,
          zoomHint: parentNode.zoomHint ? parentNode.zoomHint + 2 : 14,
          status: 'ACTIVE',
          isCitizenVisible: parentNode.isCitizenVisible,
          legacyCityId: preset.id,
          territoryState: parentNode.territoryState || 'LOCKED'
        });
      }
    }
  }
  
  return nodes;
}

/**
 * Fonction de slugification sûre et stable pour générer des IDs de subdivisions uniques.
 */
function slugifySubdivision(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // Supprime les accents
    .replace(/[^a-z0-9]+/g, '-') // Remplace caractères spéciaux par des tirets
    .replace(/(^-|-$)+/g, ''); // Nettoie les tirets en début/fin
}

/**
 * Helper de recherche robuste par legacyCityId ou ID unique.
 * Privilégie le nœud parent principal pour éviter que les fonctions historiques ne récupèrent une subdivision.
 */
export function findTerritoryNodeByLegacyId(nodes: TerritoryNode[], legacyId: string): TerritoryNode | undefined {
  // 1. Recherche exacte par ID unique
  const exactMatch = nodes.find(n => n.id === legacyId);
  if (exactMatch) return exactMatch;
  
  // 2. Recherche par legacyCityId en privilégiant les nœuds parents (qui ne contiennent pas '--')
  const parentMatch = nodes.find(n => n.legacyCityId === legacyId && !n.id.includes('--'));
  if (parentMatch) return parentMatch;
  
  // 3. Fallback général
  return nodes.find(n => n.legacyCityId === legacyId);
}

function getCountryFlag(code: string): string {
  const flags: Record<string, string> = {
    CI: '🇨🇮',
    SN: '🇸🇳',
    ML: '🇲🇱',
    BF: '🇧🇫',
    BJ: '🇧🇯',
    TG: '🇹🇬',
    GN: '🇬🇳',
    GH: '🇬🇭',
    NG: '🇳🇬'
  };
  return flags[code] || '🌍';
}

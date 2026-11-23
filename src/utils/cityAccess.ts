import { CityPreset } from '../types';
import { TerritoryRegistryRepository } from '../repositories/TerritoryRegistryRepository';
import { isSupremeFounder } from '../config/founder';

/**
 * Règle unique « ville pas encore déployée » : la carte, le sélecteur de zone et le reste de l'application
 * utilisent la même source (le registre des territoires), donc ils ne peuvent pas diverger.
 * Le Fondateur peut tout choisir pour tester.
 */
export function isCityNotDeployed(city: Pick<CityPreset, 'id'> | null | undefined): boolean {
  try {
    if (!city?.id) return false;
    if (isSupremeFounder()) return false;
    return !TerritoryRegistryRepository.isTerritoryOpen(city.id);
  } catch {
    return false;
  }
}

export function notDeployedMessage(cityName: string): string {
  return `AfriSOS n'est pas encore déployé à ${cityName}. Nous arrivons bientôt, merci de ta patience ! En attendant, tu peux utiliser AfriSOS à Abidjan. 💛`;
}

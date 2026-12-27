import { useModuleRegistry } from '../context/ModuleRegistryContext';
import { useNavSlot } from './useNavSlot';
import { DEFAULT_NAV_SLOT, NAV_SLOT_OPTIONS, NavSlotId } from '../config/navSlot';

/**
 * Page réellement affichée sur l'emplacement libre de la barre du bas (une seule règle pour la barre et le menu).
 * - Sentinelles seulement pour qui y a droit (useSentinelAccess) ; sinon « Personnes disparues » (page par défaut).
 * - Si la page choisie n'est plus ouverte : retour à Sentinelles pour qui y a droit, sinon « Personnes disparues ».
 *   Jamais Sentinelles pour une personne sans accès (le Fondateur en « mode utilisateur » compris).
 */
export function useBarSlot(): NavSlotId {
  const raw = useNavSlot();
  const { isModuleVisible } = useModuleRegistry();
  // Sentinelles n'existe plus pour personne tant que ses conditions ne sont pas remplies : jamais proposé sur la barre
  const chosen: NavSlotId = raw === 'sentinel' ? DEFAULT_NAV_SLOT : raw;
  const opt = NAV_SLOT_OPTIONS.find(o => o.id === chosen);
  const usable = !!opt && (typeof isModuleVisible !== 'function' || isModuleVisible(opt.moduleId, 'nav') !== false);
  if (usable) return chosen;
  return DEFAULT_NAV_SLOT;
}

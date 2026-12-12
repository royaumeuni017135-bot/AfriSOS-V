import { useModuleRegistry } from '../context/ModuleRegistryContext';
import { useNavSlot } from './useNavSlot';
import { useSentinelAccess } from './useSentinelAccess';
import { DEFAULT_NAV_SLOT, NAV_SLOT_OPTIONS, NavSlotId } from '../config/navSlot';

/**
 * Page réellement affichée sur l'emplacement libre de la barre du bas (une seule règle pour la barre et le menu).
 * - Sentinelles seulement pour qui y a droit (useSentinelAccess) ; sinon « Personnes disparues » (page par défaut).
 * - Si la page choisie n'est plus ouverte : retour à Sentinelles pour qui y a droit, sinon « Personnes disparues ».
 *   Jamais Sentinelles pour une personne sans accès (le Fondateur en « mode utilisateur » compris).
 */
export function useBarSlot(): NavSlotId {
  const raw = useNavSlot();
  const sentinelAccess = useSentinelAccess();
  const { isModuleVisible } = useModuleRegistry();
  const chosen: NavSlotId = raw === 'sentinel' && !sentinelAccess ? DEFAULT_NAV_SLOT : raw;
  if (chosen === 'sentinel') return 'sentinel';
  const opt = NAV_SLOT_OPTIONS.find(o => o.id === chosen);
  const usable = !!opt && (typeof isModuleVisible !== 'function' || isModuleVisible(opt.moduleId, 'nav') !== false);
  if (usable) return chosen;
  return sentinelAccess ? 'sentinel' : DEFAULT_NAV_SLOT;
}

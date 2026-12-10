import { useModuleRegistry } from '../context/ModuleRegistryContext';
import { useNavSlot } from './useNavSlot';
import { useSentinelAccess } from './useSentinelAccess';
import { DEFAULT_NAV_SLOT, NAV_SLOT_OPTIONS, NavSlotId } from '../config/navSlot';

/**
 * Page réellement affichée sur l'emplacement libre de la barre du bas.
 * Même règle que la barre : Sentinelles sans accès → page par défaut ; page choisie fermée → retour à Sentinelles.
 * Le menu latéral s'en sert pour ne jamais montrer deux fois la même page.
 */
export function useBarSlot(): NavSlotId {
  const raw = useNavSlot();
  const sentinelAccess = useSentinelAccess();
  const { isModuleVisible } = useModuleRegistry();
  const chosen: NavSlotId = raw === 'sentinel' && !sentinelAccess ? DEFAULT_NAV_SLOT : raw;
  if (chosen === 'sentinel') return 'sentinel';
  const opt = NAV_SLOT_OPTIONS.find(o => o.id === chosen);
  const usable = !!opt && (typeof isModuleVisible !== 'function' || isModuleVisible(opt.moduleId, 'nav') !== false);
  return usable ? chosen : 'sentinel';
}

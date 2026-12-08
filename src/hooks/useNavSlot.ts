import { useEffect, useState } from 'react';
import { getStoredPreferences } from '../utils/storage';
import { NavSlotId, normalizeNavSlot } from '../config/navSlot';

/** Page favorite choisie pour l'emplacement libre de la barre du bas (suit le compte). */
export function useNavSlot(): NavSlotId {
  const [slot, setSlot] = useState<NavSlotId>(() => normalizeNavSlot(getStoredPreferences().navSlot));
  useEffect(() => {
    const h = (e: any) => setSlot(normalizeNavSlot((e?.detail?.appPrefs || e?.detail || getStoredPreferences())?.navSlot));
    window.addEventListener('afrisos_preferences_updated', h);
    return () => window.removeEventListener('afrisos_preferences_updated', h);
  }, []);
  return slot;
}

import { useEffect, useState } from 'react';
import { getStoredPreferences } from '../utils/storage';
import { ProTextScale, normalizeProTextScale } from '../config/proTextScale';

/** Taille du texte choisie pour l'Espace Pro (suit le compte). */
export function useProTextScale(): ProTextScale {
  const [scale, setScale] = useState<ProTextScale>(() => normalizeProTextScale(getStoredPreferences().proTextScale));
  useEffect(() => {
    const h = () => setScale(normalizeProTextScale(getStoredPreferences().proTextScale));
    window.addEventListener('afrisos_preferences_updated', h);
    return () => window.removeEventListener('afrisos_preferences_updated', h);
  }, []);
  return scale;
}

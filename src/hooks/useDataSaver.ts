import { useEffect, useState } from 'react';
import { isDataSaverSetting } from '../utils/dataSaver';

/** Valeur à jour du réglage « Économie de données » (se met à jour dès qu'on le change). */
export function useDataSaver(): boolean {
  const [on, setOn] = useState<boolean>(() => isDataSaverSetting());
  useEffect(() => {
    const sync = () => setOn(isDataSaverSetting());
    window.addEventListener('afrisos-data-saver-changed', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('afrisos-data-saver-changed', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  return on;
}

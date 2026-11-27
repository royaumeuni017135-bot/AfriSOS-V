import { CityPreset } from '../types';
import { auth } from '../config/firebase';
import { isCityNotDeployed } from './cityAccess';

const KEY = 'afrisos_home_city_v1';

/** Zone gardée sur ce téléphone (pour ne pas revenir à Abidjan à chaque ouverture). */
export function loadSavedCity(presets: CityPreset[]): CityPreset | null {
  try {
    const id = localStorage.getItem(KEY);
    if (!id) return null;
    const found = presets.find((c) => c.id === id);
    if (!found || isCityNotDeployed(found)) return null;
    return found;
  } catch {
    return null;
  }
}

export function saveCityLocally(id: string): void {
  try { localStorage.setItem(KEY, id); } catch { /* ignore */ }
}

/** Enregistre le quartier sur le compte (silencieux : l'app marche même si ça échoue). */
export async function syncHomeZone(cityId: string, district?: string): Promise<boolean> {
  try {
    const token = await auth?.currentUser?.getIdToken();
    if (!token) return false;
    const res = await fetch('/api/profile/home-zone', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ cityId, district: district || '' })
    });
    return res.ok;
  } catch {
    return false;
  }
}

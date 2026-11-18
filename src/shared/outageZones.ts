/** Normalise une zone (commune/quartier) choisie dans les listes, pour que « Yopougon » et « yopougon » se regroupent. */
export const zoneKey = (s: string): string =>
  String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’‘`]/g, "'").replace(/[^a-z0-9']/g, '');

export interface ZonePreset { id: string; name: string; districts: string[] }

/** Renvoie les noms officiels si la commune/le quartier existent dans la liste ; sinon garde le texte nettoyé. */
export function canonicalZone(communeInput: string, districtInput: string, presets: ZonePreset[]): { commune: string; district: string; knownCommune: boolean; knownDistrict: boolean } {
  const ck = zoneKey(communeInput);
  const preset = presets.find(p => zoneKey(p.id) === ck || zoneKey(p.name) === ck);
  const dk = zoneKey(districtInput);
  const dist = preset?.districts.find(d => zoneKey(d) === dk);
  return {
    commune: preset ? preset.name : String(communeInput).trim(),
    district: dist ? dist : String(districtInput).trim(),
    knownCommune: !!preset,
    knownDistrict: !!dist,
  };
}

/** Commune de la liste la plus proche d'une position GPS. */
export function nearestPreset<T extends { lat: number; lng: number }>(lat: number, lng: number, presets: T[]): T | null {
  let best: T | null = null; let bd = Infinity;
  for (const p of presets) {
    const dx = (p.lat - lat) * 111; const dy = (p.lng - lng) * 111 * Math.cos((lat * Math.PI) / 180);
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

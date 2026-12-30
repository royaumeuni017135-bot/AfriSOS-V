/**
 * Annuaire de la Métropole : lieux et services utiles saisis par le Fondateur (pharmacies, hôpitaux, dépanneuses…).
 * Aucune donnée inventée : la page Explorer n'affiche que ce qui est saisi ici.
 */
export type DirectoryKind = 'service' | 'hub';

export interface DirectoryCategory { id: string; label: string; icon: string; kind: DirectoryKind }

export const DIRECTORY_CATEGORIES: DirectoryCategory[] = [
  { id: 'pharmacie', label: 'Pharmacie', icon: '💊', kind: 'service' },
  { id: 'depannage', label: 'Dépanneuse / Auto', icon: '🚙', kind: 'service' },
  { id: 'serrurier', label: 'Serrurier', icon: '🔑', kind: 'service' },
  { id: 'gardiennage', label: 'Gardiennage', icon: '🛡️', kind: 'service' },
  { id: 'autre_service', label: 'Autre service', icon: '📍', kind: 'service' },
  { id: 'hopital', label: 'Hôpital / Clinique', icon: '🏥', kind: 'hub' },
  { id: 'police', label: 'Police / Gendarmerie', icon: '👮', kind: 'hub' },
  { id: 'pompiers', label: 'Sapeurs-pompiers', icon: '🚒', kind: 'hub' },
  { id: 'autre_lieu', label: 'Autre lieu stratégique', icon: '🏛️', kind: 'hub' },
];

export const categoryOf = (id: string) => DIRECTORY_CATEGORIES.find(c => c.id === id);

export interface DirectoryEntry {
  id: string;
  cityId: string;
  category: string;
  kind: DirectoryKind;
  name: string;
  description: string;
  phone: string;
  address: string;
  hours: string;
  open24h: boolean;
  onDuty: boolean;
  dutyUntil: string;
  active: boolean;
  order: number;
  /** Coordonnées GPS optionnelles, saisies à la main par le Fondateur, pour afficher la fiche sur la carte. */
  lat?: number;
  lng?: number;
  /** Commune d'Abidjan (id) quand on la connaît de source officielle (liste UNPPCI) : prime sur le calcul par la position. */
  commune?: string;
  /** Version de la photo (date d'envoi) : présent seulement si le Fondateur a ajouté une photo. */
  photoV?: string;
  updatedAt?: string;
}

const text = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

export function sanitizeDirectoryInput(raw: any): { ok: true; value: Omit<DirectoryEntry, 'id' | 'updatedAt'> } | { ok: false; error: string } {
  const cat = categoryOf(String(raw?.category || ''));
  if (!cat) return { ok: false, error: 'Choisissez une catégorie.' };
  const name = text(raw?.name, 100);
  if (name.length < 2) return { ok: false, error: 'Indiquez le nom.' };
  const cityId = text(raw?.cityId, 60).toLowerCase();
  if (!/^[a-z0-9_-]{2,60}$/.test(cityId)) return { ok: false, error: 'Choisissez la ville ou la commune.' };
  const phone = String(raw?.phone ?? '').replace(/[^0-9+ /]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (phone && phone.replace(/\D/g, '').length < 3) return { ok: false, error: 'Numéro de téléphone trop court.' };
  const dutyUntil = /^\d{4}-\d{2}-\d{2}$/.test(String(raw?.dutyUntil || '')) ? String(raw.dutyUntil) : '';
  const order = Math.min(9999, Math.max(0, Math.round(Number(raw?.order)) || 0));
  const latNum = Number(raw?.lat);
  const lngNum = Number(raw?.lng);
  const hasCoords = Number.isFinite(latNum) && Number.isFinite(lngNum) && latNum >= -90 && latNum <= 90 && lngNum >= -180 && lngNum <= 180;
  return {
    ok: true,
    value: {
      cityId, category: cat.id, kind: cat.kind, name,
      description: text(raw?.description, 240),
      phone,
      address: text(raw?.address, 160),
      hours: text(raw?.hours, 80),
      open24h: raw?.open24h === true,
      onDuty: raw?.onDuty === true,
      dutyUntil,
      active: raw?.active !== false,
      order,
      ...(hasCoords ? { lat: latNum, lng: lngNum } : {}),
    },
  };
}

/** Une pharmacie « de garde » dont la date de fin est dépassée n'est plus affichée comme telle. */
export const isOnDutyNow = (e: Pick<DirectoryEntry, 'onDuty' | 'dutyUntil'>, today: string = new Date().toISOString().slice(0, 10)) =>
  e.onDuty && (!e.dutyUntil || e.dutyUntil >= today);


/** Import en lot : une ligne par fiche, « Nom ; téléphone ; adresse » (séparateurs ; | ou tabulation). */
export function parseBulkLines(text: string): { name: string; phone: string; address: string }[] {
  return String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).slice(0, 100).map(line => {
    const parts = line.split(/[;|\t]/).map(p => p.trim());
    return { name: parts[0] || '', phone: parts[1] || '', address: parts.slice(2).join(', ') };
  }).filter(r => r.name.length >= 2);
}

export const normName = (n: string) => String(n || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');

/** Rappel Fondateur : vrai si aucune garde active, si elle finit bientôt, ou le lundi. */
export function dutyReminder(entries: Pick<DirectoryEntry, 'category' | 'active' | 'onDuty' | 'dutyUntil'>[], now: Date = new Date()): string | null {
  const today = now.toISOString().slice(0, 10);
  const tomorrow = new Date(now.getTime() + 86400000).toISOString().slice(0, 10);
  const duty = entries.filter(e => e.category === 'pharmacie' && e.active !== false && isOnDutyNow(e, today));
  if (duty.length === 0) return 'Aucune pharmacie de garde n\'est affichée aux citoyens. Mets la liste de la semaine à jour.';
  const dated = duty.filter(e => e.dutyUntil);
  if (dated.length && dated.every(e => e.dutyUntil <= tomorrow)) return 'La garde actuelle se termine bientôt. Prépare la liste de la semaine prochaine.';
  if (now.getUTCDay() === 1) return 'C\'est lundi : pense à vérifier les pharmacies de garde de la semaine.';
  return null;
}


/** Les 13 communes du District d'Abidjan : leurs fiches peuvent être saisies sous « abidjan » (liste de garde de toute la ville). */
export const ABIDJAN_COMMUNES: { id: string; name: string }[] = [
  { id: 'cocody', name: 'Cocody' }, { id: 'yopougon', name: 'Yopougon' }, { id: 'abobo', name: 'Abobo' },
  { id: 'marcory', name: 'Marcory' }, { id: 'treichville', name: 'Treichville' }, { id: 'koumassi', name: 'Koumassi' },
  { id: 'port_bouet', name: 'Port-Bouët' }, { id: 'adjame', name: 'Adjamé' }, { id: 'plateau', name: 'Plateau' },
  { id: 'attecoube', name: 'Attécoubé' }, { id: 'bingerville', name: 'Bingerville' }, { id: 'anyama', name: 'Anyama' },
  { id: 'songon', name: 'Songon' },
];
/** Centres approximatifs des communes (sert seulement à départager deux pharmacies de même nom). */
export const COMMUNE_CENTERS: Record<string, [number, number]> = {
  cocody: [5.3600, -3.9900], yopougon: [5.3400, -4.0900], abobo: [5.4200, -4.0200], marcory: [5.3000, -3.9800],
  treichville: [5.2900, -4.0000], koumassi: [5.2900, -3.9500], port_bouet: [5.2500, -3.9300], adjame: [5.3650, -4.0250],
  plateau: [5.3250, -4.0200], attecoube: [5.3400, -4.0400], bingerville: [5.3550, -3.8900], anyama: [5.4950, -4.0500], songon: [5.3200, -4.2700],
};
export const isAbidjanCommuneId = (id: string) => ABIDJAN_COMMUNES.some(c => c.id === id);

/**
 * Une fiche saisie pour « abidjan » appartient-elle à cette commune ?
 * Oui si elle cite la commune ou un de ses quartiers ; non si elle cite clairement une autre commune
 * ou si sa position est loin ; dans le doute (rien de précisé) on la garde, pour ne rien cacher à tort.
 */
export function entryFitsCommune(
  e: { cityId?: string; commune?: string; name?: string; address?: string; description?: string; lat?: number; lng?: number },
  city: { id: string; name: string; lat: number; lng: number; districts?: string[] },
): boolean {
  const km = (): number | null => {
    if (typeof e.lat !== 'number' || typeof e.lng !== 'number') return null;
    const R = 6371;
    const dLat = (e.lat - city.lat) * Math.PI / 180, dLon = (e.lng - city.lng) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(city.lat * Math.PI / 180) * Math.cos(e.lat * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };
  // Fiche rangée sous cette commune : gardée, sauf si sa position prouve qu'elle est ailleurs (erreur de saisie).
  // Commune connue de source officielle : on s'y fie.
  if (e.commune) return e.commune === city.id;
  if (e.cityId === city.id) { const d = km(); return d === null || d <= 14; }
  // Comparaison par mots entiers (« Deux Plateaux » ne correspond pas à « Plateau »).
  const words = (t: string) => ' ' + String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  const hay = words(`${e.name || ''} ${e.address || ''} ${e.description || ''}`);
  const has = (phrase: string) => { const w = words(phrase); return w.trim().length >= 3 && hay.includes(w); };
  if (has(city.name)) return true;
  if (ABIDJAN_COMMUNES.some(c => c.id !== city.id && has(c.name))) return false;
  if ((city.districts || []).some(d => d.trim().length >= 5 && has(d))) return true;
  const d = km();
  if (d !== null) return d <= 9;
  // Ni nom de commune/quartier, ni position : impossible de dire où elle est → on ne l'affiche pas ici (elle reste dans la liste d'Abidjan).
  return false;
}

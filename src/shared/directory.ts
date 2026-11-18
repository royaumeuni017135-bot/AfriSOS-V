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
    },
  };
}

/** Une pharmacie « de garde » dont la date de fin est dépassée n'est plus affichée comme telle. */
export const isOnDutyNow = (e: Pick<DirectoryEntry, 'onDuty' | 'dutyUntil'>, today: string = new Date().toISOString().slice(0, 10)) =>
  e.onDuty && (!e.dutyUntil || e.dutyUntil >= today);

import { doc, updateDoc, deleteField } from 'firebase/firestore';
import { db } from '../config/firebase';

/**
 * « Clôturer » un élément sur la carte (réservé au Fondateur par les règles Firestore).
 * L'élément n'est pas supprimé : il porte simplement la marque mapClosedAt et disparaît de la carte.
 * Le Fondateur peut le réactiver depuis le Centre d'urgence (onglet « Clôturés »).
 */
export type ClosableKind = 'incident' | 'publication';

const COLLECTION: Record<ClosableKind, string> = {
  incident: 'incidents',
  publication: 'publications'
};

export async function closeOnMap(kind: ClosableKind, id: string): Promise<{ ok: boolean; error?: string }> {
  if (!id) return { ok: false, error: 'Identifiant manquant.' };
  if (!db) return { ok: false, error: 'Base de données non disponible.' };
  try {
    await updateDoc(doc(db, COLLECTION[kind], id), { mapClosedAt: new Date().toISOString() });
    return { ok: true };
  } catch (err: any) {
    const denied = String(err?.code || '').includes('permission-denied');
    return { ok: false, error: denied ? 'Refusé : droits Fondateur manquants.' : `Impossible : ${err?.message || 'erreur inconnue'}` };
  }
}

export async function reopenOnMap(kind: ClosableKind, id: string): Promise<{ ok: boolean; error?: string }> {
  if (!id) return { ok: false, error: 'Identifiant manquant.' };
  if (!db) return { ok: false, error: 'Base de données non disponible.' };
  try {
    await updateDoc(doc(db, COLLECTION[kind], id), { mapClosedAt: deleteField() });
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: `Impossible : ${err?.message || 'erreur inconnue'}` };
  }
}

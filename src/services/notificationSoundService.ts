import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db, isFirestore } from '../config/firebase';

/**
 * Sons de notification choisis par le Fondateur.
 * - Les fichiers sont ajoutés par le Fondateur (rien n'est fourni d'office) : emplacements vides au départ.
 * - Stockés dans publicConfig/notificationSounds (lecture publique, écriture Fondateur seulement).
 * - Joués uniquement quand l'application est ouverte. Téléphone verrouillé, c'est le téléphone qui décide du son.
 */

export interface SoundSlot { id: string; label: string; hint: string }

/** Emplacements fixes. « sos » est réservé aux alertes graves ; les autres sont au choix de l'utilisateur. */
export const SOUND_SLOTS: SoundSlot[] = [
  { id: 'sos', label: 'SOS / alerte grave', hint: 'Joué pour les alertes critiques (SOS, danger). Réservé, non choisissable.' },
  { id: 'classique', label: 'Classique', hint: 'Son au choix de l\'utilisateur.' },
  { id: 'doux', label: 'Doux', hint: 'Son au choix de l\'utilisateur.' },
  { id: 'alerte', label: 'Alerte', hint: 'Son au choix de l\'utilisateur.' },
  { id: 'cloche', label: 'Cloche', hint: 'Son au choix de l\'utilisateur.' }
];

export const SELECTABLE_SOUND_IDS = SOUND_SLOTS.filter(s => s.id !== 'sos').map(s => s.id);

/** Taille maximale d'un fichier choisi (≈ 8 à 10 secondes en MP3). Le document Firestore reste sous 1 Mo. */
export const MAX_SOUND_FILE_BYTES = 110 * 1024;
const MAX_DATA_URL_LENGTH = 160000;

export function safeSoundData(v?: string): string {
  return typeof v === 'string' && /^data:audio\/(mpeg|mp3|ogg|wav|x-wav|webm|aac|mp4|x-m4a);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length < MAX_DATA_URL_LENGTH ? v : '';
}

export type SoundsMap = Record<string, string>;

const CHOICE_KEY = 'afrisos_notif_sound_choice';
let cache: SoundsMap = {};
let enabled = false;
let unsub: (() => void) | null = null;

export function getSoundChoice(): string {
  try { return localStorage.getItem(CHOICE_KEY) || 'default'; } catch { return 'default'; }
}
export function setSoundChoice(id: string): void {
  try { localStorage.setItem(CHOICE_KEY, id); } catch { /* stockage indisponible */ }
}

export function subscribeNotificationSounds(cb: (s: SoundsMap) => void): () => void {
  if (!isFirestore(db)) { cb({}); return () => {}; }
  return onSnapshot(
    doc(db, 'publicConfig', 'notificationSounds'),
    (snap) => {
      const raw = (snap.exists() ? (snap.data() as any).sounds : null) || {};
      const out: SoundsMap = {};
      for (const slot of SOUND_SLOTS) {
        const d = safeSoundData(raw[slot.id]);
        if (d) out[slot.id] = d;
      }
      cb(out);
    },
    () => cb({})
  );
}

/** Enregistre (ou vide, avec '') un seul emplacement, sans toucher aux autres. */
export async function saveNotificationSound(slotId: string, dataUrl: string): Promise<void> {
  if (!isFirestore(db)) throw new Error("La base de données n'est pas initialisée.");
  if (!SOUND_SLOTS.some(s => s.id === slotId)) throw new Error('Emplacement inconnu.');
  if (dataUrl && !safeSoundData(dataUrl)) throw new Error('Fichier son non accepté (format ou taille).');
  await setDoc(doc(db, 'publicConfig', 'notificationSounds'), {
    sounds: { [slotId]: dataUrl },
    updatedAt: new Date().toISOString()
  }, { merge: true });
}

/** Activé par l'application selon l'état du module « Sons de notification » (verrouillé pour les citoyens par défaut). */
export function setNotificationSoundsEnabled(on: boolean): void {
  enabled = on;
  if (on && !unsub) {
    unsub = subscribeNotificationSounds((s) => { cache = s; });
  } else if (!on && unsub) {
    unsub();
    unsub = null;
    cache = {};
  }
}

export function previewSound(dataUrl: string): void {
  try {
    const a = new Audio(dataUrl);
    void a.play().catch(() => {});
  } catch { /* lecture impossible */ }
}

/**
 * Joue le son personnalisé s'il existe. Renvoie true si un son a été joué (le bip intégré est alors inutile).
 * Gravité critique -> emplacement « sos » ; sinon le choix de l'utilisateur.
 */
export function playCustomNotificationSound(severity: string): boolean {
  if (!enabled) return false;
  try {
    const id = severity === 'critique' ? 'sos' : getSoundChoice();
    const data = cache[id];
    if (!data || id === 'default') return false;
    const a = new Audio(data);
    void a.play().catch(() => {});
    return true;
  } catch {
    return false;
  }
}

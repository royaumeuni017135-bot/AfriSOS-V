import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db, isFirestore } from '../config/firebase';

/**
 * Réglages de la page publique « Qui est derrière AfriSOS ».
 * Stockés dans Firestore : appSettings/about (lecture publique, écriture Fondateur uniquement par les règles).
 */
export interface AboutPageSettings {
  founderName?: string;
  founderTitle?: string;
  founderMessage?: string;
  founderPhotoUrl?: string;
  updatedAt?: string;
}

export const ABOUT_LIMITS = {
  name: 80,
  title: 80,
  message: 1200
} as const;

export const DEFAULT_ABOUT_SETTINGS: AboutPageSettings = {
  founderName: '',
  founderTitle: '',
  founderMessage: '',
  founderPhotoUrl: ''
};

export function validateAboutSettings(data: AboutPageSettings): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if ((data.founderName || '').length > ABOUT_LIMITS.name) {
    errors.push(`Le nom ne doit pas dépasser ${ABOUT_LIMITS.name} caractères.`);
  }
  if ((data.founderTitle || '').length > ABOUT_LIMITS.title) {
    errors.push(`Le titre ne doit pas dépasser ${ABOUT_LIMITS.title} caractères.`);
  }
  if ((data.founderMessage || '').length > ABOUT_LIMITS.message) {
    errors.push(`Le message ne doit pas dépasser ${ABOUT_LIMITS.message} caractères.`);
  }
  const photo = (data.founderPhotoUrl || '').trim();
  if (photo && !photo.startsWith('https://')) {
    errors.push('Le lien de la photo doit commencer par https://');
  }
  return { valid: errors.length === 0, errors };
}

export async function saveAboutSettings(settings: AboutPageSettings): Promise<void> {
  if (!isFirestore(db)) {
    throw new Error("Firestore n'est pas initialisé.");
  }
  const ref = doc(db, 'appSettings', 'about');
  await setDoc(
    ref,
    {
      founderName: (settings.founderName || '').trim(),
      founderTitle: (settings.founderTitle || '').trim(),
      founderMessage: (settings.founderMessage || '').trim(),
      founderPhotoUrl: (settings.founderPhotoUrl || '').trim(),
      updatedAt: new Date().toISOString()
    },
    { merge: true }
  );
}

export function subscribeToAboutSettings(
  callback: (settings: AboutPageSettings | null) => void
): () => void {
  if (!isFirestore(db)) {
    callback(null);
    return () => {};
  }
  const ref = doc(db, 'appSettings', 'about');
  return onSnapshot(
    ref,
    (snapshot) => {
      callback(snapshot.exists() ? (snapshot.data() as AboutPageSettings) : null);
    },
    (error) => {
      console.warn('[AboutPage] Erreur écoute temps réel:', error);
      callback(null);
    }
  );
}

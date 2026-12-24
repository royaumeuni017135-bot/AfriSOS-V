import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db, isFirestore } from '../config/firebase';

/**
 * Réglages de la page publique « Qui est derrière AfriSOS ».
 * Stockés dans Firestore : appSettings/about (lecture publique, écriture Fondateur uniquement par les règles).
 */
export type AboutPhotoShape = 'circle' | 'rounded' | 'square' | 'wide';
export type AboutPhotoSize = 'small' | 'medium' | 'large' | 'xlarge' | 'full';
export type AboutPhotoLayout = 'centered' | 'side';

/** Présentation de la photo : choisie librement par le Fondateur. */
export interface AboutPhotoStyle {
  shape: AboutPhotoShape;   // cercle, carré arrondi, grand carré, large (16/9)
  size: AboutPhotoSize;     // petit → pleine largeur
  zoom: number;             // 1 à 3
  posX: number;             // 0 à 100 (point de la photo mis au centre)
  posY: number;             // 0 à 100
  border: boolean;          // liseré doré
  layout: AboutPhotoLayout; // photo au-dessus du texte, ou à côté
}

export const DEFAULT_PHOTO_STYLE: AboutPhotoStyle = {
  shape: 'circle',
  size: 'medium',
  zoom: 1,
  posX: 50,
  posY: 50,
  border: true,
  layout: 'centered'
};

export const PHOTO_SIZE_PX: Record<AboutPhotoSize, number> = {
  small: 96,
  medium: 144,
  large: 208,
  xlarge: 288,
  full: 0
};

const SHAPES: AboutPhotoShape[] = ['circle', 'rounded', 'square', 'wide'];
const SIZES: AboutPhotoSize[] = ['small', 'medium', 'large', 'xlarge', 'full'];
const LAYOUTS: AboutPhotoLayout[] = ['centered', 'side'];

/** Remet une présentation reçue de Firestore dans des valeurs sûres. */
export function normalizePhotoStyle(raw: Partial<AboutPhotoStyle> | null | undefined): AboutPhotoStyle {
  const r = raw || {};
  const num = (v: unknown, min: number, max: number, fallback: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };
  return {
    shape: SHAPES.includes(r.shape as AboutPhotoShape) ? (r.shape as AboutPhotoShape) : DEFAULT_PHOTO_STYLE.shape,
    size: SIZES.includes(r.size as AboutPhotoSize) ? (r.size as AboutPhotoSize) : DEFAULT_PHOTO_STYLE.size,
    zoom: num(r.zoom, 1, 3, DEFAULT_PHOTO_STYLE.zoom),
    posX: num(r.posX, 0, 100, DEFAULT_PHOTO_STYLE.posX),
    posY: num(r.posY, 0, 100, DEFAULT_PHOTO_STYLE.posY),
    border: typeof r.border === 'boolean' ? r.border : DEFAULT_PHOTO_STYLE.border,
    layout: LAYOUTS.includes(r.layout as AboutPhotoLayout) ? (r.layout as AboutPhotoLayout) : DEFAULT_PHOTO_STYLE.layout
  };
}

export interface AboutPageSettings {
  founderName?: string;
  founderTitle?: string;
  founderMessage?: string;
  founderPhotoUrl?: string;
  photoStyle?: Partial<AboutPhotoStyle>;
  /** Sous-éléments de la page : tous éteints par défaut, le Fondateur les active un par un. */
  showEmergency?: boolean;
  /** Une ligne par numéro, au format « Libellé : numéro ». Vide = numéros par défaut. */
  emergencyNumbers?: string;
  showShare?: boolean;
  showReport?: boolean;
  showVersion?: boolean;
  updatedAt?: string;
}

export interface EmergencyNumber { label: string; number: string }

export const DEFAULT_EMERGENCY_NUMBERS_TEXT = 'Police secours : 110\nPompiers : 180\nSAMU : 185';

/** Transforme le texte du Fondateur en liste sûre (6 numéros max, chiffres, +, espaces uniquement). */
export function parseEmergencyNumbers(text?: string): EmergencyNumber[] {
  const src = (text || '').trim() ? (text as string) : DEFAULT_EMERGENCY_NUMBERS_TEXT;
  const out: EmergencyNumber[] = [];
  for (const line of src.split('\n')) {
    const i = line.lastIndexOf(':');
    if (i < 1) continue;
    const label = line.slice(0, i).trim().slice(0, 40);
    const number = line.slice(i + 1).trim();
    if (!label || !/^\+?[0-9 ]{2,20}$/.test(number)) continue;
    out.push({ label, number });
    if (out.length >= 6) break;
  }
  return out;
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
    throw new Error("La base de données n'est pas initialisée.");
  }
  const ref = doc(db, 'appSettings', 'about');
  await setDoc(
    ref,
    {
      founderName: (settings.founderName || '').trim(),
      founderTitle: (settings.founderTitle || '').trim(),
      founderMessage: (settings.founderMessage || '').trim(),
      founderPhotoUrl: (settings.founderPhotoUrl || '').trim(),
      photoStyle: normalizePhotoStyle(settings.photoStyle),
      showEmergency: settings.showEmergency === true,
      emergencyNumbers: (settings.emergencyNumbers || '').trim().slice(0, 400),
      showShare: settings.showShare === true,
      showReport: settings.showReport === true,
      showVersion: settings.showVersion === true,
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

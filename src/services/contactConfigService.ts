import { doc, onSnapshot, setDoc, getDoc } from 'firebase/firestore';
import { db, isFirestore } from '../config/firebase';

export type AvailabilityMode = 'ONLINE' | 'REPLY_WITHIN_24H' | 'OFFLINE';

export interface AppContactSettings {
  email?: string;
  phone?: string;
  whatsapp?: string;
  whatsappMessage?: string;
  whatsappGroupUrl?: string;
  supportHours?: string;
  availabilityMode?: AvailabilityMode;
  facebookUrl?: string;
  tiktokUrl?: string;
  // Page « Qui est derrière AfriSOS » (facultatif, affiché seulement si renseigné)
  aboutFounderName?: string;
  aboutFounderTitle?: string;
  aboutFounderMessage?: string;
  updatedAt?: string;
}

export const DEFAULT_CONTACT_SETTINGS: AppContactSettings = {
  email: '',
  phone: '',
  whatsapp: '',
  whatsappMessage: '',
  whatsappGroupUrl: '',
  supportHours: '',
  availabilityMode: 'ONLINE',
  facebookUrl: '',
  tiktokUrl: '',
  aboutFounderName: '',
  aboutFounderTitle: '',
  aboutFounderMessage: ''
};

export function getWhatsAppLink(whatsapp?: string, message?: string): string {
  if (!whatsapp || !whatsapp.trim()) return '';
  const digits = whatsapp.replace(/\D/g, '');
  if (!digits) return '';
  let url = `https://wa.me/${digits}`;
  if (message && message.trim()) {
    url += `?text=${encodeURIComponent(message.trim())}`;
  }
  return url;
}

/**
 * Valide les champs de contact selon les règles :
 * - Email valide ou vide
 * - Téléphone débutant par +225 ou vide
 * - WhatsApp débutant par +225 ou vide
 * - Liens commençant par https:// ou vide
 */
export function validateContactSettings(data: AppContactSettings): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (data.email && data.email.trim()) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(data.email.trim())) {
      errors.push("L'adresse email n'est pas valide.");
    }
  }

  if (data.phone && data.phone.trim()) {
    const cleanPhone = data.phone.trim();
    if (!cleanPhone.startsWith('+225')) {
      errors.push("Le numéro de téléphone doit commencer par l'indicatif +225.");
    }
  }

  if (data.whatsapp && data.whatsapp.trim()) {
    const cleanWa = data.whatsapp.trim();
    if (!cleanWa.startsWith('+225')) {
      errors.push("Le numéro WhatsApp doit commencer par l'indicatif +225.");
    }
  }

  if (data.whatsappGroupUrl && data.whatsappGroupUrl.trim()) {
    if (!data.whatsappGroupUrl.trim().startsWith('https://')) {
      errors.push("Le lien du groupe WhatsApp doit impérativement commencer par https://");
    }
  }

  if (data.facebookUrl && data.facebookUrl.trim()) {
    if (!data.facebookUrl.trim().startsWith('https://')) {
      errors.push("Le lien Facebook doit impérativement commencer par https://");
    }
  }

  if (data.tiktokUrl && data.tiktokUrl.trim()) {
    if (!data.tiktokUrl.trim().startsWith('https://')) {
      errors.push("Le lien TikTok doit impérativement commencer par https://");
    }
  }

  if (data.aboutFounderName && data.aboutFounderName.length > 80) {
    errors.push("Le nom affiché sur la page « Qui est derrière AfriSOS » ne doit pas dépasser 80 caractères.");
  }
  if (data.aboutFounderTitle && data.aboutFounderTitle.length > 80) {
    errors.push("Le titre affiché sur la page « Qui est derrière AfriSOS » ne doit pas dépasser 80 caractères.");
  }
  if (data.aboutFounderMessage && data.aboutFounderMessage.length > 1200) {
    errors.push("Le message du fondateur ne doit pas dépasser 1200 caractères.");
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Sauvegarde les paramètres de contact dans Firestore (appSettings/contact)
 */
export async function saveContactSettings(settings: Partial<AppContactSettings>): Promise<void> {
  if (!isFirestore(db)) {
    throw new Error("Firestore n'est pas initialisé.");
  }
  const ref = doc(db, 'appSettings', 'contact');
  await setDoc(ref, {
    ...settings,
    updatedAt: new Date().toISOString()
  }, { merge: true });
}

/**
 * Récupère ponctuellement les paramètres de contact
 */
export async function getContactSettings(): Promise<AppContactSettings | null> {
  if (!isFirestore(db)) return null;
  try {
    const ref = doc(db, 'appSettings', 'contact');
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as AppContactSettings;
    }
    return null;
  } catch (e) {
    console.warn('[ContactConfig] Erreur lecture contact:', e);
    return null;
  }
}

/**
 * Écoute en temps réel appSettings/contact
 */
export function subscribeToContactSettings(
  callback: (settings: AppContactSettings | null) => void
): () => void {
  if (!isFirestore(db)) {
    callback(null);
    return () => {};
  }
  const ref = doc(db, 'appSettings', 'contact');
  const unsubscribe = onSnapshot(
    ref,
    (snapshot) => {
      if (snapshot.exists()) {
        callback(snapshot.data() as AppContactSettings);
      } else {
        callback(null);
      }
    },
    (error) => {
      console.warn('[ContactConfig] Erreur écoute temps réel contact:', error);
      callback(null);
    }
  );

  return unsubscribe;
}

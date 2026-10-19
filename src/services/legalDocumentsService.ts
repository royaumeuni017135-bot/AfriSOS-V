import { doc, getDoc, setDoc, onSnapshot, collection, getDocs, orderBy, query } from 'firebase/firestore';
import { db, isFirestore } from '../config/firebase';
import { isSupremeFounder } from '../config/founder';

export interface LegalDocument {
  title: string;
  content: string; // texte brut avec titres simples
  version: number;
  published: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface LegalDocumentVersion extends LegalDocument {
  versionId: string;
}

export const DEFAULT_PRIVACY_CONTENT: LegalDocument = {
  title: "Politique de Confidentialité — AfriSOS",
  content: `# 1. Introduction\nBienvenue sur AfriSOS. La protection de vos données personnelles est notre priorité absolue.\n\n# 2. Collecte des Données\nNous collectons uniquement les informations nécessaires au fonctionnement du service (profil, contacts de secours, signalements).\n\n# 3. Utilisation des Données\nVos données sont utilisées pour la sécurité publique et la mise en relation d'urgence.\n\n# 4. Contact\nPour toute question, contactez-nous à {{EMAIL}} ou via WhatsApp au {{WHATSAPP}}.`,
  version: 1,
  published: true,
  updatedAt: new Date().toISOString(),
  updatedBy: 'Fondateur'
};

export const DEFAULT_TERMS_CONTENT: LegalDocument = {
  title: "Conditions Générales d'Utilisation — AfriSOS",
  content: `# 1. Objet\nLes présentes conditions régissent l'utilisation de la plateforme AfriSOS.\n\n# 2. Acceptation\nL'utilisation de l'application implique l'acceptation sans réserve de ces conditions.\n\n# 3. Engagements\nL'utilisateur s'engage à utiliser les services de manière responsable et conforme aux lois.\n\n# 4. Support\nRetrouvez nos actualités sur notre page Facebook: {{FACEBOOK}} ou écrivez à {{EMAIL}}.`,
  version: 1,
  published: true,
  updatedAt: new Date().toISOString(),
  updatedBy: 'Fondateur'
};

export async function getLegalDocument(docId: 'privacy' | 'terms'): Promise<LegalDocument> {
  if (!isFirestore(db)) {
    return docId === 'privacy' ? DEFAULT_PRIVACY_CONTENT : DEFAULT_TERMS_CONTENT;
  }
  try {
    const ref = doc(db, 'legalDocuments', docId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as LegalDocument;
    } else {
      const def = docId === 'privacy' ? DEFAULT_PRIVACY_CONTENT : DEFAULT_TERMS_CONTENT;
      if (isSupremeFounder()) {
        await setDoc(ref, def).catch(() => {});
      }
      return def;
    }
  } catch (e) {
    console.warn(`[LegalDocs] Erreur lecture ${docId}:`, e);
    return docId === 'privacy' ? DEFAULT_PRIVACY_CONTENT : DEFAULT_TERMS_CONTENT;
  }
}

export async function publishLegalDocument(
  docId: 'privacy' | 'terms',
  title: string,
  content: string,
  authorName: string = 'Fondateur'
): Promise<number> {
  if (!isFirestore(db)) {
    throw new Error("Firestore n'est pas initialisé.");
  }
  const ref = doc(db, 'legalDocuments', docId);
  const snap = await getDoc(ref);
  let currentVersion = 0;
  if (snap.exists()) {
    const data = snap.data() as LegalDocument;
    currentVersion = data.version || 0;
  }
  const newVersion = currentVersion + 1;
  const now = new Date().toISOString();

  const docData: LegalDocument = {
    title: title.trim(),
    content: content.trim(),
    version: newVersion,
    published: true,
    updatedAt: now,
    updatedBy: authorName
  };

  await setDoc(ref, docData);

  const versionRef = doc(db, 'legalDocuments', docId, 'versions', String(newVersion));
  await setDoc(versionRef, {
    ...docData,
    versionId: String(newVersion)
  });

  return newVersion;
}

export async function getLegalDocumentVersions(docId: 'privacy' | 'terms'): Promise<LegalDocumentVersion[]> {
  if (!isFirestore(db)) return [];
  try {
    const versionsRef = collection(db, 'legalDocuments', docId, 'versions');
    const q = query(versionsRef, orderBy('version', 'desc'));
    const snap = await getDocs(q);
    const list: LegalDocumentVersion[] = [];
    snap.forEach((d) => {
      list.push({ ...(d.data() as LegalDocument), versionId: d.id });
    });
    return list;
  } catch (e) {
    console.warn(`[LegalDocs] Erreur versions ${docId}:`, e);
    return [];
  }
}

export async function getPublishedLegalDocument(docId: 'privacy' | 'terms'): Promise<LegalDocument | null> {
  if (!isFirestore(db)) return null;
  try {
    const ref = doc(db, 'legalDocuments', docId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      return null;
    }
    const data = snap.data() as LegalDocument;
    if (data.published !== true) {
      return null;
    }
    return data;
  } catch (e) {
    console.warn(`[LegalDocs] Erreur lecture document publié ${docId}:`, e);
    return null;
  }
}

export async function acceptLegalConsent(currentUser: any): Promise<void> {
  if (!currentUser) return;
  const token = await currentUser.getIdToken();
  const res = await fetch('/api/consent', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    }
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const error: any = new Error(err.error || `Erreur consentement (${res.status})`);
    error.status = res.status;
    console.error('[LegalConsent] Erreur enregistrement consentement:', err);
    throw error;
  }
  console.log('[LegalConsent] Consentement enregistré avec succès.');
}

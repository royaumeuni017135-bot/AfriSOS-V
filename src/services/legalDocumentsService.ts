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

export type LegalDocId = 'privacy' | 'terms' | 'coins';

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

export const DEFAULT_COINS_CONTENT: LegalDocument = {
  title: "Conditions des pièces AfriSOS",
  content: `# Article 1 — Objet
Les présentes conditions régissent l'acquisition, la détention et l'utilisation des pièces virtuelles AfriSOS (ci-après « Pièces ») au sein de la plateforme AfriSOS.

# Article 2 — Nature des Pièces
Les Pièces sont des unités de compte virtuelles d'usage strictly interne. Elles ne constituent ni une monnaie légale, ni de la monnaie électronique, ni un actif financier, et ne possèdent aucune valeur monétaire intrinsèque en dehors de l'application.

# Article 3 — Inconvertibilité et Absence de Remboursement
Les Pièces acquises ou attribuées sont strictement non convertibles en espèces, non remboursables, non transférables entre utilisateurs, et non échangeables contre des valeurs fiduciaires ou réelles.

# Article 4 — Modes d'Acquisition
Les Pièces peuvent être acquises par achat via les canaux de paiement officiellement intégrés (Mobile Money, cartes bancaires agréées) ou attribuées gratuitement par la gouvernance dans le cadre de programmes de récompense ou de contribution citoyenne.

# Article 5 — Tarification et Révision
La grille tarifaire des recharges en Pièces est fixée souverainement par la gouvernance d'AfriSOS et peut être révisée à tout moment sans préavis rétroactif. Les transactions effectuées sont fermes et définitives.

# Article 6 — Utilisation des Pièces
Les Pièces permettent de débloquer ou d'activer des fonctionnalités optionnelles, cosmétiques ou d'assistance avancée (badges, personnalisations, modules prioritaires). Elles ne confèrent aucun droit de propriété intellectuelle ni aucun privilège sur la gouvernance.

# Article 7 — Péremption et Inactivité
Les Pièces demeurent valides tant que le compte utilisateur est actif. En cas d'inactivité prolongée du compte supérieure à 24 mois consécutifs, la gouvernance se réserve le droit de procéder à l'annulation des Pièces non utilisées sans compensation.

# Article 8 — Clôture ou Suppression de Compte
En cas de résiliation, de suppression de compte à l'initiative de l'utilisateur ou de suspension disciplinaire pour manquement aux règles de la communauté, l'intégralité du solde de Pièces est définitivement perdue sans aucun remboursement ni dédommagement.

# Article 9 — Lutte contre la Fraude et la Falsification
Toute tentative de manipulation, de falsification de solde, d'exploitation de vulnérabilité technique ou d'achat frauduleux entraînera la suspension immédiate du compte et d'éventuelles poursuites judiciaires.

# Article 10 — Indisponibilité et Maintenance
AfriSOS s'efforce d'assurer la disponibilité continue du service de pièces. Cependant, aucune responsabilité ne saurait être engagée en cas d'interruption temporaire pour maintenance, mise à jour ou cas de force majeure.

# Article 11 — Droit Applicable et Juridiction
Les présentes conditions sont soumises au droit en vigueur. Tout litige relatif à l'interprétation ou à l'exécution des présentes relèvera de la compétence exclusive des juridictions compétentes du siège social.

# Article 12 — Modification des Conditions
La gouvernance d'AfriSOS se réserve le droit de modifier les présentes conditions à tout moment. La version mise à jour est rendue consultable dès sa publication dans l'espace réglementaire de l'application.`,
  version: 1,
  published: false,
  updatedAt: new Date().toISOString(),
  updatedBy: 'Fondateur'
};

export async function getLegalDocument(docId: LegalDocId): Promise<LegalDocument> {
  if (!isFirestore(db)) {
    if (docId === 'privacy') return DEFAULT_PRIVACY_CONTENT;
    if (docId === 'terms') return DEFAULT_TERMS_CONTENT;
    return DEFAULT_COINS_CONTENT;
  }
  try {
    const ref = doc(db, 'legalDocuments', docId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as LegalDocument;
    } else {
      let def = DEFAULT_PRIVACY_CONTENT;
      if (docId === 'terms') def = DEFAULT_TERMS_CONTENT;
      if (docId === 'coins') def = DEFAULT_COINS_CONTENT;
      if (isSupremeFounder()) {
        await setDoc(ref, def).catch(() => {});
      }
      return def;
    }
  } catch (e) {
    console.warn(`[LegalDocs] Erreur lecture ${docId}:`, e);
    if (docId === 'privacy') return DEFAULT_PRIVACY_CONTENT;
    if (docId === 'terms') return DEFAULT_TERMS_CONTENT;
    return DEFAULT_COINS_CONTENT;
  }
}

export async function publishLegalDocument(
  docId: LegalDocId,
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

export async function getLegalDocumentVersions(docId: LegalDocId): Promise<LegalDocumentVersion[]> {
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

export async function getPublishedLegalDocument(docId: LegalDocId): Promise<LegalDocument | null> {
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

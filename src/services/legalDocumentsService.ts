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
  content: `# 1. Qui sommes-nous
AfriSOS est une application de sécurité citoyenne en Côte d'Ivoire : elle permet de signaler des incidents, de déclencher un SOS, de suivre l'actualité de sa zone et de protéger ses proches. Cette politique explique quelles informations nous utilisons, pourquoi, et quels sont vos droits. Elle respecte la loi ivoirienne n° 2013-450 du 19 juin 2013 relative à la protection des données à caractère personnel.

# 2. Les informations que nous utilisons
## Votre compte
- Votre adresse e-mail et votre mot de passe (le mot de passe est géré par un service d'authentification sécurisé : AfriSOS ne peut jamais le lire).
- Si vous vous connectez avec Google : votre nom et votre photo de profil fournis par Google.
- Votre pseudonyme public, votre avatar, votre ville et votre courte présentation (bio).
- Votre numéro de téléphone, uniquement si vous choisissez de le lier à votre compte. Il n'est pas gardé en clair : nous conservons seulement une empreinte non réversible et les 3 derniers chiffres.
## Ce que vous faites dans l'application
- Vos signalements, publications, commentaires, votes et confirmations.
- Vos lieux surveillés, vos trajets protégés, vos contacts de confiance et vos cercles famille.
- Vos messages avec Raphaël, l'assistant d'AfriSOS.
- Vos jetons, vos achats et vos demandes de recharge.
## Votre position
- Elle est utilisée seulement quand vous utilisez une fonction qui en a besoin : la carte, un signalement, un SOS, un trajet protégé, un lieu surveillé ou le partage de position.
- Un lien de partage de position expire automatiquement après quelques heures. Une invitation à un contact de confiance expire au bout de 48 heures.
- Vous pouvez refuser l'accès à la position dans les réglages de votre téléphone. Certaines fonctions ne marcheront alors plus.
## Photos, vidéos et sons
Les médias que vous ajoutez à un signalement ou une publication sont enregistrés sur un service de stockage sécurisé.

# 3. Pourquoi nous les utilisons
- Faire fonctionner l'application : connexion, carte, signalements, SOS, notifications.
- Prévenir les personnes concernées : vos contacts de confiance en cas de SOS, les personnes qui surveillent un lieu proche d'un incident.
- Protéger la communauté : lutter contre les faux signalements, les abus et la fraude, grâce à un score de confiance et à la modération.
- Répondre à vos demandes : assistance, achats de jetons, vérification des prestataires et des Sentinelles.
- Respecter la loi et nos obligations comptables.
Nous ne vendons pas vos données et nous ne faisons pas de publicité ciblée avec elles.

# 4. Ce que les autres voient de vous
Dans l'espace public (publications, commentaires, signalements), vous apparaissez sous votre pseudonyme et votre avatar. Votre nom réel et votre adresse e-mail ne sont pas montrés aux autres citoyens. Les équipes d'AfriSOS peuvent consulter les informations nécessaires pour modérer, protéger la communauté et répondre à une urgence.

# 5. L'assistant Raphaël (intelligence artificielle)
Quand vous parlez à Raphaël, vos messages sont envoyés à un service d'intelligence artificielle pour produire une réponse. Si vous êtes connecté, votre conversation est enregistrée pour vous la retrouver sur vos appareils : elle n'est lisible que par vous. N'écrivez pas d'informations très sensibles (mot de passe, numéro de carte). Raphaël peut se tromper : vérifiez toujours ses conseils, surtout en cas d'urgence.

# 6. Qui reçoit des informations (services techniques)
AfriSOS fait appel à des prestataires techniques, uniquement pour faire marcher l'application :
- Des services d'authentification, de base de données et d'hébergement sécurisés.
- Un service de stockage sécurisé (photos, vidéos et sons).
- Un service d'intelligence artificielle (assistant Raphaël).
- Des services d'envoi d'e-mails et de SMS (messages de sécurité et d'information, quand cette fonction est activée).
- Des services de cartographie, d'adresses, d'itinéraires et de météo : ils reçoivent les coordonnées nécessaires à la carte demandée.
- Un service de génération d'avatars.
- Les services de notification de votre navigateur ou de votre téléphone (notifications push).
Ces prestataires ne reçoivent que ce qui est utile à leur service. Certains sont situés hors de Côte d'Ivoire. Nous ne communiquons vos informations à une autorité que si la loi nous y oblige.

# 7. Combien de temps nous gardons vos informations
- Votre compte et vos données privées sont gardés tant que votre compte existe.
- Quand vous demandez la suppression : le compte est bloqué tout de suite, et reste récupérable pendant 30 jours. Passé ce délai, votre profil, votre compte de connexion et vos données privées (portefeuille de jetons, discussions avec Raphaël, lieux et trajets enregistrés) sont effacés définitivement.
- Vos publications et signalements déjà publiés peuvent rester visibles sous votre pseudonyme. Supprimez-les vous-même avant de supprimer votre compte si vous ne voulez pas qu'ils restent.
- Les justificatifs envoyés pour vérifier un prestataire ou un Sentinelle sont conservés le temps de la vérification, puis supprimés automatiquement.
- Les photos d'une fiche de personne disparue sont supprimées 30 jours après que la personne a été retrouvée ou la fiche archivée.
- Journal de sécurité : après la suppression d'un compte, nous gardons pendant 12 mois un minimum d'informations pour protéger les autres citoyens : votre pseudonyme, l'historique de vos alertes SOS et signalements, les sanctions prises avec leurs motifs, et une empreinte non réversible de votre e-mail pour empêcher le retour d'un compte banni. Ces informations ne sont ni vendues ni utilisées pour de la publicité.
- Nous pouvons garder plus longtemps les informations dont la loi exige la conservation (comptabilité, paiements, lutte contre la fraude).

# 8. Vos droits
Vous pouvez à tout moment : consulter et corriger vos informations dans votre profil ; demander la suppression de votre compte ; vous opposer à certains usages ; retirer votre accord ; demander une copie des informations vous concernant. Écrivez-nous à {{EMAIL}} ou sur WhatsApp au {{WHATSAPP}} : nous répondons dès que possible. Si vous pensez que vos droits ne sont pas respectés, vous pouvez saisir l'ARTCI, l'autorité ivoirienne de protection des données personnelles.

# 9. Sécurité
Les échanges sont chiffrés. Les accès aux données sont limités, et les opérations sensibles passent par notre serveur. Aucun système n'est parfait : gardez votre mot de passe secret et déconnectez-vous d'un appareil partagé.

# 10. Enfants et adolescents
AfriSOS est réservé aux personnes de 16 ans et plus. À la première connexion, nous vous demandons votre année de naissance ; nous ne gardons que cette année et la date de votre confirmation. Si vous avez entre 16 et 18 ans, utilisez l'application avec l'accord d'un parent ou d'un tuteur. Les données sur une personne mineure (par exemple une fiche de personne disparue ou un cercle famille) doivent être saisies par son parent ou son représentant légal.

# 11. Cookies et stockage sur votre appareil
L'application enregistre sur votre appareil de petites informations techniques (session de connexion, préférences, thème clair ou sombre, lieux et notifications récentes) pour fonctionner plus vite et hors connexion. Nous ne les utilisons pas pour vous suivre à des fins publicitaires.

# 12. Modifications et contact
Si nous changeons cette politique de façon importante, nous vous demanderons de la relire et de l'accepter à nouveau. Une question ? Contactez-nous à {{EMAIL}}, sur WhatsApp au {{WHATSAPP}} ou sur Facebook : {{FACEBOOK}}.`,
  version: 1,
  published: true,
  updatedAt: new Date().toISOString(),
  updatedBy: 'Fondateur'
};

export const DEFAULT_TERMS_CONTENT: LegalDocument = {
  title: "Conditions Générales d'Utilisation — AfriSOS",
  content: `# 1. Objet
Ces conditions encadrent l'utilisation de l'application AfriSOS, une plateforme de sécurité citoyenne en Côte d'Ivoire : signalements d'incidents, SOS, alertes, carte, protection des proches, assistant Raphaël, services et boutique de jetons. En créant un compte ou en utilisant l'application, vous les acceptez.

# 2. AfriSOS ne remplace pas les secours
AfriSOS est un outil d'aide et d'information. Il ne remplace ni la police, ni la gendarmerie, ni les sapeurs-pompiers, ni le SAMU. En cas de danger immédiat, contactez d'abord les services officiels d'urgence. Nous ne garantissons pas qu'un signalement ou un SOS sera vu, vérifié ou suivi d'une intervention. Les informations de la communauté peuvent être fausses ou incomplètes : restez prudent.

# 3. Votre compte
- Vous devez donner des informations exactes et garder votre mot de passe secret.
- Un compte est personnel : ne le prêtez pas et ne vous faites pas passer pour quelqu'un d'autre.
- Vous êtes responsable de ce qui est fait avec votre compte.
- AfriSOS est réservé aux personnes de 16 ans et plus. Entre 16 et 18 ans, utilisez l'application avec l'accord d'un parent ou d'un tuteur.
- Vous pouvez supprimer votre compte à tout moment depuis votre profil (voir la Politique de confidentialité).

# 4. Votre pseudonyme et votre bio
Vous apparaissez aux autres sous un pseudonyme. Il est interdit de choisir un pseudonyme ou d'écrire une bio qui imite l'équipe AfriSOS ou une autorité (par exemple « fondateur », « administrateur », « modérateur », « officiel », « équipe AfriSOS »), ou qui est injurieux, haineux ou trompeur. Ces mots sont réservés et peuvent être refusés automatiquement.

# 5. Règles de la communauté
Il est interdit de :
- publier un faux signalement, un faux SOS ou une fausse alerte, ou de les répéter pour nuire ou pour tester ;
- publier des insultes, des menaces, des propos haineux, discriminatoires ou diffamatoires ;
- publier des images choquantes, à caractère sexuel, ou des photos de personnes sans leur accord, en particulier des enfants ;
- dévoiler la vie privée de quelqu'un (adresse, numéro de téléphone, documents) ;
- faire de la publicité non autorisée, du spam, des arnaques ou proposer des produits illégaux ;
- essayer de pirater, de contourner la sécurité ou de fausser votre solde, vos votes ou votre score de confiance ;
- utiliser plusieurs comptes pour tromper la communauté.

# 6. Votre contenu
Vous restez propriétaire de ce que vous publiez. En le publiant, vous autorisez AfriSOS à l'afficher dans l'application et à l'envoyer aux personnes concernées par une alerte, sans limite de lieu, pour la durée de votre publication. Vous garantissez avoir le droit de publier ces contenus. Vous pouvez supprimer vos propres publications à tout moment.

# 7. Modération et sanctions
Le score de confiance, les signalements de la communauté et l'équipe de modération servent à garder l'application fiable. AfriSOS peut masquer ou supprimer un contenu, limiter une fonction, suspendre ou fermer un compte qui ne respecte pas ces règles, avec ou sans avertissement selon la gravité. En cas de fraude ou de faux SOS répétés, AfriSOS peut saisir les autorités.

# 8. Sentinelles et prestataires
Les Sentinelles sont des citoyens volontaires : elles ne sont pas des agents de l'État ni des employés d'AfriSOS. Les prestataires référencés sont des professionnels indépendants : AfriSOS les met en relation avec vous mais n'est pas partie au contrat entre vous et eux. Vérifiez les informations avant de payer ou de vous engager.

# 9. Jetons et achats
Certaines fonctions optionnelles (avatars, numéros de Sentinelle, abonnements…) s'obtiennent avec des jetons ou par abonnement. Leurs règles figurent dans les Conditions des jetons. Les recharges se font par Mobile Money et sont validées par AfriSOS.

# 10. Disponibilité du service
Nous faisons notre possible pour que l'application fonctionne en continu, mais elle peut être interrompue (maintenance, panne de réseau, de téléphone ou d'un fournisseur). Certaines fonctions dépendent de la qualité du réseau et de la position de votre téléphone. AfriSOS peut faire évoluer, suspendre ou arrêter une fonction.

# 11. Responsabilité
AfriSOS n'est pas responsable du contenu publié par les utilisateurs, ni des décisions que vous prenez en vous appuyant sur une information, une alerte ou une réponse de Raphaël. Rien dans ces conditions n'exclut une responsabilité que la loi ne permet pas d'exclure.

# 12. Données personnelles
Nos pratiques sont décrites dans la Politique de confidentialité, qui fait partie de ces conditions.

# 13. Modification des conditions
Nous pouvons modifier ces conditions. Pour les changements importants, nous vous demandons de les relire et de les accepter à nouveau. Continuer à utiliser l'application après une modification vaut acceptation de la nouvelle version.

# 14. Loi applicable
Ces conditions sont soumises au droit ivoirien. En cas de désaccord, contactez-nous d'abord pour trouver une solution amiable ; à défaut, les tribunaux ivoiriens compétents seront saisis.

# 15. Contact
Écrivez-nous à {{EMAIL}}, sur WhatsApp au {{WHATSAPP}} ou sur notre page Facebook : {{FACEBOOK}}.`,
  version: 1,
  published: true,
  updatedAt: new Date().toISOString(),
  updatedBy: 'Fondateur'
};

export const DEFAULT_COINS_CONTENT: LegalDocument = {
  title: "Conditions des jetons AfriSOS",
  content: `# Article 1 — Objet
Les présentes conditions régissent l'acquisition, la détention et l'utilisation des jetons virtuels AfriSOS (ci-après « Jetons ») au sein de la plateforme AfriSOS.

# Article 2 — Nature des Jetons
Les Jetons sont des unités de compte virtuelles d'usage strictement interne. Elles ne constituent ni une monnaie légale, ni de la monnaie électronique, ni un actif financier, et ne possèdent aucune valeur monétaire intrinsèque en dehors de l'application.

# Article 3 — Inconvertibilité et Absence de Remboursement
Les Jetons acquises ou attribuées sont strictement non convertibles en espèces, non remboursables, non transférables entre utilisateurs, et non échangeables contre des valeurs fiduciaires ou réelles.

# Article 4 — Modes d'Acquisition
Les Jetons peuvent être acquises par achat via les canaux de paiement officiellement intégrés (Mobile Money : Wave, Orange Money, MTN MoMo, Moov Money, ou tout autre moyen indiqué dans l'application). Chaque recharge est vérifiée puis validée par AfriSOS avant que les Jetons soient crédités ou attribuées gratuitement par la gouvernance dans le cadre de programmes de récompense ou de contribution citoyenne.

# Article 5 — Tarification et Révision
La grille tarifaire des recharges en Jetons est fixée souverainement par la gouvernance d'AfriSOS et peut être révisée à tout moment sans préavis rétroactif. Le prix est affiché avant toute validation. Une recharge validée est ferme et définitive ; en cas d'erreur ou de double paiement avéré, contactez-nous pour la corriger.

# Article 6 — Utilisation des Jetons
Les Jetons permettent de débloquer ou d'activer des fonctionnalités optionnelles ou cosmétiques (avatars, numéros de Sentinelle, personnalisations, services avancés). Elles ne confèrent aucun droit de propriété intellectuelle ni aucun privilège sur la gouvernance.

# Article 7 — Péremption et Inactivité
Les Jetons demeurent valides tant que le compte utilisateur est actif. En cas d'inactivité prolongée du compte supérieure à 24 mois consécutifs, la gouvernance se réserve le droit de procéder à l'annulation des Jetons non utilisées sans compensation.

# Article 8 — Clôture ou Suppression de Compte
Si vous supprimez votre compte, votre solde de Jetons est effacé avec votre portefeuille à l'issue du délai de 30 jours de récupération, sans remboursement. Vous pouvez récupérer votre compte, et donc votre solde, pendant ce délai. En cas de suspension pour manquement aux règles de la communauté, le solde peut être gelé ou perdu sans remboursement.

# Article 9 — Lutte contre la Fraude et la Falsification
Toute tentative de manipulation, de falsification de solde, d'exploitation de vulnérabilité technique ou d'achat frauduleux entraînera la suspension immédiate du compte et d'éventuelles poursuites judiciaires.

# Article 10 — Indisponibilité et Maintenance
AfriSOS s'efforce d'assurer la disponibilité continue du service de jetons. Cependant, aucune responsabilité ne saurait être engagée en cas d'interruption temporaire pour maintenance, mise à jour ou cas de force majeure.

# Article 11 — Droit Applicable et Juridiction
Les présentes conditions sont soumises au droit ivoirien. Tout litige relatif à l'interprétation ou à l'exécution des présentes sera d'abord traité à l'amiable ; à défaut, il relèvera des juridictions ivoiriennes compétentes.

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
    throw new Error("La base de données n'est pas initialisée.");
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

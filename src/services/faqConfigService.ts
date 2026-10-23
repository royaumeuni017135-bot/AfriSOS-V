import { doc, onSnapshot, setDoc, getDoc } from 'firebase/firestore';
import { db, isFirestore } from '../config/firebase';

export interface FAQItemData {
  id: string;
  question: string;
  answer: string;
  keywords?: string[];
}

export interface FAQCategoryData {
  id: string;
  title: string;
  description: string;
  items: FAQItemData[];
  enabled?: boolean; // true par défaut, false si désactivé par le fondateur
}

export interface AppFaqConfig {
  categories: FAQCategoryData[];
  updatedAt?: string;
  updatedBy?: string;
}

export const INITIAL_FAQ_DATA: FAQCategoryData[] = [
  {
    id: 'signalement_sos',
    title: '🚨 Signalements & SOS',
    description: 'Déclenchement d’alerte, preuves photos, mode hors-ligne & suivi',
    enabled: true,
    items: [
      {
        id: 'faq_sig_1',
        question: 'Comment signaler un incident ?',
        answer: 'Appuyez sur le bouton central « SIGNALER » situé sur la barre de navigation. Sélectionnez la catégorie de l’événement (Accident, Route barrée, Danger, Inondation, etc.), ajoutez une courte description, joignez une photo si nécessaire, puis confirmez l’envoi. L’incident est immédiatement publié sur la carte de vigilance.',
        keywords: ['signaler', 'signalement', 'incident', 'déclarer', 'accident', 'danger', 'bouton central']
      },
      {
        id: 'faq_sig_2',
        question: 'Quelle est la différence entre Signalement et SOS ?',
        answer: 'Un Signalement informe la communauté d’un obstacle ou danger public (chaussée coupée, feu tricolore en panne, travaux non balisés). L’alerte SOS est une alerte d’urgence vitale ou d’agression directe vous concernant personnellement : elle est transmise en priorité absolue avec signal d’alarme aux Sentinelles et secours à proximité.',
        keywords: ['différence', 'sos', 'urgence', 'signalement', 'agression', 'danger vital']
      },
      {
        id: 'faq_sig_3',
        question: 'Comment ajouter une photo ou une preuve média ?',
        answer: 'Dans le formulaire de signalement, appuyez sur l’icône caméra « Prendre une photo / Joindre une image ». Vous pouvez capturer une photo en direct ou sélectionner un fichier depuis votre galerie (formats JPG, PNG, WebP jusqu’à 10 Mo). Le média est téléversé et visible par les autres usagers.',
        keywords: ['photo', 'image', 'médias', 'preuve', 'appareil photo', 'caméra', 'téléverser', 'galerie']
      },
      {
        id: 'faq_sig_4',
        question: 'Comment fonctionne le signalement hors connexion ?',
        answer: 'Si votre connexion Internet est indisponible au moment de votre alerte, AfriSOS stocke automatiquement le signalement dans votre file d’attente locale sécurisée (OfflineReportQueue). Dès que votre téléphone retrouve du réseau, l’envoi est acheminé automatiquement sans perte de données.',
        keywords: ['hors connexion', 'offline', 'sans réseau', 'file d’attente', 'queue', 'connexion coupée']
      },
      {
        id: 'faq_sig_5',
        question: 'Que devient mon signalement après l’envoi ?',
        answer: 'Votre signalement apparaît en temps réel sur la carte interactive. Les Sentinelles et riverains situés à proximité reçoivent une notification. Les confirmations ou infirmations des témoins font évoluer son score de fiabilité. Une fois le danger écarté, il est marqué comme résolu puis archivé.',
        keywords: ['après envoi', 'suivi', 'traitement', 'confirmation', 'résolution', 'témoins']
      },
      {
        id: 'faq_sig_6',
        question: 'Comment déclencher une alerte SOS d’urgence ?',
        answer: 'Appuyez sur le bouton SOS d’urgence (ou maintenez le bouton d’alerte selon votre configuration). Confirmez l’envoi pour diffuser instantanément votre position GPS exacte et votre fiche d’urgence aux contacts de secours et Sentinelles du secteur.',
        keywords: ['déclencher sos', 'bouton sos', 'panique', 'urgence immédiate', 'secours']
      }
    ]
  },
  {
    id: 'carte',
    title: '🗺️ Carte & Territoires',
    description: 'Navigation cartographique, zones OPEN/LOCKED, filtres & GPS',
    items: [
      {
        id: 'faq_carte_1',
        question: 'Comment utiliser la carte interactive ?',
        answer: 'L’onglet Carte affiche en temps réel les incidents environnants sous forme de pastilles colorées selon la gravité. Vous pouvez vous déplacer, zoomer avec deux doigts, basculer entre vue standard et vue satellite, ou appuyer sur n’importe quel marqueur pour afficher la fiche détaillée.',
        keywords: ['carte', 'utiliser carte', 'zoom', 'satellite', 'marqueurs', 'icônes', 'affichage']
      },
      {
        id: 'faq_carte_2',
        question: 'Que signifie une zone ouverte (OPEN) ?',
        answer: 'Une zone avec le statut « OPEN » bénéficie d’un déploiement complet AfriSOS : présence effective de Sentinelles certifiées, géolocalisation active et réactivité opérationnelle garantie.',
        keywords: ['zone ouverte', 'open', 'commune ouverte', 'déploiement', 'territoire']
      },
      {
        id: 'faq_carte_3',
        question: 'Que signifie une zone verrouillée (LOCKED) ?',
        answer: 'Une zone « LOCKED » est un secteur territorial en phase de pré-déploiement ou soumis à restriction administrative temporaire. La consultation reste accessible, mais certaines actions d’intervention y sont temporairement suspendues jusqu’au déploiement du réseau local.',
        keywords: ['zone verrouillée', 'locked', 'fermé', 'restreint', 'pré-déploiement', 'territoire']
      },
      {
        id: 'faq_carte_4',
        question: 'Pourquoi certains modules peuvent-ils être indisponibles ?',
        answer: 'L’accès aux modules est régulé par les gardes de statut (ModuleStatusGuard) selon l’état de votre commune ou d’un décret souverain. Si un module est temporairement indisponible, un message explicatif vous indique sa remise en service prochaine.',
        keywords: ['module indisponible', 'accès refusé', 'maintenance', 'garde statut', 'décret']
      },
      {
        id: 'faq_carte_5',
        question: 'Comment rechercher un lieu ou une adresse ?',
        answer: 'Utilisez la barre de recherche en haut de la carte. Saisissez le nom d’un quartier, d’un carrefour ou d’un édifice (ex: « Carrefour Duncan », « Plateau Mairie »). La carte se centre immédiatement sur le point sélectionné.',
        keywords: ['rechercher lieu', 'adresse', 'carrefour', 'quartier', 'barre de recherche', 'chercher']
      },
      {
        id: 'faq_carte_6',
        question: 'Comment choisir une position manuellement ?',
        answer: 'Si votre GPS est désactivé ou pour signaler un événement situé à un autre endroit, déplacez le curseur directement sur la carte ou indiquez manuellement le quartier et la commune dans le formulaire de signalement.',
        keywords: ['position manuelle', 'déplacer repère', 'choisir position', 'sans gps']
      },
      {
        id: 'faq_carte_7',
        question: 'Comment fonctionne la géolocalisation GPS ?',
        answer: 'AfriSOS utilise le capteur GPS de votre smartphone via l’API de géolocalisation. Pour une localisation précise à quelques mètres près, activez le mode « Haute précision » dans les paramètres de votre téléphone et autorisez l’accès dans votre navigateur.',
        keywords: ['gps', 'géolocalisation', 'précision', 'capteur', 'autorisation position']
      }
    ]
  },
  {
    id: 'trajet',
    title: '🚗 Trajet protégé & Guidage',
    description: 'Calcul d’itinéraires OSRM, déviations sécurisées & protection continue',
    items: [
      {
        id: 'faq_trajet_1',
        question: 'Comment créer un trajet protégé ?',
        answer: 'Accédez au menu latéral puis cliquez sur « Trajet protégé ». Indiquez votre destination, ajustez le point de départ si nécessaire, puis lancez le calcul de sécurité pour obtenir un itinéraire surveillé.',
        keywords: ['créer trajet', 'trajet protégé', 'planifier', 'déplacement', 'voyage']
      },
      {
        id: 'faq_trajet_2',
        question: 'Comment choisir départ et destination ?',
        answer: 'Par défaut, le point de départ est calé sur votre position GPS actuelle. Vous pouvez taper une autre adresse de départ, puis saisir votre destination dans le champ d’arrivée ou cliquer directement sur la carte.',
        keywords: ['départ', 'destination', 'arrivée', 'choisir adresse', 'sélectionner']
      },
      {
        id: 'faq_trajet_3',
        question: 'Comment est calculé l’itinéraire ?',
        answer: 'Le calcul repose sur le moteur routier réel OSRM (Open Source Routing Machine). L’algorithme analyse le réseau de voirie existant pour déterminer le tracé carrossable optimal tout en contournant les incidents critiques signalés.',
        keywords: ['calculer', 'itinéraire', 'osrm', 'moteur routier', 'tracé']
      },
      {
        id: 'faq_trajet_4',
        question: 'Que signifient la distance et la durée affichées ?',
        answer: 'La distance représente la longueur totale du parcours en kilomètres. La durée est une estimation du temps de route calculée d’après les vitesses réglementaires et les ralentissements répertoriés.',
        keywords: ['distance', 'durée', 'temps', 'kilomètres', 'estimation temps']
      },
      {
        id: 'faq_trajet_5',
        question: 'Comment fonctionne la protection active du trajet ?',
        answer: 'Tout au long de votre trajet, AfriSOS surveille les abords de votre axe. Si un barrage, un incendie ou un incident grave survient sur votre route, vous recevez une alerte sonore et visuelle immédiate avec proposition de déviation sécurisée.',
        keywords: ['protection trajet', 'déviation', 'contournement', 'alerte route', 'surveillance active']
      },
      {
        id: 'faq_trajet_6',
        question: 'Pourquoi un itinéraire peut-il être indisponible ?',
        answer: 'Un itinéraire ne peut aboutir si les points de départ ou d’arrivée se situent en dehors du réseau routier carrossable, si une coupure réseau bloque l’interrogation du serveur de routage, ou si tous les axes d’accès sont déclarés infranchissables.',
        keywords: ['itinéraire indisponible', 'impossible de calculer', 'erreur trajet', 'route coupée']
      }
    ]
  },
  {
    id: 'notifications',
    title: '🔔 Notifications & Alertes',
    description: 'Alertes locales, communications officielles, sons & réglages',
    items: [
      {
        id: 'faq_notif_1',
        question: 'Pourquoi ai-je reçu cette notification ?',
        answer: 'Vous recevez une notification lorsqu’un événement pertinent se produit : un incident critique à proximité de votre zone, une mise à jour d’une alerte que vous suivez, un crédit sur votre Wallet ou un message direct de l’assistance.',
        keywords: ['pourquoi notification', 'réception alerte', 'notification reçue', 'événement local']
      },
      {
        id: 'faq_notif_2',
        question: 'Quelle est la différence entre Notifications et Communication & Alertes ?',
        answer: 'L’onglet Notifications (icône cloche) regroupe les alertes opérationnelles immédiates liées à votre activité et à votre quartier. La page « Communication & Alertes » (menu latéral) est le canal officiel réservé aux communiqués de sécurité publique, arrêtés officiels et messages de l’administration AfriSOS.',
        keywords: ['différence notifications', 'communication officielle', 'alertes officielles', 'canal officiel']
      },
      {
        id: 'faq_notif_3',
        question: 'Comment gérer mes préférences de notifications ?',
        answer: 'Rendez-vous dans les Paramètres de votre téléphone ou de votre navigateur pour autoriser ou restreindre l’envoi de notifications. Dans l’application, vous pouvez également marquer vos alertes comme lues ou supprimer l’historique.',
        keywords: ['gérer notifications', 'désactiver', 'activer', 'paramètres alertes', 'préférences']
      },
      {
        id: 'faq_notif_4',
        question: 'Pourquoi le son d’alerte ne retentit-il pas toujours ?',
        answer: 'Le carillon sonore in-app utilise l’API Web Audio du navigateur et retentit lorsque l’application est active au premier plan. Lorsque l’application est en veille ou fermée, la sonnerie dépend des autorisations Push de votre système Android et du mode « Ne pas déranger » de votre appareil.',
        keywords: ['son', 'sonnerie', 'silencieux', 'retentir', 'audio', 'ne pas déranger', 'veille']
      }
    ]
  },
  {
    id: 'wallet',
    title: '💰 Wallet & Paiements',
    description: 'Recharges Mobile Money (Orange, MTN, Moov, Wave), débits & historique',
    items: [
      {
        id: 'faq_wal_1',
        question: 'Comment consulter mon solde Wallet ?',
        answer: 'Ouvrez le menu latéral puis cliquez sur « Portefeuille (Wallet) ». Votre solde en FCFA s’affiche directement sur la carte numérique sécurisée, avec votre statut et votre identifiant de compte.',
        keywords: ['consulter solde', 'solde wallet', 'combien', 'argent', 'compte fcfa']
      },
      {
        id: 'faq_wal_2',
        question: 'Comment recharger mon portefeuille avec Mobile Money ?',
        answer: 'Dans la vue Wallet, appuyez sur « Recharger », choisissez votre opérateur (Orange Money, MTN Mobile Money, Moov Money ou Wave), saisissez le montant souhaité en FCFA puis validez l’opération via le prompt USSD sécurisé sur votre téléphone.',
        keywords: ['recharger', 'orange money', 'mtn', 'moov', 'wave', 'dépôt', 'paiement mobile']
      },
      {
        id: 'faq_wal_3',
        question: 'Comment fonctionne le débit du portefeuille ?',
        answer: 'Votre solde n’est débité que lors d’actions volontaires : souscription d’un abonnement Sentinelle, activation d’une formule Pro Business ou paiement d’un service de dépannage partenaire. Chaque opération génère un justificatif numérique avec référence horodatée.',
        keywords: ['débit', 'prélèvement', 'facturation', 'dépense', 'achat']
      },
      {
        id: 'faq_wal_4',
        question: 'Où consulter l’historique de mes opérations ?',
        answer: 'Faites défiler l’écran du Wallet vers le bas. La section « Historique des transactions » détaille l’ensemble de vos recharges, paiements et transferts avec date, heure, référence unique et statut (Validé, En cours, Échoué).',
        keywords: ['historique', 'relevé', 'transactions', 'opérations', 'justificatif', 'reçu']
      },
      {
        id: 'faq_wal_5',
        question: 'Que faire en cas de problème ou d’échec lors d’une recharge ?',
        answer: 'Si votre compte Mobile Money a été débité sans que votre solde AfriSOS ne s’actualise sous 5 minutes, relevez le numéro de transaction de votre opérateur et cliquez sur « Contacter l’Assistance » pour une régularisation immédiate par nos conseillers.',
        keywords: ['problème recharge', 'échec paiement', 'argent débité', 'réclamation wallet', 'litige']
      }
    ]
  },
  {
    id: 'compte',
    title: '👤 Compte & Profil',
    description: 'Connexion Google, identité, score de confiance & profil',
    items: [
      {
        id: 'faq_cpt_1',
        question: 'Comment créer ou connecter mon compte Google ?',
        answer: 'Accédez aux Paramètres ou cliquez sur « Se connecter avec Google ». Votre authentification est assurée instantanément par Google et Firebase Authentication, garantissant la synchronisation de vos points, badges et historique.',
        keywords: ['connexion google', 'créer compte', 'se connecter', 'authentification', 'login']
      },
      {
        id: 'faq_cpt_2',
        question: 'Pourquoi la connexion à un compte est-elle nécessaire ?',
        answer: 'La connexion permet de lier durablement votre identité à vos points de vigilance, votre score de confiance, votre portefeuille Wallet et vos contacts d’urgence. Elle vous permet de retrouver vos données en cas de changement de smartphone.',
        keywords: ['pourquoi connexion', 'intérêt compte', 'sauvegarde données', 'changer téléphone']
      }
    ]
  },
  {
    id: 'business',
    title: '💼 Abonnements & Espace Pro',
    description: 'Flottes, convois, surveillance d’entreprises et formules business',
    items: [
      {
        id: 'faq_biz_1',
        question: 'Quelle est la différence entre un compte Citoyen et un compte Pro Business ?',
        answer: 'Le compte Citoyen est gratuit pour la protection civile individuelle. Le compte Pro Business est destiné aux entreprises, transporteurs et commerces souhaitant surveiller leurs convois, leurs flottes et sécuriser leurs établissements.',
        keywords: ['abonnement', 'pro', 'business', 'entreprise', 'formule', 'pass', 'tarif', 'prix']
      },
      {
        id: 'faq_biz_2',
        question: 'Comment créer un compte entreprise ?',
        answer: 'Ouvrez le menu latéral > « AfriSOS Pro ». Remplissez le formulaire de création avec la raison sociale de votre entreprise, le secteur d’activité (Transport, Logistique, Commerce, etc.), le numéro RCCM et votre e-mail professionnel.',
        keywords: ['créer entreprise', 'compte pro', 'rccm', 'raison sociale', 'société']
      },
      {
        id: 'faq_biz_3',
        question: 'Comment ajouter un véhicule à ma flotte ?',
        answer: 'Depuis le tableau de bord Pro, ouvrez la section Flottes > « Ajouter un véhicule ». Renseignez le numéro d’immatriculation, la marque, le modèle, le type (Moto, Berline, Camionnette, Poids lourd) et assignez un chauffeur attitré.',
        keywords: ['ajouter véhicule', 'flotte', 'camion', 'moto', 'immatriculation', 'voiture']
      },
      {
        id: 'faq_biz_4',
        question: 'Comment ajouter un collaborateur et lui attribuer un rôle ?',
        answer: 'Dans le tableau de bord Pro > section Collaborateurs > « Ajouter un membre ». Saisissez son nom, son e-mail et choisissez son rôle : Propriétaire (OWNER), Administrateur (ADMIN), Chauffeur (DRIVER), Répartiteur (DISPATCHER) ou Agent (AGENT).',
        keywords: ['collaborateur', 'membre', 'inviter', 'chauffeur', 'rôle', 'admin', 'dispatcher']
      },
      {
        id: 'faq_biz_5',
        question: 'Comment résilier ou modifier mon abonnement Pro ?',
        answer: 'Vous pouvez ajuster ou résilier votre formule d’abonnement à tout moment depuis les Paramètres Pro de votre compte ou en sollicitant directement un conseiller du support dédié.',
        keywords: ['résilier pro', 'changer formule', 'modifier abonnement pro', 'désabonnement']
      }
    ]
  },
  {
    id: 'sentinelle',
    title: '🛰️ Réseau Sentinelle & Badges',
    description: 'Score de confiance, points de vigilance & statut Sentinelle Officielle',
    items: [
      {
        id: 'faq_sent_1',
        question: 'Comment devenir Sentinelle Officielle du Quartier ?',
        answer: 'Participez activement à la vie citoyenne en émettant des signalements véridiques et confirmés. Dès que vous atteignez 500 points de vigilance et maintenez un Score de Confiance supérieur à 80, le badge officiel de Sentinelle vous est automatiquement décerné.',
        keywords: ['devenir sentinelle', 'sentinelle officielle', 'badge sentinelle', 'vigilance', 'quartier']
      },
      {
        id: 'faq_sent_2',
        question: 'Qu’est-ce que le Score de Confiance AfriSOS ?',
        answer: 'Votre score de confiance varie entre 0 et 100. Il augmente au fur et à mesure que vos signalements sont validés sur le terrain par d’autres témoins ou sentinelles. Il diminue en cas de faux signalements répétés afin de protéger le réseau contre les fausses alertes.',
        keywords: ['score de confiance', 'confiance', 'fiabilité', 'score', 'réputation']
      },
      {
        id: 'faq_sent_3',
        question: 'À quoi servent les points gagnés ?',
        answer: 'Les points accumulés valorisent votre contribution civique, débloquent des grades honorifiques (Sentinelle d’Or, Gardien Territorial, Élite) et confèrent une priorité immédiate lors de la publication de vos alertes sur la carte.',
        keywords: ['points', 'points gagnés', 'grades', 'récompenses', 'honneur']
      }
    ]
  },
  {
    id: 'assistance',
    title: '🎧 Assistance & Support',
    description: 'Canal direct et sécurisé avec l’équipe officielle AfriSOS',
    items: [
      {
        id: 'faq_ass_1',
        question: 'Comment contacter directement l’équipe d’assistance ?',
        answer: 'Appuyez sur le bouton « Démarrer une conversation » en haut de cette page ou dans le menu d’aide. Vous serez mis en relation directe et sécurisée avec un conseiller officiel AfriSOS.',
        keywords: ['contacter assistance', 'support client', 'parler conseiller', 'aide humaine', 'service client']
      },
      {
        id: 'faq_ass_2',
        question: 'Quels sont les horaires et délais de réponse du support ?',
        answer: 'La prise en charge est assurée selon le mode de disponibilité en vigueur (en ligne ou réponse sous 24 h). Les demandes soumises via la messagerie du support sont traitées dès qu\'un conseiller prend le relais.',
        keywords: ['délai réponse', 'horaires', 'disponibilité', 'temps attente', 'quand répondent-ils']
      }
    ]
  }
];

/**
 * Sauvegarde la structure complète de la FAQ dans Firestore (appSettings/faq)
 */
export async function saveFaqSettings(categories: FAQCategoryData[]): Promise<void> {
  if (!isFirestore(db)) {
    throw new Error("Firestore n'est pas initialisé.");
  }
  const ref = doc(db, 'appSettings', 'faq');
  await setDoc(ref, {
    categories,
    updatedAt: new Date().toISOString()
  }, { merge: true });
}

/**
 * Écoute en temps réel appSettings/faq avec fallback transparent sur INITIAL_FAQ_DATA
 */
export function subscribeToFaqSettings(
  callback: (categories: FAQCategoryData[]) => void
): () => void {
  if (!isFirestore(db)) {
    callback(INITIAL_FAQ_DATA);
    return () => {};
  }
  const ref = doc(db, 'appSettings', 'faq');
  const unsubscribe = onSnapshot(
    ref,
    (snapshot) => {
      if (snapshot.exists() && Array.isArray(snapshot.data()?.categories) && snapshot.data().categories.length > 0) {
        callback(snapshot.data().categories as FAQCategoryData[]);
      } else {
        callback(INITIAL_FAQ_DATA);
      }
    },
    (error) => {
      console.warn('[FaqConfig] Erreur lecture temps réel faq, repli sur initial:', error);
      callback(INITIAL_FAQ_DATA);
    }
  );

  return unsubscribe;
}

/**
 * Vérifie si un groupement de FAQ est activé (visible pour les citoyens).
 * Par défaut, tout groupement est activé sauf si le Fondateur l'a explicitement désactivé (enabled === false).
 */
export function isFaqCategoryEnabled(cat?: FAQCategoryData | null): boolean {
  if (!cat) return false;
  return cat.enabled !== false;
}

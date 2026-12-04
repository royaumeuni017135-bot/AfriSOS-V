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

/**
 * Questions ajoutées en novembre 2026. Si le Fondateur a déjà enregistré sa propre FAQ (appSettings/faq),
 * ces questions sont ajoutées DANS LES SECTIONS QU'IL A DÉJÀ (jamais dans une section absente), sans toucher
 * à ses activations/désactivations ni à ses textes. Dès qu'il enregistre sa FAQ, il garde la main : ses
 * suppressions sont alors respectées (FAQ_ADDITIONS_VERSION est mémorisée).
 */
export const FAQ_ADDITIONS_VERSION = '2026-11-a';
const FAQ_ADDITION_IDS: string[] = ['faq_sig_7', 'faq_sig_8', 'faq_sig_9', 'faq_sig_10', 'faq_carte_8', 'faq_carte_9', 'faq_carte_10', 'faq_notif_5', 'faq_wallet_6', 'faq_compte_3', 'faq_compte_4', 'faq_biz_6', 'faq_biz_7', 'faq_sent_4', 'faq_ass_3'];

export function mergeNewDefaultFaqItems(saved: FAQCategoryData[], savedVersion?: string): FAQCategoryData[] {
  if (savedVersion === FAQ_ADDITIONS_VERSION) return saved;
  const known = new Set(saved.flatMap(c => (c.items || []).map(i => i.id)));
  return saved.map(cat => {
    const def = INITIAL_FAQ_DATA.find(d => d.id === cat.id);
    if (!def) return cat;
    const extra = (def.items || []).filter(i => FAQ_ADDITION_IDS.includes(i.id) && !known.has(i.id));
    return extra.length ? { ...cat, items: [...(cat.items || []), ...extra] } : cat;
  });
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
      },
      {
        id: 'faq_sig_7',
        question: 'Comment signaler une arnaque (faux message, faux appel, fausse annonce) ?',
        answer: "Ouvrez le « Chasseur d’arnaques » : collez ou décrivez le message, l’appel ou l’annonce suspect. L’outil repère les signes d’arnaque les plus courants et vous indique un niveau de risque. Vous pouvez ensuite envoyer le signalement pour qu’il soit vérifié. Ne donnez jamais un code reçu par SMS, un mot de passe ou un paiement à quelqu’un que vous ne connaissez pas.",
        keywords: ['arnaque', 'faux message', 'escroquerie', 'fraude', 'phishing', 'chasseur d’arnaques']
      },
      {
        id: 'faq_sig_8',
        question: 'Comment signaler une coupure d’eau, d’électricité ou de réseau ?',
        answer: "Si le Radar des coupures est ouvert dans votre commune, il apparaît sur l’Accueil : touchez « Signaler une coupure », choisissez le type (électricité, eau ou réseau), votre commune puis votre quartier dans les listes (ou touchez « Utiliser ma position »). Un signalement dure 24 h. Une coupure est marquée « confirmée » quand 2 personnes différentes la signalent dans le même quartier. Pour limiter les abus, vous pouvez faire 1 signalement par type et par heure, et 5 par jour.",
        keywords: ['coupure', 'eau', 'électricité', 'courant', 'réseau', 'radar', 'panne']
      },
      {
        id: 'faq_sig_9',
        question: 'À quoi servent les contacts de confiance et le Pack Sécurité ?',
        answer: "Chaque alerte SOS envoie un SMS à chacun de vos contacts de confiance, jusqu’au nombre autorisé. Exemple : 1 alerte avec 5 contacts = 5 SMS. Une limite par jour protège votre compte, et le Pack Sécurité permet de l’augmenter.",
        keywords: ['contacts de confiance', 'pack sécurité', 'sms', 'alerte sos', 'proches']
      },
      {
        id: 'faq_sig_10',
        question: 'Pourquoi dois-je vérifier mon e-mail pour certaines actions ?',
        answer: "Pour limiter les faux comptes et les faux signalements, certaines actions (signaler une coupure, récupérer des gains de mission…) demandent un e-mail vérifié. Ouvrez le message de vérification reçu dans votre boîte e-mail (pensez aux courriers indésirables), touchez le lien, puis revenez dans AfriSOS.",
        keywords: ['e-mail', 'vérifier', 'vérification', 'courriel', 'compte non vérifié']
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
      },
      {
        id: 'faq_carte_8',
        question: 'À quoi sert « Explorer la Métropole » ?',
        answer: "Cet écran présente votre commune : ses quartiers et les services utiles (pharmacies, dépannage, serrurier, gardiennage…) avec un bouton « Appeler ». Il liste aussi les lieux importants (hôpitaux, police, pompiers). À défaut de fiche locale, les numéros nationaux d’urgence sont affichés : SAMU 185, Police secours 170, Sapeurs-pompiers 180.",
        keywords: ['explorer', 'métropole', 'annuaire', 'services', 'numéros utiles', 'urgence', 'hôpital', 'police', 'pompiers']
      },
      {
        id: 'faq_carte_9',
        question: 'Comment savoir quelle pharmacie est de garde ?',
        answer: "Dans « Explorer la Métropole », les pharmacies de garde sont affichées en premier avec la mention « de garde » et leur date de fin. La liste est mise à jour par l’équipe AfriSOS. Une garde expirée disparaît d’elle-même. Avant de vous déplacer, appelez la pharmacie pour confirmer, surtout la nuit.",
        keywords: ['pharmacie', 'garde', 'pharmacie de garde', 'nuit', 'médicaments']
      },
      {
        id: 'faq_carte_10',
        question: 'Un numéro ou un service de l’annuaire est faux ou manquant : que faire ?',
        answer: "Écrivez à l’assistance depuis cette page en indiquant le nom du service, sa commune et le numéro correct si vous le connaissez. L’équipe vérifie puis corrige la fiche.",
        keywords: ['numéro faux', 'annuaire', 'erreur', 'service manquant', 'corriger']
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
      },
      {
        id: 'faq_notif_5',
        question: 'Qu’est-ce que le « Sommaire du jour » ?',
        answer: "C’est le point de situation de la ville choisie : il résume les alertes officielles et les incidents en cours, et se met à jour en direct. Ouvrez-le depuis le menu latéral. La croix en haut à droite le ferme et vous ramène au menu latéral.",
        keywords: ['sommaire du jour', 'résumé', 'point de situation', 'synthèse', 'menu latéral']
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
      },
      {
        id: 'faq_wallet_6',
        question: 'Que sont les jetons AfriSOS, sont-ils de l’argent ?',
        answer: "Non. Les jetons ne sont pas de l’argent : ils ne peuvent jamais être retirés, vendus, échangés contre de l’argent. Tu peux seulement en offrir à un proche avec un code cadeau : les jetons sont alors retirés de ton compte. Ils servent uniquement aux services, aux cosmétiques et aux avantages d’AfriSOS. Les jetons achetés ou dépensés ne sont pas remboursables, sauf erreur de notre part. Les jetons offerts (parrainage, campagnes, cadeaux) sont un bonus qu’AfriSOS peut annuler en cas de fraude ou de comptes multiples. Les prix et les offres peuvent changer.",
        keywords: ['jetons', 'jeton', 'tokens', 'remboursement', 'règles des jetons', 'boutique']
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
        answer: 'Accédez aux Paramètres ou cliquez sur « Se connecter avec Google ». Votre authentification est assurée instantanément par Google, garantissant la synchronisation de vos points, badges et historique.',
        keywords: ['connexion google', 'créer compte', 'se connecter', 'authentification', 'login']
      },
      {
        id: 'faq_cpt_2',
        question: 'Pourquoi la connexion à un compte est-elle nécessaire ?',
        answer: 'La connexion permet de lier durablement votre identité à vos points de vigilance, votre score de confiance, votre portefeuille Wallet et vos contacts d’urgence. Elle vous permet de retrouver vos données en cas de changement de smartphone.',
        keywords: ['pourquoi connexion', 'intérêt compte', 'sauvegarde données', 'changer téléphone']
      },
      {
        id: 'faq_compte_3',
        question: 'Comment installer AfriSOS sur l’écran d’accueil de mon téléphone ?',
        answer: "Sur Android (Chrome) : ouvrez le menu du navigateur (⋮) puis « Installer l’application » ou « Ajouter à l’écran d’accueil ». Sur iPhone (Safari) : touchez le bouton Partager puis « Sur l’écran d’accueil ». L’icône AfriSOS apparaît alors comme une application normale.",
        keywords: ['installer', 'écran d’accueil', 'application', 'pwa', 'android', 'iphone']
      },
      {
        id: 'faq_compte_4',
        question: 'Comment supprimer mon compte ?',
        answer: "Ouvrez votre Profil et touchez « Supprimer mon compte », puis confirmez. Avant de le faire, pensez à utiliser vos jetons, car ils ne sont ni remboursables ni transférables. Pour toute question avant de supprimer, contactez l’assistance.",
        keywords: ['supprimer compte', 'effacer', 'quitter', 'désinscription', 'données']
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
      },
      {
        id: 'faq_biz_6',
        question: 'Comment demander un service (dépannage, serrurier, gardiennage…) ?',
        answer: "Lorsque la Marketplace Prestataires est ouverte dans votre commune, choisissez la catégorie, décrivez votre besoin puis touchez « Envoyer ma demande aux prestataires proches ». La demande part à tous les prestataires disponibles près de vous : le premier qui accepte prend la mission. Vous voyez alors son nom et son numéro pour l’appeler ou lui écrire. Votre propre numéro reste caché tant qu’aucun prestataire n’a accepté.",
        keywords: ['service', 'prestataire', 'dépannage', 'serrurier', 'demande', 'marketplace', 'plombier']
      },
      {
        id: 'faq_biz_7',
        question: 'Comment devenir prestataire de services sur AfriSOS ?',
        answer: "Depuis l’écran Services, ouvrez l’espace prestataire et remplissez le dossier de candidature (identité, activité, justificatifs comme le RCCM, position). Vous recevez un accusé de réception et vous pouvez corriger votre dossier pendant un délai limité. L’équipe AfriSOS le vérifie puis l’accepte ou le refuse. Une fois validé, vous recevez les demandes proches de vous et devez respecter les règles du prestataire affichées avant d’accepter.",
        keywords: ['devenir prestataire', 'candidature', 'partenaire', 'dossier', 'rccm', 'inscription prestataire']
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
      },
      {
        id: 'faq_sent_4',
        question: 'Comment fonctionnent les missions et l’XP ?',
        answer: "Dans votre Profil, la section Missions affiche les missions du jour (elles changent chaque jour et disparaissent à minuit) et les missions longues. L’XP fait monter votre niveau. Publier ne rapporte pas d’XP : ce sont les confirmations de votre publication ou de votre signalement par d’autres personnes qui comptent. Confirmer les signalements des autres compte aussi pour vos missions. Quand une mission est terminée, touchez « Récupérer ». Les gains sont limités chaque jour, et votre e-mail ou votre téléphone doit être vérifié.",
        keywords: ['missions', 'xp', 'niveau', 'récupérer', 'gains', 'talents']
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
      },
      {
        id: 'faq_ass_3',
        question: 'Qu’est-ce que Raphaël AI et que peut-il faire pour moi ?',
        answer: "Raphaël est l’assistant intelligent d’AfriSOS. Il répond à vos questions pratiques (sécurité, trajets, démarches, adresses utiles) et peut analyser une situation. Pour certaines informations (pharmacies, démarches, tarifs), il s’appuie uniquement sur les données vérifiées par l’équipe AfriSOS. Il ne remplace jamais les secours : en cas d’urgence, utilisez le bouton SOS ou appelez le 185 (SAMU), le 170 (Police secours) ou le 180 (Sapeurs-pompiers).",
        keywords: ['raphaël', 'assistant', 'ia', 'intelligence artificielle', 'copilot', 'questions']
      }
    ]
  }
];

/**
 * Sauvegarde la structure complète de la FAQ dans Firestore (appSettings/faq)
 */
export async function saveFaqSettings(categories: FAQCategoryData[]): Promise<void> {
  if (!isFirestore(db)) {
    throw new Error("La base de données n'est pas initialisée.");
  }
  const ref = doc(db, 'appSettings', 'faq');
  await setDoc(ref, {
    categories,
    additionsVersion: FAQ_ADDITIONS_VERSION,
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
        callback(mergeNewDefaultFaqItems(snapshot.data().categories as FAQCategoryData[], snapshot.data().additionsVersion));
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

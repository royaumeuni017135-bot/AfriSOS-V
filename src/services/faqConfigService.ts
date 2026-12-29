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
export const FAQ_ADDITIONS_VERSION = '2026-12-a';
const FAQ_ADDITION_IDS_NOV: string[] = ['faq_sig_7', 'faq_sig_8', 'faq_sig_9', 'faq_sig_10', 'faq_carte_8', 'faq_carte_9', 'faq_carte_10', 'faq_notif_5', 'faq_wallet_6', 'faq_compte_3', 'faq_compte_4', 'faq_biz_6', 'faq_biz_7', 'faq_sent_4', 'faq_ass_3'];
const FAQ_ADDITION_IDS_DEC: string[] = ['faq_sig_11', 'faq_sig_12', 'faq_notif_6', 'faq_compte_5'];

/**
 * Corrections de décembre 2026 : empreinte (hash) de l'ANCIENNE réponse par défaut.
 * Si la réponse enregistrée par le Fondateur est encore exactement l'ancien texte par défaut, elle est remplacée
 * par le texte corrigé. Si le Fondateur l'a modifiée lui-même, on n'y touche jamais.
 */
const FAQ_LEGACY_ANSWER_HASHES: Record<string, string> = {
  faq_compte_5: 'zmbtac','faq_sig_3': '1xi0cx2', 'faq_sig_4': '1632wy4', 'faq_carte_2': '1wiiw0r', 'faq_carte_3': '1qoas3f', 'faq_carte_4': '1mrlf8k', 'faq_trajet_1': '1dl2c0k', 'faq_trajet_3': 'dgkk7o', 'faq_trajet_4': '1w9zw57', 'faq_trajet_5': '7v3yo6', 'faq_trajet_6': 't6sclb', 'faq_notif_3': '1uxkjj', 'faq_notif_4': 'b273ai', 'faq_wal_1': '5mvfcg', 'faq_wal_2': '1dx2w94', 'faq_wal_3': '1nmwz3z', 'faq_wal_4': '1d5241q', 'faq_wal_5': '18azsvi', 'faq_wallet_6': '1x1ns8g', 'faq_biz_2': '1ee1tyo', 'faq_biz_3': 'r3v7zx', 'faq_biz_4': 'yhnf2o', 'faq_biz_5': '3rffjo', 'faq_sent_1': '9kooki', 'faq_sent_3': '1akavbc', 'faq_ass_1': '1y1i52t', 'faq_ass_2': 'nmznd9', 'faq_cpt_1': '1auekhm', 'faq_cpt_2': '1ag3exc', 'faq_sig_2': '1tyf3et', 'faq_sig_6': 'ydpl23'};

function faqTextHash(s: string): string {
  let x = 5381;
  for (let i = 0; i < s.length; i++) x = ((x * 33) ^ s.charCodeAt(i)) >>> 0;
  return x.toString(36);
}

/**
 * Module du registre auquel chaque question est liée : si le fondateur masque ou ferme ce module,
 * la question disparaît aussi de l'aide (même logique que les sections entières).
 */
export const FAQ_ITEM_MODULES: Record<string, string> = {
  faq_sig_1: 'report',
  faq_sig_3: 'report_photo',
  faq_sig_4: 'report',
  faq_sig_5: 'report',
  faq_sig_6: 'sos',
  faq_sig_7: 'scam_report',
  faq_sig_8: 'outage_radar_card',
  faq_sig_9: 'security_pack',
  faq_sig_11: 'sos',
  faq_sig_12: 'missing_persons',
  faq_carte_8: 'explore',
  faq_carte_9: 'explore',
  faq_carte_10: 'explore',
  faq_notif_5: 'daily_summary',
  faq_notif_6: 'inbox',
  faq_biz_6: 'services',
  faq_biz_7: 'services',
  faq_sent_4: 'profile_progression',
  faq_carte_6: 'map_location_picker',
  faq_notif_3: 'settings_notifications',
  faq_notif_4: 'settings_notification_sounds',
  faq_ass_2: 'support_chat',
  faq_biz_3: 'pro_dashboard',
  faq_biz_4: 'pro_dashboard',
  faq_ass_1: 'support_chat',
  faq_ass_3: 'copilot'
};

export function mergeNewDefaultFaqItems(saved: FAQCategoryData[], savedVersion?: string): FAQCategoryData[] {
  if (savedVersion === FAQ_ADDITIONS_VERSION) return saved;
  const wanted = savedVersion === '2026-11-a' ? FAQ_ADDITION_IDS_DEC : [...FAQ_ADDITION_IDS_NOV, ...FAQ_ADDITION_IDS_DEC];
  const known = new Set(saved.flatMap(c => (c.items || []).map(i => i.id)));
  const allDefaults = INITIAL_FAQ_DATA.flatMap(c => c.items || []);
  return saved.map(cat => {
    const def = INITIAL_FAQ_DATA.find(d => d.id === cat.id);
    const corrected = (cat.items || []).map(it => {
      const legacy = FAQ_LEGACY_ANSWER_HASHES[it.id];
      const fresh = allDefaults.find(d => d.id === it.id);
      if (legacy && fresh && typeof it.answer === 'string' && faqTextHash(it.answer) === legacy) {
        return { ...it, question: fresh.question, answer: fresh.answer, keywords: fresh.keywords };
      }
      return it;
    });
    if (!def) return { ...cat, items: corrected };
    const extra = (def.items || []).filter(i => wanted.includes(i.id) && !known.has(i.id));
    return { ...cat, items: extra.length ? [...corrected, ...extra] : corrected };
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
        answer: "Un signalement informe la communauté d’un obstacle ou d’un danger public (route coupée, feu en panne, travaux non balisés). L’alerte SOS est pour une urgence vitale ou une agression qui vous concerne personnellement : elle est envoyée en priorité à vos contacts de confiance, avec votre position.",
        keywords: ['différence', 'sos', 'urgence', 'signalement', 'agression', 'danger vital']
      },
      {
        id: 'faq_sig_3',
        question: 'Comment ajouter une photo ou une preuve média ?',
        answer: "Dans le formulaire de signalement, touchez l’icône caméra : vous pouvez prendre une photo sur le moment ou en choisir une dans votre galerie. La photo est envoyée avec votre signalement et visible par les autres usagers.",
        keywords: ['photo', 'image', 'médias', 'preuve', 'appareil photo', 'caméra', 'téléverser', 'galerie']
      },
      {
        id: 'faq_sig_4',
        question: 'Comment fonctionne le signalement hors connexion ?',
        answer: "Si vous n’avez pas de connexion Internet au moment de votre signalement, AfriSOS le garde en attente sur votre téléphone. Dès que le réseau revient, il est envoyé automatiquement, sans que vous ayez à le refaire.",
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
        answer: "Touchez le bouton SOS (ou maintenez le bouton d’alerte selon votre configuration) puis confirmez l’envoi. Votre position GPS et votre fiche d’urgence sont alors envoyées à vos contacts de confiance. Si vous ne pouvez pas toucher l’écran normalement, voyez le mode discret.",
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
      },
      {
        id: 'faq_sig_11',
        question: "Qu’est-ce que le mode discret (SOS silencieux) ?",
        answer: "C’est une façon d’envoyer une alerte SOS sans bruit ni message à l’écran, quand vous ne pouvez pas parler ou utiliser l’application normalement. Dans les Réglages, ouvrez « Mode discret (SOS silencieux) » et suivez les 3 étapes : vous ajoutez la page « Notes » à votre écran d’accueil. Dans cette page noire, 3 appuis rapides ou un appui long de 3 secondes envoient l’alerte. Vous pouvez aussi activer l’option « 4 secousses » du téléphone (désactivée par défaut). Pour que cela marche : être connecté(e) à un compte, avoir au moins un contact de confiance, et avoir un téléphone déverrouillé. Sans réseau, l’alerte est mise en attente puis envoyée au retour du réseau (dans la limite de 30 minutes).",
        keywords: ['mode discret', 'sos silencieux', 'notes', 'secousses', 'discret', 'alerte sans bruit']
      },
      {
        id: 'faq_sig_12',
        question: "Comment déclarer une personne disparue ?",
        answer: "Appelez d’abord la police ou la gendarmerie sans attendre. Ensuite, ouvrez « Personnes disparues » et déclarez la fiche, avec une photo récente et une description. La fiche reste en attente : personne d’autre ne la voit tant que l’équipe AfriSOS ne l’a pas vérifiée et validée. Les avis publiés sont vérifiés et n’affichent ni adresse précise ni position GPS.",
        keywords: ['personne disparue', 'disparition', 'avis de recherche', 'enfant disparu', 'retrouver']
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
        answer: "Une zone « OPEN » est une zone où AfriSOS est ouvert : les Sentinelles y sont présentes, la localisation est active et les services de l’application y sont disponibles.",
        keywords: ['zone ouverte', 'open', 'commune ouverte', 'déploiement', 'territoire']
      },
      {
        id: 'faq_carte_3',
        question: 'Que signifie une zone verrouillée (LOCKED) ?',
        answer: "Une zone « LOCKED » est une zone où AfriSOS n’est pas encore pleinement ouvert, ou qui est temporairement restreinte. Vous pouvez la consulter, mais certaines actions y sont suspendues jusqu’à son ouverture.",
        keywords: ['zone verrouillée', 'locked', 'fermé', 'restreint', 'pré-déploiement', 'territoire']
      },
      {
        id: 'faq_carte_4',
        question: 'Pourquoi certains modules peuvent-ils être indisponibles ?',
        answer: "Un module peut être fermé temporairement dans votre commune, ou par décision de l’équipe AfriSOS. Dans ce cas, un message vous l’explique et vous indique qu’il sera bientôt remis en service.",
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
    description: 'Itinéraires, incidents sur le tracé & prévenir vos proches',
    items: [
      {
        id: 'faq_trajet_1',
        question: 'Comment créer un trajet protégé ?',
        answer: "Ouvrez le menu latéral puis touchez « Protection de Trajet ». Indiquez votre destination, ajustez le point de départ si nécessaire, puis lancez le calcul pour obtenir votre itinéraire.",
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
        answer: "L’itinéraire est calculé avec un vrai moteur d’itinéraires routiers, sur le réseau de routes existant. AfriSOS analyse ensuite les incidents signalés le long du tracé et peut vous proposer un trajet alternatif.",
        keywords: ['calculer', 'itinéraire', 'osrm', 'moteur routier', 'tracé']
      },
      {
        id: 'faq_trajet_4',
        question: 'Que signifient la distance et la durée affichées ?',
        answer: "La distance est la longueur totale du parcours, en kilomètres. La durée est une estimation du temps de route : elle peut varier selon la circulation.",
        keywords: ['distance', 'durée', 'temps', 'kilomètres', 'estimation temps']
      },
      {
        id: 'faq_trajet_5',
        question: "Comment fonctionne la protection du trajet ?",
        answer: "Au moment du calcul, AfriSOS regarde s’il y a des incidents signalés sur votre tracé et peut vous proposer un trajet alternatif. Si vous avez un Cercle familial, vos proches sont prévenus à votre départ et à votre arrivée. Près de votre destination, AfriSOS vous demande « Tu es arrivé(e) ? » pour confirmer. Ce n’est pas un suivi en direct de votre position, et cela ne remplace pas une alerte SOS en cas de danger.",
        keywords: ['protection trajet', 'déviation', 'contournement', 'alerte route', 'surveillance active']
      },
      {
        id: 'faq_trajet_6',
        question: 'Pourquoi un itinéraire peut-il être indisponible ?',
        answer: "Un itinéraire peut être impossible si le départ ou l’arrivée est en dehors des routes connues, si votre connexion est coupée, ou si tous les accès sont signalés comme infranchissables.",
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
        answer: 'Vous recevez une notification lorsqu’un événement pertinent se produit : un incident critique à proximité de votre zone, une mise à jour d’une alerte que vous suivez, un crédit sur votre Boutique ou un message direct de l’assistance.',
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
        answer: "Autorisez ou limitez les notifications dans les réglages de votre téléphone ou de votre navigateur. Dans l’application, vous pouvez aussi marquer vos alertes comme lues ou les supprimer.",
        keywords: ['gérer notifications', 'désactiver', 'activer', 'paramètres alertes', 'préférences']
      },
      {
        id: 'faq_notif_4',
        question: 'Pourquoi le son d’alerte ne retentit-il pas toujours ?',
        answer: "Le son d’alerte retentit lorsque l’application est ouverte à l’écran. Lorsqu’elle est en veille ou fermée, le son dépend des autorisations de notification de votre téléphone Android et de son mode « Ne pas déranger ».",
        keywords: ['son', 'sonnerie', 'silencieux', 'retentir', 'audio', 'ne pas déranger', 'veille']
      },
      {
        id: 'faq_notif_5',
        question: 'Qu’est-ce que le « Sommaire du jour » ?',
        answer: "C’est le point de situation de la ville choisie : il résume les alertes officielles et les incidents en cours, et se met à jour en direct. Ouvrez-le depuis le menu latéral. La croix en haut à droite le ferme et vous ramène au menu latéral.",
        keywords: ['sommaire du jour', 'résumé', 'point de situation', 'synthèse', 'menu latéral']
      },
      {
        id: 'faq_notif_6',
        question: "Que devient une notification que je supprime ?",
        answer: "Elle va d’abord dans la corbeille, pour que vous puissiez la récupérer. Dans l’onglet Corbeille, choisissez de la garder 7, 15 ou 30 jours (30 jours par défaut) : passé ce délai, elle est effacée pour de bon. Le bouton « Tout supprimer » vide la corbeille tout de suite, après une confirmation.",
        keywords: ['corbeille', 'supprimer notification', 'récupérer', 'vider', '7 jours', '30 jours']
      }
    ]
  },
  {
    id: 'wallet',
    title: '🛍️ Boutique & Paiements',
    description: 'Jetons, offres, abonnements et reçus (Mobile Money : Orange, MTN, Moov, Wave)',
    items: [
      {
        id: 'faq_wal_1',
        question: 'Comment payer un abonnement ou une offre ?',
        answer: "Ouvrez « Offres & abonnements », choisissez votre offre puis touchez « Acheter ». Une page de paiement Mobile Money sécurisée s’ouvre (Orange Money, MTN, Moov ou Wave). Dès que le paiement est reçu, votre offre s’active toute seule. Le prix affiché est le prix final.",
        keywords: ['payer', 'abonnement', 'offre', 'acheter', 'mobile money', 'orange money', 'mtn', 'moov', 'wave']
      },
      {
        id: 'faq_wal_2',
        question: 'Où acheter des jetons ?',
        answer: "Dans la Boutique (menu latéral), section « Mes jetons », touchez « Acheter des jetons ». Vous payez directement par Mobile Money. Les jetons servent ensuite dans les boutiques de l’application (avatars, styles, compétences de Raphaël).",
        keywords: ['jetons', 'acheter jetons', 'boutique', 'recharger']
      },
      {
        id: 'faq_wal_3',
        question: 'Où voir mes abonnements, les résilier ou les renouveler ?',
        answer: "Dans « Offres & abonnements », touchez « Gérer mes abonnements » : vous voyez chaque abonnement actif avec sa date de fin, vous pouvez le résilier (arrêt immédiat, sans remboursement) ou le renouveler, et vous retrouvez votre historique.",
        keywords: ['gérer abonnements', 'résilier', 'renouveler', 'historique', 'date de fin']
      },
      {
        id: 'faq_wal_4',
        question: 'Vais-je recevoir un reçu ?',
        answer: "Oui. Après chaque achat payé, un reçu est envoyé à votre adresse e-mail. Vous pouvez aussi le retrouver dans « Gérer mes abonnements », section « Mes reçus de paiement », puis l’imprimer ou l’enregistrer en PDF.",
        keywords: ['reçu', 'justificatif', 'facture', 'e-mail', 'mail']
      },
      {
        id: 'faq_wal_5',
        question: 'Que faire si j’ai payé mais que mon offre n’est pas active ?',
        answer: "Patientez 5 minutes puis rouvrez « Gérer mes abonnements ». Si votre compte Mobile Money a été débité et que rien n’apparaît, relevez le numéro de transaction de votre opérateur et touchez « Contacter l’Assistance » pour une régularisation.",
        keywords: ['problème paiement', 'échec paiement', 'argent débité', 'litige', 'offre non active']
      },
      {
        id: 'faq_wallet_6',
        question: 'Que sont les jetons AfriSOS, sont-ils de l’argent ?',
        answer: "Non. Les jetons ne sont pas de l’argent : ils ne peuvent jamais être retirés, vendus ni échangés contre de l’argent. Vous pouvez seulement en offrir à un proche avec un code cadeau : les jetons sont alors retirés de votre compte. Ils servent uniquement aux services, aux cosmétiques et aux avantages d’AfriSOS. Les jetons achetés ou dépensés ne sont pas remboursables, sauf erreur de notre part. Les jetons offerts (parrainage, campagnes, cadeaux) sont un bonus qu’AfriSOS peut annuler en cas de fraude ou de comptes multiples. Les prix et les offres peuvent changer.",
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
        answer: "Ouvrez les Paramètres ou touchez « Se connecter avec Google ». Google vous identifie en un instant, et vos points, badges et historique sont retrouvés sur votre compte.",
        keywords: ['connexion google', 'créer compte', 'se connecter', 'authentification', 'login']
      },
      {
        id: 'faq_cpt_2',
        question: 'Pourquoi la connexion à un compte est-elle nécessaire ?',
        answer: "La connexion rattache à votre compte vos points, votre score de confiance, votre portefeuille et vos contacts d’urgence. Vous retrouvez ainsi vos données si vous changez de téléphone.",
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
      },
      {
        id: 'faq_compte_5',
        question: "À quoi sert l’économie de données ?",
        answer: "Dans les Réglages, l’option « Économie de données » évite de charger à l’avance les vidéos et les écrans en arrière-plan, et n’affiche pas les aperçus de vidéos sans image. Quand vous envoyez une photo ou une vidéo, elles sont aussi préparées plus légères (vidéos en 720p). Cela se fait aussi tout seul si votre connexion est lente. C’est utile si votre forfait est limité.",
        keywords: ['économie de données', 'forfait', 'data', 'réseau lent', 'vidéos', 'internet']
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
        answer: "Ouvrez le menu latéral puis « Espace Pro ». Remplissez le formulaire de création avec la raison sociale de votre entreprise, son secteur d’activité (transport, logistique, commerce, etc.), son numéro RCCM et votre e-mail professionnel.",
        keywords: ['créer entreprise', 'compte pro', 'rccm', 'raison sociale', 'société']
      },
      {
        id: 'faq_biz_3',
        question: 'Comment ajouter un véhicule à ma flotte ?',
        answer: "Dans le tableau de bord Pro, ouvrez l’onglet Véhicules et ajoutez votre véhicule en suivant le formulaire.",
        keywords: ['ajouter véhicule', 'flotte', 'camion', 'moto', 'immatriculation', 'voiture']
      },
      {
        id: 'faq_biz_4',
        question: 'Comment ajouter un collaborateur et lui attribuer un rôle ?',
        answer: "Dans le tableau de bord Pro, ouvrez la section de l’équipe puis touchez « Ajouter un membre ». Saisissez son nom et son e-mail, puis choisissez son rôle.",
        keywords: ['collaborateur', 'membre', 'inviter', 'chauffeur', 'rôle', 'admin', 'dispatcher']
      },
      {
        id: 'faq_biz_5',
        question: 'Comment résilier ou modifier mon abonnement Pro ?',
        answer: "Vous pouvez gérer ou résilier votre formule dans « Offres & abonnements », puis « Gérer mes abonnements ». Pour toute demande particulière, contactez l’assistance depuis cette page.",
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
        question: "Comment devenir Sentinelle ?",
        answer: "Les grades de Sentinelle montent avec votre XP : Initiée, Active (dès 500 XP), Experte (dès 1 500 XP), Senior (dès 3 500 XP) puis Lead (dès 7 000 XP). L’XP vient de vos signalements confirmés par d’autres personnes. Le statut de Sentinelle officielle du quartier, lui, est accordé par l’équipe AfriSOS après examen d’une candidature.",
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
        question: "À quoi sert l’XP ?",
        answer: "L’XP valorise votre contribution : elle fait monter votre niveau et votre grade de Sentinelle. Elle ne s’obtient pas en publiant seulement, mais quand d’autres personnes confirment vos signalements.",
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
        answer: "Touchez le bouton « Démarrer une conversation » en haut de cette page. Vous serez mis en relation directe et sécurisée avec l’équipe AfriSOS.",
        keywords: ['contacter assistance', 'support client', 'parler conseiller', 'aide humaine', 'service client']
      },
      {
        id: 'faq_ass_2',
        question: 'Quels sont les horaires et délais de réponse du support ?',
        answer: "La prise en charge dépend du mode de disponibilité affiché (en ligne, ou réponse sous 24 h). Votre message est traité dès qu’un conseiller le prend en charge.",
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

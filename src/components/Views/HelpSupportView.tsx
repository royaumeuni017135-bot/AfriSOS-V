import React, { useState } from 'react';
import { 
  ArrowLeft, 
  HelpCircle, 
  Search, 
  MessageSquare, 
  User, 
  ShieldCheck, 
  AlertTriangle, 
  ChevronDown, 
  ChevronUp, 
  Sparkles, 
  Clock, 
  CheckCircle2, 
  CreditCard,
  Bell,
  Smartphone,
  Lock,
  MapPin,
  Navigation,
  Wallet,
  Briefcase
} from 'lucide-react';
import { SentinelleUser } from '../../types';
import { useSubFeature } from '../../context/ModuleRegistryContext';
import { PageHeader } from '../Navigation/PageHeader';
import { subscribeToContactSettings, AppContactSettings } from '../../services/contactConfigService';

interface HelpSupportViewProps {
  onBack: () => void;
  user: SentinelleUser;
  onOpenSupportChat: () => void;
}

export interface FAQItem {
  question: string;
  answer: string;
  keywords?: string[];
}

export interface FAQCategory {
  id: string;
  title: string;
  icon: React.ReactNode;
  description: string;
  items: FAQItem[];
}

export const HelpSupportView: React.FC<HelpSupportViewProps> = ({
  onBack,
  user,
  onOpenSupportChat
}) => {
  const faqSub = useSubFeature('support_faq');
  const ticketSub = useSubFeature('support_ticket');
  const chatLinkSub = useSubFeature('support_chat_link');

  const [searchQuery, setSearchQuery] = useState('');
  const [openItemKey, setOpenItemKey] = useState<string | null>('signalement_sos-0');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [contactSettings, setContactSettings] = useState<AppContactSettings | null>(null);

  React.useEffect(() => {
    const unsub = subscribeToContactSettings((data) => {
      setContactSettings(data);
    });
    return () => unsub();
  }, []);

  const getAvailabilityBadge = () => {
    const mode = contactSettings?.availabilityMode || 'ONLINE';
    switch (mode) {
      case 'ONLINE':
        return {
          label: 'En ligne',
          classes: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
          dot: 'bg-emerald-500 animate-pulse'
        };
      case 'REPLY_WITHIN_24H':
        return {
          label: 'Réponse sous 24 h',
          classes: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30',
          dot: 'bg-amber-500'
        };
      case 'OFFLINE':
      default:
        return {
          label: 'Hors ligne',
          classes: 'bg-stone-500/15 text-stone-500 dark:text-stone-400 border-stone-500/30',
          dot: 'bg-stone-500'
        };
    }
  };

  const hasAnyContact = Boolean(
    contactSettings && (
      contactSettings.email ||
      contactSettings.phone ||
      contactSettings.whatsapp ||
      contactSettings.supportHours
    )
  );

  const faqCategories: FAQCategory[] = [
    {
      id: 'signalement_sos',
      title: '🚨 Signalements & SOS',
      icon: <AlertTriangle className="w-4 h-4 text-amber-500" />,
      description: 'Déclenchement d’alerte, preuves photos, mode hors-ligne & suivi',
      items: [
        {
          question: 'Comment signaler un incident ?',
          answer: 'Appuyez sur le bouton central « SIGNALER » situé sur la barre de navigation. Sélectionnez la catégorie de l’événement (Accident, Route barrée, Danger, Inondation, etc.), ajoutez une courte description, joignez une photo si nécessaire, puis confirmez l’envoi. L’incident est immédiatement publié sur la carte de vigilance.',
          keywords: ['signaler', 'signalement', 'incident', 'déclarer', 'accident', 'danger', 'bouton central']
        },
        {
          question: 'Quelle est la différence entre Signalement et SOS ?',
          answer: 'Un Signalement informe la communauté d’un obstacle ou danger public (chaussée coupée, feu tricolore en panne, travaux non balisés). L’alerte SOS est une alerte d’urgence vitale ou d’agression directe vous concernant personnellement : elle est transmise en priorité absolue avec signal d’alarme aux Sentinelles et secours à proximité.',
          keywords: ['différence', 'sos', 'urgence', 'signalement', 'agression', 'danger vital']
        },
        {
          question: 'Comment ajouter une photo ou une preuve média ?',
          answer: 'Dans le formulaire de signalement, appuyez sur l’icône caméra « Prendre une photo / Joindre une image ». Vous pouvez capturer une photo en direct ou sélectionner un fichier depuis votre galerie (formats JPG, PNG, WebP jusqu’à 10 Mo). Le média est téléversé et visible par les autres usagers.',
          keywords: ['photo', 'image', 'médias', 'preuve', 'appareil photo', 'caméra', 'téléverser', 'galerie']
        },
        {
          question: 'Comment fonctionne le signalement hors connexion ?',
          answer: 'Si votre connexion Internet est indisponible au moment de votre alerte, AfriSOS stocke automatiquement le signalement dans votre file d’attente locale sécurisée (OfflineReportQueue). Dès que votre téléphone retrouve du réseau, l’envoi est acheminé automatiquement sans perte de données.',
          keywords: ['hors connexion', 'offline', 'sans réseau', 'file d’attente', 'queue', 'connexion coupée']
        },
        {
          question: 'Que devient mon signalement après l’envoi ?',
          answer: 'Votre signalement apparaît en temps réel sur la carte interactive. Les Sentinelles et riverains situés à proximité reçoivent une notification. Les confirmations ou infirmations des témoins font évoluer son score de fiabilité. Une fois le danger écarté, il est marqué comme résolu puis archivé.',
          keywords: ['après envoi', 'suivi', 'traitement', 'confirmation', 'résolution', 'témoins']
        },
        {
          question: 'Comment déclencher une alerte SOS d’urgence ?',
          answer: 'Appuyez sur le bouton SOS d’urgence (ou maintenez le bouton d’alerte selon votre configuration). Confirmez l’envoi pour diffuser instantanément votre position GPS exacte et votre fiche d’urgence aux contacts de secours et Sentinelles du secteur.',
          keywords: ['déclencher sos', 'bouton sos', 'panique', 'urgence immédiate', 'secours']
        }
      ]
    },
    {
      id: 'carte',
      title: '🗺️ Carte & Territoires',
      icon: <MapPin className="w-4 h-4 text-emerald-500" />,
      description: 'Navigation cartographique, zones OPEN/LOCKED, filtres & GPS',
      items: [
        {
          question: 'Comment utiliser la carte interactive ?',
          answer: 'L’onglet Carte affiche en temps réel les incidents environnants sous forme de pastilles colorées selon la gravité. Vous pouvez vous déplacer, zoomer avec deux doigts, basculer entre vue standard et vue satellite, ou appuyer sur n’importe quel marqueur pour afficher la fiche détaillée.',
          keywords: ['carte', 'utiliser carte', 'zoom', 'satellite', 'marqueurs', 'icônes', 'affichage']
        },
        {
          question: 'Que signifie une zone ouverte (OPEN) ?',
          answer: 'Une zone avec le statut « OPEN » bénéficie d’un déploiement complet AfriSOS : présence effective de Sentinelles certifiées, géolocalisation active et réactivité opérationnelle garantie.',
          keywords: ['zone ouverte', 'open', 'commune ouverte', 'déploiement', 'territoire']
        },
        {
          question: 'Que signifie une zone verrouillée (LOCKED) ?',
          answer: 'Une zone « LOCKED » est un secteur territorial en phase de pré-déploiement ou soumis à restriction administrative temporaire. La consultation reste accessible, mais certaines actions d’intervention y sont temporairement suspendues jusqu’au déploiement du réseau local.',
          keywords: ['zone verrouillée', 'locked', 'fermé', 'restreint', 'pré-déploiement', 'territoire']
        },
        {
          question: 'Pourquoi certains modules peuvent-ils être indisponibles ?',
          answer: 'L’accès aux modules est régulé par les gardes de statut (ModuleStatusGuard) selon l’état de votre commune ou d’un décret souverain. Si un module est temporairement indisponible, un message explicatif vous indique sa remise en service prochaine.',
          keywords: ['module indisponible', 'accès refusé', 'maintenance', 'garde statut', 'décret']
        },
        {
          question: 'Comment rechercher un lieu ou une adresse ?',
          answer: 'Utilisez la barre de recherche en haut de la carte. Saisissez le nom d’un quartier, d’un carrefour ou d’un édifice (ex: « Carrefour Duncan », « Plateau Mairie »). La carte se centre immédiatement sur le point sélectionné.',
          keywords: ['rechercher lieu', 'adresse', 'carrefour', 'quartier', 'barre de recherche', 'chercher']
        },
        {
          question: 'Comment choisir une position manuellement ?',
          answer: 'Si votre GPS est désactivé ou pour signaler un événement situé à un autre endroit, déplacez le curseur directement sur la carte ou indiquez manuellement le quartier et la commune dans le formulaire de signalement.',
          keywords: ['position manuelle', 'déplacer repère', 'choisir position', 'sans gps']
        },
        {
          question: 'Comment fonctionne la géolocalisation GPS ?',
          answer: 'AfriSOS utilise le capteur GPS de votre smartphone via l’API de géolocalisation. Pour une localisation précise à quelques mètres près, activez le mode « Haute précision » dans les paramètres de votre téléphone et autorisez l’accès dans votre navigateur.',
          keywords: ['gps', 'géolocalisation', 'précision', 'capteur', 'autorisation position']
        }
      ]
    },
    {
      id: 'trajet',
      title: '🚗 Trajet protégé & Guidage',
      icon: <Navigation className="w-4 h-4 text-blue-500" />,
      description: 'Calcul d’itinéraires OSRM, déviations sécurisées & protection continue',
      items: [
        {
          question: 'Comment créer un trajet protégé ?',
          answer: 'Accédez au menu latéral puis cliquez sur « Trajet protégé ». Indiquez votre destination, ajustez le point de départ si nécessaire, puis lancez le calcul de sécurité pour obtenir un itinéraire surveillé.',
          keywords: ['créer trajet', 'trajet protégé', 'planifier', 'déplacement', 'voyage']
        },
        {
          question: 'Comment choisir départ et destination ?',
          answer: 'Par défaut, le point de départ est calé sur votre position GPS actuelle. Vous pouvez taper une autre adresse de départ, puis saisir votre destination dans le champ d’arrivée ou cliquer directement sur la carte.',
          keywords: ['départ', 'destination', 'arrivée', 'choisir adresse', 'sélectionner']
        },
        {
          question: 'Comment est calculé l’itinéraire ?',
          answer: 'Le calcul repose sur le moteur routier réel OSRM (Open Source Routing Machine). L’algorithme analyse le réseau de voirie existant pour déterminer le tracé carrossable optimal tout en contournant les incidents critiques signalés.',
          keywords: ['calculer', 'itinéraire', 'osrm', 'moteur routier', 'tracé']
        },
        {
          question: 'Que signifient la distance et la durée affichées ?',
          answer: 'La distance représente la longueur totale du parcours en kilomètres. La durée est une estimation du temps de route calculée d’après les vitesses réglementaires et les ralentissements répertoriés.',
          keywords: ['distance', 'durée', 'temps', 'kilomètres', 'estimation temps']
        },
        {
          question: 'Comment fonctionne la protection active du trajet ?',
          answer: 'Tout au long de votre trajet, AfriSOS surveille les abords de votre axe. Si un barrage, un incendie ou un incident grave survient sur votre route, vous recevez une alerte sonore et visuelle immédiate avec proposition de déviation sécurisée.',
          keywords: ['protection trajet', 'déviation', 'contournement', 'alerte route', 'surveillance active']
        },
        {
          question: 'Pourquoi un itinéraire peut-il être indisponible ?',
          answer: 'Un itinéraire ne peut aboutir si les points de départ ou d’arrivée se situent en dehors du réseau routier carrossable, si une coupure réseau bloque l’interrogation du serveur de routage, ou si tous les axes d’accès sont déclarés infranchissables.',
          keywords: ['itinéraire indisponible', 'impossible de calculer', 'erreur trajet', 'route coupée']
        }
      ]
    },
    {
      id: 'notifications',
      title: '🔔 Notifications & Alertes',
      icon: <Bell className="w-4 h-4 text-purple-500" />,
      description: 'Alertes locales, communications officielles, sons & réglages',
      items: [
        {
          question: 'Pourquoi ai-je reçu cette notification ?',
          answer: 'Vous recevez une notification lorsqu’un événement pertinent se produit : un incident critique à proximité de votre zone, une mise à jour d’une alerte que vous suivez, un crédit sur votre Wallet ou un message direct de l’assistance.',
          keywords: ['pourquoi notification', 'réception alerte', 'notification reçue', 'événement local']
        },
        {
          question: 'Quelle est la différence entre Notifications et Communication & Alertes ?',
          answer: 'L’onglet Notifications (icône cloche) regroupe les alertes opérationnelles immédiates liées à votre activité et à votre quartier. La page « Communication & Alertes » (menu latéral) est le canal officiel réservé aux communiqués de sécurité publique, arrêtés officiels et messages de l’administration AfriSOS.',
          keywords: ['différence notifications', 'communication officielle', 'alertes officielles', 'canal officiel']
        },
        {
          question: 'Comment gérer mes préférences de notifications ?',
          answer: 'Rendez-vous dans les Paramètres de votre téléphone ou de votre navigateur pour autoriser ou restreindre l’envoi de notifications. Dans l’application, vous pouvez également marquer vos alertes comme lues ou supprimer l’historique.',
          keywords: ['gérer notifications', 'désactiver', 'activer', 'paramètres alertes', 'préférences']
        },
        {
          question: 'Pourquoi le son d’alerte ne retentit-il pas toujours ?',
          answer: 'Le carillon sonore in-app utilise l’API Web Audio du navigateur et retentit lorsque l’application est active au premier plan. Lorsque l’application est en veille ou fermée, la sonnerie dépend des autorisations Push de votre système Android et du mode « Ne pas déranger » de votre appareil.',
          keywords: ['son', 'sonnerie', 'silencieux', 'retentir', 'audio', 'ne pas déranger', 'veille']
        }
      ]
    },
    {
      id: 'wallet',
      title: '💰 Wallet & Paiements',
      icon: <Wallet className="w-4 h-4 text-[#D4AF37]" />,
      description: 'Recharges Mobile Money (Orange, MTN, Moov, Wave), débits & historique',
      items: [
        {
          question: 'Comment consulter mon solde Wallet ?',
          answer: 'Ouvrez le menu latéral puis cliquez sur « Portefeuille (Wallet) ». Votre solde en FCFA s’affiche directement sur la carte numérique sécurisée, avec votre statut et votre identifiant de compte.',
          keywords: ['consulter solde', 'solde wallet', 'combien', 'argent', 'compte fcfa']
        },
        {
          question: 'Comment recharger mon portefeuille avec Mobile Money ?',
          answer: 'Dans la vue Wallet, appuyez sur « Recharger », choisissez votre opérateur (Orange Money, MTN Mobile Money, Moov Money ou Wave), saisissez le montant souhaité en FCFA puis validez l’opération via le prompt USSD sécurisé sur votre téléphone.',
          keywords: ['recharger', 'orange money', 'mtn', 'moov', 'wave', 'dépôt', 'paiement mobile']
        },
        {
          question: 'Comment fonctionne le débit du portefeuille ?',
          answer: 'Votre solde n’est débité que lors d’actions volontaires : souscription d’un abonnement Sentinelle, activation d’une formule Pro Business ou paiement d’un service de dépannage partenaire. Chaque opération génère un justificatif numérique avec référence horodatée.',
          keywords: ['débit', 'prélèvement', 'facturation', 'dépense', 'achat']
        },
        {
          question: 'Où consulter l’historique de mes opérations ?',
          answer: 'Faites défiler l’écran du Wallet vers le bas. La section « Historique des transactions » détaille l’ensemble de vos recharges, paiements et transferts avec date, heure, référence unique et statut (Validé, En cours, Échoué).',
          keywords: ['historique', 'relevé', 'transactions', 'opérations', 'justificatif', 'reçu']
        },
        {
          question: 'Que faire en cas de problème ou d’échec lors d’une recharge ?',
          answer: 'Si votre compte Mobile Money a été débité sans que votre solde AfriSOS ne s’actualise sous 5 minutes, relevez le numéro de transaction de votre opérateur et cliquez sur « Contacter l’Assistance » pour une régularisation immédiate par nos conseillers.',
          keywords: ['problème recharge', 'échec paiement', 'argent débité', 'réclamation wallet', 'litige']
        }
      ]
    },
    {
      id: 'compte',
      title: '👤 Compte & Profil',
      icon: <User className="w-4 h-4 text-[#D4AF37]" />,
      description: 'Connexion Google, identité, score de confiance & profil',
      items: [
        {
          question: 'Comment créer ou connecter mon compte Google ?',
          answer: 'Accédez aux Paramètres ou cliquez sur « Se connecter avec Google ». Votre authentification est assurée instantanément par Google et Firebase Authentication, garantissant la synchronisation de vos points, badges et historique.',
          keywords: ['connexion google', 'créer compte', 'se connecter', 'authentification', 'login']
        },
        {
          question: 'Pourquoi la connexion à un compte est-elle nécessaire ?',
          answer: 'La connexion permet de lier durablement votre identité à vos points de vigilance, votre score de confiance, votre portefeuille Wallet et vos contacts d’urgence. Elle vous permet de retrouver vos données en cas de changement de smartphone.',
          keywords: ['pourquoi connexion', 'intérêt compte', 'sauvegarde données', 'changer téléphone']
        },
        {
          question: 'Comment modifier mes informations de profil ?',
          answer: 'Allez dans le menu latéral > Paramètres > MON COMPTE > cliquez sur « Éditer ». Vous pouvez mettre à jour votre nom d’affichage public, votre photo de profil et votre biographie.',
          keywords: ['modifier profil', 'changer nom', 'éditer informations', 'photo de profil']
        },
        {
          question: 'Que se passe-t-il après une déconnexion ?',
          answer: 'Toutes vos données restent sauvegardées sur les serveurs sécurisés. L’application bascule en profil « Invité » : vous conservez l’accès à la carte publique et aux alertes globales, mais vos fonctionnalités personnelles (Wallet, badges, points) restent masquées jusqu’à reconnexion.',
          keywords: ['déconnexion', 'se déconnecter', 'mode invité', 'quitter compte']
        }
      ]
    },
    {
      id: 'securite',
      title: '🔐 Sécurité & Confidentialité',
      icon: <Lock className="w-4 h-4 text-rose-500" />,
      description: 'Protection de la vie privée, accès position GPS & chiffrement',
      items: [
        {
          question: 'Pourquoi AfriSOS utilise-t-il ma position géographique ?',
          answer: 'Votre position GPS est utilisée exclusivement pour afficher les risques à proximité, sécuriser vos trajets et permettre l’envoi ciblé des secours en cas d’urgence SOS. Elle n’est jamais commercialisée ni cédée à des tiers.',
          keywords: ['pourquoi position', 'vie privée', 'gps utilisé', 'confidentialité', 'traçage']
        },
        {
          question: 'Ma position GPS est-elle partagée en permanence ?',
          answer: 'Non. Votre position n’est relevée que lorsque vous consultez la carte de vigilance, naviguez en trajet protégé ou déclenchez un SOS. AfriSOS ne procède à aucun pistage d’arrière-plan non sollicité.',
          keywords: ['position permanente', 'partage continu', 'espionnage', 'fond de tâche']
        },
        {
          question: 'Qui peut voir mes signalements ?',
          answer: 'Les signalements publics sont visibles par les Sentinelles et citoyens du secteur avec votre nom public choisi. Vos données privées (numéro de téléphone personnel, adresse e-mail) ne sont jamais exposées publiquement.',
          keywords: ['qui voit', 'visibilité signalement', 'anonymat', 'données privées']
        },
        {
          question: 'Comment mes données personnelles sont-elles protégées ?',
          answer: 'Toutes les communications transitent par des protocoles chiffrés HTTPS/TLS. Les données sont hébergées sur une infrastructure cloud Firestore sécurisée par des règles d’accès souveraines (RBAC) strictes.',
          keywords: ['protection données', 'chiffrement', 'sécurité cloud', 'rgpd', 'firestore rules']
        }
      ]
    },
    {
      id: 'pwa',
      title: '📱 Application & Mode Hors-Ligne',
      icon: <Smartphone className="w-4 h-4 text-cyan-500" />,
      description: 'Installation PWA (Android / iOS), cache Service Worker & autonomie',
      items: [
        {
          question: 'Comment installer l’application AfriSOS sur mon smartphone ?',
          answer: 'AfriSOS est une Progressive Web App (PWA). Sur Android (Chrome), appuyez sur le menu (3 points) puis sur « Installer l’application » ou « Ajouter à l’écran d’accueil ». Sur iPhone (Safari), touchez le bouton Partager puis « Sur l’écran d’accueil ». L’icône s’installe instantanément sans passer par les magasins d’applications.',
          keywords: ['installer', 'pwa', 'télécharger', 'écran d’accueil', 'android', 'iphone', 'safari', 'chrome']
        },
        {
          question: 'AfriSOS fonctionne-t-il hors connexion ?',
          answer: 'Oui. Grâce au Service Worker et au cache local, les écrans consultés, le guide de survie et la carte de votre quartier restent lisibles hors réseau. De plus, vos signalements créés sans réseau sont stockés et synchronisés automatiquement dès le rétablissement de la connexion.',
          keywords: ['hors connexion', 'offline', 'sans internet', 'service worker', 'cache']
        },
        {
          question: 'Que se passe-t-il lorsque je ferme l’application ?',
          answer: 'Lorsque l’application est fermée, elle n’utilise plus la batterie ni le processeur de votre appareil. Les alertes d’urgence critiques continuent d’être délivrées par le service de notifications Push de votre système d’exploitation.',
          keywords: ['fermer application', 'batterie', 'veille', 'arrière-plan']
        },
        {
          question: 'Pourquoi une fonction peut-elle être temporairement indisponible ?',
          answer: 'Certaines fonctionnalités requièrent un échange en temps réel avec les serveurs ou peuvent faire l’objet d’une maintenance programmée. Si votre réseau est trop faible ou si un composant fait l’objet d’une mise à jour, un message d’état clair vous en informe.',
          keywords: ['indisponible', 'panne', 'maintenance', 'fonctionnalité bloquée']
        }
      ]
    },
    {
      id: 'pro',
      title: '🏢 AfriSOS Pro Business',
      icon: <Briefcase className="w-4 h-4 text-indigo-500" />,
      description: 'Comptes entreprises, gestion de flotte, véhicules & collaborateurs',
      items: [
        {
          question: 'Qu’est-ce qu’AfriSOS Pro Business ?',
          answer: 'AfriSOS Pro est la solution conçue pour les entreprises, transporteurs, commerces et ONG. Elle permet de surveiller la sécurité des convois, gérer une flotte de véhicules, coordonner des collaborateurs sur le terrain et accéder à des alertes logistiques prioritaires.',
          keywords: ['afrisos pro', 'pro business', 'entreprise', 'flotte', 'professionnel', 'société']
        },
        {
          question: 'Comment créer un compte entreprise ?',
          answer: 'Ouvrez le menu latéral > « AfriSOS Pro ». Remplissez le formulaire de création avec la raison sociale de votre entreprise, le secteur d’activité (Transport, Logistique, Commerce, etc.), le numéro RCCM et votre e-mail professionnel.',
          keywords: ['créer entreprise', 'compte pro', 'rccm', 'raison sociale', 'société']
        },
        {
          question: 'Comment ajouter un véhicule à ma flotte ?',
          answer: 'Depuis le tableau de bord Pro, ouvrez la section Flottes > « Ajouter un véhicule ». Renseignez le numéro d’immatriculation, la marque, le modèle, le type (Moto, Berline, Camionnette, Poids lourd) et assignez un chauffeur attitré.',
          keywords: ['ajouter véhicule', 'flotte', 'camion', 'moto', 'immatriculation', 'voiture']
        },
        {
          question: 'Comment ajouter un collaborateur et lui attribuer un rôle ?',
          answer: 'Dans le tableau de bord Pro > section Collaborateurs > « Ajouter un membre ». Saisissez son nom, son e-mail et choisissez son rôle : Propriétaire (OWNER), Administrateur (ADMIN), Chauffeur (DRIVER), Répartiteur (DISPATCHER) ou Agent (AGENT).',
          keywords: ['collaborateur', 'membre', 'inviter', 'chauffeur', 'rôle', 'admin', 'dispatcher']
        },
        {
          question: 'Comment résilier ou modifier mon abonnement Pro ?',
          answer: 'Vous pouvez ajuster ou résilier votre formule d’abonnement à tout moment depuis les Paramètres Pro de votre compte ou en sollicitant directement un conseiller du support dédié.',
          keywords: ['résilier pro', 'changer formule', 'modifier abonnement pro', 'désabonnement']
        }
      ]
    },
    {
      id: 'sentinelle',
      title: '🛰️ Réseau Sentinelle & Badges',
      icon: <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />,
      description: 'Score de confiance, points de vigilance & statut Sentinelle Officielle',
      items: [
        {
          question: 'Comment devenir Sentinelle Officielle du Quartier ?',
          answer: 'Participez activement à la vie citoyenne en émettant des signalements véridiques et confirmés. Dès que vous atteignez 500 points de vigilance et maintenez un Score de Confiance supérieur à 80, le badge officiel de Sentinelle vous est automatiquement décerné.',
          keywords: ['devenir sentinelle', 'sentinelle officielle', 'badge sentinelle', 'vigilance', 'quartier']
        },
        {
          question: 'Qu’est-ce que le Score de Confiance AfriSOS ?',
          answer: 'Votre score de confiance varie entre 0 et 100. Il augmente au fur et à mesure que vos signalements sont validés sur le terrain par d’autres témoins ou sentinelles. Il diminue en cas de faux signalements répétés afin de protéger le réseau contre les fausses alertes.',
          keywords: ['score de confiance', 'confiance', 'fiabilité', 'score', 'réputation']
        },
        {
          question: 'À quoi servent les points gagnés ?',
          answer: 'Les points accumulés valorisent votre contribution civique, débloquent des grades honorifiques (Sentinelle d’Or, Gardien Territorial, Élite) et confèrent une priorité immédiate lors de la publication de vos alertes sur la carte.',
          keywords: ['points', 'points gagnés', 'grades', 'récompenses', 'honneur']
        }
      ]
    },
    {
      id: 'assistance',
      title: '🎧 Assistance & Support',
      icon: <MessageSquare className="w-4 h-4 text-[#D4AF37]" />,
      description: 'Canal direct et sécurisé avec l’équipe officielle AfriSOS',
      items: [
        {
          question: 'Comment contacter directement l’équipe d’assistance ?',
          answer: 'Appuyez sur le bouton « Démarrer une conversation » en haut de cette page ou dans le menu d’aide. Vous serez mis en relation directe et sécurisée avec un conseiller officiel AfriSOS.',
          keywords: ['contacter assistance', 'support client', 'parler conseiller', 'aide humaine', 'service client']
        },
        {
          question: 'Quels sont les horaires et délais de réponse du support ?',
          answer: contactSettings?.supportHours
            ? `Les plages d’assistance sont les suivantes : ${contactSettings.supportHours}. Le délai de réponse varie selon le mode affiché (en ligne ou réponse sous 24 h).`
            : 'La prise en charge est assurée selon le mode de disponibilité en vigueur (en ligne ou réponse sous 24 h). Les demandes soumises via la messagerie du support sont traitées dès qu\'un conseiller prend le relais.',
          keywords: ['délai réponse', 'horaires', 'disponibilité', 'temps attente', 'quand répondent-ils']
        }
      ]
    }
  ];

  const totalQuestionsCount = faqCategories.reduce((sum, cat) => sum + cat.items.length, 0);

  const filteredCategories = faqCategories.map(cat => {
    if (selectedCategory !== 'all' && cat.id !== selectedCategory) {
      return { ...cat, items: [] };
    }
    if (!searchQuery.trim()) return cat;

    const query = searchQuery.toLowerCase().trim();
    const matchingItems = cat.items.filter(item => {
      const matchQ = item.question.toLowerCase().includes(query);
      const matchA = item.answer.toLowerCase().includes(query);
      const matchKw = item.keywords?.some(kw => 
        kw.toLowerCase().includes(query) || query.includes(kw.toLowerCase())
      );
      return matchQ || matchA || matchKw;
    });

    return {
      ...cat,
      items: matchingItems
    };
  }).filter(cat => cat.items.length > 0);

  const toggleItem = (key: string) => {
    setOpenItemKey(openItemKey === key ? null : key);
  };

  return (
    <div className="w-full max-w-2xl mx-auto pb-28 space-y-5 animate-in fade-in duration-200 text-[#171513] dark:text-[#F5F1E6]">
      
      {/* 1. Top Bar Partagée */}
      <PageHeader
        title="Aide & Assistance (FAQ)"
        subtitle="Base de connaissances & réponses certifiées AfriSOS"
        icon={HelpCircle}
        onBack={onBack}
        rightAction={
          <button
            onClick={onOpenSupportChat}
            className="px-3 py-1.5 rounded-xl bg-[var(--gold)] text-black font-extrabold text-xs flex items-center gap-1.5 hover:brightness-110 transition-all shadow-xs shrink-0 cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Support</span>
          </button>
        }
      />

      {/* 2. Primary CTA Banner for Human Support Chat */}
      {chatLinkSub.visible && (
        <div className={`p-4 rounded-3xl bg-gradient-to-br from-[#FAF7F0] via-white to-[#F5F1E6] dark:from-[#1C160B] dark:via-[#0F0D09] dark:to-[#0A0A0A] border border-[#D4AF37]/40 shadow-xs space-y-3 ${!chatLinkSub.active ? 'opacity-50 pointer-events-none select-none' : ''}`}>
          {!chatLinkSub.active && (
            <div className="p-2 mb-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0 text-amber-500" />
              <span>
                Le chat en direct est temporairement suspendu. {hasAnyContact ? (
                  <>Contactez le support : {contactSettings?.email && <span>{contactSettings.email}</span>} {contactSettings?.phone && <span className="font-mono">({contactSettings.phone})</span>}</>
                ) : (
                  <span>Contact bientôt disponible.</span>
                )}
              </span>
            </div>
          )}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-[#D4AF37] text-black font-bold shadow-xs shrink-0">
                <MessageSquare className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-black text-[#171513] dark:text-white font-serif">
                    Conseiller AfriSOS en Direct
                  </h3>
                  {(() => {
                    const badge = getAvailabilityBadge();
                    return (
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold border flex items-center gap-1 ${badge.classes}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                        {badge.label}
                      </span>
                    );
                  })()}
                </div>
                <p className="text-[11px] text-[#57524D] dark:text-gray-300 mt-0.5 leading-snug">
                  {hasAnyContact ? (
                    <>
                      Vous ne trouvez pas la réponse à votre situation ? Échangez directement avec un conseiller officiel
                      {contactSettings?.email && <> (<strong>{contactSettings.email}</strong>{contactSettings?.phone ? ` • ${contactSettings.phone}` : ''})</>}
                      {!contactSettings?.email && contactSettings?.phone && <> ({contactSettings.phone})</>}.
                    </>
                  ) : (
                    <>Contact bientôt disponible. Échangez avec un conseiller officiel dès l'ouverture des canaux.</>
                  )}
                </p>
              </div>
            </div>
          </div>

          <button
            onClick={onOpenSupportChat}
            disabled={!chatLinkSub.active}
            className="w-full min-h-[48px] py-3 px-4 rounded-2xl bg-[#D4AF37] hover:bg-[#b5952f] text-black font-extrabold text-xs flex items-center justify-center gap-2 transition-all shadow-xs active:scale-[0.99] cursor-pointer"
          >
            <MessageSquare className="w-4 h-4" />
            <span>Démarrer une conversation avec un conseiller</span>
          </button>
        </div>
      )}

      {/* Guaranteed Support Contact Info (Minimal Access / Real-Time from appSettings/contact) */}
      <div className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-[#111114] border border-[#E5E0D5] dark:border-gray-800 text-[11px] text-gray-400 flex items-center justify-between">
        {hasAnyContact ? (
          <>
            <span>Support direct : <strong className="text-[#D4AF37]">{contactSettings?.email || 'Conseiller disponible'}</strong></span>
            {contactSettings?.phone && <span className="font-mono">{contactSettings.phone}</span>}
          </>
        ) : (
          <span className="text-gray-400 font-medium">Contact bientôt disponible</span>
        )}
      </div>

      {/* 3. Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input 
          type="text" 
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Rechercher une question (ex: Wallet, SOS, Trajet, GPS, PWA)..."
          className="w-full pl-10 pr-16 py-3 rounded-2xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white placeholder-gray-400 focus:border-[#D4AF37] outline-none shadow-xs transition-all"
        />
        {searchQuery && (
          <button
            onClick={() => setSearchQuery('')}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-[#6B6661] dark:text-gray-400 hover:text-[#D4AF37] cursor-pointer"
          >
            Effacer
          </button>
        )}
      </div>

      {/* 4. Category Filter Chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        <button
          onClick={() => setSelectedCategory('all')}
          className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold whitespace-nowrap transition-all cursor-pointer ${
            selectedCategory === 'all'
              ? 'bg-[#D4AF37] text-black shadow-xs'
              : 'bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white'
          }`}
        >
          Tout voir ({totalQuestionsCount})
        </button>
        {faqCategories.map(cat => (
          <button
            key={cat.id}
            onClick={() => setSelectedCategory(cat.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
              selectedCategory === cat.id
                ? 'bg-[#D4AF37] text-black shadow-xs'
                : 'bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white'
            }`}
          >
            {cat.icon}
            <span>{cat.title}</span>
            <span className="text-[10px] opacity-70">({cat.items.length})</span>
          </button>
        ))}
      </div>

      {/* 5. FAQ Accordion Sections */}
      {faqSub.visible && (
        <div className={`space-y-4 ${!faqSub.active ? 'opacity-50 pointer-events-none select-none' : ''}`}>
          {!faqSub.active && (
            <div className="p-3 mb-2 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0 text-amber-500" />
              <span>La FAQ interactive est temporairement suspendue.</span>
            </div>
          )}
        {filteredCategories.length === 0 ? (
          <div className="p-8 text-center bg-white dark:bg-[#0A0A0A] rounded-3xl border border-[#E5E0D5] dark:border-gray-800 text-gray-400 space-y-2">
            <HelpCircle className="w-8 h-8 text-[#D4AF37] mx-auto opacity-60" />
            <p className="text-xs font-bold text-[#171513] dark:text-white">Aucun article ne correspond à votre recherche.</p>
            <p className="text-[11px] text-[#6B6661] dark:text-gray-400">Essayez d'autres mots-clés ou posez directement votre question à notre équipe.</p>
            <button
              onClick={onOpenSupportChat}
              className="mt-2 px-4 py-2 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Contacter l'Assistance</span>
            </button>
          </div>
        ) : (
          filteredCategories.map(category => (
            <div key={category.id} className="p-4 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 shadow-xs space-y-3">
              <div className="flex items-center gap-2 pb-2 border-b border-[#E5E0D5] dark:border-gray-800/80">
                {category.icon}
                <div>
                  <h3 className="text-xs font-black uppercase tracking-wider text-[#171513] dark:text-white">
                    {category.title}
                  </h3>
                  <p className="text-[10px] text-[#6B6661] dark:text-gray-400">
                    {category.description}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                {category.items.map((item, idx) => {
                  const key = `${category.id}-${idx}`;
                  const isOpen = openItemKey === key;

                  return (
                    <div 
                      key={key}
                      className="rounded-2xl bg-[#FAF7F0] dark:bg-[#111114] border border-[#E5E0D5] dark:border-gray-800/80 overflow-hidden transition-all"
                    >
                      <button
                        onClick={() => toggleItem(key)}
                        className="w-full p-3.5 text-left flex items-center justify-between gap-3 hover:bg-[#EFECE3] dark:hover:bg-white/5 transition-colors cursor-pointer"
                      >
                        <span className="text-xs font-bold text-[#171513] dark:text-white leading-snug">
                          {item.question}
                        </span>
                        {isOpen ? (
                          <ChevronUp className="w-4 h-4 text-[#D4AF37] shrink-0" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-[#6B6661] dark:text-gray-400 shrink-0" />
                        )}
                      </button>

                      {isOpen && (
                        <div className="px-3.5 pb-3.5 pt-1 text-[11px] text-[#57524D] dark:text-gray-300 leading-relaxed border-t border-[#E5E0D5] dark:border-gray-800/60 animate-in fade-in duration-150">
                          {item.answer}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
      )}

    </div>
  );
};

/**
 * SupportAssistantService - Moteur d'Assistance IA pour le Support AfriSOS
 * 
 * RÈGLES STRICTES :
 * - Ce n'est PAS le Copilote AfriSOS (qui s'occupe de la géolocalisation et des incidents de terrain).
 * - C'est un moteur de FAQ intelligent et vérifié basé sur les données réelles du projet AfriSOS.
 * - Si la question est connue dans la base de connaissances du projet -> réponse immédiate et exacte.
 * - Si la question sort du périmètre -> réponse transparente :
 *   « Cette question nécessite l'intervention d'un conseiller AfriSOS. »
 * - L'IA n'invente jamais de fausses réponses.
 */

export interface FAQItem {
  id: string;
  category: string;
  question: string;
  answer: string;
  keywords: string[];
}

export const SUPPORT_KNOWLEDGE_BASE: FAQItem[] = [
  {
    id: 'faq_wallet',
    category: 'Wallet & Paiement',
    question: 'Comment recharger mon Wallet avec Mobile Money ?',
    answer: 'Allez dans le menu latéral > Wallet AfriSOS > cliquez sur "Recharger". Sélectionnez votre opérateur (Orange Money, MTN Mobile Money, Moov Money ou Wave), saisissez le montant en FCFA et validez sur votre téléphone via le prompt USSD sécurisé.',
    keywords: ['wallet', 'recharge', 'recharger', 'orange', 'mtn', 'moov', 'wave', 'solde', 'mobile money', 'payer', 'argent', 'retrait']
  },
  {
    id: 'faq_sos',
    category: 'Urgences & SOS',
    question: 'Comment déclencher une alerte SOS d’urgence ?',
    answer: 'Appuyez sur le bouton central "SIGNALER" ou "SOS" de la barre de navigation. Sélectionnez la catégorie de l’incident et confirmez l’envoi. L’alerte est transmise instantanément au réseau des sentinelles et aux forces de secours selon votre zone.',
    keywords: ['sos', 'urgence', 'danger', 'déclencher', 'agression', 'accident', 'alerte', 'panique']
  },
  {
    id: 'faq_google_auth',
    category: 'Compte & Sécurité',
    question: 'Comment connecter ou synchroniser mon compte Google ?',
    answer: 'Accédez aux Paramètres ou cliquez sur "Se connecter avec Google". Votre compte sera instantanément synchronisé avec vos badges, votre historique et vos points Sentinelle grâce à Firebase Authentication.',
    keywords: ['google', 'connexion', 'connecter', 'compte', 'email', 'authentification', 'profil', 'mot de passe']
  },
  {
    id: 'faq_trust_score',
    category: 'Compte & Sécurité',
    question: 'Qu’est-ce que le Score de Confiance AfriSOS et comment l\'augmenter ?',
    answer: 'Votre score de confiance varie entre 0 et 100. Il augmente chaque fois que vous émettez des signalements réels validés par d\'autres témoins ou sentinelles. Il diminue en cas de faux signalements répétés.',
    keywords: ['score', 'confiance', 'fiabilité', 'points', 'réputation']
  },
  {
    id: 'faq_sentinelle_points',
    category: 'Sentinelles & Badges',
    question: 'Comment devenir Sentinelle Officielle et à quoi servent les points ?',
    answer: 'Accumulez des points de vigilance en effectuant des signalements utiles et certifiés dans votre quartier. Dès 500 points et un score de confiance supérieur à 80, le badge officiel vous est décerné pour participer à la modération de zone.',
    keywords: ['sentinelle', 'badge', 'point', 'points', 'grade', 'or', 'élite', 'vétéran']
  },
  {
    id: 'faq_trip_protection',
    category: 'Trajet protégé',
    question: 'Comment fonctionne le Trajet protégé ?',
    answer: 'Le Trajet protégé calcule votre itinéraire via le moteur routier réel OSRM et croise chaque segment avec les incidents actifs, routes barrées et manifestations. En cas de danger sur l\'axe, une déviation sécurisée vous est proposée.',
    keywords: ['trajet', 'itinéraire', 'route', 'b6', 'protection', 'navigation', 'guidage', 'déplacement']
  },
  {
    id: 'faq_territory_status',
    category: 'Territoires & Carte',
    question: 'Pourquoi certaines communes ou zones sont-elles affichées LOCKED (verrouillées) ?',
    answer: 'AfriSOS déploie ses services de surveillance commune par commune pour garantir la présence effective de sentinelles formées. Une zone LOCKED est en cours de pré-déploiement et s\'ouvrira dès que le réseau local sera opérationnel.',
    keywords: ['territoire', 'locked', 'open', 'verrouillé', 'zone', 'commune', 'déploiement', 'ville', 'carte']
  },
  {
    id: 'faq_abonnements_pro',
    category: 'Abonnements & Pro',
    question: 'Quelle est la différence entre un compte Citoyen et un compte Pro Business ?',
    answer: 'Le compte Citoyen est gratuit pour la protection civile individuelle. Le compte Pro Business est destiné aux entreprises, transporteurs et commerces souhaitant surveiller leurs convois, leurs flottes et sécuriser leurs établissements.',
    keywords: ['abonnement', 'pro', 'business', 'entreprise', 'formule', 'pass', 'tarif', 'prix']
  },
  {
    id: 'faq_support_contact',
    category: 'Assistance',
    question: 'Quels sont les horaires et délais de réponse du support ?',
    answer: 'La prise en charge est assurée directement selon le mode de disponibilité actif (en ligne ou réponse sous 24 h). Les demandes soumises via la messagerie du support sont traitées dès qu\'un conseiller est disponible.',
    keywords: ['horaires', 'délai', 'humain', 'conseiller', 'téléphone', 'joindre', 'contact', 'équipe']
  }
];

export interface AssistantAnswerResult {
  matched: boolean;
  answer: string;
  matchedQuestion?: string;
  category?: string;
  suggestionEscalate?: boolean;
}

export class SupportAssistantService {
  /**
   * Analyse la question de l'utilisateur avec la base de connaissances du projet
   */
  static evaluateQuestion(userQuery: string): AssistantAnswerResult {
    const raw = (userQuery || '').toLowerCase().trim();
    if (!raw) {
      return {
        matched: false,
        answer: 'Veuillez saisir votre question pour que je puisse vous aider.',
        suggestionEscalate: false
      };
    }

    // Recherche de correspondance exacte ou pondérée par mots-clés
    let bestMatch: FAQItem | null = null;
    let highestScore = 0;

    for (const item of SUPPORT_KNOWLEDGE_BASE) {
      let score = 0;
      
      // Correspondance dans la question
      const qLower = item.question.toLowerCase();
      if (raw.includes(qLower) || qLower.includes(raw)) {
        score += 10;
      }

      // Correspondance sur les mots-clés spécifiques
      for (const kw of item.keywords) {
        if (raw.includes(kw.toLowerCase())) {
          score += 3;
        }
      }

      if (score > highestScore && score >= 3) {
        highestScore = score;
        bestMatch = item;
      }
    }

    if (bestMatch) {
      return {
        matched: true,
        answer: bestMatch.answer,
        matchedQuestion: bestMatch.question,
        category: bestMatch.category,
        suggestionEscalate: false
      };
    }

    // Si la question sort du périmètre de la base de connaissances
    return {
      matched: false,
      answer: "Cette question nécessite l'intervention d'un conseiller AfriSOS.",
      suggestionEscalate: true
    };
  }

  /**
   * Liste des questions fréquentes pour affichage sous forme de puces d'accès rapide
   */
  static getQuickFaqTopics(): { id: string; label: string; question: string }[] {
    return [
      { id: 'wallet', label: '💰 Recharge Wallet & Paiement', question: 'Comment recharger mon Wallet avec Mobile Money ?' },
      { id: 'sos', label: '🚨 Déclenchement alerte SOS', question: 'Comment déclencher une alerte SOS d’urgence ?' },
      { id: 'trajet', label: '🧭 Trajet protégé & Déviations', question: 'Comment fonctionne le Trajet protégé ?' },
      { id: 'territoire', label: '📍 Territoires OPEN / LOCKED', question: 'Pourquoi certaines communes ou zones sont-elles affichées LOCKED (verrouillées) ?' },
      { id: 'sentinelle', label: '🛰️ Score & Points Sentinelle', question: 'Comment devenir Sentinelle Officielle et à quoi servent les points ?' },
      { id: 'pro', label: '💼 Comptes Pro Business', question: 'Quelle est la différence entre un compte Citoyen et un compte Pro Business ?' }
    ];
  }
}

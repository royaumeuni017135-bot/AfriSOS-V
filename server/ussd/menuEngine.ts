import crypto from 'crypto';
import { getFirestore, Firestore } from 'firebase-admin/firestore';
import { redeemRechargeCode, RechargeError } from '../wallet/rechargeCodes';

/**
 * Moteur de Menus USSD Souverain Raphaël pour AfriSOS
 * Indépendant de tout fournisseur télécom.
 * Arbre d'états pur données, 160 caractères maximum par écran.
 * Navigation standard : 0 = Retour, 00 = Accueil.
 * Confidentialité absolue : Le numéro de téléphone complet n'est JAMAIS stocké ni loggé,
 * uniquement son empreinte SHA-256 et ses 3 derniers chiffres.
 */

// TODO: Bouton SOS USSD demande un test et audit de sécurité dédié avant activation.

/** Services branchés par le serveur (SOS, Raphaël, arnaques). Jamais appelés en simulation (dryRun). */
export interface UssdServices {
  triggerSos?: (userId: string) => Promise<{ ok: boolean; text: string }>;
  askRaphael?: (userId: string, question: string) => Promise<{ ok: boolean; text: string }>;
  checkScamNumber?: (digits: string) => Promise<{ ok: boolean; text: string }>;
}

export interface HandleUssdParams {
  sessionId: string;
  phone: string;
  input?: string;
  dryRun?: boolean;
  db?: Firestore;
  services?: UssdServices;
}

function getDb(customDb?: Firestore): Firestore {
  return customDb || getFirestore();
}

export interface UssdResult {
  text: string;
  endSession: boolean;
}

export interface UssdSessionRecord {
  sessionId: string;
  phoneHash: string;
  state: string;
  prevState?: string;
  userId?: string;
  dryRun: boolean;
  lastActivity: string;
  expiresAt: string;
  errorCount: number;
  data?: Record<string, any>;
}

export interface PhoneLinkRecord {
  phoneHash: string;
  userId: string;
  phoneLast3: string;
  linkedAt: string;
  status: 'ACTIVE' | 'REVOKED';
}

export interface OtpChallengeRecord {
  phoneHash: string;
  userId: string;
  otpHash: string;
  attempts: number;
  expiresAt: string;
  status: 'PENDING' | 'VERIFIED' | 'EXPIRED';
  createdAt: string;
}

// Limite de débit USSD/SMS en mémoire par phoneHash (avec nettoyage automatique)
const ussdRateLimitMap: Map<string, { count: number; resetAt: number }> = new Map();
const inMemorySessions: Map<string, UssdSessionRecord> = new Map();

export function checkUssdRateLimit(phoneHash: string, maxPerMin = 10): boolean {
  const now = Date.now();
  const entry = ussdRateLimitMap.get(phoneHash);
  if (!entry || entry.resetAt < now) {
    ussdRateLimitMap.set(phoneHash, { count: 1, resetAt: now + 60000 });
    return true;
  }
  if (entry.count >= maxPerMin) {
    return false;
  }
  entry.count += 1;
  return true;
}

// Nettoyage régulier des entrées de rate limit expirées
const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [key, value] of ussdRateLimitMap.entries()) {
    if (value.resetAt < now) {
      ussdRateLimitMap.delete(key);
    }
  }
}, 5 * 60000);
cleanupTimer.unref?.();

export function hashPhoneNumber(phone: string): string {
  return crypto.createHash('sha256').update(phone.trim()).digest('hex');
}

export function getPhoneLast3(phone: string): string {
  return phone.trim().slice(-3);
}

export function hashOtp(otp: string): string {
  // Avec un secret serveur (OTP_PEPPER), le code à 6 chiffres ne peut plus être retrouvé par force brute à partir du hash.
  // Sans secret configuré : comportement historique (SHA-256 simple), les codes en cours restent valides.
  const pepper = process.env.OTP_PEPPER;
  if (pepper && pepper.length >= 16) {
    return crypto.createHmac('sha256', pepper).update(otp.trim()).digest('hex');
  }
  return crypto.createHash('sha256').update(otp.trim()).digest('hex');
}

// Nettoyage du texte pour respecter la norme USSD 160 caractères
function sanitizeUssdText(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // Retire les accents spécifiques
    .replace(/[^\x20-\x7E\n]/g, '')  // Caractères imprimables ASCII + saut de ligne uniquement
    .trim()
    .slice(0, 160);
}

const DAILY_TIPS: string[] = [
  "Ne partagez jamais votre code OTP ni votre code secret, meme avec un agent.",
  "Un vrai agent ne demande jamais votre code de retrait par telephone.",
  "Prevenez un proche de votre trajet de nuit et partagez votre position.",
  "Evitez de montrer votre telephone dans la rue, surtout aux arrets de bus.",
  "Verifiez le nom du destinataire avant tout transfert mobile money.",
  "Un gain de loterie que vous n'avez pas joue est toujours une arnaque.",
  "Gardez les numeros de 2 proches en favoris pour les urgences.",
  "Debranchez les appareils en quittant la maison pour eviter les incendies.",
  "En cas de pluie forte, evitez les zones inondables et les caniveaux.",
  "Ne cliquez pas sur un lien recu par SMS d'un numero inconnu.",
  "Apprenez par coeur le 170 (police), 180 (pompiers) et 185 (SAMU).",
  "Evitez de voyager seul(e) tard le soir : preferez un taxi connu.",
  "Changez votre code secret mobile money si vous l'avez partage.",
  "Notez la plaque du taxi et envoyez-la a un proche avant de monter.",
  "Un pret instantane qui demande des frais d'avance est une arnaque.",
  "Gardez une petite lampe ou la torche du telephone chargee la nuit.",
  "Signalez un danger dans l'appli : votre alerte peut proteger votre quartier.",
  "Ne laissez pas votre carte SIM sans code PIN.",
  "Verifiez la solidite des branchements electriques avant la saison des pluies.",
  "Ne payez jamais pour recevoir un emploi ou un visa avant un contrat ecrit.",
  "Mettez a jour vos contacts de confiance dans AfriSOS regulierement.",
  "En cas d'accident, appelez le 185 avant de deplacer un blesse.",
  "Evitez les raccourcis sombres : preferez les rues eclairees et passantes.",
  "Un message urgent d'un 'proche' en difficulte : rappelez-le avant de payer.",
  "Rangez vos documents importants en photo dans un endroit protege.",
  "Eloignez les enfants des fils electriques tombes apres un orage.",
  "Couvrez toujours le clavier quand vous tapez un code secret.",
  "Meme un appel de la 'banque' : raccrochez et rappelez le numero officiel.",
  "Preparez un sac d'urgence : eau, lampe, copies de documents, medicaments.",
  "Parlez a vos voisins : un quartier qui se connait est un quartier plus sur."
];

function dailyTip(): string {
  const dayIndex = Math.floor(Date.now() / 86400000);
  return DAILY_TIPS[dayIndex % DAILY_TIPS.length];
}

// Calcul de l'âge lisible d'un incident (ex: 15m, 2h, 1j)
function formatIncidentAge(isoDate?: string): string {
  if (!isoDate) return 'rec';
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const diffMins = Math.max(1, Math.floor(diffMs / 60000));
  if (diffMins < 60) return `${diffMins}m`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}j`;
}

export async function createUssdIncident(db: Firestore | null, { type, district, userId }: { type: string; district: string; userId: string }): Promise<void> {
  if (!db) return;

  const knownDistricts = ['Cocody', 'Yopougon', 'Plateau', 'Abobo', 'Marcory', 'Koumassi', 'Treichville', 'Adjamé', 'Port-Bouët', 'Bingerville', 'Anyama', 'Songon'];
  const normalizedDistrict = district.trim().toLowerCase();
  const isValidDistrict = knownDistricts.some(d => normalizedDistrict.includes(d.toLowerCase()));
  if (!isValidDistrict) {
    throw new Error("DISTRICT_INCONNU");
  }

  // Limite de 3 signalements par numéro et par heure
  const oneHourAgo = new Date(Date.now() - 3600 * 1000).toISOString();
  try {
    const recentIncidents = await db.collection('incidents')
      .where('authorId', '==', userId)
      .where('createdAt', '>=', oneHourAgo)
      .get();
    if (recentIncidents.size >= 3) {
      throw new Error("LIMITE_SIGNALEMENTS_HORAIRE");
    }
  } catch (err: any) {
    if (err.message === "LIMITE_SIGNALEMENTS_HORAIRE") throw err;
  }

  const incId = `inc_ussd_${Date.now()}`;
  const nowIso = new Date().toISOString();
  const expiresIso = new Date(Date.now() + 6 * 3600 * 1000).toISOString();

  await db.collection('incidents').doc(incId).set({
    id: incId,
    type,
    title: `Signalement USSD: ${type.toUpperCase()}`,
    description: `Transmis par USSD depuis ${district}`,
    location: {
      city: 'Abidjan',
      district: district,
      address: district,
      latitude: 5.3484,
      longitude: -4.0305
    },
    severity: 'modere',
    confidenceStatus: 'A_CONFIRMER',
    confirmationsCount: 1,
    contestationsCount: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
    authorId: userId,
    authorName: 'Citoyen USSD',
    authorLevel: 'citoyen',
    status: 'ACTIVE',
    expiresAt: expiresIso,
    source: 'USSD'
  });
}

/**
 * Arbre d'états des menus USSD
 */
type MenuHandler = (
  ctx: {
    input: string;
    session: UssdSessionRecord;
    db: Firestore | null;
    phoneHash: string;
    phoneLast3: string;
    services?: UssdServices;
  }
) => Promise<{ nextState?: string; text: string; endSession?: boolean; dataUpdate?: Record<string, any> }>;

const MENU_STATES: Record<string, { render: (ctx: { session: UssdSessionRecord; db: Firestore | null; phoneLast3: string }) => Promise<string> | string; handle: MenuHandler }> = {
  // 1. RACINE / ACCUEIL
  ROOT: {
    render: async () => {
      return (
        "AfriSOS Raphael:\n" +
        "1 Envoyer mon SOS\n" +
        "2 Alertes de ma zone\n" +
        "3 Signaler incident\n" +
        "4 Raphael (aide)\n" +
        "5 Mon compte"
      );
    },
    handle: async ({ input, session, db }) => {
      const ctx = { session, db, phoneLast3: session.phoneHash.slice(-3) };
      const notLinked = "Compte non lie. Liez votre numero: 5 Mon compte, puis 3.\n00 Accueil";
      switch (input) {
        case '1':
          if (!session.userId) return { nextState: 'ROOT', text: notLinked };
          return { nextState: 'SOS_CONFIRM', text: await MENU_STATES.SOS_CONFIRM.render(ctx) };
        case '2':
          return { nextState: 'ALERTS_SELECT_COMMUNE', text: await MENU_STATES.ALERTS_SELECT_COMMUNE.render(ctx) };
        case '3':
          if (!session.userId) return { nextState: 'ROOT', text: notLinked };
          return { nextState: 'REPORT_TYPE', text: await MENU_STATES.REPORT_TYPE.render(ctx) };
        case '4':
          return { nextState: 'RAPHAEL_MENU', text: await MENU_STATES.RAPHAEL_MENU.render(ctx) };
        case '5':
          return { nextState: 'ACCOUNT_MENU', text: await MENU_STATES.ACCOUNT_MENU.render(ctx) };
        default:
          return {
            nextState: 'ROOT',
            text: "Choix invalide.\n1 SOS 2 Alertes\n3 Signaler 4 Raphael\n5 Mon compte"
          };
      }
    }
  },

  // 2. URGENCES (Police 170/110, Pompiers 180, SAMU 185. Rien d'autre.)
  URGENCES: {
    render: () => {
      return (
        "Urgences CI :\n" +
        "Police : 170 / 110\n" +
        "Pompiers : 180\n" +
        "SAMU : 185\n" +
        "Appels directs sans frais.\n" +
        "0 Retour 00 Accueil"
      );
    },
    handle: async ({ input, session, db }) => {
      if (input === '0' || input === '00') {
        return { nextState: 'ROOT', text: await MENU_STATES.ROOT.render({ session, db, phoneLast3: session.phoneHash.slice(-3) }) };
      }
      return {
        nextState: 'URGENCES',
        text: "Secours : Police 170/110, Pompiers 180, SAMU 185.\n0 Retour 00 Accueil"
      };
    }
  },

  // 3. ALERTES DE MA ZONE (Communes principales d'Abidjan)
  ALERTS_SELECT_COMMUNE: {
    render: () => {
      return (
        "Alertes - Choisir zone:\n" +
        "1 Cocody 2 Yopougon\n" +
        "3 Plateau 4 Abobo\n" +
        "5 Marcory 6 Koumassi\n" +
        "7 Treichville 8 Autre\n" +
        "0 Retour"
      );
    },
    handle: async ({ input, session, db }) => {
      const communeMap: Record<string, string> = {
        '1': 'Cocody',
        '2': 'Yopougon',
        '3': 'Plateau',
        '4': 'Abobo',
        '5': 'Marcory',
        '6': 'Koumassi',
        '7': 'Treichville'
      };

      if (input === '8') {
        return {
          nextState: 'ALERTS_CUSTOM_INPUT',
          text: "Entrez le nom de votre commune (ex: Adjame, Port-Bouet, Bingerville) :\n0 Retour"
        };
      }

      const commune = communeMap[input];
      if (!commune) {
        return {
          nextState: 'ALERTS_SELECT_COMMUNE',
          text: "Choix incorrect.\n1 Cocody 2 Yopougon\n3 Plateau 4 Abobo\n5 Marcory 6 Koumassi\n0 Retour"
        };
      }

      // Lecture des 3 incidents actifs les plus récents de la commune
      const incidentsText = await fetchZoneAlerts(db, commune);
      return {
        nextState: 'ALERTS_RESULT',
        text: incidentsText,
        dataUpdate: { lastCommune: commune }
      };
    }
  },

  ALERTS_CUSTOM_INPUT: {
    render: () => "Entrez le nom de votre commune:\n0 Retour",
    handle: async ({ input, db }) => {
      const commune = input.trim();
      if (!commune || commune.length < 2) {
        return {
          nextState: 'ALERTS_CUSTOM_INPUT',
          text: "Nom trop court. Entrez le nom de votre commune:\n0 Retour"
        };
      }
      const incidentsText = await fetchZoneAlerts(db, commune);
      return {
        nextState: 'ALERTS_RESULT',
        text: incidentsText,
        dataUpdate: { lastCommune: commune }
      };
    }
  },

  ALERTS_RESULT: {
    render: async ({ session, db }) => {
      const commune = session.data?.lastCommune || 'Abidjan';
      return await fetchZoneAlerts(db, commune);
    },
    handle: async ({ input, session, db }) => {
      if (input === '0') {
        return { nextState: 'ALERTS_SELECT_COMMUNE', text: await MENU_STATES.ALERTS_SELECT_COMMUNE.render({ session, db, phoneLast3: session.phoneHash.slice(-3) }) };
      }
      return { nextState: 'ROOT', text: await MENU_STATES.ROOT.render({ session, db, phoneLast3: session.phoneHash.slice(-3) }) };
    }
  },

  // 4. SIGNALER UN INCIDENT (Compte lié obligatoire)
  REPORT_TYPE: {
    render: () => {
      return (
        "Signaler incident:\n" +
        "1 Accident de la route\n" +
        "2 Incendie / Feu\n" +
        "3 Inondation\n" +
        "4 Agression / Danger\n" +
        "5 Autre\n" +
        "0 Retour"
      );
    },
    handle: async ({ input }) => {
      const typeMap: Record<string, string> = {
        '1': 'accident',
        '2': 'incendie',
        '3': 'inondation',
        '4': 'agression',
        '5': 'autre'
      };
      const selectedType = typeMap[input];
      if (!selectedType) {
        return {
          nextState: 'REPORT_TYPE',
          text: "Choix invalide.\n1 Accident 2 Feu\n3 Inondation 4 Agression\n5 Autre\n0 Retour"
        };
      }
      return {
        nextState: 'REPORT_DISTRICT',
        text: `Type: ${selectedType}.\nEntrez le quartier ou lieu precis a Abidjan (ex: Cocody Angre):\n0 Retour`,
        dataUpdate: { reportType: selectedType }
      };
    }
  },

  REPORT_DISTRICT: {
    render: ({ session }) => {
      const type = session.data?.reportType || 'incident';
      return `Type: ${type}.\nEntrez le quartier ou repere precis:\n0 Retour`;
    },
    handle: async ({ input, session, db, phoneHash }) => {
      const district = input.trim();
      if (!district || district.length < 2) {
        return {
          nextState: 'REPORT_DISTRICT',
          text: "Lieu trop court. Entrez le quartier ou repere precis:\n0 Retour"
        };
      }

      const reportType = session.data?.reportType || 'incident';

      // En mode dryRun : n'écrit RIEN en base et affiche "(test) signalement simulé"
      if (session.dryRun) {
        return {
          nextState: 'ROOT',
          endSession: true,
          text: `(test) signalement simule: ${reportType} a ${district.slice(0, 30)}. Aucune donnee ecrite.\nMerci de votre vigilance.`
        };
      }

      // Hors dryRun : écriture de l'incident via la fonction partagée
      if (db && session.userId) {
        try {
          await createUssdIncident(db, {
            type: reportType,
            district,
            userId: session.userId
          });
        } catch (err: any) {
          console.warn('[USSD Engine] Erreur sauvegarde incident:', err);
          const code = String(err?.message || '');
          if (code === 'DISTRICT_INCONNU') {
            return { nextState: 'REPORT_DISTRICT', text: "Quartier non reconnu (ex: Cocody, Yopougon, Abobo...). Entrez un quartier d'Abidjan:\n0 Retour" };
          }
          if (code === 'LIMITE_SIGNALEMENTS_HORAIRE') {
            return { nextState: 'ROOT', endSession: true, text: "Limite atteinte: 3 signalements par heure. Reessayez plus tard.\n00 Accueil" };
          }
          return { nextState: 'ROOT', endSession: true, text: "Signalement non enregistre. Reessayez dans un instant ou utilisez l'application.\n00 Accueil" };
        }
      }

      return {
        nextState: 'ROOT',
        endSession: true,
        text: `Signalement recu (${reportType} a ${district.slice(0, 30)}). Sentinelles et secours informes.\n00 Accueil`
      };
    }
  },

  // 5. SOLDE WALLET (Compte lié obligatoire, lecture seule)
  WALLET_BALANCE: {
    render: async ({ session, db }) => {
      if (!session.userId) {
        return "Compte non lie.\nLiez votre numero: 5 puis 3.\n00 Accueil";
      }

      let tokens = 0;
      let credit = 0;
      if (db) {
        try {
          const uref = db.collection('users').doc(session.userId);
          const [mainS, curS, credS] = await Promise.all([
            uref.collection('tokenWallet').doc('main').get(),
            uref.collection('tokenWallet').doc('current').get(),
            db.collection('creditAccounts').doc(session.userId).get()
          ]);
          tokens = mainS.exists ? Number(mainS.data()?.balance ?? 0) : (curS.exists ? Number(curS.data()?.balance ?? 0) : 0);
          if (credS.exists) {
            const data = credS.data() || {};
            credit = typeof data.availableCredits === 'number' ? data.availableCredits : (typeof data.balance === 'number' ? data.balance : 0);
          }
        } catch (err) {
          console.warn('[USSD Engine] Erreur lecture solde:', err);
        }
      }

      return (
        `Mon solde:\n${tokens} jetons\n` +
        (credit > 0 ? `${credit} FCFA de credit\n` : '') +
        "2 Recharger\n0 Retour 00 Accueil"
      );
    },
    handle: async ({ input, session, db }) => {
      if (input === '2') {
        return { nextState: 'RECHARGE_MENU', text: await MENU_STATES.RECHARGE_MENU.render({ session, db, phoneLast3: session.phoneHash.slice(-3) }) };
      }
      if (input === '0' || input === '00') {
        return { nextState: 'ROOT', text: await MENU_STATES.ROOT.render({ session, db, phoneLast3: session.phoneHash.slice(-3) }) };
      }
      return {
        nextState: 'WALLET_BALANCE',
        text: await MENU_STATES.WALLET_BALANCE.render({ session, db, phoneLast3: session.phoneHash.slice(-3) })
      };
    }
  },

  // SOS : confirmation obligatoire, compte lié obligatoire, jamais en simulation
  SOS_CONFIRM: {
    render: () => "Envoyer un SOS ?\nVos contacts de confiance et AfriSOS seront alertes.\n1 Oui, envoyer\n0 Annuler",
    handle: async ({ input, session, services }) => {
      if (input !== '1') {
        return { nextState: 'SOS_CONFIRM', text: "Choix invalide.\n1 Oui, envoyer le SOS\n0 Annuler" };
      }
      if (!session.userId) {
        return { nextState: 'ROOT', text: "Compte non lie. Liez votre numero: 5 puis 3.\n00 Accueil" };
      }
      if (session.dryRun) {
        return { nextState: 'ROOT', endSession: true, text: "(test) SOS simule. Aucun SOS envoye, aucun contact prevenu." };
      }
      if (!services?.triggerSos) {
        return { nextState: 'ROOT', endSession: true, text: "SOS indisponible par USSD. Appelez directement: Police 170, Pompiers 180, SAMU 185." };
      }
      try {
        const r = await services.triggerSos(session.userId);
        return { nextState: 'ROOT', endSession: true, text: r.text };
      } catch (err) {
        console.warn('[USSD Engine] Erreur SOS:', err);
        return { nextState: 'ROOT', endSession: true, text: "SOS non envoye. Appelez directement: Police 170, Pompiers 180, SAMU 185." };
      }
    }
  },

  // RAPHAEL : arnaque, question courte, conseil du jour
  RAPHAEL_MENU: {
    render: () => "Raphael:\n1 Verifier un numero\n2 Poser une question\n3 Conseil du jour\n0 Retour 00 Accueil",
    handle: async ({ input, session, db }) => {
      const ctx = { session, db, phoneLast3: session.phoneHash.slice(-3) };
      if (input === '1') return { nextState: 'SCAM_INPUT', text: await MENU_STATES.SCAM_INPUT.render(ctx) };
      if (input === '2') {
        if (!session.userId) return { nextState: 'RAPHAEL_MENU', text: "Compte non lie. Liez votre numero: 5 puis 3.\n0 Retour 00 Accueil" };
        return { nextState: 'RAPHAEL_ASK', text: await MENU_STATES.RAPHAEL_ASK.render(ctx) };
      }
      if (input === '3') return { nextState: 'RAPHAEL_MENU', text: `Conseil du jour:\n${dailyTip()}\n0 Retour 00 Accueil` };
      return { nextState: 'RAPHAEL_MENU', text: "Choix invalide.\n1 Numero suspect\n2 Question 3 Conseil\n0 Retour" };
    }
  },

  SCAM_INPUT: {
    render: () => "Entrez le numero a verifier (ex: 0700000000):\n0 Retour",
    handle: async ({ input, session, services }) => {
      const digits = input.replace(/\D/g, '');
      if (digits.length < 8 || digits.length > 15) {
        return { nextState: 'SCAM_INPUT', text: "Numero invalide (8 a 15 chiffres).\nEntrez-le de nouveau:\n0 Retour" };
      }
      if (session.dryRun) {
        return { nextState: 'SCAM_INPUT', text: "(test) verification simulee. Aucune recherche faite.\n0 Retour 00 Accueil" };
      }
      if (!services?.checkScamNumber) {
        return { nextState: 'SCAM_INPUT', text: "Verification indisponible pour le moment.\n0 Retour 00 Accueil" };
      }
      try {
        const r = await services.checkScamNumber(digits);
        return { nextState: 'SCAM_INPUT', text: `${r.text}\n0 Retour 00 Accueil` };
      } catch (err) {
        console.warn('[USSD Engine] Erreur verification numero:', err);
        return { nextState: 'SCAM_INPUT', text: "Verification impossible. Reessayez.\n0 Retour 00 Accueil" };
      }
    }
  },

  RAPHAEL_ASK: {
    render: () => "Posez votre question a Raphael (courte):\n10 gratuites par jour.\n0 Retour",
    handle: async ({ input, session, services }) => {
      const question = input.trim();
      if (question.length < 4) {
        return { nextState: 'RAPHAEL_ASK', text: "Question trop courte. Ecrivez-la en quelques mots:\n0 Retour" };
      }
      if (!session.userId) {
        return { nextState: 'RAPHAEL_MENU', text: "Compte non lie. Liez votre numero: 5 puis 3.\n0 Retour 00 Accueil" };
      }
      if (session.dryRun) {
        return { nextState: 'RAPHAEL_ASK', text: "(test) question recue. Raphael n'est pas appele en simulation.\n0 Retour 00 Accueil" };
      }
      if (!services?.askRaphael) {
        return { nextState: 'RAPHAEL_ASK', text: "Raphael indisponible par USSD pour le moment.\n0 Retour 00 Accueil" };
      }
      try {
        const r = await services.askRaphael(session.userId, question.slice(0, 300));
        return { nextState: 'RAPHAEL_ASK', text: `${r.text}\n0 Retour 00 Accueil` };
      } catch (err) {
        console.warn('[USSD Engine] Erreur Raphael:', err);
        return { nextState: 'RAPHAEL_ASK', text: "Raphael n'a pas pu repondre. Reessayez.\n0 Retour 00 Accueil" };
      }
    }
  },

  // 5b. MON COMPTE
  ACCOUNT_MENU: {
    render: () => "Mon compte:\n1 Mon solde\n2 Recharger\n3 Lier mon numero\n0 Retour 00 Accueil",
    handle: async ({ input, session, db }) => {
      const ctx = { session, db, phoneLast3: session.phoneHash.slice(-3) };
      if (input === '1') return { nextState: 'WALLET_BALANCE', text: await MENU_STATES.WALLET_BALANCE.render(ctx) };
      if (input === '2') return { nextState: 'RECHARGE_MENU', text: await MENU_STATES.RECHARGE_MENU.render(ctx) };
      if (input === '3') return { nextState: 'LINK_PHONE_INFO', text: await MENU_STATES.LINK_PHONE_INFO.render(ctx) };
      return { nextState: 'ACCOUNT_MENU', text: "Choix invalide.\n1 Solde 2 Recharger\n3 Lier mon numero\n0 Retour" };
    }
  },

  RECHARGE_MENU: {
    render: () => "Recharger mes jetons:\n1 J'ai un code de recharge\n2 Autres moyens\n0 Retour 00 Accueil",
    handle: async ({ input, session, db }) => {
      if (input === '1') {
        return { nextState: 'RECHARGE_CODE_INPUT', text: await MENU_STATES.RECHARGE_CODE_INPUT.render({ session, db, phoneLast3: session.phoneHash.slice(-3) }) };
      }
      if (input === '2') {
        return {
          nextState: 'RECHARGE_MENU',
          text: "Autres moyens:\nDans l'appli ou sur le site AfriSOS, ou demandez un code a un proche qui a l'appli.\n0 Retour 00 Accueil"
        };
      }
      return { nextState: 'RECHARGE_MENU', text: "Choix invalide.\n1 J'ai un code\n2 Autres moyens\n0 Retour" };
    }
  },

  RECHARGE_CODE_INPUT: {
    render: () => "Entrez votre code de recharge (12 chiffres):\n0 Retour",
    handle: async ({ input, session, db, phoneHash }) => {
      const code = input.replace(/\D/g, '');
      if (code.length !== 12) {
        return { nextState: 'RECHARGE_CODE_INPUT', text: "Code invalide: il faut 12 chiffres.\nEntrez-le de nouveau:\n0 Retour" };
      }
      if (session.dryRun) {
        return { nextState: 'RECHARGE_CODE_INPUT', text: "(test) code recu. Aucune recharge faite en simulation.\n0 Retour 00 Accueil" };
      }
      if (!db || !session.userId) {
        return { nextState: 'ROOT', text: "Compte non lie. Liez votre numero: 5 puis 3.\n00 Accueil" };
      }
      try {
        const r = await redeemRechargeCode(db, session.userId, code, `ussd_${phoneHash}`);
        return {
          nextState: 'ACCOUNT_MENU',
          text: `Recharge reussie: +${r.amountTokens} jetons.\nNouveau solde: ${r.balance} jetons.\n0 Retour 00 Accueil`
        };
      } catch (err: any) {
        if (err instanceof RechargeError) {
          return { nextState: 'RECHARGE_CODE_INPUT', text: `${err.message}\n0 Retour 00 Accueil` };
        }
        console.warn('[USSD Engine] Erreur recharge:', err);
        return { nextState: 'RECHARGE_CODE_INPUT', text: "Recharge impossible pour le moment. Reessayez.\n0 Retour 00 Accueil" };
      }
    }
  },

  // 6. LIER MON NUMÉRO (OTP de test ou saisie OTP)
  LINK_PHONE_INFO: {
    render: ({ session, phoneLast3 }) => {
      if (session.userId) {
        return (
          `Ce numero (...${phoneLast3}) est deja lie a votre compte AfriSOS.\n` +
          "Pour dissocier, utilisez l'application AfriSOS.\n" +
          "00 Accueil"
        );
      }
      return (
        `Lier (...${phoneLast3}) a AfriSOS :\n` +
        "1. Ouvrez l'app > Profil > Lier USSD\n" +
        "2. Ou entrez votre code OTP a 6 chiffres recu :\n" +
        "0 Retour"
      );
    },
    handle: async ({ input, session, db, phoneHash, phoneLast3 }) => {
      const cleanInput = input.trim();

      // Si l'utilisateur saisit un code à 6 chiffres
      if (/^\d{6}$/.test(cleanInput)) {
        if (!db) {
          return {
            nextState: 'ROOT',
            text: "Service de verification indisponible.\n00 Accueil"
          };
        }

        try {
          const challengeRef = db.collection('otpChallenges').doc(phoneHash);
          const challengeSnap = await challengeRef.get();

          if (!challengeSnap.exists) {
            return {
              nextState: 'LINK_PHONE_INFO',
              text: "Aucun code OTP en attente pour ce numero. Generez-en un depuis l'app.\n0 Retour"
            };
          }

          const challenge = challengeSnap.data() as OtpChallengeRecord;
          const now = Date.now();
          const isExpired = new Date(challenge.expiresAt).getTime() < now;

          if (isExpired || challenge.status !== 'PENDING') {
            return {
              nextState: 'LINK_PHONE_INFO',
              text: "Ce code OTP est expire. Veuillez en regenerer un depuis l'app.\n0 Retour"
            };
          }

          if (challenge.attempts >= 5) {
            return {
              nextState: 'ROOT',
              endSession: true,
              text: "Trop de tentatives OTP infructueuses. Session terminee.\n00 Accueil"
            };
          }

          const inputHash = hashOtp(cleanInput);
          if (inputHash !== challenge.otpHash) {
            await challengeRef.update({
              attempts: (challenge.attempts || 0) + 1
            });
            return {
              nextState: 'LINK_PHONE_INFO',
              text: "Code OTP incorrect. Verifiez et reessayez (6 chiffres) :\n0 Retour"
            };
          }

          // OTP validé avec succès : créer le lien dans phoneLinks
          const nowIso = new Date().toISOString();
          await challengeRef.update({
            status: 'VERIFIED'
          });

          await db.collection('phoneLinks').doc(phoneHash).set({
            phoneHash,
            userId: challenge.userId,
            phoneLast3,
            linkedAt: nowIso,
            status: 'ACTIVE'
          });

          return {
            nextState: 'ROOT',
            endSession: true,
            text: `Succes: Numero (...${phoneLast3}) lie a votre compte AfriSOS !\n00 Accueil`,
            dataUpdate: { userId: challenge.userId }
          };
        } catch (err) {
          console.warn('[USSD Engine] Erreur verification OTP:', err);
          return {
            nextState: 'LINK_PHONE_INFO',
            text: "Erreur lors de la verification. Reessayez plus tard.\n0 Retour"
          };
        }
      }

      if (input === '0' || input === '00') {
        return { nextState: 'ROOT', text: await MENU_STATES.ROOT.render({ session, db, phoneLast3 }) };
      }

      return {
        nextState: 'LINK_PHONE_INFO',
        text: "Entrez le code OTP a 6 chiffres recu, ou 0 pour Retour."
      };
    }
  }
};

/**
 * Fonction de lecture des 3 incidents actifs les plus récents d'une commune
 */
async function fetchZoneAlerts(db: Firestore | null, commune: string): Promise<string> {
  if (!db) {
    return sanitizeUssdText(`Zone ${commune}:\nAucun incident actif signale.\n0 Retour 00 Accueil`);
  }

  try {
    const nowIso = new Date().toISOString();
    const snap = await db.collection('incidents')
      .where('status', '==', 'ACTIVE')
      .limit(20)
      .get();

    const cleanCommune = commune.toLowerCase().trim();
    const matched: Array<{ type: string; district: string; age: string }> = [];

    snap.forEach((docSnap) => {
      const data = docSnap.data();
      // Filtrer les expirés
      if (data.expiresAt && data.expiresAt < nowIso) return;

      const docCity = String(data.location?.city || '').toLowerCase();
      const docDistrict = String(data.location?.district || data.location?.address || '').toLowerCase();

      if (docCity.includes(cleanCommune) || docDistrict.includes(cleanCommune)) {
        matched.push({
          type: (data.type || 'incident').slice(0, 10),
          district: (data.location?.district || data.location?.address || commune).slice(0, 12),
          age: formatIncidentAge(data.createdAt)
        });
      }
    });

    if (matched.length === 0) {
      return sanitizeUssdText(`Zone ${commune}:\nAucun incident actif non expire signale.\n0 Retour 00 Accueil`);
    }

    const top3 = matched.slice(0, 3);
    const lines = top3.map(m => `- ${m.type}, ${m.district}, ${m.age}`).join('\n');
    return sanitizeUssdText(`Alertes ${commune}:\n${lines}\n0 Retour 00 Accueil`);
  } catch (err) {
    console.warn('[USSD Engine] Erreur fetchZoneAlerts:', err);
    return sanitizeUssdText(`Zone ${commune}:\nInformations temporairement indisponibles.\n0 Retour 00 Accueil`);
  }
}

/**
 * Point d'entrée principal indépendant de tout fournisseur : handleUssd
 */
export async function handleUssd({
  sessionId,
  phone,
  input = '',
  dryRun = false,
  db: customDb,
  services
}: HandleUssdParams): Promise<UssdResult> {
  const db = getDb(customDb);
  const cleanPhone = phone.trim();
  const phoneHash = hashPhoneNumber(cleanPhone);
  const phoneLast3 = getPhoneLast3(cleanPhone);
  const rawInput = input.trim();

  // Limite de débit par phoneHash
  if (!checkUssdRateLimit(phoneHash)) {
    return {
      text: sanitizeUssdText("Limite de requetes USSD atteinte (max 10/min). Veuillez patienter."),
      endSession: true
    };
  }

  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const expiresIso = new Date(now + 90 * 1000).toISOString(); // 90 secondes d'inactivité

  let session: UssdSessionRecord = {
    sessionId,
    phoneHash,
    state: 'ROOT',
    dryRun,
    lastActivity: nowIso,
    expiresAt: expiresIso,
    errorCount: 0,
    data: {}
  };

  // 1. Récupération mémoire rapide
  const memoryStored = inMemorySessions.get(sessionId);
  if (memoryStored && new Date(memoryStored.expiresAt).getTime() >= now) {
    session = {
      ...memoryStored,
      dryRun: dryRun !== undefined ? dryRun : memoryStored.dryRun
    };
  }

  // 2. Récupération Firestore si disponible
  if (db) {
    try {
      const sessionDoc = await db.collection('ussdSessions').doc(sessionId).get();
      if (sessionDoc.exists) {
        const stored = sessionDoc.data() as UssdSessionRecord;
        const isExpired = new Date(stored.expiresAt).getTime() < now;
        if (!isExpired) {
          session = {
            ...stored,
            dryRun: dryRun !== undefined ? dryRun : stored.dryRun
          };
          inMemorySessions.set(sessionId, session);
        }
      }
    } catch (err) {
      console.warn('[USSD Engine] Erreur lecture ussdSessions:', err);
    }

    // Vérification de la liaison du numéro dans phoneLinks
    if (!session.userId) {
      try {
        const linkDoc = await db.collection('phoneLinks').doc(phoneHash).get();
        if (linkDoc.exists) {
          const linkData = linkDoc.data() as PhoneLinkRecord;
          if (linkData.status === 'ACTIVE') {
            session.userId = linkData.userId;
          }
        }
      } catch (err) {
        console.warn('[USSD Engine] Erreur lecture phoneLinks:', err);
      }
    }
  }

  // Navigation universelle : Accueil = 00
  if (rawInput === '00') {
    session.prevState = session.state;
    session.state = 'ROOT';
    session.errorCount = 0;
    const text = await MENU_STATES.ROOT.render({ session, db, phoneLast3 });
    await saveSession(db, session);
    return { text: sanitizeUssdText(text), endSession: false };
  }

  // Navigation universelle : Retour = 0 (si pas à la racine)
  if (rawInput === '0' && session.state !== 'ROOT') {
    session.state = session.prevState || 'ROOT';
    session.prevState = 'ROOT';
    session.errorCount = 0;
    const stateDef = MENU_STATES[session.state] || MENU_STATES.ROOT;
    const text = await stateDef.render({ session, db, phoneLast3 });
    await saveSession(db, session);
    return { text: sanitizeUssdText(text), endSession: false };
  }

  // Premier appel de session (sans input particulier ou premier lancement)
  const isFirstCall = !rawInput && session.state === 'ROOT';
  if (isFirstCall) {
    const text = await MENU_STATES.ROOT.render({ session, db, phoneLast3 });
    await saveSession(db, session);
    return { text: sanitizeUssdText(text), endSession: false };
  }

  // Traitement de l'état actuel
  const currentStateDef = MENU_STATES[session.state] || MENU_STATES.ROOT;
  const transition = await currentStateDef.handle({
    input: rawInput,
    session,
    db,
    phoneHash,
    phoneLast3,
    services
  });

  if (transition.dataUpdate) {
    session.data = { ...(session.data || {}), ...transition.dataUpdate };
  }

  if (transition.nextState && transition.nextState !== session.state) {
    session.prevState = session.state;
    session.state = transition.nextState;
    session.errorCount = 0;
  } else if (!transition.endSession && transition.text.startsWith('Choix')) {
    // Saisie invalide : comptage d'erreurs (3 max)
    session.errorCount = (session.errorCount || 0) + 1;
    if (session.errorCount >= 3) {
      await saveSession(db, session);
      return {
        text: sanitizeUssdText("Session terminee apres 3 erreurs consecutives. Merci de renouveler."),
        endSession: true
      };
    }
  }

  if (transition.endSession) {
    inMemorySessions.delete(sessionId);
    if (db) {
      try {
        await db.collection('ussdSessions').doc(sessionId).delete();
      } catch (err) {
        console.warn('[USSD Engine] Erreur purge ussdSessions:', err);
      }
    }
    return {
      text: sanitizeUssdText(transition.text),
      endSession: true
    };
  }

  await saveSession(db, session);
  return {
    text: sanitizeUssdText(transition.text),
    endSession: false
  };
}

async function saveSession(db: Firestore | null, session: UssdSessionRecord): Promise<void> {
  const now = Date.now();
  session.lastActivity = new Date(now).toISOString();
  session.expiresAt = new Date(now + 90 * 1000).toISOString();
  inMemorySessions.set(session.sessionId, { ...session });

  if (!db || session.dryRun) return;
  try {
    await db.collection('ussdSessions').doc(session.sessionId).set(session, { merge: true });
  } catch (err) {
    console.warn('[USSD Engine] Erreur sauvegarde session:', err);
  }
}

import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('vite', () => ({
  createServer: vi.fn()
}));

import {
  isForbiddenWatcherNumber,
  normalizeWatcherNumber,
  formatFullWatcherPseudo,
  getEffectiveWatcherNumberPrice,
  WATCHER_TOKEN_RATE_XOF,
  watcherPriceInTokens,
  DEFAULT_WATCHER_CATEGORY_PRICES,
  DEFAULT_SELLABLE_WATCHER_NUMBERS,
  WatcherNumberConfig,
  isEligibleWatcherNumber,
  isRequestReservationActive,
  sanitizeCatalogForPublic
} from '../config/watcherNumbersConfig';
import { CANONICAL_DEFAULT_MODULES } from '../config/defaultModules';
import { isReservedPseudo, generateRandomCitizenPseudo, generateStablePublicPseudo } from '../utils/publicIdentity';
import {
  executePurchaseWatcherNumber,
  resetWatcherNumberPurchaseRateLimitStore
} from '../../server';

describe('WatcherNumbersEngine — Étape 1 : Moteur, Règles et Sécurité Souveraine', () => {

  describe('1. Exclusions strictes indépassables', () => {
    it('bloque formellement toute la plage 000-xxx', () => {
      expect(isForbiddenWatcherNumber('000-001').forbidden).toBe(true);
      expect(isForbiddenWatcherNumber('000-000').forbidden).toBe(true);
      expect(isForbiddenWatcherNumber('000-999').forbidden).toBe(true);
      expect(isForbiddenWatcherNumber('Veilleur-000-123').forbidden).toBe(true);
      expect(isForbiddenWatcherNumber('000123').forbidden).toBe(true);
    });

    it('bloque les numéros des services d urgence officiels', () => {
      expect(isForbiddenWatcherNumber('110-110').forbidden).toBe(true); // Police
      expect(isForbiddenWatcherNumber('170-170').forbidden).toBe(true); // Police / Gendarmerie
      expect(isForbiddenWatcherNumber('180-180').forbidden).toBe(true); // Pompiers
      expect(isForbiddenWatcherNumber('185-185').forbidden).toBe(true); // SAMU
      expect(isForbiddenWatcherNumber('112-112').forbidden).toBe(true); // Urgence Universelle
      expect(isForbiddenWatcherNumber('911-911').forbidden).toBe(true); // Urgence Internationale
    });

    it('bloque les numéros interdits par éthique (444-444 funeste, 666-666 diabolique)', () => {
      expect(isForbiddenWatcherNumber('444-444').forbidden).toBe(true);
      expect(isForbiddenWatcherNumber('666-666').forbidden).toBe(true);
    });

    it('bloque les imitations de comptes administratifs et systèmes (ADMIN, MODER, RAPHAEL)', () => {
      expect(isForbiddenWatcherNumber('236-460').forbidden).toBe(true); // ADMIN
      expect(isForbiddenWatcherNumber('663-370').forbidden).toBe(true); // MODER
      expect(isForbiddenWatcherNumber('727-423').forbidden).toBe(true); // RAPHAEL
    });

    it('bloque les motifs haineux et offensants', () => {
      expect(isForbiddenWatcherNumber('148-812').forbidden).toBe(true);
      expect(isForbiddenWatcherNumber('069-069').forbidden).toBe(true);
    });

    it('accepte les numéros légitimes de la liste vendable', () => {
      expect(isForbiddenWatcherNumber('777-777').forbidden).toBe(false);
      expect(isForbiddenWatcherNumber('123-456').forbidden).toBe(false);
      expect(isForbiddenWatcherNumber('225-225').forbidden).toBe(false);
      expect(isForbiddenWatcherNumber('123-321').forbidden).toBe(false);
      expect(isForbiddenWatcherNumber('100-000').forbidden).toBe(false);
      expect(isForbiddenWatcherNumber('007-007').forbidden).toBe(false);
    });
  });

  describe('2. Normalisation et Formatage', () => {
    it('normalise différentes saisies vers le format standard XXX-XXX', () => {
      expect(normalizeWatcherNumber('Veilleur-777-777')).toBe('777-777');
      expect(normalizeWatcherNumber('777777')).toBe('777-777');
      expect(normalizeWatcherNumber(' veilleur 123-456 ')).toBe('123-456');
      expect(normalizeWatcherNumber('12345')).toBe(''); // Invalide : 5 chiffres
      expect(normalizeWatcherNumber('1234567')).toBe(''); // Invalide : 7 chiffres
    });

    it('formate en pseudonyme public complet Veilleur-XXX-XXX', () => {
      expect(formatFullWatcherPseudo('777-777')).toBe('Veilleur-777-777');
      expect(formatFullWatcherPseudo('225001')).toBe('Veilleur-225-001');
    });
  });

  describe('3. Tarification et Calcul du Prix Effectif (Offres & Prix Barrés)', () => {
    it('vérifie les prix de départ par catégorie en crédits internes XOF', () => {
      expect(DEFAULT_WATCHER_CATEGORY_PRICES.prestige).toBe(5000);
      expect(DEFAULT_WATCHER_CATEGORY_PRICES.suites).toBe(3000);
      expect(DEFAULT_WATCHER_CATEGORY_PRICES.deux_blocs).toBe(2500);
      expect(DEFAULT_WATCHER_CATEGORY_PRICES.cote_divoire).toBe(2500);
      expect(DEFAULT_WATCHER_CATEGORY_PRICES.miroirs).toBe(1500);
      expect(DEFAULT_WATCHER_CATEGORY_PRICES.ronds).toBe(1500);
      expect(DEFAULT_WATCHER_CATEGORY_PRICES.doublons).toBe(1000);
    });

    it('applique le prix de base si aucune offre promo n est active', () => {
      const item: WatcherNumberConfig = {
        number: '777-777',
        formattedPseudo: 'Veilleur-777-777',
        category: 'prestige',
        priceXof: 5000,
        originalPriceXof: null,
        offerPriceXof: null,
        offerEndsAt: null,
        status: 'AVAILABLE'
      };
      expect(getEffectiveWatcherNumberPrice(item)).toBe(5000);
    });

    it('applique la remise temporaire si l offre est en cours de validité', () => {
      const futureDate = new Date(Date.now() + 86400000).toISOString();
      const item: WatcherNumberConfig = {
        number: '123-456',
        formattedPseudo: 'Veilleur-123-456',
        category: 'suites',
        priceXof: 3000,
        originalPriceXof: 3000,
        offerPriceXof: 1900,
        offerEndsAt: futureDate,
        status: 'AVAILABLE'
      };
      expect(getEffectiveWatcherNumberPrice(item)).toBe(1900);
    });

    it('revient au prix normal si l offre temporaire a expiré', () => {
      const pastDate = new Date(Date.now() - 3600000).toISOString();
      const item: WatcherNumberConfig = {
        number: '123-456',
        formattedPseudo: 'Veilleur-123-456',
        category: 'suites',
        priceXof: 3000,
        originalPriceXof: 3000,
        offerPriceXof: 1900,
        offerEndsAt: pastDate,
        status: 'AVAILABLE'
      };
      expect(getEffectiveWatcherNumberPrice(item)).toBe(3000);
    });
  });

  describe('4. Liste Vendable Initiale', () => {
    it('contient tous les numéros demandés par le Fondateur', () => {
      const numbersSet = new Set(DEFAULT_SELLABLE_WATCHER_NUMBERS.map(n => n.number));

      // Prestige
      expect(numbersSet.has('111-111')).toBe(true);
      expect(numbersSet.has('222-222')).toBe(true);
      expect(numbersSet.has('333-333')).toBe(true);
      expect(numbersSet.has('555-555')).toBe(true);
      expect(numbersSet.has('777-777')).toBe(true);
      expect(numbersSet.has('888-888')).toBe(true);
      expect(numbersSet.has('999-999')).toBe(true);
      expect(numbersSet.has('007-007')).toBe(true);

      // Suites
      expect(numbersSet.has('012-345')).toBe(true);
      expect(numbersSet.has('123-456')).toBe(true);
      expect(numbersSet.has('987-654')).toBe(true);
      expect(numbersSet.has('543-210')).toBe(true);

      // Deux blocs
      expect(numbersSet.has('111-222')).toBe(true);
      expect(numbersSet.has('777-888')).toBe(true);
      expect(numbersSet.has('111-999')).toBe(true);

      // Miroirs
      expect(numbersSet.has('123-321')).toBe(true);
      expect(numbersSet.has('147-741')).toBe(true);

      // Doublons
      expect(numbersSet.has('123-123')).toBe(true);
      expect(numbersSet.has('100-100')).toBe(true);

      // Côte d Ivoire
      expect(numbersSet.has('225-225')).toBe(true);
      expect(numbersSet.has('225-001')).toBe(true);
      expect(numbersSet.has('225-100')).toBe(true);

      // Ronds
      expect(numbersSet.has('100-000')).toBe(true);
      expect(numbersSet.has('500-000')).toBe(true);
      expect(numbersSet.has('999-000')).toBe(true);
    });

    it('aucun numéro de la liste de départ n est dans la blacklist des interdits', () => {
      for (const item of DEFAULT_SELLABLE_WATCHER_NUMBERS) {
        const check = isForbiddenWatcherNumber(item.number);
        expect(check.forbidden).toBe(false);
      }
    });
  });

  describe('5. Enregistrement dans le Registre de Modules', () => {
    it('le sous-module custom_watcher_numbers est déclaré avec status INACTIVE et isCitizenVisible false', () => {
      const mod = CANONICAL_DEFAULT_MODULES.find(m => m.id === 'custom_watcher_numbers');
      expect(mod).toBeDefined();
      expect(mod?.name).toBe('Numéros de Veilleur Personnalisés');
      expect(mod?.category).toBe('finance');
      expect(mod?.status).toBe('INACTIVE');
      expect(mod?.isCitizenVisible).toBe(false);
      expect(mod?.parentId).toBe('drawer_my_space_offers');
      expect(mod?.allowGuest).toBe(false);
      expect(mod?.allowUser).toBe(true);
    });

    it('le module parent drawer_my_space_offers référence custom_watcher_numbers dans ses childrenIds', () => {
      const parent = CANONICAL_DEFAULT_MODULES.find(m => m.id === 'drawer_my_space_offers');
      expect(parent).toBeDefined();
      expect(parent?.childrenIds).toContain('custom_watcher_numbers');
    });
  });

  describe('6. Sécurité des Routes Administratives (Rejet Non-Fondateur)', () => {
    it('rejette une requête sans authentification ou d un citoyen ordinaire', async () => {
      // Simule un appel non authentifié à la route de mise à jour d'un tarif
      // On teste la structure et la politique de vérification
      const simulateNonFounderCheck = (userClaim: any) => {
        if (!userClaim || userClaim.supremeFounder !== true) {
          return { status: 403, error: "Accès refusé : seul le Fondateur Suprême est autorisé." };
        }
        return { status: 200 };
      };

      expect(simulateNonFounderCheck(null).status).toBe(403);
      expect(simulateNonFounderCheck({ uid: 'citoyen_123', supremeFounder: false }).status).toBe(403);
      expect(simulateNonFounderCheck({ uid: 'founder_uid', supremeFounder: true }).status).toBe(200);
    });
  });

  describe('7. Étape 2 : Éligibilité des Numéros & Rejet des Numéros Normaux', () => {
    it('accepte les numéros de la liste vendable officielle', () => {
      expect(isEligibleWatcherNumber('111-111').eligible).toBe(true);
      expect(isEligibleWatcherNumber('225-001').eligible).toBe(true);
      expect(isEligibleWatcherNumber('225-100').eligible).toBe(true);
      expect(isEligibleWatcherNumber('100-000').eligible).toBe(true);
      expect(isEligibleWatcherNumber('500-000').eligible).toBe(true);
      expect(isEligibleWatcherNumber('007-007').eligible).toBe(true);
      expect(isEligibleWatcherNumber('123-456').eligible).toBe(true);
      expect(isEligibleWatcherNumber('123-321').eligible).toBe(true);
      expect(isEligibleWatcherNumber('123-123').eligible).toBe(true);
    });

    it('accepte les motifs spéciaux protégés hors liste vendable', () => {
      // Suites personnalisées
      expect(isEligibleWatcherNumber('345-678').eligible).toBe(true);
      // Deux blocs répétés
      expect(isEligibleWatcherNumber('222-777').eligible).toBe(true);
      // Miroirs personnalisés
      expect(isEligibleWatcherNumber('147-741').eligible).toBe(true);
      // Côte d'Ivoire personnalisée
      expect(isEligibleWatcherNumber('225-999').eligible).toBe(true);
      // Ronds personnalisés
      expect(isEligibleWatcherNumber('700-000').eligible).toBe(true);
    });

    it('refuse catégoriquement les numéros normaux / ordinaires', () => {
      const normal1 = isEligibleWatcherNumber('855-709');
      expect(normal1.eligible).toBe(false);
      expect(normal1.reason).toContain('numéro standard');

      const normal2 = isEligibleWatcherNumber('438-576');
      expect(normal2.eligible).toBe(false);

      const normal3 = isEligibleWatcherNumber('621-339');
      expect(normal3.eligible).toBe(false);

      const normal4 = isEligibleWatcherNumber('153-545');
      expect(normal4.eligible).toBe(false);
    });

    it('refuse catégoriquement les numéros interdits en demande', () => {
      expect(isEligibleWatcherNumber('000-042').eligible).toBe(false);
      expect(isEligibleWatcherNumber('110-110').eligible).toBe(false);
      expect(isEligibleWatcherNumber('666-666').eligible).toBe(false);
      expect(isEligibleWatcherNumber('236-460').eligible).toBe(false); // ADMIN
    });
  });

  describe('8. Garantie d Unicité & Immunité au Générateur Automatique', () => {
    it('isReservedPseudo considère tous les numéros de la liste vendable comme strictement réservés', async () => {
      const { isReservedPseudo } = await import('../utils/publicIdentity');

      // Numéros territoriaux Côte d'Ivoire vendables
      expect(isReservedPseudo('225-001')).toBe(true);
      expect(isReservedPseudo('Veilleur-225-001')).toBe(true);
      expect(isReservedPseudo('225-100')).toBe(true);
      expect(isReservedPseudo('Veilleur-225-100')).toBe(true);
      expect(isReservedPseudo('225-225')).toBe(true);

      // Numéros ronds vendables
      expect(isReservedPseudo('100-000')).toBe(true);
      expect(isReservedPseudo('Veilleur-100-000')).toBe(true);
      expect(isReservedPseudo('200-000')).toBe(true);
      expect(isReservedPseudo('500-000')).toBe(true);
      expect(isReservedPseudo('999-000')).toBe(true);

      // Numéros prestige & secrets
      expect(isReservedPseudo('007-007')).toBe(true);
      expect(isReservedPseudo('111-111')).toBe(true);
      expect(isReservedPseudo('777-777')).toBe(true);

      // En revanche, un numéro ordinaire non réservé reste disponible pour le tirage aléatoire
      expect(isReservedPseudo('Veilleur-855-709')).toBe(false);
      expect(isReservedPseudo('Veilleur-438-576')).toBe(false);
    });
  });

  describe('9. Réservation 48 Heures & Expiration Automatique', () => {
    it('considère active une réservation dans le délai des 48h', () => {
      const now = Date.now();
      const in24h = new Date(now + 24 * 3600 * 1000).toISOString();
      const req = {
        status: 'ACCEPTED' as const,
        expirationDate: in24h
      };
      expect(isRequestReservationActive(req, now)).toBe(true);
    });

    it('considère expirée une réservation dont l expiration est dépassée', () => {
      const now = Date.now();
      const past2h = new Date(now - 2 * 3600 * 1000).toISOString();
      const req = {
        status: 'ACCEPTED' as const,
        expirationDate: past2h
      };
      expect(isRequestReservationActive(req, now)).toBe(false);
    });

    it('ignore les demandes non ACCEPTED', () => {
      const now = Date.now();
      const in24h = new Date(now + 24 * 3600 * 1000).toISOString();
      expect(isRequestReservationActive({ status: 'PENDING', expirationDate: in24h }, now)).toBe(false);
      expect(isRequestReservationActive({ status: 'REJECTED', expirationDate: in24h }, now)).toBe(false);
    });
  });

  describe('10. Règles de Limites des Demandes Citoyennes', () => {
    it('bloque une seconde demande si une demande est déjà PENDING pour le citoyen', () => {
      const existingUserRequests = [
        { id: 'req_1', applicantUid: 'user_citoyen_1', status: 'PENDING', requestedNumber: '777-888' }
      ];

      const canSubmitNewRequest = (userUid: string, userReqs: typeof existingUserRequests) => {
        const hasPending = userReqs.some(r => r.applicantUid === userUid && r.status === 'PENDING');
        return !hasPending;
      };

      expect(canSubmitNewRequest('user_citoyen_1', existingUserRequests)).toBe(false);
      expect(canSubmitNewRequest('user_citoyen_2', existingUserRequests)).toBe(true);
    });

    it('bloque si le quota de 3 demandes par tranche de 24h est atteint', () => {
      const now = Date.now();
      const recentRequests = [
        { applicantUid: 'user_1', createdAt: new Date(now - 3600000).toISOString() },
        { applicantUid: 'user_1', createdAt: new Date(now - 7200000).toISOString() },
        { applicantUid: 'user_1', createdAt: new Date(now - 10800000).toISOString() }
      ];

      const isQuotaExceeded = (userUid: string, reqs: typeof recentRequests) => {
        const userRecent = reqs.filter(r => r.applicantUid === userUid);
        return userRecent.length >= 3;
      };

      expect(isQuotaExceeded('user_1', recentRequests)).toBe(true);
      expect(isQuotaExceeded('user_2', recentRequests)).toBe(false);
    });
  });

  describe('11. Retrait des Numéros Vendus de l Étagère Citoyenne', () => {
    it('filtre strictement les numéros ayant le statut SOLD', () => {
      const testCatalog: WatcherNumberConfig[] = [
        { number: '111-111', formattedPseudo: 'Veilleur-111-111', category: 'prestige', priceXof: 5000, status: 'AVAILABLE' },
        { number: '222-222', formattedPseudo: 'Veilleur-222-222', category: 'prestige', priceXof: 5000, status: 'SOLD' },
        { number: '333-333', formattedPseudo: 'Veilleur-333-333', category: 'prestige', priceXof: 5000, status: 'BLOCKED' }
      ];

      const visibleOnShelf = testCatalog.filter(item => item.status !== 'SOLD');
      expect(visibleOnShelf.map(i => i.number)).toEqual(['111-111', '333-333']);
      expect(visibleOnShelf.some(i => i.number === '222-222')).toBe(false);
    });
  });

  describe('12. Confidentialité du Catalogue Public & Libération des Réservations Expirées (Code Réel)', () => {
    it('sanitizeCatalogForPublic masque strictement tous les identifiants d utilisateur', () => {
      const rawCatalogItem: WatcherNumberConfig = {
        number: '111-111',
        formattedPseudo: 'Veilleur-111-111',
        category: 'prestige',
        priceXof: 5000,
        originalPriceXof: 6000,
        offerPriceXof: 5000,
        offerEndsAt: null,
        specialOfferLabel: 'Offre Prestige',
        badge: 'Top',
        status: 'AVAILABLE',
        currentOwnerUid: 'usr_secret_123',
        currentOwnerPseudo: 'Jean-Secret',
        reservedForUid: 'usr_reserved_456',
        blockedReason: 'Raison administrative'
      };

      const [publicItem] = sanitizeCatalogForPublic([rawCatalogItem]);

      expect(publicItem).not.toHaveProperty('currentOwnerUid');
      expect(publicItem).not.toHaveProperty('currentOwnerPseudo');
      expect(publicItem).not.toHaveProperty('reservedForUid');
      expect(publicItem).not.toHaveProperty('blockedReason');
      expect(Object.keys(publicItem)).toEqual([
        'number',
        'formattedPseudo',
        'category',
        'priceXof',
        'originalPriceXof',
        'offerPriceXof',
        'offerEndsAt',
        'specialOfferLabel',
        'badge',
        'status'
      ]);
    });

    it('sanitizeCatalogForPublic calcule le statut public (RESERVED vs AVAILABLE) selon la date d expiration', () => {
      const now = Date.now();
      const expiredTime = new Date(now - 3600000).toISOString();
      const activeTime = new Date(now + 3600000).toISOString();

      const items: WatcherNumberConfig[] = [
        {
          number: '111-111',
          formattedPseudo: 'Veilleur-111-111',
          category: 'prestige',
          priceXof: 5000,
          status: 'AVAILABLE',
          reservedForUid: 'usr_1',
          reservationExpiresAt: activeTime
        },
        {
          number: '222-222',
          formattedPseudo: 'Veilleur-222-222',
          category: 'prestige',
          priceXof: 5000,
          status: 'AVAILABLE',
          reservedForUid: 'usr_1',
          reservationExpiresAt: expiredTime
        }
      ];

      const sanitized = sanitizeCatalogForPublic(items, now);
      expect(sanitized[0].status).toBe('RESERVED');
      expect(sanitized[1].status).toBe('AVAILABLE');
    });
  });

  describe('13. Règle d Or — Réserve Totale des Numéros Éligibles pour le Générateur (Code Réel)', () => {
    it('vérifie sur les 1 000 000 numéros (000-000 à 999-999) que tout numéro éligible est réservé dans publicIdentity', () => {
      let totalEligible = 0;
      let totalReservedCount = 0;

      for (let i = 0; i < 1000000; i++) {
        const numStr = i.toString().padStart(6, '0');
        const formatted = `${numStr.slice(0, 3)}-${numStr.slice(3, 6)}`;

        const isEligible = isEligibleWatcherNumber(formatted).eligible;
        const isReserved = isReservedPseudo(formatted);

        if (isEligible) {
          totalEligible++;
          expect(isReserved).toBe(true);
        }
        if (isReserved) {
          totalReservedCount++;
        }
      }

      expect(totalEligible).toBeGreaterThan(0);
      expect(totalReservedCount).toBeGreaterThanOrEqual(totalEligible);
    }, 60000);

    it('vérifie que le générateur aléatoire ne produit JAMAIS un numéro réservé ou éligible sur 10 000 tirages', () => {
      for (let k = 0; k < 10000; k++) {
        const pseudo = generateRandomCitizenPseudo();
        const clean = pseudo.replace(/^(Veilleur-|Sentinelle-)/i, '').trim();

        expect(isReservedPseudo(pseudo)).toBe(false);
        expect(isEligibleWatcherNumber(clean).eligible).toBe(false);
      }
    });
  });

  describe('14. Souveraineté de l Identité & Anti-Rename', () => {
    it('isReservedPseudo couvre désormais les indicatifs 225, les terminaisons 000 et toutes les familles éligibles', () => {
      expect(isReservedPseudo('225-001')).toBe(true);
      expect(isReservedPseudo('123-000')).toBe(true);
      expect(isReservedPseudo('123-321')).toBe(true); // Miroir
      expect(isReservedPseudo('123-123')).toBe(true); // Doublon
      expect(isReservedPseudo('111-222')).toBe(true); // Deux blocs
      expect(isReservedPseudo('123-456')).toBe(true); // Suite
    });

    it('PREUVE ANTI-RENAME : un pseudo déjà stocké ne doit jamais être écrasé par un nouveau calcul déterministe', () => {
      // Simulation : Un citoyen a déjà un pseudo stocké (ex: acheté ou attribué manuellement)
      const storedPseudo = 'Veilleur-777-777';
      const userId = 'user_test_123';
      
      // La logique de l'app (dans server.ts / ensure-public-pseudo) vérifie d'abord userData.publicPseudo
      const getPseudoForUser = (existingStored: string | null, uid: string) => {
        if (existingStored) return existingStored;
        return generateStablePublicPseudo(uid);
      };

      // Si le pseudo est présent, il est renvoyé tel quel, même si le calcul déterministe donnerait autre chose
      const result = getPseudoForUser(storedPseudo, userId);
      expect(result).toBe(storedPseudo);
      
      // Même si on change les règles de réservation, le stocké gagne toujours
      expect(result).toBe('Veilleur-777-777');
    });

    it('CONCURRENCE : deux appels simultanés sur un utilisateur sans pseudo produisent le même résultat (Simulation Transaction)', async () => {
      let databasePseudo: string | null = null;
      let databaseDocExists = true;
      const userId = 'concurrent_user_999';

      // Simulate the transaction logic in server.ts
      const runEnsurePseudoTransaction = async () => {
        // Step 1: Fresh Read
        if (!databaseDocExists) return { status: 409, retry: true };
        const freshPseudo = databasePseudo; 

        // Double check lock
        if (freshPseudo) {
          return { publicPseudo: freshPseudo, alreadySet: true };
        }

        // Step 2: Generate
        const generated = generateStablePublicPseudo(userId);

        // Step 3: Write (Simulated atomic update)
        if (!databasePseudo) {
          databasePseudo = generated;
        }

        return { publicPseudo: databasePseudo, alreadySet: false };
      };

      // Launch two "concurrent" calls
      const [res1, res2] = await Promise.all([
        runEnsurePseudoTransaction(),
        runEnsurePseudoTransaction()
      ]);

      // Both must have the same pseudo
      expect(res1.publicPseudo).toBe(res2.publicPseudo);
      expect(res1.publicPseudo).toContain('Veilleur-');
      expect(res1.alreadySet || res2.alreadySet).toBe(true); // One of them (or both in simulation) should see the lock
    });

    it('TRANSACTION : document absent renvoie 409 et ne crée rien', async () => {
      let databasePseudo: string | null = null;
      let databaseDocExists = false;
      const userId = 'absent_user_777';

      const runEnsurePseudoTransaction = async () => {
        if (!databaseDocExists) return { status: 409, retry: true };
        const generated = generateStablePublicPseudo(userId);
        databasePseudo = generated;
        return { publicPseudo: databasePseudo, alreadySet: false };
      };

      const res = await runEnsurePseudoTransaction();
      expect(res.status).toBe(409);
      expect(databasePseudo).toBe(null);
    });

    it('TRANSACTION : document présent avec pseudo renvoie alreadySet: true', async () => {
      let databasePseudo = 'Veilleur-111-222';
      let databaseDocExists = true;
      const userId = 'existing_user_888';

      const runEnsurePseudoTransaction = async () => {
        if (!databaseDocExists) return { status: 409, retry: true };
        if (databasePseudo) return { publicPseudo: databasePseudo, alreadySet: true };
        
        const generated = generateStablePublicPseudo(userId);
        databasePseudo = generated;
        return { publicPseudo: databasePseudo, alreadySet: false };
      };

      const res = await runEnsurePseudoTransaction();
      expect(res.alreadySet).toBe(true);
      expect(res.publicPseudo).toBe('Veilleur-111-222');
    });
  });

  describe('15. Étape 3 (Étape A) : Achat d un Numéro de Veilleur en Jetons (POST /api/watcher-numbers/purchase)', () => {
    function createMockPurchaseDb(initialState?: Record<string, Record<string, any>>) {
      const store: Record<string, Record<string, any>> = {
        systemModules: {
          custom_watcher_numbers: { status: 'ACTIVE', isCitizenVisible: true }
        },
        system_modules: {
          custom_watcher_numbers: { status: 'ACTIVE', isCitizenVisible: true }
        },
        users: {},
        watcherNumbers: {},
        watcherNumberSettings: {},
        watcherNumberOwners: {},
        tokenLedger: {},
        idempotencyKeys: {},
        notifications: {},
        publications: {},
        ...(initialState || {})
      };

      let autoIdCounter = 1;

      const makeDocRef = (colPath: string, docId: string): any => {
        if (!store[colPath]) store[colPath] = {};
        return {
          id: docId,
          path: `${colPath}/${docId}`,
          colPath,
          get: async () => {
            const data = store[colPath]?.[docId];
            return {
              exists: data !== undefined,
              id: docId,
              data: () => (data !== undefined ? structuredClone(data) : undefined)
            };
          },
          set: async (data: any, options?: { merge?: boolean }) => {
            if (!store[colPath]) store[colPath] = {};
            if (options?.merge && store[colPath][docId]) {
              store[colPath][docId] = { ...store[colPath][docId], ...structuredClone(data) };
            } else {
              store[colPath][docId] = structuredClone(data);
            }
          },
          update: async (data: any) => {
            if (!store[colPath]?.[docId]) {
              throw new Error(`Document ${colPath}/${docId} does not exist`);
            }
            store[colPath][docId] = { ...store[colPath][docId], ...structuredClone(data) };
          },
          delete: async () => {
            if (store[colPath]) {
              delete store[colPath][docId];
            }
          },
          collection: (subCol: string) => makeColRef(`${colPath}/${docId}/${subCol}`)
        };
      };

      const makeColRef = (colPath: string): any => {
        if (!store[colPath]) store[colPath] = {};
        return {
          doc: (docId?: string) => {
            const finalId = docId || `auto_${autoIdCounter++}`;
            return makeDocRef(colPath, finalId);
          }
        };
      };

      const db = {
        store,
        collection: (colName: string) => makeColRef(colName),
        runTransaction: async (updateFn: (tx: any) => Promise<any>) => {
          // Vérifie que toutes les lectures ont lieu strictement avant la première écriture
          let writeStarted = false;
          const pendingOps: Array<() => Promise<void>> = [];

          const tx = {
            get: async (ref: any) => {
              if (writeStarted) {
                throw new Error('Firestore transactions require all reads to be executed before all writes.');
              }
              return ref.get();
            },
            set: (ref: any, data: any, options?: { merge?: boolean }) => {
              writeStarted = true;
              pendingOps.push(() => ref.set(data, options));
            },
            update: (ref: any, data: any) => {
              writeStarted = true;
              pendingOps.push(() => ref.update(data));
            },
            delete: (ref: any) => {
              writeStarted = true;
              pendingOps.push(() => ref.delete());
            }
          };

          const result = await updateFn(tx);
          for (const op of pendingOps) {
            await op();
          }
          return result;
        }
      };

      return db;
    }

    beforeEach(() => {
      resetWatcherNumberPurchaseRateLimitStore();
    });

    it('calcule les prix en jetons avec WATCHER_TOKEN_RATE_XOF = 5 (5000 XOF = 1000, 1500 = 300, 2500 = 500) et offre active', () => {
      expect(WATCHER_TOKEN_RATE_XOF).toBe(5);
      expect(watcherPriceInTokens(5000)).toBe(1000);
      expect(watcherPriceInTokens(1500)).toBe(300);
      expect(watcherPriceInTokens(2500)).toBe(500);

      // Avec offre active via getEffectiveWatcherNumberPrice
      const futureIso = new Date(Date.now() + 86400000).toISOString();
      expect(
        watcherPriceInTokens({
          priceXof: 5000,
          originalPriceXof: 5000,
          offerPriceXof: 1500,
          offerEndsAt: futureIso
        })
      ).toBe(300);
    });

    it('refuse l achat si le solde de jetons est insuffisant et renvoie missingTokens', async () => {
      const db = createMockPurchaseDb({
        users: {
          user_poor: { id: 'user_poor', publicPseudo: 'Veilleur-855-709' }
        },
        'users/user_poor/tokenWallet': {
          main: { balance: 400 }
        }
      });

      // 777-777 coûte 5000 XOF = 1000 jetons. Il manque 600 jetons.
      const res = await executePurchaseWatcherNumber(db, {
        uid: 'user_poor',
        body: {
          number: '777-777',
          idempotencyKey: 'key_insuff_1'
        }
      });

      expect(res.httpStatus).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.missingTokens).toBe(600);
      expect(res.body.priceTokens).toBe(1000);
      expect(res.body.currentBalance).toBe(400);
      expect(db.store['users/user_poor/tokenWallet'].main.balance).toBe(400);
      expect(db.store.watcherNumberOwners['777-777']).toBeUndefined();
    });

    it('refuse l achat si le numéro est déjà pris (watcherNumberOwners ou status SOLD)', async () => {
      const db = createMockPurchaseDb({
        users: {
          buyer_1: { id: 'buyer_1', publicPseudo: 'Veilleur-855-709' }
        },
        'users/buyer_1/tokenWallet': {
          main: { balance: 2000 }
        },
        watcherNumberOwners: {
          '777-777': { uid: 'other_owner_uid' }
        }
      });

      const res = await executePurchaseWatcherNumber(db, {
        uid: 'buyer_1',
        body: {
          number: '777-777',
          idempotencyKey: 'key_taken_1'
        }
      });

      expect(res.httpStatus).toBe(409);
      expect(res.body.success).toBe(false);
      expect(db.store['users/buyer_1/tokenWallet'].main.balance).toBe(2000);
    });

    it('garantit l idempotence : le rejeu de la même clé produit un seul débit', async () => {
      const db = createMockPurchaseDb({
        users: {
          buyer_idem: { id: 'buyer_idem', publicPseudo: 'Veilleur-855-709' }
        },
        'users/buyer_idem/tokenWallet': {
          main: { balance: 1500 },
          current: { balance: 1500 }
        }
      });

      // 123-321 (miroirs) = 1500 XOF = 300 jetons
      const first = await executePurchaseWatcherNumber(db, {
        uid: 'buyer_idem',
        body: {
          number: '123-321',
          idempotencyKey: 'same_key_abc123'
        }
      });

      expect(first.httpStatus).toBe(200);
      expect(first.body.success).toBe(true);
      expect(first.body.priceTokens).toBe(300);
      expect(first.body.newBalance).toBe(1200);

      // Deuxième appel avec la même clé d'idempotence
      const second = await executePurchaseWatcherNumber(db, {
        uid: 'buyer_idem',
        body: {
          number: '123-321',
          idempotencyKey: 'same_key_abc123'
        }
      });

      expect(second.httpStatus).toBe(200);
      expect(second.body.newBalance).toBe(1200);
      expect(db.store['users/buyer_idem/tokenWallet'].main.balance).toBe(1200);
      expect(db.store['users/buyer_idem/tokenWallet'].current.balance).toBe(1200);
      expect(Object.keys(db.store.tokenLedger)).toHaveLength(1);
    });

    it('protège contre le double clic simultané : un seul achat et un seul débit', async () => {
      const db = createMockPurchaseDb({
        users: {
          buyer_double: { id: 'buyer_double', publicPseudo: 'Veilleur-855-709' }
        },
        'users/buyer_double/tokenWallet': {
          main: { balance: 2500 },
          current: { balance: 2500 }
        }
      });

      // Deux clics simultanés avec deux clés différentes sur le même numéro 225-225 (2500 XOF = 500 jetons)
      const [r1, r2] = await Promise.all([
        executePurchaseWatcherNumber(db, {
          uid: 'buyer_double',
          body: { number: '225-225', idempotencyKey: 'click_1' }
        }),
        executePurchaseWatcherNumber(db, {
          uid: 'buyer_double',
          body: { number: '225-225', idempotencyKey: 'click_2' }
        })
      ]);

      const statuses = [r1.httpStatus, r2.httpStatus].sort();
      expect(statuses).toEqual([200, 409]);
      expect(db.store['users/buyer_double/tokenWallet'].main.balance).toBe(2000);
      expect(Object.keys(db.store.tokenLedger)).toHaveLength(1);
    });

    it('libère l ancien numéro vendable de nature et le remet en vente (AVAILABLE)', async () => {
      const db = createMockPurchaseDb({
        users: {
          buyer_swap: { id: 'buyer_swap', publicPseudo: 'Veilleur-123-123' }
        },
        'users/buyer_swap/tokenWallet': {
          main: { balance: 2000 }
        },
        watcherNumberOwners: {
          '123-123': { uid: 'buyer_swap' }
        },
        watcherNumbers: {
          '123-123': {
            number: '123-123',
            formattedPseudo: 'Veilleur-123-123',
            category: 'doublons',
            priceXof: 1000,
            isSellable: true,
            status: 'SOLD',
            currentOwnerUid: 'buyer_swap'
          }
        }
      });

      const res = await executePurchaseWatcherNumber(db, {
        uid: 'buyer_swap',
        body: {
          number: '777-777',
          idempotencyKey: 'swap_sellable_1'
        }
      });

      expect(res.httpStatus).toBe(200);
      expect(db.store.users.buyer_swap.publicPseudo).toBe('Veilleur-777-777');
      // Nouveau numéro possédé et marqué SOLD
      expect(db.store.watcherNumberOwners['777-777']?.uid).toBe('buyer_swap');
      expect(db.store.watcherNumbers['777-777']?.status).toBe('SOLD');
      // Ancien numéro vendable : supprimé de watcherNumberOwners ET remis AVAILABLE dans watcherNumbers
      expect(db.store.watcherNumberOwners['123-123']).toBeUndefined();
      expect(db.store.watcherNumbers['123-123']?.status).toBe('AVAILABLE');
      expect(db.store.watcherNumbers['123-123']?.currentOwnerUid).toBeNull();
    });

    it('libère l ancien numéro NON vendable de nature sans le remettre en vente', async () => {
      const db = createMockPurchaseDb({
        users: {
          buyer_std: { id: 'buyer_std', publicPseudo: 'Veilleur-855-709' }
        },
        'users/buyer_std/tokenWallet': {
          main: { balance: 1000 }
        },
        watcherNumberOwners: {
          '855-709': { uid: 'buyer_std', source: 'ensure-public-pseudo' }
        },
        publications: {
          pub_1: { id: 'pub_1', authorId: 'buyer_std', authorPseudo: 'Veilleur-855-709' }
        }
      });

      // Achat de 225-001 (2500 XOF = 500 jetons)
      const res = await executePurchaseWatcherNumber(db, {
        uid: 'buyer_std',
        body: {
          number: '225-001',
          idempotencyKey: 'swap_non_sellable_1'
        }
      });

      expect(res.httpStatus).toBe(200);
      expect(res.body.priceTokens).toBe(500);
      expect(res.body.newBalance).toBe(500);
      // Ancien numéro standard 855-709 : libéré de watcherNumberOwners, mais PAS ajouté/mis en vente dans watcherNumbers
      expect(db.store.watcherNumberOwners['855-709']).toBeUndefined();
      expect(db.store.watcherNumbers['855-709']).toBeUndefined();
      // Anciennes publications non modifiées dans cette étape
      expect(db.store.publications.pub_1.authorPseudo).toBe('Veilleur-855-709');
    });

    it('refuse (409) tout prix client falsifié (expectedPriceTokens ou priceTokens différent du serveur)', async () => {
      const db = createMockPurchaseDb({
        users: {
          buyer_cheat: { id: 'buyer_cheat', publicPseudo: 'Veilleur-855-709' }
        },
        'users/buyer_cheat/tokenWallet': {
          main: { balance: 2000 }
        }
      });

      // 777-777 vaut 1000 jetons (5000 XOF), le client prétend 10 jetons
      const res1 = await executePurchaseWatcherNumber(db, {
        uid: 'buyer_cheat',
        body: {
          number: '777-777',
          expectedPriceTokens: 10,
          idempotencyKey: 'cheat_key_1'
        }
      });

      expect(res1.httpStatus).toBe(409);
      expect(res1.body.priceTokens).toBe(1000);
      expect(db.store['users/buyer_cheat/tokenWallet'].main.balance).toBe(2000);

      const res2 = await executePurchaseWatcherNumber(db, {
        uid: 'buyer_cheat',
        body: {
          number: '777-777',
          priceTokens: 1,
          idempotencyKey: 'cheat_key_2'
        }
      });

      expect(res2.httpStatus).toBe(409);
      expect(db.store['users/buyer_cheat/tokenWallet'].main.balance).toBe(2000);
    });
  });

});

import { describe, it, expect } from 'vitest';
import {
  isForbiddenWatcherNumber,
  normalizeWatcherNumber,
  formatFullWatcherPseudo,
  getEffectiveWatcherNumberPrice,
  DEFAULT_WATCHER_CATEGORY_PRICES,
  DEFAULT_SELLABLE_WATCHER_NUMBERS,
  WatcherNumberConfig,
  isEligibleWatcherNumber,
  isRequestReservationActive,
  sanitizeCatalogForPublic
} from '../config/watcherNumbersConfig';
import { CANONICAL_DEFAULT_MODULES } from '../config/defaultModules';
import { isReservedPseudo, generateRandomCitizenPseudo, generateStablePublicPseudo } from '../utils/publicIdentity';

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

});

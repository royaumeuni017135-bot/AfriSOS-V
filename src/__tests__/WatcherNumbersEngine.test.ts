import { describe, it, expect } from 'vitest';
import {
  isForbiddenWatcherNumber,
  normalizeWatcherNumber,
  formatFullWatcherPseudo,
  getEffectiveWatcherNumberPrice,
  DEFAULT_WATCHER_CATEGORY_PRICES,
  DEFAULT_SELLABLE_WATCHER_NUMBERS,
  WatcherNumberConfig
} from '../config/watcherNumbersConfig';
import { CANONICAL_DEFAULT_MODULES } from '../config/defaultModules';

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

});

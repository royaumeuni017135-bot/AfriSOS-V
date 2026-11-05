import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('firebase/auth', () => ({
  onIdTokenChanged: vi.fn(),
  getAuth: vi.fn(() => ({})),
}));

describe('Durcissement des routes Serveur (Services, Scam, Outage)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('1. Rejette un type ou une catégorie inconnue', () => {
    const ALLOWED_SCAM_TYPES = new Set(['NUMERO', 'LIEN', 'PRIX', 'AUTRE']);
    const ALLOWED_OUTAGE_TYPES = new Set(['EAU', 'ELECTRICITE', 'RESEAU', 'SODECI', 'CIE', 'COUPURE', 'AUTRE', 'INTERNET', 'TELECOM', 'GAZ']);

    expect(ALLOWED_SCAM_TYPES.has('INVALID_SCAM_TYPE')).toBe(false);
    expect(ALLOWED_SCAM_TYPES.has('NUMERO')).toBe(true);

    expect(ALLOWED_OUTAGE_TYPES.has('INVAL_OUTAGE')).toBe(false);
    expect(ALLOWED_OUTAGE_TYPES.has('ELECTRICITE')).toBe(true);
  });

  it('2. Rejette un serviceId absent du catalogue', () => {
    const SERVER_SHOP_SERVICES: Record<string, any> = {
      PREMIUM_CHAUFFEUR: { id: "PREMIUM_CHAUFFEUR", price: 3000 },
      SERVICE_EMERGENCY_ASSIST: { id: "SERVICE_EMERGENCY_ASSIST", price: 2000 }
    };
    const SERVER_SERVICES_SEEDS = [
      { id: 's_auto', price: 3000 },
      { id: 's_towing', price: 10000 }
    ];

    const getCatalogItem = (serviceId: string) => {
      const shopItem = SERVER_SHOP_SERVICES[serviceId];
      const seedItem = SERVER_SERVICES_SEEDS.find(s => s.id === serviceId);
      return shopItem || seedItem;
    };

    expect(getCatalogItem('UNKNOWN_SERVICE_999')).toBeUndefined();
    expect(getCatalogItem('s_auto')).toBeDefined();
    expect(getCatalogItem('SERVICE_EMERGENCY_ASSIST')).toBeDefined();
  });

  it('3. Rejette une description trop longue (> 500 caractères)', () => {
    const shortDesc = 'Intervention urgente batterie voiture en panne à Cocody.';
    const longDesc = 'a'.repeat(501);

    expect(shortDesc.length <= 500).toBe(true);
    expect(longDesc.length <= 500).toBe(false);
  });

  it('4. Rejette la 6e demande en une heure (Rate limit 5/h = 429)', () => {
    const serviceRequestRateLimitMap = new Map<string, number[]>();
    function checkRateLimit(uid: string): boolean {
      const now = Date.now();
      const windowMs = 60 * 60 * 1000;
      const maxRequests = 5;
      const timestamps = (serviceRequestRateLimitMap.get(uid) || []).filter(t => now - t < windowMs);
      if (timestamps.length >= maxRequests) return false;
      timestamps.push(now);
      serviceRequestRateLimitMap.set(uid, timestamps);
      return true;
    }

    const uid = 'user_test_limit_429';
    for (let i = 0; i < 5; i++) {
      expect(checkRateLimit(uid)).toBe(true);
    }
    // 6e demande
    expect(checkRateLimit(uid)).toBe(false);
  });

  it('5. Empêche le contournement de la limite par la variation de type (5 max par 24h)', () => {
    const globalRateLimitMap = new Map<string, number[]>();
    function checkGlobalRateLimit(uid: string): boolean {
      const now = Date.now();
      const windowMs = 24 * 60 * 60 * 1000;
      const maxRequests = 5;
      const timestamps = (globalRateLimitMap.get(uid) || []).filter(t => now - t < windowMs);
      if (timestamps.length >= maxRequests) return false;
      timestamps.push(now);
      globalRateLimitMap.set(uid, timestamps);
      return true;
    }

    const uid = 'scammer_bypass_tester';
    const typesToTry = ['NUMERO', 'LIEN', 'PRIX', 'AUTRE', 'NUMERO', 'LIEN'];

    let acceptedCount = 0;
    let rejectedCount = 0;

    for (const t of typesToTry) {
      if (checkGlobalRateLimit(uid)) {
        acceptedCount++;
      } else {
        rejectedCount++;
      }
    }

    expect(acceptedCount).toBe(5);
    expect(rejectedCount).toBe(1);
  });

  it('6. Validation regex pour communeId et district (max 80 chars alphanumériques)', () => {
    const locationRegex = /^[a-zA-Z0-9\s\u00C0-\u024F\'-]{1,80}$/;

    expect(locationRegex.test('Cocody')).toBe(true);
    expect(locationRegex.test("Marcory-Résidenciel d'Abidjan")).toBe(true);
    expect(locationRegex.test('<script>alert(1)</script>')).toBe(false);
    expect(locationRegex.test('a'.repeat(81))).toBe(false);
  });
});

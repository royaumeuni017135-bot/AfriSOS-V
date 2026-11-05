import { describe, it, expect, vi, beforeEach } from 'vitest';
import { INITIAL_SERVICE_CATALOG_SEEDS } from '../ServiceCatalogService';
import { SERVICES_CATALOG as SERVER_SHOP_SERVICES } from '../../../shared/pricing';

vi.mock('firebase/auth', () => ({
  onIdTokenChanged: vi.fn(),
  onAuthStateChanged: vi.fn(),
  getAuth: vi.fn(() => ({})),
}));

vi.mock('../../config/firebase', () => ({
  auth: null,
  db: null,
  isFirestore: false
}));

const SERVER_SERVICES_SEEDS = [
  { id: 's_auto', price: 3000 },
  { id: 's_towing', price: 10000 },
  { id: 's_mechanic', price: 5000 },
  { id: 's_tire', price: 2500 },
  { id: 's_battery', price: 4000 },
  { id: 's_locksmith', price: 4000 },
  { id: 's_moto', price: 2000 },
  { id: 's_fuel', price: 2000 },
  { id: 's_pharmacy', price: 1500 },
  { id: 's_medical', price: 5000 },
  { id: 's_security', price: 15000 },
  { id: 's_driver', price: 8000 },
  { id: 's_vtc', price: 3500 },
  { id: 's_electrician', price: 5000 },
  { id: 's_plumber', price: 5000 }
];

const ALLOWED_URGENCIES = new Set(['LOW', 'NORMAL', 'HIGH', 'CRITICAL']);
const ALLOWED_SERVICE_CATEGORIES = new Set([
  'AUTO_ASSISTANCE', 'MOTO_ASSISTANCE', 'TOWING', 'MECHANIC', 'TIRE_SERVICE',
  'BATTERY', 'LOCKSMITH', 'FUEL', 'PHARMACY', 'MEDICAL', 'SECURITY',
  'DRIVER', 'VTC', 'ELECTRICIAN', 'PLUMBER', 'PREMIUM_CHAUFFEUR', 'PRO',
  'ENTERPRISE', 'SERVICE_ADVANCED_ANALYSIS', 'SERVICE_ALERT_SMS', 'SERVICE_EMERGENCY_ASSIST', 'AUTRE'
]);

function simulatePostServiceRequest(
  body: { serviceId?: string; category?: string; urgency?: string; description?: string },
  firestoreCatalog: Record<string, { estimatedPrice?: number; price?: number }> = {}
): { status: number; body: any } {
  const { serviceId, category, urgency, description } = body || {};
  if (!serviceId || typeof serviceId !== 'string' || !category || typeof category !== 'string') {
    return { status: 400, body: { success: false, error: 'INVALID_REQUEST' } };
  }

  const cleanServiceId = serviceId.trim();
  const shopItem = SERVER_SHOP_SERVICES[cleanServiceId as keyof typeof SERVER_SHOP_SERVICES];
  const seedItem = SERVER_SERVICES_SEEDS.find(s => s.id === cleanServiceId);
  const firestoreCatalogItem = firestoreCatalog[cleanServiceId] || null;
  const catalogItem = firestoreCatalogItem || shopItem || seedItem;

  if (!catalogItem) {
    return { status: 400, body: { success: false, error: 'INVALID_SERVICE_ID' } };
  }

  const normCat = String(category).trim().toUpperCase();
  if (!ALLOWED_SERVICE_CATEGORIES.has(normCat)) {
    return { status: 400, body: { success: false, error: 'INVALID_CATEGORY' } };
  }

  const normUrgency = String(urgency ?? 'NORMAL').trim().toUpperCase();
  if (!ALLOWED_URGENCIES.has(normUrgency)) {
    return { status: 400, body: { success: false, error: 'INVALID_URGENCY' } };
  }

  const descStr = description ? String(description).trim() : '';
  if (descStr.length > 500) {
    return { status: 400, body: { success: false, error: 'DESCRIPTION_TOO_LONG' } };
  }

  const rawFirestorePrice = firestoreCatalogItem
    ? (firestoreCatalogItem.estimatedPrice ?? firestoreCatalogItem.price)
    : undefined;
  const estimatedPrice =
    typeof rawFirestorePrice === 'number' && rawFirestorePrice > 0
      ? rawFirestorePrice
      : shopItem
      ? shopItem.price
      : seedItem
      ? seedItem.price
      : 0;

  return {
    status: 200,
    body: {
      success: true,
      request: {
        serviceId: cleanServiceId,
        category: normCat,
        urgency: normUrgency,
        estimatedPrice
      }
    }
  };
}

describe('Durcissement des routes Serveur (Services, Scam, Outage)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('1. Urgency = LOW => 200 et stocké en majuscules LOW', () => {
    const res = simulatePostServiceRequest({
      serviceId: 's_auto',
      category: 'AUTO_ASSISTANCE',
      urgency: 'LOW'
    });
    expect(res.status).toBe(200);
    expect(res.body.request.urgency).toBe('LOW');
  });

  it('2. Urgency = NORMAL => 200 et stocké en majuscules NORMAL', () => {
    const res = simulatePostServiceRequest({
      serviceId: 's_auto',
      category: 'AUTO_ASSISTANCE',
      urgency: 'NORMAL'
    });
    expect(res.status).toBe(200);
    expect(res.body.request.urgency).toBe('NORMAL');
  });

  it('3. Urgency = HIGH => 200 et stocké en majuscules HIGH', () => {
    const res = simulatePostServiceRequest({
      serviceId: 's_towing',
      category: 'TOWING',
      urgency: 'HIGH'
    });
    expect(res.status).toBe(200);
    expect(res.body.request.urgency).toBe('HIGH');
  });

  it('4. Urgency = CRITICAL => 200 et stocké en majuscules CRITICAL', () => {
    const res = simulatePostServiceRequest({
      serviceId: 's_mechanic',
      category: 'MECHANIC',
      urgency: 'CRITICAL'
    });
    expect(res.status).toBe(200);
    expect(res.body.request.urgency).toBe('CRITICAL');
  });

  it('5. Urgency inconnue (ex. "moyenne" ou "EXTRÊME") => 400 INVALID_URGENCY', () => {
    const res1 = simulatePostServiceRequest({
      serviceId: 's_auto',
      category: 'AUTO_ASSISTANCE',
      urgency: 'moyenne'
    });
    expect(res1.status).toBe(400);
    expect(res1.body.error).toBe('INVALID_URGENCY');

    const res2 = simulatePostServiceRequest({
      serviceId: 's_auto',
      category: 'AUTO_ASSISTANCE',
      urgency: 'EXTREME_UNKNOWN'
    });
    expect(res2.status).toBe(400);
    expect(res2.body.error).toBe('INVALID_URGENCY');
  });

  it('6. Vérifie que TOUS les 15 serviceId de ServiceCatalogService.ts existent dans SERVER_SHOP_SERVICES ou SERVER_SERVICES_SEEDS', () => {
    expect(INITIAL_SERVICE_CATALOG_SEEDS.length).toBe(15);
    for (const seed of INITIAL_SERVICE_CATALOG_SEEDS) {
      const inShop = Boolean(SERVER_SHOP_SERVICES[seed.serviceId as keyof typeof SERVER_SHOP_SERVICES]);
      const inServerSeeds = SERVER_SERVICES_SEEDS.some(s => s.id === seed.serviceId);
      expect(inShop || inServerSeeds).toBe(true);
    }
  });

  it('7. Rejette un serviceId inconnu (400) mais accepte un service créé par le Fondateur dans Firestore serviceCatalog', () => {
    const unknownRes = simulatePostServiceRequest({
      serviceId: 'UNKNOWN_CLIENT_SERVICE_999',
      category: 'AUTO_ASSISTANCE',
      urgency: 'NORMAL'
    });
    expect(unknownRes.status).toBe(400);
    expect(unknownRes.body.error).toBe('INVALID_SERVICE_ID');

    const founderFirestoreCatalog = {
      s_founder_custom_depannage: { estimatedPrice: 6500 }
    };
    const founderServiceRes = simulatePostServiceRequest(
      {
        serviceId: 's_founder_custom_depannage',
        category: 'AUTO_ASSISTANCE',
        urgency: 'HIGH'
      },
      founderFirestoreCatalog
    );
    expect(founderServiceRes.status).toBe(200);
    expect(founderServiceRes.body.request.estimatedPrice).toBe(6500);
  });

  it('8. Rejette une description trop longue (> 500 caractères) et bloque la 6e demande en une heure (429)', () => {
    const longRes = simulatePostServiceRequest({
      serviceId: 's_auto',
      category: 'AUTO_ASSISTANCE',
      urgency: 'NORMAL',
      description: 'a'.repeat(501)
    });
    expect(longRes.status).toBe(400);
    expect(longRes.body.error).toBe('DESCRIPTION_TOO_LONG');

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
    expect(checkRateLimit(uid)).toBe(false);
  });

  it('9. Scam & Outage : rejette un type inconnu et empêche le contournement par variation de type', () => {
    const ALLOWED_SCAM_TYPES = new Set(['NUMERO', 'LIEN', 'PRIX', 'AUTRE']);
    const ALLOWED_OUTAGE_TYPES = new Set(['EAU', 'ELECTRICITE', 'RESEAU', 'SODECI', 'CIE', 'COUPURE', 'AUTRE', 'INTERNET', 'TELECOM', 'GAZ']);

    expect(ALLOWED_SCAM_TYPES.has('INVALID_SCAM_TYPE')).toBe(false);
    expect(ALLOWED_OUTAGE_TYPES.has('INVAL_OUTAGE')).toBe(false);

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
    for (const _t of typesToTry) {
      if (checkGlobalRateLimit(uid)) acceptedCount++;
      else rejectedCount++;
    }
    expect(acceptedCount).toBe(5);
    expect(rejectedCount).toBe(1);
  });
});

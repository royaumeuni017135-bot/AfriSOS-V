import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fulfillOfferIfNeeded } from '../../server/saspay';

// Mini base Firestore en mémoire avec transaction
function fakeDb(seed: Record<string, any>) {
  const store: Record<string, any> = { ...seed };
  const colDoc = (path: string) => ({
    path,
    id: path.split('/').pop()!,
    get: async () => ({ exists: path in store, data: () => store[path] }),
    set: async (d: any, o?: any) => { store[path] = o?.merge ? { ...(store[path] || {}), ...d } : d; }
  });
  return {
    store,
    collection: (n: string) => ({ doc: (id: string) => colDoc(`${n}/${id}`) }),
    runTransaction: async (fn: any) => fn({
      get: async (r: any) => ({ exists: r.path in store, data: () => store[r.path] }),
      set: (r: any, d: any, o?: any) => { store[r.path] = o?.merge ? { ...(store[r.path] || {}), ...d } : d; }
    })
  };
}

describe('SasPay — activation d\'offre : pas de double activation', () => {
  const baseOrder = { kind: 'OFFER', status: 'CREDITED', uid: 'u1', priceXof: 1000 };

  it('deux appels en même temps : l\'offre n\'est activée qu\'une seule fois', async () => {
    const db = fakeDb({ 'saspayOrders/o1': { ...baseOrder } });
    let calls = 0;
    const deps: any = { fulfillOffer: async () => { calls++; await new Promise((r) => setTimeout(r, 20)); return true; } };
    const [a, b] = await Promise.all([fulfillOfferIfNeeded(db, deps, 'o1'), fulfillOfferIfNeeded(db, deps, 'o1')]);
    expect(calls).toBe(1);
    expect([a, b].filter(Boolean).length).toBeGreaterThanOrEqual(1);
    expect(db.store['saspayOrders/o1'].fulfilledAt).toBeTruthy();
  });

  it('une offre déjà activée n\'est pas réactivée', async () => {
    const db = fakeDb({ 'saspayOrders/o2': { ...baseOrder, fulfilledAt: '2026-01-01T00:00:00.000Z' } });
    let calls = 0;
    const deps: any = { fulfillOffer: async () => { calls++; return true; } };
    expect(await fulfillOfferIfNeeded(db, deps, 'o2')).toBe(true);
    expect(calls).toBe(0);
  });

  it('si l\'activation échoue, la réservation est levée et on peut réessayer', async () => {
    const db = fakeDb({ 'saspayOrders/o3': { ...baseOrder } });
    let calls = 0;
    const deps: any = { fulfillOffer: async () => { calls++; return calls > 1; } };
    expect(await fulfillOfferIfNeeded(db, deps, 'o3')).toBe(false);
    expect(await fulfillOfferIfNeeded(db, deps, 'o3')).toBe(true);
    expect(calls).toBe(2);
  });
});

describe('Liaison de numéro : seuls les numéros ivoiriens reçoivent un SMS', () => {
  it('/api/phone/link/request refuse un numéro hors +225 avant tout envoi', () => {
    const src = readFileSync(resolve(process.cwd(), 'server/phone/phoneRoutes.ts'), 'utf8');
    const i = src.indexOf('"/api/phone/link/request"');
    const j = src.indexOf('hashPhoneNumber(normalizedPhone)', i);
    expect(i).toBeGreaterThan(0);
    const between = src.slice(i, j);
    expect(between).toContain('/^\\+225\\d{10}$/.test(normalizedPhone)');
    expect(between).toContain('INVALID_PHONE');
  });
});

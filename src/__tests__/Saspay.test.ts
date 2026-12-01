import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import crypto from 'crypto';
import {
  verifyWebhookSignature, isPaidStatus, unwrapSaspay, readSaspayConfig,
  creditSaspayOrder, reconcileSaspayOrder
} from '../../server/saspay';
const read = (p: string) => readFileSync(p, 'utf8');

// Mini base Firestore en mémoire (juste ce dont le module a besoin)
function fakeDb(seed: Record<string, any> = {}) {
  const store: Record<string, any> = { ...seed };
  const ref = (path: string) => ({ path, id: path.split('/').pop()! });
  const colDoc = (path: string) => ({
    ...ref(path),
    get: async () => ({ exists: path in store, data: () => store[path], id: path.split('/').pop() }),
    set: async (d: any, o?: any) => { store[path] = o?.merge ? { ...(store[path] || {}), ...d } : d; },
    collection: (n: string) => collection(`${path}/${n}`)
  });
  const collection = (path: string): any => ({
    doc: (id?: string) => colDoc(`${path}/${id ?? 'auto' + Math.random().toString(36).slice(2)}`)
  });
  return {
    store,
    collection,
    runTransaction: async (fn: any) => fn({
      get: async (r: any) => ({ exists: r.path in store, data: () => store[r.path] }),
      set: (r: any, d: any, o?: any) => { store[r.path] = o?.merge ? { ...(store[r.path] || {}), ...d } : d; }
    })
  };
}

const order = { uid: 'u1', packId: 'p1', tokens: 100, priceXof: 1000, sessionId: 'sess1', status: 'PENDING' };

describe('SasPay — signature du webhook', () => {
  const secret = 'whsec_test';
  const body = '{"event":"transaction.success","data":{"id":"x"}}';
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = crypto.createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex');
  it('accepte une signature correcte', () => {
    expect(verifyWebhookSignature(body, sig, ts, secret)).toBe(true);
  });
  it('refuse : mauvais secret, corps modifié, absence de secret/en-têtes', () => {
    expect(verifyWebhookSignature(body, sig, ts, 'autre')).toBe(false);
    expect(verifyWebhookSignature(body + ' ', sig, ts, secret)).toBe(false);
    expect(verifyWebhookSignature(body, sig, ts, '')).toBe(false);
    expect(verifyWebhookSignature(body, undefined, ts, secret)).toBe(false);
    expect(verifyWebhookSignature(body, sig, undefined, secret)).toBe(false);
  });
  it('refuse un horodatage trop ancien (rejeu)', () => {
    const old = String(Math.floor(Date.now() / 1000) - 3600);
    const oldSig = crypto.createHmac('sha256', secret).update(`${old}.${body}`).digest('hex');
    expect(verifyWebhookSignature(body, oldSig, old, secret)).toBe(false);
  });
});

describe('SasPay — configuration et statuts', () => {
  it('sans clé : désactivé ; clé test = bac à sable ; clé live = production', () => {
    expect(readSaspayConfig({})).toBe(null);
    expect(readSaspayConfig({ SASPAY_SECRET_KEY: 'sk_test_x' })!.apiBase).toContain('sandbox-api.saspay.me');
    expect(readSaspayConfig({ SASPAY_SECRET_KEY: 'sk_live_x' })!.apiBase).toBe('https://api.saspay.me/api/v1');
  });
  it('seuls les statuts de succès comptent', () => {
    expect(isPaidStatus('SUCCESS')).toBe(true);
    expect(isPaidStatus('success')).toBe(true);
    expect(isPaidStatus('PENDING')).toBe(false);
    expect(isPaidStatus('FAILED')).toBe(false);
    expect(isPaidStatus(undefined)).toBe(false);
  });
  it('lit les réponses à plat ou dans { data }', () => {
    expect(unwrapSaspay({ status: 'A' }).status).toBe('A');
    expect(unwrapSaspay({ success: true, data: { status: 'B' } }).status).toBe('B');
  });
});

describe('SasPay — crédit des jetons', () => {
  it('crédite une seule fois (idempotent)', async () => {
    const db = fakeDb({ 'saspayOrders/o1': { ...order } });
    const a = await creditSaspayOrder(db, 'o1');
    const b = await creditSaspayOrder(db, 'o1');
    expect(a.credited).toBe(true);
    expect(b.credited).toBe(false);
    expect(b.already).toBe(true);
    expect(db.store['users/u1/tokenWallet/main'].balance).toBe(100);
    expect(db.store['users/u1/tokenWallet/current'].balance).toBe(100);
    expect(db.store['saspayOrders/o1'].status).toBe('CREDITED');
  });
  it('ajoute au solde existant', async () => {
    const db = fakeDb({ 'saspayOrders/o1': { ...order }, 'users/u1/tokenWallet/main': { balance: 50 } });
    await creditSaspayOrder(db, 'o1');
    expect(db.store['users/u1/tokenWallet/main'].balance).toBe(150);
  });
  it('commande inconnue : rien', async () => {
    const db = fakeDb();
    expect((await creditSaspayOrder(db, 'nope')).credited).toBe(false);
  });
});

describe('SasPay — vérification auprès de SasPay avant de créditer', () => {
  const cfg = { secretKey: 'sk_test_x', apiBase: 'https://sandbox-api.saspay.me/api/v1', webhookSecret: 's', publicBaseUrl: 'https://x' };
  const mkFetch = (json: any, ok = true) => (async () => ({ ok, status: ok ? 200 : 500, json: async () => json })) as any;
  it('statut en attente : aucun crédit', async () => {
    const db = fakeDb({ 'saspayOrders/o1': { ...order } });
    const r = await reconcileSaspayOrder(db, cfg, mkFetch({ status: 'PENDING' }), 'o1', order);
    expect(r.state).toBe('PENDING');
    expect(db.store['users/u1/tokenWallet/main']).toBe(undefined);
  });
  it('statut payé : crédit', async () => {
    const db = fakeDb({ 'saspayOrders/o1': { ...order } });
    const r = await reconcileSaspayOrder(db, cfg, mkFetch({ success: true, data: { status: 'SUCCESS', amount: '1000.00', currency: 'XOF' } }), 'o1', order);
    expect(r.state).toBe('CREDITED');
    expect(db.store['users/u1/tokenWallet/main'].balance).toBe(100);
  });
  it('montant différent de la commande : refusé', async () => {
    const db = fakeDb({ 'saspayOrders/o1': { ...order } });
    const r = await reconcileSaspayOrder(db, cfg, mkFetch({ status: 'SUCCESS', amount: '10.00' }), 'o1', order);
    expect(r.state).toBe('ERROR');
    expect(db.store['users/u1/tokenWallet/main']).toBe(undefined);
  });
  it('erreur SasPay : aucun crédit', async () => {
    const db = fakeDb({ 'saspayOrders/o1': { ...order } });
    const r = await reconcileSaspayOrder(db, cfg, mkFetch({}, false), 'o1', order);
    expect(r.state).toBe('ERROR');
    expect(db.store['users/u1/tokenWallet/main']).toBe(undefined);
  });
});

describe('SasPay — câblage (caché pour tous sauf Fondateur, ancien formulaire intact)', () => {
  it('module caché par défaut', () => {
    const src = read('src/config/defaultModules.ts');
    const i = src.indexOf("id: 'saspay_payments'");
    expect(i).toBeGreaterThan(0);
    const blk = src.slice(i, i + 900);
    expect(blk).toMatch(/status: 'HIDDEN'/);
    expect(blk).toMatch(/isCitizenVisible: false/);
  });
  it('le serveur garde le module (fermé par défaut), webhook avant express.json, routes après', () => {
    const s = read('server.ts');
    expect(s).toMatch(/SASPAY_MODULE_ID, "Paiement SasPay", \{ defaultStatus: "COMING_SOON" \}/);
    const iWebhook = s.indexOf('registerSaspayWebhook(app, saspayDeps)');
    const iJson = s.indexOf('app.use(express.json({ limit: "1mb" }));');
    const iRoutes = s.indexOf('registerSaspayRoutes(app, saspayDeps)');
    expect(iWebhook).toBeGreaterThan(0);
    expect(iWebhook).toBeLessThan(iJson);
    expect(iRoutes).toBeGreaterThan(iJson);
  });
  it('le module refuse un webhook non signé et ne fait jamais confiance au client', () => {
    const m = read('server/saspay.ts');
    expect(m).toMatch(/!cfg\.webhookSecret/);
    expect(m).toMatch(/INVALID_SIGNATURE/);
    expect(m).toMatch(/getEffectivePrice\(pack, Date\.now\(\)\)/);
    expect(m).toMatch(/priceXof !== expPrice \|\| tokens !== expTokens/);
    expect(m).toMatch(/checkout-sessions\/\$\{encodeURIComponent\(sessionId\)\}\/status\//);
  });
  it('l\'ancien formulaire de recharge n\'est pas touché', () => {
    expect(read('server.ts')).toMatch(/app\.post\("\/api\/wallet\/topup-request", handleWalletTopupRequest\)/);
    expect(read('src/components/Wallet/CosmeticTokenSatchelModal.tsx')).toMatch(/Recharger mon Wallet AfriSOS/);
  });
  it('bouton visible seulement si le serveur dit « enabled » ; hooks avant le retour anticipé (#310)', () => {
    const c = read('src/components/Wallet/CosmeticTokenSatchelModal.tsx');
    expect(c).toMatch(/saspayEnabled && !isModuleDisabled/);
    const iHook = c.indexOf('const [saspayEnabled');
    const iHook2 = c.indexOf('const [saspayWaiting');
    const iEarly = c.indexOf('if (!isOpen) return null;');
    expect(iHook).toBeGreaterThan(0);
    expect(iHook).toBeLessThan(iEarly);
    expect(iHook2).toBeLessThan(iEarly);
  });
});

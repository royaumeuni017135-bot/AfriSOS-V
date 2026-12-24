import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as vm from 'node:vm';

// Exécute le vrai public/sw.js dans un faux environnement de service worker.
function loadSw(fetchImpl: (req: any) => Promise<any>) {
  const handlers: Record<string, Function> = {};
  const store = new Map<string, any>();
  const puts: string[] = [];
  const cacheObj = {
    put: async (key: any, resp: any) => { const k = typeof key === 'string' ? key : key.url; puts.push(k); store.set(k, resp); },
    match: async (key: any) => store.get(typeof key === 'string' ? key : key.url),
    add: async () => {}, addAll: async () => {}, keys: async () => [], delete: async () => true
  };
  const sandbox: any = {
    self: {
      addEventListener: (t: string, fn: Function) => { handlers[t] = fn; },
      skipWaiting: () => {}, clients: { claim: async () => {} },
      registration: { showNotification: async () => {} }, location: { origin: 'https://afrisos.online' }
    },
    importScripts: () => {},
    caches: {
      open: async () => cacheObj,
      match: async (key: any) => store.get(typeof key === 'string' ? key : key.url),
      keys: async () => [], delete: async () => true
    },
    fetch: fetchImpl,
    URL, Response, Promise, setTimeout, clearTimeout, console: { log: () => {}, warn: () => {}, error: () => {} }
  };
  sandbox.self.caches = sandbox.caches;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync('public/sw.js', 'utf8'), sandbox);
  const navigate = async (path: string) => {
    let out: any;
    const event: any = {
      request: { url: `https://afrisos.online${path}`, method: 'GET', mode: 'navigate', headers: { get: () => 'text/html' } },
      respondWith: (p: any) => { out = p; }
    };
    handlers['fetch'](event);
    const res = out ? await out : undefined;
    await new Promise((r) => setTimeout(r, 20));
    return res;
  };
  return { navigate, puts, store };
}

const okResponse = (tag: string) => ({ status: 200, tag, clone() { return this; } });

describe('Service worker : écran de secours', () => {
  it('mémorise la page d\'accueil seulement', async () => {
    const sw = loadSw(async (req: any) => okResponse(req.url));
    await sw.navigate('/');
    expect(sw.puts.includes('/')).toBe(true);
  });
  it('ne mémorise jamais /faq, /a-propos ni un lien /s/...', async () => {
    const sw = loadSw(async (req: any) => okResponse(req.url));
    await sw.navigate('/faq');
    await sw.navigate('/a-propos');
    await sw.navigate('/s/abcdef123');
    expect(sw.puts.length).toBe(0);
  });
  it('hors connexion, /faq reçoit l\'écran de secours de l\'accueil, pas une autre page', async () => {
    let online = true;
    const sw = loadSw(async (req: any) => { if (!online) throw new Error('offline'); return okResponse(req.url); });
    await sw.navigate('/');
    await sw.navigate('/faq');
    online = false;
    const res = await sw.navigate('/faq');
    expect((res as any).tag).toBe('https://afrisos.online/');
  });
  it('seule la ligne de mémorisation a changé (version du service worker incrémentée)', () => {
    const s = fs.readFileSync('public/sw.js', 'utf8');
    expect(s.includes("url.pathname === '/'")).toBe(true);
    expect(s.includes("const SW_VERSION = 'v1.4.11'")).toBe(true);
  });
});

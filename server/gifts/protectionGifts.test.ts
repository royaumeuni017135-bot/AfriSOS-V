import { describe, it, expect } from "vitest";
import { registerProtectionGiftRoutes, generateGiftCode, hashGiftCode, normalizeGiftCode } from "./protectionGifts";

function makeEnv() {
  const store: Record<string, any> = {};
  let seq = 0;
  const mk = (path: string): any => ({
    path,
    id: path.split("/").pop(),
    doc: (k?: string) => mk(path + "/" + (k || "auto" + ++seq)),
    collection: (k: string) => mk(path ? path + "/" + k : k),
    get: async () => ({ exists: path in store, data: () => store[path] }),
    set: async (v: any, o?: any) => { store[path] = o?.merge ? { ...(store[path] || {}), ...v } : v; },
    update: async (v: any) => { store[path] = { ...(store[path] || {}), ...v }; },
    where: (f: string, _op: string, val: any) => ({
      limit: () => ({
        get: async () => {
          const docs = Object.keys(store)
            .filter((k) => k.startsWith(path + "/") && k.slice(path.length + 1).indexOf("/") === -1 && store[k][f] === val)
            .map((k) => ({ id: k.slice(path.length + 1), data: () => store[k] }));
          return { docs, empty: docs.length === 0 };
        }
      })
    })
  });
  const db: any = mk("");
  db.runTransaction = async (fn: any) => {
    const writes: Array<() => Promise<void>> = [];
    const r = await fn({
      get: (x: any) => x.get(),
      set: (x: any, v: any, o?: any) => writes.push(() => x.set(v, o)),
      update: (x: any, v: any) => writes.push(() => x.update(v))
    });
    for (const w of writes) await w();
    return r;
  };
  const routes: Record<string, any> = {};
  const app: any = { post: (p: string, h: any) => { routes["POST " + p] = h; }, get: (p: string, h: any) => { routes["GET " + p] = h; } };
  const state = { uid: "A" as string | null, verified: true, moduleOpen: true, rateOk: true, founder: false, codes: [] as string[], nowMs: Date.parse("2026-12-01T10:00:00Z") };
  registerProtectionGiftRoutes(app, {
    getDb: () => db,
    authenticate: async () => (state.uid ? { uid: state.uid } : null),
    rejectIfEmailUnverified: (res: any) => { if (!state.verified) { res.status(403).json({ success: false }); return true; } return false; },
    moduleAllowed: async () => (state.moduleOpen ? { allowed: true } : { allowed: false, status: 403, error: "fermé" }),
    rateLimit: async () => state.rateOk,
    verifyFounder: async () => (state.founder ? { authorized: true, uid: "FOUNDER" } : { authorized: false }),
    familyPlanMaxMembers: async (p) => ({ PLUS: 5, PRO: 10, MAX: 20 } as any)[p] || 0,
    now: () => new Date(state.nowMs),
    randomCode: () => (state.codes.length ? state.codes.shift()! : generateGiftCode())
  });
  const call = async (method: string, route: string, body: any = {}) => {
    const out: any = { status: 200 };
    const res: any = { status: (c: number) => { out.status = c; return res; }, json: (b: any) => { out.body = b; return res; } };
    await routes[method + " " + route]({ body, headers: {} }, res);
    return out;
  };
  store["users/A/tokenWallet/main"] = { balance: 500 };
  store["users/B/tokenWallet/main"] = { balance: 10 };
  return { store, call, state };
}

describe("Cadeau de protection — jetons", () => {
  it("le code est bien formé et son empreinte ne dépend pas des tirets ni de la casse", () => {
    const c = generateGiftCode();
    expect(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(c)).toBe(true);
    expect(normalizeGiftCode("abcd-efgh-jkmn")).toBe("ABCDEFGHJKMN");
    expect(hashGiftCode("abcd-efgh-jkmn")).toBe(hashGiftCode("ABCDEFGHJKMN"));
  });
  it("refuse sans connexion, e-mail non vérifié, module fermé, trop d'essais", async () => {
    const e = makeEnv();
    e.state.uid = null; expect((await e.call("POST", "/api/gifts/tokens/create", { tokens: 50 })).status).toBe(401); e.state.uid = "A";
    e.state.verified = false; expect((await e.call("POST", "/api/gifts/tokens/create", { tokens: 50 })).status).toBe(403); e.state.verified = true;
    e.state.moduleOpen = false; expect((await e.call("POST", "/api/gifts/tokens/create", { tokens: 50 })).status).toBe(403); e.state.moduleOpen = true;
    e.state.rateOk = false; expect((await e.call("POST", "/api/gifts/tokens/create", { tokens: 50 })).status).toBe(429);
  });
  it("montants hors limites et solde insuffisant refusés, rien n'est débité", async () => {
    const e = makeEnv();
    expect((await e.call("POST", "/api/gifts/tokens/create", { tokens: 5 })).status).toBe(400);
    expect((await e.call("POST", "/api/gifts/tokens/create", { tokens: 99999 })).status).toBe(400);
    expect((await e.call("POST", "/api/gifts/tokens/create", { tokens: 20.5 })).status).toBe(400);
    expect((await e.call("POST", "/api/gifts/tokens/create", { tokens: 600 })).status).toBe(402);
    expect(e.store["users/A/tokenWallet/main"].balance).toBe(500);
  });
  it("offrir : jetons retirés, code utilisable UNE seule fois par un autre", async () => {
    const e = makeEnv();
    const c = await e.call("POST", "/api/gifts/tokens/create", { tokens: 100 });
    expect(c.body.success).toBe(true);
    expect(e.store["users/A/tokenWallet/main"].balance).toBe(400);
    expect(JSON.stringify(e.store["giftCodes/" + c.body.giftId]).includes(c.body.code)).toBe(false);
    e.state.uid = "A";
    expect((await e.call("POST", "/api/gifts/redeem", { code: c.body.code })).status).toBe(400); // son propre cadeau
    e.state.uid = "B";
    const r = await e.call("POST", "/api/gifts/redeem", { code: c.body.code.toLowerCase() });
    expect(r.body.success).toBe(true);
    expect(e.store["users/B/tokenWallet/main"].balance).toBe(110);
    expect((await e.call("POST", "/api/gifts/redeem", { code: c.body.code })).status).toBe(400); // déjà utilisé
    expect(e.store["users/B/tokenWallet/main"].balance).toBe(110);
  });
  it("code faux, trop court, expiré", async () => {
    const e = makeEnv();
    expect((await e.call("POST", "/api/gifts/redeem", { code: "AAAA-BBBB-CCCC" })).status).toBe(400);
    expect((await e.call("POST", "/api/gifts/redeem", { code: "x" })).status).toBe(400);
    const c = await e.call("POST", "/api/gifts/tokens/create", { tokens: 50 });
    e.state.uid = "B"; e.state.nowMs += 31 * 24 * 3600 * 1000;
    const r = await e.call("POST", "/api/gifts/redeem", { code: c.body.code });
    expect(r.status).toBe(400);
    expect(r.body.error).toContain("expiré");
  });
  it("annuler : les jetons reviennent, puis le code ne marche plus ; un autre ne peut pas annuler", async () => {
    const e = makeEnv();
    const c = await e.call("POST", "/api/gifts/tokens/create", { tokens: 100 });
    e.state.uid = "B";
    expect((await e.call("POST", "/api/gifts/cancel", { giftId: c.body.giftId })).status).toBe(404);
    e.state.uid = "A";
    const k = await e.call("POST", "/api/gifts/cancel", { giftId: c.body.giftId });
    expect(k.body.refunded).toBe(100);
    expect(e.store["users/A/tokenWallet/main"].balance).toBe(500);
    expect((await e.call("POST", "/api/gifts/cancel", { giftId: c.body.giftId })).status).toBe(409);
    e.state.uid = "B";
    expect((await e.call("POST", "/api/gifts/redeem", { code: c.body.code })).status).toBe(400);
  });
  it("mes cadeaux : jamais le code", async () => {
    const e = makeEnv();
    const c = await e.call("POST", "/api/gifts/tokens/create", { tokens: 100 });
    const l = await e.call("GET", "/api/gifts/mine");
    expect(l.body.gifts.length).toBe(1);
    expect(JSON.stringify(l.body).includes(c.body.code)).toBe(false);
  });
});

describe("Cadeau de protection — Cercle familial offert", () => {
  it("seul le Fondateur crée un code ; offre et durée contrôlées", async () => {
    const e = makeEnv();
    expect((await e.call("POST", "/api/founder/gifts/family/create", { plan: "PLUS", months: 3 })).status).toBe(403);
    e.state.founder = true;
    expect((await e.call("POST", "/api/founder/gifts/family/create", { plan: "FREE", months: 3 })).status).toBe(400);
    expect((await e.call("POST", "/api/founder/gifts/family/create", { plan: "PLUS", months: 5 })).status).toBe(400);
    const r = await e.call("POST", "/api/founder/gifts/family/create", { plan: "PLUS", months: 3, note: "Maman" });
    expect(r.status).toBe(201);
    expect(e.store["giftCodes/" + r.body.giftId].status).toBe("ACTIVE");
  });
  it("activer : le propriétaire du cercle reçoit le plan, un autre non, et une seule fois", async () => {
    const e = makeEnv();
    e.state.founder = true;
    const g = await e.call("POST", "/api/founder/gifts/family/create", { plan: "PLUS", months: 3 });
    e.store["familyCircles/C1"] = { ownerId: "B", plan: "FREE", maxMembers: 2, status: "ACTIVE" };
    e.state.uid = "A"; // pas de cercle
    expect((await e.call("POST", "/api/gifts/redeem", { code: g.body.code })).status).toBe(409);
    e.state.uid = "A";
    expect((await e.call("POST", "/api/gifts/redeem", { code: g.body.code, circleId: "C1" })).status).toBe(403); // pas propriétaire
    e.state.uid = "B";
    const r = await e.call("POST", "/api/gifts/redeem", { code: g.body.code });
    expect(r.body.success).toBe(true);
    expect(e.store["familyCircles/C1"].plan).toBe("PLUS");
    expect(e.store["familyCircles/C1"].maxMembers).toBe(5);
    const days = (Date.parse(e.store["familyCircles/C1"].expiryDate) - e.state.nowMs) / 86400000;
    expect(Math.round(days)).toBe(90);
    expect((await e.call("POST", "/api/gifts/redeem", { code: g.body.code })).status).toBe(400);
  });
  it("un cercle avec un autre abonnement actif est refusé ; même offre = on prolonge", async () => {
    const e = makeEnv();
    e.state.founder = true;
    const g1 = await e.call("POST", "/api/founder/gifts/family/create", { plan: "PRO", months: 1 });
    const g2 = await e.call("POST", "/api/founder/gifts/family/create", { plan: "PLUS", months: 1 });
    const exp = new Date(e.state.nowMs + 10 * 86400000).toISOString();
    e.store["familyCircles/C1"] = { ownerId: "B", plan: "PLUS", maxMembers: 5, expiryDate: exp, status: "ACTIVE" };
    e.state.uid = "B";
    expect((await e.call("POST", "/api/gifts/redeem", { code: g1.body.code })).status).toBe(409);
    expect((await e.call("POST", "/api/gifts/redeem", { code: g2.body.code })).body.success).toBe(true);
    const days = (Date.parse(e.store["familyCircles/C1"].expiryDate) - e.state.nowMs) / 86400000;
    expect(Math.round(days)).toBe(40);
  });
});

import { describe, it, expect } from "vitest";
import { registerFamilyTripRoutes, tripMessages, firstNameOf, tripIdFor, shouldNotifyEnd } from "./tripAlerts";

function makeEnv() {
  const store: Record<string, any> = {};
  const mk = (path: string): any => ({
    path,
    doc: (k: string) => mk(path + "/" + k),
    collection: (k: string) => mk(path ? path + "/" + k : k),
    get: async () => ({ exists: path in store, data: () => store[path] }),
    set: async (v: any, o?: any) => { store[path] = o?.merge ? { ...(store[path] || {}), ...v } : v; },
    update: async (v: any) => { store[path] = { ...(store[path] || {}), ...v }; }
  });
  const db: any = mk("");
  db.runTransaction = async (fn: any) => {
    const writes: Array<() => Promise<void>> = [];
    const r = await fn({ get: (x: any) => x.get(), update: (x: any, v: any) => writes.push(() => x.update(v)), set: (x: any, v: any) => writes.push(() => x.set(v)) });
    for (const w of writes) await w();
    return r;
  };
  const routes: Record<string, any> = {};
  const app: any = { post: (p: string, h: any) => { routes[p] = h; } };
  const state = { uid: "U1" as string | null, verified: true, moduleOpen: true, rateOk: true, pushes: [] as any[] };
  registerFamilyTripRoutes(app, {
    getDb: () => db,
    authenticate: async () => (state.uid ? { uid: state.uid } : null),
    rejectIfEmailUnverified: (res: any) => { if (!state.verified) { res.status(403).json({ success: false }); return true; } return false; },
    moduleAllowed: async () => (state.moduleOpen ? { allowed: true } : { allowed: false, status: 403, error: "fermé" }),
    rateLimit: async () => state.rateOk,
    sendPush: async (uid: string, p: any) => { state.pushes.push({ uid, ...p }); }
  });
  const call = async (route: string, body: any) => {
    const out: any = { status: 200 };
    const res: any = { status: (c: number) => { out.status = c; return res; }, json: (b: any) => { out.body = b; return res; } };
    await routes[route]({ body, headers: {} }, res);
    return out;
  };
  store["familyCircles/C1"] = {
    status: "ACTIVE",
    memberIds: ["U1", "U2", "U3", "U4"],
    members: [
      { userId: "U1", name: "Awa Traoré", status: "ACTIVE", permissions: { routeAlerts: true } },
      { userId: "U2", name: "Koffi Yao", status: "ACTIVE", permissions: { routeAlerts: true } },
      { userId: "U3", name: "Mariam Bah", status: "ACTIVE", permissions: { routeAlerts: false } },
      { userId: "U4", name: "Yves Kone", status: "PENDING", permissions: { routeAlerts: true } }
    ]
  };
  return { store, call, state };
}

const START = { circleId: "C1", recipientIds: ["U2"], notifyArrival: false, originName: "Cocody", destinationName: "Plateau", tripKey: "abc12345" };

describe("Protection des proches — départ", () => {
  it("refuse sans connexion, e-mail non vérifié, module fermé, trop d'essais", async () => {
    const e = makeEnv();
    e.state.uid = null; expect((await e.call("/api/family/trip/start", START)).status).toBe(401); e.state.uid = "U1";
    e.state.verified = false; expect((await e.call("/api/family/trip/start", START)).status).toBe(403); e.state.verified = true;
    e.state.moduleOpen = false; expect((await e.call("/api/family/trip/start", START)).status).toBe(403); e.state.moduleOpen = true;
    e.state.rateOk = false; expect((await e.call("/api/family/trip/start", START)).status).toBe(429);
  });
  it("prévient uniquement les proches choisis (notification + téléphone), sans position", async () => {
    const e = makeEnv();
    const r = await e.call("/api/family/trip/start", START);
    expect(r.body.success).toBe(true);
    expect(r.body.notified).toBe(1);
    const n = e.store["users/U2/notifications/ft_start_" + tripIdFor("U1", "abc12345")];
    expect(n.title).toContain("Awa");
    expect(n.message).toContain("Cocody");
    expect(n.message).not.toContain("Tu seras prévenu");
    expect(/"(lat|lng|location)"/.test(JSON.stringify(n))).toBe(false);
    expect(e.state.pushes.length).toBe(1);
    expect(e.state.pushes[0].uid).toBe("U2");
    expect(e.store["users/U3/notifications/ft_start_" + tripIdFor("U1", "abc12345")]).toBe(undefined);
  });
  it("annonce l'arrivée seulement si la personne l'a choisi", async () => {
    const e = makeEnv();
    await e.call("/api/family/trip/start", { ...START, notifyArrival: true });
    const n = e.store["users/U2/notifications/ft_start_" + tripIdFor("U1", "abc12345")];
    expect(n.message).toContain("prévenu(e) à son arrivée");
  });
  it("ne prévient jamais un proche qui a coupé les alertes, un invité non accepté, un inconnu ou soi-même", async () => {
    const e = makeEnv();
    const r = await e.call("/api/family/trip/start", { ...START, recipientIds: ["U2", "U3", "U4", "U9", "U1"] });
    expect(r.body.notified).toBe(1);
    expect(r.body.skipped).toBe(4);
    expect(e.state.pushes.length).toBe(1);
    const only = await e.call("/api/family/trip/start", { ...START, tripKey: "zzzz9999", recipientIds: ["U3"] });
    expect(only.status).toBe(400);
  });
  it("refuse un cercle dont on n'est pas membre, une requête invalide, trop de proches", async () => {
    const e = makeEnv();
    e.state.uid = "OUT"; expect((await e.call("/api/family/trip/start", START)).status).toBe(403); e.state.uid = "U1";
    expect((await e.call("/api/family/trip/start", { ...START, tripKey: "x" })).status).toBe(400);
    expect((await e.call("/api/family/trip/start", { ...START, recipientIds: [] })).status).toBe(400);
    const many = Array.from({ length: 11 }, (_, i) => "U" + (10 + i));
    expect((await e.call("/api/family/trip/start", { ...START, recipientIds: many })).status).toBe(400);
    expect((await e.call("/api/family/trip/start", { ...START, circleId: "NOPE" })).status).toBe(404);
  });
  it("un même départ renvoyé ne prévient pas deux fois", async () => {
    const e = makeEnv();
    await e.call("/api/family/trip/start", START);
    const again = await e.call("/api/family/trip/start", START);
    expect(again.body.already).toBe(true);
    expect(e.state.pushes.length).toBe(1);
  });
});

describe("Protection des proches — fin du trajet", () => {
  it("arrivée : prévient seulement si choisi, une seule fois, et seulement par le propriétaire", async () => {
    const e = makeEnv();
    const s = await e.call("/api/family/trip/start", { ...START, notifyArrival: true });
    e.state.uid = "U2"; expect((await e.call("/api/family/trip/end", { tripId: s.body.tripId, status: "ARRIVED" })).status).toBe(403);
    e.state.uid = "U1";
    const end = await e.call("/api/family/trip/end", { tripId: s.body.tripId, status: "ARRIVED" });
    expect(end.body.notified).toBe(1);
    expect(e.store["users/U2/notifications/ft_end_" + s.body.tripId].title).toContain("arrivé");
    const twice = await e.call("/api/family/trip/end", { tripId: s.body.tripId, status: "ARRIVED" });
    expect(twice.body.already).toBe(true);
    expect(e.state.pushes.length).toBe(2);
  });
  it("sans avertissement d'arrivée choisi, personne n'est prévenu à la fin", async () => {
    const e = makeEnv();
    const s = await e.call("/api/family/trip/start", START);
    const end = await e.call("/api/family/trip/end", { tripId: s.body.tripId, status: "ARRIVED" });
    expect(end.body.notified).toBe(0);
    expect(e.state.pushes.length).toBe(1);
  });
  it("après une alerte (retard, arrêt, silence), l'arrivée rassure les proches même sans l'avoir demandé", async () => {
    const e = makeEnv();
    const s = await e.call("/api/family/trip/start", START);
    e.store["familyTrips/" + s.body.tripId].lateAlertedAt = new Date().toISOString();
    const end = await e.call("/api/family/trip/end", { tripId: s.body.tripId, status: "ARRIVED" });
    expect(end.body.notified).toBe(1);
    expect(e.store["users/U2/notifications/ft_end_" + s.body.tripId].title).toContain("arrivé");
  });
  it("shouldNotifyEnd : demandé = oui ; alerté + arrivé = oui ; alerté + annulé ou rien = non", () => {
    expect(shouldNotifyEnd({ notifyArrival: true }, "ARRIVED")).toBe(true);
    expect(shouldNotifyEnd({ notifyArrival: false, lateAlertedAt: "x" }, "ARRIVED")).toBe(true);
    expect(shouldNotifyEnd({ notifyArrival: false, alertedAt: "x" }, "ARRIVED")).toBe(true);
    expect(shouldNotifyEnd({ notifyArrival: false, lateAlertedAt: "x" }, "CANCELLED")).toBe(false);
    expect(shouldNotifyEnd({ notifyArrival: false }, "ARRIVED")).toBe(false);
    expect(shouldNotifyEnd(null, "ARRIVED")).toBe(false);
  });
  it("requête invalide ou trajet inconnu", async () => {
    const e = makeEnv();
    expect((await e.call("/api/family/trip/end", { tripId: "x", status: "BIZARRE" })).status).toBe(400);
    expect((await e.call("/api/family/trip/end", { tripId: "ft_inconnu", status: "ARRIVED" })).status).toBe(404);
  });
});

describe("Textes", () => {
  it("restent courts, sans position, et nomment le prénom seulement", () => {
    expect(firstNameOf("Awa Traoré")).toBe("Awa");
    expect(firstNameOf("")).toBe("Un proche");
    expect(tripMessages("CANCELLED", "Awa", "A", "B", true).title).toContain("arrêté");
    expect(tripMessages("START", "Awa", "", "", false).body).toContain("son point de départ");
  });
});

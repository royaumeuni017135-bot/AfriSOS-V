import { describe, it, expect } from "vitest";
import { registerProTeamNotifyRoutes, cleanTeamMessage } from "./teamNotify";

function makeEnv() {
  const store: Record<string, any> = {};
  const mk = (path: string): any => ({
    path,
    doc: (k: string) => mk(path + "/" + k),
    collection: (k: string) => mk(path ? path + "/" + k : k),
    get: async () => {
      if (path.split("/").length % 2 === 1) {
        const docs = Object.keys(store)
          .filter((k) => k.startsWith(path + "/") && k.slice(path.length + 1).indexOf("/") === -1)
          .map((k) => ({ id: k.slice(path.length + 1), data: () => store[k] }));
        return { docs, empty: docs.length === 0 };
      }
      return { exists: path in store, data: () => store[path] };
    },
    set: async (v: any, o?: any) => { store[path] = o?.merge ? { ...(store[path] || {}), ...v } : v; }
  });
  const db: any = mk("");
  const routes: Record<string, any> = {};
  const app: any = { post: (p: string, h: any) => { routes[p] = h; } };
  const state = { uid: "OWN" as string | null, verified: true, moduleOpen: true, rateOk: true, pushes: [] as any[] };
  registerProTeamNotifyRoutes(app, {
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
  store["businesses/B1"] = { ownerUserId: "OWN", companyName: "Clinique Soleil" };
  store["businesses/B1/members/OWN"] = { userId: "OWN", role: "OWNER", status: "active" };
  store["businesses/B1/members/ADM"] = { userId: "ADM", role: "ADMIN", status: "active" };
  store["businesses/B1/members/M1"] = { userId: "M1", role: "MEMBER", status: "active" };
  store["businesses/B1/members/M2"] = { userId: "M2", role: "MEMBER", status: "active", muteTeamMessages: true };
  store["businesses/B1/members/M3"] = { userId: "M3", role: "MEMBER", status: "removed" };
  return { store, call, state };
}

describe("Notifications d'équipe", () => {
  it("refuse sans connexion, e-mail non vérifié, module fermé", async () => {
    const e = makeEnv();
    e.state.uid = null; expect((await e.call("/api/pro/team/notify", { businessId: "B1", message: "Salut" })).status).toBe(401); e.state.uid = "OWN";
    e.state.verified = false; expect((await e.call("/api/pro/team/notify", { businessId: "B1", message: "Salut" })).status).toBe(403); e.state.verified = true;
    e.state.moduleOpen = false; expect((await e.call("/api/pro/team/notify", { businessId: "B1", message: "Salut" })).status).toBe(403);
  });
  it("seuls propriétaire/administrateur envoient ; un étranger ou un simple membre est refusé", async () => {
    const e = makeEnv();
    e.state.uid = "M1"; expect((await e.call("/api/pro/team/notify", { businessId: "B1", message: "Salut" })).status).toBe(403);
    e.state.uid = "STRANGER"; expect((await e.call("/api/pro/team/notify", { businessId: "B1", message: "Salut" })).status).toBe(403);
    e.state.uid = "ADM"; expect((await e.call("/api/pro/team/notify", { businessId: "B1", message: "Salut" })).body.success).toBe(true);
  });
  it("prévient les membres actifs seulement (pas l'expéditeur, pas les retirés, pas ceux qui ont coupé)", async () => {
    const e = makeEnv();
    const r = await e.call("/api/pro/team/notify", { businessId: "B1", message: "Réunion demain à 8h" });
    expect(r.body.success).toBe(true);
    expect(e.state.pushes.map((p) => p.uid).sort()).toEqual(["ADM", "M1"]);
    const n = Object.entries(e.store).find(([k]) => k.startsWith("users/M1/notifications/"))![1];
    expect(n.message).toBe("Réunion demain à 8h");
    expect(n.title).toContain("Clinique Soleil");
    expect(Object.keys(e.store).some((k) => k.startsWith("users/M3/") || k.startsWith("users/M2/") || k.startsWith("users/OWN/"))).toBe(false);
  });
  it("limite d'envois, message trop court", async () => {
    const e = makeEnv();
    expect((await e.call("/api/pro/team/notify", { businessId: "B1", message: "a" })).status).toBe(400);
    e.state.rateOk = false;
    expect((await e.call("/api/pro/team/notify", { businessId: "B1", message: "Salut" })).status).toBe(429);
  });
  it("couper les messages : seulement pour soi, et seulement si membre actif", async () => {
    const e = makeEnv();
    e.state.uid = "M1";
    expect((await e.call("/api/pro/team/mute", { businessId: "B1", muted: true })).body.muted).toBe(true);
    expect(e.store["businesses/B1/members/M1"].muteTeamMessages).toBe(true);
    e.state.uid = "STRANGER";
    expect((await e.call("/api/pro/team/mute", { businessId: "B1", muted: true })).status).toBe(403);
    e.state.uid = "M3";
    expect((await e.call("/api/pro/team/mute", { businessId: "B1", muted: true })).status).toBe(403);
  });
  it("nettoyage du texte", () => {
    const r = cleanTeamMessage("  <b>Salut</b>\n\n  tout le monde ");
    expect(r.ok && r.value).toBe("b Salut /b tout le monde");
    expect(cleanTeamMessage("x").ok).toBe(false);
    expect(cleanTeamMessage("a".repeat(500)).ok && (cleanTeamMessage("a".repeat(500)) as any).value.length).toBe(300);
  });
});

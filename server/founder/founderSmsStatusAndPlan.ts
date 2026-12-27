import type { Express } from "express";
import type express from "express";

export interface SmsPlanInfo {
  [key: string]: any;
}

export interface FounderSmsStatusAndPlanRoutesDeps {
  getAdminDb: () => any;
  verifyFounderAuth: (req: express.Request) => Promise<{ authorized: boolean; uid?: string; error?: string }>;
  readSmsMode: () => { live: boolean; testOnlyList: string[]; dailyMax: number };
  readSmsLogSince: (sinceIso: string) => Promise<any[]>;
  getSmsPlan: (force?: boolean) => Promise<SmsPlanInfo>;
  checkSmsPlanAlerts: () => Promise<void>;
  invalidateSmsPlanCache: () => void;
}

export function registerFounderSmsStatusAndPlanRoutes(app: Express, deps: FounderSmsStatusAndPlanRoutesDeps) {
  const verifyFounderAuth = (...a: any[]): any => (deps.verifyFounderAuth as any)(...a);
  const readSmsLogSince = (...a: any[]): any => (deps.readSmsLogSince as any)(...a);
  const getSmsPlan = (...a: any[]): any => (deps.getSmsPlan as any)(...a);
  const checkSmsPlanAlerts = (...a: any[]): any => (deps.checkSmsPlanAlerts as any)(...a);

  app.get("/api/founder/sms-status", async (req, res) => {
    const f = await verifyFounderAuth(req);
    if (!f.authorized) return res.status(401).json({ success: false, error: "Accès Fondateur requis." });
    try {
      const now = new Date();
      const mode = deps.readSmsMode();
      const since30 = new Date(now.getTime() - 30 * 86400000).toISOString();
      const log = await readSmsLogSince(since30);
      const sent = log.filter((e) => e.status === "envoyé");
      const dayStart = now.toISOString().slice(0, 10);
      const week = new Date(now.getTime() - 7 * 86400000).toISOString();
      const byKind: Record<string, number> = {};
      for (const e of sent) byKind[e.kind] = (byKind[e.kind] || 0) + 1;
      const recent = log.slice().sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 15).map((e) => ({ at: e.at, kind: e.kind, status: e.status, reason: e.reason || null, code: e.code || null, to: e.to }));
      const plan = await getSmsPlan(req.query.refresh === "1");
      void checkSmsPlanAlerts();
      return res.json({
        success: true,
        live: mode.live,
        testOnly: mode.testOnlyList.length > 0,
        dailyMax: mode.dailyMax,
        sentToday: sent.filter((e) => String(e.at).startsWith(dayStart)).length,
        sent7d: sent.filter((e) => String(e.at) >= week).length,
        sent30d: sent.length,
        byKind,
        recent,
        plan,
        smsServerEnabled: await (async () => {
          try { const c = await deps.getAdminDb()?.collection("publicConfig").doc("system").get(); return Boolean(c?.exists && c.data()?.smsServerEnabled); } catch { return false; }
        })(),
      });
    } catch (e: any) {
      console.error("[sms-status]", e?.message || e);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // Interrupteur « SMS automatiques pour les citoyens » (SOS, invitations) : le Fondateur l'active/désactive ici.
  // (La connexion par téléphone et le compte Fondateur ne dépendent pas de cet interrupteur.)
  app.post("/api/founder/sms-server-enabled", async (req, res) => {
    const f = await verifyFounderAuth(req);
    if (!f.authorized || !deps.getAdminDb()) return res.status(401).json({ success: false, error: "Accès Fondateur requis." });
    if (typeof req.body?.enabled !== "boolean") return res.status(400).json({ success: false, error: "Valeur invalide." });
    try {
      await deps.getAdminDb().collection("publicConfig").doc("system").set(
        { smsServerEnabled: req.body.enabled, smsServerEnabledAt: new Date().toISOString() },
        { merge: true }
      );
      return res.json({ success: true, smsServerEnabled: req.body.enabled });
    } catch (e: any) {
      console.error("[sms-server-enabled]", e?.message || e);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // Plan de secours : si Orange refuse la lecture du solde, le Fondateur saisit son forfait à la main.
  app.post("/api/founder/sms-plan", async (req, res) => {
    const f = await verifyFounderAuth(req);
    if (!f.authorized || !deps.getAdminDb()) return res.status(401).json({ success: false, error: "Accès Fondateur requis." });
    const units = Number(req.body?.units);
    const expiresAt = String(req.body?.expiresAt || "");
    if (!Number.isFinite(units) || units < 0 || units > 1000000 || !Number.isFinite(Date.parse(expiresAt))) {
      return res.status(400).json({ success: false, error: "Nombre de SMS ou date invalide." });
    }
    await deps.getAdminDb().collection("smsUsage").doc("manualPlan").set({ units: Math.floor(units), expiresAt: new Date(expiresAt).toISOString(), startedAt: new Date().toISOString() });
    deps.invalidateSmsPlanCache();
    return res.json({ success: true });
  });
}

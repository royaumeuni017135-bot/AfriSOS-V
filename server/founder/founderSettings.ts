import type { Express } from "express";
import path from "path";
import { FieldValue } from "firebase-admin/firestore";
import { FOUNDER_SWITCHES, configValue, moduleValue, validateSwitchChange } from "../founderSwitches";
import { PUBLIC_PAGES, SAFETY_NOTICE } from "../seoPages";
import { htmlToText, sanitizeOverride, pathKey } from "../seoPagesEdit";
import { validateSchedule } from "../../src/utils/maintenance";
import { readSmsMode } from "../sms/smsGuard";

/**
 * Réglages du Fondateur : interrupteurs, horaire de maintenance, pages SEO, statut rapide, journal.
 * Déplacé tel quel depuis server.ts (aucun changement de comportement).
 */
export interface FounderSettingsDeps {
  getAdminDb: () => any;
  verifyFounderAuth: (req: any) => Promise<any>;
  getSeoOverrides: (force?: boolean) => Promise<any>;
  getSmsPlan: (force?: boolean) => Promise<any>;
  readSmsLogSince: (sinceIso: string) => Promise<any[]>;
}

export function registerFounderSettingsRoutes(app: Express, deps: FounderSettingsDeps) {
  // ── « Mes interrupteurs » : liste + changement (Fondateur seulement ; mêmes données que le reste de l'appli) ──
  app.get("/api/founder/switches", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized || !adminDb) return res.status(401).json({ success: false, error: "Accès Fondateur requis." });
    try {
      const cfgSnap = await adminDb.collection("publicConfig").doc("system").get();
      const cfg = cfgSnap.exists ? cfgSnap.data() || {} : {};
      const switches = [];
      for (const d of FOUNDER_SWITCHES) {
        let value: boolean;
        if (d.store === "module") {
          const m = await adminDb.collection("systemModules").doc(String(d.moduleId)).get();
          value = moduleValue(m.exists ? m.data() : null);
        } else {
          value = configValue(d, cfg);
        }
        switches.push({ key: d.key, label: d.label, help: d.help, value, sensitive: Boolean(d.sensitive) });
      }
      const sch = typeof cfg.maintenanceStartAt === "string" && typeof cfg.maintenanceEndAt === "string"
        ? { startAt: cfg.maintenanceStartAt, endAt: cfg.maintenanceEndAt } : null;
      return res.json({ success: true, switches, maintenanceSchedule: sch });
    } catch (e: any) {
      console.error("[founder-switches]", e?.message || e);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // Maintenance programmée : le Fondateur choisit un début et une fin ; elle s'applique réellement entre les deux.
  app.post("/api/founder/maintenance-schedule", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized || !adminDb) return res.status(401).json({ success: false, error: "Accès Fondateur requis." });
    try {
      const now = new Date().toISOString();
      if (req.body?.clear === true) {
        await adminDb.collection("publicConfig").doc("system").set(
          { maintenanceStartAt: null, maintenanceEndAt: null, updatedAt: now }, { merge: true });
        return res.json({ success: true, maintenanceSchedule: null });
      }
      const v = validateSchedule(req.body?.startAt, req.body?.endAt, Date.now());
      if (v.ok === false) return res.status(400).json({ success: false, error: v.error });
      await adminDb.collection("publicConfig").doc("system").set(
        { maintenanceStartAt: v.startAt, maintenanceEndAt: v.endAt, updatedAt: now }, { merge: true });
      return res.json({ success: true, maintenanceSchedule: { startAt: v.startAt, endAt: v.endAt } });
    } catch (e: any) {
      console.error("[maintenance-schedule]", e?.message || e);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  app.post("/api/founder/switches", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized || !adminDb) return res.status(401).json({ success: false, error: "Accès Fondateur requis." });
    try {
      const cfgSnap = await adminDb.collection("publicConfig").doc("system").get();
      const cfg = cfgSnap.exists ? cfgSnap.data() || {} : {};
      const v = validateSwitchChange(req.body?.key, req.body?.value, cfg);
      if (v.ok === false) return res.status(400).json({ success: false, error: v.error });
      const value = req.body.value as boolean;
      const now = new Date().toISOString();
      if (v.def.store === "module") {
        await adminDb.collection("systemModules").doc(String(v.def.moduleId)).set(
          { status: value ? "ACTIVE" : "HIDDEN", isCitizenVisible: value, updatedAt: now },
          { merge: true }
        );
      } else {
        await adminDb.collection("publicConfig").doc("system").set({ [v.def.key]: value, updatedAt: now }, { merge: true });
        if (v.def.key === "topupEnabled") {
          await adminDb.collection("systemModules").doc("wallet_recharge").set(
            { status: value ? "ACTIVE" : "MAINTENANCE", updatedAt: now },
            { merge: true }
          ).catch(() => undefined);
        }
      }
      return res.json({ success: true, key: v.def.key, value });
    } catch (e: any) {
      console.error("[founder-switches]", e?.message || e);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // ── « Tableau rapide » (lecture seule, Fondateur seulement) ──
  // Pages publiques : le Fondateur lit / modifie les textes (vérification serveur, texte simple converti en HTML sûr)
  app.get("/api/founder/seo-pages", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized || !adminDb) return res.status(401).json({ success: false, error: "Accès Fondateur requis." });
    const overrides = await deps.getSeoOverrides(true);
    return res.json({
      success: true,
      pages: PUBLIC_PAGES.map((p) => {
        const o = overrides[pathKey(p.path)];
        const custom = Boolean(o && o.bodyText);
        return {
          path: p.path,
          customized: custom,
          title: custom ? o!.title : p.title,
          description: custom ? o!.description : p.description,
          heading: custom ? o!.heading : p.heading,
          bodyText: custom ? o!.bodyText : htmlToText(p.body, SAFETY_NOTICE),
          original: { title: p.title, description: p.description, heading: p.heading, bodyText: htmlToText(p.body, SAFETY_NOTICE) }
        };
      })
    });
  });
  app.post("/api/founder/seo-pages", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized || !adminDb) return res.status(401).json({ success: false, error: "Accès Fondateur requis." });
    try {
      const path = String(req.body?.path || "");
      const page = PUBLIC_PAGES.find((p) => p.path === path);
      if (!page) return res.status(400).json({ success: false, error: "Page inconnue." });
      const key = pathKey(page.path);
      if (req.body?.reset === true) {
        await adminDb.collection("publicConfig").doc("seoPages").set({ pages: { [key]: FieldValue.delete() } }, { merge: true });
      } else {
        const clean = sanitizeOverride(req.body);
        if (!clean.ok) return res.status(400).json({ success: false, error: (clean as any).error });
        await adminDb.collection("publicConfig").doc("seoPages").set(
          { pages: { [key]: { ...clean.value, updatedAt: new Date().toISOString() } } }, { merge: true });
      }
      await deps.getSeoOverrides(true);
      return res.json({ success: true });
    } catch (err) {
      console.error("[SEO] enregistrement impossible:", (err as any)?.message || err);
      return res.status(500).json({ success: false, error: "Enregistrement impossible." });
    }
  });

  app.get("/api/founder/quick-status", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized || !adminDb) return res.status(401).json({ success: false, error: "Accès Fondateur requis." });
    try {
      const now = new Date();
      let firestoreOk = true;
      let citizensSms = false;
      try {
        const c = await adminDb.collection("publicConfig").doc("system").get();
        citizensSms = Boolean(c.exists && c.data()?.smsServerEnabled);
      } catch { firestoreOk = false; }
      const mode = readSmsMode();
      let sentToday = 0;
      let lastIssue: { at: string; kind: string; status: string; reason: string | null } | null = null;
      try {
        const log = await deps.readSmsLogSince(new Date(now.getTime() - 7 * 86400000).toISOString());
        const day = now.toISOString().slice(0, 10);
        sentToday = log.filter((e) => e.status === "envoyé" && String(e.at).startsWith(day)).length;
        const bad = log.filter((e) => e.status !== "envoyé").sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
        if (bad) lastIssue = { at: bad.at, kind: bad.kind, status: bad.status, reason: (bad as any).reason ?? null };
      } catch { /* sans gravité */ }
      let plan: { units: number | null; expiresAt: string | null; status: string } = { units: null, expiresAt: null, status: "" };
      try {
        const p: any = await deps.getSmsPlan(false);
        plan = { units: p?.units ?? null, expiresAt: p?.expiresAt ?? null, status: String(p?.status || "") };
      } catch { /* sans gravité */ }
      const key = String(process.env.SASPAY_SECRET_KEY || "");
      const saspayMode = !key ? "éteint" : key.startsWith("sk_test_") ? "test" : "réel";
      return res.json({
        success: true,
        version: String(process.env.RENDER_GIT_COMMIT || "").slice(0, 7) || null,
        startedAt: new Date(now.getTime() - process.uptime() * 1000).toISOString(),
        site: true,
        firestore: firestoreOk,
        saspay: saspayMode,
        sms: { live: mode.live, testOnly: mode.testOnlyList.length > 0, dailyMax: mode.dailyMax, sentToday, citizens: citizensSms, plan },
        lastSmsIssue: lastIssue,
      });
    } catch (e: any) {
      console.error("[quick-status]", e?.message || e);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // Journal d'historique des actions Fondateur (lecture seule) : relit simplement adminAuditLogs,
  // qui existe déjà et reçoit toutes les actions sensibles (Verrou, modules, etc.) — rien de nouveau à stocker.
  app.get("/api/founder/audit-log", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized || !adminDb) return res.status(401).json({ success: false, error: "Accès Fondateur requis." });
    try {
      const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit || "25"), 10) || 25));
      const snap = await adminDb.collection("adminAuditLogs").orderBy("timestamp", "desc").limit(limit).get().catch(() =>
        // Certaines entrées plus anciennes utilisent createdAt plutôt que timestamp : on retente sans tri si besoin.
        adminDb.collection("adminAuditLogs").limit(limit).get()
      );
      const entries = snap.docs.map((d) => {
        const v: any = d.data() || {};
        return {
          id: d.id,
          action: String(v.action || v.type || "Action"),
          at: String(v.timestamp || v.createdAt || v.at || ""),
          by: String(v.performedByUid || v.actorUid || v.uid || ""),
        };
      }).sort((a, b) => b.at.localeCompare(a.at));
      return res.json({ success: true, entries });
    } catch (e: any) {
      console.error("[founder-audit-log]", e?.message || e);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });
}

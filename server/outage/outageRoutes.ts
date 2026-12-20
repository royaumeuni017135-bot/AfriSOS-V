import type { Express } from "express";
import { canonicalZone, outagePostId, outagePostContent } from "../../src/shared/outageZones";
import { CITY_PRESETS as OUTAGE_CITY_PRESETS } from "../../src/data/locations";

/**
 * Radar des coupures : signalements, statut, annulation par l'auteur et modération du Fondateur.
 * Déplacé tel quel depuis server.ts (aucun changement de comportement).
 */
export interface OutageDeps {
  getAdminDb: () => any;
  authenticateFirebaseRequest: (req: any) => Promise<any>;
  verifyFounderAuth: (req: any) => Promise<any>;
  assertModuleOperationalForCitizen: (...args: any[]) => Promise<any>;
  rejectIfEmailUnverified: (...args: any[]) => boolean;
}

export function registerOutageRoutes(app: Express, deps: OutageDeps) {
  const { authenticateFirebaseRequest, verifyFounderAuth, assertModuleOperationalForCitizen, rejectIfEmailUnverified } = deps;

  const ALLOWED_OUTAGE_TYPES = new Set(['EAU', 'ELECTRICITE', 'RESEAU', 'SODECI', 'CIE', 'COUPURE', 'AUTRE', 'INTERNET', 'TELECOM', 'GAZ']);
  const outageReportGlobalRateLimitMap = new Map<string, number[]>();

  function checkOutageGlobalRateLimit(uid: string): boolean {
    const now = Date.now();
    const windowMs = 24 * 60 * 60 * 1000;
    const maxRequests = 5;
    const timestamps = (outageReportGlobalRateLimitMap.get(uid) || []).filter(t => now - t < windowMs);
    if (timestamps.length >= maxRequests) return false;
    timestamps.push(now);
    outageReportGlobalRateLimitMap.set(uid, timestamps);
    return true;
  }

  app.post("/api/outage/report", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
    if (!authUser) {
      return res.status(401).json({ success: false, error: "UNAUTHORIZED", message: "Authentification requise." });
    }
    if (rejectIfEmailUnverified(res, authUser)) return;
    // Le radar n'accepte des signalements que s'il est ouvert aux citoyens (module caché = fermé).
    const outageGate = await assertModuleOperationalForCitizen(req, "outage_radar_card", "Radar des coupures", { defaultStatus: "HIDDEN" });
    if (!outageGate.allowed) return res.status(outageGate.status || 403).json({ success: false, error: outageGate.error, message: outageGate.error });
    const { type, communeId, district } = req.body || {};
    if (!type || !communeId || !district) {
      return res.status(400).json({ success: false, error: "INVALID_REQUEST", message: "Type, communeId et district requis." });
    }

    const normType = String(type).trim().toUpperCase();
    if (!ALLOWED_OUTAGE_TYPES.has(normType)) {
      return res.status(400).json({
        success: false,
        error: "INVALID_TYPE",
        message: "Type de coupure non autorisé."
      });
    }

    const zone = canonicalZone(String(communeId), String(district), OUTAGE_CITY_PRESETS as any);
    const communeStr = zone.commune;
    const districtStr = zone.district;
    const locationRegex = /^[a-zA-Z0-9\s\u00C0-\u024F\u2019'-]{1,80}$/;

    if (!communeStr || communeStr.length > 80 || !locationRegex.test(communeStr)) {
      return res.status(400).json({
        success: false,
        error: "INVALID_COMMUNE",
        message: "Identifiant de commune invalide (max 80 caractères alphanumériques)."
      });
    }

    if (!districtStr || districtStr.length > 80 || !locationRegex.test(districtStr)) {
      return res.status(400).json({
        success: false,
        error: "INVALID_DISTRICT",
        message: "Identifiant de district invalide (max 80 caractères alphanumériques)."
      });
    }

    // 1. Limite globale par UID (5 par 24h tous types confondus)
    if (!checkOutageGlobalRateLimit(authUser.uid)) {
      return res.status(429).json({
        success: false,
        error: "RATE_LIMITED",
        message: "Limite globale atteinte : maximum 5 signalements de coupure par jour."
      });
    }

    // 2. Limite par type/heure (1 par heure par type)
    const oneHourAgo = new Date(Date.now() - 3600 * 1000).toISOString();
    if (adminDb) {
      try {
        const recentReports = await adminDb.collection("outageReports")
          .where("reporterId", "==", authUser.uid)
          .where("type", "==", normType)
          .where("createdAt", ">=", oneHourAgo)
          .limit(1)
          .get();

        if (!recentReports.empty) {
          return res.status(429).json({
            success: false,
            error: "RATE_LIMITED",
            message: "Limite atteinte : 1 signalement de ce type par heure."
          });
        }
      } catch (queryErr: any) {
        const fallbackSnap = await adminDb.collection("outageReports")
          .where("reporterId", "==", authUser.uid)
          .get();
        const hasRecent = fallbackSnap.docs.some(doc => {
          const d = doc.data();
          return d.type === normType && d.createdAt && d.createdAt >= oneHourAgo;
        });
        if (hasRecent) {
          return res.status(429).json({
            success: false,
            error: "RATE_LIMITED",
            message: "Limite atteinte : 1 signalement de ce type par heure."
          });
        }
      }
    }

    const now = Date.now();
    const expiresAt = new Date(now + 24 * 3600 * 1000).toISOString();
    const reportData = {
      type: normType,
      communeId: communeStr,
      district: districtStr,
      reporterId: authUser.uid,
      createdAt: new Date(now).toISOString(),
      expiresAt
    };

    try {
      let reportId = "mock_outage_id";
      if (adminDb) {
        const ref = await adminDb.collection("outageReports").add(reportData);
        reportId = ref.id;
      }
      // Alerte automatique dans le fil : seulement si le Fondateur l'a activée et si 2 personnes différentes confirment.
      let feedPostId: string | null = null;
      try {
        if (adminDb) {
          const fs = await adminDb.collection("systemSettings").doc("outageFeedSettings").get();
          if (fs.exists && fs.data()?.enabled === true) {
            const nowIso = new Date(now).toISOString();
            const same = await adminDb.collection("outageReports").where("type", "==", normType).where("communeId", "==", communeStr).where("district", "==", districtStr).limit(100).get();
            const reporters = new Set<string>();
            same.docs.forEach((d: any) => { const r = d.data(); if (r?.reporterId && String(r.expiresAt || "") > nowIso) reporters.add(String(r.reporterId)); });
            if (reporters.size >= 2) {
              const id = outagePostId(normType, communeStr, districtStr, nowIso.slice(0, 10));
              const content = outagePostContent(normType, communeStr, districtStr, reporters.size);
              const until = new Date(now + 24 * 3600 * 1000).toISOString();
              try {
                await adminDb.collection("publications").doc(id).create({
                  authorId: "afrisos_system", authorName: "AfriSOS Alerte", authorPseudo: "AfriSOS Alerte",
                  title: content.title, caption: content.caption, mediaType: "TEXT",
                  createdAt: nowIso, updatedAt: nowIso, status: "PUBLISHED", visibility: "PUBLIC",
                  reportCount: 0, likesCount: 0, dislikesCount: 0, commentsCount: 0, likedBy: [], dislikedBy: [], comments: [],
                  location: { city: communeStr, district: districtStr, zone: districtStr },
                  validFrom: nowIso, validUntil: until, expiresAt: until,
                  likesDisabled: true, commentsDisabled: true, isSystemAlert: true, source: "OUTAGE_RADAR",
                });
                feedPostId = id;
              } catch { /* déjà publiée aujourd'hui : pas de doublon */ }
            }
          }
        }
      } catch (feedErr: any) {
        console.warn("[outage/report] alerte fil ignorée:", feedErr?.message || feedErr);
      }
      return res.json({ success: true, reportId, feedPostId, message: "Coupure signalée avec succès." });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: "SERVER_ERROR", message: "Erreur serveur lors du signalement." });
    }
  });

  // Radar des coupures : coupures signalées dans les dernières 24 h, regroupées par quartier et par type.
  const OUTAGE_CANCEL_WINDOW_MS = 60 * 60 * 1000;

  app.get("/api/outage/status", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
    if (!authUser) {
      return res.status(401).json({ success: false, error: "UNAUTHORIZED", message: "Authentification requise." });
    }
    const gate = await assertModuleOperationalForCitizen(req, "outage_radar_card", "Radar des coupures", { defaultStatus: "HIDDEN" });
    if (!gate.allowed) return res.status(gate.status || 403).json({ success: false, error: gate.error });
    try {
      if (!adminDb) return res.json({ success: true, items: [] });
      const nowIso = new Date().toISOString();
      const snap = await adminDb.collection("outageReports").where("expiresAt", ">", nowIso).limit(300).get();
      const groups = new Map<string, { type: string; district: string; communeId: string; reporters: Set<string>; count: number; lastAt: string }>();
      snap.docs.forEach((d: any) => {
        const r = d.data();
        const key = `${r.type}|${String(r.communeId).toLowerCase()}|${String(r.district).toLowerCase()}`;
        const g = groups.get(key) || { type: r.type, district: r.district, communeId: r.communeId, reporters: new Set<string>(), count: 0, lastAt: "" };
        g.count += 1;
        if (r.reporterId) g.reporters.add(String(r.reporterId));
        if (String(r.createdAt || "") > g.lastAt) g.lastAt = String(r.createdAt || "");
        groups.set(key, g);
      });
      const items = Array.from(groups.values())
        .map(g => ({ type: g.type, district: g.district, communeId: g.communeId, count: g.count, confirmed: g.reporters.size >= 2, lastAt: g.lastAt }))
        .sort((a, b) => Number(b.confirmed) - Number(a.confirmed) || b.count - a.count || b.lastAt.localeCompare(a.lastAt))
        .slice(0, 30);
      // Mes propres signalements encore annulables (moins d'1 h)
      const cancelAfter = new Date(Date.now() - OUTAGE_CANCEL_WINDOW_MS).toISOString();
      const mine = snap.docs
        .map((d: any) => ({ id: d.id, ...d.data() }))
        .filter((r: any) => r.reporterId === authUser.uid && String(r.createdAt || "") >= cancelAfter)
        .map((r: any) => ({ id: r.id, type: r.type, communeId: r.communeId, district: r.district, createdAt: r.createdAt }))
        .slice(0, 5);
      return res.json({ success: true, items, mine });
    } catch (err: any) {
      console.error("[outage/status]", err?.message || err);
      return res.status(500).json({ success: false, error: "SERVER_ERROR", message: "Erreur serveur." });
    }
  });


  // Radar des coupures : la personne peut retirer SON signalement dans l'heure qui suit (erreur de clic, mauvais quartier).
  app.post("/api/outage/cancel", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
    if (!authUser?.uid) return res.status(401).json({ success: false, error: "UNAUTHORIZED", message: "Authentification requise." });
    const reportId = String(req.body?.reportId || "");
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(reportId)) return res.status(400).json({ success: false, error: "INVALID_REQUEST", message: "Signalement inconnu." });
    try {
      if (!adminDb) return res.status(503).json({ success: false, error: "DATABASE_UNAVAILABLE", message: "Base de données indisponible." });
      const ref = adminDb.collection("outageReports").doc(reportId);
      const snap = await ref.get();
      const r: any = snap.data();
      if (!snap.exists || r?.reporterId !== authUser.uid) return res.status(404).json({ success: false, error: "NOT_FOUND", message: "Signalement introuvable." });
      if (Date.now() - Date.parse(String(r.createdAt || "")) > OUTAGE_CANCEL_WINDOW_MS) {
        return res.status(403).json({ success: false, error: "TOO_LATE", message: "Tu peux annuler un signalement seulement dans l'heure qui suit." });
      }
      await ref.delete();
      // Si la coupure n'a plus 2 personnes différentes, l'alerte automatique du fil est retirée.
      try {
        const nowIso = new Date().toISOString();
        const same = await adminDb.collection("outageReports").where("type", "==", r.type).where("communeId", "==", r.communeId).where("district", "==", r.district).limit(100).get();
        const reporters = new Set<string>();
        same.docs.forEach((d: any) => { const x = d.data(); if (x?.reporterId && String(x.expiresAt || "") > nowIso) reporters.add(String(x.reporterId)); });
        if (reporters.size < 2) {
          const days = [0, 1].map(n => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10));
          for (const day of days) await adminDb.collection("publications").doc(outagePostId(String(r.type), String(r.communeId), String(r.district), day)).delete().catch(() => {});
        }
      } catch { /* l'annulation est faite ; le fil se met à jour à l'expiration */ }
      await adminDb.collection("adminAuditLogs").add({ action: "OUTAGE_REPORT_CANCELLED_BY_AUTHOR", performedByUid: authUser.uid, reportId, type: r.type, commune: r.communeId, district: r.district, timestamp: new Date().toISOString() }).catch(() => {});
      return res.json({ success: true, message: "Signalement annulé." });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: "SERVER_ERROR", message: "Erreur serveur." });
    }
  });

  // Radar des coupures — panneau Fondateur : voir et supprimer les signalements.
  app.get("/api/admin/outage", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const f = await verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: "FORBIDDEN", message: f.error || "Accès réservé au Fondateur." });
    try {
      if (!adminDb) return res.json({ success: true, reports: [], total: 0 });
      const snap = await adminDb.collection("outageReports").orderBy("createdAt", "desc").limit(200).get();
      const nowIso = new Date().toISOString();
      // Noms des personnes qui ont signalé (traçabilité, visible du Fondateur seulement)
      const uids = Array.from(new Set<string>(snap.docs.map((d: any) => String(d.data()?.reporterId || "")).filter(Boolean))).slice(0, 60);
      const names = new Map<string, string>();
      await Promise.all(uids.map(async (u) => {
        try {
          const us = await adminDb!.collection("users").doc(u).get();
          const ud: any = us.data() || {};
          names.set(u, String(ud.pseudo || ud.name || ud.displayName || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 30));
        } catch { /* nom indisponible */ }
      }));
      const reports = snap.docs.map((d: any) => { const r = d.data(); return { id: d.id, type: r.type, communeId: r.communeId, district: r.district, reporterId: r.reporterId, reporterName: names.get(String(r.reporterId)) || "", createdAt: r.createdAt, expiresAt: r.expiresAt, active: String(r.expiresAt || "") > nowIso }; });
      return res.json({ success: true, reports, total: reports.length, active: reports.filter((r: any) => r.active).length });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: "SERVER_ERROR", message: "Erreur serveur." });
    }
  });

  app.get("/api/admin/outage/settings", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const f = await verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: "FORBIDDEN" });
    try {
      const d = adminDb ? await adminDb.collection("systemSettings").doc("outageFeedSettings").get() : null;
      return res.json({ success: true, enabled: !!(d && d.exists && d.data()?.enabled === true) });
    } catch { return res.status(500).json({ success: false, error: "SERVER_ERROR" }); }
  });

  app.post("/api/admin/outage/settings", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const f = await verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: "FORBIDDEN" });
    try {
      if (!adminDb) return res.status(503).json({ success: false, error: "DATABASE_UNAVAILABLE" });
      await adminDb.collection("systemSettings").doc("outageFeedSettings").set({ enabled: req.body?.enabled === true, updatedAt: new Date().toISOString(), updatedBy: f.uid || "" }, { merge: true });
      return res.json({ success: true, enabled: req.body?.enabled === true });
    } catch { return res.status(500).json({ success: false, error: "SERVER_ERROR" }); }
  });

  app.post("/api/admin/outage/delete", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const f = await verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: "FORBIDDEN", message: f.error || "Accès réservé au Fondateur." });
    const zonesToClean: Array<{ type: string; commune: string; district: string }> = Array.isArray(req.body?.zones) ? req.body.zones.slice(0, 20) : [];
    const ids: string[] = Array.isArray(req.body?.ids) ? req.body.ids.map((x: any) => String(x)).filter((x: string) => /^[A-Za-z0-9_-]{1,80}$/.test(x)).slice(0, 100) : [];
    if (!ids.length) return res.status(400).json({ success: false, error: "INVALID_REQUEST", message: "Aucun signalement choisi." });
    try {
      if (!adminDb) return res.status(503).json({ success: false, error: "DATABASE_UNAVAILABLE" });
      const batch = adminDb.batch();
      ids.forEach(id => batch.delete(adminDb!.collection("outageReports").doc(id)));
      // Retire aussi l'alerte automatique du fil (aujourd'hui et hier) pour ces zones.
      const days = [0, 1].map(n => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10));
      for (const z of zonesToClean) {
        for (const day of days) batch.delete(adminDb!.collection("publications").doc(outagePostId(String(z.type), String(z.commune), String(z.district), day)));
      }
      await batch.commit();
      // Traçabilité : qui a supprimé quoi, et quand.
      await adminDb.collection("adminAuditLogs").add({
        action: "OUTAGE_REPORTS_DELETED", performedByUid: f.uid || "", performedByEmail: f.email || "",
        reportIds: ids, zones: zonesToClean.map((z) => ({ type: String(z.type), commune: String(z.commune), district: String(z.district) })),
        timestamp: new Date().toISOString()
      }).catch((e: any) => console.warn("[outage/delete] journal non écrit:", e?.message || e));
      return res.json({ success: true, deleted: ids.length });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: "SERVER_ERROR", message: "Erreur serveur." });
    }
  });
}

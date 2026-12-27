import type { Express } from "express";

/**
 * Communauté (suite) : transparence, présence en direct, connexions et statistiques Fondateur,
 * export des données du compte, données de référence de Raphaël.
 * Déplacé tel quel depuis server.ts (aucun changement de comportement).
 */
export interface CommunityExtrasDeps {
  getAdminDb: () => any;
  getAdminAuth: () => any;
  authenticateFirebaseRequest: (req: any) => Promise<any>;
  verifySupremeFounder: (req: any) => Promise<any>;
  getFounderUids: (...args: any[]) => Promise<Set<string>>;
  gateCommunity: (req: any, res: any, moduleId: string, label: string) => Promise<boolean>;
  cleanText: (v: any, max: number) => string;
}

export function registerCommunityExtraRoutes(app: Express, deps: CommunityExtrasDeps) {
  const authenticateFirebaseRequest = (...a: any[]): any => (deps.authenticateFirebaseRequest as any)(...a);
  const verifySupremeFounder = (...a: any[]): any => (deps.verifySupremeFounder as any)(...a);
  const getFounderUids = (...a: any[]): Promise<Set<string>> => (deps.getFounderUids as any)(...a);
  const gateCommunity = (...a: any[]): any => (deps.gateCommunity as any)(...a);
  const cleanText = (v: any, max: number): string => deps.cleanText(v, max);

  // --- Transparence & problèmes résolus (données agrégées, aucun auteur exposé) ---
  let transparencyCache: { at: number; data: any } | null = null;
  app.get("/api/transparency/summary", async (req, res) => {
    try {
      if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      if (!(await gateCommunity(req, res, "transparency_report", "Transparence"))) return;
      if (transparencyCache && Date.now() - transparencyCache.at < 10 * 60 * 1000) {
        return res.status(200).json(transparencyCache.data);
      }
      const incidents = deps.getAdminDb().collection("incidents");
      const [totalSnap, resolvedSnap, pubSnap, resolvedDocs] = await Promise.all([
        incidents.count().get(),
        incidents.where("status", "==", "RESOLVED").count().get(),
        deps.getAdminDb().collection("publications").count().get(),
        incidents.where("status", "==", "RESOLVED").limit(60).get()
      ]);
      const resolved = resolvedDocs.docs
        .map((d) => {
          const i: any = d.data();
          return {
            id: d.id,
            title: cleanText(i.title, 80),
            type: cleanText(i.type, 30),
            zone: cleanText(i.location?.address || i.location?.city || i.city || "", 60),
            resolvedAt: String(i.statusUpdatedAt || i.updatedAt || i.createdAt || "")
          };
        })
        .filter((i) => i.title)
        .sort((a, b) => (a.resolvedAt < b.resolvedAt ? 1 : -1))
        .slice(0, 20);
      const data = {
        success: true,
        generatedAt: new Date().toISOString(),
        totals: {
          incidents: totalSnap.data().count,
          resolved: resolvedSnap.data().count,
          publications: pubSnap.data().count
        },
        resolved
      };
      transparencyCache = { at: Date.now(), data };
      return res.status(200).json(data);
    } catch (err: any) {
      console.error("[Transparency]", err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // --- Fondateur : connexions en direct (activité enregistrée seulement si le module est ACTIVE) ---
  let liveConnCache: { on: boolean; at: number } = { on: false, at: 0 };
  const isLiveConnectionsOn = async (): Promise<boolean> => {
    if (Date.now() - liveConnCache.at < 60_000) return liveConnCache.on;
    let on = false;
    try {
      if (deps.getAdminDb()) {
        const d = await deps.getAdminDb().collection("systemModules").doc("founder_live_connections").get();
        on = d.exists && String(d.data()?.status || "").toUpperCase() === "ACTIVE";
      }
    } catch { on = false; }
    liveConnCache = { on, at: Date.now() };
    return on;
  };
  const presenceLastWrite = new Map<string, number>();

  app.post("/api/presence/ping", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!(await isLiveConnectionsOn()) || !deps.getAdminDb()) return res.json({ success: true, tracking: false });
      const now = Date.now();
      const isStart = req.body?.start === true;
      const last = presenceLastWrite.get(authUser.uid) || 0;
      if (!isStart && now - last < 90_000) return res.json({ success: true, tracking: true });
      presenceLastWrite.set(authUser.uid, now);
      if (presenceLastWrite.size > 5000) presenceLastWrite.clear();
      const iso = new Date(now).toISOString();
      const patch: Record<string, any> = { uid: authUser.uid, lastSeenAt: iso };
      if (isStart) patch.lastLoginAt = iso;
      await deps.getAdminDb().collection("presence").doc(authUser.uid).set(patch, { merge: true });
      return res.json({ success: true, tracking: true });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: "Erreur de suivi." });
    }
  });

  app.get("/api/founder/connections", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser) return res.status(401).json({ success: false, error: "Authentification requise." });
      const founderUids = await getFounderUids(authUser);
      if (!founderUids.has(authUser.uid)) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
      if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      const tracking = await isLiveConnectionsOn();
      const ONLINE_MS = 4 * 60_000;
      const now = Date.now();
      const [presSnap, recentSnap] = await Promise.all([
        deps.getAdminDb().collection("presence").orderBy("lastSeenAt", "desc").limit(60).get(),
        deps.getAdminDb().collection("users").orderBy("createdAt", "desc").limit(30).get().catch(() => null)
      ]);
      const presence = new Map<string, any>();
      presSnap.docs.forEach(d => presence.set(d.id, d.data()));
      const ids = new Set<string>([...presence.keys(), ...(recentSnap ? recentSnap.docs.map(d => d.id) : [])]);
      const idList = Array.from(ids).slice(0, 80);
      const userDocs = await Promise.all(idList.map(id => deps.getAdminDb()!.collection("users").doc(id).get().catch(() => null)));
      // Comptes absents de Firebase Auth (supprimés puis recréés, orphelins…)
      const missingInAuth = new Set<string>();
      try {
        if (deps.getAdminAuth() && idList.length > 0) {
          const authRes = await deps.getAdminAuth().getUsers(idList.map(uid => ({ uid })));
          authRes.notFound.forEach((n: any) => { if (n?.uid) missingInAuth.add(n.uid); });
        }
      } catch { /* si la vérification échoue, on ne classe personne comme supprimé par ce critère */ }
      const rows: any[] = [];
      const removed: any[] = [];
      idList.forEach((id, i) => {
        const d = userDocs[i];
        const pr = presence.get(id) || {};
        const lastSeenAt = pr.lastSeenAt || null;
        if (!d || !d.exists) {
          removed.push({ uid: id, name: "Compte inexistant", email: "", phone: "", role: "", createdAt: null, lastLoginAt: pr.lastLoginAt || null, lastSeenAt, online: false, reason: "Fiche utilisateur introuvable" });
          return;
        }
        const u: any = d.data() || {};
        const phone = String(u.phone || u.phoneNumber || u.phoneMasked || "").slice(0, 30);
        const row: any = {
          uid: id,
          name: String(u.fullName || u.displayName || u.name || u.pseudo || [u.firstName, u.lastName].filter(Boolean).join(" ") || "Sans nom").slice(0, 80),
          email: String(u.email || "").slice(0, 120),
          phone,
          role: String(u.role || "USER"),
          createdAt: (u.createdAt && typeof u.createdAt.toDate === 'function') ? u.createdAt.toDate().toISOString() : (u.createdAt || null),
          lastLoginAt: pr.lastLoginAt || null,
          lastSeenAt,
          online: lastSeenAt ? now - new Date(lastSeenAt).getTime() < ONLINE_MS : false
        };
        const isGone = u.isDeleted === true || String(u.accountStatus || "").toUpperCase() === "PENDING_DELETION" || String(u.accountStatus || "").toUpperCase() === "DELETED";
        if (isGone) { row.online = false; row.reason = "Suppression demandée"; removed.push(row); }
        else if (missingInAuth.has(id)) { row.online = false; row.reason = "Absent du système de connexion"; removed.push(row); }
        else rows.push(row);
      });
      const byDate = (k: string) => (a: any, b: any) => String(b[k] || "").localeCompare(String(a[k] || ""));
      return res.json({
        success: true,
        tracking,
        generatedAt: new Date(now).toISOString(),
        online: rows.filter(r => r.online).sort(byDate("lastSeenAt")),
        recentSignups: [...rows].filter(r => r.createdAt).sort(byDate("createdAt")).slice(0, 30),
        lastLogins: rows.filter(r => r.lastLoginAt || r.lastSeenAt).sort(byDate("lastSeenAt")).slice(0, 40),
        removed: removed.sort(byDate("lastSeenAt")).slice(0, 40)
      });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: "Erreur de lecture des connexions." });
    }
  });

  // --- Fondateur : statistiques de la communauté ---
  app.get("/api/founder/community-stats", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser) return res.status(401).json({ success: false, error: "Authentification requise." });
      const founderUids = await getFounderUids(authUser);
      if (!founderUids.has(authUser.uid)) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
      if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      const [red, pending, groups] = await Promise.all([
        deps.getAdminDb().collection("referralRedemptions").count().get(),
        deps.getAdminDb().collection("referralRedemptions").where("rewardStatus", "==", "PENDING").count().get(),
        deps.getAdminDb().collection("neighborhoodGroups").count().get()
      ]);
      const reportsSnap = await deps.getAdminDb().collection("neighborhoodReports").where("status", "==", "PENDING").count().get();
      return res.status(200).json({
        success: true,
        referrals: red.data().count,
        referralsRewardPending: pending.data().count,
        neighborhoodGroups: groups.data().count,
        neighborhoodReportsPending: reportsSnap.data().count
      });
    } catch (err: any) {
      console.error("[Founder community stats]", err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // Export des données personnelles de l'utilisateur connecté (profil, publications, incidents)
  app.post("/api/account/export", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (!deps.getAdminDb()) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }
      const uid = authUser.uid;
      const SENSITIVE = /token|secret|password|hash|fingerprint|apikey/i;
      const clean = (v: any): any => {
        if (v && typeof v.toDate === "function") return v.toDate().toISOString();
        if (Array.isArray(v)) return v.map(clean);
        if (v && typeof v === "object") {
          const out: any = {};
          for (const [k, val] of Object.entries(v)) {
            if (!SENSITIVE.test(k)) out[k] = clean(val);
          }
          return out;
        }
        return v;
      };
      const userSnap = await deps.getAdminDb().collection("users").doc(uid).get();
      const pubSnap = await deps.getAdminDb().collection("publications").where("authorId", "==", uid).limit(1000).get();
      const incSnap = await deps.getAdminDb().collection("incidents").where("authorId", "==", uid).limit(1000).get();
      return res.status(200).json({
        success: true,
        exportedAt: new Date().toISOString(),
        profile: clean(userSnap.data() || {}),
        publications: pubSnap.docs.map((d) => ({ id: d.id, ...clean(d.data()) })),
        incidents: incSnap.docs.map((d) => ({ id: d.id, ...clean(d.data()) }))
      });
    } catch (err: any) {
      console.error("[Account Export Error]:", err);
      return res.status(500).json({ success: false, error: "Export impossible pour le moment." });
    }
  });


  // ===== Données de référence de Raphaël (réservé au Fondateur Suprême) =====
  const REFERENCE_DATA_DOC_IDS = new Set(["pharmaciesGarde", "adminProcedures", "mobileMoneyFees", "transportFares", "ceremonyBudgets", "griotStories"]);

  app.get("/api/founder/reference-data/:docId", async (req, res) => {
    try {
      const founderCheck = await verifySupremeFounder(req);
      if (!founderCheck.authorized) return res.status(403).json({ success: false, error: "Accès réservé au Fondateur Suprême." });
      const docId = String(req.params.docId || "");
      if (!REFERENCE_DATA_DOC_IDS.has(docId)) return res.status(400).json({ success: false, error: "Document inconnu." });
      if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données non disponible." });
      const snap = await deps.getAdminDb().collection("referenceData").doc(docId).get();
      if (!snap.exists) return res.json({ success: true, exists: false });
      const d = snap.data() || {};
      return res.json({ success: true, exists: true, data: d.data ?? {}, source: d.source || "", updatedAt: d.updatedAt || null });
    } catch (err: any) {
      console.error("[ReferenceData GET]", err?.message || err);
      return res.status(500).json({ success: false, error: "Lecture impossible." });
    }
  });

  app.put("/api/founder/reference-data/:docId", async (req, res) => {
    try {
      const founderCheck = await verifySupremeFounder(req);
      if (!founderCheck.authorized) return res.status(403).json({ success: false, error: "Accès réservé au Fondateur Suprême." });
      const docId = String(req.params.docId || "");
      if (!REFERENCE_DATA_DOC_IDS.has(docId)) return res.status(400).json({ success: false, error: "Document inconnu." });
      if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données non disponible." });
      const data = req.body?.data;
      if (!data || typeof data !== "object" || Array.isArray(data)) {
        return res.status(400).json({ success: false, error: "Les données doivent être un objet." });
      }
      if (JSON.stringify(data).length > 200000) {
        return res.status(413).json({ success: false, error: "Données trop volumineuses (max 200 Ko)." });
      }
      const source = typeof req.body?.source === "string" ? req.body.source.trim().slice(0, 300) : "";
      await deps.getAdminDb().collection("referenceData").doc(docId).set({
        data,
        source,
        updatedAt: new Date().toISOString(),
        updatedBy: founderCheck.uid || "founder"
      });
      return res.json({ success: true });
    } catch (err: any) {
      console.error("[ReferenceData PUT]", err?.message || err);
      return res.status(500).json({ success: false, error: "Enregistrement impossible." });
    }
  });
}

import type { Express, Request, Response } from "express";

/**
 * Fiche utilisateur du Fondateur : dossier complet d'un compte + actions sûres (suspendre, mettre en corbeille).
 * Toutes les routes exigent le Fondateur ; les comptes Fondateur sont protégés ; chaque action est journalisée.
 */
interface Deps {
  getAdminDb: () => any;
  getAdminAuth: () => any;
  verifyFounderAuth: (req: Request) => Promise<{ authorized: boolean; uid?: string; email?: string; error?: string }>;
  isProtectedAccount: (uid: string, userData: any, email?: string | null) => boolean;
}

const UID_RE = /^[A-Za-z0-9_-]{6,128}$/;
const clip = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const maskPhone = (p: unknown) => {
  const s = String(p ?? "").replace(/\s+/g, "");
  return s.length >= 6 ? `${s.slice(0, 4)}••••${s.slice(-2)}` : (s ? "••••" : "");
};
const iso = (v: any): string => {
  try {
    if (!v) return "";
    if (typeof v?.toDate === "function") return v.toDate().toISOString();
    if (typeof v === "number") return new Date(v).toISOString();
    return String(v);
  } catch { return ""; }
};

async function safe<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try { return await fn(); } catch { return fallback; }
}

async function countWhere(db: any, collection: string, field: string, uid: string): Promise<number> {
  return safe(async () => {
    const q = db.collection(collection).where(field, "==", uid);
    if (typeof q.count === "function") {
      const s = await q.count().get();
      return Number(s.data().count || 0);
    }
    const s = await q.limit(1000).get();
    return s.size;
  }, 0);
}

export function registerUserDossierRoutes(app: Express, deps: Deps) {
  const guard = async (req: Request, res: Response): Promise<{ uid?: string; email?: string } | null> => {
    const auth = await deps.verifyFounderAuth(req);
    if (!auth.authorized) { res.status(403).json({ success: false, error: "FORBIDDEN" }); return null; }
    return { uid: auth.uid, email: auth.email };
  };

  const audit = async (db: any, actor: { uid?: string; email?: string }, targetUid: string, action: string, extra: any = {}) => {
    try {
      await db.collection("adminAuditLogs").add({
        actorUid: actor.uid || "", actorEmail: actor.email || "", targetUid, action,
        at: new Date().toISOString(), ...extra,
      });
    } catch { /* journal non bloquant */ }
  };

  // ---------- Dossier ----------
  app.get("/api/admin/users/:uid/dossier", async (req: Request, res: Response) => {
    const actor = await guard(req, res); if (!actor) return;
    const uid = String(req.params.uid || "");
    if (!UID_RE.test(uid)) return res.status(400).json({ success: false, error: "Identifiant invalide." });
    const db = deps.getAdminDb(); const adminAuth = deps.getAdminAuth();
    if (!db) return res.status(503).json({ success: false, error: "Base indisponible." });
    try {
      const userSnap = await db.collection("users").doc(uid).get();
      if (!userSnap.exists) return res.status(404).json({ success: false, error: "Compte introuvable." });
      const u: any = userSnap.data() || {};
      const protectedAcc = deps.isProtectedAccount(uid, u, u.email);

      const authInfo = await safe(async () => {
        const r = await adminAuth.getUser(uid);
        return {
          emailVerified: !!r.emailVerified, disabled: !!r.disabled,
          providers: (r.providerData || []).map((p: any) => p.providerId),
          createdAt: r.metadata?.creationTime || "", lastSignInAt: r.metadata?.lastSignInTime || "", lastRefreshAt: r.metadata?.lastRefreshTime || "",
        };
      }, null as any);

      const [pubs, pubCount, incs, incCount, sosCount, feedbackCount] = await Promise.all([
        safe(async () => (await db.collection("publications").where("authorId", "==", uid).limit(100).get()).docs.map((d: any) => ({ id: d.id, ...d.data() })), [] as any[]),
        countWhere(db, "publications", "authorId", uid),
        safe(async () => (await db.collection("incidents").where("authorId", "==", uid).limit(100).get()).docs.map((d: any) => ({ id: d.id, ...d.data() })), [] as any[]),
        countWhere(db, "incidents", "authorId", uid),
        countWhere(db, "sosAlerts", "userId", uid),
        countWhere(db, "afrisos_feedbacks", "userId", uid),
      ]);
      const byDate = (a: any, b: any) => iso(b.createdAt).localeCompare(iso(a.createdAt));

      const wallet = await safe(async () => {
        const m = await db.collection("users").doc(uid).collection("tokenWallet").doc("main").get();
        if (m.exists) return Number(m.data()?.balance || 0);
        const c = await db.collection("users").doc(uid).collection("tokenWallet").doc("current").get();
        return c.exists ? Number(c.data()?.balance || 0) : 0;
      }, 0);
      const credits = await safe(async () => { const s = await db.collection("creditAccounts").doc(uid).get(); return s.exists ? Number(s.data()?.availableCredits || 0) : 0; }, 0);
      const sub = await safe(async () => { const s = await db.collection("subscriptions").doc(uid).get(); return s.exists ? s.data() : null; }, null as any);
      const trust = await safe(async () => { const s = await db.collection("userTrust").doc(uid).get(); return s.exists ? s.data() : null; }, null as any);
      const trash = await safe(async () => { const s = await db.collection("accountTrash").doc(uid).get(); return s.exists ? s.data() : null; }, null as any);

      return res.json({
        success: true,
        protectedAccount: protectedAcc,
        account: {
          id: uid,
          name: clip(u.displayName || u.name || u.fullName, 80),
          pseudo: clip(u.publicPseudo, 60),
          email: clip(u.email, 120),
          phone: maskPhone(u.phone || u.phoneNumber),
          phoneVerified: !!(u.phoneVerified || u.isPhoneVerified),
          city: clip(u.city || u.location?.city, 60),
          role: clip(u.role, 30), status: u.status === "SUSPENDED" ? "SUSPENDED" : "ACTIVE",
          accountStatus: clip(u.accountStatus, 30),
          createdAt: iso(u.createdAt) || authInfo?.createdAt || "",
          lastSeenAt: iso(u.lastSeenAt || u.lastLoginAt || u.lastActiveAt) || authInfo?.lastSignInAt || "",
          trustScore: typeof u.trustScore === "number" ? u.trustScore : null,
          level: u.level ?? null, xp: u.xp ?? null,
          suspendedReason: clip(u.suspendedReason, 200), suspendedAt: iso(u.suspendedAt),
          deletionScheduledFor: iso(u.deletionScheduledFor),
        },
        auth: authInfo,
        activity: {
          publicationsCount: pubCount, incidentsCount: incCount, sosCount, feedbackCount,
          recentPublications: pubs.sort(byDate).slice(0, 8).map((p: any) => ({
            id: p.id, caption: clip(p.caption, 140), mediaType: p.mediaType || "", status: p.status || "",
            createdAt: iso(p.createdAt), likes: Number(p.likesCount || 0), comments: Number(p.commentsCount || 0),
          })),
          recentIncidents: incs.sort(byDate).slice(0, 6).map((i: any) => ({
            id: i.id, type: i.type || "", title: clip(i.title, 100), status: i.confidenceStatus || i.status || "", createdAt: iso(i.createdAt),
          })),
        },
        money: {
          tokens: wallet, credits,
          subscription: sub ? { plan: sub.plan || sub.planId || "", status: sub.status || "", expiresAt: iso(sub.expiresAt || sub.expiryDate || sub.endDate) } : null,
        },
        trust: trust ? { score: trust.score ?? null } : null,
        trash: trash ? { requestedAt: iso(trash.requestedAt), scheduledFor: iso(trash.scheduledFor) } : null,
      });
    } catch (e: any) {
      console.error("[user-dossier]", e?.message || e);
      return res.status(500).json({ success: false, error: "Impossible de charger la fiche." });
    }
  });

  // ---------- Suspendre / réactiver ----------
  app.post("/api/admin/users/:uid/suspend", async (req: Request, res: Response) => {
    const actor = await guard(req, res); if (!actor) return;
    const uid = String(req.params.uid || "");
    const suspend = req.body?.suspend;
    if (!UID_RE.test(uid) || typeof suspend !== "boolean") return res.status(400).json({ success: false, error: "Demande invalide." });
    const db = deps.getAdminDb(); const adminAuth = deps.getAdminAuth();
    if (!db || !adminAuth) return res.status(503).json({ success: false, error: "Services indisponibles." });
    try {
      const snap = await db.collection("users").doc(uid).get();
      if (!snap.exists) return res.status(404).json({ success: false, error: "Compte introuvable." });
      const u: any = snap.data() || {};
      if (deps.isProtectedAccount(uid, u, u.email)) return res.status(403).json({ success: false, error: "PROTECTION SOUVERAINE : ce compte ne peut pas être suspendu." });
      const now = new Date().toISOString();
      const reason = clip(req.body?.reason, 200);
      await db.collection("users").doc(uid).set(
        suspend ? { status: "SUSPENDED", suspendedAt: now, suspendedReason: reason, updatedAt: now } : { status: "ACTIVE", suspendedReason: "", updatedAt: now },
        { merge: true }
      );
      try {
        await adminAuth.updateUser(uid, { disabled: suspend });
        if (suspend) await adminAuth.revokeRefreshTokens(uid);
      } catch (e: any) { console.warn("[user-suspend] auth:", e?.message || e); }
      await audit(db, actor, uid, suspend ? "USER_SUSPENDED" : "USER_REACTIVATED", { reason });
      return res.json({ success: true, status: suspend ? "SUSPENDED" : "ACTIVE" });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: e?.message || "Erreur serveur." });
    }
  });

  // ---------- Mettre en corbeille (restaurable 30 jours) ----------
  app.post("/api/admin/users/:uid/trash", async (req: Request, res: Response) => {
    const actor = await guard(req, res); if (!actor) return;
    const uid = String(req.params.uid || "");
    if (!UID_RE.test(uid)) return res.status(400).json({ success: false, error: "Identifiant invalide." });
    const db = deps.getAdminDb(); const adminAuth = deps.getAdminAuth();
    if (!db || !adminAuth) return res.status(503).json({ success: false, error: "Services indisponibles." });
    try {
      const snap = await db.collection("users").doc(uid).get();
      if (!snap.exists) return res.status(404).json({ success: false, error: "Compte introuvable." });
      const u: any = snap.data() || {};
      if (deps.isProtectedAccount(uid, u, u.email)) return res.status(403).json({ success: false, error: "PROTECTION SOUVERAINE : ce compte ne peut pas être supprimé." });
      // Confirmation : le Fondateur doit retaper l'e-mail (ou l'identifiant si pas d'e-mail)
      const expected = String(u.email || uid).trim().toLowerCase();
      if (String(req.body?.confirm || "").trim().toLowerCase() !== expected) {
        return res.status(400).json({ success: false, error: "La confirmation ne correspond pas." });
      }
      const nowIso = new Date().toISOString();
      const scheduledFor = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
      const pseudo = u.displayName || u.name || u.pseudo || (u.email ? String(u.email).split("@")[0] : "Citoyen");
      await db.collection("users").doc(uid).set({ accountStatus: "PENDING_DELETION", isDeleted: true, deletionRequestedAt: nowIso, deletionScheduledFor: scheduledFor, updatedAt: nowIso }, { merge: true });
      await db.collection("accountTrash").doc(uid).set({ uid, email: u.email || "", pseudo, requestedAt: nowIso, scheduledFor, requestedBy: "FOUNDER" });
      try { await adminAuth.updateUser(uid, { disabled: true }); await adminAuth.revokeRefreshTokens(uid); } catch (e: any) { console.warn("[user-trash] auth:", e?.message || e); }
      // Le code de parrainage disparaît tant que le compte est en corbeille (recréé à la restauration)
      try {
        const ownerRef = db.collection("referralOwners").doc(uid);
        const ownerSnap = await ownerRef.get();
        const refCode = ownerSnap.exists ? String(ownerSnap.data()?.code || "") : "";
        if (refCode) {
          const codeRef = db.collection("referralCodes").doc(refCode);
          const codeSnap = await codeRef.get();
          await db.collection("accountTrash").doc(uid).set({ referralCode: refCode, referralCount: Number(codeSnap.data()?.count || 0) }, { merge: true });
          await codeRef.delete(); await ownerRef.delete();
        }
      } catch { /* sans gravité */ }
      await audit(db, actor, uid, "USER_TRASHED", { scheduledFor });
      return res.json({ success: true, scheduledFor });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: e?.message || "Erreur serveur." });
    }
  });
}

import { publicErrorMessage } from "../security/publicError";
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


/** Clé d'identité d'un e-mail : minuscules ; pour Gmail, les points et le « +quelquechose » ne comptent pas. */
export function normalizeEmailKey(email: unknown): string {
  const e = String(email ?? "").trim().toLowerCase();
  const at = e.lastIndexOf("@");
  if (at <= 0) return "";
  let local = e.slice(0, at);
  let domain = e.slice(at + 1);
  if (domain === "googlemail.com") domain = "gmail.com";
  if (domain === "gmail.com") local = local.split("+")[0].replace(/\./g, "");
  return local && domain ? `${local}@${domain}` : "";
}

const SUBCOLLECTIONS = ["tokenWallet", "creditAccount", "avatarInventory", "raphaelChat", "savedRoutes", "favoritePlaces", "raphaelData"];

/** Mise en corbeille (restaurable 30 jours) : même mécanique que la demande de suppression faite par le citoyen. */
async function trashAccount(db: any, adminAuth: any, uid: string, u: any, requestedBy: string): Promise<{ scheduledFor: string }> {
  const nowIso = new Date().toISOString();
  const scheduledFor = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const pseudo = u.displayName || u.name || u.pseudo || (u.email ? String(u.email).split("@")[0] : "Citoyen");
  await db.collection("users").doc(uid).set({ accountStatus: "PENDING_DELETION", isDeleted: true, deletionRequestedAt: nowIso, deletionScheduledFor: scheduledFor, updatedAt: nowIso }, { merge: true });
  await db.collection("accountTrash").doc(uid).set({ uid, email: u.email || "", pseudo, requestedAt: nowIso, scheduledFor, requestedBy });
  try { await adminAuth.updateUser(uid, { disabled: true }); await adminAuth.revokeRefreshTokens(uid); } catch (e: any) { console.warn("[user-trash] auth:", e?.message || e); }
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
  return { scheduledFor };
}

/** Supprime les données d'un compte dont le compte de connexion n'existe plus (compte fantôme). */
async function purgeGhostDocs(db: any, uid: string): Promise<void> {
  for (const sub of SUBCOLLECTIONS) {
    const snap = await db.collection("users").doc(uid).collection(sub).get();
    for (const d of snap.docs) await d.ref.delete();
  }
  try {
    const ownerRef = db.collection("referralOwners").doc(uid);
    const ownerSnap = await ownerRef.get();
    const refCode = ownerSnap.exists ? String(ownerSnap.data()?.code || "") : "";
    if (refCode) { await db.collection("referralCodes").doc(refCode).delete(); await ownerRef.delete(); }
  } catch { /* sans gravité */ }
  await db.collection("users").doc(uid).delete();
  try { await db.collection("accountTrash").doc(uid).delete(); } catch { /* sans gravité */ }
}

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


  // ---------- Santé de l'annuaire : comptes fantômes + doublons d'e-mail ----------
  type Row = { uid: string; email: string; name: string; createdAt: string; data: any };
  const scan = async (db: any, adminAuth: any) => {
    const snap = await db.collection("users").limit(3000).get();
    const rows: Row[] = snap.docs.map((d: any) => {
      const x: any = d.data() || {};
      return { uid: d.id, email: String(x.email || ""), name: String(x.displayName || x.name || ""), createdAt: iso(x.createdAt), data: x };
    });
    // Comptes fantômes : la fiche existe mais le compte de connexion a été supprimé de Firebase
    const missing = new Set<string>();
    let authOk = true;
    for (let i = 0; i < rows.length; i += 100) {
      const chunk = rows.slice(i, i + 100);
      try {
        const r = await adminAuth.getUsers(chunk.map((c) => ({ uid: c.uid })));
        for (const nf of r.notFound || []) if (nf?.uid) missing.add(String(nf.uid));
      } catch (e: any) { authOk = false; console.warn("[users-scan] getUsers:", e?.message || e); break; }
    }
    const isProt = (r: Row) => deps.isProtectedAccount(r.uid, r.data, r.email);
    const orphans = authOk ? rows.filter((r) => missing.has(r.uid) && !isProt(r)) : [];
    const orphanIds = new Set(orphans.map((o) => o.uid));
    const groups = new Map<string, Row[]>();
    for (const r of rows) {
      if (orphanIds.has(r.uid) || isProt(r) || r.data?.accountStatus === "PENDING_DELETION" || r.data?.isDeleted === true) continue;
      const k = normalizeEmailKey(r.email);
      if (!k) continue;
      groups.set(k, [...(groups.get(k) || []), r]);
    }
    const dupGroups = [...groups.entries()].filter(([, v]) => v.length > 1).map(([key, v]) => {
      const sorted = [...v].sort((a, b) => (b.createdAt.localeCompare(a.createdAt)) || b.uid.localeCompare(a.uid));
      return { key, keep: sorted[0], remove: sorted.slice(1) };
    });
    return { authOk, orphans, dupGroups, total: rows.length };
  };

  const blockers = async (db: any, uid: string) => {
    const tokens = await safe(async () => {
      const m = await db.collection("users").doc(uid).collection("tokenWallet").doc("main").get();
      if (m.exists) return Number(m.data()?.balance || 0);
      const c = await db.collection("users").doc(uid).collection("tokenWallet").doc("current").get();
      return c.exists ? Number(c.data()?.balance || 0) : 0;
    }, 0);
    const credits = await safe(async () => { const s = await db.collection("creditAccounts").doc(uid).get(); return s.exists ? Number(s.data()?.availableCredits || 0) : 0; }, 0);
    const subActive = await safe(async () => {
      const s = await db.collection("subscriptions").doc(uid).get();
      if (!s.exists) return false;
      const d: any = s.data() || {};
      const exp = iso(d.expiresAt || d.expiryDate || d.endDate);
      return d.status === "ACTIVE" && (!exp || new Date(exp).getTime() > Date.now());
    }, false);
    return { tokens, credits, subActive };
  };

  app.get("/api/admin/users/health", async (req: Request, res: Response) => {
    const actor = await guard(req, res); if (!actor) return;
    const db = deps.getAdminDb(); const adminAuth = deps.getAdminAuth();
    if (!db || !adminAuth) return res.status(503).json({ success: false, error: "Services indisponibles." });
    try {
      const { authOk, orphans, dupGroups, total } = await scan(db, adminAuth);
      const groups = [];
      for (const g of dupGroups.slice(0, 60)) {
        const remove = [];
        for (const r of g.remove) { const b = await blockers(db, r.uid); remove.push({ uid: r.uid, email: r.email, createdAt: r.createdAt, ...b }); }
        groups.push({ key: g.key, keep: { uid: g.keep.uid, email: g.keep.email, createdAt: g.keep.createdAt }, remove });
      }
      return res.json({
        success: true, authChecked: authOk, total,
        orphans: orphans.map((o) => ({ uid: o.uid, email: o.email, name: o.name, createdAt: o.createdAt })),
        duplicateGroups: groups,
      });
    } catch (e: any) {
      console.error("[users-health]", e?.message || e);
      return res.status(500).json({ success: false, error: "Analyse impossible." });
    }
  });

  // Purge des comptes fantômes (recalculés côté serveur : on ne fait jamais confiance à la liste du navigateur)
  app.post("/api/admin/users/purge-orphans", async (req: Request, res: Response) => {
    const actor = await guard(req, res); if (!actor) return;
    const db = deps.getAdminDb(); const adminAuth = deps.getAdminAuth();
    if (!db || !adminAuth) return res.status(503).json({ success: false, error: "Services indisponibles." });
    try {
      const { authOk, orphans } = await scan(db, adminAuth);
      if (!authOk) return res.status(503).json({ success: false, error: "Impossible de vérifier les comptes de connexion pour le moment. Rien n'a été supprimé." });
      let purged = 0;
      for (const o of orphans) {
        // Dernière vérification individuelle avant toute suppression
        let gone = false;
        try { await adminAuth.getUser(o.uid); } catch (e: any) { gone = e?.code === "auth/user-not-found"; }
        if (!gone) continue;
        try { await purgeGhostDocs(db, o.uid); purged++; } catch (e: any) { console.warn("[purge-orphans]", o.uid, e?.message || e); }
      }
      await audit(db, actor, "*", "USERS_ORPHANS_PURGED", { purged });
      return res.json({ success: true, purged });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: publicErrorMessage(e, "Erreur serveur.") });
    }
  });

  // Fusion des doublons : on garde le compte le plus récent de chaque e-mail, les plus anciens vont en corbeille (restaurable 30 jours)
  app.post("/api/admin/users/clean-duplicates", async (req: Request, res: Response) => {
    const actor = await guard(req, res); if (!actor) return;
    const db = deps.getAdminDb(); const adminAuth = deps.getAdminAuth();
    if (!db || !adminAuth) return res.status(503).json({ success: false, error: "Services indisponibles." });
    try {
      const { dupGroups } = await scan(db, adminAuth);
      let trashed = 0; const skipped: Array<{ uid: string; email: string; reason: string }> = [];
      for (const g of dupGroups) {
        for (const r of g.remove) {
          const b = await blockers(db, r.uid);
          const why = b.tokens > 0 ? "a des jetons" : b.credits > 0 ? "a du crédit" : b.subActive ? "a un abonnement actif" : "";
          if (why) { skipped.push({ uid: r.uid, email: r.email, reason: why }); continue; }
          try { await trashAccount(db, adminAuth, r.uid, r.data, "FOUNDER_DUPLICATE_CLEAN"); trashed++; }
          catch (e: any) { skipped.push({ uid: r.uid, email: r.email, reason: "erreur" }); }
        }
      }
      await audit(db, actor, "*", "USERS_DUPLICATES_CLEANED", { trashed, skipped: skipped.length });
      return res.json({ success: true, trashed, skipped });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: publicErrorMessage(e, "Erreur serveur.") });
    }
  });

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
      const pushDeviceList = await safe(async () => (await db.collection("users").doc(uid).collection("push_tokens").get()).docs.map((d: any) => {
        const v: any = d.data() || {};
        return { id: String(d.id).slice(0, 12), userAgent: clip(v.userAgent, 300), registeredAt: iso(v.updatedAt) };
      }), [] as any[]);
      pushDeviceList.sort((a: any, b: any) => String(b.registeredAt).localeCompare(String(a.registeredAt)));
      const pushDevices = pushDeviceList.length;
      const lastSos = await safe(async () => (await db.collection("sosAlerts").where("userId", "==", uid).limit(30).get()).docs.map((d: any) => d.data()), [] as any[]);
      const sosPlaces = lastSos
        .map((a: any) => ({ at: iso(a.timestamp || a.createdAt), city: clip(a.city, 60), status: clip(a.status, 20), lat: typeof a.location?.lat === "number" ? a.location.lat : null, lng: typeof a.location?.lng === "number" ? a.location.lng : null, place: clip(a.location?.addressName, 120), accuracy: typeof a.location?.accuracy === "number" ? Math.round(a.location.accuracy) : null }))
        .sort((a: any, b: any) => String(b.at).localeCompare(String(a.at)))
        .slice(0, 5);
      const trash = await safe(async () => { const s = await db.collection("accountTrash").doc(uid).get(); return s.exists ? s.data() : null; }, null as any);
      const ledger = await safe(async () => (await db.collection("tokenLedger").where("uid", "==", uid).limit(300).get()).docs.map((d: any) => d.data()), [] as any[]);
      ledger.sort((a: any, b: any) => iso(b.createdAt).localeCompare(iso(a.createdAt)));
      const testReceived = ledger.filter((l: any) => l.type === "founder_test_credit").reduce((n: number, l: any) => n + Number(l.amount || 0), 0);
      const testBalance = !protectedAcc ? 0 : await safe(async () => { const t = await db.collection("users").doc(uid).collection("tokenWallet").doc("test").get(); return t.exists ? Number(t.data()?.balance || 0) : 0; }, 0);
      const inventoryCount = await safe(async () => (await db.collection("users").doc(uid).collection("avatarInventory").get()).size, 0);
      const referralCode = await safe(async () => { const s = await db.collection("referralOwners").doc(uid).get(); return s.exists ? clip(s.data()?.code, 30) : ""; }, "");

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
          homeZone: clip([u.homeZoneName, u.homeZoneDistrict].filter(Boolean).join(" · "), 100),
          homeZoneAt: iso(u.homeZoneAt),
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
        notifications: { devices: Number(pushDevices) || 0 },
        devices: pushDeviceList.slice(0, 20),
        places: { home: clip([u.homeZoneName, u.homeZoneDistrict].filter(Boolean).join(" · "), 100), city: clip(u.city || u.location?.city, 60), sos: sosPlaces },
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
        tokenRegister: {
          testReceived, testBalance,
          ledger: ledger.slice(0, 40).map((l: any) => ({ type: clip(l.type, 40), amount: Number(l.amount || 0), balanceAfter: Number(l.balanceAfter ?? 0), note: clip(l.note || l.reason, 120), testOnly: !!l.testOnly || l.type === "founder_test_credit", createdAt: iso(l.createdAt) })),
          inventoryCount, referralCode,
        },
        trust: trust ? { score: trust.score ?? null } : null,
        trash: trash ? { requestedAt: iso(trash.requestedAt), scheduledFor: iso(trash.scheduledFor) } : null,
      });
    } catch (e: any) {
      console.error("[user-dossier]", e?.message || e);
      return res.status(500).json({ success: false, error: "Impossible de charger la fiche." });
    }
  });

  // ---------- Retirer des jetons (révocation) : motif obligatoire, ledger + journal ----------
  app.post("/api/admin/users/:uid/tokens/debit", async (req: Request, res: Response) => {
    const actor = await guard(req, res); if (!actor) return;
    const uid = String(req.params.uid || "");
    if (!UID_RE.test(uid)) return res.status(400).json({ success: false, error: "Identifiant invalide." });
    const amount = Math.floor(Number(req.body?.amount));
    const reason = clip(req.body?.reason, 200);
    if (!(amount >= 1 && amount <= 1_000_000)) return res.status(400).json({ success: false, error: "Montant invalide." });
    if (reason.length < 8) return res.status(400).json({ success: false, error: "Indique un motif (8 caractères minimum)." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base indisponible." });
    try {
      const userSnap = await db.collection("users").doc(uid).get();
      if (!userSnap.exists) return res.status(404).json({ success: false, error: "Compte introuvable." });
      const nowIso = new Date().toISOString();
      const mainRef = db.collection("users").doc(uid).collection("tokenWallet").doc("main");
      const curRef = db.collection("users").doc(uid).collection("tokenWallet").doc("current");
      const ledgerRef = db.collection("tokenLedger").doc();
      let newBalance = 0;
      await db.runTransaction(async (tx: any) => {
        const m = await tx.get(mainRef);
        const c = m.exists ? null : await tx.get(curRef);
        const before = Math.floor(Number(m.exists ? m.data()?.balance : (c?.exists ? c.data()?.balance : 0)) || 0);
        if (amount > before) throw new Error("INSUFFICIENT");
        newBalance = before - amount;
        tx.set(mainRef, { balance: newBalance, updatedAt: nowIso, updatedBy: actor.uid || "" }, { merge: true });
        tx.set(curRef, { balance: newBalance, updatedAt: nowIso, updatedBy: actor.uid || "" }, { merge: true });
        tx.set(ledgerRef, { id: ledgerRef.id, uid, type: "founder_debit", amount: -amount, balanceAfter: newBalance, note: reason, performedBy: actor.uid || "", createdAt: nowIso });
      });
      await audit(db, actor, uid, "FOUNDER_TOKENS_DEBIT", { amount, reason, newBalance });
      return res.json({ success: true, amount, newBalance });
    } catch (e: any) {
      if (e?.message === "INSUFFICIENT") return res.status(400).json({ success: false, error: "Le solde de cet utilisateur est inférieur à ce montant." });
      console.error("[user-tokens-debit]", e?.message || e);
      return res.status(500).json({ success: false, error: "Retrait impossible pour le moment." });
    }
  });

  // ---------- Suspendre / réactiver ----------
  // Lecture TRACÉE du chat d'un citoyen avec Raphaël : motif obligatoire, journal écrit AVANT la lecture, 10 lectures par heure max.
  // Le Fondateur n'a pas de lecture permanente (règles Firestore) : l'accès passe uniquement par ici.
  const chatReads = new Map<string, number[]>();
  // ---------- Assistance : toutes les conversations d'un citoyen (ouvertes et archivées), lecture seule ----------
  // Chaque conversation clôturée reste une archive ; un nouveau message après clôture ouvre une nouvelle conversation.
  app.get("/api/admin/users/:uid/support", async (req: Request, res: Response) => {
    const actor = await guard(req, res); if (!actor) return;
    const uid = String(req.params.uid || "");
    if (!UID_RE.test(uid)) return res.status(400).json({ success: false, error: "Identifiant invalide." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base indisponible." });
    try {
      const snap = await db.collection("supportConversations").where("userId", "==", uid).get();
      const conversations = snap.docs.map((d: any) => {
        const c: any = d.data() || {};
        return {
          id: d.id,
          status: String(c.status || ""),
          createdAt: String(c.createdAt || ""),
          updatedAt: String(c.updatedAt || ""),
          closedAt: String(c.closedAt || (c.status === "CLOSED" ? c.updatedAt || "" : "")),
          preview: String(c.lastMessagePreview || "").slice(0, 120),
        };
      }).sort((a: any, b: any) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 100);
      return res.json({ success: true, conversations });
    } catch (e: any) {
      console.error("[user support list]", e?.message || e);
      return res.status(500).json({ success: false, error: "Lecture impossible pour le moment." });
    }
  });

  app.get("/api/admin/users/:uid/support/:convId", async (req: Request, res: Response) => {
    const actor = await guard(req, res); if (!actor) return;
    const uid = String(req.params.uid || "");
    const convId = String(req.params.convId || "");
    if (!UID_RE.test(uid) || !/^[A-Za-z0-9_-]{8,64}$/.test(convId)) return res.status(400).json({ success: false, error: "Identifiant invalide." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base indisponible." });
    try {
      const convRef = db.collection("supportConversations").doc(convId);
      const conv = await convRef.get();
      // La conversation doit appartenir à ce citoyen : on ne lit jamais celle d'un autre
      if (!conv.exists || (conv.data() || {}).userId !== uid) return res.status(404).json({ success: false, error: "Conversation introuvable." });
      const ms = await convRef.collection("messages").orderBy("createdAt").limit(400).get();
      const messages = ms.docs.map((m: any) => {
        const x: any = m.data() || {};
        const ts = x.createdAt && typeof x.createdAt.toDate === "function" ? x.createdAt.toDate().toISOString() : "";
        return { id: m.id, from: x.senderRole === "FOUNDER" ? "team" : x.senderRole === "BOT" ? "bot" : "user", text: String(x.text || "").slice(0, 2000), at: ts };
      });
      return res.json({ success: true, messages });
    } catch (e: any) {
      console.error("[user support read]", e?.message || e);
      return res.status(500).json({ success: false, error: "Lecture impossible pour le moment." });
    }
  });

  app.post("/api/admin/users/:uid/raphael-chat", async (req: Request, res: Response) => {
    const actor = await guard(req, res); if (!actor) return;
    const uid = String(req.params.uid || "");
    if (!UID_RE.test(uid)) return res.status(400).json({ success: false, error: "Identifiant invalide." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base indisponible." });
    const reason = clip(req.body?.reason, 200);
    if (reason.length < 8) return res.status(400).json({ success: false, error: "Indique un motif (8 caractères minimum)." });
    const key = actor.uid || "founder";
    const now = Date.now();
    const recent = (chatReads.get(key) || []).filter(t => now - t < 3600_000);
    if (recent.length >= 10) { chatReads.set(key, recent); return res.status(429).json({ success: false, error: "Limite atteinte : 10 lectures par heure." }); }
    try {
      const userSnap = await db.collection("users").doc(uid).get();
      if (!userSnap.exists) return res.status(404).json({ success: false, error: "Compte introuvable." });
      // Journal d'abord : s'il ne s'écrit pas, rien n'est lu.
      await db.collection("adminAuditLogs").add({
        actorUid: actor.uid || "", actorEmail: actor.email || "", targetUid: uid, action: "READ_RAPHAEL_CHAT",
        reason, at: new Date(now).toISOString(),
      });
      recent.push(now); chatReads.set(key, recent);
      const chatCol = db.collection("users").doc(uid).collection("raphaelChat");
      const mainSnap = await chatCol.doc("main").get();
      let raw: any[] = [];
      if (mainSnap.exists && Array.isArray(mainSnap.data()?.messages)) {
        raw = mainSnap.data().messages;
      } else {
        const legacy = await chatCol.limit(100).get();
        raw = legacy.docs.map((d: any) => d.data());
      }
      const messages = raw.slice(-200).map((m: any) => ({
        sender: m?.sender === "user" ? "user" : "assistant",
        text: String(m?.text ?? "").slice(0, 4000),
        timestamp: String(m?.timestamp ?? ""),
      }));
      return res.json({ success: true, count: messages.length, messages });
    } catch (e: any) {
      console.error("[raphael-chat read]", e?.message || e);
      return res.status(500).json({ success: false, error: "Lecture impossible pour le moment." });
    }
  });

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
      return res.status(500).json({ success: false, error: publicErrorMessage(e, "Erreur serveur.") });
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
      const { scheduledFor } = await trashAccount(db, adminAuth, uid, u, "FOUNDER");
      await audit(db, actor, uid, "USER_TRASHED", { scheduledFor });
      return res.json({ success: true, scheduledFor });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: publicErrorMessage(e, "Erreur serveur.") });
    }
  });
}

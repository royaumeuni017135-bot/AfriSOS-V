// Notifications d'équipe (espace entreprise).
// - Seuls le propriétaire et l'administrateur peuvent envoyer un « Message à l'équipe ».
// - Seuls les membres ACTIFS de l'entreprise reçoivent (jamais de simples citoyens).
// - Chaque membre peut couper ces messages (muteTeamMessages) ; le SOS Flotte, lui, prévient toujours les responsables.
// - Aucune position n'est envoyée.
import type express from "express";

export interface TeamNotifyDeps {
  getDb: () => any;
  authenticate: (req: express.Request) => Promise<any>;
  rejectIfEmailUnverified: (res: express.Response, user: any) => boolean;
  moduleAllowed: (req: express.Request) => Promise<{ allowed: boolean; status?: number; error?: string }>;
  rateLimit: (scope: string, subject: string, max: number, windowMs: number) => Promise<boolean>;
  sendPush: (uid: string, payload: { title: string; body: string; tag: string; url: string }) => Promise<void>;
  now?: () => Date;
}

export const MAX_TEAM_MESSAGE = 300;
export const MAX_TEAM_RECIPIENTS = 200;

export function cleanTeamMessage(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const text = String(raw ?? "")
    .replace(/[\u0000-\u001f\u007f<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_TEAM_MESSAGE);
  if (text.length < 2) return { ok: false, error: "Écris un message d'au moins 2 caractères." };
  return { ok: true, value: text };
}

/** Envoie une notification (dans l'app + téléphone) aux membres actifs. Ne lève jamais d'erreur. */
export async function notifyTeamMembers(
  deps: Pick<TeamNotifyDeps, "sendPush" | "now">,
  db: any,
  businessId: string,
  opts: { title: string; body: string; excludeUid?: string; onlyRoles?: string[]; respectMute: boolean; kind: string; tag: string }
): Promise<number> {
  let sent = 0;
  try {
    const snap = await db.collection("businesses").doc(businessId).collection("members").get();
    const iso = (deps.now ? deps.now() : new Date()).toISOString();
    const ids = new Set<string>();
    for (const d of snap.docs) {
      const m: any = d.data() || {};
      const uid: string = String(m.userId || d.id || "");
      if (!uid || uid === opts.excludeUid || ids.has(uid)) continue;
      if (m.status !== "active") continue;
      if (opts.onlyRoles && !opts.onlyRoles.includes(String(m.role || ""))) continue;
      if (opts.respectMute && m.muteTeamMessages === true) continue;
      ids.add(uid);
      if (ids.size >= MAX_TEAM_RECIPIENTS) break;
    }
    for (const uid of ids) {
      const id = `pro_team_${opts.kind}_${Date.now().toString(36)}_${uid.slice(0, 6)}`;
      try {
        await db.collection("users").doc(uid).collection("notifications").doc(id).set({
          id,
          title: opts.title,
          message: opts.body,
          type: "activity",
          severity: opts.kind === "sos" ? "haute" : "faible",
          iconName: "Users",
          read: false,
          createdAt: iso,
          metadata: { kind: "pro_team", businessId, subKind: opts.kind }
        }, { merge: true });
      } catch { /* non bloquant */ }
      try { await deps.sendPush(uid, { title: opts.title, body: opts.body, tag: opts.tag, url: "/?route=notifications" }); } catch { /* non bloquant */ }
      sent++;
    }
  } catch { /* non bloquant */ }
  return sent;
}

export function registerProTeamNotifyRoutes(app: express.Express, deps: TeamNotifyDeps) {
  async function gate(req: express.Request, res: express.Response) {
    const user = await deps.authenticate(req);
    if (!user) { res.status(401).json({ success: false, error: "Non autorisé" }); return null; }
    if (deps.rejectIfEmailUnverified(res, user)) return null;
    const db = deps.getDb();
    if (!db) { res.status(500).json({ success: false, error: "Base de données non disponible" }); return null; }
    const mod = await deps.moduleAllowed(req);
    if (!mod.allowed) { res.status(mod.status || 403).json({ success: false, error: mod.error || "Cette fonction n'est pas disponible." }); return null; }
    return { user, db };
  }

  async function roleOf(db: any, businessId: string, uid: string): Promise<string | null> {
    const bizSnap = await db.collection("businesses").doc(businessId).get();
    if (!bizSnap.exists) return null;
    if (bizSnap.data()?.ownerUserId === uid) return "OWNER";
    const mem = await db.collection("businesses").doc(businessId).collection("members").doc(uid).get();
    if (mem.exists && mem.data()?.status === "active") return String(mem.data()?.role || "MEMBER");
    return null;
  }

  app.post("/api/pro/team/notify", async (req, res) => {
    try {
      const g = await gate(req, res);
      if (!g) return;
      const businessId = String(req.body?.businessId || "").slice(0, 128);
      if (!businessId) return res.status(400).json({ success: false, error: "Identifiant d'équipe requis." });
      const msg = cleanTeamMessage(req.body?.message);
      if (!msg.ok) return res.status(400).json({ success: false, error: (msg as any).error });
      const role = await roleOf(g.db, businessId, g.user.uid);
      if (role !== "OWNER" && role !== "ADMIN") {
        return res.status(403).json({ success: false, error: "Seuls le propriétaire et l'administrateur peuvent écrire à l'équipe." });
      }
      if (!(await deps.rateLimit("pro_team_notify", g.user.uid, 10, 60 * 60 * 1000))) {
        return res.status(429).json({ success: false, error: "Trop de messages en peu de temps. Réessaie plus tard." });
      }
      const bizSnap = await g.db.collection("businesses").doc(businessId).get();
      const company = String(bizSnap.data()?.companyName || "Ton équipe").slice(0, 80);
      const sent = await notifyTeamMembers(deps, g.db, businessId, {
        title: `📣 ${company}`,
        body: msg.value,
        excludeUid: g.user.uid,
        respectMute: true,
        kind: "msg",
        tag: `afrisos_pro_team_${businessId}`
      });
      return res.json({ success: true, sent });
    } catch (err) {
      console.error("[Pro team notify]", err);
      return res.status(500).json({ success: false, error: "Erreur lors de l'envoi." });
    }
  });

  app.post("/api/pro/team/mute", async (req, res) => {
    try {
      const g = await gate(req, res);
      if (!g) return;
      const businessId = String(req.body?.businessId || "").slice(0, 128);
      if (!businessId) return res.status(400).json({ success: false, error: "Identifiant d'équipe requis." });
      const muted = req.body?.muted === true;
      const memRef = g.db.collection("businesses").doc(businessId).collection("members").doc(g.user.uid);
      const mem = await memRef.get();
      if (!mem.exists || mem.data()?.status !== "active") {
        return res.status(403).json({ success: false, error: "Tu ne fais pas partie de cette équipe." });
      }
      await memRef.set({ muteTeamMessages: muted }, { merge: true });
      return res.json({ success: true, muted });
    } catch (err) {
      console.error("[Pro team mute]", err);
      return res.status(500).json({ success: false, error: "Erreur lors de la mise à jour." });
    }
  });
}

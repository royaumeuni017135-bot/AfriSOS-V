import type { Express } from "express";
import type { Firestore } from "firebase-admin/firestore";
import { FieldValue } from "firebase-admin/firestore";

/**
 * Voisinage : groupes privés (accès par code, tout passe par le serveur).
 * Déplacé tel quel depuis server.ts (aucun changement de comportement).
 */
export interface NeighborhoodDeps {
  getAdminDb: () => Firestore | null;
  authenticateFirebaseRequest: (req: any) => Promise<any>;
  rejectIfEmailUnverified: (res: any, authUser: any, customMessage?: string) => boolean;
  gateCommunity: (req: any, res: any, moduleId: string, label: string) => Promise<boolean>;
  cleanText: (v: any, max: number) => string;
  randomCode: (len: number) => string;
  publicPseudo: (u: any) => string;
  communityLastPost: Map<string, number>;
}

export function registerNeighborhoodRoutes(app: Express, deps: NeighborhoodDeps) {
  const authenticateFirebaseRequest = (...a: any[]): any => (deps.authenticateFirebaseRequest as any)(...a);
  const rejectIfEmailUnverified = (...a: any[]): any => (deps.rejectIfEmailUnverified as any)(...a);
  const gateCommunity = (...a: any[]): any => (deps.gateCommunity as any)(...a);
  const cleanText = (v: any, max: number): string => deps.cleanText(v, max);
  const randomCode = (len: number): string => deps.randomCode(len);
  const publicPseudo = (u: any): string => deps.publicPseudo(u);
  const communityLastPost = deps.communityLastPost;

  // --- Voisinage : groupes privés (accès par code, tout passe par le serveur) ---
  const getGroupAsMember = async (groupId: string, uid: string) => {
    const snap = await deps.getAdminDb()!.collection("neighborhoodGroups").doc(groupId).get();
    if (!snap.exists) return null;
    const data: any = snap.data();
    if (!Array.isArray(data.memberIds) || !data.memberIds.includes(uid)) return null;
    return { ref: snap.ref, data };
  };

  app.get("/api/neighborhood/groups", async (req, res) => {
    const adminDb = deps.getAdminDb();
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      if (!(await gateCommunity(req, res, "neighborhood_groups", "Groupes de voisinage"))) return;
      const snap = await adminDb.collection("neighborhoodGroups").where("memberIds", "array-contains", authUser.uid).limit(20).get();
      return res.status(200).json({
        success: true,
        groups: snap.docs.map((d) => {
          const g: any = d.data();
          return {
            id: d.id,
            name: g.name,
            city: g.city,
            memberCount: (g.memberIds || []).length,
            joinCode: g.ownerUid === authUser.uid ? g.joinCode : undefined,
            isOwner: g.ownerUid === authUser.uid
          };
        })
      });
    } catch (err: any) {
      console.error("[Neighborhood list]", err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  app.post("/api/neighborhood/groups", async (req, res) => {
    const adminDb = deps.getAdminDb();
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      if (!(await gateCommunity(req, res, "neighborhood_groups", "Groupes de voisinage"))) return;
      const name = cleanText(req.body?.name, 40);
      const city = cleanText(req.body?.city, 40);
      if (name.length < 3) return res.status(400).json({ success: false, error: "Donne un nom d'au moins 3 lettres." });
      const mine = await adminDb.collection("neighborhoodGroups").where("memberIds", "array-contains", authUser.uid).limit(20).get();
      if (mine.size >= 5) return res.status(400).json({ success: false, error: "Tu es déjà dans 5 groupes (maximum)." });
      const ref = adminDb.collection("neighborhoodGroups").doc();
      const joinCode = randomCode(8);
      await ref.set({
        name, city, ownerUid: authUser.uid, memberIds: [authUser.uid], joinCode,
        createdAt: new Date().toISOString()
      });
      return res.status(200).json({ success: true, id: ref.id, joinCode });
    } catch (err: any) {
      console.error("[Neighborhood create]", err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  app.post("/api/neighborhood/join", async (req, res) => {
    const adminDb = deps.getAdminDb();
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      if (!(await gateCommunity(req, res, "neighborhood_groups", "Groupes de voisinage"))) return;
      if (rejectIfEmailUnverified(res, authUser)) return;
      // Anti-devinette : 10 essais par heure et par compte (compteur en mémoire, suffisant contre un script simple).
      {
        const now = Date.now();
        const key = `nbjoin_${authUser.uid}`;
        const hits = ((globalThis as any).__nbJoinHits ||= new Map<string, number[]>()) as Map<string, number[]>;
        const recent = (hits.get(key) || []).filter((t) => now - t < 3600_000);
        if (recent.length >= 10) return res.status(429).json({ success: false, error: "Trop d'essais. Réessaie dans une heure." });
        recent.push(now);
        hits.set(key, recent);
      }
      const code = cleanText(req.body?.code, 10).toUpperCase();
      if (!/^[A-Z0-9]{6,8}$/.test(code)) return res.status(400).json({ success: false, error: "Code invalide." });
      const mine = await adminDb.collection("neighborhoodGroups").where("memberIds", "array-contains", authUser.uid).limit(20).get();
      if (mine.size >= 5) return res.status(400).json({ success: false, error: "Tu es déjà dans 5 groupes (maximum)." });
      const found = await adminDb.collection("neighborhoodGroups").where("joinCode", "==", code).limit(1).get();
      if (found.empty) return res.status(404).json({ success: false, error: "Aucun groupe avec ce code." });
      const doc = found.docs[0];
      const members: string[] = (doc.data() as any).memberIds || [];
      if (members.includes(authUser.uid)) return res.status(200).json({ success: true, id: doc.id });
      if (members.length >= 100) return res.status(400).json({ success: false, error: "Ce groupe est complet (100 membres)." });
      await doc.ref.update({ memberIds: FieldValue.arrayUnion(authUser.uid) });
      return res.status(200).json({ success: true, id: doc.id });
    } catch (err: any) {
      console.error("[Neighborhood join]", err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  app.post("/api/neighborhood/:id/leave", async (req, res) => {
    const adminDb = deps.getAdminDb();
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      if (!(await gateCommunity(req, res, "neighborhood_groups", "Groupes de voisinage"))) return;
      const g = await getGroupAsMember(String(req.params.id), authUser.uid);
      if (!g) return res.status(404).json({ success: false, error: "Groupe introuvable." });
      await g.ref.update({ memberIds: g.data.memberIds.filter((m: string) => m !== authUser.uid) });
      return res.status(200).json({ success: true });
    } catch (err: any) {
      console.error("[Neighborhood leave]", err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  app.get("/api/neighborhood/:id/messages", async (req, res) => {
    const adminDb = deps.getAdminDb();
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      if (!(await gateCommunity(req, res, "neighborhood_groups", "Groupes de voisinage"))) return;
      const g = await getGroupAsMember(String(req.params.id), authUser.uid);
      if (!g) return res.status(404).json({ success: false, error: "Groupe introuvable." });
      const snap = await g.ref.collection("messages").orderBy("createdAt", "desc").limit(50).get();
      const messages = snap.docs.filter((d) => (d.data() as any).hidden !== true).map((d) => {
        const m: any = d.data();
        return { id: d.id, pseudo: m.pseudo, text: m.text, createdAt: m.createdAt, mine: m.authorUid === authUser.uid };
      }).reverse();
      return res.status(200).json({ success: true, messages });
    } catch (err: any) {
      console.error("[Neighborhood messages]", err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  app.post("/api/neighborhood/:id/messages", async (req, res) => {
    const adminDb = deps.getAdminDb();
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      if (!(await gateCommunity(req, res, "neighborhood_groups", "Groupes de voisinage"))) return;
      const text = cleanText(req.body?.text, 500);
      if (!text) return res.status(400).json({ success: false, error: "Message vide." });
      const last = communityLastPost.get(authUser.uid) || 0;
      if (Date.now() - last < 2000) return res.status(429).json({ success: false, error: "Doucement, attends 2 secondes." });
      communityLastPost.set(authUser.uid, Date.now());
      const g = await getGroupAsMember(String(req.params.id), authUser.uid);
      if (!g) return res.status(404).json({ success: false, error: "Groupe introuvable." });
      const userSnap = await adminDb.collection("users").doc(authUser.uid).get();
      await g.ref.collection("messages").add({
        authorUid: authUser.uid,
        pseudo: publicPseudo(userSnap.data()),
        text,
        createdAt: new Date().toISOString()
      });
      return res.status(200).json({ success: true });
    } catch (err: any) {
      console.error("[Neighborhood post]", err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // Signalement d'un message (par un membre) : 3 signalements distincts masquent le message
  app.post("/api/neighborhood/:id/messages/:msgId/report", async (req, res) => {
    const adminDb = deps.getAdminDb();
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      if (!(await gateCommunity(req, res, "neighborhood_groups", "Groupes de voisinage"))) return;
      const g = await getGroupAsMember(String(req.params.id), authUser.uid);
      if (!g) return res.status(404).json({ success: false, error: "Groupe introuvable." });
      const msgRef = g.ref.collection("messages").doc(String(req.params.msgId));
      const reason = cleanText(req.body?.reason, 120);
      const result = await adminDb.runTransaction(async (tx) => {
        const snap = await tx.get(msgRef);
        if (!snap.exists) return "MISSING";
        const m: any = snap.data();
        if (m.authorUid === authUser.uid) return "OWN";
        const reporters: string[] = Array.isArray(m.reportedBy) ? m.reportedBy : [];
        if (reporters.includes(authUser.uid)) return "DUP";
        const next = [...reporters, authUser.uid];
        tx.update(msgRef, { reportedBy: next, hidden: next.length >= 3 || m.hidden === true });
        tx.set(adminDb!.collection("neighborhoodReports").doc(), {
          groupId: g.ref.id, messageId: msgRef.id, reporterUid: authUser.uid, reason,
          createdAt: new Date().toISOString(), status: "PENDING"
        });
        return "OK";
      });
      if (result === "MISSING") return res.status(404).json({ success: false, error: "Message introuvable." });
      if (result === "OWN") return res.status(400).json({ success: false, error: "Tu ne peux pas signaler ton propre message." });
      if (result === "DUP") return res.status(409).json({ success: false, error: "Tu as déjà signalé ce message." });
      return res.status(200).json({ success: true });
    } catch (err: any) {
      console.error("[Neighborhood report]", err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // Suppression d'un message par le créateur du groupe (ou l'auteur du message)
  app.delete("/api/neighborhood/:id/messages/:msgId", async (req, res) => {
    const adminDb = deps.getAdminDb();
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!adminDb) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      if (!(await gateCommunity(req, res, "neighborhood_groups", "Groupes de voisinage"))) return;
      const g = await getGroupAsMember(String(req.params.id), authUser.uid);
      if (!g) return res.status(404).json({ success: false, error: "Groupe introuvable." });
      const msgRef = g.ref.collection("messages").doc(String(req.params.msgId));
      const snap = await msgRef.get();
      if (!snap.exists) return res.status(404).json({ success: false, error: "Message introuvable." });
      const m: any = snap.data();
      if (g.data.ownerUid !== authUser.uid && m.authorUid !== authUser.uid) {
        return res.status(403).json({ success: false, error: "Action réservée au créateur du groupe." });
      }
      await msgRef.delete();
      return res.status(200).json({ success: true });
    } catch (err: any) {
      console.error("[Neighborhood delete message]", err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });
}

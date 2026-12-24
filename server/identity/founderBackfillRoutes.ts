import type { Express } from "express";
import type express from "express";

export interface FounderBackfillRoutesDeps {
  getAdminDb: () => any;
  authenticateFirebaseRequest: (req: express.Request) => Promise<any>;
  verifyFounderAuth: (req: express.Request) => Promise<{ authorized: boolean; email?: string; uid?: string; error?: string }>;
  executeEnsurePublicId: (db: any, uid: string) => Promise<string>;
}

export function registerFounderBackfillRoutes(app: Express, deps: FounderBackfillRoutesDeps) {
  // fonctions hissées de server.ts : wrappers paresseux
  const authenticateFirebaseRequest = (...a: any[]): any => (deps.authenticateFirebaseRequest as any)(...a);
  const verifyFounderAuth = (...a: any[]): any => (deps.verifyFounderAuth as any)(...a);
  const executeEnsurePublicId = (...a: any[]): any => (deps.executeEnsurePublicId as any)(...a);

  // POST /api/founder/backfill-public-ids : donne un identifiant public aléatoire aux comptes qui n'en ont pas encore (Fondateur uniquement)
  app.post("/api/founder/backfill-public-ids", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser || !authUser.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      const founderCheck = await verifyFounderAuth(req);
      if (!founderCheck.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
      if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données non disponible." });
      let done = 0, skipped = 0, failed = 0;
      let last: any = null;
      const startedAt = Date.now();
      // Pages de 200 comptes ; arrêt prudent avant la limite de temps, le Fondateur peut relancer
      while (Date.now() - startedAt < 40000) {
        let q: any = deps.getAdminDb().collection("users").orderBy("__name__").limit(200);
        if (last) q = q.startAfter(last);
        const page = await q.get();
        if (page.empty) return res.json({ success: true, finished: true, done, skipped, failed });
        for (const d of page.docs) {
          last = d;
          if (typeof d.data()?.publicId === 'string' && d.data().publicId) { skipped++; continue; }
          try { const id = await executeEnsurePublicId(deps.getAdminDb(), d.id); if (id) done++; else skipped++; } catch { failed++; }
        }
      }
      return res.json({ success: true, finished: false, done, skipped, failed, note: "Relance pour continuer." });
    } catch (err: any) {
      console.error("[Backfill Public Ids Error]:", err);
      return res.status(500).json({ success: false, error: "Rattrapage impossible pour le moment." });
    }
  });

  // POST /api/founder/backfill-author-public-ids : ajoute authorPublicId (identifiant aléatoire) aux anciens incidents, publications et commentaires.
  // N'enlève RIEN (authorId reste en place) ; reprise possible grâce aux curseurs renvoyés.
  app.post("/api/founder/backfill-author-public-ids", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser || !authUser.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      const founderCheck = await verifyFounderAuth(req);
      if (!founderCheck.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
      if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données non disponible." });

      const cursorsIn = (req.body && typeof req.body.cursors === 'object' && req.body.cursors) || {};
      const cursors: Record<string, string> = {
        incidents: String(cursorsIn.incidents || ''),
        publications: String(cursorsIn.publications || ''),
        comments: String(cursorsIn.comments || '')
      };
      const finished: Record<string, boolean> = { incidents: false, publications: false, comments: false };
      const idCache = new Map<string, string>();
      const resolveId = async (uid: string): Promise<string> => {
        if (idCache.has(uid)) return idCache.get(uid)!;
        let id = '';
        try {
          const u = await deps.getAdminDb()!.collection("users").doc(uid).get();
          if (u.exists) {
            id = typeof u.data()?.publicId === 'string' ? u.data()!.publicId : '';
            if (!id) id = await executeEnsurePublicId(deps.getAdminDb(), uid);
          }
        } catch { id = ''; }
        idCache.set(uid, id);
        return id;
      };
      const startedAt = Date.now();
      let updated = 0, skipped = 0;
      const makeQuery = (name: string) => {
        let q: any = name === 'comments'
          ? deps.getAdminDb()!.collectionGroup("comments").orderBy("__name__").limit(200)
          : deps.getAdminDb()!.collection(name).orderBy("__name__").limit(200);
        if (cursors[name]) q = q.startAfter(name === 'comments' ? deps.getAdminDb()!.doc(cursors[name]) : cursors[name]);
        return q;
      };
      for (const name of ["incidents", "publications", "comments"]) {
        while (!finished[name] && Date.now() - startedAt < 35000) {
          const page = await makeQuery(name).get();
          if (page.empty) { finished[name] = true; break; }
          const batch = deps.getAdminDb().batch();
          let inBatch = 0;
          for (const d of page.docs) {
            cursors[name] = name === 'comments' ? d.ref.path : d.id;
            const data = d.data();
            const authorId = typeof data?.authorId === 'string' ? data.authorId : '';
            if (!authorId || data?.authorPublicId) { skipped++; continue; }
            const pid = await resolveId(authorId);
            if (!pid) { skipped++; continue; }
            batch.update(d.ref, { authorPublicId: pid });
            inBatch++; updated++;
          }
          if (inBatch > 0) await batch.commit();
        }
      }
      const allDone = finished.incidents && finished.publications && finished.comments;
      return res.json({ success: true, finished: allDone, updated, skipped, cursors });
    } catch (err: any) {
      console.error("[Backfill Author Public Ids Error]:", err);
      return res.status(500).json({ success: false, error: "Rattrapage impossible pour le moment." });
    }
  });
}

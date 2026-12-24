import express from "express";

export interface HealthAndLockdownDeps {
  getAdminDb: () => any;
  getAdminAuth: () => any;
  authenticateFirebaseRequest: (
    req: express.Request
  ) => Promise<{ uid: string; email?: string; picture?: string; token?: string; email_verified?: boolean; supremeFounder?: boolean } | null>;
  verifyFounderAuth: (
    req: express.Request
  ) => Promise<{ authorized: boolean; email?: string; uid?: string; error?: string }>;
  verifySupremeFounder: (req: express.Request) => Promise<{ authorized: boolean; uid?: string; error?: string }>;
  getFounderUids: (currentAuthUser?: any) => Promise<Set<string>>;
  getPrimaryGeminiModel: (configured?: string) => string;
  serverVersion: string;
}

export function registerLockdownAndHealthRoutes(app: express.Express, deps: HealthAndLockdownDeps): void {
  // ── VERROUILLAGE TOTAL (Fondateur Suprême uniquement) ─────────────────────────────────
  // Silencieux : aucune notification, aucun email, aucun SMS, aucun message à qui que ce soit.
  // Effet : l'appli passe en maintenance et tout appel API d'un non-Fondateur est refusé.
  let lockdownCache = { active: false, at: 0 };
  async function isLockdownActive(): Promise<boolean> {
    if (Date.now() - lockdownCache.at < 5000) return lockdownCache.active;
    try {
      const adminDb = deps.getAdminDb();
      if (!adminDb) return lockdownCache.active;
      const snap = await adminDb.collection("publicConfig").doc("system").get();
      lockdownCache = { active: snap.exists && snap.data()?.lockdownActive === true, at: Date.now() };
    } catch {
      /* on garde la dernière valeur connue */
    }
    return lockdownCache.active;
  }

  app.use("/api", async (req, res, next) => {
    try {
      if (!(await isLockdownActive())) return next();
      const p = req.path || "";
      if (p === "/health" || p.startsWith("/founder") || p.startsWith("/admin")) return next();
      const who = await deps.authenticateFirebaseRequest(req);
      if (who && who.supremeFounder === true) return next();
      return res.status(503).json({ success: false, code: "LOCKDOWN", error: "Service en maintenance." });
    } catch {
      return res.status(503).json({ success: false, code: "LOCKDOWN", error: "Service en maintenance." });
    }
  });

  app.post("/api/founder/lockdown", async (req, res) => {
    const f = await deps.verifySupremeFounder(req);
    const adminDb = deps.getAdminDb();
    const adminAuth = deps.getAdminAuth();
    if (!f.authorized || !adminDb || !adminAuth) {
      return res.status(401).json({ success: false, error: "Accès Fondateur Suprême requis." });
    }
    try {
      const active = req.body?.active === true;
      const now = new Date().toISOString();
      await adminDb.collection("publicConfig").doc("system").set(
        active
          ? { lockdownActive: true, maintenanceMode: true, lockdownAt: now, updatedAt: now }
          : { lockdownActive: false, maintenanceMode: false, updatedAt: now },
        { merge: true }
      );
      lockdownCache = { active, at: Date.now() };
      let revoking = false;
      if (active && req.body?.revokeSessions !== false) {
        revoking = true;
        const keep = new Set<string>(Array.from(await deps.getFounderUids({ uid: f.uid, supremeFounder: true })));
        if (f.uid) keep.add(f.uid);
        // En arrière-plan : on déconnecte tous les autres appareils sans faire attendre le Fondateur.
        (async () => {
          let token: string | undefined;
          try {
            do {
              const page = await adminAuth.listUsers(1000, token);
              for (const u of page.users) {
                if (keep.has(u.uid)) continue;
                try {
                  await adminAuth.revokeRefreshTokens(u.uid);
                } catch {
                  /* suivant */
                }
              }
              token = page.pageToken;
            } while (token);
          } catch (e: any) {
            console.error("[lockdown] revoke", e?.message || e);
          }
        })();
      }
      try {
        await adminDb.collection("deploymentAuditLogs").add({
          targetType: "SYSTEM",
          targetId: "lockdown",
          targetName: "Verrouillage total",
          action: active ? "Verrouillage total ACTIVÉ" : "Verrouillage total levé",
          founderEmail: f.uid || "",
          timestamp: now,
        });
      } catch {
        /* journal facultatif */
      }
      return res.json({ success: true, active, revoking });
    } catch (e: any) {
      console.error("[lockdown]", e?.message || e);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  app.get("/api/founder/lockdown", async (req, res) => {
    const f = await deps.verifySupremeFounder(req);
    if (!f.authorized) return res.status(401).json({ success: false });
    return res.json({ success: true, active: await isLockdownActive() });
  });

  // ==================== HEALTH & ENVIRONMENT DIAGNOSTIC ====================
  app.get("/api/health", async (req, res) => {
    // Public : seulement « le serveur répond ». L'état des variables (envStatus) est réservé au Fondateur (jeton Bearer).
    let isFounderCaller = false;
    if (req.headers.authorization) {
      try {
        isFounderCaller = (await deps.verifyFounderAuth(req)).authorized === true;
      } catch {
        isFounderCaller = false;
      }
    }
    if (!isFounderCaller) {
      return res.json({ status: "ok", version: deps.serverVersion, timestamp: new Date().toISOString() });
    }
    const adminDb = deps.getAdminDb();
    const adminAuth = deps.getAdminAuth();
    return res.json({
      status: "ok",
      service: "AfriSOS Territorial Intelligence Server (Node.js/Express)",
      version: deps.serverVersion,
      timestamp: new Date().toISOString(),
      firebaseAdminInitialized: Boolean(adminDb && adminAuth),
      envStatus: {
        FIREBASE_SERVICE_ACCOUNT: Boolean(process.env.FIREBASE_SERVICE_ACCOUNT?.trim()),
        FOUNDER_EMAIL: Boolean(process.env.FOUNDER_EMAIL?.trim()),
        SUPER_FOUNDER_EMAIL: Boolean(process.env.SUPER_FOUNDER_EMAIL?.trim()),
        ENGINE_ENCRYPTION_SECRET: Boolean(process.env.ENGINE_ENCRYPTION_SECRET?.trim()),
        VAPID_PUBLIC_KEY: Boolean(process.env.VAPID_PUBLIC_KEY?.trim()),
        VAPID_PRIVATE_KEY: Boolean(process.env.VAPID_PRIVATE_KEY?.trim()),
        VAPID_SUBJECT: Boolean(process.env.VAPID_SUBJECT?.trim()),
        CLOUDFLARE_R2_ACCOUNT_ID: Boolean(process.env.CLOUDFLARE_R2_ACCOUNT_ID?.trim()),
        CLOUDFLARE_R2_ACCESS_KEY_ID: Boolean(process.env.CLOUDFLARE_R2_ACCESS_KEY_ID?.trim()),
        CLOUDFLARE_R2_SECRET_ACCESS_KEY: Boolean(process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY?.trim()),
        CLOUDFLARE_R2_BUCKET_NAME: Boolean(process.env.CLOUDFLARE_R2_BUCKET_NAME?.trim()),
        GEMINI_API_KEY: Boolean(process.env.GEMINI_API_KEY?.trim()),
        GEMINI_MODEL: deps.getPrimaryGeminiModel(process.env.GEMINI_MODEL),
        APP_ORIGIN: Boolean(process.env.APP_ORIGIN?.trim()),
      },
    });
  });
}

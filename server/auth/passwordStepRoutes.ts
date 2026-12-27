import type { Express } from "express";
import type express from "express";

export interface PasswordStepRoutesDeps {
  getAdminDb: () => any;
  getAdminAuth: () => any;
  consumeFirestoreRateLimit: (args: any) => Promise<{ allowed: boolean }>;
  getPasswordPrefs: (uid: string) => Promise<{ google: boolean; phone: boolean }>;
  googleSessionPasswordStepOk: (uid: string, authTime: number) => Promise<boolean>;
  passwordStepCache: Map<string, number>;
  passwordProviderCache: Map<string, { has: boolean; at: number }>;
  passwordPrefsCache: Map<string, { google: boolean; phone: boolean; at: number }>;
}

export function registerPasswordStepRoutes(app: Express, deps: PasswordStepRoutesDeps) {
  const consumeFirestoreRateLimit = (...a: any[]): any => (deps.consumeFirestoreRateLimit as any)(...a);
  const getPasswordPrefs = (...a: any[]): any => (deps.getPasswordPrefs as any)(...a);
  const googleSessionPasswordStepOk = (...a: any[]): any => (deps.googleSessionPasswordStepOk as any)(...a);

  // Étape « mot de passe » après une connexion Google : le SERVEUR vérifie le mot de passe auprès de Firebase.
  app.post("/api/auth/password-step", async (req, res) => {
    try {
      const header = req.headers.authorization;
      const token = header && header.startsWith("Bearer ") ? header.substring(7).trim() : "";
      if (!token || !deps.getAdminAuth()) return res.status(401).json({ success: false, error: "Authentification requise." });
      const decoded: any = await deps.getAdminAuth().verifyIdToken(token, true);
      const uid = String(decoded.uid);
      const password = String(req.body?.password || "");
      const hasProof = Boolean(req.body?.proofToken);
      if ((!password && !hasProof) || password.length > 200) return res.status(400).json({ success: false, error: "Mot de passe manquant." });
      try {
        const rl = await consumeFirestoreRateLimit({ scope: "pw_step", subject: uid, max: 8, windowMs: 15 * 60 * 1000 } as any);
        if (!rl.allowed) return res.status(429).json({ success: false, error: "Trop de tentatives. Patiente quelques minutes." });
      } catch {
        return res.status(503).json({ success: false, error: "Vérification anti-abus indisponible." });
      }
      const rec = await deps.getAdminAuth().getUser(uid);
      const hasPassword = (rec.providerData || []).some((p) => p?.providerId === "password");
      const email = rec.email || "";
      if (!hasPassword || !email) return res.status(400).json({ success: false, error: "Ce compte n'a pas de mot de passe." });
      const proofToken = String(req.body?.proofToken || "");
      if (proofToken) {
        // Preuve fournie par l'appareil : l'application a elle-même connecté le compte avec e-mail + mot de passe (clé Firebase de l'app),
        // le serveur vérifie la signature du jeton, le compte, la méthode « password » et la fraîcheur.
        let proof: any;
        try { proof = await deps.getAdminAuth().verifyIdToken(proofToken); } catch { return res.status(403).json({ success: false, error: "Mot de passe incorrect." }); }
        const freshMs = Date.now() - (Number(proof.auth_time) || 0) * 1000;
        if (String(proof.uid) !== uid || proof.firebase?.sign_in_provider !== "password" || freshMs > 5 * 60 * 1000) {
          return res.status(403).json({ success: false, error: "Mot de passe incorrect." });
        }
      } else {
        const apiKey = process.env.FIREBASE_API_KEY || process.env.VITE_FIREBASE_API_KEY || "AIzaSyDMxtj-gAHaDFd3lqzgrFKEV9q1K0TufA0";
        const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password, returnSecureToken: false }),
        });
        if (!r.ok) {
          const body: any = await r.json().catch(() => null);
          const code = String(body?.error?.message || "");
          console.error("[password-step] refus Firebase:", r.status, code);
          if (/INVALID_PASSWORD|INVALID_LOGIN_CREDENTIALS|EMAIL_NOT_FOUND/.test(code)) return res.status(403).json({ success: false, error: "Mot de passe incorrect." });
          if (/TOO_MANY_ATTEMPTS/.test(code)) return res.status(429).json({ success: false, error: "Trop de tentatives. Patiente quelques minutes." });
          return res.status(502).json({ success: false, error: "Vérification momentanément indisponible, réessaie." });
        }
      }
      const authTime = Number(decoded.auth_time) || 0;
      deps.passwordStepCache.set(uid, authTime);
      deps.passwordProviderCache.set(uid, { has: true, at: Date.now() });
      if (deps.getAdminDb()) await deps.getAdminDb().collection("authPasswordStep").doc(uid).set({ authTime, at: new Date().toISOString() });
      return res.json({ success: true });
    } catch (err: any) {
      console.error("[password-step]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // Choix de la personne : où le mot de passe est demandé (Google / numéro). Lecture : état + « mot de passe à confirmer sur cette session ».
  app.get("/api/auth/password-prefs", async (req, res) => {
    try {
      const header = req.headers.authorization;
      const token = header && header.startsWith("Bearer ") ? header.substring(7).trim() : "";
      if (!token || !deps.getAdminAuth()) return res.status(401).json({ success: false, error: "Authentification requise." });
      const decoded: any = await deps.getAdminAuth().verifyIdToken(token, true);
      const uid = String(decoded.uid);
      const rec = await deps.getAdminAuth().getUser(uid);
      const hasPassword = (rec.providerData || []).some((p) => p?.providerId === "password") && Boolean(rec.email);
      const prefs = await getPasswordPrefs(uid);
      const provider = decoded.firebase?.sign_in_provider;
      const required = hasPassword && (provider === "google.com" ? prefs.google : provider === "custom" ? prefs.phone : false);
      const pending = required && !(await googleSessionPasswordStepOk(uid, Number(decoded.auth_time) || 0));
      return res.json({ success: true, hasPassword, google: prefs.google, phone: prefs.phone, pending });
    } catch (err: any) {
      return res.status(401).json({ success: false, error: "Authentification requise." });
    }
  });

  app.post("/api/auth/password-prefs", async (req, res) => {
    try {
      const header = req.headers.authorization;
      const token = header && header.startsWith("Bearer ") ? header.substring(7).trim() : "";
      if (!token || !deps.getAdminAuth() || !deps.getAdminDb()) return res.status(401).json({ success: false, error: "Authentification requise." });
      const decoded: any = await deps.getAdminAuth().verifyIdToken(token, true);
      const uid = String(decoded.uid);
      const rec = await deps.getAdminAuth().getUser(uid);
      const email = rec.email || "";
      const hasPassword = (rec.providerData || []).some((p) => p?.providerId === "password") && Boolean(email);
      if (!hasPassword) return res.status(400).json({ success: false, error: "Ajoute d'abord un mot de passe à ton compte." });
      const wantGoogle = typeof req.body?.google === "boolean" ? req.body.google : undefined;
      const wantPhone = typeof req.body?.phone === "boolean" ? req.body.phone : undefined;
      if (wantGoogle === undefined && wantPhone === undefined) return res.status(400).json({ success: false, error: "Aucun changement demandé." });
      const current = await getPasswordPrefs(uid);
      const weakening = (wantGoogle === false && current.google) || (wantPhone === false && current.phone);
      if (weakening) {
        const password = String(req.body?.password || "");
        if (!password || password.length > 200) return res.status(400).json({ success: false, error: "Mot de passe requis pour désactiver cette sécurité." });
        try {
          const rl = await consumeFirestoreRateLimit({ scope: "pw_prefs", subject: uid, max: 8, windowMs: 15 * 60 * 1000 } as any);
          if (!rl.allowed) return res.status(429).json({ success: false, error: "Trop de tentatives. Patiente quelques minutes." });
        } catch {
          return res.status(503).json({ success: false, error: "Vérification anti-abus indisponible." });
        }
        const apiKey = process.env.FIREBASE_API_KEY || process.env.VITE_FIREBASE_API_KEY || "AIzaSyDMxtj-gAHaDFd3lqzgrFKEV9q1K0TufA0";
        const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password, returnSecureToken: false }),
        });
        if (!r.ok) {
          const body: any = await r.json().catch(() => null);
          const code = String(body?.error?.message || "");
          if (/INVALID_PASSWORD|INVALID_LOGIN_CREDENTIALS|EMAIL_NOT_FOUND/.test(code)) return res.status(403).json({ success: false, error: "Mot de passe incorrect." });
          if (/TOO_MANY_ATTEMPTS/.test(code)) return res.status(429).json({ success: false, error: "Trop de tentatives. Patiente quelques minutes." });
          return res.status(502).json({ success: false, error: "Vérification momentanément indisponible, réessaie." });
        }
      }
      const next = { google: wantGoogle ?? current.google, phone: wantPhone ?? current.phone };
      await deps.getAdminDb().collection("authPasswordPrefs").doc(uid).set({ ...next, updatedAt: new Date().toISOString() });
      deps.passwordPrefsCache.set(uid, { ...next, at: Date.now() });
      return res.json({ success: true, google: next.google, phone: next.phone });
    } catch (err: any) {
      console.error("[password-prefs]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });
}

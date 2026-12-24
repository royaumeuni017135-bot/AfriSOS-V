import type { Express } from "express";

/**
 * Appareils connectés du Fondateur et préférences de notifications du Fondateur.
 * Déplacé tel quel depuis server.ts (aucun changement de comportement).
 */
export interface FounderDeviceDeps {
  getAdminDb: () => any;
  getAdminAuth: () => any;
  verifyFounderAuth: (req: any) => Promise<any>;
}

export function registerFounderDeviceRoutes(app: Express, deps: FounderDeviceDeps) {
  // Appareils connectés au compte Fondateur : chaque appareil s'annonce régulièrement ("ping"),
  // ce qui sert aussi à vérifier s'il a été déconnecté à distance par un autre appareil.
  app.post("/api/founder/devices/ping", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized || !adminDb || !f.uid) return res.status(401).json({ success: false, error: "Accès Fondateur requis." });
    try {
      const deviceId = String(req.body?.deviceId || "").slice(0, 100);
      const label = String(req.body?.label || "Appareil").slice(0, 120);
      if (!deviceId) return res.status(400).json({ success: false, error: "deviceId manquant." });
      const docId = `${f.uid}_${deviceId}`;
      const ref = adminDb.collection("founderDevices").doc(docId);
      const existing = await ref.get();
      const nowIso = new Date().toISOString();
      if (existing.exists && existing.data()?.revoked === true) {
        // Déjà déconnecté à distance : on ne ressuscite pas le document, le client doit se déconnecter.
        return res.json({ success: true, revoked: true });
      }
      await ref.set({ uid: f.uid, deviceId, label, lastSeenAt: nowIso, revoked: false, createdAt: existing.exists ? existing.data()?.createdAt || nowIso : nowIso }, { merge: true });
      return res.json({ success: true, revoked: false });
    } catch (e: any) {
      console.error("[founder-devices-ping]", e?.message || e);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  app.get("/api/founder/devices", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized || !adminDb || !f.uid) return res.status(401).json({ success: false, error: "Accès Fondateur requis." });
    try {
      const snap = await adminDb.collection("founderDevices").where("uid", "==", f.uid).get();
      const devices = snap.docs
        .map((d) => {
          const v: any = d.data() || {};
          return { docId: d.id, deviceId: String(v.deviceId || ""), label: String(v.label || "Appareil"), lastSeenAt: String(v.lastSeenAt || ""), revoked: Boolean(v.revoked) };
        })
        .filter((d) => !d.revoked)
        .sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));
      return res.json({ success: true, devices });
    } catch (e: any) {
      console.error("[founder-devices-list]", e?.message || e);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  app.post("/api/founder/devices/revoke", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const adminAuth = deps.getAdminAuth();
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized || !adminDb || !f.uid) return res.status(401).json({ success: false, error: "Accès Fondateur requis." });
    try {
      const docId = String(req.body?.docId || "");
      const onlyOthersOf = String(req.body?.exceptDeviceId || "");
      if (docId) {
        const ref = adminDb.collection("founderDevices").doc(docId);
        const snap = await ref.get();
        if (!snap.exists || snap.data()?.uid !== f.uid) return res.status(404).json({ success: false, error: "Appareil introuvable." });
        await ref.set({ revoked: true, revokedAt: new Date().toISOString() }, { merge: true });
        // Coupure réelle : les sessions du compte sont invalidées côté serveur (un appareil volé est refusé aussitôt
        // sur toutes les fonctions Fondateur). Le Fondateur devra se reconnecter sur son appareil.
        try { if (adminAuth) await adminAuth.revokeRefreshTokens(f.uid); } catch (e: any) { console.error("[founder-devices-revoke] tokens", e?.message || e); }
        return res.json({ success: true, reloginRequired: true });
      }
      if (onlyOthersOf) {
        const snap = await adminDb.collection("founderDevices").where("uid", "==", f.uid).get();
        const batch = adminDb.batch();
        let count = 0;
        snap.docs.forEach((d) => {
          const v: any = d.data() || {};
          if (String(v.deviceId || "") !== onlyOthersOf && v.revoked !== true) {
            batch.set(d.ref, { revoked: true, revokedAt: new Date().toISOString() }, { merge: true });
            count++;
          }
        });
        if (count > 0) await batch.commit();
        if (count > 0) {
          try { if (adminAuth) await adminAuth.revokeRefreshTokens(f.uid); } catch (e: any) { console.error("[founder-devices-revoke] tokens", e?.message || e); }
        }
        return res.json({ success: true, revokedCount: count, reloginRequired: count > 0 });
      }
      return res.status(400).json({ success: false, error: "docId ou exceptDeviceId requis." });
    } catch (e: any) {
      console.error("[founder-devices-revoke]", e?.message || e);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // Préférences de notifications Fondateur : espace privé (jamais lisible par les visiteurs).
  // Lecture de repli sur l'ancien emplacement public tant qu'elles n'ont pas été ré-enregistrées.
  async function readFounderNotifPrefs(): Promise<any | null> {
    const adminDb = deps.getAdminDb();
    if (!adminDb) return null;
    const priv = await adminDb.collection("founderPrivate").doc("notifPrefs").get();
    if (priv.exists) return priv.data() || null;
    const legacy = await adminDb.collection("publicConfig").doc("founderNotifPrefs").get();
    return legacy.exists ? legacy.data() || null : null;
  }

  // Préférences de notifications Fondateur : catégories + heures de silence (la catégorie "critique" —
  // urgences/sécurité/code de connexion — n'est jamais dans cette liste, elle part toujours).
  app.get("/api/founder/notif-prefs", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized || !adminDb) return res.status(401).json({ success: false, error: "Accès Fondateur requis." });
    try {
      const v: any = await readFounderNotifPrefs();
      return res.json({
        success: true,
        categories: { money: v?.categories?.money !== false, system: v?.categories?.system !== false },
        quietHours: { enabled: Boolean(v?.quietHours?.enabled), start: v?.quietHours?.start || "22:00", end: v?.quietHours?.end || "07:00" }
      });
    } catch (e: any) {
      console.error("[founder-notif-prefs-get]", e?.message || e);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  app.post("/api/founder/notif-prefs", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized || !adminDb) return res.status(401).json({ success: false, error: "Accès Fondateur requis." });
    try {
      const categories = {
        money: req.body?.categories?.money !== false,
        system: req.body?.categories?.system !== false
      };
      const quietHours = {
        enabled: Boolean(req.body?.quietHours?.enabled),
        start: /^\d{2}:\d{2}$/.test(String(req.body?.quietHours?.start)) ? req.body.quietHours.start : "22:00",
        end: /^\d{2}:\d{2}$/.test(String(req.body?.quietHours?.end)) ? req.body.quietHours.end : "07:00",
        timezoneOffsetMinutes: Number.isFinite(req.body?.quietHours?.timezoneOffsetMinutes) ? req.body.quietHours.timezoneOffsetMinutes : 0
      };
      await adminDb.collection("founderPrivate").doc("notifPrefs").set({ categories, quietHours, updatedAt: new Date().toISOString() }, { merge: true });
      return res.json({ success: true });
    } catch (e: any) {
      console.error("[founder-notif-prefs-set]", e?.message || e);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });


  return { readFounderNotifPrefs };
}

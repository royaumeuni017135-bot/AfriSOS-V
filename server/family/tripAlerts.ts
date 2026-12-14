// Protection des proches pendant un trajet (Cercle familial).
// - Au départ, la personne choisit QUELS proches du cercle sont prévenus (personne n'est prévenu sans son choix).
// - Les proches reçoivent une notification de départ (dans l'application + notification du téléphone).
// - L'avertissement d'arrivée est facultatif : c'est la personne qui décide, au départ.
// - Un proche qui a coupé « alertes de trajet » dans ses réglages n'est jamais prévenu.
// - Seuls les membres actifs du même cercle peuvent être prévenus ; aucune position n'est envoyée ici.
import type express from "express";

export interface FamilyTripDeps {
  getDb: () => any;
  authenticate: (req: express.Request) => Promise<{ uid: string } | null>;
  rejectIfEmailUnverified: (res: express.Response, user: any) => boolean;
  moduleAllowed: (req: express.Request) => Promise<{ allowed: boolean; status?: number; error?: string }>;
  rateLimit: (scope: string, subject: string, max: number, windowMs: number) => Promise<boolean>;
  /** Notification du téléphone (silencieuse en cas d'échec). */
  sendPush: (uid: string, payload: { title: string; body: string; tag: string; url: string }) => Promise<void>;
  now?: () => Date;
}

export const MAX_TRIP_RECIPIENTS = 10;
/** Arrêté sans bouger depuis 15 min, ou plus aucun signal depuis 20 min → les proches choisis sont prévenus (une seule fois). */
export const STALL_MS = 15 * 60_000;
export const SILENT_MS = 20 * 60_000;
/** Un trajet « actif » oublié (appli fermée) est clos après 12 h. */
export const TRIP_MAX_MS = 12 * 3600_000;
/** Pass Trajet : suivi prolongé jusqu'à 72 h et alerte « pas arrivé à l'heure ». */
export const TRIP_PASS_MAX_MS = 72 * 3600_000;
/** Marge après l'heure d'arrivée prévue avant de prévenir les proches. */
export const LATE_GRACE_MS = 15 * 60_000;

/** Alerte « pas arrivé à l'heure » (Pass Trajet) : une seule fois, jamais si le trajet est terminé. Fonction pure. */
export function lateDecision(trip: any, nowMs: number): boolean {
  if (!trip || trip.status !== "ACTIVE" || trip.passActive !== true || trip.lateAlertedAt) return false;
  const eta = Date.parse(trip.etaAt || "");
  return Number.isFinite(eta) && nowMs >= eta + LATE_GRACE_MS;
}

/**
 * Qui est prévenu quand le trajet se termine ? Les proches qui l'ont demandé (« prévenir à mon arrivée »),
 * et TOUJOURS les proches déjà alertés (retard, arrêt ou silence) quand la personne est bien arrivée : on les rassure.
 */
export function shouldNotifyEnd(trip: any, status: "ARRIVED" | "CANCELLED"): boolean {
  if (!trip) return false;
  if (trip.notifyArrival === true) return true;
  return status === "ARRIVED" && !!(trip.lateAlertedAt || trip.alertedAt);
}

/** Le Pass Trajet de cette personne est-il en cours de validité ? */
export async function tripPassActive(db: any, uid: string, nowMs: number): Promise<boolean> {
  try {
    const snap = await db.collection("users").doc(uid).collection("entitlements").doc("tripPass").get();
    if (!snap.exists) return false;
    const exp = Date.parse(String(snap.data()?.expiresAt || ""));
    return Number.isFinite(exp) && exp > nowMs;
  } catch { return false; }
}

/** Décide quelle alerte envoyer (ou aucune). Fonction pure, testée. */
export function stallDecision(trip: any, nowMs: number): "STALLED" | "SILENT" | null {
  if (!trip || trip.status !== "ACTIVE" || trip.safetyWatch !== true || trip.alertedAt) return null;
  const moved = Date.parse(trip.lastMovedAt || trip.startedAt || "");
  const ping = Date.parse(trip.lastPingAt || trip.startedAt || "");
  if (!Number.isFinite(moved) || !Number.isFinite(ping)) return null;
  if (nowMs - ping >= SILENT_MS) return "SILENT";
  if (nowMs - moved >= STALL_MS) return "STALLED";
  return null;
}

const clean = (value: unknown, max: number): string =>
  String(value ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

const SAFE_KEY = /^[A-Za-z0-9_-]{6,64}$/;

export function firstNameOf(full: unknown): string {
  const n = clean(full, 80).split(" ")[0];
  return n || "Un proche";
}

export function tripIdFor(uid: string, tripKey: string): string {
  return `ft_${uid.slice(0, 12)}_${tripKey}`;
}

/** Texte de départ / arrivée / arrêt (sans position, sans détail inutile). */
export type TripNotifyKind = "START" | "ARRIVED" | "CANCELLED" | "STALLED" | "SILENT" | "LATE";

export function tripMessages(kind: TripNotifyKind, name: string, origin: string, dest: string, notifyArrival: boolean) {
  if (kind === "START") {
    return {
      title: `🛡️ ${name} est en route`,
      body: `${name} a quitté ${origin || "son point de départ"} pour aller à ${dest || "sa destination"}.${notifyArrival ? " Tu seras prévenu(e) à son arrivée." : ""}`
    };
  }
  if (kind === "ARRIVED") {
    return { title: `🏁 ${name} est bien arrivé(e)`, body: `${name} est arrivé(e) à ${dest || "destination"}.` };
  }
  if (kind === "STALLED") {
    return { title: `⚠️ ${name} ne bouge plus`, body: `${name} est arrêté(e) depuis un moment pendant son trajet vers ${dest || "sa destination"}. Appelle-le/la pour vérifier que tout va bien.` };
  }
  if (kind === "LATE") {
    return { title: `⏰ ${name} n'est pas encore arrivé(e)`, body: `${name} devait arriver à ${dest || "destination"} et n'a pas encore terminé son trajet. Appelle-le/la pour vérifier que tout va bien.` };
  }
  if (kind === "SILENT") {
    return { title: `⚠️ Plus de nouvelles de ${name}`, body: `Le suivi du trajet de ${name} vers ${dest || "sa destination"} ne répond plus (téléphone éteint ou sans réseau ?). Appelle-le/la pour vérifier.` };
  }
  return { title: `${name} a arrêté le suivi de son trajet`, body: `${name} a mis fin au suivi de son trajet vers ${dest || "sa destination"}.` };
}

export function registerFamilyTripRoutes(app: express.Express, deps: FamilyTripDeps) {
  const nowIso = () => (deps.now ? deps.now() : new Date()).toISOString();

  async function notify(db: any, rid: string, id: string, kind: TripNotifyKind, name: string, trip: any, circleId: string) {
    const m = tripMessages(kind, name, trip.originName, trip.destinationName, !!trip.notifyArrival);
    try {
      await db.collection("users").doc(rid).collection("notifications").doc(id).set({
        id,
        title: m.title,
        message: m.body,
        type: kind === "STALLED" || kind === "SILENT" || kind === "LATE" ? "alert" : "activity",
        severity: kind === "STALLED" || kind === "SILENT" || kind === "LATE" ? "eleve" : "faible",
        iconName: "Users",
        read: false,
        createdAt: nowIso(),
        metadata: { kind: "family_trip", circleId, tripId: trip.id, ownerId: trip.ownerId }
      }, { merge: true });
    } catch { /* non bloquant */ }
    try {
      await deps.sendPush(rid, { title: m.title, body: m.body, tag: `afrisos_family_trip_${trip.id}`, url: "/?route=notifications&filter=family" });
    } catch { /* non bloquant */ }
  }

  app.post("/api/family/trip/start", async (req, res) => {
    try {
      const user = await deps.authenticate(req);
      if (!user?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (deps.rejectIfEmailUnverified(res, user)) return;
      const gate = await deps.moduleAllowed(req);
      if (!gate.allowed) return res.status(gate.status || 403).json({ success: false, error: gate.error || "Fonction indisponible." });
      if (!(await deps.rateLimit("family_trip_start", user.uid, 20, 3600_000))) {
        return res.status(429).json({ success: false, error: "Trop de départs en peu de temps. Réessaie plus tard." });
      }
      if (!(await deps.rateLimit("family_trip_start_day", user.uid, 12, 24 * 3600_000))) {
        return res.status(429).json({ success: false, error: "Tu as atteint la limite de 12 trajets avec alerte aux proches par jour. Réessaie demain." });
      }
      const db = deps.getDb();
      if (!db) return res.status(503).json({ success: false, error: "Base de données non disponible." });

      const circleId = clean(req.body?.circleId, 128);
      const tripKey = String(req.body?.tripKey || "");
      const rawIds: unknown = req.body?.recipientIds;
      if (!circleId || !SAFE_KEY.test(tripKey) || !Array.isArray(rawIds)) {
        return res.status(400).json({ success: false, error: "Requête invalide." });
      }
      const recipientIds = Array.from(new Set(rawIds.map((x) => clean(x, 128)).filter(Boolean)));
      if (recipientIds.length === 0) return res.status(400).json({ success: false, error: "Choisis au moins un proche." });
      if (recipientIds.length > MAX_TRIP_RECIPIENTS) return res.status(400).json({ success: false, error: `Tu peux prévenir ${MAX_TRIP_RECIPIENTS} proches au maximum.` });
      const notifyArrival = req.body?.notifyArrival === true;
      // Accord explicite de la personne : sans « safetyWatch: true », aucune alerte d'arrêt n'est jamais envoyée.
      const safetyWatch = req.body?.safetyWatch === true;
      const originName = clean(req.body?.originName, 80);
      const destinationName = clean(req.body?.destinationName, 80);

      const circleSnap = await db.collection("familyCircles").doc(circleId).get();
      if (!circleSnap.exists) return res.status(404).json({ success: false, error: "Cercle familial introuvable." });
      const circle: any = circleSnap.data();
      if (!(circle.memberIds || []).includes(user.uid)) return res.status(403).json({ success: false, error: "Tu n'es pas membre de ce cercle." });
      if (circle.status === "BLOCKED") return res.status(403).json({ success: false, error: "Ce cercle familial est suspendu." });

      const members: any[] = Array.isArray(circle.members) ? circle.members : [];
      const me = members.find((m) => m.userId === user.uid);
      const ownerName = firstNameOf(me?.name);

      const tripId = tripIdFor(user.uid, tripKey);
      const tripRef = db.collection("familyTrips").doc(tripId);
      const existing = await tripRef.get();
      if (existing.exists) {
        const t: any = existing.data();
        if (t.ownerId !== user.uid) return res.status(403).json({ success: false, error: "Refusé." });
        // Même départ renvoyé (réseau lent) : on ne prévient pas deux fois.
        return res.json({ success: true, tripId, notified: (t.recipientIds || []).length, skipped: t.skippedCount || 0, already: true });
      }

      let skipped = 0;
      const eligible: string[] = [];
      for (const rid of recipientIds) {
        const m = members.find((x) => x.userId === rid);
        const isMember = (circle.memberIds || []).includes(rid);
        if (rid === user.uid || !m || !isMember || m.status !== "ACTIVE") { skipped++; continue; }
        if (m.permissions?.routeAlerts === false) { skipped++; continue; }
        eligible.push(rid);
      }
      if (eligible.length === 0) {
        return res.status(400).json({ success: false, error: "Aucun des proches choisis ne peut être prévenu (ils ont coupé les alertes de trajet ou ne sont plus dans le cercle)." });
      }

      // Pass Trajet : heure d'arrivée prévue (alerte « pas arrivé ») et suivi prolongé. Sans Pass : rien de tout ça.
      const passActive = await tripPassActive(db, user.uid, (deps.now ? deps.now() : new Date()).getTime());
      const etaMin = Number(req.body?.etaMinutes);
      const etaAt = passActive && Number.isFinite(etaMin) && etaMin >= 1 && etaMin <= 72 * 60
        ? new Date((deps.now ? deps.now() : new Date()).getTime() + Math.round(etaMin) * 60_000).toISOString()
        : null;

      const trip = {
        id: tripId, passActive, etaAt, lateAlertedAt: null, ownerId: user.uid, ownerName, circleId, recipientIds: eligible, skippedCount: skipped,
        notifyArrival, safetyWatch, originName, destinationName, status: "ACTIVE", startedAt: nowIso(), endedAt: null,
        lastPingAt: nowIso(), lastMovedAt: nowIso(), alertedAt: null
      };
      await tripRef.set(trip);
      for (const rid of eligible) await notify(db, rid, `ft_start_${tripId}`, "START", ownerName, trip, circleId);
      return res.json({ success: true, tripId, notified: eligible.length, skipped });
    } catch (err: any) {
      console.error("[Family Trip Start Error]:", err?.message || err);
      return res.status(500).json({ success: false, error: "Impossible de prévenir tes proches pour le moment." });
    }
  });

  app.post("/api/family/trip/end", async (req, res) => {
    try {
      const user = await deps.authenticate(req);
      if (!user?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      const db = deps.getDb();
      if (!db) return res.status(503).json({ success: false, error: "Base de données non disponible." });
      const tripId = clean(req.body?.tripId, 128);
      const status = req.body?.status === "ARRIVED" ? "ARRIVED" : req.body?.status === "CANCELLED" ? "CANCELLED" : "";
      if (!tripId || !status) return res.status(400).json({ success: false, error: "Requête invalide." });
      const tripRef = db.collection("familyTrips").doc(tripId);
      const snap = await tripRef.get();
      if (!snap.exists) return res.status(404).json({ success: false, error: "Trajet introuvable." });
      const trip: any = snap.data();
      if (trip.ownerId !== user.uid) return res.status(403).json({ success: false, error: "Refusé." });
      // Une seule fin par trajet (transaction), pour ne jamais prévenir deux fois.
      const first = await db.runTransaction(async (tx: any) => {
        const cur = await tx.get(tripRef);
        if (!cur.exists || cur.data()?.status !== "ACTIVE") return false;
        tx.update(tripRef, { status, endedAt: nowIso() });
        return true;
      });
      if (!first) return res.json({ success: true, already: true });
      let notified = 0;
      if (shouldNotifyEnd(trip, status)) {
        for (const rid of trip.recipientIds || []) {
          await notify(db, rid, `ft_end_${tripId}`, status, firstNameOf(trip.ownerName), trip, trip.circleId);
          notified++;
        }
      }
      return res.json({ success: true, notified });
    } catch (err: any) {
      console.error("[Family Trip End Error]:", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur interne." });
    }
  });

  /** Signal de vie : aucune position n'est envoyée, seulement « je bouge » ou « je ne bouge pas ». */
  app.post("/api/family/trip/ping", async (req, res) => {
    try {
      const user = await deps.authenticate(req);
      if (!user?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!(await deps.rateLimit("family_trip_ping", user.uid, 200, 3600_000))) return res.status(429).json({ success: false });
      const db = deps.getDb();
      if (!db) return res.status(503).json({ success: false });
      const tripId = clean(req.body?.tripId, 128);
      if (!tripId) return res.status(400).json({ success: false });
      const ref = db.collection("familyTrips").doc(tripId);
      const snap = await ref.get();
      if (!snap.exists) return res.status(404).json({ success: false });
      const trip: any = snap.data();
      if (trip.ownerId !== user.uid) return res.status(403).json({ success: false });
      if (trip.status !== "ACTIVE") return res.json({ success: true, active: false });
      const patch: any = { lastPingAt: nowIso() };
      if (req.body?.moved === true) patch.lastMovedAt = patch.lastPingAt;
      await ref.update(patch);
      return res.json({ success: true, active: true });
    } catch {
      return res.status(500).json({ success: false });
    }
  });

  /** Surveillance périodique (appelée par le serveur) : une alerte au maximum par trajet. */
  async function checkStalledTrips(nowMs: number = (deps.now ? deps.now() : new Date()).getTime()): Promise<number> {
    const db = deps.getDb();
    if (!db) return 0;
    let sent = 0;
    const snap = await db.collection("familyTrips").where("status", "==", "ACTIVE").get();
    for (const doc of snap.docs) {
      const trip: any = doc.data();
      const started = Date.parse(trip.startedAt || "");
      const maxMs = trip.passActive === true ? TRIP_PASS_MAX_MS : TRIP_MAX_MS;
      if (Number.isFinite(started) && nowMs - started >= maxMs) {
        await doc.ref.update({ status: "EXPIRED", endedAt: new Date(nowMs).toISOString() }).catch(() => {});
        continue;
      }
      if (lateDecision(trip, nowMs)) {
        const lateFirst = await db.runTransaction(async (tx: any) => {
          const cur = await tx.get(doc.ref);
          const d: any = cur.data();
          if (!cur.exists || d?.status !== "ACTIVE" || d?.lateAlertedAt) return false;
          tx.update(doc.ref, { lateAlertedAt: new Date(nowMs).toISOString() });
          return true;
        });
        if (lateFirst) {
          for (const rid of trip.recipientIds || []) {
            await notify(db, rid, `ft_late_${trip.id}`, "LATE", firstNameOf(trip.ownerName), trip, trip.circleId);
          }
          sent++;
        }
      }
      const kind = stallDecision(trip, nowMs);
      if (!kind) continue;
      const first = await db.runTransaction(async (tx: any) => {
        const cur = await tx.get(doc.ref);
        const d: any = cur.data();
        if (!cur.exists || d?.status !== "ACTIVE" || d?.alertedAt) return false;
        tx.update(doc.ref, { alertedAt: new Date(nowMs).toISOString(), alertKind: kind });
        return true;
      });
      if (!first) continue;
      for (const rid of trip.recipientIds || []) {
        await notify(db, rid, `ft_${kind.toLowerCase()}_${trip.id}`, kind, firstNameOf(trip.ownerName), trip, trip.circleId);
      }
      sent++;
    }
    return sent;
  }
  return { checkStalledTrips };
}

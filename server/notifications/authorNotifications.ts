import type { Express } from "express";
import crypto from "crypto";
import webpush from "web-push";

/**
 * Notifications citoyen : lecture, réactions et commentaires d'auteur (Web Push).
 * Déplacé tel quel depuis server.ts (aucun changement de comportement).
 */
export interface AuthorNotificationDeps {
  getAdminDb: () => any;
  getVapidKeys: () => any;
  isBackgroundJobsDisabled: boolean;
  authorReactionRateLimitStore: Map<string, number[]>;
  authorCommentRateLimitStore: Map<string, number[]>;
  serverAuthorReactionWindows: Map<string, { lastReactionMs: number; count: number; distinctReactorUids: Set<string> }>;
  authenticateFirebaseRequest: (req: any) => Promise<any>;
  rejectIfEmailUnverified: (res: any, authUser: any, customMessage?: string) => boolean;
}

export function registerAuthorNotificationRoutes(app: Express, deps: AuthorNotificationDeps) {
  const { isBackgroundJobsDisabled, authorReactionRateLimitStore, authorCommentRateLimitStore, serverAuthorReactionWindows } = deps;
  const authenticateFirebaseRequest = (...a: any[]): any => (deps.authenticateFirebaseRequest as any)(...a);
  const rejectIfEmailUnverified = (...a: any[]): any => (deps.rejectIfEmailUnverified as any)(...a);

  // 11. GET /api/citizen/notifications : Récupère les notifications serveur récentes déposées pour l'utilisateur
  app.get("/api/citizen/notifications", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (!deps.getAdminDb()) {
        return res.json({ success: true, notifications: [] });
      }

      const snap = await deps.getAdminDb().collection("users")
        .doc(authUser.uid)
        .collection("notifications")
        .orderBy("createdAt", "desc")
        .limit(30)
        .get();

      const notifications = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      return res.json({
        success: true,
        notifications
      });
    } catch (err: any) {
      console.warn("[Get Citizen Notifications Warning]:", err);
      return res.json({ success: true, notifications: [] });
    }
  });

  // 11b. POST /api/notifications/author-reaction : Notification anonyme à l'auteur (👍 confirmation / 👎 contestation) avec regroupement intelligent
  app.post("/api/notifications/author-reaction", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (rejectIfEmailUnverified(res, authUser)) return;
      const reactorUid = String(authUser.uid).trim();

      // Rate limit : 30 requêtes par heure par uid
      const nowMs = Date.now();
      const windowMs = 60 * 60 * 1000;
      let userLog = authorReactionRateLimitStore.get(reactorUid) || [];
      userLog = userLog.filter(t => nowMs - t < windowMs);
      if (userLog.length >= 30) {
        return res.status(429).json({ success: false, error: "Trop de requêtes. Veuillez patienter une heure." });
      }
      userLog.push(nowMs);
      authorReactionRateLimitStore.set(reactorUid, userLog);

      const { targetId, targetKind, reactionType } = req.body || {};
      const cleanTargetId = typeof targetId === "string" ? targetId.trim() : "";
      
      if (!cleanTargetId) {
        return res.status(400).json({ success: false, error: "Identifiant cible requis." });
      }

      if (!deps.getAdminDb()) {
        return res.json({ success: true, skipped: "no_db" });
      }

      // 1. Charger le document cible (incidents ou publications)
      const resolvedKind = targetKind === "incident" || cleanTargetId.startsWith("inc_") ? "incident" : "publication";
      const colName = resolvedKind === "incident" ? "incidents" : "publications";
      const docSnap = await deps.getAdminDb().collection(colName).doc(cleanTargetId).get();
      
      if (!docSnap.exists) {
        return res.json({ success: true, skipped: "doc_not_found" });
      }
      const docData = docSnap.data();
      if (!docData) return res.json({ success: true, skipped: "no_data" });

      // 2. Vérifier que le demandeur a réellement réagi
      const normalizedReaction: "like" | "dislike" =
        reactionType === "dislike" || reactionType === "contest" ? "dislike" : "like";
      
      let hasReacted = false;
      if (resolvedKind === "incident") {
        const confirmers = Array.isArray(docData.confirmerIds) ? docData.confirmerIds : [];
        const contesters = Array.isArray(docData.contesterIds) ? docData.contesterIds : [];
        hasReacted = normalizedReaction === "like" ? confirmers.includes(reactorUid) : contesters.includes(reactorUid);
      } else {
        const likers = Array.isArray(docData.likedBy) ? docData.likedBy : [];
        const dislikers = Array.isArray(docData.dislikedBy) ? docData.dislikedBy : [];
        hasReacted = normalizedReaction === "like" ? likers.includes(reactorUid) : dislikers.includes(reactorUid);
      }

      if (!hasReacted) {
        return res.json({ success: true, skipped: "no_reaction_verified" });
      }

      // 3. Si l'auteur du document == demandeur : ignore
      const cleanAuthorId = docData.authorId || docData.userId || docData.createdBy;
      if (!cleanAuthorId || cleanAuthorId === reactorUid) {
        return res.json({ success: true, skipped: "self_reaction_or_no_author" });
      }

      const safeTargetId = cleanTargetId.replace(/[^a-zA-Z0-9_-]/g, "_");
      const notifId = `notif_reaction_${normalizedReaction}_${safeTargetId}`;
      const groupingKey = `${normalizedReaction}:${cleanTargetId}`;
      const nowIso = new Date(nowMs).toISOString();
      const groupingWindowMs = 60 * 60 * 1000;

      // Lecture éventuelle de la notification existante dans Firestore
      const notifRef = deps.getAdminDb().collection("users").doc(cleanAuthorId).collection("notifications").doc(notifId);
      const existingSnap = await notifRef.get();
      const existingData = existingSnap.exists ? existingSnap.data() : null;
      const existingMs = existingData?.createdAt ? new Date(existingData.createdAt).getTime() : 0;
      const isExistingInWindow = Boolean(existingData && existingMs > 0 && nowMs - existingMs <= groupingWindowMs);

      let winEntry = serverAuthorReactionWindows.get(groupingKey);
      if (!winEntry || nowMs - winEntry.lastReactionMs > groupingWindowMs || !isExistingInWindow) {
        const baseCount = isExistingInWindow && typeof existingData?.metadata?.reactionCount === "number"
          ? Math.max(1, existingData.metadata.reactionCount)
          : 0;
        winEntry = {
          lastReactionMs: nowMs,
          count: baseCount,
          distinctReactorUids: new Set<string>()
        };
        serverAuthorReactionWindows.set(groupingKey, winEntry);
      }

      if (winEntry.distinctReactorUids.has(reactorUid)) {
        return res.json({ success: true, skipped: "duplicate_reactor_in_window", reactionCount: winEntry.count });
      }

      winEntry.distinctReactorUids.add(reactorUid);
      winEntry.count += 1;
      winEntry.lastReactionMs = nowMs;

      const reactionCount = winEntry.count;

      const typeLabels: Record<string, string> = {
        accident: "Accident",
        incendie: "Incendie",
        inondation: "Inondation",
        route_bloquee: "Route bloquée",
        trafic: "Embouteillage",
        embouteillage: "Embouteillage",
        coupure: "Coupure",
        danger: "Danger",
        agression: "Agression",
        vol: "Vol / Braquage",
        enlevement: "Enlèvement",
        sos_vital: "Urgence SOS",
        manifestation: "Manifestation",
        panne: "Panne",
        infrastructure: "Infrastructure",
        sante: "Urgence médicale",
        autre: "Signalement"
      };

      const docType = docData.type || docData.incidentType || "";
      const rawTypeKey = typeof docType === "string" ? docType.trim().toLowerCase() : "";
      let typeLabel = typeLabels[rawTypeKey] || "";
      if (!typeLabel) {
        const rawTitle = typeof docData.title === "string" ? docData.title.trim() : "";
        const firstPart = rawTitle.split(/[-–—•:\n]/)[0].trim();
        typeLabel = firstPart ? (firstPart.length > 36 ? `${firstPart.slice(0, 36).trim()}…` : firstPart) : "Signalement";
      }

      // 4. Limite le quartier à 40 caractères, retire les caractères de contrôle
      const rawQuartier = String(
        docData.location?.district || docData.location?.addressName || docData.location?.city || ""
      ).trim();
      const cleanQuartier = rawQuartier.replace(/[\x00-\x1F\x7F-\x9F]/g, "").slice(0, 40).trim();

      const typeAtQuartier = cleanQuartier && !typeLabel.toLowerCase().includes(cleanQuartier.toLowerCase())
        ? `${typeLabel} à ${cleanQuartier}`
        : typeLabel;

      // RÈGLE 2 & 3 & 5 : Message strictement anonyme ("Quelqu'un" ou "X personnes"), regroupé, et ton informatif pour un dislike
      let notifTitle: string;
      let notifMessage: string;
      if (normalizedReaction === "like") {
        notifTitle = reactionCount === 1
          ? "✅ Signalement confirmé"
          : `✅ ${reactionCount} confirmations sur votre signalement`;
        notifMessage = reactionCount === 1
          ? `✅ Quelqu'un a confirmé votre signalement ${typeAtQuartier}`
          : `✅ ${reactionCount} personnes ont confirmé votre signalement ${typeAtQuartier}`;
      } else {
        notifTitle = reactionCount === 1
          ? "Information sur votre signalement"
          : `Information : ${reactionCount} retours sur votre signalement`;
        notifMessage = reactionCount === 1
          ? `⚠️ Quelqu'un a contesté votre signalement ${typeAtQuartier} — vérifiez les détails`
          : `⚠️ ${reactionCount} personnes ont contesté votre signalement ${typeAtQuartier} — vérifiez les détails`;
      }

      const notifDoc = {
        id: notifId,
        title: notifTitle,
        message: notifMessage,
        type: "community",
        severity: "faible",
        iconName: normalizedReaction === "like" ? "ThumbsUp" : "Info",
        ...(resolvedKind === "incident" ? { incidentId: cleanTargetId } : {}),
        read: false,
        createdAt: nowIso,
        updatedAt: nowIso,
        metadata: {
          isAuthorReactionNotification: true,
          reactionType: normalizedReaction,
          reactionCount,
          targetId: cleanTargetId,
          targetKind: resolvedKind,
          publicationId: cleanTargetId,
          ...(resolvedKind === "incident" ? { incidentId: cleanTargetId } : {}),
          targetAuthorId: cleanAuthorId,
          typeAtQuartier
        }
      };

      await notifRef.set(notifDoc);

      // Envoi Push Web (VAPID)
      if (deps.getVapidKeys() && deps.getVapidKeys().publicKey && deps.getVapidKeys().privateKey && !isBackgroundJobsDisabled) {
        try {
          const tokensSnap = await deps.getAdminDb().collection("users").doc(cleanAuthorId).collection("push_tokens").get();
          if (!tokensSnap.empty) {
            webpush.setVapidDetails(deps.getVapidKeys().subject, deps.getVapidKeys().publicKey, deps.getVapidKeys().privateKey);
            const targetUrl = cleanTargetId ? `/?route=publication&targetId=${encodeURIComponent(cleanTargetId)}` : "/notifications";
            const pushPayload = JSON.stringify({
              title: notifTitle,
              body: notifMessage,
              icon: "/icons/icon-192.png",
              badge: "/icons/icon-192.png",
              tag: `afrisos_notif_${notifId}`,
              data: {
                url: targetUrl,
                route: "publication",
                targetId: cleanTargetId,
                ...notifDoc.metadata
              }
            });
            for (const docSnap of tokensSnap.docs) {
              const sub = docSnap.data();
              if (sub && sub.endpoint && sub.keys) {
                await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, pushPayload).catch(() => {});
              }
            }
          }
        } catch {}
      }

      return res.json({
        success: true,
        notificationId: notifId,
        reactionCount
      });
    } catch (err: any) {
      console.warn("[Author Reaction Notification Warning]:", err);
      return res.status(500).json({ success: false, error: "Erreur notification auteur." });
    }
  });

  // 11c. POST /api/notifications/author-comment : Notification anonyme en temps réel à l'auteur lors d'un commentaire
  app.post("/api/notifications/author-comment", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (rejectIfEmailUnverified(res, authUser)) return;
      const reactorUid = String(authUser.uid).trim();

      // Rate limit : 30 requêtes par heure par uid
      const nowMs = Date.now();
      const windowMs = 60 * 60 * 1000;
      let userLog = authorCommentRateLimitStore.get(reactorUid) || [];
      userLog = userLog.filter(t => nowMs - t < windowMs);
      if (userLog.length >= 30) {
        return res.status(429).json({ success: false, error: "Trop de requêtes. Veuillez patienter une heure." });
      }
      userLog.push(nowMs);
      authorCommentRateLimitStore.set(reactorUid, userLog);

      const { targetId, targetKind, commentId } = req.body || {};
      const cleanTargetId = typeof targetId === "string" ? targetId.trim() : "";
      const cleanCommentId = typeof commentId === "string" ? commentId.trim() : "";

      if (!cleanTargetId || !cleanCommentId) {
        return res.status(400).json({ success: false, error: "Identifiant cible et identifiant de commentaire requis." });
      }

      if (!deps.getAdminDb()) {
        return res.json({ success: true, skipped: "no_db" });
      }

      // 1. Vérifier que le commentaire existe bien dans Firestore et que l'appelant en est l'auteur
      const commentSnap = await deps.getAdminDb()
        .collection("publications")
        .doc(cleanTargetId)
        .collection("comments")
        .doc(cleanCommentId)
        .get();

      if (!commentSnap.exists) {
        return res.json({ success: true, skipped: "comment_not_found" });
      }

      const commentData = commentSnap.data();
      if (!commentData || commentData.authorId !== reactorUid) {
        return res.json({ success: true, skipped: "comment_author_mismatch" });
      }

      // 2. Charger le document parent (publications ou incidents)
      const resolvedKind = targetKind === "incident" || cleanTargetId.startsWith("inc_") ? "incident" : "publication";
      let parentDoc = await deps.getAdminDb().collection(resolvedKind === "incident" ? "incidents" : "publications").doc(cleanTargetId).get();
      if (!parentDoc.exists && resolvedKind === "incident") {
        parentDoc = await deps.getAdminDb().collection("publications").doc(cleanTargetId).get();
      } else if (!parentDoc.exists && resolvedKind === "publication") {
        parentDoc = await deps.getAdminDb().collection("incidents").doc(cleanTargetId).get();
      }

      if (!parentDoc.exists) {
        return res.json({ success: true, skipped: "parent_not_found" });
      }

      const parentData = parentDoc.data() || {};
      const cleanAuthorId = parentData.authorId || parentData.userId || parentData.createdBy;

      // Ignorer si l'auteur du document == appelant (on ne se notifie pas soi-même)
      if (!cleanAuthorId || cleanAuthorId === reactorUid) {
        return res.json({ success: true, skipped: "self_comment_or_no_author" });
      }

      // 3. Vérifier les préférences de notification de l'auteur
      const authorUserSnap = await deps.getAdminDb().collection("users").doc(cleanAuthorId).get();
      const authorUserData = authorUserSnap.data() || {};
      const userPrefs = authorUserData.preferences || {};
      const notifPrefs = authorUserData.notificationPreferences || {};
      const isCommunityMuted =
        userPrefs.communityNotifications === false ||
        notifPrefs?.categories?.community === false ||
        notifPrefs?.categories?.comment === false;

      if (isCommunityMuted) {
        return res.json({ success: true, skipped: "author_muted_community" });
      }

      // 4. Source de vérité du regroupement = Firestore users/{authorId}/notifications/{notifId} via runTransaction
      const safeTargetId = cleanTargetId.replace(/[^a-zA-Z0-9_-]/g, "_");
      const notifId = `notif_comment_${safeTargetId}`;
      const notifRef = deps.getAdminDb().collection("users").doc(cleanAuthorId).collection("notifications").doc(notifId);
      const groupingWindowMs = 60 * 60 * 1000;
      const nowIso = new Date(nowMs).toISOString();

      let finalNotifDoc: any = null;
      let shouldSendPush = true;
      let isAlreadyProcessed = false;

      await deps.getAdminDb().runTransaction(async (transaction) => {
        const existingSnap = await transaction.get(notifRef);
        const existingData = existingSnap.exists ? existingSnap.data() : null;
        const existingMs = existingData?.createdAt ? new Date(existingData.createdAt).getTime() : 0;
        const isExistingInWindow = Boolean(existingData && existingMs > 0 && nowMs - existingMs <= groupingWindowMs);

        const existingCommentIds: string[] = Array.isArray(existingData?.metadata?.commentIds)
          ? existingData!.metadata.commentIds
          : (existingData?.metadata?.commentId ? [existingData!.metadata.commentId] : []);

        // Idempotence stricte par commentId : un même commentId ne notifie ni ne compte deux fois
        if (existingCommentIds.includes(cleanCommentId)) {
          isAlreadyProcessed = true;
          shouldSendPush = false;
          finalNotifDoc = existingData;
          return;
        }

        let commentCount = 1;
        let nextCommentIds = [cleanCommentId];

        if (isExistingInWindow && typeof existingData?.metadata?.commentCount === "number") {
          commentCount = Math.max(1, existingData.metadata.commentCount) + 1;
          nextCommentIds = [...existingCommentIds, cleanCommentId];
        }

        // Empreinte anonyme du commentateur (HMAC secret, propre à cette notification) :
        // permet de savoir si c'est la même personne ou des personnes différentes, sans jamais révéler qui.
        const commenterHash = crypto
          .createHmac("sha256", String(deps.getVapidKeys()?.privateKey || process.env.JWT_SECRET || ((globalThis as any).__anonFallback ||= crypto.randomBytes(32).toString("hex"))))
          .update(`${notifId}:${reactorUid}`)
          .digest("hex")
          .slice(0, 16);
        const previousHashes: string[] =
          isExistingInWindow && Array.isArray(existingData?.metadata?.commenterHashes)
            ? existingData!.metadata.commenterHashes
            : [];
        const nextCommenterHashes = previousHashes.includes(commenterHash)
          ? previousHashes
          : [...previousHashes, commenterHash];
        const distinctCommenters = nextCommenterHashes.length;

        const rawTitle = typeof parentData.title === "string" ? parentData.title.trim() : (parentData.caption || "");
        const firstPart = rawTitle.split(/[-–—•:\n]/)[0].trim();
        const contentLabel = firstPart
          ? (firstPart.length > 36 ? `${firstPart.slice(0, 36).trim()}…` : firstPart)
          : (resolvedKind === "incident" ? "votre signalement" : "votre publication");

        const kindLabel = resolvedKind === "incident" ? "signalement" : "publication";
        const notifTitle = commentCount === 1
          ? "Nouveau commentaire"
          : `${commentCount} nouveaux commentaires sur votre ${kindLabel}`;

        // Anonymat total : jamais de nom. Une seule personne → « Quelqu'un a commenté N fois »,
        // plusieurs personnes → « N nouveaux commentaires » (on ne prétend pas compter des personnes).
        const notifMessage = commentCount === 1
          ? `Quelqu'un a commenté votre ${kindLabel} : ${contentLabel}`
          : distinctCommenters === 1
            ? `Quelqu'un a commenté ${commentCount} fois votre ${kindLabel} : ${contentLabel}`
            : `${commentCount} nouveaux commentaires sur votre ${kindLabel} : ${contentLabel}`;

        finalNotifDoc = {
          id: notifId,
          title: notifTitle,
          message: notifMessage,
          type: "comment",
          severity: "faible",
          iconName: "MessageCircle",
          ...(resolvedKind === "incident" ? { incidentId: cleanTargetId } : {}),
          read: false,
          createdAt: isExistingInWindow && existingData?.createdAt ? existingData.createdAt : nowIso,
          updatedAt: nowIso,
          metadata: {
            isAuthorCommentNotification: true,
            targetId: cleanTargetId,
            targetKind: resolvedKind,
            publicationId: cleanTargetId,
            ...(resolvedKind === "incident" ? { incidentId: cleanTargetId } : {}),
            commentId: cleanCommentId,
            commentIds: nextCommentIds,
            commenterHashes: nextCommenterHashes,
            distinctCommenters,
            commentCount,
            openComments: "1",
            targetAuthorId: cleanAuthorId
          }
        };

        transaction.set(notifRef, finalNotifDoc);
      });

      if (isAlreadyProcessed) {
        return res.json({
          success: true,
          skipped: "already_processed",
          commentCount: finalNotifDoc?.metadata?.commentCount || 1
        });
      }

      // 5. Envoi Push Web VAPID vers les push_tokens de l'auteur
      if (shouldSendPush && deps.getVapidKeys() && deps.getVapidKeys().publicKey && deps.getVapidKeys().privateKey && !isBackgroundJobsDisabled) {
        try {
          const tokensSnap = await deps.getAdminDb().collection("users").doc(cleanAuthorId).collection("push_tokens").get();
          if (!tokensSnap.empty) {
            webpush.setVapidDetails(deps.getVapidKeys().subject, deps.getVapidKeys().publicKey, deps.getVapidKeys().privateKey);
            const targetUrl = `/?route=publication&targetId=${encodeURIComponent(cleanTargetId)}&openComments=1`;
            const pushPayload = JSON.stringify({
              title: finalNotifDoc.title,
              body: finalNotifDoc.message,
              icon: "/icons/icon-192.png",
              badge: "/icons/icon-192.png",
              tag: `afrisos_notif_comment_${safeTargetId}`,
              data: {
                url: targetUrl,
                route: "publication",
                targetId: cleanTargetId,
                openComments: "1",
                // On n'expose pas les identifiants de commentaires ni les empreintes dans le push
                ...Object.fromEntries(
                  Object.entries(finalNotifDoc.metadata || {}).filter(
                    ([k]) => !["commentId", "commentIds", "commenterHashes", "authorName"].includes(k)
                  )
                )
              }
            });

            for (const docSnap of tokensSnap.docs) {
              const sub = docSnap.data();
              if (sub && sub.endpoint && sub.keys) {
                try {
                  await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, pushPayload);
                } catch (pushErr: any) {
                  if (pushErr.statusCode === 404 || pushErr.statusCode === 410) {
                    await docSnap.ref.delete().catch(() => {});
                  }
                }
              }
            }
          }
        } catch (pushErr) {
          console.warn("[Author Comment Push Error]:", pushErr);
        }
      }

      return res.json({
        success: true,
        notificationId: notifId,
        commentCount: finalNotifDoc?.metadata?.commentCount || 1
      });
    } catch (err: any) {
      console.warn("[Author Comment Notification Warning]:", err);
      return res.status(500).json({ success: false, error: "Erreur notification commentaire auteur." });
    }
  });
}

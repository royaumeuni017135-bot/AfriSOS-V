import { 
  authenticateRequest, 
  fetchUserPushTokensFromFirestore, 
  vapidConfig, 
  PushSubscriptionPayload, 
  isAuthorizedFounderOrAdmin,
  getWebPushInstance,
  sendJsonResponse
} from '../_pushLib';

export default async function handler(req: any, res: any) {
  if (req.method === 'OPTIONS') {
    if (typeof res.setHeader === 'function') {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
    }
    if (typeof res.status === 'function') {
      res.status(200).end();
    } else {
      res.statusCode = 200;
      res.end();
    }
    return;
  }

  if (req.method !== 'POST') {
    sendJsonResponse(res, 405, {
      success: false,
      error: 'METHOD_NOT_ALLOWED',
      message: 'Seul POST est autorisé.'
    });
    return;
  }

  try {
    // 1. Authenticate
    const authUser = await authenticateRequest(req);
    if (!authUser || !authUser.uid) {
      sendJsonResponse(res, 401, {
        success: false, 
        error: 'UNAUTHORIZED',
        message: 'Authentification requise.' 
      });
      return;
    }

    // 2. Strict RBAC check for Founder/Admin
    const isFounder = isAuthorizedFounderOrAdmin(authUser);
    if (!isFounder) {
      sendJsonResponse(res, 403, {
        success: false,
        error: 'FORBIDDEN'
      });
      return;
    }

    // 3. Parse request body safely
    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        body = {};
      }
    }

    // 4. Retrieve tokens from Firestore & Request Payload
    const firestoreSubs = await fetchUserPushTokensFromFirestore(authUser.uid, authUser.token);
    let allSubs: PushSubscriptionPayload[] = [...firestoreSubs];

    if (body?.subscription?.endpoint && body?.subscription?.keys?.p256dh && body?.subscription?.keys?.auth) {
      const directSub: PushSubscriptionPayload = {
        endpoint: body.subscription.endpoint,
        expirationTime: body.subscription.expirationTime || null,
        keys: {
          p256dh: body.subscription.keys.p256dh,
          auth: body.subscription.keys.auth,
        },
        userAgent: req.headers?.['user-agent'] || '',
        updatedAt: new Date().toISOString(),
      };
      // Prepend direct subscription and deduplicate by endpoint
      allSubs = [directSub, ...allSubs.filter(s => s.endpoint !== directSub.endpoint)];
    }

    if (allSubs.length === 0) {
      sendJsonResponse(res, 404, {
        success: false,
        error: 'NO_SUBSCRIPTION',
        message: "Aucun appareil Android/PWA actif enregistré pour cet utilisateur. Activez d'abord les notifications.",
      });
      return;
    }

    // 5. Payload
    const payload = JSON.stringify({
      title: 'AfriSOS',
      body: 'Les notifications AfriSOS sont maintenant activées.',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: 'afrisos_system_test',
      data: {
        type: 'system_test',
        route: 'notifications',
        url: '/?route=notifications',
        timestamp: new Date().toISOString()
      },
      renotify: true,
      vibrate: [200, 100, 200]
    });

    // 6. Send Push Notifications
    const webpush = getWebPushInstance();
    let sentCount = 0;

    for (const sub of allSubs) {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.keys.p256dh,
              auth: sub.keys.auth,
            },
          },
          payload,
          {
            TTL: 60,
            urgency: 'high',
            vapidDetails: {
              subject: vapidConfig.subject,
              publicKey: vapidConfig.publicKey,
              privateKey: vapidConfig.privateKey,
            },
          }
        );
        sentCount++;
      } catch (err: any) {
        console.warn('[Test Push] Push send error code:', err?.statusCode);
      }
    }

    if (sentCount > 0) {
      sendJsonResponse(res, 200, {
        success: true,
        sentCount,
        totalDevices: allSubs.length,
        message: "Notification push système transmise avec succès à l'appareil.",
      });
    } else {
      sendJsonResponse(res, 502, {
        success: false,
        error: 'PUSH_SEND_FAILED',
        message: "Impossible de joindre le service de notification Push de l'appareil (passerelle de notification indisponible ou abonnement expiré).",
      });
    }
  } catch (err: any) {
    console.error('[Test Push Handler Error]:', err?.message || err);
    sendJsonResponse(res, 500, {
      success: false,
      error: 'SERVER_ERROR',
      message: "Erreur interne lors de l'envoi de la notification test.",
    });
  }
}
